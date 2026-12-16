import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { CfiConfig, PlatformConfig, Product } from '../../types';
import { computeProductPricingSnapshot } from './pricingCalc';
import {
  DEFAULT_KEETA_DISTANCE_BANDS,
  calculateKeetaCouponBreakdown,
  calculateKeetaDistanceBandAverages,
  calculateKeetaLogisticsBreakdown,
  cloneKeetaDistanceBands,
  evaluateKeetaUnitNumbers,
  resolveKeetaCommissionForMode,
  sanitizeKeetaPlatformConfig,
  sanitizeKeetaProductPricing,
  solveKeetaPriceForTargetProfitPercent,
  solveKeetaPriceForTargetProfitReais,
} from './keetaCalc';
import {
  applyPromoSelection,
  computeChannelSimulation,
  createDefaultSimOptions,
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

function makeKeetaFixtures(cmv = 10, profitMargin = 20, fixedPriceStore = 25) {
  const product: Product = deepFreeze({
    id: 'prod-keeta-1',
    name: 'Burger Keeta Teste',
    category: 'Burgers',
    ingredients: [],
    fixedPriceStore,
    order: 1,
    pricing: {
      profitMargin,
    },
  });

  const cfiConfig: CfiConfig = deepFreeze({
    debitTax: 1.5,
    creditTax: 3.5,
    voucherTax: 0,
    tax: 6,
    royalties: 0,
    marketing: 0,
    profitMargin,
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
    },
    keeta: {
      fee: 9.9,
      platformDeliveryFee: 12.0,
      onlinePayment: 3.2,
      anticipation: 0,
      delivery: 4.0,
      distanceBands: [
        {
          id: 'keeta_band_0_3',
          label: '0 a 3 km',
          minKm: 0,
          maxKm: 3,
          logisticsCost: 4.5,
          customerFreight: 5.99,
          deliveryDiscount: 2.0,
        },
        {
          id: 'keeta_band_3_5',
          label: '3 a 5 km',
          minKm: 3,
          maxKm: 5,
          logisticsCost: 6.5,
          customerFreight: 7.99,
          deliveryDiscount: 4.0,
        },
        {
          id: 'keeta_band_5_7',
          label: '5 a 7 km',
          minKm: 5,
          maxKm: 7,
          logisticsCost: null,
          customerFreight: null,
          deliveryDiscount: null,
        },
      ],
      defaultLogisticsSelection: 'band',
      defaultDistanceBandId: 'keeta_band_0_3',
      defaultFreightMode: 'charged_full',
      defaultCustomerFreight: 0,
      defaultDeliveryDiscount: 0,
      defaultDeliveryDiscountConfirmedPlatformReimbursed: false,
      defaultDeliveryDiscountStoreSharePct: 100,
      defaultFreeDeliveryStoreCost: 5.0,
      defaultItemsPerOrder: null,
      feeBaseMode: 'after_store_promo',
    },
  });

  const totalCfiCost = 30;
  const snapshot = deepFreeze(
    computeProductPricingSnapshot(product, cmv, totalCfiCost, platformConfig)
  );

  return { product, cfiConfig, platformConfig, cmv, totalCfiCost, snapshot };
}

test('1. Faixas de distância Keeta ignoram valores nulos na média sem inventar custos', () => {
  const defaultBands = cloneKeetaDistanceBands();
  assert.equal(defaultBands.length, DEFAULT_KEETA_DISTANCE_BANDS.length);

  const emptyAvg = calculateKeetaDistanceBandAverages(defaultBands);
  assert.equal(emptyAvg.validLogisticsCount, 0);
  assert.equal(emptyAvg.averageLogisticsCost, null);
  assert.equal(emptyAvg.validFreightCount, 0);
  assert.equal(emptyAvg.averageCustomerFreight, null);

  const { platformConfig } = makeKeetaFixtures();
  const bands = cloneKeetaDistanceBands(platformConfig.keeta.distanceBands);
  const avg = calculateKeetaDistanceBandAverages(bands);
  assert.equal(avg.validLogisticsCount, 2);
  assert.equal(avg.averageLogisticsCost, 5.5);
  assert.equal(avg.validFreightCount, 2);
  assert.equal(avg.averageCustomerFreight, 6.99);
  assert.equal(avg.validDiscountCount, 2);
  assert.equal(avg.averageDeliveryDiscount, 3.0);
});

