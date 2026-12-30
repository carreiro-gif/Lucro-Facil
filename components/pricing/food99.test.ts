import test from 'node:test';
import assert from 'node:assert/strict';
import { CfiConfig, PlatformConfig, Product } from '../../types';
import { EMPTY_STATE, INITIAL_STATE } from '../../constants';
import {
  calculateMarketplacePrice,
  calculateStorePrice,
  computeProductPricingSnapshot,
} from './pricingCalc';
import {
  DEFAULT_FOOD99_DISTANCE_BANDS,
  DEFAULT_FOOD99_ENABLED_CAMPAIGNS,
  FOOD99_CAMPAIGN_CATALOG,
  calculateFood99CampaignSplit,
  calculateFood99DistanceBandAverage,
  calculateFood99LogisticsBreakdown,
  resolveFood99CommissionForMode,
  sanitizeFood99PlatformConfig,
  sanitizeFood99ProductPricing,
} from './food99Calc';
import {
  applyPromoSelection,
  computeChannelSimulation,
  createDefaultSimOptions,
  resolveChannelCommissionPct,
  solvePriceForTargetProfitPercent,
  solvePriceForTargetProfitReais,
} from './pricingSimulation';

function deepFreeze<T>(obj: T): T {
  if (obj && typeof obj === 'object' && !Object.isFrozen(obj)) {
    Object.freeze(obj);
    for (const value of Object.values(obj as Record<string, unknown>)) {
      deepFreeze(value);
    }
  }
  return obj;
}

function makePdfBenchmarkFixtures() {
  const product: Product = deepFreeze({
    id: 'prod-deluxe',
    name: 'Deluxe',
    category: 'Burgers',
    ingredients: [],
    fixedPriceStore: 22.99,
    order: 1,
    pricing: {
      profitMargin: 12.81,
    },
  });

  const cfiConfig: CfiConfig = deepFreeze({
    debitTax: 1.5,
    creditTax: 3.5,
    voucherTax: 0,
    tax: 9,
    royalties: 0,
    marketing: 0,
    profitMargin: 12.81,
  });

  const platformConfig: PlatformConfig = deepFreeze({
    ifood: {
      fee: 12,
      onlinePayment: 3.2,
      anticipation: 1.9,
      delivery: 6.99,
      ciValue: 5,
    },
    food99: {
      fee: 8.9,
      platformDeliveryFee: 10.9,
      onlinePayment: 3.2,
      anticipation: 0,
      delivery: 4.0,
      enabledCampaigns: {
        off_30: true,
        off_40: true,
        off_50: true,
      },
      distanceBands: [
        { id: 'band_0_3', label: '0 a 3 km', minKm: 0, maxKm: 3, cost: 3.49 },
        { id: 'band_3_5', label: '3 a 5 km', minKm: 3, maxKm: 5, cost: 5.49 },
        { id: 'band_5_7', label: '5 a 7 km', minKm: 5, maxKm: 7, cost: 6.49 },
      ],
      defaultLogisticsSelection: 'band',
      defaultDistanceBandId: 'band_5_7',
      defaultSurcharge: 0,
      defaultFreeDeliveryActive: true,
      defaultFreeDeliveryStoreCost: 6.99,
      defaultCustomerFreight: 0,
      defaultItemsPerOrder: null,
      feeBaseMode: 'after_store_promo',
    },
    keeta: {
      fee: 9.9,
      onlinePayment: 3.2,
      anticipation: 0,
      delivery: 4.5,
    },
  });

  const cmv = 9.7;
  const totalCfiCost = 45;
  const snapshot = deepFreeze(
    computeProductPricingSnapshot(product, cmv, totalCfiCost, platformConfig)
  );

  return { product, cfiConfig, platformConfig, cmv, totalCfiCost, snapshot };
}

