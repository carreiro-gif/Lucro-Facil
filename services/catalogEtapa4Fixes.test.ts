import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  Ingredient,
  IngredientCategory,
  MeasureUnit,
  MenuCategory,
  Product,
} from '../types';
import {
  computeContextIngredientRealCost,
  createCatalogContextResolvers,
} from '../context/AppContext';
import { buildProductComposition } from '../components/pricing/pricingCalc';
import {
  computeRecipeLineSubtotal,
  resolveProductRowSubtitle,
} from '../pages/Products';
import { buildProductFichaPdfRow } from '../utils/pdfExport';

const menuCategories: MenuCategory[] = [
  { id: 'cat_burgers', name: 'Artesanais', order: 0 },
  { id: 'cat_bebidas', name: 'Bebidas', order: 1 },
];

const ingredientCategories: IngredientCategory[] = [
  { id: 'icat_ins', name: 'Insumos' },
  { id: 'icat_emb', name: 'Embalagens' },
];

const ingredients: Ingredient[] = [
  {
    id: 'ing_pao',
    name: 'Pão Brioche',
    categoryId: 'icat_ins',
    unit: MeasureUnit.UN,
    packageQuantity: 10,
    price: 20,
    lossPercent: 0, // R$ 2,00 / UN
  },
  {
    id: 'ing_carne_kg',
    name: 'Blend Bovino',
    categoryId: 'icat_ins',
    unit: MeasureUnit.KG,
    packageQuantity: 1,
    price: 40,
    lossPercent: 20, // R$ 50,00 / KG
  },
  {
    id: 'ing_creme_l',
    name: 'Creme Culinário',
    categoryId: 'icat_ins',
    unit: MeasureUnit.L,
    packageQuantity: 1,
    price: 20,
    lossPercent: 0, // R$ 20,00 / L
  },
  {
    id: 'ing_kraft',
    name: 'Embalagem Kraft',
    categoryId: 'icat_emb',
    unit: MeasureUnit.UN,
    packageQuantity: 100,
    price: 50,
    lossPercent: 0, // R$ 0,50 / UN
  },
  {
    id: 'ing_zero',
    name: 'Insumo Sem Preço',
    categoryId: 'icat_ins',
    unit: MeasureUnit.KG,
    packageQuantity: 1,
    price: 0,
    lossPercent: 0,
  },
];

const getUnitCost = (ing: Ingredient) => computeContextIngredientRealCost(ing, ingredients);

const makeResolvers = (products: Product[]) =>
  createCatalogContextResolvers({
    products,
    ingredients,
    menuCategories,
  });

test('1. Produto com ficha completa e unidades iguais mantém subtotais exatos em Products, composição e PDF', () => {
  const prod: Product = {
    id: 'p_same_units',
    name: 'Burger Simples',
    category: 'Artesanais',
    categoryId: 'cat_burgers',
    photoUrl: 'https://cdn.exemplo.com/burger.jpg',
    fixedPriceStore: 32,
    order: 0,
    catalogMode: 'with_ficha',
    ingredients: [
      { ingredientId: 'ing_pao', quantity: 1 }, // R$ 2,00
      { ingredientId: 'ing_carne_kg', quantity: 0.2 }, // R$ 10,00
      { ingredientId: 'ing_kraft', quantity: 1 }, // R$ 0,50
    ],
  };

  const resolvers = makeResolvers([prod]);
  const resolved = resolvers.resolveCatalogProductItem(prod);
  const comp = buildProductComposition(prod, ingredients, ingredientCategories, getUnitCost, resolved.cost.unitCmv);
  const pdfRows = prod.ingredients.map((item) =>
    buildProductFichaPdfRow({ item, ingredients, getIngredientRealCost: getUnitCost, productYield: prod })
  );
  const productsSubtotals = prod.ingredients.map((item) =>
    computeRecipeLineSubtotal({ item, ingredient: ingredients.find((i) => i.id === item.ingredientId)!, unitCost: getUnitCost(ingredients.find((i) => i.id === item.ingredientId)!), productYield: prod }).subtotal || 0
  );

  assert.equal(resolved.integrity.status, 'complete');
  assert.equal(resolved.cost.unitCmv, 12.5);
  assert.equal(comp.ingredientsSubtotal, 12);
  assert.equal(comp.packagingSubtotal, 0.5);
  assert.equal(comp.items.reduce((s, i) => s + i.subtotal, 0), 12.5);
  assert.equal(pdfRows.reduce((s, r) => s + (r.itemCost || 0), 0), 12.5);
  assert.equal(productsSubtotals.reduce((s, v) => s + v, 0), 12.5);
  assert.equal(resolveProductRowSubtitle(resolved, prod.ingredients.length), '3 insumos na receita');
});

