/** Orçamento por envelope: a renda do mês distribuída entre as categorias. */
export interface EnvelopeBudget {
  categoryId?: number;
  amount:      number;
  spent:       number;
}

export interface EnvelopeSummary {
  income:      number;
  /** Soma dos envelopes por categoria (o orçamento geral não entra). */
  allocated:   number;
  /** Renda que ainda não foi colocada em nenhum envelope (negativo = distribuiu demais). */
  unallocated: number;
  /** O que ainda dá para gastar somando os envelopes que não estouraram. */
  available:   number;
  /** Envelopes que passaram do limite. */
  overspentCount: number;
}

export function envelopeSummary(budgets: EnvelopeBudget[], income: number): EnvelopeSummary {
  const envelopes = budgets.filter(b => b.categoryId != null);
  const allocated = envelopes.reduce((sum, b) => sum + b.amount, 0);
  const available = envelopes.reduce((sum, b) => sum + Math.max(0, b.amount - b.spent), 0);
  return {
    income,
    allocated,
    unallocated: income - allocated,
    available,
    overspentCount: envelopes.filter(b => b.spent > b.amount + 0.005).length,
  };
}
