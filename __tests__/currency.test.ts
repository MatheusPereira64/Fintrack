import { parseAmount, parseBRL, parseRate, toAmountInput } from '../src/utils/currency';

test.each([
  ['12.50', 12.5], ['12,50', 12.5], ['12,5', 12.5], ['0.50', 0.5], ['0,05', 0.05],
  ['1500', 1500], ['1.500', 1500], ['1.500,00', 1500], ['1500,00', 1500], ['1500.00', 1500],
  ['1.234.567', 1234567], ['1.234.567,89', 1234567.89], ['1,234.56', 1234.56], ['1,234,567', 1234567],
  ['R$ 1.234,56', 1234.56], ['-1.234,56', -1234.56], ['-R$ 1.234,56', -1234.56], ['R$ -10,00', -10],
  ['10,', 10], [',5', 0.5], ['', 0], ['abc', 0], ['-', 0], ['0', 0],
])('lê "%s" como %d', (raw, expected) => {
  expect(parseAmount(raw)).toBe(expected);
});

test('o que vai para o campo volta igual', () => {
  for (const v of [0, 0.1, 12.5, 1500, 1234.56, -99.9]) expect(parseAmount(toAmountInput(v))).toBe(v);
  expect(toAmountInput(null)).toBe('');
});

test('valor de aviso nunca é negativo e taxa usa ponto como decimal', () => {
  expect(parseBRL('R$ 1.234,56')).toBe(1234.56);
  expect(parseBRL('- R$ 50,00')).toBe(50);
  expect(parseRate('1.125')).toBe(1.125);
  expect(parseRate('0,5')).toBe(0.5);
});
