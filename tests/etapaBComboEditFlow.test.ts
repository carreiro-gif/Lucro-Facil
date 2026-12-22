import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  resolveAppNavigationTarget,
  resolveRequestedComboId,
} from '../components/pricing/pricingNavigation';
import { cloneComboItems, findComboById } from '../pages/Combos';
import { Combo } from '../types';

const readFile = (relPath: string): string =>
  fs.readFileSync(path.join(process.cwd(), relPath), 'utf8');

const SAMPLE_COMBOS: Combo[] = [
  {
    id: 'combo-a',
    name: 'Combo Clássico',
    description: 'Burger + Fritas + Bebida',
    category: 'Combos Individuais',
    type: 'fixed',
    items: [
      { productId: 'prod-burger', quantity: 1 },
      { productId: 'prod-fries', quantity: 1 },
    ],
    freeChoiceCount: 2,
    fixedPriceStore: 39.9,
    profitMargin: 22,
    ifoodFee: 28.2,
    food99Fee: 17.1,
    keetaFee: 13.1,
    ifoodDelivery: 5.99,
    food99Delivery: 4.99,
    keetaDelivery: 0,
    ifoodCoupon: 0,
    food99Coupon: 0,
    keetaCoupon: 0,
    ciValue: 10,
    customPackagingCost: 2.5,
    packagingDeductionMode: 'keep_all',
    order: 0,
  },
  {
    id: 'combo-b',
    name: 'Combo Duplo Escolha Livre',
    description: 'Escolha 2 burgers',
    category: 'Combos Casal',
    type: 'free_choice',
    items: [
      { productId: 'prod-burger', quantity: 2 },
      { productId: 'prod-soda', quantity: 2 },
    ],
    freeChoiceCount: 2,
    fixedPriceStore: 69.9,
    profitMargin: 18,
    ifoodFee: 15.2,
    food99Fee: 12.1,
    keetaFee: 13.1,
    ifoodDelivery: 7,
    food99Delivery: 5,
    keetaDelivery: 3.5,
    ifoodCoupon: 2,
    food99Coupon: 0,
    keetaCoupon: 0,
    ciValue: 5,
    customPackagingCost: 3.2,
    packagingDeductionMode: 'exclude_item_packaging',
    order: 1,
  },
];

test('Etapa B — resolveRequestedComboId normaliza e descarta valores inválidos', () => {
  assert.equal(resolveRequestedComboId('  combo-a  '), 'combo-a');
  assert.equal(resolveRequestedComboId(''), undefined);
  assert.equal(resolveRequestedComboId('   '), undefined);
  assert.equal(resolveRequestedComboId(undefined), undefined);
  assert.equal(resolveRequestedComboId(null), undefined);
  assert.equal(resolveRequestedComboId(123), undefined);
});

test('Etapa B — resolveAppNavigationTarget preserva comboId em pricing/combos e rota legada combos', () => {
  const fromCatalog = resolveAppNavigationTarget('pricing', 'combos', 'combo-a');
  assert.deepEqual(fromCatalog, {
    activeTab: 'pricing',
    pricingSection: 'combos',
    comboId: 'combo-a',
  });

  const fromLegacyRoute = resolveAppNavigationTarget('combos', undefined, 'combo-b');
  assert.deepEqual(fromLegacyRoute, {
    activeTab: 'pricing',
    pricingSection: 'combos',
    comboId: 'combo-b',
  });

  const trimmed = resolveAppNavigationTarget('pricing', 'combos', '  combo-a  ');
  assert.equal(trimmed.comboId, 'combo-a');

  // Compatibilidade 100% com chamadas antigas sem comboId
  assert.deepEqual(resolveAppNavigationTarget('combos'), {
    activeTab: 'pricing',
    pricingSection: 'combos',
  });
  assert.deepEqual(resolveAppNavigationTarget('pricing', 'combos'), {
    activeTab: 'pricing',
    pricingSection: 'combos',
  });
  assert.deepEqual(resolveAppNavigationTarget('pricing', 'products', 'combo-a'), {
    activeTab: 'pricing',
    pricingSection: 'products',
  });
  assert.deepEqual(resolveAppNavigationTarget('catalog-central', undefined, 'combo-a'), {
    activeTab: 'catalog-central',
  });
});

