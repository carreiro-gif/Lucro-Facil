import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  CfiConfig,
  Combo,
  Ingredient,
  IngredientCategory,
  MeasureUnit,
  MenuCategory,
  PlatformConfig,
  Product,
} from '../types';
import {
  computeContextIngredientRealCost,
  createCatalogContextResolvers,
} from '../context/AppContext';
import {
  convertRecipeQuantity,
  getProductCatalogIntegrity,
  resolveCatalogPhoto,
  resolveCatalogProduct,
  resolveProductCategory,
  resolveProductCost,
  resolveProductPracticedPrices,
} from './catalogAdapter';
import { calculateProductCmv } from './cmvEngine';
import {
  calculateCfiBreakdown,
  calculateStorePrice,
  computeProductPricingSnapshot,
} from '../components/pricing/pricingCalc';
import {
  calculateComboCmv,
  calculateComboCmvBreakdown,
  calculateComboLegacyPrices,
} from '../components/pricing/comboPricingAdapter';
import { computeChannelSimulation, createDefaultSimOptions } from '../components/pricing/pricingSimulation';
import { sanitizeGlobalState } from '../utils/stateSanitizer';
import { ProductPricingView } from '../components/pricing/ProductPricingView';

const ROOT = process.cwd();
const readRepoFile = (relPath: string): string =>
  fs.readFileSync(path.join(ROOT, relPath), 'utf8');

const baseCfi: CfiConfig = {
  debitTax: 1.5,
  creditTax: 3.5,
  tax: 6,
  royalties: 0,
  marketing: 2,
  voucherTax: 0,
  profitMargin: 20,
};

const basePlatformConfig: PlatformConfig = {
  ifood: { fee: 12, onlinePayment: 3.2, anticipation: 2, delivery: 0, ciValue: 5 },
  food99: { fee: 8.9, onlinePayment: 3.2, anticipation: 1.9, delivery: 4 },
  keeta: { fee: 9.9, onlinePayment: 3.2, anticipation: 0, delivery: 3.5 },
};

const baseMenuCategories: MenuCategory[] = [
  { id: 'cat_burgers', name: 'Artesanais', order: 0 },
  { id: 'cat_drinks', name: 'Bebidas', order: 1 },
  { id: 'cat_sides', name: 'Porções', order: 2 },
];

const baseIngredientCategories: IngredientCategory[] = [
  { id: 'icat_prot', name: 'Proteínas' },
  { id: 'icat_pan', name: 'Pães' },
  { id: 'icat_emb', name: 'Embalagens' },
];

const baseIngredients: Ingredient[] = [
  {
    id: 'ing_blend_kg',
    name: 'Blend Bovino',
    categoryId: 'icat_prot',
    unit: MeasureUnit.KG,
    packageQuantity: 1,
    price: 40,
    lossPercent: 20, // realQty = 0.8kg -> realCost = R$ 50/kg
  },
  {
    id: 'ing_pao_un',
    name: 'Pão Brioche',
    categoryId: 'icat_pan',
    unit: MeasureUnit.UN,
    packageQuantity: 10,
    price: 20,
    lossPercent: 0, // R$ 2,00/un
  },
  {
    id: 'ing_kraft_un',
    name: 'Saco Kraft',
    categoryId: 'icat_emb',
    unit: MeasureUnit.UN,
    packageQuantity: 100,
    price: 50,
    lossPercent: 0, // R$ 0,50/un
  },
  {
    id: 'ing_molho_sub',
    name: 'Molho Especial',
    categoryId: 'icat_prot',
    unit: MeasureUnit.ML,
    packageQuantity: 500,
    price: 0,
    lossPercent: 0,
    isSubRecipe: true,
    ingredients: [
      { ingredientId: 'ing_base_creme_l', quantity: 0.5 }, // 0.5L = R$ 10 -> 500ml custo R$ 10 => R$ 0,02/ml
    ],
  },
  {
    id: 'ing_base_creme_l',
    name: 'Creme Base',
    categoryId: 'icat_prot',
    unit: MeasureUnit.L,
    packageQuantity: 1,
    price: 20,
    lossPercent: 0,
  },
];

// ============================================================================
// BLOCO 1 — IDENTIDADE E CATÁLOGO (1–6)
// ============================================================================

test('1. Mesmo produto (id) é consumido com identidade única em Context, Pricing, Profit, Combos e SmartOffers', () => {
  const burger: Product = {
    id: 'prod_classic_1',
    name: 'Smash Clássico',
    category: 'Artesanais',
    categoryId: 'cat_burgers',
    order: 0,
    catalogMode: 'with_ficha',
    ingredients: [
      { ingredientId: 'ing_blend_kg', quantity: 0.16 }, // R$ 8,00
      { ingredientId: 'ing_pao_un', quantity: 1 }, // R$ 2,00
      { ingredientId: 'ing_kraft_un', quantity: 1 }, // R$ 0,50
    ],
    fixedPriceStore: 29.9,
    pricing: { profitMargin: 20 },
  };

  const resolvers = createCatalogContextResolvers({
    products: [burger],
    ingredients: baseIngredients,
    menuCategories: baseMenuCategories,
  });

  const resolvedItem = resolvers.resolveCatalogProductItem(burger);
  const cmvContext = resolvers.getProductCMV(burger);
  const pricingSnap = computeProductPricingSnapshot(burger, cmvContext, 20, basePlatformConfig);
  const combo: Combo = {
    id: 'cmb_1',
    name: 'Combo Clássico',
    category: 'Padrão',
    type: 'fixed',
    items: [{ productId: burger.id, quantity: 1 }],
    profitMargin: 18,
    ifoodFee: 17.2,
    food99Fee: 14,
    keetaFee: 13.1,
    ifoodDelivery: 0,
    food99Delivery: 0,
    keetaDelivery: 0,
    ifoodCoupon: 0,
    food99Coupon: 0,
    keetaCoupon: 0,
    ciValue: 0,
  };
  const comboCmv = calculateComboCmv({
    combo,
    products: [burger],
    getProductCMV: resolvers.getProductCMV,
  });

  assert.equal(resolvedItem.id, burger.id);
  assert.equal(cmvContext, 10.5);
  assert.equal(pricingSnap.cmv, 10.5);
  assert.equal(comboCmv, 10.5);
});

