/**
 * Formata um número como moeda brasileira (BRL)
 */
export function formatCurrency(
  value: number,
  options?: { compact?: boolean; showSign?: boolean },
): string {
  const { compact = false, showSign = false } = options ?? {};

  if (compact && Math.abs(value) >= 1_000) {
    const divisor = Math.abs(value) >= 1_000_000 ? 1_000_000 : 1_000;
    const suffix  = Math.abs(value) >= 1_000_000 ? 'M' : 'K';
    const formatted = (value / divisor).toFixed(1).replace('.', ',');
    return `R$ ${formatted}${suffix}`;
  }

  const sign = showSign && value > 0 ? '+' : '';
  return (
    sign +
    new Intl.NumberFormat('pt-BR', {
      style:    'currency',
      currency: 'BRL',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value)
  );
}

/**
 * Converte string "R$ 1.234,56" para número 1234.56
 */
export function parseBRL(raw: string): number {
  return Math.abs(parseAmount(raw));
}

/**
 * Lê um valor em dinheiro digitado ou importado, arredondado em centavos.
 * É o único leitor de valores do app: use-o em todo campo de dinheiro.
 *
 * "53,90" | "1.234,56" | "1,234.56" | "1234.56" | "12.50" | "-R$ 1.234,56"
 *
 * Com um único ponto e sem vírgula, três casas depois dele indicam milhar
 * ("1.500" = 1500); qualquer outra quantidade indica centavos ("12.50" = 12,5).
 */
export function parseAmount(raw: string): number {
  if (!raw) return 0;
  const negative = /^[^\d]*[-−]/.test(raw);
  const str = raw.replace(/[^\d.,]/g, '');
  const lastComma = str.lastIndexOf(',');
  const lastDot = str.lastIndexOf('.');

  let decimalAt = -1;
  if (lastComma >= 0 && lastDot >= 0) {
    decimalAt = Math.max(lastComma, lastDot);
  } else if (lastComma >= 0) {
    decimalAt = str.indexOf(',') === lastComma ? lastComma : -1;
  } else if (lastDot >= 0) {
    const thousands = /^[1-9]\d{0,2}(\.\d{3})+$/.test(str);
    decimalAt = thousands || str.indexOf('.') !== lastDot ? -1 : lastDot;
  }

  const digits = (part: string) => part.replace(/\D/g, '');
  const normalized = decimalAt < 0
    ? digits(str)
    : `${digits(str.slice(0, decimalAt))}.${digits(str.slice(decimalAt + 1))}`;
  const value = Math.round((parseFloat(normalized) || 0) * 100) / 100;
  return negative && value !== 0 ? -value : value;
}

/** Lê uma taxa em %: aqui ponto e vírgula são sempre decimais ("1.125" = 1,125). */
export function parseRate(raw: string): number {
  return parseFloat((raw ?? '').replace(',', '.')) || 0;
}

/** Valor pronto para preencher um campo de dinheiro: 1234.5 → "1234,50". */
export function toAmountInput(value: number | null | undefined): string {
  return value == null ? '' : value.toFixed(2).replace('.', ',');
}

/**
 * Retorna a cor adequada para um valor (positivo = verde, negativo = vermelho)
 */
export function getAmountColor(
  value: number,
  colors: { income: string; expense: string; text: string },
): string {
  if (value > 0) return colors.income;
  if (value < 0) return colors.expense;
  return colors.text;
}

/**
 * Formata percentual
 */
export function formatPercent(value: number, decimals = 1): string {
  return `${value.toFixed(decimals)}%`;
}

/**
 * Calcula variação percentual entre dois valores
 */
export function calcChange(current: number, previous: number): number {
  if (previous === 0) return current > 0 ? 100 : 0;
  return ((current - previous) / Math.abs(previous)) * 100;
}
