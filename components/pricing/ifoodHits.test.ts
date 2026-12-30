import test from 'node:test';
import assert from 'node:assert/strict';
import { CfiConfig, PlatformConfig, Product } from '../../types';
import {
  calculateMarketplacePrice,
  calculateStorePrice,
  computeProductPricingSnapshot,
} from './pricingCalc';
import {
  IFOOD_HITS_FREIGHT_SUBSIDY_CAP,
  IFOOD_HITS_MAX_ELIGIBLE_PRICE,
  IFOOD_HITS_MIN_ELIGIBLE_PRICE,
  buildDeliveryConsultantAdvice,
  calculateIfoodHitsFreightBreakdown,
  getIfoodHitsDiscountInfo,
} from './ifoodHitsCalc';
import {
  IFOOD_HITS_INCOMPATIBLE_PROMOS,
  applyPromoSelection,
  applyRecommendedDeliveryFee,
  computeChannelSimulation,
  createDefaultSimOptions,
  isPromoIncompatibleWithIfoodHits,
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

function makeFixtures(cmv = 10, profitMargin = 20, fixedPriceStore = 0) {
  const product: Product = deepFreeze({
    id: 'prod-hits-1',
    name: 'Smash Duplo Cheddar',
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
      onlinePayment: 3.2,
      anticipation: 1.9,
      delivery: 5,
    },
    keeta: {
      fee: 9.9,
      onlinePayment: 3.2,
      anticipation: 0,
      delivery: 4.5,
    },
  });

  const totalCfiCost = 30;
  const snapshot = deepFreeze(
    computeProductPricingSnapshot(product, cmv, totalCfiCost, platformConfig)
  );

  return { product, cfiConfig, platformConfig, cmv, totalCfiCost, snapshot };
}

test('1. Faixas de cupom preservadas (5/8/10/12/12) e elegibilidade oficial separada (R$ 15,00 a R$ 60,00)', () => {
  assert.equal(IFOOD_HITS_MIN_ELIGIBLE_PRICE, 15.0);
  assert.equal(IFOOD_HITS_MAX_ELIGIBLE_PRICE, 60.0);

  const cases: Array<{ price: number; discount: number; eligible: 'eligible' | 'below_min_program' | 'above_max_program' }> = [
    { price: 14.99, discount: 5.0, eligible: 'below_min_program' },
    { price: 15.0, discount: 5.0, eligible: 'eligible' },
    { price: 24.99, discount: 5.0, eligible: 'eligible' },
    { price: 25.0, discount: 8.0, eligible: 'eligible' },
    { price: 39.99, discount: 8.0, eligible: 'eligible' },
    { price: 40.0, discount: 10.0, eligible: 'eligible' },
    { price: 59.99, discount: 10.0, eligible: 'eligible' },
    { price: 60.0, discount: 12.0, eligible: 'eligible' },
    { price: 60.01, discount: 12.0, eligible: 'above_max_program' },
    { price: 79.99, discount: 12.0, eligible: 'above_max_program' },
    { price: 80.0, discount: 12.0, eligible: 'above_max_program' },
    { price: 100.0, discount: 12.0, eligible: 'above_max_program' },
  ];

  for (const c of cases) {
    const info = getIfoodHitsDiscountInfo(c.price);
    assert.equal(info.hasAutomaticBracket, true);
    assert.equal(info.automaticDiscount, c.discount, `Cupom incorreto para R$ ${c.price}`);
    assert.equal(info.eligibilityStatus, c.eligible, `Elegibilidade incorreta para R$ ${c.price}`);
    assert.ok(Math.abs(info.productAfterDiscount - (c.price - c.discount)) < 1e-9);
    if (c.eligible !== 'eligible') {
      assert.ok(info.eligibilityAlert && info.eligibilityAlert.length > 0);
      assert.ok(
        !info.eligibilityAlert.toLowerCase().includes('aprovado'),
        'Alerta fora da faixa não deve afirmar aprovação no programa'
      );
    } else {
      assert.equal(info.eligibilityAlert, null);
    }
  }
});

test('2. Frete Hits: R$ 0,00 / 4,00 / 6,00 / 6,99 / 7,00 / 10,00 com excedente pelo cliente e pela loja (crédito confirmado)', () => {
  assert.equal(IFOOD_HITS_FREIGHT_SUBSIDY_CAP, 6.99);

  // Excedente assumido pelo cliente (regra padrão Hits com crédito confirmado)
  const customerCases = [
    { cost: 0.0, subsidy: 0.0, excess: 0.0, customer: 0.0 },
    { cost: 4.0, subsidy: 4.0, excess: 0.0, customer: 0.0 },
    { cost: 6.0, subsidy: 6.0, excess: 0.0, customer: 0.0 },
    { cost: 6.99, subsidy: 6.99, excess: 0.0, customer: 0.0 },
    { cost: 7.0, subsidy: 6.99, excess: 0.01, customer: 0.01 },
    { cost: 10.0, subsidy: 6.99, excess: 3.01, customer: 3.01 },
  ];

  for (const c of customerCases) {
    const f = calculateIfoodHitsFreightBreakdown({
      deliveryCostPaid: c.cost,
      freightMode: 'customer_pays_excess',
      subsidyPolicy: 'confirmed_credit',
    });
    assert.equal(f.consumerFreightBenefitPerOrder, c.subsidy);
    assert.equal(f.confirmedFreightCreditPerOrder, c.subsidy);
    assert.equal(f.freightSubsidyPerOrder, c.subsidy);
    assert.equal(f.freightExcessPerOrder, c.excess);
    assert.equal(f.customerFreightPaidPerOrder, c.customer);
    assert.equal(f.storeAbsorbedFreightPerOrder, 0);
  }

  // Excedente assumido pela loja (frete grátis total no app)
  const storeAbsorbs10 = calculateIfoodHitsFreightBreakdown({
    deliveryCostPaid: 10.0,
    freightMode: 'store_absorbs_excess',
    subsidyPolicy: 'confirmed_credit',
  });
  assert.equal(storeAbsorbs10.consumerFreightBenefitPerOrder, 6.99);
  assert.equal(storeAbsorbs10.confirmedFreightCreditPerOrder, 6.99);
  assert.equal(storeAbsorbs10.freightSubsidyPerOrder, 6.99);
  assert.equal(storeAbsorbs10.freightExcessPerOrder, 3.01);
  assert.equal(storeAbsorbs10.customerFreightPaidPerOrder, 0);
  assert.equal(storeAbsorbs10.storeAbsorbedFreightPerOrder, 3.01);
});

