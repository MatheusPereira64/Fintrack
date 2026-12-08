jest.mock('../src/i18n/config', () => ({
  __esModule: true,
  default: { language: 'pt-BR', t: (k: string, o?: Record<string, unknown>) => (o ? `${k} ${JSON.stringify(o)}` : k) },
}));
jest.mock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: {} }));
jest.mock('../src/services/DeviceService', () => ({ DeviceService: {} }));

import { planCardReminders } from '../src/services/ReminderService';

const card = (id: number, dueDay: number | null, invoiceAmount: number | null = null) => ({
  id, name: `Cartão ${id}`, type: 'credit_card', dueDay, invoiceAmount, balance: 0, color: '#000', createdAt: '', updatedAt: '',
}) as any;

test('agenda um aviso 3 dias antes e outro no dia, às 9h', () => {
  const plans = planCardReminders([card(4, 15, 1600)], new Date(2026, 11, 8, 10));

  expect(plans.map(p => [p.id, p.at.toString()])).toEqual([
    [41, new Date(2026, 11, 12, 9).toString()],
    [42, new Date(2026, 11, 15, 9).toString()],
  ]);
  expect(plans[0].body).toContain('beforeBodyAmount');
});

test('vencimento muito próximo: pula o aviso antecipado que já passou', () => {
  const plans = planCardReminders([card(4, 10)], new Date(2026, 11, 8, 10));
  expect(plans.map(p => p.id)).toEqual([42]);
  expect(plans[0].at).toEqual(new Date(2026, 11, 10, 9));
});

test('no dia do vencimento depois das 9h, agenda o mês seguinte', () => {
  const plans = planCardReminders([card(4, 8)], new Date(2026, 11, 8, 15));
  expect(plans.map(p => p.at)).toEqual([new Date(2027, 0, 5, 9), new Date(2027, 0, 8, 9)]);
});

test('ignora contas que não são cartão e cartões sem vencimento', () => {
  const plans = planCardReminders(
    [card(1, null), { ...card(2, 10), type: 'checking' }],
    new Date(2026, 11, 1),
  );
  expect(plans).toEqual([]);
});