test('2. Renomear produto centralmente propaga identidade e nome para todos os consumidores sem criar entidade paralela', () => {
  const initialProduct: Product = {
    id: 'prod_rename_1',
    name: 'Burger Antigo',
    category: 'Artesanais',
    categoryId: 'cat_burgers',
    order: 0,
    catalogMode: 'with_ficha',
    ingredients: [{ ingredientId: 'ing_pao_un', quantity: 2 }],
    fixedPriceStore: 22,
  };

  const renamedList: Product[] = [{ ...initialProduct, name: 'Burger Blindado VIP' }];
  const combo: Combo = {
    id: 'cmb_rename',
    name: 'Combo VIP',
    category: 'Padrão',
    type: 'fixed',
    items: [{ productId: 'prod_rename_1', quantity: 2 }],
    profitMargin: 15,
    ifoodFee: 15,
    food99Fee: 12,
    keetaFee: 13,
    ifoodDelivery: 0,
    food99Delivery: 0,
    keetaDelivery: 0,
    ifoodCoupon: 0,
    food99Coupon: 0,
    keetaCoupon: 0,
    ciValue: 0,
  };

  const resolvers = createCatalogContextResolvers({
    products: renamedList,
    ingredients: baseIngredients,
    menuCategories: baseMenuCategories,
  });

  const resolved = resolvers.resolveCatalogProductItem(renamedList[0]);
  const comboBreakdown = calculateComboCmvBreakdown({
    combo,
    products: renamedList,
    getProductCMV: resolvers.getProductCMV,
  });

  assert.equal(renamedList.length, 1);
  assert.equal(resolved.name, 'Burger Blindado VIP');
  assert.equal(comboBreakdown.itemDetails[0].productName, 'Burger Blindado VIP');
  assert.equal(comboBreakdown.cmvFinal, 8);
});

test('3. Categoria é resolvida consistentemente via categoryId, category legado e fallback Sem Categoria', () => {
  const byCategoryId: Product = {
    id: 'p_id',
    name: 'Produto ID',
    category: 'Nome Desatualizado',
    categoryId: 'cat_drinks',
    order: 0,
    ingredients: [],
  };
  const byLegacyName: Product = {
    id: 'p_leg',
    name: 'Produto Legado',
    category: '  porções ',
    order: 1,
    ingredients: [],
  };
  const byFallback: Product = {
    id: 'p_none',
    name: 'Produto Sem Seção',
    category: '',
    order: 2,
    ingredients: [],
  };

  assert.deepEqual(
    resolveProductCategory(byCategoryId, baseMenuCategories),
    { categoryId: 'cat_drinks', categoryName: 'Bebidas', order: 1, matchedBy: 'categoryId', isRegistered: true }
  );
  assert.deepEqual(
    resolveProductCategory(byLegacyName, baseMenuCategories),
    { categoryId: 'cat_sides', categoryName: 'Porções', order: 2, matchedBy: 'name', isRegistered: true }
  );
  const fallbackResolved = resolveProductCategory(byFallback, baseMenuCategories);
  assert.equal(fallbackResolved.categoryName, 'Sem Categoria');
  assert.equal(fallbackResolved.matchedBy, 'missing');
  assert.equal(fallbackResolved.isRegistered, false);
});

test('4. Ordenação de categorias (menuCategories.order) organiza getSortedProducts respeitando categoryId e legado', () => {
  const reorderedCategories: MenuCategory[] = [
    { id: 'cat_drinks', name: 'Bebidas', order: 0 },
    { id: 'cat_sides', name: 'Porções', order: 1 },
    { id: 'cat_burgers', name: 'Artesanais', order: 2 },
  ];

  const products: Product[] = [
    { id: 'p1', name: 'Burger', category: 'Artesanais', order: 0, ingredients: [] },
    { id: 'p2', name: 'Refri Lata', category: 'Legado Divergente', categoryId: 'cat_drinks', order: 0, ingredients: [] },
    { id: 'p3', name: 'Fritas', category: 'Porções', order: 0, ingredients: [] },
  ];

  const resolvers = createCatalogContextResolvers({
    products,
    ingredients: baseIngredients,
    menuCategories: reorderedCategories,
  });

  const sorted = resolvers.getSortedProducts();
  assert.deepEqual(
    sorted.map((p) => p.id),
    ['p2', 'p3', 'p1']
  );
});

