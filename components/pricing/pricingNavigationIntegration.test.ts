import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import {
  migrateSavedMenuSections,
  resolveAppNavigationTarget,
} from './pricingNavigation';
import { PlatformDefaultsModal } from './PlatformDefaultsModal';
import { AuthProvider } from '../../context/AuthContext';
import { AppProvider } from '../../context/AppContext';
import Pricing from '../../pages/Pricing';
import { EMPTY_STATE } from '../../constants';
import { GlobalState, PlatformConfig } from '../../types';
import { migrateStoresData, sanitizeGlobalState } from '../../utils/stateSanitizer';

const basePlatformConfig: PlatformConfig = {
  ifood: { fee: 12, onlinePayment: 3.2, anticipation: 1.9, delivery: 8, ciValue: 5 },
  food99: { fee: 8.9, onlinePayment: 3.2, anticipation: 1.9, delivery: 5 },
  keeta: { fee: 9.9, onlinePayment: 3.2, anticipation: 0, delivery: 4.5 },
};

test('resolveAppNavigationTarget redireciona atalhos legados de combos para Precificação na aba Combos', () => {
  assert.deepEqual(resolveAppNavigationTarget('combos'), {
    activeTab: 'pricing',
    pricingSection: 'combos',
  });

  assert.deepEqual(resolveAppNavigationTarget('pricing', 'combos'), {
    activeTab: 'pricing',
    pricingSection: 'combos',
  });

  assert.deepEqual(resolveAppNavigationTarget('pricing', 'products'), {
    activeTab: 'pricing',
    pricingSection: 'products',
  });

  assert.deepEqual(resolveAppNavigationTarget('pricing'), {
    activeTab: 'pricing',
  });

  assert.deepEqual(resolveAppNavigationTarget('sales-import', 'brendi'), {
    activeTab: 'sales-import',
    subTab: 'brendi',
  });
});

test('migrateSavedMenuSections preserva personalização de lucro_facil_menu_sections ao remover item isolado combos', () => {
  const defaultSections = [
    { title: 'VISÃO GERAL', ids: ['dashboard'] },
    {
      title: 'CARDÁPIO E PRECIFICAÇÃO',
      ids: ['pricing', 'products', 'ingredients', 'categories', 'smart-offers', 'buffet-simulator'],
    },
    { title: 'SUPORTE', ids: ['help'] },
  ];
  const validIds = defaultSections.flatMap((s) => s.ids);

  // Caso 1: usuário já tinha pricing e combos em ordem personalizada
  const customWithBoth = [
    { title: 'MEU ATALHO', ids: ['combos', 'products', 'pricing'] },
    { title: 'VISÃO GERAL', ids: ['dashboard'] },
  ];
  const migratedBoth = migrateSavedMenuSections(customWithBoth, validIds, defaultSections);
  assert.equal(migratedBoth[0].title, 'MEU ATALHO');
  assert.deepEqual(migratedBoth[0].ids, ['products', 'pricing']);
  assert.equal(
    migratedBoth.some((s) => s.ids.includes('combos')),
    false
  );

  // Caso 2: usuário tinha apenas combos salvo sem pricing -> promove in-place para pricing
  const customOnlyCombos = [
    { title: 'ATALHO RÁPIDO', ids: ['combos', 'dashboard'] },
  ];
  const migratedOnlyCombos = migrateSavedMenuSections(customOnlyCombos, validIds, defaultSections);
  assert.equal(migratedOnlyCombos[0].title, 'ATALHO RÁPIDO');
  assert.deepEqual(migratedOnlyCombos[0].ids, ['pricing', 'dashboard']);

  // Caso 3: payload inválido retorna padrão limpo sem combos isolado
  const fallback = migrateSavedMenuSections(null, validIds, defaultSections);
  assert.deepEqual(fallback, defaultSections);
});

test('PlatformDefaultsModal renderiza margens padrão editáveis (20% Produtos / 15% Combos) e ajuda contextual', () => {
  const html = ReactDOMServer.renderToStaticMarkup(
    React.createElement(PlatformDefaultsModal, {
      isOpen: true,
      onClose: () => {},
      platformConfig: basePlatformConfig,
      updatePlatformConfig: () => {},
      defaultProductProfitMargin: 20,
      defaultComboProfitMargin: 15,
      onUpdateDefaultMargins: () => {},
    })
  );

  assert.ok(html.includes('global-default-margins-section'));
  assert.ok(html.includes('global-default-product-margin'));
  assert.ok(html.includes('global-default-combo-margin'));
  assert.ok(html.includes('Margem padrão de Produtos novos (%)'));
  assert.ok(html.includes('Margem padrão de Combos novos (%)'));
  assert.ok(html.includes('value="20"'));
  assert.ok(html.includes('value="15"'));
  assert.ok(html.includes('Não altera itens já cadastrados'));
  assert.ok(html.includes('global-modal-help-default-margins'));
  assert.ok(html.includes('global-margin-help-product'));
  assert.ok(html.includes('global-margin-help-combo'));
  assert.ok(html.includes('Configuração Global dos Marketplaces'));
});

