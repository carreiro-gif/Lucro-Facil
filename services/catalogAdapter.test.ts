import test from 'node:test';
import assert from 'node:assert/strict';

import {
  Combo,
  Ingredient,
  MeasureUnit,
  MenuCategory,
  Product,
} from '../types';
import { calculateProductCmv as calculateOfficialCmvEngine } from './cmvEngine';
import {
  areUnitsCompatible,
  convertRecipeQuantity,
  getProductCatalogIntegrity,
  hasValidProductDirectCost,
  hasValidProductFicha,
  prepareProductForCmvEngine,
  resolveCatalogPhoto,
  resolveCatalogProduct,
  resolveProductCategory,
  resolveProductCost,
  resolveProductPracticedPrices,
  resolveProductYield,
} from './catalogAdapter';

// ============================================================================
// FIXTURES E RÉPLICA DA ASSINATURA DE `AppContext.getProductCMV` PARA TESTES DE INJEÇÃO
// ============================================================================

const menuCategories: MenuCategory[] = [
  { id: 'cat_burgers', name: 'Artesanais', order: 1 },
  { id: 'cat_bebidas', name: 'Bebidas', order: 2 },
  { id: 'cat_porcoes', name: 'Porções', order: 3 },
];

const baseIngredients: Ingredient[] = [
  {
    id: 'ing_pao',
    name: 'Pão Brioche',
    unit: MeasureUnit.UN,
    price: 15,
    packageQuantity: 10,
    lossPercent: 0,
  }, // R$ 1,50 / UN
  {
    id: 'ing_carne_kg',
    name: 'Blend Bovino',
    unit: MeasureUnit.KG,
    price: 40,
    packageQuantity: 1,
    lossPercent: 0,
  }, // R$ 40,00 / KG
  {
    id: 'ing_queijo_g',
    name: 'Queijo Cheddar',
    unit: MeasureUnit.G,
    price: 50,
    packageQuantity: 1000,
    lossPercent: 0,
  }, // R$ 0,05 / G
  {
    id: 'ing_bacon_perda',
    name: 'Bacon Fatiado',
    unit: MeasureUnit.G,
    price: 40,
    packageQuantity: 1000,
    lossPercent: 20,
  }, // 1000 * 0.8 = 800g úteis -> R$ 0,05 / G
  {
    id: 'ing_tomate_dizima',
    name: 'Tomate (Perda 30% - Dízima)',
    unit: MeasureUnit.G,
    price: 10,
    packageQuantity: 1000,
    lossPercent: 30,
  }, // 10 / 700 = 0.014285714... (cmvEngine arredonda insumo p/ 0.0143)
  {
    id: 'ing_agua_l',
    name: 'Água / Base Caldo',
    unit: MeasureUnit.L,
    price: 10,
    packageQuantity: 1,
    lossPercent: 0,
  }, // R$ 10,00 / L
  {
    id: 'ing_xarope_ml',
    name: 'Xarope Artesanal',
    unit: MeasureUnit.ML,
    price: 30,
    packageQuantity: 1000,
    lossPercent: 0,
  }, // R$ 0,03 / ML
  {
    id: 'ing_molho_sub',
    name: 'Molho Especial (Sub-receita)',
    unit: MeasureUnit.G,
    price: 0,
    packageQuantity: 500,
    lossPercent: 0,
    isSubRecipe: true,
    ingredients: [
      { ingredientId: 'ing_queijo_g', quantity: 200 }, // 200 * 0.05 = R$ 10,00
      { ingredientId: 'ing_agua_l', quantity: 0.5 }, // 0.5 * 10 = R$ 5,00 -> total R$ 15,00 / 500g = R$ 0,03 / G
    ],
  },
];

/**
 * Simula exatamente `AppContext.getIngredientRealCost` / `getProductCMV`
 * (sem arredondamento intermediário, lendo `allIngredients` do closure).
 */
function createMockAppContextGetProductCMV(allIngredients: Ingredient[]) {
  const getIngredientRealCost = (
    ing: Ingredient,
    visited = new Set<string>()
  ): number => {
    if (!ing.packageQuantity || ing.packageQuantity <= 0) return 0;
    if (visited.has(ing.id)) return 0;
    visited.add(ing.id);

    let basePrice = ing.price;
    if (ing.isSubRecipe && ing.ingredients) {
      basePrice = ing.ingredients.reduce((total, item) => {
        const subIng = allIngredients.find((i) => i.id === item.ingredientId);
        if (!subIng) return total;
        const realPrice = getIngredientRealCost(subIng, new Set(visited));
        return total + realPrice * item.quantity;
      }, 0);
    }

    const realQty = ing.packageQuantity * (1 - ing.lossPercent / 100);
    if (realQty <= 0) return 0;
    return basePrice / realQty;
  };

  return (prod: Product): number => {
    return (prod.ingredients || []).reduce((total, item) => {
      const ing = allIngredients.find((i) => i.id === item.ingredientId);
      if (!ing) return total;
      return total + getIngredientRealCost(ing) * item.quantity;
    }, 0);
  };
}

// ============================================================================
// 25 TESTES OBRIGATÓRIOS — ETAPA 2 (CORREÇÃO CONTROLADA)
// ============================================================================