test('5. Foto é resolvida via photoUrl/photoPath com fallback legado e bloqueio a Base64 na persistência', () => {
  const modernPhoto = resolveCatalogPhoto({
    photoUrl: 'https://cdn.exemplo.com/x-salada.webp',
    photoPath: 'stores/1/products/x-salada.webp',
    image: 'https://cdn.exemplo.com/old.jpg',
  } as any);
  const legacyPhoto = resolveCatalogPhoto({
    image: 'https://cdn.exemplo.com/legado.jpg',
  } as any);
  const inlineDetected = resolveCatalogPhoto({
    photoUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJ',
  });
  const sanitizedWithoutInline = sanitizeGlobalState({
    products: [
      {
        id: 'p_b64',
        name: 'Item Inline',
        category: 'Artesanais',
        order: 0,
        ingredients: [],
        photoUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJ',
      },
    ],
  });

  assert.equal(modernPhoto.hasPhoto, true);
  assert.equal(modernPhoto.storageType, 'storage_ref');
  assert.equal(modernPhoto.photoUrl, 'https://cdn.exemplo.com/x-salada.webp');
  assert.equal(modernPhoto.photoPath, 'stores/1/products/x-salada.webp');
  assert.equal(modernPhoto.isInlineBase64, false);

  assert.equal(legacyPhoto.hasPhoto, true);
  assert.equal(legacyPhoto.storageType, 'external_url');
  assert.equal(legacyPhoto.photoUrl, 'https://cdn.exemplo.com/legado.jpg');
  assert.equal(legacyPhoto.isInlineBase64, false);

  assert.equal(inlineDetected.isInlineBase64, true);
  assert.equal(inlineDetected.storageType, 'legacy_inline');
  assert.equal('photoUrl' in sanitizedWithoutInline.products[0], false);
  assert.equal(resolveCatalogPhoto(sanitizedWithoutInline.products[0]).hasPhoto, false);
});

test('6. Produto legado sem campos novos passa por sanitizeGlobalState e resolveCatalogProductItem sem invenção de campos', () => {
  const legacyRaw = {
    products: [
      {
        id: 'legacy_p1',
        name: 'X-Burger Raiz',
        category: 'Artesanais',
        order: 0,
        ingredients: [{ ingredientId: 'ing_pao_un', quantity: 1 }],
        fixedPriceStore: 18,
      },
    ],
    ingredients: baseIngredients,
    menuCategories: baseMenuCategories,
  };

  const sanitized = sanitizeGlobalState(legacyRaw);
  const prod = sanitized.products[0];
  assert.equal('catalogMode' in prod, false);
  assert.equal('categoryId' in prod, false);
  assert.equal('photoUrl' in prod, false);

  const resolvers = createCatalogContextResolvers({
    products: sanitized.products,
    ingredients: sanitized.ingredients,
    menuCategories: sanitized.menuCategories,
  });
  const resolved = resolvers.resolveCatalogProductItem(prod);
  assert.equal(resolved.compositionMode, 'with_ficha');
  assert.equal(resolved.cost.hasValidCost, true);
  assert.equal(resolved.cost.unitCmv, 2);
});

// ============================================================================
// BLOCO 2 — CUSTO / CMV (7–16)
// ============================================================================

test('7. Produto with_ficha simples mantém paridade matemática entre AppContext e cmvEngine', () => {
  const prod: Product = {
    id: 'p_simple',
    name: 'Cheese Burger',
    category: 'Artesanais',
    order: 0,
    catalogMode: 'with_ficha',
    ingredients: [
      { ingredientId: 'ing_blend_kg', quantity: 0.2 }, // R$ 10,00
      { ingredientId: 'ing_pao_un', quantity: 1 }, // R$ 2,00
    ],
  };

  const resolvers = createCatalogContextResolvers({
    products: [prod],
    ingredients: baseIngredients,
    menuCategories: baseMenuCategories,
  });

  const viaContext = resolvers.getProductCMV(prod);
  const viaEngine = calculateProductCmv(prod, baseIngredients);
  assert.equal(viaContext, 12);
  assert.equal(viaEngine.hasValidFicha, true);
  assert.equal(viaEngine.unitCmv, 12);
});

test('8. Produto with_ficha com recipeUnit diferente da unidade de compra (g sobre kg, ml sobre l)', () => {
  const prod: Product = {
    id: 'p_units',
    name: 'Burger 150g + Creme 50ml',
    category: 'Artesanais',
    order: 0,
    catalogMode: 'with_ficha',
    ingredients: [
      { ingredientId: 'ing_blend_kg', quantity: 150, recipeUnit: MeasureUnit.G }, // 0.15kg * 50 = R$ 7,50
      { ingredientId: 'ing_base_creme_l', quantity: 50, recipeUnit: MeasureUnit.ML }, // 0.05L * 20 = R$ 1,00
    ],
  };

  const resolvers = createCatalogContextResolvers({
    products: [prod],
    ingredients: baseIngredients,
    menuCategories: baseMenuCategories,
  });

  const cmv = resolvers.getProductCMV(prod);
  assert.ok(Math.abs(cmv - 8.5) < 1e-9);
});

test('9. Produto with_ficha com rendimento (yieldQuantity e yieldUnit) divide o custo total pelo rendimento', () => {
  const prod: Product = {
    id: 'p_yield',
    name: 'Porção Lote 4x',
    category: 'Porções',
    order: 0,
    catalogMode: 'with_ficha',
    yieldQuantity: 4,
    yieldUnit: 'un',
    ingredients: [
      { ingredientId: 'ing_blend_kg', quantity: 400, recipeUnit: MeasureUnit.G }, // 0.4 * 50 = R$ 20,00 / 4 = R$ 5,00
    ],
  };

  const resolvers = createCatalogContextResolvers({
    products: [prod],
    ingredients: baseIngredients,
    menuCategories: baseMenuCategories,
  });

  const resolved = resolvers.resolveProductCostInfo(prod);
  assert.equal(resolved.hasValidCost, true);
  assert.equal(resolved.costScope, 'per_yield_portion');
  assert.equal(resolved.batchCostStatus, 'requires_separate_unyielded_read');
  assert.equal(resolved.batchCost, null);
  assert.equal(resolved.unitCmv, 5);
  assert.equal(resolvers.getProductCMV(prod), 5);
});

