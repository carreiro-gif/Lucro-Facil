import { CfiConfig, PlatformConfig, Product } from '../../types';
import {
  PricingChannelKey,
  ProductPricingSnapshot,
  calculateMarketplacePrice,
  calculateStorePrice,
} from './pricingCalc';

export type DeliveryMode = 'none' | 'own' | 'partner' | 'platform';
export type FreightMode = 'free' | 'charged';
export type PromoType =
  | 'none'
  | 'store_coupon'
  | 'smart_campaign'
  | 'ifood_coupon'
  | 'platform_coupon'
  | 'promo_campaign';

export interface ChannelSimOptions {
  deliveryMode: DeliveryMode;
  freightMode: FreightMode;
  freightChargedToCustomer: number;
  deliveryCostPaid: number;
  promoType: PromoType;
  storeCouponValue: number;
  smartCampaignValue: number;
  platformCouponValue: number;
  campaignDiscountValue: number;
  campaignStoreSharePct: number;
  /** Taxa de comissão efetiva na simulação (permite alternar Plano Básico vs Entrega sem gravar no produto) */
  commissionPctOverride?: number;
  /** Override opcional do preço de venda do produto na simulação */
  simulatedProductPrice: number | null;
}

export type PriceScaleTier =
  | 'nao_recomendado'
  | 'media_mercado'
  | 'acima_media'
  | 'magnifico'
  | 'esplendido';

export type ResultTone = 'positive' | 'warning' | 'loss';
export type PromoOutcome = 'lucrativa' | 'abaixo_meta' | 'prejuizo' | 'sem_promocao';

export interface SimulationResult {
  channel: PricingChannelKey;
  deliveryMode: DeliveryMode;
  freightMode: FreightMode;
  promoType: PromoType;

  /** Preço bruto do produto anunciado no canal (antes de cupom ao cliente) */
  productPrice: number;
  /** Preço necessário para atingir a margem oficial configurada neste cenário */
  requiredPriceForConfiguredMargin: number;
  /** Preço salvo no cardápio (fixedPriceStore) ou preço sugerido oficial da tabela */
  officialChannelPrice: number;
  practicedStorePrice: number;

  /** Promoção e subsídios */
  promoDiscountToCustomer: number;
  storePromoSubsidy: number;
  platformPromoSubsidy: number;
  subsidyResponsibleLabel: string;

  /** Cliente e frete */
  productChargedToCustomer: number;
  freightChargedToCustomer: number;
  customerPaysTotal: number;

  /** Taxas e logística */
  commissionPct: number;
  onlinePaymentPct: number;
  anticipationPct: number;
  totalMarketplaceFeesPct: number;
  commissionReais: number;
  onlinePaymentReais: number;
  anticipationReais: number;
  marketplaceFeesOnProductReais: number;

  deliveryCostPaidToCourier: number;
  freightFeesReais: number;
  freightFeeRatePct: number;
  netAfterDeliveryAndFreight: number;

  /** Repasse líquido da plataforma / venda para a loja antes de CFI e CMV */
  netTransferToStore: number;

  /** Custos internos do Cardápio Blindado */
  cmvReais: number;
  cmvPctOnPrice: number;
  totalCfiCostPct: number;
  cfiReais: number;
  cfiPctOnPrice: number;

  /** Lucro líquido final */
  profitReais: number;
  profitPctOnPrice: number;
  profitPctOnStoreBase: number;

  /** Classificações e status */
  tone: ResultTone;
  promoOutcome: PromoOutcome;
  statusHeadline: string;
  statusDescription: string;
  scaleTier: PriceScaleTier;

  /** Sinalização transparente de lacunas não cadastradas no sistema */
  gaps: string[];
}

export const SCALE_TIERS: Array<{ id: PriceScaleTier; label: string }> = [
  { id: 'nao_recomendado', label: 'Não recomendado' },
  { id: 'media_mercado', label: 'Média do mercado' },
  { id: 'acima_media', label: 'Acima da média' },
  { id: 'magnifico', label: 'Magnífico' },
  { id: 'esplendido', label: 'Esplêndido' },
];

