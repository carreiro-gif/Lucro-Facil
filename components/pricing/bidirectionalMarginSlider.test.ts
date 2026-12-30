import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { CfiConfig, PlatformConfig, Product } from '../../types';
import {
  calculateStorePrice,
  computeProductPricingSnapshot,
} from './pricingCalc';
import {
  ChannelSimOptions,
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
  clampSliderVisualMargin,
} from './bidirectionalMarginCalc';
import { BidirectionalMarginSlider } from './BidirectionalMarginSlider';
import { ChannelSimulatorControls } from './ChannelSimulatorControls';
import { CHANNEL_THEMES } from './channelTheme';

const baseCfiConfig: CfiConfig = {
  debitTax: 1.5,
  creditTax: 3.5,
  voucherTax: 0,
  tax: 6,
  royalties: 0,
  marketing: 0,
  profitMargin: 20,
};

const basePlatformConfig: PlatformConfig = {
  ifood: { fee: 12, onlinePayment: 3.2, anticipation: 1.9, delivery: 8, ciValue: 5 },
  food99: { fee: 8.9, onlinePayment: 3.2, anticipation: 0, delivery: 5 },
  keeta: { fee: 9.9, onlinePayment: 3.2, anticipation: 0, delivery: 4.5 },
};

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'prod-bidir-1',
    name: 'Burger Clássico Teste',
    category: 'Burgers',
    ingredients: [],
    fixedPriceStore: 24.9,
    order: 1,
    pricing: { profitMargin: 20 },
    ...overrides,
  };
}

function runDirectSaleSimulation(params: {
  product: Product;
  cmv: number;
  cfiPct: number;
  optionsOverride?: Partial<ChannelSimOptions>;
}) {
  const snapshot = computeProductPricingSnapshot(
    params.product,
    params.cmv,
    params.cfiPct,
    basePlatformConfig
  );
  const defaultOpts = createDefaultSimOptions('loja', snapshot, basePlatformConfig);
  const options: ChannelSimOptions = {
    ...defaultOpts,
    ...params.optionsOverride,
  };
  const simulation = computeChannelSimulation({
    channel: 'loja',
    product: params.product,
    snapshot,
    cfiConfig: baseCfiConfig,
    platformConfig: basePlatformConfig,
    options,
  });
  return { snapshot, options, simulation };
}

test('1. Alterar margem atualiza preço corretamente via motor oficial', () => {
  const product = makeProduct();
  const { simulation } = runDirectSaleSimulation({
    product,
    cmv: 10,
    cfiPct: 30,
  });

  // Margem desejada 25% -> 10 / (1 - (0.30 + 0.25)) = 10 / 0.45 = 22.22
  const edit = applyDesiredMarginEdit(simulation, 25);
  assert.equal(edit.isFeasible, true);
  assert.equal(edit.activeSource, 'margin');
  assert.equal(edit.desiredMarginPct, 25);
  assert.equal(edit.nextSimulatedPrice, Number(calculateStorePrice(10, 30, 25).toFixed(2)));
  assert.equal(edit.nextSimulatedPrice, solvePriceForTargetProfitPercent(simulation, 25));
  assert.equal(edit.nextSimulatedPrice, 22.22);

  const afterSim = runDirectSaleSimulation({
    product,
    cmv: 10,
    cfiPct: 30,
    optionsOverride: { simulatedProductPrice: edit.nextSimulatedPrice },
  }).simulation;

  assert.ok(Math.abs(afterSim.profitPctOnPrice - 25) < 0.05);
});

test('2. Alterar preço atualiza margem obtida corretamente via motor oficial', () => {
  const product = makeProduct();
  const edit = applySellingPriceEdit(25, 20);
  assert.equal(edit.activeSource, 'price');
  assert.equal(edit.nextSimulatedPrice, 25);

  const { simulation } = runDirectSaleSimulation({
    product,
    cmv: 10,
    cfiPct: 30,
    optionsOverride: { simulatedProductPrice: edit.nextSimulatedPrice },
  });

  // Preço 25: CFI 30% = 7.50, CMV = 10.00 -> Lucro = 7.50 (30.00% sobre venda)
  assert.equal(Number(simulation.cfiReais.toFixed(2)), 7.5);
  assert.equal(Number(simulation.profitReais.toFixed(2)), 7.5);
  assert.equal(Number(simulation.profitPctOnPrice.toFixed(2)), 30);

  const view = buildBidirectionalMarginSnapshot({
    simulation,
    desiredMarginPct: 20,
    activeSource: 'price',
  });
  assert.equal(Number(view.obtainedMarginPct.toFixed(2)), 30);
  assert.equal(Number(view.marginDeltaPP.toFixed(2)), 10);
  assert.equal(view.deltaStatus, 'above_target');
});

