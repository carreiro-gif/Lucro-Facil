export interface IfoodHitsBracket {
  id: string;
  minPrice: number;
  maxPrice: number;
  discount: number;
  label: string;
}

/**
 * Tabela oficial progressiva de cupons do iFood Hits (por limite superior):
 * - Até R$ 24,99 -> R$ 5,00
 * - Até R$ 39,99 -> R$ 8,00
 * - Até R$ 59,99 -> R$ 10,00
 * - Até R$ 79,99 -> R$ 12,00
 * - Acima de R$ 79,99 -> R$ 12,00
 */
export const IFOOD_HITS_BRACKETS: readonly IfoodHitsBracket[] = [
  {
    id: 'faixa_1',
    minPrice: 0.01,
    maxPrice: 24.99,
    discount: 5.0,
    label: 'Até R$ 24,99',
  },
  {
    id: 'faixa_2',
    minPrice: 25.0,
    maxPrice: 39.99,
    discount: 8.0,
    label: 'R$ 25,00 a R$ 39,99',
  },
  {
    id: 'faixa_3',
    minPrice: 40.0,
    maxPrice: 59.99,
    discount: 10.0,
    label: 'R$ 40,00 a R$ 59,99',
  },
  {
    id: 'faixa_4',
    minPrice: 60.0,
    maxPrice: 79.99,
    discount: 12.0,
    label: 'R$ 60,00 a R$ 79,99',
  },
  {
    id: 'faixa_5',
    minPrice: 80.0,
    maxPrice: Number.POSITIVE_INFINITY,
    discount: 12.0,
    label: 'Acima de R$ 79,99',
  },
] as const;

export const IFOOD_HITS_FREIGHT_SUBSIDY_CAP = 6.99;
export const IFOOD_HITS_MIN_ELIGIBLE_PRICE = 15.0;
export const IFOOD_HITS_MAX_ELIGIBLE_PRICE = 60.0;

export type HitsProgramEligibilityStatus =
  | 'eligible'
  | 'below_min_program'
  | 'above_max_program'
  | 'zero';

export type HitsFreightMode =
  | 'customer_pays_excess'
  | 'store_absorbs_excess'
  | 'custom_fee';

export type HitsFreightSubsidyPolicy =
  | 'confirmed_credit'
  | 'consumer_benefit_no_store_credit'
  | 'unconfirmed_rule';

export type HitsProfitGoalMode =
  | 'preserve_store_reais'
  | 'same_store_pct'
  | 'custom_pct'
  | 'custom_reais'
  | 'manual_price';

export interface IfoodHitsDiscountInfo {
  registrationPrice: number;
  hasAutomaticBracket: boolean;
  automaticDiscount: number;
  bracket: IfoodHitsBracket | null;
  productAfterDiscount: number;
  eligibilityStatus: HitsProgramEligibilityStatus;
  eligibilityAlert: string | null;
  /** Mantido para compatibilidade com consumidores existentes */
  outOfRangeMessage: string | null;
}

export interface IfoodHitsFreightBreakdown {
  isPartnerDelivery: boolean;
  freightMode: HitsFreightMode;
  subsidyPolicy: HitsFreightSubsidyPolicy;
  itemsPerOrder: number;
  hasConfiguredItemsPerOrder: boolean;

  /** Valores por pedido */
  courierCostPerOrder: number;
  appDeliveryFeePerOrder: number;
  subsidyCap: number;
  /** Benefício promocional de frete exibido/concedido ao consumidor no app (até R$ 6,99) */
  consumerFreightBenefitPerOrder: number;
  /** Crédito financeiro efetivamente repassado à loja (somente quando confirmado contratualmente) */
  confirmedFreightCreditPerOrder: number;
  /** Alias financeiro de confirmedFreightCreditPerOrder (nunca inclui benefício não repassado) */
  freightSubsidyPerOrder: number;
  freightExcessPerOrder: number;
  customerFreightPaidPerOrder: number;
  storeAbsorbedFreightPerOrder: number;
  freightSurplusPerOrder: number;
  freightNetBalancePerOrder: number;

  /** Valores alocados por unidade (com rateio por média de produtos por pedido) */
  courierCost: number;
  consumerFreightBenefit: number;
  confirmedFreightCredit: number;
  freightSubsidy: number;
  freightExcess: number;
  customerFreightPaid: number;
  storeAbsorbedFreight: number;
  freightSurplus: number;
  freightNetBalance: number;

  excessResponsibilityLabel: string;
}

export interface HitsCommercialComparison {
  storeReferencePrice: number;
  registrationPrice: number;
  customerProductPaid: number;
  isBelowStorePrice: boolean;
  differenceVsStoreReais: number;
  recommendedFloorRegistrationPrice: number | null;
  alertMessage: string | null;
}

export interface HitsDeliveryConsultantAdvice {
  status: 'adequada' | 'atencao' | 'prejuizo_frete';
  headline: string;
  summary: string;
  recommendedFreightMode: HitsFreightMode | null;
  recommendedAppDeliveryFee: number | null;
  profitGainIfRecommendedReais: number;
  tips: string[];
}

export interface HitsScenarioComparisonItem {
  id:
    | 'recommended_store_profit'
    | 'recovery_margin'
    | 'same_store_pct'
    | 'reduced_margin'
    | 'custom_goal'
    | 'current_manual'
    | 'recommended_delivery';
  label: string;
  subtitle: string;
  isRecommended: boolean;
  isActive: boolean;
  feasible: boolean;
  registrationPrice: number | null;
  automaticDiscount: number;
  customerProductPrice: number | null;
  customerFreight: number;
  profitReais: number | null;
  profitPct: number | null;
  storeFreightAbsorbed: number;
  freightSurplus: number;
  applyMode?: HitsProfitGoalMode;
  applyTargetValue?: number;
  applyFreightMode?: HitsFreightMode;
  note: string;
}

