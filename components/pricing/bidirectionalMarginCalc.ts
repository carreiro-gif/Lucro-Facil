import { PricingChannelKey } from './pricingCalc';
import {
  PromoType,
  SimulationResult,
  solvePriceForTargetProfitPercent,
  solvePriceForTargetProfitReais,
} from './pricingSimulation';

export type BidirectionalEditSource = 'margin' | 'price' | 'profit_reais' | 'external';

export type MarginBasis = 'sale_price' | 'net_transfer';

export const BIDIRECTIONAL_SLIDER_MIN = 0;
export const BIDIRECTIONAL_SLIDER_MAX = 100;

export interface BidirectionalMarginSnapshot {
  marginBasis: MarginBasis;
  marginBasisLabel: string;
  sellingPrice: number;
  suggestedTablePrice: number;
  practicedSavedPrice: number;
  cmvReais: number;
  cmvPct: number;
  cfiReais: number;
  cfiPct: number;
  profitReais: number;
  obtainedMarginPct: number;
  desiredMarginPct: number;
  marginDeltaPP: number;
  sliderVisualValue: number;
  isSliderOutOfVisualRange: boolean;
  sliderRangeNotice: string | null;
  maxTheoreticalMarginPct: number;
  isDesiredMarginFeasible: boolean;
  infeasibilityReason: string | null;
  deltaStatus: 'on_target' | 'above_target' | 'below_target' | 'loss' | 'infeasible';
  deltaStatusLabel: string;
}

export interface BidirectionalMarginUpdateResult {
  activeSource: BidirectionalEditSource;
  desiredMarginPct: number;
  nextSimulatedPrice: number | null;
  isFeasible: boolean;
  errorMessage: string | null;
}

function getEffectiveMarginBasis(
  sim: SimulationResult,
  explicitBasis?: MarginBasis
): MarginBasis {
  if (explicitBasis) return explicitBasis;
  if (sim.channel === 'food99' && sim.food99?.profitPctBasis === 'on_net_transfer') {
    return 'net_transfer';
  }
  if (sim.channel === 'keeta' && sim.keeta?.profitPctBasis === 'on_net_transfer') {
    return 'net_transfer';
  }
  return 'sale_price';
}

function buildMarginBasisLabel(
  sim: SimulationResult,
  marginBasis: MarginBasis,
  channelOverride?: PricingChannelKey,
  promoTypeOverride?: PromoType
): string {
  const channel = channelOverride ?? sim.channel;
  const promoType = promoTypeOverride ?? sim.promoType;

  if (marginBasis === 'net_transfer') {
    if (channel === 'food99') {
      return 'Base: % sobre repasse líquido (99Food)';
    }
    if (channel === 'keeta') {
      return 'Base: % sobre repasse líquido (Keeta)';
    }
    return 'Base: % sobre repasse líquido';
  }

  if (channel === 'ifood' && promoType === 'ifood_hits') {
    return 'Base: % sobre preço de cadastro (iFood Hits · faixas descontínuas)';
  }
  if (channel === 'ifood') {
    return 'Base: % sobre o preço de venda (iFood)';
  }
  if (channel === 'food99') {
    return 'Base: % sobre o preço de cardápio (99Food)';
  }
  if (channel === 'keeta') {
    return 'Base: % sobre o preço de cardápio (Keeta)';
  }
  return 'Base: % sobre o preço de venda (Venda Direta)';
}

/**
 * Limita apenas a posição visual do thumb do slider entre 0% e 100%,
 * preservando integralmente o valor numérico real fora dessa faixa.
 */
export function clampSliderVisualMargin(marginPct: number): number {
  if (!Number.isFinite(marginPct)) return BIDIRECTIONAL_SLIDER_MIN;
  return Math.min(
    BIDIRECTIONAL_SLIDER_MAX,
    Math.max(BIDIRECTIONAL_SLIDER_MIN, marginPct)
  );
}

/**
 * Margem teórica máxima possível antes que os percentuais consumam 100% da base selecionada.
 */
