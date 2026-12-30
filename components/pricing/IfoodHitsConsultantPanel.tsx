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
  HitsFreightSubsidyPolicy,
  HitsProfitGoalMode,
  IFOOD_HITS_FREIGHT_SUBSIDY_CAP,
  roundToCents,
} from './ifoodHitsCalc';
import { SyncedNumberInput } from './SyncedNumberInput';
import { ContextualHelp } from './ContextualHelp';
import { AdvancedProfitAdjustment } from './MarketplaceSameProfitCard';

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

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isManualPrice && hits.recommendedRegistrationPrice !== null && (
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => selectGoalMode('preserve_store_reais')}
                  className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${theme.softBadgeClass}`}
                >
                  <RotateCcw size={13} />
                  <span>Usar recomendado ({formatMoney(hits.recommendedRegistrationPrice)})</span>
                </button>
                <ContextualHelp
                  testId="hits-help-use-recommended"
                  title="Usar preço recomendado"
                  text="Volta para o cálculo automático do iFood Hits e aplica o preço de cadastro recomendado para preservar seu lucro."
                />
              </div>
            )}
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={onExitHits}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer transition-colors"
              >
                Sair do iFood Hits
              </button>
              <ContextualHelp
                testId="hits-help-exit-hits"
                title="Sair do iFood Hits"
                text="Desativa a simulação do programa iFood Hits e retorna para a precificação convencional do iFood."
              />
            </div>
          </div>
        </div>

        {/* 5 Indicadores principais separados sem ambiguidade */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 tabular-nums">
          <div className="rounded-xl border border-red-200 dark:border-red-900/50 bg-white dark:bg-slate-900 p-3">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Cadastrar no iFood
              </span>
              <ContextualHelp
                testId="hits-help-kpi-registration-price"
                title="Preço de cadastro"
                text="Valor anunciado no cardápio do iFood antes da aplicação do cupom automático do programa Hits."
              />
            </div>
            <strong className="text-lg font-bold text-[#C8102E] dark:text-red-400 block mt-0.5">
              {formatMoney(hits.registrationPrice)}
            </strong>
            <span className="text-[11px] text-slate-400 block">Preço de cardápio</span>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Cupom automático
              </span>
              <ContextualHelp
                testId="hits-help-kpi-automatic-discount"
                title="Cupom automático"
                text="Desconto aplicado automaticamente pelo iFood Hits conforme a faixa em que o preço de cadastro se enquadra."
              />
            </div>
            <strong className="text-lg font-bold text-slate-900 dark:text-white block mt-0.5">
              − {formatMoney(hits.automaticDiscount)}
            </strong>
            <span className="text-[11px] text-slate-400 block truncate">
              {hits.bracketLabel ?? 'Sem faixa'}
            </span>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Cliente paga (produto)
              </span>
              <ContextualHelp
                testId="hits-help-kpi-customer-product"
                title="Valor pago pelo consumidor"
                text="Quanto o cliente efetivamente paga pelo produto após o desconto automático do cupom Hits, sem incluir o frete."
              />
            </div>
            <strong className="text-lg font-bold text-slate-900 dark:text-white block mt-0.5">
              {formatMoney(hits.productAfterDiscount)}
            </strong>
            <span className="text-[11px] text-slate-400 block">Base das taxas iFood</span>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Frete pago pelo cliente
              </span>
              <ContextualHelp
                testId="hits-help-kpi-customer-freight"
                title="Frete pago pelo cliente"
                text="Parcela do frete cobrada do consumidor no pedido. Até R$ 6,99 pode haver benefício de frete grátis conforme as regras da modalidade; acima desse limite, o excedente pode ser cobrado do cliente."
              />
            </div>
            <strong className="text-lg font-bold text-slate-900 dark:text-white block mt-0.5">
              {formatMoney(hits.customerFreightPaidPerOrder)}
            </strong>
            <span className="text-[11px] text-slate-400 block">
              {hits.customerFreightPaidPerOrder > 0 ? 'Excedente ao teto R$ 6,99' : 'Grátis no pedido'}
            </span>
          </div>

          <div className="col-span-2 sm:col-span-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Lucro líquido previsto
              </span>
              <ContextualHelp
                testId="hits-help-kpi-net-profit"
                title="Lucro líquido"
                text="Resultado final que sobra para sua loja por unidade após descontar taxas do iFood, logística, CFI da Empresa e CMV."
              />
            </div>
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
              Abra <strong>Parâmetros oficiais salvos</strong> abaixo, configure a modalidade de entrega e confirme a regra de subsídio de frete para obter recomendação definitiva.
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
              <div className="inline-flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => selectGoalMode('custom_reais', Number(positiveRecoveryTarget.toFixed(2)))}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  Recuperar margem ({formatMoney(hits.recoveryRegistrationPrice)})
                </button>
                <ContextualHelp
                  testId="hits-help-recover-margin"
                  title="Recuperar margem no iFood Hits"
                  text="Ajusta automaticamente a meta de lucro para sair do prejuízo ou empate e recompor a margem alvo definida para este item."
                />
              </div>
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
              <div className="inline-flex items-center gap-1.5 shrink-0">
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
                <ContextualHelp
                  testId="hits-help-adjust-floor"
                  title="Ajustar ao piso comercial"
                  text="Eleva o preço de cadastro para que o preço final pago no iFood Hits não fique abaixo do valor praticado na loja física."
                />
              </div>
            )}
          </div>
        )}

        {simulation.profitReais < -0.005 && (
          <div
            data-testid="hits-unit-loss-alert"
            className="rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-900 dark:text-red-200 flex items-start gap-2 tabular-nums"
          >
            <AlertTriangle size={14} className="shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
            <span>
              <strong>Preço gera prejuízo:</strong> com a configuração atual, sua loja perde{' '}
              <strong>{formatMoney(Math.abs(simulation.profitReais))}</strong> por unidade vendida no iFood Hits.
            </span>
          </div>
        )}

        {hits.storeReferenceStatus === 'profit' &&
          simulation.profitReais >= -0.005 &&
          simulation.profitReais + 0.01 < hits.storeReferenceProfitReais && (
            <div
              data-testid="hits-below-store-profit-alert"
              className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2 tabular-nums"
            >
              <Info size={14} className="shrink-0 mt-0.5 text-amber-700 dark:text-amber-400" />
              <span>
                <strong>Lucro abaixo da referência da loja:</strong> você ganha{' '}
                <strong>{formatMoney(hits.storeReferenceProfitReais - simulation.profitReais)}</strong> a menos por unidade do que na loja ({formatMoney(simulation.profitReais)} no Hits vs {formatMoney(hits.storeReferenceProfitReais)} na loja).
              </span>
            </div>
          )}

        {activeGoalMode === 'custom_pct' &&
          (options.hitsTargetProfitPct ?? targetMarginPct) + 0.05 < targetMarginPct && (
            <div
              data-testid="hits-reduced-margin-alert"
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-300 flex items-start gap-2 tabular-nums"
            >
              <Info size={14} className="shrink-0 mt-0.5 text-slate-500 dark:text-slate-400" />
              <span>
                <strong>Margem reduzida ({formatPercent(options.hitsTargetProfitPct ?? simulation.profitPctOnPrice)} vs meta de {formatPercent(targetMarginPct)}):</strong> diminuir a margem ajuda a tornar o preço mais atrativo e pode aumentar a conversão no iFood Hits, mas reduz o lucro por unidade vendida.
              </span>
            </div>
          )}
      </div>

      {/* 2. AJUSTE AVANÇADO OPCIONAL: padrão Hits é mesmo lucro da venda direta;
          preço recomendado e lucro já aparecem no topo deste consultor. */}
      <AdvancedProfitAdjustment channelLabel="iFood Hits">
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
          <div className="relative">
            <button
              type="button"
              onClick={() => selectGoalMode('preserve_store_reais')}
              className={`w-full h-full min-h-[48px] px-3 py-2 pr-8 rounded-xl border text-left transition-all cursor-pointer ${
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
            <div className="absolute top-2 right-2 z-10">
              <ContextualHelp
                testId="hits-help-goal-preserve-reais"
                title="Mesmo lucro da loja"
                tone={activeGoalMode === 'preserve_store_reais' ? 'onActive' : 'neutral'}
                text="Calcula o preço no iFood para preservar o mesmo lucro líquido em reais que você obtém na venda pela loja. Exemplo: se você ganha R$ 5,00 por unidade na loja, o sistema busca manter esses mesmos R$ 5,00 no iFood."
              />
            </div>
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => selectGoalMode('same_store_pct')}
              className={`w-full h-full min-h-[48px] px-3 py-2 pr-8 rounded-xl border text-left transition-all cursor-pointer ${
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
            <div className="absolute top-2 right-2 z-10">
              <ContextualHelp
                testId="hits-help-goal-same-pct"
                title="Mesmo percentual da loja"
                tone={activeGoalMode === 'same_store_pct' ? 'onActive' : 'neutral'}
                text="Busca manter a mesma margem percentual de lucro da loja, considerando o preço anunciado no iFood. O lucro em reais poderá ser diferente."
              />
            </div>
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => selectGoalMode('custom_pct')}
              className={`w-full h-full min-h-[48px] px-3 py-2 pr-8 rounded-xl border text-left transition-all cursor-pointer ${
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
            <div className="absolute top-2 right-2 z-10">
              <ContextualHelp
                testId="hits-help-goal-custom-pct"
                title="Meta percentual personalizada"
                tone={activeGoalMode === 'custom_pct' ? 'onActive' : 'neutral'}
                text="Permite definir a margem de lucro desejada para este produto no iFood Hits. O sistema calcula automaticamente o preço necessário."
              />
            </div>
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => selectGoalMode('custom_reais')}
              className={`w-full h-full min-h-[48px] px-3 py-2 pr-8 rounded-xl border text-left transition-all cursor-pointer ${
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
            <div className="absolute top-2 right-2 z-10">
              <ContextualHelp
                testId="hits-help-goal-custom-reais"
                title="Meta em reais por unidade"
                tone={activeGoalMode === 'custom_reais' ? 'onActive' : 'neutral'}
                text="Informe quanto deseja ganhar de lucro líquido em cada unidade vendida. O sistema calcula o preço de cadastro necessário."
              />
            </div>
          </div>
        </div>

        {/* Controles ativos de meta e ajuste rápido */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
          <div className="lg:col-span-5 space-y-1.5">
            <div className="flex items-center gap-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Preço de cadastro no iFood Hits (manual)
              </label>
              <ContextualHelp
                testId="hits-help-manual-price"
                title="Preço de cadastro manual"
                text="Permite testar um preço escolhido por você. O sistema recalcula o desconto Hits, as taxas, os custos e o lucro para mostrar se esse preço é viável."
              />
            </div>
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
            <div className="flex items-center gap-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                {activeGoalMode === 'custom_pct' || activeGoalMode === 'same_store_pct'
                  ? 'Ajuste rápido de meta (%)'
                  : 'Ajuste rápido de lucro (R$)'}
              </label>
              <ContextualHelp
                testId="hits-help-quick-adjust-goal"
                title="Ajuste rápido de lucro"
                text="Altera rapidamente a meta de lucro em reais ou percentual e recalcula automaticamente o preço de cadastro ideal no iFood Hits."
              />
            </div>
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
            <div className="flex items-center justify-between gap-1">
              <span className="text-slate-500 dark:text-slate-400">
                Praticado salvo (loja)
              </span>
              <ContextualHelp
                testId="hits-help-saved-store-price"
                title="Preço praticado na loja"
                text="Preço de venda na sua loja física usado como referência para calcular o lucro preservado e evitar que o Hits fique mais barato que o balcão."
              />
            </div>
            <strong className="text-sm font-bold text-slate-900 dark:text-white">
              {snapshot.practicedPrice > 0
                ? formatMoney(snapshot.practicedPrice)
                : `Sugerido ${formatMoney(snapshot.storePrice)}`}
            </strong>
          </div>
        </div>
      </div>

      </AdvancedProfitAdjustment>

      {/* 3. CONSULTOR DE ENTREGA */}
      <div
        data-testid="hits-delivery-consultant"
        className="space-y-4 pt-4 border-t border-slate-100 dark:border-slate-800"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <Truck size={14} className={theme.accentTextClass} />
            <span>Consultor de Entrega (iFood Hits)</span>
            <ContextualHelp
              testId="hits-help-delivery-consultant"
              title="Consultor de Entrega iFood Hits"
              text="Analisa o impacto do teto de frete grátis de R$ 6,99, da política contratual de subsídio e do custo pago ao entregador sobre a rentabilidade do pedido."
            />
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {isPartner
              ? 'Entrega Parceira / Full'
              : `Teto do benefício Hits ao cliente: ${formatMoney(IFOOD_HITS_FREIGHT_SUBSIDY_CAP)}/pedido`}
          </span>
        </div>

        {!isPartner && (
          <div
            data-testid="hits-subsidy-policy-selector"
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3.5 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Política de subsídio do frete no seu contrato (sessão atual)
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Define se o frete grátis até R$ 6,99 vira crédito real para a loja
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                [
                  {
                    id: 'confirmed_credit',
                    title: 'Subsídio confirmado p/ loja',
                    subtitle: 'iFood repassa até R$ 6,99 no extrato',
                    helpTitle: 'Subsídio confirmado para a loja',
                    helpText:
                      'Selecione somente se as condições do seu contrato ou demonstrativo financeiro confirmarem que o iFood credita esse valor à sua loja. O benefício de frete grátis ao consumidor, sozinho, não comprova esse crédito.',
                  },
                  {
                    id: 'consumer_benefit_no_store_credit',
                    title: 'Benefício s/ crédito p/ loja',
                    subtitle: 'Cliente ganha frete; loja arca o custo',
                    helpTitle: 'Benefício sem crédito para a loja',
                    helpText:
                      'Use quando o consumidor recebe o benefício de frete grátis, mas sua loja não recebe reembolso desse valor. Nesse caso, o custo da entrega precisa ser considerado na rentabilidade.',
                  },
                  {
                    id: 'unconfirmed_rule',
                    title: 'Regra não informada',
                    subtitle: 'Estimativa conservadora (R$ 0,00 crédito)',
                    helpTitle: 'Regra não informada',
                    helpText:
                      'Se você não sabe como o iFood trata esse benefício no seu contrato, escolha esta opção. Por segurança, o sistema considera R$ 0,00 de crédito para sua loja e apresenta uma estimativa conservadora.',
                  },
                ] as Array<{
                  id: HitsFreightSubsidyPolicy;
                  title: string;
                  subtitle: string;
                  helpTitle: string;
                  helpText: string;
                }>
              ).map((pol) => {
                const active = hits.freightSubsidyPolicy === pol.id;
                return (
                  <div key={pol.id} className="relative">
                    <button
                      type="button"
                      data-testid={`hits-subsidy-policy-${pol.id}`}
                      onClick={() =>
                        onUpdateOptions((prev) => ({
                          ...prev,
                          hitsFreightSubsidyPolicy: pol.id,
                        }))
                      }
                      className={`w-full h-full min-h-[48px] px-3 py-2 pr-8 rounded-xl border text-left transition-all cursor-pointer ${
                        active ? theme.selectedButtonClass : UNSELECTED_OPTION_CLASS
                      }`}
                    >
                      <div className="text-xs font-bold leading-tight">{pol.title}</div>
                      <div
                        className={`text-[11px] mt-0.5 ${
                          active ? theme.activeSubtext : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {pol.subtitle}
                      </div>
                    </button>
                    <div className="absolute top-2 right-2 z-10">
                      <ContextualHelp
                        testId={`hits-help-subsidy-${pol.id}`}
                        title={pol.helpTitle}
                        text={pol.helpText}
                        tone={active ? 'onActive' : 'neutral'}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {hits.freightSubsidyPolicy === 'confirmed_credit' && (
              <div
                data-testid="hits-confirmed-credit-alert"
                className="rounded-lg border border-emerald-200 dark:border-emerald-800/50 bg-emerald-50/70 dark:bg-emerald-950/25 px-3 py-2 text-[11px] text-emerald-900 dark:text-emerald-200 flex items-start gap-2"
              >
                <Info size={13} className="shrink-0 mt-0.5 text-emerald-700 dark:text-emerald-400" />
                <span>
                  Lembrete contratual: esta opção considera reembolso efetivo de frete e depende de comprovação nas condições do seu contrato ou no demonstrativo financeiro do iFood.
                </span>
              </div>
            )}
          </div>
        )}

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
                <div className="inline-flex items-center gap-1.5 shrink-0">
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
                      Aplicar taxa recomendada: {formatMoney(hits.deliveryConsultant.recommendedAppDeliveryFee)} (economiza{' '}
                      {formatMoney(
                        roundToCents(hits.deliveryConsultant.profitGainIfRecommendedReais * hits.itemsPerOrder)
                      )}
                      /pedido no frete)
                    </span>
                    <ArrowRight size={13} />
                  </button>
                  <ContextualHelp
                    testId="hits-help-apply-recommended-delivery"
                    title="Aplicar taxa de entrega recomendada"
                    text="Configura a taxa no aplicativo para o valor sugerido pelo consultor, reduzindo o prejuízo com entrega mantendo a competitividade no Hits."
                  />
                </div>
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
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-3">
                <div className="flex items-center gap-1.5 mb-1.5">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Custo real pago ao entregador (pedido)
                  </label>
                  <ContextualHelp
                    testId="hits-help-courier-cost"
                    title="Custo real pago ao entregador"
                    text="Informe quanto sua loja realmente paga ao entregador por pedido. Não confunda esse valor com o frete exibido ao consumidor."
                  />
                </div>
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

              <div className="md:col-span-5">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Regra do frete / excedente acima de R$ 6,99
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                  {(
                    [
                      {
                        id: 'customer_pays_excess',
                        label: 'Cliente paga',
                        helpTitle: 'Cliente paga o excedente',
                        helpText:
                          'Quando o custo ou a taxa de entrega ultrapassa o limite do benefício, o excedente é cobrado do consumidor, conforme as regras aplicáveis à modalidade.',
                      },
                      {
                        id: 'store_absorbs_excess',
                        label: 'Loja absorve',
                        helpTitle: 'Loja absorve o excedente',
                        helpText:
                          'A loja assume a parte do custo de entrega que não é coberta pelo benefício ou pelo valor pago pelo consumidor.',
                      },
                      {
                        id: 'custom_fee',
                        label: 'Taxa no app',
                        helpTitle: 'Taxa no aplicativo',
                        helpText:
                          'Informe a taxa de entrega configurada no aplicativo, considerando as regras da modalidade contratada. Ela não deve ser confundida automaticamente com o custo pago ao entregador.',
                      },
                    ] as Array<{
                      id: HitsFreightMode;
                      label: string;
                      helpTitle: string;
                      helpText: string;
                    }>
                  ).map((modeOpt) => {
                    const active = hits.freightMode === modeOpt.id;
                    return (
                      <div key={modeOpt.id} className="relative">
                        <button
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
                          className={`w-full min-h-[44px] px-2.5 pr-7 py-1.5 rounded-xl border text-left text-[11px] font-bold transition-all cursor-pointer ${
                            active ? theme.selectedButtonClass : UNSELECTED_OPTION_CLASS
                          }`}
                        >
                          {modeOpt.label}
                        </button>
                        <div className="absolute top-1/2 -translate-y-1/2 right-1.5 z-10">
                          <ContextualHelp
                            testId={`hits-help-freight-mode-${modeOpt.id}`}
                            title={modeOpt.helpTitle}
                            text={modeOpt.helpText}
                            tone={active ? 'onActive' : 'neutral'}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {hits.freightMode === 'custom_fee' ? (
                <div className="md:col-span-4">
                  <div className="flex items-center gap-1.5 mb-1.5">
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      Taxa de entrega configurada no app
                    </label>
                    <ContextualHelp
                      testId="hits-help-custom-delivery-fee"
                      title="Taxa no aplicativo"
                      text="Informe a taxa de entrega configurada no aplicativo, considerando as regras da modalidade contratada. Ela não deve ser confundida automaticamente com o custo pago ao entregador."
                    />
                  </div>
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
                <div className="md:col-span-4">
                  <div className="flex items-center gap-1.5 mb-1.5">
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      Rateio por média de produtos no pedido
                    </label>
                    <ContextualHelp
                      testId="hits-help-items-per-order"
                      title="Rateio por média de produtos"
                      text="Divide o custo ou saldo de entrega do pedido pela quantidade média de produtos. Exemplo: R$ 8,00 de custo em um pedido com 2 produtos representa R$ 4,00 por produto."
                    />
                  </div>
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
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-slate-600 dark:text-slate-300">
                    Média de produtos por pedido (rateio logístico opcional):
                  </span>
                  <ContextualHelp
                    testId="hits-help-items-per-order-custom"
                    title="Rateio por média de produtos"
                    text="Divide o custo ou saldo de entrega do pedido pela quantidade média de produtos. Exemplo: R$ 8,00 de custo em um pedido com 2 produtos representa R$ 4,00 por produto."
                  />
                </div>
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

            {/* Separação explícita entre benefício ao consumidor, crédito efetivo à loja, entregador, cliente e absorção */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 tabular-nums">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Custo real entrega
                  </span>
                  <ContextualHelp
                    testId="hits-help-card-courier-cost"
                    title="Custo real de entrega"
                    text="Valor total pago pela loja ao entregador por pedido, independentemente do frete exibido ao cliente."
                  />
                </div>
                <strong className="text-sm font-bold text-slate-900 dark:text-white">
                  {formatMoney(hits.courierCostPerOrder)}
                </strong>
                <span className="text-[11px] text-slate-400 block">Pago ao motoboy</span>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Benefício ao cliente
                  </span>
                  <ContextualHelp
                    testId="hits-help-card-consumer-benefit"
                    title="Benefício ao consumidor"
                    text="Valor de frete grátis exibido ao cliente no aplicativo (teto de R$ 6,99 por pedido). Esse benefício ao consumidor não comprova automaticamente reembolso ou crédito para a loja."
                  />
                </div>
                <strong className="text-sm font-bold text-slate-900 dark:text-white">
                  {formatMoney(hits.consumerFreightBenefitPerOrder)}
                </strong>
                <span className="text-[11px] text-slate-400 block">
                  Desconto no app (teto R$ 6,99)
                </span>
              </div>

              <div
                className={`rounded-xl border p-3 ${
                  hits.confirmedFreightCreditPerOrder > 0
                    ? 'border-emerald-200 dark:border-emerald-800/50 bg-emerald-50/70 dark:bg-emerald-950/30'
                    : 'border-amber-200 dark:border-amber-800/50 bg-amber-50/60 dark:bg-amber-950/25'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`text-[11px] ${
                      hits.confirmedFreightCreditPerOrder > 0
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : 'text-amber-800 dark:text-amber-300'
                    }`}
                  >
                    Crédito p/ loja
                  </span>
                  <ContextualHelp
                    testId="hits-help-card-confirmed-credit"
                    title="Crédito efetivo à loja"
                    text="Valor de subsídio de frete efetivamente creditado à loja no repasse, de acordo com a política contratual informada acima."
                  />
                </div>
                <strong
                  className={`text-sm font-bold ${
                    hits.confirmedFreightCreditPerOrder > 0
                      ? 'text-emerald-800 dark:text-emerald-200'
                      : 'text-amber-900 dark:text-amber-200'
                  }`}
                >
                  {formatMoney(hits.confirmedFreightCreditPerOrder)}
                </strong>
                <span
                  className={`text-[11px] block ${
                    hits.confirmedFreightCreditPerOrder > 0
                      ? 'text-emerald-700/80 dark:text-emerald-300/80'
                      : 'text-amber-700/90 dark:text-amber-300/80'
                  }`}
                >
                  {hits.freightSubsidyPolicy === 'confirmed_credit'
                    ? 'Confirmado no repasse'
                    : hits.freightSubsidyPolicy === 'consumer_benefit_no_store_credit'
                    ? 'Sem crédito à loja'
                    : 'Não confirmado'}
                </span>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Excedente &gt; R$ 6,99
                  </span>
                  <ContextualHelp
                    testId="hits-help-card-freight-excess"
                    title="Excedente acima de R$ 6,99"
                    text="Diferença quando o custo ou a taxa de entrega ultrapassa o limite de R$ 6,99 por pedido. Pode ser paga pelo cliente ou absorvida pela loja conforme a regra selecionada."
                  />
                </div>
                <strong className="text-sm font-bold text-slate-900 dark:text-white">
                  {formatMoney(hits.freightExcessPerOrder)}
                </strong>
                <span className="text-[11px] text-slate-400 block">Acima do teto Hits</span>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Cliente paga (frete)
                  </span>
                  <ContextualHelp
                    testId="hits-help-card-customer-freight"
                    title="Frete pago pelo cliente"
                    text="Parcela da entrega cobrada do consumidor no checkout quando o frete configurado ultrapassa o limite do benefício."
                  />
                </div>
                <strong className="text-sm font-bold text-slate-900 dark:text-white">
                  {formatMoney(hits.customerFreightPaidPerOrder)}
                </strong>
                <span className="text-[11px] text-slate-400 block">
                  Taxa app: {formatMoney(hits.appDeliveryFeePerOrder)}
                </span>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {hits.freightSurplusPerOrder > 0 ? 'Saldo positivo frete' : 'Custo c/ a loja'}
                  </span>
                  <ContextualHelp
                    testId="hits-help-card-store-freight"
                    title={hits.freightSurplusPerOrder > 0 ? 'Saldo positivo de frete' : 'Custo de entrega com a loja'}
                    text={
                      hits.freightSurplusPerOrder > 0
                        ? 'Diferença quando a soma recebida pela entrega supera o custo pago ao entregador. Esse saldo aparece separado para não inflar artificialmente o lucro do produto.'
                        : 'Parcela do custo de entrega que não foi coberta por crédito confirmado ou pelo valor pago pelo cliente, sendo absorvida pela loja.'
                    }
                  />
                </div>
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
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Comissão Entrega Parceira
                  </span>
                  <ContextualHelp
                    testId="hits-help-partner-commission"
                    title="Comissão Entrega Parceira"
                    text="Percentual cobrado pelo iFood quando a entrega é feita pela logística parceira da plataforma, conforme as condições do seu contrato."
                  />
                </div>
                <strong className="text-sm font-bold text-slate-900 dark:text-white">
                  {formatPercent(simulation.commissionPct)}
                </strong>
                <span className="text-[11px] text-slate-400 block">Contratual na modalidade</span>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Frete ao cliente (Hits)
                  </span>
                  <ContextualHelp
                    testId="hits-help-partner-freight"
                    title="Frete na Entrega Parceira"
                    text="Na entrega parceira, a logística é operada pela plataforma com benefício de frete grátis ao consumidor conforme as regras do programa."
                  />
                </div>
                <strong className="text-sm font-bold text-slate-900 dark:text-white">
                  {formatMoney(0)}
                </strong>
                <span className="text-[11px] text-slate-400 block">Regra frete grátis até R$ 6,99</span>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3">
                <div className="flex items-center justify-between gap-1 mb-1">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Taxa logística adicional
                  </span>
                  <ContextualHelp
                    testId="hits-help-partner-extra-fee"
                    title="Taxa logística adicional"
                    text="Use somente se o seu contrato prever alguma taxa logística fixa adicional por pedido além da comissão percentual."
                  />
                </div>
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
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Limite de subsídio Hits
                  </span>
                  <ContextualHelp
                    testId="hits-help-partner-subsidy-cap"
                    title="Limite do benefício Hits"
                    text="Referência do teto de frete grátis exibido ao consumidor no programa (R$ 6,99/pedido)."
                  />
                </div>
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
            <ContextualHelp
              testId="hits-help-scenario-comparator"
              title="Comparador de cenários iFood Hits"
              text="Compara diferentes estratégias de preço e regra de frete lado a lado para você escolher a opção mais rentável e aplicá-la em um clique."
            />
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
                <th className="py-2.5 px-3 font-semibold text-right">
                  <span className="inline-flex items-center justify-end gap-1">
                    <span>Cadastro</span>
                    <ContextualHelp
                      testId="hits-help-col-registration"
                      title="Preço de cadastro"
                      text="Valor anunciado no iFood antes do cupom automático do Hits."
                    />
                  </span>
                </th>
                <th className="py-2.5 px-3 font-semibold text-right">
                  <span className="inline-flex items-center justify-end gap-1">
                    <span>Cupom</span>
                    <ContextualHelp
                      testId="hits-help-col-coupon"
                      title="Cupom da faixa"
                      text="Desconto automático aplicado pela faixa do iFood Hits."
                    />
                  </span>
                </th>
                <th className="py-2.5 px-3 font-semibold text-right">
                  <span className="inline-flex items-center justify-end gap-1">
                    <span>Cliente paga</span>
                    <ContextualHelp
                      testId="hits-help-col-customer"
                      title="Cliente paga pelo produto"
                      text="Valor líquido pago pelo consumidor no produto após o cupom do Hits."
                    />
                  </span>
                </th>
                <th className="py-2.5 px-3 font-semibold text-right">
                  <span className="inline-flex items-center justify-end gap-1">
                    <span>Frete loja</span>
                    <ContextualHelp
                      testId="hits-help-col-store-freight"
                      title="Frete absorvido pela loja"
                      text="Custo líquido da entrega que fica por conta da loja por unidade."
                    />
                  </span>
                </th>
                <th className="py-2.5 px-3 font-semibold text-right">
                  <span className="inline-flex items-center justify-end gap-1">
                    <span>Lucro / un.</span>
                    <ContextualHelp
                      testId="hits-help-col-profit"
                      title="Lucro líquido por unidade"
                      text="Lucro final da loja em reais e % após todas as taxas, frete, CFI e CMV."
                    />
                  </span>
                </th>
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
