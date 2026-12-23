import assert from 'node:assert';
import {
  PROMOTION_TYPES,
  profitAtPrice,
  simulateDiscount,
  compareOfferProfit,
} from '../utils/promotionTypes';

const near = (a: number, b: number) => Math.abs(a - b) < 0.001;

// tipos: mesmos deslocamentos que a tela já usava vs Régua (0/0/-2/-10)
assert.deepEqual(PROMOTION_TYPES.map(t => t.marginDeltaVsRegua), [0, 0, -2, -10]);
assert.ok(PROMOTION_TYPES.every(t => t.plain && t.whenToUse && t.caution && t.tooltip));

// lucro pela fórmula existente: preço 30, CMV 10, CFI 20% => 30*0,8-10 = 14 (46,67%)
const p = profitAtPrice(30, 10, 20);
assert.ok(near(p.profitValue, 14));
assert.ok(near(p.profitPercent, 46.6667));

// desconto de 10% sobre preço/custo reais: 27 => lucro 11,60 (42,96%)
const sim = simulateDiscount({ price: 30, cmv: 10, cfiPercent: 20, discountPercent: 10, reguaPercent: 15 });
assert.equal(sim.valid, true);
assert.ok(near(sim.after.price, 27));
assert.ok(near(sim.after.profitValue, 11.6));
assert.ok(near(sim.discountValue, 3));
assert.ok(near(sim.profitDeltaValue, -2.4));
assert.equal(sim.status, 'ok');
// desconto máximo sem prejuízo: preço mínimo 12,50 => (30-12,5)/30 = 58,33%
assert.ok(sim.maxDiscountPercentWithoutLoss !== null && near(sim.maxDiscountPercentWithoutLoss, 58.3333));

// desconto que zera/negativa o lucro alerta prejuízo
const bad = simulateDiscount({ price: 30, cmv: 10, cfiPercent: 20, discountPercent: 70 });
assert.equal(bad.status, 'prejuizo');
assert.ok(bad.after.profitValue < 0);

// abaixo da régua, mas ainda lucrando
const thin = simulateDiscount({ price: 20, cmv: 10, cfiPercent: 20, discountPercent: 30, reguaPercent: 15 });
assert.ok(thin.after.profitValue > 0 && thin.after.profitPercent < 15);
assert.equal(thin.status, 'abaixo-da-regua');

// sem preço/custo reais: não inventa número
const invalid = simulateDiscount({ price: 0, cmv: 10, cfiPercent: 20, discountPercent: 10 });
assert.equal(invalid.valid, false);
assert.equal(invalid.status, 'invalido');
assert.equal(simulateDiscount({ price: 30, cmv: 0, cfiPercent: 20, discountPercent: 10 }).valid, false);

// combo vs separado: cheio 50 (CMV 18, CFI 20% => lucro 22), combo 44 => lucro 17,20
const cmp = compareOfferProfit({ originalTotalPrice: 50, comboPrice: 44, totalCmv: 18, cfiPercent: 20 });
assert.ok(near(cmp.separate.profitValue, 22));
assert.ok(near(cmp.combo.profitValue, 17.2));
assert.ok(near(cmp.profitDeltaValue, -4.8));
assert.equal(cmp.zeroOrNegativeProfit, false);

// combo que zera o lucro é sinalizado
const zero = compareOfferProfit({ originalTotalPrice: 50, comboPrice: 22.5, totalCmv: 18, cfiPercent: 20 });
assert.ok(near(zero.combo.profitValue, 0));
assert.equal(zero.zeroOrNegativeProfit, true);

console.log('promotionTypes: 8 cenários OK');
