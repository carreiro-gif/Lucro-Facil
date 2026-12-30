import {
  CfiConfig,
  Combo,
  ComboPackagingDeductionMode,
  Ingredient,
  IngredientCategory,
  PlatformConfig,
  Product,
  ProductPricing,
} from '../../types';
import { DEFAULT_COMBO_PROFIT_MARGIN } from '../../constants';
import {
  PricingChannelKey,
  buildProductComposition,
  calculateMarketplacePrice,
  calculateStorePrice,
  computeProductPricingSnapshot,
  ProductPricingSnapshot,
} from './pricingCalc';
import {
  ChannelSimOptions,
  SimulationResult,
  computeChannelSimulation,
  createDefaultSimOptions,
} from './pricingSimulation';

export interface ComboItemCmvDetail {
  productId: string;
  productName: string;
  quantity: number;
  found: boolean;
  isAnchor: boolean;
  unitFullCmv: number;
  unitIngredientsCmv: number;
  unitPackagingCmv: number;
  packagingIdentified: boolean;
  totalFullCmv: number;
  totalIngredientsCmv: number;
  totalIdentifiedPackagingCmv: number;
  excludedPackagingCmv: number;
  appliedCmv: number;
  unitFixedPrice: number;
  totalFixedPrice: number;
}

export interface ComboCmvBreakdown {
  comboId: string;
  comboType: 'fixed' | 'free_choice' | 'boosted';
  packagingDeductionMode: ComboPackagingDeductionMode;
  ingredientsCost: number;
  individualPackagingCost: number;
  appliedIndividualPackagingCost: number;
  excludedIndividualPackagingCost: number;
  additionalPackagingCost: number;
  itemsAppliedCmv: number;
  cmvFinal: number;
  scenarios: {
    worstCase: number;
    bestCase: number;
    average: number;
    itemsWorstCase: number;
    itemsBestCase: number;
    itemsAverage: number;
  };
  boostedBreakdown?: {
    principalItemsCmv: number;
    anchorItemsCmv: number;
    principalItemsPrice: number;
    anchorItemsPrice: number;
  };
  itemDetails: ComboItemCmvDetail[];
  missingProducts: string[];
  limitations: string[];
}

export interface ComboCmvCalculationParams {
  combo: Combo;
  products: Product[];
  getProductCMV: (prod: Product) => number;
  ingredients?: Ingredient[];
  ingredientCategories?: IngredientCategory[];
  getIngredientRealCost?: (ing: Ingredient) => number;
  packagingDeductionMode?: ComboPackagingDeductionMode;
}

export interface ResolvedComboChannelRates {
  source: 'legacy_fields' | 'unified_pricing';
  profitMargin: number;
  ifood: {
    fee: number;
    onlinePayment: number;
    anticipation: number;
    totalFeesPct: number;
    delivery: number;
    coupon: number;
    ciValue: number;
  };
  food99: {
    fee: number;
    onlinePayment: number;
    anticipation: number;
    totalFeesPct: number;
    delivery: number;
    coupon: number;
  };
  keeta: {
    fee: number;
    onlinePayment: number;
    anticipation: number;
    totalFeesPct: number;
    delivery: number;
    coupon: number;
  };
}

export interface ComboPricingSnapshot extends ProductPricingSnapshot {
  isLegacy: boolean;
  resolvedRates: ResolvedComboChannelRates;
  marketplaceBasePrice: number;
  suggestedMarketplacePrices: {
    ifood: number;
    ifoodCi: number;
    food99: number;
    keeta: number;
  };
}

const roundMoney = (val: number): number => {
  if (!Number.isFinite(val)) return 0;
  return val;
};

/**
 * Calcula o CMV detalhado e auditável do combo de forma centralizada.
 * Suporta combos Fixos, Escolha Livre (pior cenário, melhor cenário e média)
 * e Turbinado (principal + âncora), com modo configurável de embalagem.
 */