test('3. Precificação automática: preservar lucro da loja, mesmo % da loja, meta % personalizada, meta R$, aumentar/reduzir e inviável', () => {
  const { product, cfiConfig, platformConfig, snapshot } = makeFixtures(10, 20);
  const base = {
    ...createDefaultSimOptions('ifood', snapshot, platformConfig),
    hitsFreightSubsidyPolicy: 'confirmed_credit' as const,
  };

  // 3a. Padrão: preserva lucro em R$ da loja (R$ 4,00)
  const simStoreReais = computeChannelSimulation({
    channel: 'ifood',
    product,
    snapshot,
    cfiConfig,
    options: applyPromoSelection({ ...base, deliveryCostPaid: 10 }, 'ifood_hits'),
  });
  assert.ok(simStoreReais.hits);
  assert.equal(simStoreReais.hits.hasViableSolution, true);
  assert.ok(Math.abs(simStoreReais.profitReais - 4.0) <= 0.01);
  assert.equal(simStoreReais.hits.automaticDiscount, 8.0);
  assert.equal(Number(simStoreReais.hits.feeBaseReais.toFixed(2)), Number((simStoreReais.productPrice - 8.0).toFixed(2)));

  // 3b. Mesmo lucro percentual da loja (20% sobre preço de cadastro no iFood)
  const simSamePct = computeChannelSimulation({
    channel: 'ifood',
    product,
    snapshot,
    cfiConfig,
    options: {
      ...applyPromoSelection(base, 'ifood_hits'),
      hitsProfitGoalMode: 'same_store_pct',
    },
  });
  assert.ok(Math.abs(simSamePct.profitPctOnPrice - 20.0) <= 0.1);
  assert.ok(simSamePct.profitReais > 4.0);

  // 3c. Meta percentual personalizada (aumentar para 25% e reduzir para 12%)
  for (const pct of [12, 25]) {
    const simCustomPct = computeChannelSimulation({
      channel: 'ifood',
      product,
      snapshot,
      cfiConfig,
      options: {
        ...applyPromoSelection(base, 'ifood_hits'),
        hitsProfitGoalMode: 'custom_pct',
        hitsTargetProfitPct: pct,
      },
    });
    assert.ok(Math.abs(simCustomPct.profitPctOnPrice - pct) <= 0.1);
  }

  // 3d. Meta em reais (R$ 8,00 e R$ 15,00 -> muda de faixa para R$ 10,00 ou R$ 12,00)
  for (const targetR of [8.0, 15.0]) {
    const simCustomReais = computeChannelSimulation({
      channel: 'ifood',
      product,
      snapshot,
      cfiConfig,
      options: {
        ...applyPromoSelection(base, 'ifood_hits'),
        hitsProfitGoalMode: 'custom_reais',
        hitsTargetProfitReais: targetR,
      },
    });
    assert.ok(Math.abs(simCustomReais.profitReais - targetR) <= 0.01);

    const solvedDirect = solvePriceForTargetProfitReais(simStoreReais, targetR);
    assert.ok(solvedDirect !== null);
    assert.equal(Number(simCustomReais.productPrice.toFixed(2)), solvedDirect);
  }

  // 3e. Preço para produto caro (> R$ 60,00 e > R$ 80,00): usa cupom de R$ 12,00 e alerta elegibilidade sem travar
  const highCmvFixtures = makeFixtures(32, 20);
  const highSim = computeChannelSimulation({
    channel: 'ifood',
    product: highCmvFixtures.product,
    snapshot: highCmvFixtures.snapshot,
    cfiConfig: highCmvFixtures.cfiConfig,
    platformConfig: highCmvFixtures.platformConfig,
    options: applyPromoSelection(
      {
        ...createDefaultSimOptions('ifood', highCmvFixtures.snapshot, highCmvFixtures.platformConfig),
        hitsFreightSubsidyPolicy: 'confirmed_credit',
      },
      'ifood_hits'
    ),
  });
  assert.ok(highSim.productPrice > 80);
  assert.equal(highSim.hits?.automaticDiscount, 12.0);
  assert.equal(highSim.hits?.eligibilityStatus, 'above_max_program');
  assert.ok(highSim.hits?.eligibilityAlert?.includes('R$ 60,00'));
  assert.ok(Math.abs(highSim.profitReais - highCmvFixtures.snapshot.profitReaisOnSuggested) <= 0.01);

  // 3f. Meta matematicamente inviável (ex: 70% de lucro líquido quando taxas + CFI = ~42%)
  const infeasiblePct = solvePriceForTargetProfitPercent(simStoreReais, 70);
  assert.equal(infeasiblePct, null);
  const simInfeasible = computeChannelSimulation({
    channel: 'ifood',
    product,
    snapshot,
    cfiConfig,
    options: {
      ...applyPromoSelection(base, 'ifood_hits'),
      hitsProfitGoalMode: 'custom_pct',
      hitsTargetProfitPct: 70,
    },
  });
  assert.equal(simInfeasible.hits?.hasViableSolution, false);
  assert.equal(simInfeasible.tone, 'loss');
  assert.ok(simInfeasible.hits?.infeasibleSolutionMessage);
});

test('4. Proteção comercial: compara preço de cadastro vs pago pelo cliente vs loja física e alerta abaixo da loja', () => {
  const { product, cfiConfig, platformConfig, snapshot } = makeFixtures(10, 20, 26.0);
  const base = createDefaultSimOptions('ifood', snapshot, platformConfig);

  // Preço manual R$ 28,00 -> cupom R$ 8,00 -> cliente paga R$ 20,00 (< loja R$ 26,00)
  const simBelow = computeChannelSimulation({
    channel: 'ifood',
    product,
    snapshot,
    cfiConfig,
    options: {
      ...applyPromoSelection(base, 'ifood_hits'),
      simulatedProductPrice: 28.0,
    },
  });

  assert.equal(simBelow.hits?.commercialComparison.isBelowStorePrice, true);
  assert.equal(simBelow.hits?.commercialComparison.customerProductPaid, 20.0);
  assert.equal(simBelow.hits?.commercialComparison.storeReferencePrice, 26.0);
  assert.ok(
    simBelow.hits?.commercialComparison.recommendedFloorRegistrationPrice &&
      simBelow.hits.commercialComparison.recommendedFloorRegistrationPrice >= 34.0
  );
  assert.ok(simBelow.hits?.commercialComparison.alertMessage);

  // Aplicando o piso recomendado (R$ 34,00 -> cliente paga R$ 26,00), o alerta some
  const floorPrice = simBelow.hits!.commercialComparison.recommendedFloorRegistrationPrice!;
  const simFloor = computeChannelSimulation({
    channel: 'ifood',
    product,
    snapshot,
    cfiConfig,
    options: {
      ...applyPromoSelection(base, 'ifood_hits'),
      simulatedProductPrice: floorPrice,
    },
  });
  assert.equal(simFloor.hits?.commercialComparison.isBelowStorePrice, false);
  assert.equal(simFloor.hits?.commercialComparison.alertMessage, null);
});