export interface IfoodHitsDetails {
  registrationPrice: number;
  automaticDiscount: number;
  hasAutomaticBracket: boolean;
  bracketLabel: string | null;
  eligibilityStatus: HitsProgramEligibilityStatus;
  eligibilityAlert: string | null;
  outOfRangeMessage: string | null;
  productAfterDiscount: number;
  feeBaseReais: number;

  /** Referência real da loja utilizada no cálculo e comparação */
  storeReferencePrice: number;
  storeReferenceProfitReais: number;
  storeReferenceProfitPct: number;
  storeReferenceSource: 'practiced' | 'suggested';
  storeReferenceStatus: 'profit' | 'breakeven' | 'loss';
  storeLossAlert: string | null;
  breakEvenRegistrationPrice: number | null;
  recoveryRegistrationPrice: number | null;

  /** Completude das taxas contratuais e parâmetros operacionais */
  isEstimateOnly: boolean;
  missingContractualData: string[];

  /** Detalhes de entrega e frete */
  freightMode: HitsFreightMode;
  freightSubsidyPolicy: HitsFreightSubsidyPolicy;
  itemsPerOrder: number;
  hasConfiguredItemsPerOrder: boolean;
  courierCostPerOrder: number;
  appDeliveryFeePerOrder: number;
  freightSubsidyCap: number;
  consumerFreightBenefitPerOrder: number;
  confirmedFreightCreditPerOrder: number;
  freightSubsidyPerOrder: number;
  freightExcessPerOrder: number;
  customerFreightPaidPerOrder: number;
  storeAbsorbedFreightPerOrder: number;
  freightSurplusPerOrder: number;

  /** Valores alocados ao item simulado */
  consumerFreightBenefitReais: number;
  confirmedFreightCreditReais: number;
  freightSubsidyReais: number;
  freightExcessReais: number;
  customerFreightAllocatedReais: number;
  storeAbsorbedFreightReais: number;
  freightSurplusReais: number;
  freightNetBalanceReais: number;
  excessResponsibilityLabel: string;

  /** Repasses, CFI e lucro separado do produto */
  productNetTransferReais: number;
  platformNetTransferReais: number;
  cfiBaseReais: number;
  cfiPctOnRegistrationPrice: number;
  productOnlyProfitReais: number;
  productOnlyProfitPctOnPrice: number;

  /** Metas e consultoria */
  profitGoalMode: HitsProfitGoalMode;
  recommendedRegistrationPrice: number | null;
  hasViableSolution: boolean;
  infeasibleSolutionMessage: string | null;
  commercialComparison: HitsCommercialComparison;
  deliveryConsultant: HitsDeliveryConsultantAdvice;
  scenarios: HitsScenarioComparisonItem[];

  summaryDescription: string;
}

export function roundToCents(value: number): number {
  return Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;
}

/**
 * Identifica a faixa automática de cupom do iFood Hits pelo preço de cadastro,
 * separando a regra da tabela de cupons da elegibilidade oficial do programa.
 */
export function getIfoodHitsDiscountInfo(registrationPrice: number): IfoodHitsDiscountInfo {
  const safePrice = Math.max(0, Number.isFinite(registrationPrice) ? registrationPrice : 0);
  const roundedPrice = roundToCents(safePrice);

  if (roundedPrice <= 0) {
    return {
      registrationPrice: 0,
      hasAutomaticBracket: false,
      automaticDiscount: 0,
      bracket: null,
      productAfterDiscount: 0,
      eligibilityStatus: 'zero',
      eligibilityAlert: 'Informe um preço de cadastro ou uma meta de lucro para calcular o iFood Hits.',
      outOfRangeMessage: null,
    };
  }

  const matched =
    IFOOD_HITS_BRACKETS.find(
      (b) => roundedPrice >= b.minPrice && roundedPrice <= b.maxPrice
    ) || IFOOD_HITS_BRACKETS[IFOOD_HITS_BRACKETS.length - 1];

  const effectiveDiscount = Math.min(safePrice, matched.discount);
  const productAfterDiscount = Math.max(0, safePrice - effectiveDiscount);

  let eligibilityStatus: HitsProgramEligibilityStatus = 'eligible';
  let eligibilityAlert: string | null = null;

  if (roundedPrice < IFOOD_HITS_MIN_ELIGIBLE_PRICE) {
    eligibilityStatus = 'below_min_program';
    eligibilityAlert =
      'Atenção de elegibilidade: o preço calculado está abaixo de R$ 15,00 (fora da faixa oficial documentada de R$ 15,00 a R$ 60,00 do iFood Hits). O cupom de R$ 5,00 da tabela foi aplicado apenas para simulação, sem garantia de elegibilidade no programa.';
  } else if (roundedPrice > IFOOD_HITS_MAX_ELIGIBLE_PRICE) {
    eligibilityStatus = 'above_max_program';
    eligibilityAlert =
      `Atenção de elegibilidade: o preço calculado (${formatBrl(roundedPrice)}) supera R$ 60,00 — este produto está fora da faixa oficial documentada de elegibilidade (R$ 15,00 a R$ 60,00) do iFood Hits e depende de validação no portal do iFood. O cupom máximo da tabela (${formatBrl(effectiveDiscount)}) foi mantido apenas para simulação.`;
  }

  return {
    registrationPrice: safePrice,
    hasAutomaticBracket: true,
    automaticDiscount: effectiveDiscount,
    bracket: matched,
    productAfterDiscount,
    eligibilityStatus,
    eligibilityAlert,
    outOfRangeMessage: eligibilityAlert,
  };
}

/**
 * Calcula separadamente custo real da entrega, taxa cobrada no app, benefício concedido ao consumidor (até R$ 6,99),
 * crédito efetivamente repassado à loja (conforme política contratual), excedente, parcela paga pelo cliente,
 * parcela absorvida pela loja, saldo positivo e rateio por item.
 */
