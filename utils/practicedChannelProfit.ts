import { Combo, PlatformConfig, Product } from '../types';
import { ResolvedPracticedPrices } from '../services/catalogAdapter';

export type PracticedChannelKey = 'loja' | 'ifood' | 'ifoodHits' | 'food99' | 'keeta';
export type SmartCampaignStatus = 'yes' | 'no' | 'unknown';

export interface PracticedChannelRates {
  feePct: number;
  onlinePaymentPct: number;
  anticipationPct: number;
  deliveryReais: number;
  couponReais: number;
  campaignValueReais: number;
}

export interface PracticedChannelProfit {
  channel: PracticedChannelKey;
  label: string;
  practicedPrice: number | null;
  /** Preço sugerido p/ mesmo lucro R$ da venda direta (null = sem base/Hits). */
  suggestedPrice: number | null;
  isConfigured: boolean;
  profitReais: number | null;
  profitPct: number | null;
  netTransferReais: number | null;
  feesReais: number;
  deliveryReais: number;
  couponReais: number;
  campaignReais: number;
  cfiReais: number;
  cmvReais: number;
  smartCampaign?: SmartCampaignStatus;
}

const finite = (v: unknown, fallback = 0): number =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback;

export function resolveSmartCampaignStatus(
  item: Pick<Product, 'pricing'> | Pick<Combo, 'pricing'>
): SmartCampaignStatus {
  const v = item.pricing?.ifood?.smartCampaign;
  return v === true ? 'yes' : v === false ? 'no' : 'unknown';
}

/** Taxas efetivas do item: cadastro do item vence, senão padrão global da loja. */
export function resolvePracticedChannelRates(
  item: Product | Combo,
  platformConfig: PlatformConfig
): Record<'ifood' | 'food99' | 'keeta', PracticedChannelRates> {
  const p = item.pricing;
  const legacy = item as Combo;
  const isCombo = 'items' in item;
  return {
    ifood: {
      feePct: finite(p?.ifood?.fee ?? platformConfig.ifood.fee),
      onlinePaymentPct: finite(p?.ifood?.onlinePayment ?? platformConfig.ifood.onlinePayment),
      anticipationPct: finite(p?.ifood?.anticipation ?? platformConfig.ifood.anticipation),
      deliveryReais: finite(p?.ifood?.delivery ?? platformConfig.ifood.delivery),
      couponReais: finite(p?.ifood?.coupon ?? (isCombo ? legacy.ifoodCoupon : 0)),
      campaignValueReais: finite(p?.ifood?.ciValue ?? (isCombo && legacy.ciValue ? legacy.ciValue : platformConfig.ifood.ciValue)),
    },
    food99: {
      feePct: finite(p?.food99?.fee ?? platformConfig.food99.fee),
      onlinePaymentPct: finite(p?.food99?.onlinePayment ?? platformConfig.food99.onlinePayment),
      anticipationPct: finite(p?.food99?.anticipation ?? platformConfig.food99.anticipation),
      deliveryReais: finite(p?.food99?.delivery ?? platformConfig.food99.delivery),
      couponReais: finite(p?.food99?.coupon ?? (isCombo ? legacy.food99Coupon : 0)),
      campaignValueReais: 0,
    },
    keeta: {
      feePct: finite(p?.keeta?.fee ?? platformConfig.keeta.fee),
      onlinePaymentPct: finite(p?.keeta?.onlinePayment ?? platformConfig.keeta.onlinePayment),
      anticipationPct: finite(p?.keeta?.anticipation ?? platformConfig.keeta.anticipation),
      deliveryReais: finite(p?.keeta?.delivery ?? platformConfig.keeta.delivery),
      couponReais: finite(p?.keeta?.coupon ?? (isCombo ? legacy.keetaCoupon : 0)),
      campaignValueReais: 0,
    },
  };
}

/**
 * Lucro EXATO no preço praticado salvo (fonte única pricing.*.practicedPrice /
 * fixedPriceStore), usando a mesma mecânica do extrato existente:
 * praticado − taxas% − entrega − cupom − campanha (só se participa) − CMV − CFI.
 * CFI dos marketplaces incide sobre o preço de referência da loja
 * (praticado da loja, ou sugerido quando não há praticado), igual ao extrato.
 * Na loja: praticado − CMV − CFI% sobre o próprio praticado.
 * Campanha não definida: calcula SEM campanha e sinaliza 'unknown' (nunca presume).
 */