export function calculateComboCmvBreakdown(
  params: ComboCmvCalculationParams
): ComboCmvBreakdown {
  const {
    combo,
    products,
    getProductCMV,
    ingredients,
    ingredientCategories = [],
    getIngredientRealCost,
    packagingDeductionMode: modeOverride,
  } = params;

  const comboType: 'fixed' | 'free_choice' | 'boosted' = combo.type || 'fixed';
  const packagingDeductionMode: ComboPackagingDeductionMode =
    modeOverride ?? combo.packagingDeductionMode ?? 'keep_all';
  const additionalPackagingCost = Math.max(0, Number(combo.customPackagingCost) || 0);

  const canInspectComposition =
    Array.isArray(ingredients) && typeof getIngredientRealCost === 'function';

  const productMap = new Map<string, Product>();
  (products || []).forEach((p) => {
    productMap.set(p.id, p);
  });

  const missingProducts: string[] = [];
  const limitations: string[] = [];
  const itemDetails: ComboItemCmvDetail[] = [];

  if (packagingDeductionMode === 'exclude_item_packaging' && !canInspectComposition) {
    limitations.push(
      'Embalagens individuais não puderam ser isoladas porque a lista de insumos ou função de custo unitário não foi informada; CMV completo preservado.'
    );
  }

  (combo.items || []).forEach((item) => {
    const qty = Math.max(0, Number(item.quantity) || 0);
    const prod = productMap.get(item.productId);

    if (!prod) {
      missingProducts.push(item.productId);
      limitations.push(
        `Produto "${item.productId}" vinculado ao combo não foi encontrado no cardápio; custo considerado R$ 0,00.`
      );
      itemDetails.push({
        productId: item.productId,
        productName: 'Produto não encontrado',
        quantity: qty,
        found: false,
        isAnchor: false,
        unitFullCmv: 0,
        unitIngredientsCmv: 0,
        unitPackagingCmv: 0,
        packagingIdentified: false,
        totalFullCmv: 0,
        totalIngredientsCmv: 0,
        totalIdentifiedPackagingCmv: 0,
        excludedPackagingCmv: 0,
        appliedCmv: 0,
        unitFixedPrice: 0,
        totalFixedPrice: 0,
      });
      return;
    }

    const unitFullCmv = roundMoney(getProductCMV(prod));
    let unitPackagingCmv = 0;
    let unitIngredientsCmv = unitFullCmv;
    let packagingIdentified = false;

    if (canInspectComposition && Array.isArray(prod.ingredients) && prod.ingredients.length > 0) {
      const composition = buildProductComposition(
        prod,
        ingredients!,
        ingredientCategories,
        getIngredientRealCost!,
        unitFullCmv
      );

      if (composition.items.length > 0 && composition.packagingSubtotal > 0) {
        packagingIdentified = true;
        unitPackagingCmv = Math.min(unitFullCmv, roundMoney(composition.packagingSubtotal));
        unitIngredientsCmv = Math.max(0, unitFullCmv - unitPackagingCmv);
      } else if (packagingDeductionMode === 'exclude_item_packaging') {
        limitations.push(
          `Produto "${prod.name}" não possui embalagem identificada na ficha técnica; nenhuma dedução automática foi aplicada.`
        );
      }
    } else if (packagingDeductionMode === 'exclude_item_packaging' && canInspectComposition) {
      limitations.push(
        `Produto "${prod.name}" não possui ficha técnica cadastrada para identificar embalagens individuais; nenhuma dedução foi aplicada.`
      );
    }

    const totalFullCmv = unitFullCmv * qty;
    const totalIngredientsCmv = unitIngredientsCmv * qty;
    const totalIdentifiedPackagingCmv = unitPackagingCmv * qty;
    const excludedPackagingCmv =
      packagingDeductionMode === 'exclude_item_packaging' ? totalIdentifiedPackagingCmv : 0;
    const appliedCmv = Math.max(0, totalFullCmv - excludedPackagingCmv);
    const unitFixedPrice = Number(prod.fixedPriceStore) || 0;
    const totalFixedPrice = unitFixedPrice * qty;

    itemDetails.push({
      productId: prod.id,
      productName: prod.name,
      quantity: qty,
      found: true,
      isAnchor: Boolean(prod.isAnchor),
      unitFullCmv,
      unitIngredientsCmv,
      unitPackagingCmv,
      packagingIdentified,
      totalFullCmv,
      totalIngredientsCmv,
      totalIdentifiedPackagingCmv,
      excludedPackagingCmv,
      appliedCmv,
      unitFixedPrice,
      totalFixedPrice,
    });
  });

  let activeDetails: ComboItemCmvDetail[] = itemDetails;
  let itemsAppliedCmv = 0;
  let itemsWorstCase = 0;
  let itemsBestCase = 0;
  let itemsAverage = 0;

  if (comboType === 'free_choice') {
    const freeChoiceCount = Math.max(1, Number(combo.freeChoiceCount) || 2);
    const sortedDesc = [...itemDetails].sort((a, b) => b.appliedCmv - a.appliedCmv);
    const worstSlice = sortedDesc.slice(0, freeChoiceCount);
    const bestSlice = sortedDesc.slice(-freeChoiceCount);

    itemsWorstCase = worstSlice.reduce((acc, d) => acc + d.appliedCmv, 0);
    itemsBestCase = bestSlice.reduce((acc, d) => acc + d.appliedCmv, 0);
    const totalAppliedAll = itemDetails.reduce((acc, d) => acc + d.appliedCmv, 0);
    itemsAverage =
      itemDetails.length > 0 ? (totalAppliedAll / itemDetails.length) * freeChoiceCount : 0;

    itemsAppliedCmv = itemsWorstCase;
    activeDetails = worstSlice;
  } else {
    itemsAppliedCmv = itemDetails.reduce((acc, d) => acc + d.appliedCmv, 0);
    itemsWorstCase = itemsAppliedCmv;
    itemsBestCase = itemsAppliedCmv;
    itemsAverage = itemsAppliedCmv;
  }

  let boostedBreakdown: ComboCmvBreakdown['boostedBreakdown'];
  if (comboType === 'boosted') {
    let principalItemsCmv = 0;
    let anchorItemsCmv = 0;
    let principalItemsPrice = 0;
    let anchorItemsPrice = 0;

    itemDetails.forEach((d) => {
      if (d.isAnchor) {
        anchorItemsCmv += d.appliedCmv;
        anchorItemsPrice += d.totalFixedPrice;
      } else {
        principalItemsCmv += d.appliedCmv;
        principalItemsPrice += d.totalFixedPrice;
      }
    });

    boostedBreakdown = {
      principalItemsCmv,
      anchorItemsCmv,
      principalItemsPrice,
      anchorItemsPrice,
    };
  }

  const ingredientsCost = activeDetails.reduce((acc, d) => acc + d.totalIngredientsCmv, 0);
  const individualPackagingCost = activeDetails.reduce(
    (acc, d) => acc + d.totalIdentifiedPackagingCmv,
    0
  );
  const excludedIndividualPackagingCost = activeDetails.reduce(
    (acc, d) => acc + d.excludedPackagingCmv,
    0
  );
  const appliedIndividualPackagingCost = Math.max(
    0,
    individualPackagingCost - excludedIndividualPackagingCost
  );

  const cmvFinal = itemsAppliedCmv + additionalPackagingCost;

  return {
    comboId: combo.id,
    comboType,
    packagingDeductionMode,
    ingredientsCost,
    individualPackagingCost,
    appliedIndividualPackagingCost,
    excludedIndividualPackagingCost,
    additionalPackagingCost,
    itemsAppliedCmv,
    cmvFinal,
    scenarios: {
      worstCase: itemsWorstCase + additionalPackagingCost,
      bestCase: itemsBestCase + additionalPackagingCost,
      average: itemsAverage + additionalPackagingCost,
      itemsWorstCase,
      itemsBestCase,
      itemsAverage,
    },
    boostedBreakdown,
    itemDetails,
    missingProducts,
    limitations,
  };
}

