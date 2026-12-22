import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildCatalogSummary,
  canExpandProductComposition,
  CATALOG_HELP_TEXTS,
  filterAndSortCatalogProducts,
  filterAndSortCombos,
  getStoreInitials,
  resolveAvailableCategoryFilterOptions,
  resolveChannelDisplaySlots,
  resolveCompositionModeLabel,
  resolveProductStatusDisplay,
  resolveStoreSelectionState,
} from '../components/catalog/catalogCentralModel';
import {
  resolveCatalogProduct,
  resolveProductPracticedPrices,
} from '../services/catalogAdapter';
import { Combo, Ingredient, MeasureUnit, MenuCategory, Product } from '../types';

const readFile = (relPath: string): string =>
  fs.readFileSync(path.join(process.cwd(), relPath), 'utf8');

const MENU_CATEGORIES: MenuCategory[] = [
  { id: 'cat_burger', name: 'Hambúrgueres', order: 0 },
  { id: 'cat_drink', name: 'Bebidas', order: 1 },
  { id: 'cat_side', name: 'Acompanhamentos', order: 2 },
];

const COMBO_CATEGORIES = ['Combos Individuais', 'Combos Família'];

const INGREDIENTS: Ingredient[] = [
  {
    id: 'ing_pao',
    name: 'Pão Brioche',
    unit: MeasureUnit.UN,
    price: 15,
    packageQuantity: 10,
    lossPercent: 0,
  },
  {
    id: 'ing_carne',
    name: 'Carne Blend',
    unit: MeasureUnit.KG,
    price: 40,
    packageQuantity: 1,
    lossPercent: 0,
  },
];

const PRODUCT_WITH_FICHA: Product = {
  id: 'p_burger',
  name: 'X-Casa Artesanal',
  category: 'Hambúrgueres',
  categoryId: 'cat_burger',
  catalogMode: 'with_ficha',
  ingredients: [
    { ingredientId: 'ing_pao', quantity: 1, recipeUnit: MeasureUnit.UN },
    { ingredientId: 'ing_carne', quantity: 150, recipeUnit: MeasureUnit.G },
  ],
  fixedPriceStore: 32,
  pricing: {
    ifood: { practicedPrice: 39.9 },
    ifoodHits: { practicedPrice: 36.9 },
    food99: { practicedPrice: 37.9 },
    keeta: { practicedPrice: 35.9 },
  },
  order: 0,
};

const PRODUCT_SIMPLE_RESALE: Product = {
  id: 'p_coca',
  name: 'Coca-Cola Lata 350ml',
  category: 'Bebidas',
  categoryId: 'cat_drink',
  catalogMode: 'simple_resale',
  directUnitCost: 2.5,
  ingredients: [],
  fixedPriceStore: 7,
  pricing: {
    ifood: { practicedPrice: 9.5 },
  },
  order: 0,
};

const PRODUCT_EMPTY_FICHA: Product = {
  id: 'p_empty_ficha',
  name: 'Fritas Especiais',
  category: 'Acompanhamentos',
  categoryId: 'cat_side',
  catalogMode: 'with_ficha',
  ingredients: [],
  order: 0,
};

const PRODUCT_LEGACY_UNCLASSIFIED: Product = {
  id: 'p_legacy',
  name: 'Item Legado',
  category: 'Hambúrgueres',
  categoryId: 'cat_burger',
  ingredients: [],
  order: 1,
};

const PRODUCT_PARTIAL: Product = {
  id: 'p_partial',
  name: 'Água sem Gás',
  category: 'Bebidas',
  categoryId: 'cat_drink',
  catalogMode: 'simple_resale',
  directUnitCost: 1.2,
  ingredients: [],
  order: 1,
};

const COMBOS: Combo[] = [
  {
    id: 'c_ind',
    name: 'Combo X-Casa Individual',
    category: 'Combos Individuais',
    items: [
      { productId: 'p_burger', quantity: 1 },
      { productId: 'p_coca', quantity: 1 },
    ],
    profitMargin: 20,
    ifoodFee: 23,
    food99Fee: 12,
    keetaFee: 12,
    ifoodDelivery: 0,
    food99Delivery: 0,
    keetaDelivery: 0,
    ifoodCoupon: 0,
    food99Coupon: 0,
    keetaCoupon: 0,
    ciValue: 0,
    fixedPriceStore: 36,
    pricing: {
      ifood: { practicedPrice: 44.9 },
      keeta: { practicedPrice: 41.9 },
    },
    order: 0,
  },
  {
    id: 'c_fam',
    name: 'Combo Família Turbo',
    category: 'Combos Família',
    items: [{ productId: 'p_burger', quantity: 2 }],
    profitMargin: 22,
    ifoodFee: 23,
    food99Fee: 12,
    keetaFee: 12,
    ifoodDelivery: 0,
    food99Delivery: 0,
    keetaDelivery: 0,
    ifoodCoupon: 0,
    food99Coupon: 0,
    keetaCoupon: 0,
    ciValue: 0,
    order: 1,
  },
];

