import {
  CfiConfig,
  Food99CampaignId,
  Food99DistanceBand,
  Food99FeeBaseMode,
  Food99LogisticsSelection,
  KeetaCouponKind,
  KeetaCouponValueMode,
  KeetaDistanceBand,
  KeetaFeeBaseMode,
  KeetaFreightMode,
  KeetaLogisticsSelection,
  PlatformConfig,
  Product,
} from '../../types';
import { variableTaxPercent } from '../../utils/cfiCalc';
import {
  PricingChannelKey,
  ProductPricingSnapshot,
  calculateMarketplacePrice,
  calculateStorePrice,
} from './pricingCalc';
import {
  HitsDeliveryConsultantAdvice,
  HitsFreightMode,
  HitsFreightSubsidyPolicy,
  HitsProfitGoalMode,
  HitsScenarioComparisonItem,
  IfoodHitsDetails,
  buildDeliveryConsultantAdvice,
  buildIfoodHitsSummaryDescription,
  calculateIfoodHitsFreightBreakdown,
  compareHitsVsStorePrice,
  getIfoodHitsDiscountInfo,
  roundToCents,
  solveIfoodHitsPriceForTargetProfitPercent,
  solveIfoodHitsPriceForTargetProfitReais,
} from './ifoodHitsCalc';
import {
  FOOD99_CAMPAIGN_CATALOG,
  Food99Details,
  Food99ProfitGoalMode,
  Food99ProfitPctBasis,
  calculateFood99CampaignSplit,
  calculateFood99LogisticsBreakdown,
  cloneDistanceBands,
  resolveFood99CommissionForMode,
  resolveFood99EnabledCampaigns,
  roundFood99Cents,
  solveFood99PriceForTargetProfitPercent,
  solveFood99PriceForTargetProfitReais,
} from './food99Calc';
import {
  KeetaDetails,
  KeetaProfitGoalMode,
  KeetaProfitPctBasis,
  calculateKeetaLogisticsBreakdown,
  cloneKeetaDistanceBands,
  evaluateKeetaUnitNumbers,
  resolveKeetaCommissionForMode,
  roundKeetaCents,
  solveKeetaPriceForTargetProfitPercent,
  solveKeetaPriceForTargetProfitReais,
} from './keetaCalc';

export type DeliveryMode = 'none' | 'own' | 'partner' | 'platform';
export type FreightMode = 'free' | 'charged';
export type PromoType =
  | 'none'
  | 'store_coupon'
  | 'smart_campaign'
  | 'ifood_coupon'
  | 'ifood_hits'
  | 'platform_coupon'
  | 'promo_campaign';

export const IFOOD_HITS_INCOMPATIBLE_PROMOS: readonly PromoType[] = [
  'store_coupon',
  'smart_campaign',
  'ifood_coupon',
] as const;

export function isPromoIncompatibleWithIfoodHits(promoType: PromoType): boolean {
  return IFOOD_HITS_INCOMPATIBLE_PROMOS.includes(promoType);
}

export interface ConventionalIfoodBackup {
  deliveryMode: DeliveryMode;
  freightMode: FreightMode;
  freightChargedToCustomer: number;
  deliveryCostPaid: number;
  promoType: PromoType;
  simulatedProductPrice: number | null;
  commissionPctOverride?: number;
}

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

  /** Preferências exclusivas do módulo iFood Hits (não afetam canais convencionais) */
  hitsProfitGoalMode?: HitsProfitGoalMode;
  hitsTargetProfitReais?: number;
  hitsTargetProfitPct?: number;
  hitsFreightMode?: HitsFreightMode;
  hitsFreightSubsidyPolicy?: HitsFreightSubsidyPolicy;
  hitsCustomDeliveryFee?: number;
  hitsItemsPerOrder?: number | null;
  hitsConventionalBackup?: ConventionalIfoodBackup;

  /** Preferências exclusivas do módulo 99Food */
  food99OnlinePaymentPctOverride?: number;
  food99AnticipationPctOverride?: number;
  food99Campaign?: Food99CampaignId;
  food99FeeBaseMode?: Food99FeeBaseMode;
  food99LogisticsSelection?: Food99LogisticsSelection;
  food99DistanceBandId?: string;
  food99DistanceBands?: Food99DistanceBand[];
  food99Surcharge?: number;
  food99FreeDeliveryActive?: boolean;
  food99FreeDeliveryStoreCost?: number;
  food99ItemsPerOrder?: number | null;
  food99NewCustomerPromoEnabled?: boolean;
  food99NewCustomerContribution?: number;
  food99ProfitGoalMode?: Food99ProfitGoalMode;
  food99ProfitPctBasis?: Food99ProfitPctBasis;
  food99TargetProfitReais?: number;
  food99TargetProfitPct?: number;

  /** Preferências exclusivas do módulo Keeta */
  keetaOnlinePaymentPctOverride?: number;
  keetaAnticipationPctOverride?: number;
  keetaFeeBaseMode?: KeetaFeeBaseMode;
  keetaLogisticsSelection?: KeetaLogisticsSelection;
  keetaDistanceBandId?: string;
  keetaDistanceBands?: KeetaDistanceBand[];
  keetaFreightMode?: KeetaFreightMode;
  keetaOriginalFreight?: number | null;
  keetaDeliveryDiscount?: number | null;
  keetaDeliveryDiscountConfirmedPlatformReimbursed?: boolean;
  keetaDeliveryDiscountStoreSharePct?: number;
  keetaFreeDeliveryStoreCost?: number;
  keetaItemsPerOrder?: number | null;
  keetaChargeFeesOnOwnFreight?: boolean;
  keetaCouponKind?: KeetaCouponKind;
  keetaStoreCouponMode?: KeetaCouponValueMode;
  keetaStoreCouponPct?: number;
  keetaPlatformCouponMode?: KeetaCouponValueMode;
  keetaPlatformCouponPct?: number;
  keetaCouponStoreSharePct?: number;
  keetaCouponConfirmedPlatformReimbursed?: boolean;
  keetaProfitGoalMode?: KeetaProfitGoalMode;
  keetaProfitPctBasis?: KeetaProfitPctBasis;
  keetaTargetProfitReais?: number;
  keetaTargetProfitPct?: number;
}

/**
 * Alterna a promoção selecionada garantindo que o iFood Hits desative promoções
 * incompatíveis, impeça acúmulo de descontos e restaure integralmente a simulação
 * convencional anterior ao sair.
 */
export function applyPromoSelection(
  prev: ChannelSimOptions,
  nextPromoType: PromoType
): ChannelSimOptions {
  if (prev.promoType === 'ifood_hits' && isPromoIncompatibleWithIfoodHits(nextPromoType)) {
    return prev;
  }

  if (nextPromoType === 'ifood_hits') {
    if (prev.promoType === 'ifood_hits') {
      return prev;
    }

    const backup: ConventionalIfoodBackup = {
      deliveryMode: prev.deliveryMode,
      freightMode: prev.freightMode,
      freightChargedToCustomer: prev.freightChargedToCustomer,
      deliveryCostPaid: prev.deliveryCostPaid,
      promoType: prev.promoType,
      simulatedProductPrice: prev.simulatedProductPrice,
      commissionPctOverride: prev.commissionPctOverride,
    };

    return {
      ...prev,
      promoType: 'ifood_hits',
      simulatedProductPrice: null,
      hitsProfitGoalMode: prev.hitsProfitGoalMode ?? 'preserve_store_reais',
      hitsFreightMode: prev.hitsFreightMode ?? 'customer_pays_excess',
      hitsFreightSubsidyPolicy: prev.hitsFreightSubsidyPolicy ?? 'unconfirmed_rule',
      hitsCustomDeliveryFee:
        prev.hitsCustomDeliveryFee !== undefined
          ? prev.hitsCustomDeliveryFee
          : prev.deliveryCostPaid,
      hitsItemsPerOrder: prev.hitsItemsPerOrder ?? null,
      hitsConventionalBackup: backup,
    };
  }

  if (prev.promoType === 'ifood_hits') {
    const backup = prev.hitsConventionalBackup;
    if (backup) {
      return {
        ...prev,
        deliveryMode: backup.deliveryMode,
        freightMode: backup.freightMode,
        freightChargedToCustomer: backup.freightChargedToCustomer,
        deliveryCostPaid: backup.deliveryCostPaid,
        simulatedProductPrice: backup.simulatedProductPrice,
        commissionPctOverride: backup.commissionPctOverride,
        promoType: nextPromoType,
        hitsConventionalBackup: undefined,
      };
    }

    return {
      ...prev,
      promoType: nextPromoType,
      simulatedProductPrice: null,
    };
  }

  return {
    ...prev,
    promoType: nextPromoType,
  };
}

/**
 * Aplica exatamente a taxa total e o modo recomendados pelo Consultor de Entrega do iFood Hits.
 */
export function applyRecommendedDeliveryFee(
  prev: ChannelSimOptions,
  advice: HitsDeliveryConsultantAdvice
): ChannelSimOptions {
  if (
    !advice.recommendedFreightMode ||
    advice.recommendedAppDeliveryFee === null ||
    advice.profitGainIfRecommendedReais <= 0
  ) {
    return prev;
  }

  return {
    ...prev,
    hitsFreightMode: advice.recommendedFreightMode,
    hitsCustomDeliveryFee: advice.recommendedAppDeliveryFee,
  };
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

  /** Detalhes exclusivos da modalidade iFood Hits (quando promoType === 'ifood_hits') */
  hits?: IfoodHitsDetails;

  /** Detalhes exclusivos do canal 99Food (quando channel === 'food99') */
  food99?: Food99Details;

  /** Detalhes exclusivos do canal Keeta (quando channel === 'keeta') */
  keeta?: KeetaDetails;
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
    const refStoreProfit =
      snapshot.practicedPrice > 0
        ? snapshot.practicedProfitReais
        : snapshot.profitReaisOnSuggested;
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
      hitsProfitGoalMode: 'preserve_store_reais',
      hitsTargetProfitReais: Number(
        (refStoreProfit > 0 ? refStoreProfit : Math.max(0, snapshot.profitReaisOnSuggested)).toFixed(2)
      ),
      hitsTargetProfitPct: snapshot.profitMargin,
      hitsFreightMode: 'customer_pays_excess',
      hitsFreightSubsidyPolicy: 'unconfirmed_rule',
      hitsCustomDeliveryFee: isPartnerAlready ? 0 : snapshot.ifood.delivery,
      hitsItemsPerOrder: null,
    };
  }

  if (channel === 'food99') {
    const f99Config = platformConfig.food99;
    const defaultLogisticsSelection = f99Config.defaultLogisticsSelection ?? 'band';
    const defaultBands = cloneDistanceBands(f99Config.distanceBands);
    const defaultBandId =
      f99Config.defaultDistanceBandId &&
      defaultBands.some((b) => b.id === f99Config.defaultDistanceBandId)
        ? f99Config.defaultDistanceBandId
        : defaultBands[0]?.id;
    const refStoreProfit =
      snapshot.practicedPrice > 0
        ? snapshot.practicedProfitReais
        : snapshot.profitReaisOnSuggested;

    const hasPlatformFeeConfigured =
      f99Config.platformDeliveryFee !== undefined &&
      Number.isFinite(f99Config.platformDeliveryFee);
    const defaultDeliveryMode: DeliveryMode =
      hasPlatformFeeConfigured || snapshot.food99.fee >= 10.9 ? 'platform' : 'own';

    return {
      deliveryMode: defaultDeliveryMode,
      freightMode: f99Config.defaultFreeDeliveryActive ? 'free' : 'charged',
      freightChargedToCustomer: f99Config.defaultCustomerFreight ?? 0,
      deliveryCostPaid: snapshot.food99.delivery,
      promoType: 'none',
      storeCouponValue: snapshot.food99.coupon > 0 ? snapshot.food99.coupon : 5,
      smartCampaignValue: 5,
      platformCouponValue: 5,
      campaignDiscountValue: 5,
      campaignStoreSharePct: 100,
      commissionPctOverride: undefined,
      simulatedProductPrice: null,
      food99Campaign: 'none',
      food99FeeBaseMode: f99Config.feeBaseMode ?? 'after_store_promo',
      food99LogisticsSelection: defaultLogisticsSelection,
      food99DistanceBandId: defaultBandId,
      food99DistanceBands: undefined,
      food99Surcharge: f99Config.defaultSurcharge ?? 0,
      food99FreeDeliveryActive: f99Config.defaultFreeDeliveryActive ?? false,
      food99FreeDeliveryStoreCost: f99Config.defaultFreeDeliveryStoreCost ?? 0,
      food99ItemsPerOrder: f99Config.defaultItemsPerOrder ?? null,
      food99NewCustomerPromoEnabled: false,
      food99NewCustomerContribution: 0,
      food99ProfitGoalMode: 'preserve_store_reais',
      food99ProfitPctBasis: 'on_price',
      food99TargetProfitReais: Number(
        (refStoreProfit > 0 ? refStoreProfit : Math.max(0, snapshot.profitReaisOnSuggested)).toFixed(2)
      ),
      food99TargetProfitPct: snapshot.profitMargin,
    };
  }

  // Keeta
  const keetaConfig = platformConfig.keeta;
  const defaultKeetaBands = cloneKeetaDistanceBands(keetaConfig.distanceBands);
  const defaultKeetaBandId =
    keetaConfig.defaultDistanceBandId &&
    defaultKeetaBands.some((b) => b.id === keetaConfig.defaultDistanceBandId)
      ? keetaConfig.defaultDistanceBandId
      : defaultKeetaBands[0]?.id;
  const refStoreProfit =
    snapshot.practicedPrice > 0
      ? snapshot.practicedProfitReais
      : snapshot.profitReaisOnSuggested;
  const hasKeetaPlatformFeeConfigured =
    keetaConfig.platformDeliveryFee !== undefined &&
    Number.isFinite(keetaConfig.platformDeliveryFee) &&
    keetaConfig.platformDeliveryFee > 0;
  const defaultKeetaDeliveryMode: DeliveryMode = hasKeetaPlatformFeeConfigured
    ? 'platform'
    : 'own';
  const defaultKeetaFreightMode: KeetaFreightMode =
    keetaConfig.defaultFreightMode ?? 'free_store';

  return {
    deliveryMode: defaultKeetaDeliveryMode,
    freightMode: defaultKeetaFreightMode === 'free_store' ? 'free' : 'charged',
    freightChargedToCustomer: keetaConfig.defaultCustomerFreight ?? 0,
    deliveryCostPaid: snapshot.keeta.delivery,
    promoType: 'none',
    storeCouponValue: snapshot.keeta.coupon > 0 ? snapshot.keeta.coupon : 5,
    smartCampaignValue: 5,
    platformCouponValue: 5,
    campaignDiscountValue: 5,
    campaignStoreSharePct: 100,
    commissionPctOverride: undefined,
    simulatedProductPrice: null,
    keetaFeeBaseMode: keetaConfig.feeBaseMode ?? 'after_store_promo',
    keetaLogisticsSelection: keetaConfig.defaultLogisticsSelection ?? 'band',
    keetaDistanceBandId: defaultKeetaBandId,
    keetaDistanceBands: undefined,
    keetaFreightMode: defaultKeetaFreightMode,
    keetaOriginalFreight: keetaConfig.defaultCustomerFreight ?? null,
    keetaDeliveryDiscount: keetaConfig.defaultDeliveryDiscount ?? null,
    keetaDeliveryDiscountConfirmedPlatformReimbursed: Boolean(
      keetaConfig.defaultDeliveryDiscountConfirmedPlatformReimbursed
    ),
    keetaDeliveryDiscountStoreSharePct:
      keetaConfig.defaultDeliveryDiscountStoreSharePct ?? 100,
    keetaFreeDeliveryStoreCost: keetaConfig.defaultFreeDeliveryStoreCost ?? 0,
    keetaItemsPerOrder: keetaConfig.defaultItemsPerOrder ?? null,
    keetaChargeFeesOnOwnFreight: true,
    keetaCouponKind: 'none',
    keetaStoreCouponMode: 'fixed',
    keetaStoreCouponPct: 10,
    keetaPlatformCouponMode: 'fixed',
    keetaPlatformCouponPct: 10,
    keetaCouponStoreSharePct: 50,
    keetaCouponConfirmedPlatformReimbursed: false,
    keetaProfitGoalMode: 'preserve_store_reais',
    keetaProfitPctBasis: 'on_price',
    keetaTargetProfitReais: Number(
      (refStoreProfit > 0 ? refStoreProfit : Math.max(0, snapshot.profitReaisOnSuggested)).toFixed(2)
    ),
    keetaTargetProfitPct: snapshot.profitMargin,
  };
}

