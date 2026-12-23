import test from 'node:test';
import assert from 'node:assert/strict';
import { parseImportText } from '../utils/importParser';
import {
  buildIngredientPreviewRows,
  convertImportedUnit,
  ingredientRowProblem,
  ingredientRowsToSave,
  markIngredientDuplicates,
  updateIngredientRow,
} from '../utils/importPreviewIngredients';
import { MeasureUnit } from '../types';

test('converte kg/l/dúzia para as unidades do cadastro manual', () => {
  assert.deepEqual(convertImportedUnit('kg', 5), {
    unit: MeasureUnit.G,
    quantity: 5000,
    unitHint: 'veio em kg, convertido para gramas',
  });
  assert.equal(convertImportedUnit('l', 2).quantity, 2000);
  assert.equal(convertImportedUnit('l', 2).unit, MeasureUnit.ML);
  assert.equal(convertImportedUnit('dúzia', 1).quantity, 12);
  assert.equal(convertImportedUnit('cx', 1).unit, MeasureUnit.UN);
  assert.match(convertImportedUnit('cx', 1).unitHint || '', /confira/);
  assert.equal(convertImportedUnit(null, null).unit, MeasureUnit.UN);
});

test('prévia a partir de texto colado: nome, preço, quantidade e unidade', () => {
  const rows = buildIngredientPreviewRows(
    parseImportText('Queijo mussarela 500g R$ 24,90\nCarne bovina 5 kg R$ 189,50'),
  );
  assert.equal(rows.length, 2);
  assert.equal(rows[0].name, 'Queijo mussarela');
  assert.equal(rows[0].priceText, '24,90');
  assert.equal(rows[0].quantityText, '500');
  assert.equal(rows[0].unit, MeasureUnit.G);
  assert.equal(rows[0].include, true);
  assert.equal(rows[1].quantityText, '5000');
  assert.equal(rows[1].unit, MeasureUnit.G);
});

test('duplicado já cadastrado nasce desmarcado e fora do salvamento', () => {
  const rows = buildIngredientPreviewRows(
    parseImportText('Queijo Mussarela 500g 24,90\nBacon em cubos 1kg 32,00', ['queijo mussarela']),
  );
  assert.equal(rows[0].duplicate, true);
  assert.equal(rows[0].include, false);
  const toSave = ingredientRowsToSave(rows);
  assert.equal(toSave.length, 1);
  assert.equal(toSave[0].name, 'Bacon em cubos');
  assert.equal(toSave[0].price, 32);
  assert.equal(toSave[0].packageQuantity, 1000);
});

test('linha sem preço não salva até preencher na prévia editável', () => {
  const [row] = buildIngredientPreviewRows(parseImportText('Óleo de soja 900ml'));
  assert.equal(ingredientRowProblem(row), 'Falta o preço do pacote');
  assert.equal(ingredientRowsToSave([row]).length, 0);
  const fixed = updateIngredientRow([row], row.id, { priceText: '7,49' });
  assert.equal(ingredientRowProblem(fixed[0]), null);
  assert.equal(ingredientRowsToSave(fixed)[0].price, 7.49);
});

test('edição de nome re-sinaliza duplicidade sem descartar a linha', () => {
  const rows = buildIngredientPreviewRows(parseImportText('Pão brioche 12 un 18,00'));
  const edited = markIngredientDuplicates(
    updateIngredientRow(rows, rows[0].id, { name: 'Pão de Hambúrguer' }),
    ['pao de hamburguer'],
  );
  assert.equal(edited.length, 1);
  assert.equal(edited[0].duplicate, true);
  // Marcação do usuário é preservada: o aviso aparece, quem decide é ele.
  assert.equal(edited[0].include, true);
});

test('quantidade zerada ou preço zerado bloqueiam com motivo simples', () => {
  const [row] = buildIngredientPreviewRows(parseImportText('Alface 10,00'));
  assert.match(ingredientRowProblem({ ...row, quantityText: '0' }) || '', /Quantidade/);
  assert.match(ingredientRowProblem({ ...row, priceText: '0' }) || '', /Preço/);
  assert.match(ingredientRowProblem({ ...row, name: ' ' }) || '', /nome/);
});