test('2. Comissão Keeta é configurável inclusive em 0% sem piso oculto', () => {
  assert.equal(
    resolveKeetaCommissionForMode({
      deliveryMode: 'own',
      productKeeta: { fee: 0 },
      platformKeeta: { fee: 9.9, onlinePayment: 3.2, anticipation: 0, delivery: 4 },
      fallbackFee: 9.9,
    }),
    0
  );

  assert.equal(
    resolveKeetaCommissionForMode({
      deliveryMode: 'platform',
      productKeeta: { platformDeliveryFee: 11.5, fee: 9.9 },
      platformKeeta: { fee: 9.9, platformDeliveryFee: 12, onlinePayment: 3.2, anticipation: 0, delivery: 4 },
      fallbackFee: 9.9,
    }),
    11.5
  );

  assert.equal(
    resolveKeetaCommissionForMode({
      deliveryMode: 'platform',
      platformKeeta: { fee: 9.9, platformDeliveryFee: 0, onlinePayment: 3.2, anticipation: 0, delivery: 4 },
      fallbackFee: 9.9,
    }),
    0
  );
});

test('3. Logística Keeta vs Logística Própria, rateio por item e regra conservadora de subsídio não confirmado', () => {
  const { platformConfig } = makeKeetaFixtures();

  // Logística Keeta com desconto parcial NÃO confirmado -> loja absorve 100%
  const unconfirmed = calculateKeetaLogisticsBreakdown({
    deliveryMode: 'platform',
    logisticsSelection: 'band',
    distanceBandId: 'keeta_band_0_3',
    distanceBands: platformConfig.keeta.distanceBands,
    ownCourierCostPerOrder: 0,
    freightMode: 'partial_subsidy',
    originalFreightInput: 10,
    deliveryDiscountInput: 6,
    deliveryDiscountConfirmedPlatformReimbursed: false,
    deliveryDiscountStoreSharePct: 50,
    freeDeliveryStoreCostPerOrder: 5,
    itemsPerOrder: 2,
    totalFeesPct: 15.2,
  });

  assert.equal(unconfirmed.hasUnconfirmedFreightSubsidy, true);
  assert.equal(unconfirmed.confirmedPlatformFreightSubsidyPerOrder, 0);
  assert.equal(unconfirmed.unconfirmedPlatformFreightSharePerOrder, 3);
  assert.equal(unconfirmed.storeAbsorbedDeliveryPromoPerOrder, 6);
  assert.equal(unconfirmed.logisticsOrCourierCostAllocated, 2.25);
  assert.equal(unconfirmed.storeAbsorbedDeliveryPromoAllocated, 3);
  assert.equal(unconfirmed.netStoreLogisticsDrainAllocated, 5.25);

  // Mesmo cenário com reembolso explicitamente confirmado
  const confirmed = calculateKeetaLogisticsBreakdown({
    deliveryMode: 'platform',
    logisticsSelection: 'band',
    distanceBandId: 'keeta_band_0_3',
    distanceBands: platformConfig.keeta.distanceBands,
    ownCourierCostPerOrder: 0,
    freightMode: 'partial_subsidy',
    originalFreightInput: 10,
    deliveryDiscountInput: 6,
    deliveryDiscountConfirmedPlatformReimbursed: true,
    deliveryDiscountStoreSharePct: 50,
    freeDeliveryStoreCostPerOrder: 5,
    itemsPerOrder: 2,
    totalFeesPct: 15.2,
  });

  assert.equal(confirmed.hasUnconfirmedFreightSubsidy, false);
  assert.equal(confirmed.confirmedPlatformFreightSubsidyPerOrder, 3);
  assert.equal(confirmed.storeAbsorbedDeliveryPromoPerOrder, 3);
  assert.equal(confirmed.netStoreLogisticsDrainAllocated, 3.75);

  // Logística própria com frete cobrado do cliente (incidência das taxas do app sobre o frete)
  const ownCharged = calculateKeetaLogisticsBreakdown({
    deliveryMode: 'own',
    logisticsSelection: 'band',
    ownCourierCostPerOrder: 7,
    freightMode: 'charged_full',
    originalFreightInput: 10,
    deliveryDiscountInput: 0,
    deliveryDiscountConfirmedPlatformReimbursed: false,
    deliveryDiscountStoreSharePct: 100,
    freeDeliveryStoreCostPerOrder: 0,
    itemsPerOrder: 2,
    totalFeesPct: 10,
    chargeFeesOnOwnFreight: true,
  });

  assert.equal(ownCharged.customerPaidFreightPerOrder, 10);
  assert.equal(ownCharged.freightFeesOnCustomerFreightPerOrder, 1);
  // (7 + 1 - 10) / 2 = -1 por item (saldo logístico positivo de R$ 1,00 por item)
  assert.equal(ownCharged.netStoreLogisticsDrainAllocated, -1);
});

