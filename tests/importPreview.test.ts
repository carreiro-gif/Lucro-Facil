import test from 'node:test';
import assert from 'node:assert/strict';
import { parseImportText } from '../utils/importParser';
import { applySaveResults, buildPreviewRows, confirmedItems, isImportAlreadySaved, makeImportId, isRowPendingReview, isRowValid, markDuplicates, removeRow, stampImportIds, updateRow, ImportPreviewRow } from '../utils/importPreview';

const rowsFrom = (text: string, existing: string[] = []) =>
  markDuplicates(buildPreviewRows(parseImportText(text, existing), 'Fixa'), existing);
/** Revisão explícita do usuário: confirma categoria e escolhe patrimônio em todas as linhas. */
const reviewed = (rows: ReturnType<typeof rowsFrom>): ImportPreviewRow[] =>
  rows.map((r) => ({ ...r, categoryConfirmed: true, tipoPatrimonio: 'Jurídica' as const }));

test('prévia não grava e categoria sugerida/patrimônio pendentes bloqueiam confirmação', () => {
  const rows = rowsFrom('Aluguel - R$ 1.800,00\nInternet 119,90');
  assert.equal(rows.length, 2);
  assert.ok(rows.every((r) => !r.categoryConfirmed && r.tipoPatrimonio === null));
  assert.deepEqual(confirmedItems(rows), []);
  assert.ok(rows.every(isRowPendingReview));
  const items = confirmedItems(reviewed(rows));
  assert.deepEqual(items.map(({ name, value, category, tipo_patrimonio }) => ({ name, value, category, tipo_patrimonio })), [
    { name: 'Aluguel', value: 1800, category: 'Fixa', tipo_patrimonio: 'Jurídica' },
    { name: 'Internet', value: 119.9, category: 'Fixa', tipo_patrimonio: 'Jurídica' },
  ]);
});

test('confirmar categoria sem patrimônio (e vice-versa) não libera a linha', () => {
  const rows = rowsFrom('Energia 450,90');
  const onlyCategory = updateRow(rows, rows[0].id, { categoryConfirmed: true });
  assert.equal(isRowValid(onlyCategory[0]), false);
  const onlyPatrimonio = updateRow(rows, rows[0].id, { tipoPatrimonio: 'Física' });
  assert.equal(isRowValid(onlyPatrimonio[0]), false);
  const both = updateRow(onlyCategory, rows[0].id, { tipoPatrimonio: 'Física' });
  assert.equal(isRowValid(both[0]), true);
  assert.equal(confirmedItems(both)[0].tipo_patrimonio, 'Física');
});

test('edição de nome e valor reflete nos itens confirmados', () => {
  let rows = reviewed(rowsFrom('Energia 450,90'));
  rows = updateRow(rows, rows[0].id, { name: 'Energia elétrica', valueText: '500,00' });
  assert.equal(confirmedItems(rows)[0].name, 'Energia elétrica');
  assert.equal(confirmedItems(rows)[0].value, 500);
});

test('exclusão de linha remove só ela', () => {
  let rows = reviewed(rowsFrom('Aluguel 1.800,00\nInternet 119,90'));
  rows = removeRow(rows, rows[0].id);
  assert.equal(confirmedItems(rows).length, 1);
  assert.equal(confirmedItems(rows)[0].name, 'Internet');
});

test('valor ausente é inválido e nunca confirmado', () => {
  const rows = reviewed(rowsFrom('Conta de luz\nAluguel 1.800,00'));
  assert.equal(isRowValid(rows[0]), false);
  assert.equal(confirmedItems(rows).length, 1);
});

test('duplicidade é sinalizada, não descartada', () => {
  const rows = reviewed(rowsFrom('Aluguel 1.800,00\nAluguel 1.800,00', ['Aluguel']));
  assert.equal(rows.length, 2);
  assert.ok(rows.every((r) => r.duplicate));
  assert.equal(confirmedItems(rows).length, 2);
});

test('falha parcial: gravadas saem da nova tentativa, falhas permanecem', () => {
  const rows = reviewed(rowsFrom('Aluguel 1.800,00\nInternet 119,90'));
  const after = applySaveResults(rows, [
    { rowId: rows[0].id, success: true },
    { rowId: rows[1].id, success: false, error: 'erro simulado' },
  ]);
  assert.equal(after[0].saveStatus, 'saved');
  assert.equal(after[1].saveStatus, 'failed');
  assert.equal(after[1].saveError, 'erro simulado');
  const retry = confirmedItems(after);
  assert.equal(retry.length, 1);
  assert.equal(retry[0].name, 'Internet');
  // Reaplicar resultado não ressuscita nem duplica linha já gravada
  const again = applySaveResults(after, [{ rowId: rows[0].id, success: false }]);
  assert.equal(again[0].saveStatus, 'saved');
  assert.equal(confirmedItems(again).length, 1);
});

test('cancelamento: sem confirmação, nenhum item é produzido para gravação', () => {
  const rows = rowsFrom('Aluguel 1.800,00');
  assert.equal(rows.length, 1);
  assert.deepEqual(confirmedItems(rows), []);
});

