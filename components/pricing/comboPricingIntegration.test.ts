import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import {
  CfiConfig,
  Combo,
  Ingredient,
  IngredientCategory,
  MeasureUnit,
  PlatformConfig,
  Product,
} from '../../types';
import { migrateStoresData, sanitizeGlobalState } from '../../utils/stateSanitizer';
import {
  calculateStorePrice,
  computeProductPricingSnapshot,
} from './pricingCalc';
import {
  applyPromoSelection,
  computeChannelSimulation,
  createDefaultSimOptions,
  solvePriceForTargetProfitPercent,
  solvePriceForTargetProfitReais,
} from './pricingSimulation';
import {
  applyDesiredMarginEdit,
  applyProfitReaisEdit,
  applySellingPriceEdit,
  buildBidirectionalMarginSnapshot,
} from './bidirectionalMarginCalc';
import { BidirectionalMarginSlider } from './BidirectionalMarginSlider';
import { ComboSimulatorWorkspace } from './ComboSimulatorModal';
import { CHANNEL_THEMES } from './channelTheme';
import {
  applyExplicitComboChannelPracticedPrice,
  applyExplicitComboMargin,
  buildComboBoostedOfferMetrics,
  buildComboSimulationContext,
  computeComboChannelSimulation,
  createDefaultComboSimOptions,
  migrateComboToUnifiedPricing,
} from './comboPricingAdapter';

const baseCfiConfig: CfiConfig = {
  debitTax: 1.5,
  creditTax: 3.5,
  voucherTax: 0,
  tax: 6,
  royalties: 0,
  marketing: 0,
  profitMargin: 20,
};

const totalCfiPercent = 30;

const basePlatformConfig: PlatformConfig = {
  ifood: {
    fee: 12,
    onlinePayment: 3.2,
    anticipation: 1.9,
    delivery: 6,
    ciValue: 5,
  },
  food99: {
    fee: 8.9,
    platformDeliveryFee: 10.9,
    onlinePayment: 3.2,
    anticipation: 0,
    delivery: 5,
    feeBaseMode: 'after_store_promo',
    defaultLogisticsSelection: 'band',
    defaultDistanceBandId: 'band-1',
    distanceBands: [{ id: 'band-1', label: 'Até 3km', cost: 4.5 }],
    defaultSurcharge: 0,
    defaultFreeDeliveryActive: false,
    defaultFreeDeliveryStoreCost: 0,
    defaultCustomerFreight: 5,
  },
  keeta: {
    fee: 9.9,
    platformDeliveryFee: 12.9,
    onlinePayment: 3.2,
    anticipation: 0,
    delivery: 4.5,
    feeBaseMode: 'after_store_promo',
    defaultLogisticsSelection: 'band',
    defaultDistanceBandId: 'keeta-b1',
    distanceBands: [
      {
        id: 'keeta-b1',
        label: 'Até 3km',
        minKm: 0,
        maxKm: 3,
        logisticsCost: 4,
        customerFreight: 6,
        deliveryDiscount: 0,
      },
    ],
    defaultFreightMode: 'charged_full',
    defaultCustomerFreight: 6,
    defaultDeliveryDiscount: 0,
    defaultFreeDeliveryStoreCost: 0,
  },
};

const ingredientCategories: IngredientCategory[] = [
  { id: 'cat-food', name: 'Proteínas e Pães' },
  { id: 'cat-pack', name: 'Embalagens' },
];

const ingredients: Ingredient[] = [
  {
    id: 'ing-carne',
    name: 'Blend Bovino 150g',
    categoryId: 'cat-food',
    unit: MeasureUnit.UN,
    price: 8,
    packageQuantity: 1,
    lossPercent: 0,
  },
  {
    id: 'ing-pao',
    name: 'Pão Brioche',
    categoryId: 'cat-food',
    unit: MeasureUnit.UN,
    price: 2,
    packageQuantity: 1,
    lossPercent: 0,
  },
  {
    id: 'ing-kraft',
    name: 'Saco Kraft Individual',
    categoryId: 'cat-pack',
    unit: MeasureUnit.UN,
    price: 1.5,
    packageQuantity: 1,
    lossPercent: 0,
  },
  {
    id: 'ing-batata',
    name: 'Batata Frita 150g',
    categoryId: 'cat-food',
    unit: MeasureUnit.UN,
    price: 3,
    packageQuantity: 1,
    lossPercent: 0,
  },
  {
    id: 'ing-caixinha-frita',
    name: 'Caixinha Fritas',
    categoryId: 'cat-pack',
    unit: MeasureUnit.UN,
    price: 0.5,
    packageQuantity: 1,
    lossPercent: 0,
  },
  {
    id: 'ing-refri',
    name: 'Refrigerante Lata',
    categoryId: 'cat-food',
    unit: MeasureUnit.UN,
    price: 2.5,
    packageQuantity: 1,
    lossPercent: 0,
  },
];

