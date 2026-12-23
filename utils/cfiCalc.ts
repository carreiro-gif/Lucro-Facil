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
// puxar o número para baixo. Imposto, royalties, marketing, comissão e outros são
// percentuais sobre a venda e somam normalmente.

import type { CardBrandRate, CustomTaxRate, VoucherBrandRate } from '../types';
import { cardBrandsAverage, voucherBrandsAverage } from './paymentBrands';

export interface CfiRates {
  debitTax: number;
  creditTax: number;
  voucherTax: number;
  tax: number;
  royalties: number;
  marketing: number;
  commission?: number;
  otherTaxes?: number;
  cardBrands?: CardBrandRate[];
  voucherBrands?: VoucherBrandRate[];
  customTaxes?: CustomTaxRate[];
}

const pos = (v: number) => (Number.isFinite(v) && v > 0 ? v : 0);

/** Média simples das modalidades de cartão preenchidas (débito/crédito). */
export function avgCardRate(
  cfi: Pick<CfiRates, 'debitTax' | 'creditTax' | 'cardBrands'>,
): number {
  // Com bandeiras cadastradas, vale a média das bandeiras.
  if (cfi.cardBrands && cfi.cardBrands.length > 0) {
    return cardBrandsAverage(cfi.cardBrands);
  }
  const rates = [pos(cfi.debitTax), pos(cfi.creditTax)].filter((r) => r > 0);
  if (rates.length === 0) return 0;
  return rates.reduce((a, b) => a + b, 0) / rates.length;
}

/**
 * Taxa média de pagamento: média do cartão junto com o voucher.
 * Sem voucher, vale a média do cartão. Só voucher, vale o voucher.
 */
export function paymentRate(
  cfi: Pick<CfiRates, 'debitTax' | 'creditTax' | 'voucherTax' | 'cardBrands' | 'voucherBrands'>,
): number {
  const card = avgCardRate(cfi);
  const voucher =
    cfi.voucherBrands && cfi.voucherBrands.length > 0
      ? voucherBrandsAverage(cfi.voucherBrands)
      : pos(cfi.voucherTax);
  if (card > 0 && voucher > 0) return (card + voucher) / 2;
  return card || voucher;
}

/** Taxas percentuais sobre a venda, sem o custo fixo. */
export function variableTaxPercent(cfi: CfiRates): number {
  return (
    paymentRate(cfi) +
    pos(cfi.tax) +
    pos(cfi.royalties) +
    pos(cfi.marketing) +
    pos(cfi.commission ?? 0) +
    pos(cfi.otherTaxes ?? 0) +
    (cfi.customTaxes ?? []).reduce((sum, t) => sum + pos(t?.rate ?? 0), 0)
  );
}

/** CFI total = custo fixo diluído no faturamento + taxas. Sem teto:
 *  o número mostrado é o real; o excesso acima do saudável é alertado
 *  à parte (utils/cfiHealth), nunca escondido. */
export function totalCfiPercent(cfi: CfiRates, fixedCostPercent: number): number {
  return (Number.isFinite(fixedCostPercent) ? fixedCostPercent : 0) + variableTaxPercent(cfi);
}

/** Teto saudável do custo fixo na composição (acima disso vira excesso). */
export const FIXED_COST_HEALTHY_MAX = 33;

export interface CfiComposition {
  /** Custo fixo real, sem teto (ex.: 51,19%). */
  fixedCostReal: number;
  /** Custo fixo que entra na composição, limitado ao teto (ex.: 33%). */
  fixedCostInComposition: number;
  /** Parte acima do teto, a compor na margem (ex.: 18,19%). */
  marginCompositionExcess: number;
  /** Taxas sobre a venda (pagamento + imposto + demais). */
  variableTaxes: number;
  /** CFI de composição = custo fixo no teto + taxas (ex.: 35,90%). */
  compositionTotal: number;
  /**
   * CFI real = custo fixo real + taxas (ex.: 54,09%).
   * É ESTE número que alimenta Precificação/Promoções/Raio-X/Alavanca/
   * Equilíbrio/Relatório. A composição com teto é só a forma de mostrar:
   * composição + excesso = real, nada some e nada é cobrado duas vezes.
   * Usar só a composição no preço, sem somar o excesso na margem,
   * precificaria abaixo do custo real da casa.
   */
  realTotal: number;
}

export function cfiComposition(cfi: CfiRates, fixedCostPercent: number): CfiComposition {
  const fixedReal = Number.isFinite(fixedCostPercent) ? Math.max(0, fixedCostPercent) : 0;
  const inComposition = Math.min(fixedReal, FIXED_COST_HEALTHY_MAX);
  const excess = Math.max(0, fixedReal - FIXED_COST_HEALTHY_MAX);
  const variable = variableTaxPercent(cfi);
  return {
    fixedCostReal: fixedReal,
    fixedCostInComposition: inComposition,
    marginCompositionExcess: excess,
    variableTaxes: variable,
    compositionTotal: inComposition + variable,
    realTotal: fixedReal + variable,
  };
}
