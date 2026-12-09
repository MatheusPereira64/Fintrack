export interface MonthTotals { month: number; income: number; expense: number }

export interface YearReport {
  income:       number;
  expense:      number;
  saved:        number;
  /** Fração da renda que sobrou (0–1), null sem renda. */
  savingsRate:  number | null;
  /** Mês com mais despesa (1–12), null se não houve despesa. */
  topExpenseMonth: number | null;
  /** Mês com melhor resultado (receita − despesa), null sem movimento. */
  bestMonth:    number | null;
  /** Média mensal de despesa considerando só meses com movimento. */
  avgMonthlyExpense: number;
  activeMonths: number;
}

export function buildYearReport(months: MonthTotals[]): YearReport {
  const income  = months.reduce((s, m) => s + m.income, 0);
  const expense = months.reduce((s, m) => s + m.expense, 0);
  const active  = months.filter(m => m.income > 0 || m.expense > 0);

  let topExpenseMonth: number | null = null;
  let bestMonth: number | null = null;
  for (const m of active) {
    if (m.expense > 0 && (topExpenseMonth === null || m.expense > months[topExpenseMonth - 1].expense)) {
      topExpenseMonth = m.month;
    }
    const net = m.income - m.expense;
    if (bestMonth === null || net > months[bestMonth - 1].income - months[bestMonth - 1].expense) {
      bestMonth = m.month;
    }
  }

  return {
    income,
    expense,
    saved: income - expense,
    savingsRate: income > 0 ? (income - expense) / income : null,
    topExpenseMonth,
    bestMonth,
    avgMonthlyExpense: active.length ? expense / active.length : 0,
    activeMonths: active.length,
  };
}