const getIngredientRealCost = (ing: Ingredient): number => ing.price;

const sampleProducts: Product[] = [
  {
    id: 'p-burger-classic',
    name: 'Burger Clássico',
    category: 'Burgers',
    ingredients: [
      { ingredientId: 'ing-carne', quantity: 1 },
      { ingredientId: 'ing-pao', quantity: 1 },
      { ingredientId: 'ing-kraft', quantity: 1 },
    ],
    fixedPriceStore: 28,
    order: 1,
    pricing: { profitMargin: 20 },
  },
  {
    id: 'p-burger-duplo',
    name: 'Burger Duplo',
    category: 'Burgers',
    ingredients: [
      { ingredientId: 'ing-carne', quantity: 2 },
      { ingredientId: 'ing-pao', quantity: 1 },
      { ingredientId: 'ing-kraft', quantity: 1 },
    ],
    fixedPriceStore: 38,
    order: 2,
    pricing: { profitMargin: 20 },
  },
  {
    id: 'p-fritas-anchor',
    name: 'Fritas Crocantes',
    category: 'Acompanhamentos',
    ingredients: [
      { ingredientId: 'ing-batata', quantity: 1 },
      { ingredientId: 'ing-caixinha-frita', quantity: 1 },
    ],
    fixedPriceStore: 16,
    isAnchor: true,
    order: 3,
    pricing: { profitMargin: 35 },
  },
  {
    id: 'p-refri-nopack',
    name: 'Refri Lata (sem emb. na ficha)',
    category: 'Bebidas',
    ingredients: [{ ingredientId: 'ing-refri', quantity: 1 }],
    fixedPriceStore: 9,
    isAnchor: true,
    order: 4,
    pricing: { profitMargin: 40 },
  },
];

const getProductCMV = (prod: Product): number =>
  (prod.ingredients || []).reduce((acc, item) => {
    const ing = ingredients.find((i) => i.id === item.ingredientId);
    return acc + (ing ? ing.price * item.quantity : 0);
  }, 0);

function makeUnifiedCombo(overrides: Partial<Combo> = {}): Combo {
  return {
    id: 'combo-1',
    name: 'Combo Clássico',
    category: 'Combos',
    type: 'fixed',
    items: [
      { productId: 'p-burger-classic', quantity: 1 },
      { productId: 'p-fritas-anchor', quantity: 1 },
    ],
    profitMargin: 20,
    ifoodFee: 17.1,
    food99Fee: 12.1,
    keetaFee: 13.1,
    ifoodDelivery: 6,
    food99Delivery: 5,
    keetaDelivery: 4.5,
    ifoodCoupon: 0,
    food99Coupon: 0,
    keetaCoupon: 0,
    ciValue: 5,
    customPackagingCost: 2,
    fixedPriceStore: 42,
    packagingDeductionMode: 'keep_all',
    pricingMode: 'dynamic_global',
    pricing: {
      profitMargin: 20,
    },
    ...overrides,
  };
}

function makeLegacyCombo(overrides: Partial<Combo> = {}): Combo {
  return {
    id: 'combo-legacy-1',
    name: 'Combo Legado Histórico',
    category: 'Padrão',
    type: 'fixed',
    items: [
      { productId: 'p-burger-classic', quantity: 1 },
      { productId: 'p-fritas-anchor', quantity: 1 },
    ],
    profitMargin: 18,
    ifoodFee: 15,
    food99Fee: 10,
    keetaFee: 11,
    ifoodDelivery: 4,
    food99Delivery: 3,
    keetaDelivery: 2,
    ifoodCoupon: 2,
    food99Coupon: 1,
    keetaCoupon: 0,
    ciValue: 5,
    customPackagingCost: 2,
    fixedPriceStore: 39.9,
    ...overrides,
  };
}

