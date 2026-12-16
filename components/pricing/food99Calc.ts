import {
  Food99CampaignId,
  Food99DistanceBand,
  Food99EnabledCampaigns,
  Food99FeeBaseMode,
  Food99LogisticsSelection,
  PlatformConfig,
  ProductPricing,
} from '../../types';

export interface Food99CampaignMeta {
  id: Food99CampaignId;
  label: string;
  shortLabel: string;
  discountPct: number;
  platformShareOfDiscountPct: number;
  storeShareOfDiscountPct: number;
  description: string;
}

export const FOOD99_CAMPAIGN_CATALOG: Record<Food99CampaignId, Food99CampaignMeta> = {
  none: {
    id: 'none',
    label: 'Sem campanha percentual',
    shortLabel: 'Sem campanha',
    discountPct: 0,
    platformShareOfDiscountPct: 0,
    storeShareOfDiscountPct: 0,
    description: 'Preço cheio sem desconto promocional percentual da 99Food.',
  },
  off_30: {
    id: 'off_30',
    label: '30% OFF (99 devolve 0%)',
    shortLabel: '30% OFF',
    discountPct: 30,
    platformShareOfDiscountPct: 0,
    storeShareOfDiscountPct: 100,
    description: 'Cliente recebe 30% de desconto; 100% do desconto é custeado pela loja.',
  },
  off_40: {
    id: 'off_40',
    label: '40% OFF (99 devolve 15%)',
    shortLabel: '40% OFF',
    discountPct: 40,
    platformShareOfDiscountPct: 15,
    storeShareOfDiscountPct: 85,
    description:
      'Cliente recebe 40% de desconto; a 99Food devolve 15% do valor do desconto e a loja absorve 85%.',
  },
  off_50: {
    id: 'off_50',
    label: '50% OFF (99 devolve 20%)',
    shortLabel: '50% OFF',
    discountPct: 50,
    platformShareOfDiscountPct: 20,
    storeShareOfDiscountPct: 80,
    description:
      'Cliente recebe 50% de desconto; a 99Food devolve 20% do valor do desconto e a loja absorve 80%.',
  },
};

export const FOOD99_CUSTOMER_SURCHARGE_PCT = 5;

export const FOOD99_SURCHARGE_PRESETS: ReadonlyArray<{ label: string; value: number }> = [
  { label: 'Sem (R$ 0)', value: 0 },
  { label: 'R$ 1,00', value: 1 },
  { label: 'R$ 2,00', value: 2 },
  { label: 'R$ 3,00', value: 3 },
  { label: 'R$ 4,00', value: 4 },
  { label: 'R$ 5,00', value: 5 },
  { label: 'Média R$ 2,50', value: 2.5 },
];

export const DEFAULT_FOOD99_DISTANCE_BANDS: Food99DistanceBand[] = [
  { id: 'band_0_3', label: '0 a 3 km', minKm: 0, maxKm: 3, cost: null },
  { id: 'band_3_5', label: '3 a 5 km', minKm: 3, maxKm: 5, cost: null },
  { id: 'band_5_7', label: '5 a 7 km', minKm: 5, maxKm: 7, cost: null },
];

export const DEFAULT_FOOD99_ENABLED_CAMPAIGNS: Food99EnabledCampaigns = {
  off_30: false,
  off_40: false,
  off_50: false,
};

export type Food99ProfitGoalMode =
  | 'preserve_store_reais'
  | 'same_store_pct'
  | 'custom_reais'
  | 'custom_pct'
  | 'manual_price';

export type Food99ProfitPctBasis = 'on_price' | 'on_net_transfer';

