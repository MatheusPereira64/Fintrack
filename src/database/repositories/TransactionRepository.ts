import { getDatabase } from '../db';
import { Transaction, InsertTransaction } from '../../models/types';
import { CategoryRuleRepository } from './CategoryRuleRepository';
import { descriptionKey } from '../../utils/descriptionKey';

const TX_COLS = `id, account_id, category_id, cost_center_id, date, amount, description,
  type, is_recurring, installment_current, installment_total,
  tags, bank_name, source_notification, created_at`;

export const MONTH_PAGE_SIZE = 500;
export const MONTH_HARD_CAP = 2000;
export const SEARCH_LIMIT = 500;

export interface TransactionSearch {
  query?:      string;
  categoryId?: number;
  bankName?:   string;
  minAmount?:  number;
  maxAmount?:  number;
}

function rowToTransaction(r: any): Transaction {
  return {
    id:                 r.id,
    accountId:          r.account_id,
    categoryId:         r.category_id ?? undefined,
    costCenterId:       r.cost_center_id ?? undefined,
    date:               r.date,
    amount:             r.amount,
    description:        r.description,
    type:               r.type,
    isRecurring:        r.is_recurring === 1,
    installmentCurrent: r.installment_current ?? null,
    installmentTotal:   r.installment_total ?? null,
    tags:               r.tags ? JSON.parse(r.tags) : [],
    bankName:           r.bank_name ?? undefined,
    sourceNotification: r.source_notification ?? undefined,
    createdAt:          r.created_at,
  };
}

function monthRange(year: number, month: number): { start: string; end: string } {
  const start = `${year}-${String(month).padStart(2, '0')}-01`;
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear  = month === 12 ? year + 1 : year;
  const end = `${nextYear}-${String(nextMonth).padStart(2, '0')}-01`;
  return { start, end };
}

function collectRows(r: { rows: { length: number; item: (i: number) => any } }): Transaction[] {
  const rows: Transaction[] = [];
  for (let i = 0; i < r.rows.length; i++) rows.push(rowToTransaction(r.rows.item(i)));
  return rows;
}

