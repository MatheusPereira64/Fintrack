import React, { useEffect, useState } from 'react';
import { View, ActivityIndicator, AppState, StyleSheet, Text } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useTranslation } from 'react-i18next';

import './i18n/config';
import { getDatabase }            from './database/db';
import { useSettingsStore }       from './store/settingsStore';
import { useAccountStore }        from './store/accountStore';
import { useCategoryStore }       from './store/categoryStore';
import { useTransactionStore }    from './store/transactionStore';
import { useBudgetStore }         from './store/budgetStore';
import { useGoalStore }           from './store/goalStore';
import { useReviewStore }         from './store/reviewStore';
import { AppNavigator }           from './navigation/AppNavigator';
import { Logger }                 from './services/LoggerService';
import { Logo }                   from './components/Logo';
import { AppLock }                from './components/AppLock';
import { NotificationManager }    from './services/NotificationManager';
import { dismissOldAds, refreshPendingReviews } from './modules/notifications/services/NotificationParser';
import { RecurringService }       from './services/RecurringService';
import { UpdateService }          from './services/UpdateService';
import { ReminderService }        from './services/ReminderService';
import { useBillStore }           from './store/billStore';

type BootstrapStatus = 'loading' | 'ready' | 'error';

export default function App() {
  const { t } = useTranslation();
  const [status, setStatus] = useState<BootstrapStatus>('loading');
  const [errorMsg, setErrorMsg] = useState('');

  const loadSettings    = useSettingsStore(s => s.loadSettings);
  const loadAccounts    = useAccountStore(s => s.loadAccounts);
  const loadCategories  = useCategoryStore(s => s.loadCategories);
  const loadByMonth     = useTransactionStore(s => s.loadByMonth);
  const loadMonthlyTotals = useTransactionStore(s => s.loadMonthlyTotals);
  const loadBudgets     = useBudgetStore(s => s.loadBudgets);
  const loadGoals       = useGoalStore(s => s.loadGoals);
  const refreshReviewCounts = useReviewStore(s => s.refreshCounts);
  const accounts        = useAccountStore(s => s.accounts);
  const billReminders   = useSettingsStore(s => s.settings?.billRemindersEnabled ?? false);
  const bills           = useBillStore(s => s.bills);
  const loadBills       = useBillStore(s => s.loadBills);

  // O acesso às notificações é ligado e desligado fora do app: confere ao abrir e ao voltar.
  useEffect(() => {
    if (status !== 'ready') return;
    const sync = () => NotificationManager.syncPermission().catch(err => Logger.warn('App', 'Falha ao conferir o acesso às notificações', err));
    void sync();
    const sub = AppState.addEventListener('change', state => { if (state === 'active') void sync(); });
    return () => sub.remove();
  }, [status]);

  // Reagenda os lembretes de fatura sempre que as contas ou a opção mudam
  // (e a cada abertura, já que o Android apaga os alarmes ao reiniciar).
  useEffect(() => {
    if (status !== 'ready') return;
    ReminderService.sync(accounts, billReminders, bills).catch(err => Logger.warn('App', 'Falha ao agendar lembretes', err));
  }, [status, accounts, billReminders, bills]);

  useEffect(() => {
    let cancelled = false;
    let updateTimer: ReturnType<typeof setTimeout> | undefined;

    async function bootstrap() {
      try {
        await getDatabase();
        Logger.info('App', 'Banco de dados inicializado');

        await loadSettings();

        const now = new Date();
        await Promise.all([
          loadAccounts(),
          loadCategories(),
          loadByMonth(now.getFullYear(), now.getMonth() + 1),
          loadBudgets(),
          loadGoals(),
          loadBills().catch(() => undefined),
        ]);

        loadMonthlyTotals();

        RecurringService.processDue().then(n => {
          if (n > 0 && !cancelled) {
            loadByMonth(now.getFullYear(), now.getMonth() + 1);
            loadAccounts();
          }
        });

        Logger.info('App', 'Bootstrap concluído');
        NotificationManager.start();
        void refreshReviewCounts();
        dismissOldAds()
          .then(n => (n > 0 ? refreshReviewCounts() : undefined))
          .catch(err => Logger.warn('App', 'Falha ao limpar propagandas antigas', err));
        refreshPendingReviews().catch(err => Logger.warn('App', 'Falha ao reler avisos pendentes', err));
        if (cancelled) return;
        setStatus('ready');

        updateTimer = setTimeout(() => {
          UpdateService.checkOnLaunch().catch(err => {
            Logger.warn('App', 'Checagem de update ignorada', err);
          });
        }, 1500);
      } catch (err) {
        Logger.error('App', 'Falha no bootstrap', err);
        if (!cancelled) {
          setErrorMsg(String(err));
          setStatus('error');
        }
      }
    }

    bootstrap();
    return () => {
      cancelled = true;
      if (updateTimer) clearTimeout(updateTimer);
    };
    // Bootstrap único na montagem.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (status === 'loading') {
    return (
      <View style={styles.splash}>
        <Logo size={96} />
        <Text style={styles.splashTitle}>FinTrack</Text>
        <ActivityIndicator color="#7C3AED" style={{ marginTop: 24 }} />
      </View>
    );
  }

  if (status === 'error') {
    return (
      <View style={styles.splash}>
        <Text style={[styles.splashTitle, { color: '#EF4444' }]}>{t('app.initError')}</Text>
        <Text style={styles.errorText}>{errorMsg}</Text>
      </View>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AppLock>
        <AppNavigator />
      </AppLock>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1, backgroundColor: '#120A24',
    justifyContent: 'center', alignItems: 'center',
  },
  splashTitle: { fontSize: 28, fontWeight: '700', color: '#FFFFFF', marginTop: 12 },
  errorText:   { fontSize: 13, color: '#6B7280', marginTop: 8, paddingHorizontal: 32, textAlign: 'center' },
});