export interface Food99LogisticsBreakdown {
  deliveryMode: 'own' | 'platform';
  logisticsSelection: Food99LogisticsSelection;
  selectedBandId: string | null;
  selectedBandLabel: string | null;
  distanceBands: Food99DistanceBand[];
  filledBandsCount: number;
  averageBandCostPerOrder: number;
  hasMissingSelectedBandCost: boolean;
  hasNoValidBandsForAverage: boolean;
  distanceOrCourierCostPerOrder: number;
  surchargePerOrder: number;
  freeDeliveryActive: boolean;
  freeDeliveryStoreCostPerOrder: number;
  customerFreightChargedPerOrder: number;
  freightFeesOnCustomerFreightPerOrder: number;
  freightSurplusPerOrder: number;
  newCustomerPromoEnabled: boolean;
  newCustomerContributionAppliedPerOrder: number;
  /** Custo logístico permanente da loja por pedido (ignora contribuição temporária de 1º/2º pedido) */
  permanentStoreLogisticsPerOrder: number;
  /** Custo logístico simulado da loja por pedido (após eventual abatimento temporário) */
  simulatedStoreLogisticsPerOrder: number;
  itemsPerOrder: number;
  hasRateio: boolean;
  /** Custo logístico permanente rateado por item */
  permanentStoreLogisticsAllocated: number;
  /** Custo logístico simulado rateado por item */
  simulatedStoreLogisticsAllocated: number;
  distanceOrCourierAllocated: number;
  surchargeAllocated: number;
  freeDeliveryStoreCostAllocated: number;
  newCustomerContributionAllocated: number;
  freightSurplusAllocated: number;
}

export interface Food99PromoBreakdown {
  campaignId: Food99CampaignId;
  campaignMeta: Food99CampaignMeta;
  isCampaignEnabledInContract: boolean;
  productPrice: number;
  discountToCustomer: number;
  platformSubsidy: number;
  storePromoCost: number;
  productAfterCustomerDiscount: number;
  customerSurcharge5Pct: number;
  feeBaseMode: Food99FeeBaseMode;
  feeBaseReais: number;
  storeEarningsAfterPromo: number;
}

export interface Food99Details {
  campaignId: Food99CampaignId;
  campaignLabel: string;
  discountPct: number;
  platformShareOfDiscountPct: number;
  storeShareOfDiscountPct: number;
  isCampaignEnabledInContract: boolean;
  enabledCampaigns: Food99EnabledCampaigns;

  /** Taxas efetivas usadas na simulação */
  commissionPct: number;
  onlinePaymentPct: number;
  anticipationPct: number;
  totalFeesPct: number;

  /** Base de taxas, desconto, acréscimo de 5% e conciliação */
  feeBaseMode: Food99FeeBaseMode;
  feeBaseReais: number;
  productAfterCustomerDiscount: number;
  customerSurcharge5Pct: number;
  storeEarningsAfterPromo: number;

  /** Logística e rateio */
  logistics: Food99LogisticsBreakdown;

  /** Comparação loja vs 99Food + preço salvo */
  storeReferencePrice: number;
  storeReferenceProfitReais: number;
  storeReferenceProfitPct: number;
  storeReferenceSource: 'practiced' | 'suggested';
  storeReferenceStatus: 'profit' | 'breakeven' | 'loss';
  practicedFood99Price: number;

  /** Preço permanente vs preço simulado (quando promoção 1º/2º pedido está ativa) */
  profitGoalMode: Food99ProfitGoalMode;
  profitPctBasis: Food99ProfitPctBasis;
  profitPctOnNetTransfer: number;
  permanentRecommendedPrice: number | null;
  simulatedGoalPrice: number | null;
  hasViableSolution: boolean;
  infeasibleSolutionMessage: string | null;
  missingContractualData: string[];
  isEstimateOnly: boolean;
}

export function roundFood99Cents(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function roundFood99Rate(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Number(value.toFixed(2));
}

export function cloneDistanceBands(bands?: Food99DistanceBand[]): Food99DistanceBand[] {
  if (!Array.isArray(bands) || bands.length === 0) {
    return DEFAULT_FOOD99_DISTANCE_BANDS.map((b) => ({ ...b }));
  }
  return bands.map((b, idx) => ({
    id: b.id && String(b.id).trim() ? String(b.id) : `band_${idx + 1}`,
    label: b.label && String(b.label).trim() ? String(b.label) : `Faixa ${idx + 1}`,
    minKm:
      typeof b.minKm === 'number' && Number.isFinite(b.minKm) && b.minKm >= 0
        ? b.minKm
        : undefined,
    maxKm:
      typeof b.maxKm === 'number' && Number.isFinite(b.maxKm) && b.maxKm >= 0
        ? b.maxKm
        : undefined,
    cost:
      b.cost === null || b.cost === undefined
        ? null
        : typeof b.cost === 'number' && Number.isFinite(b.cost) && b.cost >= 0
        ? roundFood99Cents(b.cost)
        : null,
  }));
}

export function sanitizeFood99EnabledCampaigns(raw: unknown): Food99EnabledCampaigns | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  return {
    off_30: !!obj.off_30,
    off_40: !!obj.off_40,
    off_50: !!obj.off_50,
  };
}

