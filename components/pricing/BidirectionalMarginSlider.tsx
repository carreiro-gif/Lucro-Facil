import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  Minus,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
} from 'lucide-react';
import { formatMoney, formatPercent } from '../../constants';
import { PricingChannelKey } from './pricingCalc';
import { ChannelTheme } from './channelTheme';
import { SimulationResult } from './pricingSimulation';
import { SyncedNumberInput } from './SyncedNumberInput';
import { ContextualHelp } from './ContextualHelp';
import {
  BIDIRECTIONAL_SLIDER_MAX,
  BIDIRECTIONAL_SLIDER_MIN,
  BidirectionalEditSource,
  MarginBasis,
  applyDesiredMarginEdit,
  applyProfitReaisEdit,
  applySellingPriceEdit,
  buildBidirectionalMarginSnapshot,
} from './bidirectionalMarginCalc';

export interface BidirectionalMarginSliderProps {
  channel: PricingChannelKey;
  productId?: string;
  simulation: SimulationResult;
  theme: ChannelTheme;
  targetMarginPct: number;
  hasCustomSimulatedPrice: boolean;
  marginBasis?: MarginBasis;
  savedChannelPrice?: number;
  saveChannelPriceLabel?: string;
  supportsNetTransferBasis?: boolean;
  showPracticedCard?: boolean;
  helpIdPrefix?: string;
  onMarginBasisChange?: (nextBasis: MarginBasis) => void;
  onChangeSimulatedPrice: (nextPrice: number | null) => void;
  onSavePracticedStorePrice?: (price: number) => void;
  onSaveChannelPrice?: (price: number) => void;
}

const SLIDER_TICKS: Array<{ pct: number; label: string }> = [
  { pct: 0, label: 'Não rec.' },
  { pct: 20, label: 'Acima' },
  { pct: 40, label: 'Esplêndido' },
  { pct: 60, label: 'Muito alto' },
  { pct: 80, label: 'Altíssimo' },
  { pct: 100, label: 'Máximo' },
];

