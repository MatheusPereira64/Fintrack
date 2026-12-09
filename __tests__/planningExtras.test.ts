jest.mock('../src/i18n/config', () => ({ __esModule: true, default: { t: (k: string) => k, language: 'pt-BR' } }));

import { envelopeSummary } from '../src/utils/envelopes';
import { goalProjection } from '../src/utils/goalProjection';
import { buildYearReport } from '../src/utils/yearReport';
import { dateSpan, findImportDuplicates } from '../src/utils/importDuplicates';
import { isNeutralType, NEUTRAL_TYPES_SQL } from '../src/utils/transactionKind';

test('envelopes: distribui a renda e soma o que ainda dá para gastar', () => {
  const s = envelopeSummary([
    { categoryId: 1, amount: 1000, spent: 400 },
    { categoryId: 2, amount: 500, spent: 600 },
    { amount: 3000, spent: 1000 }, // orçamento geral não é envelope
  ], 2000);
  expect(s.allocated).toBe(1500);
  expect(s.unallocated).toBe(500);
  expect(s.available).toBe(600);
  expect(s.overspentCount).toBe(1);
});

test('meta: previsão pelo valor mensal e quanto falta para o prazo', () => {
  const today = new Date(2026, 11, 8);
  const p = goalProjection({ targetAmount: 1000, currentAmount: 400, monthlyContribution: 200, deadline: '2027-01-31' }, today);
  expect(p.monthsToGo).toBe(3);
  expect(p.eta).toEqual(new Date(2027, 2, 1));
  expect(p.neededPerMonth).toBe(300); // dezembro e janeiro
  expect(p.onTrack).toBe(false);

  const done = goalProjection({ targetAmount: 500, currentAmount: 600 }, today);
  expect(done.remaining).toBe(0);
  expect(done.monthsToGo).toBe(0);

  const noPlan = goalProjection({ targetAmount: 500, currentAmount: 0 }, today);
  expect(noPlan.eta).toBeNull();
  expect(noPlan.onTrack).toBeNull();
});

test('retrospectiva: totais, mês mais caro e melhor mês', () => {
  const months = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, income: 0, expense: 0 }));
  months[0] = { month: 1, income: 3000, expense: 2500 };
  months[4] = { month: 5, income: 3000, expense: 1000 };
  months[11] = { month: 12, income: 3000, expense: 4000 };
  const r = buildYearReport(months);
  expect(r.income).toBe(9000);
  expect(r.saved).toBe(1500);
  expect(r.savingsRate).toBeCloseTo(1 / 6);
  expect(r.topExpenseMonth).toBe(12);
  expect(r.bestMonth).toBe(5);
  expect(r.activeMonths).toBe(3);
  expect(r.avgMonthlyExpense).toBe(2500);
});

test('importação: linha igual (data e valor) é duplicada, uma por transação existente', () => {
  const dups = findImportDuplicates(
    [
      { date: '2026-12-01', amount: -50 },
      { date: '2026-12-01', amount: -50 },
      { date: '2026-12-02', amount: -50 },
      { date: '2026-12-03', amount: 1200 },
    ],
    [{ date: '2026-12-01T10:00:00', amount: -50 }, { date: '2026-12-03', amount: 1200 }],
  );
  expect([...dups]).toEqual([0, 3]);
  expect(dateSpan(['2026-12-10', '2026-11-30', '2026-12-31'])).toEqual({ start: '2026-11-30', end: '2027-01-01' });
  expect(dateSpan([])).toBeNull();
});

test('transferência e ajuste ficam fora dos totais', () => {
  expect(isNeutralType('transfer')).toBe(true);
  expect(isNeutralType('adjustment')).toBe(true);
  expect(isNeutralType('expense')).toBe(false);
  expect(NEUTRAL_TYPES_SQL).toBe("('adjustment','transfer')");
});