export function resolveFood99EnabledCampaigns(
  platformFood99?: PlatformConfig['food99']
): Food99EnabledCampaigns {
  if (!platformFood99?.enabledCampaigns) {
    return { ...DEFAULT_FOOD99_ENABLED_CAMPAIGNS };
  }
  return {
    off_30: !!platformFood99.enabledCampaigns.off_30,
    off_40: !!platformFood99.enabledCampaigns.off_40,
    off_50: !!platformFood99.enabledCampaigns.off_50,
  };
}

export function sanitizeFood99ProductPricing(raw: any): ProductPricing['food99'] | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const parseOptionalRate = (v: unknown): number | undefined => {
    if (v === undefined || v === null || v === '') return undefined;
    const n = typeof v === 'number' ? v : parseFloat(String(v).replace('%', '').replace(',', '.'));
    return Number.isFinite(n) && n >= 0 ? roundFood99Rate(n) : 0;
  };
  const parseOptionalMoney = (v: unknown): number | undefined => {
    if (v === undefined || v === null || v === '') return undefined;
    const n =
      typeof v === 'number'
        ? v
        : parseFloat(String(v).replace(/[R$\s]/g, '').replace(',', '.'));
    return Number.isFinite(n) && n >= 0 ? roundFood99Cents(n) : 0;
  };

  return {
    fee: parseOptionalRate(raw.fee),
    onlinePayment: parseOptionalRate(raw.onlinePayment),
    anticipation: parseOptionalRate(raw.anticipation),
    delivery: parseOptionalMoney(raw.delivery),
    coupon: parseOptionalMoney(raw.coupon),
    practicedPrice:
      raw.practicedPrice !== undefined ? parseOptionalMoney(raw.practicedPrice) : undefined,
  };
}

export function sanitizeFood99PlatformConfig(raw: any): PlatformConfig['food99'] {
  const safe = raw && typeof raw === 'object' ? raw : {};
  const parseNum = (v: unknown, fallback: number, decimals = 2): number => {
    if (v === undefined || v === null || v === '') return fallback;
    const n =
      typeof v === 'number'
        ? v
        : parseFloat(String(v).replace(/[R$%\s]/g, '').replace(',', '.'));
    if (!Number.isFinite(n) || n < 0) return fallback;
    return Number(n.toFixed(decimals));
  };

  const result: PlatformConfig['food99'] = {
    fee: parseNum(safe.fee, 8.9, 2),
    onlinePayment: parseNum(safe.onlinePayment, 3.2, 2),
    anticipation: parseNum(safe.anticipation, 0, 2),
    delivery: parseNum(safe.delivery, 4.0, 2),
  };

  if (safe.platformDeliveryFee !== undefined && safe.platformDeliveryFee !== null) {
    result.platformDeliveryFee = parseNum(safe.platformDeliveryFee, 10.9, 2);
  }
  if (safe.enabledCampaigns !== undefined) {
    result.enabledCampaigns = sanitizeFood99EnabledCampaigns(safe.enabledCampaigns);
  }
  if (Array.isArray(safe.distanceBands)) {
    result.distanceBands = cloneDistanceBands(safe.distanceBands);
  }
  if (
    safe.defaultLogisticsSelection === 'band' ||
    safe.defaultLogisticsSelection === 'average'
  ) {
    result.defaultLogisticsSelection = safe.defaultLogisticsSelection;
  }
  if (typeof safe.defaultDistanceBandId === 'string' && safe.defaultDistanceBandId.trim()) {
    result.defaultDistanceBandId = safe.defaultDistanceBandId;
  }
  if (safe.defaultSurcharge !== undefined && safe.defaultSurcharge !== null) {
    result.defaultSurcharge = parseNum(safe.defaultSurcharge, 0, 2);
  }
  if (typeof safe.defaultFreeDeliveryActive === 'boolean') {
    result.defaultFreeDeliveryActive = safe.defaultFreeDeliveryActive;
  }
  if (
    safe.defaultFreeDeliveryStoreCost !== undefined &&
    safe.defaultFreeDeliveryStoreCost !== null
  ) {
    result.defaultFreeDeliveryStoreCost = parseNum(safe.defaultFreeDeliveryStoreCost, 0, 2);
  }
  if (safe.defaultCustomerFreight !== undefined && safe.defaultCustomerFreight !== null) {
    result.defaultCustomerFreight = parseNum(safe.defaultCustomerFreight, 0, 2);
  }
  if (safe.defaultItemsPerOrder !== undefined) {
    if (safe.defaultItemsPerOrder === null) {
      result.defaultItemsPerOrder = null;
    } else {
      const items = parseNum(safe.defaultItemsPerOrder, 1, 2);
      result.defaultItemsPerOrder = items > 1 ? items : null;
    }
  }
  if (
    safe.feeBaseMode === 'after_store_promo' ||
    safe.feeBaseMode === 'after_customer_discount'
  ) {
    result.feeBaseMode = safe.feeBaseMode;
  }

  return result;
}

