import test from 'node:test';
import assert from 'node:assert/strict';

import {
  Combo,
  GlobalState,
  Ingredient,
  IngredientCategory,
  MeasureUnit,
  PlatformConfig,
  Product,
} from '../../types';
import {
  DEFAULT_COMBO_CATEGORIES,
  DEFAULT_COMBO_PROFIT_MARGIN,
  DEFAULT_PRODUCT_PROFIT_MARGIN,
  EMPTY_STATE,
  ESSENTIAL_COMBO_CATEGORIES,
} from '../../constants';
import {
  calculateComboCmv,
  calculateComboCmvBreakdown,
  calculateComboLegacyPrices,
  computeComboPricingSnapshot,
  isLegacyComboPricing,
  migrateComboToUnifiedPricing,
  resolveComboChannelRates,
  resolveComboProfitMargin,
} from './comboPricingAdapter';
import {
  migrateStoresData,
  resolveComboCategories,
  sanitizeDefaultMargin,
  sanitizeGlobalState,
} from '../../utils/stateSanitizer';

// ============================================================================
// FIXTURES DE TESTE
// ============================================================================

const ingredientCategories: IngredientCategory[] = [
  { id: 'cat_prot', name: 'Proteínas' },
  { id: 'cat_pan', name: 'Panificação' },
  { id: 'cat_emb', name: 'Embalagens' },
];

const ingredients: Ingredient[] = [
  {
    id: 'ing_pao',
    name: 'Pão Brioche',
    unit: MeasureUnit.UN,
    price: 15,
    packageQuantity: 10,
    lossPercent: 0,
    categoryId: 'cat_pan',
  }, // R$ 1,50/un
  {
    id: 'ing_carne',
    name: 'Blend Bovino 150g',
    unit: MeasureUnit.UN,
    price: 50,
    packageQuantity: 10,
    lossPercent: 0,
    categoryId: 'cat_prot',
  }, // R$ 5,00/un
  {
    id: 'ing_kraft',
    name: 'Saco Kraft Vermelho',
    unit: MeasureUnit.UN,
    price: 20,
    packageQuantity: 50,
    lossPercent: 0,
    categoryId: 'cat_emb',
  }, // R$ 0,40/un (identificada por categoria e keyword)
  {
    id: 'ing_papel',
    name: 'Papel Acoplado',
    unit: MeasureUnit.UN,
    price: 30,
    packageQuantity: 100,
    lossPercent: 0,
  }, // R$ 0,30/un (identificada apenas por keyword sem categoria)
  {
    id: 'ing_batata',
    name: 'Batata 7mm',
    unit: MeasureUnit.G,
    price: 20,
    packageQuantity: 1000,
    lossPercent: 0,
    categoryId: 'cat_prot',
  }, // R$ 0,02/g
  {
    id: 'ing_refri',
    name: 'Refrigerante Lata 350ml',
    unit: MeasureUnit.UN,
    price: 30,
    packageQuantity: 12,
    lossPercent: 0,
  }, // R$ 2,50/un (sem embalagem identificada)
  {
    id: 'ing_caixa_fritas',
    name: 'Embalagem Fritas M',
    unit: MeasureUnit.UN,
    price: 25,
    packageQuantity: 50,
    lossPercent: 0,
    categoryId: 'cat_emb',
  }, // R$ 0,50/un
];

const getIngredientRealCost = (ing: Ingredient): number => {
  if (!ing.packageQuantity || ing.packageQuantity <= 0) return 0;
  const realQty = ing.packageQuantity * (1 - (ing.lossPercent || 0) / 100);
  return realQty > 0 ? ing.price / realQty : 0;
};

const getProductCMV = (prod: Product): number => {
  return (prod.ingredients || []).reduce((total, pi) => {
    const ing = ingredients.find((i) => i.id === pi.ingredientId);
    return ing ? total + getIngredientRealCost(ing) * pi.quantity : total;
  }, 0);
};

// Burger A: Pão (1.50) + Carne (5.00) + Kraft (0.40) + Papel (0.30) = R$ 7,20 (emb = 0.70, insumos = 6.50)
const prodBurgerA: Product = {
  id: 'prod_burger_a',
  name: 'Burger Clássico',
  category: 'Hambúrguer',
  order: 0,
  fixedPriceStore: 24.9,
  ingredients: [
    { ingredientId: 'ing_pao', quantity: 1 },
    { ingredientId: 'ing_carne', quantity: 1 },
    { ingredientId: 'ing_kraft', quantity: 1 },
    { ingredientId: 'ing_papel', quantity: 1 },
  ],
};

