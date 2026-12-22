import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import {
  CATALOG_HELP_TEXTS,
  filterAndSortCatalogProducts,
  filterAndSortCombos,
} from '../components/catalog/catalogCentralModel';
import {
  migrateSavedMenuSections,
  resolveAppNavigationTarget,
} from '../components/pricing/pricingNavigation';
import { AuthProvider } from '../context/AuthContext';
import { AppProvider } from '../context/AppContext';
import CatalogCentral from '../pages/CatalogCentral';
import { EMPTY_STATE } from '../constants';
import { GlobalState, MeasureUnit } from '../types';

const readFile = (relPath: string): string =>
  fs.readFileSync(path.join(process.cwd(), relPath), 'utf8');

const SAMPLE_STATE: GlobalState = {
  ...EMPTY_STATE,
  storeInfo: { id: 'store-e6', name: 'Hamburgueria Etapa 6' },
  menuCategories: [
    { id: 'mc-1', name: 'Hambúrgueres', order: 0 },
    { id: 'mc-2', name: 'Bebidas', order: 1 },
  ],
  comboCategories: ['Combos Individuais'],
  ingredients: [
    {
      id: 'ing-1',
      name: 'Pão Brioche',
      unit: MeasureUnit.UN,
      price: 15,
      packageQuantity: 10,
      lossPercent: 0,
    },
    {
      id: 'ing-2',
      name: 'Blend 150g',
      unit: MeasureUnit.UN,
      price: 45,
      packageQuantity: 10,
      lossPercent: 0,
    },
  ],
  products: [
    {
      id: 'p-ficha',
      name: 'X-Burger Etapa 6',
      category: 'Hambúrgueres',
      categoryId: 'mc-1',
      catalogMode: 'with_ficha',
      ingredients: [
        { ingredientId: 'ing-1', quantity: 1, recipeUnit: MeasureUnit.UN },
        { ingredientId: 'ing-2', quantity: 1, recipeUnit: MeasureUnit.UN },
      ],
      fixedPriceStore: 29.9,
      order: 0,
    },
    {
      id: 'p-simple',
      name: 'Refrigerante Lata',
      category: 'Bebidas',
      categoryId: 'mc-2',
      catalogMode: 'simple_resale',
      directUnitCost: 2.8,
      ingredients: [],
      fixedPriceStore: 8.0,
      order: 1,
    },
  ],
  combos: [
    {
      id: 'c-1',
      name: 'Combo Clássico',
      category: 'Combos Individuais',
      items: [
        { productId: 'p-ficha', quantity: 1 },
        { productId: 'p-simple', quantity: 1 },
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
      fixedPriceStore: 34.9,
      order: 0,
    },
  ],
};

test('1. Menu lateral exibe Cardápio (sem Cardápio Central) e remove Ficha Técnica isolada da navegação primária', () => {
  const sidebarSrc = readFile('components/Sidebar.tsx');
  const appSrc = readFile('App.tsx');

  assert.match(sidebarSrc, /'catalog-central': \{ label: 'Cardápio'/);
  assert.equal(/Cardápio Central/.test(sidebarSrc), false);
  assert.match(appSrc, /'catalog-central': 'Cardápio'/);
  assert.equal(/'catalog-central': 'Cardápio Central'/.test(appSrc), false);

  // Não existe entrada duplicada para 'products' na sidebar padrão ou no mapa
  assert.equal(/ids:\s*\[[^\]]*['"]products['"]/.test(sidebarSrc), false);
  assert.equal(/^\s*products:\s*\{/m.test(sidebarSrc), false);
  assert.equal(/Ficha Técnica \(CMV\)/.test(sidebarSrc), false);

  // Ordem principal clara: Cardápio → Insumos → Precificação
  assert.match(
    sidebarSrc,
    /ids:\s*\['catalog-central',\s*'ingredients',\s*'pricing'/
  );
});

test('2. Módulos independentes Insumos, Precificação e Lucratividade permanecem preservados na navegação', () => {
  const sidebarSrc = readFile('components/Sidebar.tsx');
  const appSrc = readFile('App.tsx');

  assert.match(sidebarSrc, /ingredients:\s*\{ label: 'Insumos \/ Sub-receitas'/);
  assert.match(sidebarSrc, /pricing:\s*\{ label: 'Precificação'/);
  assert.match(sidebarSrc, /profit:\s*\{ label: 'Lucro Atual'/);
  // Categorias financeiras preservadas
  assert.match(sidebarSrc, /categories:\s*\{ label: 'Categorias'/);

  assert.match(appSrc, /case 'ingredients': return <Ingredients \/>;/);
  assert.match(appSrc, /case 'pricing':/);
  assert.match(appSrc, /case 'profit': return <Profit \/>;/);
  assert.match(appSrc, /case 'categories': return <FinancialCategories \/>;/);
});

test('3. Rotas legadas (products, combos, catalog-central) e pages/Products.tsx permanecem seguras', () => {
  const appSrc = readFile('App.tsx');
  assert.match(appSrc, /case 'catalog-central': return <CatalogCentral \/>;/);
  assert.match(appSrc, /case 'products': return <Products \/>;/);
  assert.match(appSrc, /case 'combos':/);
  assert.ok(fs.existsSync(path.join(process.cwd(), 'pages/Products.tsx')));

  assert.deepEqual(resolveAppNavigationTarget('combos'), {
    activeTab: 'pricing',
    pricingSection: 'combos',
  });
  assert.deepEqual(resolveAppNavigationTarget('catalog-central'), {
    activeTab: 'catalog-central',
  });
  assert.deepEqual(resolveAppNavigationTarget('products'), {
    activeTab: 'products',
  });
});

test('4. migrateSavedMenuSections promove products salvo em localStorage para catalog-central sem duplicar', () => {
  const defaultSections = [
    { title: 'VISÃO GERAL', ids: ['dashboard'] },
    {
      title: 'CARDÁPIO E PRECIFICAÇÃO',
      ids: ['catalog-central', 'ingredients', 'pricing'],
    },
  ];
  const validIds = defaultSections.flatMap((s) => s.ids);

  // Caso A: usuário tinha apenas 'products' salvo
  const onlyProducts = [{ title: 'MEUS ITENS', ids: ['products', 'ingredients'] }];
  const migratedA = migrateSavedMenuSections(onlyProducts, validIds, defaultSections);
  assert.deepEqual(migratedA[0].ids, ['catalog-central', 'ingredients']);

  // Caso B: usuário já tinha ambos 'catalog-central' e 'products'
  const both = [{ title: 'MEUS ITENS', ids: ['products', 'catalog-central', 'pricing'] }];
  const migratedB = migrateSavedMenuSections(both, validIds, defaultSections);
  assert.deepEqual(migratedB[0].ids, ['catalog-central', 'pricing']);
  assert.equal(migratedB.some((s) => s.ids.includes('products')), false);
});

test('5. Filtros puros retornam listas vazias quando aba ativa é categories', () => {
  const products = filterAndSortCatalogProducts([], {
    tab: 'categories',
    searchTerm: '',
    categoryFilter: 'all',
    statusFilter: 'all',
    sortBy: 'default',
  });
  assert.deepEqual(products, []);

  const combos = filterAndSortCombos(SAMPLE_STATE.combos, {
    tab: 'categories',
    searchTerm: '',
    categoryFilter: 'all',
    sortBy: 'default',
  });
  assert.deepEqual(combos, []);
});

test('6. Renderização SSR do Cardápio exibe título Cardápio (sem Cardápio Central), todas as abas e ações unificadas', () => {
  const html = ReactDOMServer.renderToStaticMarkup(
    React.createElement(
      AuthProvider,
      null,
      React.createElement(
        AppProvider,
        { storeId: 'store-e6', initialData: SAMPLE_STATE },
        React.createElement(CatalogCentral)
      )
    )
  );

  // Título oficial
  assert.ok(html.includes('>Cardápio<'));
  assert.equal(html.includes('Cardápio Central'), false);

  // 5 abas internas
  assert.ok(html.includes('tab-catalog-all'));
  assert.ok(html.includes('tab-catalog-simple'));
  assert.ok(html.includes('tab-catalog-with_ficha'));
  assert.ok(html.includes('tab-catalog-combos'));
  assert.ok(html.includes('tab-catalog-categories'));

  // Itens reais exibidos
  assert.ok(html.includes('X-Burger Etapa 6'));
  assert.ok(html.includes('Refrigerante Lata'));
  assert.ok(html.includes('Combo Clássico'));

  // Ações unificadas da Etapa 6
  assert.ok(html.includes('btn-catalog-select-all'));
  assert.ok(html.includes('Exportar PDF'));
  assert.ok(html.includes('btn-catalog-rename-products'));
  assert.ok(html.includes('btn-delete-prod-p-ficha'));
  assert.ok(html.includes('btn-delete-combo-c-1'));
  assert.ok(html.includes('btn-catalog-new-product'));
  assert.ok(html.includes('btn-catalog-new-category'));
});

test('7. Modais unificados, impressão, ajuda contextual única e ausência de termos proibidos', () => {
  const catalogSrc = readFile('pages/CatalogCentral.tsx');
  const modalsSrc = readFile('components/catalog/CatalogModals.tsx');
  const modelSrc = readFile('components/catalog/catalogCentralModel.ts');
  const sidebarSrc = readFile('components/Sidebar.tsx');
  const appSrc = readFile('App.tsx');

  // Operações integradas via funções oficiais do AppContext
  assert.match(catalogSrc, /deleteProduct/);
  assert.match(catalogSrc, /deleteCombo/);
  assert.match(catalogSrc, /reorderProduct/);
  assert.match(catalogSrc, /BulkRenameModal/);
  assert.match(catalogSrc, /ConfirmDeleteModal/);
  assert.match(catalogSrc, /CategoriesPanelInline/);
  assert.match(catalogSrc, /ExportReportButton/);
  assert.match(catalogSrc, /exportProductsReport/);
  assert.match(catalogSrc, /window\.print\(\)/);
  assert.match(catalogSrc, /print:block/);

  // Não há uso de motor paralelo
  assert.match(catalogSrc, /resolveCatalogProductItem/);
  assert.match(catalogSrc, /computeRecipeLineSubtotal/);
  assert.match(catalogSrc, /getComboCMV/);

  // Novas chaves de ajuda contextual obrigatórias e únicas
  const requiredNewKeys: Array<keyof typeof CATALOG_HELP_TEXTS> = [
    'tabCategories',
    'btnRenameProducts',
    'btnExportPdf',
    'btnSelectAllProducts',
    'btnPrintFichas',
    'btnNewCombo',
    'actionDeleteProduct',
    'actionDeleteCombo',
    'actionReorderProduct',
    'productSelectCheckbox',
  ];
  const seen = new Set<string>();
  for (const entry of Object.values(CATALOG_HELP_TEXTS)) {
    assert.equal(seen.has(entry.text), false, `Ajuda duplicada: ${entry.title}`);
    seen.add(entry.text);
  }
  for (const key of requiredNewKeys) {
    assert.ok(CATALOG_HELP_TEXTS[key].text.length >= 40, `Ajuda curta em ${key}`);
  }

  // Sem termos proibidos nos arquivos alterados da Etapa 6
  const combined = [catalogSrc, modalsSrc, modelSrc, sidebarSrc, appSrc].join('\n');
  assert.equal(/dna do lucro/i.test(combined), false);
  assert.equal(/\bmagno\b/i.test(combined), false);
});
