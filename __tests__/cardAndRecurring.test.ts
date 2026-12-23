/** Cartão, recorrência, captura e reset sobre um SQLite real com as migrations do app. */
import { openTestDatabase, TestDatabase } from '../test-utils/sqlite';

let mockDb: TestDatabase;
const mockStorage: Record<string, string> = {};
const mockNative = { ackNotification: jest.fn(async () => true), clearPendingNotifications: jest.fn(async () => true) };

jest.mock('react-native-sqlite-storage', () => ({
  __esModule: true,
  default: { enablePromise: jest.fn(), DEBUG: jest.fn(), openDatabase: async () => mockDb },
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => mockStorage[k] ?? null,
    setItem: async (k: string, v: string) => { mockStorage[k] = v; },
    getAllKeys: async () => Object.keys(mockStorage),
    removeMany: async (keys: string[]) => { for (const k of keys) delete mockStorage[k]; },
  },
}));
const mockUnlink = jest.fn(async (_path: string) => undefined);
jest.mock('react-native-fs', () => ({
  __esModule: true,
  default: {
    CachesDirectoryPath: '/cache',
    readDir: async () => ['FinTrack-backup-2026-12-01.json', 'outro.json'].map(name => ({ name, path: `/cache/${name}`, isFile: () => true })),
    unlink: (p: string) => mockUnlink(p),
  },
}));
jest.mock('../src/i18n/config', () => ({ __esModule: true, default: { language: 'pt-BR', t: (k: string) => k } }));

type Modules = ReturnType<typeof load>;
function load() {
  jest.resetModules();
  const { NativeModules } = require('react-native');
  NativeModules.NotificationModule = mockNative;
  return {
    db:       require('../src/database/db') as typeof import('../src/database/db'),
    accounts: require('../src/database/repositories/AccountRepository').AccountRepository as typeof import('../src/database/repositories/AccountRepository').AccountRepository,
    tx:       require('../src/database/repositories/TransactionRepository').TransactionRepository as typeof import('../src/database/repositories/TransactionRepository').TransactionRepository,
    networth: require('../src/services/AccountBalanceService').computeNetWorth as typeof import('../src/services/AccountBalanceService').computeNetWorth,
    cycle:    require('../src/services/CreditCardCycleService') as typeof import('../src/services/CreditCardCycleService'),
    recurring: require('../src/services/RecurringService') as typeof import('../src/services/RecurringService'),
    parser:   require('../src/modules/notifications/services/NotificationParser') as typeof import('../src/modules/notifications/services/NotificationParser'),
    reset:    require('../src/services/ResetService').ResetService as typeof import('../src/services/ResetService').ResetService,
  };
}
let m: Modules;

beforeEach(async () => {
  for (const k of Object.keys(mockStorage)) delete mockStorage[k];
  jest.clearAllMocks();
  mockDb = openTestDatabase();
  m = load();
  await m.db.getDatabase();
});
const wait = (ms: number) => new Promise<void>(resolve => { setTimeout(() => resolve(), ms); });
afterEach(async () => {
  jest.useRealTimers();
  // O Logger grava no banco sem ser aguardado.
  await wait(20);
});

const at = (iso: string) => jest.useFakeTimers({ now: new Date(`${iso}T12:00:00`), doNotFake: ['nextTick', 'setImmediate'] });
const conta = () => m.accounts.insert({ name: 'Nubank', type: 'checking', balance: 1000, color: '#000', bankName: 'Nubank' });
const cartao = (extra = {}) => m.accounts.insert({ name: 'Nubank Cartão', type: 'credit_card', balance: -500, invoiceAmount: 500, limit: 2000, color: '#000', bankName: 'Nubank', ...extra });
const total = async () => m.networth(await m.accounts.findAll());

test('compra no cartão aumenta a dívida e pagar a fatura não muda o patrimônio', async () => {
  const c = await conta();
  const k = await cartao();
  expect((await total()).total).toBe(500);

  const compra = await m.tx.insert({ accountId: k.id, date: '2026-12-10', amount: -300, description: 'Loja', type: 'expense' });
  expect(await total()).toMatchObject({ cardDebt: 800, total: 200 });
  expect((await m.accounts.findById(k.id))?.invoiceAmount).toBe(800);

  await m.tx.insertTransfer({ fromAccountId: c.id, toAccountId: k.id, amount: 800, date: '2026-12-11', description: 'Fatura' });
  expect(await total()).toEqual({ assets: 200, cardDebt: 0, total: 200 });
  expect((await m.accounts.findById(k.id))?.invoiceAmount).toBe(0);

  await m.tx.delete(compra.id);
  expect(await total()).toMatchObject({ cardDebt: 0 });
});