// Burger B: Pão (1.50) + 2x Carne (10.00) + Kraft (0.40) = R$ 11,90 (emb = 0.40, insumos = 11.50)
const prodBurgerB: Product = {
  id: 'prod_burger_b',
  name: 'Burger Duplo',
  category: 'Hambúrguer',
  order: 1,
  fixedPriceStore: 34.9,
  ingredients: [
    { ingredientId: 'ing_pao', quantity: 1 },
    { ingredientId: 'ing_carne', quantity: 2 },
    { ingredientId: 'ing_kraft', quantity: 1 },
  ],
};

// Fritas Turbinada (Âncora): 200g Batata (4.00) + Embalagem Fritas M (0.50) = R$ 4,50 (emb = 0.50, insumos = 4.00)
const prodFritas: Product = {
  id: 'prod_fritas',
  name: 'Fritas Média',
  category: 'Acompanhamento',
  order: 0,
  fixedPriceStore: 18.0,
  isAnchor: true,
  ingredients: [
    { ingredientId: 'ing_batata', quantity: 200 },
    { ingredientId: 'ing_caixa_fritas', quantity: 1 },
  ],
};

// Refri Lata (Sem embalagem identificada na ficha técnica): Refri (2.50) = R$ 2,50
const prodRefri: Product = {
  id: 'prod_refri',
  name: 'Refrigerante Lata',
  category: 'Bebida',
  order: 0,
  fixedPriceStore: 8.0,
  isAnchor: true,
  ingredients: [{ ingredientId: 'ing_refri', quantity: 1 }],
};

// Produto sem ficha técnica (0 ingredientes)
const prodSemFicha: Product = {
  id: 'prod_sem_ficha',
  name: 'Item Sem Ficha',
  category: 'OUTROS',
  order: 0,
  fixedPriceStore: 10.0,
  ingredients: [],
};

const allProducts = [prodBurgerA, prodBurgerB, prodFritas, prodRefri, prodSemFicha];

const basePlatformConfig: PlatformConfig = {
  ifood: { fee: 12, onlinePayment: 3.2, anticipation: 1.9, delivery: 4, ciValue: 5 },
  food99: { fee: 10.9, onlinePayment: 3.2, anticipation: 0, delivery: 4 },
  keeta: { fee: 9.9, onlinePayment: 3.2, anticipation: 0, delivery: 3 },
};

// ============================================================================
// BASELINE DE EQUIVALÊNCIA COM FÓRMULAS ANTIGAS DOS CONSUMIDORES
// ============================================================================

function legacyAppContextAndProfitAndPdfGetComboCmv(
  combo: Combo,
  products: Product[],
  getProdCmv: (p: Product) => number
): number {
  let cmvCombo = 0;
  const itemCosts: number[] = [];
  (combo.items || []).forEach((item) => {
    const prod = products.find((p) => p.id === item.productId);
    itemCosts.push(prod ? getProdCmv(prod) * item.quantity : 0);
  });
  if (combo.type === 'free_choice') {
    const sorted = [...itemCosts].sort((a, b) => b - a);
    const freeChoiceCount = combo.freeChoiceCount || 2;
    cmvCombo = sorted.slice(0, freeChoiceCount).reduce((acc, val) => acc + val, 0);
  } else {
    cmvCombo = itemCosts.reduce((acc, val) => acc + val, 0);
  }
  cmvCombo += combo.customPackagingCost || 0;
  return cmvCombo;
}

function legacySalesImportGetComboCmv(
  combo: Combo,
  products: Product[],
  getProdCmv: (p: Product) => number
): number {
  const itemCosts = (combo.items || []).map((item) => {
    const prod = products.find((p) => p.id === item.productId);
    return prod ? getProdCmv(prod) * item.quantity : 0;
  });
  if (combo.type === 'free_choice') {
    const avgCost =
      itemCosts.length > 0 ? itemCosts.reduce((acc, val) => acc + val, 0) / itemCosts.length : 0;
    return avgCost * (combo.freeChoiceCount || 2);
  }
  return itemCosts.reduce((acc, val) => acc + val, 0);
}