/**
 * Helper direto para obter o CMV numérico final do combo.
 */
export function calculateComboCmv(params: ComboCmvCalculationParams): number {
  return calculateComboCmvBreakdown(params).cmvFinal;
}

/**
 * Indica se o combo ainda opera com o formato legado (sem objeto pricing explícito).
 */
export function isLegacyComboPricing(combo: Combo): boolean {
  return !combo.pricing;
}

/**
 * Resolve a margem de lucro configurada para o combo sem sobrescrever valores legados.
 */
export function resolveComboProfitMargin(
  combo: Combo,
  defaultComboProfitMargin: number = DEFAULT_COMBO_PROFIT_MARGIN
): number {
  if (combo.pricing?.profitMargin !== undefined) {
    return combo.pricing.profitMargin;
  }
  if (combo.profitMargin !== undefined && Number.isFinite(combo.profitMargin)) {
    return combo.profitMargin;
  }
  return defaultComboProfitMargin;
}

/**
 * Resolve taxas e parâmetros por canal para um combo:
 * - Combo legado (sem `combo.pricing`): preserva 100% os valores salvos no próprio combo,
 *   SEM herdar alterações posteriores em `platformConfig`.
 * - Combo unificado (com `combo.pricing`): usa a mesma resolução de ProductPricing com
 *   fallback para `platformConfig` quando o campo estiver indefinido.
 */
export function resolveComboChannelRates(
  combo: Combo,
  platformConfig: PlatformConfig,
  defaultComboProfitMargin: number = DEFAULT_COMBO_PROFIT_MARGIN
): ResolvedComboChannelRates {
  if (!combo.pricing) {
    const ifoodFee = Number(combo.ifoodFee) || 0;
    const food99Fee = Number(combo.food99Fee) || 0;
    const keetaFee = Number(combo.keetaFee) || 0;

    return {
      source: 'legacy_fields',
      profitMargin: resolveComboProfitMargin(combo, defaultComboProfitMargin),
      ifood: {
        fee: ifoodFee,
        onlinePayment: 0,
        anticipation: 0,
        totalFeesPct: ifoodFee,
        delivery: Number(combo.ifoodDelivery) || 0,
        coupon: Number(combo.ifoodCoupon) || 0,
        ciValue: Number(combo.ciValue) || 0,
      },
      food99: {
        fee: food99Fee,
        onlinePayment: 0,
        anticipation: 0,
        totalFeesPct: food99Fee,
        delivery: Number(combo.food99Delivery) || 0,
        coupon: Number(combo.food99Coupon) || 0,
      },
      keeta: {
        fee: keetaFee,
        onlinePayment: 0,
        anticipation: 0,
        totalFeesPct: keetaFee,
        delivery: Number(combo.keetaDelivery) || 0,
        coupon: Number(combo.keetaCoupon) || 0,
      },
    };
  }

  const p = combo.pricing;
  const ifoodFee = p.ifood?.fee ?? platformConfig.ifood.fee;
  const ifoodOnline = p.ifood?.onlinePayment ?? platformConfig.ifood.onlinePayment;
  const ifoodAntic = p.ifood?.anticipation ?? platformConfig.ifood.anticipation;

  const food99Fee = p.food99?.fee ?? platformConfig.food99.fee;
  const food99Online = p.food99?.onlinePayment ?? platformConfig.food99.onlinePayment;
  const food99Antic = p.food99?.anticipation ?? platformConfig.food99.anticipation;

  const keetaFee = p.keeta?.fee ?? platformConfig.keeta.fee;
  const keetaOnline = p.keeta?.onlinePayment ?? platformConfig.keeta.onlinePayment;
  const keetaAntic = p.keeta?.anticipation ?? platformConfig.keeta.anticipation;

  return {
    source: 'unified_pricing',
    profitMargin: resolveComboProfitMargin(combo, defaultComboProfitMargin),
    ifood: {
      fee: ifoodFee,
      onlinePayment: ifoodOnline,
      anticipation: ifoodAntic,
      totalFeesPct: ifoodFee + ifoodOnline + ifoodAntic,
      delivery: p.ifood?.delivery ?? platformConfig.ifood.delivery,
      coupon: p.ifood?.coupon ?? 0,
      ciValue: p.ifood?.ciValue ?? platformConfig.ifood.ciValue,
    },
    food99: {
      fee: food99Fee,
      onlinePayment: food99Online,
      anticipation: food99Antic,
      totalFeesPct: food99Fee + food99Online + food99Antic,
      delivery: p.food99?.delivery ?? platformConfig.food99.delivery,
      coupon: p.food99?.coupon ?? 0,
    },
    keeta: {
      fee: keetaFee,
      onlinePayment: keetaOnline,
      anticipation: keetaAntic,
      totalFeesPct: keetaFee + keetaOnline + keetaAntic,
      delivery: p.keeta?.delivery ?? platformConfig.keeta.delivery,
      coupon: p.keeta?.coupon ?? 0,
    },
  };
}

