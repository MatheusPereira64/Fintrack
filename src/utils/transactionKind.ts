import { Transaction, TransactionType } from '../models/types';

/**
 * Tipos que movem saldo mas não são receita nem despesa: o ajuste de saldo e a
 * transferência entre contas. Ficam fora dos totais, gráficos e orçamentos.
 */
export const NEUTRAL_TYPES: TransactionType[] = ['adjustment', 'transfer'];

/** Trecho SQL para "type NOT IN (...)". */
export const NEUTRAL_TYPES_SQL = `('${NEUTRAL_TYPES.join("','")}')`;

export function isNeutralType(type: TransactionType | undefined): boolean {
  return type !== undefined && NEUTRAL_TYPES.includes(type);
}

export function isNeutral(tx: Pick<Transaction, 'type'>): boolean {
  return isNeutralType(tx.type);
}
