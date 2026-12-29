import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { applyComboBulkValue, bulkUpdateCombos } from '../utils/comboBulkPricing';
import { Combo } from '../types';

const base = (over: Partial<Combo> = {}): Combo => ({
  id: '1', name: 'Combo', items: [], profitMargin: 15,
  ifoodFee: 15.2, food99Fee: 12.1, keetaFee: 13.1,
  ifoodDelivery: 0, food99Delivery: 0, keetaDelivery: 0,
  ifoodCoupon: 0, food99Coupon: 0, keetaCoupon: 0, ciValue: 0,
  ...over,
});

describe('ajuste em massa de combos', () => {
  it('sobe lucro de todos de 15 para 22', () => {
    const out = bulkUpdateCombos([base(), base({ id: '2' })], 'profitMargin', 22);
    assert.deepEqual(out.map((c) => c.profitMargin), [22, 22]);
  });
  it('sincroniza pricing unificado no lucro', () => {
    const c = base({ pricing: { profitMargin: 15 } as Combo['pricing'] });
    assert.equal(applyComboBulkValue(c, 'profitMargin', 25).pricing?.profitMargin, 25);
  });
  it('taxa iFood total preserva online+antecipação no pricing', () => {
    const c = base({ pricing: { profitMargin: 15, ifood: { fee: 12, onlinePayment: 3.2, anticipation: 0 } } as Combo['pricing'] });
    const out = applyComboBulkValue(c, 'ifoodFee', 17.2);
    assert.equal(out.ifoodFee, 17.2);
    assert.equal(out.pricing?.ifood?.fee, 14);
  });
  it('ignora valor inválido e chave desconhecida', () => {
    assert.equal(applyComboBulkValue(base(), 'profitMargin', -1).profitMargin, 15);
    assert.equal(applyComboBulkValue(base(), 'foo', 10).profitMargin, 15);
  });
});