test('Etapa B — findComboById localiza o registro exato sem abrir combo errado', () => {
  const foundA = findComboById(SAMPLE_COMBOS, 'combo-a');
  assert.ok(foundA);
  assert.equal(foundA.id, 'combo-a');
  assert.equal(foundA.name, 'Combo Clássico');
  assert.equal(foundA.type, 'fixed');
  assert.equal(foundA.fixedPriceStore, 39.9);
  assert.equal(foundA.profitMargin, 22);

  const foundB = findComboById(SAMPLE_COMBOS, '  combo-b  ');
  assert.ok(foundB);
  assert.equal(foundB.id, 'combo-b');
  assert.equal(foundB.name, 'Combo Duplo Escolha Livre');
  assert.equal(foundB.type, 'free_choice');
  assert.equal(foundB.packagingDeductionMode, 'exclude_item_packaging');

  // ID inexistente ou vazio nunca retorna outro combo
  assert.equal(findComboById(SAMPLE_COMBOS, 'nao-existe'), null);
  assert.equal(findComboById(SAMPLE_COMBOS, ''), null);
  assert.equal(findComboById(SAMPLE_COMBOS, null), null);
  assert.equal(findComboById(undefined, 'combo-a'), null);
});

test('Etapa B — cloneComboItems garante isolamento ao editar e cancelar sem mutar o combo original', () => {
  const original = SAMPLE_COMBOS[0];
  const draftItems = cloneComboItems(original.items);

  assert.notEqual(draftItems, original.items);
  assert.notEqual(draftItems[0], original.items[0]);
  assert.deepEqual(draftItems, original.items);

  // Simula alteração de item dentro do rascunho seguido de descarte/cancelamento
  const updatedDraft = draftItems.map((item, idx) =>
    idx === 0 ? { ...item, quantity: 99, productId: 'outro-produto' } : item
  );

  assert.equal(updatedDraft[0].quantity, 99);
  assert.equal(updatedDraft[0].productId, 'outro-produto');
  assert.equal(original.items[0].quantity, 1);
  assert.equal(original.items[0].productId, 'prod-burger');

  assert.deepEqual(cloneComboItems(undefined), []);
});

test('Etapa B — edição sequencial de combos diferentes e salvamento sem duplicação', () => {
  let stored = SAMPLE_COMBOS.map((c) => ({ ...c, items: cloneComboItems(c.items) }));

  // Abrir combo A, alterar rascunho, cancelar (sem aplicar updateCombo)
  const editA = findComboById(stored, 'combo-a')!;
  const draftAItems = cloneComboItems(editA.items).map((it, i) =>
    i === 0 ? { ...it, quantity: 5 } : it
  );
  assert.equal(draftAItems[0].quantity, 5);
  assert.equal(stored.find((c) => c.id === 'combo-a')!.items[0].quantity, 1);

  // Em seguida, abrir combo B e salvar alteração via updateCombo equivalente (por ID exato)
  const editB = findComboById(stored, 'combo-b')!;
  const draftBItems = cloneComboItems(editB.items).map((it, i) =>
    i === 1 ? { ...it, quantity: 4 } : it
  );
  const payloadB = {
    name: 'Combo Duplo Atualizado',
    items: cloneComboItems(draftBItems),
    profitMargin: 25,
    fixedPriceStore: 74.9,
  };

  stored = stored.map((combo) =>
    combo.id === editB.id ? { ...combo, ...payloadB } : combo
  );

  // Sem duplicação, combo A intacto, combo B atualizado com dados preservados
  assert.equal(stored.length, 2);
  assert.equal(stored[0].id, 'combo-a');
  assert.equal(stored[0].name, 'Combo Clássico');
  assert.equal(stored[0].items[0].quantity, 1);
  assert.equal(stored[1].id, 'combo-b');
  assert.equal(stored[1].name, 'Combo Duplo Atualizado');
  assert.equal(stored[1].profitMargin, 25);
  assert.equal(stored[1].fixedPriceStore, 74.9);
  assert.equal(stored[1].items[1].quantity, 4);
  assert.equal(stored[1].order, 1);
  assert.equal(stored[1].category, 'Combos Casal');
});

