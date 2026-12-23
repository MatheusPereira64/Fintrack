/**
 * SQLite de verdade (o do Node) com a mesma interface do react-native-sqlite-storage,
 * para rodar as migrations e os repositórios reais nos testes.
 */
declare const process: { getBuiltinModule(name: string): any };

export function openTestDatabase() {
  const { DatabaseSync } = process.getBuiltinModule('node:sqlite');
  const raw = new DatabaseSync(':memory:');

  const run = (sql: string, params: unknown[] = []) => {
    const values = params.map(p => (p === undefined ? null : typeof p === 'boolean' ? Number(p) : p));
    const stmt = raw.prepare(sql);
    let rows: any[] = [];
    let insertId = 0;
    if (/^\s*(select|pragma)/i.test(sql)) rows = stmt.all(...values);
    else insertId = Number(stmt.run(...values).lastInsertRowid);
    return { rows: { length: rows.length, item: (i: number) => rows[i] }, insertId };
  };

  return {
    executeSql: async (sql: string, params?: unknown[]) => [run(sql, params)] as any,
    transaction: async (fn: (tx: any) => void) => {
      raw.exec('BEGIN');
      try {
        fn({ executeSql: (sql: string, params?: unknown[]) => { run(sql, params); } });
        raw.exec('COMMIT');
      } catch (e) {
        raw.exec('ROLLBACK');
        throw e;
      }
    },
    all: (sql: string, ...params: unknown[]): any[] => run(sql, params).rows.length
      ? raw.prepare(sql).all(...params) : [],
    exec: (sql: string) => raw.exec(sql),
  };
}

export type TestDatabase = ReturnType<typeof openTestDatabase>;
