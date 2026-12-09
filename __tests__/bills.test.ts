jest.mock('../src/i18n/config', () => ({
  __esModule: true,
  default: { language: 'pt-BR', t: (k: string, o?: Record<string, unknown>) => (o ? `${k} ${JSON.stringify(o)}` : k) },
}));
jest.mock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: {} }));
jest.mock('../src/services/DeviceService', () => ({ DeviceService: {} }));

import { billStatus, daysToDue, nextDueDate, openTotalThisMonth, sortBills } from '../src/utils/bills';
import { planBillReminders } from '../src/services/ReminderService';

const bill = (id: number, dueDate: string, extra: Record<string, unknown> = {}) =>
  ({ id, title: `Conta ${id}`, amount: 100, dueDate, isPaid: false, ...extra }) as any;

const today = new Date(2026, 11, 8, 10);

test('status pelo vencimento', () => {
  expect(billStatus(bill(1, '2026-12-07'), today)).toBe('overdue');
  expect(billStatus(bill(1, '2026-12-08'), today)).toBe('today');
  expect(billStatus(bill(1, '2026-12-15'), today)).toBe('soon');
  expect(billStatus(bill(1, '2026-12-16'), today)).toBe('later');
  expect(billStatus(bill(1, '2026-12-01', { isPaid: true }), today)).toBe('paid');
  expect(daysToDue('2026-12-09', today)).toBe(1);
});

test('próximo vencimento mantém o dia e ajusta meses curtos', () => {
  expect(nextDueDate('2026-12-10', 'monthly')).toBe('2027-01-10');
  expect(nextDueDate('2027-01-31', 'monthly')).toBe('2027-02-28');
  expect(nextDueDate('2026-03-05', 'yearly')).toBe('2027-03-05');
  expect(nextDueDate('2026-12-30', 'weekly')).toBe('2027-01-06');
});

test('ordena em aberto por vencimento e pagas no fim', () => {
  const sorted = sortBills([
    bill(1, '2026-12-20'), bill(2, '2026-12-01', { isPaid: true }), bill(3, '2026-12-05'),
  ]);
  expect(sorted.map(b => b.id)).toEqual([3, 1, 2]);
});

test('total em aberto do mês inclui atrasadas e ignora meses seguintes', () => {
  const total = openTotalThisMonth([
    bill(1, '2026-11-30'), bill(2, '2026-12-31', { amount: 50 }),
    bill(3, '2027-01-01'), bill(4, '2026-12-10', { isPaid: true }),
  ], today);
  expect(total).toBe(150);
});

test('lembretes um dia antes e no dia, sem os que já passaram', () => {
  const plans = planBillReminders([bill(3, '2026-12-10'), bill(4, '2026-12-09'), bill(5, '2026-12-20', { isPaid: true })], today);
  expect(plans.map(p => [p.id, p.at.toString()])).toEqual([
    [1_000_031, new Date(2026, 11, 9, 9).toString()],
    [1_000_032, new Date(2026, 11, 10, 9).toString()],
    [1_000_042, new Date(2026, 11, 9, 9).toString()],
  ]);
});
