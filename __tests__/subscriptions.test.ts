jest.mock('../src/i18n/config', () => ({ __esModule: true, default: { language: 'pt-BR', t: (k: string) => k } }));

import { detectSubscriptions } from '../src/utils/subscriptions';
import { descriptionKey } from '../src/utils/descriptionKey';

let nextId = 1;
const tx = (date: string, amount: number, description: string) => ({
  id: nextId++, accountId: 1, date, amount, description, type: 'expense' as const,
  isRecurring: false, createdAt: date,
});
const TODAY = new Date(2026, 11, 8);

test('descriptionKey ignora números, símbolos, acentos e caixa', () => {
  expect(descriptionKey('UBER *TRIP 8821')).toBe('uber trip');
  expect(descriptionKey('Uber Trip 1234')).toBe('uber trip');
  expect(descriptionKey('Pão de Açúcar Loja 12 SP')).toBe('pao de acucar');
});

test('detecta assinatura mensal e aumento de preço', () => {
  const subs = detectSubscriptions([
    tx('2026-09-05', -39.9, 'NETFLIX.COM'),
    tx('2026-10-05', -39.9, 'NETFLIX.COM'),
    tx('2026-11-05', -44.9, 'NETFLIX.COM'),
    tx('2026-12-05', -44.9, 'Netflix.com'),
    tx('2026-11-10', -120, 'Supermercado'),
  ], TODAY);

  expect(subs).toHaveLength(1);
  expect(subs[0]).toMatchObject({ key: 'netflix com', amount: 44.9, previousAmount: 44.9, months: 4, increased: false });
});

test('marca aumento quando a última cobrança sobe', () => {
  const subs = detectSubscriptions([
    tx('2026-09-02', -21.9, 'Spotify'),
    tx('2026-10-02', -21.9, 'Spotify'),
    tx('2026-11-02', -21.9, 'Spotify'),
    tx('2026-12-02', -23.9, 'Spotify'),
  ], TODAY);

  expect(subs[0]).toMatchObject({ amount: 23.9, previousAmount: 21.9, increased: true });
});

test('ignora gastos de valores muito diferentes, poucos meses ou cancelados', () => {
  const subs = detectSubscriptions([
    // valores muito diferentes: não é assinatura
    tx('2026-09-01', -15, 'Padaria'), tx('2026-10-01', -80, 'Padaria'), tx('2026-11-01', -200, 'Padaria'),
    // só dois meses
    tx('2026-11-03', -30, 'Academia'), tx('2026-12-03', -30, 'Academia'),
    // parou de cobrar há meses
    tx('2026-05-01', -10, 'App antigo'), tx('2026-06-01', -10, 'App antigo'), tx('2026-07-01', -10, 'App antigo'),
  ], TODAY);

  expect(subs).toEqual([]);
});