/**
 * Calcula o snapshot completo de precificação do combo utilizando o motor oficial
 * (`pricingCalc.ts`) sem alterar as fórmulas oficiais nem quebrar preços legados.
 */
export function computeComboPricingSnapshot(
  combo: Combo,
  cmv: number,
  totalCfiCost: number,
  platformConfig: PlatformConfig,
  defaultComboProfitMargin: number = DEFAULT_COMBO_PROFIT_MARGIN
): ComboPricingSnapshot {
  const isLegacy = isLegacyComboPricing(combo);
  const resolvedRates = resolveComboChannelRates(combo, platformConfig, defaultComboProfitMargin);

  const syntheticPricing: ProductPricing = {
    profitMargin: resolvedRates.profitMargin,
    ifood: {
      fee: resolvedRates.ifood.fee,
      onlinePayment: resolvedRates.ifood.onlinePayment,
      anticipation: resolvedRates.ifood.anticipation,
      delivery: resolvedRates.ifood.delivery,
      coupon: resolvedRates.ifood.coupon,
      ciValue: resolvedRates.ifood.ciValue,
      practicedPrice: combo.pricing?.ifood?.practicedPrice,
    },
    food99: {
      fee: resolvedRates.food99.fee,
      onlinePayment: resolvedRates.food99.onlinePayment,
      anticipation: resolvedRates.food99.anticipation,
      delivery: resolvedRates.food99.delivery,
      coupon: resolvedRates.food99.coupon,
      practicedPrice: combo.pricing?.food99?.practicedPrice,
    },
    keeta: {
      fee: resolvedRates.keeta.fee,
      onlinePayment: resolvedRates.keeta.onlinePayment,
      anticipation: resolvedRates.keeta.anticipation,
      delivery: resolvedRates.keeta.delivery,
      coupon: resolvedRates.keeta.coupon,
      practicedPrice: combo.pricing?.keeta?.practicedPrice,
    },
  };

  const syntheticProduct: Product = {
    id: combo.id,
    name: combo.name,
    category: combo.category || 'Padrão',
    ingredients: [],
    fixedPriceStore: combo.fixedPriceStore,
    pricing: syntheticPricing,
    order: combo.order || 0,
  };

  const baseSnapshot = computeProductPricingSnapshot(
    syntheticProduct,
    cmv,
    totalCfiCost,
    platformConfig
  );

  // Sugeridos marketplace derivam da venda direta mestra (praticado, ou
  // sugerido direto sem praticado), igual aos produtos: mesmo lucro em R$.
  const suggestedMarketplacePrices = {
    ifood: baseSnapshot.ifood.price,
    ifoodCi: baseSnapshot.ifood.ciPrice,
    food99: baseSnapshot.food99.price,
    keeta: baseSnapshot.keeta.price,
  };

  // Na aba legada de Combos, quando há Preço Definitivo Loja (fixedPriceStore > 0),
  // o cálculo de PV Marketplace usa o preço praticado da loja como base.
  const practicedPrice =
    combo.fixedPriceStore && combo.fixedPriceStore > 0 ? combo.fixedPriceStore : 0;
  const marketplaceBasePrice = baseSnapshot.activeReferencePrice;

  if (isLegacy && practicedPrice > 0) {
    const ifoodPrice = calculateMarketplacePrice(
      marketplaceBasePrice,
      resolvedRates.ifood.totalFeesPct,
      resolvedRates.ifood.delivery,
      0,
      resolvedRates.ifood.coupon
    );
    const ifoodCiPrice = calculateMarketplacePrice(
      marketplaceBasePrice,
      resolvedRates.ifood.totalFeesPct,
      resolvedRates.ifood.delivery,
      resolvedRates.ifood.ciValue,
      resolvedRates.ifood.coupon
    );
    const food99Price = calculateMarketplacePrice(
      marketplaceBasePrice,
      resolvedRates.food99.totalFeesPct,
      resolvedRates.food99.delivery,
      0,
      resolvedRates.food99.coupon
    );
    const keetaPrice = calculateMarketplacePrice(
      marketplaceBasePrice,
      resolvedRates.keeta.totalFeesPct,
      resolvedRates.keeta.delivery,
      0,
      resolvedRates.keeta.coupon
    );

    return {
      ...baseSnapshot,
      isLegacy,
      resolvedRates,
      marketplaceBasePrice,
      suggestedMarketplacePrices,
      ifood: {
        ...baseSnapshot.ifood,
        price: ifoodPrice,
        ciPrice: ifoodCiPrice,
      },
      food99: {
        ...baseSnapshot.food99,
        price: food99Price,
      },
      keeta: {
        ...baseSnapshot.keeta,
        price: keetaPrice,
      },
    };
  }

  return {
    ...baseSnapshot,
    isLegacy,
    resolvedRates,
    marketplaceBasePrice,
    suggestedMarketplacePrices,
  };
}