export function calculateFood99DistanceBandAverage(bands: Food99DistanceBand[]): {
  average: number;
  filledCount: number;
} {
  const validCosts = bands
    .map((b) => b.cost)
    .filter((c): c is number => typeof c === 'number' && Number.isFinite(c) && c >= 0);

  if (validCosts.length === 0) {
    return { average: 0, filledCount: 0 };
  }

  const sum = validCosts.reduce((acc, c) => acc + c, 0);
  return {
    average: roundFood99Cents(sum / validCosts.length),
    filledCount: validCosts.length,
  };
}

export function calculateFood99LogisticsBreakdown(params: {
  deliveryMode: 'own' | 'platform';
  logisticsSelection: Food99LogisticsSelection;
  distanceBands: Food99DistanceBand[];
  selectedBandId?: string;
  ownDeliveryCostPerOrder: number;
  surchargePerOrder: number;
  freeDeliveryActive: boolean;
  freeDeliveryStoreCostPerOrder: number;
  customerFreightPerOrder: number;
  itemsPerOrder: number | null;
  newCustomerPromoEnabled: boolean;
  newCustomerContributionPerOrder: number;
  totalMarketplaceFeesPct: number;
}): Food99LogisticsBreakdown {
  const bands = cloneDistanceBands(params.distanceBands);
  const { average: averageBandCostPerOrder, filledCount: filledBandsCount } =
    calculateFood99DistanceBandAverage(bands);

  const selectedBand =
    bands.find((b) => b.id === params.selectedBandId) || bands[0] || null;
  const selectedBandId = selectedBand?.id ?? null;
  const selectedBandLabel = selectedBand?.label ?? null;

  const hasRateio =
    typeof params.itemsPerOrder === 'number' &&
    Number.isFinite(params.itemsPerOrder) &&
    params.itemsPerOrder > 1;
  const effectiveItems = hasRateio ? Number(params.itemsPerOrder) : 1;

  let distanceOrCourierCostPerOrder = 0;
  let surchargePerOrder = 0;
  let freeDeliveryStoreCostPerOrder = 0;
  let customerFreightChargedPerOrder = 0;
  let freightFeesOnCustomerFreightPerOrder = 0;
  let freightSurplusPerOrder = 0;
  let hasMissingSelectedBandCost = false;
  let hasNoValidBandsForAverage = false;
  let permanentStoreLogisticsPerOrder = 0;

  if (params.deliveryMode === 'platform') {
    if (params.logisticsSelection === 'average') {
      if (filledBandsCount === 0) {
        hasNoValidBandsForAverage = true;
        distanceOrCourierCostPerOrder = 0;
      } else {
        distanceOrCourierCostPerOrder = averageBandCostPerOrder;
      }
    } else {
      if (selectedBand && selectedBand.cost !== null && selectedBand.cost >= 0) {
        distanceOrCourierCostPerOrder = roundFood99Cents(selectedBand.cost);
      } else {
        hasMissingSelectedBandCost = true;
        distanceOrCourierCostPerOrder = 0;
      }
    }

    surchargePerOrder = Math.max(0, roundFood99Cents(params.surchargePerOrder));
    freeDeliveryStoreCostPerOrder = params.freeDeliveryActive
      ? Math.max(0, roundFood99Cents(params.freeDeliveryStoreCostPerOrder))
      : 0;
    customerFreightChargedPerOrder = params.freeDeliveryActive
      ? 0
      : Math.max(0, roundFood99Cents(params.customerFreightPerOrder));

    // Na Logística 99Food, frete pago pelo cliente vai para a 99Food e não entra no caixa da loja.
    permanentStoreLogisticsPerOrder = roundFood99Cents(
      distanceOrCourierCostPerOrder + surchargePerOrder + freeDeliveryStoreCostPerOrder
    );
  } else {
    distanceOrCourierCostPerOrder = Math.max(0, roundFood99Cents(params.ownDeliveryCostPerOrder));
    surchargePerOrder = 0;
    freeDeliveryStoreCostPerOrder = 0;
    customerFreightChargedPerOrder = params.freeDeliveryActive
      ? 0
      : Math.max(0, roundFood99Cents(params.customerFreightPerOrder));

    freightFeesOnCustomerFreightPerOrder =
      customerFreightChargedPerOrder > 0
        ? roundFood99Cents(
            customerFreightChargedPerOrder * (Math.max(0, params.totalMarketplaceFeesPct) / 100)
          )
        : 0;

    const netCustomerFreightToStore = roundFood99Cents(
      customerFreightChargedPerOrder - freightFeesOnCustomerFreightPerOrder
    );
    const netOwnLogistics = roundFood99Cents(
      distanceOrCourierCostPerOrder - netCustomerFreightToStore
    );

    if (netOwnLogistics >= 0) {
      permanentStoreLogisticsPerOrder = netOwnLogistics;
      freightSurplusPerOrder = 0;
    } else {
      permanentStoreLogisticsPerOrder = 0;
      freightSurplusPerOrder = roundFood99Cents(Math.abs(netOwnLogistics));
    }
  }

  const newCustomerContributionAppliedPerOrder = params.newCustomerPromoEnabled
    ? Math.min(
        permanentStoreLogisticsPerOrder,
        Math.max(0, roundFood99Cents(params.newCustomerContributionPerOrder))
      )
    : 0;

  const simulatedStoreLogisticsPerOrder = Math.max(
    0,
    roundFood99Cents(permanentStoreLogisticsPerOrder - newCustomerContributionAppliedPerOrder)
  );

  const allocate = (v: number) => roundFood99Cents(v / effectiveItems);

  return {
    deliveryMode: params.deliveryMode,
    logisticsSelection: params.logisticsSelection,
    selectedBandId,
    selectedBandLabel,
    distanceBands: bands,
    filledBandsCount,
    averageBandCostPerOrder,
    hasMissingSelectedBandCost,
    hasNoValidBandsForAverage,
    distanceOrCourierCostPerOrder,
    surchargePerOrder,
    freeDeliveryActive: params.freeDeliveryActive,
    freeDeliveryStoreCostPerOrder,
    customerFreightChargedPerOrder,
    freightFeesOnCustomerFreightPerOrder,
    freightSurplusPerOrder,
    newCustomerPromoEnabled: params.newCustomerPromoEnabled,
    newCustomerContributionAppliedPerOrder,
    permanentStoreLogisticsPerOrder,
    simulatedStoreLogisticsPerOrder,
    itemsPerOrder: effectiveItems,
    hasRateio,
    permanentStoreLogisticsAllocated: allocate(permanentStoreLogisticsPerOrder),
    simulatedStoreLogisticsAllocated: allocate(simulatedStoreLogisticsPerOrder),
    distanceOrCourierAllocated: allocate(distanceOrCourierCostPerOrder),
    surchargeAllocated: allocate(surchargePerOrder),
    freeDeliveryStoreCostAllocated: allocate(freeDeliveryStoreCostPerOrder),
    newCustomerContributionAllocated: allocate(newCustomerContributionAppliedPerOrder),
    freightSurplusAllocated: allocate(freightSurplusPerOrder),
  };
}

