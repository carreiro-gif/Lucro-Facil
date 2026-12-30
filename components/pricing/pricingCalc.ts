import { CfiConfig, Ingredient, IngredientCategory, PlatformConfig, Product } from '../../types';
import { convertRecipeQuantity, resolveProductYield } from '../../services/catalogAdapter';
import { avgCardRate as calcAvgCardRate, variableTaxPercent } from '../../utils/cfiCalc';

export type PricingChannelKey = 'loja' | 'ifood' | 'food99' | 'keeta';

export interface CfiBreakdown {
  fixedCostPct: number;
  avgCardRate: number;
  variableCostsPct: number;
  totalCfiCost: number;
}

export interface ChannelExtrato {
  channelKey: PricingChannelKey;
  label: string;
  sellingPrice: number;
  feePct: number;
  onlinePaymentPct: number;
  anticipationPct: number;
  totalFeesPct: number;
  feeReais: number;
  onlinePaymentReais: number;
  anticipationReais: number;
  totalFeesReais: number;
  deliveryReais: number;
  couponReais: number;
  ciReais: number;
  netTransferToStore: number;
  cmvReais: number;
  cfiReais: number;
  estimatedProfitReais: number;
  marginOnChannelPct: number;
  marginOnStorePct: number;
}

export interface ProductPricingSnapshot {
  cmv: number;
  totalCfiCost: number;
  profitMargin: number;
  storePrice: number;
  practicedPrice: number;
  activeReferencePrice: number;
  cmvPercentOnSuggested: number;
  cmvPercentOnPracticed: number;
  cfiReaisOnSuggested: number;
  profitReaisOnSuggested: number;
  practicedCfiReais: number;
  practicedProfitReais: number;
  practicedProfitPct: number;
  ifood: {
    fee: number;
    onlinePayment: number;
    anticipation: number;
    delivery: number;
    coupon: number;
    ciValue: number;
    feesPct: number;
    price: number;
    ciPrice: number;
    extrato: ChannelExtrato;
    extratoCi: ChannelExtrato;
  };
  food99: {
    fee: number;
    onlinePayment: number;
    anticipation: number;
    delivery: number;
    coupon: number;
    feesPct: number;
    price: number;
    extrato: ChannelExtrato;
  };
  keeta: {
    fee: number;
    onlinePayment: number;
    anticipation: number;
    delivery: number;
    coupon: number;
    feesPct: number;
    price: number;
    extrato: ChannelExtrato;
  };
  lojaExtrato: ChannelExtrato;
}

export interface ProductCompositionItem {
  ingredientId: string;
  name: string;
  unit: string;
  quantity: number;
  unitRealCost: number;
  subtotal: number;
  percentOfCmv: number;
  isPackaging: boolean;
  categoryName: string;
}

export interface ProductCompositionSummary {
  items: ProductCompositionItem[];
  ingredientsSubtotal: number;
  packagingSubtotal: number;
  totalCmv: number;
}

/**
 * Mesma composição de CFI da tela Preço de Venda (pages/Pricing.tsx)
 */
export function calculateCfiBreakdown(cfi: CfiConfig, fixedCostPct: number): CfiBreakdown {
  const avgCardRate = calcAvgCardRate(cfi);
  const variableCostsPct = variableTaxPercent(cfi);
  const totalCfiCost = fixedCostPct + variableCostsPct;
  return { fixedCostPct, avgCardRate, variableCostsPct, totalCfiCost };
}

/**
 * Fórmula oficial de PV Loja usada em Pricing.tsx
 */
export function calculateStorePrice(cmv: number, totalCfiCost: number, profitMargin: number): number {
  const totalDeductions = (totalCfiCost + profitMargin) / 100;
  if (totalDeductions >= 1) return 0;
  return cmv / (1 - totalDeductions);
}

/**
 * Fórmula oficial de PV Marketplace usada em Pricing.tsx
 */
export function calculateMarketplacePrice(
  pvLoja: number,
  feesPct: number,
  delivery: number,
  ci: number,
  coupon: number
): number {
  const denominator = 1 - feesPct / 100;
  if (denominator <= 0) return 0;
  return (pvLoja + delivery + ci + coupon) / denominator;
}

