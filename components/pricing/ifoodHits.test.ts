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
  calculateIfoodHitsFreightBreakdown,
  getIfoodHitsDiscountInfo,
} from './ifoodHitsCalc';
import {
  IFOOD_HITS_INCOMPATIBLE_PROMOS,
  applyPromoSelection,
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

test('1. Faixas de cupom atualizadas (até R$ 24,99 / 39,99 / 59,99 / 79,99 / acima de 79,99) e elegibilidade separada', () => {
  const cases: Array<{ price: number; discount: number; eligible: 'eligible' | 'below_min_program' | 'above_max_program' }> = [
    { price: 14.0, discount: 5.0, eligible: 'below_min_program' },
    { price: 24.99, discount: 5.0, eligible: 'eligible' },
    { price: 25.0, discount: 8.0, eligible: 'eligible' },
    { price: 39.99, discount: 8.0, eligible: 'eligible' },
    { price: 40.0, discount: 10.0, eligible: 'eligible' },
    { price: 59.99, discount: 10.0, eligible: 'eligible' },
    { price: 60.0, discount: 12.0, eligible: 'eligible' },
    { price: 79.99, discount: 12.0, eligible: 'eligible' },
    { price: 80.0, discount: 12.0, eligible: 'eligible' },
    { price: 85.0, discount: 12.0, eligible: 'above_max_program' },
    { price: 110.0, discount: 12.0, eligible: 'above_max_program' },
  ];

  for (const c of cases) {
    const info = getIfoodHitsDiscountInfo(c.price);
    assert.equal(info.hasAutomaticBracket, true);
    assert.equal(info.automaticDiscount, c.discount, `Cupom incorreto para R$ ${c.price}`);
    assert.equal(info.eligibilityStatus, c.eligible, `Elegibilidade incorreta para R$ ${c.price}`);
    assert.ok(Math.abs(info.productAfterDiscount - (c.price - c.discount)) < 1e-9);
    if (c.eligible !== 'eligible') {
      assert.ok(info.eligibilityAlert && info.eligibilityAlert.length > 0);
    } else {
      assert.equal(info.eligibilityAlert, null);
    }
  }
});

test('2. Frete Hits: R$ 0,00 / 4,00 / 6,00 / 6,99 / 7,00 / 10,00 com excedente pelo cliente e pela loja', () => {
  assert.equal(IFOOD_HITS_FREIGHT_SUBSIDY_CAP, 6.99);

  // Excedente assumido pelo cliente (regra padrão Hits)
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
    });
    assert.equal(f.freightSubsidyPerOrder, c.subsidy);
    assert.equal(f.freightExcessPerOrder, c.excess);
    assert.equal(f.customerFreightPaidPerOrder, c.customer);
    assert.equal(f.storeAbsorbedFreightPerOrder, 0);
  }

  // Excedente assumido pela loja (frete grátis total no app)
  const storeAbsorbs10 = calculateIfoodHitsFreightBreakdown({
    deliveryCostPaid: 10.0,
    freightMode: 'store_absorbs_excess',
  });
  assert.equal(storeAbsorbs10.freightSubsidyPerOrder, 6.99);
  assert.equal(storeAbsorbs10.freightExcessPerOrder, 3.01);
  assert.equal(storeAbsorbs10.customerFreightPaidPerOrder, 0);
  assert.equal(storeAbsorbs10.storeAbsorbedFreightPerOrder, 3.01);
});

test('3. Precificação automática: preservar lucro da loja, mesmo % da loja, meta % personalizada, meta R$, aumentar/reduzir e inviável', () => {
  const { product, cfiConfig, platformConfig, snapshot } = makeFixtures(10, 20);
  const base = createDefaultSimOptions('ifood', snapshot, platformConfig);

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

  // 3e. Preço para produto caro (> R$ 80,00): usa cupom de R$ 12,00 e alerta elegibilidade sem travar
  const highCmvFixtures = makeFixtures(32, 20);
  const highSim = computeChannelSimulation({
    channel: 'ifood',
    product: highCmvFixtures.product,
    snapshot: highCmvFixtures.snapshot,
    cfiConfig: highCmvFixtures.cfiConfig,
    options: applyPromoSelection(
      createDefaultSimOptions('ifood', highCmvFixtures.snapshot, highCmvFixtures.platformConfig),
      'ifood_hits'
    ),
  });
  assert.ok(highSim.productPrice > 80);
  assert.equal(highSim.hits?.automaticDiscount, 12.0);
  assert.equal(highSim.hits?.eligibilityStatus, 'above_max_program');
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

test('5. Entrega própria, Parceira/Full, rateio (1, 2, 3 produtos) e taxa igual / inferior / superior ao custo', () => {
  const { product, cfiConfig, platformConfig, snapshot } = makeFixtures(10, 20);
  const base = createDefaultSimOptions('ifood', snapshot, platformConfig);

  // 5a. Rateio por 1, 2 e 3 produtos quando loja absorve R$ 6,00 (ex: taxa app R$ 0,00 ou R$ 3,00 com custo R$ 9,00)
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
  const base = createDefaultSimOptions('ifood', snapshot, platformConfig);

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
  // Conciliação passo a passo dos 4 blocos
  const calcAfterDisc = sim.productPrice - hits.automaticDiscount;
  assert.ok(Math.abs(calcAfterDisc - hits.productAfterDiscount) <= 0.01);
  assert.ok(Math.abs(hits.feeBaseReais - hits.productAfterDiscount) <= 0.01);

  const fees = sim.commissionReais + sim.onlinePaymentReais + sim.anticipationReais;
  assert.ok(Math.abs(fees - sim.marketplaceFeesOnProductReais) <= 0.01);

  const expectedPlatformNet =
    hits.feeBaseReais -
    sim.marketplaceFeesOnProductReais +
    hits.customerFreightPaidPerOrder / hits.itemsPerOrder +
    hits.freightSubsidyReais;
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
