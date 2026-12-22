import test from 'node:test';
import assert from 'node:assert/strict';

import {
  Combo,
  GlobalState,
  Ingredient,
  MeasureUnit,
  Product,
} from '../types';
import { migrateStoresData, sanitizeGlobalState } from './stateSanitizer';
import { resolveCatalogProduct, resolveProductCost } from '../services/catalogAdapter';

// ============================================================================
// HELPERS DE SIMULAÇÃO DE FIRESTORE / CACHE / ROUND-TRIP (SEM ESCRITA REAL)
// ============================================================================

/**
 * Réplica local da função `cleanUndefined` de App.tsx para validar
 * compatibilidade de payload com Firestore (sem valores `undefined`).
 */
function stripUndefinedForFirestore(obj: any): any {
  if (obj === undefined || obj === null) return null;
  if (Array.isArray(obj)) {
    return obj.map((item) => stripUndefinedForFirestore(item));
  }
  if (typeof obj === 'object') {
    const cleaned: Record<string, any> = {};
    for (const key of Object.keys(obj)) {
      if (obj[key] !== undefined) {
        cleaned[key] = stripUndefinedForFirestore(obj[key]);
      }
    }
    return cleaned;
  }
  return obj;
}

function assertNoUndefinedValues(value: unknown, path = 'root'): void {
  assert.notEqual(value, undefined, `Valor undefined encontrado em ${path}`);
  if (value === null || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    value.forEach((item, idx) => assertNoUndefinedValues(item, `${path}[${idx}]`));
    return;
  }
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    assertNoUndefinedValues(val, `${path}.${key}`);
  }
}

function roundTripSanitizeState(raw: Partial<GlobalState> | Record<string, any>): GlobalState {
  const firstPass = sanitizeGlobalState(raw);
  const serialized = JSON.stringify(firstPass);
  const parsed = JSON.parse(serialized);
  return sanitizeGlobalState(parsed);
}

const baseIngredients: Ingredient[] = [
  {
    id: 'ing_carne',
    name: 'Blend Bovino',
    unit: MeasureUnit.KG,
    price: 30,
    packageQuantity: 1,
    lossPercent: 0,
  },
  {
    id: 'ing_queijo',
    name: 'Queijo Cheddar',
    unit: MeasureUnit.KG,
    price: 40,
    packageQuantity: 1,
    lossPercent: 0,
  },
  {
    id: 'ing_molho',
    name: 'Molho Especial',
    unit: MeasureUnit.L,
    price: 20,
    packageQuantity: 1,
    lossPercent: 0,
    isSubRecipe: true,
    ingredients: [
      {
        ingredientId: 'ing_queijo',
        quantity: 250,
        recipeUnit: MeasureUnit.G,
      },
    ],
  },
];

// ============================================================================
// BLOCO A — SANITIZAÇÃO DE PRODUTOS (TESTES 1 A 11)
// ============================================================================

test('1. Produto legado sem campos novos mantém compatibilidade total e não recebe campos Etapa 2 inventados', () => {
  const legacyProduct: Product = {
    id: 'prod_legacy',
    name: 'X-Burger Clássico',
    category: 'Hambúrgueres',
    order: 0,
    fixedPriceStore: 29.9,
    isTopSeller: true,
    ingredients: [{ ingredientId: 'ing_carne', quantity: 0.16 }],
    pricing: {
      profitMargin: 22,
      ifood: {
        fee: 12,
        onlinePayment: 3.2,
        anticipation: 1.9,
        delivery: 4,
        ciValue: 5,
        coupon: 0,
        practicedPrice: 36.9,
      },
    },
  };

  const sanitized = sanitizeGlobalState({ products: [legacyProduct] });
  const p = sanitized.products[0];

  assert.equal(p.id, 'prod_legacy');
  assert.equal(p.name, 'X-Burger Clássico');
  assert.equal(p.fixedPriceStore, 29.9);
  assert.equal(p.isTopSeller, true);
  assert.equal(p.ingredients[0].quantity, 0.16);
  assert.equal(p.ingredients[0].recipeUnit, undefined);
  assert.equal(p.catalogMode, undefined);
  assert.equal(p.directUnitCost, undefined);
  assert.equal(p.yieldQuantity, undefined);
  assert.equal(p.yieldUnit, undefined);
  assert.equal(p.prepNotes, undefined);
  assert.equal(p.notes, undefined);
  assert.equal(p.isActive, undefined);
  assert.equal(p.photoUrl, undefined);
  assert.equal(p.photoPath, undefined);
  assert.equal(p.categoryId, undefined);
  assert.equal(p.importMetadata, undefined);
  assert.equal(p.pricing?.ifood?.practicedPrice, 36.9);
  assert.equal(p.pricing?.ifoodHits, undefined);
});

test('2. Produto com catalogMode with_ficha, recipeUnit em ingredientes e sub-receita com recipeUnit', () => {
  const fichaProduct: Product = {
    id: 'prod_ficha',
    name: 'Smash Duplo',
    category: 'Artesanais',
    order: 1,
    catalogMode: 'with_ficha',
    ingredients: [
      { ingredientId: 'ing_carne', quantity: 160, recipeUnit: MeasureUnit.G },
      { ingredientId: 'ing_molho', quantity: 40, recipeUnit: MeasureUnit.ML },
    ],
  };

  const sanitized = sanitizeGlobalState({
    ingredients: baseIngredients,
    products: [fichaProduct],
  });

  assert.equal(sanitized.products[0].catalogMode, 'with_ficha');
  assert.equal(sanitized.products[0].ingredients[0].quantity, 160);
  assert.equal(sanitized.products[0].ingredients[0].recipeUnit, MeasureUnit.G);
  assert.equal(sanitized.products[0].ingredients[1].quantity, 40);
  assert.equal(sanitized.products[0].ingredients[1].recipeUnit, MeasureUnit.ML);
  assert.equal(sanitized.ingredients[2].ingredients?.[0].recipeUnit, MeasureUnit.G);
});