test('01. Produto legado com ficha válida delega para cmvEngine (fallback) e equivale ao cálculo oficial', () => {
  const legacyBurger: Product = {
    id: 'prod_legacy_burger',
    name: 'Burger Clássico Legado',
    category: 'Artesanais',
    order: 1,
    fixedPriceStore: 32,
    ingredients: [
      { ingredientId: 'ing_pao', quantity: 1 }, // 1.50
      { ingredientId: 'ing_carne_kg', quantity: 0.18 }, // 7.20
      { ingredientId: 'ing_queijo_g', quantity: 40 }, // 2.00
      { ingredientId: 'ing_bacon_perda', quantity: 30 }, // 1.50
    ],
  };

  const officialResult = calculateOfficialCmvEngine(legacyBurger, baseIngredients);
  const resolved = resolveProductCost(legacyBurger, baseIngredients);

  assert.equal(resolved.compositionMode, 'with_ficha');
  assert.equal(resolved.costSource, 'ficha');
  assert.equal(resolved.engineUsed, 'cmvEngine');
  assert.equal(resolved.engineLabel, 'cmvEngine.calculateProductCmv');
  assert.equal(resolved.roundingPolicy, 'engine_native_rounded_2dp');
  assert.equal(resolved.hasValidFicha, true);
  assert.equal(resolved.hasValidCost, true);
  assert.equal(resolved.unitCmv, officialResult.unitCmv);
  assert.equal(resolved.unitCmv, 12.2);
  assert.equal(resolved.batchCost, 12.2);
  assert.equal(hasValidProductFicha(legacyBurger, baseIngredients), true);
});

test('02. Produto legado sem ficha permanece como legacy_unclassified e pendente de revisão', () => {
  const legacyEmpty: Product = {
    id: 'prod_legacy_empty',
    name: 'Produto Antigo Sem Ficha',
    category: 'Bebidas',
    order: 2,
    ingredients: [],
    fixedPriceStore: 8,
  };

  const resolved = resolveCatalogProduct({
    product: legacyEmpty,
    ingredients: baseIngredients,
    menuCategories,
  });

  assert.equal(resolved.compositionMode, 'legacy_unclassified');
  assert.equal(resolved.cost.engineUsed, 'none');
  assert.equal(resolved.cost.hasValidFicha, false);
  assert.equal(resolved.cost.hasValidCost, false);
  assert.equal(resolved.cost.needsClassificationReview, true);
  assert.equal(resolved.cost.unitCmv, 0);
  assert.equal(resolved.integrity.status, 'pending_review');
  assert.ok(resolved.integrity.pendingFields.includes('classification_mode'));
});

test('03. Produto de revenda (simple_resale) com custo válido retorna directUnitCost sem acionar motor de ficha', () => {
  let engineCalled = false;
  const soda: Product = {
    id: 'prod_soda',
    name: 'Coca-Cola Lata 350ml',
    category: 'Bebidas',
    catalogMode: 'simple_resale',
    directUnitCost: 2.85,
    ingredients: [{ ingredientId: 'ing_pao', quantity: 99 }], // deve ser ignorado em revenda
    fixedPriceStore: 7,
    order: 1,
  };

  const resolved = resolveCatalogProduct({
    product: soda,
    ingredients: baseIngredients,
    menuCategories,
    calculator: {
      calculateProductCmv: () => {
        engineCalled = true;
        return 999;
      },
    },
  });

  assert.equal(engineCalled, false);
  assert.equal(resolved.compositionMode, 'simple_resale');
  assert.equal(resolved.cost.costSource, 'direct_cost');
  assert.equal(resolved.cost.engineUsed, 'direct_input');
  assert.equal(resolved.cost.hasValidDirectCost, true);
  assert.equal(resolved.cost.hasValidFicha, false);
  assert.equal(resolved.cost.hasValidCost, true);
  assert.equal(resolved.cost.unitCmv, 2.85);
  assert.equal(resolved.cost.batchCost, 2.85);
  assert.equal(hasValidProductDirectCost(soda), true);
  assert.equal(hasValidProductFicha(soda, baseIngredients), false);
});

test('04. Produto de revenda sem custo válido (ausente, 0, negativo ou NaN) fica pendente', () => {
  for (const invalidCost of [undefined, 0, -5, Number.NaN]) {
    const prod: Product = {
      id: `prod_resale_${String(invalidCost)}`,
      name: 'Revenda Sem Custo',
      category: 'Bebidas',
      catalogMode: 'simple_resale',
      directUnitCost: invalidCost,
      ingredients: [],
      fixedPriceStore: 8,
      order: 1,
    };

    const resolved = resolveCatalogProduct({
      product: prod,
      ingredients: baseIngredients,
      menuCategories,
    });

    assert.equal(resolved.cost.hasValidDirectCost, false);
    assert.equal(resolved.cost.hasValidCost, false);
    assert.equal(resolved.cost.unitCmv, 0);
    assert.equal(resolved.cost.engineUsed, 'none');
    assert.equal(resolved.integrity.status, 'pending_cost');
    assert.equal(hasValidProductDirectCost(prod), false);
  }
});

