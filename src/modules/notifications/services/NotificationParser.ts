/**
 * Serviço central de parsing de notificações bancárias.
 * Não grava transações diretamente — enfileira revisão ou inbox não reconhecida.
 */
import { getBankConfig, isKnownBank } from './BankRegistry';
import { GenericBankParser } from '../parsers/GenericBankParser';
import { ParsedTransaction, PendingReview } from '../../../models/types';
import { parseInstallments } from '../../../utils/installmentParser';
import { PendingReviewRepository } from '../../../database/repositories/PendingReviewRepository';
import { UnrecognizedNotificationRepository } from '../../../database/repositories/UnrecognizedNotificationRepository';
import { TaughtPatternRepository } from '../../../database/repositories/TaughtPatternRepository';
import { isAd, skipReason, SkipReason } from './notificationFilter';
import { tryTaughtPatterns } from './TaughtPatternMatcher';
import {
  CARD_PURCHASE_CATEGORY,
  persistParsedTransaction,
  PersistResult,
} from './persistParsedTransaction';

export interface RawNotification {
  packageName: string;
  title: string;
  text: string;
  subText?: string;
  timestamp: number;
}

export interface ParseResult {
  success: boolean;
  transaction?: ParsedTransaction;
  inserted?: PersistResult['inserted'];
  transactionId?: number;
  categoryId?: number;
  review?: PendingReview;
  needsReview?: boolean;
  error?: string;
  ignored?: boolean;
  /** Por que o aviso não virou lançamento (recusa, oferta, agendamento...). */
  skipped?: SkipReason;
  /** Aviso que já tinha sido lido antes. */
  duplicate?: boolean;
}

async function enqueueUnrecognized(raw: RawNotification): Promise<ParseResult> {
  await UnrecognizedNotificationRepository.insert({
    packageName:    raw.packageName,
    title:          raw.title,
    body:           raw.text,
    subText:        raw.subText,
    notificationTs: raw.timestamp,
  });
  return { success: false, ignored: true };
}

function fullTextOf(raw: RawNotification): string {
  return [raw.title, raw.text, raw.subText].filter(Boolean).join(' ');
}

function enrichInstallments(parsed: ParsedTransaction, fullText: string): void {
  if (parsed.installmentCurrent == null || parsed.installmentTotal == null) {
    const installments = parseInstallments(fullText);
    if (installments) {
      parsed.installmentCurrent = installments.current;
      parsed.installmentTotal = installments.total;
    }
  }
}

export async function parseRawNotification(
  raw: RawNotification,
): Promise<ParsedTransaction | null> {
  if (!isKnownBank(raw.packageName)) return null;

  const bankConfig = getBankConfig(raw.packageName);
  if (!bankConfig) return null;

  const fullText = fullTextOf(raw);
  if (skipReason(fullText)) return null;

  let parsed =
    bankConfig.parser.parse(raw.title, fullText, raw.packageName)
    ?? null;

  if (!parsed) {
    const taught = await TaughtPatternRepository.findActiveByPackage(raw.packageName);
    parsed = tryTaughtPatterns(taught, raw.title, fullText);
  }

  if (!parsed) {
    parsed = GenericBankParser.parse(raw.title, fullText, raw.packageName);
  }

  if (!parsed) return null;

  enrichInstallments(parsed, fullText);
  return parsed;
}

export async function processNotification(raw: RawNotification): Promise<ParseResult> {
  if (!isKnownBank(raw.packageName)) {
    return { success: false, ignored: true };
  }

  const bankConfig = getBankConfig(raw.packageName);
  if (!bankConfig) {
    return { success: false, ignored: true };
  }

  try {
    // O Android entrega de novo o que não foi confirmado; o mesmo aviso não entra duas vezes.
    if (
      await PendingReviewRepository.existsFor(raw.packageName, raw.text, raw.timestamp)
      || await UnrecognizedNotificationRepository.existsFor(raw.packageName, raw.text, raw.timestamp)
    ) {
      return { success: false, ignored: true, duplicate: true };
    }

    const skipped = skipReason(fullTextOf(raw));
    if (skipped) return { success: false, ignored: true, skipped };

    const parsed = await parseRawNotification(raw);
    if (!parsed) {
      if (isAd(fullTextOf(raw))) return { success: false, ignored: true, skipped: 'ad' };
      return await enqueueUnrecognized(raw);
    }

    const review = await PendingReviewRepository.insert({
      packageName:         raw.packageName,
      title:               raw.title,
      body:                raw.text,
      subText:             raw.subText,
      notificationTs:      raw.timestamp,
      proposedType:        parsed.type,
      proposedCategory:    parsed.category,
      proposedAmount:      parsed.amount,
      proposedDescription: parsed.description,
      proposedBankName:    parsed.bankName,
      installmentCurrent:  parsed.installmentCurrent ?? null,
      installmentTotal:    parsed.installmentTotal ?? null,
    });

    return {
      success: true,
      needsReview: true,
      review,
      transaction: parsed,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Erro desconhecido',
    };
  }
}