test('3. Sincronização automática do lucro em reais (R$) nos dois sentidos', () => {
  const product = makeProduct();
  const { simulation } = runDirectSaleSimulation({
    product,
    cmv: 10,
    cfiPct: 30,
  });

  // Sentido A: margem 25% -> lucro esperado ~ R$ 5,55
  const byMargin = applyDesiredMarginEdit(simulation, 25);
  const simByMargin = runDirectSaleSimulation({
    product,
    cmv: 10,
    cfiPct: 30,
    optionsOverride: { simulatedProductPrice: byMargin.nextSimulatedPrice },
  }).simulation;
  assert.equal(Number(simByMargin.profitReais.toFixed(2)), 5.55);

  // Sentido B: informar lucro desejado R$ 7,50 -> preço deve ir para R$ 25,00 via motor oficial
  const byProfit = applyProfitReaisEdit(simulation, 7.5, 25);
  assert.equal(byProfit.isFeasible, true);
  assert.equal(byProfit.nextSimulatedPrice, solvePriceForTargetProfitReais(simulation, 7.5));
  assert.equal(byProfit.nextSimulatedPrice, 25);

  const simByProfit = runDirectSaleSimulation({
    product,
    cmv: 10,
    cfiPct: 30,
    optionsOverride: { simulatedProductPrice: byProfit.nextSimulatedPrice },
  }).simulation;
  assert.equal(Number(simByProfit.profitReais.toFixed(2)), 7.5);
  assert.equal(Number(simByProfit.profitPctOnPrice.toFixed(2)), 30);
});

test('4. Margem zero (0%) calcula ponto de equilíbrio unitário corretamente', () => {
  const product = makeProduct();
  const { simulation } = runDirectSaleSimulation({
    product,
    cmv: 10,
    cfiPct: 30,
  });

  const edit = applyDesiredMarginEdit(simulation, 0);
  assert.equal(edit.isFeasible, true);
  assert.equal(edit.nextSimulatedPrice, Number(calculateStorePrice(10, 30, 0).toFixed(2)));
  assert.equal(edit.nextSimulatedPrice, solvePriceForTargetProfitPercent(simulation, 0));
  assert.equal(edit.nextSimulatedPrice, 14.29);

  const simZero = runDirectSaleSimulation({
    product,
    cmv: 10,
    cfiPct: 30,
    optionsOverride: { simulatedProductPrice: edit.nextSimulatedPrice },
  }).simulation;
  assert.ok(Math.abs(simZero.profitReais) < 0.02);
  assert.ok(Math.abs(simZero.profitPctOnPrice) < 0.1);
});

test('5. Margem negativa (< 0%) preserva valor real e limita apenas visual do slider em 0%', () => {
  const product = makeProduct();
  const { simulation } = runDirectSaleSimulation({
    product,
    cmv: 10,
    cfiPct: 30,
  });

  const edit = applyDesiredMarginEdit(simulation, -10);
  assert.equal(edit.isFeasible, true);
  // 10 / (0.70 - (-0.10)) = 10 / 0.80 = 12.50
  assert.equal(edit.nextSimulatedPrice, 12.5);

  const simNeg = runDirectSaleSimulation({
    product,
    cmv: 10,
    cfiPct: 30,
    optionsOverride: { simulatedProductPrice: edit.nextSimulatedPrice },
  }).simulation;
  assert.equal(Number(simNeg.profitReais.toFixed(2)), -1.25);
  assert.equal(Number(simNeg.profitPctOnPrice.toFixed(2)), -10);

  const view = buildBidirectionalMarginSnapshot({
    simulation: simNeg,
    desiredMarginPct: -10,
    activeSource: 'margin',
  });
  assert.equal(view.desiredMarginPct, -10);
  assert.equal(view.sliderVisualValue, 0);
  assert.equal(clampSliderVisualMargin(-10), 0);
  assert.equal(view.isSliderOutOfVisualRange, true);
  assert.equal(view.deltaStatus, 'loss');
});