test('5. Entrega própria, Parceira/Full, rateio (1, 2, 3 produtos) e taxa igual / inferior / superior ao custo (crédito confirmado)', () => {
  const { product, cfiConfig, platformConfig, snapshot } = makeFixtures(10, 20);
  const base = {
    ...createDefaultSimOptions('ifood', snapshot, platformConfig),
    hitsFreightSubsidyPolicy: 'confirmed_credit' as const,
  };

  // 5a. Rateio por 1, 2 e 3 produtos quando loja absorve R$ 3,01 (custo R$ 10,00, loja absorve excedente)
  const rateioResults = [1, 2, 3].map((n) =>
    computeChannelSimulation({
      channel: 'ifood',
      product,
      snapshot,
      cfiConfig,
      options: {
        ...applyPromoSelection(
          { ...base, deliveryCostPaid: 10.0 },
          'ifood_hits'
        ),
        hitsFreightMode: 'store_absorbs_excess', // loja absorve R$ 3,01/pedido
        hitsItemsPerOrder: n === 1 ? null : n,
        simulatedProductPrice: 32.13, // mantém mesmo preço para medir impacto do rateio no lucro
      },
    })
  );

  // Quanto maior o rateio (1 -> 2 -> 3), menor o frete absorvido por item e maior o lucro unitário
  assert.ok(
    Math.abs(rateioResults[0].hits!.storeAbsorbedFreightReais - 3.01) <= 0.01
  );
  assert.ok(
    Math.abs(rateioResults[1].hits!.storeAbsorbedFreightReais - 1.505) <= 0.01
  );
  assert.ok(
    Math.abs(rateioResults[2].hits!.storeAbsorbedFreightReais - 1.0033) <= 0.01
  );
  assert.ok(rateioResults[1].profitReais > rateioResults[0].profitReais);
  assert.ok(rateioResults[2].profitReais > rateioResults[1].profitReais);

  // 5b. Taxa igual, inferior e superior ao custo real (custo = R$ 8,00)
  const simEqual = computeChannelSimulation({
    channel: 'ifood',
    product,
    snapshot,
    cfiConfig,
    options: {
      ...applyPromoSelection({ ...base, deliveryCostPaid: 8.0 }, 'ifood_hits'),
      hitsFreightMode: 'custom_fee',
      hitsCustomDeliveryFee: 8.0,
      simulatedProductPrice: 32.13,
    },
  });
  assert.equal(simEqual.hits?.storeAbsorbedFreightPerOrder, 0);
  assert.equal(simEqual.hits?.freightSurplusPerOrder, 0);

  const simInferior = computeChannelSimulation({
    channel: 'ifood',
    product,
    snapshot,
    cfiConfig,
    options: {
      ...applyPromoSelection({ ...base, deliveryCostPaid: 8.0 }, 'ifood_hits'),
      hitsFreightMode: 'custom_fee',
      hitsCustomDeliveryFee: 5.0, // inferior em R$ 3,00
      simulatedProductPrice: 32.13,
    },
  });
  assert.equal(simInferior.hits?.storeAbsorbedFreightPerOrder, 3.0);
  assert.equal(simInferior.hits?.freightSurplusPerOrder, 0);
  assert.ok(simInferior.profitReais < simEqual.profitReais);
  assert.ok(simInferior.hits!.deliveryConsultant.profitGainIfRecommendedReais > 0);

  const simSuperior = computeChannelSimulation({
    channel: 'ifood',
    product,
    snapshot,
    cfiConfig,
    options: {
      ...applyPromoSelection({ ...base, deliveryCostPaid: 6.0 }, 'ifood_hits'),
      hitsFreightMode: 'custom_fee',
      hitsCustomDeliveryFee: 9.0, // superior em R$ 3,00
      simulatedProductPrice: 32.13,
    },
  });
  assert.equal(simSuperior.hits?.freightSurplusPerOrder, 3.0);
  assert.equal(simSuperior.hits?.storeAbsorbedFreightPerOrder, 0);
  // Saldo positivo de frete NÃO pode ser somado ao lucro do produto!
  assert.equal(
    Number(simSuperior.profitReais.toFixed(4)),
    Number(simEqual.profitReais.toFixed(4))
  );

  // 5c. Entrega Parceira / Full (comissão contratual >= 23%)
  const simPartner = computeChannelSimulation({
    channel: 'ifood',
    product,
    snapshot,
    cfiConfig,
    options: {
      ...applyPromoSelection({ ...base, deliveryMode: 'partner', deliveryCostPaid: 0 }, 'ifood_hits'),
      commissionPctOverride: 23,
    },
  });
  assert.equal(simPartner.commissionPct, 23);
  assert.equal(simPartner.freightChargedToCustomer, 0);
  assert.ok(simPartner.productPrice > simStoreReaisPriceRef());
  assert.ok(Math.abs(simPartner.profitReais - 4.0) <= 0.01);

  function simStoreReaisPriceRef() {
    return computeChannelSimulation({
      channel: 'ifood',
      product,
      snapshot,
      cfiConfig,
      options: applyPromoSelection({ ...base, deliveryCostPaid: 6.99 }, 'ifood_hits'),
    }).productPrice;
  }
});

test('6. Conciliação completa com o extrato (tolerância máxima R$ 0,01)', () => {
  const { product, cfiConfig, platformConfig, snapshot } = makeFixtures(10, 20);
  const base = {
    ...createDefaultSimOptions('ifood', snapshot, platformConfig),
    hitsFreightSubsidyPolicy: 'confirmed_credit' as const,
  };

  const sim = computeChannelSimulation({
    channel: 'ifood',
    product,
    snapshot,
    cfiConfig,
    options: {
      ...applyPromoSelection({ ...base, deliveryCostPaid: 10.0 }, 'ifood_hits'),
      hitsFreightMode: 'store_absorbs_excess',
      hitsItemsPerOrder: 2,
    },
  });

  const hits = sim.hits!;
  // Conciliação passo a passo dos 4 blocos (A. Venda, B. Marketplace, C. Logística, D. Operação)
  const calcAfterDisc = sim.productPrice - hits.automaticDiscount;
  assert.ok(Math.abs(calcAfterDisc - hits.productAfterDiscount) <= 0.01);
  assert.ok(Math.abs(hits.feeBaseReais - hits.productAfterDiscount) <= 0.01);

  const fees = sim.commissionReais + sim.onlinePaymentReais + sim.anticipationReais;
  assert.ok(Math.abs(fees - sim.marketplaceFeesOnProductReais) <= 0.01);
  assert.ok(Math.abs(hits.feeBaseReais - fees - hits.productNetTransferReais) <= 0.01);

  const expectedPlatformNet =
    hits.feeBaseReais -
    sim.marketplaceFeesOnProductReais +
    hits.customerFreightPaidPerOrder / hits.itemsPerOrder +
    hits.confirmedFreightCreditReais;
  assert.ok(Math.abs(hits.platformNetTransferReais - expectedPlatformNet) <= 0.01);

  const expectedNetToStore = hits.platformNetTransferReais - sim.deliveryCostPaidToCourier;
  assert.ok(Math.abs(sim.netTransferToStore - expectedNetToStore) <= 0.01);

  const expectedProfit = sim.netTransferToStore - sim.cfiReais - sim.cmvReais;
  assert.ok(Math.abs(sim.profitReais - expectedProfit) <= 0.01);
  assert.ok(Math.abs(sim.profitReais - 4.0) <= 0.01);
});

test('7. Regressão: sair do Hits restaura simulação convencional exatamente, sem mutações ou alterações oficiais', () => {
  const { product, cfiConfig, platformConfig, cmv, totalCfiCost, snapshot } = makeFixtures(10, 20);

  const beforeSnapshotJson = JSON.stringify(snapshot);
  const expectedStorePrice = calculateStorePrice(cmv, totalCfiCost, 20);
  const expectedIfoodPrice = calculateMarketplacePrice(
    expectedStorePrice,
    17.1,
    platformConfig.ifood.delivery,
    0,
    0
  );

  // Simulação convencional customizada antes do Hits
  const customConventional = {
    ...createDefaultSimOptions('ifood', snapshot, platformConfig),
    freightMode: 'charged' as const,
    freightChargedToCustomer: 7.5,
    deliveryCostPaid: 8.5,
    simulatedProductPrice: 36.4,
  };

  const beforeConv = computeChannelSimulation({
    channel: 'ifood',
    product,
    snapshot,
    cfiConfig,
    options: customConventional,
  });

  // Ativa Hits e bloqueia promoções incompatíveis
  const inHits = applyPromoSelection(customConventional, 'ifood_hits');
  assert.equal(inHits.promoType, 'ifood_hits');
  for (const incompatible of IFOOD_HITS_INCOMPATIBLE_PROMOS) {
    assert.equal(isPromoIncompatibleWithIfoodHits(incompatible), true);
    assert.equal(applyPromoSelection(inHits, incompatible).promoType, 'ifood_hits');
  }

  // Sai do Hits -> deve restaurar EXATAMENTE a simulação convencional anterior
  const afterExit = applyPromoSelection(inHits, 'none');
  const afterConv = computeChannelSimulation({
    channel: 'ifood',
    product,
    snapshot,
    cfiConfig,
    options: afterExit,
  });

  assert.equal(afterConv.hits, undefined);
  assert.equal(afterConv.productPrice, beforeConv.productPrice);
  assert.equal(afterConv.freightMode, beforeConv.freightMode);
  assert.equal(afterConv.freightChargedToCustomer, beforeConv.freightChargedToCustomer);
  assert.equal(afterConv.deliveryCostPaidToCourier, beforeConv.deliveryCostPaidToCourier);
  assert.equal(afterConv.profitReais, beforeConv.profitReais);

  // Verifica outros canais e métricas oficiais inalteradas
  assert.equal(snapshot.storePrice, expectedStorePrice);
  assert.equal(snapshot.ifood.price, expectedIfoodPrice);
  assert.equal(JSON.stringify(snapshot), beforeSnapshotJson);

  for (const otherChannel of ['loja', 'food99', 'keeta'] as const) {
    const otherSim = computeChannelSimulation({
      channel: otherChannel,
      product,
      snapshot,
      cfiConfig,
      options: createDefaultSimOptions(otherChannel, snapshot, platformConfig),
    });
    assert.equal(otherSim.hits, undefined);
  }
});