test('05. Produto with_ficha com ficha vazia permanece inválido e nunca substitui por directUnitCost', () => {
  const prod: Product = {
    id: 'prod_ficha_empty',
    name: 'Ficha Vazia',
    category: 'Artesanais',
    catalogMode: 'with_ficha',
    directUnitCost: 9.9,
    ingredients: [],
    order: 1,
  };

  const resolved = resolveCatalogProduct({
    product: prod,
    ingredients: baseIngredients,
    menuCategories,
  });

  assert.equal(resolved.cost.hasValidFicha, false);
  assert.equal(resolved.cost.hasValidCost, false);
  assert.equal(resolved.cost.unitCmv, 0);
  assert.equal(resolved.integrity.status, 'pending_cost');
  assert.ok(resolved.integrity.pendingFields.includes('ficha_empty'));
  assert.equal(hasValidProductFicha(prod, baseIngredients), false);
});

test('06. Ingrediente ausente invalida a ficha e impede cálculo parcial', () => {
  const prod: Product = {
    id: 'prod_missing_ing',
    name: 'Burger com Insumo Excluído',
    category: 'Artesanais',
    catalogMode: 'with_ficha',
    ingredients: [
      { ingredientId: 'ing_pao', quantity: 1 },
      { ingredientId: 'ing_nao_existe', quantity: 1 },
    ],
    order: 1,
  };

  const resolved = resolveCatalogProduct({
    product: prod,
    ingredients: baseIngredients,
    menuCategories,
  });

  assert.equal(resolved.cost.hasValidFicha, false);
  assert.equal(resolved.cost.hasValidCost, false);
  assert.equal(resolved.cost.unitCmv, 0);
  assert.deepEqual(resolved.cost.missingIngredientIds, ['ing_nao_existe']);
  assert.ok(resolved.integrity.pendingFields.includes('missing_ingredients'));
  assert.equal(hasValidProductFicha(prod, baseIngredients), false);
});

test('07. Insumo com custo ou quantidade inválidos (price <= 0, packageQuantity <= 0, loss >= 100, qty <= 0) invalida a ficha', () => {
  const badIngredients: Ingredient[] = [
    ...baseIngredients,
    {
      id: 'ing_sem_preco',
      name: 'Insumo Sem Preço',
      unit: MeasureUnit.UN,
      price: 0,
      packageQuantity: 10,
      lossPercent: 0,
    },
    {
      id: 'ing_pkg_zero',
      name: 'Insumo Embalagem Zero',
      unit: MeasureUnit.UN,
      price: 10,
      packageQuantity: 0,
      lossPercent: 0,
    },
    {
      id: 'ing_perda_100',
      name: 'Insumo Perda 100%',
      unit: MeasureUnit.G,
      price: 20,
      packageQuantity: 1000,
      lossPercent: 100,
    },
  ];

  for (const badId of ['ing_sem_preco', 'ing_pkg_zero', 'ing_perda_100']) {
    const prod: Product = {
      id: `prod_${badId}`,
      name: 'Produto com Insumo Inválido',
      category: 'Artesanais',
      ingredients: [
        { ingredientId: 'ing_pao', quantity: 1 },
        { ingredientId: badId, quantity: 1 },
      ],
      order: 1,
    };

    const res = resolveCatalogProduct({
      product: prod,
      ingredients: badIngredients,
      menuCategories,
    });
    assert.equal(res.cost.hasValidFicha, false);
    assert.equal(res.cost.hasValidCost, false);
    assert.equal(res.cost.unitCmv, 0);
    assert.deepEqual(res.cost.invalidIngredientIds, [badId]);
    assert.ok(res.integrity.pendingFields.includes('invalid_ingredient_cost'));
  }

  // Quantidade inválida na receita (<= 0)
  const invalidQtyProd: Product = {
    id: 'prod_bad_qty',
    name: 'Quantidade Zero',
    category: 'Artesanais',
    ingredients: [{ ingredientId: 'ing_pao', quantity: 0 }],
    order: 1,
  };
  const qtyRes = resolveCatalogProduct({
    product: invalidQtyProd,
    ingredients: baseIngredients,
    menuCategories,
  });
  assert.equal(qtyRes.cost.hasValidFicha, false);
  assert.equal(qtyRes.cost.unitCmv, 0);
  assert.deepEqual(qtyRes.cost.invalidQuantityIngredientIds, ['ing_pao']);
  assert.ok(qtyRes.integrity.pendingFields.includes('invalid_quantity'));
});

