/** Textos escritos para o teste, no estilo dos bancos; não são avisos reais. */
import { isAd, skipReason } from '../src/modules/notifications/services/notificationFilter';

test.each([
  ['Compra não aprovada R$ 99,00 em LOJA X', 'declined'],
  ['Compra recusada R$ 300,00', 'declined'],
  ['Seu Pix de R$ 50,00 não foi realizado', 'declined'],
  ['Transação negada: R$ 20,00', 'declined'],
  ['Pix agendado R$ 200,00 para Maria', 'scheduled'],
  ['Agendamento de Pix realizado: R$ 200,00', 'scheduled'],
  ['Você tem crédito pré-aprovado de até R$ 5.000,00', 'offer'],
  ['Crédito pré aprovado R$ 5.000,00', 'offer'],
  ['Convide amigos e ganhe até R$ 50,00', 'offer'],
  ['Consignado CAIXA: R$ 10.000,00 na sua conta. Simule', 'offer'],
  ['Seu limite aprovado de R$ 3.000,00', 'offer'],
  ['Seu boleto de R$ 350,00 vence amanhã', 'reminder'],
  ['Boleto de R$ 80,00 ainda não foi pago', 'reminder'],
  ['Sua fatura fechou. Valor R$ 1.200,00', 'invoice'],
  ['O pagamento da sua fatura de R$ 1.200,00 vence dia 10', 'invoice'],
  ['Recebemos o pagamento da fatura de R$ 1.200,00', 'card_payment'],
  ['Pagamento de fatura realizado: R$ 1.200,00', 'card_payment'],
])('não propõe: %s', (text, reason) => {
  expect(skipReason(text)).toBe(reason);
});

test.each([
  'Compra aprovada de R$ 45,90 em IFOOD',
  'Compra no crédito aprovada R$ 45,90 IFOOD. Ela entra na próxima fatura',
  'Compra de R$ 50,00 APROVADA em POSTO. Aproveite e ganhe até R$ 10 de volta',
  'Compra aprovada R$ 80,00. Se não foi realizada por você, fale com a gente',
  'Você recebeu um Pix de R$ 100,00 de Ana',
  'Pix enviado: R$ 30,00 para João',
  'Seu Pix agendado foi enviado: R$ 200,00',
  'Empréstimo: R$ 2.000,00 creditados. Valor creditado na sua conta',
  'Boleto pago: R$ 350,00, vencimento 10/12',
  'Cashback de R$ 2,00 creditado',
  'Estorno de R$ 30,00 na fatura',
  'Pagamento da fatura de energia realizado: R$ 210,00',
  'Pix de R$ 1.000,00',
])('deixa passar: %s', text => {
  expect(skipReason(text)).toBeNull();
});

test.each([
  'Hora de guardar! Seu dinheiro rende mais no cofrinho',
  'Seu cashback subiu para 9%! Toque e garanta seu vale',
  'Previdência com aportes a partir de R$ 150. Veja como',
  'Conheça o CDB com 101% do CDI e aplique R$ 100',
  'Dólar em conta: faça seu primeiro movimento',
])('é propaganda: %s', text => {
  expect(isAd(text)).toBe(true);
});

test.each([
  'Movimentação de R$ 45,00 na sua conta',
  'Cobrança de R$ 30,00 em seu nome',
  'Chegou um Pix para você! Toque para ver',
  'Você recebeu uma transferência. Veja no app',
  'Compra aprovada no seu cartão',
  'Conteúdo de notificação sensível oculto',
  'Sensitive notification content hidden',
  'Compra aprovada de R$ 45,90 em GRATIS MODAS',
])('na dúvida fica na lista: %s', text => {
  expect(isAd(text)).toBe(false);
});