test('8. Referência do lucro da loja: praticado (igual, maior, menor, zero, negativo) vs ausência de praticado', () => {
  // Base: CMV = R$ 10,00, CFI = 30%, margem = 20% -> storePrice = R$ 20,00, profitSuggested = R$ 4,00
  // 8a. Ausência de preço praticado (fixedPriceStore = 0) -> usa sugerido (R$ 4,00)
  const noPracticed = makeFixtures(10, 20, 0);
  const simNoPracticed = computeChannelSimulation({
    channel: 'ifood',
    product: noPracticed.product,
    snapshot: noPracticed.snapshot,
    cfiConfig: noPracticed.cfiConfig,
    platformConfig: noPracticed.platformConfig,
    options: {
      ...applyPromoSelection(
        createDefaultSimOptions('ifood', noPracticed.snapshot, noPracticed.platformConfig),
        'ifood_hits'
      ),
      hitsFreightSubsidyPolicy: 'confirmed_credit',
    },
  });
  assert.equal(simNoPracticed.hits?.storeReferenceSource, 'suggested');
  assert.equal(simNoPracticed.hits?.storeReferencePrice, 20.0);
  assert.ok(Math.abs((simNoPracticed.hits?.storeReferenceProfitReais ?? 0) - 4.0) <= 0.01);
  assert.ok(Math.abs(simNoPracticed.profitReais - 4.0) <= 0.01);

  // 8b. Preço praticado igual ao sugerido (R$ 20,00) -> lucro R$ 4,00
  const eqPracticed = makeFixtures(10, 20, 20.0);
  const simEq = computeChannelSimulation({
    channel: 'ifood',
    product: eqPracticed.product,
    snapshot: eqPracticed.snapshot,
    cfiConfig: eqPracticed.cfiConfig,
    platformConfig: eqPracticed.platformConfig,
    options: {
      ...applyPromoSelection(
        createDefaultSimOptions('ifood', eqPracticed.snapshot, eqPracticed.platformConfig),
        'ifood_hits'
      ),
      hitsFreightSubsidyPolicy: 'confirmed_credit',
    },
  });
  assert.equal(simEq.hits?.storeReferenceSource, 'practiced');
  assert.equal(simEq.hits?.storeReferenceStatus, 'profit');
  assert.ok(Math.abs(simEq.profitReais - 4.0) <= 0.01);

  // 8c. Preço praticado MAIOR que o sugerido (R$ 26,00 -> lucro praticado = 26 - 10 - 7,80 = R$ 8,20)
  const higherPracticed = makeFixtures(10, 20, 26.0);
  const simHigher = computeChannelSimulation({
    channel: 'ifood',
    product: higherPracticed.product,
    snapshot: higherPracticed.snapshot,
    cfiConfig: higherPracticed.cfiConfig,
    platformConfig: higherPracticed.platformConfig,
    options: {
      ...applyPromoSelection(
        createDefaultSimOptions('ifood', higherPracticed.snapshot, higherPracticed.platformConfig),
        'ifood_hits'
      ),
      hitsFreightSubsidyPolicy: 'confirmed_credit',
    },
  });
  assert.equal(simHigher.hits?.storeReferenceSource, 'practiced');
  assert.equal(simHigher.hits?.storeReferencePrice, 26.0);
  assert.ok(Math.abs((simHigher.hits?.storeReferenceProfitReais ?? 0) - 8.2) <= 0.01);
  assert.ok(Math.abs(simHigher.profitReais - 8.2) <= 0.01);
  assert.equal(simHigher.hits?.commercialComparison.storeReferencePrice, 26.0);

  // 8d. Preço praticado MENOR que o sugerido, ainda positivo (R$ 18,00 -> lucro = 18 - 10 - 5,40 = R$ 2,60)
  const lowerPracticed = makeFixtures(10, 20, 18.0);
  const simLower = computeChannelSimulation({
    channel: 'ifood',
    product: lowerPracticed.product,
    snapshot: lowerPracticed.snapshot,
    cfiConfig: lowerPracticed.cfiConfig,
    platformConfig: lowerPracticed.platformConfig,
    options: {
      ...applyPromoSelection(
        createDefaultSimOptions('ifood', lowerPracticed.snapshot, lowerPracticed.platformConfig),
        'ifood_hits'
      ),
      hitsFreightSubsidyPolicy: 'confirmed_credit',
    },
  });
  assert.equal(simLower.hits?.storeReferenceSource, 'practiced');
  assert.equal(simLower.hits?.storeReferenceStatus, 'profit');
  assert.ok(Math.abs((simLower.hits?.storeReferenceProfitReais ?? 0) - 2.6) <= 0.01);
  assert.ok(Math.abs(simLower.profitReais - 2.6) <= 0.01);
  assert.equal(simLower.hits?.commercialComparison.storeReferencePrice, 18.0);

  // 8e. Preço praticado no ponto de equilíbrio exato (10 / 0.70 = 14.2857 -> ~14.29 -> lucro ~0)
  const zeroPracticed = makeFixtures(10, 20, 14.29);
  const simZero = computeChannelSimulation({
    channel: 'ifood',
    product: zeroPracticed.product,
    snapshot: zeroPracticed.snapshot,
    cfiConfig: zeroPracticed.cfiConfig,
    platformConfig: zeroPracticed.platformConfig,
    options: {
      ...applyPromoSelection(
        createDefaultSimOptions('ifood', zeroPracticed.snapshot, zeroPracticed.platformConfig),
        'ifood_hits'
      ),
      hitsFreightSubsidyPolicy: 'confirmed_credit',
    },
  });
  assert.equal(simZero.hits?.storeReferenceStatus, 'breakeven');
  assert.ok(simZero.hits?.storeLossAlert);
  assert.ok(!simZero.statusHeadline.toLowerCase().includes('lucro preservado'));
  assert.ok(simZero.statusHeadline.toLowerCase().includes('equilíbrio'));

  // 8f. Preço praticado com PREJUÍZO já existente na loja (R$ 12,00 -> 12 - 10 - 3,60 = -R$ 1,60)
  const lossPracticed = makeFixtures(10, 20, 12.0);
  const baseLossOpts = {
    ...applyPromoSelection(
      createDefaultSimOptions('ifood', lossPracticed.snapshot, lossPracticed.platformConfig),
      'ifood_hits'
    ),
    hitsFreightSubsidyPolicy: 'confirmed_credit' as const,
  };
  const simLoss = computeChannelSimulation({
    channel: 'ifood',
    product: lossPracticed.product,
    snapshot: lossPracticed.snapshot,
    cfiConfig: lossPracticed.cfiConfig,
    platformConfig: lossPracticed.platformConfig,
    options: baseLossOpts,
  });
  assert.equal(simLoss.hits?.storeReferenceStatus, 'loss');
  // Não esconde prejuízo com Math.max(0, ...)
  assert.ok(Math.abs((simLoss.hits?.storeReferenceProfitReais ?? 0) - -1.6) <= 0.01);
  assert.ok(simLoss.hits?.storeLossAlert);
  assert.ok(simLoss.hits.storeLossAlert!.toLowerCase().includes('prejuízo'));
  // Não afirma que Hits está preservando lucratividade
  assert.ok(!simLoss.statusHeadline.toLowerCase().includes('lucro preservado'));
  assert.ok(simLoss.statusHeadline.toLowerCase().includes('equilíbrio'));
  assert.ok(Math.abs(simLoss.profitReais) <= 0.01);
  // Apresenta preço de recuperação positivo (> equilíbrio)
  assert.ok(simLoss.hits?.recoveryRegistrationPrice && simLoss.hits.recoveryRegistrationPrice > simLoss.productPrice);
  assert.equal(
    simLoss.hits?.scenarios.some((s) => s.id === 'recovery_margin' && s.isRecommended),
    true
  );

  // Permite ao usuário definir meta positiva em reais ou percentual mesmo com loja em prejuízo
  const simLossRecoverReais = computeChannelSimulation({
    channel: 'ifood',
    product: lossPracticed.product,
    snapshot: lossPracticed.snapshot,
    cfiConfig: lossPracticed.cfiConfig,
    platformConfig: lossPracticed.platformConfig,
    options: {
      ...baseLossOpts,
      hitsProfitGoalMode: 'custom_reais',
      hitsTargetProfitReais: 5.0,
    },
  });
  assert.ok(Math.abs(simLossRecoverReais.profitReais - 5.0) <= 0.01);

  const simLossRecoverPct = computeChannelSimulation({
    channel: 'ifood',
    product: lossPracticed.product,
    snapshot: lossPracticed.snapshot,
    cfiConfig: lossPracticed.cfiConfig,
    platformConfig: lossPracticed.platformConfig,
    options: {
      ...baseLossOpts,
      hitsProfitGoalMode: 'custom_pct',
      hitsTargetProfitPct: 20,
    },
  });
  assert.ok(Math.abs(simLossRecoverPct.profitPctOnPrice - 20.0) <= 0.15);
});