export function calculateFood99CampaignSplit(params: {
  productPrice: number;
  campaignId: Food99CampaignId;
  feeBaseMode?: Food99FeeBaseMode;
  enabledCampaigns?: Food99EnabledCampaigns;
}): Food99PromoBreakdown {
  const P = Math.max(0, roundFood99Cents(params.productPrice));
  const meta = FOOD99_CAMPAIGN_CATALOG[params.campaignId] ?? FOOD99_CAMPAIGN_CATALOG.none;
  const feeBaseMode: Food99FeeBaseMode = params.feeBaseMode ?? 'after_store_promo';

  const isCampaignEnabledInContract =
    meta.id === 'none'
      ? true
      : Boolean(params.enabledCampaigns && params.enabledCampaigns[meta.id]);

  const discountToCustomer =
    meta.discountPct > 0 ? roundFood99Cents(P * (meta.discountPct / 100)) : 0;
  const platformSubsidy =
    discountToCustomer > 0 && meta.platformShareOfDiscountPct > 0
      ? roundFood99Cents(discountToCustomer * (meta.platformShareOfDiscountPct / 100))
      : 0;
  const storePromoCost = roundFood99Cents(discountToCustomer - platformSubsidy);
  const productAfterCustomerDiscount = Math.max(0, roundFood99Cents(P - discountToCustomer));
  const customerSurcharge5Pct = roundFood99Cents(
    productAfterCustomerDiscount * (FOOD99_CUSTOMER_SURCHARGE_PCT / 100)
  );
  const storeEarningsAfterPromo = Math.max(0, roundFood99Cents(P - storePromoCost));
  const feeBaseReais =
    feeBaseMode === 'after_customer_discount'
      ? productAfterCustomerDiscount
      : storeEarningsAfterPromo;

  return {
    campaignId: meta.id,
    campaignMeta: meta,
    isCampaignEnabledInContract,
    productPrice: P,
    discountToCustomer,
    platformSubsidy,
    storePromoCost,
    productAfterCustomerDiscount,
    customerSurcharge5Pct,
    feeBaseMode,
    feeBaseReais,
    storeEarningsAfterPromo,
  };
}