test('compra depois do fechamento fica fora da fatura que vence agora', async () => {
  at('2026-12-23');
  const k = await cartao({ closingDay: 20, dueDay: 28 });
  await m.tx.insert({ accountId: k.id, date: '2026-12-22', amount: -100, description: 'Nova', type: 'expense' });
  const card = (await m.accounts.findById(k.id))!;
  expect(m.cycle.resolveUsedLimit(card)).toBe(600);
  expect(m.cycle.resolveCurrentInvoice(card)).toBe(500);

  // Salvar o formulário sem mexer nos valores não altera nada.
  expect(m.cycle.cardValuesFromForm({ debt: 600, invoice: 500 }, card)).toEqual({});
  // Corrigir a fatura mostrada preserva a compra nova por fora dela.
  expect(m.cycle.cardValuesFromForm({ debt: 600, invoice: 450 }, card)).toEqual({ invoiceAmount: 550 });
  // Cartão novo: a dívida nunca é menor que a fatura.
  expect(m.cycle.cardValuesFromForm({ debt: 0, invoice: 300 })).toEqual({ balance: -300, invoiceAmount: 300 });
});

test('migration converte cartões e recorrências de versões anteriores', async () => {
  mockDb.exec(`
    INSERT INTO accounts (id, name, type, balance, informed_balance, used_limit, invoice_amount, color) VALUES
      (1, 'manual', 'credit_card', -50, -50, 300, NULL, '#000'),
      (2, 'fatura', 'credit_card', 0, 0, NULL, 1600, '#000'),
      (3, 'positivo', 'credit_card', 450, 450, NULL, NULL, '#000'),
      (4, 'conta', 'checking', 70, 80, NULL, NULL, '#000');
    INSERT INTO transactions (account_id, date, amount, description, type, is_recurring) VALUES
      (4, '2026-09-25', -900, 'Aluguel', 'expense', 1),
      (4, '2026-12-01', -900, 'Aluguel', 'expense', 1);
    DELETE FROM _migrations WHERE version = 10;`);
  for (let i = 0; i < 2; i++) {
    m = load();
    await m.db.getDatabase();
    expect(mockDb.all('SELECT balance FROM accounts ORDER BY id').map(r => r.balance)).toEqual([-300, -1600, -450, 70]);
    mockDb.exec('DELETE FROM _migrations WHERE version = 10');
  }
  expect(mockDb.all('SELECT informed_balance AS v FROM accounts WHERE id = 4')[0].v).toBe(80);
  expect(mockDb.all('SELECT DISTINCT recurring_day AS d FROM transactions').map(r => r.d)).toEqual([25]);
});