test('1. Benchmark oficial do PDF (páginas 17-18): 40% OFF, R$ 61,98, acréscimo 5% (R$ 1,86) e lucro R$ 2,21', () => {
  const { product, cfiConfig, platformConfig, snapshot } = makePdfBenchmarkFixtures();
  const base = createDefaultSimOptions('food99', snapshot, platformConfig);

  const sim = computeChannelSimulation({
    channel: 'food99',
    product,
    snapshot,
    cfiConfig,
    platformConfig,
    options: {
      ...base,
      deliveryMode: 'platform',
      food99Campaign: 'off_40',
      food99DistanceBandId: 'band_5_7', // R$ 6,49
      food99FreeDeliveryActive: true,
      food99FreeDeliveryStoreCost: 6.99,
      simulatedProductPrice: 61.98,
    },
  });

  const f99 = sim.food99!;
  assert.ok(f99);
  assert.equal(sim.commissionPct, 10.9);
  assert.equal(sim.onlinePaymentPct, 3.2);
  assert.equal(sim.anticipationPct, 0);
  assert.equal(sim.totalMarketplaceFeesPct, 14.1);

  // Bloco A: Produto e descontos
  assert.equal(sim.productPrice, 61.98);
  assert.equal(sim.promoDiscountToCustomer, 24.79);
  assert.equal(sim.platformPromoSubsidy, 3.72);
  assert.equal(sim.storePromoSubsidy, 21.07);
  assert.equal(f99.productAfterCustomerDiscount, 37.19);
  assert.equal(f99.storeEarningsAfterPromo, 40.91);
  assert.equal(f99.feeBaseReais, 40.91);

  // Bloco B: Taxas da 99Food
  assert.equal(sim.commissionReais, 4.46);
  assert.equal(sim.onlinePaymentReais, 1.31);
  assert.equal(sim.anticipationReais, 0);
  assert.equal(sim.marketplaceFeesOnProductReais, 5.77);

  // Bloco C: Logística
  assert.equal(f99.logistics.distanceOrCourierAllocated, 6.49);
  assert.equal(f99.logistics.freeDeliveryStoreCostAllocated, 6.99);
  assert.equal(f99.logistics.simulatedStoreLogisticsAllocated, 13.48);

  // Bloco D: Do lado do cliente
  assert.equal(f99.customerSurcharge5Pct, 1.86);
  assert.equal(sim.freightChargedToCustomer, 0);
  assert.equal(sim.customerPaysTotal, 39.05);

  // Bloco E: Loja
  assert.equal(sim.netTransferToStore, 21.66);
  assert.equal(sim.cfiReais, 9.75);
  assert.equal(sim.cmvReais, 9.7);
  assert.equal(sim.profitReais, 2.21);
  assert.ok(Math.abs(f99.profitPctOnNetTransfer - 10.2) < 0.05);

  // Também valida página 15-16 (sem campanha, R$ 40,90)
  const simNoPromo = computeChannelSimulation({
    channel: 'food99',
    product,
    snapshot,
    cfiConfig,
    platformConfig,
    options: {
      ...base,
      deliveryMode: 'platform',
      food99Campaign: 'none',
      food99DistanceBandId: 'band_5_7',
      food99FreeDeliveryActive: true,
      food99FreeDeliveryStoreCost: 6.99,
      simulatedProductPrice: 40.9,
    },
  });
  assert.equal(simNoPromo.food99?.customerSurcharge5Pct, 2.05);
  assert.equal(simNoPromo.customerPaysTotal, 42.95);
  assert.equal(simNoPromo.netTransferToStore, 21.65);
  assert.equal(simNoPromo.profitReais, 2.21);
});