test('4. Cupom Keeta: loja (R$/%) e cupom Keeta com coparticipação confirmada vs não confirmada', () => {
  const storePct = calculateKeetaCouponBreakdown({
    productPrice: 50,
    couponKind: 'store_coupon',
    storeCouponMode: 'percent',
    storeCouponValue: 0,
    storeCouponPct: 20,
    platformCouponMode: 'fixed',
    platformCouponValue: 0,
    platformCouponPct: 0,
    declaredStoreSharePct: 100,
    isCopayConfirmed: true,
  });
  assert.equal(storePct.discountToCustomer, 10);
  assert.equal(storePct.storeCouponCost, 10);
  assert.equal(storePct.confirmedPlatformCouponSubsidy, 0);

  const unconfirmedCopay = calculateKeetaCouponBreakdown({
    productPrice: 50,
    couponKind: 'keeta_coupon',
    storeCouponMode: 'fixed',
    storeCouponValue: 0,
    storeCouponPct: 0,
    platformCouponMode: 'fixed',
    platformCouponValue: 10,
    platformCouponPct: 0,
    declaredStoreSharePct: 40,
    isCopayConfirmed: false,
  });
  assert.equal(unconfirmedCopay.hasUnconfirmedPlatformCopay, true);
  assert.equal(unconfirmedCopay.confirmedPlatformCouponSubsidy, 0);
  assert.equal(unconfirmedCopay.unconfirmedPlatformCouponShare, 6);
  assert.equal(unconfirmedCopay.storeCouponCost, 10);

  const confirmedCopay = calculateKeetaCouponBreakdown({
    productPrice: 50,
    couponKind: 'keeta_coupon',
    storeCouponMode: 'fixed',
    storeCouponValue: 0,
    storeCouponPct: 0,
    platformCouponMode: 'fixed',
    platformCouponValue: 10,
    platformCouponPct: 0,
    declaredStoreSharePct: 40,
    isCopayConfirmed: true,
  });
  assert.equal(confirmedCopay.hasUnconfirmedPlatformCopay, false);
  assert.equal(confirmedCopay.confirmedPlatformCouponSubsidy, 6);
  assert.equal(confirmedCopay.storeCouponCost, 4);
});