test('9. Consultor de Entrega (R$ 4 / 6,99 / 7 / 10, absorção, excedente, custom_fee) e ação do botão', () => {
  const { product, cfiConfig, platformConfig, snapshot } = makeFixtures(10, 20);
  const base = {
    ...createDefaultSimOptions('ifood', snapshot, platformConfig),
    hitsFreightSubsidyPolicy: 'confirmed_credit' as const,
  };

  // 9a. Entregas R$ 4,00, 6,99, 7,00 e 10,00 com cliente pagando excedente e crédito confirmado -> custo coberto, sem recomendação desnecessária
  for (const cost of [4.0, 6.99, 7.0, 10.0]) {
    const simCovered = computeChannelSimulation({
      channel: 'ifood',
      product,
      snapshot,
      cfiConfig,
      platformConfig,
      options: {
        ...applyPromoSelection({ ...base, deliveryCostPaid: cost }, 'ifood_hits'),
        hitsFreightMode: 'customer_pays_excess',
      },
    });
    assert.equal(simCovered.hits?.deliveryConsultant.status, 'adequada');
    assert.equal(simCovered.hits?.deliveryConsultant.recommendedFreightMode, null);
    assert.equal(simCovered.hits?.deliveryConsultant.recommendedAppDeliveryFee, null);
    assert.equal(simCovered.hits?.deliveryConsultant.profitGainIfRecommendedReais, 0);
  }

  // 9b. Entrega R$ 4,00 com taxa customizada R$ 2,00 -> recomenda taxa total R$ 4,00 (NUNCA R$ 6,99!)
  const opts4Custom2 = {
    ...applyPromoSelection({ ...base, deliveryCostPaid: 4.0 }, 'ifood_hits'),
    hitsFreightMode: 'custom_fee' as const,
    hitsCustomDeliveryFee: 2.0,
  };
  const sim4Under = computeChannelSimulation({
    channel: 'ifood',
    product,
    snapshot,
    cfiConfig,
    platformConfig,
    options: opts4Custom2,
  });
  assert.equal(sim4Under.hits?.storeAbsorbedFreightPerOrder, 2.0);
  assert.equal(sim4Under.hits?.deliveryConsultant.recommendedFreightMode, 'customer_pays_excess');
  assert.equal(sim4Under.hits?.deliveryConsultant.recommendedAppDeliveryFee, 4.0);
  assert.ok(sim4Under.hits?.deliveryConsultant.tips.some((t) => t.includes('R$ 4,00') || t.includes('4,00')));

  // Aplicar recomendação para R$ 4,00 -> remove alerta, aplica modo e valor exato e recalcula preço/extrato
  const applied4 = applyRecommendedDeliveryFee(opts4Custom2, sim4Under.hits!.deliveryConsultant);
  assert.equal(applied4.hitsFreightMode, 'customer_pays_excess');
  assert.equal(applied4.hitsCustomDeliveryFee, 4.0);
  const sim4AfterApply = computeChannelSimulation({
    channel: 'ifood',
    product,
    snapshot,
    cfiConfig,
    platformConfig,
    options: applied4,
  });
  assert.equal(sim4AfterApply.hits?.appDeliveryFeePerOrder, 4.0);
  assert.equal(sim4AfterApply.hits?.confirmedFreightCreditPerOrder, 4.0);
  assert.equal(sim4AfterApply.hits?.customerFreightPaidPerOrder, 0);
  assert.equal(sim4AfterApply.hits?.storeAbsorbedFreightPerOrder, 0);
  assert.ok(sim4AfterApply.productPrice < sim4Under.productPrice);
  assert.equal(sim4AfterApply.hits?.deliveryConsultant.status, 'adequada');
  assert.equal(sim4AfterApply.hits?.deliveryConsultant.recommendedFreightMode, null);

  // 9c. Entrega R$ 10,00 com loja absorvendo excedente -> recomenda taxa TOTAL R$ 10,00 (não R$ 3,01)
  const opts10Absorb = {
    ...applyPromoSelection({ ...base, deliveryCostPaid: 10.0 }, 'ifood_hits'),
    hitsFreightMode: 'store_absorbs_excess' as const,
  };
  const sim10Absorb = computeChannelSimulation({
    channel: 'ifood',
    product,
    snapshot,
    cfiConfig,
    platformConfig,
    options: opts10Absorb,
  });
  assert.equal(sim10Absorb.hits?.storeAbsorbedFreightPerOrder, 3.01);
  assert.equal(sim10Absorb.hits?.deliveryConsultant.recommendedFreightMode, 'customer_pays_excess');
  assert.equal(sim10Absorb.hits?.deliveryConsultant.recommendedAppDeliveryFee, 10.0);
  assert.equal(sim10Absorb.hits?.deliveryConsultant.profitGainIfRecommendedReais, 3.01);

  // Simular clique no botão "Aplicar taxa recomendada" (modo automático e modo manual)
  const applied10 = applyRecommendedDeliveryFee(opts10Absorb, sim10Absorb.hits!.deliveryConsultant);
  assert.equal(applied10.hitsFreightMode, 'customer_pays_excess');
  assert.equal(applied10.hitsCustomDeliveryFee, 10.0);
  const sim10AfterApply = computeChannelSimulation({
    channel: 'ifood',
    product,
    snapshot,
    cfiConfig,
    platformConfig,
    options: applied10,
  });
  assert.equal(sim10AfterApply.hits?.appDeliveryFeePerOrder, 10.0);
  assert.equal(sim10AfterApply.hits?.customerFreightPaidPerOrder, 3.01);
  assert.equal(sim10AfterApply.hits?.storeAbsorbedFreightPerOrder, 0);
  assert.ok(sim10AfterApply.productPrice < sim10Absorb.productPrice);
  assert.ok(!sim10AfterApply.hits?.summaryDescription.includes('loja absorve'));
  assert.equal(sim10AfterApply.hits?.deliveryConsultant.status, 'adequada');
  assert.equal(sim10AfterApply.hits?.deliveryConsultant.recommendedFreightMode, null);

  // Com preço manual travado, aplicar recomendação aumenta o lucro líquido exatamente pelo valor recuperado
  const opts10Manual = { ...opts10Absorb, simulatedProductPrice: 32.13 };
  const sim10ManualBefore = computeChannelSimulation({
    channel: 'ifood',
    product,
    snapshot,
    cfiConfig,
    platformConfig,
    options: opts10Manual,
  });
  const sim10ManualAfter = computeChannelSimulation({
    channel: 'ifood',
    product,
    snapshot,
    cfiConfig,
    platformConfig,
    options: applyRecommendedDeliveryFee(opts10Manual, sim10ManualBefore.hits!.deliveryConsultant),
  });
  // Com preço manual travado, aplicar recomendação recupera +R$ 3,01 no repasse e +R$ 3,01 * (1 - CFI) no lucro
  assert.ok(
    Math.abs(sim10ManualAfter.netTransferToStore - sim10ManualBefore.netTransferToStore - 3.01) <= 0.01
  );
  assert.ok(
    Math.abs(sim10ManualAfter.profitReais - sim10ManualBefore.profitReais - 3.01 * (1 - 0.3)) <= 0.01
  );
  assert.equal(sim10ManualAfter.hits?.deliveryConsultant.status, 'adequada');

  // 9d. Taxa customizada igual (R$ 8,00) e superior (R$ 9,00 sobre R$ 6,00) -> não exibe recomendação desnecessária
  const customEq = buildDeliveryConsultantAdvice({
    freight: calculateIfoodHitsFreightBreakdown({
      deliveryCostPaid: 8.0,
      freightMode: 'custom_fee',
      customDeliveryFee: 8.0,
      subsidyPolicy: 'confirmed_credit',
    }),
    profitReais: 4.0,
    targetStoreProfitReais: 4.0,
    commissionPct: 12,
    ownCommissionPct: 12,
    recommendedPriceCurrentDelivery: 32.13,
    recommendedPriceOptimalDelivery: 32.13,
  });
  assert.equal(customEq.status, 'adequada');
  assert.equal(customEq.recommendedFreightMode, null);

  const customSup = buildDeliveryConsultantAdvice({
    freight: calculateIfoodHitsFreightBreakdown({
      deliveryCostPaid: 6.0,
      freightMode: 'custom_fee',
      customDeliveryFee: 9.0,
      subsidyPolicy: 'confirmed_credit',
    }),
    profitReais: 4.0,
    targetStoreProfitReais: 4.0,
    commissionPct: 12,
    ownCommissionPct: 12,
    recommendedPriceCurrentDelivery: 32.13,
    recommendedPriceOptimalDelivery: 32.13,
  });
  assert.equal(customSup.status, 'atencao');
  assert.equal(customSup.recommendedFreightMode, null);
  assert.equal(customSup.profitGainIfRecommendedReais, 0);
});

