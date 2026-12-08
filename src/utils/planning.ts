/**
 * Cálculos de planejamento do mês: quanto ainda dá para gastar por dia e como
 * o patrimônio evoluiu.
 */
import { UpcomingInstallment } from '../services/CreditCardInstallmentService';

export interface DailyAllowance {
  /** Quanto ainda cabe no limite do mês (negativo quando já estourou). */
  remaining: number;
  /** Quanto dá para gastar por dia até o fim do mês, contando hoje. */
  perDay:    number;
  daysLeft:  number;
  /** Fração do limite já gasta (0 a 1+). */
  usedRatio: number;
}

export function computeDailyAllowance(limit: number, spent: number, today: Date = new Date()): DailyAllowance {
  const lastDay = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  const daysLeft = lastDay - today.getDate() + 1;
  const remaining = limit - spent;
  return {
    remaining,
    perDay: remaining > 0 ? remaining / daysLeft : 0,
    daysLeft,
    usedRatio: limit > 0 ? spent / limit : 0,
  };
}

export interface MonthAmount {
  year:   number;
  month:  number;
  amount: number;
}

/** Soma as parcelas previstas por mês, nos próximos `months` meses a partir do atual. */
export function installmentsByMonth(
  upcoming: UpcomingInstallment[],
  months: number,
  today: Date = new Date(),
): Array<MonthAmount & { count: number }> {
  const result: Array<MonthAmount & { count: number }> = [];
  for (let i = 0; i < months; i++) {
    const d = new Date(today.getFullYear(), today.getMonth() + i, 1);
    const prefix = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const items = upcoming.filter(u => u.estimatedDate.startsWith(prefix));
    result.push({
      year: d.getFullYear(),
      month: d.getMonth() + 1,
      amount: items.reduce((sum, u) => sum + u.amount, 0),
      count: items.length,
    });
  }
  return result;
}

/**
 * Patrimônio no fim de cada um dos últimos `months` meses, voltando a partir do
 * valor atual e desfazendo o que entrou e saiu em cada mês. O mês atual vale o
 * patrimônio de hoje.
 */
export function netWorthHistory(
  current: number,
  flows: Array<{ year: number; month: number; net: number }>,
  months: number,
  today: Date = new Date(),
): MonthAmount[] {
  const netByKey = new Map(flows.map(f => [`${f.year}-${f.month}`, f.net]));
  const result: MonthAmount[] = [];
  let value = current;
  for (let i = 0; i < months; i++) {
    const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
    const year = d.getFullYear();
    const month = d.getMonth() + 1;
    result.unshift({ year, month, amount: value });
    value -= netByKey.get(`${year}-${month}`) ?? 0;
  }
  return result;
}