test('Baseline de equivalência: função centralizada coincide 100% com AppContext, Profit, Combos e pdfExport', () => {
  const combosToCompare: Combo[] = [
    {
      id: 'c_fix',
      name: 'Fixo Teste',
      type: 'fixed',
      items: [
        { productId: 'prod_burger_a', quantity: 2 },
        { productId: 'prod_refri', quantity: 1 },
      ],
      customPackagingCost: 1.5,
      profitMargin: 15,
      ifoodFee: 17.1,
      food99Fee: 14.1,
      keetaFee: 13.1,
      ifoodDelivery: 4,
      food99Delivery: 4,
      keetaDelivery: 0,
      ifoodCoupon: 0,
      food99Coupon: 0,
      keetaCoupon: 0,
      ciValue: 5,
    },
    {
      id: 'c_free',
      name: 'Escolha Livre Teste',
      type: 'free_choice',
      freeChoiceCount: 2,
      items: [
        { productId: 'prod_burger_a', quantity: 1 },
        { productId: 'prod_burger_b', quantity: 1 },
        { productId: 'prod_fritas', quantity: 1 },
      ],
      customPackagingCost: 2.0,
      profitMargin: 15,
      ifoodFee: 17.1,
      food99Fee: 14.1,
      keetaFee: 13.1,
      ifoodDelivery: 4,
      food99Delivery: 4,
      keetaDelivery: 0,
      ifoodCoupon: 0,
      food99Coupon: 0,
      keetaCoupon: 0,
      ciValue: 5,
    },
    {
      id: 'c_boost',
      name: 'Turbinado Teste',
      type: 'boosted',
      items: [
        { productId: 'prod_burger_a', quantity: 1 },
        { productId: 'prod_fritas', quantity: 1 },
      ],
      customPackagingCost: 0.8,
      profitMargin: 18,
      ifoodFee: 17.1,
      food99Fee: 14.1,
      keetaFee: 13.1,
      ifoodDelivery: 4,
      food99Delivery: 4,
      keetaDelivery: 0,
      ifoodCoupon: 0,
      food99Coupon: 0,
      keetaCoupon: 0,
      ciValue: 5,
    },
  ];

  for (const combo of combosToCompare) {
    const legacy = legacyAppContextAndProfitAndPdfGetComboCmv(combo, allProducts, getProductCMV);
    const centralized = calculateComboCmvBreakdown({
      combo,
      products: allProducts,
      getProductCMV,
      ingredients,
      ingredientCategories,
      getIngredientRealCost,
    });
    assert.ok(Math.abs(centralized.cmvFinal - legacy) < 1e-9, `Paridade falhou em ${combo.name}`);
  }

  // Registro explícito da divergência histórica de SalesImport (média sem customPackagingCost)
  const freeCombo = combosToCompare[1];
  const oldSalesImportAvg = legacySalesImportGetComboCmv(freeCombo, allProducts, getProductCMV);
  const breakdown = calculateComboCmvBreakdown({
    combo: freeCombo,
    products: allProducts,
    getProductCMV,
  });
  assert.ok(Math.abs(breakdown.scenarios.itemsAverage - oldSalesImportAvg) < 1e-9);
  assert.ok(breakdown.cmvFinal > oldSalesImportAvg); // Padrão oficial adota pior cenário + embalagem adicional
});

// ============================================================================
// OS 10 TESTES OBRIGATÓRIOS DA ETAPA 1
// ============================================================================

test('1. Combo Fixo: CMV idêntico ao cálculo anterior', () => {
  const comboFixo: Combo = {
    id: 'combo_fixo_1',
    name: 'Combo Clássico Duplo',
    type: 'fixed',
    items: [
      { productId: 'prod_burger_a', quantity: 2 }, // 2 * 7.20 = 14.40
      { productId: 'prod_fritas', quantity: 1 },   // 1 * 4.50 = 4.50
      { productId: 'prod_refri', quantity: 1 },    // 1 * 2.50 = 2.50
    ],
    customPackagingCost: 1.25,
    profitMargin: 15,
    ifoodFee: 17.1,
    food99Fee: 14.1,
    keetaFee: 13.1,
    ifoodDelivery: 4,
    food99Delivery: 4,
    keetaDelivery: 0,
    ifoodCoupon: 0,
    food99Coupon: 0,
    keetaCoupon: 0,
    ciValue: 5,
  };

  const expectedLegacy = 2 * 7.2 + 4.5 + 2.5 + 1.25; // 22.65
  const breakdown = calculateComboCmvBreakdown({
    combo: comboFixo,
    products: allProducts,
    getProductCMV,
    ingredients,
    ingredientCategories,
    getIngredientRealCost,
  });

  assert.equal(breakdown.comboType, 'fixed');
  assert.ok(Math.abs(breakdown.cmvFinal - expectedLegacy) < 1e-9);
  assert.ok(Math.abs(calculateComboCmv({ combo: comboFixo, products: allProducts, getProductCMV }) - expectedLegacy) < 1e-9);
});

