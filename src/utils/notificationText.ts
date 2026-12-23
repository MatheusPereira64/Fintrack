/**
 * Nomes dentro do aviso do banco: a loja da compra e quem mandou ou recebeu o Pix.
 * Usado por todos os parsers, para o acerto de um banco valer para os outros.
 */

/** Texto do aviso sem o título, que o parser recebe repetido no começo do corpo. */
function messageOf(title: string, body: string): string {
  const head = title.trim();
  const text = body.trim();
  return head && text.startsWith(head) ? text.slice(head.length).trim() : text;
}

const STORE_END = [
  '\\s+(?:para|com|no|pelo)\\s+(?:o\\s+)?(?:seu\\s+)?cart[ãa]o',
  '\\s+no\\s+(?:valor|dia|cr[ée]dito|d[ée]bito)\\b',
  '\\s+(?:o\\s+valor|valor|foi|[àa]s)\\s',
  '\\s+em\\s+\\d',
  '\\s*(?:\\sde\\s+)?r\\$',
  '\\s+[-–]\\s+(?:cart[ãa]o|final)',
  '\\.(?:\\s|$)',
  '[,;!(]',
  '$',
].join('|');

/** "em 3x", "em 23/12" e "no crédito" não são lojas. */
const NOT_STORE = '(?!\\d{1,2}\\s?x\\b|\\d{1,2}/\\d|at[ée]\\s|(?:sua|seu|o|a|cart[ãa]o|cr[ée]dito|d[ée]bito|conta|valor|dia|app|aplicativo)\\b)';

function storeAfter(prepositions: string, text: string): string | null {
  const re = new RegExp(`(?:^|\\s)(?:${prepositions})\\s+${NOT_STORE}(\\S.{0,59}?)(?=${STORE_END})`, 'i');
  return re.exec(text)?.[1].trim() || null;
}

/** Loja da compra ("Compra de R$ 10,00 APROVADA em PADARIA para o cartão..."). */
export function extractStore(title: string, body: string): string | null {
  const text = messageOf(title, body);
  return storeAfter('em|na loja|no estabelecimento|estabelecimento|loja|@', text)
    ?? storeAfter('no|na', text);
}

const NAME = "[@A-Za-zÀ-ÿ][@\\wÀ-ÿ .'&]{1,59}?";
const NAME_END = [
  '\\s*r\\$',
  '\\s+(?:te|no|na|em|para|foi|via|com|por|creditad[ao]|receb\\w*|enviad\\w*)\\s',
  '\\s*[-–|,;!(·]',
  '\\.(?:\\s|$)',
  '\\s*$',
].join('|');
const NOT_NAME = '(?!r\\$|(?:um|uma|sua|seu|voc[êe]|conta|cart[ãa]o|cr[ée]dito|d[ée]bito|saldo|pagamento|pix|transfer[êe]ncia)\\b)';

function nameAfter(preposition: string, text: string): string | null {
  const re = new RegExp(`(?:^|\\s)${preposition}:?\\s+${NOT_NAME}(${NAME})(?=${NAME_END})`, 'i');
  return re.exec(text)?.[1].trim() || null;
}

/** Quem mandou o dinheiro ("Fulano te enviou um Pix" ou "Pix recebido de Fulano"). */
export function extractSender(title: string, body: string): string | null {
  const text = messageOf(title, body);
  const subject = new RegExp(`(?:^|[.!:]\\s+)(${NAME})\\s+te\\s+(?:enviou|mandou|transferiu|pagou|fez)\\b`, 'i').exec(text);
  return subject?.[1].trim() || nameAfter('de', text) || nameAfter('de', title);
}

/** Quem recebeu o dinheiro ("Pix enviado para Fulano"). */
export function extractRecipient(title: string, body: string): string | null {
  return nameAfter('para', messageOf(title, body)) || nameAfter('para', title);
}

/** Junta o nome à descrição, se houver: "Pix recebido - Fulano". */
export function withName(label: string, name: string | null, separator = ' · '): string {
  return name ? `${label}${separator}${name}` : label;
}