export function calculateIfoodHitsFreightBreakdown(params: {
  deliveryCostPaid: number;
  isPartnerDelivery?: boolean;
  freightMode?: HitsFreightMode;
  customDeliveryFee?: number;
  itemsPerOrder?: number | null;
  subsidyPolicy?: HitsFreightSubsidyPolicy;
}): IfoodHitsFreightBreakdown {
  const {
    deliveryCostPaid,
    isPartnerDelivery = false,
    freightMode = 'customer_pays_excess',
    customDeliveryFee,
    itemsPerOrder: rawItemsPerOrder = null,
    subsidyPolicy = 'unconfirmed_rule',
  } = params;

  const hasConfiguredItemsPerOrder =
    rawItemsPerOrder !== null && Number.isFinite(rawItemsPerOrder) && rawItemsPerOrder > 0;
  const itemsPerOrder = hasConfiguredItemsPerOrder
    ? Math.max(1, Number(rawItemsPerOrder))
    : 1;

  if (isPartnerDelivery) {
    const partnerLogisticsCost = Math.max(
      0,
      Number.isFinite(deliveryCostPaid) ? deliveryCostPaid : 0
    );
    const allocatedCourier = partnerLogisticsCost / itemsPerOrder;
    return {
      isPartnerDelivery: true,
      freightMode,
      subsidyPolicy,
      itemsPerOrder,
      hasConfiguredItemsPerOrder,
      courierCostPerOrder: partnerLogisticsCost,
      appDeliveryFeePerOrder: 0,
      subsidyCap: IFOOD_HITS_FREIGHT_SUBSIDY_CAP,
      consumerFreightBenefitPerOrder: 0,
      confirmedFreightCreditPerOrder: 0,
      freightSubsidyPerOrder: 0,
      freightExcessPerOrder: 0,
      customerFreightPaidPerOrder: 0,
      storeAbsorbedFreightPerOrder: partnerLogisticsCost,
      freightSurplusPerOrder: 0,
      freightNetBalancePerOrder: -partnerLogisticsCost,
      courierCost: allocatedCourier,
      consumerFreightBenefit: 0,
      confirmedFreightCredit: 0,
      freightSubsidy: 0,
      freightExcess: 0,
      customerFreightPaid: 0,
      storeAbsorbedFreight: allocatedCourier,
      freightSurplus: 0,
      freightNetBalance: -allocatedCourier,
      excessResponsibilityLabel:
        partnerLogisticsCost > 0
          ? 'Entrega parceira iFood + taxa logística contratual adicional'
          : 'Entrega parceira iFood (logística operada via comissão contratual)',
    };
  }

  const courierCostPerOrder = Math.max(
    0,
    Number.isFinite(deliveryCostPaid) ? deliveryCostPaid : 0
  );

  let appDeliveryFeePerOrder = courierCostPerOrder;
  if (freightMode === 'store_absorbs_excess') {
    appDeliveryFeePerOrder = Math.min(courierCostPerOrder, IFOOD_HITS_FREIGHT_SUBSIDY_CAP);
  } else if (freightMode === 'custom_fee') {
    appDeliveryFeePerOrder = Math.max(
      0,
      Number.isFinite(customDeliveryFee) ? Number(customDeliveryFee) : courierCostPerOrder
    );
  }

  // Benefício exibido ao consumidor no app (teto R$ 6,99) — NÃO equivale automaticamente a caixa para a loja
  const consumerFreightBenefitPerOrder = roundToCents(
    Math.min(appDeliveryFeePerOrder, IFOOD_HITS_FREIGHT_SUBSIDY_CAP)
  );
  // Crédito financeiro efetivo só entra no repasse/lucro quando confirmado contratualmente
  const confirmedFreightCreditPerOrder =
    subsidyPolicy === 'confirmed_credit' ? consumerFreightBenefitPerOrder : 0;
  const freightSubsidyPerOrder = confirmedFreightCreditPerOrder;

  const customerFreightPaidPerOrder = roundToCents(
    Math.max(0, appDeliveryFeePerOrder - IFOOD_HITS_FREIGHT_SUBSIDY_CAP)
  );
  const freightExcessPerOrder = roundToCents(
    Math.max(0, courierCostPerOrder - IFOOD_HITS_FREIGHT_SUBSIDY_CAP)
  );

  const freightCollectedPerOrder = confirmedFreightCreditPerOrder + customerFreightPaidPerOrder;
  const freightNetBalancePerOrder = roundToCents(
    freightCollectedPerOrder - courierCostPerOrder
  );
  const storeAbsorbedFreightPerOrder = roundToCents(Math.max(0, -freightNetBalancePerOrder));
  const freightSurplusPerOrder = roundToCents(Math.max(0, freightNetBalancePerOrder));

  let excessResponsibilityLabel = 'Sem custo de entrega informado';
  if (freightSurplusPerOrder > 0) {
    excessResponsibilityLabel = 'Cliente paga acima do custo (saldo positivo de frete)';
  } else if (subsidyPolicy === 'unconfirmed_rule' && (courierCostPerOrder > 0 || appDeliveryFeePerOrder > 0)) {
    excessResponsibilityLabel =
      'Regra de subsídio não informada (estimativa conservadora sem crédito garantido à loja)';
  } else if (
    subsidyPolicy === 'consumer_benefit_no_store_credit' &&
    (courierCostPerOrder > 0 || appDeliveryFeePerOrder > 0)
  ) {
    if (customerFreightPaidPerOrder > 0 && storeAbsorbedFreightPerOrder > 0) {
      excessResponsibilityLabel =
        'Benefício ao consumidor sem crédito à loja (cliente paga excedente; loja arca até R$ 6,99)';
    } else if (storeAbsorbedFreightPerOrder > 0) {
      excessResponsibilityLabel =
        'Benefício ao consumidor sem crédito à loja (loja arca com a entrega)';
    } else if (customerFreightPaidPerOrder > 0) {
      excessResponsibilityLabel = 'Coberto pelo frete pago pelo cliente';
    }
  } else if (storeAbsorbedFreightPerOrder > 0 && customerFreightPaidPerOrder > 0) {
    excessResponsibilityLabel = 'Dividido entre cliente e loja';
  } else if (storeAbsorbedFreightPerOrder > 0) {
    excessResponsibilityLabel = 'Loja absorve o excedente';
  } else if (customerFreightPaidPerOrder > 0) {
    excessResponsibilityLabel = 'Cliente paga o excedente';
  } else if (courierCostPerOrder > 0) {
    excessResponsibilityLabel = '100% coberto por crédito de subsídio confirmado (sem excedente)';
  }

  return {
    isPartnerDelivery: false,
    freightMode,
    subsidyPolicy,
    itemsPerOrder,
    hasConfiguredItemsPerOrder,
    courierCostPerOrder,
    appDeliveryFeePerOrder,
    subsidyCap: IFOOD_HITS_FREIGHT_SUBSIDY_CAP,
    consumerFreightBenefitPerOrder,
    confirmedFreightCreditPerOrder,
    freightSubsidyPerOrder,
    freightExcessPerOrder,
    customerFreightPaidPerOrder,
    storeAbsorbedFreightPerOrder,
    freightSurplusPerOrder,
    freightNetBalancePerOrder,
    courierCost: courierCostPerOrder / itemsPerOrder,
    consumerFreightBenefit: consumerFreightBenefitPerOrder / itemsPerOrder,
    confirmedFreightCredit: confirmedFreightCreditPerOrder / itemsPerOrder,
    freightSubsidy: freightSubsidyPerOrder / itemsPerOrder,
    freightExcess: freightExcessPerOrder / itemsPerOrder,
    customerFreightPaid: customerFreightPaidPerOrder / itemsPerOrder,
    storeAbsorbedFreight: storeAbsorbedFreightPerOrder / itemsPerOrder,
    freightSurplus: freightSurplusPerOrder / itemsPerOrder,
    freightNetBalance: freightNetBalancePerOrder / itemsPerOrder,
    excessResponsibilityLabel,
  };
}

