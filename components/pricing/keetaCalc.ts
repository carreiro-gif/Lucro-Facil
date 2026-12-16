import {
  KeetaCouponKind,
  KeetaCouponValueMode,
  KeetaDistanceBand,
  KeetaFeeBaseMode,
  KeetaFreightMode,
  KeetaLogisticsSelection,
  PlatformConfig,
  ProductPricing,
} from '../../types';

export type KeetaProfitGoalMode =
  | 'preserve_store_reais'
  | 'same_store_pct'
  | 'custom_reais'
  | 'custom_pct'
  | 'manual_price';

export type KeetaProfitPctBasis = 'on_price' | 'on_net_transfer';

export const DEFAULT_KEETA_DISTANCE_BANDS: KeetaDistanceBand[] = [
  {
    id: 'keeta_band_0_3',
    label: '0 a 3 km',
    minKm: 0,
    maxKm: 3,
    logisticsCost: null,
    customerFreight: null,
    deliveryDiscount: null,
  },
  {
    id: 'keeta_band_3_5',
    label: '3 a 5 km',
    minKm: 3,
    maxKm: 5,
    logisticsCost: null,
    customerFreight: null,
    deliveryDiscount: null,
  },
  {
    id: 'keeta_band_5_7',
    label: '5 a 7 km',
    minKm: 5,
    maxKm: 7,
    logisticsCost: null,
    customerFreight: null,
    deliveryDiscount: null,
  },
];

export interface KeetaDistanceBandAverages {
  validLogisticsCount: number;
  averageLogisticsCost: number | null;
  validFreightCount: number;
  averageCustomerFreight: number | null;
  validDiscountCount: number;
  averageDeliveryDiscount: number | null;
}

export interface KeetaLogisticsBreakdown {
  deliveryMode: 'platform' | 'own';
  logisticsSelection: KeetaLogisticsSelection;
  selectedBandId?: string;
  selectedBandLabel?: string;
  selectedBandMinKm: number | null;
  selectedBandMaxKm: number | null;
  distanceBands: KeetaDistanceBand[];
  bandAverages: KeetaDistanceBandAverages;
  /** Custo real de logística (Keeta na entrega da plataforma ou motoboy na logística própria) por pedido */
  logisticsOrCourierCostPerOrder: number;
  /** Custo logístico por item (após rateio) */
  logisticsOrCourierCostAllocated: number;
  /** Modo de frete selecionado */
  freightMode: KeetaFreightMode;
  /** Frete original antes de qualquer desconto na entrega (por pedido) */
  originalFreightPerOrder: number;
  /** Desconto total concedido na taxa de entrega ao cliente (por pedido) */
  deliveryDiscountPerOrder: number;
  /** Frete efetivamente pago pelo consumidor no pedido */
  customerPaidFreightPerOrder: number;
  /** Parcela do desconto/subsídio de frete explicitamente confirmada como reembolsada pela Keeta (por pedido) */
  confirmedPlatformFreightSubsidyPerOrder: number;
  confirmedPlatformFreightSubsidyAllocated: number;
  /** Parcela não confirmada de desconto de entrega atribuída à Keeta (fica R$ 0,00 no cálculo oficial) */
  unconfirmedPlatformFreightSharePerOrder: number;
  deliveryDiscountConfirmedPlatformReimbursed: boolean;
  deliveryDiscountStoreSharePct: number;
  /** Custo extra de frete grátis / desconto de entrega absorvido pela loja (por pedido e por item) */
  storeAbsorbedDeliveryPromoPerOrder: number;
  storeAbsorbedDeliveryPromoAllocated: number;
  /** Taxas do marketplace incidentes sobre o frete pago pelo cliente (apenas logística própria se configurado) */
  freightFeesOnCustomerFreightPerOrder: number;
  freightFeesOnCustomerFreightAllocated: number;
  /** Impacto líquido total de logística + entrega que reduz o repasse da loja por item */
  netStoreLogisticsDrainAllocated: number;
  itemsPerOrder: number;
  hasRateio: boolean;
  hasMissingSelectedBandCost: boolean;
  hasNoValidBandsForAverage: boolean;
  hasUnconfirmedFreightSubsidy: boolean;
}

export interface KeetaCouponBreakdown {
  couponKind: KeetaCouponKind;
  valueMode: KeetaCouponValueMode;
  /** Valor em R$ quando fixo, ou % quando percentual */
  configuredValue: number;
  /** Desconto total aplicado ao cliente (R$) */
  discountToCustomer: number;
  /** Percentual de desconto sobre o preço (0..100) quando mode === 'percent' */
  discountPct: number;
  /** Parcela % declarada como responsabilidade da loja (0..100) */
  declaredStoreSharePct: number;
  /** Parcela % efetivamente assumida pela loja no cálculo (100% se loja ou se coparticipação Keeta não confirmada) */
  effectiveStoreSharePct: number;
  isCopayConfirmed: boolean;
  hasUnconfirmedPlatformCopay: boolean;
  storeCouponCost: number;
  confirmedPlatformCouponSubsidy: number;
  unconfirmedPlatformCouponShare: number;
  responsibleLabel: string;
}

