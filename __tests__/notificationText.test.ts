jest.mock('../src/i18n/config', () => ({ __esModule: true, default: { language: 'pt-BR', t: (k: string, o?: { count?: number }) => (o?.count ? `${k}:${o.count}` : k) } }));

import { getBankConfig } from '../src/modules/notifications/services/BankRegistry';
import { skipReason } from '../src/modules/notifications/services/notificationFilter';
import { formatDate, parseDate } from '../src/utils/date';

const NU = 'com.nu.production';
const INTER = 'br.com.intermedium';

/** Como o app chama: o corpo chega ao parser com o título repetido no começo. */
function read(pkg: string, title: string, body: string) {
  const r = getBankConfig(pkg)!.parser.parse(title, `${title} ${body}`, pkg);
  return r && [r.type, r.category, r.amount, r.description];
}

describe('nome da loja e da pessoa no aviso', () => {
  it.each([
    [NU, 'Compra no crédito aprovada', 'Compra de R$ 92,54 APROVADA em LOJA TESTE para o cartão com final 0000.',
      ['expense', 'Compra Crédito', -92.54, 'Compra: LOJA TESTE']],
    [NU, 'Compra no crédito aprovada', 'Compra de R$ 12,00 APROVADA em PADARIA NORTE - FL 1 para o cartão com final 0000.',
      ['expense', 'Compra Crédito', -12, 'Compra: PADARIA NORTE - FL 1']],
    [NU, 'Compra no crédito aprovada', 'Compra de R$ 39,00 APROVADA em MERCADO 116 para o cartão com final 0000.',
      ['expense', 'Compra Crédito', -39, 'Compra: MERCADO 116']],
    [NU, 'Compra no crédito aprovada', 'Compra de R$ 60,00 em 3x APROVADA em MP *LOJA para o cartão com final 0000.',
      ['expense', 'Compra Crédito', -60, 'Compra: MP *LOJA']],
    [NU, 'Pagamento com NuPay aprovado', 'R$ 19,90 em 1x no crédito sem juros com NuPay APROVADO em Uber.',
      ['expense', 'Compra Crédito', -19.9, 'Compra: Uber']],
    [NU, 'Estorno', 'A compra em Uber no valor de R$ 24,69 foi estornada.',
      ['income', 'Estorno', 24.69, 'Estorno: Uber']],
    [NU, 'Compra estornada', 'A compra no Mercado Sol de R$ 10,00 foi estornada.',
      ['income', 'Estorno', 10, 'Estorno: Mercado Sol']],
    [NU, 'Compra aprovada', 'Compra de R$ 10,00 no cartão final 0000',
      ['expense', 'Compra Crédito', -10, 'Compra no cartão']],
    [NU, 'Transferência recebida', 'Você recebeu um Pix de R$ 50,00 de Maria Aparecida da Silva.',
      ['income', 'Transferência', 50, 'Transferência recebida']],
    [NU, 'Pix recebido', 'Você recebeu um Pix de R$ 50,00 de Maria Aparecida da Silva.',
      ['income', 'Pix', 50, 'Pix recebido - Maria Aparecida da Silva']],
    [INTER, 'Pix recebido', 'Fulano Beltrano de Souza te enviou um Pix de R$ 220,00 creditado na sua conta final ***0000-0.',
      ['income', 'Pix', 220, 'Pix recebido - Fulano Beltrano de Souza']],
    [INTER, 'Pix recebido', 'Você recebeu R$ 250',
      ['income', 'Pix', 250, 'Pix recebido']],
    [INTER, 'Pix enviado', 'Você enviou um Pix de R$ 30,00 para João Neto.',
      ['expense', 'Pix', -30, 'Pix enviado - João Neto']],
    [NU, 'Boleto pago com sucesso', 'Seu pagamento de R$ 972,01 para F R T EMPRESA DE TESTE LTDA foi realizado com sucesso.',
      ['expense', 'Boleto', -972.01, 'Boleto pago - F R T EMPRESA DE TESTE LTDA']],
    [INTER, '', 'Olá Fulano, você acaba de comprar no débito no PADARIA RIO TESTE o valor de R$ 8,46.',
      ['expense', 'Compra Débito', -8.46, 'PADARIA RIO TESTE']],
    [INTER, '', 'Olá Fulano, você acaba de comprar no débito no MP *LOJATESTE o valor de R$ 21,00.',
      ['expense', 'Compra Débito', -21, 'MP *LOJATESTE']],
    [INTER, 'Débito automático', 'Débito de R$ 40,00 realizado na sua conta.',
      ['expense', 'Compra Débito', -40, 'Débito em conta']],
    ['com.santander.app', 'Santander', 'Pix recebido de Maria Silva no valor de R$ 150,00',
      ['income', 'Pix', 150, 'Pix recebido · Maria Silva']],
    ['com.santander.app', 'Compra aprovada', 'Compra no crédito de R$ 220,50 em Magazine Luiza',
      ['expense', 'Compra Crédito', -220.5, 'Compra: Magazine Luiza']],
    ['com.c6bank.app', 'Compra aprovada', 'Compra no cartão Atlas de R$ 49,90 em Padaria Central',
      ['expense', 'Compra Crédito', -49.9, 'Compra: Padaria Central']],
    ['com.picpay', 'PicPay', 'Você pagou R$ 40,00 para @ana.costa1',
      ['expense', 'Pix', -40, 'Pagamento PicPay · @ana.costa1']],
    ['com.mercadopago.wallet', 'Pagamento aprovado', 'Você pagou R$ 59,90 em Loja Online',
      ['expense', 'Compra Crédito', -59.9, 'Compra: Loja Online']],
  ])('%s: %s | %s', (pkg, title, body, expected) => {
    expect(read(pkg, title, body)).toEqual(expected);
  });
});

describe('avisos que não são lançamento', () => {
  it.each([
    ['Você tem um novo boleto EMPRESA TESTE - R$ 1.067,03', 'reminder'],
    ['Você tem um novo boleto EMPRESA INSTITUICAO DE PAGAMENTO LTDA - R$ 29,90', 'reminder'],
    ['Nubank Recebemos seu pagamento no valor de R$ 1.755,01. Obrigado!', 'card_payment'],
    ['Boleto pago com sucesso Seu pagamento de R$ 10,00 para EMPRESA TESTE foi realizado com sucesso.', null],
    ['Transferência recebida Recebemos sua transferência de R$ 973,00.', null],
  ])('%s', (text, expected) => expect(skipReason(text)).toBe(expected));
});

describe('horário gravado pelo SQLite', () => {
  const sqlite = (msAgo: number) => new Date(Date.now() - msAgo).toISOString().slice(0, 19).replace('T', ' ');

  it('datetime(now) é UTC, qualquer que seja o fuso do aparelho', () => {
    expect(parseDate('2026-12-23 15:18:00').toISOString()).toBe('2026-12-23T15:18:00.000Z');
    expect(formatDate(sqlite(3 * 3_600_000 + 60_000), 'relative')).toBe('dates.hoursAgo:3');
    expect(formatDate(sqlite(5_000), 'relative')).toBe('dates.justNow');
  });

  it('data sem hora continua no dia local', () => {
    expect(parseDate('2026-12-23').getDate()).toBe(23);
  });
});