test('10. Produto with_ficha com sub-receita usando conversão de recipeUnit calcula corretamente', () => {
  const prod: Product = {
    id: 'p_subrecipe',
    name: 'Lanche c/ Molho Especial 0.05L',
    category: 'Artesanais',
    order: 0,
    catalogMode: 'with_ficha',
    ingredients: [
      { ingredientId: 'ing_molho_sub', quantity: 0.05, recipeUnit: MeasureUnit.L }, // 0.05L = 50ml * R$0,02 = R$ 1,00
    ],
  };

  const resolvers = createCatalogContextResolvers({
    products: [prod],
    ingredients: baseIngredients,
    menuCategories: baseMenuCategories,
  });

  const cmv = resolvers.getProductCMV(prod);
  assert.ok(Math.abs(cmv - 1.0) < 1e-9);
});

test('11. Produto simple_resale usa directUnitCost sem tentar calcular ficha inexistente', () => {
  const soda: Product = {
    id: 'p_soda',
    name: 'Coca-Cola Lata 350ml',
    category: 'Bebidas',
    categoryId: 'cat_drinks',
    order: 0,
    catalogMode: 'simple_resale',
    directUnitCost: 3.45,
    ingredients: [],
    fixedPriceStore: 8.0,
  };

  const resolvers = createCatalogContextResolvers({
    products: [soda],
    ingredients: baseIngredients,
    menuCategories: baseMenuCategories,
  });

  const resolved = resolvers.resolveCatalogProductItem(soda);
  assert.equal(resolved.compositionMode, 'simple_resale');
  assert.equal(resolved.cost.hasValidCost, true);
  assert.equal(resolved.cost.unitCmv, 3.45);
  assert.equal(resolvers.getProductCMV(soda), 3.45);
  assert.equal(resolved.integrity.hasValidDirectCost, true);
  assert.equal(resolved.integrity.status, 'complete');
});

test('12. Produto legacy_unclassified sem ficha e sem directUnitCost não fabrica CMV válido', () => {
  const unclassified: Product = {
    id: 'p_unclass',
    name: 'Item Legado Vazio',
    category: 'Artesanais',
    order: 0,
    ingredients: [],
  };

  const resolvers = createCatalogContextResolvers({
    products: [unclassified],
    ingredients: baseIngredients,
    menuCategories: baseMenuCategories,
  });

  const resolved = resolvers.resolveCatalogProductItem(unclassified);
  assert.equal(resolved.compositionMode, 'legacy_unclassified');
  assert.equal(resolved.cost.hasValidCost, false);
  assert.equal(resolved.cost.unitCmv, 0);
  assert.equal(resolvers.getProductCMV(unclassified), 0);
});

test('13. Produto com ficha incompleta (insumo preço 0 ou quantidade <= 0) não retorna CMV parcial enganoso', () => {
  const zeroCostIng: Ingredient = {
    id: 'ing_zero_price',
    name: 'Queijo Sem Preço',
    categoryId: 'icat_prot',
    unit: MeasureUnit.KG,
    packageQuantity: 1,
    price: 0,
    lossPercent: 0,
  };
  const incompleteProd: Product = {
    id: 'p_incomplete',
    name: 'Burger Ficha Incompleta',
    category: 'Artesanais',
    order: 0,
    catalogMode: 'with_ficha',
    ingredients: [
      { ingredientId: 'ing_pao_un', quantity: 1 }, // R$ 2,00 válido
      { ingredientId: 'ing_zero_price', quantity: 0.05 }, // custo 0 inválido
    ],
  };

  const resolvers = createCatalogContextResolvers({
    products: [incompleteProd],
    ingredients: [...baseIngredients, zeroCostIng],
    menuCategories: baseMenuCategories,
  });

  const costInfo = resolvers.resolveProductCostInfo(incompleteProd);
  assert.equal(costInfo.hasValidCost, false);
  assert.equal(costInfo.unitCmv, 0);
  assert.equal(resolvers.getProductCMV(incompleteProd), 0);
  assert.deepEqual(costInfo.invalidIngredientIds, ['ing_zero_price']);
});

test('14. Produto com ingrediente inexistente é tratado com segurança e marca missingIngredientIds', () => {
  const missingProd: Product = {
    id: 'p_missing',
    name: 'Burger Insumo Apagado',
    category: 'Artesanais',
    order: 0,
    catalogMode: 'with_ficha',
    ingredients: [
      { ingredientId: 'ing_pao_un', quantity: 1 },
      { ingredientId: 'ing_fantasma', quantity: 2 },
    ],
  };

  const resolvers = createCatalogContextResolvers({
    products: [missingProd],
    ingredients: baseIngredients,
    menuCategories: baseMenuCategories,
  });

  const costInfo = resolvers.resolveProductCostInfo(missingProd);
  assert.equal(costInfo.hasValidCost, false);
  assert.equal(costInfo.unitCmv, 0);
  assert.deepEqual(costInfo.missingIngredientIds, ['ing_fantasma']);
});

test('15. Motor oficial é chamado apenas uma vez por resolução de produto no adaptador', () => {
  const prod: Product = {
    id: 'p_once',
    name: 'Burger Chamada Única',
    category: 'Artesanais',
    order: 0,
    catalogMode: 'with_ficha',
    ingredients: [{ ingredientId: 'ing_pao_un', quantity: 2 }],
  };

  let callCount = 0;
  const countedCalculator = {
    calculateProductCmv: (np: Product, ni: Ingredient[]) => {
      callCount++;
      return (np.ingredients || []).reduce((sum, item) => {
        const ing = ni.find((i) => i.id === item.ingredientId);
        return ing ? sum + computeContextIngredientRealCost(ing, ni) * item.quantity : sum;
      }, 0);
    },
    engineLabel: 'counted:AppContext.getIngredientRealCost',
  };

  const costRes = resolveProductCost(prod, baseIngredients, { calculator: countedCalculator });
  assert.equal(callCount, 1);
  assert.equal(costRes.unitCmv, 4);

  let fullResolveCalls = 0;
  const fullResolved = resolveCatalogProduct({
    product: prod,
    ingredients: baseIngredients,
    menuCategories: baseMenuCategories,
    calculator: {
      calculateProductCmv: (np, ni) => {
        fullResolveCalls++;
        return countedCalculator.calculateProductCmv(np, ni);
      },
    },
  });
  assert.equal(fullResolveCalls, 1);
  assert.equal(fullResolved.cost.unitCmv, 4);
});