test('6. Margem superior a 50% preserva valor real (slider 0-100%) e bloqueia margem inviável (>= 100% - CFI)', () => {
  const product = makeProduct();
  const { simulation } = runDirectSaleSimulation({
    product,
    cmv: 10,
    cfiPct: 30,
  });

  // 55% com CFI 30% = 85% < 100% -> viável! Preço = 10 / 0.15 = 66.67
  const feasibleOver50 = applyDesiredMarginEdit(simulation, 55);
  assert.equal(feasibleOver50.isFeasible, true);
  assert.equal(feasibleOver50.nextSimulatedPrice, 66.67);

  const simOver50 = runDirectSaleSimulation({
    product,
    cmv: 10,
    cfiPct: 30,
    optionsOverride: { simulatedProductPrice: feasibleOver50.nextSimulatedPrice },
  }).simulation;
  const viewOver50 = buildBidirectionalMarginSnapshot({
    simulation: simOver50,
    desiredMarginPct: 55,
    activeSource: 'margin',
  });
  assert.equal(viewOver50.desiredMarginPct, 55);
  assert.equal(viewOver50.sliderVisualValue, 55);
  assert.equal(clampSliderVisualMargin(55), 55);
  assert.equal(viewOver50.isSliderOutOfVisualRange, false);
  assert.ok(Math.abs(viewOver50.obtainedMarginPct - 55) < 0.05);

  // 70% com CFI 30% = 100% -> matematicamente inviável, sem NaN/Infinity
  const infeasible = applyDesiredMarginEdit(simulation, 70);
  assert.equal(infeasible.isFeasible, false);
  assert.equal(infeasible.nextSimulatedPrice, null);
  assert.ok(infeasible.errorMessage && infeasible.errorMessage.includes('Inviável'));
});

test('7. Preço igual a zero (R$ 0,00) tratado com segurança sem NaN, Infinity ou loop', () => {
  const product = makeProduct();
  const edit = applySellingPriceEdit(0, 20);
  assert.equal(edit.nextSimulatedPrice, 0);

  const { simulation } = runDirectSaleSimulation({
    product,
    cmv: 10,
    cfiPct: 30,
    optionsOverride: { simulatedProductPrice: edit.nextSimulatedPrice },
  });

  assert.equal(simulation.productPrice, 0);
  assert.equal(Number.isFinite(simulation.profitReais), true);
  assert.equal(simulation.profitReais, -10);
  assert.equal(simulation.profitPctOnPrice, 0);

  const view = buildBidirectionalMarginSnapshot({
    simulation,
    desiredMarginPct: 20,
    activeSource: 'price',
  });
  assert.equal(view.sellingPrice, 0);
  assert.equal(view.obtainedMarginPct, 0);
  assert.equal(view.deltaStatus, 'loss');
  assert.equal(Number.isFinite(view.marginDeltaPP), true);
});

test('8. Valores monetários com centavos sem arredondamento prematuro antes do cálculo', () => {
  const product = makeProduct();
  // Referência com centavos: CMV 9.70, CFI 45%, preço praticado 22.99
  const priceEdit = applySellingPriceEdit(22.99, 15);
  assert.equal(priceEdit.nextSimulatedPrice, 22.99);

  const { simulation } = runDirectSaleSimulation({
    product,
    cmv: 9.7,
    cfiPct: 45,
    optionsOverride: { simulatedProductPrice: priceEdit.nextSimulatedPrice },
  });

  // 22.99 * 0.55 - 9.70 = 12.6445 - 9.70 = 2.9445 -> 12.8077...% (sem truncar antes da divisão)
  const expectedExactPct = ((22.99 * 0.55 - 9.7) / 22.99) * 100;
  assert.ok(Math.abs(simulation.profitPctOnPrice - expectedExactPct) < 1e-9);

  // Margem desejada com casas decimais (12.815%) não sofre toFixed antes do motor
  const marginEdit = applyDesiredMarginEdit(simulation, 12.815);
  assert.equal(marginEdit.desiredMarginPct, 12.815);
  assert.equal(
    marginEdit.nextSimulatedPrice,
    solvePriceForTargetProfitPercent(simulation, 12.815)
  );
});