function buildMarketplaceExtrato(params: {
  channelKey: PricingChannelKey;
  label: string;
  sellingPrice: number;
  feePct: number;
  onlinePaymentPct: number;
  anticipationPct: number;
  deliveryReais: number;
  couponReais: number;
  ciReais: number;
  storePrice: number;
  cmv: number;
  totalCfiCost: number;
  profitMargin: number;
}): ChannelExtrato {
  const {
    channelKey,
    label,
    sellingPrice,
    feePct,
    onlinePaymentPct,
    anticipationPct,
    deliveryReais,
    couponReais,
    ciReais,
    storePrice,
    cmv,
    totalCfiCost,
    profitMargin,
  } = params;

  const totalFeesPct = feePct + onlinePaymentPct + anticipationPct;
  const feeReais = sellingPrice * (feePct / 100);
  const onlinePaymentReais = sellingPrice * (onlinePaymentPct / 100);
  const anticipationReais = sellingPrice * (anticipationPct / 100);
  const totalFeesReais = feeReais + onlinePaymentReais + anticipationReais;

  const netTransferToStore =
    sellingPrice > 0 ? sellingPrice - totalFeesReais - deliveryReais - couponReais - ciReais : 0;
  const cfiReais = storePrice * (totalCfiCost / 100);
  const estimatedProfitReais = netTransferToStore - cmv - cfiReais;
  const marginOnChannelPct = sellingPrice > 0 ? (estimatedProfitReais / sellingPrice) * 100 : 0;

  return {
    channelKey,
    label,
    sellingPrice,
    feePct,
    onlinePaymentPct,
    anticipationPct,
    totalFeesPct,
    feeReais,
    onlinePaymentReais,
    anticipationReais,
    totalFeesReais,
    deliveryReais,
    couponReais,
    ciReais,
    netTransferToStore,
    cmvReais: cmv,
    cfiReais,
    estimatedProfitReais,
    marginOnChannelPct,
    marginOnStorePct: profitMargin,
  };
}

/**
 * Calcula todos os indicadores de precificação do produto usando exatamente
 * as mesmas regras de fallback, herança de platformConfig e fórmulas de Pricing.tsx.
 */
