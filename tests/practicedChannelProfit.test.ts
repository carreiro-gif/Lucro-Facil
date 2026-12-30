import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  buildPracticedChannelProfits,
  resolveSmartCampaignStatus,
} from '../utils/practicedChannelProfit';
import { resolveProductPracticedPrices } from '../services/catalogAdapter';

const rates = {
  ifood: { feePct: 12, onlinePaymentPct: 3.2, anticipationPct: 1.8, deliveryReais: 4, couponReais: 0, campaignValueReais: 5 },
  food99: { feePct: 8.9, onlinePaymentPct: 3.2, anticipationPct: 1.9, deliveryReais: 4, couponReais: 0, campaignValueReais: 0 },
  keeta: { feePct: 9.9, onlinePaymentPct: 3.2, anticipationPct: 0, deliveryReais: 0, couponReais: 0, campaignValueReais: 0 },
};

const item = (smartCampaign?: boolean) => ({
  fixedPriceStore: 14.9,
  pricing: { ifood: { practicedPrice: 28.9, smartCampaign } },
});

test('fonte única: praticado iFood do Cardápio é o mesmo lido na Precificação', () => {
  assert.equal(resolveProductPracticedPrices(item(true) as any).ifood.practicedPrice, 28.9);
});

test('campanha SIM desconta R$ 5, NÃO não desconta, não definida sinaliza sem presumir', () => {
  const base = {
    cmv: 6, totalCfiCostPct: 28.5, storeSuggestedPrice: 20, rates,
    practicedPrices: resolveProductPracticedPrices(item(true) as any),
  };
  const yes = buildPracticedChannelProfits({ ...base, smartCampaign: 'yes' });
  const no = buildPracticedChannelProfits({ ...base, smartCampaign: 'no' });
  const unknown = buildPracticedChannelProfits({ ...base, smartCampaign: 'unknown' });
  assert.ok(Math.abs((no.ifood.profitReais! - yes.ifood.profitReais!) - 5) < 1e-9);
  assert.equal(unknown.ifood.profitReais, no.ifood.profitReais);
  assert.equal(unknown.ifood.smartCampaign, 'unknown');
  // 28,90 − 17% − 4 entrega − 5 campanha − 6 CMV − 28,5% de 14,90 CFI
  const expected = 28.9 * 0.83 - 4 - 5 - 6 - 14.9 * 0.285;
  assert.ok(Math.abs(yes.ifood.profitReais! - expected) < 1e-9);
  assert.equal(resolveSmartCampaignStatus(item(true) as any), 'yes');
  assert.equal(resolveSmartCampaignStatus(item(false) as any), 'no');
  assert.equal(resolveSmartCampaignStatus(item(undefined) as any), 'unknown');
});

test('loja e canal sem praticado não inventam lucro', () => {
  const profits = buildPracticedChannelProfits({
    cmv: 6, totalCfiCostPct: 28.5, rates, smartCampaign: 'no',
    practicedPrices: resolveProductPracticedPrices(item(false) as any),
  });
  assert.ok(Math.abs(profits.loja.profitReais! - (14.9 - 6 - 14.9 * 0.285)) < 1e-9);
  assert.equal(profits.food99.profitReais, null);
  assert.equal(profits.ifoodHits.profitReais, null);
});

test('cards da Precificação mostram praticado do canal, não sugerido nem praticado da loja', () => {
  const src = readFileSync(new URL('../components/pricing/ProductPricingView.tsx', import.meta.url), 'utf8');
  assert.match(src, /PracticedProfitPanel/);
  assert.match(src, /Praticado \{CHANNEL_THEMES\[activeChannel\]\.label\}/);
  assert.doesNotMatch(src, /snapshot\.practicedPrice > 0 \? 'Praticado' : 'Meta'/);
});

test('sugerido marketplace deriva da venda direta mestra: mesmo lucro em R$', () => {
  const base = {
    cmv: 6, totalCfiCostPct: 28.5, storeSuggestedPrice: 20, rates,
    practicedPrices: resolveProductPracticedPrices(item(true) as any),
  };
  const yes = buildPracticedChannelProfits({ ...base, smartCampaign: 'yes' });
  const no = buildPracticedChannelProfits({ ...base, smartCampaign: 'no' });
  // Praticado direto 14,90 manda (não o sugerido 20): (14,90+4 entrega+5 campanha)/0,83
  assert.ok(Math.abs(yes.ifood.suggestedPrice! - (14.9 + 4 + 5) / 0.83) < 1e-9);
  assert.ok(Math.abs(no.ifood.suggestedPrice! - (14.9 + 4) / 0.83) < 1e-9);
  // Vendendo pelo sugerido, lucro iFood = lucro da venda direta praticada
  const profitAtSuggested =
    yes.ifood.suggestedPrice! * 0.83 - 4 - 5 - 6 - 14.9 * 0.285;
  assert.ok(Math.abs(profitAtSuggested - yes.loja.profitReais!) < 1e-9);
  assert.equal(yes.loja.suggestedPrice, 20);
  assert.equal(yes.ifoodHits.suggestedPrice, null);
});

test('marketplace sem barra de %: slider só na venda direta, metas no avançado recolhido', () => {
  const read = (p: string) =>
    readFileSync(new URL(p, import.meta.url), 'utf8');
  const product = read('../components/pricing/ProductPricingView.tsx');
  const combo = read('../components/pricing/ComboSimulatorModal.tsx');
  const controls = read('../components/pricing/ChannelSimulatorControls.tsx');
  assert.doesNotMatch(product, /BidirectionalMarginSlider/);
  assert.doesNotMatch(combo, /BidirectionalMarginSlider/);
  assert.match(product, /MarketplaceSameProfitCard/);
  assert.match(combo, /MarketplaceSameProfitCard/);
  // Barra continua existindo, só no canal loja
  assert.match(controls, /channel === 'loja' \? \(\s*<BidirectionalMarginSlider/);
  for (const p of [
    '../components/pricing/ChannelSimulatorControls.tsx',
    '../components/pricing/IfoodHitsConsultantPanel.tsx',
    '../components/pricing/Food99ConsultantPanel.tsx',
    '../components/pricing/KeetaConsultantPanel.tsx',
  ]) {
    assert.match(read(p), /AdvancedProfitAdjustment/, p);
  }
  const guide = read('../knowledge/systemGuide.ts');
  assert.match(guide, /Barra de lucro só na venda direta/);
  assert.match(guide, /Marketplace não tem barra de %/);
  assert.match(guide, /Ajuste avançado opcional/);
});
