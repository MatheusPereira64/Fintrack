/**
 * Marca quais linhas de um extrato importado já existem no app (mesma data e
 * mesmo valor). Cada transação existente só "consome" uma linha, para que duas
 * compras iguais no mesmo dia não sumam juntas.
 */
export function findImportDuplicates(
  candidates: Array<{ date: string; amount: number }>,
  existing:   Array<{ date: string; amount: number }>,
): Set<number> {
  const key = (date: string, amount: number) => `${date.slice(0, 10)}|${Math.round(amount * 100)}`;
  const pool = new Map<string, number>();
  for (const tx of existing) {
    const k = key(tx.date, tx.amount);
    pool.set(k, (pool.get(k) ?? 0) + 1);
  }
  const duplicates = new Set<number>();
  candidates.forEach((c, i) => {
    const k = key(c.date, c.amount);
    const left = pool.get(k) ?? 0;
    if (left > 0) {
      duplicates.add(i);
      pool.set(k, left - 1);
    }
  });
  return duplicates;
}

/** Intervalo [início, fim) que cobre todas as datas, para buscar só o necessário. */
export function dateSpan(dates: string[]): { start: string; end: string } | null {
  if (!dates.length) return null;
  const sorted = dates.map(d => d.slice(0, 10)).sort();
  const last = new Date(`${sorted[sorted.length - 1]}T12:00:00`);
  last.setDate(last.getDate() + 1);
  const end = `${last.getFullYear()}-${String(last.getMonth() + 1).padStart(2, '0')}-${String(last.getDate()).padStart(2, '0')}`;
  return { start: sorted[0], end };
}
