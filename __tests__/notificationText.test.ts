jest.mock('../src/i18n/config', () => ({ __esModule: true, default: { language: 'pt-BR', t: (k: string, o?: { count?: number }) => (o?.count ? `${k}:${o.count}` : k) } }));

import { getBankConfig } from '../src/modules/notifications/services/BankRegistry';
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
