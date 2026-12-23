/**
 * Lembretes de vencimento da fatura: um aviso alguns dias antes e outro no dia,
 * para cada cartão com dia de vencimento. Os alarmes do Android somem ao
 * reiniciar o aparelho, por isso o app reagenda tudo sempre que abre.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { PermissionsAndroid, Platform } from 'react-native';
import { Account, UpcomingPayment } from '../models/types';
import { DeviceService } from './DeviceService';
import { nextOccurrence, resolveCurrentInvoice } from './CreditCardCycleService';
import i18n from '../i18n/config';
import { formatCurrency } from '../utils/currency';
import { parseLocalISODate } from '../utils/date';

const SCHEDULED_KEY = '@fintrack:scheduledReminders';
export const DAYS_BEFORE = 3;
const REMINDER_HOUR = 9;

export interface PlannedReminder {
  id:    number;
  at:    Date;
  title: string;
  body:  string;
}

/** Lembretes futuros para os cartões; pura, para ser testada. */
export function planCardReminders(accounts: Account[], now: Date = new Date()): PlannedReminder[] {
  const plans: PlannedReminder[] = [];
  for (const account of accounts) {
    if (account.type !== 'credit_card' || !account.dueDay) continue;
    let due = nextOccurrence(account.dueDay, now);
    // Se o vencimento é hoje e o horário do aviso já passou, olha o próximo mês.
    const dueAt = new Date(due.getFullYear(), due.getMonth(), due.getDate(), REMINDER_HOUR);
    if (dueAt <= now) due = nextOccurrence(account.dueDay, new Date(due.getFullYear(), due.getMonth(), due.getDate() + 1));

    const before = new Date(due.getFullYear(), due.getMonth(), due.getDate() - DAYS_BEFORE, REMINDER_HOUR);
    const onDay  = new Date(due.getFullYear(), due.getMonth(), due.getDate(), REMINDER_HOUR);
    const invoice = resolveCurrentInvoice(account, now);

    if (before > now) {
      plans.push({
        id: account.id * 10 + 1,
        at: before,
        title: i18n.t('reminders.beforeTitle', { name: account.name }),
        body: invoice
          ? i18n.t('reminders.beforeBodyAmount', { days: DAYS_BEFORE, day: account.dueDay, amount: formatCurrency(invoice) })
          : i18n.t('reminders.beforeBody', { days: DAYS_BEFORE, day: account.dueDay }),
      });
    }
    plans.push({
      id: account.id * 10 + 2,
      at: onDay,
      title: i18n.t('reminders.dueTitle', { name: account.name }),
      body: i18n.t('reminders.dueBody'),
    });
  }
  return plans;
}

/** Ids das contas a pagar ficam numa faixa própria, longe dos ids dos cartões. */
const BILL_ID_BASE = 1_000_000;
export const BILL_DAYS_BEFORE = 1;

/** Lembretes das contas a pagar em aberto: um dia antes e no dia, às 9h. */
export function planBillReminders(bills: UpcomingPayment[], now: Date = new Date()): PlannedReminder[] {
  const plans: PlannedReminder[] = [];
  for (const bill of bills) {
    if (bill.isPaid) continue;
    const due = parseLocalISODate(bill.dueDate);
    const before = new Date(due.getFullYear(), due.getMonth(), due.getDate() - BILL_DAYS_BEFORE, REMINDER_HOUR);
    const onDay  = new Date(due.getFullYear(), due.getMonth(), due.getDate(), REMINDER_HOUR);
    const amount = formatCurrency(Math.abs(bill.amount));
    if (before > now) {
      plans.push({
        id: BILL_ID_BASE + bill.id * 10 + 1,
        at: before,
        title: i18n.t('reminders.billBeforeTitle', { name: bill.title }),
        body: i18n.t('reminders.billBeforeBody', { amount }),
      });
    }
    if (onDay > now) {
      plans.push({
        id: BILL_ID_BASE + bill.id * 10 + 2,
        at: onDay,
        title: i18n.t('reminders.billDueTitle', { name: bill.title }),
        body: i18n.t('reminders.billDueBody', { amount }),
      });
    }
  }
  return plans;
}

async function previousIds(): Promise<number[]> {
  try {
    return JSON.parse((await AsyncStorage.getItem(SCHEDULED_KEY)) ?? '[]');
  } catch {
    return [];
  }
}

export const ReminderService = {
  /** Pede a permissão de notificações do Android 13+. */
  async requestPermission(): Promise<boolean> {
    if (Platform.OS !== 'android') return false;
    if (Number(Platform.Version) < 33) return true;
    const result = await PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS' as any);
    return result === PermissionsAndroid.RESULTS.GRANTED;
  },

  /** Cancela os lembretes antigos e agenda os atuais (ou nenhum, se desligado). */
  async sync(accounts: Account[] | undefined, enabled: boolean, bills: UpcomingPayment[] = []): Promise<void> {
    if (Platform.OS !== 'android' || !DeviceService.isAvailable()) return;
    for (const id of await previousIds()) await DeviceService.cancelReminder(id);

    const plans = enabled ? [...planCardReminders(accounts ?? []), ...planBillReminders(bills)] : [];
    const channel = i18n.t('reminders.channel');
    for (const plan of plans) {
      await DeviceService.scheduleReminder(plan.id, plan.at, plan.title, plan.body, channel);
    }
    await AsyncStorage.setItem(SCHEDULED_KEY, JSON.stringify(plans.map(p => p.id))).catch(() => undefined);
  },
};