test('fatura digitada antes da atualização não perde as compras já lançadas', async () => {
  const hoje = new Date();
  const ontem = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - 1);
  const iso = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(hoje.getDate()).padStart(2, '0')}`;
  mockDb.exec(`
    INSERT INTO accounts (id, name, type, balance, invoice_amount, closing_day, due_day, color)
      VALUES (1, 'c', 'credit_card', 0, 1600, ${ontem.getDate()}, ${hoje.getDate()}, '#000');
    INSERT INTO transactions (account_id, date, amount, description, type, created_at)
      VALUES (1, '${iso}', -100, 'Antiga', 'expense', datetime('now', '-1 hour'));
    DELETE FROM _migrations WHERE version = 10;`);
  m = load();
  await m.db.getDatabase();
  expect(m.cycle.resolveCurrentInvoice((await m.accounts.findById(1))!)).toBe(1600);
  await m.tx.insert({ accountId: 1, date: iso, amount: -50, description: 'Nova', type: 'expense' });
  const card = (await m.accounts.findById(1))!;
  expect(m.cycle.resolveCurrentInvoice(card)).toBe(1600);
  expect(m.cycle.resolveUsedLimit(card)).toBe(1650);
});

test('o aviso só sai do disco depois de gravado, e volta se der erro', async () => {
  const { NativeModules, Platform } = require('react-native');
  Platform.OS = 'android';
  const aviso = (id: string, timestamp: number) => JSON.stringify({
    id, packageName: 'com.nu.production', title: 'Pix recebido', text: 'Você recebeu um Pix de R$ 100,00 de Ana', timestamp,
  });
  let fila = [aviso('a', 1), aviso('a', 1), aviso('b', 99999)];
  Object.assign(NativeModules.NotificationModule, {
    addListener: jest.fn(), removeListeners: jest.fn(), flushPendingNotifications: async () => fila,
  });
  const run = async () => {
    const { NotificationManager } = require('../src/services/NotificationManager');
    NotificationManager.start();
    await wait(200);
    NotificationManager.stop();
  };
  mockDb.exec('ALTER TABLE pending_reviews RENAME TO fora');
  await run();
  expect(mockNative.ackNotification).not.toHaveBeenCalled();

  mockDb.exec('ALTER TABLE fora RENAME TO pending_reviews');
  await run();
  expect(mockNative.ackNotification.mock.calls).toEqual([['a'], ['b']]);
  expect(mockDb.all('SELECT id FROM pending_reviews')).toHaveLength(2);
});

test('recorrência espera o dia, não adianta e volta ao dia original', async () => {
  const { dueOccurrences } = m.recurring;
  const aluguel = { date: '2026-11-25', recurringDay: 25 };
  expect(dueOccurrences(aluguel, new Date(2026, 11, 1))).toEqual([]);
  expect(dueOccurrences(aluguel, new Date(2026, 11, 25))).toEqual(['2026-12-25']);
  expect(dueOccurrences({ date: '2027-01-31', recurringDay: 31 }, new Date(2027, 2, 31))).toEqual(['2027-02-28', '2027-03-31']);
  expect(dueOccurrences({ date: '2027-02-28', recurringDay: 31 }, new Date(2027, 2, 31))).toEqual(['2027-03-31']);
});

test('processDue lança uma vez só e parar de repetir encerra a série', async () => {
  const c = await conta();
  const novo = await m.tx.insert({ accountId: c.id, date: '2026-11-25', amount: -900, description: 'Aluguel', type: 'expense', isRecurring: true });
  at('2026-12-24');
  expect(await m.recurring.RecurringService.processDue()).toBe(0);
  jest.setSystemTime(new Date('2026-12-26T12:00:00'));
  expect(await m.recurring.RecurringService.processDue()).toBe(1);
  expect(await m.recurring.RecurringService.processDue()).toBe(0);
  expect(mockDb.all('SELECT date, recurring_day AS d FROM transactions ORDER BY date')).toMatchObject([{ date: '2026-11-25', d: 25 }, { date: '2026-12-25', d: 25 }]);

  await m.tx.update(novo.id, { isRecurring: false });
  jest.setSystemTime(new Date('2027-01-26T12:00:00'));
  expect(await m.recurring.RecurringService.processDue()).toBe(0);
});

test('o mesmo aviso não entra duas vezes e recusa não vira revisão', async () => {
  const aviso = { packageName: 'com.nu.production', title: 'Compra aprovada', text: 'Compra no crédito aprovada: R$ 45,90 em IFOOD', timestamp: 1000 };
  expect((await m.parser.processNotification(aviso)).needsReview).toBe(true);
  expect(await m.parser.processNotification(aviso)).toMatchObject({ duplicate: true });
  expect((await m.parser.processNotification({ ...aviso, timestamp: 900000 })).needsReview).toBe(true);
  expect(await m.parser.processNotification({ ...aviso, text: 'Compra não aprovada R$ 99,00', title: 'Nubank' })).toMatchObject({ skipped: 'declined' });
  expect(mockDb.all('SELECT id FROM pending_reviews')).toHaveLength(2);
});

test('compra no crédito aceita vai para o cartão, mesmo trocando a categoria; Pix vai para a conta', async () => {
  const c = await conta();
  const k = await cartao();
  const compra = await m.parser.processNotification({ packageName: 'com.nu.production', title: 'Compra aprovada', text: 'Compra no crédito aprovada: R$ 45,90 em IFOOD', timestamp: 1000 });
  const pix = await m.parser.processNotification({ packageName: 'com.nu.production', title: 'Pix recebido', text: 'Você recebeu um Pix de R$ 100,00 de Ana', timestamp: 2000 });
  await m.parser.acceptPendingReview(compra.review!.id, { category: 'Alimentação' });
  await m.parser.acceptPendingReview(pix.review!.id);
  expect((await m.accounts.findById(k.id))?.balance).toBeCloseTo(-545.9);
  expect((await m.accounts.findById(c.id))?.balance).toBe(1100);
});

test('sem cartão do banco, a conta escolhida na revisão vale mais que a sugerida', async () => {
  const { findBankAccount, resolveAccount } = require('../src/modules/notifications/services/persistParsedTransaction') as typeof import('../src/modules/notifications/services/persistParsedTransaction');
  const poupanca = await m.accounts.insert({ name: 'Banco Inter', type: 'savings', balance: 1000, color: '#000', bankName: 'Banco Inter' });
  const compra = await m.parser.processNotification({ packageName: 'br.com.intermedium', title: 'Compra no crédito', text: 'Olá, Fulano. Você acaba de comprar R$ 50,00 em LOJA TESTE. A compra foi no crédito nacional, com o cartão final 0000.', timestamp: 1000 });
  expect(compra.review).toMatchObject({ proposedCategory: 'Compra Crédito', proposedAmount: -50 });
  const aviso = { bankName: 'Inter', category: 'Compra Crédito' };
  expect(resolveAccount([poupanca], aviso, 'br.com.intermedium')?.id).toBe(poupanca.id);
  expect(findBankAccount([poupanca], { bankName: 'Nubank' }, 'com.nu.production', false)).toBeUndefined();

  const k = await m.accounts.insert({ name: 'Outro cartão', type: 'credit_card', balance: 0, invoiceAmount: 0, limit: 500, color: '#000', bankName: 'Outro' });
  expect((await m.parser.acceptPendingReview(compra.review!.id, { accountId: 999 })).success).toBe(false);
  expect((await m.parser.acceptPendingReview(compra.review!.id, { accountId: k.id })).success).toBe(true);
  expect((await m.accounts.findById(k.id))?.balance).toBe(-50);
  expect((await m.accounts.findById(poupanca.id))?.balance).toBe(1000);
});

test('apagar tudo limpa todas as tabelas, preferências e avisos, e mantém o que é do app', async () => {
  const c = await conta();
  await m.tx.insert({ accountId: c.id, date: '2026-12-10', amount: -10, description: 'x', type: 'expense' });
  await m.parser.processNotification({ packageName: 'com.nu.production', title: 'Pix recebido', text: 'Você recebeu um Pix de R$ 100,00 de Ana', timestamp: 1 });
  mockDb.exec("INSERT INTO categories (name, color, is_system) VALUES ('Minha', '#000', 0)");
  const systemCategories = mockDb.all('SELECT id FROM categories WHERE is_system = 1').length;
  Object.assign(mockStorage, {
    '@fintrack:settings': JSON.stringify({ language: 'pt-BR', userName: 'Ana', onboardingCompleted: true, biometricEnabled: true }),
    '@fintrack/named-plans': '[1]', '@fintrack/plan/1': '{}', '@fintrack:language': 'pt-BR', 'de-outra-lib': '1',
  });

  await m.reset.resetAll();

  const tables = mockDb.all("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").map(r => r.name)
    .filter(n => !['_migrations', 'banks', 'categories', 'user_settings'].includes(n));
  expect(tables).toEqual(expect.arrayContaining(['pending_reviews', 'taught_patterns', 'category_rules', 'upcoming_payments', 'insights']));
  for (const t of tables) expect([t, mockDb.all(`SELECT * FROM "${t}"`).length]).toEqual([t, 0]);
  expect(systemCategories).toBeGreaterThan(20);
  expect(mockDb.all('SELECT id FROM categories')).toHaveLength(systemCategories);
  expect(mockStorage).toEqual({ '@fintrack:settings': JSON.stringify({ language: 'pt-BR' }), '@fintrack:language': 'pt-BR', 'de-outra-lib': '1' });
  expect(mockNative.clearPendingNotifications).toHaveBeenCalled();
  expect(mockUnlink.mock.calls).toEqual([['/cache/FinTrack-backup-2026-12-01.json']]);
  const { useSettingsStore } = require('../src/store/settingsStore');
  expect(useSettingsStore.getState().settings).toMatchObject({ onboardingCompleted: false, biometricEnabled: false, userName: undefined });
});

test('avisos que já esperavam revisão são relidos com o parser novo', async () => {
  const { PendingReviewRepository: fila } = require('../src/database/repositories/PendingReviewRepository') as typeof import('../src/database/repositories/PendingReviewRepository');
  const antigo = {
    packageName: 'com.nu.production', title: 'Compra no crédito aprovada', notificationTs: 1000,
    body: 'Compra de R$ 92,54 APROVADA em LOJA TESTE para o cartão com final 0000.',
    proposedType: 'expense' as const, proposedCategory: 'Compra Crédito', proposedAmount: -92.54,
    proposedDescription: 'Compra: crédito aprovada Compra no crédito aprovada Compra de', proposedBankName: 'Nubank',
  };
  const pendente = await fila.insert(antigo);
  const ignorado = await fila.insert({ ...antigo, notificationTs: 2000 });
  const ilegivel = await fila.insert({ ...antigo, notificationTs: 3000, title: 'Oi', body: 'sem valor', proposedDescription: 'Manter' });
  await fila.setStatus(ignorado.id, 'ignored');

  expect(await m.parser.refreshPendingReviews()).toBe(1);
  expect(await fila.findById(pendente.id)).toMatchObject({ proposedDescription: 'Compra: LOJA TESTE', proposedAmount: -92.54, status: 'pending' });
  expect((await fila.findById(ignorado.id))!.proposedDescription).toBe(antigo.proposedDescription);
  expect((await fila.findById(ilegivel.id))!.proposedDescription).toBe('Manter');
  expect(await m.parser.refreshPendingReviews()).toBe(0);
});

test('propaganda não entra nos não reconhecidos e a antiga sai da lista', async () => {
  const { UnrecognizedNotificationRepository: lista } = require('../src/database/repositories/UnrecognizedNotificationRepository') as typeof import('../src/database/repositories/UnrecognizedNotificationRepository');
  const aviso = (body: string, notificationTs: number) => ({ packageName: 'br.com.intermedium', title: 'Inter', body, notificationTs });
  const antigos = [];
  for (const [i, body] of ['Guarde dinheiro e veja render', 'Previdência a partir de R$ 100', 'Sua fatura vence amanhã', 'Movimentação de R$ 45,00 na conta', 'Conteúdo de notificação sensível oculto'].entries()) {
    antigos.push(await lista.insert(aviso(body, i + 1)));
  }
  expect(await m.parser.dismissOldAds()).toBe(3);
  expect(await m.parser.dismissOldAds()).toBe(0);
  const status = await Promise.all(antigos.map(async a => (await lista.findById(a.id))!.status));
  expect(status).toEqual(['dismissed', 'dismissed', 'dismissed', 'open', 'open']);

  const chega = (text: string, timestamp: number) => m.parser.processNotification({ packageName: 'br.com.intermedium', title: 'Inter', text, timestamp });
  expect(await chega('Seu dólar vale mais. Compre hoje!', 10)).toMatchObject({ ignored: true, skipped: 'ad' });
  expect((await chega('Movimentação de R$ 46,00 na conta', 11)).skipped).toBeUndefined();
  expect(await lista.countOpen()).toBe(3);
});

test('o status do monitoramento segue a permissão do Android', async () => {
  const { NativeModules, Platform } = require('react-native');
  Platform.OS = 'android';
  const permitido = jest.fn(async () => true);
  NativeModules.NotificationModule = { ...mockNative, hasNotificationPermission: permitido };
  const { NotificationManager } = require('../src/services/NotificationManager');
  const { useSettingsStore } = require('../src/store/settingsStore');
  const status = () => useSettingsStore.getState().settings.notificationPermissionGranted;

  expect(status()).toBe(false);
  await NotificationManager.syncPermission();
  expect(status()).toBe(true);
  permitido.mockResolvedValue(false);
  await NotificationManager.syncPermission();
  expect(status()).toBe(false);
});
