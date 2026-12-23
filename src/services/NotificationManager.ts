/**
 * NotificationManager — Singleton global de captura de notificações bancárias.
 */
import { NativeEventEmitter, NativeModules, Platform } from 'react-native';
import { processNotification, RawNotification } from '../modules/notifications/services/NotificationParser';
import { getBankConfig }                        from '../modules/notifications/services/BankRegistry';
import { NotificationRepository }               from '../database/repositories/NotificationRepository';
import { BudgetRepository }                     from '../database/repositories/BudgetRepository';
import { Logger }                               from './LoggerService';
import { useTransactionStore }                  from '../store/transactionStore';
import { useAccountStore }                      from '../store/accountStore';
import { useSettingsStore }                     from '../store/settingsStore';
import { useReviewStore }                       from '../store/reviewStore';
import { invalidateAccountCache }               from './accountCache';
import i18n from '../i18n/config';
import { formatCurrency } from '../utils/currency';

const { NotificationModule } = NativeModules;
const EVENT_NAME              = 'onBankNotification';

export interface TransactionEvent {
  description: string;
  amount:      number;
  bankName:    string;
}

type Observer = (event: TransactionEvent) => void;

class _NotificationManager {
  private subscription: ReturnType<NativeEventEmitter['addListener']> | null = null;
  private emitter:      NativeEventEmitter | null = null;
  private processing    = false;
  private queue:         string[] = [];
  private observers     = new Set<Observer>();
  /** Avisos já tratados nesta sessão: o mesmo pode vir pelo evento e pelo flush. */
  private handled       = new Set<string>();

  start() {
    if (Platform.OS !== 'android' || !NotificationModule) return;
    if (this.subscription) return;

    this.emitter      = new NativeEventEmitter(NotificationModule);
    this.subscription = this.emitter.addListener(EVENT_NAME, this.handleRaw);
    Logger.info('NotificationManager', 'Listener iniciado');

    if (NotificationModule.flushPendingNotifications) {
      NotificationModule.flushPendingNotifications()
        .then((pending: string[] | undefined) => {
          if (!pending?.length) return;
          Logger.info('NotificationManager', `Flush de ${pending.length} notificação(ões) pendentes`);
          pending.forEach(json => this.handleRaw(json));
        })
        .catch(() => {});
    }
  }

  stop() {
    this.subscription?.remove();
    this.subscription = null;
    Logger.info('NotificationManager', 'Listener parado');
  }

  addObserver(fn: Observer)    { this.observers.add(fn); }
  removeObserver(fn: Observer) { this.observers.delete(fn); }

  async hasPermission(): Promise<boolean> {
    if (Platform.OS !== 'android' || !NotificationModule) return false;
    try { return await NotificationModule.hasNotificationPermission(); }
    catch { return false; }
  }

  /** Leva ao app o estado real da permissão, que muda nas configurações do Android. */
  async syncPermission(): Promise<void> {
    if (Platform.OS !== 'android' || !NotificationModule) return;
    const granted = await this.hasPermission();
    const { settings, setNotificationPermission } = useSettingsStore.getState();
    if (settings.notificationPermissionGranted !== granted) await setNotificationPermission(granted);
  }

  async openSettings(): Promise<void> {
    if (Platform.OS !== 'android' || !NotificationModule) return;
    try { await NotificationModule.openNotificationSettings(); }
    catch {}
  }

  private handleRaw = (rawJson: string) => {
    this.queue.push(rawJson);
    void this.drainQueue();
  };

  private async drainQueue() {
    if (this.processing) return;
    this.processing = true;

    while (this.queue.length > 0) {
      const rawJson = this.queue.shift()!;
      try {
        const raw: RawNotification & { id?: string } = JSON.parse(rawJson);
        if (raw.id && this.handled.has(raw.id)) continue;
        // Só o banco: o texto do aviso tem dados pessoais e não vai para o log.
        Logger.info('NotificationManager', 'Notificação recebida', { pkg: raw.packageName });

        const result = await processNotification(raw);

        // Gravada no banco (ou descartada de propósito): o Android pode esquecer.
        // Com erro ela continua guardada e volta na próxima abertura do app.
        if (raw.id && !result.error) {
          this.handled.add(raw.id);
          await NotificationModule?.ackNotification?.(raw.id);
        }

        if (result.duplicate) {
          Logger.info('NotificationManager', 'Notificação repetida', { pkg: raw.packageName });
        } else if (result.skipped) {
          Logger.info('NotificationManager', 'Não é um lançamento', { pkg: raw.packageName, reason: result.skipped });
          if (result.skipped === 'card_payment') {
            await NotificationRepository.insert({
              type:    'info',
              title:   i18n.t('notificationManager.cardPaymentTitle'),
              message: i18n.t('notificationManager.cardPaymentMessage', {
                bank: getBankConfig(raw.packageName)?.name ?? raw.packageName,
              }),
            });
          }
        } else if (result.ignored) {
          Logger.warn('NotificationManager', 'Parser não reconheceu a notificação', { pkg: raw.packageName });
          await useReviewStore.getState().refreshCounts();
        } else if (result.needsReview && result.review) {
          Logger.info('NotificationManager', 'Enfileirada para revisão', {
            id: result.review.id,
          });
          await useReviewStore.getState().refreshCounts();
          await NotificationRepository.insert({
            type:    'info',
            title:   i18n.t('notificationManager.reviewQueuedTitle'),
            message: i18n.t('notificationManager.reviewQueuedMessage', {
              bank: result.transaction?.bankName ?? raw.packageName,
              description: result.transaction?.description ?? raw.title,
            }),
            metadata: { reviewId: result.review.id },
          });
        } else if (result.success && result.transaction && result.inserted) {
          const tx = result.transaction;
          Logger.info('NotificationManager', 'Transação automática', { desc: tx.description, amount: tx.amount });

          invalidateAccountCache();
          await useTransactionStore.getState().ingestAutoTransaction(result.inserted);
          await useAccountStore.getState().refreshTotalBalance();

          await this.checkBudgetAlert(result.categoryId, tx.amount);

          this.observers.forEach(fn => fn({
            description: tx.description,
            amount:      Math.abs(tx.amount),
            bankName:    tx.bankName,
          }));
        } else if (result.error) {
          Logger.warn('NotificationManager', 'Falha ao processar notificação', { error: result.error });
        }
      } catch (e) {
        Logger.error('NotificationManager', 'Erro ao processar notificação', e);
      }
    }

    this.processing = false;
  };

  private async checkBudgetAlert(categoryId: number | undefined, amount: number) {
    if (amount >= 0 || !categoryId) return;
    try {
      const budgets = await BudgetRepository.findAll();

      for (const budget of budgets) {
        if (budget.categoryId !== categoryId) continue;

        const categoryLabel = budget.categoryName ?? i18n.t('notificationManager.categoryFallback');
        const newSpent = (budget.spent ?? 0) + Math.abs(amount);
        if (newSpent > budget.amount && (budget.spent ?? 0) <= budget.amount) {
          await NotificationRepository.insert({
            type:    'budget_alert',
            title:   i18n.t('notificationManager.budgetExceededTitle'),
            message: i18n.t('notificationManager.budgetExceededMessage', {
              category: categoryLabel,
              amount: formatCurrency(budget.amount),
            }),
            metadata: { categoryName: categoryLabel, budgetId: budget.id },
          });
          Logger.warn('NotificationManager', `Orçamento excedido: ${categoryLabel}`);
        }
      }
    } catch {}
  }
}

export const NotificationManager = new _NotificationManager();