test('2. Combo Escolha Livre: pior cenário, melhor cenário e média', () => {
  const comboFree: Combo = {
    id: 'combo_free_1',
    name: 'Escolha 2 Lanches',
    type: 'free_choice',
    freeChoiceCount: 2,
    items: [
      { productId: 'prod_burger_a', quantity: 1 }, // 7.20
      { productId: 'prod_burger_b', quantity: 1 }, // 11.90
      { productId: 'prod_fritas', quantity: 1 },   // 4.50
    ],
    customPackagingCost: 1.0,
    profitMargin: 15,
    ifoodFee: 17.1,
    food99Fee: 14.1,
    keetaFee: 13.1,
    ifoodDelivery: 4,
    food99Delivery: 4,
    keetaDelivery: 0,
    ifoodCoupon: 0,
    food99Coupon: 0,
    keetaCoupon: 0,
    ciValue: 5,
  };

  const breakdown = calculateComboCmvBreakdown({
    combo: comboFree,
    products: allProducts,
    getProductCMV,
  });

  // Pior cenário (itens): 11.90 + 7.20 = 19.10 (+ 1.00 emb = 20.10)
  // Melhor cenário (itens): 7.20 + 4.50 = 11.70 (+ 1.00 emb = 12.70)
  // Média (itens): ((7.20 + 11.90 + 4.50) / 3) * 2 = 15.7333... (+ 1.00 emb = 16.7333...)
  assert.ok(Math.abs(breakdown.scenarios.itemsWorstCase - 19.1) < 1e-9);
  assert.ok(Math.abs(breakdown.scenarios.itemsBestCase - 11.7) < 1e-9);
  assert.ok(Math.abs(breakdown.scenarios.itemsAverage - ((7.2 + 11.9 + 4.5) / 3) * 2) < 1e-9);

  assert.ok(Math.abs(breakdown.scenarios.worstCase - 20.1) < 1e-9);
  assert.ok(Math.abs(breakdown.scenarios.bestCase - 12.7) < 1e-9);
  assert.ok(Math.abs(breakdown.scenarios.average - (((7.2 + 11.9 + 4.5) / 3) * 2 + 1.0)) < 1e-9);
  assert.ok(Math.abs(breakdown.cmvFinal - 20.1) < 1e-9);
});

test('3. Combo Turbinado: composição, principal vs âncora e CMV total', () => {
  const comboBoosted: Combo = {
    id: 'combo_boosted_1',
    name: 'Salva Margem Burger + Fritas + Refri',
    type: 'boosted',
    items: [
      { productId: 'prod_burger_a', quantity: 1 }, // principal: 7.20, preço 24.90
      { productId: 'prod_fritas', quantity: 1 },   // âncora: 4.50, preço 18.00
      { productId: 'prod_refri', quantity: 1 },    // âncora: 2.50, preço 8.00
    ],
    customPackagingCost: 0.5,
    profitMargin: 20,
    ifoodFee: 17.1,
    food99Fee: 14.1,
    keetaFee: 13.1,
    ifoodDelivery: 4,
    food99Delivery: 4,
    keetaDelivery: 0,
    ifoodCoupon: 0,
    food99Coupon: 0,
    keetaCoupon: 0,
    ciValue: 5,
  };

  const breakdown = calculateComboCmvBreakdown({
    combo: comboBoosted,
    products: allProducts,
    getProductCMV,
    ingredients,
    ingredientCategories,
    getIngredientRealCost,
  });

  assert.equal(breakdown.comboType, 'boosted');
  assert.ok(breakdown.boostedBreakdown);
  assert.ok(Math.abs(breakdown.boostedBreakdown!.principalItemsCmv - 7.2) < 1e-9);
  assert.ok(Math.abs(breakdown.boostedBreakdown!.anchorItemsCmv - 7.0) < 1e-9);
  assert.ok(Math.abs(breakdown.boostedBreakdown!.principalItemsPrice - 24.9) < 1e-9);
  assert.ok(Math.abs(breakdown.boostedBreakdown!.anchorItemsPrice - 26.0) < 1e-9);
  assert.ok(Math.abs(breakdown.cmvFinal - 14.7) < 1e-9);
});