test('08. Sub-receita válida (inclusive com recipeUnit interno) é normalizada antes de delegar ao cmvEngine', () => {
  const ingredientsWithSubRecipeUnit: Ingredient[] = [
    ...baseIngredients,
    {
      id: 'ing_molho_g_kg',
      name: 'Molho com RecipeUnit Interno',
      unit: MeasureUnit.G,
      price: 0,
      packageQuantity: 1000,
      lossPercent: 0,
      isSubRecipe: true,
      ingredients: [
        // Insumo carne está em KG (R$ 40/kg). Sub-receita usa 500 G -> normalizado para 0.5 KG = R$ 20,00
        { ingredientId: 'ing_carne_kg', quantity: 500, recipeUnit: MeasureUnit.G },
        // Insumo caldo está em L (R$ 10/L). Sub-receita usa 500 ML -> normalizado para 0.5 L = R$ 5,00
        { ingredientId: 'ing_agua_l', quantity: 500, recipeUnit: MeasureUnit.ML },
      ], // Lote R$ 25,00 / 1000g = R$ 0,025 / G
    },
  ];

  // Produto usa 1x Pão (1,50) + 100 G desse molho (100 * 0,025 = 2,50) => total R$ 4,00
  const prod: Product = {
    id: 'prod_sub_recipe_unit',
    name: 'Burger com Sub-receita Normalizada',
    category: 'Artesanais',
    ingredients: [
      { ingredientId: 'ing_pao', quantity: 1 },
      { ingredientId: 'ing_molho_g_kg', quantity: 100, recipeUnit: MeasureUnit.G },
    ],
    order: 1,
  };

  const resolved = resolveProductCost(prod, ingredientsWithSubRecipeUnit);
  assert.equal(resolved.hasValidFicha, true);
  assert.equal(resolved.hasValidCost, true);
  assert.equal(resolved.engineUsed, 'cmvEngine');
  assert.equal(resolved.unitCmv, 4);

  // Também valida sub-receita padrão do cadastro (compatibilidade direta)
  const simpleSubProd: Product = {
    id: 'prod_sub_std',
    name: 'Burger Molho Padrão',
    category: 'Artesanais',
    ingredients: [
      { ingredientId: 'ing_pao', quantity: 1 }, // 1.50
      { ingredientId: 'ing_molho_sub', quantity: 50 }, // 50 * 0.03 = 1.50
    ],
    order: 1,
  };
  const stdRes = resolveProductCost(simpleSubProd, baseIngredients);
  assert.equal(stdRes.unitCmv, 3);
  assert.equal(stdRes.unitCmv, calculateOfficialCmvEngine(simpleSubProd, baseIngredients).unitCmv);
});

test('09. Sub-receita inválida (vazia, com sub-insumo ausente ou unidade incompatível) bloqueia a ficha', () => {
  const brokenSubIngredients: Ingredient[] = [
    ...baseIngredients,
    {
      id: 'ing_sub_vazia',
      name: 'Sub-receita Vazia',
      unit: MeasureUnit.G,
      price: 10,
      packageQuantity: 500,
      lossPercent: 0,
      isSubRecipe: true,
      ingredients: [],
    },
    {
      id: 'ing_sub_missing_child',
      name: 'Sub-receita Insumo Faltante',
      unit: MeasureUnit.G,
      price: 0,
      packageQuantity: 500,
      lossPercent: 0,
      isSubRecipe: true,
      ingredients: [{ ingredientId: 'ing_fantasma', quantity: 100 }],
    },
  ];

  for (const subId of ['ing_sub_vazia', 'ing_sub_missing_child']) {
    const prod: Product = {
      id: `prod_${subId}`,
      name: 'Burger Sub Inválida',
      category: 'Artesanais',
      ingredients: [
        { ingredientId: 'ing_pao', quantity: 1 },
        { ingredientId: subId, quantity: 50 },
      ],
      order: 1,
    };

    const res = resolveCatalogProduct({
      product: prod,
      ingredients: brokenSubIngredients,
      menuCategories,
    });

    assert.equal(res.cost.hasValidFicha, false);
    assert.equal(res.cost.hasValidCost, false);
    assert.equal(res.cost.unitCmv, 0);
    assert.ok(res.cost.invalidSubRecipeIngredientIds.includes(subId));
    assert.ok(res.integrity.pendingFields.includes('invalid_sub_recipe'));
  }
});

test('10. Sub-receita circular (direta ou indireta) é detectada e bloqueada sem loop infinito', () => {
  const circularIngredients: Ingredient[] = [
    ...baseIngredients,
    {
      id: 'sub_a',
      name: 'Sub A',
      unit: MeasureUnit.G,
      price: 0,
      packageQuantity: 500,
      lossPercent: 0,
      isSubRecipe: true,
      ingredients: [{ ingredientId: 'sub_b', quantity: 100 }],
    },
    {
      id: 'sub_b',
      name: 'Sub B',
      unit: MeasureUnit.G,
      price: 0,
      packageQuantity: 500,
      lossPercent: 0,
      isSubRecipe: true,
      ingredients: [{ ingredientId: 'sub_a', quantity: 100 }],
    },
  ];

  const prod: Product = {
    id: 'prod_circular',
    name: 'Burger Sub Circular',
    category: 'Artesanais',
    ingredients: [
      { ingredientId: 'ing_pao', quantity: 1 },
      { ingredientId: 'sub_a', quantity: 50 },
    ],
    order: 1,
  };

  const res = resolveCatalogProduct({
    product: prod,
    ingredients: circularIngredients,
    menuCategories,
  });

  assert.equal(res.cost.hasValidFicha, false);
  assert.equal(res.cost.hasValidCost, false);
  assert.equal(res.cost.unitCmv, 0);
  assert.ok(res.cost.circularSubRecipeIngredientIds.includes('sub_a'));
  assert.ok(res.integrity.pendingFields.includes('circular_sub_recipe'));
  assert.equal(hasValidProductFicha(prod, circularIngredients), false);
});

test('11. Conversão KG -> G antes de encaminhar ao motor calcula CMV correto', () => {
  const prod: Product = {
    id: 'prod_kg_to_g',
    name: 'Porção de Cheddar',
    category: 'Porções',
    ingredients: [{ ingredientId: 'ing_queijo_g', quantity: 0.25, recipeUnit: MeasureUnit.KG }],
    order: 1,
  };

  const prep = prepareProductForCmvEngine(prod, baseIngredients);
  assert.equal(prep.normalizedProduct.ingredients[0].quantity, 250);
  assert.equal(prep.normalizedProduct.ingredients[0].recipeUnit, undefined);

  const cost = resolveProductCost(prod, baseIngredients);
  assert.equal(cost.hasValidFicha, true);
  assert.equal(cost.unitCmv, 12.5);
});