test('10. Rateio completo dos 5 valores de frete e identidade de conciliação financeira com saldo positivo', () => {
  const { product, cfiConfig, platformConfig, snapshot } = makeFixtures(10, 20);
  const base = {
    ...createDefaultSimOptions('ifood', snapshot, platformConfig),
    hitsFreightSubsidyPolicy: 'confirmed_credit' as const,
  };

  // Caso A: Rateio 1, 2, 3, 4 itens quando há saldo positivo de frete (taxa app R$ 9,00, custo R$ 6,00)
  for (const n of [1, 2, 3, 4]) {
    const f = calculateIfoodHitsFreightBreakdown({
      deliveryCostPaid: 6.0,
      freightMode: 'custom_fee',
      customDeliveryFee: 9.0,
      itemsPerOrder: n,
      subsidyPolicy: 'confirmed_credit',
    });
    assert.ok(Math.abs(f.courierCost - 6.0 / n) <= 1e-6);
    assert.ok(Math.abs(f.consumerFreightBenefit - 6.99 / n) <= 1e-4);
    assert.ok(Math.abs(f.confirmedFreightCredit - 6.99 / n) <= 1e-4);
    assert.ok(Math.abs(f.freightSubsidy - 6.99 / n) <= 1e-4);
    assert.ok(Math.abs(f.customerFreightPaid - 2.01 / n) <= 1e-4);
    assert.equal(f.storeAbsorbedFreight, 0);
    assert.ok(Math.abs(f.freightSurplus - 3.0 / n) <= 1e-6);

    const sim = computeChannelSimulation({
      channel: 'ifood',
      product,
      snapshot,
      cfiConfig,
      platformConfig,
      options: {
        ...applyPromoSelection({ ...base, deliveryCostPaid: 6.0 }, 'ifood_hits'),
        hitsFreightMode: 'custom_fee',
        hitsCustomDeliveryFee: 9.0,
        hitsItemsPerOrder: n === 1 ? null : n,
      },
    });
    const hits = sim.hits!;
    // Identidade com saldo de frete separado:
    // Repasse da plataforma - saldo positivo de frete (separado) - custo do entregador = netTransferToStore
    const left = hits.platformNetTransferReais - hits.freightSurplusReais - sim.deliveryCostPaidToCourier;
    assert.ok(Math.abs(left - sim.netTransferToStore) <= 0.01);
    // Saldo positivo de frete não inflou o lucro do produto (permanece R$ 4,00)
    assert.ok(Math.abs(sim.profitReais - 4.0) <= 0.01);
  }
});

test('11. Verificação de taxas contratuais: zero explícito vs ausente/desconhecido sem inventar taxas', () => {
  // 11a. Zero explícito na antecipação (ex: repasse em 30 dias = 0%) NÃO é tratado como dado ausente quando subsídio está confirmado
  const zeroAnticPlat: PlatformConfig = {
    ifood: { fee: 12, onlinePayment: 3.2, anticipation: 0, delivery: 10, ciValue: 5 },
    food99: { fee: 8.9, onlinePayment: 3.2, anticipation: 1.9, delivery: 5 },
    keeta: { fee: 9.9, onlinePayment: 3.2, anticipation: 0, delivery: 4.5 },
  };
  const prod = {
    id: 'p-zero-antic',
    name: 'Burger 30 dias',
    category: 'Burgers',
    ingredients: [],
    fixedPriceStore: 0,
    order: 1,
    pricing: { profitMargin: 20 },
  } as Product;
  const cfiCfg: CfiConfig = {
    debitTax: 1.5,
    creditTax: 3.5,
    voucherTax: 0,
    tax: 6,
    royalties: 0,
    marketing: 0,
    profitMargin: 20,
  };
  const snapValidZero = computeProductPricingSnapshot(prod, 10, 30, zeroAnticPlat);
  const simValidZero = computeChannelSimulation({
    channel: 'ifood',
    product: prod,
    snapshot: snapValidZero,
    cfiConfig: cfiCfg,
    platformConfig: zeroAnticPlat,
    options: {
      ...applyPromoSelection(
        createDefaultSimOptions('ifood', snapValidZero, zeroAnticPlat),
        'ifood_hits'
      ),
      hitsFreightSubsidyPolicy: 'confirmed_credit',
    },
  });
  assert.equal(simValidZero.hits?.isEstimateOnly, false);
  assert.equal(simValidZero.hits?.missingContractualData.length, 0);
  assert.ok(simValidZero.hits?.recommendedRegistrationPrice !== null);

  // 11b. Taxa de pagamento online ausente (undefined) -> identifica exatamente o dado faltante e marca como estimativa
  const missingOnlinePlat = {
    ifood: { fee: 12, onlinePayment: undefined as unknown as number, anticipation: 1.9, delivery: 10, ciValue: 5 },
    food99: { fee: 8.9, onlinePayment: 3.2, anticipation: 1.9, delivery: 5 },
    keeta: { fee: 9.9, onlinePayment: 3.2, anticipation: 0, delivery: 4.5 },
  } as PlatformConfig;
  const snapMissingOnline = computeProductPricingSnapshot(prod, 10, 30, missingOnlinePlat);
  const simMissingOnline = computeChannelSimulation({
    channel: 'ifood',
    product: prod,
    snapshot: snapMissingOnline,
    cfiConfig: cfiCfg,
    platformConfig: missingOnlinePlat,
    options: applyPromoSelection(
      createDefaultSimOptions('ifood', snapMissingOnline, missingOnlinePlat),
      'ifood_hits'
    ),
  });
  assert.equal(simMissingOnline.hits?.isEstimateOnly, true);
  assert.equal(simMissingOnline.hits?.recommendedRegistrationPrice, null);
  assert.ok(
    simMissingOnline.hits?.missingContractualData.some((m) =>
      m.toLowerCase().includes('pagamento online')
    )
  );
  assert.ok(simMissingOnline.statusHeadline.toLowerCase().includes('estimativa'));

  // 11c. Modalidade de entrega não definida ('none') + custo ausente sem fallback -> identifica ambos os dados faltantes
  const missingDeliveryPlat = {
    ...zeroAnticPlat,
    ifood: { ...zeroAnticPlat.ifood, delivery: undefined as unknown as number },
  } as PlatformConfig;
  const snapNoDelivery = computeProductPricingSnapshot(prod, 10, 30, missingDeliveryPlat);
  const simNoDelivery = computeChannelSimulation({
    channel: 'ifood',
    product: prod,
    snapshot: snapNoDelivery,
    cfiConfig: cfiCfg,
    platformConfig: missingDeliveryPlat,
    options: {
      ...applyPromoSelection(
        createDefaultSimOptions('ifood', snapNoDelivery, missingDeliveryPlat),
        'ifood_hits'
      ),
      deliveryMode: 'none',
      deliveryCostPaid: undefined as unknown as number,
    },
  });
  assert.equal(simNoDelivery.hits?.isEstimateOnly, true);
  assert.ok(
    simNoDelivery.hits?.missingContractualData.some((m) =>
      m.toLowerCase().includes('modalidade de entrega')
    )
  );
  assert.ok(
    simNoDelivery.hits?.missingContractualData.some((m) =>
      m.toLowerCase().includes('custo da entrega')
    )
  );

  // 11d. Todas as taxas zeradas (0 + 0 + 0) -> marca como estimativa, não como recomendação definitiva
  const allZeroPlat: PlatformConfig = {
    ifood: { fee: 0, onlinePayment: 0, anticipation: 0, delivery: 10, ciValue: 5 },
    food99: { fee: 8.9, onlinePayment: 3.2, anticipation: 1.9, delivery: 5 },
    keeta: { fee: 9.9, onlinePayment: 3.2, anticipation: 0, delivery: 4.5 },
  };
  const snapAllZero = computeProductPricingSnapshot(prod, 10, 30, allZeroPlat);
  const simAllZero = computeChannelSimulation({
    channel: 'ifood',
    product: prod,
    snapshot: snapAllZero,
    cfiConfig: cfiCfg,
    platformConfig: allZeroPlat,
    options: applyPromoSelection(
      createDefaultSimOptions('ifood', snapAllZero, allZeroPlat),
      'ifood_hits'
    ),
  });
  assert.equal(simAllZero.hits?.isEstimateOnly, true);
  assert.equal(simAllZero.hits?.recommendedRegistrationPrice, null);
  assert.ok(simAllZero.statusHeadline.toLowerCase().includes('estimativa'));
});