test('2. Receita em gramas (G) com insumo cadastrado em quilogramas (KG) converte corretamente sem alterar ficha original', () => {
  const prod: Product = {
    id: 'p_g_kg',
    name: 'Smash 150g',
    category: 'Artesanais',
    categoryId: 'cat_burgers',
    photoUrl: 'https://cdn.exemplo.com/smash.jpg',
    fixedPriceStore: 28,
    order: 0,
    catalogMode: 'with_ficha',
    ingredients: [
      { ingredientId: 'ing_carne_kg', quantity: 150, recipeUnit: MeasureUnit.G },
    ],
  };

  const originalSnapshot = JSON.stringify(prod);
  const resolvers = makeResolvers([prod]);
  const resolved = resolvers.resolveCatalogProductItem(prod);
  const comp = buildProductComposition(prod, ingredients, ingredientCategories, getUnitCost, resolved.cost.unitCmv);
  const pdfRow = buildProductFichaPdfRow({ item: prod.ingredients[0], ingredients, getIngredientRealCost: getUnitCost, productYield: prod });
  const prodLine = computeRecipeLineSubtotal({ item: prod.ingredients[0], ingredient: ingredients[1], unitCost: getUnitCost(ingredients[1]), productYield: prod });

  assert.equal(resolved.cost.unitCmv, 7.5);
  assert.equal(comp.items[0].quantity, 0.15);
  assert.equal(comp.items[0].unit, MeasureUnit.KG);
  assert.equal(comp.items[0].subtotal, 7.5);
  assert.equal(comp.items[0].percentOfCmv, 100);
  assert.equal(pdfRow.qtyLabel, '150 G');
  assert.equal(pdfRow.itemCost, 7.5);
  assert.equal(prodLine.displayUnit, 'G');
  assert.equal(prodLine.effectiveQuantity, 0.15);
  assert.equal(prodLine.subtotal, 7.5);
  assert.equal(JSON.stringify(prod), originalSnapshot);
});

test('3. Receita em mililitros (ML) com insumo cadastrado em litros (L) converte corretamente', () => {
  const prod: Product = {
    id: 'p_ml_l',
    name: 'Molho Cremoso 50ml',
    category: 'Artesanais',
    categoryId: 'cat_burgers',
    fixedPriceStore: 12,
    order: 0,
    catalogMode: 'with_ficha',
    ingredients: [
      { ingredientId: 'ing_creme_l', quantity: 50, recipeUnit: MeasureUnit.ML },
    ],
  };

  const resolvers = makeResolvers([prod]);
  const resolved = resolvers.resolveCatalogProductItem(prod);
  const comp = buildProductComposition(prod, ingredients, ingredientCategories, getUnitCost, resolved.cost.unitCmv);
  const pdfRow = buildProductFichaPdfRow({ item: prod.ingredients[0], ingredients, getIngredientRealCost: getUnitCost, productYield: prod });
  const prodLine = computeRecipeLineSubtotal({ item: prod.ingredients[0], ingredient: ingredients[2], unitCost: getUnitCost(ingredients[2]), productYield: prod });

  assert.equal(resolved.cost.unitCmv, 1);
  assert.equal(comp.items[0].quantity, 0.05);
  assert.equal(comp.items[0].unit, MeasureUnit.L);
  assert.equal(comp.items[0].subtotal, 1);
  assert.equal(pdfRow.qtyLabel, '50 ML');
  assert.equal(pdfRow.itemCost, 1);
  assert.equal(prodLine.displayUnit, 'ML');
  assert.equal(prodLine.subtotal, 1);
});