test('2. Padrões não presunçosos: faixas vazias (sem inventar 0 a 3 km), campanhas desativadas e antecipação 0%', () => {
  // Constantes padrão nunca inventam valor de faixa nem presumem campanhas ativas
  assert.equal(DEFAULT_FOOD99_ENABLED_CAMPAIGNS.off_30, false);
  assert.equal(DEFAULT_FOOD99_ENABLED_CAMPAIGNS.off_40, false);
  assert.equal(DEFAULT_FOOD99_ENABLED_CAMPAIGNS.off_50, false);
  assert.equal(INITIAL_STATE.platformConfig.food99.anticipation, 0);
  assert.equal(EMPTY_STATE.platformConfig.food99.anticipation, 0);
  assert.equal(INITIAL_STATE.platformConfig.food99.defaultSurcharge, 0);
  assert.equal(INITIAL_STATE.platformConfig.food99.enabledCampaigns?.off_40, false);
  assert.equal(DEFAULT_FOOD99_DISTANCE_BANDS[0].label, '0 a 3 km');
  assert.equal(DEFAULT_FOOD99_DISTANCE_BANDS[0].cost, null);
  assert.ok(
    (INITIAL_STATE.platformConfig.food99.distanceBands || []).every((b) => b.cost === null),
    'Nenhuma faixa de distância inicial deve inventar custo'
  );

  const prod: Product = {
    id: 'p-default',
    name: 'Burger Padrão',
    category: 'Burgers',
    ingredients: [],
    fixedPriceStore: 25,
    order: 1,
    pricing: { profitMargin: 20 },
  };
  const cfi: CfiConfig = {
    debitTax: 1.5,
    creditTax: 3.5,
    voucherTax: 0,
    tax: 6,
    royalties: 0,
    marketing: 0,
    profitMargin: 20,
  };
  const snap = computeProductPricingSnapshot(prod, 10, 30, INITIAL_STATE.platformConfig);
  const baseOpts = createDefaultSimOptions('food99', snap, INITIAL_STATE.platformConfig);

  // Sem custo informado na faixa 0 a 3 km -> marca como estimativa e alerta dado ausente (não inventa valor)
  const simMissingBand = computeChannelSimulation({
    channel: 'food99',
    product: prod,
    snapshot: snap,
    cfiConfig: cfi,
    platformConfig: INITIAL_STATE.platformConfig,
    options: {
      ...baseOpts,
      food99Campaign: 'off_40',
    },
  });
  assert.equal(simMissingBand.food99?.logistics.hasMissingSelectedBandCost, true);
  assert.equal(simMissingBand.food99?.logistics.distanceOrCourierAllocated, 0);
  assert.equal(simMissingBand.food99?.isEstimateOnly, true);
  assert.ok(
    simMissingBand.food99?.missingContractualData.some((m) => m.includes('0 a 3 km'))
  );
  assert.equal(simMissingBand.food99?.isCampaignEnabledInContract, false);
  assert.ok(
    simMissingBand.gaps.some((g) => g.includes('não está habilitada no contrato'))
  );
});

test('3. Divisão de campanhas (30/40/50% OFF) e base de cálculo das taxas', () => {
  assert.equal(FOOD99_CAMPAIGN_CATALOG.off_30.platformShareOfDiscountPct, 0);
  assert.equal(FOOD99_CAMPAIGN_CATALOG.off_30.storeShareOfDiscountPct, 100);
  assert.equal(FOOD99_CAMPAIGN_CATALOG.off_40.platformShareOfDiscountPct, 15);
  assert.equal(FOOD99_CAMPAIGN_CATALOG.off_40.storeShareOfDiscountPct, 85);
  assert.equal(FOOD99_CAMPAIGN_CATALOG.off_50.platformShareOfDiscountPct, 20);
  assert.equal(FOOD99_CAMPAIGN_CATALOG.off_50.storeShareOfDiscountPct, 80);

  const split50 = calculateFood99CampaignSplit({
    productPrice: 100,
    campaignId: 'off_50',
    feeBaseMode: 'after_store_promo',
    enabledCampaigns: { off_30: true, off_40: true, off_50: true },
  });
  assert.equal(split50.discountToCustomer, 50);
  assert.equal(split50.platformSubsidy, 10);
  assert.equal(split50.storePromoCost, 40);
  assert.equal(split50.productAfterCustomerDiscount, 50);
  assert.equal(split50.customerSurcharge5Pct, 2.5);
  assert.equal(split50.storeEarningsAfterPromo, 60);
  assert.equal(split50.feeBaseReais, 60);

  const split50OnCustomer = calculateFood99CampaignSplit({
    productPrice: 100,
    campaignId: 'off_50',
    feeBaseMode: 'after_customer_discount',
    enabledCampaigns: { off_30: true, off_40: true, off_50: true },
  });
  assert.equal(split50OnCustomer.feeBaseReais, 50);

  // Simulação completa alternando feeBaseMode reduz taxas quando base é valor pago pelo cliente
  const { product, cfiConfig, platformConfig, snapshot } = makePdfBenchmarkFixtures();
  const base = createDefaultSimOptions('food99', snapshot, platformConfig);
  const simStoreBase = computeChannelSimulation({
    channel: 'food99',
    product,
    snapshot,
    cfiConfig,
    platformConfig,
    options: {
      ...base,
      food99Campaign: 'off_40',
      food99FeeBaseMode: 'after_store_promo',
      simulatedProductPrice: 61.98,
    },
  });
  const simCustBase = computeChannelSimulation({
    channel: 'food99',
    product,
    snapshot,
    cfiConfig,
    platformConfig,
    options: {
      ...base,
      food99Campaign: 'off_40',
      food99FeeBaseMode: 'after_customer_discount',
      simulatedProductPrice: 61.98,
    },
  });
  assert.ok(simCustBase.marketplaceFeesOnProductReais < simStoreBase.marketplaceFeesOnProductReais);
  assert.ok(simCustBase.netTransferToStore > simStoreBase.netTransferToStore);
});