/**
 * Helper legado para manter compatibilidade exata com os cálculos diretos da tela Combos.
 */
export function calculateComboLegacyPrices(params: {
  cmv: number;
  totalCfiPercent: number;
  profitMargin: number;
  fixedPriceStore?: number;
  ifoodFee: number;
  ifoodDelivery: number;
  ifoodCoupon: number;
  ciValue: number;
  food99Fee: number;
  food99Delivery: number;
  food99Coupon: number;
  keetaFee: number;
  keetaDelivery: number;
  keetaCoupon: number;
}) {
  const pvLoja = calculateStorePrice(params.cmv, params.totalCfiPercent, params.profitMargin);
  const baseLojaPrice =
    params.fixedPriceStore && params.fixedPriceStore > 0 ? params.fixedPriceStore : pvLoja;

  const pvIfood = calculateMarketplacePrice(
    baseLojaPrice,
    params.ifoodFee,
    params.ifoodDelivery,
    0,
    params.ifoodCoupon
  );
  const pvCi = calculateMarketplacePrice(
    baseLojaPrice,
    params.ifoodFee,
    params.ifoodDelivery,
    params.ciValue,
    params.ifoodCoupon
  );
  const pv99 = calculateMarketplacePrice(
    baseLojaPrice,
    params.food99Fee,
    params.food99Delivery,
    0,
    params.food99Coupon
  );
  const pvKeeta = calculateMarketplacePrice(
    baseLojaPrice,
    params.keetaFee,
    params.keetaDelivery,
    0,
    params.keetaCoupon
  );

  return {
    pvLoja,
    baseLojaPrice,
    pvIfood,
    pvCi,
    pv99,
    pvKeeta,
  };
}

/**
 * Migração explícita e NÃO destrutiva de um combo legado para o modelo unificado `ProductPricing`.
 * - Por padrão (`syncWithPlatformConfig = false`), converte os valores legados salvos no combo
 *   em `combo.pricing` mantendo `pricingMode = 'legacy_snapshot'` e preservando `fixedPriceStore`,
 *   margens e taxas originais sem herdar mudanças globais automaticamente.
 * - Com `syncWithPlatformConfig = true`, cria um `pricing` preparado para herdar dinamicamente
 *   as configurações globais de `platformConfig`, preservando `profitMargin` e `fixedPriceStore`.
 */
export function migrateComboToUnifiedPricing(
  combo: Combo,
  options: { syncWithPlatformConfig?: boolean } = {}
): Combo {
  const { syncWithPlatformConfig = false } = options;

  const baseCopy: Combo = {
    ...combo,
    items: (combo.items || []).map((item) => ({ ...item })),
    packagingDeductionMode: combo.packagingDeductionMode ?? 'keep_all',
  };

  if (syncWithPlatformConfig) {
    return {
      ...baseCopy,
      pricingMode: 'dynamic_global',
      pricing: {
        profitMargin: combo.pricing?.profitMargin ?? combo.profitMargin,
        ifood:
          combo.ifoodCoupon > 0 || combo.pricing?.ifood?.practicedPrice !== undefined
            ? {
                coupon: combo.pricing?.ifood?.coupon ?? combo.ifoodCoupon,
                practicedPrice: combo.pricing?.ifood?.practicedPrice,
              }
            : undefined,
        food99:
          combo.food99Coupon > 0 || combo.pricing?.food99?.practicedPrice !== undefined
            ? {
                coupon: combo.pricing?.food99?.coupon ?? combo.food99Coupon,
                practicedPrice: combo.pricing?.food99?.practicedPrice,
              }
            : undefined,
        keeta:
          combo.keetaCoupon > 0 || combo.pricing?.keeta?.practicedPrice !== undefined
            ? {
                coupon: combo.pricing?.keeta?.coupon ?? combo.keetaCoupon,
                practicedPrice: combo.pricing?.keeta?.practicedPrice,
              }
            : undefined,
      },
    };
  }

  return {
    ...baseCopy,
    pricingMode: 'legacy_snapshot',
    pricing: combo.pricing
      ? JSON.parse(JSON.stringify(combo.pricing))
      : {
          profitMargin: combo.profitMargin,
          ifood: {
            fee: combo.ifoodFee,
            onlinePayment: 0,
            anticipation: 0,
            delivery: combo.ifoodDelivery,
            coupon: combo.ifoodCoupon,
            ciValue: combo.ciValue,
          },
          food99: {
            fee: combo.food99Fee,
            onlinePayment: 0,
            anticipation: 0,
            delivery: combo.food99Delivery,
            coupon: combo.food99Coupon,
          },
          keeta: {
            fee: combo.keetaFee,
            onlinePayment: 0,
            anticipation: 0,
            delivery: combo.keetaDelivery,
            coupon: combo.keetaCoupon,
          },
        },
  };
}