export function computeMaxTheoreticalMarginPct(
  sim: SimulationResult,
  explicitBasis?: MarginBasis
): number {
  const basis = getEffectiveMarginBasis(sim, explicitBasis);
  const kCfi = 1 - sim.totalCfiCostPct / 100;

  if (basis === 'net_transfer') {
    const maxPct = kCfi * 100;
    return Number.isFinite(maxPct) ? maxPct : 0;
  }

  const kApp = 1 - sim.totalMarketplaceFeesPct / 100;
  const maxPct = kApp * kCfi * 100;
  return Number.isFinite(maxPct) ? maxPct : 0;
}

/**
 * Valida se uma margem desejada é matematicamente atingível no motor oficial.
 */
export function validateDesiredMarginForSimulation(
  sim: SimulationResult,
  desiredMarginPct: number,
  explicitBasis?: MarginBasis
): { valid: boolean; reason: string | null; maxTheoreticalMarginPct: number } {
  const basis = getEffectiveMarginBasis(sim, explicitBasis);
  const maxTheoreticalMarginPct = computeMaxTheoreticalMarginPct(sim, basis);

  if (!Number.isFinite(desiredMarginPct)) {
    return {
      valid: false,
      reason: 'Informe uma margem numérica válida.',
      maxTheoreticalMarginPct,
    };
  }

  if (desiredMarginPct <= -100) {
    return {
      valid: false,
      reason: 'Margem desejada deve ser maior que -100%.',
      maxTheoreticalMarginPct,
    };
  }

  const isComplexChannel =
    (sim.channel === 'ifood' && sim.promoType === 'ifood_hits') ||
    sim.channel === 'food99' ||
    sim.channel === 'keeta';

  if (isComplexChannel) {
    const solved = solvePriceForTargetProfitPercent(sim, desiredMarginPct);
    if (solved === null || !Number.isFinite(solved) || solved < 0) {
      const cfiLabel = sim.totalCfiCostPct.toFixed(2).replace('.', ',');
      const desiredLabel = desiredMarginPct.toFixed(2).replace('.', ',');
      const maxLabel = Math.max(0, maxTheoreticalMarginPct - 0.01)
        .toFixed(2)
        .replace('.', ',');
      return {
        valid: false,
        reason:
          sim.channel === 'ifood' && sim.promoType === 'ifood_hits'
            ? `Inviável nas faixas do iFood Hits: CFI (${cfiLabel}%), taxas do canal e cupom automático impedem atingir ${desiredLabel}% de margem.`
            : `Inviável matematicamente: CFI (${cfiLabel}%) + taxas do canal + margem desejada (${desiredLabel}%) excedem o limite possível (${maxLabel}%).`,
        maxTheoreticalMarginPct,
      };
    }

    return {
      valid: true,
      reason: null,
      maxTheoreticalMarginPct,
    };
  }

  const kCfi = 1 - sim.totalCfiCostPct / 100;
  const kApp = 1 - sim.totalMarketplaceFeesPct / 100;
  const denominator =
    basis === 'net_transfer'
      ? kCfi - desiredMarginPct / 100
      : kApp * kCfi - desiredMarginPct / 100;

  if (denominator <= 0) {
    const cfiLabel = sim.totalCfiCostPct.toFixed(2).replace('.', ',');
    const desiredLabel = desiredMarginPct.toFixed(2).replace('.', ',');
    const maxLabel = Math.max(0, maxTheoreticalMarginPct - 0.01)
      .toFixed(2)
      .replace('.', ',');
    return {
      valid: false,
      reason: `Inviável matematicamente: CFI (${cfiLabel}%) + margem desejada (${desiredLabel}%) soma 100% ou mais do preço. Máximo teórico abaixo de ${maxLabel}%.`,
      maxTheoreticalMarginPct,
    };
  }

  return {
    valid: true,
    reason: null,
    maxTheoreticalMarginPct,
  };
}

/**
 * Aplica alteração originada pela Margem Desejada (slider ou campo numérico)
 * delegando o cálculo do preço ao motor oficial `solvePriceForTargetProfitPercent`.
 */