/**
 * Resolve o menor preço de cadastro que, após aplicar o cupom automático correspondente à faixa,
 * entrega pelo menos `minAfterDiscountPrice`, validando matematicamente se o preço pertence à faixa.
 */
export function solveIfoodHitsRegistrationPriceForAfterDiscount(
  minAfterDiscountPrice: number
): number | null {
  if (!Number.isFinite(minAfterDiscountPrice) || minAfterDiscountPrice < 0) return null;

  const candidates: number[] = [];

  for (const bracket of IFOOD_HITS_BRACKETS) {
    const floorForDiscount = Math.max(bracket.minPrice, minAfterDiscountPrice + bracket.discount);
    const rounded = roundToCents(floorForDiscount);

    if (rounded >= bracket.minPrice && rounded <= bracket.maxPrice) {
      const check = getIfoodHitsDiscountInfo(rounded);
      if (
        check.bracket?.id === bracket.id &&
        check.productAfterDiscount + 0.01 >= minAfterDiscountPrice
      ) {
        candidates.push(rounded);
      }
    }
  }

  if (candidates.length === 0) return null;
  return Math.min(...candidates);
}

/**
 * Resolve o preço de cadastro no iFood Hits necessário para atingir determinado repasse líquido do produto,
 * considerando comissão, pagamento online e antecipação incidentes após o cupom.
 */
export function solveIfoodHitsPriceForRequiredStoreTransfer(
  requiredProductNetTransfer: number,
  totalMarketplaceFeesPct: number
): number | null {
  const kApp = 1 - totalMarketplaceFeesPct / 100;
  if (kApp <= 0) return null;
  const requiredAfterDiscount = Math.max(0, requiredProductNetTransfer) / kApp;
  return solveIfoodHitsRegistrationPriceForAfterDiscount(requiredAfterDiscount);
}

/**
 * Resolve o preço de cadastro no iFood Hits para atingir um lucro líquido desejado em reais (R$).
 * Considera eventual custo logístico líquido absorvido pela loja (`storeFreightDrainReais`).
 * Nunca utiliza eventual saldo positivo de frete para reduzir artificialmente o preço do produto.
 */
export function solveIfoodHitsPriceForTargetProfitReais(params: {
  cmvReais: number;
  totalCfiCostPct: number;
  totalMarketplaceFeesPct: number;
  targetProfitReais: number;
  storeFreightDrainReais?: number;
}): number | null {
  const {
    cmvReais,
    totalCfiCostPct,
    totalMarketplaceFeesPct,
    targetProfitReais,
    storeFreightDrainReais = 0,
  } = params;
  const kCfi = 1 - totalCfiCostPct / 100;
  const kApp = 1 - totalMarketplaceFeesPct / 100;
  if (kCfi <= 0 || kApp <= 0) return null;

  const requiredNetTransfer = (cmvReais + targetProfitReais) / kCfi;
  const requiredProductNetTransfer = requiredNetTransfer + Math.max(0, storeFreightDrainReais);
  if (requiredProductNetTransfer < 0) return null;

  const requiredAfterDiscount = requiredProductNetTransfer / kApp;
  return solveIfoodHitsRegistrationPriceForAfterDiscount(requiredAfterDiscount);
}

/**
 * Resolve o preço de cadastro no iFood Hits para atingir um lucro líquido desejado em percentual (%)
 * sobre o preço de cadastro no cardápio do iFood, validando consistência de faixa com tolerância <= R$ 0,01.
 */