export function resolveFood99LinearCoeffs(params: {
  campaignId: Food99CampaignId;
  totalMarketplaceFeesPct: number;
  feeBaseMode?: Food99FeeBaseMode;
  fixedStorePromoDrain?: number;
  fixedPlatformPromoCredit?: number;
  storeLogisticsAllocated: number;
}) {
  const meta = FOOD99_CAMPAIGN_CATALOG[params.campaignId] ?? FOOD99_CAMPAIGN_CATALOG.none;
  const d = meta.discountPct / 100;
  const r = meta.platformShareOfDiscountPct / 100;
  const sPct = d * (1 - r);
  const earningsRatio = 1 - sPct;
  const feeBaseRatio =
    (params.feeBaseMode ?? 'after_store_promo') === 'after_customer_discount'
      ? 1 - d
      : earningsRatio;
  const feesRate = Math.max(0, params.totalMarketplaceFeesPct) / 100;

  const netBeforeLogisticsRatio = earningsRatio - feeBaseRatio * feesRate;
  const fixedPromoNetDrain =
    Math.max(0, params.fixedStorePromoDrain ?? 0) -
    Math.max(0, params.fixedPlatformPromoCredit ?? 0);
  const totalFixedDrain = fixedPromoNetDrain + Math.max(0, params.storeLogisticsAllocated);

  return {
    netBeforeLogisticsRatio,
    totalFixedDrain,
  };
}

