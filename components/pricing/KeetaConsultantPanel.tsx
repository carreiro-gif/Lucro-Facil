import React, { useState } from 'react';
import {
  AlertTriangle,
  Bike,
  Check,
  Edit3,
  Layers,
  Minus,
  Percent,
  Plus,
  RotateCcw,
  Save,
  Settings,
  Sparkles,
  Tag,
  Trash2,
  Truck,
} from 'lucide-react';
import {
  KeetaCouponKind,
  KeetaCouponValueMode,
  KeetaDistanceBand,
  KeetaFeeBaseMode,
  KeetaFreightMode,
  PlatformConfig,
} from '../../types';
import { formatMoney, formatPercent } from '../../constants';
import { ChannelTheme, UNSELECTED_OPTION_CLASS } from './channelTheme';
import { ProductPricingSnapshot } from './pricingCalc';
import { ChannelSimOptions, SimulationResult } from './pricingSimulation';
import {
  KeetaProfitGoalMode,
  KeetaProfitPctBasis,
  cloneKeetaDistanceBands,
} from './keetaCalc';
import { SyncedNumberInput } from './SyncedNumberInput';
import { ContextualHelp } from './ContextualHelp';
import { AdvancedProfitAdjustment } from './MarketplaceSameProfitCard';

interface KeetaConsultantPanelProps {
  snapshot: ProductPricingSnapshot;
  platformConfig: PlatformConfig;
  options: ChannelSimOptions;
  simulation: SimulationResult;
  theme: ChannelTheme;
  targetMarginPct: number;
  onUpdateOptions: (updater: (prev: ChannelSimOptions) => ChannelSimOptions) => void;
  onSavePracticedKeetaPrice?: (price: number) => void;
  onSaveGlobalKeetaBands?: (bands: KeetaDistanceBand[]) => void;
  onOpenGlobalConfig?: () => void;
}

