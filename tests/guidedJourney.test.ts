import test from 'node:test';
import assert from 'node:assert/strict';
import { computeGuidedJourney } from '../utils/guidedJourney';

test('Jornada guiada: cadastro novo começa em Despesas, 0%', () => {
  const j = computeGuidedJourney({ expenses: [], cfi: {}, ingredients: [], products: [], monthlyRevenue: [] });
  assert.equal(j.progressPercent, 0);
  assert.equal(j.nextStep?.id, 'expenses');
  assert.ok(j.steps.every((s) => !s.done));
});

test('Jornada guiada: parcial detecta concluídas e próximo passo', () => {
  const j = computeGuidedJourney({
    expenses: [{}, {}],
    cfi: { debitTax: 1.8, profitMargin: 20 },
    ingredients: [{}],
    products: [{ ingredients: [] }],
    monthlyRevenue: [],
  });
  assert.deepEqual(j.steps.map((s) => s.done), [true, true, true, false, false, false]);
  assert.equal(j.progressPercent, 50);
  assert.equal(j.nextStep?.id, 'catalog');
});

test('Jornada guiada: dados completos, 100% sem próximo passo', () => {
  const j = computeGuidedJourney({
    expenses: [{}],
    cfi: { debitTax: 1.8, profitMargin: 20 },
    ingredients: [{}],
    products: [{ ingredients: [{}], fixedPriceStore: 24.9 }],
    monthlyRevenue: [{}],
  });
  assert.equal(j.progressPercent, 100);
  assert.equal(j.nextStep, null);
});

test('Jornada guiada: dados ausentes não quebram', () => {
  const j = computeGuidedJourney({});
  assert.equal(j.steps.length, 6);
  assert.equal(j.nextStep?.id, 'expenses');
});

test('CFI: só taxa de débito, sem margem, não conclui', () => {
  const j = computeGuidedJourney({ expenses: [{}], cfi: { debitTax: 1.8 } });
  assert.equal(j.steps[1].done, false);
});
test('CFI: taxas sem margem não conclui', () => {
  const j = computeGuidedJourney({ expenses: [{}], cfi: { debitTax: 1.8, creditTax: 2.6, voucherTax: 3.6 } });
  assert.equal(j.steps[1].done, false);
});
test('CFI: valores padrão sem despesas não conclui', () => {
  const j = computeGuidedJourney({ expenses: [], cfi: { debitTax: 1.9, creditTax: 5.38, voucherTax: 7.99, profitMargin: 20 } });
  assert.equal(j.steps[1].done, false);
});
test('CFI: despesas + taxa de cartão + margem conclui', () => {
  const j = computeGuidedJourney({ expenses: [{}], cfi: { creditTax: 2.6, profitMargin: 15 } });
  assert.equal(j.steps[1].done, true);
});
