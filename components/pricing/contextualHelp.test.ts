import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { computeTooltipPosition } from './ContextualHelp';

test('computeTooltipPosition mantém popover dentro da tela no desktop e mobile sem cortes', () => {
  // 1. Borda esquerda no mobile (360x640)
  const leftEdge = computeTooltipPosition(
    { top: 120, bottom: 140, left: 6, right: 26, width: 20 },
    { width: 360, height: 640 },
    { width: 288, height: 140 }
  );
  assert.equal(leftEdge.left, 12);
  assert.equal(leftEdge.placement, 'bottom');
  assert.equal(leftEdge.top, 148);
  assert.ok(leftEdge.left + leftEdge.width <= 360 - 12);

  // 2. Borda direita no mobile (360x640)
  const rightEdge = computeTooltipPosition(
    { top: 120, bottom: 140, left: 330, right: 350, width: 20 },
    { width: 360, height: 640 },
    { width: 288, height: 140 }
  );
  assert.equal(rightEdge.left, 360 - 288 - 12);
  assert.ok(rightEdge.left >= 12);

  // 3. Perto da borda inferior -> inverte automaticamente para cima
  const bottomEdge = computeTooltipPosition(
    { top: 560, bottom: 580, left: 170, right: 190, width: 20 },
    { width: 360, height: 640 },
    { width: 288, height: 140 }
  );
  assert.equal(bottomEdge.placement, 'top');
  assert.equal(bottomEdge.top, 560 - 8 - 140);
  assert.ok(bottomEdge.top >= 12);

  // 4. Viewport muito estreita (280px) -> adapta largura mantendo margem lateral
  const ultraNarrow = computeTooltipPosition(
    { top: 100, bottom: 120, left: 130, right: 150, width: 20 },
    { width: 280, height: 500 },
    { width: 288, height: 140 }
  );
  assert.equal(ultraNarrow.width, 256);
  assert.equal(ultraNarrow.left, 12);
});

test('Central de Ajuda do iFood Hits contém explicações neutras e zero termos proibidos', () => {
  const files = [
    'ContextualHelp.tsx',
    'IfoodHitsConsultantPanel.tsx',
    'FinancialSummaryExtract.tsx',
    'ChannelResultPanel.tsx',
  ];

  const contents = files.map((file) =>
    fs.readFileSync(path.resolve(process.cwd(), 'components/pricing', file), 'utf-8')
  );
  const combined = contents.join('\n');

  // Termos proibidos nunca aparecem
  assert.equal(/dna do lucro/i.test(combined), false);
  assert.equal(/\bmagno\b/i.test(combined), false);

  // Acessibilidade e interação do ContextualHelp
  assert.ok(contents[0].includes('aria-expanded={isOpen}'));
  assert.ok(contents[0].includes('aria-describedby={isOpen ? tooltipId : undefined}'));
  assert.ok(contents[0].includes('role="tooltip"'));
  assert.ok(contents[0].includes("e.key === 'Escape'"));
  assert.ok(contents[0].includes('createPortal('));
  assert.ok(contents[0].includes('e.stopPropagation()'));

  // Conteúdos obrigatórios §3, §4, §5 e §6
  assert.ok(combined.includes('Exemplo: se você ganha R$ 5,00 por unidade na loja'));
  assert.ok(combined.includes('O benefício de frete grátis ao consumidor, sozinho, não comprova esse crédito.'));
  assert.ok(combined.includes('o sistema considera R$ 0,00 de crédito para sua loja e apresenta uma estimativa conservadora.'));
  assert.ok(combined.includes('Exemplo: R$ 8,00 de custo em um pedido com 2 produtos representa R$ 4,00 por produto.'));
  assert.ok(combined.includes('hits-unit-loss-alert'));
  assert.ok(combined.includes('hits-below-store-profit-alert'));
  assert.ok(combined.includes('hits-reduced-margin-alert'));
  assert.ok(combined.includes('hits-confirmed-credit-alert'));
});

