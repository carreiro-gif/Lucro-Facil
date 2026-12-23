// Cálculo único do CFI (custos da casa), usado por todas as telas.
//
// Método das taxas de pagamento (conferido no teste com dados reais):
//   1) Média do cartão = (débito + crédito) / 2
//   2) Taxa de pagamento = (média do cartão + voucher) / 2
// Ou seja: débito, crédito e voucher (alimentação/refeição) entram na
// MÉDIA — o voucher NÃO é somado cheio por cima do cartão.
// Exemplo conferido: débito 1,8 + crédito 2,6 = média 2,2;
// (2,2 + voucher 3,6) / 2 = 2,9% de taxa de pagamento.
//
// Taxa zerada = modalidade não aceita: ela sai da média em vez de
// puxar o número para baixo. Imposto, royalties e marketing são
// percentuais sobre a venda e somam normalmente.

export interface CfiRates {
  debitTax: number;
  creditTax: number;
  voucherTax: number;
  tax: number;
  royalties: number;
  marketing: number;
}

const pos = (v: number) => (Number.isFinite(v) && v > 0 ? v : 0);

/** Média simples das modalidades de cartão preenchidas (débito/crédito). */
export function avgCardRate(cfi: Pick<CfiRates, 'debitTax' | 'creditTax'>): number {
  const rates = [pos(cfi.debitTax), pos(cfi.creditTax)].filter((r) => r > 0);
  if (rates.length === 0) return 0;
  return rates.reduce((a, b) => a + b, 0) / rates.length;
}

/**
 * Taxa média de pagamento: média do cartão junto com o voucher.
 * Sem voucher, vale a média do cartão. Só voucher, vale o voucher.
 */
export function paymentRate(cfi: Pick<CfiRates, 'debitTax' | 'creditTax' | 'voucherTax'>): number {
  const card = avgCardRate(cfi);
  const voucher = pos(cfi.voucherTax);
  if (card > 0 && voucher > 0) return (card + voucher) / 2;
  return card || voucher;
}

/** Taxas percentuais sobre a venda, sem o custo fixo. */
export function variableTaxPercent(cfi: CfiRates): number {
  return paymentRate(cfi) + pos(cfi.tax) + pos(cfi.royalties) + pos(cfi.marketing);
}

/** CFI total = custo fixo diluído no faturamento + taxas. Sem teto:
 *  o número mostrado é o real; o excesso acima do saudável é alertado
 *  à parte (utils/cfiHealth), nunca escondido. */
export function totalCfiPercent(cfi: CfiRates, fixedCostPercent: number): number {
  return (Number.isFinite(fixedCostPercent) ? fixedCostPercent : 0) + variableTaxPercent(cfi);
}