export type ComboFreeChoiceScenario = 'worst' | 'best' | 'average';

export interface ComboChannelPracticedPrices {
  loja: number;
  ifood: number;
  food99: number;
  keeta: number;
}

export interface ComboSimulationContext {
  combo: Combo;
  freeChoiceScenario: ComboFreeChoiceScenario;
  packagingDeductionMode: ComboPackagingDeductionMode;
  cmvBreakdown: ComboCmvBreakdown;
  appliedCmv: number;
  totalIndividualProductsPrice: number;
  snapshot: ComboPricingSnapshot;
  simulationProduct: Product;
  isLegacyOrigin: boolean;
  practicedPrices: ComboChannelPracticedPrices;
  limitations: string[];
}

export interface ComboBoostedOfferMetrics {
  hasBoostedStructure: boolean;
  principalItemsCmv: number;
  anchorItemsCmv: number;
  principalItemsPrice: number;
  anchorItemsPrice: number;
  principalMarginPct: number;
  combinedStoreMarginPct: number;
  marginLiftPP: number;
  directOfferPrice: number;
  anchorReferencePrice: number;
  brokenOfferRemainder: number;
  simulatedProfitReais: number;
  simulatedMarginPct: number;
}

export function resolveComboChannelPracticedPrices(
  combo: Combo
): ComboChannelPracticedPrices {
  return {
    loja: combo.fixedPriceStore && combo.fixedPriceStore > 0 ? combo.fixedPriceStore : 0,
    ifood:
      combo.pricing?.ifood?.practicedPrice && combo.pricing.ifood.practicedPrice > 0
        ? combo.pricing.ifood.practicedPrice
        : 0,
    food99:
      combo.pricing?.food99?.practicedPrice && combo.pricing.food99.practicedPrice > 0
        ? combo.pricing.food99.practicedPrice
        : 0,
    keeta:
      combo.pricing?.keeta?.practicedPrice && combo.pricing.keeta.practicedPrice > 0
        ? combo.pricing.keeta.practicedPrice
        : 0,
  };
}

export function getComboPracticedPriceForChannel(
  combo: Combo,
  channel: PricingChannelKey
): number {
  const prices = resolveComboChannelPracticedPrices(combo);
  return prices[channel];
}

function buildEffectivePlatformConfigForCombo(
  platformConfig: PlatformConfig,
  context: ComboSimulationContext
): PlatformConfig {
  if (!context.isLegacyOrigin) {
    return platformConfig;
  }

  const rates = context.snapshot.resolvedRates;
  return {
    ifood: {
      ...platformConfig.ifood,
      fee: rates.ifood.fee,
      onlinePayment: rates.ifood.onlinePayment,
      anticipation: rates.ifood.anticipation,
      delivery: rates.ifood.delivery,
      ciValue: rates.ifood.ciValue,
    },
    food99: {
      ...platformConfig.food99,
      fee: rates.food99.fee,
      onlinePayment: rates.food99.onlinePayment,
      anticipation: rates.food99.anticipation,
      platformDeliveryFee: undefined,
      delivery: rates.food99.delivery,
    },
    keeta: {
      ...platformConfig.keeta,
      fee: rates.keeta.fee,
      onlinePayment: rates.keeta.onlinePayment,
      anticipation: rates.keeta.anticipation,
      platformDeliveryFee: undefined,
      delivery: rates.keeta.delivery,
    },
  };
}

/**
 * Constrói o contexto completo de simulação oficial para um Combo,
 * mantendo compatibilidade total com `pricingSimulation.ts`, cenários de Escolha Livre,
 * composição/dedução de embalagem, preços praticados por canal e isolamento legado.
 */