export function createDefaultSimOptions(
  channel: PricingChannelKey,
  snapshot: ProductPricingSnapshot,
  platformConfig: PlatformConfig
): ChannelSimOptions {
  const defaultCi =
    snapshot.ifood.ciValue > 0
      ? snapshot.ifood.ciValue
      : platformConfig.ifood.ciValue > 0
      ? platformConfig.ifood.ciValue
      : 5;

  if (channel === 'loja') {
    return {
      deliveryMode: 'none',
      freightMode: 'free',
      freightChargedToCustomer: 0,
      deliveryCostPaid: 0,
      promoType: 'none',
      storeCouponValue: 5,
      smartCampaignValue: 5,
      platformCouponValue: 5,
      campaignDiscountValue: 5,
      campaignStoreSharePct: 100,
      simulatedProductPrice: null,
    };
  }

  if (channel === 'ifood') {
    const isPartnerAlready = snapshot.ifood.fee >= 20;
    return {
      deliveryMode: isPartnerAlready ? 'partner' : 'own',
      freightMode: 'free',
      freightChargedToCustomer: snapshot.ifood.delivery,
      deliveryCostPaid: isPartnerAlready ? 0 : snapshot.ifood.delivery,
      promoType: 'none',
      storeCouponValue: snapshot.ifood.coupon > 0 ? snapshot.ifood.coupon : 5,
      smartCampaignValue: defaultCi,
      platformCouponValue: 5,
      campaignDiscountValue: 5,
      campaignStoreSharePct: 100,
      commissionPctOverride: isPartnerAlready ? snapshot.ifood.fee : undefined,
      simulatedProductPrice: null,
    };
  }

  if (channel === 'food99') {
    const isPlatformAlready = snapshot.food99.fee >= 10.9;
    return {
      deliveryMode: isPlatformAlready ? 'platform' : 'own',
      freightMode: 'free',
      freightChargedToCustomer: snapshot.food99.delivery,
      deliveryCostPaid: snapshot.food99.delivery,
      promoType: 'none',
      storeCouponValue: snapshot.food99.coupon > 0 ? snapshot.food99.coupon : 5,
      smartCampaignValue: 5,
      platformCouponValue: 5,
      campaignDiscountValue: 5,
      campaignStoreSharePct: 100,
      commissionPctOverride: isPlatformAlready ? snapshot.food99.fee : undefined,
      simulatedProductPrice: null,
    };
  }

  // Keeta
  return {
    deliveryMode: 'own',
    freightMode: 'free',
    freightChargedToCustomer: snapshot.keeta.delivery,
    deliveryCostPaid: snapshot.keeta.delivery,
    promoType: 'none',
    storeCouponValue: snapshot.keeta.coupon > 0 ? snapshot.keeta.coupon : 5,
    smartCampaignValue: 5,
    platformCouponValue: 5,
    campaignDiscountValue: 5,
    campaignStoreSharePct: 0,
    commissionPctOverride: undefined,
    simulatedProductPrice: null,
  };
}

/**
 * Resolve o percentual efetivo de comissão do canal para a modalidade logística selecionada,
 * respeitando as configurações salvas do produto/loja e as taxas documentadas no projeto.
 */
export function resolveChannelCommissionPct(
  channel: PricingChannelKey,
  deliveryMode: DeliveryMode,
  snapshot: ProductPricingSnapshot
): number {
  if (channel === 'loja') return 0;
  if (channel === 'ifood') {
    if (deliveryMode === 'partner') {
      // Documentado em AGENTS.md e SmartCalculator.tsx (23% Plano Entrega iFood)
      return Math.max(snapshot.ifood.fee, 23);
    }
    return snapshot.ifood.fee;
  }
  if (channel === 'food99') {
    if (deliveryMode === 'platform') {
      // Documentado em SmartCalculator.tsx (10,9% Entrega 99 no Plano Flex)
      return Math.max(snapshot.food99.fee, 10.9);
    }
    return snapshot.food99.fee;
  }
  return snapshot.keeta.fee;
}

/**
 * Calcula a simulação financeira completa de um canal, mantendo 100% de conciliação
 * entre o painel de resultado e o extrato lateral "Em resumo".
 */