const resolveAll = () =>
  [
    PRODUCT_WITH_FICHA,
    PRODUCT_SIMPLE_RESALE,
    PRODUCT_EMPTY_FICHA,
    PRODUCT_LEGACY_UNCLASSIFIED,
    PRODUCT_PARTIAL,
  ].map((product) => ({
    product,
    resolved: resolveCatalogProduct({
      product,
      ingredients: INGREDIENTS,
      menuCategories: MENU_CATEGORIES,
    }),
  }));

test('1. Resumo real do Cardápio Central contabiliza produtos, modos, combos e pendências sem mocks', () => {
  const entries = resolveAll();
  const summary = buildCatalogSummary(entries, COMBOS);

  assert.equal(summary.totalProducts, 5);
  assert.equal(summary.withFichaCount, 2);
  assert.equal(summary.simpleResaleCount, 2);
  assert.equal(summary.legacyUnclassifiedCount, 1);
  assert.equal(summary.combosCount, 2);
  assert.equal(summary.totalItems, 7);
  assert.equal(summary.pendingReviewCount, 1);
  assert.equal(summary.pendingCostCount, 1);
});

test('2. Abas segmentadas filtram corretamente Todos, Sem ficha, Com ficha e Combos', () => {
  const entries = resolveAll();

  assert.equal(
    filterAndSortCatalogProducts(entries, {
      tab: 'all',
      searchTerm: '',
      categoryFilter: 'all',
      statusFilter: 'all',
      sortBy: 'default',
    }).length,
    5
  );

  const simple = filterAndSortCatalogProducts(entries, {
    tab: 'simple',
    searchTerm: '',
    categoryFilter: 'all',
    statusFilter: 'all',
    sortBy: 'default',
  });
  assert.deepEqual(
    simple.map((e) => e.product.id).sort(),
    ['p_coca', 'p_partial']
  );

  const withFicha = filterAndSortCatalogProducts(entries, {
    tab: 'with_ficha',
    searchTerm: '',
    categoryFilter: 'all',
    statusFilter: 'all',
    sortBy: 'default',
  });
  assert.deepEqual(
    withFicha.map((e) => e.product.id).sort(),
    ['p_burger', 'p_empty_ficha']
  );

  assert.equal(
    filterAndSortCatalogProducts(entries, {
      tab: 'combos',
      searchTerm: '',
      categoryFilter: 'all',
      statusFilter: 'all',
      sortBy: 'default',
    }).length,
    0
  );

  assert.equal(
    filterAndSortCombos(COMBOS, {
      tab: 'combos',
      searchTerm: '',
      categoryFilter: 'all',
      sortBy: 'default',
    }).length,
    2
  );
  assert.equal(
    filterAndSortCombos(COMBOS, {
      tab: 'simple',
      searchTerm: '',
      categoryFilter: 'all',
      sortBy: 'default',
    }).length,
    0
  );
});

test('3. Busca, filtro de categoria, filtro de situação e ordenação funcionam corretamente', () => {
  const entries = resolveAll();

  // Busca por nome
  const bySearch = filterAndSortCatalogProducts(entries, {
    tab: 'all',
    searchTerm: 'coca',
    categoryFilter: 'all',
    statusFilter: 'all',
    sortBy: 'default',
  });
  assert.deepEqual(
    bySearch.map((e) => e.product.id),
    ['p_coca']
  );

  // Categoria por ID
  const byCat = filterAndSortCatalogProducts(entries, {
    tab: 'all',
    searchTerm: '',
    categoryFilter: 'cat_drink',
    statusFilter: 'all',
    sortBy: 'default',
  });
  assert.equal(byCat.length, 2);

  // Situação cadastral
  const pendingCost = filterAndSortCatalogProducts(entries, {
    tab: 'all',
    searchTerm: '',
    categoryFilter: 'all',
    statusFilter: 'pending_cost',
    sortBy: 'default',
  });
  assert.deepEqual(
    pendingCost.map((e) => e.product.id),
    ['p_empty_ficha']
  );

  const partial = filterAndSortCatalogProducts(entries, {
    tab: 'all',
    searchTerm: '',
    categoryFilter: 'all',
    statusFilter: 'partial',
    sortBy: 'default',
  });
  assert.deepEqual(
    partial.map((e) => e.product.id),
    ['p_partial']
  );

  const pendingReview = filterAndSortCatalogProducts(entries, {
    tab: 'all',
    searchTerm: '',
    categoryFilter: 'all',
    statusFilter: 'pending_review',
    sortBy: 'default',
  });
  assert.deepEqual(
    pendingReview.map((e) => e.product.id),
    ['p_legacy']
  );

  // Ordenação maior CMV
  const sortedDesc = filterAndSortCatalogProducts(entries, {
    tab: 'all',
    searchTerm: '',
    categoryFilter: 'all',
    statusFilter: 'all',
    sortBy: 'cmv_desc',
  });
  assert.equal(sortedDesc[0].product.id, 'p_burger');
  assert.equal(sortedDesc[1].product.id, 'p_coca');
  assert.equal(sortedDesc[2].product.id, 'p_partial');

  // Ordenação menor CMV mantém itens sem custo válido ao final
  const sortedAsc = filterAndSortCatalogProducts(entries, {
    tab: 'all',
    searchTerm: '',
    categoryFilter: 'all',
    statusFilter: 'all',
    sortBy: 'cmv_asc',
  });
  assert.equal(sortedAsc[0].product.id, 'p_partial');
  assert.equal(sortedAsc[1].product.id, 'p_coca');
  assert.equal(sortedAsc[2].product.id, 'p_burger');
});