export function buildComboSimulationContext(params: {
  combo: Combo;
  products: Product[];
  getProductCMV: (prod: Product) => number;
  totalCfiPercent: number;
  platformConfig: PlatformConfig;
  defaultComboProfitMargin?: number;
  ingredients?: Ingredient[];
  ingredientCategories?: IngredientCategory[];
  getIngredientRealCost?: (ing: Ingredient) => number;
  freeChoiceScenario?: ComboFreeChoiceScenario;
  packagingDeductionModeOverride?: ComboPackagingDeductionMode;
}): ComboSimulationContext {
  const {
    combo,
    products,
    getProductCMV,
    totalCfiPercent,
    platformConfig,
    defaultComboProfitMargin = DEFAULT_COMBO_PROFIT_MARGIN,
    ingredients,
    ingredientCategories,
    getIngredientRealCost,
    freeChoiceScenario = 'worst',
    packagingDeductionModeOverride,
  } = params;

  const packagingDeductionMode: ComboPackagingDeductionMode =
    packagingDeductionModeOverride ?? combo.packagingDeductionMode ?? 'keep_all';

  const cmvBreakdown = calculateComboCmvBreakdown({
    combo,
    products,
    getProductCMV,
    ingredients,
    ingredientCategories,
    getIngredientRealCost,
    packagingDeductionMode,
  });

  const appliedCmv =
    combo.type === 'free_choice'
      ? freeChoiceScenario === 'best'
        ? cmvBreakdown.scenarios.bestCase
        : freeChoiceScenario === 'average'
        ? cmvBreakdown.scenarios.average
        : cmvBreakdown.scenarios.worstCase
      : cmvBreakdown.cmvFinal;

  const snapshot = computeComboPricingSnapshot(
    combo,
    appliedCmv,
    totalCfiPercent,
    platformConfig,
    defaultComboProfitMargin
  );

  const isLegacyOrigin =
    isLegacyComboPricing(combo) || combo.pricingMode === 'legacy_snapshot';

  // Para combos legados (ou migrados preservando snapshot legado), usa taxas exatas resolvidas.
  // Para combos unificados dinâmicos, preserva campos undefined de combo.pricing para que
  // parâmetros contratuais ausentes (ex: Keeta) continuem sendo sinalizados como estimativa.
  const simulationPricing: ProductPricing = isLegacyOrigin
    ? {
        profitMargin: snapshot.resolvedRates.profitMargin,
        ifood: {
          fee: snapshot.resolvedRates.ifood.fee,
          onlinePayment: snapshot.resolvedRates.ifood.onlinePayment,
          anticipation: snapshot.resolvedRates.ifood.anticipation,
          delivery: snapshot.resolvedRates.ifood.delivery,
          coupon: snapshot.resolvedRates.ifood.coupon,
          ciValue: snapshot.resolvedRates.ifood.ciValue,
          practicedPrice: combo.pricing?.ifood?.practicedPrice,
        },
        food99: {
          fee: snapshot.resolvedRates.food99.fee,
          onlinePayment: snapshot.resolvedRates.food99.onlinePayment,
          anticipation: snapshot.resolvedRates.food99.anticipation,
          delivery: snapshot.resolvedRates.food99.delivery,
          coupon: snapshot.resolvedRates.food99.coupon,
          practicedPrice: combo.pricing?.food99?.practicedPrice,
        },
        keeta: {
          fee: snapshot.resolvedRates.keeta.fee,
          onlinePayment: snapshot.resolvedRates.keeta.onlinePayment,
          anticipation: snapshot.resolvedRates.keeta.anticipation,
          delivery: snapshot.resolvedRates.keeta.delivery,
          coupon: snapshot.resolvedRates.keeta.coupon,
          practicedPrice: combo.pricing?.keeta?.practicedPrice,
        },
      }
    : {
        profitMargin: snapshot.resolvedRates.profitMargin,
        ifood: combo.pricing?.ifood ? { ...combo.pricing.ifood } : undefined,
        food99: combo.pricing?.food99 ? { ...combo.pricing.food99 } : undefined,
        keeta: combo.pricing?.keeta ? { ...combo.pricing.keeta } : undefined,
      };

  const simulationProduct: Product = {
    id: combo.id,
    name: combo.name,
    category: combo.category || 'Padrão',
    ingredients: [],
    fixedPriceStore: combo.fixedPriceStore,
    pricing: simulationPricing,
    order: combo.order || 0,
  };

  const totalIndividualProductsPrice = cmvBreakdown.itemDetails.reduce(
    (acc, detail) => acc + detail.totalFixedPrice,
    0
  );

  return {
    combo,
    freeChoiceScenario,
    packagingDeductionMode,
    cmvBreakdown,
    appliedCmv,
    totalIndividualProductsPrice,
    snapshot,
    simulationProduct,
    isLegacyOrigin,
    practicedPrices: resolveComboChannelPracticedPrices(combo),
    limitations: cmvBreakdown.limitations,
  };
}

/**
 * Inicializa as opções padrão de simulação para um Combo em qualquer um dos 4 canais principais
 * (além de iFood Hits via promoType = 'ifood_hits'), preservando taxas legadas e cupons salvos.
 */
export function createDefaultComboSimOptions(
  channel: PricingChannelKey,
  context: ComboSimulationContext,
  platformConfig: PlatformConfig
): ChannelSimOptions {
  const effectivePlatformConfig = buildEffectivePlatformConfigForCombo(
    platformConfig,
    context
  );
  const baseOptions = createDefaultSimOptions(
    channel,
    context.snapshot,
    effectivePlatformConfig
  );

  if (channel === 'food99' && context.isLegacyOrigin) {
    return {
      ...baseOptions,
      deliveryMode: 'own',
      deliveryCostPaid: context.snapshot.food99.delivery,
    };
  }

  if (channel === 'keeta' && context.isLegacyOrigin) {
    return {
      ...baseOptions,
      deliveryMode: 'own',
      deliveryCostPaid: context.snapshot.keeta.delivery,
    };
  }

  return baseOptions;
}

