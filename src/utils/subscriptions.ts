/**
 * Detecta assinaturas e cobranças recorrentes a partir das despesas: mesma
 * descrição (descriptionKey), valor parecido e cobrada em vários meses.
 */
import { Transaction } from '../models/types';
import { descriptionKey } from './descriptionKey';
import { parseDate } from './date';
import { isNeutral } from './transactionKind';

export interface Subscription {
  key:            string;
  name:           string;
  /** Valor da cobrança mais recente (positivo). */
  amount:         number;
  /** Valor da cobrança anterior; null se só houver uma no período. */
  previousAmount: number | null;
  /** Subiu mais que PRICE_INCREASE_MIN em relação à cobrança anterior. */
  increased:      boolean;
  months:         number;
  lastDate:       string;
  categoryId?:    number;
}

const MIN_MONTHS = 3;
/** Variação aceita entre cobranças da mesma assinatura. */
const AMOUNT_TOLERANCE = 0.3;
const PRICE_INCREASE_MIN = 0.05;
/** Sem cobrança há mais que isso, a assinatura é considerada cancelada. */
const ACTIVE_WITHIN_DAYS = 45;

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function detectSubscriptions(expenses: Transaction[], today: Date = new Date()): Subscription[] {
  const groups = new Map<string, Transaction[]>();
  for (const tx of expenses) {
    if (tx.amount >= 0 || isNeutral(tx)) continue;
    const key = descriptionKey(tx.description);
    if (!key) continue;
    const list = groups.get(key) ?? [];
    list.push(tx);
    groups.set(key, list);
  }

  const result: Subscription[] = [];
  for (const [key, txs] of groups) {
    txs.sort((a, b) => a.date.localeCompare(b.date));
    // Uma cobrança por mês: a última de cada mês representa o mês.
    const byMonth = new Map<string, Transaction>();
    for (const tx of txs) byMonth.set(tx.date.slice(0, 7), tx);
    const monthly = [...byMonth.values()];
    if (monthly.length < MIN_MONTHS) continue;

    const amounts = monthly.map(tx => Math.abs(tx.amount));
    const typical = median(amounts);
    const stable = amounts.filter(a => Math.abs(a - typical) <= typical * AMOUNT_TOLERANCE).length;
    if (stable < MIN_MONTHS) continue;

    const last = monthly[monthly.length - 1];
    const daysSinceLast = (today.getTime() - parseDate(last.date.slice(0, 10)).getTime()) / 86_400_000;
    if (daysSinceLast > ACTIVE_WITHIN_DAYS) continue;

    const amount = Math.abs(last.amount);
    const previousAmount = monthly.length > 1 ? Math.abs(monthly[monthly.length - 2].amount) : null;
    result.push({
      key,
      name: last.description,
      amount,
      previousAmount,
      increased: previousAmount != null && amount > previousAmount * (1 + PRICE_INCREASE_MIN),
      months: monthly.length,
      lastDate: last.date.slice(0, 10),
      categoryId: last.categoryId,
    });
  }

  return result.sort((a, b) => b.amount - a.amount);
}