test('4. Neutralidade do acréscimo de 5% e do frete cobrado na Logística 99Food', () => {
  const { product, cfiConfig, platformConfig, snapshot } = makePdfBenchmarkFixtures();
  const base = createDefaultSimOptions('food99', snapshot, platformConfig);

  const simFreteZero = computeChannelSimulation({
    channel: 'food99',
    product,
    snapshot,
    cfiConfig,
    platformConfig,
    options: {
      ...base,
      deliveryMode: 'platform',
      food99Campaign: 'off_40',
      food99FreeDeliveryActive: false,
      food99FreeDeliveryStoreCost: 0,
      freightChargedToCustomer: 0,
      simulatedProductPrice: 50,
    },
  });

  const simFreteCliente = computeChannelSimulation({
    channel: 'food99',
    product,
    snapshot,
    cfiConfig,
    platformConfig,
    options: {
      ...base,
      deliveryMode: 'platform',
      food99Campaign: 'off_40',
      food99FreeDeliveryActive: false,
      food99FreeDeliveryStoreCost: 0,
      freightChargedToCustomer: 8.99,
      simulatedProductPrice: 50,
    },
  });

  // Acréscimo de 5% e frete cobrado do cliente na Logística 99Food são neutros para a loja
  assert.equal(simFreteZero.food99?.customerSurcharge5Pct, 1.5);
  assert.equal(simFreteCliente.food99?.customerSurcharge5Pct, 1.5);
  assert.equal(simFreteZero.customerPaysTotal, 31.5);
  assert.equal(simFreteCliente.customerPaysTotal, 40.49);
  assert.equal(simFreteCliente.netTransferToStore, simFreteZero.netTransferToStore);
  assert.equal(simFreteCliente.cfiReais, simFreteZero.cfiReais);
  assert.equal(simFreteCliente.profitReais, simFreteZero.profitReais);
});