test('4. Embalagem modo padrão keep_all: idêntico ao comportamento atual', () => {
  const comboKeepAll: Combo = {
    id: 'combo_pkg_keep',
    name: 'Combo Keep All',
    type: 'fixed',
    items: [
      { productId: 'prod_burger_a', quantity: 2 }, // 2 * 7.20 = 14.40 (inclui 1.40 de emb individual)
      { productId: 'prod_fritas', quantity: 1 },   // 4.50 (inclui 0.50 de emb individual)
    ],
    customPackagingCost: 2.0,
    packagingDeductionMode: 'keep_all',
    profitMargin: 15,
    ifoodFee: 17.1,
    food99Fee: 14.1,
    keetaFee: 13.1,
    ifoodDelivery: 4,
    food99Delivery: 4,
    keetaDelivery: 0,
    ifoodCoupon: 0,
    food99Coupon: 0,
    keetaCoupon: 0,
    ciValue: 5,
  };

  const breakdown = calculateComboCmvBreakdown({
    combo: comboKeepAll,
    products: allProducts,
    getProductCMV,
    ingredients,
    ingredientCategories,
    getIngredientRealCost,
  });

  assert.equal(breakdown.packagingDeductionMode, 'keep_all');
  assert.ok(Math.abs(breakdown.ingredientsCost - 17.0) < 1e-9); // 2*6.50 + 4.00
  assert.ok(Math.abs(breakdown.individualPackagingCost - 1.9) < 1e-9); // 2*0.70 + 0.50
  assert.ok(Math.abs(breakdown.appliedIndividualPackagingCost - 1.9) < 1e-9);
  assert.equal(breakdown.excludedIndividualPackagingCost, 0);
  assert.ok(Math.abs(breakdown.additionalPackagingCost - 2.0) < 1e-9);
  assert.ok(Math.abs(breakdown.cmvFinal - 20.9) < 1e-9); // 14.40 + 4.50 + 2.00
});

test('5. Embalagem modo exclude_item_packaging: deduz só embalagem identificada e sinaliza limitação quando não identificada', () => {
  const comboExclude: Combo = {
    id: 'combo_pkg_exclude',
    name: 'Combo Caixa Única',
    type: 'fixed',
    items: [
      { productId: 'prod_burger_a', quantity: 2 }, // insumos 2*6.50 = 13.00, emb identificada 2*0.70 = 1.40
      { productId: 'prod_refri', quantity: 1 },    // 2.50 sem embalagem identificada -> preserva 2.50 e alerta limitação
      { productId: 'prod_sem_ficha', quantity: 1 }, // 0 sem ficha -> alerta limitação
    ],
    customPackagingCost: 2.0,
    packagingDeductionMode: 'exclude_item_packaging',
    profitMargin: 15,
    ifoodFee: 17.1,
    food99Fee: 14.1,
    keetaFee: 13.1,
    ifoodDelivery: 4,
    food99Delivery: 4,
    keetaDelivery: 0,
    ifoodCoupon: 0,
    food99Coupon: 0,
    keetaCoupon: 0,
    ciValue: 5,
  };

  const breakdown = calculateComboCmvBreakdown({
    combo: comboExclude,
    products: allProducts,
    getProductCMV,
    ingredients,
    ingredientCategories,
    getIngredientRealCost,
  });

  assert.equal(breakdown.packagingDeductionMode, 'exclude_item_packaging');
  assert.ok(Math.abs(breakdown.individualPackagingCost - 1.4) < 1e-9);
  assert.ok(Math.abs(breakdown.excludedIndividualPackagingCost - 1.4) < 1e-9);
  assert.equal(breakdown.appliedIndividualPackagingCost, 0);
  assert.ok(Math.abs(breakdown.additionalPackagingCost - 2.0) < 1e-9);
  // CMV = 13.00 (burger sem emb) + 2.50 (refri intacto, nunca chutado) + 2.00 (caixa combo) = 17.50
  assert.ok(Math.abs(breakdown.cmvFinal - 17.5) < 1e-9);
  assert.equal(breakdown.limitations.length, 2);
  assert.ok(breakdown.limitations.some((l) => l.includes('Refrigerante Lata')));
  assert.ok(breakdown.limitations.some((l) => l.includes('Item Sem Ficha')));

  // Se não passar lista de insumos, não inventa dedução e informa limitação explícita
  const breakdownNoIngredients = calculateComboCmvBreakdown({
    combo: comboExclude,
    products: allProducts,
    getProductCMV,
  });
  assert.equal(breakdownNoIngredients.excludedIndividualPackagingCost, 0);
  assert.ok(Math.abs(breakdownNoIngredients.cmvFinal - (14.4 + 2.5 + 2.0)) < 1e-9);
  assert.ok(breakdownNoIngredients.limitations.length >= 1);
});