test('4. Produto com rendimento diferente de 1 aplica divisor uma única vez e exibe rendimento com hasExplicitYield', () => {
  const prod: Product = {
    id: 'p_yield_4',
    name: 'Lote 4 Porções',
    category: 'Artesanais',
    categoryId: 'cat_burgers',
    photoUrl: 'https://cdn.exemplo.com/lote.jpg',
    fixedPriceStore: 22,
    order: 0,
    catalogMode: 'with_ficha',
    yieldQuantity: 4,
    yieldUnit: 'porções',
    ingredients: [
      { ingredientId: 'ing_carne_kg', quantity: 400, recipeUnit: MeasureUnit.G }, // lote R$ 20,00 / 4 = R$ 5,00
      { ingredientId: 'ing_kraft', quantity: 4 }, // lote R$ 2,00 / 4 = R$ 0,50
    ],
  };

  const resolvers = makeResolvers([prod]);
  const resolved = resolvers.resolveCatalogProductItem(prod);
  const comp = buildProductComposition(prod, ingredients, ingredientCategories, getUnitCost, resolved.cost.unitCmv);
  const pdfRows = prod.ingredients.map((item) =>
    buildProductFichaPdfRow({ item, ingredients, getIngredientRealCost: getUnitCost, productYield: prod })
  );
  const prodLines = prod.ingredients.map((item) => {
    const ing = ingredients.find((i) => i.id === item.ingredientId)!;
    return computeRecipeLineSubtotal({ item, ingredient: ing, unitCost: getUnitCost(ing), productYield: prod });
  });

  assert.equal(resolved.yield.hasExplicitYield, true);
  assert.equal(resolved.cost.unitCmv, 5.5);
  assert.equal(comp.ingredientsSubtotal, 5);
  assert.equal(comp.packagingSubtotal, 0.5);
  assert.equal(comp.items.reduce((s, i) => s + i.subtotal, 0), 5.5);
  assert.equal(pdfRows.reduce((s, r) => s + (r.itemCost || 0), 0), 5.5);
  assert.equal(prodLines.reduce((s, l) => s + (l.subtotal || 0), 0), 5.5);
  assert.equal(
    resolveProductRowSubtitle(resolved, prod.ingredients.length),
    '2 insumos na receita · rendimento 4 porções'
  );
});

test('5. Produto antigo sem recipeUnit mantém comportamento legado exato (sem multiplicar/dividir por 1.000)', () => {
  const legacy: Product = {
    id: 'p_legacy',
    name: 'X-Burger Legado',
    category: 'Artesanais',
    order: 0,
    fixedPriceStore: 25,
    ingredients: [
      { ingredientId: 'ing_carne_kg', quantity: 0.18 }, // 0.18 * 50 = R$ 9,00
      { ingredientId: 'ing_pao', quantity: 1 }, // R$ 2,00
    ],
  };

  const resolvers = makeResolvers([legacy]);
  const resolved = resolvers.resolveCatalogProductItem(legacy);
  const comp = buildProductComposition(legacy, ingredients, ingredientCategories, getUnitCost, resolved.cost.unitCmv);
  const pdfRows = legacy.ingredients.map((item) =>
    buildProductFichaPdfRow({ item, ingredients, getIngredientRealCost: getUnitCost, productYield: legacy })
  );

  assert.equal(resolved.cost.unitCmv, 11);
  assert.equal(comp.items.reduce((s, i) => s + i.subtotal, 0), 11);
  assert.equal(pdfRows[0].qtyLabel, '0.18 KG');
  assert.equal(pdfRows[0].itemCost, 9);
  assert.equal(pdfRows[1].itemCost, 2);
});