test('5. Logística 99Food (faixa vs média), Logística própria com saldo positivo separado e rateio por pedido', () => {
  // Média das faixas ignora faixas com cost === null
  const avgMixed = calculateFood99DistanceBandAverage([
    { id: 'b1', label: '0 a 3 km', cost: 3.49 },
    { id: 'b2', label: '3 a 5 km', cost: null },
    { id: 'b3', label: '5 a 7 km', cost: 5.49 },
  ]);
  assert.equal(avgMixed.filledCount, 2);
  assert.equal(avgMixed.average, 4.49);

  // Rateio por 1, 2 e 3 itens no pedido + conciliação Block C -> Block E
  const { product, cfiConfig, platformConfig, snapshot } = makePdfBenchmarkFixtures();
  const base = createDefaultSimOptions('food99', snapshot, platformConfig);
  const rateioSims = [1, 2, 3].map((n) =>
    computeChannelSimulation({
      channel: 'food99',
      product,
      snapshot,
      cfiConfig,
      platformConfig,
      options: {
        ...base,
        deliveryMode: 'platform',
        food99Campaign: 'none',
        food99DistanceBandId: 'band_5_7', // 6.49
        food99Surcharge: 2.0,
        food99FreeDeliveryActive: true,
        food99FreeDeliveryStoreCost: 6.99, // total = 15.48
        food99ItemsPerOrder: n === 1 ? null : n,
        simulatedProductPrice: 45,
      },
    })
  );

  assert.equal(rateioSims[0].food99?.logistics.simulatedStoreLogisticsAllocated, 15.48);
  assert.equal(rateioSims[1].food99?.logistics.simulatedStoreLogisticsAllocated, 7.74);
  assert.equal(rateioSims[2].food99?.logistics.simulatedStoreLogisticsAllocated, 5.16);
  assert.ok(rateioSims[1].profitReais > rateioSims[0].profitReais);
  assert.ok(rateioSims[2].profitReais > rateioSims[1].profitReais);

  // Conciliação do extrato <= R$ 0,01
  for (const s of rateioSims) {
    const f = s.food99!;
    const expectedNet =
      f.storeEarningsAfterPromo -
      s.marketplaceFeesOnProductReais -
      f.logistics.simulatedStoreLogisticsAllocated;
    assert.ok(Math.abs(s.netTransferToStore - expectedNet) <= 0.01);
    const expectedProfit = s.netTransferToStore - s.cfiReais - s.cmvReais;
    assert.ok(Math.abs(s.profitReais - expectedProfit) <= 0.01);
  }

  // Logística própria: quando frete líquido recebido do cliente supera o entregador, gera freightSurplus sem inflar o lucro do produto
  const ownBase = calculateFood99LogisticsBreakdown({
    deliveryMode: 'own',
    logisticsSelection: 'band',
    distanceBands: [],
    ownDeliveryCostPerOrder: 6.0,
    surchargePerOrder: 0,
    freeDeliveryActive: false,
    freeDeliveryStoreCostPerOrder: 0,
    customerFreightPerOrder: 10.0, // líquido após ~12.1% de taxas = 8.79 > 6.00 -> excedente 2.79
    itemsPerOrder: null,
    newCustomerPromoEnabled: false,
    newCustomerContributionPerOrder: 0,
    totalMarketplaceFeesPct: 12.1,
  });
  assert.equal(ownBase.permanentStoreLogisticsPerOrder, 0);
  assert.equal(ownBase.freightFeesOnCustomerFreightPerOrder, 1.21);
  assert.equal(ownBase.freightSurplusPerOrder, 2.79);
});

test('6. Promoção temporária de clientes novos (1º e 2º pedido) mantém preço permanente independente', () => {
  const { product, cfiConfig, platformConfig, snapshot } = makePdfBenchmarkFixtures();
  const base = createDefaultSimOptions('food99', snapshot, platformConfig);

  assert.equal(base.food99NewCustomerPromoEnabled, false);
  assert.equal(base.food99NewCustomerContribution, 0);

  const withoutNewCust = computeChannelSimulation({
    channel: 'food99',
    product,
    snapshot,
    cfiConfig,
    platformConfig,
    options: {
      ...base,
      food99Campaign: 'off_40',
      food99ProfitGoalMode: 'custom_reais',
      food99TargetProfitReais: 2.21,
    },
  });

  const withNewCust = computeChannelSimulation({
    channel: 'food99',
    product,
    snapshot,
    cfiConfig,
    platformConfig,
    options: {
      ...base,
      food99Campaign: 'off_40',
      food99ProfitGoalMode: 'custom_reais',
      food99TargetProfitReais: 2.21,
      food99NewCustomerPromoEnabled: true,
      food99NewCustomerContribution: 6.0,
    },
  });

  assert.equal(
    withNewCust.food99?.permanentRecommendedPrice,
    withoutNewCust.food99?.permanentRecommendedPrice
  );
  assert.ok(
    withNewCust.food99!.simulatedGoalPrice! < withNewCust.food99!.permanentRecommendedPrice!
  );
  assert.ok(
    withNewCust.gaps.some((g) => g.includes('1º e 2º pedido'))
  );
});