/**
 * Relê os avisos que ainda esperam revisão, para que a melhoria de um parser
 * corrija também o que já estava na fila. Devolve quantos mudaram.
 */
export async function refreshPendingReviews(): Promise<number> {
  let updated = 0;
  for (const review of await PendingReviewRepository.findPending(1000)) {
    const parsed = await parseRawNotification({
      packageName: review.packageName,
      title:       review.title,
      text:        review.body,
      subText:     review.subText,
      timestamp:   review.notificationTs,
    });
    if (!parsed) continue;
    const same = parsed.type === review.proposedType
      && parsed.category === review.proposedCategory
      && parsed.amount === review.proposedAmount
      && parsed.description === review.proposedDescription;
    if (same) continue;
    await PendingReviewRepository.updateProposed(review.id, {
      proposedType:        parsed.type,
      proposedCategory:    parsed.category,
      proposedAmount:      parsed.amount,
      proposedDescription: parsed.description,
      proposedBankName:    parsed.bankName,
      installmentCurrent:  parsed.installmentCurrent ?? null,
      installmentTotal:    parsed.installmentTotal ?? null,
    });
    updated++;
  }
  return updated;
}

/**
 * Descarta dos não reconhecidos o que o filtro de hoje já não guardaria.
 * Não apaga: marca como descartado, igual ao botão da tela. Devolve quantos saíram.
 */
export async function dismissOldAds(): Promise<number> {
  let dismissed = 0;
  for (const item of await UnrecognizedNotificationRepository.findOpen(1000)) {
    const raw = { packageName: item.packageName, title: item.title, text: item.body, subText: item.subText, timestamp: item.notificationTs };
    const text = fullTextOf(raw);
    if (!skipReason(text) && (!isAd(text) || await parseRawNotification(raw))) continue;
    await UnrecognizedNotificationRepository.setStatus(item.id, 'dismissed');
    dismissed++;
  }
  return dismissed;
}

/** Aceita uma revisão pendente e grava a transação no SQLite. */
export async function acceptPendingReview(
  reviewId: number,
  overrides?: Partial<{
    type: ParsedTransaction['type'];
    category: string;
    amount: number;
    description: string;
    bankName: string;
    installmentCurrent: number | null;
    installmentTotal: number | null;
    accountId: number;
  }>,
): Promise<ParseResult> {
  const review = await PendingReviewRepository.findById(reviewId);
  if (!review || review.status !== 'pending') {
    return { success: false, error: 'Revisão não encontrada' };
  }

  const type = overrides?.type ?? review.proposedType;
  const amountRaw = overrides?.amount ?? review.proposedAmount;
  const signedAmount =
    type === 'expense'
      ? -Math.abs(amountRaw)
      : Math.abs(amountRaw);

  const parsed: ParsedTransaction = {
    type,
    category:           overrides?.category ?? review.proposedCategory,
    amount:             signedAmount,
    description:        overrides?.description ?? review.proposedDescription,
    bankName:           overrides?.bankName ?? review.proposedBankName,
    rawTitle:           review.title,
    rawBody:            review.body,
    installmentCurrent: overrides?.installmentCurrent !== undefined
      ? overrides.installmentCurrent ?? undefined
      : review.installmentCurrent ?? undefined,
    installmentTotal: overrides?.installmentTotal !== undefined
      ? overrides.installmentTotal ?? undefined
      : review.installmentTotal ?? undefined,
  };

  try {
    if (overrides) {
      await PendingReviewRepository.updateProposed(reviewId, {
        proposedType:        parsed.type,
        proposedCategory:    parsed.category,
        proposedAmount:      parsed.amount,
        proposedDescription: parsed.description,
        proposedBankName:    parsed.bankName,
        installmentCurrent:  parsed.installmentCurrent ?? null,
        installmentTotal:    parsed.installmentTotal ?? null,
      });
    }

    const { inserted, categoryId } = await persistParsedTransaction(parsed, {
      packageName: review.packageName,
      title:       review.title,
      text:        review.body,
      timestamp:   review.notificationTs,
      onCard:      review.proposedCategory === CARD_PURCHASE_CATEGORY,
      accountId:   overrides?.accountId,
    });

    await PendingReviewRepository.setStatus(reviewId, 'accepted');

    return {
      success: true,
      transaction: parsed,
      inserted,
      transactionId: inserted.id,
      categoryId,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Erro desconhecido',
    };
  }
}

export async function ignorePendingReview(reviewId: number): Promise<void> {
  await PendingReviewRepository.setStatus(reviewId, 'ignored');
}