export function buildPracticedChannelProfits(params: {
  cmv: number;
  totalCfiCostPct: number;
  storeSuggestedPrice?: number;
  practicedPrices: ResolvedPracticedPrices;
  rates: Record<'ifood' | 'food99' | 'keeta', PracticedChannelRates>;
  smartCampaign: SmartCampaignStatus;
}): Record<PracticedChannelKey, PracticedChannelProfit> {
  const { practicedPrices, rates, smartCampaign } = params;
  const cmv = finite(params.cmv);
  const cfiPct = finite(params.totalCfiCostPct);
  const storePracticed = practicedPrices.loja.practicedPrice;
  const storeReference =
    storePracticed && storePracticed > 0
      ? storePracticed
      : finite(params.storeSuggestedPrice);
  const marketplaceCfi = storeReference * (cfiPct / 100);

  const lojaProfit =
    storePracticed !== null
      ? storePracticed - cmv - storePracticed * (cfiPct / 100)
      : null;

  const marketplace = (
    channel: PracticedChannelKey,
    ratesKey: 'ifood' | 'food99' | 'keeta',
    label: string,
    price: number | null,
    campaignReais: number
  ): PracticedChannelProfit => {
    const r = rates[ratesKey];
    const feesPct = r.feePct + r.onlinePaymentPct + r.anticipationPct;
    // Sugerido mesmo lucro: (referência venda direta + entrega + cupom + campanha) / (1 − taxas).
    // Hits tem mecânica própria (cupom/faixas): sugerido fica no consultor Hits.
    const suggestedPrice =
      channel !== 'ifoodHits' && storeReference > 0 && feesPct < 100
        ? (storeReference + r.deliveryReais + r.couponReais + campaignReais) /
          (1 - feesPct / 100)
        : null;
    if (price === null) {
      return {
        channel, label, practicedPrice: null, suggestedPrice, isConfigured: false,
        profitReais: null, profitPct: null, netTransferReais: null,
        feesReais: 0, deliveryReais: r.deliveryReais, couponReais: r.couponReais,
        campaignReais, cfiReais: marketplaceCfi, cmvReais: cmv,
        ...(channel === 'ifood' ? { smartCampaign } : {}),
      };
    }
    const feesReais = price * (feesPct / 100);
    const net = price - feesReais - r.deliveryReais - r.couponReais - campaignReais;
    const profit = net - cmv - marketplaceCfi;
    return {
      channel, label, practicedPrice: price, suggestedPrice, isConfigured: true,
      profitReais: profit,
      profitPct: price > 0 ? (profit / price) * 100 : null,
      netTransferReais: net, feesReais,
      deliveryReais: r.deliveryReais, couponReais: r.couponReais,
      campaignReais, cfiReais: marketplaceCfi, cmvReais: cmv,
      ...(channel === 'ifood' ? { smartCampaign } : {}),
    };
  };

  const ifoodCampaign = smartCampaign === 'yes' ? rates.ifood.campaignValueReais : 0;
  const hitsPrice = practicedPrices.ifoodHits.hasExplicitHitsPrice
    ? practicedPrices.ifoodHits.practicedPrice
    : null;

  return {
    loja: {
      channel: 'loja', label: 'Venda Direta',
      practicedPrice: storePracticed,
      suggestedPrice:
        params.storeSuggestedPrice && params.storeSuggestedPrice > 0
          ? params.storeSuggestedPrice
          : null,
      isConfigured: storePracticed !== null,
      profitReais: lojaProfit,
      profitPct:
        lojaProfit !== null && storePracticed ? (lojaProfit / storePracticed) * 100 : null,
      netTransferReais: storePracticed,
      feesReais: 0, deliveryReais: 0, couponReais: 0, campaignReais: 0,
      cfiReais: storePracticed ? storePracticed * (cfiPct / 100) : 0,
      cmvReais: cmv,
    },
    ifood: marketplace('ifood', 'ifood', 'iFood', practicedPrices.ifood.practicedPrice, ifoodCampaign),
    // Hits sem preço próprio: não inventa lucro (referência é só leitura).
    ifoodHits: marketplace('ifoodHits', 'ifood', 'iFood Hits', hitsPrice, 0),
    food99: marketplace('food99', 'food99', '99Food', practicedPrices.food99.practicedPrice, 0),
    keeta: marketplace('keeta', 'keeta', 'Keeta', practicedPrices.keeta.practicedPrice, 0),
  };
}
