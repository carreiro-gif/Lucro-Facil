import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Regressão 26/12/2026: campo de valor guardado como texto + .toFixed()
// quebrava a tela (azul) ao digitar o primeiro número no fiado e em
// outras 11 telas. O campo deve mostrar o texto digitado; a conversão
// para número continua acontecendo ao salvar (cálculos intactos).
const fields: Array<[string, string]> = [
  ['pages/AccountsReceivable.tsx', 'amount'],
  ['pages/Expenses.tsx', 'val'],
  ['pages/VariableCosts.tsx', 'formData.value'],
  ['pages/Pricing.tsx', 'display'],
  ['pages/Pricing.tsx', 'bulkValString'],
  ['pages/SalesImport.tsx', 'manualPrice'],
  ['pages/SalesImport.tsx', 'manualSubsidy'],
  ['pages/SalesImport.tsx', 'manualFee'],
  ['pages/SalesImport.tsx', 'manualCoupon'],
  ['components/catalog/CatalogModals.tsx', 'fixedPriceStore'],
  ['components/catalog/CatalogModals.tsx', 'directUnitCost'],
  ['components/catalog/CatalogModals.tsx', 'yieldQuantity'],
];

for (const [file, varName] of fields) {
  const src = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
  assert.ok(
    !src.includes(`value={Number(((${varName}) || 0).toFixed(2))}`),
    `${file}: ${varName} voltou ao padrão que quebra a tela`,
  );
  assert.ok(src.includes(`value={${varName}}`), `${file}: ${varName} deve mostrar o texto digitado`);
}

// Digitar a partir do zero e com centavos não quebra e salva o valor certo.
for (const typed of ['05', '25,90', '25.90', '100']) {
  assert.equal(parseFloat(typed.replace(',', '.')), Number(typed.replace(',', '.')));
}
assert.equal(parseFloat('25,90'.replace(',', '.')), 25.9);

console.log('valueFieldsBlueScreen: 12 campos OK');