test('7. Solvers exatos (meta R$, % sobre cardápio e % sobre ganhos) e metas inviáveis', () => {
  const { product, cfiConfig, platformConfig, snapshot } = makePdfBenchmarkFixtures();
  const base = createDefaultSimOptions('food99', snapshot, platformConfig);
  const refSim = computeChannelSimulation({
    channel: 'food99',
    product,
    snapshot,
    cfiConfig,
    platformConfig,
    options: {
      ...base,
      food99Campaign: 'off_40',
    },
  });

  // Meta em R$ 5,00
  const priceReais = solvePriceForTargetProfitReais(refSim, 5.0);
  assert.ok(priceReais !== null && priceReais > 0);
  const simReais = computeChannelSimulation({
    channel: 'food99',
    product,
    snapshot,
    cfiConfig,
    platformConfig,
    options: {
      ...base,
      food99Campaign: 'off_40',
      simulatedProductPrice: priceReais,
    },
  });
  assert.ok(Math.abs(simReais.profitReais - 5.0) <= 0.02);

  // Meta % sobre cardápio (10%)
  const simPctCardapio = computeChannelSimulation({
    channel: 'food99',
    product,
    snapshot,
    cfiConfig,
    platformConfig,
    options: {
      ...base,
      food99Campaign: 'off_40',
      food99ProfitGoalMode: 'custom_pct',
      food99ProfitPctBasis: 'on_price',
      food99TargetProfitPct: 10,
    },
  });
  assert.ok(Math.abs(simPctCardapio.profitPctOnPrice - 10) <= 0.05);

  // Meta % sobre ganhos / repasse (15%)
  const simPctGanhos = computeChannelSimulation({
    channel: 'food99',
    product,
    snapshot,
    cfiConfig,
    platformConfig,
    options: {
      ...base,
      food99Campaign: 'off_40',
      food99ProfitGoalMode: 'custom_pct',
      food99ProfitPctBasis: 'on_net_transfer',
      food99TargetProfitPct: 15,
    },
  });
  assert.ok(Math.abs(simPctGanhos.food99!.profitPctOnNetTransfer - 15) <= 0.05);

  // Meta inviável (ex: 75% com CFI de 45%) retorna null
  const infeasiblePrice = solvePriceForTargetProfitPercent(simPctGanhos, 75);
  assert.equal(infeasiblePrice, null);
});

test('8. Taxas configuráveis abaixo de 10,9% (inclusive 0%) sem piso oculto e prejuízo real sem clamp', () => {
  const { product, cfiConfig, platformConfig, snapshot } = makePdfBenchmarkFixtures();
  const customPlat: PlatformConfig = {
    ...platformConfig,
    food99: {
      ...platformConfig.food99,
      fee: 4.5,
      platformDeliveryFee: 6.0,
      onlinePayment: 2.0,
      anticipation: 0,
    },
  };
  const customSnap = computeProductPricingSnapshot(product, 9.7, 45, customPlat);

  const resolvedOwn = resolveChannelCommissionPct('food99', 'own', customSnap, customPlat, product);
  const resolvedPlat = resolveChannelCommissionPct(
    'food99',
    'platform',
    customSnap,
    customPlat,
    product
  );
  assert.equal(resolvedOwn, 4.5);
  assert.equal(resolvedPlat, 6.0);

  const zeroCommission = resolveFood99CommissionForMode({
    deliveryMode: 'platform',
    platformFood99: { ...customPlat.food99, platformDeliveryFee: 0, fee: 0 },
    fallbackFee: 10.9,
  });
  assert.equal(zeroCommission, 0);

  // Preço muito baixo -> prejuízo negativo preservado (sem Math.max(0, ...))
  const simLoss = computeChannelSimulation({
    channel: 'food99',
    product,
    snapshot: customSnap,
    cfiConfig,
    platformConfig: customPlat,
    options: {
      ...createDefaultSimOptions('food99', customSnap, customPlat),
      simulatedProductPrice: 25,
    },
  });
  assert.ok(simLoss.profitReais < 0);
  assert.equal(simLoss.tone, 'loss');
});