test('1 e 2. Combo nos canais Venda Direta e iFood Convencional delegando ao motor oficial', () => {
  const combo = makeUnifiedCombo();
  const context = buildComboSimulationContext({
    combo,
    products: sampleProducts,
    getProductCMV,
    totalCfiPercent,
    platformConfig: basePlatformConfig,
    ingredients,
    ingredientCategories,
    getIngredientRealCost,
  });

  // Burger (11.50) + Fritas (3.50) + Caixa combo (2.00) = 17.00
  assert.equal(context.appliedCmv, 17);

  // Cenário 1: Venda Direta (sem entrega/balcão)
  const lojaOpts = createDefaultComboSimOptions('loja', context, basePlatformConfig);
  const lojaSim = computeComboChannelSimulation({
    channel: 'loja',
    context,
    cfiConfig: baseCfiConfig,
    options: lojaOpts,
    platformConfig: basePlatformConfig,
  });
  const expectedStoreSuggested = Number(
    calculateStorePrice(17, totalCfiPercent, 20).toFixed(2)
  );
  assert.equal(Number(lojaSim.officialChannelPrice.toFixed(2)), expectedStoreSuggested);
  assert.ok(Math.abs(lojaSim.profitPctOnPrice - 20) < 0.05);

  // Cenário 2: iFood Convencional
  const ifoodOpts = createDefaultComboSimOptions('ifood', context, basePlatformConfig);
  const ifoodSim = computeComboChannelSimulation({
    channel: 'ifood',
    context,
    cfiConfig: baseCfiConfig,
    options: ifoodOpts,
    platformConfig: basePlatformConfig,
  });
  assert.equal(ifoodSim.channel, 'ifood');
  assert.equal(ifoodSim.promoType, 'none');
  assert.ok(Math.abs(ifoodSim.totalMarketplaceFeesPct - 17.1) < 0.001);
  // Marketplace deriva da venda direta mestra: mesmo lucro do praticado direto
  // (fixedPriceStore 42), não do sugerido direto da simulação da loja.
  assert.ok(Math.abs(ifoodSim.profitReais - context.snapshot.practicedProfitReais) < 0.25);
});

test('3. Combo no iFood Hits respeita faixas descontínuas sem suavização', () => {
  const combo = makeUnifiedCombo();
  const context = buildComboSimulationContext({
    combo,
    products: sampleProducts,
    getProductCMV,
    totalCfiPercent,
    platformConfig: basePlatformConfig,
  });

  const baseIfoodOpts = createDefaultComboSimOptions('ifood', context, basePlatformConfig);
  const hitsOpts = applyPromoSelection(baseIfoodOpts, 'ifood_hits');
  const hitsSim = computeComboChannelSimulation({
    channel: 'ifood',
    context,
    cfiConfig: baseCfiConfig,
    options: hitsOpts,
    platformConfig: basePlatformConfig,
  });

  assert.equal(hitsSim.promoType, 'ifood_hits');
  assert.ok(hitsSim.hits);
  // Preço de cadastro na faixa Hits >= 31.90 deve aplicar cupom automático real sem interpolação
  assert.ok(hitsSim.hits.automaticDiscount >= 6);
  assert.equal(
    Number((hitsSim.hits.registrationPrice - hitsSim.hits.automaticDiscount).toFixed(2)),
    Number(hitsSim.productChargedToCustomer.toFixed(2))
  );

  // Degrau descontínuo entre R$ 39,99 (cupom R$ 8,00) e R$ 40,00 (cupom R$ 10,00)
  const belowThreshold = computeComboChannelSimulation({
    channel: 'ifood',
    context,
    cfiConfig: baseCfiConfig,
    options: { ...hitsOpts, simulatedProductPrice: 39.99 },
    platformConfig: basePlatformConfig,
  });
  const atThreshold = computeComboChannelSimulation({
    channel: 'ifood',
    context,
    cfiConfig: baseCfiConfig,
    options: { ...hitsOpts, simulatedProductPrice: 40 },
    platformConfig: basePlatformConfig,
  });
  assert.notEqual(
    belowThreshold.hits?.automaticDiscount,
    atThreshold.hits?.automaticDiscount
  );
});

test('4. Combo na 99Food isola acréscimo de 5% e suporta ambas as bases de margem', () => {
  const combo = makeUnifiedCombo();
  const context = buildComboSimulationContext({
    combo,
    products: sampleProducts,
    getProductCMV,
    totalCfiPercent,
    platformConfig: basePlatformConfig,
  });

  const f99BaseOpts = createDefaultComboSimOptions('food99', context, basePlatformConfig);
  const f99WithCampaign = computeComboChannelSimulation({
    channel: 'food99',
    context,
    cfiConfig: baseCfiConfig,
    options: {
      ...f99BaseOpts,
      food99Campaign: 'off_30',
      food99Surcharge: 5,
      simulatedProductPrice: 100,
    },
    platformConfig: basePlatformConfig,
  });

  assert.equal(f99WithCampaign.channel, 'food99');
  assert.ok(f99WithCampaign.food99);
  // Campanha 30% OFF sobre R$ 100,00 -> cliente paga R$ 70,00 pelo produto; 5% sobre R$ 70,00 = R$ 3,50
  assert.equal(f99WithCampaign.food99.customerSurcharge5Pct, 3.5);
  // Acréscimo de 5% é pago pelo cliente, mas NÃO entra na receita da loja nem no repasse líquido
  assert.equal(
    Number(
      (
        f99WithCampaign.productChargedToCustomer +
        f99WithCampaign.food99.customerSurcharge5Pct +
        f99WithCampaign.freightChargedToCustomer
      ).toFixed(2)
    ),
    Number(f99WithCampaign.customerPaysTotal.toFixed(2))
  );
  assert.ok(
    f99WithCampaign.netTransferToStore < f99WithCampaign.productChargedToCustomer
  );

  // Base 1: % sobre preço de cardápio
  const solvedOnPrice = solvePriceForTargetProfitPercent(
    {
      ...f99WithCampaign,
      food99: { ...f99WithCampaign.food99, profitPctBasis: 'on_price' },
    },
    18
  );
  // Base 2: % sobre repasse líquido
  const solvedOnNet = solvePriceForTargetProfitPercent(
    {
      ...f99WithCampaign,
      food99: { ...f99WithCampaign.food99, profitPctBasis: 'on_net_transfer' },
    },
    18
  );
  assert.ok(solvedOnPrice !== null && solvedOnNet !== null);
  assert.notEqual(solvedOnPrice, solvedOnNet);

  const snapOnNet = buildBidirectionalMarginSnapshot({
    simulation: f99WithCampaign,
    desiredMarginPct: 18,
    activeSource: 'margin',
    marginBasis: 'net_transfer',
  });
  assert.equal(snapOnNet.marginBasis, 'net_transfer');
  assert.ok(snapOnNet.marginBasisLabel.includes('99Food'));
  assert.equal(
    Number(snapOnNet.obtainedMarginPct.toFixed(2)),
    Number(f99WithCampaign.food99.profitPctOnNetTransfer.toFixed(2))
  );
});