test('5. Solvers exatos Keeta (R$, % sobre preço e % sobre repasse) e conciliação contábil <= R$ 0,01', () => {
  const { platformConfig } = makeKeetaFixtures();
  const logistics = calculateKeetaLogisticsBreakdown({
    deliveryMode: 'platform',
    logisticsSelection: 'band',
    distanceBandId: 'keeta_band_0_3',
    distanceBands: platformConfig.keeta.distanceBands,
    ownCourierCostPerOrder: 0,
    freightMode: 'charged_full',
    originalFreightInput: 5.99,
    deliveryDiscountConfirmedPlatformReimbursed: false,
    deliveryDiscountStoreSharePct: 100,
    freeDeliveryStoreCostPerOrder: 0,
    itemsPerOrder: 1,
    totalFeesPct: 15.2,
  });

  // Meta em R$ 7,50 com cupom percentual de 10% (100% loja) e taxa sobre valor após desconto da loja
  const solvedReais = solveKeetaPriceForTargetProfitReais({
    cmvReais: 10,
    totalCfiCostPct: 30,
    totalMarketplaceFeesPct: 15.2,
    feeBaseMode: 'after_store_promo',
    couponKind: 'store_coupon',
    couponMode: 'percent',
    couponFixedValue: 0,
    couponPctValue: 10,
    declaredStoreSharePct: 100,
    isCopayConfirmed: true,
    netStoreLogisticsDrainAllocated: logistics.netStoreLogisticsDrainAllocated,
    targetProfitReais: 7.5,
  });
  assert.ok(solvedReais !== null && solvedReais > 0);

  const evalReais = evaluateKeetaUnitNumbers({
    productPrice: solvedReais!,
    commissionPct: 12,
    onlinePaymentPct: 3.2,
    anticipationPct: 0,
    cmvReais: 10,
    totalCfiCostPct: 30,
    feeBaseMode: 'after_store_promo',
    logistics,
    couponKind: 'store_coupon',
    storeCouponMode: 'percent',
    storeCouponValue: 0,
    storeCouponPct: 10,
    platformCouponMode: 'fixed',
    platformCouponValue: 0,
    platformCouponPct: 0,
    declaredStoreSharePct: 100,
    isCopayConfirmed: true,
  });
  assert.ok(Math.abs(evalReais.profitReais - 7.5) <= 0.03);
  assert.ok(evalReais.reconciliationDelta <= 0.01);

  // Meta de 20% sobre preço de venda no app
  const solvedPctPrice = solveKeetaPriceForTargetProfitPercent({
    cmvReais: 10,
    totalCfiCostPct: 30,
    totalMarketplaceFeesPct: 15.2,
    feeBaseMode: 'before_discount',
    couponKind: 'store_coupon',
    couponMode: 'fixed',
    couponFixedValue: 4,
    couponPctValue: 0,
    declaredStoreSharePct: 100,
    isCopayConfirmed: true,
    netStoreLogisticsDrainAllocated: logistics.netStoreLogisticsDrainAllocated,
    targetProfitPct: 20,
    basis: 'on_price',
  });
  assert.ok(solvedPctPrice !== null && solvedPctPrice > 0);

  const evalPct = evaluateKeetaUnitNumbers({
    productPrice: solvedPctPrice!,
    commissionPct: 12,
    onlinePaymentPct: 3.2,
    anticipationPct: 0,
    cmvReais: 10,
    totalCfiCostPct: 30,
    feeBaseMode: 'before_discount',
    logistics,
    couponKind: 'store_coupon',
    storeCouponMode: 'fixed',
    storeCouponValue: 4,
    storeCouponPct: 0,
    platformCouponMode: 'fixed',
    platformCouponValue: 0,
    platformCouponPct: 0,
    declaredStoreSharePct: 100,
    isCopayConfirmed: true,
  });
  assert.ok(Math.abs(evalPct.profitPctOnPrice - 20) <= 0.15);
  assert.ok(evalPct.reconciliationDelta <= 0.01);

  // Meta inviável (CFI 30% + Margem 75% > 100%)
  const infeasible = solveKeetaPriceForTargetProfitPercent({
    cmvReais: 10,
    totalCfiCostPct: 30,
    totalMarketplaceFeesPct: 15.2,
    feeBaseMode: 'after_store_promo',
    couponKind: 'none',
    couponMode: 'fixed',
    couponFixedValue: 0,
    couponPctValue: 0,
    declaredStoreSharePct: 100,
    isCopayConfirmed: true,
    netStoreLogisticsDrainAllocated: 4.5,
    targetProfitPct: 75,
    basis: 'on_net_transfer',
  });
  assert.equal(infeasible, null);
});