test('3. Produto com catalogMode simple_resale e directUnitCost positivo finito', () => {
  const resaleProduct: Product = {
    id: 'prod_resale',
    name: 'Coca-Cola Lata 350ml',
    category: 'Bebidas',
    order: 0,
    catalogMode: 'simple_resale',
    directUnitCost: 3.45,
    ingredients: [],
    fixedPriceStore: 8,
  };

  const sanitized = sanitizeGlobalState({ products: [resaleProduct] });
  const p = sanitized.products[0];

  assert.equal(p.catalogMode, 'simple_resale');
  assert.equal(p.directUnitCost, 3.45);
  assert.deepEqual(p.ingredients, []);
  assert.equal(p.fixedPriceStore, 8);
});

test('4. Produto com rendimento (yieldQuantity, yieldUnit e prepNotes) preservado', () => {
  const yieldProduct: Product = {
    id: 'prod_yield',
    name: 'Porção de Onion Rings',
    category: 'Porções',
    order: 2,
    catalogMode: 'with_ficha',
    yieldQuantity: 8,
    yieldUnit: 'porções',
    prepNotes: 'Fritar a 180°C por 3 minutos e escorrer bem.',
    ingredients: [{ ingredientId: 'ing_carne', quantity: 1, recipeUnit: MeasureUnit.KG }],
  };

  const sanitized = sanitizeGlobalState({ products: [yieldProduct] });
  const p = sanitized.products[0];

  assert.equal(p.yieldQuantity, 8);
  assert.equal(p.yieldUnit, 'porções');
  assert.equal(p.prepNotes, 'Fritar a 180°C por 3 minutos e escorrer bem.');
});

test('5. Produto com observações gerais (notes) preservado', () => {
  const sanitized = sanitizeGlobalState({
    products: [
      {
        id: 'prod_notes',
        name: 'Burger Vegano',
        category: 'Especiais',
        order: 0,
        ingredients: [],
        notes: 'Destacar selo vegetariano no cardápio digital.',
      },
    ],
  });

  assert.equal(sanitized.products[0].notes, 'Destacar selo vegetariano no cardápio digital.');
});

test('6. Produto com isActive true e false preservados, rejeitando tipos inválidos', () => {
  const sanitized = sanitizeGlobalState({
    products: [
      { id: 'p_on', name: 'Ativo', category: 'Geral', order: 0, ingredients: [], isActive: true },
      { id: 'p_off', name: 'Inativo', category: 'Geral', order: 1, ingredients: [], isActive: false },
      {
        id: 'p_bad',
        name: 'Corrompido',
        category: 'Geral',
        order: 2,
        ingredients: [],
        isActive: 'false' as any,
      },
    ],
  });

  assert.equal(sanitized.products[0].isActive, true);
  assert.equal(sanitized.products[1].isActive, false);
  assert.equal(sanitized.products[2].isActive, undefined);
});

test('7. Produto com categoryId preservado e string vazia descartada', () => {
  const sanitized = sanitizeGlobalState({
    products: [
      { id: 'p1', name: 'P1', category: 'Artesanais', categoryId: 'cat_burgers', order: 0, ingredients: [] },
      { id: 'p2', name: 'P2', category: 'Artesanais', categoryId: '   ', order: 1, ingredients: [] },
    ],
  });

  assert.equal(sanitized.products[0].categoryId, 'cat_burgers');
  assert.equal(sanitized.products[1].categoryId, undefined);
});

test('8. Produto com photoUrl e photoPath válidos preservados e Base64 (data:image/...) bloqueado', () => {
  const sanitized = sanitizeGlobalState({
    storeInfo: {
      id: '1',
      name: 'Loja Teste',
      logo: 'data:image/png;base64,LEGACY_STORE_LOGO_STAYS',
    },
    products: [
      {
        id: 'p_ok',
        name: 'Com Foto',
        category: 'Artesanais',
        order: 0,
        ingredients: [],
        photoUrl: 'https://cdn.exemplo.com/cardapio/burger.webp',
        photoPath: 'stores/1/products/p_ok/photo.webp',
      },
      {
        id: 'p_b64',
        name: 'Base64 Proibido',
        category: 'Artesanais',
        order: 1,
        ingredients: [],
        photoUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJ',
        photoPath: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD',
      },
    ],
  });

  assert.equal(sanitized.products[0].photoUrl, 'https://cdn.exemplo.com/cardapio/burger.webp');
  assert.equal(sanitized.products[0].photoPath, 'stores/1/products/p_ok/photo.webp');
  assert.equal(sanitized.products[1].photoUrl, undefined);
  assert.equal(sanitized.products[1].photoPath, undefined);
  // Política: não apaga imagem legada de storeInfo.logo
  assert.equal(sanitized.storeInfo.logo, 'data:image/png;base64,LEGACY_STORE_LOGO_STAYS');
});

test('9. Produto com importMetadata válido preservado e metadado corrompido descartado', () => {
  const sanitized = sanitizeGlobalState({
    products: [
      {
        id: 'p_imp_ok',
        name: 'Importado Link',
        category: 'Artesanais',
        order: 0,
        ingredients: [],
        importMetadata: {
          sourceType: 'link',
          sourceRef: 'https://cardapio.exemplo.com/item/123',
          importedAt: '2026-10-01T12:00:00.000Z',
          reviewStatus: 'pending_review',
        },
      },
      {
        id: 'p_imp_bad_status',
        name: 'Status Inválido',
        category: 'Artesanais',
        order: 1,
        ingredients: [],
        importMetadata: {
          sourceType: 'pdf',
          importedAt: '2026-10-01T12:00:00.000Z',
          reviewStatus: 'unknown_status' as any,
        },
      },
      {
        id: 'p_imp_missing_date',
        name: 'Sem Data',
        category: 'Artesanais',
        order: 2,
        ingredients: [],
        importMetadata: {
          sourceType: 'image',
          reviewStatus: 'approved',
        } as any,
      },
    ],
  });

  assert.deepEqual(sanitized.products[0].importMetadata, {
    sourceType: 'link',
    sourceRef: 'https://cardapio.exemplo.com/item/123',
    importedAt: '2026-10-01T12:00:00.000Z',
    reviewStatus: 'pending_review',
  });
  assert.equal(sanitized.products[1].importMetadata, undefined);
  assert.equal(sanitized.products[2].importMetadata, undefined);
});