test('5 e 17. Combo na Keeta sinaliza parâmetros contratuais desconhecidos e respeita bases de margem', () => {
  const unknownKeetaConfig: PlatformConfig = {
    ...basePlatformConfig,
    keeta: {
      ...basePlatformConfig.keeta,
      fee: undefined as unknown as number,
      platformDeliveryFee: undefined,
      onlinePayment: undefined as unknown as number,
      anticipation: undefined as unknown as number,
      defaultLogisticsSelection: 'band',
      defaultDistanceBandId: 'empty-band',
      distanceBands: [
        {
          id: 'empty-band',
          label: 'Faixa sem valor',
          minKm: 0,
          maxKm: 3,
          logisticsCost: null,
          customerFreight: null,
          deliveryDiscount: null,
        },
      ],
    },
  };

  const combo = makeUnifiedCombo();
  const context = buildComboSimulationContext({
    combo,
    products: sampleProducts,
    getProductCMV,
    totalCfiPercent,
    platformConfig: unknownKeetaConfig,
  });

  const keetaOpts = createDefaultComboSimOptions('keeta', context, unknownKeetaConfig);
  const keetaSim = computeComboChannelSimulation({
    channel: 'keeta',
    context,
    cfiConfig: baseCfiConfig,
    options: { ...keetaOpts, deliveryMode: 'platform', simulatedProductPrice: 80 },
    platformConfig: unknownKeetaConfig,
  });

  assert.equal(keetaSim.channel, 'keeta');
  assert.ok(keetaSim.keeta);
  assert.equal(keetaSim.keeta.isEstimateOnly, true);
  assert.ok(keetaSim.keeta.missingContractualData.length >= 3);

  // Agora com contrato completo, verifica alternância de base de margem
  const knownContext = buildComboSimulationContext({
    combo,
    products: sampleProducts,
    getProductCMV,
    totalCfiPercent,
    platformConfig: basePlatformConfig,
  });
  const knownKeetaOpts = createDefaultComboSimOptions(
    'keeta',
    knownContext,
    basePlatformConfig
  );
  const knownKeetaSim = computeComboChannelSimulation({
    channel: 'keeta',
    context: knownContext,
    cfiConfig: baseCfiConfig,
    options: { ...knownKeetaOpts, keetaProfitPctBasis: 'on_net_transfer' },
    platformConfig: basePlatformConfig,
  });
  assert.equal(knownKeetaSim.keeta?.isEstimateOnly, false);
  assert.equal(knownKeetaSim.keeta?.profitPctBasis, 'on_net_transfer');
});