test('12. Conversão G -> KG antes de encaminhar ao motor calcula CMV correto', () => {
  const prod: Product = {
    id: 'prod_g_to_kg',
    name: 'Smash 150g',
    category: 'Artesanais',
    ingredients: [{ ingredientId: 'ing_carne_kg', quantity: 150, recipeUnit: MeasureUnit.G }],
    order: 1,
  };

  const prep = prepareProductForCmvEngine(prod, baseIngredients);
  assert.equal(prep.normalizedProduct.ingredients[0].quantity, 0.15);

  const cost = resolveProductCost(prod, baseIngredients);
  assert.equal(cost.hasValidFicha, true);
  assert.equal(cost.unitCmv, 6);
});

test('13. Conversão L -> ML antes de encaminhar ao motor calcula CMV correto', () => {
  const prod: Product = {
    id: 'prod_l_to_ml',
    name: 'Jarra Soda',
    category: 'Bebidas',
    ingredients: [{ ingredientId: 'ing_xarope_ml', quantity: 0.5, recipeUnit: MeasureUnit.L }],
    order: 1,
  };

  const cost = resolveProductCost(prod, baseIngredients);
  assert.equal(cost.hasValidFicha, true);
  assert.equal(cost.unitCmv, 15);
});

test('14. Conversão ML -> L antes de encaminhar ao motor calcula CMV correto', () => {
  const prod: Product = {
    id: 'prod_ml_to_l',
    name: 'Copo Base 250ml',
    category: 'Bebidas',
    ingredients: [{ ingredientId: 'ing_agua_l', quantity: 250, recipeUnit: MeasureUnit.ML }],
    order: 1,
  };

  const cost = resolveProductCost(prod, baseIngredients);
  assert.equal(cost.hasValidFicha, true);
  assert.equal(cost.unitCmv, 2.5);
});

test('15. Unidades incompatíveis são bloqueadas antes da delegação sem conversão silenciosa', () => {
  assert.equal(areUnitsCompatible(MeasureUnit.KG, MeasureUnit.L), false);
  assert.equal(areUnitsCompatible(MeasureUnit.UN, MeasureUnit.G), false);
  assert.equal(areUnitsCompatible(MeasureUnit.G, MeasureUnit.ML), false);

  let motorInvoked = false;
  const prod: Product = {
    id: 'prod_incompat',
    name: 'Unidade Incompatível',
    category: 'Artesanais',
    ingredients: [{ ingredientId: 'ing_carne_kg', quantity: 200, recipeUnit: MeasureUnit.ML }],
    order: 1,
  };

  const res = resolveCatalogProduct({
    product: prod,
    ingredients: baseIngredients,
    menuCategories,
    calculator: {
      calculateProductCmv: () => {
        motorInvoked = true;
        return 10;
      },
    },
  });

  assert.equal(motorInvoked, false);
  assert.equal(res.cost.hasValidFicha, false);
  assert.equal(res.cost.unitCmv, 0);
  assert.deepEqual(res.cost.incompatibleUnitIngredientIds, ['ing_carne_kg']);
  assert.ok(res.integrity.pendingFields.includes('incompatible_unit'));
});

test('16. Ausência de recipeUnit preserva comportamento legado exato (sem multiplicar/dividir por 1.000)', () => {
  const conv = convertRecipeQuantity(0.2, undefined, MeasureUnit.KG);
  assert.equal(conv.isCompatible, true);
  assert.equal(conv.usedLegacyFallback, true);
  assert.equal(conv.convertedQuantity, 0.2);

  const prod: Product = {
    id: 'prod_legacy_no_unit',
    name: 'Legado Sem recipeUnit',
    category: 'Artesanais',
    ingredients: [{ ingredientId: 'ing_carne_kg', quantity: 0.2 }],
    order: 1,
  };

  const cost = resolveProductCost(prod, baseIngredients);
  assert.equal(cost.hasValidFicha, true);
  assert.equal(cost.unitCmv, 8);
});

test('17. Rendimento válido normaliza quantidades para o motor em 1 única chamada sem aplicar duas vezes', () => {
  // Lote = 1kg Carne (R$ 40,00), yieldQuantity = 10 porções -> motor recebe 0.1kg e retorna R$ 4,00 diretamente
  const batchProd: Product = {
    id: 'prod_yield_10',
    name: 'Porção em Lote',
    category: 'Porções',
    yieldQuantity: 10,
    yieldUnit: 'porções',
    ingredients: [{ ingredientId: 'ing_carne_kg', quantity: 1 }],
    order: 1,
  };

  let forwardedQty = -1;
  let calls = 0;
  const mockGetProductCMV = createMockAppContextGetProductCMV(baseIngredients);

  const res = resolveProductCost(batchProd, baseIngredients, {
    calculator: {
      getProductCMV: (normalizedProd) => {
        calls++;
        forwardedQty = normalizedProd.ingredients[0].quantity;
        return mockGetProductCMV(normalizedProd);
      },
    },
  });

  assert.equal(calls, 1);
  assert.equal(forwardedQty, 0.1);
  assert.equal(res.unitCmv, 4);
  assert.equal(res.costScope, 'per_yield_portion');
  assert.equal(res.batchCost, null);
  assert.equal(res.batchCostStatus, 'requires_separate_unyielded_read');
  assert.equal(res.yield.divisor, 10);

  // Também valida com fallback cmvEngine
  const fallbackRes = resolveProductCost(batchProd, baseIngredients);
  assert.equal(fallbackRes.engineUsed, 'cmvEngine');
  assert.equal(fallbackRes.unitCmv, 4);
});

