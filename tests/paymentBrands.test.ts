import assert from 'node:assert/strict';
import {
  cardBrandAverage,
  seedPaymentBrands,
  summarizePaymentBrands,
} from '../utils/paymentBrands';
import { paymentRate, variableTaxPercent } from '../utils/cfiCalc';

const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

// Exemplo do print: Visa débito 1,80 crédito 2,60 = média 2,20;
// Alelo 3,60; média cartão+voucher = 2,90.
const visa = { id: 'v', name: 'Visa', debitTax: 1.8, creditTax: 2.6 };
const alelo = { id: 'a', name: 'Alelo', tax: 3.6 };
near(cardBrandAverage(visa), 2.2);
const summary = summarizePaymentBrands([visa], [alelo]);
near(summary.cardAverage, 2.2);
near(summary.voucherAverage, 3.6);
near(summary.combined, 2.9);
near(summary.debitTax, 1.8);
near(summary.creditTax, 2.6);
near(summary.voucherTax, 3.6);

// Várias bandeiras: média das médias
const multi = summarizePaymentBrands(
  [visa, { id: 'm', name: 'Mastercard', debitTax: 2.0, creditTax: 3.0 }],
  [alelo, { id: 'p', name: 'Pluxee', tax: 4.4 }],
);
near(multi.cardAverage, (2.2 + 2.5) / 2);
near(multi.voucherAverage, 4.0);
near(multi.combined, ((2.2 + 2.5) / 2 + 4.0) / 2);

// cfiCalc usa as bandeiras quando existem (fórmula única)
const cfi = {
  debitTax: 9, creditTax: 9, voucherTax: 9,
  tax: 0, royalties: 0, marketing: 0,
  cardBrands: [visa], voucherBrands: [alelo],
};
near(paymentRate(cfi), 2.9);

// Comissão e outros somam
near(variableTaxPercent({ ...cfi, tax: 4, marketing: 1, royalties: 1, commission: 2, otherTaxes: 0.5 }), 2.9 + 8.5);

// Sem bandeiras, legado continua valendo
near(paymentRate({ debitTax: 1.8, creditTax: 2.6, voucherTax: 3.6 }), 2.9);

// Seed a partir das taxas atuais, sem perder o número
const seeded = seedPaymentBrands({
  debitTax: 1.8, creditTax: 2.6, voucherTax: 3.6,
  tax: 0, royalties: 0, marketing: 0, profitMargin: 20,
});
assert.equal(seeded.cardBrands.length, 1);
assert.equal(seeded.voucherBrands.length, 1);
near(summarizePaymentBrands(seeded.cardBrands, seeded.voucherBrands).combined, 2.9);

// Bandeiras salvas têm prioridade no seed
const seeded2 = seedPaymentBrands({
  debitTax: 9, creditTax: 9, voucherTax: 9,
  tax: 0, royalties: 0, marketing: 0, profitMargin: 20,
  cardBrands: [visa], voucherBrands: [alelo],
});
assert.equal(seeded2.cardBrands[0].name, 'Visa');

// Vazio não quebra
near(summarizePaymentBrands([], []).combined, 0);

console.log('paymentBrands: cenários OK');