test('6, 7, 8, 9 e 10. Controle bidirecional nos canais, preservação de praticado e salvamento explícito por canal', () => {
  const combo = makeUnifiedCombo({
    fixedPriceStore: 44.5,
    pricing: {
      profitMargin: 20,
      ifood: { practicedPrice: 58.9 },
      food99: { practicedPrice: 53.9 },
      keeta: { practicedPrice: 55.9 },
    },
  });

  const context = buildComboSimulationContext({
    combo,
    products: sampleProducts,
    getProductCMV,
    totalCfiPercent,
    platformConfig: basePlatformConfig,
  });
  const ifoodOpts = createDefaultComboSimOptions('ifood', context, basePlatformConfig);
  const initialIfoodSim = computeComboChannelSimulation({
    channel: 'ifood',
    context,
    cfiConfig: baseCfiConfig,
    options: ifoodOpts,
    platformConfig: basePlatformConfig,
  });

  // 6. Alterar margem desejada -> recalcula preço oficial do canal
  const marginEdit = applyDesiredMarginEdit(initialIfoodSim, 24);
  assert.equal(marginEdit.isFeasible, true);
  assert.ok(marginEdit.nextSimulatedPrice !== null);

  const afterMarginSim = computeComboChannelSimulation({
    channel: 'ifood',
    context,
    cfiConfig: baseCfiConfig,
    options: { ...ifoodOpts, simulatedProductPrice: marginEdit.nextSimulatedPrice },
    platformConfig: basePlatformConfig,
  });
  assert.ok(Math.abs(afterMarginSim.profitPctOnPrice - 24) < 0.1);

  // 7. Alterar preço -> recalcula margem obtida
  const priceEdit = applySellingPriceEdit(62, 24);
  const afterPriceSim = computeComboChannelSimulation({
    channel: 'ifood',
    context,
    cfiConfig: baseCfiConfig,
    options: { ...ifoodOpts, simulatedProductPrice: priceEdit.nextSimulatedPrice },
    platformConfig: basePlatformConfig,
  });
  const priceSnap = buildBidirectionalMarginSnapshot({
    simulation: afterPriceSim,
    desiredMarginPct: 24,
    activeSource: 'price',
    practicedSavedPriceOverride: context.practicedPrices.ifood,
    channel: 'ifood',
  });
  assert.equal(priceSnap.practicedSavedPrice, 58.9);
  assert.equal(
    Number(priceSnap.obtainedMarginPct.toFixed(2)),
    Number(afterPriceSim.profitPctOnPrice.toFixed(2))
  );

  // 8. Alterar lucro em reais -> sincroniza preço e margem
  const profitEdit = applyProfitReaisEdit(initialIfoodSim, 18, 20);
  assert.equal(profitEdit.isFeasible, true);
  const afterProfitSim = computeComboChannelSimulation({
    channel: 'ifood',
    context,
    cfiConfig: baseCfiConfig,
    options: { ...ifoodOpts, simulatedProductPrice: profitEdit.nextSimulatedPrice },
    platformConfig: basePlatformConfig,
  });
  assert.ok(Math.abs(afterProfitSim.profitReais - 18) < 0.1);

  // 9. Alterar margem meta não altera nenhum preço praticado salvo
  const updatedMarginOnly = applyExplicitComboMargin(combo, 26);
  assert.equal(updatedMarginOnly.fixedPriceStore, 44.5);
  assert.equal(updatedMarginOnly.pricing?.ifood?.practicedPrice, 58.9);
  assert.equal(updatedMarginOnly.pricing?.food99?.practicedPrice, 53.9);
  assert.equal(updatedMarginOnly.pricing?.keeta?.practicedPrice, 55.9);

  // 10. Salvar praticado em um canal preserva todos os outros canais
  const savedFood99 = applyExplicitComboChannelPracticedPrice(combo, 'food99', 57.5);
  assert.equal(savedFood99.fixedPriceStore, 44.5);
  assert.equal(savedFood99.pricing?.ifood?.practicedPrice, 58.9);
  assert.equal(savedFood99.pricing?.food99?.practicedPrice, 57.5);
  assert.equal(savedFood99.pricing?.keeta?.practicedPrice, 55.9);
});