test('6. Combo legado sem pricing: preserva taxas e preços mesmo se platformConfig mudar e suporta migração não destrutiva', () => {
  const legacyCombo: Combo = {
    id: 'combo_legacy_1',
    name: 'Combo Legado 2024',
    type: 'fixed',
    items: [{ productId: 'prod_burger_a', quantity: 1 }],
    profitMargin: 16,
    ifoodFee: 14.5, // Taxa histórica diferente de platformConfig
    food99Fee: 11.2,
    keetaFee: 10.5,
    ifoodDelivery: 3.5,
    food99Delivery: 2.5,
    keetaDelivery: 1.5,
    ifoodCoupon: 2.0,
    food99Coupon: 1.0,
    keetaCoupon: 0.5,
    ciValue: 4.0,
    customPackagingCost: 0,
  };

  assert.equal(isLegacyComboPricing(legacyCombo), true);

  const alteredPlatformConfig: PlatformConfig = {
    ifood: { fee: 25, onlinePayment: 5, anticipation: 3, delivery: 12, ciValue: 10 },
    food99: { fee: 20, onlinePayment: 5, anticipation: 2, delivery: 10 },
    keeta: { fee: 22, onlinePayment: 4, anticipation: 2, delivery: 9 },
  };

  const rates = resolveComboChannelRates(legacyCombo, alteredPlatformConfig);
  assert.equal(rates.source, 'legacy_fields');
  assert.equal(rates.ifood.totalFeesPct, 14.5);
  assert.equal(rates.ifood.delivery, 3.5);
  assert.equal(rates.ifood.coupon, 2.0);
  assert.equal(rates.ifood.ciValue, 4.0);
  assert.equal(rates.food99.totalFeesPct, 11.2);
  assert.equal(rates.keeta.totalFeesPct, 10.5);

  const snapBefore = computeComboPricingSnapshot(legacyCombo, 7.2, 30, basePlatformConfig);
  const snapAfter = computeComboPricingSnapshot(legacyCombo, 7.2, 30, alteredPlatformConfig);
  assert.equal(snapBefore.storePrice, snapAfter.storePrice);
  assert.equal(snapBefore.ifood.price, snapAfter.ifood.price);
  assert.equal(snapBefore.ifood.ciPrice, snapAfter.ifood.ciPrice);
  assert.equal(snapBefore.food99.price, snapAfter.food99.price);
  assert.equal(snapBefore.keeta.price, snapAfter.keeta.price);

  // Migração explícita snapshot: mantém exatamente mesmos preços, agora em combo.pricing
  const migratedSnapshot = migrateComboToUnifiedPricing(legacyCombo, { syncWithPlatformConfig: false });
  assert.equal(migratedSnapshot.pricingMode, 'legacy_snapshot');
  assert.ok(migratedSnapshot.pricing);
  const snapMigrated = computeComboPricingSnapshot(
    migratedSnapshot,
    7.2,
    30,
    alteredPlatformConfig
  );
  assert.ok(Math.abs(snapMigrated.ifood.price - snapBefore.ifood.price) < 1e-9);
  assert.ok(Math.abs(snapMigrated.food99.price - snapBefore.food99.price) < 1e-9);
  assert.ok(Math.abs(snapMigrated.keeta.price - snapBefore.keeta.price) < 1e-9);

  // Migração explícita com syncWithPlatformConfig: true passa a herdar platformConfig
  const migratedDynamic = migrateComboToUnifiedPricing(legacyCombo, { syncWithPlatformConfig: true });
  assert.equal(migratedDynamic.pricingMode, 'dynamic_global');
  const dynamicRates = resolveComboChannelRates(migratedDynamic, alteredPlatformConfig);
  assert.equal(dynamicRates.source, 'unified_pricing');
  assert.equal(dynamicRates.ifood.totalFeesPct, 33); // 25 + 5 + 3
});

