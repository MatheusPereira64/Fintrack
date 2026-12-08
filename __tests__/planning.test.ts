import { computeDailyAllowance, installmentsByMonth, netWorthHistory } from '../src/utils/planning';
import { computeNetWorth } from '../src/services/AccountBalanceService';

jest.mock('../src/database/repositories/AccountRepository', () => ({ AccountRepository: {} }));
jest.mock('../src/database/repositories/TransactionRepository', () => ({ TransactionRepository: {} }));
jest.mock('../src/i18n/config', () => ({ __esModule: true, default: { t: (k: string) => k, language: 'pt-BR' } }));

test('quanto posso gastar por dia, contando hoje', () => {
  // 8 de dezembro: faltam 24 dias contando hoje.
  const a = computeDailyAllowance(3000, 600, new Date(2026, 11, 8));
  expect(a.daysLeft).toBe(24);
  expect(a.remaining).toBe(2400);
  expect(a.perDay).toBe(100);
  expect(a.usedRatio).toBeCloseTo(0.2);
});

test('limite estourado não sugere gasto diário', () => {
  const a = computeDailyAllowance(1000, 1250, new Date(2026, 11, 20));
  expect(a.remaining).toBe(-250);
  expect(a.perDay).toBe(0);
});

test('parcelas agrupadas pelos próximos meses', () => {
  const inst = (estimatedDate: string, amount: number) => ({
    transactionId: 1, description: 'x', amount, installmentNumber: 2, installmentTotal: 3, estimatedDate,
  });
  const months = installmentsByMonth(
    [inst('2026-12-20', 100), inst('2027-01-05', 50), inst('2027-01-20', 30), inst('2027-04-01', 999)],
    3,
    new Date(2026, 11, 8),
  );
  expect(months).toEqual([
    { year: 2026, month: 12, amount: 100, count: 1 },
    { year: 2027, month: 1, amount: 80, count: 2 },
    { year: 2027, month: 2, amount: 0, count: 0 },
  ]);
});

test('histórico do patrimônio desfaz os fluxos de cada mês', () => {
  const history = netWorthHistory(
    5000,
    [{ year: 2026, month: 12, net: 300 }, { year: 2026, month: 11, net: -200 }],
    3,
    new Date(2026, 11, 8),
  );
  expect(history).toEqual([
    { year: 2026, month: 10, amount: 4900 },
    { year: 2026, month: 11, amount: 4700 },
    { year: 2026, month: 12, amount: 5000 },
  ]);
});

test('patrimônio líquido desconta a dívida dos cartões', () => {
  const nw = computeNetWorth([
    { type: 'savings', balance: 6064.57 },
    { type: 'checking', balance: 100 },
    // fatura informada maior que o limite usado calculado
    { type: 'credit_card', balance: 0, informedBalance: 0, usedLimit: null, invoiceAmount: 1600 },
    // limite usado informado
    { type: 'credit_card', balance: -50, usedLimit: 300, invoiceAmount: null },
  ] as any);
  expect(nw.assets).toBeCloseTo(6164.57);
  expect(nw.cardDebt).toBe(1900);
  expect(nw.total).toBeCloseTo(4264.57);
});