test('4. Categorias de produtos e categorias de combos permanecem estritamente separadas', () => {
  const entries = resolveAll();

  const prodOpts = resolveAvailableCategoryFilterOptions({
    tab: 'all',
    menuCategories: MENU_CATEGORIES,
    comboCategories: COMBO_CATEGORIES,
    entries,
  });
  assert.deepEqual(
    prodOpts.map((o) => o.label),
    ['Hambúrgueres', 'Bebidas', 'Acompanhamentos']
  );

  const comboOpts = resolveAvailableCategoryFilterOptions({
    tab: 'combos',
    menuCategories: MENU_CATEGORIES,
    comboCategories: COMBO_CATEGORIES,
    entries,
  });
  assert.deepEqual(
    comboOpts.map((o) => o.label),
    ['Combos Individuais', 'Combos Família']
  );

  const filteredCombos = filterAndSortCombos(COMBOS, {
    tab: 'combos',
    searchTerm: '',
    categoryFilter: 'Combos Família',
    sortBy: 'default',
  });
  assert.deepEqual(
    filteredCombos.map((c) => c.id),
    ['c_fam']
  );
});

test('5. Expansão de composição é permitida APENAS para produtos com ficha e ingredientes', () => {
  const entries = resolveAll();
  const find = (id: string) => entries.find((e) => e.product.id === id)!;

  assert.equal(
    canExpandProductComposition(find('p_burger').product, find('p_burger').resolved),
    true
  );
  assert.equal(
    canExpandProductComposition(find('p_coca').product, find('p_coca').resolved),
    false
  );
  assert.equal(
    canExpandProductComposition(
      find('p_empty_ficha').product,
      find('p_empty_ficha').resolved
    ),
    false
  );
  assert.equal(
    canExpandProductComposition(find('p_legacy').product, find('p_legacy').resolved),
    false
  );
});

test('6. Os 5 canais exibem apenas preços praticados reais e nunca inventam valores ausentes', () => {
  // Produto com todos os 5 canais configurados
  const fullSlots = resolveChannelDisplaySlots(
    resolveProductPracticedPrices(PRODUCT_WITH_FICHA)
  );
  assert.equal(fullSlots.length, 5);
  assert.deepEqual(
    fullSlots.map((s) => s.key),
    ['loja', 'ifood', 'ifoodHits', 'food99', 'keeta']
  );
  assert.equal(fullSlots.find((s) => s.key === 'ifoodHits')?.practicedPrice, 36.9);
  assert.equal(fullSlots.find((s) => s.key === 'ifoodHits')?.isConfigured, true);

  // Produto com iFood convencional mas SEM preço próprio no iFood Hits e sem 99Food/Keeta
  const partialSlots = resolveChannelDisplaySlots(
    resolveProductPracticedPrices(PRODUCT_SIMPLE_RESALE)
  );
  const hitsSlot = partialSlots.find((s) => s.key === 'ifoodHits')!;
  assert.equal(hitsSlot.isConfigured, false);
  assert.equal(hitsSlot.practicedPrice, null);
  assert.equal(hitsSlot.referencePrice, 9.5);
  assert.equal(hitsSlot.referenceNote, 'Sem preço Hits próprio');

  assert.equal(partialSlots.find((s) => s.key === 'food99')?.isConfigured, false);
  assert.equal(partialSlots.find((s) => s.key === 'food99')?.practicedPrice, null);
  assert.equal(partialSlots.find((s) => s.key === 'keeta')?.isConfigured, false);
  assert.equal(partialSlots.find((s) => s.key === 'keeta')?.practicedPrice, null);
});