test('6. Simulação end-to-end Keeta: preserva lucro da loja, mostra prejuízo real sem clamp e integra solvers globais', () => {
  const { product, cfiConfig, platformConfig, snapshot } = makeKeetaFixtures(10, 20, 25);
  const base = createDefaultSimOptions('keeta', snapshot, platformConfig);

  const simPreserve = computeChannelSimulation({
    channel: 'keeta',
    product,
    snapshot,
    cfiConfig,
    platformConfig,
    options: {
      ...base,
      keetaProfitGoalMode: 'preserve_store_reais',
    },
  });

  assert.ok(simPreserve.keeta);
  assert.equal(simPreserve.channel, 'keeta');
  assert.ok(simPreserve.keeta.reconciliationDelta <= 0.01);
  // Preço praticado na loja é R$ 25,00; com CFI 30% e CMV 10 -> lucro loja R$ 7,50
  assert.ok(Math.abs(simPreserve.profitReais - 7.5) <= 0.03);

  // Preço manual muito baixo gera prejuízo real negativo (sem clamp para zero)
  const simLoss = computeChannelSimulation({
    channel: 'keeta',
    product,
    snapshot,
    cfiConfig,
    platformConfig,
    options: {
      ...base,
      keetaProfitGoalMode: 'manual_price',
      simulatedProductPrice: 12,
    },
  });
  assert.ok(simLoss.profitReais < 0);
  assert.equal(simLoss.tone, 'loss');

  // Solvers unificados roteiam corretamente para Keeta
  const target10 = solvePriceForTargetProfitReais(simPreserve, 10);
  assert.ok(target10 !== null && target10 > simPreserve.productPrice);
  const targetPct25 = solvePriceForTargetProfitPercent(simPreserve, 25);
  assert.ok(targetPct25 !== null && targetPct25 > 0);
});

test('7. Sanitização Keeta e isolamento de regressão entre canais (Loja, iFood, iFood Hits, 99Food)', () => {
  const cleanConfig = sanitizeKeetaPlatformConfig({
    fee: '0%',
    platformDeliveryFee: '11,5%',
    onlinePayment: '3,2%',
    anticipation: '-5',
    delivery: 'R$ 5,00',
    defaultItemsPerOrder: 2,
    feeBaseMode: 'before_discount',
  });
  assert.equal(cleanConfig.fee, 0);
  assert.equal(cleanConfig.platformDeliveryFee, 11.5);
  assert.equal(cleanConfig.onlinePayment, 3.2);
  assert.equal(cleanConfig.anticipation, 0); // negativo ignorado -> default 0
  assert.equal(cleanConfig.delivery, 5);
  assert.equal(cleanConfig.defaultItemsPerOrder, 2);
  assert.equal(cleanConfig.feeBaseMode, 'before_discount');

  const cleanProd = sanitizeKeetaProductPricing({
    fee: 8.5,
    practicedPrice: 'R$ 34,90',
    delivery: 0,
  });
  assert.deepEqual(cleanProd, {
    fee: 8.5,
    practicedPrice: 34.9,
    delivery: 0,
  });

  // Regressão: simulações dos outros canais continuam íntegras
  const { product, cfiConfig, platformConfig, snapshot } = makeKeetaFixtures(10, 20, 25);
  const lojaSim = computeChannelSimulation({
    channel: 'loja',
    product,
    snapshot,
    cfiConfig,
    platformConfig,
    options: createDefaultSimOptions('loja', snapshot, platformConfig),
  });
  const ifoodSim = computeChannelSimulation({
    channel: 'ifood',
    product,
    snapshot,
    cfiConfig,
    platformConfig,
    options: createDefaultSimOptions('ifood', snapshot, platformConfig),
  });
  const hitsSim = computeChannelSimulation({
    channel: 'ifood',
    product,
    snapshot,
    cfiConfig,
    platformConfig,
    options: applyPromoSelection(
      createDefaultSimOptions('ifood', snapshot, platformConfig),
      'ifood_hits'
    ),
  });
  const f99Sim = computeChannelSimulation({
    channel: 'food99',
    product,
    snapshot,
    cfiConfig,
    platformConfig,
    options: createDefaultSimOptions('food99', snapshot, platformConfig),
  });

  assert.equal(lojaSim.channel, 'loja');
  assert.equal(ifoodSim.channel, 'ifood');
  assert.equal(hitsSim.promoType, 'ifood_hits');
  assert.equal(f99Sim.channel, 'food99');
  assert.ok(f99Sim.food99);
});