export function applyDesiredMarginEdit(
  sim: SimulationResult,
  rawDesiredMarginPct: number,
  explicitBasis?: MarginBasis
): BidirectionalMarginUpdateResult {
  const desiredMarginPct = Number.isFinite(rawDesiredMarginPct) ? rawDesiredMarginPct : 0;
  const validation = validateDesiredMarginForSimulation(sim, desiredMarginPct, explicitBasis);

  if (!validation.valid) {
    return {
      activeSource: 'margin',
      desiredMarginPct,
      nextSimulatedPrice: null,
      isFeasible: false,
      errorMessage: validation.reason,
    };
  }

  const solvedPrice = solvePriceForTargetProfitPercent(sim, desiredMarginPct);
  if (solvedPrice === null || !Number.isFinite(solvedPrice) || solvedPrice < 0) {
    return {
      activeSource: 'margin',
      desiredMarginPct,
      nextSimulatedPrice: null,
      isFeasible: false,
      errorMessage:
        'Não foi possível calcular um preço viável para essa combinação de custos e margem.',
    };
  }

  return {
    activeSource: 'margin',
    desiredMarginPct,
    nextSimulatedPrice: solvedPrice,
    isFeasible: true,
    errorMessage: null,
  };
}

/**
 * Aplica alteração originada pelo Preço de Venda (campo numérico ou steppers),
 * preservando centavos sem arredondamento prematuro e sem sobrescrever preço praticado.
 */
export function applySellingPriceEdit(
  rawSellingPrice: number,
  currentDesiredMarginPct: number
): BidirectionalMarginUpdateResult {
  const safePrice =
    Number.isFinite(rawSellingPrice) && rawSellingPrice >= 0 ? rawSellingPrice : 0;

  return {
    activeSource: 'price',
    desiredMarginPct: currentDesiredMarginPct,
    nextSimulatedPrice: safePrice,
    isFeasible: true,
    errorMessage: null,
  };
}

/**
 * Aplica alteração originada pelo Lucro em Reais (R$)
 * delegando o cálculo do preço ao motor oficial `solvePriceForTargetProfitReais`.
 */
export function applyProfitReaisEdit(
  sim: SimulationResult,
  rawTargetProfitReais: number,
  currentDesiredMarginPct: number
): BidirectionalMarginUpdateResult {
  const safeTargetReais = Number.isFinite(rawTargetProfitReais)
    ? rawTargetProfitReais
    : 0;
  const solvedPrice = solvePriceForTargetProfitReais(sim, safeTargetReais);

  if (solvedPrice === null || !Number.isFinite(solvedPrice) || solvedPrice < 0) {
    return {
      activeSource: 'profit_reais',
      desiredMarginPct: currentDesiredMarginPct,
      nextSimulatedPrice: null,
      isFeasible: false,
      errorMessage:
        'Não foi possível atingir esse lucro em reais com a estrutura atual de CFI.',
    };
  }

  return {
    activeSource: 'profit_reais',
    desiredMarginPct: currentDesiredMarginPct,
    nextSimulatedPrice: solvedPrice,
    isFeasible: true,
    errorMessage: null,
  };
}

/**
 * Monta o retrato completo sincronizado exibido pelo controle bidirecional.
 */