test('11, 12 e 13. Combos Fixos, Escolha Livre (pior/melhor/médio) e Turbinados (direta e quebrada)', () => {
  // 12. Escolha Livre: 1 item entre Burger Clássico (11.50), Burger Duplo (19.50) e Refri (2.50)
  const freeChoiceCombo = makeUnifiedCombo({
    id: 'combo-free',
    name: 'Escolha 1 Favorito',
    type: 'free_choice',
    freeChoiceCount: 1,
    customPackagingCost: 0,
    items: [
      { productId: 'p-burger-classic', quantity: 1 },
      { productId: 'p-burger-duplo', quantity: 1 },
      { productId: 'p-refri-nopack', quantity: 1 },
    ],
  });

  const worstCtx = buildComboSimulationContext({
    combo: freeChoiceCombo,
    products: sampleProducts,
    getProductCMV,
    totalCfiPercent,
    platformConfig: basePlatformConfig,
    freeChoiceScenario: 'worst',
  });
  const avgCtx = buildComboSimulationContext({
    combo: freeChoiceCombo,
    products: sampleProducts,
    getProductCMV,
    totalCfiPercent,
    platformConfig: basePlatformConfig,
    freeChoiceScenario: 'average',
  });
  const bestCtx = buildComboSimulationContext({
    combo: freeChoiceCombo,
    products: sampleProducts,
    getProductCMV,
    totalCfiPercent,
    platformConfig: basePlatformConfig,
    freeChoiceScenario: 'best',
  });

  assert.equal(worstCtx.appliedCmv, 19.5);
  assert.ok(Math.abs(avgCtx.appliedCmv - (11.5 + 19.5 + 2.5) / 3) < 0.01);
  assert.equal(bestCtx.appliedCmv, 2.5);
  assert.ok(worstCtx.snapshot.storePrice > avgCtx.snapshot.storePrice);
  assert.ok(avgCtx.snapshot.storePrice > bestCtx.snapshot.storePrice);

  // 13. Turbinado: Principal + Âncora (Oferta Direta e Oferta Quebrada)
  const boostedCombo = makeUnifiedCombo({
    id: 'combo-boosted',
    name: 'Turbinado Clássico + Fritas',
    type: 'boosted',
    items: [
      { productId: 'p-burger-classic', quantity: 1 },
      { productId: 'p-fritas-anchor', quantity: 1 },
    ],
  });
  const boostedCtx = buildComboSimulationContext({
    combo: boostedCombo,
    products: sampleProducts,
    getProductCMV,
    totalCfiPercent,
    platformConfig: basePlatformConfig,
  });
  const boostedOpts = createDefaultComboSimOptions(
    'ifood',
    boostedCtx,
    basePlatformConfig
  );
  const boostedSim = computeComboChannelSimulation({
    channel: 'ifood',
    context: boostedCtx,
    cfiConfig: baseCfiConfig,
    options: boostedOpts,
    platformConfig: basePlatformConfig,
  });

  const boostedMetrics = buildComboBoostedOfferMetrics({
    context: boostedCtx,
    simulation: boostedSim,
  });
  assert.equal(boostedMetrics.hasBoostedStructure, true);
  assert.equal(boostedMetrics.principalItemsCmv, 11.5);
  assert.equal(boostedMetrics.anchorItemsCmv, 3.5);
  assert.equal(boostedMetrics.anchorReferencePrice, 16);
  assert.equal(
    Number(
      (boostedMetrics.anchorReferencePrice + boostedMetrics.brokenOfferRemainder).toFixed(2)
    ),
    Number(boostedMetrics.directOfferPrice.toFixed(2))
  );
  assert.ok(boostedMetrics.marginLiftPP > 0);
});

test('14 e 15. Tratamento de embalagens keep_all vs exclude_item_packaging com limitação explícita', () => {
  const comboWithUnidentified = makeUnifiedCombo({
    customPackagingCost: 2,
    items: [
      { productId: 'p-burger-classic', quantity: 1 }, // emb = 1.50
      { productId: 'p-fritas-anchor', quantity: 1 }, // emb = 0.50
      { productId: 'p-refri-nopack', quantity: 1 }, // sem embalagem na ficha técnica
    ],
  });

  const keepAllCtx = buildComboSimulationContext({
    combo: comboWithUnidentified,
    products: sampleProducts,
    getProductCMV,
    totalCfiPercent,
    platformConfig: basePlatformConfig,
    ingredients,
    ingredientCategories,
    getIngredientRealCost,
    packagingDeductionModeOverride: 'keep_all',
  });
  // Burger (11.50) + Fritas (3.50) + Refri (2.50) + Caixa combo (2.00) = 19.50
  assert.equal(keepAllCtx.appliedCmv, 19.5);

  const excludeCtx = buildComboSimulationContext({
    combo: comboWithUnidentified,
    products: sampleProducts,
    getProductCMV,
    totalCfiPercent,
    platformConfig: basePlatformConfig,
    ingredients,
    ingredientCategories,
    getIngredientRealCost,
    packagingDeductionModeOverride: 'exclude_item_packaging',
  });
  // Deduz 1.50 (kraft) + 0.50 (caixinha) = 2.00; Refri não tem embalagem deduzida e gera limitação explícita
  assert.equal(excludeCtx.cmvBreakdown.excludedIndividualPackagingCost, 2);
  assert.equal(excludeCtx.appliedCmv, 17.5);
  assert.ok(excludeCtx.limitations.some((l) => l.includes('Refri Lata')));
});