test('18. Rendimento inválido (<= 0 ou NaN) bloqueia a ficha sem chamar o motor', () => {
  let motorCalled = false;
  for (const invalidYield of [0, -2, Number.NaN]) {
    const prod: Product = {
      id: `prod_bad_yield_${String(invalidYield)}`,
      name: 'Rendimento Inválido',
      category: 'Porções',
      yieldQuantity: invalidYield,
      ingredients: [{ ingredientId: 'ing_carne_kg', quantity: 1 }],
      order: 1,
    };

    const y = resolveProductYield(prod);
    assert.equal(y.isValid, false);

    const res = resolveCatalogProduct({
      product: prod,
      ingredients: baseIngredients,
      menuCategories,
      calculator: {
        calculateProductCmv: () => {
          motorCalled = true;
          return 40;
        },
      },
    });

    assert.equal(motorCalled, false);
    assert.equal(res.cost.hasValidFicha, false);
    assert.equal(res.cost.unitCmv, 0);
    assert.ok(res.integrity.pendingFields.includes('invalid_yield'));
  }
});

test('19. Ausência de rendimento preserva divisor = 1 e batchCost igual ao unitCmv', () => {
  const prod: Product = {
    id: 'prod_no_yield',
    name: 'Sem Rendimento',
    category: 'Artesanais',
    ingredients: [{ ingredientId: 'ing_pao', quantity: 2 }],
    order: 1,
  };

  const res = resolveProductCost(prod, baseIngredients);
  assert.equal(res.yield.hasExplicitYield, false);
  assert.equal(res.yield.divisor, 1);
  assert.equal(res.costScope, 'unit');
  assert.equal(res.batchCostStatus, 'same_as_unit');
  assert.equal(res.batchCost, 3);
  assert.equal(res.unitCmv, 3);
});

test('20. Injeção de função oficial (AppContext.getProductCMV) preserva precisão e diferença legítima de arredondamento', () => {
  // Tomate perda 30% (R$ 10 / 700g = 0,014285714...):
  // - AppContext.getProductCMV (precisão completa): 500 * (10 / 700) = 7.142857142857142
  // - cmvEngine.calculateProductCmv (toFixed(4) no insumo = 0,0143): 500 * 0,0143 = 7.15
  const prodDizima: Product = {
    id: 'prod_dizima',
    name: 'Salada 500g',
    category: 'Porções',
    ingredients: [{ ingredientId: 'ing_tomate_dizima', quantity: 500 }],
    order: 1,
  };

  const mockContextFn = createMockAppContextGetProductCMV(baseIngredients);
  const injectedResult = resolveProductCost(prodDizima, baseIngredients, {
    calculator: {
      getProductCMV: mockContextFn,
      engineLabel: 'AppContext.getProductCMV',
    },
  });

  assert.equal(injectedResult.engineUsed, 'injected');
  assert.equal(injectedResult.engineLabel, 'AppContext.getProductCMV');
  assert.equal(injectedResult.roundingPolicy, 'engine_native_full_precision');
  assert.equal(injectedResult.unitCmv, mockContextFn(prodDizima));
  assert.ok(Math.abs(injectedResult.unitCmv - 7.142857142857142) < 1e-12);

  // Fallback cmvEngine preserva regra nativa do cmvEngine (R$ 7,15) sem alterar o motor
  const fallbackResult = resolveProductCost(prodDizima, baseIngredients);
  assert.equal(fallbackResult.engineUsed, 'cmvEngine');
  assert.equal(fallbackResult.roundingPolicy, 'engine_native_rounded_2dp');
  assert.equal(fallbackResult.unitCmv, 7.15);

  // Garante também proteção caso 1-arg getProductCMV receba sub-receita com recipeUnit convertido
  const subWithUnit: Ingredient[] = [
    ...baseIngredients,
    {
      id: 'ing_sub_unit',
      name: 'Sub com G em KG',
      unit: MeasureUnit.G,
      price: 0,
      packageQuantity: 500,
      lossPercent: 0,
      isSubRecipe: true,
      ingredients: [
        { ingredientId: 'ing_carne_kg', quantity: 100, recipeUnit: MeasureUnit.G },
      ],
    },
  ];
  const prodUsingSubUnit: Product = {
    id: 'prod_sub_limit',
    name: 'Produto Sub Limitação 1-arg',
    category: 'Artesanais',
    ingredients: [{ ingredientId: 'ing_sub_unit', quantity: 50 }],
    order: 1,
  };
  let contextCalledOnUnsupportedSub = false;
  const limitedRes = resolveCatalogProduct({
    product: prodUsingSubUnit,
    ingredients: subWithUnit,
    menuCategories,
    calculator: {
      getProductCMV: (p) => {
        contextCalledOnUnsupportedSub = true;
        return mockContextFn(p);
      },
    },
  });
  assert.equal(contextCalledOnUnsupportedSub, false);
  assert.equal(limitedRes.cost.hasValidFicha, false);
  assert.equal(limitedRes.cost.subRecipeNormalizationLimitation, true);
  assert.equal(limitedRes.cost.unitCmv, 0);
  assert.ok(
    limitedRes.integrity.pendingFields.includes('sub_recipe_normalization_unsupported')
  );
});