export function computeProductPricingSnapshot(
  product: Product,
  cmv: number,
  totalCfiCost: number,
  platformConfig: PlatformConfig
): ProductPricingSnapshot {
  const pricing = product.pricing || {};
  const profitMargin = pricing.profitMargin !== undefined ? pricing.profitMargin : 20;
  const storePrice = calculateStorePrice(cmv, totalCfiCost, profitMargin);

  const practicedPrice = product.fixedPriceStore && product.fixedPriceStore > 0 ? product.fixedPriceStore : 0;
  const activeReferencePrice = practicedPrice > 0 ? practicedPrice : storePrice;

  const cmvPercentOnSuggested = storePrice > 0 ? (cmv / storePrice) * 100 : 0;
  const cmvPercentOnPracticed = practicedPrice > 0 ? (cmv / practicedPrice) * 100 : 0;

  const cfiReaisOnSuggested = storePrice * (totalCfiCost / 100);
  const profitReaisOnSuggested = storePrice - cmv - cfiReaisOnSuggested;

  const practicedCfiReais = practicedPrice * (totalCfiCost / 100);
  const practicedProfitReais = practicedPrice > 0 ? practicedPrice - cmv - practicedCfiReais : 0;
  const practicedProfitPct = practicedPrice > 0 ? (practicedProfitReais / practicedPrice) * 100 : 0;

  // iFood
  const ifoodFee = pricing.ifood?.fee ?? platformConfig.ifood.fee;
  const ifoodOnline = pricing.ifood?.onlinePayment ?? platformConfig.ifood.onlinePayment;
  const ifoodAntic = pricing.ifood?.anticipation ?? platformConfig.ifood.anticipation;
  const ifoodDel = pricing.ifood?.delivery ?? platformConfig.ifood.delivery;
  const ifoodCoupon = pricing.ifood?.coupon ?? 0;
  const ciVal = pricing.ifood?.ciValue ?? platformConfig.ifood.ciValue;
  const ifoodFeesPct = ifoodFee + ifoodOnline + ifoodAntic;
  // Venda direta é a mestra: sugerido marketplace deriva do praticado direto
  // (ou do sugerido direto, sem praticado) para entregar o mesmo lucro em R$.
  const ifoodPrice = calculateMarketplacePrice(activeReferencePrice, ifoodFeesPct, ifoodDel, 0, ifoodCoupon);
  const ifoodCIPrice = calculateMarketplacePrice(activeReferencePrice, ifoodFeesPct, ifoodDel, ciVal, ifoodCoupon);

  // 99Food
  const food99Fee = pricing.food99?.fee ?? platformConfig.food99.fee;
  const food99Online = pricing.food99?.onlinePayment ?? platformConfig.food99.onlinePayment;
  const food99Del = pricing.food99?.delivery ?? platformConfig.food99.delivery;
  const food99Antic = pricing.food99?.anticipation ?? platformConfig.food99.anticipation;
  const food99Coupon = pricing.food99?.coupon ?? 0;
  const food99FeesPct = food99Fee + food99Online + food99Antic;
  const food99Price = calculateMarketplacePrice(activeReferencePrice, food99FeesPct, food99Del, 0, food99Coupon);

  // Keeta
  const keetaFee = pricing.keeta?.fee ?? platformConfig.keeta.fee;
  const keetaOnline = pricing.keeta?.onlinePayment ?? platformConfig.keeta.onlinePayment;
  const keetaDel = pricing.keeta?.delivery ?? platformConfig.keeta.delivery;
  const keetaAntic = pricing.keeta?.anticipation ?? platformConfig.keeta.anticipation;
  const keetaCoupon = pricing.keeta?.coupon ?? 0;
  const keetaFeesPct = keetaFee + keetaOnline + keetaAntic;
  const keetaPrice = calculateMarketplacePrice(activeReferencePrice, keetaFeesPct, keetaDel, 0, keetaCoupon);

  const lojaExtrato: ChannelExtrato = {
    channelKey: 'loja',
    label: 'Venda na Loja',
    sellingPrice: storePrice,
    feePct: 0,
    onlinePaymentPct: 0,
    anticipationPct: 0,
    totalFeesPct: 0,
    feeReais: 0,
    onlinePaymentReais: 0,
    anticipationReais: 0,
    totalFeesReais: 0,
    deliveryReais: 0,
    couponReais: 0,
    ciReais: 0,
    netTransferToStore: storePrice,
    cmvReais: cmv,
    cfiReais: cfiReaisOnSuggested,
    estimatedProfitReais: profitReaisOnSuggested,
    marginOnChannelPct: profitMargin,
    marginOnStorePct: profitMargin,
  };

  return {
    cmv,
    totalCfiCost,
    profitMargin,
    storePrice,
    practicedPrice,
    activeReferencePrice,
    cmvPercentOnSuggested,
    cmvPercentOnPracticed,
    cfiReaisOnSuggested,
    profitReaisOnSuggested,
    practicedCfiReais,
    practicedProfitReais,
    practicedProfitPct,
    lojaExtrato,
    ifood: {
      fee: ifoodFee,
      onlinePayment: ifoodOnline,
      anticipation: ifoodAntic,
      delivery: ifoodDel,
      coupon: ifoodCoupon,
      ciValue: ciVal,
      feesPct: ifoodFeesPct,
      price: ifoodPrice,
      ciPrice: ifoodCIPrice,
      extrato: buildMarketplaceExtrato({
        channelKey: 'ifood',
        label: 'iFood Padrão',
        sellingPrice: ifoodPrice,
        feePct: ifoodFee,
        onlinePaymentPct: ifoodOnline,
        anticipationPct: ifoodAntic,
        deliveryReais: ifoodDel,
        couponReais: ifoodCoupon,
        ciReais: 0,
        storePrice: activeReferencePrice,
        cmv,
        totalCfiCost,
        profitMargin: practicedPrice > 0 ? practicedProfitPct : profitMargin,
      }),
      extratoCi: buildMarketplaceExtrato({
        channelKey: 'ifood',
        label: 'iFood com Cupom Inteligente (CI)',
        sellingPrice: ifoodCIPrice,
        feePct: ifoodFee,
        onlinePaymentPct: ifoodOnline,
        anticipationPct: ifoodAntic,
        deliveryReais: ifoodDel,
        couponReais: ifoodCoupon,
        ciReais: ciVal,
        storePrice: activeReferencePrice,
        cmv,
        totalCfiCost,
        profitMargin: practicedPrice > 0 ? practicedProfitPct : profitMargin,
      }),
    },
    food99: {
      fee: food99Fee,
      onlinePayment: food99Online,
      anticipation: food99Antic,
      delivery: food99Del,
      coupon: food99Coupon,
      feesPct: food99FeesPct,
      price: food99Price,
      extrato: buildMarketplaceExtrato({
        channelKey: 'food99',
        label: '99Food',
        sellingPrice: food99Price,
        feePct: food99Fee,
        onlinePaymentPct: food99Online,
        anticipationPct: food99Antic,
        deliveryReais: food99Del,
        couponReais: food99Coupon,
        ciReais: 0,
        storePrice: activeReferencePrice,
        cmv,
        totalCfiCost,
        profitMargin: practicedPrice > 0 ? practicedProfitPct : profitMargin,
      }),
    },
    keeta: {
      fee: keetaFee,
      onlinePayment: keetaOnline,
      anticipation: keetaAntic,
      delivery: keetaDel,
      coupon: keetaCoupon,
      feesPct: keetaFeesPct,
      price: keetaPrice,
      extrato: buildMarketplaceExtrato({
        channelKey: 'keeta',
        label: 'Keeta',
        sellingPrice: keetaPrice,
        feePct: keetaFee,
        onlinePaymentPct: keetaOnline,
        anticipationPct: keetaAntic,
        deliveryReais: keetaDel,
        couponReais: keetaCoupon,
        ciReais: 0,
        storePrice: activeReferencePrice,
        cmv,
        totalCfiCost,
        profitMargin: practicedPrice > 0 ? practicedProfitPct : profitMargin,
      }),
    },
  };
}