test('9. Ausência de loops e oscilações em sequência alternada margem <-> preço <-> lucro', () => {
  const product = makeProduct();
  let currentPrice: number | null = null;
  let currentDesiredMargin = 20;

  // Passo 1: define margem 28%
  const sim1 = runDirectSaleSimulation({
    product,
    cmv: 12.35,
    cfiPct: 32,
    optionsOverride: { simulatedProductPrice: currentPrice },
  }).simulation;
  const r1 = applyDesiredMarginEdit(sim1, 28);
  assert.equal(r1.isFeasible, true);
  currentPrice = r1.nextSimulatedPrice;
  currentDesiredMargin = r1.desiredMarginPct;

  // Reaplicar a mesma margem deve gerar exatamente o mesmo preço (idempotência)
  const sim1b = runDirectSaleSimulation({
    product,
    cmv: 12.35,
    cfiPct: 32,
    optionsOverride: { simulatedProductPrice: currentPrice },
  }).simulation;
  const r1Repeat = applyDesiredMarginEdit(sim1b, currentDesiredMargin);
  assert.equal(r1Repeat.nextSimulatedPrice, currentPrice);

  // Passo 2: altera preço diretamente para 31.47 -> não altera desiredMarginPct nem oscila preço
  const r2 = applySellingPriceEdit(31.47, currentDesiredMargin);
  assert.equal(r2.desiredMarginPct, 28);
  assert.equal(r2.nextSimulatedPrice, 31.47);
  currentPrice = r2.nextSimulatedPrice;

  const sim2 = runDirectSaleSimulation({
    product,
    cmv: 12.35,
    cfiPct: 32,
    optionsOverride: { simulatedProductPrice: currentPrice },
  }).simulation;
  const snap2 = buildBidirectionalMarginSnapshot({
    simulation: sim2,
    desiredMarginPct: r2.desiredMarginPct,
    activeSource: r2.activeSource,
  });
  assert.equal(snap2.desiredMarginPct, 28);
  assert.equal(snap2.sellingPrice, 31.47);

  // Passo 3: ajusta lucro em reais -> converge no mesmo valor na segunda passagem
  const r3 = applyProfitReaisEdit(sim2, 10, currentDesiredMargin);
  assert.equal(r3.isFeasible, true);
  const sim3 = runDirectSaleSimulation({
    product,
    cmv: 12.35,
    cfiPct: 32,
    optionsOverride: { simulatedProductPrice: r3.nextSimulatedPrice },
  }).simulation;
  const r3Repeat = applyProfitReaisEdit(sim3, 10, currentDesiredMargin);
  assert.equal(r3Repeat.nextSimulatedPrice, r3.nextSimulatedPrice);
});

test('10 e 11. Preço praticado (fixedPriceStore) nunca é sobrescrito nem persistido sem ação explícita', () => {
  const originalProduct = makeProduct({
    fixedPriceStore: 24.9,
    pricing: { profitMargin: 20 },
  });
  const savedCalls: number[] = [];

  const { snapshot, options, simulation } = runDirectSaleSimulation({
    product: originalProduct,
    cmv: 10,
    cfiPct: 30,
  });

  // Simula alteração de margem e preço em sessão
  const marginEdit = applyDesiredMarginEdit(simulation, 35);
  const priceEdit = applySellingPriceEdit(39.9, marginEdit.desiredMarginPct);

  const updatedOptions: ChannelSimOptions = {
    ...options,
    simulatedProductPrice: priceEdit.nextSimulatedPrice,
  };
  const simulatedResult = computeChannelSimulation({
    channel: 'loja',
    product: originalProduct,
    snapshot,
    cfiConfig: baseCfiConfig,
    platformConfig: basePlatformConfig,
    options: updatedOptions,
  });

  // Produto original e preço praticado permanecem intactos
  assert.equal(originalProduct.fixedPriceStore, 24.9);
  assert.equal(originalProduct.pricing?.profitMargin, 20);
  assert.equal(simulatedResult.practicedStorePrice, 24.9);
  assert.equal(simulatedResult.productPrice, 39.9);
  assert.equal(savedCalls.length, 0);

  // Renderização com callback explícito não dispara persistência automática
  const html = ReactDOMServer.renderToStaticMarkup(
    React.createElement(BidirectionalMarginSlider, {
      channel: 'loja',
      productId: originalProduct.id,
      simulation: simulatedResult,
      theme: CHANNEL_THEMES.loja,
      targetMarginPct: 20,
      hasCustomSimulatedPrice: true,
      onChangeSimulatedPrice: () => {},
      onSavePracticedStorePrice: (p: number) => savedCalls.push(p),
    })
  );
  assert.equal(savedCalls.length, 0);
  assert.ok(html.includes('Salvar'));
  assert.ok(html.includes('24,90'));
});