test('16. Ausência de custo válido em ficha inválida preserva integridade de getCmvAvgPercent e SmartOffers', () => {
  const validProd: Product = {
    id: 'p_valid',
    name: 'Burger Válido',
    category: 'Artesanais',
    order: 0,
    ingredients: [{ ingredientId: 'ing_pao_un', quantity: 5 }], // CMV = 10
    fixedPriceStore: 40, // CMV% = 25%
  };
  const invalidYieldProd: Product = {
    id: 'p_bad_yield',
    name: 'Burger Rendimento Inválido',
    category: 'Artesanais',
    order: 1,
    catalogMode: 'with_ficha',
    yieldQuantity: 0,
    ingredients: [{ ingredientId: 'ing_pao_un', quantity: 2 }],
    fixedPriceStore: 20,
  };

  const resolvers = createCatalogContextResolvers({
    products: [validProd, invalidYieldProd],
    ingredients: baseIngredients,
    menuCategories: baseMenuCategories,
  });

  // Se invalidYieldProd não é válido, NÃO entra na média de CMV % (média fica exata em 25%)
  assert.equal(resolvers.resolveProductCostInfo(invalidYieldProd).hasValidCost, false);
  assert.equal(resolvers.getCmvAvgPercent(), 25);
});

// ============================================================================
// BLOCO 3 — PREÇOS NOS 5 CANAIS (17–22)
// ============================================================================

const fiveChannelProduct: Product = {
  id: 'p_5ch',
  name: 'Burger 5 Canais',
  category: 'Artesanais',
  order: 0,
  fixedPriceStore: 32.0,
  ingredients: [{ ingredientId: 'ing_pao_un', quantity: 5 }],
  pricing: {
    profitMargin: 20,
    ifood: { fee: 12, practicedPrice: 39.9 },
    ifoodHits: { practicedPrice: 35.9 },
    food99: { practicedPrice: 37.5 },
    keeta: { practicedPrice: 36.9 },
  },
};

test('17. Preço praticado na Loja (fixedPriceStore) é resolvido e preservado', () => {
  const prices = resolveProductPracticedPrices(fiveChannelProduct);
  assert.equal(prices.loja.isConfigured, true);
  assert.equal(prices.loja.practicedPrice, 32.0);
});

test('18. Preço praticado no iFood Convencional (pricing.ifood.practicedPrice) é resolvido e preservado', () => {
  const prices = resolveProductPracticedPrices(fiveChannelProduct);
  assert.equal(prices.ifood.isConfigured, true);
  assert.equal(prices.ifood.practicedPrice, 39.9);
});

test('19. Preço praticado no iFood Hits (pricing.ifoodHits.practicedPrice) é resolvido e preservado', () => {
  const prices = resolveProductPracticedPrices(fiveChannelProduct);
  assert.equal(prices.ifoodHits.isConfigured, true);
  assert.equal(prices.ifoodHits.hasExplicitHitsPrice, true);
  assert.equal(prices.ifoodHits.practicedPrice, 35.9);
});

test('20. Preço praticado na 99Food (pricing.food99.practicedPrice) é resolvido e preservado', () => {
  const prices = resolveProductPracticedPrices(fiveChannelProduct);
  assert.equal(prices.food99.isConfigured, true);
  assert.equal(prices.food99.practicedPrice, 37.5);
});

test('21. Preço praticado na Keeta (pricing.keeta.practicedPrice) é resolvido e preservado', () => {
  const prices = resolveProductPracticedPrices(fiveChannelProduct);
  assert.equal(prices.keeta.isConfigured, true);
  assert.equal(prices.keeta.practicedPrice, 36.9);
});

test('22. Independência total entre pricing.ifood e pricing.ifoodHits sem contaminação cruzada', () => {
  const onlyHits: Product = {
    id: 'p_only_hits',
    name: 'Só iFood Hits',
    category: 'Artesanais',
    order: 0,
    ingredients: [{ ingredientId: 'ing_pao_un', quantity: 4 }],
    pricing: {
      ifood: { fee: 12 }, // sem practicedPrice
      ifoodHits: { practicedPrice: 27.9 },
    },
  };

  const prices = resolveProductPracticedPrices(onlyHits);
  assert.equal(prices.ifood.isConfigured, false);
  assert.equal(prices.ifood.practicedPrice, null);
  assert.equal(prices.ifoodHits.isConfigured, true);
  assert.equal(prices.ifoodHits.hasExplicitHitsPrice, true);
  assert.equal(prices.ifoodHits.practicedPrice, 27.9);

  // Simular lógica de reset de Pricing.tsx para iFood não apagando ifoodHits
  const simulatedResetPricing = { ...(onlyHits.pricing || {}) };
  if (simulatedResetPricing.ifood?.practicedPrice !== undefined) {
    simulatedResetPricing.ifood = { practicedPrice: simulatedResetPricing.ifood.practicedPrice };
  } else {
    delete simulatedResetPricing.ifood;
  }
  assert.equal(simulatedResetPricing.ifoodHits?.practicedPrice, 27.9);
});

// ============================================================================
// BLOCO 4 — CONSUMIDORES (23–27)
// ============================================================================