test('Pricing unificado renderiza abas Produtos e Combos mantendo funcionalidades e simuladores intactos', () => {
  const testState: GlobalState = {
    ...EMPTY_STATE,
    storeInfo: { id: 'store-e4', name: 'Hamburgueria Etapa 4' },
    defaultProductProfitMargin: 20,
    defaultComboProfitMargin: 15,
    products: [
      {
        id: 'prod-1',
        name: 'Smash Duplo',
        category: 'Lanches',
        ingredients: [],
        fixedPriceStore: 34.9,
        order: 1,
        pricing: { profitMargin: 22 },
      },
    ],
    combos: [
      {
        id: 'combo-1',
        name: 'Combo Casal',
        type: 'fixed',
        category: 'Padrão',
        items: [{ productId: 'prod-1', quantity: 2 }],
        profitMargin: 18,
        fixedPriceStore: 64.9,
        ifoodFee: 12,
        food99Fee: 8.9,
        keetaFee: 9.9,
        ifoodDelivery: 8,
        food99Delivery: 5,
        keetaDelivery: 4.5,
        ifoodCoupon: 0,
        food99Coupon: 0,
        keetaCoupon: 0,
        ciValue: 5,
      },
    ],
    platformConfig: basePlatformConfig,
  };

  const htmlProducts = ReactDOMServer.renderToStaticMarkup(
    React.createElement(
      AuthProvider,
      null,
      React.createElement(
        AppProvider,
        { storeId: 'store-e4', initialData: testState },
        React.createElement(Pricing, { activeSection: 'products' })
      )
    )
  );

  assert.ok(htmlProducts.includes('pricing-tab-products'));
  assert.ok(htmlProducts.includes('pricing-tab-combos'));
  assert.ok(htmlProducts.includes('pricing-open-global-config'));
  assert.ok(htmlProducts.includes('pricing-help-sections'));
  assert.ok(htmlProducts.includes('Visão por Produto'));
  assert.ok(htmlProducts.includes('Visão em Tabela'));
  assert.ok(htmlProducts.includes('Smash Duplo'));

  const htmlCombos = ReactDOMServer.renderToStaticMarkup(
    React.createElement(
      AuthProvider,
      null,
      React.createElement(
        AppProvider,
        { storeId: 'store-e4', initialData: testState },
        React.createElement(Pricing, { activeSection: 'combos' })
      )
    )
  );

  assert.ok(htmlCombos.includes('pricing-tab-products'));
  assert.ok(htmlCombos.includes('pricing-tab-combos'));
  assert.ok(htmlCombos.includes('Precificação de Combos'));
  assert.ok(htmlCombos.includes('Combo Casal'));
  assert.ok(htmlCombos.includes('NOVO COMBO'));
  assert.ok(htmlCombos.includes('Simular precificação oficial nos 5 canais'));
  // Sem formulário concorrente antigo dentro da aba Combos unificada
  assert.equal(htmlCombos.includes('Configurações Globais de Marketplace</h3>'), false);
  // Sem botão duplicado de visão por produto/tabela dentro da aba Combos
  assert.equal(htmlCombos.includes('Visão por Produto'), false);
});

