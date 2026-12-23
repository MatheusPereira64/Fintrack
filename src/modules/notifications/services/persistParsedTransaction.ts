/**
 * Persiste uma transação parseada no SQLite (após aceite na fila de revisão).
 */
import { ParsedTransaction, Transaction, Account } from '../../../models/types';
import { TransactionRepository } from '../../../database/repositories/TransactionRepository';
import { CategoryRepository } from '../../../database/repositories/CategoryRepository';
import { getAccountsCached } from '../../../services/accountCache';
import { getBankConfig, normalizeBankName } from './BankRegistry';
import { CategoryRuleRepository } from '../../../database/repositories/CategoryRuleRepository';
import { toLocalISODate } from '../../../utils/date';

export const CARD_PURCHASE_CATEGORY = 'Compra Crédito';

/**
 * Conta do banco que enviou o aviso. Quando há conta e cartão do mesmo banco,
 * compra no crédito vai para o cartão e o resto vai para a conta.
 */
export function resolveAccount(
  accounts: Account[],
  parsed: ParsedTransaction,
  packageName: string,
  onCard = parsed.category === CARD_PURCHASE_CATEGORY,
): Account | undefined {
  const isPreferred = (a: Account) => (a.type === 'credit_card') === onCard;
  const byPreference = [...accounts.filter(isPreferred), ...accounts.filter(a => !isPreferred(a))];
  const bankFromPkg = getBankConfig(packageName)?.name;
  const targets = [parsed.bankName, bankFromPkg].filter(Boolean) as string[];

  for (const target of targets) {
    const norm = normalizeBankName(target);
    const match = byPreference.find(a => {
      if (!a.bankName && !a.name) return false;
      const byBank = a.bankName ? normalizeBankName(a.bankName) : '';
      const byName = normalizeBankName(a.name);
      return (
        byBank === norm
        || byName === norm
        || (byBank && (byBank.includes(norm) || norm.includes(byBank)))
        || byName.includes(norm)
        || a.bankName?.toLowerCase().includes(target.toLowerCase())
      );
    });
    if (match) return match;
  }

  const withBank = accounts.filter(a => a.bankName);
  if (withBank.length === 1) return withBank[0];
  return accounts[0];
}

export interface PersistResult {
  inserted: Transaction;
  categoryId?: number;
}

export async function persistParsedTransaction(
  parsed: ParsedTransaction,
  opts: {
    packageName: string;
    title: string;
    text: string;
    timestamp: number;
    onCard?: boolean;
  },
): Promise<PersistResult> {
  const accounts = await getAccountsCached();
  if (accounts.length === 0) {
    throw new Error('Nenhuma conta cadastrada');
  }

  const account = resolveAccount(accounts, parsed, opts.packageName, opts.onCard);
  if (!account) {
    throw new Error('Nenhuma conta cadastrada');
  }

  // A categoria que a pessoa já escolheu para essa descrição vale mais que o palpite do parser.
  const learned = await CategoryRuleRepository.find(parsed.description).catch(() => undefined);
  const category = learned === undefined ? await CategoryRepository.findByName(parsed.category) : undefined;
  const categoryId = learned ?? category?.id;
  // Data local: toISOString jogaria um Pix das 22h para o dia seguinte no Brasil.
  const date = toLocalISODate(new Date(opts.timestamp));

  const inserted = await TransactionRepository.insert({
    accountId:          account.id,
    categoryId,
    date,
    amount:             parsed.amount,
    description:        parsed.description,
    type:               parsed.type,
    isRecurring:        false,
    installmentCurrent: parsed.installmentCurrent ?? null,
    installmentTotal:   parsed.installmentTotal ?? null,
    bankName:           parsed.bankName,
    sourceNotification: `${opts.title} | ${opts.text}`,
  });

  return { inserted, categoryId };
}