/**
 * Executa a simulação oficial de um Combo no canal selecionado delegando integralmente
 * os cálculos para `computeChannelSimulation` de `pricingSimulation.ts`.
 */
export function computeComboChannelSimulation(params: {
  channel: PricingChannelKey;
  context: ComboSimulationContext;
  cfiConfig: CfiConfig;
  options: ChannelSimOptions;
  platformConfig: PlatformConfig;
}): SimulationResult {
  const { channel, context, cfiConfig, options, platformConfig } = params;
  const effectivePlatformConfig = buildEffectivePlatformConfigForCombo(
    platformConfig,
    context
  );

  return computeChannelSimulation({
    channel,
    product: context.simulationProduct,
    snapshot: context.snapshot,
    cfiConfig,
    options,
    platformConfig: effectivePlatformConfig,
  });
}

/**
 * Calcula indicadores específicos da estratégia Turbinada (Principal + Âncora,
 * Oferta Direta e Oferta Quebrada) a partir do preço simulado no canal ativo.
 */
export function buildComboBoostedOfferMetrics(params: {
  context: ComboSimulationContext;
  simulation: SimulationResult;
}): ComboBoostedOfferMetrics {
  const { context, simulation } = params;
  const boosted = context.cmvBreakdown.boostedBreakdown;

  const principalItemsCmv = boosted?.principalItemsCmv ?? 0;
  const anchorItemsCmv = boosted?.anchorItemsCmv ?? 0;
  const principalItemsPrice = boosted?.principalItemsPrice ?? 0;
  const anchorItemsPrice = boosted?.anchorItemsPrice ?? 0;
  const cfiPct = simulation.totalCfiCostPct;

  const principalMarginPct =
    principalItemsPrice > 0
      ? ((principalItemsPrice -
          principalItemsCmv -
          principalItemsPrice * (cfiPct / 100)) /
          principalItemsPrice) *
        100
      : 0;

  const combinedPrice = principalItemsPrice + anchorItemsPrice;
  const combinedCmv = principalItemsCmv + anchorItemsCmv;
  const combinedStoreMarginPct =
    combinedPrice > 0
      ? ((combinedPrice - combinedCmv - combinedPrice * (cfiPct / 100)) /
          combinedPrice) *
        100
      : 0;

  const directOfferPrice = Math.max(0, simulation.productPrice);
  const anchorReferencePrice =
    anchorItemsPrice > 0
      ? Number(anchorItemsPrice.toFixed(2))
      : Number((directOfferPrice * 0.75).toFixed(2));
  const brokenOfferRemainder = Math.max(
    0,
    Number((directOfferPrice - anchorReferencePrice).toFixed(2))
  );

  return {
    hasBoostedStructure: context.combo.type === 'boosted',
    principalItemsCmv,
    anchorItemsCmv,
    principalItemsPrice,
    anchorItemsPrice,
    principalMarginPct,
    combinedStoreMarginPct,
    marginLiftPP: combinedStoreMarginPct - principalMarginPct,
    directOfferPrice,
    anchorReferencePrice,
    brokenOfferRemainder,
    simulatedProfitReais: simulation.profitReais,
    simulatedMarginPct: simulation.profitPctOnPrice,
  };
}

/**
 * Grava explicitamente o preço praticado apenas no canal escolhido, sem sobrescrever
 * taxas legadas nem preços praticados de outros canais.
 */
export function applyExplicitComboChannelPracticedPrice(
  combo: Combo,
  channel: PricingChannelKey,
  rawPrice: number
): Combo {
  const safePrice = Math.max(0, Number((Number.isFinite(rawPrice) ? rawPrice : 0).toFixed(2)));

  if (channel === 'loja') {
    return {
      ...combo,
      fixedPriceStore: safePrice,
    };
  }

  const baseCombo = combo.pricing
    ? {
        ...combo,
        items: (combo.items || []).map((item) => ({ ...item })),
        pricing: JSON.parse(JSON.stringify(combo.pricing)) as ProductPricing,
      }
    : migrateComboToUnifiedPricing(combo, { syncWithPlatformConfig: false });

  const nextPricing: ProductPricing = {
    ...(baseCombo.pricing || {}),
  };
  nextPricing[channel] = {
    ...(nextPricing[channel] || {}),
    practicedPrice: safePrice,
  };

  return {
    ...baseCombo,
    pricing: nextPricing,
  };
}

/**
 * Atualiza explicitamente apenas a margem meta do combo sem sobrescrever
 * o preço praticado salvo na loja nem os preços praticados dos marketplaces.
 */
export function applyExplicitComboMargin(combo: Combo, rawProfitMargin: number): Combo {
  const safeMargin = Number.isFinite(rawProfitMargin) ? rawProfitMargin : 0;
  return {
    ...combo,
    profitMargin: safeMargin,
    pricing: combo.pricing
      ? {
          ...combo.pricing,
          profitMargin: safeMargin,
        }
      : undefined,
  };
}

/**
 * Atualiza explicitamente o modo de dedução de embalagens do combo sem alterar preços salvos.
 */
export function applyExplicitComboPackagingMode(
  combo: Combo,
  packagingDeductionMode: ComboPackagingDeductionMode
): Combo {
  return {
    ...combo,
    packagingDeductionMode,
  };
}