export function solveIfoodHitsPriceForTargetProfitPercent(params: {
  cmvReais: number;
  totalCfiCostPct: number;
  totalMarketplaceFeesPct: number;
  targetProfitPct: number;
  storeFreightDrainReais?: number;
}): number | null {
  const {
    cmvReais,
    totalCfiCostPct,
    totalMarketplaceFeesPct,
    targetProfitPct,
    storeFreightDrainReais = 0,
  } = params;

  const kCfi = 1 - totalCfiCostPct / 100;
  const kApp = 1 - totalMarketplaceFeesPct / 100;
  const m = targetProfitPct / 100;
  const denominator = kApp * kCfi - m;
  if (denominator <= 0) return null;

  const drain = Math.max(0, storeFreightDrainReais);
  const candidates: number[] = [];

  for (const bracket of IFOOD_HITS_BRACKETS) {
    const rawCandidate =
      (cmvReais + (bracket.discount * kApp + drain) * kCfi) / denominator;
    const rounded = roundToCents(rawCandidate);

    if (rounded >= bracket.minPrice && rounded <= bracket.maxPrice) {
      const check = getIfoodHitsDiscountInfo(rounded);
      if (check.bracket?.id === bracket.id) {
        const netProd = check.productAfterDiscount * kApp;
        const netStore = netProd - drain;
        const cfi = Math.max(0, netStore) * (totalCfiCostPct / 100);
        const profit = netStore - cfi - cmvReais;
        const expectedProfit = rounded * m;
        if (Math.abs(profit - expectedProfit) <= 0.02 || rounded === bracket.minPrice) {
          candidates.push(rounded);
        }
      }
    }
  }

  if (candidates.length === 0) return null;
  return Math.min(...candidates);
}

export function compareHitsVsStorePrice(params: {
  storeReferencePrice: number;
  registrationPrice: number;
  customerProductPaid: number;
}): HitsCommercialComparison {
  const { storeReferencePrice, registrationPrice, customerProductPaid } = params;
  const diff = customerProductPaid - storeReferencePrice;
  const isBelowStorePrice = storeReferencePrice > 0 && customerProductPaid + 0.005 < storeReferencePrice;
  const recommendedFloorRegistrationPrice =
    storeReferencePrice > 0
      ? solveIfoodHitsRegistrationPriceForAfterDiscount(storeReferencePrice)
      : null;

  let alertMessage: string | null = null;
  if (isBelowStorePrice) {
    const absDiff = Math.abs(diff);
    alertMessage =
      recommendedFloorRegistrationPrice !== null
        ? `Alerta comercial: no iFood Hits o cliente pagará ${formatBrl(customerProductPaid)} pelo produto, ou seja, ${formatBrl(absDiff)} abaixo do preço na loja (${formatBrl(storeReferencePrice)}). Se não for uma ação intencional, recomendamos cadastrar a partir de ${formatBrl(recommendedFloorRegistrationPrice)}.`
        : `Alerta comercial: no iFood Hits o cliente pagará ${formatBrl(customerProductPaid)}, valor ${formatBrl(absDiff)} menor do que na loja física (${formatBrl(storeReferencePrice)}).`;
  }

  return {
    storeReferencePrice,
    registrationPrice,
    customerProductPaid,
    isBelowStorePrice,
    differenceVsStoreReais: diff,
    recommendedFloorRegistrationPrice,
    alertMessage,
  };
}