test('21. Fallback para cmvEngine funciona quando nenhuma função é injetada', () => {
  const prod: Product = {
    id: 'prod_fallback',
    name: 'Burger Fallback',
    category: 'Artesanais',
    ingredients: [
      { ingredientId: 'ing_pao', quantity: 1 },
      { ingredientId: 'ing_carne_kg', quantity: 150, recipeUnit: MeasureUnit.G },
    ],
    order: 1,
  };

  const res = resolveProductCost(prod, baseIngredients);
  assert.equal(res.engineUsed, 'cmvEngine');
  assert.equal(res.engineLabel, 'cmvEngine.calculateProductCmv');
  assert.equal(res.hasValidFicha, true);
  assert.equal(res.unitCmv, 7.5);
});

test('22. Garantia de que somente UM motor é chamado por resolução (nunca os dois em sequência)', () => {
  let twoArgCalls = 0;
  let oneArgCalls = 0;

  const prod: Product = {
    id: 'prod_single_engine',
    name: 'Burger Motor Único',
    category: 'Artesanais',
    ingredients: [{ ingredientId: 'ing_pao', quantity: 2 }],
    order: 1,
  };

  // Quando calculateProductCmv (2 args) e getProductCMV (1 arg) são passados juntos, só o principal é chamado 1 vez
  const resTwoArg = resolveProductCost(prod, baseIngredients, {
    calculator: {
      calculateProductCmv: (p, ings) => {
        twoArgCalls++;
        return calculateOfficialCmvEngine(p, ings);
      },
      getProductCMV: () => {
        oneArgCalls++;
        return 999;
      },
    },
  });

  assert.equal(twoArgCalls, 1);
  assert.equal(oneArgCalls, 0);
  assert.equal(resTwoArg.unitCmv, 3);
  assert.equal(resTwoArg.engineUsed, 'injected');

  // Quando apenas getProductCMV (1 arg) é injetado, é chamado exatamente 1 vez
  const mock1Arg = createMockAppContextGetProductCMV(baseIngredients);
  let soloCalls = 0;
  const resOneArg = resolveProductCost(prod, baseIngredients, {
    calculator: {
      getProductCMV: (p) => {
        soloCalls++;
        return mock1Arg(p);
      },
    },
  });
  assert.equal(soloCalls, 1);
  assert.equal(resOneArg.unitCmv, 3);
});

test('23. Ficha inválida NUNCA retorna CMV parcial válido (mesmo com getProductCMV injetado)', () => {
  const mock1Arg = createMockAppContextGetProductCMV(baseIngredients);
  let injectedCalled = false;

  const partialTrap: Product = {
    id: 'prod_partial_trap',
    name: 'Ficha Parcial Proibida',
    category: 'Artesanais',
    catalogMode: 'with_ficha',
    ingredients: [
      { ingredientId: 'ing_pao', quantity: 2 }, // R$ 3,00 válido
      { ingredientId: 'ing_faltante', quantity: 1 }, // ausente
    ],
    order: 1,
  };

  const res = resolveCatalogProduct({
    product: partialTrap,
    ingredients: baseIngredients,
    menuCategories,
    calculator: {
      getProductCMV: (p) => {
        injectedCalled = true;
        return mock1Arg(p); // AppContext retornaria 3.00 se fosse chamado
      },
    },
  });

  assert.equal(injectedCalled, false);
  assert.equal(res.cost.hasValidFicha, false);
  assert.equal(res.cost.hasValidCost, false);
  assert.equal(res.cost.unitCmv, 0);
  assert.equal(res.cost.batchCost, null);
  assert.equal(res.integrity.status, 'pending_cost');
});

test('24. Imutabilidade garantida: objetos originais de produto, insumos e categorias nunca são alterados', () => {
  const prod: Product = {
    id: 'prod_immut',
    name: 'Burger Imutável',
    category: 'Artesanais',
    yieldQuantity: 4,
    yieldUnit: 'unidades',
    ingredients: [
      { ingredientId: 'ing_carne_kg', quantity: 600, recipeUnit: MeasureUnit.G },
      { ingredientId: 'ing_molho_sub', quantity: 0.2, recipeUnit: MeasureUnit.KG },
    ],
    order: 1,
  };

  const ingredientsCopy: Ingredient[] = JSON.parse(JSON.stringify(baseIngredients));
  ingredientsCopy.push({
    id: 'ing_sub_unit_immut',
    name: 'Sub Imutável',
    unit: MeasureUnit.G,
    price: 0,
    packageQuantity: 1000,
    lossPercent: 0,
    isSubRecipe: true,
    ingredients: [
      { ingredientId: 'ing_carne_kg', quantity: 250, recipeUnit: MeasureUnit.G },
    ],
  });
  prod.ingredients.push({
    ingredientId: 'ing_sub_unit_immut',
    quantity: 100,
    recipeUnit: MeasureUnit.G,
  });

  const prodSnapshot = JSON.stringify(prod);
  const ingSnapshot = JSON.stringify(ingredientsCopy);
  const catSnapshot = JSON.stringify(menuCategories);

  const resolved = resolveCatalogProduct({
    product: prod,
    ingredients: ingredientsCopy,
    menuCategories,
  });

  assert.equal(resolved.cost.hasValidFicha, true);
  assert.equal(JSON.stringify(prod), prodSnapshot);
  assert.equal(JSON.stringify(ingredientsCopy), ingSnapshot);
  assert.equal(JSON.stringify(menuCategories), catSnapshot);
  assert.equal(prod.ingredients[0].quantity, 600);
  assert.equal(prod.ingredients[0].recipeUnit, MeasureUnit.G);
});