test('10. Rejeição de directUnitCost e yieldQuantity inválidos (NaN, Infinity, <= 0, strings, boolean) sem transformar em 0', () => {
  const invalidValues: unknown[] = [NaN, Infinity, -Infinity, 0, -4.5, '12.5', 'abc', true, {}, []];

  invalidValues.forEach((badVal, idx) => {
    const sanitized = sanitizeGlobalState({
      products: [
        {
          id: `p_bad_${idx}`,
          name: 'Inválido',
          category: 'Geral',
          order: idx,
          ingredients: [],
          catalogMode: 'simple_resale',
          directUnitCost: badVal as any,
          yieldQuantity: badVal as any,
        },
      ],
    });
    const p = sanitized.products[0];
    assert.equal(p.directUnitCost, undefined, `directUnitCost deveria ser undefined para ${String(badVal)}`);
    assert.equal(p.yieldQuantity, undefined, `yieldQuantity deveria ser undefined para ${String(badVal)}`);
    assert.equal('directUnitCost' in p, false);
    assert.equal('yieldQuantity' in p, false);
  });
});

test('11. Rejeição de catalogMode e recipeUnit inválidos e descarte de chaves lixo desconhecidas', () => {
  const sanitized = sanitizeGlobalState({
    products: [
      {
        id: 'p_unknown',
        name: 'Com Lixo',
        category: 'Geral',
        order: 0,
        catalogMode: 'magic_mode' as any,
        lixoDesconhecido: 'nao_persistir',
        blobGigante: { a: 1 },
        ingredients: [
          {
            ingredientId: 'ing_carne',
            quantity: 100,
            recipeUnit: 'COLHER' as any,
          },
          {
            ingredientId: 'ing_queijo',
            quantity: Infinity,
            recipeUnit: 'g' as any,
          },
        ],
      },
    ],
  });

  const p = sanitized.products[0] as any;
  assert.equal(p.catalogMode, undefined);
  assert.equal(p.lixoDesconhecido, undefined);
  assert.equal(p.blobGigante, undefined);
  assert.equal(p.ingredients[0].recipeUnit, undefined);
  assert.equal(p.ingredients[1].quantity, 0);
  assert.equal(p.ingredients[1].recipeUnit, MeasureUnit.G);
});

// ============================================================================
// BLOCO B — PREÇOS E CANAL IFOOD HITS (TESTES 12 A 15)
// ============================================================================

test('12. Preservação de pricing.ifoodHits.practicedPrice em Produto e Combo', () => {
  const sanitized = sanitizeGlobalState({
    products: [
      {
        id: 'p_hits',
        name: 'Smash Hits',
        category: 'Artesanais',
        order: 0,
        ingredients: [],
        pricing: {
          profitMargin: 20,
          ifoodHits: { practicedPrice: 28.9 },
        },
      },
    ],
    combos: [
      {
        id: 'c_hits',
        name: 'Combo Hits',
        type: 'fixed',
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
        pricing: {
          profitMargin: 15,
          ifoodHits: { practicedPrice: 44.9 },
        },
      },
    ],
  });

  assert.equal(sanitized.products[0].pricing?.ifoodHits?.practicedPrice, 28.9);
  assert.equal(sanitized.combos[0].pricing?.ifoodHits?.practicedPrice, 44.9);
});

test('13. Rejeição de pricing.ifoodHits.practicedPrice inválido sem converter para 0', () => {
  const invalidHits: unknown[] = [NaN, Infinity, -15, 0, '29.90', 'abc', null, false];

  invalidHits.forEach((badVal, idx) => {
    const sanitized = sanitizeGlobalState({
      products: [
        {
          id: `p_bad_hits_${idx}`,
          name: 'Hits Inválido',
          category: 'Artesanais',
          order: 0,
          ingredients: [],
          pricing: {
            profitMargin: 20,
            ifoodHits: { practicedPrice: badVal as any },
          },
        },
      ],
    });
    assert.equal(sanitized.products[0].pricing?.ifoodHits, undefined);
  });
});

test('14. Separação total entre pricing.ifood.practicedPrice e pricing.ifoodHits.practicedPrice', () => {
  const sanitized = sanitizeGlobalState({
    products: [
      {
        id: 'p_only_ifood',
        name: 'Só iFood Convencional',
        category: 'Artesanais',
        order: 0,
        ingredients: [],
        pricing: {
          ifood: { practicedPrice: 39.9 },
        },
      },
      {
        id: 'p_only_hits',
        name: 'Só iFood Hits',
        category: 'Artesanais',
        order: 1,
        ingredients: [],
        pricing: {
          ifoodHits: { practicedPrice: 27.9 },
        },
      },
      {
        id: 'p_both_distinct',
        name: 'Ambos Distintos',
        category: 'Artesanais',
        order: 2,
        ingredients: [],
        pricing: {
          ifood: { practicedPrice: 41.9 },
          ifoodHits: { practicedPrice: 31.9 },
        },
      },
    ],
  });

  // Nunca copia iFood Convencional -> iFood Hits
  assert.equal(sanitized.products[0].pricing?.ifood?.practicedPrice, 39.9);
  assert.equal(sanitized.products[0].pricing?.ifoodHits, undefined);

  // Nunca copia iFood Hits -> iFood Convencional
  assert.equal(sanitized.products[1].pricing?.ifoodHits?.practicedPrice, 27.9);
  assert.equal(sanitized.products[1].pricing?.ifood, undefined);

  // Ambos preservam seus respectivos valores sem sobrescrita
  assert.equal(sanitized.products[2].pricing?.ifood?.practicedPrice, 41.9);
  assert.equal(sanitized.products[2].pricing?.ifoodHits?.practicedPrice, 31.9);
});