test('8. Painel Keeta, telas de marketplaces e ajuda contextual renderizam sem erros e sem termos proibidos', async () => {
  const filesToCheck = [
    'components/pricing/KeetaConsultantPanel.tsx',
    'components/pricing/Food99ConsultantPanel.tsx',
    'components/pricing/IfoodHitsConsultantPanel.tsx',
    'components/pricing/ChannelSimulatorControls.tsx',
    'components/pricing/ChannelResultPanel.tsx',
    'components/pricing/FinancialSummaryExtract.tsx',
    'components/pricing/PlatformDefaultsModal.tsx',
    'components/pricing/ProductPricingView.tsx',
    'pages/SmartSimulator.tsx',
    'pages/SmartCalculator.tsx',
    'pages/Combos.tsx',
    'pages/Integrations.tsx',
    'pages/Pricing.tsx',
  ];

  for (const rel of filesToCheck) {
    const content = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf-8');
    assert.equal(/dna do lucro/i.test(content), false, `Termo proibido encontrado em ${rel}`);
    assert.equal(/\bmagno\b/i.test(content), false, `Nome proibido encontrado em ${rel}`);
    assert.ok(content.includes('ContextualHelp'), `${rel} deve conter ContextualHelp`);
  }

  const React = await import('react');
  const ReactDOMServer = await import('react-dom/server');
  const { KeetaConsultantPanel } = await import('./KeetaConsultantPanel');
  const { FinancialSummaryExtract } = await import('./FinancialSummaryExtract');
  const { ChannelResultPanel } = await import('./ChannelResultPanel');
  const { CHANNEL_THEMES } = await import('./channelTheme');

  const { product, cfiConfig, platformConfig, snapshot } = makeKeetaFixtures(10, 20, 25);
  const base = createDefaultSimOptions('keeta', snapshot, platformConfig);
  const keetaSim = computeChannelSimulation({
    channel: 'keeta',
    product,
    snapshot,
    cfiConfig,
    platformConfig,
    options: base,
  });

  const panelHtml = ReactDOMServer.renderToStaticMarkup(
    React.createElement(KeetaConsultantPanel, {
      snapshot,
      platformConfig,
      options: base,
      simulation: keetaSim,
      theme: CHANNEL_THEMES.keeta,
      targetMarginPct: 20,
      onUpdateOptions: () => {},
    })
  );
  const extractHtml = ReactDOMServer.renderToStaticMarkup(
    React.createElement(FinancialSummaryExtract, {
      sim: keetaSim,
      theme: CHANNEL_THEMES.keeta,
    })
  );
  const resultHtml = ReactDOMServer.renderToStaticMarkup(
    React.createElement(ChannelResultPanel, {
      sim: keetaSim,
      theme: CHANNEL_THEMES.keeta,
      targetMarginPct: 20,
    })
  );

  assert.ok(panelHtml.includes('keeta-help-'));
  assert.ok(extractHtml.includes('keeta-extract-help-'));
  assert.ok(resultHtml.includes('keeta-result-help-'));
});
