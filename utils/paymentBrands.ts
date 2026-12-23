// Bandeiras de cartão e voucher do CFI: cadastro por bandeira, médias
// simples em linguagem do dono. A fórmula que entra no preço continua
// sendo utils/cfiCalc (única); aqui só organizamos as bandeiras e
// resumimos os números que serão salvos nas taxas existentes.
import type { CardBrandRate, CfiConfig, VoucherBrandRate } from '../types';

export const CARD_BRAND_SHORTCUTS = ['Visa', 'Mastercard', 'Elo', 'American Express', 'Hipercard'];
export const VOUCHER_BRAND_SHORTCUTS = ['Alelo', 'Pluxee', 'VR', 'Ticket', 'Ben Visa Vale', 'Sodexo'];

const pos = (v: number) => (Number.isFinite(v) && v > 0 ? v : 0);
const mean = (values: number[]) => {
  const filled = values.map(pos).filter((v) => v > 0);
  return filled.length ? filled.reduce((a, b) => a + b, 0) / filled.length : 0;
};

let seq = 0;
export const newBrandId = (prefix: string) =>
  `${prefix}-${Date.now().toString(36)}-${(++seq).toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

/** Média de uma bandeira de cartão: débito e crédito preenchidos. */
export const cardBrandAverage = (b: CardBrandRate) => mean([b.debitTax, b.creditTax]);

/** Média geral do cartão: média das médias de cada bandeira. */
export const cardBrandsAverage = (brands: CardBrandRate[]) =>
  mean(brands.map(cardBrandAverage));

/** Média geral do voucher: média das taxas das bandeiras. */
export const voucherBrandsAverage = (brands: VoucherBrandRate[]) =>
  mean(brands.map((b) => b.tax));

export interface PaymentBrandsSummary {
  cardAverage: number;
  voucherAverage: number;
  /** Média cartão + voucher: o número que entra no CFI. */
  combined: number;
  /** Médias salvas nas taxas existentes (legado/compatibilidade). */
  debitTax: number;
  creditTax: number;
  voucherTax: number;
}

export function summarizePaymentBrands(
  cardBrands: CardBrandRate[],
  voucherBrands: VoucherBrandRate[],
): PaymentBrandsSummary {
  const cardAverage = cardBrandsAverage(cardBrands);
  const voucherAverage = voucherBrandsAverage(voucherBrands);
  const combined =
    cardAverage > 0 && voucherAverage > 0
      ? (cardAverage + voucherAverage) / 2
      : cardAverage || voucherAverage;
  return {
    cardAverage,
    voucherAverage,
    combined,
    debitTax: mean(cardBrands.map((b) => b.debitTax)),
    creditTax: mean(cardBrands.map((b) => b.creditTax)),
    voucherTax: voucherAverage,
  };
}

/**
 * Ponto de partida do editor: usa as bandeiras salvas; se ainda não há
 * bandeiras mas já existem taxas, cria uma linha "taxa atual" para o
 * dono não perder o número que já estava valendo.
 */
export function seedPaymentBrands(cfi: CfiConfig): {
  cardBrands: CardBrandRate[];
  voucherBrands: VoucherBrandRate[];
} {
  const cardBrands = (cfi.cardBrands ?? []).map((b) => ({ ...b }));
  const voucherBrands = (cfi.voucherBrands ?? []).map((b) => ({ ...b }));
  if (cardBrands.length === 0 && (pos(cfi.debitTax) > 0 || pos(cfi.creditTax) > 0)) {
    cardBrands.push({
      id: 'cartao-taxa-atual',
      name: 'Cartão (taxa atual)',
      debitTax: pos(cfi.debitTax),
      creditTax: pos(cfi.creditTax),
    });
  }
  if (voucherBrands.length === 0 && pos(cfi.voucherTax) > 0) {
    voucherBrands.push({
      id: 'voucher-taxa-atual',
      name: 'Voucher (taxa atual)',
      tax: pos(cfi.voucherTax),
    });
  }
  return { cardBrands, voucherBrands };
}