export const TransactionRepository = {

  async findAll(limit = 200, offset = 0): Promise<Transaction[]> {
    const db = await getDatabase();
    const [r] = await db.executeSql(
      `SELECT ${TX_COLS} FROM transactions ORDER BY date DESC, id DESC LIMIT ? OFFSET ?`,
      [limit, offset],
    );
    return collectRows(r);
  },

  async findByMonth(
    year: number,
    month: number,
    limit = MONTH_HARD_CAP,
    offset = 0,
  ): Promise<Transaction[]> {
    const db = await getDatabase();
    const { start, end } = monthRange(year, month);
    const [r] = await db.executeSql(
      `SELECT ${TX_COLS} FROM transactions
       WHERE date >= ? AND date < ?
       ORDER BY date DESC, id DESC
       LIMIT ? OFFSET ?`,
      [start, end, limit, offset],
    );
    return collectRows(r);
  },

  async findByMonthRange(
    startYear: number, startMonth: number,
    endYear: number,   endMonth: number,
  ): Promise<Transaction[]> {
    const db = await getDatabase();
    const start = `${startYear}-${String(startMonth).padStart(2, '0')}-01`;
    const { end } = monthRange(endYear, endMonth);
    const [r] = await db.executeSql(
      `SELECT ${TX_COLS} FROM transactions
       WHERE date >= ? AND date < ?
       ORDER BY date DESC, id DESC
       LIMIT ?`,
      [start, end, MONTH_HARD_CAP],
    );
    return collectRows(r);
  },

  /** Busca em todo o histórico, não só no mês aberto. Mais recentes primeiro. */
  async search(filters: TransactionSearch, limit = SEARCH_LIMIT): Promise<Transaction[]> {
    const db = await getDatabase();
    const where: string[] = [];
    const params: unknown[] = [];
    const query = filters.query?.trim();
    if (query) {
      // "!" escapa % e _ digitados pelo usuário, que no LIKE seriam curingas.
      const like = `%${query.replace(/[!%_]/g, c => `!${c}`)}%`;
      where.push("(description LIKE ? ESCAPE '!' OR bank_name LIKE ? ESCAPE '!')");
      params.push(like, like);
    }
    if (filters.categoryId !== undefined) { where.push('category_id = ?'); params.push(filters.categoryId); }
    if (filters.bankName)                 { where.push('bank_name = ?');   params.push(filters.bankName); }
    if (filters.minAmount !== undefined)  { where.push('ABS(amount) >= ?'); params.push(filters.minAmount); }
    if (filters.maxAmount !== undefined)  { where.push('ABS(amount) <= ?'); params.push(filters.maxAmount); }

    const [r] = await db.executeSql(
      `SELECT ${TX_COLS} FROM transactions
       ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
       ORDER BY date DESC, id DESC LIMIT ?`,
      [...params, limit] as any[],
    );
    return collectRows(r);
  },

  async findById(id: number): Promise<Transaction | null> {
    const db = await getDatabase();
    const [r] = await db.executeSql(
      `SELECT ${TX_COLS} FROM transactions WHERE id = ? LIMIT 1`, [id],
    );
    if (r.rows.length === 0) return null;
    return rowToTransaction(r.rows.item(0));
  },

  async findByAccount(accountId: number, limit = 100): Promise<Transaction[]> {
    const db = await getDatabase();
    const [r] = await db.executeSql(
      `SELECT ${TX_COLS} FROM transactions WHERE account_id = ? ORDER BY date DESC LIMIT ?`,
      [accountId, limit],
    );
    return collectRows(r);
  },

  /** Última ocorrência de cada transação recorrente (description + account). */
  async findRecurringTemplates(): Promise<Transaction[]> {
    const db = await getDatabase();
    const [r] = await db.executeSql(
      `SELECT ${TX_COLS} FROM transactions
       WHERE is_recurring = 1 AND id IN (
         SELECT MAX(id) FROM transactions WHERE is_recurring = 1 GROUP BY description, account_id
       )`,
    );
    return collectRows(r);
  },

  async insert(data: InsertTransaction): Promise<Transaction> {
    const db = await getDatabase();
    // Sem categoria escolhida: usa a que a pessoa já deu a descrições iguais.
    if (data.categoryId == null && data.type !== 'adjustment') {
      const learned = await CategoryRuleRepository.find(data.description).catch(() => undefined);
      if (learned !== undefined) data = { ...data, categoryId: learned };
    }
    const tags = data.tags?.length ? JSON.stringify(data.tags) : null;

    const [r] = await db.executeSql(
      `INSERT INTO transactions
        (account_id, category_id, cost_center_id, date, amount, description,
         type, is_recurring, installment_current, installment_total,
         tags, bank_name, source_notification)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.accountId,
        data.categoryId ?? null,
        data.costCenterId ?? null,
        data.date,
        data.amount,
        data.description,
        data.type,
        data.isRecurring ? 1 : 0,
        data.installmentCurrent ?? null,
        data.installmentTotal ?? null,
        tags,
        data.bankName ?? null,
        data.sourceNotification ?? null,
      ],
    );

    await db.executeSql(
      `UPDATE accounts SET balance = balance + ?, updated_at = datetime('now') WHERE id = ?`,
      [data.amount, data.accountId],
    );

    const inserted = await this.findById(r.insertId);
    if (!inserted) throw new Error('Failed to insert transaction');
    return inserted;
  },

  async update(id: number, data: Partial<InsertTransaction>): Promise<void> {
    const db = await getDatabase();
    const current = await this.findById(id);
    if (!current) throw new Error(`Transaction ${id} not found`);

    const newAmount = data.amount ?? current.amount;
    const newAccountId = data.accountId ?? current.accountId;
    const adjustBalance = (delta: number, accountId: number) => db.executeSql(
      `UPDATE accounts SET balance = balance + ?, updated_at = datetime('now') WHERE id = ?`,
      [delta, accountId],
    );

    if (newAccountId !== current.accountId) {
      // Trocou de conta: o valor antigo sai da conta antiga e o novo entra na nova.
      await adjustBalance(-current.amount, current.accountId);
      await adjustBalance(newAmount, newAccountId);
    } else if (newAmount !== current.amount) {
      await adjustBalance(newAmount - current.amount, current.accountId);
    }

    const fields: string[] = [];
    const values: unknown[] = [];

    if (newAccountId !== current.accountId) { fields.push('account_id = ?'); values.push(newAccountId); }

    if (data.description         !== undefined) { fields.push('description = ?'); values.push(data.description); }
    if (data.amount              !== undefined) { fields.push('amount = ?');      values.push(data.amount); }
    if (data.categoryId          !== undefined) { fields.push('category_id = ?'); values.push(data.categoryId); }
    if (data.date                !== undefined) { fields.push('date = ?');        values.push(data.date); }
    if (data.type                !== undefined) { fields.push('type = ?');        values.push(data.type); }
    if (data.tags                !== undefined) { fields.push('tags = ?');        values.push(JSON.stringify(data.tags)); }
    if (data.isRecurring         !== undefined) { fields.push('is_recurring = ?');values.push(data.isRecurring ? 1 : 0); }
    if (data.installmentCurrent  !== undefined) { fields.push('installment_current = ?'); values.push(data.installmentCurrent); }
    if (data.installmentTotal    !== undefined) { fields.push('installment_total = ?');   values.push(data.installmentTotal); }

    if (fields.length === 0) return;
    values.push(id);
    await db.executeSql(`UPDATE transactions SET ${fields.join(', ')} WHERE id = ?`, values as any[]);

    // Categoria escolhida à mão vira regra para as próximas transações iguais.
    if (data.categoryId != null && data.categoryId !== current.categoryId && current.type !== 'adjustment') {
      await CategoryRuleRepository.learn(data.description ?? current.description, data.categoryId).catch(() => undefined);
    }
  },

  async delete(id: number): Promise<void> {
    const db = await getDatabase();
    const tx = await this.findById(id);
    if (tx) {
      await db.executeSql(
        `UPDATE accounts SET balance = balance - ?, updated_at = datetime('now') WHERE id = ?`,
        [tx.amount, tx.accountId],
      );
    }
    await db.executeSql('DELETE FROM transactions WHERE id = ?', [id]);
  },

  async sumByMonth(year: number, month: number): Promise<{ income: number; expense: number }> {
    const db = await getDatabase();
    const { start, end } = monthRange(year, month);
    const [r] = await db.executeSql(
      `SELECT
        COALESCE(SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END), 0)    as income,
        COALESCE(SUM(CASE WHEN amount < 0 THEN ABS(amount) ELSE 0 END), 0) as expense
       FROM transactions WHERE date >= ? AND date < ? AND type != 'adjustment'`,
      [start, end],
    );
    const row = r.rows.item(0);
    return { income: row.income, expense: row.expense };
  },

  async spendingByCategory(
    year: number, month: number,
  ): Promise<Array<{ categoryId: number; name: string; total: number; color: string; icon: string }>> {
    const db = await getDatabase();
    const { start, end } = monthRange(year, month);
    const [r] = await db.executeSql(
      `SELECT t.category_id, COALESCE(c.name,'Sem categoria') as name,
              COALESCE(c.color,'#6B7280') as color,
              COALESCE(c.icon,'📦') as icon,
              SUM(ABS(t.amount)) as total
       FROM transactions t
       LEFT JOIN categories c ON t.category_id = c.id
       WHERE t.date >= ? AND t.date < ? AND t.amount < 0 AND t.type != 'adjustment'
       GROUP BY t.category_id ORDER BY total DESC`,
      [start, end],
    );
    const rows = [];
    for (let i = 0; i < r.rows.length; i++) {
      const row = r.rows.item(i);
      rows.push({ categoryId: row.category_id, name: row.name, color: row.color, icon: row.icon, total: row.total });
    }
    return rows;
  },

  async monthlyTotals(
    lastNMonths = 6,
  ): Promise<Array<{ year: number; month: number; income: number; expense: number }>> {
    const db = await getDatabase();
    const now = new Date();
    const startDate = new Date(now.getFullYear(), now.getMonth() - (lastNMonths - 1), 1);
    const start = `${startDate.getFullYear()}-${String(startDate.getMonth() + 1).padStart(2, '0')}-01`;
    const endMonth = now.getMonth() === 11 ? 1 : now.getMonth() + 2;
    const endYear  = now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear();
    const end = `${endYear}-${String(endMonth).padStart(2, '0')}-01`;

    const [r] = await db.executeSql(
      `SELECT CAST(strftime('%Y', date) AS INTEGER) as y,
              CAST(strftime('%m', date) AS INTEGER) as m,
              COALESCE(SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END), 0) as income,
              COALESCE(SUM(CASE WHEN amount < 0 THEN ABS(amount) ELSE 0 END), 0) as expense
       FROM transactions
       WHERE date >= ? AND date < ? AND type != 'adjustment'
       GROUP BY y, m`,
      [start, end],
    );

    const byKey = new Map<string, { income: number; expense: number }>();
    for (let i = 0; i < r.rows.length; i++) {
      const row = r.rows.item(i);
      byKey.set(`${row.y}-${row.m}`, { income: row.income, expense: row.expense });
    }

    const results = [];
    for (let i = lastNMonths - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const year  = d.getFullYear();
      const month = d.getMonth() + 1;
      const sums  = byKey.get(`${year}-${month}`) ?? { income: 0, expense: 0 };
      results.push({ year, month, ...sums });
    }
    return results;
  },

  async countByMonth(year: number, month: number): Promise<number> {
    const db = await getDatabase();
    const { start, end } = monthRange(year, month);
    const [r] = await db.executeSql(
      `SELECT COUNT(*) as total FROM transactions WHERE date >= ? AND date < ?`,
      [start, end],
    );
    return r.rows.item(0).total;
  },

  async countAutoByMonth(year: number, month: number): Promise<number> {
    const db = await getDatabase();
    const { start, end } = monthRange(year, month);
    const [r] = await db.executeSql(
      `SELECT COUNT(*) as total FROM transactions
       WHERE date >= ? AND date < ?
         AND source_notification IS NOT NULL
         AND source_notification != ''`,
      [start, end],
    );
    return r.rows.item(0).total;
  },

  /** Compras parceladas ainda em aberto (parcela atual < total). */
  /** Parcelas em aberto de todas as contas (para a projeção dos próximos meses). */
  async findAllOpenInstallments(limit = 500): Promise<Transaction[]> {
    const db = await getDatabase();
    const [r] = await db.executeSql(
      `SELECT ${TX_COLS} FROM transactions
       WHERE installment_total IS NOT NULL
         AND installment_total > 1
         AND installment_current IS NOT NULL
         AND installment_current < installment_total
       ORDER BY date DESC, id DESC
       LIMIT ?`,
      [limit],
    );
    return collectRows(r);
  },

  /** Despesas desde uma data (AAAA-MM-DD), sem ajustes, para detectar assinaturas. */
  async findExpensesSince(start: string, limit = 3000): Promise<Transaction[]> {
    const db = await getDatabase();
    const [r] = await db.executeSql(
      `SELECT ${TX_COLS} FROM transactions
       WHERE date >= ? AND amount < 0 AND type != 'adjustment'
       ORDER BY date ASC, id ASC
       LIMIT ?`,
      [start, limit],
    );
    return collectRows(r);
  },

  /** Soma de tudo que entrou e saiu (com ajustes) em cada mês desde uma data. */
  async netFlowByMonth(start: string): Promise<Array<{ year: number; month: number; net: number }>> {
    const db = await getDatabase();
    const [r] = await db.executeSql(
      `SELECT CAST(strftime('%Y', date) AS INTEGER) as y,
              CAST(strftime('%m', date) AS INTEGER) as m,
              COALESCE(SUM(amount), 0) as net
       FROM transactions WHERE date >= ?
       GROUP BY y, m`,
      [start],
    );
    const rows: Array<{ year: number; month: number; net: number }> = [];
    for (let i = 0; i < r.rows.length; i++) {
      const row = r.rows.item(i);
      rows.push({ year: row.y, month: row.m, net: row.net });
    }
    return rows;
  },

  /** Transações sem categoria com a mesma descrição-chave (para aplicar uma regra nova). */
  async findUncategorizedLike(description: string, excludeId?: number): Promise<Transaction[]> {
    const key = descriptionKey(description);
    if (!key) return [];
    const firstWord = key.split(' ')[0];
    const db = await getDatabase();
    const [r] = await db.executeSql(
      `SELECT ${TX_COLS} FROM transactions
       WHERE category_id IS NULL AND type != 'adjustment' AND LOWER(description) LIKE ?
       LIMIT 500`,
      [`%${firstWord}%`],
    );
    return collectRows(r).filter(tx => tx.id !== excludeId && descriptionKey(tx.description) === key);
  },

  async findOpenInstallments(accountId: number, limit = 200): Promise<Transaction[]> {
    const db = await getDatabase();
    const [r] = await db.executeSql(
      `SELECT ${TX_COLS} FROM transactions
       WHERE account_id = ?
         AND installment_total IS NOT NULL
         AND installment_total > 1
         AND installment_current IS NOT NULL
         AND installment_current < installment_total
       ORDER BY date DESC, id DESC
       LIMIT ?`,
      [accountId, limit],
    );
    return collectRows(r);
  },
};