test('12. Entrega de R$ 4,00: crédito confirmado vs benefício sem crédito à loja vs regra não informada (estimativa)', () => {
  const { product, cfiConfig, platformConfig, snapshot } = makeFixtures(10, 20);
  const base = createDefaultSimOptions('ifood', snapshot, platformConfig);

  // 12a. Padrão inicial sem confirmação de regra -> 'unconfirmed_rule' (estimativa conservadora, nunca afirma cobertura)
  assert.equal(base.hitsFreightSubsidyPolicy, 'unconfirmed_rule');
  const simUnconfirmed = computeChannelSimulation({
    channel: 'ifood',
    product,
    snapshot,
    cfiConfig,
    platformConfig,
    options: applyPromoSelection({ ...base, deliveryCostPaid: 4.0 }, 'ifood_hits'),
  });
  assert.equal(simUnconfirmed.hits?.freightSubsidyPolicy, 'unconfirmed_rule');
  assert.equal(simUnconfirmed.hits?.consumerFreightBenefitPerOrder, 4.0);
  assert.equal(simUnconfirmed.hits?.confirmedFreightCreditPerOrder, 0);
  assert.equal(simUnconfirmed.hits?.storeAbsorbedFreightPerOrder, 4.0);
  assert.equal(simUnconfirmed.hits?.isEstimateOnly, true);
  assert.equal(simUnconfirmed.hits?.recommendedRegistrationPrice, null);
  assert.equal(simUnconfirmed.hits?.deliveryConsultant.recommendedFreightMode, null);
  assert.equal(simUnconfirmed.hits?.deliveryConsultant.profitGainIfRecommendedReais, 0);
  assert.ok(!simUnconfirmed.hits?.deliveryConsultant.summary.toLowerCase().includes('100% coberta'));
  assert.ok(simUnconfirmed.statusHeadline.toLowerCase().includes('estimativa'));

  // 12b. Benefício concedido ao consumidor SEM crédito confirmado para a loja -> loja absorve R$ 4,00 e preço sobe para proteger margem
  const simNoCredit = computeChannelSimulation({
    channel: 'ifood',
    product,
    snapshot,
    cfiConfig,
    platformConfig,
    options: {
      ...applyPromoSelection({ ...base, deliveryCostPaid: 4.0 }, 'ifood_hits'),
      hitsFreightSubsidyPolicy: 'consumer_benefit_no_store_credit',
    },
  });
  assert.equal(simNoCredit.hits?.freightSubsidyPolicy, 'consumer_benefit_no_store_credit');
  assert.equal(simNoCredit.hits?.consumerFreightBenefitPerOrder, 4.0);
  assert.equal(simNoCredit.hits?.confirmedFreightCreditPerOrder, 0);
  assert.equal(simNoCredit.hits?.customerFreightPaidPerOrder, 0);
  assert.equal(simNoCredit.hits?.storeAbsorbedFreightPerOrder, 4.0);
  assert.equal(simNoCredit.hits?.isEstimateOnly, false);
  // Preço sugerido compensa integralmente os R$ 4,00 absorvidos para manter o lucro de R$ 4,00
  assert.ok(Math.abs(simNoCredit.profitReais - 4.0) <= 0.01);
  // Consultor NÃO recomenda falsa recuperação via taxa de R$ 4,00 no app
  assert.equal(simNoCredit.hits?.deliveryConsultant.recommendedFreightMode, null);
  assert.equal(simNoCredit.hits?.deliveryConsultant.profitGainIfRecommendedReais, 0);

  // 12c. Crédito de subsídio CONFIRMADO e repassado à loja -> R$ 4,00 creditado à loja, R$ 0,00 absorvido e preço menor
  const simConfirmed = computeChannelSimulation({
    channel: 'ifood',
    product,
    snapshot,
    cfiConfig,
    platformConfig,
    options: {
      ...applyPromoSelection({ ...base, deliveryCostPaid: 4.0 }, 'ifood_hits'),
      hitsFreightSubsidyPolicy: 'confirmed_credit',
    },
  });
  assert.equal(simConfirmed.hits?.freightSubsidyPolicy, 'confirmed_credit');
  assert.equal(simConfirmed.hits?.consumerFreightBenefitPerOrder, 4.0);
  assert.equal(simConfirmed.hits?.confirmedFreightCreditPerOrder, 4.0);
  assert.equal(simConfirmed.hits?.storeAbsorbedFreightPerOrder, 0);
  assert.equal(simConfirmed.hits?.isEstimateOnly, false);
  assert.ok(Math.abs(simConfirmed.profitReais - 4.0) <= 0.01);
  assert.ok(simConfirmed.productPrice < simNoCredit.productPrice);
  assert.equal(simConfirmed.hits?.deliveryConsultant.status, 'adequada');

  // 12d. Entrega R$ 10,00 sem crédito à loja: alternar de store_absorbs_excess para customer_pays_excess economiza R$ 3,01 (excedente), mantendo R$ 6,99 absorvidos
  const sim10NoCreditAbsorb = computeChannelSimulation({
    channel: 'ifood',
    product,
    snapshot,
    cfiConfig,
    platformConfig,
    options: {
      ...applyPromoSelection({ ...base, deliveryCostPaid: 10.0 }, 'ifood_hits'),
      hitsFreightSubsidyPolicy: 'consumer_benefit_no_store_credit',
      hitsFreightMode: 'store_absorbs_excess',
    },
  });
  assert.equal(sim10NoCreditAbsorb.hits?.storeAbsorbedFreightPerOrder, 10.0);
  assert.equal(sim10NoCreditAbsorb.hits?.deliveryConsultant.recommendedFreightMode, 'customer_pays_excess');
  assert.equal(sim10NoCreditAbsorb.hits?.deliveryConsultant.recommendedAppDeliveryFee, 10.0);
  assert.equal(sim10NoCreditAbsorb.hits?.deliveryConsultant.profitGainIfRecommendedReais, 3.01);
  const applied10NoCredit = applyRecommendedDeliveryFee(
    {
      ...applyPromoSelection({ ...base, deliveryCostPaid: 10.0 }, 'ifood_hits'),
      hitsFreightSubsidyPolicy: 'consumer_benefit_no_store_credit',
      hitsFreightMode: 'store_absorbs_excess',
    },
    sim10NoCreditAbsorb.hits!.deliveryConsultant
  );
  const sim10NoCreditAfter = computeChannelSimulation({
    channel: 'ifood',
    product,
    snapshot,
    cfiConfig,
    platformConfig,
    options: applied10NoCredit,
  });
  assert.equal(sim10NoCreditAfter.hits?.customerFreightPaidPerOrder, 3.01);
  assert.equal(sim10NoCreditAfter.hits?.storeAbsorbedFreightPerOrder, 6.99);
});