test('Etapa B — fiação de ponta a ponta preservada em CatalogCentral, App, Pricing e Combos', () => {
  const catalogSrc = readFile('pages/CatalogCentral.tsx');
  const modalsSrc = readFile('components/catalog/CatalogModals.tsx');
  const appSrc = readFile('App.tsx');
  const pricingSrc = readFile('pages/Pricing.tsx');
  const combosSrc = readFile('pages/Combos.tsx');

  // CatalogCentral extrai comboId real e envia no change-tab
  assert.match(catalogSrc, /const handleEditComboInPricing = \(comboOrId\?: Combo \| string\) =>/);
  assert.match(catalogSrc, /\.\.\.\(comboId \? \{ comboId \} : \{\}\)/);
  assert.match(catalogSrc, /onClick=\{\(\) => handleEditComboInPricing\(combo\.id\)\}/);
  assert.match(catalogSrc, /onClick=\{\(\) => handleEditComboInPricing\(\)\}/);
  assert.match(catalogSrc, /onEditCombo=\{handleEditComboInPricing\}/);

  // CatalogModals continua passando o combo real selecionado
  assert.match(modalsSrc, /onEditCombo\(target\.combo\)/);

  // App.tsx preserva, repassa e limpa pendingComboEditId
  assert.match(appSrc, /pendingComboEditId/);
  assert.match(appSrc, /navigateTab\(targetTab, customEvent\.detail\.subTab, customEvent\.detail\.comboId\)/);
  assert.match(appSrc, /initialComboEditId=\{pendingComboEditId\}/);
  assert.match(appSrc, /onInitialComboEditConsumed=\{handleConsumePendingComboEdit\}/);

  // Pricing.tsx repassa as props para CombosWorkspace
  assert.match(pricingSrc, /initialComboEditId\?: string \| null;/);
  assert.match(pricingSrc, /onInitialComboEditConsumed\?: \(\) => void;/);
  assert.match(pricingSrc, /initialComboEditId=\{initialComboEditId\}/);
  assert.match(pricingSrc, /onInitialComboEditConsumed=\{onInitialComboEditConsumed\}/);

  // Combos.tsx reutiliza o editor oficial handleOpenModal, clona itens e limpa estado ao fechar
  assert.match(combosSrc, /const targetCombo = findComboById\(combos, normalizedId\);/);
  assert.match(combosSrc, /handleOpenModal\(targetCombo\);/);
  assert.match(combosSrc, /setItems\(cloneComboItems\(combo\.items\)\);/);
  assert.match(combosSrc, /items: cloneComboItems\(items\),/);
  assert.match(combosSrc, /const handleCloseModal = \(\) => \{/);
  assert.match(combosSrc, /setEditingId\(null\);/);
  assert.match(combosSrc, /onClick=\{handleCloseModal\}[^>]*>Descartar</);

  // Nenhum código muta newItems[index][field] in-place
  assert.equal(/newItems\[index\]\[field\]\s*=/.test(combosSrc), false);
});

test('Etapa B — garante uso seguro do fallback em combos legados sem taxas opcionais', () => {
  const combosSrc = readFile('pages/Combos.tsx');
  assert.match(combosSrc, /setIfoodFee\(combo\.ifoodFee \?\? ifoodTotalFeeDefault\);/);
  assert.match(combosSrc, /setIfoodDelivery\(combo\.ifoodDelivery \?\? platformConfig\.ifood\.delivery\);/);
  assert.match(combosSrc, /setFood99Fee\(combo\.food99Fee \?\? food99TotalFeeDefault\);/);
  assert.match(combosSrc, /setKeetaFee\(combo\.keetaFee \?\? keetaTotalFeeDefault\);/);
  assert.match(combosSrc, /setCiVal\(combo\.ciValue \?\? platformConfig\.ifood\.ciValue\);/);
});