export function computeChannelSimulation(params: {
  channel: PricingChannelKey;
  product: Product;
  snapshot: ProductPricingSnapshot;
  cfiConfig: CfiConfig;
  options: ChannelSimOptions;
}): SimulationResult {
  const { channel, product, snapshot, cfiConfig, options } = params;
  const cmvReais = snapshot.cmv;
  const totalCfiCostPct = snapshot.totalCfiCost;
  const targetMarginPct = snapshot.profitMargin;
  const practicedStorePrice = snapshot.practicedPrice;

  const gaps: string[] = [];

  // 1. Taxas do canal (mantém 0 na loja física)
  const commissionPct =
    options.commissionPctOverride !== undefined
      ? options.commissionPctOverride
      : resolveChannelCommissionPct(channel, options.deliveryMode, snapshot);

  const onlinePaymentPct =
    channel === 'loja'
      ? 0
      : channel === 'ifood'
      ? snapshot.ifood.onlinePayment
      : channel === 'food99'
      ? snapshot.food99.onlinePayment
      : snapshot.keeta.onlinePayment;

  const anticipationPct =
    channel === 'loja'
      ? 0
      : channel === 'ifood'
      ? snapshot.ifood.anticipation
      : channel === 'food99'
      ? snapshot.food99.anticipation
      : snapshot.keeta.anticipation;

  const totalMarketplaceFeesPct = commissionPct + onlinePaymentPct + anticipationPct;

  // 2. Promoção e responsabilidade do subsídio (mutuamente exclusivo - nunca duplica)
  let promoDiscountToCustomer = 0;
  let storePromoSubsidy = 0;
  let platformPromoSubsidy = 0;
  let subsidyResponsibleLabel = 'Sem promoção ativa';

  if (options.promoType === 'store_coupon') {
    const val = Math.max(0, options.storeCouponValue);
    promoDiscountToCustomer = val;
    storePromoSubsidy = val;
    platformPromoSubsidy = 0;
    subsidyResponsibleLabel = '100% subsidiado pela loja';
  } else if (options.promoType === 'smart_campaign') {
    const val = Math.max(0, options.smartCampaignValue);
    // Na Campanha Inteligente (CI), o investimento configurado (padrão R$ 5,00) sai do repasse da loja;
    // a comissão do app incide sobre o valor bruto original.
    promoDiscountToCustomer = 0;
    storePromoSubsidy = val;
    platformPromoSubsidy = 0;
    subsidyResponsibleLabel = 'Investimento da loja por pedido (CI)';
  } else if (options.promoType === 'ifood_coupon' || options.promoType === 'platform_coupon') {
    const val = Math.max(0, options.platformCouponValue);
    const storePct =
      channel === 'keeta' ? Math.min(100, Math.max(0, options.campaignStoreSharePct)) : 0;
    promoDiscountToCustomer = val;
    storePromoSubsidy = val * (storePct / 100);
    platformPromoSubsidy = val - storePromoSubsidy;
    const platformName =
      channel === 'ifood' ? 'iFood' : channel === 'food99' ? '99Food' : 'Keeta';
    subsidyResponsibleLabel =
      storePct === 0
        ? `100% subsidiado pelo ${platformName}`
        : `Dividido (${storePct.toFixed(0)}% Loja / ${(100 - storePct).toFixed(0)}% ${platformName})`;
  } else if (options.promoType === 'promo_campaign') {
    const val = Math.max(0, options.campaignDiscountValue);
    const storePct = Math.min(100, Math.max(0, options.campaignStoreSharePct));
    promoDiscountToCustomer = val;
    storePromoSubsidy = val * (storePct / 100);
    platformPromoSubsidy = val - storePromoSubsidy;
    subsidyResponsibleLabel =
      storePct === 100
        ? '100% subsidiado pela loja'
        : storePct === 0
        ? '100% subsidiado pela plataforma'
        : `Dividido (${storePct.toFixed(0)}% Loja / ${(100 - storePct).toFixed(0)}% Plataforma)`;
  }

  // 3. Logística e Frete
  const hasDelivery = options.deliveryMode !== 'none';
  const isOwnDelivery = options.deliveryMode === 'own';
  const isPlatformDelivery =
    options.deliveryMode === 'partner' || options.deliveryMode === 'platform';

  // Frete cobrado do cliente só entra na conta da loja quando há entrega própria com frete cobrado.
  // Quando entrega é parceira/plataforma, o cliente paga logística diretamente ao app (ou recebe grátis).
  const freightChargedToCustomer =
    isOwnDelivery && options.freightMode === 'charged'
      ? Math.max(0, options.freightChargedToCustomer)
      : 0;

  // Custo efetivo pago pela loja ao entregador (própria) ou taxa fixa de logística cobrada da loja (plataforma)
  const deliveryCostPaidToCourier = hasDelivery ? Math.max(0, options.deliveryCostPaid) : 0;

  // Taxas incidentes sobre o frete cobrado do cliente:
  // - Nos marketplaces: comissão + pag. online + antecipação incidem sobre (Prato + Frete) conforme AGENTS.md.
  // - Na loja própria: taxas variáveis de recebimento do CFI (cartão médio, voucher, impostos etc.) incidem sobre o frete cobrado em maquininha/PDV.
  const variableCfiOnlyPct =
    (cfiConfig.debitTax + cfiConfig.creditTax) / 2 +
    cfiConfig.tax +
    cfiConfig.royalties +
    cfiConfig.marketing +
    cfiConfig.voucherTax;

  const freightFeeRatePct =
    channel === 'loja' ? variableCfiOnlyPct : totalMarketplaceFeesPct;
  const freightFeesReais =
    freightChargedToCustomer > 0 ? freightChargedToCustomer * (freightFeeRatePct / 100) : 0;

  // Sinalização de lacunas documentadas no repositório
  if (channel === 'food99' && isPlatformDelivery) {
    gaps.push(
      'A tabela progressiva de taxa logística por km da 99Food não está cadastrada no sistema; ajuste o campo de custo logístico manualmente se aplicável.'
    );
  }
  if (channel === 'keeta' && isPlatformDelivery) {
    gaps.push(
      'A tabela fixa progressiva de logística da Keeta varia por distância/ticket e não possui tabela automática no sistema; confira o custo de logística informado.'
    );
  }
  if (
    (channel === 'food99' && options.promoType === 'promo_campaign') ||
    (channel === 'keeta' && options.promoType === 'platform_coupon')
  ) {
    gaps.push(
      'A divisão comercial exata do subsídio depende da campanha aceita no painel do aplicativo; ajuste a participação da loja (%) conforme a regra da sua campanha.'
    );
  }

  // 4. Preço oficial da tabela e Preço necessário para a meta configurada
  const officialChannelPrice =
    channel === 'loja'
      ? snapshot.storePrice
      : channel === 'ifood'
      ? snapshot.ifood.price
      : channel === 'food99'
      ? snapshot.food99.price
      : snapshot.keeta.price;

  // Para atingir exatamente a margem configurada do produto (PV Loja = calculateStorePrice),
  // quanto precisa cobrar no canal considerando o cenário selecionado de frete, logística e subsídio da loja:
  const baseRequiredStoreRevenue = calculateStorePrice(cmvReais, totalCfiCostPct, targetMarginPct);
  const netFreightImpact = deliveryCostPaidToCourier + freightFeesReais - freightChargedToCustomer;

  const requiredPriceForConfiguredMargin =
    channel === 'loja'
      ? Math.max(0, baseRequiredStoreRevenue + storePromoSubsidy + netFreightImpact)
      : calculateMarketplacePrice(
          baseRequiredStoreRevenue,
          totalMarketplaceFeesPct,
          netFreightImpact,
          0,
          storePromoSubsidy
        );

  // Preço base sem promoção para servir de ponto de partida ao testar impacto de promoções
  const baseNoPromoPrice =
    channel === 'loja'
      ? Math.max(0, baseRequiredStoreRevenue + netFreightImpact)
      : calculateMarketplacePrice(
          baseRequiredStoreRevenue,
          totalMarketplaceFeesPct,
          netFreightImpact,
          0,
          0
        );

  const productPrice =
    options.simulatedProductPrice !== null
      ? Math.max(0, options.simulatedProductPrice)
      : baseNoPromoPrice > 0
      ? baseNoPromoPrice
      : officialChannelPrice;

  // 5. Conciliação passo a passo (Extrato "Em resumo")
  const effectivePromoDiscount =
    options.promoType === 'smart_campaign' ? 0 : Math.min(productPrice, promoDiscountToCustomer);
  const storeCampaignFeeReais =
    options.promoType === 'smart_campaign' ? storePromoSubsidy : 0;

  const productChargedToCustomer = Math.max(0, productPrice - effectivePromoDiscount);
  const customerPaysTotal = productChargedToCustomer + freightChargedToCustomer;

  const commissionReais = productPrice * (commissionPct / 100);
  const onlinePaymentReais = productPrice * (onlinePaymentPct / 100);
  const anticipationReais = productPrice * (anticipationPct / 100);
  const marketplaceFeesOnProductReais = commissionReais + onlinePaymentReais + anticipationReais;

  const netAfterDeliveryAndFreight =
    customerPaysTotal +
    platformPromoSubsidy -
    deliveryCostPaidToCourier -
    freightFeesReais;

  // Repasse líquido da venda p/ loja antes de CFI e CMV
  const netTransferToStore =
    netAfterDeliveryAndFreight - marketplaceFeesOnProductReais - storeCampaignFeeReais;

  // CFI sobre o valor líquido retido pelo produto (compatível com SalesImport.tsx e igual a PV Loja * CFI% no preço sugerido)
  const cfiReais = Math.max(0, netTransferToStore) * (totalCfiCostPct / 100);
  const profitReais = netTransferToStore - cfiReais - cmvReais;

  const cmvPctOnPrice = productPrice > 0 ? (cmvReais / productPrice) * 100 : 0;
  const cfiPctOnPrice = productPrice > 0 ? (cfiReais / productPrice) * 100 : 0;
  const profitPctOnPrice = productPrice > 0 ? (profitReais / productPrice) * 100 : 0;
  const profitPctOnStoreBase =
    baseRequiredStoreRevenue > 0 ? (profitReais / baseRequiredStoreRevenue) * 100 : profitPctOnPrice;

  // Escala visual de 5 níveis:
  // - "Não recomendado": prejuízo ou abaixo do piso de 15% (Profit.tsx / pricingCalc.ts)
  // - "Esplêndido": lucro líquido > 40% sobre o preço de venda ("Esplêndido! Lucro acima de 40%.")
  // - Níveis intermediários ("Média do mercado", "Acima da média", "Magnífico"): critérios provisórios ancorados na meta configurada até confirmação oficial
  const refMeta = Math.max(targetMarginPct, 15);
  let scaleTier: PriceScaleTier = 'nao_recomendado';
  if (profitReais <= 0 || profitPctOnPrice < 15) {
    scaleTier = 'nao_recomendado';
  } else if (profitPctOnPrice > 40) {
    scaleTier = 'esplendido';
  } else if (profitPctOnStoreBase < refMeta) {
    scaleTier = 'media_mercado';
  } else if (profitPctOnStoreBase < refMeta * 1.25) {
    scaleTier = 'acima_media';
  } else {
    scaleTier = 'magnifico';
  }

  let tone: ResultTone = 'positive';
  let statusHeadline =
    scaleTier === 'esplendido'
      ? 'Esplêndido! Lucro acima de 40%.'
      : scaleTier === 'magnifico'
      ? 'Magnífico! Acima da sua meta.'
      : 'Lucro preservado neste cenário';
  let statusDescription =
    scaleTier === 'esplendido'
      ? 'Rentabilidade excepcional: o preço atual supera 40% de lucro líquido após CMV, CFI e deduções do canal.'
      : 'O preço atual cobre insumos, CFI e todas as deduções do canal mantendo a meta configurada.';

  if (cmvReais <= 0 && productPrice <= 0) {
    tone = 'warning';
    statusHeadline = 'Ficha técnica ou preço pendente';
    statusDescription =
      'Cadastre ingredientes na Ficha Técnica ou informe um preço simulado para avaliar a lucratividade.';
  } else if (profitReais < -0.005) {
    tone = 'loss';
    statusHeadline = 'Atenção: este cenário gera prejuízo';
    statusDescription = `Cada venda neste valor consome ${Math.abs(profitReais).toLocaleString('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    })} do seu caixa após CMV, CFI e taxas.`;
  } else if (
    profitPctOnStoreBase + 0.05 < targetMarginPct ||
    profitPctOnPrice < 15
  ) {
    tone = 'warning';
    statusHeadline =
      profitReais <= 0.01
        ? 'No limite do ponto de equilíbrio'
        : 'Margem apertada ou abaixo da meta';
    statusDescription =
      targetMarginPct > 0 && profitPctOnStoreBase + 0.05 < targetMarginPct
        ? `O lucro está abaixo da sua meta configurada (${targetMarginPct.toFixed(1)}% na loja). Ajuste o preço para R$ ${requiredPriceForConfiguredMargin.toFixed(2).replace('.', ',')} para recompor a meta.`
        : 'Resultado positivo, porém com margem líquida abaixo da referência de 15% sobre o preço de venda.';
  }

  let promoOutcome: PromoOutcome = 'sem_promocao';
  if (options.promoType !== 'none') {
    if (profitReais < -0.005) promoOutcome = 'prejuizo';
    else if (profitPctOnStoreBase + 0.05 < targetMarginPct || profitPctOnPrice < 15)
      promoOutcome = 'abaixo_meta';
    else promoOutcome = 'lucrativa';
  }

  // Evita unused warning se product.id for útil em auditorias futuras
  void product.id;

  return {
    channel,
    deliveryMode: options.deliveryMode,
    freightMode: options.freightMode,
    promoType: options.promoType,
    productPrice,
    requiredPriceForConfiguredMargin,
    officialChannelPrice,
    practicedStorePrice,
    promoDiscountToCustomer,
    storePromoSubsidy,
    platformPromoSubsidy,
    subsidyResponsibleLabel,
    productChargedToCustomer,
    freightChargedToCustomer,
    customerPaysTotal,
    commissionPct,
    onlinePaymentPct,
    anticipationPct,
    totalMarketplaceFeesPct,
    commissionReais,
    onlinePaymentReais,
    anticipationReais,
    marketplaceFeesOnProductReais,
    deliveryCostPaidToCourier,
    freightFeesReais,
    freightFeeRatePct,
    netAfterDeliveryAndFreight,
    netTransferToStore,
    cmvReais,
    cmvPctOnPrice,
    totalCfiCostPct,
    cfiReais,
    cfiPctOnPrice,
    profitReais,
    profitPctOnPrice,
    profitPctOnStoreBase,
    tone,
    promoOutcome,
    statusHeadline,
    statusDescription,
    scaleTier,
    gaps,
  };
}