test('15. Preservação simultânea dos 5 canais de preço praticado em Produto e Combo', () => {
  const fullPricing = {
    profitMargin: 21,
    ifood: { practicedPrice: 42.9 },
    ifoodHits: { practicedPrice: 33.9 },
    food99: { practicedPrice: 39.9 },
    keeta: { practicedPrice: 38.9 },
  };

  const sanitized = sanitizeGlobalState({
    products: [
      {
        id: 'p_5ch',
        name: 'Produto 5 Canais',
        category: 'Artesanais',
        order: 0,
        fixedPriceStore: 34.9,
        ingredients: [],
        pricing: fullPricing,
      },
    ],
    combos: [
      {
        id: 'c_5ch',
        name: 'Combo 5 Canais',
        type: 'fixed',
        items: [],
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
        fixedPriceStore: 54.9,
        pricing: { ...fullPricing, profitMargin: 18 },
      },
    ],
  });

  const p = sanitized.products[0];
  assert.equal(p.fixedPriceStore, 34.9);
  assert.equal(p.pricing?.ifood?.practicedPrice, 42.9);
  assert.equal(p.pricing?.ifoodHits?.practicedPrice, 33.9);
  assert.equal(p.pricing?.food99?.practicedPrice, 39.9);
  assert.equal(p.pricing?.keeta?.practicedPrice, 38.9);

  const c = sanitized.combos[0];
  assert.equal(c.fixedPriceStore, 54.9);
  assert.equal(c.pricing?.ifood?.practicedPrice, 42.9);
  assert.equal(c.pricing?.ifoodHits?.practicedPrice, 33.9);
  assert.equal(c.pricing?.food99?.practicedPrice, 39.9);
  assert.equal(c.pricing?.keeta?.practicedPrice, 38.9);
});

// ============================================================================
// BLOCO C — SANITIZAÇÃO DE COMBOS (TESTES 16 A 19)
// ============================================================================

test('16. Combo legado sem campos novos Etapa 2 permanece compatível sem campos inventados', () => {
  const sanitized = sanitizeGlobalState({
    combos: [
      {
        id: 'c_legacy',
        name: 'Combo Tradicional',
        type: 'fixed',
        items: [{ productId: 'p1', quantity: 1 }],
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
        fixedPriceStore: 45,
      },
    ],
  });

  const c = sanitized.combos[0];
  assert.equal(c.id, 'c_legacy');
  assert.equal(c.fixedPriceStore, 45);
  assert.equal(c.categoryId, undefined);
  assert.equal(c.isActive, undefined);
  assert.equal(c.photoUrl, undefined);
  assert.equal(c.photoPath, undefined);
  assert.equal(c.importMetadata, undefined);
  assert.equal(c.pricing, undefined);
});