test('Renderização dos painéis iFood Hits exibe todos os gatilhos ContextualHelp e alertas sem erros de execução', async () => {
  const React = await import('react');
  const ReactDOMServer = await import('react-dom/server');
  const { IfoodHitsConsultantPanel } = await import('./IfoodHitsConsultantPanel');
  const { FinancialSummaryExtract } = await import('./FinancialSummaryExtract');
  const { ChannelResultPanel } = await import('./ChannelResultPanel');
  const { CHANNEL_THEMES } = await import('./channelTheme');
  const { computeProductPricingSnapshot } = await import('./pricingCalc');
  const {
    applyPromoSelection,
    computeChannelSimulation,
    createDefaultSimOptions,
  } = await import('./pricingSimulation');

  const product = {
    id: 'p-ui-1',
    name: 'Burger Teste',
    category: 'Burgers',
    ingredients: [],
    fixedPriceStore: 0,
    order: 1,
    pricing: { profitMargin: 20 },
  };
  const cfiConfig = {
    debitTax: 1.5,
    creditTax: 3.5,
    voucherTax: 0,
    tax: 6,
    royalties: 0,
    marketing: 0,
    profitMargin: 20,
  };
  const platformConfig = {
    ifood: { fee: 12, onlinePayment: 3.2, anticipation: 1.9, delivery: 8, ciValue: 5 },
    food99: { fee: 8.9, onlinePayment: 3.2, anticipation: 1.9, delivery: 5 },
    keeta: { fee: 9.9, onlinePayment: 3.2, anticipation: 0, delivery: 4.5 },
  };

  const snapshot = computeProductPricingSnapshot(product, 10, 30, platformConfig);
  const base = createDefaultSimOptions('ifood', snapshot, platformConfig);

  // 1. Cenário com subsídio confirmado + margem reduzida (12% < 20%) + custom_fee
  const optsReduced = {
    ...applyPromoSelection(base, 'ifood_hits'),
    hitsFreightSubsidyPolicy: 'confirmed_credit' as const,
    hitsProfitGoalMode: 'custom_pct' as const,
    hitsTargetProfitPct: 12,
    hitsFreightMode: 'custom_fee' as const,
    hitsCustomDeliveryFee: 8,
  };
  const simReduced = computeChannelSimulation({
    channel: 'ifood',
    product,
    snapshot,
    cfiConfig,
    platformConfig,
    options: optsReduced,
  });

  const panelHtml = ReactDOMServer.renderToStaticMarkup(
    React.createElement(IfoodHitsConsultantPanel, {
      snapshot,
      options: optsReduced,
      simulation: simReduced,
      theme: CHANNEL_THEMES.ifood,
      targetMarginPct: 20,
      onUpdateOptions: () => {},
      onExitHits: () => {},
    })
  );
  const extractHtml = ReactDOMServer.renderToStaticMarkup(
    React.createElement(FinancialSummaryExtract, {
      sim: simReduced,
      theme: CHANNEL_THEMES.ifood,
    })
  );
  const resultHtml = ReactDOMServer.renderToStaticMarkup(
    React.createElement(ChannelResultPanel, {
      sim: simReduced,
      theme: CHANNEL_THEMES.ifood,
      targetMarginPct: 20,
    })
  );

  // Verifica gatilhos de ajuda no painel, extrato e resultado
  for (const tid of [
    'hits-help-kpi-registration-price',
    'hits-help-kpi-automatic-discount',
    'hits-help-kpi-customer-product',
    'hits-help-kpi-customer-freight',
    'hits-help-kpi-net-profit',
    'hits-help-goal-preserve-reais',
    'hits-help-goal-same-pct',
    'hits-help-goal-custom-pct',
    'hits-help-goal-custom-reais',
    'hits-help-manual-price',
    'hits-help-subsidy-confirmed_credit',
    'hits-help-subsidy-consumer_benefit_no_store_credit',
    'hits-help-subsidy-unconfirmed_rule',
    'hits-help-courier-cost',
    'hits-help-freight-mode-customer_pays_excess',
    'hits-help-freight-mode-store_absorbs_excess',
    'hits-help-freight-mode-custom_fee',
    'hits-help-custom-delivery-fee',
    'hits-help-items-per-order-custom',
    'hits-help-card-consumer-benefit',
    'hits-help-card-confirmed-credit',
    'hits-confirmed-credit-alert',
    'hits-below-store-profit-alert',
    'hits-reduced-margin-alert',
  ]) {
    assert.ok(panelHtml.includes(tid), `Faltando ${tid} no painel Hits`);
  }

  for (const tid of [
    'hits-extract-help-registration-price',
    'hits-extract-help-automatic-discount',
    'hits-extract-help-customer-paid',
    'hits-extract-help-fee-base',
    'hits-extract-help-commission',
    'hits-extract-help-online-payment',
    'hits-extract-help-anticipation',
    'hits-extract-help-product-net-transfer',
    'hits-extract-help-consumer-benefit',
    'hits-extract-help-confirmed-credit',
    'hits-extract-help-cfi',
    'hits-extract-help-cmv',
    'hits-extract-help-profit-reais',
    'hits-extract-help-profit-pct',
  ]) {
    assert.ok(extractHtml.includes(tid), `Faltando ${tid} no extrato Hits`);
  }

  assert.ok(resultHtml.includes('hits-result-help-cfi'));
  assert.ok(resultHtml.includes('hits-result-help-profit-pct'));

  // 2. Cenário de prejuízo unitário -> alerta de prejuízo em reais
  const optsLoss = {
    ...applyPromoSelection(base, 'ifood_hits'),
    hitsFreightSubsidyPolicy: 'confirmed_credit' as const,
    hitsProfitGoalMode: 'manual_price' as const,
    simulatedProductPrice: 18,
  };
  const simLoss = computeChannelSimulation({
    channel: 'ifood',
    product,
    snapshot,
    cfiConfig,
    platformConfig,
    options: optsLoss,
  });
  const lossHtml = ReactDOMServer.renderToStaticMarkup(
    React.createElement(IfoodHitsConsultantPanel, {
      snapshot,
      options: optsLoss,
      simulation: simLoss,
      theme: CHANNEL_THEMES.ifood,
      targetMarginPct: 20,
      onUpdateOptions: () => {},
      onExitHits: () => {},
    })
  );
  assert.ok(lossHtml.includes('hits-unit-loss-alert'));

  // 3. Outro canal (Loja convencional) não recebe tooltips do Hits no ChannelResultPanel
  const storeOpts = createDefaultSimOptions('loja', snapshot, platformConfig);
  const storeSim = computeChannelSimulation({
    channel: 'loja',
    product,
    snapshot,
    cfiConfig,
    platformConfig,
    options: storeOpts,
  });
  const storeResultHtml = ReactDOMServer.renderToStaticMarkup(
    React.createElement(ChannelResultPanel, {
      sim: storeSim,
      theme: CHANNEL_THEMES.loja,
      targetMarginPct: 20,
    })
  );
  assert.equal(storeResultHtml.includes('hits-result-help-'), false);
});

