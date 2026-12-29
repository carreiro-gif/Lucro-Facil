import { Combo } from '../types';

/**
 * Ajuste em massa (colunas completas) dos combos, igual ao de Produtos.
 * Atualiza o campo legado e, quando o combo já usa a precificação unificada
 * (`combo.pricing`), também o campo correspondente — sem mudar fórmula nenhuma.
 * Para taxas de canal, o valor é o TOTAL do canal (como na tabela de combos);
 * na estrutura unificada ele é gravado na comissão base descontando online e
 * antecipação já configurados, para o total continuar sendo o valor digitado.
 */
export const COMBO_BULK_COLUMNS = [
  { key: 'profitMargin', label: 'Meta de Lucro / Margem (%)', unit: '%' },
  { key: 'ifoodFee', label: 'iFood - Taxa Total (%)', unit: '%' },
  { key: 'ifoodDelivery', label: 'iFood - Taxa de Entrega (R$)', unit: 'R$' },
  { key: 'ifoodCoupon', label: 'iFood - Cupom do Restaurante (R$)', unit: 'R$' },
  { key: 'ciValue', label: 'iFood - Cupom Inteligente / CI (R$)', unit: 'R$' },
  { key: 'food99Fee', label: '99Food - Taxa Total (%)', unit: '%' },
  { key: 'food99Delivery', label: '99Food - Taxa de Entrega (R$)', unit: 'R$' },
  { key: 'food99Coupon', label: '99Food - Cupom (R$)', unit: 'R$' },
  { key: 'keetaFee', label: 'Keeta - Taxa Total (%)', unit: '%' },
  { key: 'keetaDelivery', label: 'Keeta - Taxa de Entrega (R$)', unit: 'R$' },
  { key: 'keetaCoupon', label: 'Keeta - Cupom (R$)', unit: 'R$' },
] as const;

export type ComboBulkKey = (typeof COMBO_BULK_COLUMNS)[number]['key'];

const CHANNEL_OF: Partial<Record<ComboBulkKey, 'ifood' | 'food99' | 'keeta'>> = {
  ifoodFee: 'ifood',
  ifoodDelivery: 'ifood',
  ifoodCoupon: 'ifood',
  ciValue: 'ifood',
  food99Fee: 'food99',
  food99Delivery: 'food99',
  food99Coupon: 'food99',
  keetaFee: 'keeta',
  keetaDelivery: 'keeta',
  keetaCoupon: 'keeta',
};

export function applyComboBulkValue(combo: Combo, key: string, value: number): Combo {
  if (!Number.isFinite(value) || value < 0) return combo;
  const bulkKey = key as ComboBulkKey;
  if (!COMBO_BULK_COLUMNS.some((c) => c.key === bulkKey)) return combo;

  const next: Combo = { ...combo, [bulkKey]: value } as Combo;

  if (combo.pricing) {
    const pricing = JSON.parse(JSON.stringify(combo.pricing));
    if (bulkKey === 'profitMargin') {
      pricing.profitMargin = value;
    } else {
      const channel = CHANNEL_OF[bulkKey]!;
      pricing[channel] = { ...(pricing[channel] || {}) };
      if (bulkKey.endsWith('Fee')) {
        const online = Number(pricing[channel].onlinePayment) || 0;
        const anticipation = Number(pricing[channel].anticipation) || 0;
        pricing[channel].fee = Math.max(0, Math.round((value - online - anticipation) * 100) / 100);
      } else if (bulkKey.endsWith('Delivery')) {
        pricing[channel].delivery = value;
      } else if (bulkKey.endsWith('Coupon')) {
        pricing[channel].coupon = value;
      } else if (bulkKey === 'ciValue') {
        pricing.ifood.ciValue = value;
      }
    }
    next.pricing = pricing;
  }
  return next;
}

export function bulkUpdateCombos(combos: Combo[], key: string, value: number): Combo[] {
  return (combos || []).map((combo) => applyComboBulkValue(combo, key, value));
}