test('6. Ficha incompleta (insumo ausente, preço 0 ou unidade incompatível) bloqueia subtotal enganoso', () => {
  const missingIngProd: Product = {
    id: 'p_missing',
    name: 'Insumo Ausente',
    category: 'Artesanais',
    order: 0,
    catalogMode: 'with_ficha',
    ingredients: [
      { ingredientId: 'ing_pao', quantity: 1 },
      { ingredientId: 'ing_nao_existe', quantity: 1 },
    ],
  };
  const zeroCostProd: Product = {
    id: 'p_zero',
    name: 'Insumo Sem Preço',
    category: 'Artesanais',
    order: 1,
    catalogMode: 'with_ficha',
    ingredients: [{ ingredientId: 'ing_zero', quantity: 0.1 }],
  };
  const incompatProd: Product = {
    id: 'p_incompat',
    name: 'Unidade Incompatível',
    category: 'Artesanais',
    order: 2,
    catalogMode: 'with_ficha',
    ingredients: [{ ingredientId: 'ing_carne_kg', quantity: 100, recipeUnit: MeasureUnit.ML }],
  };

  const resolvers = makeResolvers([missingIngProd, zeroCostProd, incompatProd]);
  for (const prod of [missingIngProd, zeroCostProd, incompatProd]) {
    const resolved = resolvers.resolveCatalogProductItem(prod);
    assert.equal(resolved.integrity.status, 'pending_cost');
    assert.equal(resolved.cost.hasValidCost, false);
    assert.equal(resolveProductRowSubtitle(resolved, prod.ingredients.length), 'Ficha incompleta ou inválida');
  }

  const incompatRowPdf = buildProductFichaPdfRow({
    item: incompatProd.ingredients[0],
    ingredients,
    getIngredientRealCost: getUnitCost,
    productYield: incompatProd,
  });
  const incompatLine = computeRecipeLineSubtotal({
    item: incompatProd.ingredients[0],
    ingredient: ingredients[1],
    unitCost: getUnitCost(ingredients[1]),
    productYield: incompatProd,
  });
  const incompatComp = buildProductComposition(incompatProd, ingredients, ingredientCategories, getUnitCost, 0);
  const missingRowPdf = buildProductFichaPdfRow({
    item: missingIngProd.ingredients[1],
    ingredients,
    getIngredientRealCost: getUnitCost,
    productYield: missingIngProd,
  });

  assert.equal(incompatRowPdf.isCompatible, false);
  assert.equal(incompatRowPdf.itemCost, null);
  assert.equal(incompatLine.isCompatible, false);
  assert.equal(incompatLine.subtotal, null);
  assert.equal(incompatComp.items[0].subtotal, 0);
  assert.equal(incompatComp.ingredientsSubtotal, 0);
  assert.equal(missingRowPdf.ingredientName, 'Item não identificado');
  assert.equal(missingRowPdf.itemCost, null);
});

test('7. Ficha com custo pendente (vazia, revenda sem custo e rendimento inválido) exibe mensagens precisas', () => {
  const emptyFicha: Product = {
    id: 'p_empty',
    name: 'Ficha Vazia',
    category: 'Artesanais',
    order: 0,
    catalogMode: 'with_ficha',
    ingredients: [],
  };
  const resalePending: Product = {
    id: 'p_resale_pending',
    name: 'Água Sem Custo',
    category: 'Bebidas',
    order: 1,
    catalogMode: 'simple_resale',
    ingredients: [],
  };
  const badYield: Product = {
    id: 'p_bad_yield',
    name: 'Rendimento Zero',
    category: 'Artesanais',
    order: 2,
    catalogMode: 'with_ficha',
    yieldQuantity: 0,
    ingredients: [{ ingredientId: 'ing_pao', quantity: 1 }],
  };

  const resolvers = makeResolvers([emptyFicha, resalePending, badYield]);

  const rEmpty = resolvers.resolveCatalogProductItem(emptyFicha);
  const rResale = resolvers.resolveCatalogProductItem(resalePending);
  const rBadYield = resolvers.resolveCatalogProductItem(badYield);

  assert.equal(rEmpty.integrity.status, 'pending_cost');
  assert.equal(resolveProductRowSubtitle(rEmpty, 0), 'Sem ficha técnica válida');

  assert.equal(rResale.integrity.status, 'pending_cost');
  assert.equal(resolveProductRowSubtitle(rResale, 0), 'Revenda direta · custo pendente');

  assert.equal(rBadYield.integrity.status, 'pending_cost');
  assert.equal(resolveProductRowSubtitle(rBadYield, 1), 'Rendimento inválido · revise a ficha');

  const badYieldLine = computeRecipeLineSubtotal({
    item: badYield.ingredients[0],
    ingredient: ingredients[0],
    unitCost: getUnitCost(ingredients[0]),
    productYield: badYield,
  });
  const badYieldPdf = buildProductFichaPdfRow({
    item: badYield.ingredients[0],
    ingredients,
    getIngredientRealCost: getUnitCost,
    productYield: badYield,
  });
  const badYieldComp = buildProductComposition(badYield, ingredients, ingredientCategories, getUnitCost, 0);

  assert.equal(badYieldLine.isYieldValid, false);
  assert.equal(badYieldLine.subtotal, null);
  assert.equal(badYieldPdf.isYieldValid, false);
  assert.equal(badYieldPdf.itemCost, null);
  assert.equal(badYieldComp.items[0].subtotal, 0);
});