export function buildDeliveryConsultantAdvice(params: {
  freight: IfoodHitsFreightBreakdown;
  profitReais: number;
  targetStoreProfitReais: number;
  commissionPct: number;
  ownCommissionPct: number;
  recommendedPriceCurrentDelivery: number | null;
  recommendedPriceOptimalDelivery: number | null;
}): HitsDeliveryConsultantAdvice {
  const {
    freight,
    profitReais,
    targetStoreProfitReais,
    commissionPct,
    ownCommissionPct,
    recommendedPriceCurrentDelivery,
    recommendedPriceOptimalDelivery,
  } = params;

  const tips: string[] = [];

  if (freight.isPartnerDelivery) {
    const extraCommissionPct = Math.max(0, commissionPct - ownCommissionPct);
    let summary = `Na Entrega Parceira/Full, a comissão contratual configurada é de ${commissionPct.toFixed(1).replace('.', ',')}%`;
    if (extraCommissionPct > 0) {
      summary += ` (+${extraCommissionPct.toFixed(1).replace('.', ',')} p.p. em relação à entrega própria de ${ownCommissionPct.toFixed(1).replace('.', ',')}%)`;
    }
    summary += '.';

    if (freight.courierCostPerOrder > 0) {
      summary += ` Além disso, há taxa logística adicional informada de ${formatBrl(freight.courierCostPerOrder)}/pedido.`;
      tips.push(
        `Atenção: além da comissão de ${commissionPct.toFixed(1).replace('.', ',')}%, existe custo logístico adicional de ${formatBrl(freight.courierCostPerOrder)} por pedido (${formatBrl(freight.storeAbsorbedFreight)}/item no rateio atual).`
      );
    } else {
      tips.push(
        `A entrega Full não tem custo zero: a comissão contratual de ${commissionPct.toFixed(1).replace('.', ',')}% substitui a logística própria e reduz o repasse líquido por pedido.`
      );
    }

    tips.push(
      `No programa iFood Hits, o frete grátis exibido ao cliente considera a regra de subsídio de até ${formatBrl(IFOOD_HITS_FREIGHT_SUBSIDY_CAP)}. Confira no portal do iFood se há cobrança extra para sua distância.`
    );

    if (
      recommendedPriceCurrentDelivery !== null &&
      recommendedPriceOptimalDelivery !== null &&
      recommendedPriceCurrentDelivery > recommendedPriceOptimalDelivery + 0.05
    ) {
      tips.push(
        `Para manter o mesmo lucro nesta modalidade, o preço de cadastro precisa subir para ${formatBrl(recommendedPriceCurrentDelivery)}.`
      );
    }

    return {
      status: profitReais < 0 ? 'prejuizo_frete' : 'adequada',
      headline:
        freight.courierCostPerOrder > 0
          ? 'Entrega Parceira com custo adicional informado'
          : 'Entrega Parceira / Full configurada',
      summary,
      recommendedFreightMode: null,
      recommendedAppDeliveryFee: null,
      profitGainIfRecommendedReais: 0,
      tips,
    };
  }

  // Entrega própria
  const courier = freight.courierCostPerOrder;
  const hasProration = freight.hasConfiguredItemsPerOrder && freight.itemsPerOrder > 1;
  const policy = freight.subsidyPolicy;

  if (courier === 0 && freight.appDeliveryFeePerOrder === 0) {
    tips.push(
      'Custo do entregador zerado na simulação. Se você paga diária ou taxa por entrega ao motoboy, informe o custo real por pedido para não superestimar o lucro.'
    );
    return {
      status: 'adequada',
      headline: 'Nenhum custo de entrega informado na simulação',
      summary: 'Nenhum custo logístico informado para esta entrega.',
      recommendedFreightMode: null,
      recommendedAppDeliveryFee: null,
      profitGainIfRecommendedReais: 0,
      tips,
    };
  }

  // Caso 1: Regra contratual ainda não informada -> estimativa conservadora, nunca afirmar cobertura integral nem sugerir garantia de recuperação
  if (policy === 'unconfirmed_rule') {
    tips.push(
      `O cliente recebe benefício promocional de frete de ${formatBrl(freight.consumerFreightBenefitPerOrder)} no app (teto de ${formatBrl(IFOOD_HITS_FREIGHT_SUBSIDY_CAP)}).`
    );
    tips.push(
      `Premissa conservadora ativa: como a regra de crédito para a loja ainda não foi confirmada, o cálculo considera R$ 0,00 de crédito repassado à loja, resultando em absorção estimada de ${formatBrl(freight.storeAbsorbedFreightPerOrder)}/pedido (${formatBrl(freight.storeAbsorbedFreight)}/item${hasProration ? ` no rateio de ${freight.itemsPerOrder} itens` : ''}).`
    );
    tips.push(
      'Confirme abaixo se no seu contrato o subsídio de frete até R$ 6,99 é creditado à loja ou apenas concedido como benefício ao consumidor.'
    );

    if (!freight.hasConfiguredItemsPerOrder && freight.storeAbsorbedFreightPerOrder > 0) {
      const simulated2Items = roundToCents(freight.storeAbsorbedFreightPerOrder / 2);
      tips.push(
        `Com média real de 2 produtos/pedido, esse impacto estimado cai para ${formatBrl(simulated2Items)}/item.`
      );
    }

    return {
      status: profitReais < 0 ? 'prejuizo_frete' : 'atencao',
      headline: 'Estimativa preliminar: regra de subsídio do frete não confirmada',
      summary: `Custo real de entrega de ${formatBrl(courier)}/pedido com benefício de ${formatBrl(freight.consumerFreightBenefitPerOrder)} ao consumidor e ${formatBrl(freight.customerFreightPaidPerOrder)} pago pelo cliente. Sem confirmação de crédito contratual, o frete não é tratado como coberto e a simulação é apenas estimativa.`,
      recommendedFreightMode: null,
      recommendedAppDeliveryFee: null,
      profitGainIfRecommendedReais: 0,
      tips,
    };
  }

  // Caso 2: Benefício concedido ao consumidor sem crédito confirmado para a loja
  if (policy === 'consumer_benefit_no_store_credit') {
    tips.push(
      `O app exibe benefício de ${formatBrl(freight.consumerFreightBenefitPerOrder)} ao consumidor, mas o crédito repassado à loja é R$ 0,00 (benefício não reembolsado à loja).`
    );

    if (freight.freightSurplusPerOrder > 0) {
      tips.push(
        `O excedente cobrado do cliente (${formatBrl(freight.customerFreightPaidPerOrder)}) supera o custo real do entregador (${formatBrl(courier)}), gerando saldo positivo de frete de ${formatBrl(freight.freightSurplusPerOrder)}/pedido (${formatBrl(freight.freightSurplus)}/item) — mantido separado do lucro do produto.`
      );
      return {
        status: 'atencao',
        headline: `Saldo positivo de frete de ${formatBrl(freight.freightSurplusPerOrder)}/pedido`,
        summary: `Mesmo sem crédito de subsídio para a loja, o valor pago pelo cliente (${formatBrl(freight.customerFreightPaidPerOrder)}) cobre o entregador (${formatBrl(courier)}). O saldo fica separado do lucro do produto.`,
        recommendedFreightMode: null,
        recommendedAppDeliveryFee: null,
        profitGainIfRecommendedReais: 0,
        tips,
      };
    }

    if (freight.storeAbsorbedFreightPerOrder > 0) {
      const targetAppFee = roundToCents(courier);
      const candidateCustomerExcess = calculateIfoodHitsFreightBreakdown({
        deliveryCostPaid: courier,
        isPartnerDelivery: false,
        freightMode: 'customer_pays_excess',
        itemsPerOrder: freight.itemsPerOrder,
        subsidyPolicy: 'consumer_benefit_no_store_credit',
      });
      const orderSavings = roundToCents(
        freight.storeAbsorbedFreightPerOrder - candidateCustomerExcess.storeAbsorbedFreightPerOrder
      );
      const itemSavings = Math.max(
        0,
        freight.storeAbsorbedFreight - candidateCustomerExcess.storeAbsorbedFreight
      );

      tips.push(
        `A loja paga ${formatBrl(courier)} ao entregador, o cliente paga ${formatBrl(freight.customerFreightPaidPerOrder)} de excedente e a loja absorve ${formatBrl(freight.storeAbsorbedFreightPerOrder)}/pedido (${formatBrl(freight.storeAbsorbedFreight)}/item${hasProration ? ` no rateio de ${freight.itemsPerOrder} itens` : ''}).`
      );

      if (orderSavings > 0.005) {
        tips.push(
          `Ao configurar a taxa de entrega no app em ${formatBrl(targetAppFee)}, o cliente passa a pagar ${formatBrl(candidateCustomerExcess.customerFreightPaidPerOrder)} de excedente acima de ${formatBrl(IFOOD_HITS_FREIGHT_SUBSIDY_CAP)}, reduzindo a absorção da loja de ${formatBrl(freight.storeAbsorbedFreightPerOrder)} para ${formatBrl(candidateCustomerExcess.storeAbsorbedFreightPerOrder)}/pedido (economia parcial de ${formatBrl(orderSavings)}/pedido; não cobre 100% porque não há crédito à loja).`
        );

        return {
          status:
            profitReais < 0 || profitReais + 0.05 < targetStoreProfitReais
              ? 'prejuizo_frete'
              : 'atencao',
          headline: `Loja absorve ${formatBrl(freight.storeAbsorbedFreightPerOrder)}/pedido (sem crédito p/ loja)`,
          summary: `Sem crédito contratual para a loja, o benefício de ${formatBrl(freight.consumerFreightBenefitPerOrder)} ao cliente sai do caixa da operação. Cobrando ${formatBrl(targetAppFee)} no app, a loja reduz a absorção em ${formatBrl(orderSavings)}/pedido (permanecendo ${formatBrl(candidateCustomerExcess.storeAbsorbedFreightPerOrder)}/pedido).`,
          recommendedFreightMode: 'customer_pays_excess',
          recommendedAppDeliveryFee: targetAppFee,
          profitGainIfRecommendedReais: itemSavings,
          tips,
        };
      }

      if (!freight.hasConfiguredItemsPerOrder) {
        const simulated2Items = roundToCents(freight.storeAbsorbedFreightPerOrder / 2);
        tips.push(
          `Esse custo absorvido já foi incorporado no preço recomendado acima para proteger seu lucro. Se a média real for de 2 produtos/pedido, o rateio cai para ${formatBrl(simulated2Items)}/item.`
        );
      }

      return {
        status:
          profitReais < 0 || profitReais + 0.05 < targetStoreProfitReais
            ? 'prejuizo_frete'
            : 'atencao',
        headline:
          profitReais < 0
            ? 'Prejuízo: entrega sem crédito à loja consumiu a margem'
            : 'Benefício de frete ao consumidor sem crédito confirmado para a loja',
        summary: `Entrega de ${formatBrl(courier)}/pedido com benefício de ${formatBrl(freight.consumerFreightBenefitPerOrder)} ao cliente e R$ 0,00 de crédito à loja: a loja absorve ${formatBrl(freight.storeAbsorbedFreightPerOrder)}/pedido (${formatBrl(freight.storeAbsorbedFreight)}/item).`,
        recommendedFreightMode: null,
        recommendedAppDeliveryFee: null,
        profitGainIfRecommendedReais: 0,
        tips,
      };
    }

    return {
      status: 'adequada',
      headline: 'Entrega coberta pelo excedente pago pelo cliente',
      summary: `Cliente paga ${formatBrl(freight.customerFreightPaidPerOrder)} de frete, cobrindo o custo de ${formatBrl(courier)}/pedido sem necessidade de crédito à loja.`,
      recommendedFreightMode: null,
      recommendedAppDeliveryFee: null,
      profitGainIfRecommendedReais: 0,
      tips,
    };
  }

  // Caso 3: Crédito de subsídio confirmado e repassado à loja
  if (courier > IFOOD_HITS_FREIGHT_SUBSIDY_CAP) {
    tips.push(
      `A entrega custa ${formatBrl(courier)}. O crédito confirmado do Hits cobre até ${formatBrl(IFOOD_HITS_FREIGHT_SUBSIDY_CAP)}, gerando um excedente de ${formatBrl(freight.freightExcessPerOrder)} por pedido.`
    );
  } else if (courier > 0) {
    tips.push(
      `Sua entrega custa ${formatBrl(courier)} e fica integralmente dentro do teto de crédito confirmado de ${formatBrl(IFOOD_HITS_FREIGHT_SUBSIDY_CAP)}.`
    );
  }

  if (freight.storeAbsorbedFreightPerOrder > 0) {
    const targetAppFee = roundToCents(courier);
    tips.push(
      `Sua loja está absorvendo ${formatBrl(freight.storeAbsorbedFreightPerOrder)} por pedido de entrega (${formatBrl(freight.storeAbsorbedFreight)} por produto${hasProration ? ` no rateio de ${freight.itemsPerOrder} itens` : ''}).`
    );

    if (targetAppFee > IFOOD_HITS_FREIGHT_SUBSIDY_CAP) {
      const expectedCustomerExcess = roundToCents(targetAppFee - IFOOD_HITS_FREIGHT_SUBSIDY_CAP);
      tips.push(
        `Configure a taxa total de entrega no aplicativo em ${formatBrl(targetAppFee)} (custo real do entregador). Assim, o crédito confirmado de subsídio cobre ${formatBrl(IFOOD_HITS_FREIGHT_SUBSIDY_CAP)}, o cliente paga ${formatBrl(expectedCustomerExcess)} de excedente e a loja recupera ${formatBrl(freight.storeAbsorbedFreightPerOrder)} por pedido.`
      );
    } else {
      tips.push(
        `A taxa total configurada no app (${formatBrl(freight.appDeliveryFeePerOrder)}) está abaixo do custo real (${formatBrl(targetAppFee)}). Ajustando a taxa total de entrega no app para ${formatBrl(targetAppFee)}, o crédito confirmado cobre 100% (${formatBrl(targetAppFee)}), o cliente paga R$ 0,00 de frete e a loja recupera ${formatBrl(freight.storeAbsorbedFreightPerOrder)} por pedido.`
      );
    }

    if (!freight.hasConfiguredItemsPerOrder && freight.storeAbsorbedFreightPerOrder > 0) {
      const simulated2Items = roundToCents(freight.storeAbsorbedFreightPerOrder / 2);
      tips.push(
        `Se a média real da sua loja for de 2 produtos por pedido, o impacto logístico cai para ${formatBrl(simulated2Items)} por item. Selecione o rateio apenas se essa média for real na sua operação.`
      );
    }

    const status =
      profitReais < 0 || profitReais + 0.05 < targetStoreProfitReais
        ? 'prejuizo_frete'
        : 'atencao';

    return {
      status,
      headline:
        profitReais < 0
          ? 'Atenção: o frete absorvido levou o cenário a prejuízo'
          : `Loja absorvendo ${formatBrl(freight.storeAbsorbedFreightPerOrder)}/pedido no frete`,
      summary: `Taxa no app de ${formatBrl(freight.appDeliveryFeePerOrder)} contra custo real de ${formatBrl(targetAppFee)}: crédito confirmado de ${formatBrl(freight.confirmedFreightCreditPerOrder)} e absorção pela loja de ${formatBrl(freight.storeAbsorbedFreightPerOrder)}/pedido (${formatBrl(freight.storeAbsorbedFreight)}/item).`,
      recommendedFreightMode: 'customer_pays_excess',
      recommendedAppDeliveryFee: targetAppFee,
      profitGainIfRecommendedReais: freight.storeAbsorbedFreight,
      tips,
    };
  }

  if (freight.freightSurplusPerOrder > 0) {
    tips.push(
      `A taxa cobrada no app (${formatBrl(freight.appDeliveryFeePerOrder)}) supera o custo real do entregador (${formatBrl(courier)}), gerando saldo positivo de frete de ${formatBrl(freight.freightSurplusPerOrder)}/pedido (${formatBrl(freight.freightSurplus)}/item) — exibido separado para não mascarar o lucro do produto.`
    );

    return {
      status: 'atencao',
      headline: `Saldo positivo de frete de ${formatBrl(freight.freightSurplusPerOrder)}/pedido`,
      summary: `Taxa no app de ${formatBrl(freight.appDeliveryFeePerOrder)} contra custo real de ${formatBrl(courier)}. O custo de entrega já está coberto e o saldo de frete fica separado do lucro do produto.`,
      recommendedFreightMode: null,
      recommendedAppDeliveryFee: null,
      profitGainIfRecommendedReais: 0,
      tips,
    };
  }

  if (!freight.hasConfiguredItemsPerOrder && courier > 0) {
    tips.push(
      `Premissa atual: 1 produto por pedido (custo de entrega ${formatBrl(courier)}/pedido). O rateio não foi aplicado automaticamente para não distorcer sua margem.`
    );
  } else if (hasProration && courier > 0) {
    tips.push(
      `Rateio ativo: média de ${freight.itemsPerOrder} produtos/pedido reduz o custo logístico de referência para ${formatBrl(freight.courierCost)} por produto.`
    );
  }

  return {
    status: 'adequada',
    headline: 'Configuração de entrega preserva 100% do lucro do produto',
    summary:
      freight.customerFreightPaidPerOrder > 0
        ? `Entrega de ${formatBrl(courier)}: crédito confirmado de ${formatBrl(freight.confirmedFreightCreditPerOrder)} e cliente paga ${formatBrl(freight.customerFreightPaidPerOrder)} de excedente (custo líquido R$ 0,00 para a loja).`
        : `Entrega de ${formatBrl(courier)} 100% coberta pelo crédito confirmado de subsídio (teto de ${formatBrl(IFOOD_HITS_FREIGHT_SUBSIDY_CAP)}), sem custo para cliente nem para a loja.`,
    recommendedFreightMode: null,
    recommendedAppDeliveryFee: null,
    profitGainIfRecommendedReais: 0,
    tips,
  };
}

