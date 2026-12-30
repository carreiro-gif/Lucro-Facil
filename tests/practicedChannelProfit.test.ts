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