const baseItem = { name: 'Aluguel', value: 1800, category: 'Estrutura', tipo_patrimonio: 'Jurídica' as const };
test('idempotência: mesmo conteúdo gera mesmo importId (resposta perdida/recarregar)', () => {
  assert.equal(makeImportId(baseItem, 0, '2026-12'), makeImportId({ ...baseItem }, 0, '2026-12'));
});
test('idempotência: nova tentativa detecta já gravado e não duplica', () => {
  const saved = [{ importId: makeImportId(baseItem, 0, '2026-12') }];
  assert.equal(isImportAlreadySaved(saved, makeImportId(baseItem, 0, '2026-12')), true);
});
test('idempotência: duas legítimas iguais no lote têm IDs diferentes', () => {
  assert.notEqual(makeImportId(baseItem, 0, '2026-12'), makeImportId(baseItem, 1, '2026-12'));
});
test('idempotência: mês diferente gera ID diferente; manual sem importId nunca casa', () => {
  assert.notEqual(makeImportId(baseItem, 0, '2026-12'), makeImportId(baseItem, 0, '2027-01'));
  assert.equal(isImportAlreadySaved([{ importId: undefined }, {}], makeImportId(baseItem, 0, '2026-12')), false);
});

const identicalRows = () => reviewed(rowsFrom('Aluguel 1.800,00\nAluguel 1.800,00'));
test('ocorrência: 1ª grava, 2ª falha; nova tentativa conserva importId original e grava', () => {
  const rows = identicalRows();
  const items = confirmedItems(rows, '2026-12');
  assert.notEqual(items[0].importId, items[1].importId);
  let after = stampImportIds(rows, items);
  after = applySaveResults(after, [
    { rowId: rows[0].id, success: true },
    { rowId: rows[1].id, success: false, error: 'falha' },
  ]);
  const retry = confirmedItems(after, '2026-12');
  assert.equal(retry.length, 1);
  assert.equal(retry[0].importId, items[1].importId);
  assert.equal(isImportAlreadySaved([{ importId: items[0].importId }], retry[0].importId), false);
});
test('ocorrência: falha da 1ª e sucesso da 2ª; nova tentativa segura da 1ª', () => {
  const rows = identicalRows();
  const items = confirmedItems(rows, '2026-12');
  let after = stampImportIds(rows, items);
  after = applySaveResults(after, [
    { rowId: rows[0].id, success: false },
    { rowId: rows[1].id, success: true },
  ]);
  const retry = confirmedItems(after, '2026-12');
  assert.equal(retry.length, 1);
  assert.equal(retry[0].importId, items[0].importId);
});
test('ocorrência: sem congelamento prévio, saved ainda conta na ocorrência', () => {
  const rows = identicalRows();
  const items = confirmedItems(rows, '2026-12');
  const after = applySaveResults(rows, [
    { rowId: rows[0].id, success: true },
    { rowId: rows[1].id, success: false },
  ]);
  assert.equal(confirmedItems(after, '2026-12')[0].importId, items[1].importId);
});
test('reimportação integral após recarregar gera os mesmos IDs; parcial não duplica', () => {
  const first = confirmedItems(identicalRows(), '2026-12');
  const reimported = confirmedItems(identicalRows(), '2026-12');
  assert.deepEqual(reimported.map(i => i.importId), first.map(i => i.importId));
  const savedExpenses = [{ importId: first[0].importId }];
  assert.equal(isImportAlreadySaved(savedExpenses, reimported[0].importId), true);
  assert.equal(isImportAlreadySaved(savedExpenses, reimported[1].importId), false);
});
test('editar linha que falhou gera nova identidade sem colidir com a gravada', () => {
  const rows = identicalRows();
  const items = confirmedItems(rows, '2026-12');
  let after = stampImportIds(rows, items);
  after = applySaveResults(after, [
    { rowId: rows[0].id, success: true },
    { rowId: rows[1].id, success: false },
  ]);
  after = updateRow(after, rows[1].id, { valueText: '1.900,00' });
  const retry = confirmedItems(after, '2026-12');
  assert.equal(retry[0].value, 1900);
  assert.notEqual(retry[0].importId, items[0].importId);
  assert.notEqual(retry[0].importId, items[1].importId);
});

// Testes abaixo são de funções isoladas (lógica pura), sem simulação real de
// recarregamento do navegador nem de persistência no Firestore.
test('isolado: linha registrada não é alterável por updateRow e conserva importId', () => {
  let rows = reviewed(rowsFrom('Aluguel 1.800,00'));
  const items = confirmedItems(rows, '2026-12');
  rows = applySaveResults(stampImportIds(rows, items), [{ rowId: rows[0].id, success: true }]);
  const edited = updateRow(rows, rows[0].id, { name: 'Outro', valueText: '1,00' });
  assert.equal(edited[0].name, 'Aluguel');
  assert.equal(edited[0].importId, items[0].importId);
  assert.deepEqual(confirmedItems(edited, '2026-12'), []);
});
test('isolado: reimportação bloqueia só importIds já persistidos', () => {
  const rows = reviewed(rowsFrom('Aluguel 1.800,00\nInternet 119,90'));
  const items = confirmedItems(rows, '2026-12');
  const persisted = [{ importId: items[0].importId }, {}];
  assert.equal(isImportAlreadySaved(persisted, items[0].importId), true);
  assert.equal(isImportAlreadySaved(persisted, items[1].importId), false);
});
test('isolado: alteração do mês recalcula importIds', () => {
  const rows = reviewed(rowsFrom('Aluguel 1.800,00'));
  assert.notEqual(confirmedItems(rows, '2026-12')[0].importId, confirmedItems(rows, '2027-01')[0].importId);
});