test('23. Products (Ficha Técnica): preservação de recipeUnit na duplicação, conversão unitária e agrupamento por categoryId', () => {
  const productsTsx = readRepoFile('pages/Products.tsx');
  assert.match(productsTsx, /resolveCatalogProductItem/);
  assert.match(productsTsx, /resolveProductCategory/);
  assert.match(productsTsx, /convertRecipeQuantity/);
  assert.match(productsTsx, /ingredients:\s*\(prod\.ingredients \|\| \[\]\)\.map\(ing => \(\{\s*\.\.\.ing,/);

  // Valida conversão direta usada nas linhas da tabela/modal de Products.tsx
  const conv = convertRecipeQuantity(200, MeasureUnit.G, MeasureUnit.KG);
  assert.equal(conv.isCompatible, true);
  assert.equal(conv.convertedQuantity, 0.2);
});

test('24. Pricing e ProductPricingView: consomem catalogAdapter para categoria, foto, preços praticados (5 canais) e revenda direta', () => {
  const pricingTsx = readRepoFile('pages/Pricing.tsx');
  const pricingViewTsx = readRepoFile('components/pricing/ProductPricingView.tsx');

  assert.match(pricingTsx, /resolveProductCategory/);
  assert.match(pricingViewTsx, /resolveCatalogPhoto/);
  assert.match(pricingViewTsx, /resolveProductPracticedPrices/);
  assert.match(pricingViewTsx, /getProductCatalogIntegrity/);

  // Simulação oficial nos canais usando CMV vindo do catalogAdapter (revenda direta + recipeUnit)
  const resaleProd: Product = {
    id: 'p_resale_sim',
    name: 'Água Mineral',
    category: 'Bebidas',
    categoryId: 'cat_drinks',
    photoUrl: 'https://cdn.exemplo.com/agua.png',
    order: 0,
    catalogMode: 'simple_resale',
    directUnitCost: 1.5,
    fixedPriceStore: 6.0,
    ingredients: [],
    pricing: {
      profitMargin: 25,
      ifood: { fee: 12, onlinePayment: 3.2, anticipation: 2, delivery: 0, coupon: 0, ciValue: 0 },
      ifoodHits: { practicedPrice: 7.5 },
    },
  };

  const resolvers = createCatalogContextResolvers({
    products: [resaleProd],
    ingredients: baseIngredients,
    menuCategories: baseMenuCategories,
  });
  const cmv = resolvers.getProductCMV(resaleProd);
  const snap = computeProductPricingSnapshot(resaleProd, cmv, 20, basePlatformConfig);
  const simLoja = computeChannelSimulation({
    channel: 'loja',
    product: resaleProd,
    snapshot: snap,
    cfiConfig: baseCfi,
    options: createDefaultSimOptions('loja', snap, basePlatformConfig),
    platformConfig: basePlatformConfig,
  });

  assert.equal(cmv, 1.5);
  assert.ok(snap.storePrice > 0);
  assert.ok(simLoja.profitReais > 0);
});

test('25. Profit (Resultados / Lucro Atual): usa resolveProductCategory, resolveProductPracticedPrices e getProductCMV canônico', () => {
  const profitTsx = readRepoFile('pages/Profit.tsx');
  assert.match(profitTsx, /resolveProductCategory/);
  assert.match(profitTsx, /resolveProductPracticedPrices/);

  const prod: Product = {
    id: 'p_profit',
    name: 'Burger Lucro',
    category: 'Antiga',
    categoryId: 'cat_burgers',
    order: 0,
    catalogMode: 'with_ficha',
    yieldQuantity: 2,
    ingredients: [{ ingredientId: 'ing_blend_kg', quantity: 400, recipeUnit: MeasureUnit.G }], // batch=20 -> unit=10
    fixedPriceStore: 35,
    pricing: { profitMargin: 20, keeta: { delivery: 2 } },
  };

  const resolvers = createCatalogContextResolvers({
    products: [prod],
    ingredients: baseIngredients,
    menuCategories: baseMenuCategories,
  });

  const cmv = resolvers.getProductCMV(prod);
  const totalCfi = 25;
  const lojaPrice = resolveProductPracticedPrices(prod).loja.practicedPrice || 0;
  const delivery = prod.pricing?.keeta?.delivery || 0;
  const profitValue = lojaPrice - (cmv + lojaPrice * (totalCfi / 100) + delivery);

  assert.equal(cmv, 10);
  assert.equal(lojaPrice, 35);
  assert.equal(Number(profitValue.toFixed(2)), 14.25);
});

test('26. SmartOffers (Ofertas Inteligentes): usa resolveProductCostInfo para validar âncoras e ignora fichas inválidas', () => {
  const smartOffersTsx = readRepoFile('pages/SmartOffers.tsx');
  assert.match(smartOffersTsx, /resolveProductCostInfo/);

  const anchorValid: Product = {
    id: 'p_ancora',
    name: 'Refrigerante Lucrativo',
    category: 'Bebidas',
    categoryId: 'cat_drinks',
    order: 0,
    catalogMode: 'simple_resale',
    directUnitCost: 2.0,
    fixedPriceStore: 10.0, // CMV 20% (<30%)
    ingredients: [],
    pricing: { profitMargin: 35 }, // > regua(20) + 10
  };
  const anchorInvalid: Product = {
    id: 'p_ancora_inv',
    name: 'Sobremesa Ficha Quebrada',
    category: 'Porções',
    order: 1,
    catalogMode: 'with_ficha',
    ingredients: [{ ingredientId: 'ing_inexistente', quantity: 1 }],
    fixedPriceStore: 15.0,
    pricing: { profitMargin: 40 },
  };

  const resolvers = createCatalogContextResolvers({
    products: [anchorValid, anchorInvalid],
    ingredients: baseIngredients,
    menuCategories: baseMenuCategories,
  });

  const regua = 20;
  const candidates = [anchorValid, anchorInvalid].filter((p) => {
    const info = resolvers.resolveProductCostInfo(p);
    const price = p.fixedPriceStore || 0;
    if (!info.hasValidCost || price <= 0 || info.unitCmv <= 0) return false;
    const cmvPct = (info.unitCmv / price) * 100;
    const margin = p.pricing?.profitMargin ?? 20;
    return cmvPct < 30 && margin >= regua + 10;
  });

  assert.deepEqual(candidates.map((c) => c.id), ['p_ancora']);
});

test('27. Combos (CombosWorkspace + comboPricingAdapter): reconhece produtos por id e consome CMV canônico sem alterar adapter', () => {
  const prodFicha: Product = {
    id: 'p_burger_cmb',
    name: 'Burger Blend 200g',
    category: 'Artesanais',
    order: 0,
    catalogMode: 'with_ficha',
    ingredients: [{ ingredientId: 'ing_blend_kg', quantity: 200, recipeUnit: MeasureUnit.G }], // R$ 10,00
  };
  const prodResale: Product = {
    id: 'p_drink_cmb',
    name: 'Suco Natural',
    category: 'Bebidas',
    order: 1,
    catalogMode: 'simple_resale',
    directUnitCost: 3.5,
    ingredients: [],
  };

  const resolvers = createCatalogContextResolvers({
    products: [prodFicha, prodResale],
    ingredients: baseIngredients,
    menuCategories: baseMenuCategories,
  });

  const combo: Combo = {
    id: 'cmb_mix',
    name: 'Combo Mix Canônico',
    category: 'Padrão',
    type: 'fixed',
    items: [
      { productId: 'p_burger_cmb', quantity: 1 },
      { productId: 'p_drink_cmb', quantity: 1 },
    ],
    profitMargin: 20,
    ifoodFee: 17.2,
    food99Fee: 14,
    keetaFee: 13.1,
    ifoodDelivery: 0,
    food99Delivery: 4,
    keetaDelivery: 3.5,
    ifoodCoupon: 0,
    food99Coupon: 0,
    keetaCoupon: 0,
    ciValue: 5,
  };

  const comboCmv = calculateComboCmv({
    combo,
    products: [prodFicha, prodResale],
    getProductCMV: resolvers.getProductCMV,
    ingredients: baseIngredients,
    ingredientCategories: baseIngredientCategories,
    getIngredientRealCost: (ing) => computeContextIngredientRealCost(ing, baseIngredients),
  });
  const prices = calculateComboLegacyPrices({
    cmv: comboCmv,
    totalCfiPercent: 25,
    profitMargin: 20,
    ifoodFee: 17.2,
    ifoodDelivery: 0,
    ifoodCoupon: 0,
    ciValue: 5,
    food99Fee: 14,
    food99Delivery: 4,
    food99Coupon: 0,
    keetaFee: 13.1,
    keetaDelivery: 3.5,
    keetaCoupon: 0,
  });

  assert.equal(comboCmv, 13.5);
  assert.ok(Math.abs(prices.pvLoja - 13.5 / (1 - 0.45)) < 1e-9);
});

// ============================================================================
// BLOCO 5 — COMPATIBILIDADE / REGRESSÃO (28–30)
// ============================================================================

test('28. Regressão zero: resultados financeiros de produto legado válido são idênticos antes e depois da Etapa 4', () => {
  const legacyProd: Product = {
    id: 'p_legacy_reg',
    name: 'X-Bacon Clássico',
    category: 'Artesanais',
    order: 0,
    fixedPriceStore: 34.0,
    ingredients: [
      { ingredientId: 'ing_blend_kg', quantity: 0.18 }, // 9.00
      { ingredientId: 'ing_pao_un', quantity: 1 }, // 2.00
      { ingredientId: 'ing_kraft_un', quantity: 1 }, // 0.50
    ],
    pricing: {
      profitMargin: 20,
      ifood: { fee: 12, onlinePayment: 3.2, anticipation: 2, delivery: 0, coupon: 0, ciValue: 5 },
      food99: { fee: 8.9, onlinePayment: 3.2, anticipation: 1.9, delivery: 4, coupon: 0, practicedPrice: 41.0 },
      keeta: { fee: 9.9, onlinePayment: 3.2, anticipation: 0, delivery: 3.5, coupon: 0, practicedPrice: 39.5 },
    },
  };

  // Cálculo legado puro anterior
  const legacyBeforeCmv = (legacyProd.ingredients || []).reduce((acc, item) => {
    const ing = baseIngredients.find((i) => i.id === item.ingredientId);
    if (!ing) return acc;
    return acc + computeContextIngredientRealCost(ing, baseIngredients) * item.quantity;
  }, 0);

  const resolvers = createCatalogContextResolvers({
    products: [legacyProd],
    ingredients: baseIngredients,
    menuCategories: baseMenuCategories,
  });
  const afterCmv = resolvers.getProductCMV(legacyProd);

  assert.equal(afterCmv, legacyBeforeCmv);
  assert.equal(afterCmv, 11.5);

  const cfiBreakdown = calculateCfiBreakdown(baseCfi, 18);
  const snapBefore = computeProductPricingSnapshot(legacyProd, legacyBeforeCmv, cfiBreakdown.totalCfiCost, basePlatformConfig);
  const snapAfter = computeProductPricingSnapshot(legacyProd, afterCmv, cfiBreakdown.totalCfiCost, basePlatformConfig);

  assert.deepEqual(snapAfter, snapBefore);
  assert.equal(calculateStorePrice(afterCmv, cfiBreakdown.totalCfiCost, 20), snapBefore.storePrice);
});

test('29. Imutabilidade dos dados de entrada, proteção aos motores financeiros e ausência de termos proibidos', () => {
  const prod: Product = {
    id: 'p_imm',
    name: 'Produto Imutável',
    category: 'Artesanais',
    categoryId: 'cat_burgers',
    order: 0,
    catalogMode: 'with_ficha',
    yieldQuantity: 2,
    ingredients: [{ ingredientId: 'ing_blend_kg', quantity: 200, recipeUnit: MeasureUnit.G }],
  };
  const prodSnapshot = JSON.stringify(prod);
  const ingSnapshot = JSON.stringify(baseIngredients);
  const catSnapshot = JSON.stringify(baseMenuCategories);

  const resolvers = createCatalogContextResolvers({
    products: [prod],
    ingredients: baseIngredients,
    menuCategories: baseMenuCategories,
  });
  resolvers.resolveCatalogProductItem(prod);
  resolvers.getSortedProducts();
  resolvers.getCmvAvgPercent();

  assert.equal(JSON.stringify(prod), prodSnapshot);
  assert.equal(JSON.stringify(baseIngredients), ingSnapshot);
  assert.equal(JSON.stringify(baseMenuCategories), catSnapshot);

  // Verificar ausência de termos proibidos nos arquivos alterados na Etapa 4
  const touchedFiles = [
    'context/AppContext.tsx',
    'pages/Products.tsx',
    'pages/Pricing.tsx',
    'components/pricing/ProductPricingView.tsx',
    'pages/Profit.tsx',
    'pages/SmartOffers.tsx',
    'utils/pdfExport.ts',
    'services/catalogAdapter.ts',
  ];
  for (const rel of touchedFiles) {
    const content = readRepoFile(rel).toLowerCase();
    assert.equal(content.includes('magno'), false, `Termo proibido encontrado em ${rel}`);
    assert.equal(content.includes('dna do lucro'), false, `Termo proibido encontrado em ${rel}`);
  }
});

test('30. Renderização SSR de ProductPricingView com perfis diversos (ficha, revenda direta, foto Etapa 2 e legado vazio) sem erros', () => {
  const catalogProducts: Product[] = [
    {
      id: 'ssr_1',
      name: 'Burger Foto Moderna',
      category: 'Ignorar',
      categoryId: 'cat_burgers',
      photoUrl: 'https://cdn.exemplo.com/burger.jpg',
      order: 0,
      catalogMode: 'with_ficha',
      ingredients: [{ ingredientId: 'ing_blend_kg', quantity: 200, recipeUnit: MeasureUnit.G }],
      fixedPriceStore: 35,
      pricing: { profitMargin: 20, ifoodHits: { practicedPrice: 33.9 } },
    },
    {
      id: 'ssr_2',
      name: 'Água Revenda Direta',
      category: 'Bebidas',
      categoryId: 'cat_drinks',
      order: 1,
      catalogMode: 'simple_resale',
      directUnitCost: 1.5,
      fixedPriceStore: 6.0,
      ingredients: [],
    },
    {
      id: 'ssr_3',
      name: 'Legado Sem Ficha',
      category: 'Porções',
      order: 2,
      ingredients: [],
    },
  ];

  const resolvers = createCatalogContextResolvers({
    products: catalogProducts,
    ingredients: baseIngredients,
    menuCategories: baseMenuCategories,
  });

  const cfiBreakdown = calculateCfiBreakdown(baseCfi, 18);

  const html = renderToStaticMarkup(
    React.createElement(ProductPricingView, {
      products: resolvers.getSortedProducts(),
      menuCategories: baseMenuCategories,
      ingredients: baseIngredients,
      ingredientCategories: baseIngredientCategories,
      cfi: baseCfi,
      cfiBreakdown,
      platformConfig: basePlatformConfig,
      getProductCMV: resolvers.getProductCMV,
      getIngredientRealCost: (ing: Ingredient) => computeContextIngredientRealCost(ing, baseIngredients),
      onUpdatePricing: () => {},
      onResetChannelPricing: () => {},
      onUpdateFixedPrice: () => {},
      onOpenGlobalConfig: () => {},
      onSwitchToTable: () => {},
      onSaveGlobalKeetaBands: () => {},
    })
  );

  assert.match(html, /Burger Foto Moderna/);
  assert.match(html, /https:\/\/cdn\.exemplo\.com\/burger\.jpg/);
  assert.match(html, /Artesanais/); // resolvido por categoryId mesmo com category='Ignorar'
  assert.match(html, /Água Revenda Direta/);
  assert.match(html, /Legado Sem Ficha/);
  assert.match(html, /Sem ficha \(1\)/); // ssr_2 (simple_resale) tem CMV válido R$ 1,50, apenas ssr_3 fica sem ficha!

  const htmlWithResolver = renderToStaticMarkup(
    React.createElement(ProductPricingView, {
      products: resolvers.getSortedProducts(),
      menuCategories: baseMenuCategories,
      ingredients: baseIngredients,
      ingredientCategories: baseIngredientCategories,
      cfi: baseCfi,
      cfiBreakdown,
      platformConfig: basePlatformConfig,
      getProductCMV: resolvers.getProductCMV,
      resolveCatalogProductItem: resolvers.resolveCatalogProductItem,
      getIngredientRealCost: (ing: Ingredient) => computeContextIngredientRealCost(ing, baseIngredients),
      onUpdatePricing: () => {},
      onResetChannelPricing: () => {},
      onUpdateFixedPrice: () => {},
      onOpenGlobalConfig: () => {},
      onSwitchToTable: () => {},
      onSaveGlobalKeetaBands: () => {},
    })
  );
  assert.match(htmlWithResolver, /Burger Foto Moderna/);
  assert.match(htmlWithResolver, /Sem ficha \(1\)/);
});
