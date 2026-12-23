import { BankParser, ParsedTransaction } from '../../../models/types';
import { parseNotificationAmount } from '../../../utils/notificationAmount';
import { extractRecipient, extractSender, extractStore, withName } from '../../../utils/notificationText';

function findAmount(title: string, body: string): number | null {
  return parseNotificationAmount(`${title} ${body}`);
}

function includesAny(text: string, ...terms: string[]): boolean {
  return terms.some(t => text.includes(t));
}

export const NubankParser: BankParser = {
  parse(title: string, body: string, _packageName: string): ParsedTransaction | null {
    const full = `${title} ${body}`.toLowerCase();
    const amt  = findAmount(title, body);

    if (includesAny(full,
      'transferência recebid', 'transferencia recebid',
      'recebemos sua transferência', 'recebemos sua transferencia',
      'ted recebid', 'doc recebid',
    )) {
      if (amt) {
        return {
          type: 'income', category: 'Transferência',
          amount: amt,
          description: 'Transferência recebida',
          bankName: 'Nubank', rawTitle: title, rawBody: body,
        };
      }
    }

    if (includesAny(full,
      'transferência enviad', 'transferencia enviad',
      'enviamos sua transferência', 'enviamos sua transferencia',
      'ted enviad', 'doc enviad',
    )) {
      if (amt) {
        return {
          type: 'expense', category: 'Transferência',
          amount: -amt,
          description: 'Transferência enviada',
          bankName: 'Nubank', rawTitle: title, rawBody: body,
        };
      }
    }

    if (includesAny(full,
      'pix enviad', 'você enviou', 'voce enviou', 'pix out',
      'pagou um pix', 'pagamento pix',
    )) {
      if (amt) {
        return {
          type: 'expense', category: 'Pix',
          amount: -amt,
          description: withName('Pix enviado', extractRecipient(title, body), ' - '),
          bankName: 'Nubank', rawTitle: title, rawBody: body,
        };
      }
    }

    if (
      includesAny(full,
        'pix recebid', 'você recebeu', 'voce recebeu', 'recebeu um pix',
        'recebeu r$', 'transferência pix receb',
      )
      || (full.includes('pix') && includesAny(full, 'receb', 'creditado', 'entrada'))
      || /^pix\s+de\s+r\$/i.test(full.trim())
      || (full.includes('pix de') && !includesAny(full, 'envi', 'pagou', 'saída', 'saida'))
    ) {
      if (amt) {
        return {
          type: 'income', category: 'Pix',
          amount: amt,
          description: withName('Pix recebido', extractSender(title, body), ' - '),
          bankName: 'Nubank', rawTitle: title, rawBody: body,
        };
      }
    }

    if (full.includes('boleto') && includesAny(full, 'pago', 'pagamento') && amt) {
      return {
        type: 'expense', category: 'Boleto',
        amount: -amt,
        description: withName('Boleto pago', extractRecipient(title, body), ' - '),
        bankName: 'Nubank', rawTitle: title, rawBody: body,
      };
    }

    // Antes da compra: "A compra em X foi estornada" devolve dinheiro.
    if (full.includes('estorn') && amt) {
      return {
        type: 'income', category: 'Estorno',
        amount: amt,
        description: withName('Estorno', extractStore(title, body), ': '),
        bankName: 'Nubank', rawTitle: title, rawBody: body,
      };
    }

    if (full.includes('nupay') && amt) {
      const isCredit = includesAny(full, 'crédito', 'credito');
      return {
        type: 'expense', category: isCredit ? 'Compra Crédito' : 'Compra Débito',
        amount: -amt,
        description: withName('Compra', extractStore(title, body) ?? 'NuPay', ': '),
        bankName: 'Nubank', rawTitle: title, rawBody: body,
      };
    }

    if (includesAny(full, 'compra aprovada', 'compra no', 'compra na', 'compra de r$')) {
      if (amt) {
        const merchant = extractStore(title, body);
        return {
          type: 'expense', category: 'Compra Crédito',
          amount: -amt,
          description: merchant ? `Compra: ${merchant}` : 'Compra no cartão',
          bankName: 'Nubank', rawTitle: title, rawBody: body,
        };
      }
    }

    if (full.includes('debitado') && amt) {
      return {
        type: 'expense', category: 'Compra Débito',
        amount: -amt,
        description: 'Débito no cartão',
        bankName: 'Nubank', rawTitle: title, rawBody: body,
      };
    }

    if (full.includes('fatura') && full.includes('pagamento') && amt) {
      return {
        type: 'expense', category: 'Boleto',
        amount: -amt,
        description: 'Pagamento de fatura Nubank',
        bankName: 'Nubank', rawTitle: title, rawBody: body,
      };
    }

    if (amt && includesAny(full, 'receb', 'enviad', 'compra', 'pagamento', 'transfer', 'pix', 'debit')) {
      const isIn = includesAny(full, 'receb', 'recebemos', 'credit', 'estorno');
      const isOut = includesAny(full, 'enviad', 'enviamos', 'pagou', 'debit');
      if (!isIn && !isOut && full.includes('pix')) {
        return {
          type: 'income', category: 'Pix', amount: amt,
          description: title || 'Pix Nubank',
          bankName: 'Nubank', rawTitle: title, rawBody: body,
        };
      }
      return {
        type: isIn ? 'income' : 'expense',
        category: full.includes('pix') ? 'Pix' : 'Transferência',
        amount: isIn ? amt : -amt,
        description: title || 'Transação Nubank',
        bankName: 'Nubank', rawTitle: title, rawBody: body,
      };
    }

    return null;
  },
};