test('16. Preservação integral das taxas legadas mesmo quando platformConfig muda', () => {
  const legacyCombo = makeLegacyCombo();
  const changedGlobalConfig: PlatformConfig = {
    ifood: { fee: 23, onlinePayment: 3.2, anticipation: 2, delivery: 12, ciValue: 9 },
    food99: {
      fee: 19,
      platformDeliveryFee: 25,
      onlinePayment: 3.2,
      anticipation: 1.9,
      delivery: 11,
      defaultLogisticsSelection: 'band',
      defaultDistanceBandId: 'b1',
      distanceBands: [{ id: 'b1', label: 'Padrão', cost: 9 }],
    },
    keeta: {
      fee: 20,
      platformDeliveryFee: 24,
      onlinePayment: 3.2,
      anticipation: 1.5,
      delivery: 10,
    },
  };

  const ctx = buildComboSimulationContext({
    combo: legacyCombo,
    products: sampleProducts,
    getProductCMV,
    totalCfiPercent,
    platformConfig: changedGlobalConfig,
  });

  assert.equal(ctx.isLegacyOrigin, true);
  const f99Opts = createDefaultComboSimOptions('food99', ctx, changedGlobalConfig);
  const f99Sim = computeComboChannelSimulation({
    channel: 'food99',
    context: ctx,
    cfiConfig: baseCfiConfig,
    options: f99Opts,
    platformConfig: changedGlobalConfig,
  });

  // Taxa da 99Food deve permanecer exatos 10% do legado, sem vazar 25% ou 3.2% do global
  assert.equal(f99Sim.commissionPct, 10);
  assert.equal(f99Sim.totalMarketplaceFeesPct, 10);
  assert.equal(f99Sim.practicedStorePrice, 39.9);

  // Salvar praticado em 99Food migra para legacy_snapshot sem destruir taxas legadas nem fixedPriceStore
  const savedAfter = applyExplicitComboChannelPracticedPrice(legacyCombo, 'food99', 49.9);
  assert.equal(savedAfter.pricingMode, 'legacy_snapshot');
  assert.equal(savedAfter.fixedPriceStore, 39.9);
  assert.equal(savedAfter.pricing?.food99?.fee, 10);
  assert.equal(savedAfter.pricing?.food99?.practicedPrice, 49.9);

  // Migração explícita opcional para global preserva praticados
  const migratedGlobal = migrateComboToUnifiedPricing(savedAfter, {
    syncWithPlatformConfig: true,
  });
  assert.equal(migratedGlobal.pricingMode, 'dynamic_global');
  assert.equal(migratedGlobal.fixedPriceStore, 39.9);
  assert.equal(migratedGlobal.pricing?.food99?.practicedPrice, 49.9);
});

test('18. Conciliação integral do extrato financeiro nos 5 canais (<= R$ 0,01)', () => {
  const combo = makeUnifiedCombo();
  const context = buildComboSimulationContext({
    combo,
    products: sampleProducts,
    getProductCMV,
    totalCfiPercent,
    platformConfig: basePlatformConfig,
  });

  const scenarios = [
    {
      label: 'Venda Direta',
      channel: 'loja' as const,
      options: createDefaultComboSimOptions('loja', context, basePlatformConfig),
    },
    {
      label: 'iFood Convencional',
      channel: 'ifood' as const,
      options: createDefaultComboSimOptions('ifood', context, basePlatformConfig),
    },
    {
      label: 'iFood Hits',
      channel: 'ifood' as const,
      options: applyPromoSelection(
        createDefaultComboSimOptions('ifood', context, basePlatformConfig),
        'ifood_hits'
      ),
    },
    {
      label: '99Food',
      channel: 'food99' as const,
      options: {
        ...createDefaultComboSimOptions('food99', context, basePlatformConfig),
        food99Campaign: 'off_30' as const,
        food99Surcharge: 5,
      },
    },
    {
      label: 'Keeta',
      channel: 'keeta' as const,
      options: {
        ...createDefaultComboSimOptions('keeta', context, basePlatformConfig),
        keetaCouponKind: 'store_coupon' as const,
        keetaStoreCouponMode: 'fixed' as const,
        storeCouponValue: 5,
      },
    },
  ];

  for (const s of scenarios) {
    const sim = computeComboChannelSimulation({
      channel: s.channel,
      context,
      cfiConfig: baseCfiConfig,
      options: s.options,
      platformConfig: basePlatformConfig,
    });
    const reconciled = sim.netTransferToStore - sim.cfiReais - sim.cmvReais;
    assert.ok(
      Math.abs(reconciled - sim.profitReais) <= 0.01,
      `Conciliação falhou em ${s.label}: esperado ${sim.profitReais}, obtido ${reconciled}`
    );
  }
});