test('25. Compatibilidade preservada com preços praticados, categorias, fotos e combos', () => {
  // Categorias
  assert.equal(
    resolveProductCategory({ category: '  artesanais ' }, menuCategories).categoryId,
    'cat_burgers'
  );
  assert.equal(
    resolveProductCategory({ category: 'X', categoryId: 'cat_porcoes' }, menuCategories).matchedBy,
    'categoryId'
  );
  assert.equal(
    resolveProductCategory({ category: 'cat_bebidas' }, menuCategories).matchedBy,
    'legacy_id_in_category'
  );
  assert.equal(
    resolveProductCategory({ category: '' }, menuCategories).matchedBy,
    'missing'
  );

  // Preços praticados (incluindo fallback somente leitura do iFood Hits)
  const prodHitsRef: Product = {
    id: 'prod_hits',
    name: 'Burger Hits Ref',
    category: 'Artesanais',
    ingredients: [{ ingredientId: 'ing_pao', quantity: 1 }],
    fixedPriceStore: 30,
    pricing: {
      ifood: { practicedPrice: 42 },
      food99: { practicedPrice: 36 },
      keeta: { practicedPrice: 38 },
    },
    order: 1,
  };
  const prices = resolveProductPracticedPrices(prodHitsRef);
  assert.equal(prices.loja.practicedPrice, 30);
  assert.equal(prices.ifood.practicedPrice, 42);
  assert.equal(prices.ifoodHits.hasExplicitHitsPrice, false);
  assert.equal(prices.ifoodHits.practicedPrice, null);
  assert.equal(prices.ifoodHits.effectiveReferencePrice, 42);
  assert.equal(prices.ifoodHits.referenceSource, 'ifood_conventional');
  assert.equal(prices.food99.practicedPrice, 36);
  assert.equal(prices.keeta.practicedPrice, 38);

  // Fotos
  assert.equal(
    resolveCatalogPhoto({
      photoUrl: 'https://firebasestorage.googleapis.com/o/a.webp',
      photoPath: 'stores/s1/p1.webp',
    }).storageType,
    'storage_ref'
  );
  assert.equal(
    resolveCatalogPhoto({ image: 'data:image/png;base64,AAA=' }).isInlineBase64,
    true
  );
  assert.equal(resolveCatalogPhoto({}).storageType, 'none');

  // Combo com novos campos opcionais
  const combo: Combo = {
    id: 'combo_1',
    name: 'Combo Clássico',
    category: 'Combos',
    categoryId: 'cat_burgers',
    isActive: true,
    photoUrl: 'https://cdn.exemplo.com/combo.webp',
    photoPath: 'stores/s1/combos/combo_1.webp',
    items: [{ productId: 'prod_hits', quantity: 1 }],
    profitMargin: 25,
    ifoodFee: 12,
    food99Fee: 8.9,
    keetaFee: 9.9,
    ifoodDelivery: 0,
    food99Delivery: 0,
    keetaDelivery: 0,
    ifoodCoupon: 0,
    food99Coupon: 0,
    keetaCoupon: 0,
    ciValue: 0,
    fixedPriceStore: 45,
    pricing: {
      ifood: { practicedPrice: 55 },
      ifoodHits: { practicedPrice: 49.9 },
    },
  };
  const comboPrices = resolveProductPracticedPrices(combo);
  const comboPhoto = resolveCatalogPhoto(combo);
  assert.equal(comboPrices.ifoodHits.hasExplicitHitsPrice, true);
  assert.equal(comboPrices.ifoodHits.practicedPrice, 49.9);
  assert.equal(comboPhoto.storageType, 'storage_ref');

  // Integridade completa
  const complete = resolveCatalogProduct({
    product: {
      id: 'prod_complete',
      name: 'Burger Completo',
      category: 'Artesanais',
      categoryId: 'cat_burgers',
      catalogMode: 'with_ficha',
      photoUrl: 'https://cdn.exemplo.com/ok.jpg',
      ingredients: [{ ingredientId: 'ing_pao', quantity: 1 }],
      fixedPriceStore: 25,
      order: 1,
    },
    ingredients: baseIngredients,
    menuCategories,
  });
  const directIntegrity = getProductCatalogIntegrity({
    product: {
      id: 'prod_complete',
      name: 'Burger Completo',
      category: 'Artesanais',
      categoryId: 'cat_burgers',
      catalogMode: 'with_ficha',
      photoUrl: 'https://cdn.exemplo.com/ok.jpg',
      ingredients: [{ ingredientId: 'ing_pao', quantity: 1 }],
      fixedPriceStore: 25,
      order: 1,
    },
    cost: complete.cost,
    category: complete.category,
    practicedPrices: complete.practicedPrices,
    photo: complete.photo,
  });
  assert.equal(directIntegrity.status, 'complete');
  assert.equal(directIntegrity.blockingIssues.length, 0);
});
