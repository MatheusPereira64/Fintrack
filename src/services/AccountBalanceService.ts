import { AccountRepository } from '../database/repositories/AccountRepository';
import { TransactionRepository } from '../database/repositories/TransactionRepository';
import i18n from '../i18n/config';
import { toLocalISODate } from '../utils/date';
import { resolveUsedLimit } from './CreditCardCycleService';
import { Account } from '../models/types';

/** Ajusta o saldo calculado para bater com o saldo informado (cria transação de ajuste). */
export async function reconcileAccountBalance(
  accountId: number,
  targetInformedBalance: number,
): Promise<void> {
  const account = await AccountRepository.findById(accountId);
  if (!account) throw new Error(i18n.t('accountBalance.notFound'));

  const diff = targetInformedBalance - account.balance;

  if (Math.abs(diff) >= 0.01) {
    await TransactionRepository.insert({
      accountId,
      // Data local (toISOString adiantaria o dia à noite) e tipo próprio, para o
      // ajuste não contar como receita ou despesa do mês.
      date:        toLocalISODate(),
      amount:      diff,
      description: i18n.t('accountBalance.adjustmentDescription'),
      type:        'adjustment',
      isRecurring: false,
    });
  }

  await AccountRepository.update(accountId, {
    informedBalance: targetInformedBalance,
  });
}

/** Atualiza apenas o saldo informado (sem alterar o calculado). */
export async function setInformedBalance(
  accountId: number,
  informedBalance: number,
): Promise<void> {
  await AccountRepository.update(accountId, { informedBalance });
}

export function hasBalanceDivergence(account: {
  balance: number;
  informedBalance?: number;
}, threshold = 0.01): boolean {
  const informed = account.informedBalance ?? account.balance;
  return Math.abs(informed - account.balance) >= threshold;
}

export interface NetWorth {
  /** Contas, poupança, investimentos e carteira. */
  assets: number;
  /** O que se deve nos cartões de crédito. */
  cardDebt: number;
  total: number;
}

/**
 * Patrimônio líquido: o que há nas contas menos a dívida dos cartões.
 * A dívida do cartão é o maior entre o limite usado e a fatura informada.
 */
export function computeNetWorth(
  accounts: Array<Pick<Account, 'type' | 'balance' | 'informedBalance' | 'usedLimit' | 'invoiceAmount'>>,
): NetWorth {
  let assets = 0;
  let cardDebt = 0;
  for (const account of accounts) {
    if (account.type === 'credit_card') {
      cardDebt += Math.max(resolveUsedLimit(account), account.invoiceAmount ?? 0);
    } else {
      assets += account.balance;
    }
  }
  return { assets, cardDebt, total: assets - cardDebt };
}