test('19. Isolamento multi-lojas de combos, configurações globais e simulações', () => {
  const stores = migrateStoresData({
    loja_a: {
      storeInfo: { id: 'loja_a', name: 'Hamburgueria A' },
      platformConfig: basePlatformConfig,
      combos: [makeUnifiedCombo({ id: 'c_a', name: 'Combo Loja A', fixedPriceStore: 45 })],
    },
    loja_b: {
      storeInfo: { id: 'loja_b', name: 'Hamburgueria B' },
      platformConfig: {
        ...basePlatformConfig,
        ifood: { fee: 23, onlinePayment: 3.2, anticipation: 2, delivery: 9, ciValue: 8 },
      },
      combos: [makeUnifiedCombo({ id: 'c_b', name: 'Combo Loja B', fixedPriceStore: 55 })],
    },
  });

  const sanitizedA = sanitizeGlobalState(stores.loja_a);
  const sanitizedB = sanitizeGlobalState(stores.loja_b);

  const ctxA = buildComboSimulationContext({
    combo: sanitizedA.combos[0],
    products: sampleProducts,
    getProductCMV,
    totalCfiPercent,
    platformConfig: sanitizedA.platformConfig,
  });
  const ctxB = buildComboSimulationContext({
    combo: sanitizedB.combos[0],
    products: sampleProducts,
    getProductCMV,
    totalCfiPercent,
    platformConfig: sanitizedB.platformConfig,
  });

  assert.equal(ctxA.snapshot.ifood.fee, 12);
  assert.equal(ctxB.snapshot.ifood.fee, 23);
  assert.notEqual(ctxA.snapshot.ifood.price, ctxB.snapshot.ifood.price);
  assert.equal(ctxA.practicedPrices.loja, 45);
  assert.equal(ctxB.practicedPrices.loja, 55);
});

test('20. Não regressão de produtos, smoke SSR da interface integrada e zero termos proibidos', () => {
  // Não regressão de cálculo de produto individual
  const prod = sampleProducts[0];
  const prodSnap = computeProductPricingSnapshot(
    prod,
    11.5,
    totalCfiPercent,
    basePlatformConfig
  );
  const prodOpts = createDefaultSimOptions('loja', prodSnap, basePlatformConfig);
  const prodSim = computeChannelSimulation({
    channel: 'loja',
    product: prod,
    snapshot: prodSnap,
    cfiConfig: baseCfiConfig,
    options: prodOpts,
    platformConfig: basePlatformConfig,
  });
  assert.equal(
    Number(prodSnap.storePrice.toFixed(2)),
    Number(calculateStorePrice(11.5, totalCfiPercent, 20).toFixed(2))
  );
  assert.ok(prodSim.profitReais > 0);

  // Smoke SSR: ComboSimulatorWorkspace nos canais e BidirectionalMarginSlider no iFood Hits
  const combo = makeUnifiedCombo({ type: 'boosted' });
  const workspaceHtml = ReactDOMServer.renderToStaticMarkup(
    React.createElement(ComboSimulatorWorkspace, {
      combo,
      products: sampleProducts,
      ingredients,
      ingredientCategories,
      getIngredientRealCost,
      getProductCMV,
      cfiConfig: baseCfiConfig,
      totalCfiPercent,
      platformConfig: basePlatformConfig,
      initialChannel: 'ifood',
      initialHitsActive: true,
      onSaveComboPatch: () => {},
    })
  );
  assert.ok(workspaceHtml.includes('Combo Clássico'));
  assert.ok(workspaceHtml.includes('iFood Hits'));
  assert.ok(workspaceHtml.includes('Estratégia Combo Turbinado'));
  // Sem barra de % no marketplace: mesmo lucro da venda direta + avançado recolhido
  assert.equal(workspaceHtml.includes('Controle bidirecional de preço e margem'), false);
  assert.ok(workspaceHtml.includes('marketplace-same-profit-card'));
  assert.ok(workspaceHtml.includes('advanced-profit-adjustment'));

  const ctx = buildComboSimulationContext({
    combo,
    products: sampleProducts,
    getProductCMV,
    totalCfiPercent,
    platformConfig: basePlatformConfig,
  });
  const hitsOpts = applyPromoSelection(
    createDefaultComboSimOptions('ifood', ctx, basePlatformConfig),
    'ifood_hits'
  );
  const hitsSim = computeComboChannelSimulation({
    channel: 'ifood',
    context: ctx,
    cfiConfig: baseCfiConfig,
    options: hitsOpts,
    platformConfig: basePlatformConfig,
  });
  const sliderHtml = ReactDOMServer.renderToStaticMarkup(
    React.createElement(BidirectionalMarginSlider, {
      channel: 'ifood',
      productId: combo.id,
      simulation: hitsSim,
      theme: CHANNEL_THEMES.ifood,
      targetMarginPct: 20,
      hasCustomSimulatedPrice: false,
      onChangeSimulatedPrice: () => {},
    })
  );
  assert.ok(sliderHtml.includes('Faixas descontínuas do iFood Hits'));

  // Verificação estrita de ausência de termos proibidos nos arquivos criados/modificados
  const filesToCheck = [
    'components/pricing/comboPricingAdapter.ts',
    'components/pricing/bidirectionalMarginCalc.ts',
    'components/pricing/BidirectionalMarginSlider.tsx',
    'components/pricing/ComboSimulatorModal.tsx',
    'pages/Combos.tsx',
  ];
  for (const rel of filesToCheck) {
    const content = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
    assert.equal(
      /dna do lucro|magno/i.test(content),
      false,
      `Termo proibido encontrado em ${rel}`
    );
  }
});