test('Sanitização e isolamento multi-loja preservam margens individuais e preços praticados', () => {
  const rawStores = {
    lojaA: {
      ...EMPTY_STATE,
      storeInfo: { id: 'lojaA', name: 'Loja A' },
      defaultProductProfitMargin: 24,
      defaultComboProfitMargin: 19,
      products: [
        {
          id: 'pa-1',
          name: 'Burger A',
          category: 'Burgers',
          ingredients: [],
          fixedPriceStore: 32,
          order: 1,
          pricing: { profitMargin: 21 },
        },
      ],
      combos: [
        {
          id: 'ca-1',
          name: 'Combo A',
          type: 'fixed' as const,
          items: [{ productId: 'pa-1', quantity: 1 }],
          profitMargin: 14,
          fixedPriceStore: 39.9,
          ifoodFee: 15,
          food99Fee: 10,
          keetaFee: 11,
          ifoodDelivery: 8,
          food99Delivery: 5,
          keetaDelivery: 4.5,
          ifoodCoupon: 0,
          food99Coupon: 0,
          keetaCoupon: 0,
          ciValue: 5,
        },
      ],
    },
    lojaB: {
      ...EMPTY_STATE,
      storeInfo: { id: 'lojaB', name: 'Loja B' },
      products: [
        {
          id: 'pb-1',
          name: 'Burger B',
          category: 'Burgers',
          ingredients: [],
          fixedPriceStore: 28,
          order: 1,
          pricing: { profitMargin: 27 },
        },
      ],
      combos: [
        {
          id: 'cb-1',
          name: 'Combo B',
          type: 'free_choice' as const,
          freeChoiceCount: 2,
          items: [{ productId: 'pb-1', quantity: 1 }],
          profitMargin: 17,
          fixedPriceStore: 52,
          ifoodFee: 12,
          food99Fee: 8.9,
          keetaFee: 9.9,
          ifoodDelivery: 8,
          food99Delivery: 5,
          keetaDelivery: 4.5,
          ifoodCoupon: 0,
          food99Coupon: 0,
          keetaCoupon: 0,
          ciValue: 5,
        },
      ],
    },
  };

  const migrated = migrateStoresData(rawStores);

  assert.equal(migrated.lojaA.defaultProductProfitMargin, 24);
  assert.equal(migrated.lojaA.defaultComboProfitMargin, 19);
  assert.equal(migrated.lojaA.products[0].pricing?.profitMargin, 21);
  assert.equal(migrated.lojaA.products[0].fixedPriceStore, 32);
  assert.equal(migrated.lojaA.combos[0].profitMargin, 14);
  assert.equal(migrated.lojaA.combos[0].fixedPriceStore, 39.9);

  // Loja B mantém fallback padrão 20/15 e preserva seus itens sem contaminação da Loja A
  assert.equal(migrated.lojaB.defaultProductProfitMargin, 20);
  assert.equal(migrated.lojaB.defaultComboProfitMargin, 15);
  assert.equal(migrated.lojaB.products[0].pricing?.profitMargin, 27);
  assert.equal(migrated.lojaB.combos[0].profitMargin, 17);
  assert.equal(migrated.lojaB.combos[0].fixedPriceStore, 52);

  // Alterar margem padrão global na sanitização não sobrescreve produtos/combos já existentes
  const reSanitized = sanitizeGlobalState({
    ...migrated.lojaA,
    defaultProductProfitMargin: 30,
    defaultComboProfitMargin: 25,
  });
  assert.equal(reSanitized.defaultProductProfitMargin, 30);
  assert.equal(reSanitized.defaultComboProfitMargin, 25);
  assert.equal(reSanitized.products[0].pricing?.profitMargin, 21);
  assert.equal(reSanitized.combos[0].profitMargin, 14);
});

test('Integridade da Sidebar, remoção de termos proibidos e preservação dos arquivos financeiros', () => {
  const sidebarCode = fs.readFileSync(
    path.resolve(process.cwd(), 'components/Sidebar.tsx'),
    'utf-8'
  );
  // combos não aparece mais como item isolado no menu lateral padrão
  assert.equal(/ids:\s*\[[^\]]*['"]combos['"]/.test(sidebarCode), false);
  assert.equal(/^\s*combos:\s*\{/m.test(sidebarCode), false);

  const stage4Files = [
    'components/pricing/pricingNavigation.ts',
    'components/pricing/PlatformDefaultsModal.tsx',
    'components/Sidebar.tsx',
    'pages/Pricing.tsx',
    'pages/Combos.tsx',
    'App.tsx',
  ];

  for (const rel of stage4Files) {
    const content = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf-8');
    assert.equal(/dna do lucro/i.test(content), false, `Termo proibido em ${rel}`);
    assert.equal(/\bmagno\b/i.test(content), false, `Termo proibido em ${rel}`);
  }

  const protectedFiles = [
    'components/pricing/pricingCalc.ts',
    'components/pricing/pricingSimulation.ts',
    'components/pricing/ifoodHitsCalc.ts',
    'components/pricing/food99Calc.ts',
    'components/pricing/keetaCalc.ts',
    'components/pricing/comboPricingAdapter.ts',
    'components/pricing/bidirectionalMarginCalc.ts',
    'services/cmvEngine.ts',
  ];

  for (const rel of protectedFiles) {
    assert.ok(fs.existsSync(path.resolve(process.cwd(), rel)), `Arquivo protegido ausente: ${rel}`);
  }
});
