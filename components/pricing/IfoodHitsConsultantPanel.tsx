import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bike,
  Check,
  CheckCircle2,
  Info,
  Minus,
  Plus,
  RotateCcw,
  ShieldAlert,
  TrendingUp,
  Truck,
} from 'lucide-react';
import { formatMoney, formatPercent } from '../../constants';
import { ChannelTheme, UNSELECTED_OPTION_CLASS } from './channelTheme';
import { ProductPricingSnapshot } from './pricingCalc';
import {
  ChannelSimOptions,
  SimulationResult,
  applyRecommendedDeliveryFee,
} from './pricingSimulation';
import {
  HitsFreightMode,
  HitsProfitGoalMode,
  IFOOD_HITS_FREIGHT_SUBSIDY_CAP,
} from './ifoodHitsCalc';
import { SyncedNumberInput } from './SyncedNumberInput';

interface IfoodHitsConsultantPanelProps {
  snapshot: ProductPricingSnapshot;
  options: ChannelSimOptions;
  simulation: SimulationResult;
  theme: ChannelTheme;
  targetMarginPct: number;
  onUpdateOptions: (updater: (prev: ChannelSimOptions) => ChannelSimOptions) => void;
  onExitHits: () => void;
}

export const IfoodHitsConsultantPanel: React.FC<IfoodHitsConsultantPanelProps> = ({
  snapshot,
  options,
  simulation,
  theme,
  targetMarginPct,
  onUpdateOptions,
  onExitHits,
}) => {
  const hits = simulation.hits;
  if (!hits) return null;

  const isPartner = simulation.deliveryMode === 'partner';
  const baseStoreProfit = hits.storeReferenceProfitReais;
  const positiveRecoveryTarget =
    snapshot.profitReaisOnSuggested > 0.005
      ? snapshot.profitReaisOnSuggested
      : Math.max(0, Number((hits.storeReferencePrice * (targetMarginPct / 100)).toFixed(2)));
  const activeGoalMode = hits.profitGoalMode;
  const isManualPrice = options.simulatedProductPrice !== null;

  const selectGoalMode = (mode: HitsProfitGoalMode, targetVal?: number) => {
    onUpdateOptions((prev) => ({
      ...prev,
      simulatedProductPrice: null,
      hitsProfitGoalMode: mode,
      hitsTargetProfitPct:
        mode === 'custom_pct' && targetVal !== undefined
          ? targetVal
          : mode === 'same_store_pct'
          ? targetMarginPct
          : prev.hitsTargetProfitPct ?? targetMarginPct,
      hitsTargetProfitReais:
        mode === 'custom_reais' && targetVal !== undefined
          ? targetVal
          : mode === 'preserve_store_reais'
          ? Number((baseStoreProfit > 0 ? baseStoreProfit : positiveRecoveryTarget).toFixed(2))
          : prev.hitsTargetProfitReais ?? Number(Math.max(0, positiveRecoveryTarget).toFixed(2)),
    }));
  };

  const quickAdjustProfitReais = (delta: number) => {
    const base =
      activeGoalMode === 'custom_reais'
        ? options.hitsTargetProfitReais ?? simulation.profitReais
        : simulation.profitReais;
    const next = Math.max(0, Number((base + delta).toFixed(2)));
    onUpdateOptions((prev) => ({
      ...prev,
      simulatedProductPrice: null,
      hitsProfitGoalMode: 'custom_reais',
      hitsTargetProfitReais: next,
    }));
  };

  const quickAdjustProfitPct = (delta: number) => {
    const base =
      activeGoalMode === 'custom_pct'
        ? options.hitsTargetProfitPct ?? simulation.profitPctOnPrice
        : simulation.profitPctOnPrice;
    const next = Math.min(90, Math.max(1, Number((base + delta).toFixed(1))));
    onUpdateOptions((prev) => ({
      ...prev,
      simulatedProductPrice: null,
      hitsProfitGoalMode: 'custom_pct',
      hitsTargetProfitPct: next,
    }));
  };

  const handleManualPriceChange = (val: number) => {
    onUpdateOptions((prev) => ({
      ...prev,
      simulatedProductPrice: Math.max(0, Number(val.toFixed(2))),
      hitsProfitGoalMode: 'manual_price',
    }));
  };

  const consultantToneClasses =
    hits.deliveryConsultant.status === 'prejuizo_frete'
      ? 'border-red-200 dark:border-red-900/60 bg-red-50/60 dark:bg-red-950/20'
      : hits.deliveryConsultant.status === 'atencao'
      ? 'border-amber-200 dark:border-amber-800/60 bg-amber-50/60 dark:bg-amber-950/20'
      : 'border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/60 dark:bg-emerald-950/20';

  return (
    <div className="space-y-6" data-testid="ifood-hits-consultant-panel">
      {/* 1. RESULTADO PRINCIPAL — RECOMENDAÇÃO AUTOMÁTICA */}
      <div
        data-testid="hits-main-recommendation"
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-bold text-[#C8102E] dark:text-red-400">iFood Hits Ativo</span>
              <span aria-hidden="true">·</span>
              <span>Cálculo automático por faixas e teto de R$ 6,99</span>
            </div>
            <h5 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              {!hits.hasViableSolution
                ? 'Ajuste a meta para encontrar um preço viável no iFood Hits'
                : hits.isEstimateOnly
                ? `Estimativa preliminar no iFood Hits: ${formatMoney(hits.registrationPrice)}`
                : isManualPrice
                ? `Simulando preço manual de ${formatMoney(hits.registrationPrice)} no iFood Hits`
                : hits.storeReferenceStatus !== 'profit' && activeGoalMode === 'preserve_store_reais'
                ? `Ponto de equilíbrio no iFood Hits: ${formatMoney(hits.registrationPrice)}`
                : `Seu preço recomendado no iFood é ${formatMoney(hits.registrationPrice)}`}
            </h5>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {hits.hasAutomaticBracket
                ? `O Hits aplicará automaticamente um cupom de ${formatMoney(hits.automaticDiscount)} (${hits.bracketLabel}) e o cliente pagará ${formatMoney(hits.productAfterDiscount)} pelo produto.`
                : 'Informe um preço ou meta para aplicar o cupom automático do programa.'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isManualPrice && hits.recommendedRegistrationPrice !== null && (
              <button
                type="button"
                onClick={() => selectGoalMode('preserve_store_reais')}
                className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${theme.softBadgeClass}`}
              >
                <RotateCcw size={13} />
                <span>Usar recomendado ({formatMoney(hits.recommendedRegistrationPrice)})</span>
              </button>
            )}
            <button
              type="button"
              onClick={onExitHits}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer transition-colors"
            >
              Sair do iFood Hits
            </button>
          </div>
        </div>

        {/* 6 Indicadores principais separados sem ambiguidade */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 tabular-nums">
          <div className="rounded-xl border border-red-200 dark:border-red-900/50 bg-white dark:bg-slate-900 p-3">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
              Cadastrar no iFood
            </span>
            <strong className="text-lg font-bold text-[#C8102E] dark:text-red-400 block mt-0.5">
              {formatMoney(hits.registrationPrice)}
            </strong>
            <span className="text-[11px] text-slate-400 block">Preço de cardápio</span>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
              Cupom automático
            </span>
            <strong className="text-lg font-bold text-slate-900 dark:text-white block mt-0.5">
              − {formatMoney(hits.automaticDiscount)}
            </strong>
            <span className="text-[11px] text-slate-400 block truncate">
              {hits.bracketLabel ?? 'Sem faixa'}
            </span>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
              Cliente paga (produto)
            </span>
            <strong className="text-lg font-bold text-slate-900 dark:text-white block mt-0.5">
              {formatMoney(hits.productAfterDiscount)}
            </strong>
            <span className="text-[11px] text-slate-400 block">Base das taxas iFood</span>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
              Frete pago pelo cliente
            </span>
            <strong className="text-lg font-bold text-slate-900 dark:text-white block mt-0.5">
              {formatMoney(hits.customerFreightPaidPerOrder)}
            </strong>
            <span className="text-[11px] text-slate-400 block">
              {hits.customerFreightPaidPerOrder > 0 ? 'Excedente ao teto R$ 6,99' : 'Grátis no pedido'}
            </span>
          </div>

          <div className="col-span-2 sm:col-span-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
              Lucro líquido previsto
            </span>
            <strong
              className={`text-lg font-bold block mt-0.5 ${
                simulation.profitReais >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-red-600 dark:text-red-400'
              }`}
            >
              {formatMoney(simulation.profitReais)}
            </strong>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
              {formatPercent(simulation.profitPctOnPrice)} s/ iFood · {formatPercent(simulation.profitPctOnStoreBase)} s/ loja
            </span>
          </div>
        </div>

        {/* Saldo positivo de frete separado do lucro do produto */}
        {hits.freightSurplusPerOrder > 0 && (
          <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
            <Info size={14} className="shrink-0 mt-0.5" />
            <span>
              <strong>Saldo positivo de frete separado:</strong> +{formatMoney(hits.freightSurplusPerOrder)} por pedido (+{formatMoney(hits.freightSurplusReais)}/item) porque a taxa cobrada supera o custo do entregador. Esse valor não foi somado ao lucro do produto ({formatMoney(simulation.profitReais)}).
            </span>
          </div>
        )}

        {/* Alertas inteligentes em tempo real */}
        {!hits.hasViableSolution && hits.infeasibleSolutionMessage && (
          <div
            data-testid="hits-infeasible-alert"
            className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-800 dark:text-red-200 flex items-start gap-2"
          >
            <AlertTriangle size={14} className="shrink-0 mt-0.5" />
            <span>{hits.infeasibleSolutionMessage}</span>
          </div>
        )}

        {hits.isEstimateOnly && hits.missingContractualData.length > 0 && (
          <div
            data-testid="hits-missing-contractual-alert"
            className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-3 text-xs text-amber-950 dark:text-amber-200 space-y-1.5"
          >
            <div className="flex items-start gap-2 font-bold">
              <AlertTriangle size={14} className="shrink-0 mt-0.5 text-amber-700 dark:text-amber-400" />
              <span>
                Simulação exibida apenas como estimativa preliminar — faltam dados contratuais ou operacionais indispensáveis:
              </span>
            </div>
            <ul className="list-disc pl-6 space-y-0.5">
              {hits.missingContractualData.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
            <p className="text-[11px] text-amber-800 dark:text-amber-300">
              Abra <strong>Parâmetros oficiais salvos</strong> abaixo ou configure a modalidade de entrega para obter recomendação definitiva.
            </p>
          </div>
        )}

        {hits.storeReferenceStatus !== 'profit' && hits.storeLossAlert && (
          <div
            data-testid="hits-store-loss-alert"
            className={`rounded-xl border px-3.5 py-3 text-xs flex flex-wrap items-center justify-between gap-3 ${
              hits.storeReferenceStatus === 'loss'
                ? 'border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200'
                : 'border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-950 dark:text-amber-200'
            }`}
          >
            <div className="flex items-start gap-2 min-w-0 flex-1">
              <AlertTriangle size={15} className="shrink-0 mt-0.5" />
              <span>{hits.storeLossAlert}</span>
            </div>
            {hits.recoveryRegistrationPrice !== null && positiveRecoveryTarget > 0.005 && (
              <button
                type="button"
                onClick={() => selectGoalMode('custom_reais', Number(positiveRecoveryTarget.toFixed(2)))}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                Recuperar margem ({formatMoney(hits.recoveryRegistrationPrice)})
              </button>
            )}
          </div>
        )}

        {hits.eligibilityAlert && (
          <div
            data-testid="hits-eligibility-alert"
            className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2"
          >
            <Info size={14} className="shrink-0 mt-0.5" />
            <span>{hits.eligibilityAlert}</span>
          </div>
        )}

        {hits.commercialComparison.isBelowStorePrice && hits.commercialComparison.alertMessage && (
          <div
            data-testid="hits-commercial-protection-alert"
            className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-3 text-xs text-amber-950 dark:text-amber-200 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2 min-w-0 flex-1">
              <ShieldAlert size={15} className="shrink-0 mt-0.5 text-amber-700 dark:text-amber-400" />
              <span>{hits.commercialComparison.alertMessage}</span>
            </div>
            {hits.commercialComparison.recommendedFloorRegistrationPrice !== null && (
              <button
                type="button"
                onClick={() =>
                  handleManualPriceChange(
                    hits.commercialComparison.recommendedFloorRegistrationPrice as number
                  )
                }
                className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                Ajustar para {formatMoney(hits.commercialComparison.recommendedFloorRegistrationPrice)}
              </button>
            )}
          </div>
        )}
      </div>

      {/* 2. OPÇÕES DE LUCRATIVIDADE + PREÇO MANUAL */}
      <div
        data-testid="hits-profit-goal-controls"
        className="space-y-4 pt-4 border-t border-slate-100 dark:border-slate-800"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <TrendingUp size={14} className={theme.accentTextClass} />
            <span>Como você quer definir o lucro no iFood Hits?</span>
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            Referência na loja ({hits.storeReferenceSource === 'practiced' ? 'praticado' : 'sugerido'}):{' '}
            {formatMoney(hits.storeReferencePrice)}{' '}
            {hits.storeReferenceStatus === 'loss'
              ? `(prejuízo ${formatMoney(baseStoreProfit)})`
              : hits.storeReferenceStatus === 'breakeven'
              ? '(equilíbrio R$ 0,00)'
              : `(lucro ${formatMoney(baseStoreProfit)})`}
          </span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
          <button
            type="button"
            onClick={() => selectGoalMode('preserve_store_reais')}
            className={`min-h-[48px] px-3 py-2 rounded-xl border text-left transition-all cursor-pointer ${
              activeGoalMode === 'preserve_store_reais'
                ? theme.selectedButtonClass
                : UNSELECTED_OPTION_CLASS
            }`}
          >
            <div className="text-xs font-bold leading-tight">
              {hits.storeReferenceStatus === 'profit'
                ? 'Mesmo lucro da loja'
                : 'Ponto de equilíbrio'}
            </div>
            <div
              className={`text-[11px] mt-0.5 tabular-nums ${
                activeGoalMode === 'preserve_store_reais'
                  ? theme.activeSubtext
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {hits.storeReferenceStatus === 'profit'
                ? `Preserva ${formatMoney(baseStoreProfit)}/un.`
                : hits.storeReferenceStatus === 'loss'
                ? `Zera perda (loja: ${formatMoney(baseStoreProfit)})`
                : 'Empate R$ 0,00 (sem lucro)'}
            </div>
          </button>

          <button
            type="button"
            onClick={() => selectGoalMode('same_store_pct')}
            className={`min-h-[48px] px-3 py-2 rounded-xl border text-left transition-all cursor-pointer ${
              activeGoalMode === 'same_store_pct'
                ? theme.selectedButtonClass
                : UNSELECTED_OPTION_CLASS
            }`}
          >
            <div className="text-xs font-bold leading-tight">Mesmo % da loja</div>
            <div
              className={`text-[11px] mt-0.5 tabular-nums ${
                activeGoalMode === 'same_store_pct'
                  ? theme.activeSubtext
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {formatPercent(targetMarginPct)} sobre preço iFood
            </div>
          </button>

          <button
            type="button"
            onClick={() => selectGoalMode('custom_pct')}
            className={`min-h-[48px] px-3 py-2 rounded-xl border text-left transition-all cursor-pointer ${
              activeGoalMode === 'custom_pct'
                ? theme.selectedButtonClass
                : UNSELECTED_OPTION_CLASS
            }`}
          >
            <div className="text-xs font-bold leading-tight">Meta % personalizada</div>
            <div
              className={`text-[11px] mt-0.5 tabular-nums ${
                activeGoalMode === 'custom_pct'
                  ? theme.activeSubtext
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Definir margem no Hits
            </div>
          </button>

          <button
            type="button"
            onClick={() => selectGoalMode('custom_reais')}
            className={`min-h-[48px] px-3 py-2 rounded-xl border text-left transition-all cursor-pointer ${
              activeGoalMode === 'custom_reais'
                ? theme.selectedButtonClass
                : UNSELECTED_OPTION_CLASS
            }`}
          >
            <div className="text-xs font-bold leading-tight">Meta em R$ / unidade</div>
            <div
              className={`text-[11px] mt-0.5 tabular-nums ${
                activeGoalMode === 'custom_reais'
                  ? theme.activeSubtext
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Definir ganho fixo em R$
            </div>
          </button>
        </div>

        {/* Controles ativos de meta e ajuste rápido */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
          <div className="lg:col-span-5 space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
              Preço de cadastro no iFood Hits (manual)
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleManualPriceChange(Math.max(0, hits.registrationPrice - 0.5))}
                className="h-11 w-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center text-slate-800 dark:text-white cursor-pointer shrink-0"
                aria-label="Diminuir preço de cadastro em R$ 0,50"
              >
                <Minus size={16} />
              </button>
              <SyncedNumberInput
                value={Number(hits.registrationPrice.toFixed(2))}
                step="0.50"
                min={0}
                prefix="R$"
                focusRingClass={theme.focusRingClass}
                onChangeValue={handleManualPriceChange}
                className="flex-1"
                inputClassName="text-base font-bold text-center"
                ariaLabel="Preço de cadastro manual no iFood Hits (R$)"
              />
              <button
                type="button"
                onClick={() => handleManualPriceChange(hits.registrationPrice + 0.5)}
                className="h-11 w-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center text-slate-800 dark:text-white cursor-pointer shrink-0"
                aria-label="Aumentar preço de cadastro em R$ 0,50"
              >
                <Plus size={16} />
              </button>
            </div>
          </div>

          <div className="lg:col-span-4 space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
              {activeGoalMode === 'custom_pct' || activeGoalMode === 'same_store_pct'
                ? 'Ajuste rápido de meta (%)'
                : 'Ajuste rápido de lucro (R$)'}
            </label>
            {activeGoalMode === 'custom_pct' || activeGoalMode === 'same_store_pct' ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => quickAdjustProfitPct(-2)}
                  className="h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-bold text-slate-800 dark:text-white cursor-pointer shrink-0"
                >
                  − 2%
                </button>
                <SyncedNumberInput
                  value={Number(
                    (activeGoalMode === 'same_store_pct'
                      ? targetMarginPct
                      : options.hitsTargetProfitPct ?? simulation.profitPctOnPrice
                    ).toFixed(1)
                  )}
                  step="0.5"
                  min={1}
                  max={90}
                  suffix="%"
                  focusRingClass={theme.focusRingClass}
                  onChangeValue={(val) => selectGoalMode('custom_pct', val)}
                  className="flex-1"
                  inputClassName="text-center font-bold"
                  ariaLabel="Meta percentual desejada no iFood Hits (%)"
                />
                <button
                  type="button"
                  onClick={() => quickAdjustProfitPct(2)}
                  className="h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-bold text-slate-800 dark:text-white cursor-pointer shrink-0"
                >
                  + 2%
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => quickAdjustProfitReais(-1)}
                  className="h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-bold text-slate-800 dark:text-white cursor-pointer shrink-0"
                >
                  − R$ 1
                </button>
                <SyncedNumberInput
                  value={Number(
                    (activeGoalMode === 'custom_reais'
                      ? options.hitsTargetProfitReais ?? simulation.profitReais
                      : simulation.profitReais
                    ).toFixed(2)
                  )}
                  step="0.50"
                  min={0}
                  prefix="R$"
                  focusRingClass={theme.focusRingClass}
                  onChangeValue={(val) => selectGoalMode('custom_reais', val)}
                  className="flex-1"
                  inputClassName="text-center font-bold"
                  ariaLabel="Lucro desejado em reais no iFood Hits (R$)"
                />
                <button
                  type="button"
                  onClick={() => quickAdjustProfitReais(1)}
                  className="h-11 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-bold text-slate-800 dark:text-white cursor-pointer shrink-0"
                >
                  + R$ 1
                </button>
              </div>
            )}
          </div>

          <div className="lg:col-span-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-3.5 py-2.5 text-xs tabular-nums">
            <span className="text-slate-500 dark:text-slate-400 block">
              Praticado salvo (loja)
            </span>
            <strong className="text-sm font-bold text-slate-900 dark:text-white">
              {snapshot.practicedPrice > 0
                ? formatMoney(snapshot.practicedPrice)
                : `Sugerido ${formatMoney(snapshot.storePrice)}`}
            </strong>
          </div>
        </div>
      </div>

      {/* 3. CONSULTOR DE ENTREGA */}
      <div
        data-testid="hits-delivery-consultant"
        className="space-y-4 pt-4 border-t border-slate-100 dark:border-slate-800"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <Truck size={14} className={theme.accentTextClass} />
            <span>Consultor de Entrega (iFood Hits)</span>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {isPartner ? 'Entrega Parceira / Full' : `Teto de subsídio Hits: ${formatMoney(IFOOD_HITS_FREIGHT_SUBSIDY_CAP)}/pedido`}
          </span>
        </div>

        {/* Diagnóstico em tempo real do Consultor */}
        <div className={`rounded-2xl border p-4 space-y-3 ${consultantToneClasses}`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1 min-w-0 flex-1">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                {hits.deliveryConsultant.status === 'adequada' ? (
                  <CheckCircle2 size={15} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                ) : (
                  <AlertTriangle size={15} className="text-amber-600 dark:text-amber-400 shrink-0" />
                )}
                <span>{hits.deliveryConsultant.headline}</span>
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                {hits.deliveryConsultant.summary}
              </p>
            </div>

            {hits.deliveryConsultant.recommendedFreightMode &&
              hits.deliveryConsultant.recommendedAppDeliveryFee !== null &&
              hits.deliveryConsultant.profitGainIfRecommendedReais > 0 && (
                <button
                  type="button"
                  data-testid="hits-apply-recommended-delivery-btn"
                  onClick={() =>
                    onUpdateOptions((prev) =>
                      applyRecommendedDeliveryFee(prev, hits.deliveryConsultant)
                    )
                  }
                  className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
                >
                  <span>
                    Aplicar taxa recomendada: {formatMoney(hits.deliveryConsultant.recommendedAppDeliveryFee)} (recupera {formatMoney(hits.storeAbsorbedFreightPerOrder)}/pedido no frete)
                  </span>
                  <ArrowRight size={13} />
                </button>
              )}
          </div>

          <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
            {hits.deliveryConsultant.tips.map((tip, idx) => (
              <li key={idx} className="flex items-start gap-2 leading-relaxed">
                <span aria-hidden="true" className="text-slate-400 mt-0.5">•</span>
                <span>{tip}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Controles operacionais da entrega (Própria vs Parceira/Full) */}
        {!isPartner ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Custo real pago ao entregador (pedido)
                </label>
                <SyncedNumberInput
                  value={options.deliveryCostPaid}
                  step="0.50"
                  min={0}
                  prefix="R$"
                  focusRingClass={theme.focusRingClass}
                  onChangeValue={(val) =>
                    onUpdateOptions((prev) => ({ ...prev, deliveryCostPaid: val }))
                  }
                  ariaLabel="Custo real pago ao entregador por pedido (R$)"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Regra do frete / excedente acima de R$ 6,99
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'customer_pays_excess', label: 'Cliente paga' },
                      { id: 'store_absorbs_excess', label: 'Loja absorve' },
                      { id: 'custom_fee', label: 'Taxa no app' },
                    ] as Array<{ id: HitsFreightMode; label: string }>
                  ).map((modeOpt) => {
                    const active = hits.freightMode === modeOpt.id;
                    return (
                      <button
                        key={modeOpt.id}
                        type="button"
                        onClick={() =>
                          onUpdateOptions((prev) => ({
                            ...prev,
                            hitsFreightMode: modeOpt.id,
                            hitsCustomDeliveryFee:
                              modeOpt.id === 'custom_fee' && prev.hitsCustomDeliveryFee === undefined
                                ? prev.deliveryCostPaid
                                : prev.hitsCustomDeliveryFee,
                          }))
                        }
                        className={`min-h-[44px] px-2 py-1.5 rounded-xl border text-[11px] font-bold transition-all cursor-pointer ${
                          active ? theme.selectedButtonClass : UNSELECTED_OPTION_CLASS
                        }`}
                      >
                        {modeOpt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {hits.freightMode === 'custom_fee' ? (
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                    Taxa de entrega configurada no app
                  </label>
                  <SyncedNumberInput
                    value={options.hitsCustomDeliveryFee ?? options.deliveryCostPaid}
                    step="0.50"
                    min={0}
                    prefix="R$"
                    focusRingClass={theme.focusRingClass}
                    onChangeValue={(val) =>
                      onUpdateOptions((prev) => ({ ...prev, hitsCustomDeliveryFee: val }))
                    }
                    ariaLabel="Taxa de entrega configurada no app (R$)"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                    Rateio por média de produtos no pedido
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[
                      { val: null, label: '1/ped.' },
                      { val: 2, label: '2 itens' },
                      { val: 3, label: '3 itens' },
                      { val: 4, label: '4 itens' },
                    ].map((opt) => {
                      const active =
                        opt.val === null
                          ? !hits.hasConfiguredItemsPerOrder || hits.itemsPerOrder === 1
                          : hits.hasConfiguredItemsPerOrder && hits.itemsPerOrder === opt.val;
                      return (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() =>
                            onUpdateOptions((prev) => ({
                              ...prev,
                              hitsItemsPerOrder: opt.val,
                            }))
                          }
                          className={`min-h-[44px] px-2 py-1.5 rounded-xl border text-[11px] font-bold transition-all cursor-pointer ${
                            active ? theme.selectedButtonClass : UNSELECTED_OPTION_CLASS
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {hits.freightMode === 'custom_fee' && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 px-3.5 py-2.5">
                <span className="text-xs text-slate-600 dark:text-slate-300">
                  Média de produtos por pedido (rateio logístico opcional):
                </span>
                <div className="flex items-center gap-1.5">
                  {[
                    { val: null, label: 'Sem rateio (1)' },
                    { val: 2, label: '2 itens' },
                    { val: 3, label: '3 itens' },
                  ].map((opt) => {
                    const active =
                      opt.val === null
                        ? !hits.hasConfiguredItemsPerOrder
                        : hits.hasConfiguredItemsPerOrder && hits.itemsPerOrder === opt.val;
                    return (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() =>
                          onUpdateOptions((prev) => ({ ...prev, hitsItemsPerOrder: opt.val }))
                        }
                        className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                          active ? theme.selectedButtonClass : UNSELECTED_OPTION_CLASS
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Separação explícita dos 5 valores de frete (§1.2) */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 tabular-nums">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                  Custo real entrega
                </span>
                <strong className="text-sm font-bold text-slate-900 dark:text-white">
                  {formatMoney(hits.courierCostPerOrder)}
                </strong>
                <span className="text-[11px] text-slate-400 block">Pago ao motoboy</span>
              </div>

              <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/50 bg-emerald-50/70 dark:bg-emerald-950/30 p-3">
                <span className="text-[11px] text-emerald-700 dark:text-emerald-300 block">
                  Subsídio Hits
                </span>
                <strong className="text-sm font-bold text-emerald-800 dark:text-emerald-200">
                  {formatMoney(hits.freightSubsidyPerOrder)}
                </strong>
                <span className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80 block">
                  Teto R$ 6,99
                </span>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                  Excedente &gt; R$ 6,99
                </span>
                <strong className="text-sm font-bold text-slate-900 dark:text-white">
                  {formatMoney(hits.freightExcessPerOrder)}
                </strong>
                <span className="text-[11px] text-slate-400 block">Acima do teto Hits</span>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                  Cliente paga (frete)
                </span>
                <strong className="text-sm font-bold text-slate-900 dark:text-white">
                  {formatMoney(hits.customerFreightPaidPerOrder)}
                </strong>
                <span className="text-[11px] text-slate-400 block">
                  Taxa app: {formatMoney(hits.appDeliveryFeePerOrder)}
                </span>
              </div>

              <div className="col-span-2 sm:col-span-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                  {hits.freightSurplusPerOrder > 0 ? 'Saldo positivo frete' : 'Custo c/ a loja'}
                </span>
                <strong
                  className={`text-sm font-bold ${
                    hits.storeAbsorbedFreightPerOrder > 0
                      ? 'text-red-600 dark:text-red-400'
                      : hits.freightSurplusPerOrder > 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {hits.freightSurplusPerOrder > 0
                    ? `+ ${formatMoney(hits.freightSurplusPerOrder)}`
                    : formatMoney(hits.storeAbsorbedFreightPerOrder)}
                </strong>
                <span className="text-[11px] text-slate-400 block">
                  {hits.hasConfiguredItemsPerOrder && hits.itemsPerOrder > 1
                    ? `${formatMoney(hits.storeAbsorbedFreight)}/item (${hits.itemsPerOrder}x)`
                    : 'Por pedido (1 item)'}
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 tabular-nums">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                  Comissão Entrega Parceira
                </span>
                <strong className="text-sm font-bold text-slate-900 dark:text-white">
                  {formatPercent(simulation.commissionPct)}
                </strong>
                <span className="text-[11px] text-slate-400 block">Contratual na modalidade</span>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                  Frete ao cliente (Hits)
                </span>
                <strong className="text-sm font-bold text-slate-900 dark:text-white">
                  {formatMoney(0)}
                </strong>
                <span className="text-[11px] text-slate-400 block">Regra frete grátis até R$ 6,99</span>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                  Taxa logística adicional
                </span>
                <SyncedNumberInput
                  value={options.deliveryCostPaid}
                  step="0.50"
                  min={0}
                  prefix="R$"
                  focusRingClass={theme.focusRingClass}
                  onChangeValue={(val) =>
                    onUpdateOptions((prev) => ({ ...prev, deliveryCostPaid: val }))
                  }
                  ariaLabel="Taxa logística adicional na entrega parceira (R$)"
                />
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                  Limite de subsídio Hits
                </span>
                <strong className="text-sm font-bold text-slate-900 dark:text-white">
                  {formatMoney(IFOOD_HITS_FREIGHT_SUBSIDY_CAP)}
                </strong>
                <span className="text-[11px] text-slate-400 block">Referência do programa</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 4. SIMULADOR DE CENÁRIOS E DECISÃO COMERCIAL */}
      <div
        data-testid="hits-scenario-comparator"
        className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <Bike size={14} className={theme.accentTextClass} />
            <span>Comparador de cenários — Impacto no preço e no lucro</span>
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Recomendação principal preserva o lucro da loja sempre que viável
          </span>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-left text-xs tabular-nums border-collapse">
            <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2.5 px-3 font-semibold">Cenário</th>
                <th className="py-2.5 px-3 font-semibold text-right">Cadastro</th>
                <th className="py-2.5 px-3 font-semibold text-right">Cupom</th>
                <th className="py-2.5 px-3 font-semibold text-right">Cliente paga</th>
                <th className="py-2.5 px-3 font-semibold text-right">Frete loja</th>
                <th className="py-2.5 px-3 font-semibold text-right">Lucro / un.</th>
                <th className="py-2.5 px-3 font-semibold text-right">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
              {hits.scenarios.map((sc) => (
                <tr
                  key={sc.id}
                  className={
                    sc.isActive
                      ? 'bg-red-50/40 dark:bg-red-950/20'
                      : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                  }
                >
                  <td className="py-2.5 px-3">
                    <div className="font-bold text-slate-900 dark:text-white flex flex-wrap items-center gap-1.5">
                      <span>{sc.label}</span>
                      {sc.isRecommended && (
                        <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                          · Recomendado
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {sc.note}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-right font-bold text-slate-900 dark:text-white whitespace-nowrap">
                    {sc.feasible && sc.registrationPrice !== null
                      ? formatMoney(sc.registrationPrice)
                      : 'Inviável'}
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {sc.feasible ? `− ${formatMoney(sc.automaticDiscount)}` : '—'}
                  </td>
                  <td className="py-2.5 px-3 text-right font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                    {sc.feasible && sc.customerProductPrice !== null
                      ? formatMoney(sc.customerProductPrice)
                      : '—'}
                  </td>
                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                    <span
                      className={
                        sc.storeFreightAbsorbed > 0
                          ? 'font-semibold text-red-600 dark:text-red-400'
                          : 'text-slate-600 dark:text-slate-300'
                      }
                    >
                      {formatMoney(sc.storeFreightAbsorbed)}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                    {sc.feasible && sc.profitReais !== null && sc.profitPct !== null ? (
                      <div>
                        <span
                          className={`font-bold ${
                            sc.profitReais >= 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {formatMoney(sc.profitReais)}
                        </span>
                        <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                          {formatPercent(sc.profitPct)}
                        </span>
                      </div>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                    {sc.isActive ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#C8102E] dark:text-red-400">
                        <Check size={12} />
                        <span>Ativo</span>
                      </span>
                    ) : sc.feasible && (sc.applyMode || sc.applyFreightMode) ? (
                      <button
                        type="button"
                        onClick={() => {
                          if (sc.applyFreightMode) {
                            onUpdateOptions((prev) => ({
                              ...applyRecommendedDeliveryFee(prev, hits.deliveryConsultant),
                              simulatedProductPrice: null,
                              hitsFreightMode: sc.applyFreightMode,
                              hitsProfitGoalMode: 'preserve_store_reais',
                            }));
                          } else if (sc.applyMode) {
                            selectGoalMode(sc.applyMode, sc.applyTargetValue);
                          }
                        }}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer transition-colors"
                      >
                        Aplicar
                      </button>
                    ) : (
                      <span className="text-[11px] text-slate-400">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
