import { parseLocalISODate } from './date';

export interface GoalProjection {
  remaining:      number;
  /** Meses até completar guardando o valor mensal (null sem valor mensal). */
  monthsToGo:     number | null;
  /** Mês em que a meta fica completa no ritmo atual. */
  eta:            Date | null;
  /** Quanto guardar por mês para bater o prazo (null sem prazo ou prazo vencido). */
  neededPerMonth: number | null;
  /** true/false quando há prazo e valor mensal; null quando não dá para saber. */
  onTrack:        boolean | null;
}

/** Meses inteiros entre o mês de `from` e o mês de `to` (o mês do prazo conta). */
function monthsBetween(from: Date, to: Date): number {
  return (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth()) + 1;
}

export function goalProjection(
  goal: { targetAmount: number; currentAmount: number; deadline?: string; monthlyContribution?: number | null },
  today: Date = new Date(),
): GoalProjection {
  const remaining = Math.max(0, goal.targetAmount - goal.currentAmount);
  const monthly = goal.monthlyContribution && goal.monthlyContribution > 0 ? goal.monthlyContribution : null;

  let monthsToGo: number | null = null;
  let eta: Date | null = null;
  if (remaining === 0) {
    monthsToGo = 0;
  } else if (monthly) {
    monthsToGo = Math.ceil(remaining / monthly);
    eta = new Date(today.getFullYear(), today.getMonth() + monthsToGo, 1);
  }

  let neededPerMonth: number | null = null;
  let onTrack: boolean | null = null;
  if (goal.deadline && remaining > 0) {
    const months = monthsBetween(today, parseLocalISODate(goal.deadline));
    if (months > 0) {
      neededPerMonth = remaining / months;
      if (monthly) onTrack = monthly + 0.005 >= neededPerMonth;
    } else if (monthly) {
      onTrack = false;
    }
  }
  return { remaining, monthsToGo, eta, neededPerMonth, onTrack };
}