function formatBrl(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

/**
 * Gera a descrição automática do Bloco D do extrato refletindo os valores reais e a política de subsídio.
 */
export function buildIfoodHitsSummaryDescription(params: {
  discountInfo: IfoodHitsDiscountInfo;
  freight: IfoodHitsFreightBreakdown;
  isPartnerDelivery: boolean;
}): string {
  const { discountInfo, freight, isPartnerDelivery } = params;

  const discountPart = discountInfo.hasAutomaticBracket
    ? `cupom automático de ${formatBrl(discountInfo.automaticDiscount)} (${discountInfo.bracket?.label})`
    : `sem cupom aplicado`;

  const rateioPart =
    freight.hasConfiguredItemsPerOrder && freight.itemsPerOrder > 1
      ? ` com rateio de ${freight.itemsPerOrder} produtos/pedido`
      : '';

  if (isPartnerDelivery) {
    return freight.courierCostPerOrder > 0
      ? `Neste produto você ativou o iFood Hits com Entrega Parceira, ${discountPart} e custo logístico adicional de ${formatBrl(freight.courierCostPerOrder)}/pedido${rateioPart}.`
      : `Neste produto você ativou o iFood Hits com Entrega Parceira iFood e ${discountPart}.`;
  }

  if (freight.courierCostPerOrder <= 0 && freight.appDeliveryFeePerOrder <= 0) {
    return `Neste produto você ativou o iFood Hits, ${discountPart} e entrega própria sem custo informado ao entregador.`;
  }

  const creditPart =
    freight.subsidyPolicy === 'confirmed_credit'
      ? `crédito confirmado de subsídio de ${formatBrl(freight.confirmedFreightCreditPerOrder)} (teto ${formatBrl(IFOOD_HITS_FREIGHT_SUBSIDY_CAP)})`
      : freight.subsidyPolicy === 'consumer_benefit_no_store_credit'
      ? `benefício de ${formatBrl(freight.consumerFreightBenefitPerOrder)} ao consumidor sem crédito para a loja`
      : `benefício de ${formatBrl(freight.consumerFreightBenefitPerOrder)} ao consumidor com regra de crédito ainda não confirmada (estimativa conservadora: R$ 0,00 creditado à loja)`;

  const parts: string[] = [
    `Neste produto você ativou o iFood Hits, ${discountPart}`,
    `entrega com custo de ${formatBrl(freight.courierCostPerOrder)}${rateioPart}`,
    creditPart,
  ];

  if (freight.customerFreightPaidPerOrder > 0) {
    parts.push(`cliente paga ${formatBrl(freight.customerFreightPaidPerOrder)} de excedente`);
  } else {
    parts.push(`frete grátis para o cliente`);
  }

  if (freight.storeAbsorbedFreightPerOrder > 0) {
    parts.push(
      `loja absorve ${formatBrl(freight.storeAbsorbedFreightPerOrder)}/pedido (${formatBrl(freight.storeAbsorbedFreight)}/item)`
    );
  } else if (freight.freightSurplusPerOrder > 0) {
    parts.push(
      `saldo positivo de frete de ${formatBrl(freight.freightSurplusPerOrder)}/pedido separado do lucro do produto`
    );
  }

  return `${parts.join(', ')}.`;
}