/**
 * Resolve o preço do produto no canal para atingir exatamente um Lucro desejado em Reais (R$).
 */
export function solvePriceForTargetProfitReais(
  sim: SimulationResult,
  targetProfitReais: number
): number | null {
  const kCfi = 1 - sim.totalCfiCostPct / 100;
  const kApp = 1 - sim.totalMarketplaceFeesPct / 100;
  if (kCfi <= 0 || kApp <= 0) return null;

  const requiredNetTransfer = (sim.cmvReais + targetProfitReais) / kCfi;
  const fixedDrain =
    sim.storePromoSubsidy +
    sim.deliveryCostPaidToCourier +
    sim.freightFeesReais -
    sim.freightChargedToCustomer;

  const price = (requiredNetTransfer + fixedDrain) / kApp;
  return Number.isFinite(price) && price >= 0 ? price : null;
}

/**
 * Resolve o preço do produto no canal para atingir exatamente um Lucro desejado em Percentual (%)
 * sobre o preço de venda no canal selecionado.
 */
export function solvePriceForTargetProfitPercent(
  sim: SimulationResult,
  targetProfitPct: number
): number | null {
  const kCfi = 1 - sim.totalCfiCostPct / 100;
  const kApp = 1 - sim.totalMarketplaceFeesPct / 100;
  const m = targetProfitPct / 100;
  const denominator = kApp * kCfi - m;
  if (denominator <= 0) return null;

  const fixedDrain =
    sim.storePromoSubsidy +
    sim.deliveryCostPaidToCourier +
    sim.freightFeesReais -
    sim.freightChargedToCustomer;

  const numerator = sim.cmvReais + fixedDrain * kCfi;
  const price = numerator / denominator;
  return Number.isFinite(price) && price >= 0 ? price : null;
}
