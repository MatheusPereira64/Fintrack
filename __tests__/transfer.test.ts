/**
 * Transferência entre contas: sai de uma, entra na outra, os dois lados ficam
 * ligados e apagar um apaga os dois, devolvendo os saldos.
 */
const mockCalls: Array<{ sql: string; params: any[] }> = [];
const mockRows = new Map<number, any>();
const mockState = { nextId: 100 };

const mockRow = (id: number, accountId: number, amount: number, peer: number | null = null) => ({
  id, account_id: accountId, category_id: null, cost_center_id: null, date: '2026-12-08',
  amount, description: 'Pagar fatura', type: 'transfer', is_recurring: 0,
  installment_current: null, installment_total: null, tags: null, bank_name: null,
  source_notification: null, transfer_peer_id: peer, created_at: '2026-12-08',
});

jest.mock('../src/database/db', () => ({
  getDatabase: async () => ({
    executeSql: async (sql: string, params: any[] = []) => {
      const flat = sql.replace(/\s+/g, ' ').trim();
      mockCalls.push({ sql: flat, params });
      if (flat.startsWith('INSERT INTO transactions')) {
        const id = mockState.nextId++;
        mockRows.set(id, mockRow(id, params[0], params[4]));
        return [{ rows: { length: 0, item: () => null }, insertId: id }];
      }
      if (flat.startsWith('UPDATE transactions SET transfer_peer_id')) {
        mockRows.get(params[1]).transfer_peer_id = params[0];
      }
      if (flat.startsWith('DELETE FROM transactions')) mockRows.delete(params[0]);
      const found = /FROM transactions WHERE id = \?/.test(flat) && mockRows.has(params[0]) ? [mockRows.get(params[0])] : [];
      return [{ rows: { length: found.length, item: (i: number) => found[i] }, insertId: 0 }];
    },
  }),
}));
jest.mock('../src/database/repositories/CategoryRuleRepository', () => ({
  CategoryRuleRepository: { find: jest.fn(async () => undefined), learn: jest.fn() },
}));

import { TransactionRepository } from '../src/database/repositories/TransactionRepository';
import { CategoryRuleRepository } from '../src/database/repositories/CategoryRuleRepository';

const balanceMoves = () => mockCalls.filter(c => c.sql.startsWith('UPDATE accounts SET balance')).map(c => [c.params[0], c.params[2]]);

beforeEach(() => { mockCalls.length = 0; mockRows.clear(); mockState.nextId = 100; });

test('cria os dois lados ligados e move o saldo das duas contas', async () => {
  const [out, inc] = await TransactionRepository.insertTransfer({
    fromAccountId: 1, toAccountId: 2, amount: 800, date: '2026-12-08', description: 'Pagar fatura',
  });
  expect(out.amount).toBe(-800);
  expect(inc.amount).toBe(800);
  expect(out.transferPeerId).toBe(inc.id);
  expect(inc.transferPeerId).toBe(out.id);
  expect(balanceMoves()).toEqual([[-800, 1], [800, 2]]);
  // Transferência não aprende nem aplica categoria.
  expect(CategoryRuleRepository.find).not.toHaveBeenCalled();
});

test('apagar um lado apaga os dois e devolve os saldos', async () => {
  const [out] = await TransactionRepository.insertTransfer({
    fromAccountId: 1, toAccountId: 2, amount: 800, date: '2026-12-08', description: 'Pagar fatura',
  });
  mockCalls.length = 0;
  const removed = await TransactionRepository.delete(out.id);
  expect(removed.sort()).toEqual([100, 101]);
  expect(balanceMoves()).toEqual([[800, 1], [-800, 2]]);
  expect(mockRows.size).toBe(0);
});

test('não transfere para a mesma conta', async () => {
  await expect(TransactionRepository.insertTransfer({
    fromAccountId: 1, toAccountId: 1, amount: 10, date: '2026-12-08', description: 'x',
  })).rejects.toThrow();
});