test('13. Cenário de referência Carreirinho: R$ 18,16, cupom R$ 5,00, 13,16, taxas 17,2%, CFI 20,8%, CMV R$ 3,70, lucro ~R$ 4,92/4,93', () => {
  const carreirinhoProduct: Product = deepFreeze({
    id: 'carreirinho-ref',
    name: 'Carreirinho',
    category: 'Burgers',
    ingredients: [],
    fixedPriceStore: 10.89,
    order: 1,
    pricing: { profitMargin: 45.2 },
  });
  const carreirinhoCfi: CfiConfig = deepFreeze({
    debitTax: 1.5,
    creditTax: 3.5,
    voucherTax: 0,
    tax: 6,
    royalties: 5,
    marketing: 7.3,
    profitMargin: 45.2,
  });
  const carreirinhoPlat: PlatformConfig = deepFreeze({
    ifood: {
      fee: 12,
      onlinePayment: 3.2,
      anticipation: 2.0,
      delivery: 0,
      ciValue: 5,
    },
    food99: { fee: 8.9, onlinePayment: 3.2, anticipation: 1.9, delivery: 5 },
    keeta: { fee: 9.9, onlinePayment: 3.2, anticipation: 0, delivery: 4.5 },
  });

  const cmv = 3.7;
  const totalCfiCost = 20.8;
  const snap = deepFreeze(
    computeProductPricingSnapshot(carreirinhoProduct, cmv, totalCfiCost, carreirinhoPlat)
  );
  // Confere lucro praticado na loja (R$ 10,89 -> 10,89 * (1 - 0,208) - 3,70 = R$ 4,92488 ~ R$ 4,92)
  assert.ok(Math.abs(snap.practicedProfitReais - 4.92488) <= 0.005);

  const base = createDefaultSimOptions('ifood', snap, carreirinhoPlat);

  // 13a. Simulação exatamente com preço cadastrado R$ 18,16
  const simManual = computeChannelSimulation({
    channel: 'ifood',
    product: carreirinhoProduct,
    snapshot: snap,
    cfiConfig: carreirinhoCfi,
    platformConfig: carreirinhoPlat,
    options: {
      ...applyPromoSelection({ ...base, deliveryCostPaid: 0 }, 'ifood_hits'),
      hitsFreightSubsidyPolicy: 'confirmed_credit',
      simulatedProductPrice: 18.16,
    },
  });
  const hitsM = simManual.hits!;
  assert.equal(simManual.productPrice, 18.16);
  assert.equal(hitsM.automaticDiscount, 5.0);
  assert.ok(Math.abs(hitsM.productAfterDiscount - 13.16) <= 1e-6);
  assert.ok(Math.abs(hitsM.feeBaseReais - 13.16) <= 1e-6);

  // Base única das taxas do marketplace (17,2% sobre R$ 13,16)
  assert.ok(Math.abs(simManual.commissionReais - 13.16 * 0.12) <= 1e-6);
  assert.ok(Math.abs(simManual.onlinePaymentReais - 13.16 * 0.032) <= 1e-6);
  assert.ok(Math.abs(simManual.anticipationReais - 13.16 * 0.02) <= 1e-6);
  assert.ok(Math.abs(hitsM.productNetTransferReais - 10.89648) <= 1e-5);

  // Base única do CFI (20,8% sobre repasse de ~R$ 10,90) + representatividade distinta sobre R$ 18,16 (~12,48%)
  assert.ok(Math.abs(hitsM.cfiBaseReais - 10.89648) <= 1e-5);
  assert.ok(Math.abs(simManual.cfiReais - 2.266468) <= 1e-4);
  assert.equal(simManual.totalCfiCostPct, 20.8);
  assert.ok(Math.abs(hitsM.cfiPctOnRegistrationPrice - (simManual.cfiReais / 18.16) * 100) <= 1e-6);
  assert.ok(Math.abs(hitsM.cfiPctOnRegistrationPrice - 12.48) <= 0.02);

  // Lucro líquido final concilia exatamente (~R$ 4,93 no preço 18,16 e <= R$ 0,01 da referência R$ 4,92)
  assert.ok(Math.abs(simManual.profitReais - 4.93001) <= 0.001);
  assert.ok(Math.abs(simManual.profitReais - snap.practicedProfitReais) <= 0.01);

  // 13b. Precificação automática preservando o lucro praticado da loja (R$ 4,92488)
  const simAuto = computeChannelSimulation({
    channel: 'ifood',
    product: carreirinhoProduct,
    snapshot: snap,
    cfiConfig: carreirinhoCfi,
    platformConfig: carreirinhoPlat,
    options: {
      ...applyPromoSelection({ ...base, deliveryCostPaid: 0 }, 'ifood_hits'),
      hitsFreightSubsidyPolicy: 'confirmed_credit',
    },
  });
  assert.ok(simAuto.hits?.recommendedRegistrationPrice !== null);
  assert.ok(Math.abs((simAuto.hits?.recommendedRegistrationPrice ?? 0) - 18.16) <= 0.02);
  assert.ok(Math.abs(simAuto.profitReais - snap.practicedProfitReais) <= 0.01);
});

test('14. Preservação integral do motor oficial e política de subsídio apenas em sessão (sem mutação)', () => {
  const { product, cfiConfig, platformConfig, cmv, totalCfiCost, snapshot } = makeFixtures(10, 20, 22);
  const snapshotBefore = JSON.stringify(snapshot);
  const productBefore = JSON.stringify(product);
  const platformBefore = JSON.stringify(platformConfig);

  const opts = applyPromoSelection(
    createDefaultSimOptions('ifood', snapshot, platformConfig),
    'ifood_hits'
  );
  computeChannelSimulation({
    channel: 'ifood',
    product,
    snapshot,
    cfiConfig,
    platformConfig,
    options: {
      ...opts,
      hitsFreightSubsidyPolicy: 'consumer_benefit_no_store_credit',
      hitsFreightMode: 'store_absorbs_excess',
      hitsItemsPerOrder: 4,
    },
  });

  assert.equal(JSON.stringify(snapshot), snapshotBefore);
  assert.equal(JSON.stringify(product), productBefore);
  assert.equal(JSON.stringify(platformConfig), platformBefore);
  assert.equal(snapshot.storePrice, calculateStorePrice(cmv, totalCfiCost, 20));
  assert.equal(
    snapshot.ifood.price,
    calculateMarketplacePrice(snapshot.activeReferencePrice, 17.1, platformConfig.ifood.delivery, 0, 0)
  );
});

