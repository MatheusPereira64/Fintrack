/**
 * Regras aprendidas: quando a pessoa escolhe a categoria de uma transação,
 * as próximas com a mesma descrição (descriptionKey) recebem essa categoria.
 */
import { getDatabase } from '../db';
import { descriptionKey } from '../../utils/descriptionKey';

export const CategoryRuleRepository = {
  async learn(description: string, categoryId: number): Promise<void> {
    const pattern = descriptionKey(description);
    if (!pattern) return;
    const db = await getDatabase();
    await db.executeSql(
      // INSERT OR REPLACE funciona até no SQLite antigo do Android 7 (sem UPSERT).
      `INSERT OR REPLACE INTO category_rules (pattern, category_id, updated_at)
       VALUES (?, ?, datetime('now'))`,
      [pattern, categoryId],
    );
  },

  async find(description: string): Promise<number | undefined> {
    const pattern = descriptionKey(description);
    if (!pattern) return undefined;
    const db = await getDatabase();
    const [r] = await db.executeSql(
      'SELECT category_id FROM category_rules WHERE pattern = ? LIMIT 1',
      [pattern],
    );
    return r.rows.length > 0 ? Number(r.rows.item(0).category_id) : undefined;
  },

  async forget(description: string): Promise<void> {
    const pattern = descriptionKey(description);
    if (!pattern) return;
    const db = await getDatabase();
    await db.executeSql('DELETE FROM category_rules WHERE pattern = ?', [pattern]);
  },
};