export function buildBidirectionalMarginSnapshot(params: {
  simulation: SimulationResult;
  desiredMarginPct: number;
  activeSource: BidirectionalEditSource;
  marginBasis?: MarginBasis;
  infeasibilityReason?: string | null;
  practicedSavedPriceOverride?: number;
  channel?: PricingChannelKey;
  promoType?: PromoType;
}): BidirectionalMarginSnapshot {
  const {
    simulation,
    desiredMarginPct,
    activeSource,
    marginBasis: explicitBasis,
    infeasibilityReason = null,
    practicedSavedPriceOverride,
    channel,
    promoType,
  } = params;

  const marginBasis = getEffectiveMarginBasis(simulation, explicitBasis);
  const sellingPrice = simulation.productPrice;
  const obtainedMarginPct =
    marginBasis === 'net_transfer'
      ? simulation.channel === 'food99' && simulation.food99
        ? simulation.food99.profitPctOnNetTransfer
        : simulation.channel === 'keeta' && simulation.keeta
        ? simulation.keeta.profitPctOnNetTransfer
        : simulation.netTransferToStore > 0
        ? (simulation.profitReais / simulation.netTransferToStore) * 100
        : 0
      : simulation.profitPctOnPrice;

  const validation = validateDesiredMarginForSimulation(
    simulation,
    desiredMarginPct,
    marginBasis
  );
  const effectiveInfeasibleReason =
    infeasibilityReason || (!validation.valid ? validation.reason : null);
  const isDesiredMarginFeasible = validation.valid && !infeasibilityReason;

  const marginDeltaPP = obtainedMarginPct - desiredMarginPct;
  const activeVisualMargin =
    activeSource === 'margin' ? desiredMarginPct : obtainedMarginPct;
  const sliderVisualValue = clampSliderVisualMargin(activeVisualMargin);
  const isSliderOutOfVisualRange =
    activeVisualMargin < BIDIRECTIONAL_SLIDER_MIN ||
    activeVisualMargin > BIDIRECTIONAL_SLIDER_MAX;

  let sliderRangeNotice: string | null = null;
  if (activeVisualMargin < BIDIRECTIONAL_SLIDER_MIN) {
    sliderRangeNotice = `Escala visual do slider limitada a 0%–100% · Margem atual em ${activeVisualMargin
      .toFixed(2)
      .replace('.', ',')}% (negativa).`;
  } else if (activeVisualMargin > BIDIRECTIONAL_SLIDER_MAX) {
    sliderRangeNotice = `Escala visual do slider limitada a 0%–100% · Valor real preservado em ${activeVisualMargin
      .toFixed(2)
      .replace('.', ',')}%.`;
  }

  let deltaStatus: BidirectionalMarginSnapshot['deltaStatus'] = 'on_target';
  let deltaStatusLabel = 'Na margem desejada';

  if (!isDesiredMarginFeasible) {
    deltaStatus = 'infeasible';
    deltaStatusLabel = 'Margem inviável';
  } else if (sellingPrice <= 0) {
    deltaStatus = 'loss';
    deltaStatusLabel = 'Preço zerado (sem receita)';
  } else if (simulation.profitReais < -0.005 || obtainedMarginPct < -0.05) {
    deltaStatus = 'loss';
    deltaStatusLabel = 'Prejuízo operacional';
  } else if (Math.abs(marginDeltaPP) <= 0.15) {
    deltaStatus = 'on_target';
    deltaStatusLabel = 'Alinhado à meta desejada';
  } else if (marginDeltaPP > 0.15) {
    deltaStatus = 'above_target';
    deltaStatusLabel = 'Acima da margem desejada';
  } else {
    deltaStatus = 'below_target';
    deltaStatusLabel = 'Abaixo da margem desejada';
  }

  const practicedSavedPrice =
    practicedSavedPriceOverride !== undefined
      ? practicedSavedPriceOverride
      : simulation.practicedStorePrice;

  return {
    marginBasis,
    marginBasisLabel: buildMarginBasisLabel(simulation, marginBasis, channel, promoType),
    sellingPrice,
    suggestedTablePrice: simulation.officialChannelPrice,
    practicedSavedPrice,
    cmvReais: simulation.cmvReais,
    cmvPct: simulation.cmvPctOnPrice,
    cfiReais: simulation.cfiReais,
    cfiPct: simulation.cfiPctOnPrice,
    profitReais: simulation.profitReais,
    obtainedMarginPct,
    desiredMarginPct,
    marginDeltaPP,
    sliderVisualValue,
    isSliderOutOfVisualRange,
    sliderRangeNotice,
    maxTheoreticalMarginPct: validation.maxTheoreticalMarginPct,
    isDesiredMarginFeasible,
    infeasibilityReason: effectiveInfeasibleReason,
    deltaStatus,
    deltaStatusLabel,
  };
}