export function solveFood99PriceForTargetProfitReais(params: {
  cmvReais: number;
  totalCfiCostPct: number;
  totalMarketplaceFeesPct: number;
  campaignId: Food99CampaignId;
  feeBaseMode?: Food99FeeBaseMode;
  storeLogisticsAllocated: number;
  targetProfitReais: number;
  fixedStorePromoDrain?: number;
  fixedPlatformPromoCredit?: number;
}): number | null {
  const kCfi = 1 - params.totalCfiCostPct / 100;
  if (kCfi <= 0) return null;

  const { netBeforeLogisticsRatio, totalFixedDrain } = resolveFood99LinearCoeffs({
    campaignId: params.campaignId,
    totalMarketplaceFeesPct: params.totalMarketplaceFeesPct,
    feeBaseMode: params.feeBaseMode,
    fixedStorePromoDrain: params.fixedStorePromoDrain,
    fixedPlatformPromoCredit: params.fixedPlatformPromoCredit,
    storeLogisticsAllocated: params.storeLogisticsAllocated,
  });

  if (netBeforeLogisticsRatio <= 0) return null;

  const requiredNetTransfer = (params.cmvReais + params.targetProfitReais) / kCfi;
  const price = (requiredNetTransfer + totalFixedDrain) / netBeforeLogisticsRatio;

  return Number.isFinite(price) && price >= 0 ? roundFood99Cents(price) : null;
}

export function solveFood99PriceForTargetProfitPercent(params: {
  cmvReais: number;
  totalCfiCostPct: number;
  totalMarketplaceFeesPct: number;
  campaignId: Food99CampaignId;
  feeBaseMode?: Food99FeeBaseMode;
  storeLogisticsAllocated: number;
  targetProfitPct: number;
  basis?: Food99ProfitPctBasis;
  fixedStorePromoDrain?: number;
  fixedPlatformPromoCredit?: number;
}): number | null {
  const kCfi = 1 - params.totalCfiCostPct / 100;
  if (kCfi <= 0) return null;

  const { netBeforeLogisticsRatio, totalFixedDrain } = resolveFood99LinearCoeffs({
    campaignId: params.campaignId,
    totalMarketplaceFeesPct: params.totalMarketplaceFeesPct,
    feeBaseMode: params.feeBaseMode,
    fixedStorePromoDrain: params.fixedStorePromoDrain,
    fixedPlatformPromoCredit: params.fixedPlatformPromoCredit,
    storeLogisticsAllocated: params.storeLogisticsAllocated,
  });

  if (netBeforeLogisticsRatio <= 0) return null;

  const m = params.targetProfitPct / 100;
  const basis: Food99ProfitPctBasis = params.basis ?? 'on_price';

  if (basis === 'on_net_transfer') {
    const netDenom = kCfi - m;
    if (netDenom <= 0) return null;
    const requiredNetTransfer = params.cmvReais / netDenom;
    const price = (requiredNetTransfer + totalFixedDrain) / netBeforeLogisticsRatio;
    return Number.isFinite(price) && price >= 0 ? roundFood99Cents(price) : null;
  }

  const denominator = netBeforeLogisticsRatio * kCfi - m;
  if (denominator <= 0) return null;

  const numerator = params.cmvReais + totalFixedDrain * kCfi;
  const price = numerator / denominator;
  return Number.isFinite(price) && price >= 0 ? roundFood99Cents(price) : null;
}

export function resolveFood99CommissionForMode(params: {
  deliveryMode: 'own' | 'platform';
  productFood99?: ProductPricing['food99'];
  platformFood99?: PlatformConfig['food99'];
  fallbackFee: number;
}): number {
  if (params.deliveryMode === 'platform') {
    if (
      params.productFood99?.fee !== undefined &&
      Number.isFinite(params.productFood99.fee) &&
      params.productFood99.fee >= 0
    ) {
      return params.productFood99.fee;
    }
    if (
      params.platformFood99?.platformDeliveryFee !== undefined &&
      Number.isFinite(params.platformFood99.platformDeliveryFee) &&
      params.platformFood99.platformDeliveryFee >= 0
    ) {
      return params.platformFood99.platformDeliveryFee;
    }
    if (
      params.platformFood99?.fee !== undefined &&
      Number.isFinite(params.platformFood99.fee) &&
      params.platformFood99.fee >= 0
    ) {
      return params.platformFood99.fee;
    }
    return params.fallbackFee;
  }

  if (
    params.productFood99?.fee !== undefined &&
    Number.isFinite(params.productFood99.fee) &&
    params.productFood99.fee >= 0
  ) {
    return params.productFood99.fee;
  }
  if (
    params.platformFood99?.fee !== undefined &&
    Number.isFinite(params.platformFood99.fee) &&
    params.platformFood99.fee >= 0
  ) {
    return params.platformFood99.fee;
  }
  return params.fallbackFee;
}