test('12. Motor oficial + renderização UI com ContextualHelp, base explícita e zero termos proibidos', () => {
  const product = makeProduct({ fixedPriceStore: 22.99 });
  const { snapshot, options, simulation } = runDirectSaleSimulation({
    product,
    cmv: 9.7,
    cfiPct: 45,
    optionsOverride: { simulatedProductPrice: 22.99 },
  });

  // Renderiza ChannelSimulatorControls na Venda Direta ('loja')
  const storeControlsHtml = ReactDOMServer.renderToStaticMarkup(
    React.createElement(ChannelSimulatorControls, {
      channel: 'loja',
      productId: product.id,
      snapshot,
      platformConfig: basePlatformConfig,
      options,
      simulation,
      theme: CHANNEL_THEMES.loja,
      targetMarginPct: 20,
      onUpdateOptions: () => {},
      onResetSimulation: () => {},
      onSavePracticedStorePrice: () => {},
    })
  );

  for (const requiredId of [
    'bidirectional-margin-slider',
    'bidirectional-margin-delta',
    'bidirectional-obtained-margin-value',
    'loja-help-bidirectional-header',
    'loja-help-simulated-price',
    'loja-help-official-table-price',
    'loja-help-practiced-saved',
    'loja-help-margin-slider',
    'loja-help-desired-margin-input',
    'loja-help-obtained-margin',
    'loja-help-margin-delta',
    'loja-help-profit-reais-input',
    'loja-help-composition-bar',
  ]) {
    assert.ok(
      storeControlsHtml.includes(requiredId),
      `Faltando marcador ${requiredId} na venda direta`
    );
  }
  assert.ok(storeControlsHtml.includes('Base: % sobre o preço de venda (Venda Direta)'));
  // Na venda direta não duplica o bloco antigo desired-profit-controls
  assert.equal(storeControlsHtml.includes('desired-profit-controls'), false);

  // Em outros canais (ex: iFood convencional), mantém os controles originais preservados
  const ifoodSnapshot = computeProductPricingSnapshot(product, 9.7, 45, basePlatformConfig);
  const ifoodOpts = createDefaultSimOptions('ifood', ifoodSnapshot, basePlatformConfig);
  const ifoodSim = computeChannelSimulation({
    channel: 'ifood',
    product,
    snapshot: ifoodSnapshot,
    cfiConfig: baseCfiConfig,
    platformConfig: basePlatformConfig,
    options: ifoodOpts,
  });
  const ifoodControlsHtml = ReactDOMServer.renderToStaticMarkup(
    React.createElement(ChannelSimulatorControls, {
      channel: 'ifood',
      productId: product.id,
      snapshot: ifoodSnapshot,
      platformConfig: basePlatformConfig,
      options: ifoodOpts,
      simulation: ifoodSim,
      theme: CHANNEL_THEMES.ifood,
      targetMarginPct: 20,
      onUpdateOptions: () => {},
      onResetSimulation: () => {},
    })
  );
  assert.equal(ifoodControlsHtml.includes('bidirectional-margin-slider'), false);
  // Meta % do marketplace só no ajuste avançado recolhido (details sem open)
  assert.ok(ifoodControlsHtml.includes('advanced-profit-adjustment'));
  assert.ok(ifoodControlsHtml.includes('desired-profit-controls'));
  assert.equal(ifoodControlsHtml.includes('<details open'), false);

  // Garante ausência estrita de termos proibidos nos novos arquivos
  const files = ['bidirectionalMarginCalc.ts', 'BidirectionalMarginSlider.tsx'];
  for (const file of files) {
    const content = fs.readFileSync(
      path.resolve(process.cwd(), 'components/pricing', file),
      'utf-8'
    );
    assert.equal(/dna do lucro/i.test(content), false, `Termo proibido em ${file}`);
    assert.equal(/\bmagno\b/i.test(content), false, `Nome proibido em ${file}`);
  }
});