test('9. Isolamento multi-loja e persistência sanitizada sem quebrar herança global', () => {
  const storeARaw = sanitizeFood99PlatformConfig({
    fee: 8.9,
    platformDeliveryFee: 10.9,
    onlinePayment: 3.2,
    anticipation: 0,
    delivery: 4,
    enabledCampaigns: { off_30: false, off_40: true, off_50: false },
    distanceBands: [{ id: 'a1', label: '0 a 3 km', cost: 4.25 }],
    defaultSurcharge: 1.5,
  });

  const storeBRaw = sanitizeFood99PlatformConfig({
    fee: 9.5,
    platformDeliveryFee: 12.5,
    onlinePayment: 3.2,
    anticipation: 1.9,
    delivery: 6,
    enabledCampaigns: { off_30: true, off_40: false, off_50: true },
    distanceBands: [{ id: 'b1', label: '0 a 3 km', cost: null }],
    defaultSurcharge: 0,
  });

  assert.equal(storeARaw.platformDeliveryFee, 10.9);
  assert.equal(storeBRaw.platformDeliveryFee, 12.5);
  assert.equal(storeARaw.enabledCampaigns?.off_40, true);
  assert.equal(storeBRaw.enabledCampaigns?.off_40, false);
  assert.equal(storeARaw.distanceBands?.[0].cost, 4.25);
  assert.equal(storeBRaw.distanceBands?.[0].cost, null);

  // Salvar apenas practicedPrice no produto preserva undefined nas taxas para manter herança global
  const sanitizedProd99 = sanitizeFood99ProductPricing({
    practicedPrice: 42.45,
  });
  assert.ok(sanitizedProd99);
  assert.equal(sanitizedProd99.practicedPrice, 42.45);
  assert.equal(sanitizedProd99.fee, undefined);
  assert.equal(sanitizedProd99.onlinePayment, undefined);
  assert.equal(sanitizedProd99.anticipation, undefined);
  assert.equal(sanitizedProd99.delivery, undefined);

  const { cfiConfig, platformConfig } = makePdfBenchmarkFixtures();
  const prodWithPracticedOnly: Product = {
    id: 'p-practiced-only',
    name: 'Burger Salvo',
    category: 'Burgers',
    ingredients: [],
    fixedPriceStore: 22.99,
    order: 1,
    pricing: {
      profitMargin: 12.81,
      food99: sanitizedProd99,
    },
  };
  const snap = computeProductPricingSnapshot(prodWithPracticedOnly, 9.7, 45, platformConfig);
  assert.equal(snap.food99.fee, 8.9);
  assert.equal(snap.food99.onlinePayment, 3.2);
  assert.equal(snap.food99.anticipation, 0);

  const sim = computeChannelSimulation({
    channel: 'food99',
    product: prodWithPracticedOnly,
    snapshot: snap,
    cfiConfig,
    platformConfig,
    options: createDefaultSimOptions('food99', snap, platformConfig),
  });
  assert.equal(sim.food99?.practicedFood99Price, 42.45);
});

test('10. Regressão: Venda direta, iFood, iFood Hits e Keeta permanecem 100% isolados e inalterados', () => {
  const { product, cfiConfig, platformConfig, cmv, totalCfiCost, snapshot } =
    makePdfBenchmarkFixtures();

  const expectedStorePrice = calculateStorePrice(cmv, totalCfiCost, product.pricing.profitMargin);
  // Sugerido marketplace deriva da venda direta mestra (praticado, se houver)
  const expectedIfoodPrice = calculateMarketplacePrice(
    snapshot.activeReferencePrice,
    17.1,
    platformConfig.ifood.delivery,
    0,
    0
  );
  assert.equal(snapshot.storePrice, expectedStorePrice);
  assert.equal(snapshot.ifood.price, expectedIfoodPrice);

  for (const ch of ['loja', 'ifood', 'keeta'] as const) {
    const opts = createDefaultSimOptions(ch, snapshot, platformConfig);
    const sim = computeChannelSimulation({
      channel: ch,
      product,
      snapshot,
      cfiConfig,
      platformConfig,
      options: opts,
    });
    assert.equal(sim.food99, undefined);
    assert.equal(sim.hits, undefined);
  }

  const hitsOpts = applyPromoSelection(
    createDefaultSimOptions('ifood', snapshot, platformConfig),
    'ifood_hits'
  );
  const simHits = computeChannelSimulation({
    channel: 'ifood',
    product,
    snapshot,
    cfiConfig,
    platformConfig,
    options: hitsOpts,
  });
  assert.ok(simHits.hits);
  assert.equal(simHits.food99, undefined);
});