test('8. Exibição de integridade cobre todos os estados válidos e remove strings inexistentes em pages/Products.tsx', () => {
  const completeProd: Product = {
    id: 'st_complete',
    name: 'Completo',
    category: 'Artesanais',
    categoryId: 'cat_burgers',
    photoUrl: 'https://cdn.exemplo.com/ok.jpg',
    fixedPriceStore: 30,
    order: 0,
    catalogMode: 'with_ficha',
    ingredients: [{ ingredientId: 'ing_pao', quantity: 1 }],
  };
  const partialProd: Product = {
    id: 'st_partial',
    name: 'Parcial Sem Preço Loja',
    category: '',
    order: 1,
    catalogMode: 'with_ficha',
    ingredients: [{ ingredientId: 'ing_pao', quantity: 1 }],
  };
  const partialResale: Product = {
    id: 'st_partial_resale',
    name: 'Revenda Parcial',
    category: '',
    order: 2,
    catalogMode: 'simple_resale',
    directUnitCost: 3,
    ingredients: [],
  };
  const pendingCostProd: Product = {
    id: 'st_pending_cost',
    name: 'Custo Pendente',
    category: 'Artesanais',
    order: 3,
    catalogMode: 'with_ficha',
    ingredients: [{ ingredientId: 'ing_zero', quantity: 1 }],
  };
  const pendingReviewLegacy: Product = {
    id: 'st_review_legacy',
    name: 'Legado Sem Ficha',
    category: 'Artesanais',
    order: 4,
    ingredients: [],
  };
  const pendingReviewImport: Product = {
    id: 'st_review_import',
    name: 'Importado',
    category: 'Artesanais',
    categoryId: 'cat_burgers',
    order: 5,
    catalogMode: 'simple_resale',
    directUnitCost: 5,
    ingredients: [],
    importMetadata: {
      sourceType: 'pdf',
      importedAt: '2026-12-01T00:00:00.000Z',
      reviewStatus: 'pending_review',
    },
  };

  const resolvers = makeResolvers([
    completeProd,
    partialProd,
    partialResale,
    pendingCostProd,
    pendingReviewLegacy,
    pendingReviewImport,
  ]);

  assert.equal(resolveProductRowSubtitle(resolvers.resolveCatalogProductItem(completeProd), 1), '1 insumo na receita');
  assert.equal(resolveProductRowSubtitle(resolvers.resolveCatalogProductItem(partialProd), 1), '1 insumo na receita · cadastro parcial');
  assert.equal(resolveProductRowSubtitle(resolvers.resolveCatalogProductItem(partialResale), 0), 'Revenda direta · cadastro parcial');
  assert.equal(resolveProductRowSubtitle(resolvers.resolveCatalogProductItem(pendingCostProd), 1), 'Ficha incompleta ou inválida');
  assert.equal(resolveProductRowSubtitle(resolvers.resolveCatalogProductItem(pendingReviewLegacy), 0), 'Sem ficha técnica · aguardando classificação');
  assert.equal(resolveProductRowSubtitle(resolvers.resolveCatalogProductItem(pendingReviewImport), 0), 'Importado · aguardando revisão');

  const productsSrc = fs.readFileSync(path.join(process.cwd(), 'pages/Products.tsx'), 'utf8');
  assert.equal(productsSrc.includes('ficha_incompleta'), false);
  assert.equal(productsSrc.includes('yield_invalido'), false);
  assert.equal(productsSrc.includes('resolved.yield.hasYield'), false);
  assert.equal(productsSrc.includes('resolved.yield.hasExplicitYield'), true);
});

test('9. Subtotais apresentados na tela de Produtos preservam quantidade original e convertem corretamente', () => {
  const ingMeat = ingredients.find((i) => i.id === 'ing_carne_kg')!;
  const ingCream = ingredients.find((i) => i.id === 'ing_creme_l')!;

  const meatItem = { ingredientId: 'ing_carne_kg', quantity: 200, recipeUnit: MeasureUnit.G };
  const creamItem = { ingredientId: 'ing_creme_l', quantity: 100, recipeUnit: MeasureUnit.ML };

  const meatLine = computeRecipeLineSubtotal({ item: meatItem, ingredient: ingMeat, unitCost: getUnitCost(ingMeat) });
  const creamLine = computeRecipeLineSubtotal({ item: creamItem, ingredient: ingCream, unitCost: getUnitCost(ingCream) });

  assert.equal(meatItem.quantity, 200);
  assert.equal(creamItem.quantity, 100);
  assert.equal(meatLine.displayUnit, 'G');
  assert.equal(meatLine.subtotal, 10);
  assert.equal(creamLine.displayUnit, 'ML');
  assert.equal(creamLine.subtotal, 2);
});