export const KeetaConsultantPanel: React.FC<KeetaConsultantPanelProps> = ({
  snapshot,
  platformConfig,
  options,
  simulation,
  theme,
  targetMarginPct,
  onUpdateOptions,
  onSavePracticedKeetaPrice,
  onSaveGlobalKeetaBands,
  onOpenGlobalConfig,
}) => {
  const [showRatesEditor, setShowRatesEditor] = useState(false);
  const [showBandsEditor, setShowBandsEditor] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const keeta = simulation.keeta;
  if (!keeta) return null;

  const logistics = keeta.logistics;
  const coupon = keeta.coupon;
  const isPlatformDelivery = keeta.deliveryMode === 'platform';
  const activeGoalMode = keeta.profitGoalMode;
  const isManualPrice = options.simulatedProductPrice !== null;

  const bands = cloneKeetaDistanceBands(
    options.keetaDistanceBands ?? platformConfig.keeta.distanceBands
  );

  const positiveRecoveryTarget =
    snapshot.profitReaisOnSuggested > 0.005
      ? snapshot.profitReaisOnSuggested
      : Math.max(0, Number((keeta.storeReferencePrice * (targetMarginPct / 100)).toFixed(2)));

  const selectGoalMode = (mode: KeetaProfitGoalMode, targetVal?: number) => {
    onUpdateOptions((prev) => ({
      ...prev,
      simulatedProductPrice: null,
      keetaProfitGoalMode: mode,
      keetaTargetProfitPct:
        mode === 'custom_pct' && targetVal !== undefined
          ? targetVal
          : mode === 'same_store_pct'
          ? targetMarginPct
          : prev.keetaTargetProfitPct ?? targetMarginPct,
      keetaTargetProfitReais:
        mode === 'custom_reais' && targetVal !== undefined
          ? targetVal
          : mode === 'preserve_store_reais'
          ? Number(
              (keeta.storeReferenceStatus === 'profit'
                ? keeta.storeReferenceProfitReais
                : positiveRecoveryTarget
              ).toFixed(2)
            )
          : prev.keetaTargetProfitReais ?? Number(positiveRecoveryTarget.toFixed(2)),
    }));
  };

  const handleManualPriceChange = (val: number) => {
    onUpdateOptions((prev) => ({
      ...prev,
      simulatedProductPrice: Math.max(0, Number(val.toFixed(2))),
      keetaProfitGoalMode: 'manual_price',
    }));
  };

  const handleSavePracticed = () => {
    if (!onSavePracticedKeetaPrice || simulation.productPrice <= 0) return;
    onSavePracticedKeetaPrice(Number(simulation.productPrice.toFixed(2)));
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2200);
  };

  const updateBands = (nextBands: KeetaDistanceBand[], selectBandId?: string) => {
    onUpdateOptions((prev) => ({
      ...prev,
      keetaDistanceBands: nextBands,
      keetaDistanceBandId: selectBandId ?? prev.keetaDistanceBandId,
    }));
  };

  const handleBandFieldChange = (
    bandId: string,
    field: 'minKm' | 'maxKm' | 'logisticsCost' | 'customerFreight' | 'deliveryDiscount',
    raw: string
  ) => {
    const trimmed = raw.trim();
    const parsed = trimmed === '' ? null : Number(trimmed.replace(',', '.'));
    const nextValue =
      parsed !== null && Number.isFinite(parsed) && parsed >= 0
        ? Number(parsed.toFixed(2))
        : null;
    updateBands(bands.map((b) => (b.id === bandId ? { ...b, [field]: nextValue } : b)));
  };

  const handleBandLabelChange = (bandId: string, label: string) => {
    updateBands(bands.map((b) => (b.id === bandId ? { ...b, label } : b)));
  };

  const handleAddBand = () => {
    const newBand: KeetaDistanceBand = {
      id: `keeta_band_${Date.now().toString(36)}`,
      label: `Faixa ${bands.length + 1}`,
      minKm: null,
      maxKm: null,
      logisticsCost: null,
      customerFreight: null,
      deliveryDiscount: null,
    };
    updateBands([...bands, newBand], newBand.id);
  };

  const handleRemoveBand = (bandId: string) => {
    if (bands.length <= 1) return;
    const filtered = bands.filter((b) => b.id !== bandId);
    const nextSelected =
      logistics.selectedBandId === bandId ? filtered[0]?.id : logistics.selectedBandId;
    updateBands(filtered, nextSelected);
  };

  const selectCouponKind = (kind: KeetaCouponKind) => {
    onUpdateOptions((prev) => ({
      ...prev,
      keetaCouponKind: kind,
      promoType:
        kind === 'store_coupon'
          ? 'store_coupon'
          : kind === 'keeta_coupon'
          ? 'platform_coupon'
          : 'none',
    }));
  };

  const selectFreightMode = (mode: KeetaFreightMode) => {
    onUpdateOptions((prev) => ({
      ...prev,
      keetaFreightMode: mode,
      freightMode: mode === 'free_store' ? 'free' : 'charged',
    }));
  };

  return (
    <div className="space-y-6" data-testid="keeta-consultant-panel">
      {/* 1. TAXAS DA KEETA */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Percent size={15} className={theme.accentTextClass} />
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
              Taxas da Keeta ({isPlatformDelivery ? 'Logística Keeta' : 'Logística própria'})
            </h4>
            <ContextualHelp
              testId="keeta-help-rates-header"
              title="Taxas contratuais da Keeta"
              text="Percentuais de comissão, pagamento online e antecipação configurados para sua loja. O sistema respeita explicitamente 0,00% quando configurado, sem aplicar pisos ocultos."
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowRatesEditor(!showRatesEditor)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              <Edit3 size={12} />
              <span>{showRatesEditor ? 'Fechar taxas' : 'Editar taxas'}</span>
            </button>
            <ContextualHelp
              testId="keeta-help-edit-rates-btn"
              title="Editar taxas nesta simulação"
              text="Permite ajustar comissão, pagamento online ou antecipação apenas nesta simulação, inclusive testando taxa 0,00% em algum componente."
            />

            {onOpenGlobalConfig && (
              <>
                <button
                  type="button"
                  onClick={onOpenGlobalConfig}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Settings size={12} />
                  <span>Taxas globais</span>
                </button>
                <ContextualHelp
                  testId="keeta-help-global-config-btn"
                  title="Abrir Taxas Globais da Keeta"
                  text="Abre as configurações padrão da loja para Keeta, onde você salva comissão por modalidade, faixas de distância, frete padrão e base de cálculo."
                />
              </>
            )}
          </div>
        </div>

        {/* Seletor de modalidade logística */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="relative">
            <button
              type="button"
              data-testid="keeta-mode-platform"
              onClick={() =>
                onUpdateOptions((prev) => ({
                  ...prev,
                  deliveryMode: 'platform',
                  commissionPctOverride: undefined,
                }))
              }
              className={`w-full min-h-[48px] px-3.5 py-2 pr-9 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                isPlatformDelivery ? theme.selectedButtonClass : UNSELECTED_OPTION_CLASS
              }`}
            >
              <Truck size={16} className="shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-bold">Logística Keeta</div>
                <div
                  className={`text-[11px] truncate ${
                    isPlatformDelivery
                      ? theme.activeSubtext
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  Entrega pela plataforma · faixas por km
                </div>
              </div>
            </button>
            <div className="absolute top-2.5 right-2 z-10">
              <ContextualHelp
                testId="keeta-help-mode-platform"
                title="Logística Keeta"
                tone={isPlatformDelivery ? 'onActive' : 'neutral'}
                text="Nesta modalidade a entrega é feita pela rede logística da Keeta. O sistema usa a comissão configurada para entrega pela plataforma e os custos reais das faixas de distância, sem misturar com entregador próprio."
              />
            </div>
          </div>

          <div className="relative">
            <button
              type="button"
              data-testid="keeta-mode-own"
              onClick={() =>
                onUpdateOptions((prev) => ({
                  ...prev,
                  deliveryMode: 'own',
                  commissionPctOverride: undefined,
                }))
              }
              className={`w-full min-h-[48px] px-3.5 py-2 pr-9 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                !isPlatformDelivery ? theme.selectedButtonClass : UNSELECTED_OPTION_CLASS
              }`}
            >
              <Bike size={16} className="shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-bold">Logística própria</div>
                <div
                  className={`text-[11px] truncate ${
                    !isPlatformDelivery
                      ? theme.activeSubtext
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  Motoboy da loja · custo próprio
                </div>
              </div>
            </button>
            <div className="absolute top-2.5 right-2 z-10">
              <ContextualHelp
                testId="keeta-help-mode-own"
                title="Logística própria na Keeta"
                tone={!isPlatformDelivery ? 'onActive' : 'neutral'}
                text="Nesta modalidade sua loja faz a entrega com entregador próprio. O sistema usa a comissão de entrega própria, considera o custo pago ao motoboy e nunca mistura com taxas das faixas da Keeta."
              />
            </div>
          </div>
        </div>

        {/* Cards de resumo das taxas */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">Comissão</span>
              <ContextualHelp
                testId="keeta-help-rate-commission"
                title="Comissão da Keeta"
                text="Percentual cobrado pela Keeta sobre a base configurada de taxas. Aceita 0,00% se sua operação tiver isenção contratual."
              />
            </div>
            <strong className="text-base font-bold text-slate-900 dark:text-white block mt-0.5">
              {formatPercent(keeta.commissionPct)}
            </strong>
            <span className="text-[11px] text-slate-400 block">
              {keeta.commissionPct === 0 ? '0,00% configurado' : isPlatformDelivery ? 'Logística Keeta' : 'Entrega própria'}
            </span>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">Pagto online</span>
              <ContextualHelp
                testId="keeta-help-rate-online"
                title="Taxa de pagamento online"
                text="Percentual cobrado pela Keeta sobre transações pagas online pelo aplicativo. Pode ser 0,00% se configurado."
              />
            </div>
            <strong className="text-base font-bold text-slate-900 dark:text-white block mt-0.5">
              {formatPercent(keeta.onlinePaymentPct)}
            </strong>
            <span className="text-[11px] text-slate-400 block">
              {keeta.onlinePaymentPct === 0 ? '0,00% configurado' : 'Processamento online'}
            </span>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">Antecipação</span>
              <ContextualHelp
                testId="keeta-help-rate-anticipation"
                title="Taxa de antecipação"
                text="Percentual de antecipação de recebíveis, caso contratado. Mantenha 0,00% se o repasse da Keeta não cobrar antecipação."
              />
            </div>
            <strong className="text-base font-bold text-slate-900 dark:text-white block mt-0.5">
              {formatPercent(keeta.anticipationPct)}
            </strong>
            <span className="text-[11px] text-slate-400 block">
              {keeta.anticipationPct === 0 ? '0,00% configurado' : 'Recebimento antecipado'}
            </span>
          </div>

          <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/25 p-3">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                Total taxas
              </span>
              <ContextualHelp
                testId="keeta-help-rate-total"
                title="Total de taxas percentuais Keeta"
                text="Soma de Comissão + Pagamento online + Antecipação aplicada sobre a base de cálculo selecionada para o pedido."
              />
            </div>
            <strong className="text-base font-bold text-emerald-800 dark:text-emerald-300 block mt-0.5">
              {formatPercent(keeta.totalFeesPct)}
            </strong>
            <span className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80 block">
              Base: {formatMoney(keeta.feeBaseReais)}
            </span>
          </div>
        </div>

        {showRatesEditor && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <div className="flex items-center gap-1.5 mb-1">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Comissão (%)
                </label>
                <ContextualHelp
                  testId="keeta-help-input-commission"
                  title="Editar comissão Keeta"
                  text="Informe a comissão percentual cobrada pela Keeta nesta simulação (inclusive 0%)."
                />
              </div>
              <SyncedNumberInput
                value={keeta.commissionPct}
                step="0.1"
                min={0}
                max={60}
                suffix="%"
                focusRingClass={theme.focusRingClass}
                onChangeValue={(val) =>
                  onUpdateOptions((prev) => ({
                    ...prev,
                    commissionPctOverride: Math.max(0, Number(val.toFixed(2))),
                  }))
                }
                ariaLabel="Comissão Keeta (%)"
              />
            </div>

            <div>
              <div className="flex items-center gap-1.5 mb-1">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Pagamento online (%)
                </label>
                <ContextualHelp
                  testId="keeta-help-input-online"
                  title="Editar pagamento online Keeta"
                  text="Percentual de transação online cobrado pela plataforma (inclusive 0%)."
                />
              </div>
              <SyncedNumberInput
                value={keeta.onlinePaymentPct}
                step="0.1"
                min={0}
                max={20}
                suffix="%"
                focusRingClass={theme.focusRingClass}
                onChangeValue={(val) =>
                  onUpdateOptions((prev) => ({
                    ...prev,
                    keetaOnlinePaymentPctOverride: Math.max(0, Number(val.toFixed(2))),
                  }))
                }
                ariaLabel="Pagamento online Keeta (%)"
              />
            </div>

            <div>
              <div className="flex items-center gap-1.5 mb-1">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Antecipação (%)
                </label>
                <ContextualHelp
                  testId="keeta-help-input-anticipation"
                  title="Editar antecipação Keeta"
                  text="Percentual de antecipação de recebíveis aplicado na simulação (inclusive 0%)."
                />
              </div>
              <SyncedNumberInput
                value={keeta.anticipationPct}
                step="0.1"
                min={0}
                max={20}
                suffix="%"
                focusRingClass={theme.focusRingClass}
                onChangeValue={(val) =>
                  onUpdateOptions((prev) => ({
                    ...prev,
                    keetaAnticipationPctOverride: Math.max(0, Number(val.toFixed(2))),
                  }))
                }
                ariaLabel="Antecipação Keeta (%)"
              />
            </div>
          </div>
        )}
      </section>

      {/* 2. PRODUTO NA KEETA & ALERTAS */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                Produto na Keeta
              </span>
              <ContextualHelp
                testId="keeta-help-product-header"
                title="Precificação do produto na Keeta"
                text="Calcula o preço no cardápio da Keeta considerando taxas da plataforma, logística escolhida, cupons, CFI da Empresa e CMV."
              />
            </div>
            <h5 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              {!keeta.hasViableSolution
                ? 'Ajuste o desconto ou a meta para encontrar um preço viável'
                : isManualPrice
                ? `Simulando preço manual na Keeta: ${formatMoney(simulation.productPrice)}`
                : `Preço recomendado na Keeta: ${formatMoney(simulation.productPrice)}`}
            </h5>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isManualPrice && keeta.permanentRecommendedPrice !== null && (
              <>
                <button
                  type="button"
                  onClick={() => selectGoalMode('preserve_store_reais')}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${theme.softBadgeClass}`}
                >
                  <RotateCcw size={12} />
                  <span>Usar recomendado ({formatMoney(keeta.permanentRecommendedPrice)})</span>
                </button>
                <ContextualHelp
                  testId="keeta-help-use-recommended"
                  title="Voltar ao preço recomendado"
                  text="Desativa o preço manual e recalcula automaticamente o preço necessário para cumprir a meta de lucro escolhida."
                />
              </>
            )}

            {onSavePracticedKeetaPrice && simulation.productPrice > 0 && (
              <>
                <button
                  type="button"
                  data-testid="keeta-save-practiced-price-btn"
                  onClick={handleSavePracticed}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  {savedNotice ? <Check size={14} /> : <Save size={14} />}
                  <span>
                    {savedNotice
                      ? 'Preço Keeta salvo!'
                      : `Salvar praticado (${formatMoney(simulation.productPrice)})`}
                  </span>
                </button>
                <ContextualHelp
                  testId="keeta-help-save-practiced"
                  title="Salvar preço praticado na Keeta"
                  text="Grava este valor como preço praticado oficial deste produto na Keeta (product.pricing.keeta.practicedPrice) para referência no painel."
                />
              </>
            )}
          </div>
        </div>

        {/* Cards comparativos Loja vs Keeta + Preço manual */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-stretch">
          <div className="md:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5 space-y-1 tabular-nums">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Referência na Loja ({keeta.storeReferenceSource === 'practiced' ? 'Praticado' : 'Sugerido'})
              </span>
              <ContextualHelp
                testId="keeta-help-store-ref"
                title="Referência da Venda Direta"
                text="Compara seu preço e lucro na venda direta da loja com o cenário da Keeta para evitar que a plataforma pague menos por unidade do que o balcão."
              />
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <strong className="text-base font-bold text-slate-900 dark:text-white">
                {formatMoney(keeta.storeReferencePrice)}
              </strong>
              <span
                className={`text-xs font-bold ${
                  keeta.storeReferenceProfitReais > 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : keeta.storeReferenceProfitReais < 0
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                Lucro {formatMoney(keeta.storeReferenceProfitReais)} ({formatPercent(keeta.storeReferenceProfitPct)})
              </span>
            </div>
            {keeta.practicedKeetaPrice > 0 && (
              <div className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                Praticado Keeta salvo: <strong>{formatMoney(keeta.practicedKeetaPrice)}</strong>
              </div>
            )}
          </div>

          <div className="md:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Preço no cardápio da Keeta (simulação manual ou meta)
              </label>
              <ContextualHelp
                testId="keeta-help-manual-price"
                title="Preço anunciado na Keeta"
                text="Digite ou ajuste manualmente o preço do item na Keeta para testar a lucratividade real e o extrato conciliado. Qualquer alteração recalcula cupons, taxas e lucro instantaneamente."
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleManualPriceChange(Math.max(0, simulation.productPrice - 0.5))}
                className="h-11 w-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center text-slate-800 dark:text-white cursor-pointer shrink-0"
                aria-label="Diminuir preço na Keeta em R$ 0,50"
              >
                <Minus size={16} />
              </button>
              <SyncedNumberInput
                value={Number(simulation.productPrice.toFixed(2))}
                step="0.50"
                min={0}
                prefix="R$"
                focusRingClass={theme.focusRingClass}
                onChangeValue={handleManualPriceChange}
                className="flex-1"
                inputClassName="text-base font-bold text-center"
                ariaLabel="Preço anunciado na Keeta (R$)"
              />
              <button
                type="button"
                onClick={() => handleManualPriceChange(simulation.productPrice + 0.5)}
                className="h-11 w-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center text-slate-800 dark:text-white cursor-pointer shrink-0"
                aria-label="Aumentar preço na Keeta em R$ 0,50"
              >
                <Plus size={16} />
              </button>
            </div>
          </div>
        </div>

        {/* Alertas transparentes */}
        {!keeta.hasViableSolution && keeta.infeasibleSolutionMessage && (
          <div
            data-testid="keeta-infeasible-alert"
            className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-800 dark:text-red-200 flex items-start gap-2"
          >
            <AlertTriangle size={14} className="shrink-0 mt-0.5" />
            <span>{keeta.infeasibleSolutionMessage}</span>
          </div>
        )}

        {keeta.isEstimateOnly && keeta.missingContractualData.length > 0 && (
          <div
            data-testid="keeta-estimate-alert"
            className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-3 text-xs text-amber-950 dark:text-amber-200 space-y-1.5"
          >
            <div className="flex items-start gap-2 font-bold">
              <AlertTriangle size={14} className="shrink-0 mt-0.5 text-amber-700 dark:text-amber-400" />
              <span>Simulação em modo de estimativa — atenção aos itens pendentes ou não confirmados:</span>
            </div>
            <ul className="list-disc pl-6 space-y-0.5">
              {keeta.missingContractualData.map((msg, idx) => (
                <li key={idx}>{msg}</li>
              ))}
            </ul>
          </div>
        )}

        {simulation.profitReais < -0.005 && (
          <div
            data-testid="keeta-loss-alert"
            className="rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-900 dark:text-red-200 flex items-start gap-2 tabular-nums"
          >
            <AlertTriangle size={14} className="shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
            <span>
              <strong>Prejuízo real detectado:</strong> neste preço na Keeta sua loja perde{' '}
              <strong>{formatMoney(Math.abs(simulation.profitReais))}</strong> por unidade vendida após taxas, logística, CFI da Empresa e CMV.
            </span>
          </div>
        )}
      </section>

      {/* 3. ENTREGA, FAIXAS DE DISTÂNCIA E MODO DE FRETE */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Truck size={15} className={theme.accentTextClass} />
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
              Entrega e Frete na Keeta ({isPlatformDelivery ? 'Logística Keeta' : 'Logística própria'})
            </h4>
            <ContextualHelp
              testId="keeta-help-delivery-header"
              title="Logística e frete na Keeta"
              text="Separa o custo real de entrega (Keeta por faixa de km ou motoboy próprio), o frete original, o desconto de entrega e quem realmente paga cada parcela."
            />
          </div>
        </div>

        {/* Subpainel Logística Keeta vs Logística própria */}
        {isPlatformDelivery ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  Faixas de distância (Logística Keeta)
                </span>
                <ContextualHelp
                  testId="keeta-help-bands-title"
                  title="Faixas de distância na Keeta"
                  text="Selecione uma faixa real de km ou use a média das faixas preenchidas. Faixas vazias (null) nunca são convertidas em zero nem entram na média."
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="keeta-toggle-bands-editor"
                  onClick={() => setShowBandsEditor(!showBandsEditor)}
                  className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Edit3 size={12} />
                  <span>{showBandsEditor ? 'Fechar edição de faixas' : 'Editar faixas'}</span>
                </button>
                <ContextualHelp
                  testId="keeta-help-edit-bands-btn"
                  title="Editar faixas de distância"
                  text="Abre o editor para cadastrar km mínimo/máximo, custo logístico real da Keeta, frete ao cliente e desconto de entrega por faixa, além de adicionar ou remover faixas."
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {bands.map((band) => {
                const selected =
                  logistics.logisticsSelection === 'band' &&
                  logistics.selectedBandId === band.id;
                return (
                  <div key={band.id} className="relative">
                    <button
                      type="button"
                      data-testid={`keeta-band-btn-${band.id}`}
                      onClick={() =>
                        onUpdateOptions((prev) => ({
                          ...prev,
                          keetaLogisticsSelection: 'band',
                          keetaDistanceBandId: band.id,
                          keetaOriginalFreight: band.customerFreight,
                          keetaDeliveryDiscount: band.deliveryDiscount,
                        }))
                      }
                      className={`w-full h-full px-3 py-2 pr-7 rounded-xl border text-left transition-all cursor-pointer tabular-nums ${
                        selected ? theme.selectedButtonClass : UNSELECTED_OPTION_CLASS
                      }`}
                    >
                      <div className="text-[11px] font-bold truncate">{band.label}</div>
                      <div
                        className={`text-xs font-bold mt-0.5 ${
                          selected
                            ? theme.activeSubtext
                            : band.logisticsCost === null
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {band.logisticsCost !== null
                          ? formatMoney(band.logisticsCost)
                          : 'Não informado'}
                      </div>
                    </button>
                    <div className="absolute top-1.5 right-1.5 z-10">
                      <ContextualHelp
                        testId={`keeta-help-band-${band.id}`}
                        title={`Faixa ${band.label}`}
                        tone={selected ? 'onActive' : 'neutral'}
                        text="Seleciona o custo logístico real desta faixa de distância para calcular o repasse líquido da Keeta."
                      />
                    </div>
                  </div>
                );
              })}

              <div className="relative">
                <button
                  type="button"
                  data-testid="keeta-band-average-btn"
                  onClick={() =>
                    onUpdateOptions((prev) => ({
                      ...prev,
                      keetaLogisticsSelection: 'average',
                      keetaOriginalFreight: logistics.bandAverages.averageCustomerFreight,
                      keetaDeliveryDiscount: logistics.bandAverages.averageDeliveryDiscount,
                    }))
                  }
                  className={`w-full h-full px-3 py-2 pr-7 rounded-xl border text-left transition-all cursor-pointer tabular-nums ${
                    logistics.logisticsSelection === 'average'
                      ? theme.selectedButtonClass
                      : UNSELECTED_OPTION_CLASS
                  }`}
                >
                  <div className="text-[11px] font-bold truncate">
                    Média ({logistics.bandAverages.validLogisticsCount}{' '}
                    {logistics.bandAverages.validLogisticsCount === 1 ? 'faixa' : 'faixas'})
                  </div>
                  <div
                    className={`text-xs font-bold mt-0.5 ${
                      logistics.logisticsSelection === 'average'
                        ? theme.activeSubtext
                        : 'text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {logistics.bandAverages.averageLogisticsCost !== null
                      ? formatMoney(logistics.bandAverages.averageLogisticsCost)
                      : 'Sem valores'}
                  </div>
                </button>
                <div className="absolute top-1.5 right-1.5 z-10">
                  <ContextualHelp
                    testId="keeta-help-band-average"
                    title="Média das faixas preenchidas"
                    tone={logistics.logisticsSelection === 'average' ? 'onActive' : 'neutral'}
                    text="Calcula a média aritmética usando exclusivamente as faixas com valor numérico preenchido, ignorando faixas vazias."
                  />
                </div>
              </div>
            </div>

            {showBandsEditor && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Editor completo de faixas (km, custo logístico, frete cliente e desconto)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      data-testid="keeta-add-band-btn"
                      onClick={handleAddBand}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer"
                    >
                      <Plus size={12} />
                      <span>Adicionar faixa</span>
                    </button>
                    {onSaveGlobalKeetaBands && (
                      <button
                        type="button"
                        data-testid="keeta-save-bands-global-btn"
                        onClick={() => onSaveGlobalKeetaBands(bands)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Save size={12} />
                        <span>Salvar na loja</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  {bands.map((band) => (
                    <div
                      key={band.id}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center rounded-lg border border-slate-100 dark:border-slate-800 p-2 bg-slate-50/70 dark:bg-slate-950/40"
                    >
                      <input
                        type="text"
                        value={band.label}
                        onChange={(e) => handleBandLabelChange(band.id, e.target.value)}
                        aria-label={`Nome da faixa ${band.label}`}
                        placeholder="Ex: 0 a 3 km"
                        className="sm:col-span-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-800 dark:text-white"
                      />
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        placeholder="Km mín"
                        value={Number(((band.minKm === null ? '' : band.minKm) || 0).toFixed(2))}
                        onChange={(e) => handleBandFieldChange(band.id, 'minKm', e.target.value)}
                        aria-label={`Km mínimo da faixa ${band.label}`}
                        className="sm:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5 text-xs font-semibold tabular-nums text-slate-800 dark:text-white"
                      />
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        placeholder="Km máx"
                        value={Number(((band.maxKm === null ? '' : band.maxKm) || 0).toFixed(2))}
                        onChange={(e) => handleBandFieldChange(band.id, 'maxKm', e.target.value)}
                        aria-label={`Km máximo da faixa ${band.label}`}
                        className="sm:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5 text-xs font-semibold tabular-nums text-slate-800 dark:text-white"
                      />
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="Logística R$"
                        value={Number(((band.logisticsCost === null ? '' : band.logisticsCost) || 0).toFixed(2))}
                        onChange={(e) =>
                          handleBandFieldChange(band.id, 'logisticsCost', e.target.value)
                        }
                        aria-label={`Custo logístico da faixa ${band.label}`}
                        className="sm:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5 text-xs font-bold tabular-nums text-slate-900 dark:text-white"
                      />
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="Frete R$"
                        value={Number(((band.customerFreight === null ? '' : band.customerFreight) || 0).toFixed(2))}
                        onChange={(e) =>
                          handleBandFieldChange(band.id, 'customerFreight', e.target.value)
                        }
                        aria-label={`Frete ao cliente da faixa ${band.label}`}
                        className="sm:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5 text-xs font-semibold tabular-nums text-slate-800 dark:text-white"
                      />
                      <div className="sm:col-span-1 flex items-center justify-end gap-1">
                        {bands.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveBand(band.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                            aria-label={`Remover faixa ${band.label}`}
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          /* Subpainel Logística própria */
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
            <div>
              <div className="flex items-center gap-1.5 mb-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Custo pago ao entregador próprio (R$/pedido)
                </label>
                <ContextualHelp
                  testId="keeta-help-own-courier"
                  title="Custo real do entregador próprio"
                  text="Valor pago pela sua loja ao motoboy por pedido na entrega própria. Não é misturado com faixas da Logística Keeta."
                />
              </div>
              <SyncedNumberInput
                value={options.deliveryCostPaid}
                step="0.50"
                min={0}
                prefix="R$"
                focusRingClass={theme.focusRingClass}
                onChangeValue={(val) =>
                  onUpdateOptions((prev) => ({
                    ...prev,
                    deliveryCostPaid: Math.max(0, Number(val.toFixed(2))),
                  }))
                }
                ariaLabel="Custo pago ao entregador próprio na Keeta (R$)"
              />
            </div>

            <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2.5">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Taxas Keeta incidem s/ frete próprio?
                </span>
                <ContextualHelp
                  testId="keeta-help-own-freight-fees"
                  title="Taxas sobre o frete na entrega própria"
                  text="Define se as taxas percentuais da Keeta também incidem sobre o frete cobrado do consumidor quando o pagamento é processado pelo aplicativo."
                />
              </div>
              <button
                type="button"
                onClick={() =>
                  onUpdateOptions((prev) => ({
                    ...prev,
                    keetaChargeFeesOnOwnFreight: !(prev.keetaChargeFeesOnOwnFreight ?? true),
                  }))
                }
                className={`px-2.5 py-1 rounded-lg border text-xs font-bold cursor-pointer ${
                  (options.keetaChargeFeesOnOwnFreight ?? true)
                    ? theme.selectedButtonClass
                    : UNSELECTED_OPTION_CLASS
                }`}
              >
                {(options.keetaChargeFeesOnOwnFreight ?? true) ? 'Sim' : 'Não'}
              </button>
            </div>
          </div>
        )}

        {/* Modos de Frete (4 opções) */}
        <div className="space-y-3">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Regra de frete ao consumidor
            </span>
            <ContextualHelp
              testId="keeta-help-freight-modes"
              title="Regra de frete na Keeta"
              text="Escolha como o frete é cobrado ou descontado para o cliente. O sistema nunca presume que a Keeta reembolsa descontos na entrega sem sua confirmação explícita."
            />
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
            {(
              [
                {
                  id: 'free_store',
                  title: 'Frete grátis (loja)',
                  sub: 'Cliente paga R$ 0,00',
                  help: 'Entrega grátis para o cliente. Qualquer custo promocional de entrega grátis ou motoboy fica claramente separado como custo absorvido pela loja.',
                },
                {
                  id: 'charged_full',
                  title: 'Frete cobrado integral',
                  sub: 'Cliente paga 100% do frete',
                  help: 'O frete original do pedido é pago integralmente pelo consumidor, sem desconto na taxa de entrega.',
                },
                {
                  id: 'partial_subsidy',
                  title: 'Subsídio parcial',
                  sub: 'Parte subsidiada / parte cliente',
                  help: 'Reduz o frete pago pelo consumidor com subsídio parcial. Somente gera crédito para a loja se você confirmar reembolso da Keeta.',
                },
                {
                  id: 'delivery_discount',
                  title: 'Desconto na entrega',
                  sub: 'Benefício na taxa de entrega',
                  help: 'Aplica desconto explícito sobre o frete original, separando frete pago pelo cliente, parcela da loja e eventual parcela confirmada da Keeta.',
                },
              ] as Array<{ id: KeetaFreightMode; title: string; sub: string; help: string }>
            ).map((fm) => {
              const active = logistics.freightMode === fm.id;
              return (
                <div key={fm.id} className="relative">
                  <button
                    type="button"
                    data-testid={`keeta-freight-mode-${fm.id}`}
                    onClick={() => selectFreightMode(fm.id)}
                    className={`w-full h-full min-h-[48px] px-3 py-2 pr-7 rounded-xl border text-left transition-all cursor-pointer ${
                      active ? theme.selectedButtonClass : UNSELECTED_OPTION_CLASS
                    }`}
                  >
                    <div className="text-xs font-bold leading-tight">{fm.title}</div>
                    <div
                      className={`text-[11px] mt-0.5 ${
                        active ? theme.activeSubtext : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {fm.sub}
                    </div>
                  </button>
                  <div className="absolute top-1.5 right-1.5 z-10">
                    <ContextualHelp
                      testId={`keeta-help-freight-${fm.id}`}
                      title={fm.title}
                      tone={active ? 'onActive' : 'neutral'}
                      text={fm.help}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {logistics.freightMode === 'free_store' ? (
              isPlatformDelivery && (
                <div>
                  <div className="flex items-center gap-1.5 mb-1">
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      Custo extra de frete grátis (loja) (R$)
                    </label>
                    <ContextualHelp
                      testId="keeta-help-free-store-cost"
                      title="Custo adicional de frete grátis"
                      text="Informe caso sua loja pague alguma taxa promocional adicional além do custo da faixa de logística para oferecer entrega grátis."
                    />
                  </div>
                  <SyncedNumberInput
                    value={options.keetaFreeDeliveryStoreCost ?? 0}
                    step="0.50"
                    min={0}
                    prefix="R$"
                    focusRingClass={theme.focusRingClass}
                    onChangeValue={(val) =>
                      onUpdateOptions((prev) => ({
                        ...prev,
                        keetaFreeDeliveryStoreCost: Math.max(0, Number(val.toFixed(2))),
                      }))
                    }
                    ariaLabel="Custo extra de frete grátis absorvido pela loja (R$)"
                  />
                </div>
              )
            ) : (
              <div>
                <div className="flex items-center gap-1.5 mb-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Frete original do pedido (R$)
                  </label>
                  <ContextualHelp
                    testId="keeta-help-original-freight"
                    title="Frete original antes de descontos"
                    text="Valor integral da entrega antes da aplicação de descontos ou subsídios na taxa de entrega."
                  />
                </div>
                <SyncedNumberInput
                  value={logistics.originalFreightPerOrder}
                  step="0.50"
                  min={0}
                  prefix="R$"
                  focusRingClass={theme.focusRingClass}
                  onChangeValue={(val) =>
                    onUpdateOptions((prev) => ({
                      ...prev,
                      keetaOriginalFreight: Math.max(0, Number(val.toFixed(2))),
                      freightChargedToCustomer: Math.max(0, Number(val.toFixed(2))),
                    }))
                  }
                  ariaLabel="Frete original do pedido na Keeta (R$)"
                />
              </div>
            )}

            {(logistics.freightMode === 'partial_subsidy' ||
              logistics.freightMode === 'delivery_discount') && (
              <>
                <div>
                  <div className="flex items-center gap-1.5 mb-1">
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      Desconto na taxa de entrega (R$)
                    </label>
                    <ContextualHelp
                      testId="keeta-help-delivery-discount"
                      title="Desconto concedido na entrega"
                      text="Valor abatido do frete original do cliente. A diferença (Frete original − Desconto) é o frete pago pelo cliente."
                    />
                  </div>
                  <SyncedNumberInput
                    value={logistics.deliveryDiscountPerOrder}
                    step="0.50"
                    min={0}
                    prefix="R$"
                    focusRingClass={theme.focusRingClass}
                    onChangeValue={(val) =>
                      onUpdateOptions((prev) => ({
                        ...prev,
                        keetaDeliveryDiscount: Math.max(0, Number(val.toFixed(2))),
                      }))
                    }
                    ariaLabel="Desconto na taxa de entrega (R$)"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1">
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      Parcela do desconto paga pela loja (%)
                    </label>
                    <ContextualHelp
                      testId="keeta-help-freight-store-share"
                      title="Divisão do desconto na entrega"
                      text="Define qual percentual do desconto de entrega pertence à loja (0% a 100%). Qualquer parcela atribuída à Keeta só entra como crédito após confirmação contratual."
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <SyncedNumberInput
                      value={logistics.deliveryDiscountStoreSharePct}
                      step="5"
                      min={0}
                      max={100}
                      suffix="%"
                      focusRingClass={theme.focusRingClass}
                      onChangeValue={(val) =>
                        onUpdateOptions((prev) => ({
                          ...prev,
                          keetaDeliveryDiscountStoreSharePct: Math.min(
                            100,
                            Math.max(0, Number(val.toFixed(1)))
                          ),
                        }))
                      }
                      className="w-28"
                      ariaLabel="Parcela da loja no desconto de entrega (%)"
                    />
                    <button
                      type="button"
                      data-testid="keeta-confirm-freight-reimbursement-btn"
                      onClick={() =>
                        onUpdateOptions((prev) => ({
                          ...prev,
                          keetaDeliveryDiscountConfirmedPlatformReimbursed:
                            !prev.keetaDeliveryDiscountConfirmedPlatformReimbursed,
                        }))
                      }
                      className={`flex-1 min-h-[42px] px-2.5 py-1.5 rounded-xl border text-[11px] font-bold cursor-pointer ${
                        logistics.deliveryDiscountConfirmedPlatformReimbursed
                          ? theme.selectedButtonClass
                          : UNSELECTED_OPTION_CLASS
                      }`}
                    >
                      {logistics.deliveryDiscountConfirmedPlatformReimbursed
                        ? 'Reembolso Keeta confirmado'
                        : 'Não confirmado (R$ 0)'}
                    </button>
                    <ContextualHelp
                      testId="keeta-help-confirm-freight-subsidy"
                      title="Confirmação de reembolso de frete pela Keeta"
                      text="Ative somente se a campanha no seu contrato confirmar expressamente que a Keeta reembolsa sua parcela do desconto de entrega. Sem confirmação, o sistema não presume reembolso."
                    />
                  </div>
                </div>
              </>
            )}

            {/* Card resumo da entrega */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3 flex flex-col justify-center tabular-nums">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Resumo entrega (por pedido)
                </span>
                <ContextualHelp
                  testId="keeta-help-delivery-summary"
                  title="Resumo separado da entrega"
                  text="Mostra separadamente quanto o cliente paga de frete, qual o custo logístico real e quanto é crédito confirmado ou custo absorvido pela loja."
                />
              </div>
              <div className="text-xs font-bold text-slate-900 dark:text-white mt-1 space-y-0.5">
                <div>Cliente paga (frete): {formatMoney(logistics.customerPaidFreightPerOrder)}</div>
                <div>
                  {isPlatformDelivery ? 'Logística Keeta' : 'Entregador próprio'}:{' '}
                  {formatMoney(logistics.logisticsOrCourierCostPerOrder)}
                </div>
                {logistics.confirmedPlatformFreightSubsidyPerOrder > 0 && (
                  <div className="text-emerald-600 dark:text-emerald-400">
                    Reembolso confirmado Keeta: +{formatMoney(logistics.confirmedPlatformFreightSubsidyPerOrder)}
                  </div>
                )}
                {logistics.storeAbsorbedDeliveryPromoPerOrder > 0 && (
                  <div className="text-red-600 dark:text-red-400">
                    Frete/desconto absorvido loja: {formatMoney(logistics.storeAbsorbedDeliveryPromoPerOrder)}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Rateio por média de itens no pedido */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <Layers size={14} className="text-slate-500" />
            <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
              Rateio logístico por média de itens no pedido
            </span>
            <ContextualHelp
              testId="keeta-help-rateio"
              title="Rateio de logística por item"
              text="Divide o custo líquido logístico do pedido pela média de produtos comprados juntos. Exemplo: R$ 6,00 por pedido em média de 2 itens resulta em R$ 3,00 por item."
            />
          </div>
          <div className="flex items-center gap-3 tabular-nums">
            <SyncedNumberInput
              value={options.keetaItemsPerOrder ?? 1}
              step="0.5"
              min={1}
              max={20}
              focusRingClass={theme.focusRingClass}
              onChangeValue={(val) =>
                onUpdateOptions((prev) => ({
                  ...prev,
                  keetaItemsPerOrder: val > 1 ? Number(val.toFixed(2)) : null,
                }))
              }
              className="w-28"
              ariaLabel="Média de itens por pedido na Keeta"
            />
            <span className="text-xs text-slate-600 dark:text-slate-300">
              Impacto por item:{' '}
              <strong className="text-slate-900 dark:text-white">
                {formatMoney(logistics.netStoreLogisticsDrainAllocated)}
              </strong>
            </span>
          </div>
        </div>
      </section>

      {/* 4. CUPONS & BASE DAS TAXAS */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Tag size={15} className={theme.accentTextClass} />
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
              Cupons e Base de Taxas na Keeta
            </h4>
            <ContextualHelp
              testId="keeta-help-coupons-header"
              title="Cupons da loja e da Keeta"
              text="Permite simular descontos fixos (R$) ou percentuais (%) com separação rigorosa entre custo da loja e eventual coparticipação confirmada da Keeta."
            />
          </div>

          <div className="flex items-center gap-1.5 text-[11px]">
            <span className="text-slate-500 dark:text-slate-400">Base das taxas:</span>
            <button
              type="button"
              data-testid="keeta-fee-base-cycle-btn"
              onClick={() =>
                onUpdateOptions((prev) => {
                  const order: KeetaFeeBaseMode[] = [
                    'after_store_promo',
                    'after_customer_discount',
                    'before_discount',
                  ];
                  const cur = prev.keetaFeeBaseMode ?? 'after_store_promo';
                  const next = order[(order.indexOf(cur) + 1) % order.length];
                  return { ...prev, keetaFeeBaseMode: next };
                })
              }
              className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              {keeta.feeBaseMode === 'after_store_promo'
                ? 'Após desconto da loja'
                : keeta.feeBaseMode === 'after_customer_discount'
                ? 'Valor pago pelo cliente'
                : 'Preço bruto sem desconto'}
            </button>
            <ContextualHelp
              testId="keeta-help-fee-base"
              title="Base de cálculo das taxas Keeta"
              text="Alterna sobre qual valor comissão, pagamento online e antecipação incidem: após o desconto bancado pela loja, sobre o líquido pago pelo cliente ou sobre o preço bruto anunciado."
            />
          </div>
        </div>

        {/* Seleção de cupom */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {(
            [
              {
                id: 'none',
                title: 'Sem cupom',
                sub: 'Preço integral sem desconto',
                help: 'Simula a venda na Keeta sem cupons ou promoções de item.',
              },
              {
                id: 'store_coupon',
                title: 'Cupom da loja',
                sub: 'R$ ou % · 100% loja',
                help: 'Cupom criado e financiado 100% pelo restaurante, reduzindo o repasse líquido e a base após desconto da loja.',
              },
              {
                id: 'keeta_coupon',
                title: 'Cupom Keeta',
                sub: 'R$ ou % · coparticipação explícita',
                help: 'Campanha ou cupom de plataforma com separação explícita entre parcela da loja e parcela da Keeta. Não presume 100% de reembolso sem confirmação.',
              },
            ] as Array<{ id: KeetaCouponKind; title: string; sub: string; help: string }>
          ).map((opt) => {
            const active = coupon.couponKind === opt.id;
            return (
              <div key={opt.id} className="relative">
                <button
                  type="button"
                  data-testid={`keeta-coupon-kind-${opt.id}`}
                  onClick={() => selectCouponKind(opt.id)}
                  className={`w-full h-full min-h-[48px] px-3 py-2 pr-7 rounded-xl border text-left transition-all cursor-pointer ${
                    active ? theme.selectedButtonClass : UNSELECTED_OPTION_CLASS
                  }`}
                >
                  <div className="text-xs font-bold">{opt.title}</div>
                  <div
                    className={`text-[11px] mt-0.5 ${
                      active ? theme.activeSubtext : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {opt.sub}
                  </div>
                </button>
                <div className="absolute top-2 right-2 z-10">
                  <ContextualHelp
                    testId={`keeta-help-coupon-${opt.id}`}
                    title={opt.title}
                    tone={active ? 'onActive' : 'neutral'}
                    text={opt.help}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Inputs do Cupom da Loja */}
        {coupon.couponKind === 'store_coupon' && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <div className="flex items-center gap-1.5 mb-1">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Formato do desconto
                </span>
                <ContextualHelp
                  testId="keeta-help-store-coupon-mode"
                  title="Cupom fixo (R$) ou percentual (%)"
                  text="Escolha se o cupom da loja abate um valor fixo em reais ou uma porcentagem sobre o preço do cardápio."
                />
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(['fixed', 'percent'] as KeetaCouponValueMode[]).map((m) => {
                  const active = (options.keetaStoreCouponMode ?? 'fixed') === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() =>
                        onUpdateOptions((prev) => ({ ...prev, keetaStoreCouponMode: m }))
                      }
                      className={`min-h-[42px] px-2.5 rounded-xl border text-xs font-bold cursor-pointer ${
                        active ? theme.selectedButtonClass : UNSELECTED_OPTION_CLASS
                      }`}
                    >
                      {m === 'fixed' ? 'Fixo (R$)' : 'Percentual (%)'}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex items-center gap-1.5 mb-1">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {(options.keetaStoreCouponMode ?? 'fixed') === 'percent'
                    ? 'Percentual do cupom (%)'
                    : 'Valor do cupom (R$)'}
                </label>
                <ContextualHelp
                  testId="keeta-help-store-coupon-value"
                  title="Valor do cupom da loja"
                  text="Desconto integralmente assumido pelo restaurante nesta venda."
                />
              </div>
              {(options.keetaStoreCouponMode ?? 'fixed') === 'percent' ? (
                <SyncedNumberInput
                  value={options.keetaStoreCouponPct ?? 10}
                  step="1"
                  min={0}
                  max={90}
                  suffix="%"
                  focusRingClass={theme.focusRingClass}
                  onChangeValue={(val) =>
                    onUpdateOptions((prev) => ({
                      ...prev,
                      keetaStoreCouponPct: Math.min(90, Math.max(0, Number(val.toFixed(1)))),
                    }))
                  }
                  ariaLabel="Percentual do cupom da loja na Keeta (%)"
                />
              ) : (
                <SyncedNumberInput
                  value={options.storeCouponValue}
                  step="0.50"
                  min={0}
                  prefix="R$"
                  focusRingClass={theme.focusRingClass}
                  onChangeValue={(val) =>
                    onUpdateOptions((prev) => ({
                      ...prev,
                      storeCouponValue: Math.max(0, Number(val.toFixed(2))),
                    }))
                  }
                  ariaLabel="Valor do cupom da loja na Keeta (R$)"
                />
              )}
            </div>

            <div className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
              <div>Desconto ao cliente: <strong>− {formatMoney(coupon.discountToCustomer)}</strong></div>
              <div>Custo 100% loja: <strong className="text-red-600 dark:text-red-400">− {formatMoney(coupon.storeCouponCost)}</strong></div>
            </div>
          </div>
        )}

        {/* Inputs do Cupom Keeta */}
        {coupon.couponKind === 'keeta_coupon' && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
              <div>
                <div className="flex items-center gap-1.5 mb-1">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Formato do cupom Keeta
                  </span>
                  <ContextualHelp
                    testId="keeta-help-platform-coupon-mode"
                    title="Cupom Keeta em R$ ou %"
                    text="Selecione se o cupom da campanha Keeta aplica desconto em valor fixo (R$) ou percentual (%)."
                  />
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['fixed', 'percent'] as KeetaCouponValueMode[]).map((m) => {
                    const active = (options.keetaPlatformCouponMode ?? 'fixed') === m;
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() =>
                          onUpdateOptions((prev) => ({ ...prev, keetaPlatformCouponMode: m }))
                        }
                        className={`min-h-[42px] px-2.5 rounded-xl border text-xs font-bold cursor-pointer ${
                          active ? theme.selectedButtonClass : UNSELECTED_OPTION_CLASS
                        }`}
                      >
                        {m === 'fixed' ? 'Fixo (R$)' : 'Percentual (%)'}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex items-center gap-1.5 mb-1">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {(options.keetaPlatformCouponMode ?? 'fixed') === 'percent'
                      ? 'Percentual do cupom (%)'
                      : 'Valor do cupom (R$)'}
                  </label>
                  <ContextualHelp
                    testId="keeta-help-platform-coupon-value"
                    title="Valor do cupom Keeta"
                    text="Desconto total exibido ao consumidor no pedido com cupom Keeta."
                  />
                </div>
                {(options.keetaPlatformCouponMode ?? 'fixed') === 'percent' ? (
                  <SyncedNumberInput
                    value={options.keetaPlatformCouponPct ?? 10}
                    step="1"
                    min={0}
                    max={90}
                    suffix="%"
                    focusRingClass={theme.focusRingClass}
                    onChangeValue={(val) =>
                      onUpdateOptions((prev) => ({
                        ...prev,
                        keetaPlatformCouponPct: Math.min(90, Math.max(0, Number(val.toFixed(1)))),
                      }))
                    }
                    ariaLabel="Percentual do cupom Keeta (%)"
                  />
                ) : (
                  <SyncedNumberInput
                    value={options.platformCouponValue}
                    step="0.50"
                    min={0}
                    prefix="R$"
                    focusRingClass={theme.focusRingClass}
                    onChangeValue={(val) =>
                      onUpdateOptions((prev) => ({
                        ...prev,
                        platformCouponValue: Math.max(0, Number(val.toFixed(2))),
                      }))
                    }
                    ariaLabel="Valor do cupom Keeta (R$)"
                  />
                )}
              </div>

              <div>
                <div className="flex items-center gap-1.5 mb-1">
                  <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Parcela da loja no cupom (%)
                  </label>
                  <ContextualHelp
                    testId="keeta-help-coupon-store-share"
                    title="Divisão entre loja e Keeta"
                    text="Define qual % do cupom é custeado pela loja (ex.: 50% loja e 50% Keeta, ou 0% loja se integralmente subsidiado pela plataforma após confirmação)."
                  />
                </div>
                <SyncedNumberInput
                  value={coupon.declaredStoreSharePct}
                  step="5"
                  min={0}
                  max={100}
                  suffix="%"
                  focusRingClass={theme.focusRingClass}
                  onChangeValue={(val) =>
                    onUpdateOptions((prev) => ({
                      ...prev,
                      keetaCouponStoreSharePct: Math.min(100, Math.max(0, Number(val.toFixed(1)))),
                    }))
                  }
                  ariaLabel="Participação da loja no cupom Keeta (%)"
                />
              </div>

              <div>
                <div className="flex items-center gap-1.5 mb-1">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Confirmação contratual
                  </span>
                  <ContextualHelp
                    testId="keeta-help-coupon-confirm"
                    title="Confirmar coparticipação da Keeta"
                    text="Sem confirmação, o sistema adota postura conservadora e considera R$ 0,00 de reembolso da Keeta, sinalizando que o valor é estimativa até confirmação."
                  />
                </div>
                <button
                  type="button"
                  data-testid="keeta-confirm-coupon-copay-btn"
                  onClick={() =>
                    onUpdateOptions((prev) => ({
                      ...prev,
                      keetaCouponConfirmedPlatformReimbursed:
                        !prev.keetaCouponConfirmedPlatformReimbursed,
                    }))
                  }
                  className={`w-full min-h-[42px] px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${
                    coupon.isCopayConfirmed
                      ? theme.selectedButtonClass
                      : UNSELECTED_OPTION_CLASS
                  }`}
                >
                  {coupon.isCopayConfirmed
                    ? 'Coparticipação confirmada'
                    : 'Não confirmada (R$ 0)'}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs tabular-nums pt-1 border-t border-slate-200 dark:border-slate-800">
              <span>Desconto ao cliente: <strong>− {formatMoney(coupon.discountToCustomer)}</strong></span>
              <span className="text-red-600 dark:text-red-400">
                Parcela da loja: <strong>− {formatMoney(coupon.storeCouponCost)}</strong>
              </span>
              <span className="text-emerald-600 dark:text-emerald-400">
                Subsídio confirmado Keeta: <strong>+{formatMoney(coupon.confirmedPlatformCouponSubsidy)}</strong>
              </span>
            </div>
          </div>
        )}
      </section>

      {/* 5. AJUSTE AVANÇADO OPCIONAL: padrão é mesmo lucro da venda direta. */}
      <AdvancedProfitAdjustment channelLabel="Keeta">
      <section
        data-testid="keeta-profit-goals"
        className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Sparkles size={14} className={theme.accentTextClass} />
            <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
              Meta de lucro na Keeta
            </span>
            <ContextualHelp
              testId="keeta-help-goals-header"
              title="Metas automáticas de preço na Keeta"
              text="Calcula exatamente qual preço cadastrar na Keeta para preservar o lucro em reais da loja, manter o percentual da loja ou atingir uma meta personalizada em R$ ou %."
            />
          </div>

          <div className="flex items-center gap-1.5 text-[11px]">
            <span className="text-slate-500 dark:text-slate-400">Base do %:</span>
            <button
              type="button"
              onClick={() =>
                onUpdateOptions((prev) => ({
                  ...prev,
                  keetaProfitPctBasis:
                    (prev.keetaProfitPctBasis ?? 'on_price') === 'on_price'
                      ? 'on_net_transfer'
                      : 'on_price',
                }))
              }
              className="px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              {(keeta.profitPctBasis as KeetaProfitPctBasis) === 'on_price'
                ? 'Sobre o preço na Keeta'
                : 'Sobre repasse líquido'}
            </button>
            <ContextualHelp
              testId="keeta-help-profit-pct-basis"
              title="Base da margem percentual (%)"
              text="Alterna se o percentual de lucro desejado é calculado sobre o preço anunciado na Keeta ou sobre o repasse líquido que entra na loja."
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="relative">
            <button
              type="button"
              data-testid="keeta-goal-preserve-reais"
              onClick={() => selectGoalMode('preserve_store_reais')}
              className={`w-full h-full px-3 py-2 pr-7 rounded-xl border text-left cursor-pointer transition-all ${
                activeGoalMode === 'preserve_store_reais'
                  ? theme.selectedButtonClass
                  : UNSELECTED_OPTION_CLASS
              }`}
            >
              <div className="text-xs font-bold">Preservar lucro loja</div>
              <div
                className={`text-[11px] tabular-nums ${
                  activeGoalMode === 'preserve_store_reais'
                    ? theme.activeSubtext
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {keeta.storeReferenceStatus === 'profit'
                  ? formatMoney(keeta.storeReferenceProfitReais)
                  : 'Equilíbrio R$ 0,00'}
              </div>
            </button>
            <div className="absolute top-2 right-2 z-10">
              <ContextualHelp
                testId="keeta-help-goal-preserve"
                title="Preservar lucro da loja"
                tone={activeGoalMode === 'preserve_store_reais' ? 'onActive' : 'neutral'}
                text="Calcula o preço exato na Keeta para entregar o mesmo lucro líquido em reais que a venda direta na loja."
              />
            </div>
          </div>

          <div className="relative">
            <button
              type="button"
              data-testid="keeta-goal-same-pct"
              onClick={() => selectGoalMode('same_store_pct')}
              className={`w-full h-full px-3 py-2 pr-7 rounded-xl border text-left cursor-pointer transition-all ${
                activeGoalMode === 'same_store_pct'
                  ? theme.selectedButtonClass
                  : UNSELECTED_OPTION_CLASS
              }`}
            >
              <div className="text-xs font-bold">Mesmo % da loja</div>
              <div
                className={`text-[11px] tabular-nums ${
                  activeGoalMode === 'same_store_pct'
                    ? theme.activeSubtext
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {formatPercent(targetMarginPct)}
              </div>
            </button>
            <div className="absolute top-2 right-2 z-10">
              <ContextualHelp
                testId="keeta-help-goal-same-pct"
                title="Mesmo percentual da loja"
                tone={activeGoalMode === 'same_store_pct' ? 'onActive' : 'neutral'}
                text="Ajusta o preço na Keeta para manter o mesmo percentual de lucro líquido definido para a loja."
              />
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center gap-1.5">
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                Lucro desejado (R$)
              </label>
              <ContextualHelp
                testId="keeta-help-goal-custom-reais"
                title="Meta de lucro em reais"
                text="Digite quanto deseja lucrar por unidade em R$ após taxas, logística, CFI da Empresa e CMV."
              />
            </div>
            <SyncedNumberInput
              value={Number(simulation.profitReais.toFixed(2))}
              step="0.50"
              min={-999}
              prefix="R$"
              focusRingClass={theme.focusRingClass}
              onChangeValue={(val) => selectGoalMode('custom_reais', val)}
              ariaLabel="Lucro desejado na Keeta em reais (R$)"
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center gap-1.5">
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                Lucro desejado (%)
              </label>
              <ContextualHelp
                testId="keeta-help-goal-custom-pct"
                title="Meta de lucro em percentual"
                text="Digite a margem percentual desejada na Keeta; se for matematicamente inviável diante das taxas e descontos, o sistema exibirá alerta."
              />
            </div>
            <SyncedNumberInput
              value={Number(
                (keeta.profitPctBasis === 'on_net_transfer'
                  ? keeta.profitPctOnNetTransfer
                  : simulation.profitPctOnPrice
                ).toFixed(1)
              )}
              step="0.5"
              min={-90}
              max={95}
              suffix="%"
              focusRingClass={theme.focusRingClass}
              onChangeValue={(val) => selectGoalMode('custom_pct', val)}
              ariaLabel="Lucro desejado na Keeta em percentual (%)"
            />
          </div>
        </div>
      </section>
      </AdvancedProfitAdjustment>
    </div>
  );
};