/**
 * Resolve o percentual efetivo de comissão do canal para a modalidade logística selecionada,
 * respeitando as configurações salvas do produto/loja e as taxas documentadas no projeto.
 */
export function resolveChannelCommissionPct(
  channel: PricingChannelKey,
  deliveryMode: DeliveryMode,
  snapshot: ProductPricingSnapshot,
  platformConfig?: PlatformConfig,
  product?: Product
): number {
  if (channel === 'loja') return 0;
  if (channel === 'ifood') {
    if (deliveryMode === 'partner') {
      return Math.max(snapshot.ifood.fee, 23);
    }
    return snapshot.ifood.fee;
  }
  if (channel === 'food99') {
    return resolveFood99CommissionForMode({
      deliveryMode: deliveryMode === 'platform' ? 'platform' : 'own',
      productFood99: product?.pricing?.food99,
      platformFood99: platformConfig?.food99,
      fallbackFee: snapshot.food99.fee,
    });
  }
  return resolveKeetaCommissionForMode({
    deliveryMode: deliveryMode === 'platform' ? 'platform' : 'own',
    productKeeta: product?.pricing?.keeta,
    platformKeeta: platformConfig?.keeta,
    fallbackFee: snapshot.keeta.fee,
  });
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
  platformConfig?: PlatformConfig;
}): SimulationResult {
  const { channel, product, snapshot, cfiConfig, options, platformConfig } = params;
  const cmvReais = snapshot.cmv;
  const totalCfiCostPct = snapshot.totalCfiCost;
  const targetMarginPct = snapshot.profitMargin;
  const practicedStorePrice = snapshot.practicedPrice;

  const gaps: string[] = [];

  // 1. Taxas do canal (mantém 0 na loja física)
  const rawCommissionPct =
    options.commissionPctOverride !== undefined
      ? options.commissionPctOverride
      : resolveChannelCommissionPct(
          channel,
          options.deliveryMode,
          snapshot,
          platformConfig,
          product
        );
  const commissionPct =
    typeof rawCommissionPct === 'number' && Number.isFinite(rawCommissionPct) && rawCommissionPct >= 0
      ? rawCommissionPct
      : 0;

  const rawOnlinePaymentPct =
    channel === 'loja'
      ? 0
      : channel === 'ifood'
      ? snapshot.ifood.onlinePayment
      : channel === 'food99'
      ? options.food99OnlinePaymentPctOverride ?? snapshot.food99.onlinePayment
      : options.keetaOnlinePaymentPctOverride ?? snapshot.keeta.onlinePayment;
  const onlinePaymentPct =
    typeof rawOnlinePaymentPct === 'number' && Number.isFinite(rawOnlinePaymentPct) && rawOnlinePaymentPct >= 0
      ? rawOnlinePaymentPct
      : 0;

  const rawAnticipationPct =
    channel === 'loja'
      ? 0
      : channel === 'ifood'
      ? snapshot.ifood.anticipation
      : channel === 'food99'
      ? options.food99AnticipationPctOverride ?? snapshot.food99.anticipation
      : options.keetaAnticipationPctOverride ?? snapshot.keeta.anticipation;
  const anticipationPct =
    typeof rawAnticipationPct === 'number' && Number.isFinite(rawAnticipationPct) && rawAnticipationPct >= 0
      ? rawAnticipationPct
      : 0;

  const totalMarketplaceFeesPct = Number(
    (commissionPct + onlinePaymentPct + anticipationPct).toFixed(4)
  );

  // Caminho isolado para iFood Hits (não altera os canais nem promoções convencionais)
  if (channel === 'ifood' && options.promoType === 'ifood_hits') {
    return computeIfoodHitsChannelSimulation({
      product,
      snapshot,
      options,
      platformConfig,
      cmvReais,
      totalCfiCostPct,
      targetMarginPct,
      practicedStorePrice,
      commissionPct,
      onlinePaymentPct,
      anticipationPct,
      totalMarketplaceFeesPct,
    });
  }

  // Caminho isolado para 99Food (não altera Venda Direta, iFood, iFood Hits ou Keeta)
  if (channel === 'food99') {
    return computeFood99ChannelSimulation({
      product,
      snapshot,
      options,
      platformConfig,
      cmvReais,
      totalCfiCostPct,
      targetMarginPct,
      practicedStorePrice,
      commissionPct,
      onlinePaymentPct,
      anticipationPct,
      totalMarketplaceFeesPct,
    });
  }

  // Caminho isolado para Keeta (não altera Venda Direta, iFood, iFood Hits ou 99Food)
  if (channel === 'keeta') {
    return computeKeetaChannelSimulation({
      product,
      snapshot,
      options,
      platformConfig,
      cmvReais,
      totalCfiCostPct,
      targetMarginPct,
      practicedStorePrice,
      commissionPct,
      onlinePaymentPct,
      anticipationPct,
      totalMarketplaceFeesPct,
    });
  }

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
    promoDiscountToCustomer = 0;
    storePromoSubsidy = val;
    platformPromoSubsidy = 0;
    subsidyResponsibleLabel = 'Investimento da loja por pedido (CI)';
  } else if (options.promoType === 'ifood_coupon' || options.promoType === 'platform_coupon') {
    const val = Math.max(0, options.platformCouponValue);
    promoDiscountToCustomer = val;
    storePromoSubsidy = 0;
    platformPromoSubsidy = val;
    const platformName = channel === 'ifood' ? 'iFood' : 'Plataforma';
    subsidyResponsibleLabel = `100% subsidiado pelo ${platformName}`;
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

  const freightChargedToCustomer =
    isOwnDelivery && options.freightMode === 'charged'
      ? Math.max(0, options.freightChargedToCustomer)
      : 0;

  const deliveryCostPaidToCourier = hasDelivery ? Math.max(0, options.deliveryCostPaid) : 0;

  const variableCfiOnlyPct = variableTaxPercent(cfiConfig);

  const freightFeeRatePct =
    channel === 'loja' ? variableCfiOnlyPct : totalMarketplaceFeesPct;
  const freightFeesReais =
    freightChargedToCustomer > 0 ? freightChargedToCustomer * (freightFeeRatePct / 100) : 0;

  // 4. Preço oficial da tabela e Preço necessário para a meta configurada
  const officialChannelPrice =
    channel === 'loja'
      ? snapshot.storePrice
      : channel === 'ifood'
      ? snapshot.ifood.price
      : snapshot.keeta.price;

  // Marketplace deriva da venda direta mestra: praticado direto (ou sugerido
  // direto sem praticado) = mesmo lucro em R$. Loja segue pela meta %.
  const baseRequiredStoreRevenue =
    channel === 'loja'
      ? calculateStorePrice(cmvReais, totalCfiCostPct, targetMarginPct)
      : snapshot.activeReferencePrice;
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

  const netTransferToStore =
    netAfterDeliveryAndFreight - marketplaceFeesOnProductReais - storeCampaignFeeReais;

  const cfiReais = Math.max(0, netTransferToStore) * (totalCfiCostPct / 100);
  const profitReais = netTransferToStore - cfiReais - cmvReais;

  const cmvPctOnPrice = productPrice > 0 ? (cmvReais / productPrice) * 100 : 0;
  const cfiPctOnPrice = productPrice > 0 ? (cfiReais / productPrice) * 100 : 0;
  const profitPctOnPrice = productPrice > 0 ? (profitReais / productPrice) * 100 : 0;
  const profitPctOnStoreBase =
    baseRequiredStoreRevenue > 0 ? (profitReais / baseRequiredStoreRevenue) * 100 : profitPctOnPrice;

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

function evaluateHitsUnitNumbers(params: {
  registrationPrice: number;
  commissionPct: number;
  onlinePaymentPct: number;
  anticipationPct: number;
  cmvReais: number;
  totalCfiCostPct: number;
  storeFreightDrainReais: number;
  freightSubsidyReais: number;
  customerFreightAllocatedReais: number;
  deliveryCostPaidToCourier: number;
}) {
  const {
    registrationPrice,
    commissionPct,
    onlinePaymentPct,
    anticipationPct,
    cmvReais,
    totalCfiCostPct,
    storeFreightDrainReais,
    freightSubsidyReais,
    customerFreightAllocatedReais,
    deliveryCostPaidToCourier,
  } = params;

  const discountInfo = getIfoodHitsDiscountInfo(registrationPrice);
  const feeBaseReais = discountInfo.productAfterDiscount;

  const commissionReais = feeBaseReais * (commissionPct / 100);
  const onlinePaymentReais = feeBaseReais * (onlinePaymentPct / 100);
  const anticipationReais = feeBaseReais * (anticipationPct / 100);
  const marketplaceFeesOnProductReais =
    commissionReais + onlinePaymentReais + anticipationReais;

  const productNetTransferReais = feeBaseReais - marketplaceFeesOnProductReais;
  const platformNetTransferReais =
    productNetTransferReais + customerFreightAllocatedReais + freightSubsidyReais;

  // Saldo positivo de frete NÃO entra no cálculo do lucro do produto
  const netTransferToStore = productNetTransferReais - Math.max(0, storeFreightDrainReais);
  const cfiBaseReais = Math.max(0, netTransferToStore);
  const cfiReais = cfiBaseReais * (totalCfiCostPct / 100);
  const cfiPctOnRegistrationPrice =
    registrationPrice > 0 ? (cfiReais / registrationPrice) * 100 : 0;
  const profitReais = netTransferToStore - cfiReais - cmvReais;
  const profitPctOnPrice = registrationPrice > 0 ? (profitReais / registrationPrice) * 100 : 0;

  const productOnlyCfiReais = Math.max(0, productNetTransferReais) * (totalCfiCostPct / 100);
  const productOnlyProfitReais = productNetTransferReais - productOnlyCfiReais - cmvReais;
  const productOnlyProfitPctOnPrice =
    registrationPrice > 0 ? (productOnlyProfitReais / registrationPrice) * 100 : 0;

  const expectedTotalIfZeroDrain = platformNetTransferReais - deliveryCostPaidToCourier;
  void expectedTotalIfZeroDrain;

  return {
    discountInfo,
    feeBaseReais,
    commissionReais,
    onlinePaymentReais,
    anticipationReais,
    marketplaceFeesOnProductReais,
    productNetTransferReais,
    platformNetTransferReais,
    netTransferToStore,
    cfiBaseReais,
    cfiReais,
    cfiPctOnRegistrationPrice,
    profitReais,
    profitPctOnPrice,
    productOnlyProfitReais,
    productOnlyProfitPctOnPrice,
  };
}

function formatReais(val: number): string {
  return val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function isValidConfiguredRate(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function computeIfoodHitsChannelSimulation(params: {
  product: Product;
  snapshot: ProductPricingSnapshot;
  options: ChannelSimOptions;
  platformConfig?: PlatformConfig;
  cmvReais: number;
  totalCfiCostPct: number;
  targetMarginPct: number;
  practicedStorePrice: number;
  commissionPct: number;
  onlinePaymentPct: number;
  anticipationPct: number;
  totalMarketplaceFeesPct: number;
}): SimulationResult {
  const {
    product,
    snapshot,
    options,
    platformConfig,
    cmvReais,
    totalCfiCostPct,
    targetMarginPct,
    practicedStorePrice,
    commissionPct,
    onlinePaymentPct,
    anticipationPct,
    totalMarketplaceFeesPct,
  } = params;

  const gaps: string[] = [];
  const missingContractualData: string[] = [];

  // Verificação individual das 5 informações contratuais/operacionais sem confundir zero configurado com dado ausente
  const rawProdIfood = product.pricing?.ifood;
  const rawPlatIfood = platformConfig?.ifood;

  const rawFeeSource =
    options.commissionPctOverride !== undefined
      ? options.commissionPctOverride
      : rawProdIfood?.fee !== undefined
      ? rawProdIfood.fee
      : rawPlatIfood !== undefined
      ? rawPlatIfood.fee
      : snapshot.ifood.fee;
  if (!isValidConfiguredRate(rawFeeSource)) {
    missingContractualData.push('Comissão contratual do iFood não informada');
  }

  const rawOnlineSource =
    rawProdIfood?.onlinePayment !== undefined
      ? rawProdIfood.onlinePayment
      : rawPlatIfood !== undefined
      ? rawPlatIfood.onlinePayment
      : snapshot.ifood.onlinePayment;
  if (!isValidConfiguredRate(rawOnlineSource)) {
    missingContractualData.push('Taxa de pagamento online do iFood não cadastrada');
  }

  const rawAnticipationSource =
    rawProdIfood?.anticipation !== undefined
      ? rawProdIfood.anticipation
      : rawPlatIfood !== undefined
      ? rawPlatIfood.anticipation
      : snapshot.ifood.anticipation;
  if (!isValidConfiguredRate(rawAnticipationSource)) {
    missingContractualData.push('Taxa de antecipação de recebíveis do iFood não informada');
  }

  const hasValidDeliveryMode =
    options.deliveryMode === 'own' || options.deliveryMode === 'partner';
  if (!hasValidDeliveryMode) {
    missingContractualData.push(
      'Modalidade de entrega do iFood não selecionada (Entrega própria ou Entrega parceira)'
    );
  }

  const rawDeliverySource =
    options.deliveryCostPaid !== undefined
      ? options.deliveryCostPaid
      : rawProdIfood?.delivery !== undefined
      ? rawProdIfood.delivery
      : rawPlatIfood?.delivery;
  if (!isValidConfiguredRate(rawDeliverySource)) {
    missingContractualData.push(
      options.deliveryMode === 'partner'
        ? 'Eventual custo logístico adicional da Entrega Parceira não informado'
        : 'Custo da entrega própria (entregador) não informado'
    );
  }

  if (
    isValidConfiguredRate(rawFeeSource) &&
    isValidConfiguredRate(rawOnlineSource) &&
    isValidConfiguredRate(rawAnticipationSource) &&
    totalMarketplaceFeesPct <= 0
  ) {
    missingContractualData.push(
      'Todas as taxas contratuais do iFood (comissão, pagamento online e antecipação) estão em 0%. Confirme as taxas reais do contrato para obter recomendação definitiva.'
    );
  } else if (isValidConfiguredRate(rawFeeSource) && rawFeeSource <= 0) {
    missingContractualData.push(
      'Comissão contratual do iFood está em 0%. Verifique os parâmetros contratuais da loja antes de adotar este preço.'
    );
  }

  const isPartnerDelivery = options.deliveryMode === 'partner';
  const subsidyPolicy: HitsFreightSubsidyPolicy =
    options.hitsFreightSubsidyPolicy ?? 'unconfirmed_rule';
  const freight = calculateIfoodHitsFreightBreakdown({
    deliveryCostPaid: isValidConfiguredRate(rawDeliverySource) ? rawDeliverySource : 0,
    isPartnerDelivery,
    freightMode: options.hitsFreightMode ?? 'customer_pays_excess',
    customDeliveryFee: options.hitsCustomDeliveryFee,
    itemsPerOrder: options.hitsItemsPerOrder ?? null,
    subsidyPolicy,
  });

  if (
    !isPartnerDelivery &&
    subsidyPolicy === 'unconfirmed_rule' &&
    (freight.courierCostPerOrder > 0 || freight.appDeliveryFeePerOrder > 0)
  ) {
    missingContractualData.push(
      'Regra contratual do subsídio de frete do iFood Hits não confirmada (confirme se o valor até R$ 6,99 é creditado à loja ou apenas benefício ao consumidor)'
    );
  }

  const isEstimateOnly = missingContractualData.length > 0;
  for (const missingItem of missingContractualData) {
    gaps.push(missingItem);
  }

  // Referência real da loja (praticado quando válido; sugerido quando não houver praticado)
  // Sem Math.max(0, ...) para não mascarar prejuízo já existente na loja!
  const hasValidPracticedPrice = snapshot.practicedPrice > 0;
  const storeReferenceSource: 'practiced' | 'suggested' = hasValidPracticedPrice
    ? 'practiced'
    : 'suggested';
  const storeReferencePrice = hasValidPracticedPrice
    ? snapshot.practicedPrice
    : snapshot.storePrice;
  const storeReferenceProfitReais = hasValidPracticedPrice
    ? snapshot.practicedProfitReais
    : snapshot.profitReaisOnSuggested;
  const storeReferenceProfitPct = hasValidPracticedPrice
    ? snapshot.practicedProfitPct
    : targetMarginPct;

  const storeReferenceStatus: 'profit' | 'breakeven' | 'loss' =
    storeReferenceProfitReais < -0.005
      ? 'loss'
      : storeReferenceProfitReais <= 0.005
      ? 'breakeven'
      : 'profit';

  let storeLossAlert: string | null = null;
  if (storeReferenceStatus === 'loss') {
    storeLossAlert = `Alerta de prejuízo na loja: com o preço praticado atual de ${formatReais(storeReferencePrice)}, este produto já apresenta prejuízo de ${formatReais(storeReferenceProfitReais)} (${storeReferenceProfitPct.toFixed(1).replace('.', ',')}%). O iFood Hits não deve repetir esse prejuízo — o ponto de equilíbrio apenas zera a perda; defina uma meta positiva para recuperar margem.`;
    gaps.push(storeLossAlert);
  } else if (storeReferenceStatus === 'breakeven') {
    storeLossAlert = `Atenção: na referência atual da loja (${formatReais(storeReferencePrice)}), o lucro é de R$ 0,00 (equilíbrio). O cálculo base no iFood Hits indica apenas o ponto de equilíbrio — selecione uma meta positiva em R$ ou % para gerar lucro.`;
    gaps.push(storeLossAlert);
  }

  const storeFreightDrainReais = freight.storeAbsorbedFreight;

  const profitGoalMode: HitsProfitGoalMode =
    options.simulatedProductPrice !== null
      ? 'manual_price'
      : options.hitsProfitGoalMode ?? 'preserve_store_reais';

  const sameStorePctSolvedPrice = solveIfoodHitsPriceForTargetProfitPercent({
    cmvReais,
    totalCfiCostPct,
    totalMarketplaceFeesPct,
    targetProfitPct: targetMarginPct,
    storeFreightDrainReais,
  });

  const breakEvenSolvedPrice = solveIfoodHitsPriceForTargetProfitReais({
    cmvReais,
    totalCfiCostPct,
    totalMarketplaceFeesPct,
    targetProfitReais: 0,
    storeFreightDrainReais,
  });

  // Quando a loja está em lucro positivo, preserva exatamente o lucro real de referência;
  // quando está em prejuízo ou equilíbrio, o piso padrão resolve o ponto de equilíbrio (R$ 0,00)
  // sem jamais rotulá-lo como "lucro preservado", e calcula separadamente o preço de recuperação.
  const storePreservingSolvedPrice =
    storeReferenceStatus === 'profit'
      ? solveIfoodHitsPriceForTargetProfitReais({
          cmvReais,
          totalCfiCostPct,
          totalMarketplaceFeesPct,
          targetProfitReais: storeReferenceProfitReais,
          storeFreightDrainReais,
        })
      : breakEvenSolvedPrice;

  const positiveRecoveryTargetReais =
    snapshot.profitReaisOnSuggested > 0.005
      ? snapshot.profitReaisOnSuggested
      : storeReferencePrice > 0 && targetMarginPct > 0
      ? (storeReferencePrice * targetMarginPct) / 100
      : 0;

  const recoveryRegistrationPrice =
    storeReferenceStatus === 'profit'
      ? storePreservingSolvedPrice
      : positiveRecoveryTargetReais > 0.005
      ? solveIfoodHitsPriceForTargetProfitReais({
          cmvReais,
          totalCfiCostPct,
          totalMarketplaceFeesPct,
          targetProfitReais: positiveRecoveryTargetReais,
          storeFreightDrainReais,
        })
      : sameStorePctSolvedPrice;

  let activeGoalSolvedPrice: number | null = storePreservingSolvedPrice;
  if (profitGoalMode === 'same_store_pct') {
    activeGoalSolvedPrice = sameStorePctSolvedPrice;
  } else if (profitGoalMode === 'custom_pct') {
    activeGoalSolvedPrice = solveIfoodHitsPriceForTargetProfitPercent({
      cmvReais,
      totalCfiCostPct,
      totalMarketplaceFeesPct,
      targetProfitPct: options.hitsTargetProfitPct ?? targetMarginPct,
      storeFreightDrainReais,
    });
  } else if (profitGoalMode === 'custom_reais') {
    activeGoalSolvedPrice = solveIfoodHitsPriceForTargetProfitReais({
      cmvReais,
      totalCfiCostPct,
      totalMarketplaceFeesPct,
      targetProfitReais:
        options.hitsTargetProfitReais ??
        (storeReferenceStatus === 'profit'
          ? storeReferenceProfitReais
          : positiveRecoveryTargetReais),
      storeFreightDrainReais,
    });
  }

  const hasViableSolution =
    options.simulatedProductPrice !== null ? true : activeGoalSolvedPrice !== null;

  let infeasibleSolutionMessage: string | null = null;
  if (activeGoalSolvedPrice === null && profitGoalMode !== 'manual_price') {
    infeasibleSolutionMessage =
      'Não existe solução matemática viável para atingir essa meta percentual considerando a soma atual de taxas do iFood e CFI.';
    gaps.push(infeasibleSolutionMessage);
  }

  const recommendedRegistrationPrice = isEstimateOnly
    ? null
    : storeReferenceStatus === 'profit'
    ? storePreservingSolvedPrice
    : recoveryRegistrationPrice ?? breakEvenSolvedPrice;

  const requiredPriceForConfiguredMargin =
    recoveryRegistrationPrice ?? storePreservingSolvedPrice ?? activeGoalSolvedPrice ?? snapshot.ifood.price;

  const productPrice =
    options.simulatedProductPrice !== null
      ? Math.max(0, options.simulatedProductPrice)
      : activeGoalSolvedPrice ?? snapshot.ifood.price;

  const evaluated = evaluateHitsUnitNumbers({
    registrationPrice: productPrice,
    commissionPct,
    onlinePaymentPct,
    anticipationPct,
    cmvReais,
    totalCfiCostPct,
    storeFreightDrainReais,
    freightSubsidyReais: freight.confirmedFreightCredit,
    customerFreightAllocatedReais: freight.customerFreightPaid,
    deliveryCostPaidToCourier: freight.courierCost,
  });

  const {
    discountInfo,
    feeBaseReais,
    commissionReais,
    onlinePaymentReais,
    anticipationReais,
    marketplaceFeesOnProductReais,
    productNetTransferReais,
    platformNetTransferReais,
    netTransferToStore,
    cfiBaseReais,
    cfiReais,
    cfiPctOnRegistrationPrice,
    profitReais,
    profitPctOnPrice,
    productOnlyProfitReais,
    productOnlyProfitPctOnPrice,
  } = evaluated;

  if (discountInfo.eligibilityAlert) {
    gaps.push(discountInfo.eligibilityAlert);
  }

  const productChargedToCustomer = discountInfo.productAfterDiscount;
  // O frete pago pelo cliente no pedido reflete o pedido completo
  const freightChargedToCustomer = freight.customerFreightPaidPerOrder;
  const customerPaysTotal = productChargedToCustomer + freightChargedToCustomer;
  const deliveryCostPaidToCourier = freight.courierCost;

  const netAfterDeliveryAndFreight =
    productChargedToCustomer +
    freight.customerFreightPaid +
    freight.confirmedFreightCredit -
    deliveryCostPaidToCourier;

  const cmvPctOnPrice = productPrice > 0 ? (cmvReais / productPrice) * 100 : 0;
  const cfiPctOnPrice = cfiPctOnRegistrationPrice;
  const profitPctOnStoreBase =
    storeReferencePrice > 0 ? (profitReais / storeReferencePrice) * 100 : profitPctOnPrice;

  // Comparação comercial: preço pago pelo cliente no Hits vs referência real da loja física
  const commercialComparison = compareHitsVsStorePrice({
    storeReferencePrice,
    registrationPrice: productPrice,
    customerProductPaid: productChargedToCustomer,
  });

  if (commercialComparison.alertMessage) {
    gaps.push(commercialComparison.alertMessage);
  }

  // Preço recomendado na melhor entrega conforme a política contratual ativa
  const optimalFreight = calculateIfoodHitsFreightBreakdown({
    deliveryCostPaid: freight.courierCostPerOrder,
    isPartnerDelivery,
    freightMode: 'customer_pays_excess',
    itemsPerOrder: freight.itemsPerOrder,
    subsidyPolicy,
  });
  const optimalDeliveryTargetReais =
    storeReferenceStatus === 'profit' ? storeReferenceProfitReais : 0;
  const optimalDeliveryPrice = solveIfoodHitsPriceForTargetProfitReais({
    cmvReais,
    totalCfiCostPct,
    totalMarketplaceFeesPct,
    targetProfitReais: optimalDeliveryTargetReais,
    storeFreightDrainReais: isPartnerDelivery
      ? storeFreightDrainReais
      : optimalFreight.storeAbsorbedFreight,
  });

  const deliveryConsultant = buildDeliveryConsultantAdvice({
    freight,
    profitReais,
    targetStoreProfitReais:
      storeReferenceStatus === 'profit' ? storeReferenceProfitReais : positiveRecoveryTargetReais,
    commissionPct,
    ownCommissionPct: snapshot.ifood.fee,
    recommendedPriceCurrentDelivery: storePreservingSolvedPrice,
    recommendedPriceOptimalDelivery: optimalDeliveryPrice,
  });

  // Comparador de cenários automático
  const scenarios: HitsScenarioComparisonItem[] = [];

  const pushScenario = (
    item: Omit<
      HitsScenarioComparisonItem,
      | 'feasible'
      | 'registrationPrice'
      | 'automaticDiscount'
      | 'customerProductPrice'
      | 'customerFreight'
      | 'profitReais'
      | 'profitPct'
      | 'storeFreightAbsorbed'
      | 'freightSurplus'
    > & { solvedPrice: number | null; drain?: number; customFreight?: number }
  ) => {
    const drain = item.drain ?? storeFreightDrainReais;
    const freightPaidByCustomer = item.customFreight ?? freightChargedToCustomer;

    if (item.solvedPrice === null) {
      scenarios.push({
        id: item.id,
        label: item.label,
        subtitle: item.subtitle,
        isRecommended: item.isRecommended,
        isActive: item.isActive,
        feasible: false,
        registrationPrice: null,
        automaticDiscount: 0,
        customerProductPrice: null,
        customerFreight: freightPaidByCustomer,
        profitReais: null,
        profitPct: null,
        storeFreightAbsorbed: drain,
        freightSurplus: freight.freightSurplus,
        applyMode: item.applyMode,
        applyTargetValue: item.applyTargetValue,
        applyFreightMode: item.applyFreightMode,
        note: 'Meta inviável com as taxas atuais.',
      });
      return;
    }

    const res = evaluateHitsUnitNumbers({
      registrationPrice: item.solvedPrice,
      commissionPct,
      onlinePaymentPct,
      anticipationPct,
      cmvReais,
      totalCfiCostPct,
      storeFreightDrainReais: drain,
      freightSubsidyReais: freight.confirmedFreightCredit,
      customerFreightAllocatedReais: freight.customerFreightPaid,
      deliveryCostPaidToCourier: freight.courierCost,
    });

    scenarios.push({
      id: item.id,
      label: item.label,
      subtitle: item.subtitle,
      isRecommended: item.isRecommended,
      isActive: item.isActive,
      feasible: true,
      registrationPrice: item.solvedPrice,
      automaticDiscount: res.discountInfo.automaticDiscount,
      customerProductPrice: res.discountInfo.productAfterDiscount,
      customerFreight: freightPaidByCustomer,
      profitReais: res.profitReais,
      profitPct: res.profitPctOnPrice,
      storeFreightAbsorbed: drain,
      freightSurplus: drain > 0 ? 0 : freight.freightSurplus,
      applyMode: item.applyMode,
      applyTargetValue: item.applyTargetValue,
      applyFreightMode: item.applyFreightMode,
      note: item.note,
    });
  };

  if (storeReferenceStatus === 'profit') {
    pushScenario({
      id: 'recommended_store_profit',
      label:
        storeReferenceSource === 'practiced'
          ? 'Recomendado (Lucro praticado na loja)'
          : 'Recomendado (Lucro sugerido da loja)',
      subtitle: `Preserva ${formatReais(storeReferenceProfitReais)} líquidos`,
      isRecommended: !isEstimateOnly,
      isActive: profitGoalMode === 'preserve_store_reais',
      solvedPrice: storePreservingSolvedPrice,
      applyMode: 'preserve_store_reais',
      note:
        storeReferenceSource === 'practiced'
          ? 'Preserva o lucro líquido real obtido no preço praticado da loja.'
          : 'Preserva o ganho unitário sugerido da loja em R$.',
    });
  } else {
    pushScenario({
      id: 'recommended_store_profit',
      label: 'Ponto de equilíbrio (R$ 0,00)',
      subtitle: 'Apenas zera custos e taxas (sem lucro)',
      isRecommended: false,
      isActive: profitGoalMode === 'preserve_store_reais',
      solvedPrice: breakEvenSolvedPrice,
      applyMode: 'preserve_store_reais',
      note:
        storeReferenceStatus === 'loss'
          ? `Na loja o produto tem prejuízo de ${formatReais(storeReferenceProfitReais)}. Este valor apenas empata (não gera lucro).`
          : 'A referência da loja está zerada; este valor apenas empata custos e taxas.',
    });

    if (recoveryRegistrationPrice !== null && positiveRecoveryTargetReais > 0.005) {
      pushScenario({
        id: 'recovery_margin',
        label: `Recuperar margem (${formatReais(positiveRecoveryTargetReais)}/un.)`,
        subtitle: `Retoma a meta positiva de ${targetMarginPct.toFixed(1).replace('.', ',')}% na loja`,
        isRecommended: !isEstimateOnly,
        isActive:
          profitGoalMode === 'custom_reais' &&
          Math.abs((options.hitsTargetProfitReais ?? 0) - positiveRecoveryTargetReais) < 0.05,
        solvedPrice: recoveryRegistrationPrice,
        applyMode: 'custom_reais',
        applyTargetValue: Number(positiveRecoveryTargetReais.toFixed(2)),
        note: 'Recomendado para sair do prejuízo/empate e gerar lucro líquido real.',
      });
    }
  }

  pushScenario({
    id: 'same_store_pct',
    label: `Mesmo % da loja (${targetMarginPct.toFixed(1).replace('.', ',')}%)`,
    subtitle: 'Margem aplicada sobre o preço no iFood',
    isRecommended: false,
    isActive: profitGoalMode === 'same_store_pct',
    solvedPrice: sameStorePctSolvedPrice,
    applyMode: 'same_store_pct',
    note: 'Garante o mesmo percentual de lucro sobre o valor anunciado no app.',
  });

  const reducedMarginTarget = Math.max(5, Number((targetMarginPct - 5).toFixed(1)));
  const reducedSolvedPrice = solveIfoodHitsPriceForTargetProfitPercent({
    cmvReais,
    totalCfiCostPct,
    totalMarketplaceFeesPct,
    targetProfitPct: reducedMarginTarget,
    storeFreightDrainReais,
  });

  pushScenario({
    id: 'reduced_margin',
    label: `Meta reduzida (${reducedMarginTarget.toFixed(1).replace('.', ',')}%)`,
    subtitle: 'Estratégia competitiva de giro',
    isRecommended: false,
    isActive:
      profitGoalMode === 'custom_pct' &&
      Math.abs((options.hitsTargetProfitPct ?? 0) - reducedMarginTarget) < 0.05,
    solvedPrice: reducedSolvedPrice,
    applyMode: 'custom_pct',
    applyTargetValue: reducedMarginTarget,
    note: 'Reduz o preço final para aumentar conversão, com menor lucro unitário.',
  });

  if (
    profitGoalMode === 'custom_reais' ||
    (profitGoalMode === 'custom_pct' &&
      Math.abs((options.hitsTargetProfitPct ?? 0) - reducedMarginTarget) >= 0.05)
  ) {
    const isAlreadyRecoveryRow =
      storeReferenceStatus !== 'profit' &&
      profitGoalMode === 'custom_reais' &&
      Math.abs((options.hitsTargetProfitReais ?? 0) - positiveRecoveryTargetReais) < 0.05;
    if (!isAlreadyRecoveryRow) {
      pushScenario({
        id: 'custom_goal',
        label:
          profitGoalMode === 'custom_reais'
            ? `Meta personalizada (${formatReais(options.hitsTargetProfitReais ?? positiveRecoveryTargetReais)})`
            : `Meta personalizada (${(options.hitsTargetProfitPct ?? targetMarginPct).toFixed(1).replace('.', ',')}%)`,
        subtitle: 'Configuração atual selecionada',
        isRecommended: false,
        isActive: true,
        solvedPrice: activeGoalSolvedPrice,
        applyMode: profitGoalMode,
        applyTargetValue:
          profitGoalMode === 'custom_reais'
            ? options.hitsTargetProfitReais
            : options.hitsTargetProfitPct,
        note: 'Cenário calculado para a meta personalizada informada.',
      });
    }
  }

  if (
    profitGoalMode === 'manual_price' &&
    storePreservingSolvedPrice !== null &&
    Math.abs(productPrice - storePreservingSolvedPrice) >= 0.05
  ) {
    pushScenario({
      id: 'current_manual',
      label: 'Preço manual simulado',
      subtitle: 'Valor digitado manualmente',
      isRecommended: false,
      isActive: true,
      solvedPrice: productPrice,
      note:
        profitReais < -0.005
          ? 'Gera prejuízo na operação.'
          : profitReais <= 0.005
          ? 'Apenas atinge o ponto de equilíbrio (lucro zero).'
          : storeReferenceStatus === 'profit' && profitReais + 0.01 < storeReferenceProfitReais
          ? 'Lucro inferior à referência atual da loja.'
          : 'Lucro positivo acima ou igual à referência da loja.',
    });
  }

  if (
    !isPartnerDelivery &&
    deliveryConsultant.recommendedFreightMode === 'customer_pays_excess' &&
    deliveryConsultant.profitGainIfRecommendedReais > 0 &&
    freight.storeAbsorbedFreightPerOrder > 0
  ) {
    const recFreight = calculateIfoodHitsFreightBreakdown({
      deliveryCostPaid: freight.courierCostPerOrder,
      isPartnerDelivery: false,
      freightMode: 'customer_pays_excess',
      itemsPerOrder: freight.itemsPerOrder,
      subsidyPolicy,
    });
    const orderSavings = roundToCents(
      freight.storeAbsorbedFreightPerOrder - recFreight.storeAbsorbedFreightPerOrder
    );
    pushScenario({
      id: 'recommended_delivery',
      label: 'Entrega recomendada (cliente paga excedente)',
      subtitle: `Economiza ${formatReais(orderSavings)}/pedido`,
      isRecommended: false,
      isActive: false,
      solvedPrice: optimalDeliveryPrice,
      drain: recFreight.storeAbsorbedFreight,
      customFreight: recFreight.customerFreightPaidPerOrder,
      applyFreightMode: 'customer_pays_excess',
      note:
        recFreight.storeAbsorbedFreightPerOrder <= 0.005
          ? 'Ao configurar a taxa total real no app, a loja deixa de absorver o frete e recupera margem.'
          : 'Ao cobrar o excedente acima de R$ 6,99 do cliente, a loja reduz o frete absorvido.',
    });
  }

  const refMeta = Math.max(targetMarginPct, 15);
  let scaleTier: PriceScaleTier = 'nao_recomendado';
  if (profitReais <= 0.005) {
    scaleTier = 'nao_recomendado';
  } else if (profitPctOnPrice > 40) {
    scaleTier = 'esplendido';
  } else if (profitPctOnStoreBase + 0.05 < targetMarginPct) {
    scaleTier = profitPctOnStoreBase >= 15 ? 'media_mercado' : 'nao_recomendado';
  } else if (profitPctOnStoreBase >= refMeta * 1.25) {
    scaleTier = 'magnifico';
  } else {
    scaleTier = 'acima_media';
  }

  let tone: ResultTone = 'positive';
  let promoOutcome: PromoOutcome = 'lucrativa';
  let statusHeadline =
    scaleTier === 'esplendido'
      ? 'Esplêndido! Lucro acima de 40%.'
      : scaleTier === 'magnifico'
      ? 'Magnífico! Acima da sua meta no Hits.'
      : storeReferenceSource === 'practiced'
      ? 'Lucro praticado preservado no iFood Hits'
      : 'Lucro preservado no iFood Hits';
  let statusDescription =
    scaleTier === 'esplendido'
      ? 'Rentabilidade excepcional no iFood Hits: lucro líquido acima de 40% após cupom, taxas e custos.'
      : `Para manter seu lucro atual (${formatReais(storeReferenceProfitReais)}), recomendamos cadastrar ${formatReais(productPrice)} (o cliente pagará ${formatReais(productChargedToCustomer)} com cupom de ${formatReais(discountInfo.automaticDiscount)}).`;

  if (!hasViableSolution) {
    tone = 'loss';
    promoOutcome = 'prejuizo';
    statusHeadline = 'Meta matematicamente inviável neste canal';
    statusDescription =
      infeasibleSolutionMessage ||
      'A soma de taxas do iFood, CFI e margem desejada impede solução positiva.';
  } else if (isEstimateOnly) {
    tone = profitReais < -0.005 ? 'loss' : 'warning';
    promoOutcome = profitReais < -0.005 ? 'prejuizo' : 'abaixo_meta';
    statusHeadline = 'Estimativa preliminar no iFood Hits (dados contratuais pendentes)';
    statusDescription = `Faltam informações contratuais indispensáveis (${missingContractualData.join('; ')}). O valor de ${formatReais(productPrice)} é apenas uma estimativa e não constitui recomendação financeira definitiva.`;
  } else if (cmvReais <= 0 && productPrice <= 0) {
    tone = 'warning';
    promoOutcome = 'abaixo_meta';
    statusHeadline = 'Ficha técnica ou preço pendente';
    statusDescription =
      'Cadastre ingredientes na Ficha Técnica ou informe um preço simulado para avaliar a lucratividade.';
  } else if (profitReais < -0.005) {
    tone = 'loss';
    promoOutcome = 'prejuizo';
    statusHeadline = 'Atenção: este cenário gera prejuízo';
    statusDescription = `Cada venda neste valor no iFood Hits consome ${formatReais(Math.abs(profitReais))} do seu caixa após CMV, CFI, frete e taxas.`;
  } else if (storeReferenceStatus === 'loss' && profitGoalMode === 'preserve_store_reais') {
    tone = 'warning';
    promoOutcome = 'abaixo_meta';
    statusHeadline = 'Ponto de equilíbrio no iFood Hits (loja já opera em prejuízo)';
    statusDescription =
      recoveryRegistrationPrice !== null
        ? `Seu preço praticado na loja (${formatReais(storeReferencePrice)}) gera prejuízo de ${formatReais(storeReferenceProfitReais)}. O valor de ${formatReais(productPrice)} apenas zera a perda (ponto de equilíbrio). Para recuperar margem (${formatReais(positiveRecoveryTargetReais)}/un.), cadastre ${formatReais(recoveryRegistrationPrice)}.`
        : `Seu preço praticado na loja (${formatReais(storeReferencePrice)}) gera prejuízo de ${formatReais(storeReferenceProfitReais)}. Este valor apenas atinge o ponto de equilíbrio (R$ 0,00). Defina uma meta positiva para gerar lucro.`;
  } else if (storeReferenceStatus === 'breakeven' && profitGoalMode === 'preserve_store_reais') {
    tone = 'warning';
    promoOutcome = 'abaixo_meta';
    statusHeadline = 'Ponto de equilíbrio no iFood Hits (lucro R$ 0,00)';
    statusDescription = `A referência atual da loja (${formatReais(storeReferencePrice)}) está no ponto de equilíbrio (R$ 0,00). O preço ${formatReais(productPrice)} apenas empata custos e taxas; escolha uma meta positiva em R$ ou % para gerar lucro.`;
  } else if (profitReais <= 0.005) {
    tone = 'warning';
    promoOutcome = 'abaixo_meta';
    statusHeadline = 'No limite do ponto de equilíbrio (R$ 0,00)';
    statusDescription = `O preço ${formatReais(productPrice)} apenas empata custos e taxas (lucro zero). Defina uma meta positiva para gerar lucro líquido.`;
  } else if (profitPctOnStoreBase + 0.05 < targetMarginPct) {
    tone = 'warning';
    promoOutcome = 'abaixo_meta';
    statusHeadline =
      storeReferenceSource === 'practiced' && profitGoalMode === 'preserve_store_reais'
        ? 'Lucro praticado preservado (abaixo da meta configurada)'
        : 'Margem abaixo da meta no iFood Hits';
    statusDescription =
      storeReferenceSource === 'practiced' && profitGoalMode === 'preserve_store_reais'
        ? `O preço ${formatReais(productPrice)} preserva exatamente os ${formatReais(storeReferenceProfitReais)} do seu preço praticado na loja (${storeReferenceProfitPct.toFixed(1).replace('.', ',')}%), embora esteja abaixo da meta ideal configurada (${targetMarginPct.toFixed(1).replace('.', ',')}%).`
        : recoveryRegistrationPrice !== null
        ? `Neste cenário seu lucro cai para ${formatReais(profitReais)}. Para preservar o lucro configurado da loja, o preço recomendado no iFood é ${formatReais(recoveryRegistrationPrice)}.`
        : 'O lucro está abaixo da meta configurada para a loja.';
  }

  const summaryDescription = buildIfoodHitsSummaryDescription({
    discountInfo,
    freight,
    isPartnerDelivery,
  });

  const subsidyResponsibleLabel = discountInfo.hasAutomaticBracket
    ? subsidyPolicy === 'confirmed_credit'
      ? `Cupom automático Hits (${discountInfo.bracket?.label}) · Crédito de frete até R$ 6,99 confirmado p/ loja`
      : subsidyPolicy === 'consumer_benefit_no_store_credit'
      ? `Cupom automático Hits (${discountInfo.bracket?.label}) · Frete grátis ao cliente sem crédito p/ loja`
      : `Cupom automático Hits (${discountInfo.bracket?.label}) · Regra de frete não informada (estimativa)`
    : 'Sem cupom aplicado';

  void product.id;

  return {
    channel: 'ifood',
    deliveryMode: options.deliveryMode,
    freightMode: freightChargedToCustomer > 0 ? 'charged' : 'free',
    promoType: 'ifood_hits',
    productPrice,
    requiredPriceForConfiguredMargin,
    officialChannelPrice: snapshot.ifood.price,
    practicedStorePrice,
    promoDiscountToCustomer: discountInfo.automaticDiscount,
    storePromoSubsidy: discountInfo.automaticDiscount,
    platformPromoSubsidy: freight.confirmedFreightCredit,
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
    freightFeesReais: 0,
    freightFeeRatePct: 0,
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
    hits: {
      registrationPrice: productPrice,
      automaticDiscount: discountInfo.automaticDiscount,
      hasAutomaticBracket: discountInfo.hasAutomaticBracket,
      bracketLabel: discountInfo.bracket?.label ?? null,
      eligibilityStatus: discountInfo.eligibilityStatus,
      eligibilityAlert: discountInfo.eligibilityAlert,
      outOfRangeMessage: discountInfo.outOfRangeMessage,
      productAfterDiscount: discountInfo.productAfterDiscount,
      feeBaseReais,
      storeReferencePrice,
      storeReferenceProfitReais,
      storeReferenceProfitPct,
      storeReferenceSource,
      storeReferenceStatus,
      storeLossAlert,
      breakEvenRegistrationPrice: breakEvenSolvedPrice,
      recoveryRegistrationPrice,
      isEstimateOnly,
      missingContractualData,
      freightMode: freight.freightMode,
      freightSubsidyPolicy: subsidyPolicy,
      itemsPerOrder: freight.itemsPerOrder,
      hasConfiguredItemsPerOrder: freight.hasConfiguredItemsPerOrder,
      courierCostPerOrder: freight.courierCostPerOrder,
      appDeliveryFeePerOrder: freight.appDeliveryFeePerOrder,
      freightSubsidyCap: freight.subsidyCap,
      consumerFreightBenefitPerOrder: freight.consumerFreightBenefitPerOrder,
      confirmedFreightCreditPerOrder: freight.confirmedFreightCreditPerOrder,
      freightSubsidyPerOrder: freight.freightSubsidyPerOrder,
      freightExcessPerOrder: freight.freightExcessPerOrder,
      customerFreightPaidPerOrder: freight.customerFreightPaidPerOrder,
      storeAbsorbedFreightPerOrder: freight.storeAbsorbedFreightPerOrder,
      freightSurplusPerOrder: freight.freightSurplusPerOrder,
      consumerFreightBenefitReais: freight.consumerFreightBenefit,
      confirmedFreightCreditReais: freight.confirmedFreightCredit,
      freightSubsidyReais: freight.freightSubsidy,
      freightExcessReais: freight.freightExcess,
      customerFreightAllocatedReais: freight.customerFreightPaid,
      storeAbsorbedFreightReais: freight.storeAbsorbedFreight,
      freightSurplusReais: freight.freightSurplus,
      freightNetBalanceReais: freight.freightNetBalance,
      excessResponsibilityLabel: freight.excessResponsibilityLabel,
      productNetTransferReais,
      platformNetTransferReais,
      cfiBaseReais,
      cfiPctOnRegistrationPrice,
      productOnlyProfitReais,
      productOnlyProfitPctOnPrice,
      profitGoalMode,
      recommendedRegistrationPrice,
      hasViableSolution,
      infeasibleSolutionMessage,
      commercialComparison,
      deliveryConsultant,
      scenarios,
      summaryDescription,
    },
  };
}

function computeFood99ChannelSimulation(params: {
  product: Product;
  snapshot: ProductPricingSnapshot;
  options: ChannelSimOptions;
  platformConfig?: PlatformConfig;
  cmvReais: number;
  totalCfiCostPct: number;
  targetMarginPct: number;
  practicedStorePrice: number;
  commissionPct: number;
  onlinePaymentPct: number;
  anticipationPct: number;
  totalMarketplaceFeesPct: number;
}): SimulationResult {
  const {
    product,
    snapshot,
    options,
    platformConfig,
    cmvReais,
    totalCfiCostPct,
    targetMarginPct,
    practicedStorePrice,
    commissionPct,
    onlinePaymentPct,
    anticipationPct,
    totalMarketplaceFeesPct,
  } = params;

  const gaps: string[] = [];
  const missingContractualData: string[] = [];

  const deliveryMode: 'own' | 'platform' =
    options.deliveryMode === 'own' ? 'own' : 'platform';
  const enabledCampaigns = resolveFood99EnabledCampaigns(platformConfig?.food99);
  const campaignId: Food99CampaignId = options.food99Campaign ?? 'none';
  const feeBaseMode: Food99FeeBaseMode =
    options.food99FeeBaseMode ?? platformConfig?.food99?.feeBaseMode ?? 'after_store_promo';

  if (totalMarketplaceFeesPct <= 0) {
    missingContractualData.push(
      'Taxas da 99Food estão zeradas (0%). Informe comissão, pagamento online e eventual antecipação conforme seu contrato.'
    );
  } else if (commissionPct <= 0) {
    missingContractualData.push(
      'Comissão da 99Food está em 0%. Verifique a taxa contratada para a loja.'
    );
  }

  if (campaignId !== 'none' && !enabledCampaigns[campaignId]) {
    gaps.push(
      `A campanha ${FOOD99_CAMPAIGN_CATALOG[campaignId].shortLabel} não está habilitada no contrato desta loja em Taxas Globais.`
    );
  }

  const logistics = calculateFood99LogisticsBreakdown({
    deliveryMode,
    logisticsSelection:
      options.food99LogisticsSelection ??
      platformConfig?.food99?.defaultLogisticsSelection ??
      'band',
    distanceBands:
      options.food99DistanceBands ??
      platformConfig?.food99?.distanceBands ??
      [],
    selectedBandId:
      options.food99DistanceBandId ?? platformConfig?.food99?.defaultDistanceBandId,
    ownDeliveryCostPerOrder: options.deliveryCostPaid ?? snapshot.food99.delivery,
    surchargePerOrder:
      options.food99Surcharge ?? platformConfig?.food99?.defaultSurcharge ?? 0,
    freeDeliveryActive:
      options.food99FreeDeliveryActive ??
      (options.freightMode === 'free' &&
        Boolean(platformConfig?.food99?.defaultFreeDeliveryActive)),
    freeDeliveryStoreCostPerOrder:
      options.food99FreeDeliveryStoreCost ??
      platformConfig?.food99?.defaultFreeDeliveryStoreCost ??
      0,
    customerFreightPerOrder:
      options.freightChargedToCustomer ??
      platformConfig?.food99?.defaultCustomerFreight ??
      0,
    itemsPerOrder:
      options.food99ItemsPerOrder !== undefined
        ? options.food99ItemsPerOrder
        : platformConfig?.food99?.defaultItemsPerOrder ?? null,
    newCustomerPromoEnabled: Boolean(options.food99NewCustomerPromoEnabled),
    newCustomerContributionPerOrder: options.food99NewCustomerContribution ?? 0,
    totalMarketplaceFeesPct,
  });

  if (deliveryMode === 'platform' && logistics.hasMissingSelectedBandCost) {
    missingContractualData.push(
      `O valor da faixa de distância "${logistics.selectedBandLabel || 'selecionada'}" não foi informado; cadastre o custo real da sua loja.`
    );
  }
  if (deliveryMode === 'platform' && logistics.hasNoValidBandsForAverage) {
    missingContractualData.push(
      'Nenhuma faixa de distância da Logística 99Food possui valor preenchido para calcular a média.'
    );
  }

  if (logistics.newCustomerPromoEnabled && logistics.newCustomerContributionAppliedPerOrder > 0) {
    gaps.push(
      'Promoção de clientes novos (1º e 2º pedido) ativa apenas nesta simulação. O preço permanente recomendado ignora esse abatimento temporário.'
    );
  }

  const isEstimateOnly = missingContractualData.length > 0;
  for (const item of missingContractualData) {
    gaps.push(item);
  }

  // Referência real da loja
  const hasValidPracticedPrice = snapshot.practicedPrice > 0;
  const storeReferenceSource: 'practiced' | 'suggested' = hasValidPracticedPrice
    ? 'practiced'
    : 'suggested';
  const storeReferencePrice = hasValidPracticedPrice
    ? snapshot.practicedPrice
    : snapshot.storePrice;
  const storeReferenceProfitReais = hasValidPracticedPrice
    ? snapshot.practicedProfitReais
    : snapshot.profitReaisOnSuggested;
  const storeReferenceProfitPct = hasValidPracticedPrice
    ? snapshot.practicedProfitPct
    : targetMarginPct;

  const storeReferenceStatus: 'profit' | 'breakeven' | 'loss' =
    storeReferenceProfitReais < -0.005
      ? 'loss'
      : storeReferenceProfitReais <= 0.005
      ? 'breakeven'
      : 'profit';

  if (storeReferenceStatus === 'loss') {
    gaps.push(
      `Alerta de prejuízo na loja: com o preço praticado de ${formatReais(storeReferencePrice)}, este produto gera prejuízo de ${formatReais(storeReferenceProfitReais)}. Defina uma meta positiva para recuperar margem na 99Food.`
    );
  } else if (storeReferenceStatus === 'breakeven') {
    gaps.push(
      `Na referência da loja (${formatReais(storeReferencePrice)}), o lucro é R$ 0,00 (equilíbrio). Defina uma meta positiva para lucrar na 99Food.`
    );
  }

  // Cupons fixos em R$ (quando nenhuma campanha percentual está selecionada)
  let fixedDiscountToCustomer = 0;
  let fixedStorePromoCost = 0;
  let fixedPlatformSubsidy = 0;
  if (campaignId === 'none') {
    if (options.promoType === 'store_coupon') {
      const val = Math.max(0, options.storeCouponValue);
      fixedDiscountToCustomer = val;
      fixedStorePromoCost = val;
    } else if (options.promoType === 'platform_coupon') {
      const val = Math.max(0, options.platformCouponValue);
      fixedDiscountToCustomer = val;
      fixedPlatformSubsidy = val;
    } else if (options.promoType === 'promo_campaign') {
      const val = Math.max(0, options.campaignDiscountValue);
      const storePct = Math.min(100, Math.max(0, options.campaignStoreSharePct));
      fixedDiscountToCustomer = val;
      fixedStorePromoCost = roundFood99Cents(val * (storePct / 100));
      fixedPlatformSubsidy = roundFood99Cents(val - fixedStorePromoCost);
    }
  }

  const profitGoalMode: Food99ProfitGoalMode =
    options.simulatedProductPrice !== null
      ? 'manual_price'
      : options.food99ProfitGoalMode ?? 'preserve_store_reais';
  const profitPctBasis: Food99ProfitPctBasis = options.food99ProfitPctBasis ?? 'on_price';

  const solveForLogistics = (
    allocatedLogistics: number,
    mode: Food99ProfitGoalMode
  ): number | null => {
    if (mode === 'preserve_store_reais') {
      const targetReais =
        storeReferenceStatus === 'profit' ? storeReferenceProfitReais : 0;
      return solveFood99PriceForTargetProfitReais({
        cmvReais,
        totalCfiCostPct,
        totalMarketplaceFeesPct,
        campaignId,
        feeBaseMode,
        storeLogisticsAllocated: allocatedLogistics,
        targetProfitReais: targetReais,
        fixedStorePromoDrain: fixedStorePromoCost,
        fixedPlatformPromoCredit: fixedPlatformSubsidy,
      });
    }
    if (mode === 'same_store_pct') {
      return solveFood99PriceForTargetProfitPercent({
        cmvReais,
        totalCfiCostPct,
        totalMarketplaceFeesPct,
        campaignId,
        feeBaseMode,
        storeLogisticsAllocated: allocatedLogistics,
        targetProfitPct: targetMarginPct,
        basis: profitPctBasis,
        fixedStorePromoDrain: fixedStorePromoCost,
        fixedPlatformPromoCredit: fixedPlatformSubsidy,
      });
    }
    if (mode === 'custom_pct') {
      return solveFood99PriceForTargetProfitPercent({
        cmvReais,
        totalCfiCostPct,
        totalMarketplaceFeesPct,
        campaignId,
        feeBaseMode,
        storeLogisticsAllocated: allocatedLogistics,
        targetProfitPct: options.food99TargetProfitPct ?? targetMarginPct,
        basis: profitPctBasis,
        fixedStorePromoDrain: fixedStorePromoCost,
        fixedPlatformPromoCredit: fixedPlatformSubsidy,
      });
    }
    if (mode === 'custom_reais') {
      return solveFood99PriceForTargetProfitReais({
        cmvReais,
        totalCfiCostPct,
        totalMarketplaceFeesPct,
        campaignId,
        feeBaseMode,
        storeLogisticsAllocated: allocatedLogistics,
        targetProfitReais:
          options.food99TargetProfitReais ??
          (storeReferenceStatus === 'profit' ? storeReferenceProfitReais : 0),
        fixedStorePromoDrain: fixedStorePromoCost,
        fixedPlatformPromoCredit: fixedPlatformSubsidy,
      });
    }
    return null;
  };

  const permanentRecommendedPrice =
    profitGoalMode === 'manual_price'
      ? solveForLogistics(
          logistics.permanentStoreLogisticsAllocated,
          'preserve_store_reais'
        )
      : solveForLogistics(logistics.permanentStoreLogisticsAllocated, profitGoalMode);

  const simulatedGoalPrice =
    profitGoalMode === 'manual_price'
      ? null
      : solveForLogistics(logistics.simulatedStoreLogisticsAllocated, profitGoalMode);

  const hasViableSolution =
    options.simulatedProductPrice !== null ? true : simulatedGoalPrice !== null;

  let infeasibleSolutionMessage: string | null = null;
  if (simulatedGoalPrice === null && profitGoalMode !== 'manual_price') {
    infeasibleSolutionMessage =
      'Não existe solução matemática viável para atingir essa meta considerando o desconto da campanha, taxas da 99Food e CFI atuais.';
    gaps.push(infeasibleSolutionMessage);
  }

  const requiredPriceForConfiguredMargin =
    solveForLogistics(logistics.permanentStoreLogisticsAllocated, 'same_store_pct') ??
    permanentRecommendedPrice ??
    snapshot.food99.price;

  const productPrice =
    options.simulatedProductPrice !== null
      ? Math.max(0, roundFood99Cents(options.simulatedProductPrice))
      : simulatedGoalPrice ?? permanentRecommendedPrice ?? snapshot.food99.price;

  // Avaliação numérica conciliada no productPrice ativo
  let promoDiscountToCustomer = 0;
  let storePromoSubsidy = 0;
  let platformPromoSubsidy = 0;
  let productChargedToCustomer = productPrice;
  let customerSurcharge5Pct = 0;
  let feeBaseReais = productPrice;
  let storeEarningsAfterPromo = productPrice;
  let effectivePromoType: PromoType = options.promoType;
  let subsidyResponsibleLabel = 'Sem promoção ativa';

  if (campaignId !== 'none') {
    const split = calculateFood99CampaignSplit({
      productPrice,
      campaignId,
      feeBaseMode,
      enabledCampaigns,
    });
    promoDiscountToCustomer = split.discountToCustomer;
    storePromoSubsidy = split.storePromoCost;
    platformPromoSubsidy = split.platformSubsidy;
    productChargedToCustomer = split.productAfterCustomerDiscount;
    customerSurcharge5Pct = split.customerSurcharge5Pct;
    feeBaseReais = split.feeBaseReais;
    storeEarningsAfterPromo = split.storeEarningsAfterPromo;
    effectivePromoType = 'promo_campaign';
    subsidyResponsibleLabel = split.campaignMeta.label;
  } else {
    const appliedDiscount = Math.min(productPrice, fixedDiscountToCustomer);
    promoDiscountToCustomer = appliedDiscount;
    if (appliedDiscount > 0) {
      if (options.promoType === 'store_coupon') {
        storePromoSubsidy = appliedDiscount;
        platformPromoSubsidy = 0;
        subsidyResponsibleLabel = 'Cupom da loja (100% loja)';
      } else if (options.promoType === 'platform_coupon') {
        storePromoSubsidy = 0;
        platformPromoSubsidy = appliedDiscount;
        subsidyResponsibleLabel = 'Cupom 99Food (100% plataforma)';
      } else {
        const ratio =
          fixedDiscountToCustomer > 0 ? fixedStorePromoCost / fixedDiscountToCustomer : 1;
        storePromoSubsidy = roundFood99Cents(appliedDiscount * ratio);
        platformPromoSubsidy = roundFood99Cents(appliedDiscount - storePromoSubsidy);
        subsidyResponsibleLabel = `Campanha promocional (${Math.round(ratio * 100)}% loja)`;
      }
    }
    productChargedToCustomer = Math.max(0, roundFood99Cents(productPrice - appliedDiscount));
    customerSurcharge5Pct = roundFood99Cents(productChargedToCustomer * 0.05);
    storeEarningsAfterPromo = Math.max(0, roundFood99Cents(productPrice - storePromoSubsidy));
    feeBaseReais =
      feeBaseMode === 'after_customer_discount'
        ? productChargedToCustomer
        : storeEarningsAfterPromo;
  }

  const commissionReais = roundFood99Cents(feeBaseReais * (commissionPct / 100));
  const onlinePaymentReais = roundFood99Cents(feeBaseReais * (onlinePaymentPct / 100));
  const anticipationReais = roundFood99Cents(feeBaseReais * (anticipationPct / 100));
  const marketplaceFeesOnProductReais = roundFood99Cents(
    commissionReais + onlinePaymentReais + anticipationReais
  );

  // Acréscimo de 5% e frete cobrado na Logística 99 vão para a plataforma (neutros para repasse da loja)
  const freightChargedToCustomer = logistics.customerFreightChargedPerOrder;
  const customerPaysTotal = roundFood99Cents(
    productChargedToCustomer + customerSurcharge5Pct + freightChargedToCustomer
  );

  const netAfterDeliveryAndFreight = roundFood99Cents(
    storeEarningsAfterPromo - logistics.simulatedStoreLogisticsAllocated
  );

  const netTransferToStore = roundFood99Cents(
    storeEarningsAfterPromo -
      marketplaceFeesOnProductReais -
      logistics.simulatedStoreLogisticsAllocated
  );

  const cfiBaseReais = Math.max(0, netTransferToStore);
  const cfiReais = roundFood99Cents(cfiBaseReais * (totalCfiCostPct / 100));
  const profitReais = roundFood99Cents(netTransferToStore - cfiReais - cmvReais);

  const cmvPctOnPrice = productPrice > 0 ? (cmvReais / productPrice) * 100 : 0;
  const cfiPctOnPrice = productPrice > 0 ? (cfiReais / productPrice) * 100 : 0;
  const profitPctOnPrice = productPrice > 0 ? (profitReais / productPrice) * 100 : 0;
  const profitPctOnNetTransfer =
    netTransferToStore > 0 ? (profitReais / netTransferToStore) * 100 : 0;
  const profitPctOnStoreBase =
    storeReferencePrice > 0 ? (profitReais / storeReferencePrice) * 100 : profitPctOnPrice;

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
      : 'Lucro preservado na 99Food';
  let statusDescription =
    scaleTier === 'esplendido'
      ? 'Rentabilidade excepcional na 99Food: lucro líquido acima de 40% após campanha, taxas, logística, CFI e CMV.'
      : `Ganhos do pedido de ${formatReais(netTransferToStore)} e lucro líquido de ${formatReais(profitReais)} (cliente paga ${formatReais(customerPaysTotal)} incluindo acréscimo de 5% da 99Food).`;

  if (!hasViableSolution) {
    tone = 'loss';
    statusHeadline = 'Meta matematicamente inviável neste cenário';
    statusDescription =
      infeasibleSolutionMessage ||
      'A combinação de desconto, taxas da 99Food, CFI e margem desejada não permite solução positiva.';
  } else if (cmvReais <= 0 && productPrice <= 0) {
    tone = 'warning';
    statusHeadline = 'Ficha técnica ou preço pendente';
    statusDescription =
      'Cadastre ingredientes na Ficha Técnica ou informe um preço simulado para avaliar a lucratividade na 99Food.';
  } else if (profitReais < -0.005) {
    tone = 'loss';
    statusHeadline = 'Atenção: este cenário gera prejuízo';
    statusDescription = `Cada venda neste valor na 99Food consome ${formatReais(Math.abs(profitReais))} do seu caixa após taxas, logística, CFI e CMV.`;
  } else if (profitReais <= 0.005) {
    tone = 'warning';
    statusHeadline = 'No limite do ponto de equilíbrio (R$ 0,00)';
    statusDescription =
      'Este preço apenas empata custos e taxas (lucro zero). Aumente o preço ou defina uma meta positiva para gerar lucro.';
  } else if (isEstimateOnly) {
    tone = 'warning';
    statusHeadline = 'Simulação parcial na 99Food (preencha os dados pendentes)';
    statusDescription = `Verifique os alertas contratuais/logísticos: ${missingContractualData.join(' ')}`;
  } else if (
    profitPctOnStoreBase + 0.05 < targetMarginPct ||
    profitPctOnPrice < 15
  ) {
    tone = 'warning';
    statusHeadline =
      storeReferenceSource === 'practiced' &&
      profitGoalMode === 'preserve_store_reais' &&
      profitReais + 0.01 >= storeReferenceProfitReais
        ? 'Lucro praticado da loja preservado (abaixo da meta configurada)'
        : 'Margem apertada ou abaixo da meta na 99Food';
    statusDescription =
      storeReferenceSource === 'practiced' &&
      profitGoalMode === 'preserve_store_reais' &&
      profitReais + 0.01 >= storeReferenceProfitReais
        ? `Preserva ${formatReais(storeReferenceProfitReais)} de lucro praticado na loja, abaixo da meta ideal (${targetMarginPct.toFixed(1).replace('.', ',')}%).`
        : `O lucro líquido atual é ${formatReais(profitReais)}. Para atingir ${targetMarginPct.toFixed(1).replace('.', ',')}% de margem na loja, ajuste o preço para ${formatReais(requiredPriceForConfiguredMargin)}.`;
  }

  let promoOutcome: PromoOutcome = 'sem_promocao';
  if (effectivePromoType !== 'none' || campaignId !== 'none') {
    if (profitReais < -0.005) promoOutcome = 'prejuizo';
    else if (profitPctOnStoreBase + 0.05 < targetMarginPct || profitPctOnPrice < 15)
      promoOutcome = 'abaixo_meta';
    else promoOutcome = 'lucrativa';
  }

  const practicedFood99Price =
    product.pricing?.food99?.practicedPrice && product.pricing.food99.practicedPrice > 0
      ? product.pricing.food99.practicedPrice
      : 0;

  return {
    channel: 'food99',
    deliveryMode,
    freightMode: logistics.freeDeliveryActive ? 'free' : 'charged',
    promoType: effectivePromoType,
    productPrice,
    requiredPriceForConfiguredMargin,
    officialChannelPrice: snapshot.food99.price,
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
    deliveryCostPaidToCourier: logistics.simulatedStoreLogisticsAllocated,
    freightFeesReais: logistics.freightFeesOnCustomerFreightPerOrder / logistics.itemsPerOrder,
    freightFeeRatePct:
      deliveryMode === 'own' && freightChargedToCustomer > 0 ? totalMarketplaceFeesPct : 0,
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
    food99: {
      campaignId,
      campaignLabel: FOOD99_CAMPAIGN_CATALOG[campaignId].label,
      discountPct: FOOD99_CAMPAIGN_CATALOG[campaignId].discountPct,
      platformShareOfDiscountPct:
        FOOD99_CAMPAIGN_CATALOG[campaignId].platformShareOfDiscountPct,
      storeShareOfDiscountPct: FOOD99_CAMPAIGN_CATALOG[campaignId].storeShareOfDiscountPct,
      isCampaignEnabledInContract:
        campaignId === 'none' ? true : Boolean(enabledCampaigns[campaignId]),
      enabledCampaigns,
      commissionPct,
      onlinePaymentPct,
      anticipationPct,
      totalFeesPct: totalMarketplaceFeesPct,
      feeBaseMode,
      feeBaseReais,
      productAfterCustomerDiscount: productChargedToCustomer,
      customerSurcharge5Pct,
      storeEarningsAfterPromo,
      logistics,
      storeReferencePrice,
      storeReferenceProfitReais,
      storeReferenceProfitPct,
      storeReferenceSource,
      storeReferenceStatus,
      practicedFood99Price,
      profitGoalMode,
      profitPctBasis,
      profitPctOnNetTransfer,
      permanentRecommendedPrice,
      simulatedGoalPrice,
      hasViableSolution,
      infeasibleSolutionMessage,
      missingContractualData,
      isEstimateOnly,
    },
  };
}

function computeKeetaChannelSimulation(params: {
  product: Product;
  snapshot: ProductPricingSnapshot;
  options: ChannelSimOptions;
  platformConfig?: PlatformConfig;
  cmvReais: number;
  totalCfiCostPct: number;
  targetMarginPct: number;
  practicedStorePrice: number;
  commissionPct: number;
  onlinePaymentPct: number;
  anticipationPct: number;
  totalMarketplaceFeesPct: number;
}): SimulationResult {
  const {
    product,
    snapshot,
    options,
    platformConfig,
    cmvReais,
    totalCfiCostPct,
    targetMarginPct,
    practicedStorePrice,
    commissionPct,
    onlinePaymentPct,
    anticipationPct,
    totalMarketplaceFeesPct,
  } = params;

  const gaps: string[] = [];
  const missingContractualData: string[] = [];

  const rawProdKeeta = product.pricing?.keeta;
  const rawPlatKeeta = platformConfig?.keeta;

  const deliveryMode: 'platform' | 'own' =
    options.deliveryMode === 'platform' ? 'platform' : 'own';

  // Diferencia explicitamente taxa 0% configurada de dado contratual ausente (null/undefined)
  const rawCommissionSource =
    options.commissionPctOverride !== undefined
      ? options.commissionPctOverride
      : deliveryMode === 'platform'
      ? rawProdKeeta?.platformDeliveryFee ??
        rawPlatKeeta?.platformDeliveryFee ??
        rawProdKeeta?.fee ??
        rawPlatKeeta?.fee
      : rawProdKeeta?.fee ?? rawPlatKeeta?.fee;

  const rawOnlineSource =
    options.keetaOnlinePaymentPctOverride !== undefined
      ? options.keetaOnlinePaymentPctOverride
      : rawProdKeeta?.onlinePayment ?? rawPlatKeeta?.onlinePayment;

  const rawAnticipationSource =
    options.keetaAnticipationPctOverride !== undefined
      ? options.keetaAnticipationPctOverride
      : rawProdKeeta?.anticipation ?? rawPlatKeeta?.anticipation;

  if (!isValidConfiguredRate(rawCommissionSource)) {
    missingContractualData.push(
      `Comissão Keeta (${deliveryMode === 'platform' ? 'Logística Keeta' : 'Logística própria'}) não informada.`
    );
  }
  if (!isValidConfiguredRate(rawOnlineSource)) {
    missingContractualData.push('Taxa de pagamento online da Keeta não informada.');
  }
  if (!isValidConfiguredRate(rawAnticipationSource)) {
    missingContractualData.push('Taxa de antecipação da Keeta não informada.');
  }

  const hasExplicitZeroRate =
    (isValidConfiguredRate(rawCommissionSource) && commissionPct === 0) ||
    (isValidConfiguredRate(rawOnlineSource) && onlinePaymentPct === 0) ||
    (isValidConfiguredRate(rawAnticipationSource) && anticipationPct === 0);

  const feeBaseMode: KeetaFeeBaseMode =
    options.keetaFeeBaseMode ?? platformConfig?.keeta?.feeBaseMode ?? 'after_store_promo';

  const keetaFreightMode: KeetaFreightMode =
    options.keetaFreightMode ??
    platformConfig?.keeta?.defaultFreightMode ??
    (options.freightMode === 'free' ? 'free_store' : 'charged_full');

  const logistics = calculateKeetaLogisticsBreakdown({
    deliveryMode,
    logisticsSelection:
      options.keetaLogisticsSelection ??
      platformConfig?.keeta?.defaultLogisticsSelection ??
      'band',
    distanceBandId:
      options.keetaDistanceBandId ?? platformConfig?.keeta?.defaultDistanceBandId,
    distanceBands:
      options.keetaDistanceBands ?? platformConfig?.keeta?.distanceBands ?? [],
    ownCourierCostPerOrder: options.deliveryCostPaid ?? snapshot.keeta.delivery,
    freightMode: keetaFreightMode,
    originalFreightInput:
      options.keetaOriginalFreight !== undefined
        ? options.keetaOriginalFreight
        : options.freightMode === 'charged'
        ? options.freightChargedToCustomer
        : platformConfig?.keeta?.defaultCustomerFreight ?? null,
    deliveryDiscountInput:
      options.keetaDeliveryDiscount !== undefined
        ? options.keetaDeliveryDiscount
        : platformConfig?.keeta?.defaultDeliveryDiscount ?? null,
    deliveryDiscountConfirmedPlatformReimbursed: Boolean(
      options.keetaDeliveryDiscountConfirmedPlatformReimbursed ??
        platformConfig?.keeta?.defaultDeliveryDiscountConfirmedPlatformReimbursed
    ),
    deliveryDiscountStoreSharePct:
      options.keetaDeliveryDiscountStoreSharePct ??
      platformConfig?.keeta?.defaultDeliveryDiscountStoreSharePct ??
      100,
    freeDeliveryStoreCostPerOrder:
      options.keetaFreeDeliveryStoreCost ??
      platformConfig?.keeta?.defaultFreeDeliveryStoreCost ??
      0,
    itemsPerOrder:
      options.keetaItemsPerOrder !== undefined
        ? options.keetaItemsPerOrder
        : platformConfig?.keeta?.defaultItemsPerOrder ?? null,
    totalFeesPct: totalMarketplaceFeesPct,
    chargeFeesOnOwnFreight: options.keetaChargeFeesOnOwnFreight ?? true,
  });

  if (deliveryMode === 'platform' && logistics.hasMissingSelectedBandCost) {
    missingContractualData.push(
      `O custo logístico da faixa "${logistics.selectedBandLabel || 'selecionada'}" não foi informado; cadastre o valor contratual real da loja.`
    );
  }
  if (deliveryMode === 'platform' && logistics.hasNoValidBandsForAverage) {
    missingContractualData.push(
      'Nenhuma faixa de distância da Logística Keeta possui valor preenchido para calcular a média.'
    );
  }
  if (logistics.hasUnconfirmedFreightSubsidy) {
    missingContractualData.push(
      'Desconto na taxa de entrega sem reembolso confirmado pela Keeta: por segurança, o sistema considerou R$ 0,00 de subsídio da plataforma até confirmação contratual.'
    );
  }

  // Cupom ativo na Keeta (compatível com promoType e keetaCouponKind)
  const resolvedCouponKind: KeetaCouponKind =
    options.keetaCouponKind !== undefined
      ? options.keetaCouponKind
      : options.promoType === 'store_coupon'
      ? 'store_coupon'
      : options.promoType === 'platform_coupon' || options.promoType === 'promo_campaign'
      ? 'keeta_coupon'
      : 'none';

  const effectivePromoType: PromoType =
    resolvedCouponKind === 'store_coupon'
      ? 'store_coupon'
      : resolvedCouponKind === 'keeta_coupon'
      ? 'platform_coupon'
      : 'none';

  const storeCouponMode: KeetaCouponValueMode = options.keetaStoreCouponMode ?? 'fixed';
  const platformCouponMode: KeetaCouponValueMode = options.keetaPlatformCouponMode ?? 'fixed';
  const activeCouponMode: KeetaCouponValueMode =
    resolvedCouponKind === 'store_coupon' ? storeCouponMode : platformCouponMode;
  const activeCouponFixedValue =
    resolvedCouponKind === 'store_coupon'
      ? Math.max(0, options.storeCouponValue)
      : resolvedCouponKind === 'keeta_coupon'
      ? Math.max(0, options.platformCouponValue)
      : 0;
  const activeCouponPctValue =
    resolvedCouponKind === 'store_coupon'
      ? Math.max(0, options.keetaStoreCouponPct ?? 0)
      : resolvedCouponKind === 'keeta_coupon'
      ? Math.max(0, options.keetaPlatformCouponPct ?? 0)
      : 0;
  const declaredCouponStoreSharePct =
    resolvedCouponKind === 'keeta_coupon'
      ? options.keetaCouponStoreSharePct ?? options.campaignStoreSharePct ?? 50
      : 100;
  const isCouponCopayConfirmed = Boolean(options.keetaCouponConfirmedPlatformReimbursed);

  if (
    resolvedCouponKind === 'keeta_coupon' &&
    declaredCouponStoreSharePct < 100 &&
    !isCouponCopayConfirmed &&
    (activeCouponMode === 'percent' ? activeCouponPctValue > 0 : activeCouponFixedValue > 0)
  ) {
    missingContractualData.push(
      'Coparticipação da Keeta no cupom não confirmada: sem confirmação contratual da campanha, o sistema não presume reembolso automático da Keeta.'
    );
  }

  const isEstimateOnly = missingContractualData.length > 0;
  for (const item of missingContractualData) {
    gaps.push(item);
  }

  // Referência real da loja (praticado vs sugerido)
  const hasValidPracticedPrice = snapshot.practicedPrice > 0;
  const storeReferenceSource: 'practiced' | 'suggested' = hasValidPracticedPrice
    ? 'practiced'
    : 'suggested';
  const storeReferencePrice = hasValidPracticedPrice
    ? snapshot.practicedPrice
    : snapshot.storePrice;
  const storeReferenceProfitReais = hasValidPracticedPrice
    ? snapshot.practicedProfitReais
    : snapshot.profitReaisOnSuggested;
  const storeReferenceProfitPct = hasValidPracticedPrice
    ? snapshot.practicedProfitPct
    : targetMarginPct;

  const storeReferenceStatus: 'profit' | 'breakeven' | 'loss' =
    storeReferenceProfitReais < -0.005
      ? 'loss'
      : storeReferenceProfitReais <= 0.005
      ? 'breakeven'
      : 'profit';

  if (storeReferenceStatus === 'loss') {
    gaps.push(
      `Alerta de prejuízo na loja: com o preço praticado de ${formatReais(storeReferencePrice)}, este produto gera prejuízo de ${formatReais(storeReferenceProfitReais)}. Defina uma meta positiva para recuperar margem na Keeta.`
    );
  } else if (storeReferenceStatus === 'breakeven') {
    gaps.push(
      `Na referência da loja (${formatReais(storeReferencePrice)}), o lucro é R$ 0,00 (equilíbrio). Defina uma meta positiva para gerar lucro na Keeta.`
    );
  }

  const profitGoalMode: KeetaProfitGoalMode =
    options.simulatedProductPrice !== null
      ? 'manual_price'
      : options.keetaProfitGoalMode ?? 'preserve_store_reais';
  const profitPctBasis: KeetaProfitPctBasis = options.keetaProfitPctBasis ?? 'on_price';

  const solveForMode = (mode: KeetaProfitGoalMode): number | null => {
    const commonParams = {
      cmvReais,
      totalCfiCostPct,
      totalMarketplaceFeesPct,
      feeBaseMode,
      couponKind: resolvedCouponKind,
      couponMode: activeCouponMode,
      couponFixedValue: activeCouponFixedValue,
      couponPctValue: activeCouponPctValue,
      declaredStoreSharePct: declaredCouponStoreSharePct,
      isCopayConfirmed: isCouponCopayConfirmed,
      netStoreLogisticsDrainAllocated: logistics.netStoreLogisticsDrainAllocated,
    };

    if (mode === 'preserve_store_reais') {
      const targetReais = storeReferenceStatus === 'profit' ? storeReferenceProfitReais : 0;
      return solveKeetaPriceForTargetProfitReais({
        ...commonParams,
        targetProfitReais: targetReais,
      });
    }
    if (mode === 'custom_reais') {
      return solveKeetaPriceForTargetProfitReais({
        ...commonParams,
        targetProfitReais: options.keetaTargetProfitReais ?? storeReferenceProfitReais,
      });
    }
    if (mode === 'same_store_pct') {
      return solveKeetaPriceForTargetProfitPercent({
        ...commonParams,
        targetProfitPct: targetMarginPct,
        basis: profitPctBasis,
      });
    }
    if (mode === 'custom_pct') {
      return solveKeetaPriceForTargetProfitPercent({
        ...commonParams,
        targetProfitPct: options.keetaTargetProfitPct ?? targetMarginPct,
        basis: profitPctBasis,
      });
    }
    return options.simulatedProductPrice ?? null;
  };

  const permanentRecommendedPrice = solveForMode('preserve_store_reais');
  const requiredPriceForConfiguredMarginRaw = solveForMode('same_store_pct');
  const requiredPriceForConfiguredMargin = requiredPriceForConfiguredMarginRaw ?? 0;

  let hasViableSolution = true;
  let infeasibleSolutionMessage: string | undefined;
  let simulatedGoalPrice: number | null = null;
  let productPrice = 0;

  if (options.simulatedProductPrice !== null) {
    productPrice = roundKeetaCents(Math.max(0, options.simulatedProductPrice));
  } else {
    simulatedGoalPrice = solveForMode(profitGoalMode);
    if (simulatedGoalPrice === null) {
      hasViableSolution = false;
      infeasibleSolutionMessage =
        'Meta ou desconto matematicamente inviável neste cenário: a soma de cupom da loja, taxas da Keeta, CFI e margem desejada impede solução positiva.';
      productPrice = 0;
    } else {
      productPrice = simulatedGoalPrice;
    }
  }

  const evalRes = evaluateKeetaUnitNumbers({
    productPrice,
    commissionPct,
    onlinePaymentPct,
    anticipationPct,
    cmvReais,
    totalCfiCostPct,
    feeBaseMode,
    logistics,
    couponKind: resolvedCouponKind,
    storeCouponMode,
    storeCouponValue: options.storeCouponValue,
    storeCouponPct: options.keetaStoreCouponPct ?? 0,
    platformCouponMode,
    platformCouponValue: options.platformCouponValue,
    platformCouponPct: options.keetaPlatformCouponPct ?? 0,
    declaredStoreSharePct: declaredCouponStoreSharePct,
    isCopayConfirmed: isCouponCopayConfirmed,
  });

  const baseRequiredStoreRevenue = calculateStorePrice(
    cmvReais,
    totalCfiCostPct,
    targetMarginPct
  );
  const cmvPctOnPrice = productPrice > 0 ? (cmvReais / productPrice) * 100 : 0;
  const cfiPctOnPrice = productPrice > 0 ? (evalRes.cfiReais / productPrice) * 100 : 0;
  const profitPctOnStoreBase =
    baseRequiredStoreRevenue > 0
      ? (evalRes.profitReais / baseRequiredStoreRevenue) * 100
      : evalRes.profitPctOnPrice;

  const refMeta = Math.max(targetMarginPct, 15);
  let scaleTier: PriceScaleTier = 'nao_recomendado';
  if (!hasViableSolution || evalRes.profitReais <= 0 || evalRes.profitPctOnPrice < 15) {
    scaleTier = 'nao_recomendado';
  } else if (evalRes.profitPctOnPrice > 40) {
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
      : 'Lucro preservado na Keeta';
  let statusDescription =
    scaleTier === 'esplendido'
      ? 'Rentabilidade excepcional na Keeta: lucro líquido acima de 40% após cupom, taxas, logística, CFI e CMV.'
      : `Repasse líquido de ${formatReais(evalRes.netTransferToStore)} e lucro líquido de ${formatReais(evalRes.profitReais)} (cliente paga ${formatReais(evalRes.productAfterCustomerDiscount + logistics.customerPaidFreightPerOrder)}).`;

  if (!hasViableSolution) {
    tone = 'loss';
    statusHeadline = 'Meta matematicamente inviável neste cenário';
    statusDescription =
      infeasibleSolutionMessage ||
      'A combinação de desconto, taxas da Keeta, CFI e margem desejada não permite solução positiva.';
  } else if (cmvReais <= 0 && productPrice <= 0) {
    tone = 'warning';
    statusHeadline = 'Ficha técnica ou preço pendente';
    statusDescription =
      'Cadastre ingredientes na Ficha Técnica ou informe um preço simulado para avaliar a lucratividade na Keeta.';
  } else if (evalRes.profitReais < -0.005) {
    tone = 'loss';
    statusHeadline = 'Atenção: este cenário gera prejuízo';
    statusDescription = `Cada venda neste valor na Keeta consome ${formatReais(Math.abs(evalRes.profitReais))} do seu caixa após taxas, logística, CFI e CMV.`;
  } else if (evalRes.profitReais <= 0.005) {
    tone = 'warning';
    statusHeadline = 'No limite do ponto de equilíbrio (R$ 0,00)';
    statusDescription =
      'Este preço apenas empata custos e taxas (lucro zero). Aumente o preço ou defina uma meta positiva para gerar lucro.';
  } else if (isEstimateOnly) {
    tone = 'warning';
    statusHeadline = 'Simulação parcial na Keeta (verifique os dados pendentes)';
    statusDescription = `Atenção aos itens pendentes/não confirmados: ${missingContractualData.join(' ')}`;
  } else if (
    profitPctOnStoreBase + 0.05 < targetMarginPct ||
    evalRes.profitPctOnPrice < 15
  ) {
    tone = 'warning';
    statusHeadline =
      storeReferenceSource === 'practiced' &&
      profitGoalMode === 'preserve_store_reais' &&
      evalRes.profitReais + 0.01 >= storeReferenceProfitReais
        ? 'Lucro praticado da loja preservado (abaixo da meta configurada)'
        : 'Margem apertada ou abaixo da meta na Keeta';
    statusDescription =
      storeReferenceSource === 'practiced' &&
      profitGoalMode === 'preserve_store_reais' &&
      evalRes.profitReais + 0.01 >= storeReferenceProfitReais
        ? `Preserva ${formatReais(storeReferenceProfitReais)} de lucro praticado na loja, abaixo da meta ideal (${targetMarginPct.toFixed(1).replace('.', ',')}%).`
        : `O lucro líquido atual é ${formatReais(evalRes.profitReais)}. Para atingir ${targetMarginPct.toFixed(1).replace('.', ',')}% de margem na loja, ajuste o preço para ${formatReais(requiredPriceForConfiguredMargin)}.`;
  }

  let promoOutcome: PromoOutcome = 'sem_promocao';
  if (resolvedCouponKind !== 'none') {
    if (evalRes.profitReais < -0.005) promoOutcome = 'prejuizo';
    else if (profitPctOnStoreBase + 0.05 < targetMarginPct || evalRes.profitPctOnPrice < 15)
      promoOutcome = 'abaixo_meta';
    else promoOutcome = 'lucrativa';
  }

  const practicedKeetaPrice =
    product.pricing?.keeta?.practicedPrice && product.pricing.keeta.practicedPrice > 0
      ? product.pricing.keeta.practicedPrice
      : 0;

  const customerPaysTotal = roundKeetaCents(
    evalRes.productAfterCustomerDiscount + logistics.customerPaidFreightPerOrder
  );
  const freightFeesAllocated = roundKeetaCents(
    logistics.freightFeesOnCustomerFreightAllocated
  );
  const netAfterDeliveryAndFreight = roundKeetaCents(
    evalRes.productAfterCustomerDiscount +
      evalRes.coupon.confirmedPlatformCouponSubsidy -
      logistics.netStoreLogisticsDrainAllocated
  );

  return {
    channel: 'keeta',
    deliveryMode,
    freightMode: keetaFreightMode === 'free_store' ? 'free' : 'charged',
    promoType: effectivePromoType,
    productPrice,
    requiredPriceForConfiguredMargin,
    officialChannelPrice: snapshot.keeta.price,
    practicedStorePrice,
    promoDiscountToCustomer: evalRes.coupon.discountToCustomer,
    storePromoSubsidy: evalRes.coupon.storeCouponCost,
    platformPromoSubsidy: evalRes.coupon.confirmedPlatformCouponSubsidy,
    subsidyResponsibleLabel: evalRes.coupon.responsibleLabel,
    productChargedToCustomer: evalRes.productAfterCustomerDiscount,
    freightChargedToCustomer: logistics.customerPaidFreightPerOrder,
    customerPaysTotal,
    commissionPct,
    onlinePaymentPct,
    anticipationPct,
    totalMarketplaceFeesPct,
    commissionReais: evalRes.commissionReais,
    onlinePaymentReais: evalRes.onlinePaymentReais,
    anticipationReais: evalRes.anticipationReais,
    marketplaceFeesOnProductReais: evalRes.marketplaceFeesOnProductReais,
    deliveryCostPaidToCourier: logistics.logisticsOrCourierCostAllocated,
    freightFeesReais: freightFeesAllocated,
    freightFeeRatePct:
      deliveryMode === 'own' && logistics.customerPaidFreightPerOrder > 0 && (options.keetaChargeFeesOnOwnFreight ?? true)
        ? totalMarketplaceFeesPct
        : 0,
    netAfterDeliveryAndFreight,
    netTransferToStore: evalRes.netTransferToStore,
    cmvReais,
    cmvPctOnPrice,
    totalCfiCostPct,
    cfiReais: evalRes.cfiReais,
    cfiPctOnPrice,
    profitReais: evalRes.profitReais,
    profitPctOnPrice: evalRes.profitPctOnPrice,
    profitPctOnStoreBase,
    tone,
    promoOutcome,
    statusHeadline,
    statusDescription,
    scaleTier,
    gaps,
    keeta: {
      deliveryMode,
      commissionPct,
      onlinePaymentPct,
      anticipationPct,
      totalFeesPct: totalMarketplaceFeesPct,
      hasExplicitZeroRate,
      feeBaseMode,
      feeBaseReais: evalRes.feeBaseReais,
      productAfterCustomerDiscount: evalRes.productAfterCustomerDiscount,
      logistics,
      coupon: evalRes.coupon,
      storeReferencePrice,
      storeReferenceProfitReais,
      storeReferenceProfitPct,
      storeReferenceSource,
      storeReferenceStatus,
      practicedKeetaPrice,
      profitGoalMode,
      profitPctBasis,
      profitPctOnNetTransfer: evalRes.profitPctOnNetTransfer,
      permanentRecommendedPrice,
      simulatedGoalPrice,
      hasViableSolution,
      infeasibleSolutionMessage,
      missingContractualData,
      isEstimateOnly,
      reconciliationDelta: evalRes.reconciliationDelta,
    },
  };
}

/**
 * Resolve o preço do produto no canal para atingir exatamente um Lucro desejado em Reais (R$).
 */
export function solvePriceForTargetProfitReais(
  sim: SimulationResult,
  targetProfitReais: number
): number | null {
  if (sim.channel === 'ifood' && sim.promoType === 'ifood_hits') {
    return solveIfoodHitsPriceForTargetProfitReais({
      cmvReais: sim.cmvReais,
      totalCfiCostPct: sim.totalCfiCostPct,
      totalMarketplaceFeesPct: sim.totalMarketplaceFeesPct,
      targetProfitReais,
      storeFreightDrainReais: sim.hits?.storeAbsorbedFreightReais ?? 0,
    });
  }

  if (sim.channel === 'food99' && sim.food99) {
    const f99 = sim.food99;
    const isFixedPromo = f99.campaignId === 'none' && sim.promoDiscountToCustomer > 0;
    return solveFood99PriceForTargetProfitReais({
      cmvReais: sim.cmvReais,
      totalCfiCostPct: sim.totalCfiCostPct,
      totalMarketplaceFeesPct: sim.totalMarketplaceFeesPct,
      campaignId: f99.campaignId,
      feeBaseMode: f99.feeBaseMode,
      storeLogisticsAllocated: f99.logistics.simulatedStoreLogisticsAllocated,
      targetProfitReais,
      fixedStorePromoDrain: isFixedPromo ? sim.storePromoSubsidy : 0,
      fixedPlatformPromoCredit: isFixedPromo ? sim.platformPromoSubsidy : 0,
    });
  }

  if (sim.channel === 'keeta' && sim.keeta) {
    const k = sim.keeta;
    return solveKeetaPriceForTargetProfitReais({
      cmvReais: sim.cmvReais,
      totalCfiCostPct: sim.totalCfiCostPct,
      totalMarketplaceFeesPct: sim.totalMarketplaceFeesPct,
      feeBaseMode: k.feeBaseMode,
      couponKind: k.coupon.couponKind,
      couponMode: k.coupon.valueMode,
      couponFixedValue: k.coupon.valueMode === 'fixed' ? k.coupon.configuredValue : 0,
      couponPctValue: k.coupon.valueMode === 'percent' ? k.coupon.configuredValue : 0,
      declaredStoreSharePct: k.coupon.declaredStoreSharePct,
      isCopayConfirmed: k.coupon.isCopayConfirmed,
      netStoreLogisticsDrainAllocated: k.logistics.netStoreLogisticsDrainAllocated,
      targetProfitReais,
    });
  }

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
  return Number.isFinite(price) && price >= 0 ? roundToCents(price) : null;
}

/**
 * Resolve o preço do produto no canal para atingir exatamente um Lucro desejado em Percentual (%)
 * sobre o preço de venda no canal selecionado.
 */
export function solvePriceForTargetProfitPercent(
  sim: SimulationResult,
  targetProfitPct: number
): number | null {
  if (sim.channel === 'ifood' && sim.promoType === 'ifood_hits') {
    return solveIfoodHitsPriceForTargetProfitPercent({
      cmvReais: sim.cmvReais,
      totalCfiCostPct: sim.totalCfiCostPct,
      totalMarketplaceFeesPct: sim.totalMarketplaceFeesPct,
      targetProfitPct,
      storeFreightDrainReais: sim.hits?.storeAbsorbedFreightReais ?? 0,
    });
  }

  if (sim.channel === 'food99' && sim.food99) {
    const f99 = sim.food99;
    const isFixedPromo = f99.campaignId === 'none' && sim.promoDiscountToCustomer > 0;
    return solveFood99PriceForTargetProfitPercent({
      cmvReais: sim.cmvReais,
      totalCfiCostPct: sim.totalCfiCostPct,
      totalMarketplaceFeesPct: sim.totalMarketplaceFeesPct,
      campaignId: f99.campaignId,
      feeBaseMode: f99.feeBaseMode,
      storeLogisticsAllocated: f99.logistics.simulatedStoreLogisticsAllocated,
      targetProfitPct,
      basis: f99.profitPctBasis,
      fixedStorePromoDrain: isFixedPromo ? sim.storePromoSubsidy : 0,
      fixedPlatformPromoCredit: isFixedPromo ? sim.platformPromoSubsidy : 0,
    });
  }

  if (sim.channel === 'keeta' && sim.keeta) {
    const k = sim.keeta;
    return solveKeetaPriceForTargetProfitPercent({
      cmvReais: sim.cmvReais,
      totalCfiCostPct: sim.totalCfiCostPct,
      totalMarketplaceFeesPct: sim.totalMarketplaceFeesPct,
      feeBaseMode: k.feeBaseMode,
      couponKind: k.coupon.couponKind,
      couponMode: k.coupon.valueMode,
      couponFixedValue: k.coupon.valueMode === 'fixed' ? k.coupon.configuredValue : 0,
      couponPctValue: k.coupon.valueMode === 'percent' ? k.coupon.configuredValue : 0,
      declaredStoreSharePct: k.coupon.declaredStoreSharePct,
      isCopayConfirmed: k.coupon.isCopayConfirmed,
      netStoreLogisticsDrainAllocated: k.logistics.netStoreLogisticsDrainAllocated,
      targetProfitPct,
      basis: k.profitPctBasis,
    });
  }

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
  return Number.isFinite(price) && price >= 0 ? roundToCents(price) : null;
}
