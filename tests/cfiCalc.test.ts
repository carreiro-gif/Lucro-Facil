import assert from 'node:assert/strict';
import { avgCardRate, paymentRate, variableTaxPercent, totalCfiPercent } from '../utils/cfiCalc';
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

// Exemplo conferido no teste com dados reais:
// débito 1,8 + crédito 2,6 = média do cartão 2,2
near(avgCardRate({ debitTax: 1.8, creditTax: 2.6 }), 2.2);
// (2,2 + voucher 3,6) / 2 = 2,9 — voucher entra na média, não soma cheio
near(paymentRate({ debitTax: 1.8, creditTax: 2.6, voucherTax: 3.6 }), 2.9);

// Antes (fórmula antiga): 2,2 + 3,6 = 5,8. Agora: 2,9.
const cfi = { debitTax: 1.8, creditTax: 2.6, voucherTax: 3.6, tax: 0, royalties: 0, marketing: 0 };
near(variableTaxPercent(cfi), 2.9);
near(totalCfiPercent(cfi, 14.2), 17.1);

// Sem voucher: vale a média do cartão
near(paymentRate({ debitTax: 1.8, creditTax: 2.6, voucherTax: 0 }), 2.2);
// Só voucher
near(paymentRate({ debitTax: 0, creditTax: 0, voucherTax: 3.6 }), 3.6);
// Só débito preenchido: crédito zerado não puxa a média para baixo
near(avgCardRate({ debitTax: 1.8, creditTax: 0 }), 1.8);
near(paymentRate({ debitTax: 1.8, creditTax: 0, voucherTax: 3.6 }), 2.7);
// Nada preenchido
near(paymentRate({ debitTax: 0, creditTax: 0, voucherTax: 0 }), 0);

// Imposto/royalties/marketing somam sobre a venda
near(variableTaxPercent({ ...cfi, tax: 4, royalties: 1, marketing: 2 }), 9.9);
// Valores inválidos não quebram
near(totalCfiPercent({ ...cfi, tax: NaN }, NaN), 2.9);

console.log('cfiCalc: cenários OK');

// Composição com teto saudável (prints): custo fixo real 51,19,
// cartão/voucher 2,90, demais taxas zero.
import { cfiComposition } from '../utils/cfiCalc';
const comp = cfiComposition(cfi, 51.19);
near(comp.fixedCostReal, 51.19);
near(comp.fixedCostInComposition, 33);
near(comp.marginCompositionExcess, 18.19);
near(comp.compositionTotal, 35.9);
near(comp.realTotal, 54.09);
near(comp.compositionTotal + comp.marginCompositionExcess, comp.realTotal);
// Sem excesso: composição = real
const compOk = cfiComposition(cfi, 20);
near(compOk.marginCompositionExcess, 0);
near(compOk.compositionTotal, compOk.realTotal);
// Taxa personalizada soma sobre a venda
near(variableTaxPercent({ ...cfi, customTaxes: [{ id: 't1', name: 'Entregador', rate: 1.5 }] }), 4.4);
console.log('cfiComposition: cenários OK');
