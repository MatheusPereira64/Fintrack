/**
 * RecurringService — Processa transações recorrentes no bootstrap.
 */
import { TransactionRepository } from '../database/repositories/TransactionRepository';
import { AccountRepository }     from '../database/repositories/AccountRepository';
import { NotificationRepository } from '../database/repositories/NotificationRepository';
import { Logger }                 from './LoggerService';
import i18n from '../i18n/config';
import { Transaction } from '../models/types';
import { parseLocalISODate, toLocalISODate } from '../utils/date';

/** Sem abrir o app por mais tempo que isto, o que ficou para trás não é recriado. */
const MAX_CATCH_UP_MONTHS = 12;

/**
 * Vencimentos de uma recorrência depois da última ocorrência, até hoje.
 * O dia original é mantido: dia 31 vira 28 em fevereiro e volta a 31 em março.
 */
export function dueOccurrences(
  template: Pick<Transaction, 'date' | 'recurringDay'>,
  today: Date = new Date(),
): string[] {
  const last = parseLocalISODate(template.date.slice(0, 10));
  const day = template.recurringDay ?? last.getDate();
  const todayISO = toLocalISODate(today);
  const dates: string[] = [];
  for (let back = MAX_CATCH_UP_MONTHS - 1; back >= 0; back--) {
    const year = today.getFullYear();
    const month = today.getMonth() - back;
    if (new Date(year, month, 1) <= last) continue;
    const lastDay = new Date(year, month + 1, 0).getDate();
    const date = toLocalISODate(new Date(year, month, Math.min(day, lastDay)));
    if (date <= todayISO) dates.push(date);
  }
  return dates;
}

export const RecurringService = {
  /** Lança as recorrências que já venceram; as futuras esperam o dia chegar. */
  async processDue(): Promise<number> {
    const now   = new Date();
    const year  = now.getFullYear();
    const month = now.getMonth() + 1;

    let created = 0;

    try {
      const recurring = await TransactionRepository.findRecurringTemplates();
      if (recurring.length === 0) return 0;

      const accounts = await AccountRepository.findAll();
      const accountIds = new Set(accounts.map(a => a.id));

      for (const tx of recurring) {
        if (!accountIds.has(tx.accountId)) continue;

        for (const date of dueOccurrences(tx, now)) {
          // Já lançada à mão naquele mês.
          if (await TransactionRepository.existsInMonth(tx.description, tx.accountId, date)) continue;

          await TransactionRepository.insert({
            accountId:    tx.accountId,
            categoryId:   tx.categoryId,
            date,
            amount:       tx.amount,
            description:  tx.description,
            type:         tx.type,
            isRecurring:  true,
            recurringDay: tx.recurringDay ?? undefined,
            bankName:     tx.bankName,
          });

          created++;
          Logger.info('RecurringService', `Criada recorrência: ${tx.description}`);
        }
      }

      if (created > 0) {
        const titleKey = created === 1
          ? 'recurringService.createdTitle'
          : 'recurringService.createdTitlePlural';
        await NotificationRepository.insert({
          type:    'info',
          title:   i18n.t(titleKey, { count: created }),
          message: i18n.t('recurringService.createdMessage', {
            month: getMonthName(month),
            year,
          }),
          metadata: { month, year, count: created },
        });
      }
    } catch (e) {
      Logger.error('RecurringService', 'Erro ao processar recorrências', e);
    }

    return created;
  },
};

function getMonthName(month: number): string {
  const keys = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'] as const;
  const key = keys[month - 1];
  return key ? i18n.t(`common.monthsShort.${key}`) : String(month);
}
