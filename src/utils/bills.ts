import { RecurringInterval, UpcomingPayment } from '../models/types';
import { parseLocalISODate, startOfDay, toLocalISODate } from './date';

export type BillStatus = 'overdue' | 'today' | 'soon' | 'later' | 'paid';

/** Dias até o vencimento (negativo = atrasada). */
export function daysToDue(dueDate: string, today: Date = new Date()): number {
  const due = startOfDay(parseLocalISODate(dueDate)).getTime();
  return Math.round((due - startOfDay(today).getTime()) / 86_400_000);
}

export const SOON_DAYS = 7;

export function billStatus(bill: Pick<UpcomingPayment, 'dueDate' | 'isPaid'>, today: Date = new Date()): BillStatus {
  if (bill.isPaid) return 'paid';
  const days = daysToDue(bill.dueDate, today);
  if (days < 0) return 'overdue';
  if (days === 0) return 'today';
  if (days <= SOON_DAYS) return 'soon';
  return 'later';
}

/** Próximo vencimento de uma conta que se repete; mantém o dia original quando o mês permite. */
export function nextDueDate(dueDate: string, interval: RecurringInterval, anchorDay?: number): string {
  const d = parseLocalISODate(dueDate);
  if (interval === 'daily') d.setDate(d.getDate() + 1);
  else if (interval === 'weekly') d.setDate(d.getDate() + 7);
  else {
    const months = interval === 'yearly' ? 12 : 1;
    const day = anchorDay ?? d.getDate();
    const target = new Date(d.getFullYear(), d.getMonth() + months, 1);
    const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
    target.setDate(Math.min(day, lastDay));
    return toLocalISODate(target);
  }
  return toLocalISODate(d);
}

/** Em aberto primeiro (mais urgentes no topo), pagas por último. */
export function sortBills<T extends Pick<UpcomingPayment, 'dueDate' | 'isPaid' | 'id'>>(bills: T[]): T[] {
  return [...bills].sort((a, b) => {
    if (a.isPaid !== b.isPaid) return a.isPaid ? 1 : -1;
    return a.dueDate.localeCompare(b.dueDate) || a.id - b.id;
  });
}

/** Total em aberto que vence até o fim do mês de `today` (inclui atrasadas). */
export function openTotalThisMonth(bills: UpcomingPayment[], today: Date = new Date()): number {
  const end = toLocalISODate(new Date(today.getFullYear(), today.getMonth() + 1, 0));
  return bills
    .filter(b => !b.isPaid && b.dueDate <= end)
    .reduce((sum, b) => sum + Math.abs(b.amount), 0);
}