test('7. Preços praticados legados (fixedPriceStore): preservados integralmente', () => {
  const legacyPracticedCombo: Combo = {
    id: 'combo_fixed_price',
    name: 'Combo Preço Fixo',
    type: 'fixed',
    items: [{ productId: 'prod_burger_b', quantity: 1 }], // CMV 11.90
    fixedPriceStore: 42.9,
    profitMargin: 15,
    ifoodFee: 17.1,
    food99Fee: 14.1,
    keetaFee: 13.1,
    ifoodDelivery: 4,
    food99Delivery: 4,
    keetaDelivery: 2,
    ifoodCoupon: 0,
    food99Coupon: 0,
    keetaCoupon: 0,
    ciValue: 5,
  };

  // Sanitização preserva fixedPriceStore sem auto-gerar pricing
  const sanitized = sanitizeGlobalState({ combos: [legacyPracticedCombo] });
  assert.equal(sanitized.combos[0].fixedPriceStore, 42.9);
  assert.equal(sanitized.combos[0].pricing, undefined);

  // Snapshot e helper legado calculam canais a partir de fixedPriceStore exatamente como Combos.tsx
  const snap = computeComboPricingSnapshot(sanitized.combos[0], 11.9, 30, basePlatformConfig);
  const legacyPrices = calculateComboLegacyPrices({
    cmv: 11.9,
    totalCfiPercent: 30,
    profitMargin: 15,
    fixedPriceStore: 42.9,
    ifoodFee: 17.1,
    ifoodDelivery: 4,
    ifoodCoupon: 0,
    ciValue: 5,
    food99Fee: 14.1,
    food99Delivery: 4,
    food99Coupon: 0,
    keetaFee: 13.1,
    keetaDelivery: 2,
    keetaCoupon: 0,
  });

  assert.equal(snap.practicedPrice, 42.9);
  assert.equal(snap.activeReferencePrice, 42.9);
  assert.equal(snap.marketplaceBasePrice, 42.9);
  assert.ok(Math.abs(snap.ifood.price - legacyPrices.pvIfood) < 1e-9);
  assert.ok(Math.abs(snap.ifood.ciPrice - legacyPrices.pvCi) < 1e-9);
  assert.ok(Math.abs(snap.food99.price - legacyPrices.pv99) < 1e-9);
  assert.ok(Math.abs(snap.keeta.price - legacyPrices.pvKeeta) < 1e-9);
});

test('8. Margens padrão configuráveis: 20% produtos novos, 15% combos novos, sem alterar itens existentes', () => {
  assert.equal(EMPTY_STATE.defaultProductProfitMargin, 20);
  assert.equal(EMPTY_STATE.defaultComboProfitMargin, 15);
  assert.equal(DEFAULT_PRODUCT_PROFIT_MARGIN, 20);
  assert.equal(DEFAULT_COMBO_PROFIT_MARGIN, 15);

  const existingProd: Product = {
    id: 'p_exist',
    name: 'Produto Antigo',
    category: 'Hambúrguer',
    order: 0,
    ingredients: [{ ingredientId: 'ing_pao', quantity: 1 }],
    pricing: { profitMargin: 27 },
  };
  const existingCombo: Combo = {
    id: 'c_exist',
    name: 'Combo Antigo',
    type: 'fixed',
    items: [{ productId: 'p_exist', quantity: 1 }],
    profitMargin: 19,
    ifoodFee: 17.1,
    food99Fee: 14.1,
    keetaFee: 13.1,
    ifoodDelivery: 4,
    food99Delivery: 4,
    keetaDelivery: 0,
    ifoodCoupon: 0,
    food99Coupon: 0,
    keetaCoupon: 0,
    ciValue: 5,
  };

  // Atualiza globais para 32% e 22%
  const updatedState = sanitizeGlobalState({
    products: [existingProd],
    combos: [existingCombo],
    defaultProductProfitMargin: 32,
    defaultComboProfitMargin: 22,
  });

  assert.equal(updatedState.defaultProductProfitMargin, 32);
  assert.equal(updatedState.defaultComboProfitMargin, 22);
  // Existentes NÃO são sobrescritos
  assert.equal(updatedState.products[0].pricing?.profitMargin, 27);
  assert.equal(updatedState.combos[0].profitMargin, 19);
  assert.equal(
    resolveComboProfitMargin(updatedState.combos[0], updatedState.defaultComboProfitMargin),
    19
  );
  // Margem 0% explícita é permitida
  assert.equal(sanitizeDefaultMargin(0, 15), 0);
});