test('10. Subtotais no PDF exibem unidade original da receita e calculam valor convertido e ajustado por rendimento', () => {
  const prod: Product = {
    id: 'p_pdf',
    name: 'Combo Lote PDF',
    category: 'Artesanais',
    categoryId: 'cat_burgers',
    order: 0,
    catalogMode: 'with_ficha',
    yieldQuantity: 2,
    ingredients: [
      { ingredientId: 'ing_carne_kg', quantity: 300, recipeUnit: MeasureUnit.G }, // batch R$ 15 -> /2 = R$ 7,50
      { ingredientId: 'ing_creme_l', quantity: 100, recipeUnit: MeasureUnit.ML }, // batch R$ 2 -> /2 = R$ 1,00
      { ingredientId: 'ing_pao', quantity: 2 }, // batch R$ 4 -> /2 = R$ 2,00
    ],
  };

  const rows = prod.ingredients.map((item) =>
    buildProductFichaPdfRow({ item, ingredients, getIngredientRealCost: getUnitCost, productYield: prod })
  );

  assert.equal(rows[0].qtyLabel, '300 G');
  assert.equal(rows[0].itemCost, 7.5);
  assert.equal(rows[1].qtyLabel, '100 ML');
  assert.equal(rows[1].itemCost, 1);
  assert.equal(rows[2].qtyLabel, '2 UN');
  assert.equal(rows[2].itemCost, 2);
  assert.equal(rows.reduce((sum, r) => sum + (r.itemCost || 0), 0), 10.5);
});

test('11. Comparação direta: Products, buildProductComposition e PDF coincidem exatamente com o CMV do adaptador oficial', () => {
  const prod: Product = {
    id: 'p_parity',
    name: 'Paridade Total',
    category: 'Artesanais',
    categoryId: 'cat_burgers',
    photoUrl: 'https://cdn.exemplo.com/parity.jpg',
    fixedPriceStore: 40,
    order: 0,
    catalogMode: 'with_ficha',
    yieldQuantity: 5,
    yieldUnit: 'un',
    ingredients: [
      { ingredientId: 'ing_carne_kg', quantity: 750, recipeUnit: MeasureUnit.G }, // 37.5 / 5 = 7.5
      { ingredientId: 'ing_creme_l', quantity: 250, recipeUnit: MeasureUnit.ML }, // 5.0 / 5 = 1.0
      { ingredientId: 'ing_pao', quantity: 5 }, // 10.0 / 5 = 2.0
      { ingredientId: 'ing_kraft', quantity: 5 }, // 2.5 / 5 = 0.5
    ],
  };

  const resolvers = makeResolvers([prod]);
  const officialCmv = resolvers.resolveCatalogProductItem(prod).cost.unitCmv;

  const productsSum = prod.ingredients.reduce((sum, item) => {
    const ing = ingredients.find((i) => i.id === item.ingredientId)!;
    const line = computeRecipeLineSubtotal({ item, ingredient: ing, unitCost: getUnitCost(ing), productYield: prod });
    return sum + (line.subtotal || 0);
  }, 0);

  const compositionSum = buildProductComposition(
    prod,
    ingredients,
    ingredientCategories,
    getUnitCost,
    officialCmv
  ).items.reduce((sum, it) => sum + it.subtotal, 0);

  const pdfSum = prod.ingredients.reduce((sum, item) => {
    const row = buildProductFichaPdfRow({
      item,
      ingredients,
      getIngredientRealCost: getUnitCost,
      productYield: prod,
    });
    return sum + (row.itemCost || 0);
  }, 0);

  assert.equal(officialCmv, 11);
  assert.ok(Math.abs(productsSum - officialCmv) < 1e-12);
  assert.ok(Math.abs(compositionSum - officialCmv) < 1e-12);
  assert.ok(Math.abs(pdfSum - officialCmv) < 1e-12);

  // Garantir ausência de termos proibidos nos arquivos alterados
  for (const rel of ['pages/Products.tsx', 'components/pricing/pricingCalc.ts', 'utils/pdfExport.ts']) {
    const content = fs.readFileSync(path.join(process.cwd(), rel), 'utf8').toLowerCase();
    assert.equal(content.includes('magno'), false, `Termo proibido em ${rel}`);
    assert.equal(content.includes('dna do lucro'), false, `Termo proibido em ${rel}`);
  }
});