/**
 * Classificação objetiva de saúde financeira do produto para indicadores visuais.
 */
export function getProductFinancialHealth(snapshot: ProductPricingSnapshot): {
  status: 'healthy' | 'warning' | 'danger' | 'incomplete';
  label: string;
  description: string;
} {
  if (snapshot.cmv <= 0) {
    return {
      status: 'incomplete',
      label: 'Sem ficha técnica',
      description: 'Cadastre insumos na Ficha Técnica para calcular o CMV.',
    };
  }

  const refCmvPct =
    snapshot.practicedPrice > 0 ? snapshot.cmvPercentOnPracticed : snapshot.cmvPercentOnSuggested;
  const refMarginPct =
    snapshot.practicedPrice > 0 ? snapshot.practicedProfitPct : snapshot.profitMargin;

  if (snapshot.storePrice <= 0 || refMarginPct < 0 || refCmvPct > 42) {
    return {
      status: 'danger',
      label: 'Margem crítica',
      description:
        snapshot.storePrice <= 0
          ? 'A soma de CFI e margem atingiu 100% ou mais.'
          : 'CMV muito alto ou prejuízo no preço atual.',
    };
  }

  if (refCmvPct > 35 || refMarginPct < 15) {
    return {
      status: 'warning',
      label: 'Atenção',
      description: 'CMV acima de 35% ou margem líquida abaixo de 15%.',
    };
  }

  return {
    status: 'healthy',
    label: 'Saudável',
    description: 'CMV equilibrado e margem positiva preservada.',
  };
}

const PACKAGING_KEYWORDS = ['embalag', 'saco', 'kraft', 'caixa', 'isopor', 'pote', 'papel acoplado', 'etiqueta', 'descart'];

export function buildProductComposition(
  product: Product,
  ingredients: Ingredient[],
  ingredientCategories: IngredientCategory[],
  getIngredientRealCost: (ing: Ingredient) => number,
  totalCmv: number
): ProductCompositionSummary {
  const items: ProductCompositionItem[] = [];
  let ingredientsSubtotal = 0;
  let packagingSubtotal = 0;

  const resolvedYield = resolveProductYield(product);

  (product.ingredients || []).forEach(pi => {
    const ing = ingredients.find(i => i.id === pi.ingredientId);
    if (!ing) return;

    const conversion = convertRecipeQuantity(pi.quantity, pi.recipeUnit, ing.unit);
    const isLineValid = conversion.isCompatible && resolvedYield.isValid;
    const normalizedQuantity = isLineValid ? conversion.convertedQuantity / resolvedYield.divisor : 0;
    const unitRealCost = getIngredientRealCost(ing);
    const subtotal = isLineValid ? unitRealCost * normalizedQuantity : 0;
    const cat = ingredientCategories.find(c => c.id === ing.categoryId);
    const catName = cat?.name || '';

    const normalizedCat = catName.toLowerCase();
    const normalizedName = ing.name.toLowerCase();
    const isPackaging =
      normalizedCat.includes('embalag') ||
      normalizedCat.includes('descart') ||
      PACKAGING_KEYWORDS.some(k => normalizedName.includes(k));

    if (isLineValid) {
      if (isPackaging) {
        packagingSubtotal += subtotal;
      } else {
        ingredientsSubtotal += subtotal;
      }
    }

    items.push({
      ingredientId: ing.id,
      name: ing.name,
      unit: ing.unit,
      quantity: normalizedQuantity,
      unitRealCost,
      subtotal,
      percentOfCmv: totalCmv > 0 ? (subtotal / totalCmv) * 100 : 0,
      isPackaging,
      categoryName: catName || (isPackaging ? 'Embalagem' : 'Insumo'),
    });
  });

  items.sort((a, b) => b.subtotal - a.subtotal);

  return {
    items,
    ingredientsSubtotal,
    packagingSubtotal,
    totalCmv,
  };
}