export const BidirectionalMarginSlider: React.FC<BidirectionalMarginSliderProps> = ({
  channel,
  productId,
  simulation,
  theme,
  targetMarginPct,
  hasCustomSimulatedPrice,
  marginBasis,
  savedChannelPrice,
  saveChannelPriceLabel,
  supportsNetTransferBasis = false,
  showPracticedCard = true,
  helpIdPrefix,
  onMarginBasisChange,
  onChangeSimulatedPrice,
  onSavePracticedStorePrice,
  onSaveChannelPrice,
}) => {
  const resolvedMarginBasis: MarginBasis = marginBasis ?? 'sale_price';
  const resolvedHelpPrefix = helpIdPrefix || channel;
  const effectiveSaveHandler = onSaveChannelPrice ?? onSavePracticedStorePrice;
  const [activeSource, setActiveSource] = useState<BidirectionalEditSource>('external');
  const [desiredMarginPct, setDesiredMarginPct] = useState<number>(targetMarginPct);
  const [infeasibleError, setInfeasibleError] = useState<string | null>(null);

  // Sincroniza quando o item selecionado, canal, tipo de promoção, base ou meta global mudam
  useEffect(() => {
    setActiveSource('external');
    setDesiredMarginPct(targetMarginPct);
    setInfeasibleError(null);
  }, [productId, targetMarginPct, channel, simulation.promoType, resolvedMarginBasis]);

  // Quando o usuário volta ao preço base ou limpa a simulação externamente
  useEffect(() => {
    if (!hasCustomSimulatedPrice && activeSource !== 'external') {
      setActiveSource('external');
      setDesiredMarginPct(targetMarginPct);
      setInfeasibleError(null);
    }
  }, [hasCustomSimulatedPrice, activeSource, targetMarginPct]);

  const snapshot = buildBidirectionalMarginSnapshot({
    simulation,
    desiredMarginPct,
    activeSource,
    marginBasis: resolvedMarginBasis,
    infeasibilityReason: infeasibleError,
    practicedSavedPriceOverride: savedChannelPrice,
    channel,
    promoType: simulation.promoType,
  });

  const handleDesiredMarginChange = (nextMarginPct: number) => {
    const result = applyDesiredMarginEdit(simulation, nextMarginPct, resolvedMarginBasis);
    setActiveSource('margin');
    setDesiredMarginPct(result.desiredMarginPct);

    if (result.isFeasible && result.nextSimulatedPrice !== null) {
      setInfeasibleError(null);
      onChangeSimulatedPrice(result.nextSimulatedPrice);
    } else {
      setInfeasibleError(result.errorMessage);
    }
  };

  const handleSellingPriceChange = (nextPrice: number) => {
    const result = applySellingPriceEdit(nextPrice, desiredMarginPct);
    setActiveSource('price');
    setInfeasibleError(null);
    onChangeSimulatedPrice(result.nextSimulatedPrice);
  };

  const handleProfitReaisChange = (nextProfitReais: number) => {
    const result = applyProfitReaisEdit(simulation, nextProfitReais, desiredMarginPct);
    setActiveSource('profit_reais');

    if (result.isFeasible && result.nextSimulatedPrice !== null) {
      setInfeasibleError(null);
      onChangeSimulatedPrice(result.nextSimulatedPrice);
    } else {
      setInfeasibleError(result.errorMessage);
    }
  };

  const handleResetToBase = () => {
    setActiveSource('external');
    setDesiredMarginPct(targetMarginPct);
    setInfeasibleError(null);
    onChangeSimulatedPrice(null);
  };

  const canSaveAsPracticedStore =
    Boolean(effectiveSaveHandler) &&
    snapshot.sellingPrice > 0 &&
    Math.abs(snapshot.sellingPrice - snapshot.practicedSavedPrice) >= 0.01;

  const isAlreadyPracticed =
    snapshot.practicedSavedPrice > 0 &&
    Math.abs(snapshot.sellingPrice - snapshot.practicedSavedPrice) < 0.01;

  const barCfiPct = Math.max(0, Math.min(100, snapshot.cfiPct));
  const barCmvPct = Math.max(0, Math.min(100 - barCfiPct, snapshot.cmvPct));
  const barProfitPct = Math.max(
    0,
    Math.min(100 - barCfiPct - barCmvPct, snapshot.obtainedMarginPct)
  );

  const sliderProgressPct =
    ((snapshot.sliderVisualValue - BIDIRECTIONAL_SLIDER_MIN) /
      (BIDIRECTIONAL_SLIDER_MAX - BIDIRECTIONAL_SLIDER_MIN)) *
    100;

  const deltaToneClass =
    snapshot.deltaStatus === 'infeasible' || snapshot.deltaStatus === 'loss'
      ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-300'
      : snapshot.deltaStatus === 'below_target'
      ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900/60 text-amber-800 dark:text-amber-300'
      : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900/60 text-emerald-700 dark:text-emerald-300';

  const formattedDeltaPP = `${snapshot.marginDeltaPP >= 0 ? '+' : ''}${snapshot.marginDeltaPP
    .toFixed(2)
    .replace('.', ',')} p.p.`;

  return (
    <div
      data-testid="bidirectional-margin-slider"
      className="space-y-5"
    >
      {/* CABEÇALHO EXPLICATIVO DA BASE DE CÁLCULO */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-purple-200/80 dark:border-purple-900/60 bg-purple-50/70 dark:bg-purple-950/30 px-3.5 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-7 h-7 rounded-lg bg-purple-600 text-white flex items-center justify-center shrink-0">
            <ArrowLeftRight size={14} />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold text-slate-900 dark:text-white">
                Controle bidirecional de preço e margem
              </span>
              <ContextualHelp
                testId={`${resolvedHelpPrefix}-help-bidirectional-header`}
                title="Como funciona o controle bidirecional"
                text="Você pode trabalhar nos dois sentidos sem alterar seu preço praticado salvo: defina a margem desejada para calcular o preço ideal, ou digite qualquer preço de venda para ver imediatamente a margem obtida, o CFI, o CMV e o lucro em reais."
              />
            </div>
            <span className="block text-[11px] text-purple-800 dark:text-purple-200 font-medium">
              {snapshot.marginBasisLabel} · Simulação em sessão (não salva sem sua confirmação)
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {supportsNetTransferBasis && onMarginBasisChange && (
            <div
              role="group"
              aria-label="Base da margem percentual"
              className="inline-flex rounded-lg border border-purple-200 dark:border-purple-800 bg-white dark:bg-slate-900 p-0.5 text-[11px] font-semibold"
            >
              <button
                type="button"
                onClick={() => onMarginBasisChange('sale_price')}
                className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                  resolvedMarginBasis === 'sale_price'
                    ? 'bg-purple-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                % sobre preço
              </button>
              <button
                type="button"
                onClick={() => onMarginBasisChange('net_transfer')}
                className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                  resolvedMarginBasis === 'net_transfer'
                    ? 'bg-purple-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                % sobre repasse
              </button>
            </div>
          )}

          <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
            Origem ativa:{' '}
            <strong className="text-slate-900 dark:text-white">
              {activeSource === 'margin'
                ? 'Margem desejada'
                : activeSource === 'price'
                ? 'Preço de venda'
                : activeSource === 'profit_reais'
                ? 'Lucro em R$'
                : 'Padrão da tabela'}
            </strong>
          </span>
        </div>
      </div>

      {simulation.promoType === 'ifood_hits' && (
        <div
          data-testid="bidirectional-hits-discontinuous-notice"
          className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/80 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200"
        >
          <strong>Faixas descontínuas do iFood Hits:</strong> o solver oficial respeita as faixas reais de cupom automático sem suavização artificial. Pequenas variações de margem podem gerar degraus no preço cadastrado.
        </div>
      )}

      {/* BLOCO SUPERIOR: PREÇO DE VENDA EDITÁVEL + PREÇO PRATICADO SALVO */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Preço de venda (editável) */}
        <div className={`${showPracticedCard ? 'lg:col-span-7' : 'lg:col-span-12'} space-y-2.5`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                {`Preço de venda (${theme.label})`}
              </label>
              <ContextualHelp
                testId={`${resolvedHelpPrefix}-help-simulated-price`}
                title={`Preço de venda (${theme.label})`}
                text="Edite livremente o valor de venda (aceita centavos e R$ 0,00). O motor oficial recalcula na hora a margem percentual obtida, o lucro líquido em R$, o CFI e o CMV."
              />
            </div>

            {hasCustomSimulatedPrice && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleResetToBase}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw size={11} />
                  <span>Voltar ao base</span>
                </button>
                <ContextualHelp
                  testId={`${resolvedHelpPrefix}-help-back-to-base`}
                  title="Voltar ao preço base"
                  text="Descarta o valor simulado na sessão e retorna ao preço sugerido oficial pela tabela."
                />
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                handleSellingPriceChange(
                  Math.max(0, Number((snapshot.sellingPrice - 0.5).toFixed(2)))
                )
              }
              className="h-11 w-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center text-slate-800 dark:text-white transition-colors cursor-pointer shrink-0"
              aria-label="Diminuir preço de venda em R$ 0,50"
            >
              <Minus size={17} />
            </button>
            <SyncedNumberInput
              value={snapshot.sellingPrice}
              step="0.50"
              min={0}
              prefix="R$"
              focusRingClass={theme.focusRingClass}
              onChangeValue={handleSellingPriceChange}
              className="flex-1"
              inputClassName="text-lg font-bold text-center"
              ariaLabel="Preço de venda simulado (R$)"
            />
            <button
              type="button"
              onClick={() =>
                handleSellingPriceChange(
                  Math.max(0, Number((snapshot.sellingPrice + 0.5).toFixed(2)))
                )
              }
              className="h-11 w-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center text-slate-800 dark:text-white transition-colors cursor-pointer shrink-0"
              aria-label="Aumentar preço de venda em R$ 0,50"
            >
              <Plus size={17} />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <span>
                Sugerido tabela:{' '}
                <strong className="text-slate-800 dark:text-slate-200">
                  {formatMoney(snapshot.suggestedTablePrice)}
                </strong>
              </span>
              <ContextualHelp
                testId={`${resolvedHelpPrefix}-help-official-table-price`}
                title="Sugerido pela tabela"
                text="Preço oficial calculado pela tabela padrão do sistema considerando CMV, CFI da Empresa e a meta de margem salva."
              />
            </span>

            {Math.abs(simulation.requiredPriceForConfiguredMargin - snapshot.sellingPrice) >=
              0.05 && (
              <div className="ml-auto flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    handleSellingPriceChange(
                      Number(simulation.requiredPriceForConfiguredMargin.toFixed(2))
                    )
                  }
                  className={`px-2.5 py-1 rounded-lg border text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1 ${theme.softBadgeClass}`}
                >
                  <Sparkles size={12} />
                  <span>
                    Aplicar meta global ({formatPercent(targetMarginPct)}):{' '}
                    {formatMoney(simulation.requiredPriceForConfiguredMargin)}
                  </span>
                </button>
                <ContextualHelp
                  testId={`${resolvedHelpPrefix}-help-simulate-target-margin`}
                  title="Aplicar preço da meta global"
                  text="Preenche na simulação o preço calculado para preservar a meta global considerando as entregas e cupons ativos."
                />
              </div>
            )}
          </div>
        </div>

        {/* Preço praticado salvo (separado visualmente e protegido contra sobrescrita automática) */}
        {showPracticedCard && (
          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5 flex flex-col justify-between space-y-2.5">
            <div>
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {channel === 'loja'
                    ? 'Preço praticado salvo no cardápio'
                    : `Preço praticado salvo (${theme.label})`}
                </span>
                <ContextualHelp
                  testId={`${resolvedHelpPrefix}-help-practiced-saved`}
                  title={`Preço praticado (${theme.label})`}
                  text="Valor oficial salvo para este canal. Alterar a margem ou simular preços nunca altera este valor automaticamente; ele só muda após sua confirmação no botão de salvar."
                />
              </div>
              <div className="text-xl font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
                {snapshot.practicedSavedPrice > 0
                  ? formatMoney(snapshot.practicedSavedPrice)
                  : 'Não definido'}
              </div>
            </div>

            <div className="space-y-1.5">
              {snapshot.practicedSavedPrice > 0 &&
                Math.abs(snapshot.sellingPrice - snapshot.practicedSavedPrice) >= 0.01 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleSellingPriceChange(snapshot.practicedSavedPrice)}
                      className="flex-1 py-1.5 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer transition-colors"
                    >
                      Simular com preço salvo
                    </button>
                    <ContextualHelp
                      testId={`${resolvedHelpPrefix}-help-load-practiced`}
                      title="Simular com preço salvo"
                      text="Carrega o preço praticado salvo neste canal para descobrir qual margem e qual lucro em reais ele entrega hoje."
                    />
                  </div>
                )}

              {canSaveAsPracticedStore && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      effectiveSaveHandler?.(Number(snapshot.sellingPrice.toFixed(2)))
                    }
                    className="flex-1 py-2 px-3 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Save size={13} />
                    <span>
                      {saveChannelPriceLabel ||
                        (channel === 'loja'
                          ? `Salvar ${formatMoney(snapshot.sellingPrice)} no cardápio`
                          : `Salvar ${formatMoney(snapshot.sellingPrice)} em ${theme.label}`)}
                    </span>
                  </button>
                  <ContextualHelp
                    testId={`${resolvedHelpPrefix}-help-save-practiced`}
                    title="Salvar preço praticado"
                    text="Ação explícita: grava o preço simulado atual como preço praticado oficial apenas neste canal, sem sobrescrever os demais canais."
                  />
                </div>
              )}

              {isAlreadyPracticed && (
                <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  <Check size={13} />
                  <span>Simulação igual ao preço salvo</span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* BARRA DE COMPOSIÇÃO DO PREÇO DE VENDA (CFI · CMV · LUCRO) */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5 space-y-2.5 tabular-nums">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-600 inline-block" />
              CFI: <strong>{formatMoney(snapshot.cfiReais)}</strong> ({formatPercent(snapshot.cfiPct)})
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" />
              CMV: <strong>{formatMoney(snapshot.cmvReais)}</strong> ({formatPercent(snapshot.cmvPct)})
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
              <span
                className={`w-2.5 h-2.5 rounded-full inline-block ${
                  snapshot.profitReais >= 0 ? 'bg-emerald-600' : 'bg-red-600'
                }`}
              />
              Lucro:{' '}
              <strong
                className={
                  snapshot.profitReais >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-red-600 dark:text-red-400'
                }
              >
                {formatMoney(snapshot.profitReais)}
              </strong>{' '}
              ({formatPercent(snapshot.obtainedMarginPct)})
            </span>
          </div>

          <ContextualHelp
            testId={`${resolvedHelpPrefix}-help-composition-bar`}
            title={`Composição do preço (${theme.label})`}
            text={`Mostra quanto do preço em ${theme.label} vai para pagar o CFI da Empresa, quanto paga o CMV (ingredientes + embalagem) e quanto sobra como lucro líquido em reais e percentual.`}
          />
        </div>

        <div
          className="h-2.5 w-full rounded-full overflow-hidden bg-slate-200 dark:bg-slate-800 flex"
          aria-hidden="true"
        >
          {barCfiPct > 0 && (
            <div
              className="h-full bg-blue-600 transition-all duration-200"
              style={{ width: `${formatPercent(barCfiPct)}` }}
            />
          )}
          {barCmvPct > 0 && (
            <div
              className="h-full bg-amber-500 transition-all duration-200"
              style={{ width: `${formatPercent(barCmvPct)}` }}
            />
          )}
          {barProfitPct > 0 && (
            <div
              className="h-full bg-emerald-600 transition-all duration-200"
              style={{ width: `${formatPercent(barProfitPct)}` }}
            />
          )}
        </div>
      </div>

      {/* SLIDER DE MARGEM (0% A 100%) + MARGEM DESEJADA / OBTIDA / DIFERENÇA / LUCRO R$ */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-extrabold text-slate-800 dark:text-slate-100">
              👉 Arraste para ajustar seu lucro (0% a 100%)
            </span>
            <ContextualHelp
              testId={`${resolvedHelpPrefix}-help-margin-slider`}
              title="Slider de margem desejada"
              text="Arraste entre 0% e 100% para calcular o preço ideal automaticamente. Atenção: lucro de 100% sobre o preço é o limite matemático — como CFI e taxas também saem do preço, margens muito altas podem ser inviáveis e o sistema avisa o máximo possível sem quebrar a conta. Ao editar o preço de venda acima, o slider acompanha a margem obtida."
            />
          </div>

          <div
            data-testid="bidirectional-margin-delta"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-bold tabular-nums ${deltaToneClass}`}
          >
            <span>{snapshot.deltaStatusLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{formattedDeltaPP}</span>
            <ContextualHelp
              testId={`${resolvedHelpPrefix}-help-margin-delta`}
              title="Diferença entre margem obtida e desejada"
              text="Compara em pontos percentuais (p.p.) a margem obtida no preço atual com a margem desejada definida por você. Também explica a diferença em relação à margem sobre repasse líquido e à margem de contribuição."
            />
          </div>
        </div>

        {/* Alerta de inviabilidade matemática quando CFI + margem >= 100% */}
        {!snapshot.isDesiredMarginFeasible && snapshot.infeasibilityReason && (
          <div
            role="alert"
            data-testid="bidirectional-margin-infeasible-alert"
            className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-red-800 dark:text-red-200"
          >
            <AlertTriangle size={16} className="text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-bold">Margem fora do limite matemático</p>
              <p>{snapshot.infeasibilityReason}</p>
            </div>
          </div>
        )}

        {/* Explicação para leigo, visível sem hover */}
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-3 text-sm text-slate-800 dark:text-slate-100 space-y-1">
          <p>
            <strong>Para que serve:</strong> aqui você define quanto quer lucrar em cada venda.
          </p>
          <p>
            <strong>Como fazer:</strong> arraste a bolinha — o preço e o lucro mudam na hora. Na
            venda direta, a % que você escolher vale também para iFood, 99Food e Keeta: o preço
            lá se ajusta sozinho para você ganhar o mesmo lucro. Nada é salvo até você clicar em
            aplicar/salvar.
          </p>
        </div>

        {/* Slider visual 0%–100% */}
        <div className="space-y-2">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => handleDesiredMarginChange(desiredMarginPct - 1)}
              className="h-9 w-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center text-slate-800 dark:text-white transition-colors cursor-pointer shrink-0"
              aria-label="Diminuir margem desejada em 1%"
            >
              <Minus size={15} />
            </button>

            <div className="flex-1 space-y-1.5">
              <div className="flex items-end justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  ◀ menos lucro
                </span>
                <span
                  data-testid="bidirectional-margin-big-pct"
                  className="text-3xl sm:text-4xl font-black tabular-nums text-emerald-600 dark:text-emerald-400 leading-none"
                >
                  {formatPercent(snapshot.desiredMarginPct)}
                </span>
                <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  mais lucro ▶
                </span>
              </div>
              <input
                type="range"
                min={BIDIRECTIONAL_SLIDER_MIN}
                max={BIDIRECTIONAL_SLIDER_MAX}
                step="0.1"
                value={snapshot.sliderVisualValue}
                onChange={(e) => handleDesiredMarginChange(parseFloat(e.target.value))}
                aria-label="Slider de margem desejada de 0% a 100% — arraste para ajustar seu lucro"
                title="Arraste para ajustar seu lucro"
                className="margin-profit-slider w-full cursor-grab active:cursor-grabbing"
                style={{
                  background:
                    'linear-gradient(to right, #DC2626 0%, #F97316 20%, #FACC15 40%, #84CC16 65%, #16A34A 100%)',
                }}
              />
              <p className="text-center text-xs font-bold text-slate-600 dark:text-slate-300">
                Arraste a bolinha para ajustar seu lucro — o preço muda na hora
              </p>

              <div className="grid grid-cols-6 text-[10px] tabular-nums text-slate-500 dark:text-slate-400 leading-tight">
                {SLIDER_TICKS.map((tick, idx) => (
                  <div
                    key={tick.pct}
                    className={
                      idx === 0
                        ? 'text-left'
                        : idx === SLIDER_TICKS.length - 1
                        ? 'text-right'
                        : 'text-center'
                    }
                  >
                    <span className="block font-bold text-slate-700 dark:text-slate-300">
                      {formatPercent(tick.pct)}
                    </span>
                    <span className="hidden sm:block text-[9px] text-slate-400 dark:text-slate-500">
                      {tick.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleDesiredMarginChange(desiredMarginPct + 1)}
              className="h-9 w-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center text-slate-800 dark:text-white transition-colors cursor-pointer shrink-0"
              aria-label="Aumentar margem desejada em 1%"
            >
              <Plus size={15} />
            </button>
          </div>

          {snapshot.isSliderOutOfVisualRange && snapshot.sliderRangeNotice && (
            <p
              data-testid="slider-out-of-range-notice"
              className="text-[11px] font-medium text-amber-700 dark:text-amber-300 tabular-nums"
            >
              {snapshot.sliderRangeNotice}
            </p>
          )}
        </div>

        {/* Inputs e leituras simultâneas: Margem Desejada %, Margem Obtida %, Lucro R$ */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          {/* Margem desejada (%) editável */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Margem desejada (%)
              </label>
              <ContextualHelp
                testId={`${resolvedHelpPrefix}-help-desired-margin-input`}
                title="Margem percentual desejada"
                text={`Percentual de lucro líquido desejado ${resolvedMarginBasis === 'net_transfer' ? 'sobre o repasse líquido' : 'sobre o preço de venda'} em ${theme.label}. Ao alterar aqui, o sistema recalcula o preço sugerido sem modificar o preço praticado salvo.`}
              />
            </div>
            <SyncedNumberInput
              value={snapshot.desiredMarginPct}
              step="0.5"
              min={-95}
              max={100}
              suffix="%"
              focusRingClass={theme.focusRingClass}
              onChangeValue={handleDesiredMarginChange}
              inputClassName="text-center"
              ariaLabel="Margem percentual desejada (%)"
            />
          </div>

          {/* Margem obtida (%) calculada pelo motor */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5">
              <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Margem obtida (%)
              </span>
              <ContextualHelp
                testId={`${resolvedHelpPrefix}-help-obtained-margin`}
                title="Margem percentual obtida"
                text="Margem líquida real resultante do preço de venda atual após descontar CMV, CFI da Empresa, frete e cupom. Diferente da margem de contribuição (que não inclui custos fixos)."
              />
            </div>
            <div
              data-testid="bidirectional-obtained-margin-value"
              className={`h-[42px] rounded-xl border px-3 flex items-center justify-between text-sm font-bold tabular-nums ${
                snapshot.obtainedMarginPct >= 0
                  ? 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/70 text-emerald-600 dark:text-emerald-400'
                  : 'border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400'
              }`}
            >
              <span>{formatPercent(snapshot.obtainedMarginPct)}</span>
              {snapshot.isDesiredMarginFeasible &&
                Math.abs(snapshot.marginDeltaPP) >= 0.05 && (
                  <button
                    type="button"
                    onClick={() => handleDesiredMarginChange(snapshot.desiredMarginPct)}
                    className="text-[11px] font-semibold text-purple-600 dark:text-purple-400 hover:underline cursor-pointer"
                  >
                    Igualar meta
                  </button>
                )}
            </div>
          </div>

          {/* Lucro em reais (R$) editável bidirecionalmente */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Lucro em reais (R$)
              </label>
              <ContextualHelp
                testId={`${resolvedHelpPrefix}-help-profit-reais-input`}
                title="Lucro líquido em reais"
                text="Valor líquido em reais por unidade após CMV, CFI e entregas. Você também pode digitar quanto quer ganhar em R$ para encontrar o preço correspondente."
              />
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  handleProfitReaisChange(Number((snapshot.profitReais - 1).toFixed(2)))
                }
                className="h-[42px] w-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center text-slate-800 dark:text-white cursor-pointer shrink-0"
                aria-label="Diminuir lucro em R$ 1,00"
              >
                <Minus size={15} />
              </button>
              <SyncedNumberInput
                value={snapshot.profitReais}
                step="0.50"
                min={-999}
                prefix="R$"
                focusRingClass={theme.focusRingClass}
                onChangeValue={handleProfitReaisChange}
                className="flex-1"
                inputClassName="text-center"
                ariaLabel="Lucro desejado em reais (R$)"
              />
              <button
                type="button"
                onClick={() =>
                  handleProfitReaisChange(Number((snapshot.profitReais + 1).toFixed(2)))
                }
                className="h-[42px] w-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center text-slate-800 dark:text-white cursor-pointer shrink-0"
                aria-label="Aumentar lucro em R$ 1,00"
              >
                <Plus size={15} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
