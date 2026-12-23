import { parseNotificationAmount } from '../../../utils/notificationAmount';

/**
 * Separa o que é lançamento do que só parece ser: compra recusada, oferta,
 * Pix agendado, boleto a vencer, fatura fechada. Roda antes dos parsers.
 */
export type SkipReason = 'declined' | 'scheduled' | 'offer' | 'reminder' | 'invoice' | 'card_payment' | 'ad';

const DECLINED = new RegExp([
  'n[ãa]o (?:foi |p[ôo]de ser )?(?:aprovad|autorizad|realizad|efetuad|conclu[ií]d|processad)[ao]\\b(?! por voc)',
  '\\b(?:recusad|negad|rejeitad)[ao]\\b',
  'malsucedid|sem sucesso|\\bfalhou\\b|falha n[ao] (?:pagamento|compra|pix|transfer)',
].join('|'), 'i');

const SCHEDULED = /\bagendad[ao]s?\b|\bagendamento\b|\bagendou\b/i;
/** Um agendamento que já saiu: "seu Pix agendado foi enviado". */
const SCHEDULED_DONE = /\bagendad[ao] (?:j[áa] )?(?:foi )?(?:realizad|efetuad|enviad|debitad|conclu[ií]d|pag)[ao]\b/i;

/** O dinheiro já se moveu. */
const DONE = new RegExp([
  '\\b(?:compra|pix|transfer[êe]ncia|ted|doc|pagamento|dep[óo]sito|saque|transa[çc][ãa]o|d[ée]bito|boleto|estorno|reembolso|cashback|sal[áa]rio)\\b'
    + '.{0,60}(?<!pr[ée]-?\\s?)\\b(?:aprovad|realizad|efetuad|enviad|recebid|conclu[ií]d|confirmad|creditad|debitad|autorizad|pag)[ao]\\b',
  '\\b(?:creditad|debitad)[ao]\\b',
  'voc[êe] (?:recebeu|pagou|enviou|transferiu|sacou|comprou)\\b.{0,30}r\\$',
  '\\brecebemos (?:o |seu |sua )',
].join('|'), 'i');

const OFFER = new RegExp([
  'pr[ée]-?\\s?aprovad|at[ée] r\\$|\\bganhe\\b|\\baproveite\\b|\\bsimule\\b|\\bcontrate\\b|\\bconcorra\\b',
  '\\bempr[ée]stimo\\b|\\bconsignado\\b|\\bofertas?\\b|\\bcupo(?:m|ns)\\b|\\bsorteio\\b|\\bconvide\\b|\\bindique\\b',
  'limite (?:dispon[ií]vel|aprovado|aumentou|liberado)|aumento de limite',
].join('|'), 'i');

const NOT_PAID = /n[ãa]o (?:foi|est[áa]) pag[ao]\b|\bem atraso\b|\bem aberto\b/i;
const REMINDER = /\bvence(?:m|r[áa]|u)?\b|\bvencendo\b|\bvencimento\b|\blembrete\b|n[ãa]o (?:se )?esque[çc]a/i;

/** Boleto que acabou de chegar: ainda não saiu dinheiro. */
const NEW_BILL = /\b(?:tem|recebeu|chegou) (?:um )?(?:novo )?boleto\b/i;
/** O próprio banco agradecendo: é a fatura do cartão que foi paga. */
const BANK_GOT_PAID = /\brecebemos (?:o )?seu pagamento\b/i;

const INVOICE = /\bfatura\b/i;
/** "Fatura" que não é o assunto: o aviso é de uma compra, estorno ou conta de consumo. */
const NOT_CARD_INVOICE = /\bcompra\b|\bestorno\b|\breembolso\b|\bcashback\b|\banuidade\b|\biof\b|\bjuros\b|energia|\bluz\b|[áa]gua|\bg[áa]s\b|internet|telefon|celular/i;
const INVOICE_PAID = /recebemos|recebid|realizad|efetuad|confirmad|conclu[ií]d|\bpag[ao]\b|\bpagou\b|debitad|quitad|aprovad/i;

/** Motivo para não propor um lançamento, ou null se o aviso deve ser lido. */
export function skipReason(text: string): SkipReason | null {
  if (DECLINED.test(text)) return 'declined';
  if (SCHEDULED.test(text) && !SCHEDULED_DONE.test(text)) return 'scheduled';
  if (NOT_PAID.test(text) || NEW_BILL.test(text)) return 'reminder';
  if (BANK_GOT_PAID.test(text)) return 'card_payment';
  if (INVOICE.test(text) && !NOT_CARD_INVOICE.test(text)) {
    return INVOICE_PAID.test(text) ? 'card_payment' : 'invoice';
  }
  if (DONE.test(text)) return null;
  if (OFFER.test(text)) return 'offer';
  if (REMINDER.test(text)) return 'reminder';
  return null;
}

/** O Android trocou o texto por este quando achou que havia um código de verificação. */
const HIDDEN = /conte[úu]do.{0,30}(?:sens[ií]vel|ocult)|contenido.{0,40}ocult|sensitive notification/i;

export function isHiddenByAndroid(text: string): boolean {
  return HIDDEN.test(text);
}

/** Dinheiro que se moveu, mesmo que o aviso não diga quanto. */
const MOVED = new RegExp([
  '\\bpix (?:recebid|enviad|de|para voc)|\\bchegou (?:um |seu )?(?:novo )?pix\\b',
  'voc[êe] (?:recebeu|enviou|fez)\\b.{0,30}\\b(?:pix|transfer[êe]ncia|dep[óo]sito|pagamento|sal[áa]rio)\\b',
].join('|'), 'i');

const AD = new RegExp([
  'a partir de r\\$|\\binvista\\b|\\binvestir\\b|\\bgr[áa]tis\\b|n[ãa]o perca\\b|\\bgift card\\b|\\bgaranta\\b|\\bconhe[çc]a\\b',
  '\\beconomize\\b|\\bcashback (?:no|na|em|de at[ée])\\b|\\bpr[êe]mios?\\b|\\bde desconto\\b',
].join('|'), 'i');

/**
 * Propaganda ou recado do banco que nenhum parser leu. Só vale depois dos parsers,
 * para nunca descartar um lançamento. Na dúvida devolve false e o aviso vai para a lista.
 */
export function isAd(text: string): boolean {
  if (isHiddenByAndroid(text) || DONE.test(text) || MOVED.test(text)) return false;
  return parseNotificationAmount(text) === null || AD.test(text);
}
