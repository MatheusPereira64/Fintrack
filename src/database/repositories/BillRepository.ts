import { getDatabase } from '../db';
import { InsertUpcomingPayment, UpcomingPayment } from '../../models/types';

const COLS = 'id, title, amount, due_date, is_paid, recurring_interval, category_id, account_id';

function rowToBill(r: any): UpcomingPayment {
  return {
    id:                r.id,
    title:             r.title,
    amount:            r.amount,
    dueDate:           r.due_date,
    isPaid:            r.is_paid === 1,
    recurringInterval: r.recurring_interval ?? undefined,
    categoryId:        r.category_id ?? undefined,
    accountId:         r.account_id ?? undefined,
  };
}

/** Contas a pagar (boletos, aluguel, luz...). Usa a tabela upcoming_payments. */
export const BillRepository = {
  async findAll(): Promise<UpcomingPayment[]> {
    const db = await getDatabase();
    const [r] = await db.executeSql(`SELECT ${COLS} FROM upcoming_payments ORDER BY due_date ASC, id ASC`);
    const rows: UpcomingPayment[] = [];
    for (let i = 0; i < r.rows.length; i++) rows.push(rowToBill(r.rows.item(i)));
    return rows;
  },

  async findById(id: number): Promise<UpcomingPayment | null> {
    const db = await getDatabase();
    const [r] = await db.executeSql(`SELECT ${COLS} FROM upcoming_payments WHERE id = ? LIMIT 1`, [id]);
    return r.rows.length ? rowToBill(r.rows.item(0)) : null;
  },

  async insert(data: InsertUpcomingPayment): Promise<UpcomingPayment> {
    const db = await getDatabase();
    const [r] = await db.executeSql(
      `INSERT INTO upcoming_payments (title, amount, due_date, is_paid, recurring_interval, category_id, account_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        data.title, Math.abs(data.amount), data.dueDate, data.isPaid ? 1 : 0,
        data.recurringInterval ?? null, data.categoryId ?? null, data.accountId ?? null,
      ],
    );
    const bill = await this.findById(r.insertId);
    if (!bill) throw new Error('Failed to insert bill');
    return bill;
  },

  async update(id: number, data: Partial<InsertUpcomingPayment>): Promise<void> {
    const map: Array<[keyof InsertUpcomingPayment, string, (v: any) => unknown]> = [
      ['title', 'title', v => v],
      ['amount', 'amount', v => Math.abs(v)],
      ['dueDate', 'due_date', v => v],
      ['isPaid', 'is_paid', v => (v ? 1 : 0)],
      ['recurringInterval', 'recurring_interval', v => v ?? null],
      ['categoryId', 'category_id', v => v ?? null],
      ['accountId', 'account_id', v => v ?? null],
    ];
    const fields: string[] = [];
    const values: unknown[] = [];
    for (const [key, col, conv] of map) {
      if (key in data) { fields.push(`${col} = ?`); values.push(conv(data[key])); }
    }
    if (!fields.length) return;
    const db = await getDatabase();
    await db.executeSql(`UPDATE upcoming_payments SET ${fields.join(', ')} WHERE id = ?`, [...values, id] as any[]);
  },

  async delete(id: number): Promise<void> {
    const db = await getDatabase();
    await db.executeSql('DELETE FROM upcoming_payments WHERE id = ?', [id]);
  },
};