test('7. Labels de modo e integridade cadastral são consistentes e claros', () => {
  const entries = resolveAll();
  const find = (id: string) => entries.find((e) => e.product.id === id)!.resolved;

  assert.equal(resolveProductStatusDisplay(find('p_burger')).label, 'Completo');
  assert.equal(resolveProductStatusDisplay(find('p_partial')).label, 'Cadastro parcial');
  assert.equal(
    resolveProductStatusDisplay(find('p_empty_ficha')).label,
    'Custo pendente'
  );
  assert.equal(
    resolveProductStatusDisplay(find('p_legacy')).label,
    'Aguardando revisão'
  );

  assert.equal(resolveCompositionModeLabel('with_ficha').label, 'Com ficha técnica');
  assert.equal(resolveCompositionModeLabel('simple_resale').label, 'Sem ficha técnica');
  assert.equal(
    resolveCompositionModeLabel('legacy_unclassified').label,
    'Classificação pendente'
  );
});

test('8. Ajuda contextual possui entradas específicas e únicas para todos os controles obrigatórios', () => {
  const entries = Object.entries(CATALOG_HELP_TEXTS);
  assert.ok(entries.length >= 25);

  const seenTexts = new Set<string>();
  for (const [key, entry] of entries) {
    assert.ok(entry.title.trim().length >= 4, `Título curto demais em ${key}`);
    assert.ok(entry.text.trim().length >= 40, `Texto curto demais em ${key}`);
    assert.equal(
      seenTexts.has(entry.text.trim()),
      false,
      `Texto de ajuda duplicado detectado em ${key}`
    );
    seenTexts.add(entry.text.trim());
  }
});

test('9. Tela de Seleção de Lojas trata corretamente estados loading, error, empty e ready', () => {
  assert.equal(
    resolveStoreSelectionState({ storesCount: 2, isLoading: true, error: null }),
    'loading'
  );
  assert.equal(
    resolveStoreSelectionState({
      storesCount: 2,
      isLoading: false,
      error: 'Falha de rede',
    }),
    'error'
  );
  assert.equal(
    resolveStoreSelectionState({ storesCount: 0, isLoading: false, error: null }),
    'empty'
  );
  assert.equal(
    resolveStoreSelectionState({ storesCount: 3, isLoading: false, error: null }),
    'ready'
  );

  assert.equal(getStoreInitials('Matriz Centro'), 'MC');
  assert.equal(getStoreInitials('Hamburgueria'), 'HA');
  assert.equal(getStoreInitials(''), 'LJ');
});

test('10. Integração de rotas, uso de ContextualHelp e ausência de termos proibidos ou motor duplicado', () => {
  const appSrc = readFile('App.tsx');
  const sidebarSrc = readFile('components/Sidebar.tsx');
  const catalogSrc = readFile('pages/CatalogCentral.tsx');
  const modalsSrc = readFile('components/catalog/CatalogModals.tsx');
  const storeListSrc = readFile('pages/StoreList.tsx');
  const modelSrc = readFile('components/catalog/catalogCentralModel.ts');

  // Navegação unificada em Cardápio mantendo rota legada products intacta em App.tsx
  assert.match(appSrc, /case 'catalog-central': return <CatalogCentral \/>;/);
  assert.match(appSrc, /case 'products': return <Products \/>;/);
  assert.match(sidebarSrc, /'catalog-central': \{ label: 'Cardápio'/);
  assert.equal(/^\s*products:\s*\{/m.test(sidebarSrc), false);

  // Uso de ContextualHelp e reuso do adaptador oficial (sem motor paralelo)
  assert.match(catalogSrc, /ContextualHelp/);
  assert.match(catalogSrc, /resolveCatalogProductItem/);
  assert.match(catalogSrc, /resolveProductPracticedPrices/);
  assert.match(catalogSrc, /computeRecipeLineSubtotal/);
  assert.match(catalogSrc, /getComboCMV/);
  assert.match(modalsSrc, /computeRecipeLineSubtotal/);
  assert.match(modalsSrc, /getProductCMV/);

  // Proibição estrita de marca legada / nome proibido nos novos/alterados arquivos
  const combined = [catalogSrc, modalsSrc, storeListSrc, modelSrc].join('\n');
  assert.equal(/dna do lucro/i.test(combined), false);
  assert.equal(/\bmagno\b/i.test(combined), false);
  assert.equal(/financeiro food/i.test(combined), false);

  // StoreList preserva props essenciais e suporta estados
  assert.match(storeListSrc, /onSelectStore/);
  assert.match(storeListSrc, /onAddStore/);
  assert.match(storeListSrc, /onUpdateStore/);
  assert.match(storeListSrc, /onDeleteStore/);
  assert.match(storeListSrc, /onReplicate/);
  assert.match(storeListSrc, /store-list-loading/);
  assert.match(storeListSrc, /store-list-error/);
  assert.match(storeListSrc, /store-list-empty/);
});