test('17. Combo com categoryId, isActive, photoUrl, photoPath e importMetadata válidos preservados', () => {
  const sanitized = sanitizeGlobalState({
    combos: [
      {
        id: 'c_new',
        name: 'Combo Cardápio Central',
        category: 'Casal',
        categoryId: 'cat_combo_casal',
        isActive: false,
        photoUrl: 'https://cdn.exemplo.com/combos/casal.jpg',
        photoPath: 'stores/1/combos/c_new.jpg',
        importMetadata: {
          sourceType: 'pdf',
          sourceRef: 'cardapio-outubro.pdf',
          importedAt: '2026-10-12T10:30:00.000Z',
          reviewStatus: 'approved',
        },
        type: 'fixed',
        items: [{ productId: 'p1', quantity: 2 }],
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
    ],
  });

  const c = sanitized.combos[0];
  assert.equal(c.categoryId, 'cat_combo_casal');
  assert.equal(c.isActive, false);
  assert.equal(c.photoUrl, 'https://cdn.exemplo.com/combos/casal.jpg');
  assert.equal(c.photoPath, 'stores/1/combos/c_new.jpg');
  assert.deepEqual(c.importMetadata, {
    sourceType: 'pdf',
    sourceRef: 'cardapio-outubro.pdf',
    importedAt: '2026-10-12T10:30:00.000Z',
    reviewStatus: 'approved',
  });
});

test('18. Combo com pricing completo (5 canais incluindo ifoodHits) + pricingMode + packagingDeductionMode', () => {
  const sanitized = sanitizeGlobalState({
    combos: [
      {
        id: 'c_unified',
        name: 'Combo Unificado',
        type: 'boosted',
        items: [{ productId: 'p1', quantity: 1 }],
        profitMargin: 16,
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
        fixedPriceStore: 49.9,
        pricingMode: 'dynamic_global',
        packagingDeductionMode: 'exclude_item_packaging',
        pricing: {
          profitMargin: 16,
          ifood: { practicedPrice: 59.9 },
          ifoodHits: { practicedPrice: 46.9 },
          food99: { practicedPrice: 56.9 },
          keeta: { practicedPrice: 54.9 },
        },
      },
    ],
  });

  const c = sanitized.combos[0];
  assert.equal(c.pricingMode, 'dynamic_global');
  assert.equal(c.packagingDeductionMode, 'exclude_item_packaging');
  assert.equal(c.pricing?.ifood?.practicedPrice, 59.9);
  assert.equal(c.pricing?.ifoodHits?.practicedPrice, 46.9);
  assert.equal(c.pricing?.food99?.practicedPrice, 56.9);
  assert.equal(c.pricing?.keeta?.practicedPrice, 54.9);
});

test('19. Combo rejeita Base64 em foto e importMetadata inválido preservando demais campos', () => {
  const sanitized = sanitizeGlobalState({
    combos: [
      {
        id: 'c_guard',
        name: 'Combo Protegido',
        isActive: 'sim' as any,
        photoUrl: 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4',
        photoPath: 'data:image/png;base64,AAAA',
        importMetadata: {
          sourceType: 'scrape_invalido' as any,
          importedAt: '',
          reviewStatus: 'pending_review',
        },
        type: 'fixed',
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
  });

  const c = sanitized.combos[0];
  assert.equal(c.isActive, undefined);
  assert.equal(c.photoUrl, undefined);
  assert.equal(c.photoPath, undefined);
  assert.equal(c.importMetadata, undefined);
  assert.equal(c.name, 'Combo Protegido');
});

// ============================================================================
// BLOCO D — BACKUP E RESTAURAÇÃO (TESTES 20 A 24)
// ============================================================================

test('20. Backup JSON preserva integralmente novos campos Etapa 2 em produtos, sub-receitas e combos', () => {
  const stateBeforeBackup = sanitizeGlobalState({
    storeInfo: { id: 'loja_1', name: 'Hamburgueria Central' },
    ingredients: baseIngredients,
    products: [
      {
        id: 'p_backup',
        name: 'Combo-Ready Burger',
        category: 'Artesanais',
        categoryId: 'cat_burgers',
        order: 0,
        catalogMode: 'with_ficha',
        yieldQuantity: 2,
        yieldUnit: 'unidades',
        prepNotes: 'Selar o pão na chapa',
        notes: 'Campeão de vendas',
        isActive: true,
        photoUrl: 'https://cdn.exemplo.com/burger.jpg',
        photoPath: 'stores/loja_1/products/p_backup.jpg',
        importMetadata: {
          sourceType: 'manual',
          importedAt: '2026-10-05T14:00:00.000Z',
          reviewStatus: 'approved',
        },
        fixedPriceStore: 35,
        ingredients: [{ ingredientId: 'ing_carne', quantity: 320, recipeUnit: MeasureUnit.G }],
        pricing: {
          profitMargin: 24,
          ifood: { practicedPrice: 44.9 },
          ifoodHits: { practicedPrice: 36.9 },
        },
      },
    ],
    combos: [
      {
        id: 'c_backup',
        name: 'Combo Backup',
        category: 'Padrão',
        categoryId: 'cat_combo_1',
        isActive: true,
        photoUrl: 'https://cdn.exemplo.com/combo.jpg',
        photoPath: 'stores/loja_1/combos/c_backup.jpg',
        type: 'fixed',
        items: [{ productId: 'p_backup', quantity: 1 }],
        profitMargin: 17,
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
        pricing: {
          profitMargin: 17,
          ifoodHits: { practicedPrice: 49.9 },
        },
      },
    ],
  });

  // Simula handleBackup: migrateStoresData -> JSON.stringify
  const cleanStoresData = migrateStoresData({ loja_1: stateBeforeBackup });
  const backupJson = JSON.stringify({
    version: '3.0',
    date: '2026-10-15T00:00:00.000Z',
    stores: [{ id: 'loja_1', name: 'Hamburgueria Central' }],
    storesData: cleanStoresData,
  });

  const parsedBackup = JSON.parse(backupJson);
  const prodJson = parsedBackup.storesData.loja_1.products[0];
  const comboJson = parsedBackup.storesData.loja_1.combos[0];

  assert.equal(prodJson.catalogMode, 'with_ficha');
  assert.equal(prodJson.yieldQuantity, 2);
  assert.equal(prodJson.yieldUnit, 'unidades');
  assert.equal(prodJson.prepNotes, 'Selar o pão na chapa');
  assert.equal(prodJson.notes, 'Campeão de vendas');
  assert.equal(prodJson.isActive, true);
  assert.equal(prodJson.photoUrl, 'https://cdn.exemplo.com/burger.jpg');
  assert.equal(prodJson.photoPath, 'stores/loja_1/products/p_backup.jpg');
  assert.equal(prodJson.categoryId, 'cat_burgers');
  assert.equal(prodJson.ingredients[0].recipeUnit, 'G');
  assert.equal(prodJson.pricing.ifoodHits.practicedPrice, 36.9);
  assert.equal(comboJson.categoryId, 'cat_combo_1');
  assert.equal(comboJson.pricing.ifoodHits.practicedPrice, 49.9);
});

test('21. Restauração de backup legado (sem campos novos) funciona sem erros e preserva dados originais', () => {
  const legacyBackup = {
    version: '2.0',
    stores: [{ id: 's_old', name: 'Burger Raiz' }],
    storesData: {
      s_old: {
        storeInfo: { id: 's_old', name: 'Burger Raiz' },
        ingredients: [{ id: 'i1', name: 'Pão', unit: 'UN', price: 10, packageQuantity: 10, lossPercent: 0 }],
        products: [
          {
            id: 'p_old',
            name: 'Burger Raiz',
            category: 'Lanches',
            order: 0,
            fixedPriceStore: 22,
            ingredients: [{ ingredientId: 'i1', quantity: 1 }],
          },
        ],
        combos: [],
      },
    },
  };

  const restored = migrateStoresData(JSON.parse(JSON.stringify(legacyBackup)).storesData);
  const p = restored.s_old.products[0];

  assert.equal(p.name, 'Burger Raiz');
  assert.equal(p.fixedPriceStore, 22);
  assert.equal(p.catalogMode, undefined);
  assert.equal(p.isActive, undefined);
  assert.equal(p.ingredients[0].recipeUnit, undefined);
});

test('22. Restauração de backup completo restaura todos os campos Etapa 2 sem perdas', () => {
  const backupPayload = {
    storesData: {
      loja_full: {
        storeInfo: { id: 'loja_full', name: 'Loja Full' },
        ingredients: baseIngredients,
        products: [
          {
            id: 'p_rev',
            name: 'Água sem Gás',
            category: 'Bebidas',
            categoryId: 'cat_bebidas',
            order: 0,
            catalogMode: 'simple_resale',
            directUnitCost: 1.2,
            isActive: true,
            notes: 'Gelada',
            photoUrl: 'https://cdn.exemplo.com/agua.png',
            photoPath: 'stores/loja_full/products/p_rev.png',
            importMetadata: {
              sourceType: 'image',
              sourceRef: 'foto-cardapio.png',
              importedAt: '2026-10-10T09:00:00.000Z',
              reviewStatus: 'pending_review',
            },
            fixedPriceStore: 5,
            ingredients: [],
            pricing: {
              profitMargin: 30,
              ifood: { practicedPrice: 7.5 },
              ifoodHits: { practicedPrice: 6.5 },
              food99: { practicedPrice: 7.0 },
              keeta: { practicedPrice: 7.0 },
            },
          },
        ],
      },
    },
  };

  const restored = migrateStoresData(JSON.parse(JSON.stringify(backupPayload)).storesData);
  const p = restored.loja_full.products[0];

  assert.equal(p.catalogMode, 'simple_resale');
  assert.equal(p.directUnitCost, 1.2);
  assert.equal(p.isActive, true);
  assert.equal(p.notes, 'Gelada');
  assert.equal(p.categoryId, 'cat_bebidas');
  assert.equal(p.photoUrl, 'https://cdn.exemplo.com/agua.png');
  assert.equal(p.photoPath, 'stores/loja_full/products/p_rev.png');
  assert.equal(p.importMetadata?.sourceType, 'image');
  assert.equal(p.importMetadata?.reviewStatus, 'pending_review');
  assert.equal(p.pricing?.ifood?.practicedPrice, 7.5);
  assert.equal(p.pricing?.ifoodHits?.practicedPrice, 6.5);
});

test('23. Restauração de backup multi-lojas preserva isolamento entre lojas', () => {
  const backup = {
    storesData: {
      matriz: {
        storeInfo: { id: 'matriz', name: 'Matriz' },
        menuCategories: [{ id: 'cat_m', name: 'Premium Matriz', order: 0 }],
        products: [
          {
            id: 'pm1',
            name: 'Burger Matriz',
            category: 'Premium Matriz',
            categoryId: 'cat_m',
            catalogMode: 'simple_resale',
            directUnitCost: 9.5,
            order: 0,
            ingredients: [],
          },
        ],
      },
      filial: {
        storeInfo: { id: 'filial', name: 'Filial' },
        menuCategories: [{ id: 'cat_f', name: 'Econômico Filial', order: 0 }],
        products: [
          {
            id: 'pf1',
            name: 'Burger Filial',
            category: 'Econômico Filial',
            categoryId: 'cat_f',
            catalogMode: 'with_ficha',
            yieldQuantity: 4,
            yieldUnit: 'unidades',
            order: 0,
            ingredients: [{ ingredientId: 'ing_carne', quantity: 500, recipeUnit: MeasureUnit.G }],
          },
        ],
      },
    },
  };

  const restored = migrateStoresData(JSON.parse(JSON.stringify(backup)).storesData);
  assert.equal(restored.matriz.products[0].directUnitCost, 9.5);
  assert.equal(restored.matriz.products[0].yieldQuantity, undefined);
  assert.equal(restored.filial.products[0].yieldQuantity, 4);
  assert.equal(restored.filial.products[0].directUnitCost, undefined);
  assert.equal(restored.filial.products[0].ingredients[0].recipeUnit, MeasureUnit.G);
});

test('24. Restauração de combos com marcação "Dados Importados" preserva campos novos da Etapa 2', () => {
  const rawBackupStores = {
    s1: {
      combos: [
        {
          id: 'c_imp',
          name: 'Combo Importado',
          category: 'Promoções',
          categoryId: 'cat_promo',
          isActive: false,
          photoUrl: 'https://cdn.exemplo.com/c_imp.webp',
          photoPath: 'stores/s1/combos/c_imp.webp',
          importMetadata: {
            sourceType: 'link',
            importedAt: '2026-10-14T11:00:00.000Z',
            reviewStatus: 'pending_review',
          },
          type: 'fixed',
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
          pricing: {
            profitMargin: 15,
            ifoodHits: { practicedPrice: 39.9 },
          },
        },
      ],
    },
  };

  const migrated = migrateStoresData(rawBackupStores);
  // Espelha exatamente App.tsx linhas 804-809
  migrated.s1.combos = migrated.s1.combos.map((combo) => ({
    ...combo,
    category: 'Dados Importados',
  }));

  const restoredCombo = migrated.s1.combos[0];
  assert.equal(restoredCombo.category, 'Dados Importados');
  assert.equal(restoredCombo.categoryId, 'cat_promo');
  assert.equal(restoredCombo.isActive, false);
  assert.equal(restoredCombo.photoUrl, 'https://cdn.exemplo.com/c_imp.webp');
  assert.equal(restoredCombo.photoPath, 'stores/s1/combos/c_imp.webp');
  assert.equal(restoredCombo.importMetadata?.sourceType, 'link');
  assert.equal(restoredCombo.pricing?.ifoodHits?.practicedPrice, 39.9);
});

// ============================================================================
// BLOCO E — SERIALIZAÇÃO, CACHE, ISOLAMENTO E REPLICAÇÃO (TESTES 25 A 28)
// ============================================================================

test('25. Payload limpo para Firestore (sem undefined) e cache JSON preservam campos novos sem falhas', () => {
  const sanitized = sanitizeGlobalState({
    storeInfo: { id: 'store_fs', name: 'Loja Firestore' },
    ingredients: baseIngredients,
    products: [
      {
        id: 'p_fs',
        name: 'Produto Firestore',
        category: 'Artesanais',
        categoryId: 'cat_burgers',
        catalogMode: 'with_ficha',
        yieldQuantity: 2,
        yieldUnit: 'lanches',
        prepNotes: 'Grelhar 4 min',
        notes: 'Sem picles',
        isActive: true,
        photoUrl: 'https://cdn.exemplo.com/fs.jpg',
        photoPath: 'stores/store_fs/products/p_fs.jpg',
        importMetadata: {
          sourceType: 'manual',
          importedAt: '2026-10-15T10:00:00.000Z',
          reviewStatus: 'approved',
        },
        order: 0,
        fixedPriceStore: 32,
        ingredients: [{ ingredientId: 'ing_carne', quantity: 200, recipeUnit: MeasureUnit.G }],
        pricing: {
          profitMargin: 20,
          ifoodHits: { practicedPrice: 35.9 },
        },
      },
    ],
  });

  const firestorePayload = stripUndefinedForFirestore({
    ...sanitized,
    userId: 'uid_abc',
    updatedAt: '2026-10-15T10:05:00.000Z',
  });

  assertNoUndefinedValues(firestorePayload);
  // Recarrega do documento simulado do Firestore via sanitizeGlobalState (App.tsx:582)
  const reloaded = sanitizeGlobalState(firestorePayload);
  assert.deepEqual(reloaded.products[0], sanitized.products[0]);
});

test('26. Isolamento multiempresa: migrateStoresData impede contaminação entre lojas distintas', () => {
  const stores = migrateStoresData({
    loja_a: {
      storeInfo: { id: 'loja_a', name: 'Loja A' },
      products: [
        {
          id: 'p_shared_id',
          name: 'Produto A',
          category: 'Artesanais',
          catalogMode: 'simple_resale',
          directUnitCost: 6.5,
          isActive: true,
          order: 0,
          ingredients: [],
          pricing: { ifoodHits: { practicedPrice: 19.9 } },
        },
      ],
    },
    loja_b: {
      storeInfo: { id: 'loja_b', name: 'Loja B' },
      products: [
        {
          id: 'p_shared_id',
          name: 'Produto B',
          category: 'Artesanais',
          catalogMode: 'with_ficha',
          isActive: false,
          order: 0,
          ingredients: [{ ingredientId: 'ing_carne', quantity: 180, recipeUnit: MeasureUnit.G }],
          pricing: { ifood: { practicedPrice: 41.9 } },
        },
      ],
    },
  });

  assert.equal(stores.loja_a.products[0].name, 'Produto A');
  assert.equal(stores.loja_a.products[0].directUnitCost, 6.5);
  assert.equal(stores.loja_a.products[0].pricing?.ifoodHits?.practicedPrice, 19.9);
  assert.equal(stores.loja_a.products[0].pricing?.ifood, undefined);

  assert.equal(stores.loja_b.products[0].name, 'Produto B');
  assert.equal(stores.loja_b.products[0].catalogMode, 'with_ficha');
  assert.equal(stores.loja_b.products[0].isActive, false);
  assert.equal(stores.loja_b.products[0].pricing?.ifood?.practicedPrice, 41.9);
  assert.equal(stores.loja_b.products[0].pricing?.ifoodHits, undefined);
});

test('27. Replicação seletiva entre lojas preserva campos novos de produtos/combos e não viola regras de escopo', () => {
  const source = sanitizeGlobalState({
    storeInfo: { id: 'src', name: 'Matriz' },
    expenses: [{ id: 'exp_src', month: '2026-10', description: 'Aluguel Matriz', value: 5000, category: 'Fixo' }],
    products: [
      {
        id: 'p_rep',
        name: 'Burger Replicado',
        category: 'Artesanais',
        categoryId: 'cat_burgers',
        catalogMode: 'with_ficha',
        yieldQuantity: 2,
        yieldUnit: 'unidades',
        prepNotes: 'Grelha quente',
        notes: 'Padrão rede',
        isActive: true,
        photoUrl: 'https://cdn.exemplo.com/rep.jpg',
        photoPath: 'stores/src/products/p_rep.jpg',
        order: 0,
        ingredients: [{ ingredientId: 'ing_carne', quantity: 200, recipeUnit: MeasureUnit.G }],
        pricing: { ifoodHits: { practicedPrice: 38.9 } },
      },
    ],
  });

  const target = sanitizeGlobalState({
    storeInfo: { id: 'dst', name: 'Filial Norte' },
    expenses: [{ id: 'exp_dst', month: '2026-10', description: 'Aluguel Filial', value: 2500, category: 'Fixo' }],
    products: [],
  });

  // Simula exatamente handleReplicate(src, dst, 'products') de App.tsx:931
  const replicatedTargetRaw: GlobalState = {
    ...target,
    products: [...source.products],
  };

  const replicatedPersisted = sanitizeGlobalState(
    JSON.parse(JSON.stringify(stripUndefinedForFirestore(replicatedTargetRaw)))
  );

  assert.equal(replicatedPersisted.storeInfo.id, 'dst');
  assert.equal(replicatedPersisted.storeInfo.name, 'Filial Norte');
  // Despesas da loja destino permanecem preservadas (regra de replicação seletiva mantida)
  assert.equal(replicatedPersisted.expenses[0].description, 'Aluguel Filial');
  assert.equal(replicatedPersisted.expenses[0].value, 2500);
  // Campos novos do produto replicado permanecem intactos
  assert.equal(replicatedPersisted.products[0].catalogMode, 'with_ficha');
  assert.equal(replicatedPersisted.products[0].yieldQuantity, 2);
  assert.equal(replicatedPersisted.products[0].ingredients[0].recipeUnit, MeasureUnit.G);
  assert.equal(replicatedPersisted.products[0].pricing?.ifoodHits?.practicedPrice, 38.9);
});

test('28. Compatibilidade com catalogAdapter: resolução de catálogo e CMV idêntica antes e depois do round-trip', () => {
  const initialState = sanitizeGlobalState({
    ingredients: baseIngredients,
    menuCategories: [{ id: 'cat_burgers', name: 'Artesanais', order: 0 }],
    products: [
      {
        id: 'p_adapter_ficha',
        name: 'Burger Teste Adapter',
        category: 'Artesanais',
        categoryId: 'cat_burgers',
        catalogMode: 'with_ficha',
        yieldQuantity: 2,
        yieldUnit: 'unidades',
        isActive: true,
        order: 0,
        fixedPriceStore: 34,
        ingredients: [
          { ingredientId: 'ing_carne', quantity: 400, recipeUnit: MeasureUnit.G },
          { ingredientId: 'ing_molho', quantity: 100, recipeUnit: MeasureUnit.ML },
        ],
        pricing: {
          profitMargin: 25,
          ifood: { practicedPrice: 44 },
          ifoodHits: { practicedPrice: 36 },
        },
      },
      {
        id: 'p_adapter_resale',
        name: 'Suco Lata',
        category: 'Bebidas',
        catalogMode: 'simple_resale',
        directUnitCost: 4.1,
        isActive: true,
        order: 1,
        fixedPriceStore: 10,
        ingredients: [],
      },
    ],
  });

  const afterRoundTrip = roundTripSanitizeState(initialState);

  for (const idx of [0, 1]) {
    const beforeCanonical = resolveCatalogProduct({
      product: initialState.products[idx],
      ingredients: initialState.ingredients,
      menuCategories: initialState.menuCategories,
    });
    const afterCanonical = resolveCatalogProduct({
      product: afterRoundTrip.products[idx],
      ingredients: afterRoundTrip.ingredients,
      menuCategories: afterRoundTrip.menuCategories,
    });

    assert.equal(afterCanonical.cost.unitCmv, beforeCanonical.cost.unitCmv);
    assert.equal(afterCanonical.cost.compositionMode, beforeCanonical.cost.compositionMode);
    assert.equal(afterCanonical.practicedPrices.ifoodHits.practicedPrice, beforeCanonical.practicedPrices.ifoodHits.practicedPrice);
    assert.equal(afterCanonical.isActive, beforeCanonical.isActive);
    assert.equal(afterCanonical.integrity.status, beforeCanonical.integrity.status);
    assert.equal(afterCanonical.integrity.hasValidCost, beforeCanonical.integrity.hasValidCost);
    assert.deepEqual(afterCanonical.integrity.pendingFields, beforeCanonical.integrity.pendingFields);

    const beforeCost = resolveProductCost(initialState.products[idx], initialState.ingredients);
    const afterCost = resolveProductCost(afterRoundTrip.products[idx], afterRoundTrip.ingredients);
    assert.equal(afterCost.unitCmv, beforeCost.unitCmv);
  }
});

// ============================================================================
// BLOCO F — ROUND-TRIP COMPLETO OBRIGATÓRIO (SEÇÃO 14)
// ============================================================================

test('29. Round-trip completo (Original -> Sanitize -> JSON -> Sanitize) para os 6 perfis canônicos', () => {
  const originalPayload = {
    storeInfo: { id: 'rt_1', name: 'RoundTrip Burger' },
    ingredients: baseIngredients,
    products: [
      // 1. Produto legado
      {
        id: 'rt_legacy',
        name: 'Legado Simples',
        category: 'Lanches',
        order: 0,
        fixedPriceStore: 24,
        ingredients: [{ ingredientId: 'ing_carne', quantity: 0.15 }],
      },
      // 2. Produto com ficha técnica e recipeUnit
      {
        id: 'rt_ficha',
        name: 'Artesanal Ficha',
        category: 'Artesanais',
        categoryId: 'cat_burgers',
        order: 1,
        catalogMode: 'with_ficha',
        isActive: true,
        ingredients: [
          { ingredientId: 'ing_carne', quantity: 180, recipeUnit: MeasureUnit.G },
          { ingredientId: 'ing_queijo', quantity: 40, recipeUnit: MeasureUnit.G },
        ],
      },
      // 3. Produto de revenda
      {
        id: 'rt_resale',
        name: 'Refrigerante 2L',
        category: 'Bebidas',
        order: 2,
        catalogMode: 'simple_resale',
        directUnitCost: 7.25,
        isActive: true,
        ingredients: [],
      },
      // 4. Produto com rendimento
      {
        id: 'rt_yield',
        name: 'Molho da Casa Lote',
        category: 'Porções',
        order: 3,
        catalogMode: 'with_ficha',
        yieldQuantity: 12,
        yieldUnit: 'potes',
        prepNotes: 'Bater por 2 minutos e refrigerar.',
        notes: 'Validade 5 dias',
        ingredients: [{ ingredientId: 'ing_queijo', quantity: 600, recipeUnit: MeasureUnit.G }],
      },
      // 5. Produto com iFood Hits + foto + importMetadata
      {
        id: 'rt_hits',
        name: 'Smash Hits Completo',
        category: 'Artesanais',
        order: 4,
        catalogMode: 'with_ficha',
        isActive: false,
        photoUrl: 'https://cdn.exemplo.com/smash-hits.webp',
        photoPath: 'stores/rt_1/products/rt_hits.webp',
        importMetadata: {
          sourceType: 'pdf',
          sourceRef: 'menu.pdf',
          importedAt: '2026-10-16T08:00:00.000Z',
          reviewStatus: 'approved',
        },
        fixedPriceStore: 29.9,
        ingredients: [{ ingredientId: 'ing_carne', quantity: 120, recipeUnit: MeasureUnit.G }],
        pricing: {
          profitMargin: 22,
          ifood: { practicedPrice: 37.9 },
          ifoodHits: { practicedPrice: 28.9 },
          food99: { practicedPrice: 35.9 },
          keeta: { practicedPrice: 34.9 },
        },
      },
    ],
    combos: [
      // 6. Combo com campos da Etapa 2
      {
        id: 'rt_combo',
        name: 'Combo Casal Round-Trip',
        category: 'Casal',
        categoryId: 'cat_combo_casal',
        isActive: true,
        photoUrl: 'https://cdn.exemplo.com/combo-casal.webp',
        photoPath: 'stores/rt_1/combos/rt_combo.webp',
        importMetadata: {
          sourceType: 'link',
          sourceRef: 'https://loja.exemplo.com/combo',
          importedAt: '2026-10-16T08:15:00.000Z',
          reviewStatus: 'pending_review',
        },
        type: 'fixed',
        items: [
          { productId: 'rt_ficha', quantity: 2 },
          { productId: 'rt_resale', quantity: 1 },
        ],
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
        fixedPriceStore: 69.9,
        pricing: {
          profitMargin: 18,
          ifood: { practicedPrice: 82.9 },
          ifoodHits: { practicedPrice: 67.9 },
          food99: { practicedPrice: 78.9 },
          keeta: { practicedPrice: 76.9 },
        },
      } as Combo,
    ],
  };

  const firstSanitized = sanitizeGlobalState(originalPayload);
  const afterRoundTrip = roundTripSanitizeState(originalPayload);

  // Idempotência absoluta entre primeira sanitização e pós JSON.stringify/JSON.parse + re-sanitização
  assert.deepEqual(afterRoundTrip.ingredients, firstSanitized.ingredients);
  assert.deepEqual(afterRoundTrip.products, firstSanitized.products);
  assert.deepEqual(afterRoundTrip.combos, firstSanitized.combos);
});