export interface KeetaDetails {
  deliveryMode: 'platform' | 'own';
  commissionPct: number;
  onlinePaymentPct: number;
  anticipationPct: number;
  totalFeesPct: number;
  hasExplicitZeroRate: boolean;
  feeBaseMode: KeetaFeeBaseMode;
  feeBaseReais: number;
  productAfterCustomerDiscount: number;
  logistics: KeetaLogisticsBreakdown;
  coupon: KeetaCouponBreakdown;
  storeReferencePrice: number;
  storeReferenceProfitReais: number;
  storeReferenceProfitPct: number;
  storeReferenceSource: 'practiced' | 'suggested';
  storeReferenceStatus: 'profit' | 'breakeven' | 'loss';
  practicedKeetaPrice: number;
  profitGoalMode: KeetaProfitGoalMode;
  profitPctBasis: KeetaProfitPctBasis;
  profitPctOnNetTransfer: number;
  permanentRecommendedPrice: number | null;
  simulatedGoalPrice: number | null;
  hasViableSolution: boolean;
  infeasibleSolutionMessage?: string;
  missingContractualData: string[];
  isEstimateOnly: boolean;
  /** Saldo final de fluxo para conciliação Cliente / Plataforma / Loja */
  reconciliationDelta: number;
}

export function roundKeetaCents(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function roundKeetaRate(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function parseNullableFiniteNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const num = Number(val);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

export function cloneKeetaDistanceBands(bands?: KeetaDistanceBand[]): KeetaDistanceBand[] {
  const source =
    Array.isArray(bands) && bands.length > 0 ? bands : DEFAULT_KEETA_DISTANCE_BANDS;
  return source.map((b, idx) => ({
    id: b.id || `keeta_band_${idx + 1}`,
    label: b.label || `Faixa ${idx + 1}`,
    minKm: parseNullableFiniteNumber(b.minKm),
    maxKm: parseNullableFiniteNumber(b.maxKm),
    logisticsCost:
      b.logisticsCost === null || b.logisticsCost === undefined
        ? null
        : Number.isFinite(Number(b.logisticsCost)) && Number(b.logisticsCost) >= 0
        ? roundKeetaCents(Number(b.logisticsCost))
        : null,
    customerFreight:
      b.customerFreight === null || b.customerFreight === undefined
        ? null
        : Number.isFinite(Number(b.customerFreight)) && Number(b.customerFreight) >= 0
        ? roundKeetaCents(Number(b.customerFreight))
        : null,
    deliveryDiscount:
      b.deliveryDiscount === null || b.deliveryDiscount === undefined
        ? null
        : Number.isFinite(Number(b.deliveryDiscount)) && Number(b.deliveryDiscount) >= 0
        ? roundKeetaCents(Number(b.deliveryDiscount))
        : null,
  }));
}

/**
 * Calcula a média exclusiva sobre faixas com valor numérico preenchido (ignora null/undefined).
 */
export function calculateKeetaDistanceBandAverages(
  bands: KeetaDistanceBand[]
): KeetaDistanceBandAverages {
  const validLogistics = bands.filter(
    (b) => typeof b.logisticsCost === 'number' && Number.isFinite(b.logisticsCost) && b.logisticsCost >= 0
  );
  const validFreight = bands.filter(
    (b) => typeof b.customerFreight === 'number' && Number.isFinite(b.customerFreight) && b.customerFreight >= 0
  );
  const validDiscount = bands.filter(
    (b) => typeof b.deliveryDiscount === 'number' && Number.isFinite(b.deliveryDiscount) && b.deliveryDiscount >= 0
  );

  return {
    validLogisticsCount: validLogistics.length,
    averageLogisticsCost:
      validLogistics.length > 0
        ? roundKeetaCents(
            validLogistics.reduce((sum, b) => sum + (b.logisticsCost as number), 0) /
              validLogistics.length
          )
        : null,
    validFreightCount: validFreight.length,
    averageCustomerFreight:
      validFreight.length > 0
        ? roundKeetaCents(
            validFreight.reduce((sum, b) => sum + (b.customerFreight as number), 0) /
              validFreight.length
          )
        : null,
    validDiscountCount: validDiscount.length,
    averageDeliveryDiscount:
      validDiscount.length > 0
        ? roundKeetaCents(
            validDiscount.reduce((sum, b) => sum + (b.deliveryDiscount as number), 0) /
              validDiscount.length
          )
        : null,
  };
}

/**
 * Resolve a comissão efetiva da Keeta para a modalidade selecionada sem piso oculto (aceita 0%).
 */
export function resolveKeetaCommissionForMode(params: {
  deliveryMode: 'platform' | 'own';
  productKeeta?: ProductPricing['keeta'];
  platformKeeta?: PlatformConfig['keeta'];
  fallbackFee: number;
}): number {
  const { deliveryMode, productKeeta, platformKeeta, fallbackFee } = params;
  if (deliveryMode === 'platform') {
    if (
      productKeeta?.platformDeliveryFee !== undefined &&
      Number.isFinite(productKeeta.platformDeliveryFee) &&
      productKeeta.platformDeliveryFee >= 0
    ) {
      return roundKeetaRate(productKeeta.platformDeliveryFee);
    }
    if (
      platformKeeta?.platformDeliveryFee !== undefined &&
      Number.isFinite(platformKeeta.platformDeliveryFee) &&
      platformKeeta.platformDeliveryFee >= 0
    ) {
      return roundKeetaRate(platformKeeta.platformDeliveryFee);
    }
  }
  if (
    productKeeta?.fee !== undefined &&
    Number.isFinite(productKeeta.fee) &&
    productKeeta.fee >= 0
  ) {
    return roundKeetaRate(productKeeta.fee);
  }
  if (
    platformKeeta?.fee !== undefined &&
    Number.isFinite(platformKeeta.fee) &&
    platformKeeta.fee >= 0
  ) {
    return roundKeetaRate(platformKeeta.fee);
  }
  return Number.isFinite(fallbackFee) && fallbackFee >= 0 ? roundKeetaRate(fallbackFee) : 0;
}

/**
 * Calcula toda a estrutura logística e de frete da Keeta mantendo separação rigorosa entre
 * Logística Keeta vs Logística própria, e sem presumir reembolso automático de descontos de entrega.
 */
export function calculateKeetaLogisticsBreakdown(params: {
  deliveryMode: 'platform' | 'own';
  logisticsSelection: KeetaLogisticsSelection;
  distanceBandId?: string;
  distanceBands?: KeetaDistanceBand[];
  ownCourierCostPerOrder: number;
  freightMode: KeetaFreightMode;
  originalFreightInput?: number | null;
  deliveryDiscountInput?: number | null;
  deliveryDiscountConfirmedPlatformReimbursed: boolean;
  deliveryDiscountStoreSharePct: number;
  freeDeliveryStoreCostPerOrder: number;
  itemsPerOrder?: number | null;
  totalFeesPct: number;
  chargeFeesOnOwnFreight?: boolean;
}): KeetaLogisticsBreakdown {
  const {
    deliveryMode,
    logisticsSelection,
    distanceBandId,
    ownCourierCostPerOrder,
    freightMode,
    originalFreightInput,
    deliveryDiscountInput,
    deliveryDiscountConfirmedPlatformReimbursed,
    deliveryDiscountStoreSharePct,
    freeDeliveryStoreCostPerOrder,
    totalFeesPct,
    chargeFeesOnOwnFreight = true,
  } = params;

  const bands = cloneKeetaDistanceBands(params.distanceBands);
  const bandAverages = calculateKeetaDistanceBandAverages(bands);
  const selectedBand =
    bands.find((b) => b.id === distanceBandId) ?? bands[0] ?? DEFAULT_KEETA_DISTANCE_BANDS[0];

  const rawItems = params.itemsPerOrder ?? 1;
  const itemsPerOrder = Number.isFinite(rawItems) && rawItems > 1 ? rawItems : 1;
  const hasRateio = itemsPerOrder > 1;

  const safeStoreSharePct = Math.min(100, Math.max(0, Number(deliveryDiscountStoreSharePct) || 0));

  let logisticsOrCourierCostPerOrder = 0;
  let hasMissingSelectedBandCost = false;
  let hasNoValidBandsForAverage = false;

  if (deliveryMode === 'platform') {
    if (logisticsSelection === 'average') {
      if (bandAverages.validLogisticsCount === 0 || bandAverages.averageLogisticsCost === null) {
        hasNoValidBandsForAverage = true;
        logisticsOrCourierCostPerOrder = 0;
      } else {
        logisticsOrCourierCostPerOrder = bandAverages.averageLogisticsCost;
      }
    } else {
      if (selectedBand?.logisticsCost === null || selectedBand?.logisticsCost === undefined) {
        hasMissingSelectedBandCost = true;
        logisticsOrCourierCostPerOrder = 0;
      } else {
        logisticsOrCourierCostPerOrder = roundKeetaCents(Math.max(0, selectedBand.logisticsCost));
      }
    }
  } else {
    logisticsOrCourierCostPerOrder = roundKeetaCents(Math.max(0, ownCourierCostPerOrder));
  }

  // Resolve frete original e desconto de entrega (respeitando faixas na Logística Keeta se o input não sobrescrever)
  const fallbackBandFreight =
    deliveryMode === 'platform'
      ? logisticsSelection === 'average'
        ? bandAverages.averageCustomerFreight ?? 0
        : selectedBand?.customerFreight ?? 0
      : 0;
  const fallbackBandDiscount =
    deliveryMode === 'platform'
      ? logisticsSelection === 'average'
        ? bandAverages.averageDeliveryDiscount ?? 0
        : selectedBand?.deliveryDiscount ?? 0
      : 0;

  const resolvedOriginalFreight =
    originalFreightInput !== undefined && originalFreightInput !== null && Number.isFinite(originalFreightInput)
      ? roundKeetaCents(Math.max(0, originalFreightInput))
      : roundKeetaCents(Math.max(0, fallbackBandFreight));

  const resolvedDiscountRaw =
    deliveryDiscountInput !== undefined && deliveryDiscountInput !== null && Number.isFinite(deliveryDiscountInput)
      ? roundKeetaCents(Math.max(0, deliveryDiscountInput))
      : roundKeetaCents(Math.max(0, fallbackBandDiscount));

  let originalFreightPerOrder = resolvedOriginalFreight;
  let deliveryDiscountPerOrder = 0;
  let customerPaidFreightPerOrder = 0;
  let confirmedPlatformFreightSubsidyPerOrder = 0;
  let unconfirmedPlatformFreightSharePerOrder = 0;
  let storeAbsorbedDeliveryPromoPerOrder = 0;
  let hasUnconfirmedFreightSubsidy = false;

  if (freightMode === 'free_store') {
    originalFreightPerOrder = resolvedOriginalFreight;
    customerPaidFreightPerOrder = 0;
    deliveryDiscountPerOrder = resolvedOriginalFreight > 0 ? resolvedOriginalFreight : 0;
    confirmedPlatformFreightSubsidyPerOrder = 0;
    storeAbsorbedDeliveryPromoPerOrder =
      deliveryMode === 'platform'
        ? roundKeetaCents(Math.max(0, freeDeliveryStoreCostPerOrder))
        : roundKeetaCents(Math.max(0, logisticsOrCourierCostPerOrder));
  } else if (freightMode === 'charged_full') {
    originalFreightPerOrder = resolvedOriginalFreight;
    deliveryDiscountPerOrder = 0;
    customerPaidFreightPerOrder = resolvedOriginalFreight;
    confirmedPlatformFreightSubsidyPerOrder = 0;
    storeAbsorbedDeliveryPromoPerOrder = 0;
  } else {
    // partial_subsidy | delivery_discount
    originalFreightPerOrder = resolvedOriginalFreight;
    deliveryDiscountPerOrder = Math.min(resolvedOriginalFreight, resolvedDiscountRaw);
    customerPaidFreightPerOrder = roundKeetaCents(
      Math.max(0, originalFreightPerOrder - deliveryDiscountPerOrder)
    );

    const declaredPlatformShare = (100 - safeStoreSharePct) / 100;
    const rawPlatformShareAmount = roundKeetaCents(deliveryDiscountPerOrder * declaredPlatformShare);

    if (rawPlatformShareAmount > 0 && !deliveryDiscountConfirmedPlatformReimbursed) {
      hasUnconfirmedFreightSubsidy = true;
      unconfirmedPlatformFreightSharePerOrder = rawPlatformShareAmount;
      confirmedPlatformFreightSubsidyPerOrder = 0;
      // Regra conservadora: sem confirmação de reembolso da Keeta, a loja absorve 100% do desconto na entrega
      storeAbsorbedDeliveryPromoPerOrder = deliveryDiscountPerOrder;
    } else {
      confirmedPlatformFreightSubsidyPerOrder = deliveryDiscountConfirmedPlatformReimbursed
        ? rawPlatformShareAmount
        : 0;
      storeAbsorbedDeliveryPromoPerOrder = roundKeetaCents(
        Math.max(0, deliveryDiscountPerOrder - confirmedPlatformFreightSubsidyPerOrder)
      );
    }
  }

  const freightFeesOnCustomerFreightPerOrder =
    deliveryMode === 'own' && chargeFeesOnOwnFreight && customerPaidFreightPerOrder > 0
      ? roundKeetaCents(customerPaidFreightPerOrder * (Math.max(0, totalFeesPct) / 100))
      : 0;

  const logisticsOrCourierCostAllocated = logisticsOrCourierCostPerOrder / itemsPerOrder;
  const confirmedPlatformFreightSubsidyAllocated =
    confirmedPlatformFreightSubsidyPerOrder / itemsPerOrder;
  const storeAbsorbedDeliveryPromoAllocated = storeAbsorbedDeliveryPromoPerOrder / itemsPerOrder;
  const freightFeesOnCustomerFreightAllocated = freightFeesOnCustomerFreightPerOrder / itemsPerOrder;

  // Impacto líquido que reduz o repasse da loja por item (sem duplicidade entre logística própria e desconto de frete)
  const netStoreLogisticsDrainAllocated =
    deliveryMode === 'platform'
      ? logisticsOrCourierCostAllocated + storeAbsorbedDeliveryPromoAllocated
      : (logisticsOrCourierCostPerOrder +
          freightFeesOnCustomerFreightPerOrder -
          customerPaidFreightPerOrder -
          confirmedPlatformFreightSubsidyPerOrder) /
        itemsPerOrder;

  return {
    deliveryMode,
    logisticsSelection,
    selectedBandId: selectedBand?.id,
    selectedBandLabel: selectedBand?.label,
    selectedBandMinKm: selectedBand?.minKm ?? null,
    selectedBandMaxKm: selectedBand?.maxKm ?? null,
    distanceBands: bands,
    bandAverages,
    logisticsOrCourierCostPerOrder,
    logisticsOrCourierCostAllocated,
    freightMode,
    originalFreightPerOrder,
    deliveryDiscountPerOrder,
    customerPaidFreightPerOrder,
    confirmedPlatformFreightSubsidyPerOrder,
    confirmedPlatformFreightSubsidyAllocated,
    unconfirmedPlatformFreightSharePerOrder,
    deliveryDiscountConfirmedPlatformReimbursed,
    deliveryDiscountStoreSharePct: safeStoreSharePct,
    storeAbsorbedDeliveryPromoPerOrder,
    storeAbsorbedDeliveryPromoAllocated,
    freightFeesOnCustomerFreightPerOrder,
    freightFeesOnCustomerFreightAllocated,
    netStoreLogisticsDrainAllocated,
    itemsPerOrder,
    hasRateio,
    hasMissingSelectedBandCost,
    hasNoValidBandsForAverage,
    hasUnconfirmedFreightSubsidy,
  };
}

/**
 * Calcula cupom da loja (R$ ou %) e cupom Keeta (R$ ou %) com separação entre loja e plataforma.
 */
export function calculateKeetaCouponBreakdown(params: {
  productPrice: number;
  couponKind: KeetaCouponKind;
  storeCouponMode: KeetaCouponValueMode;
  storeCouponValue: number;
  storeCouponPct: number;
  platformCouponMode: KeetaCouponValueMode;
  platformCouponValue: number;
  platformCouponPct: number;
  declaredStoreSharePct: number;
  isCopayConfirmed: boolean;
}): KeetaCouponBreakdown {
  const {
    productPrice,
    couponKind,
    storeCouponMode,
    storeCouponValue,
    storeCouponPct,
    platformCouponMode,
    platformCouponValue,
    platformCouponPct,
    declaredStoreSharePct,
    isCopayConfirmed,
  } = params;

  const safePrice = Math.max(0, Number.isFinite(productPrice) ? productPrice : 0);

  if (couponKind === 'none') {
    return {
      couponKind: 'none',
      valueMode: 'fixed',
      configuredValue: 0,
      discountToCustomer: 0,
      discountPct: 0,
      declaredStoreSharePct: 100,
      effectiveStoreSharePct: 100,
      isCopayConfirmed: true,
      hasUnconfirmedPlatformCopay: false,
      storeCouponCost: 0,
      confirmedPlatformCouponSubsidy: 0,
      unconfirmedPlatformCouponShare: 0,
      responsibleLabel: 'Sem cupom ativo',
    };
  }

  if (couponKind === 'store_coupon') {
    const isPct = storeCouponMode === 'percent';
    const rawPct = Math.min(99, Math.max(0, Number(storeCouponPct) || 0));
    const rawVal = Math.max(0, Number(storeCouponValue) || 0);
    const rawDiscount = isPct ? safePrice * (rawPct / 100) : rawVal;
    const discountToCustomer = roundKeetaCents(Math.min(safePrice, rawDiscount));

    return {
      couponKind: 'store_coupon',
      valueMode: storeCouponMode,
      configuredValue: isPct ? rawPct : rawVal,
      discountToCustomer,
      discountPct: isPct ? rawPct : safePrice > 0 ? (discountToCustomer / safePrice) * 100 : 0,
      declaredStoreSharePct: 100,
      effectiveStoreSharePct: 100,
      isCopayConfirmed: true,
      hasUnconfirmedPlatformCopay: false,
      storeCouponCost: discountToCustomer,
      confirmedPlatformCouponSubsidy: 0,
      unconfirmedPlatformCouponShare: 0,
      responsibleLabel: 'Cupom da loja (100% custeado pela loja)',
    };
  }

  // keeta_coupon
  const isPct = platformCouponMode === 'percent';
  const rawPct = Math.min(99, Math.max(0, Number(platformCouponPct) || 0));
  const rawVal = Math.max(0, Number(platformCouponValue) || 0);
  const rawDiscount = isPct ? safePrice * (rawPct / 100) : rawVal;
  const discountToCustomer = roundKeetaCents(Math.min(safePrice, rawDiscount));
  const safeStoreSharePct = Math.min(100, Math.max(0, Number(declaredStoreSharePct) || 0));

  const declaredPlatformShareAmount = roundKeetaCents(
    discountToCustomer * ((100 - safeStoreSharePct) / 100)
  );
  const hasUnconfirmedPlatformCopay =
    safeStoreSharePct < 100 && discountToCustomer > 0 && !isCopayConfirmed;

  const effectiveStoreSharePct = hasUnconfirmedPlatformCopay ? 100 : safeStoreSharePct;
  const confirmedPlatformCouponSubsidy = hasUnconfirmedPlatformCopay
    ? 0
    : declaredPlatformShareAmount;
  const storeCouponCost = roundKeetaCents(
    Math.max(0, discountToCustomer - confirmedPlatformCouponSubsidy)
  );
  const unconfirmedPlatformCouponShare = hasUnconfirmedPlatformCopay
    ? declaredPlatformShareAmount
    : 0;

  let responsibleLabel = 'Cupom Keeta';
  if (hasUnconfirmedPlatformCopay) {
    responsibleLabel = `Coparticipação Keeta não confirmada (estimativa conservadora: 100% loja até confirmação)`;
  } else if (safeStoreSharePct === 0) {
    responsibleLabel = '100% subsidiado pela Keeta (confirmado)';
  } else if (safeStoreSharePct === 100) {
    responsibleLabel = '100% custeado pela loja (Cupom Keeta)';
  } else {
    responsibleLabel = `Dividido (${safeStoreSharePct.toFixed(0)}% Loja / ${(100 - safeStoreSharePct).toFixed(0)}% Keeta confirmado)`;
  }

  return {
    couponKind: 'keeta_coupon',
    valueMode: platformCouponMode,
    configuredValue: isPct ? rawPct : rawVal,
    discountToCustomer,
    discountPct: isPct ? rawPct : safePrice > 0 ? (discountToCustomer / safePrice) * 100 : 0,
    declaredStoreSharePct: safeStoreSharePct,
    effectiveStoreSharePct,
    isCopayConfirmed,
    hasUnconfirmedPlatformCopay,
    storeCouponCost,
    confirmedPlatformCouponSubsidy,
    unconfirmedPlatformCouponShare,
    responsibleLabel,
  };
}

interface KeetaLinearCoeff {
  /** Coeficiente líquido multiplicador de P em N(P) = alpha * P - beta */
  alpha: number;
  /** Termo fixo subtraído em N(P) = alpha * P - beta */
  beta: number;
  dPct: number;
  dFix: number;
  effectiveStoreShare: number;
}

function buildKeetaLinearCoefficients(params: {
  totalMarketplaceFeesPct: number;
  feeBaseMode: KeetaFeeBaseMode;
  couponKind: KeetaCouponKind;
  couponMode: KeetaCouponValueMode;
  couponFixedValue: number;
  couponPctValue: number;
  declaredStoreSharePct: number;
  isCopayConfirmed: boolean;
  netStoreLogisticsDrainAllocated: number;
}): KeetaLinearCoeff {
  const r = Math.max(0, params.totalMarketplaceFeesPct) / 100;
  let dPct = 0;
  let dFix = 0;
  let effectiveStoreShare = 1;

  if (params.couponKind === 'store_coupon') {
    effectiveStoreShare = 1;
    if (params.couponMode === 'percent') {
      dPct = Math.min(0.99, Math.max(0, (Number(params.couponPctValue) || 0) / 100));
    } else {
      dFix = Math.max(0, Number(params.couponFixedValue) || 0);
    }
  } else if (params.couponKind === 'keeta_coupon') {
    const safeStorePct = Math.min(100, Math.max(0, Number(params.declaredStoreSharePct) || 0));
    effectiveStoreShare = params.isCopayConfirmed ? safeStorePct / 100 : 1;
    if (params.couponMode === 'percent') {
      dPct = Math.min(0.99, Math.max(0, (Number(params.couponPctValue) || 0) / 100));
    } else {
      dFix = Math.max(0, Number(params.couponFixedValue) || 0);
    }
  }

  let bPct = 1;
  let bFix = 0;
  if (params.feeBaseMode === 'after_store_promo') {
    bPct = 1 - effectiveStoreShare * dPct;
    bFix = -(effectiveStoreShare * dFix);
  } else if (params.feeBaseMode === 'after_customer_discount') {
    bPct = 1 - dPct;
    bFix = -dFix;
  }

  const alpha = 1 - effectiveStoreShare * dPct - r * bPct;
  const beta =
    effectiveStoreShare * dFix + r * bFix + params.netStoreLogisticsDrainAllocated;

  return { alpha, beta, dPct, dFix, effectiveStoreShare };
}

/**
 * Resolve o preço exato na Keeta para atingir lucro líquido alvo em R$.
 */
export function solveKeetaPriceForTargetProfitReais(params: {
  cmvReais: number;
  totalCfiCostPct: number;
  totalMarketplaceFeesPct: number;
  feeBaseMode: KeetaFeeBaseMode;
  couponKind: KeetaCouponKind;
  couponMode: KeetaCouponValueMode;
  couponFixedValue: number;
  couponPctValue: number;
  declaredStoreSharePct: number;
  isCopayConfirmed: boolean;
  netStoreLogisticsDrainAllocated: number;
  targetProfitReais: number;
}): number | null {
  const kCfi = 1 - params.totalCfiCostPct / 100;
  if (kCfi <= 0) return null;

  const { alpha, beta } = buildKeetaLinearCoefficients(params);
  if (alpha <= 0.0001) return null;

  const requiredNetTransfer = (params.cmvReais + params.targetProfitReais) / kCfi;
  const price = (requiredNetTransfer + beta) / alpha;
  return Number.isFinite(price) && price >= 0 ? roundKeetaCents(price) : null;
}

/**
 * Resolve o preço exato na Keeta para atingir margem percentual alvo (% sobre preço ou sobre repasse).
 */
export function solveKeetaPriceForTargetProfitPercent(params: {
  cmvReais: number;
  totalCfiCostPct: number;
  totalMarketplaceFeesPct: number;
  feeBaseMode: KeetaFeeBaseMode;
  couponKind: KeetaCouponKind;
  couponMode: KeetaCouponValueMode;
  couponFixedValue: number;
  couponPctValue: number;
  declaredStoreSharePct: number;
  isCopayConfirmed: boolean;
  netStoreLogisticsDrainAllocated: number;
  targetProfitPct: number;
  basis: KeetaProfitPctBasis;
}): number | null {
  const kCfi = 1 - params.totalCfiCostPct / 100;
  const m = params.targetProfitPct / 100;
  if (kCfi <= 0) return null;

  const { alpha, beta } = buildKeetaLinearCoefficients(params);
  if (alpha <= 0.0001) return null;

  if (params.basis === 'on_net_transfer') {
    const netDenominator = kCfi - m;
    if (netDenominator <= 0.0001) return null;
    const requiredNetTransfer = params.cmvReais / netDenominator;
    const price = (requiredNetTransfer + beta) / alpha;
    return Number.isFinite(price) && price >= 0 ? roundKeetaCents(price) : null;
  }

  const denominator = kCfi * alpha - m;
  if (denominator <= 0.0001) return null;

  const numerator = params.cmvReais + kCfi * beta;
  const price = numerator / denominator;
  return Number.isFinite(price) && price >= 0 ? roundKeetaCents(price) : null;
}

/**
 * Avalia um preço unitário específico na Keeta com conciliação completa Cliente / Plataforma / Loja.
 */
export function evaluateKeetaUnitNumbers(params: {
  productPrice: number;
  commissionPct: number;
  onlinePaymentPct: number;
  anticipationPct: number;
  cmvReais: number;
  totalCfiCostPct: number;
  feeBaseMode: KeetaFeeBaseMode;
  logistics: KeetaLogisticsBreakdown;
  couponKind: KeetaCouponKind;
  storeCouponMode: KeetaCouponValueMode;
  storeCouponValue: number;
  storeCouponPct: number;
  platformCouponMode: KeetaCouponValueMode;
  platformCouponValue: number;
  platformCouponPct: number;
  declaredStoreSharePct: number;
  isCopayConfirmed: boolean;
}) {
  const {
    productPrice,
    commissionPct,
    onlinePaymentPct,
    anticipationPct,
    cmvReais,
    totalCfiCostPct,
    feeBaseMode,
    logistics,
  } = params;

  const coupon = calculateKeetaCouponBreakdown({
    productPrice,
    couponKind: params.couponKind,
    storeCouponMode: params.storeCouponMode,
    storeCouponValue: params.storeCouponValue,
    storeCouponPct: params.storeCouponPct,
    platformCouponMode: params.platformCouponMode,
    platformCouponValue: params.platformCouponValue,
    platformCouponPct: params.platformCouponPct,
    declaredStoreSharePct: params.declaredStoreSharePct,
    isCopayConfirmed: params.isCopayConfirmed,
  });

  const productAfterCustomerDiscount = roundKeetaCents(
    Math.max(0, productPrice - coupon.discountToCustomer)
  );
  const storeValueBeforeFees = Math.max(0, productPrice - coupon.storeCouponCost);

  const feeBaseReais =
    feeBaseMode === 'before_discount'
      ? roundKeetaCents(productPrice)
      : feeBaseMode === 'after_customer_discount'
      ? productAfterCustomerDiscount
      : roundKeetaCents(storeValueBeforeFees);

  const commissionReais = roundKeetaCents(feeBaseReais * (Math.max(0, commissionPct) / 100));
  const onlinePaymentReais = roundKeetaCents(feeBaseReais * (Math.max(0, onlinePaymentPct) / 100));
  const anticipationReais = roundKeetaCents(feeBaseReais * (Math.max(0, anticipationPct) / 100));
  const marketplaceFeesOnProductReais = roundKeetaCents(
    commissionReais + onlinePaymentReais + anticipationReais
  );

  // Conciliação contábil por item:
  // Fluxo cliente (item + frete) = productAfterCustomerDiscount + customerPaidFreight/item
  // Fluxo Keeta = + confirmedPlatformCoupon + confirmedPlatformFreight - fees - keetaLogistics (se Logística Keeta)
  // Em Logística própria: frete pago pelo cliente vai para loja, loja paga entregador e eventuais taxas s/ frete.
  const customerItemAndFreightAllocated =
    productAfterCustomerDiscount +
    logistics.customerPaidFreightPerOrder / logistics.itemsPerOrder;

  const netTransferToStore = roundKeetaCents(
    productAfterCustomerDiscount +
      coupon.confirmedPlatformCouponSubsidy -
      marketplaceFeesOnProductReais -
      logistics.netStoreLogisticsDrainAllocated
  );

  // Verificação independente da identidade contábil (deve bater <= R$ 0,01)
  const expectedNetTransfer =
    logistics.deliveryMode === 'platform'
      ? productPrice -
        coupon.discountToCustomer +
        coupon.confirmedPlatformCouponSubsidy -
        marketplaceFeesOnProductReais -
        logistics.logisticsOrCourierCostAllocated -
        logistics.storeAbsorbedDeliveryPromoAllocated
      : productPrice -
        coupon.discountToCustomer +
        coupon.confirmedPlatformCouponSubsidy +
        (logistics.customerPaidFreightPerOrder +
          logistics.confirmedPlatformFreightSubsidyPerOrder -
          logistics.logisticsOrCourierCostPerOrder -
          logistics.freightFeesOnCustomerFreightPerOrder) /
          logistics.itemsPerOrder -
        marketplaceFeesOnProductReais;

  const reconciliationDelta = Math.abs(netTransferToStore - expectedNetTransfer);

  const cfiBaseReais = Math.max(0, netTransferToStore);
  const cfiReais = roundKeetaCents(cfiBaseReais * (totalCfiCostPct / 100));
  const profitReais = roundKeetaCents(netTransferToStore - cfiReais - cmvReais);
  const profitPctOnPrice = productPrice > 0 ? (profitReais / productPrice) * 100 : 0;
  const profitPctOnNetTransfer =
    netTransferToStore > 0 ? (profitReais / netTransferToStore) * 100 : profitPctOnPrice;

  return {
    coupon,
    productAfterCustomerDiscount,
    customerItemAndFreightAllocated,
    feeBaseReais,
    commissionReais,
    onlinePaymentReais,
    anticipationReais,
    marketplaceFeesOnProductReais,
    netTransferToStore,
    reconciliationDelta,
    cfiReais,
    profitReais,
    profitPctOnPrice,
    profitPctOnNetTransfer,
  };
}

function parseFiniteNonNegativeOrUndefined(val: unknown): number | undefined {
  if (val === null || val === undefined || val === '') return undefined;
  const num =
    typeof val === 'string'
      ? parseFloat(val.replace(/[%R$\s]/g, '').replace(',', '.'))
      : Number(val);
  return Number.isFinite(num) && num >= 0 ? num : undefined;
}

export function sanitizeKeetaProductPricing(raw: any): ProductPricing['keeta'] | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const fee = parseFiniteNonNegativeOrUndefined(raw.fee);
  const platformDeliveryFee = parseFiniteNonNegativeOrUndefined(raw.platformDeliveryFee);
  const onlinePayment = parseFiniteNonNegativeOrUndefined(raw.onlinePayment);
  const anticipation = parseFiniteNonNegativeOrUndefined(raw.anticipation);
  const delivery = parseFiniteNonNegativeOrUndefined(raw.delivery);
  const coupon = parseFiniteNonNegativeOrUndefined(raw.coupon);
  const practicedPrice = parseFiniteNonNegativeOrUndefined(raw.practicedPrice);

  const cleaned: ProductPricing['keeta'] = {};
  if (fee !== undefined) cleaned.fee = roundKeetaRate(fee);
  if (platformDeliveryFee !== undefined) {
    cleaned.platformDeliveryFee = roundKeetaRate(platformDeliveryFee);
  }
  if (onlinePayment !== undefined) cleaned.onlinePayment = roundKeetaRate(onlinePayment);
  if (anticipation !== undefined) cleaned.anticipation = roundKeetaRate(anticipation);
  if (delivery !== undefined) cleaned.delivery = roundKeetaCents(delivery);
  if (coupon !== undefined) cleaned.coupon = roundKeetaCents(coupon);
  if (practicedPrice !== undefined && practicedPrice > 0) {
    cleaned.practicedPrice = roundKeetaCents(practicedPrice);
  }

  return Object.keys(cleaned).length > 0 ? cleaned : undefined;
}

export function sanitizeKeetaPlatformConfig(raw: any): PlatformConfig['keeta'] {
  const safe = raw && typeof raw === 'object' ? raw : {};
  const fee = parseFiniteNonNegativeOrUndefined(safe.fee);
  const platformDeliveryFee = parseFiniteNonNegativeOrUndefined(safe.platformDeliveryFee);
  const onlinePayment = parseFiniteNonNegativeOrUndefined(safe.onlinePayment);
  const anticipation = parseFiniteNonNegativeOrUndefined(safe.anticipation);
  const delivery = parseFiniteNonNegativeOrUndefined(safe.delivery);
  const defaultCustomerFreight = parseFiniteNonNegativeOrUndefined(safe.defaultCustomerFreight);
  const defaultDeliveryDiscount = parseFiniteNonNegativeOrUndefined(safe.defaultDeliveryDiscount);
  const defaultFreeDeliveryStoreCost = parseFiniteNonNegativeOrUndefined(
    safe.defaultFreeDeliveryStoreCost
  );
  const defaultDeliveryDiscountStoreSharePct = parseFiniteNonNegativeOrUndefined(
    safe.defaultDeliveryDiscountStoreSharePct
  );
  const defaultItemsPerOrder = parseFiniteNonNegativeOrUndefined(safe.defaultItemsPerOrder);

  const bands = cloneKeetaDistanceBands(safe.distanceBands);
  const defaultDistanceBandId =
    typeof safe.defaultDistanceBandId === 'string' &&
    bands.some((b) => b.id === safe.defaultDistanceBandId)
      ? safe.defaultDistanceBandId
      : bands[0]?.id;

  const validFreightModes: KeetaFreightMode[] = [
    'free_store',
    'charged_full',
    'partial_subsidy',
    'delivery_discount',
  ];
  const validFeeBaseModes: KeetaFeeBaseMode[] = [
    'after_store_promo',
    'after_customer_discount',
    'before_discount',
  ];

  return {
    fee: fee !== undefined ? roundKeetaRate(fee) : 9.9,
    platformDeliveryFee:
      platformDeliveryFee !== undefined ? roundKeetaRate(platformDeliveryFee) : undefined,
    onlinePayment: onlinePayment !== undefined ? roundKeetaRate(onlinePayment) : 3.2,
    anticipation: anticipation !== undefined ? roundKeetaRate(anticipation) : 0,
    delivery: delivery !== undefined ? roundKeetaCents(delivery) : 4.0,
    distanceBands: bands,
    defaultLogisticsSelection: safe.defaultLogisticsSelection === 'average' ? 'average' : 'band',
    defaultDistanceBandId,
    defaultFreightMode: validFreightModes.includes(safe.defaultFreightMode)
      ? safe.defaultFreightMode
      : 'free_store',
    defaultCustomerFreight:
      defaultCustomerFreight !== undefined ? roundKeetaCents(defaultCustomerFreight) : 0,
    defaultDeliveryDiscount:
      defaultDeliveryDiscount !== undefined ? roundKeetaCents(defaultDeliveryDiscount) : 0,
    defaultDeliveryDiscountConfirmedPlatformReimbursed: Boolean(
      safe.defaultDeliveryDiscountConfirmedPlatformReimbursed
    ),
    defaultDeliveryDiscountStoreSharePct:
      defaultDeliveryDiscountStoreSharePct !== undefined
        ? Math.min(100, Math.max(0, roundKeetaRate(defaultDeliveryDiscountStoreSharePct)))
        : 100,
    defaultFreeDeliveryStoreCost:
      defaultFreeDeliveryStoreCost !== undefined
        ? roundKeetaCents(defaultFreeDeliveryStoreCost)
        : 0,
    defaultItemsPerOrder:
      defaultItemsPerOrder !== undefined && defaultItemsPerOrder > 1
        ? roundKeetaCents(defaultItemsPerOrder)
        : null,
    feeBaseMode: validFeeBaseModes.includes(safe.feeBaseMode)
      ? safe.feeBaseMode
      : 'after_store_promo',
  };
}