test('9. Isolamento multiempresa: alteração em uma loja não contamina combos/configurações de outra loja', () => {
  const rawStores: Record<string, Partial<GlobalState>> = {
    store_a: {
      storeInfo: { id: 'store_a', name: 'Hamburgueria Alpha' },
      defaultProductProfitMargin: 25,
      defaultComboProfitMargin: 18,
      comboCategories: ['Padrão', 'Dados Importados', 'Alpha Exclusiva'],
      combos: [
        {
          id: 'c_a',
          name: 'Combo Alpha',
          category: 'Alpha Exclusiva',
          type: 'fixed',
          items: [],
          profitMargin: 18,
          ifoodFee: 15,
          food99Fee: 12,
          keetaFee: 11,
          ifoodDelivery: 4,
          food99Delivery: 4,
          keetaDelivery: 0,
          ifoodCoupon: 0,
          food99Coupon: 0,
          keetaCoupon: 0,
          ciValue: 5,
        },
      ],
    },
    store_b: {
      storeInfo: { id: 'store_b', name: 'Hamburgueria Beta' },
      defaultProductProfitMargin: 30,
      defaultComboProfitMargin: 21,
      comboCategories: ['Padrão', 'Dados Importados', 'Beta VIP'],
      combos: [
        {
          id: 'c_b',
          name: 'Combo Beta',
          category: 'Beta VIP',
          type: 'fixed',
          items: [],
          profitMargin: 21,
          ifoodFee: 27,
          food99Fee: 14,
          keetaFee: 13,
          ifoodDelivery: 6,
          food99Delivery: 5,
          keetaDelivery: 3,
          ifoodCoupon: 2,
          food99Coupon: 0,
          keetaCoupon: 0,
          ciValue: 8,
        },
      ],
    },
  };

  const migrated = migrateStoresData(rawStores, {
    legacyComboCategories: ['Padrão', 'Dados Importados', 'Categoria Global Antiga'],
  });

  // Cada loja mantém seus próprios combos, categorias e margens padrão (sem vazamento de localStorage global)
  assert.equal(migrated.store_a.defaultProductProfitMargin, 25);
  assert.equal(migrated.store_a.defaultComboProfitMargin, 18);
  assert.deepEqual(migrated.store_a.comboCategories, ['Padrão', 'Dados Importados', 'Alpha Exclusiva']);
  assert.equal(migrated.store_a.combos.length, 1);
  assert.equal(migrated.store_a.combos[0].name, 'Combo Alpha');

  assert.equal(migrated.store_b.defaultProductProfitMargin, 30);
  assert.equal(migrated.store_b.defaultComboProfitMargin, 21);
  assert.deepEqual(migrated.store_b.comboCategories, ['Padrão', 'Dados Importados', 'Beta VIP']);
  assert.equal(migrated.store_b.combos.length, 1);
  assert.equal(migrated.store_b.combos[0].ifoodFee, 27);
  assert.ok(!migrated.store_b.comboCategories?.includes('Alpha Exclusiva'));
  assert.ok(!migrated.store_a.comboCategories?.includes('Beta VIP'));
});

test('10. Categorias de combos: migração do localStorage, preservação de essenciais, associações e backup', () => {
  // Cenário A: estado antigo sem comboCategories -> migra do localStorage + preserva categorias usadas nos combos
  const legacyStateWithoutCategories = sanitizeGlobalState(
    {
      combos: [
        {
          id: 'c1',
          name: 'Combo Especial',
          category: 'Categoria Órfã do Backup',
          items: [],
          profitMargin: 15,
          ifoodFee: 17.1,
          food99Fee: 14.1,
          keetaFee: 13.1,
          ifoodDelivery: 4,
          food99Delivery: 4,
          keetaDelivery: 0,
          ifoodCoupon: 0,
          food99Coupon: 0,
          keetaCoupon: 0,
          ciValue: 5,
        },
      ],
    },
    {
      legacyComboCategories: ['Família', 'Eventos'],
    }
  );

  for (const essential of ESSENTIAL_COMBO_CATEGORIES) {
    assert.ok(legacyStateWithoutCategories.comboCategories?.includes(essential));
  }
  assert.ok(legacyStateWithoutCategories.comboCategories?.includes('Família'));
  assert.ok(legacyStateWithoutCategories.comboCategories?.includes('Eventos'));
  assert.ok(legacyStateWithoutCategories.comboCategories?.includes('Categoria Órfã do Backup'));
  assert.equal(legacyStateWithoutCategories.combos[0].category, 'Categoria Órfã do Backup');

  // Cenário B: sem estado nem localStorage -> usa DEFAULT_COMBO_CATEGORIES
  const freshCats = resolveComboCategories({
    stateCategories: undefined,
    combos: [],
    legacyLocalStorageCategories: undefined,
  });
  assert.deepEqual(freshCats, DEFAULT_COMBO_CATEGORIES);

  // Cenário C: Backup/restore com comboCategories explícito preserva ordem e essenciais
  const restored = sanitizeGlobalState({
    comboCategories: ['Promoções', 'Casal'],
    combos: [],
  });
  assert.ok(restored.comboCategories?.includes('Padrão'));
  assert.ok(restored.comboCategories?.includes('Dados Importados'));
  assert.ok(restored.comboCategories?.includes('Promoções'));
  assert.ok(restored.comboCategories?.includes('Casal'));
});
