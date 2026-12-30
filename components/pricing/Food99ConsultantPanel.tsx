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
  ShieldAlert,
  Sparkles,
  Tag,
  Trash2,
  Truck,
} from 'lucide-react';
import {
  Food99CampaignId,
  Food99DistanceBand,
  Food99FeeBaseMode,
  PlatformConfig,
} from '../../types';
import { formatMoney, formatPercent } from '../../constants';
import { ChannelTheme, UNSELECTED_OPTION_CLASS } from './channelTheme';
import { ProductPricingSnapshot } from './pricingCalc';
import {
  ChannelSimOptions,
  DeliveryMode,
  PromoType,
  SimulationResult,
} from './pricingSimulation';
import {
  FOOD99_CAMPAIGN_CATALOG,
  FOOD99_SURCHARGE_PRESETS,
  Food99ProfitGoalMode,
  Food99ProfitPctBasis,
  cloneDistanceBands,
  resolveFood99CommissionForMode,
} from './food99Calc';
import { SyncedNumberInput } from './SyncedNumberInput';
import { ContextualHelp } from './ContextualHelp';
import { AdvancedProfitAdjustment } from './MarketplaceSameProfitCard';

interface Food99ConsultantPanelProps {
  snapshot: ProductPricingSnapshot;
  platformConfig?: PlatformConfig;
  options: ChannelSimOptions;
  simulation: SimulationResult;
  theme: ChannelTheme;
  targetMarginPct: number;
  onUpdateOptions: (updater: (prev: ChannelSimOptions) => ChannelSimOptions) => void;
  onResetSimulation: () => void;
  onSavePracticedFood99Price?: (price: number) => void;
  onOpenGlobalConfig?: () => void;
}

const CAMPAIGN_IDS_ORDER: Food99CampaignId[] = ['off_30', 'off_40', 'off_50'];

export const Food99ConsultantPanel: React.FC<Food99ConsultantPanelProps> = ({
  snapshot,
  platformConfig,
  options,
  simulation,
  theme,
  targetMarginPct,
  onUpdateOptions,
  onResetSimulation,
  onSavePracticedFood99Price,
  onOpenGlobalConfig,
}) => {
  const f99 = simulation.food99;
  const [showBandsEditor, setShowBandsEditor] = useState(false);

  if (!f99) return null;

  const isPlatformLogistics = simulation.deliveryMode === 'platform';
  const logistics = f99.logistics;
  const bands = logistics.distanceBands;

  const enabledCampaignIds = CAMPAIGN_IDS_ORDER.filter(
    (id) => id !== 'none' && f99.enabledCampaigns[id]
  );

  const isManualPrice = options.simulatedProductPrice !== null;
  const activeGoalMode = f99.profitGoalMode;
  const practicedFood99Price = f99.practicedFood99Price;

  const canSavePracticedFood99 =
    Boolean(onSavePracticedFood99Price) &&
    simulation.productPrice > 0 &&
    Math.abs(simulation.productPrice - practicedFood99Price) >= 0.01;

  const isAlreadyPracticedFood99 =
    practicedFood99Price > 0 &&
    Math.abs(simulation.productPrice - practicedFood99Price) < 0.01;

  const ownCommissionDefault = resolveFood99CommissionForMode({
    deliveryMode: 'own',
    platformFood99: platformConfig?.food99,
    fallbackFee: snapshot.food99.fee,
  });
  const platformCommissionDefault = resolveFood99CommissionForMode({
    deliveryMode: 'platform',
    platformFood99: platformConfig?.food99,
    fallbackFee: snapshot.food99.fee,
  });

  const handleSelectDeliveryMode = (mode: DeliveryMode) => {
    onUpdateOptions((prev) => ({
      ...prev,
      deliveryMode: mode,
      commissionPctOverride: undefined,
      deliveryCostPaid:
        mode === 'own' && (prev.deliveryCostPaid ?? 0) === 0
          ? snapshot.food99.delivery
          : prev.deliveryCostPaid,
    }));
  };

  const handleUpdateBands = (nextBands: Food99DistanceBand[]) => {
    onUpdateOptions((prev) => ({
      ...prev,
      food99DistanceBands: nextBands,
    }));
  };

  const handleBandCostChange = (bandId: string, rawStr: string) => {
    const trimmed = rawStr.trim();
    const parsed = trimmed === '' ? null : parseFloat(trimmed.replace(',', '.'));
    const nextCost =
      parsed === null || !Number.isFinite(parsed) || parsed < 0
        ? null
        : Number(parsed.toFixed(2));
    handleUpdateBands(
      bands.map((b) => (b.id === bandId ? { ...b, cost: nextCost } : b))
    );
  };

  const handleBandLabelChange = (bandId: string, label: string) => {
    handleUpdateBands(bands.map((b) => (b.id === bandId ? { ...b, label } : b)));
  };

  const handleAddBand = () => {
    const nextIdx = bands.length + 1;
    const newBand: Food99DistanceBand = {
      id: `band_${Date.now()}_${nextIdx}`,
      label: `Faixa ${nextIdx}`,
      cost: null,
    };
    const nextBands = [...cloneDistanceBands(bands), newBand];
    onUpdateOptions((prev) => ({
      ...prev,
      food99DistanceBands: nextBands,
      food99DistanceBandId: newBand.id,
      food99LogisticsSelection: 'band',
    }));
  };

  const handleRemoveBand = (bandId: string) => {
    if (bands.length <= 1) return;
    const nextBands = bands.filter((b) => b.id !== bandId);
    onUpdateOptions((prev) => ({
      ...prev,
      food99DistanceBands: nextBands,
      food99DistanceBandId:
        prev.food99DistanceBandId === bandId
          ? nextBands[0]?.id
          : prev.food99DistanceBandId,
    }));
  };

  const selectGoalMode = (mode: Food99ProfitGoalMode, targetVal?: number) => {
    onUpdateOptions((prev) => ({
      ...prev,
      simulatedProductPrice: null,
      food99ProfitGoalMode: mode,
      food99TargetProfitPct:
        mode === 'custom_pct' && targetVal !== undefined
          ? targetVal
          : mode === 'same_store_pct'
          ? targetMarginPct
          : prev.food99TargetProfitPct ?? targetMarginPct,
      food99TargetProfitReais:
        mode === 'custom_reais' && targetVal !== undefined
          ? targetVal
          : mode === 'preserve_store_reais'
          ? Number(Math.max(0, f99.storeReferenceProfitReais).toFixed(2))
          : prev.food99TargetProfitReais ??
            Number(Math.max(0, f99.storeReferenceProfitReais).toFixed(2)),
    }));
  };

  const handleSelectCampaign = (campaignId: Food99CampaignId) => {
    onUpdateOptions((prev) => ({
      ...prev,
      food99Campaign: campaignId,
      promoType: campaignId === 'none' ? 'none' : 'promo_campaign',
    }));
  };

  const handleSelectFixedPromo = (promoType: PromoType) => {
    onUpdateOptions((prev) => ({
      ...prev,
      food99Campaign: 'none',
      promoType,
    }));
  };

  const isModified =
    options.simulatedProductPrice !== null ||
    f99.campaignId !== 'none' ||
    options.promoType !== 'none' ||
    logistics.hasRateio ||
    logistics.newCustomerPromoEnabled ||
    logistics.surchargePerOrder > 0;

  return (
    <section
      aria-label="Simulação de venda 99Food"
      data-testid="food99-consultant-panel"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-6"
    >
      {/* CABEÇALHO */}
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div>
          <h4 className="text-base font-bold text-slate-900 dark:text-white">
            Simulação de venda — 99Food
          </h4>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Taxas do contrato, logística por faixa de distância, acréscimo de 5% e campanhas da 99Food.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenGlobalConfig && (
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={onOpenGlobalConfig}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Settings size={12} />
                <span>Configurar contrato 99Food</span>
              </button>
              <ContextualHelp
                testId="food99-help-open-config"
                title="Configurar contrato 99Food"
                text="Abre os padrões globais da loja para definir comissões por modalidade, antecipação, faixas de distância e campanhas habilitadas."
              />
            </div>
          )}
          {isModified && (
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={onResetSimulation}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <RotateCcw size={12} />
                <span>Limpar simulação</span>
              </button>
              <ContextualHelp
                testId="food99-help-reset-sim"
                title="Limpar simulação"
                text="Restaura esta simulação para os parâmetros oficiais salvos do contrato 99Food."
              />
            </div>
          )}
        </div>
      </div>

      {/* 1. TAXAS DA 99FOOD */}
      <div
        data-testid="food99-fees-section"
        className="rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/40 dark:bg-amber-950/15 p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Percent size={14} className="text-amber-700 dark:text-amber-400" />
            <span className="text-xs font-bold text-slate-900 dark:text-white">
              Taxas da 99Food nesta simulação
            </span>
            <ContextualHelp
              title="Taxas da 99Food"
              text="Comissão de entrega/distribuição, pagamento online e antecipação (quando contratada). Todos os campos são configuráveis por loja e respeitam inclusive 0%."
            />
          </div>
          <div className="px-2.5 py-1 rounded-lg bg-[#FFCC00] text-slate-950 text-xs font-bold tabular-nums">
            Taxas 99Food: {formatPercent(f99.totalFeesPct)}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <div className="flex items-center gap-1.5 mb-1">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Comissão ({isPlatformLogistics ? 'Logística 99' : 'Logística própria'})
              </label>
              <ContextualHelp
                testId="food99-help-commission"
                title="Comissão 99Food"
                text="Tarifa de distribuição da 99Food aplicada conforme a modalidade de entrega (Logística 99Food ou Logística própria). Aceita inclusive 0% se previsto em contrato."
              />
            </div>
            <SyncedNumberInput
              value={f99.commissionPct}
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
              ariaLabel="Comissão 99Food (%)"
            />
          </div>
          <div>
            <div className="flex items-center gap-1.5 mb-1">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Pagamento online
              </label>
              <ContextualHelp
                testId="food99-help-online-payment"
                title="Taxa de pagamento online"
                text="Percentual cobrado pelo processamento financeiro das compras pagas no aplicativo (cartão, carteira digital ou vale-refeição)."
              />
            </div>
            <SyncedNumberInput
              value={f99.onlinePaymentPct}
              step="0.1"
              min={0}
              max={30}
              suffix="%"
              focusRingClass={theme.focusRingClass}
              onChangeValue={(val) =>
                onUpdateOptions((prev) => ({
                  ...prev,
                  food99OnlinePaymentPctOverride: Math.max(0, Number(val.toFixed(2))),
                }))
              }
              ariaLabel="Pagamento online 99Food (%)"
            />
          </div>
          <div>
            <div className="flex items-center gap-1.5 mb-1">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Antecipação
              </label>
              <ContextualHelp
                testId="food99-help-anticipation"
                title="Taxa de antecipação"
                text="Percentual adicional cobrado caso a loja antecipe recebíveis (ex: repasse semanal antecipado). Deixe 0% se receber no prazo padrão."
              />
            </div>
            <SyncedNumberInput
              value={f99.anticipationPct}
              step="0.1"
              min={0}
              max={30}
              suffix="%"
              focusRingClass={theme.focusRingClass}
              onChangeValue={(val) =>
                onUpdateOptions((prev) => ({
                  ...prev,
                  food99AnticipationPctOverride: Math.max(0, Number(val.toFixed(2))),
                }))
              }
              ariaLabel="Antecipação 99Food (%)"
            />
          </div>
        </div>
      </div>

      {/* 2. PRODUTO NA 99FOOD: PREÇO SIMULADO VS LOJA VS PREÇO SALVO */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Coluna Esquerda: Preço e comparativo */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Preço no cardápio da 99Food
              </label>
              <ContextualHelp
                testId="food99-help-menu-price"
                title="Preço no cardápio da 99Food"
                text="Valor cadastrado para este produto na 99Food antes do acréscimo de 5% cobrado do cliente pelo app. Ao digitar ou usar -/+, a simulação entra em modo manual."
              />
            </div>
            {isManualPrice && (
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateOptions((prev) => ({
                      ...prev,
                      simulatedProductPrice: null,
                      food99ProfitGoalMode: 'preserve_store_reais',
                    }))
                  }
                  className="text-xs font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw size={11} />
                  <span>Voltar ao cálculo da meta</span>
                </button>
                <ContextualHelp
                  testId="food99-help-back-to-goal"
                  title="Voltar ao cálculo automático"
                  text="Sai do preço manual e recalcula o preço ideal na 99Food preservando o lucro da loja."
                />
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onUpdateOptions((prev) => ({
                  ...prev,
                  simulatedProductPrice: Math.max(
                    0,
                    Number((simulation.productPrice - 0.5).toFixed(2))
                  ),
                  food99ProfitGoalMode: 'manual_price',
                }))
              }
              className="h-11 w-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center text-slate-800 dark:text-white transition-colors cursor-pointer shrink-0"
              aria-label="Diminuir preço na 99Food em R$ 0,50"
            >
              <Minus size={17} />
            </button>
            <SyncedNumberInput
              value={simulation.productPrice}
              step="0.50"
              min={0}
              prefix="R$"
              focusRingClass={theme.focusRingClass}
              onChangeValue={(val) =>
                onUpdateOptions((prev) => ({
                  ...prev,
                  simulatedProductPrice: Math.max(0, Number(val.toFixed(2))),
                  food99ProfitGoalMode: 'manual_price',
                }))
              }
              className="flex-1"
              inputClassName="text-lg font-bold text-center"
              ariaLabel="Preço na 99Food (R$)"
            />
            <button
              type="button"
              onClick={() =>
                onUpdateOptions((prev) => ({
                  ...prev,
                  simulatedProductPrice: Math.max(
                    0,
                    Number((simulation.productPrice + 0.5).toFixed(2))
                  ),
                  food99ProfitGoalMode: 'manual_price',
                }))
              }
              className="h-11 w-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center text-slate-800 dark:text-white transition-colors cursor-pointer shrink-0"
              aria-label="Aumentar preço na 99Food em R$ 0,50"
            >
              <Plus size={17} />
            </button>
          </div>

          {/* Comparativo Preço Loja x Preço 99Food */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 tabular-nums">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-2.5">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Preço loja ({f99.storeReferenceSource === 'practiced' ? 'praticado' : 'sugerido'})
                </span>
                <ContextualHelp
                  testId="food99-help-store-price"
                  title="Preço de referência na loja"
                  text="Usa o preço praticado salvo na Venda Direta (ou o preço sugerido pela tabela caso não haja preço praticado)."
                />
              </div>
              <strong className="text-xs font-bold text-slate-900 dark:text-white">
                {formatMoney(f99.storeReferencePrice)}
              </strong>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-2.5">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Lucro loja
                </span>
                <ContextualHelp
                  testId="food99-help-store-profit"
                  title="Lucro líquido na loja"
                  text="Ganho líquido em reais obtido ao vender este produto na loja física/Venda Direta, usado como referência para preservar seu lucro."
                />
              </div>
              <strong
                className={`text-xs font-bold ${
                  f99.storeReferenceProfitReais >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                {formatMoney(f99.storeReferenceProfitReais)} ({formatPercent(f99.storeReferenceProfitPct)})
              </strong>
            </div>
            <div className="rounded-xl border border-amber-200 dark:border-amber-800/50 bg-amber-50/70 dark:bg-amber-950/30 p-2.5">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] text-amber-800 dark:text-amber-300">
                  Cliente paga total
                </span>
                <ContextualHelp
                  testId="food99-help-customer-pays"
                  title="Total pago pelo cliente"
                  text="Valor final exibido no recibo de quem compra, já incluindo o acréscimo de 5% da 99Food e eventual frete cobrado do consumidor."
                />
              </div>
              <strong className="text-xs font-bold text-slate-900 dark:text-white">
                {formatMoney(simulation.customerPaysTotal)}
              </strong>
            </div>
            <div className="rounded-xl border border-amber-200 dark:border-amber-800/50 bg-amber-50/70 dark:bg-amber-950/30 p-2.5">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] text-amber-800 dark:text-amber-300">
                  Acréscimo 5% (99Food)
                </span>
                <ContextualHelp
                  testId="food99-help-surcharge-5pct"
                  title="Acréscimo de 5% da 99Food"
                  text="Valor de 5% cobrado do cliente pela própria 99Food sobre o preço após descontos. Esse valor vai integralmente para a 99Food e é neutro para o caixa da loja."
                />
              </div>
              <strong className="text-xs font-bold text-slate-900 dark:text-white">
                + {formatMoney(f99.customerSurcharge5Pct)}
              </strong>
            </div>
          </div>

          {logistics.newCustomerPromoEnabled &&
            f99.permanentRecommendedPrice !== null && (
              <div className="rounded-xl border border-amber-300 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
                <span>
                  <strong>Preço permanente recomendado (sem 1º/2º pedido):</strong>{' '}
                  {formatMoney(f99.permanentRecommendedPrice)}
                </span>
                <span className="text-[11px]">
                  Contribuição de clientes novos vale só para aquisição temporária.
                </span>
              </div>
            )}
        </div>

        {/* Coluna Direita: Preço salvo na 99Food */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4 flex flex-col justify-between space-y-3">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Preço praticado salvo na 99Food
              </span>
              <ContextualHelp
                testId="food99-help-practiced-price"
                title="Preço praticado na 99Food"
                text="Preço oficial que você já gravou para vender este produto na 99Food. Use o botão abaixo para atualizar o cardápio salvo."
              />
            </div>
            <div className="text-xl font-bold tabular-nums text-slate-900 dark:text-white">
              {practicedFood99Price > 0
                ? formatMoney(practicedFood99Price)
                : 'Não definido'}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Ganhos do pedido (repasse):{' '}
              <strong className="text-slate-800 dark:text-slate-200 tabular-nums">
                {formatMoney(simulation.netTransferToStore)}
              </strong>{' '}
              · Lucro {formatPercent(f99.profitPctOnNetTransfer)} do repasse
            </p>
          </div>

          <div className="space-y-1.5">
            {practicedFood99Price > 0 &&
              Math.abs(simulation.productPrice - practicedFood99Price) >= 0.01 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateOptions((prev) => ({
                        ...prev,
                        simulatedProductPrice: practicedFood99Price,
                        food99ProfitGoalMode: 'manual_price',
                      }))
                    }
                    className="flex-1 py-1.5 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer transition-colors"
                  >
                    Simular com preço salvo na 99Food
                  </button>
                  <ContextualHelp
                    testId="food99-help-simulate-saved"
                    title="Simular preço salvo"
                    text="Carrega o preço já salvo na 99Food no campo de simulação para conferir margem e repasse atuais."
                  />
                </div>
              )}

            {canSavePracticedFood99 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  data-testid="food99-save-practiced-btn"
                  onClick={() =>
                    onSavePracticedFood99Price?.(Number(simulation.productPrice.toFixed(2)))
                  }
                  className="flex-1 py-2 px-3 rounded-lg bg-[#FFCC00] hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Save size={13} />
                  <span>Salvar {formatMoney(simulation.productPrice)} na 99Food</span>
                </button>
                <ContextualHelp
                  testId="food99-help-save-practiced"
                  title="Salvar preço na 99Food"
                  text="Grava o preço simulado como preço oficial praticado deste produto na 99Food e atualiza a tabela geral."
                />
              </div>
            )}

            {isAlreadyPracticedFood99 && (
              <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                <Check size={13} />
                <span>Simulação igual ao preço salvo na 99Food</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 3. ENTREGA E LOGÍSTICA */}
      <div className="space-y-4 pt-4 border-t border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
          <Bike size={14} className={theme.accentTextClass} />
          <span>Modalidade de entrega</span>
          <ContextualHelp
            testId="food99-help-delivery-mode"
            title="Modalidade de entrega na 99Food"
            text="Escolha entre Logística 99Food (faixas por distância cobradas no pedido) ou Logística própria (entregador contratado pela loja)."
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="relative">
            <button
              type="button"
              onClick={() => handleSelectDeliveryMode('platform')}
              className={`w-full h-full min-h-[48px] px-4 py-2.5 pr-9 rounded-xl border text-left transition-all cursor-pointer ${
                isPlatformLogistics ? theme.selectedButtonClass : UNSELECTED_OPTION_CLASS
              }`}
            >
              <div className="text-xs font-bold leading-snug">Logística 99Food</div>
              <div
                className={`text-[11px] mt-0.5 tabular-nums ${
                  isPlatformLogistics ? theme.activeSubtext : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Comissão {formatPercent(platformCommissionDefault)} · faixas por distância
              </div>
            </button>
            <div className="absolute top-2.5 right-2.5 z-10">
              <ContextualHelp
                testId="food99-help-mode-platform"
                title="Logística 99Food"
                text="A 99Food realiza a entrega e desconta o custo logístico conforme a faixa de distância, além de eventual sobretaxa e frete grátis bancado pela loja."
                tone={isPlatformLogistics ? 'onActive' : 'neutral'}
              />
            </div>
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => handleSelectDeliveryMode('own')}
              className={`w-full h-full min-h-[48px] px-4 py-2.5 pr-9 rounded-xl border text-left transition-all cursor-pointer ${
                !isPlatformLogistics ? theme.selectedButtonClass : UNSELECTED_OPTION_CLASS
              }`}
            >
              <div className="text-xs font-bold leading-snug">Logística própria</div>
              <div
                className={`text-[11px] mt-0.5 tabular-nums ${
                  !isPlatformLogistics ? theme.activeSubtext : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Comissão {formatPercent(ownCommissionDefault)} · entregador da loja
              </div>
            </button>
            <div className="absolute top-2.5 right-2.5 z-10">
              <ContextualHelp
                testId="food99-help-mode-own"
                title="Logística própria"
                text="Sua loja entrega com motoboy próprio. Não há faixa de distância da 99Food: considera-se o custo pago ao entregador e o frete cobrado do cliente."
                tone={!isPlatformLogistics ? 'onActive' : 'neutral'}
              />
            </div>
          </div>
        </div>

        {/* SUBPAINEL LOGÍSTICA 99FOOD */}
        {isPlatformLogistics ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-4">
            {/* Faixa de distância */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Truck size={14} className={theme.accentTextClass} />
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    Faixa de distância (Logística 99Food)
                  </span>
                  <ContextualHelp
                    testId="food99-help-distance-bands"
                    title="Faixas de distância da 99Food"
                    text="Selecione uma faixa específica (ex: 0 a 3 km) ou use a Média calculada apenas sobre as faixas preenchidas. Faixas vazias não entram na média."
                  />
                </div>
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setShowBandsEditor(!showBandsEditor)}
                    className="text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Edit3 size={12} />
                    <span>{showBandsEditor ? 'Fechar edição de faixas' : 'Editar faixas'}</span>
                  </button>
                  <ContextualHelp
                    testId="food99-help-edit-bands"
                    title="Editar faixas de distância"
                    text="Permite ajustar rótulos, valores em reais ou adicionar novas faixas de quilometragem para simular cenários."
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {bands.map((band) => {
                  const selected =
                    logistics.logisticsSelection === 'band' &&
                    logistics.selectedBandId === band.id;
                  return (
                    <button
                      key={band.id}
                      type="button"
                      onClick={() =>
                        onUpdateOptions((prev) => ({
                          ...prev,
                          food99LogisticsSelection: 'band',
                          food99DistanceBandId: band.id,
                        }))
                      }
                      className={`px-3 py-2 rounded-xl border text-left transition-all cursor-pointer tabular-nums ${
                        selected ? theme.selectedButtonClass : UNSELECTED_OPTION_CLASS
                      }`}
                    >
                      <div className="text-[11px] font-bold truncate">{band.label}</div>
                      <div
                        className={`text-xs font-bold mt-0.5 ${
                          selected
                            ? theme.activeSubtext
                            : band.cost === null
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {band.cost !== null ? formatMoney(band.cost) : 'Não informado'}
                      </div>
                    </button>
                  );
                })}

                <div className="relative">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateOptions((prev) => ({
                        ...prev,
                        food99LogisticsSelection: 'average',
                      }))
                    }
                    className={`w-full h-full px-3 py-2 pr-8 rounded-xl border text-left transition-all cursor-pointer tabular-nums ${
                      logistics.logisticsSelection === 'average'
                        ? theme.selectedButtonClass
                        : UNSELECTED_OPTION_CLASS
                    }`}
                  >
                    <div className="text-[11px] font-bold truncate">
                      Média ({logistics.filledBandsCount} {logistics.filledBandsCount === 1 ? 'faixa' : 'faixas'})
                    </div>
                    <div
                      className={`text-xs font-bold mt-0.5 ${
                        logistics.logisticsSelection === 'average'
                          ? theme.activeSubtext
                          : 'text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {logistics.filledBandsCount > 0
                        ? formatMoney(logistics.averageBandCostPerOrder)
                        : 'Sem valores'}
                    </div>
                  </button>
                  <div className="absolute top-2 right-2 z-10">
                    <ContextualHelp
                      testId="food99-help-bands-average"
                      title="Média das faixas válidas"
                      text="Calcula automaticamente a média aritmética considerando somente as faixas que possuem valor informado."
                      tone={logistics.logisticsSelection === 'average' ? 'onActive' : 'neutral'}
                    />
                  </div>
                </div>
              </div>

              {(logistics.hasMissingSelectedBandCost || logistics.hasNoValidBandsForAverage) && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/30 p-2.5 text-xs text-amber-800 dark:text-amber-300">
                  <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                  <span>
                    {logistics.hasNoValidBandsForAverage
                      ? 'Preencha ao menos uma faixa de distância para calcular a média.'
                      : `Informe o valor real da faixa "${logistics.selectedBandLabel}" em "Editar faixas" para evitar cálculo incompleto.`}
                  </span>
                </div>
              )}

              {showBandsEditor && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Valores por faixa de distância nesta simulação
                    </span>
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={handleAddBand}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer"
                      >
                        <Plus size={12} />
                        <span>Adicionar faixa</span>
                      </button>
                      <ContextualHelp
                        testId="food99-help-add-band"
                        title="Adicionar faixa de distância"
                        text="Cria uma nova faixa de quilometragem editável nesta simulação."
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    {bands.map((band) => (
                      <div key={band.id} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={band.label}
                          onChange={(e) => handleBandLabelChange(band.id, e.target.value)}
                          aria-label={`Nome da faixa ${band.label}`}
                          className="flex-1 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-white"
                        />
                        <div className="w-32 relative">
                          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-400">
                            R$
                          </span>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            placeholder="Vazio"
                            value={Number(((band.cost === null ? '' : band.cost) || 0).toFixed(2))}
                            onChange={(e) => handleBandCostChange(band.id, e.target.value)}
                            aria-label={`Custo da faixa ${band.label}`}
                            className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg pl-8 pr-2.5 py-1.5 text-xs font-bold tabular-nums text-slate-900 dark:text-white"
                          />
                        </div>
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
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Sobretaxa do pedido */}
            <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <label className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    Sobretaxa do pedido (R$)
                  </label>
                  <ContextualHelp
                    testId="food99-help-surcharge"
                    title="Sobretaxa do pedido"
                    text="Adicional logístico cobrado pela 99Food em horários de pico, chuva ou alta demanda. Soma-se ao custo logístico da loja."
                  />
                </div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Padrão R$ 0,00 (ajuste em ocasiões de pico/demanda)
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                <div className="sm:col-span-4">
                  <SyncedNumberInput
                    value={logistics.surchargePerOrder}
                    step="0.50"
                    min={0}
                    prefix="R$"
                    focusRingClass={theme.focusRingClass}
                    onChangeValue={(val) =>
                      onUpdateOptions((prev) => ({
                        ...prev,
                        food99Surcharge: Math.max(0, Number(val.toFixed(2))),
                      }))
                    }
                    ariaLabel="Sobretaxa do pedido (R$)"
                  />
                </div>
                <div className="sm:col-span-8 flex flex-wrap gap-1.5">
                  {FOOD99_SURCHARGE_PRESETS.map((preset) => {
                    const active = Math.abs(logistics.surchargePerOrder - preset.value) < 0.01;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() =>
                          onUpdateOptions((prev) => ({
                            ...prev,
                            food99Surcharge: preset.value,
                          }))
                        }
                        className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                          active ? theme.selectedButtonClass : UNSELECTED_OPTION_CLASS
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Frete cobrado do cliente x Frete grátis bancado pela loja */}
            <div className="space-y-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="relative">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateOptions((prev) => ({
                        ...prev,
                        food99FreeDeliveryActive: false,
                        freightMode: 'charged',
                      }))
                    }
                    className={`w-full min-h-[40px] px-3 pr-8 py-2 rounded-xl border text-left text-xs font-bold cursor-pointer transition-all ${
                      !logistics.freeDeliveryActive
                        ? theme.selectedButtonClass
                        : UNSELECTED_OPTION_CLASS
                    }`}
                  >
                    Frete pago pelo cliente (sem frete grátis)
                  </button>
                  <div className="absolute top-1/2 -translate-y-1/2 right-2 z-10">
                    <ContextualHelp
                      testId="food99-help-freight-charged"
                      title="Frete pago pelo cliente"
                      text="O consumidor paga a entrega à 99Food no checkout. Esse valor não entra no repasse e não pesa nos ganhos da loja."
                      tone={!logistics.freeDeliveryActive ? 'onActive' : 'neutral'}
                    />
                  </div>
                </div>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateOptions((prev) => ({
                        ...prev,
                        food99FreeDeliveryActive: true,
                        freightMode: 'free',
                      }))
                    }
                    className={`w-full min-h-[40px] px-3 pr-8 py-2 rounded-xl border text-left text-xs font-bold cursor-pointer transition-all ${
                      logistics.freeDeliveryActive
                        ? theme.selectedButtonClass
                        : UNSELECTED_OPTION_CLASS
                    }`}
                  >
                    Frete grátis bancado pela loja
                  </button>
                  <div className="absolute top-1/2 -translate-y-1/2 right-2 z-10">
                    <ContextualHelp
                      testId="food99-help-freight-free-store"
                      title="Frete grátis bancado pela loja"
                      text="Quando a loja oferece entrega grátis na 99Food, o custo do frete grátis sai integralmente dos ganhos da loja no pedido."
                      tone={logistics.freeDeliveryActive ? 'onActive' : 'neutral'}
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {!logistics.freeDeliveryActive ? (
                  <div>
                    <div className="flex items-center gap-1.5 mb-1">
                      <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        Frete cobrado do cliente pela 99Food (R$)
                      </label>
                      <ContextualHelp
                        testId="food99-help-customer-freight"
                        title="Frete cobrado do cliente"
                        text="Valor exibido ao consumidor para entrega pela 99Food. Entra apenas no total do recibo do cliente e é neutro para o lucro da loja."
                      />
                    </div>
                    <SyncedNumberInput
                      value={options.freightChargedToCustomer}
                      step="0.50"
                      min={0}
                      prefix="R$"
                      focusRingClass={theme.focusRingClass}
                      onChangeValue={(val) =>
                        onUpdateOptions((prev) => ({
                          ...prev,
                          freightChargedToCustomer: Math.max(0, Number(val.toFixed(2))),
                        }))
                      }
                      ariaLabel="Frete cobrado do cliente na 99Food (R$)"
                    />
                    <span className="text-[11px] text-slate-400 mt-1 block">
                      Aparece no recibo do cliente e vai para a 99Food (não soma ao repasse).
                    </span>
                  </div>
                ) : (
                  <div>
                    <div className="flex items-center gap-1.5 mb-1">
                      <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        Custo do frete grátis pago pela loja (R$)
                      </label>
                      <ContextualHelp
                        testId="food99-help-free-delivery-cost"
                        title="Custo do frete grátis pago pela loja"
                        text="Valor subsidiado pela loja para conceder frete grátis ao cliente na 99Food. É descontado dos ganhos do pedido."
                      />
                    </div>
                    <SyncedNumberInput
                      value={options.food99FreeDeliveryStoreCost ?? 0}
                      step="0.50"
                      min={0}
                      prefix="R$"
                      focusRingClass={theme.focusRingClass}
                      onChangeValue={(val) =>
                        onUpdateOptions((prev) => ({
                          ...prev,
                          food99FreeDeliveryStoreCost: Math.max(0, Number(val.toFixed(2))),
                        }))
                      }
                      ariaLabel="Custo do frete grátis pago pela loja (R$)"
                    />
                    <span className="text-[11px] text-slate-400 mt-1 block">
                      Sai dos ganhos da loja no pedido quando a oferta de entrega grátis está ativa.
                    </span>
                  </div>
                )}

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex flex-col justify-center tabular-nums">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Custo logístico da loja por pedido
                    </span>
                    <ContextualHelp
                      testId="food99-help-store-logistics-summary"
                      title="Custo logístico total da loja"
                      text="Soma da faixa de distância selecionada, eventual sobretaxa e custo de frete grátis bancado pela loja (antes do rateio por itens)."
                    />
                  </div>
                  <strong className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                    {formatMoney(logistics.simulatedStoreLogisticsPerOrder)}
                  </strong>
                  <span className="text-[11px] text-slate-400 mt-0.5">
                    Distância {formatMoney(logistics.distanceOrCourierCostPerOrder)} + sobretaxa{' '}
                    {formatMoney(logistics.surchargePerOrder)}
                    {logistics.freeDeliveryActive
                      ? ` + frete grátis ${formatMoney(logistics.freeDeliveryStoreCostPerOrder)}`
                      : ''}
                  </span>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* SUBPAINEL LOGÍSTICA PRÓPRIA */
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="relative">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateOptions((prev) => ({
                      ...prev,
                      food99FreeDeliveryActive: true,
                      freightMode: 'free',
                      freightChargedToCustomer: 0,
                    }))
                  }
                  className={`w-full min-h-[40px] px-3 pr-8 py-2 rounded-xl border text-left text-xs font-bold cursor-pointer transition-all ${
                    logistics.freeDeliveryActive
                      ? theme.selectedButtonClass
                      : UNSELECTED_OPTION_CLASS
                  }`}
                >
                  Frete grátis p/ cliente
                </button>
                <div className="absolute top-1/2 -translate-y-1/2 right-2 z-10">
                  <ContextualHelp
                    testId="food99-help-own-free"
                    title="Frete grátis (Logística própria)"
                    text="O consumidor não paga taxa de entrega e a loja assume integralmente o custo pago ao entregador."
                    tone={logistics.freeDeliveryActive ? 'onActive' : 'neutral'}
                  />
                </div>
              </div>
              <div className="relative">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateOptions((prev) => ({
                      ...prev,
                      food99FreeDeliveryActive: false,
                      freightMode: 'charged',
                    }))
                  }
                  className={`w-full min-h-[40px] px-3 pr-8 py-2 rounded-xl border text-left text-xs font-bold cursor-pointer transition-all ${
                    !logistics.freeDeliveryActive
                      ? theme.selectedButtonClass
                      : UNSELECTED_OPTION_CLASS
                  }`}
                >
                  Frete cobrado do cliente
                </button>
                <div className="absolute top-1/2 -translate-y-1/2 right-2 z-10">
                  <ContextualHelp
                    testId="food99-help-own-charged"
                    title="Frete cobrado (Logística própria)"
                    text="O consumidor paga uma taxa de entrega para compensar parte ou todo o custo pago ao entregador da loja."
                    tone={!logistics.freeDeliveryActive ? 'onActive' : 'neutral'}
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center gap-1.5 mb-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Custo pago ao entregador (R$)
                  </label>
                  <ContextualHelp
                    testId="food99-help-own-courier-cost"
                    title="Custo pago ao entregador"
                    text="Valor desembolsado pela loja ao motoboy próprio por entrega."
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
                  ariaLabel="Custo pago ao entregador (R$)"
                />
              </div>

              {!logistics.freeDeliveryActive && (
                <div>
                  <div className="flex items-center gap-1.5 mb-1">
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      Frete cobrado do cliente (R$)
                    </label>
                    <ContextualHelp
                      testId="food99-help-own-customer-freight"
                      title="Frete cobrado do cliente"
                      text="Valor de entrega pago pelo consumidor na Logística própria, reduzindo o custo líquido da entrega para a loja."
                    />
                  </div>
                  <SyncedNumberInput
                    value={options.freightChargedToCustomer}
                    step="0.50"
                    min={0}
                    prefix="R$"
                    focusRingClass={theme.focusRingClass}
                    onChangeValue={(val) =>
                      onUpdateOptions((prev) => ({
                        ...prev,
                        freightChargedToCustomer: Math.max(0, Number(val.toFixed(2))),
                      }))
                    }
                    ariaLabel="Frete cobrado do cliente (R$)"
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {/* RATEIO POR ITENS NO PEDIDO + CLIENTES NOVOS (OPCIONAL) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {/* Rateio */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/50 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Layers size={14} className="text-slate-500" />
                <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  Rateio logístico por pedido
                </span>
                <ContextualHelp
                  testId="food99-help-rateio"
                  title="Rateio logístico por pedido"
                  text="Divide o custo logístico do pedido pela quantidade média de itens vendidos por pedido. Com 1 item, o pedido absorve 100% da logística nesta unidade."
                />
              </div>
              <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                {logistics.hasRateio ? `${logistics.itemsPerOrder} itens/pedido` : 'Inativo (1 item)'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <SyncedNumberInput
                value={options.food99ItemsPerOrder ?? 1}
                step="0.5"
                min={1}
                max={20}
                focusRingClass={theme.focusRingClass}
                onChangeValue={(val) =>
                  onUpdateOptions((prev) => ({
                    ...prev,
                    food99ItemsPerOrder: val > 1 ? Number(val.toFixed(2)) : null,
                  }))
                }
                className="w-28"
                ariaLabel="Média de itens por pedido na 99Food"
              />
              <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug tabular-nums">
                <div>
                  Total pedido:{' '}
                  <strong className="text-slate-800 dark:text-slate-200">
                    {formatMoney(logistics.simulatedStoreLogisticsPerOrder)}
                  </strong>
                </div>
                <div>
                  Rateado por item:{' '}
                  <strong className="text-slate-900 dark:text-white">
                    {formatMoney(logistics.simulatedStoreLogisticsAllocated)}
                  </strong>
                </div>
              </div>
            </div>
          </div>

          {/* Promoção clientes novos 1º e 2º pedido */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/50 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <ShieldAlert size={14} className="text-amber-600" />
                <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  Clientes novos (1º e 2º pedido)
                </span>
                <ContextualHelp
                  testId="food99-help-new-customers"
                  title="Subsídio temporário de clientes novos"
                  text="Simula contribuição promocional da 99Food apenas para 1º e 2º pedido. Como é temporária, o sistema exibe separado o preço permanente recomendado sem esse subsídio."
                />
              </div>
              <button
                type="button"
                onClick={() =>
                  onUpdateOptions((prev) => ({
                    ...prev,
                    food99NewCustomerPromoEnabled: !prev.food99NewCustomerPromoEnabled,
                  }))
                }
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                  logistics.newCustomerPromoEnabled
                    ? theme.selectedButtonClass
                    : UNSELECTED_OPTION_CLASS
                }`}
              >
                {logistics.newCustomerPromoEnabled ? 'Ativo na simulação' : 'Desativado'}
              </button>
            </div>

            {logistics.newCustomerPromoEnabled ? (
              <div className="space-y-1.5">
                <SyncedNumberInput
                  value={options.food99NewCustomerContribution ?? 0}
                  step="0.50"
                  min={0}
                  prefix="R$"
                  focusRingClass={theme.focusRingClass}
                  onChangeValue={(val) =>
                    onUpdateOptions((prev) => ({
                      ...prev,
                      food99NewCustomerContribution: Math.max(0, Number(val.toFixed(2))),
                    }))
                  }
                  ariaLabel="Contribuição da 99Food para clientes novos (R$)"
                />
                <p className="text-[11px] text-amber-700 dark:text-amber-300">
                  Não é incorporado ao preço permanente recomendado do cardápio.
                </p>
              </div>
            ) : (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Desativado por padrão. Só ative para simular pedidos de aquisição de novos clientes.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* 4. CAMPANHAS PROMOCIONAIS E CUPONS */}
      <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <Tag size={14} className={theme.accentTextClass} />
            <span>Campanhas promocionais e cupons (99Food)</span>
            <ContextualHelp
              testId="food99-help-campaigns-section"
              title="Campanhas e cupons na 99Food"
              text="Simule campanhas percentuais cofinanciadas (30%, 40% ou 50% OFF) ou cupons fixos da loja e da plataforma, preservando o lucro da loja."
            />
          </div>

          <div className="flex items-center gap-2 text-[11px]">
            <span className="text-slate-500 dark:text-slate-400">Base das taxas:</span>
            <button
              type="button"
              onClick={() =>
                onUpdateOptions((prev) => ({
                  ...prev,
                  food99FeeBaseMode:
                    (prev.food99FeeBaseMode ?? 'after_store_promo') === 'after_store_promo'
                      ? 'after_customer_discount'
                      : 'after_store_promo',
                }))
              }
              className="px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              {(f99.feeBaseMode as Food99FeeBaseMode) === 'after_store_promo'
                ? 'Ganhos após oferta'
                : 'Valor pago pelo cliente'}
            </button>
            <ContextualHelp
              testId="food99-help-fee-base-mode"
              title="Base de cálculo das taxas 99Food"
              text="Define sobre qual valor incidem a comissão e o pagamento online: Ganhos após oferta (padrão do extrato da 99Food após abater a despesa promocional líquida da loja) ou Valor pago pelo cliente."
            />
          </div>
        </div>

        {/* Campanhas habilitadas no contrato da loja */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="relative">
            <button
              type="button"
              onClick={() => handleSelectCampaign('none')}
              className={`w-full h-full min-h-[48px] px-3 pr-8 py-2 rounded-xl border text-left cursor-pointer transition-all ${
                f99.campaignId === 'none' && options.promoType === 'none'
                  ? theme.selectedButtonClass
                  : UNSELECTED_OPTION_CLASS
              }`}
            >
              <div className="text-xs font-bold">Sem promoção</div>
              <div
                className={`text-[11px] mt-0.5 ${
                  f99.campaignId === 'none' && options.promoType === 'none'
                    ? theme.activeSubtext
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Preço integral
              </div>
            </button>
            <div className="absolute top-2 right-2 z-10">
              <ContextualHelp
                testId="food99-help-promo-none"
                title="Sem promoção"
                text="Venda padrão no preço cheio cadastrado na 99Food, sem descontos de campanha ou cupom."
                tone={f99.campaignId === 'none' && options.promoType === 'none' ? 'onActive' : 'neutral'}
              />
            </div>
          </div>

          {enabledCampaignIds.map((id) => {
            const meta = FOOD99_CAMPAIGN_CATALOG[id];
            const selected = f99.campaignId === id;
            return (
              <div key={id} className="relative">
                <button
                  type="button"
                  data-testid={`food99-campaign-${id}`}
                  onClick={() => handleSelectCampaign(id)}
                  className={`w-full h-full min-h-[48px] px-3 pr-8 py-2 rounded-xl border text-left cursor-pointer transition-all ${
                    selected ? theme.selectedButtonClass : UNSELECTED_OPTION_CLASS
                  }`}
                >
                  <div className="text-xs font-bold">{meta.shortLabel}</div>
                  <div
                    className={`text-[11px] mt-0.5 ${
                      selected ? theme.activeSubtext : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    99 devolve {formatPercent(meta.platformShareOfDiscountPct)} · loja {formatPercent(meta.storeShareOfDiscountPct)}
                  </div>
                </button>
                <div className="absolute top-2 right-2 z-10">
                  <ContextualHelp
                    testId={`food99-help-campaign-${id}`}
                    title={`Campanha ${meta.shortLabel}`}
                    text={`Desconto de ${formatPercent(meta.discountPct)} no preço de cadastro: a 99Food devolve ${formatPercent(meta.platformShareOfDiscountPct)} sobre o preço e a loja absorve ${formatPercent(meta.storeShareOfDiscountPct)} líquidos como despesa promocional.`}
                    tone={selected ? 'onActive' : 'neutral'}
                  />
                </div>
              </div>
            );
          })}

          <div className="relative">
            <button
              type="button"
              onClick={() => handleSelectFixedPromo('store_coupon')}
              className={`w-full h-full min-h-[48px] px-3 pr-8 py-2 rounded-xl border text-left cursor-pointer transition-all ${
                f99.campaignId === 'none' && options.promoType === 'store_coupon'
                  ? theme.selectedButtonClass
                  : UNSELECTED_OPTION_CLASS
              }`}
            >
              <div className="text-xs font-bold">Cupom da loja</div>
              <div
                className={`text-[11px] mt-0.5 ${
                  f99.campaignId === 'none' && options.promoType === 'store_coupon'
                    ? theme.activeSubtext
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Desconto fixo (R$)
              </div>
            </button>
            <div className="absolute top-2 right-2 z-10">
              <ContextualHelp
                testId="food99-help-store-coupon-btn"
                title="Cupom da loja"
                text="Desconto fixo em reais 100% financiado pela sua loja, reduzindo a base de cálculo conforme a regra ativa."
                tone={f99.campaignId === 'none' && options.promoType === 'store_coupon' ? 'onActive' : 'neutral'}
              />
            </div>
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => handleSelectFixedPromo('platform_coupon')}
              className={`w-full h-full min-h-[48px] px-3 pr-8 py-2 rounded-xl border text-left cursor-pointer transition-all ${
                f99.campaignId === 'none' && options.promoType === 'platform_coupon'
                  ? theme.selectedButtonClass
                  : UNSELECTED_OPTION_CLASS
              }`}
            >
              <div className="text-xs font-bold">Cupom 99Food</div>
              <div
                className={`text-[11px] mt-0.5 ${
                  f99.campaignId === 'none' && options.promoType === 'platform_coupon'
                    ? theme.activeSubtext
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                100% 99Food (R$)
              </div>
            </button>
            <div className="absolute top-2 right-2 z-10">
              <ContextualHelp
                testId="food99-help-platform-coupon-btn"
                title="Cupom 99Food"
                text="Desconto concedido e reembolsado integralmente pela 99Food sem reduzir a margem da loja."
                tone={f99.campaignId === 'none' && options.promoType === 'platform_coupon' ? 'onActive' : 'neutral'}
              />
            </div>
          </div>
        </div>

        {enabledCampaignIds.length === 0 && (
          <div
            data-testid="food99-no-campaigns-banner"
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300"
          >
            <span>
              Nenhuma campanha percentual (30%, 40% ou 50% OFF) está habilitada no contrato desta loja.
            </span>
            {onOpenGlobalConfig && (
              <button
                type="button"
                onClick={onOpenGlobalConfig}
                className="px-3 py-1.5 rounded-lg bg-[#FFCC00] hover:bg-amber-400 text-slate-950 font-bold text-xs cursor-pointer"
              >
                Habilitar campanhas no contrato
              </button>
            )}
          </div>
        )}

        {f99.campaignId === 'none' && options.promoType === 'store_coupon' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
            <div>
              <div className="flex items-center gap-1.5 mb-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Valor do cupom da loja (R$)
                </label>
                <ContextualHelp
                  testId="food99-help-store-coupon-val"
                  title="Valor do cupom da loja"
                  text="Desconto fixo em reais custeado 100% pelo restaurante neste produto."
                />
              </div>
              <SyncedNumberInput
                value={options.storeCouponValue}
                step="0.50"
                min={0}
                prefix="R$"
                focusRingClass={theme.focusRingClass}
                onChangeValue={(val) =>
                  onUpdateOptions((prev) => ({ ...prev, storeCouponValue: val }))
                }
                ariaLabel="Cupom da loja na 99Food (R$)"
              />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              100% custeado pela loja sobre este item.
            </p>
          </div>
        )}

        {f99.campaignId === 'none' && options.promoType === 'platform_coupon' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
            <div>
              <div className="flex items-center gap-1.5 mb-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Valor do cupom 99Food (R$)
                </label>
                <ContextualHelp
                  testId="food99-help-platform-coupon-val"
                  title="Valor do cupom 99Food"
                  text="Cupom subsidiado 100% pela 99Food para o cliente no checkout."
                />
              </div>
              <SyncedNumberInput
                value={options.platformCouponValue}
                step="0.50"
                min={0}
                prefix="R$"
                focusRingClass={theme.focusRingClass}
                onChangeValue={(val) =>
                  onUpdateOptions((prev) => ({ ...prev, platformCouponValue: val }))
                }
                ariaLabel="Cupom da 99Food (R$)"
              />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Reembolsado pela 99Food ao restaurante no fechamento.
            </p>
          </div>
        )}
      </div>

      {/* 5. AJUSTE AVANÇADO OPCIONAL: padrão é mesmo lucro da venda direta. */}
      <AdvancedProfitAdjustment channelLabel="99Food">
      <div
        data-testid="desired-profit-controls"
        className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Sparkles size={14} className={theme.accentTextClass} />
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Meta de lucro na 99Food
            </span>
            <ContextualHelp
              testId="food99-help-profit-goal-section"
              title="Meta de lucro na 99Food"
              text="Escolha se deseja preservar exatamente o mesmo lucro em reais da loja, manter o mesmo percentual de margem ou digitar um lucro alvo personalizado."
            />
          </div>

          <div className="flex items-center gap-1.5 text-[11px]">
            <span className="text-slate-500 dark:text-slate-400">Base do %:</span>
            <button
              type="button"
              onClick={() =>
                onUpdateOptions((prev) => ({
                  ...prev,
                  food99ProfitPctBasis:
                    (prev.food99ProfitPctBasis ?? 'on_price') === 'on_price'
                      ? 'on_net_transfer'
                      : 'on_price',
                }))
              }
              className="px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              {(f99.profitPctBasis as Food99ProfitPctBasis) === 'on_price'
                ? 'Sobre o preço de venda'
                : 'Sobre ganhos do pedido (repasse)'}
            </button>
            <ContextualHelp
              testId="food99-help-profit-pct-basis"
              title="Base do percentual de lucro"
              text="Alterna se a meta e a exibição em % são medidas sobre o Preço de venda na 99Food ou sobre os Ganhos do pedido (repasse depositado pela 99Food)."
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="relative">
            <button
              type="button"
              onClick={() => selectGoalMode('preserve_store_reais')}
              className={`w-full h-full px-3 pr-8 py-2 rounded-xl border text-left cursor-pointer transition-all ${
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
                {f99.storeReferenceStatus === 'profit'
                  ? formatMoney(f99.storeReferenceProfitReais)
                  : 'Equilíbrio R$ 0,00'}
              </div>
            </button>
            <div className="absolute top-2 right-2 z-10">
              <ContextualHelp
                testId="food99-help-goal-preserve-reais"
                title="Preservar lucro em R$"
                text="Calcula automaticamente o preço na 99Food para que sobre exatamente a mesma quantidade de dinheiro livre que na venda direta."
                tone={activeGoalMode === 'preserve_store_reais' ? 'onActive' : 'neutral'}
              />
            </div>
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => selectGoalMode('same_store_pct')}
              className={`w-full h-full px-3 pr-8 py-2 rounded-xl border text-left cursor-pointer transition-all ${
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
                testId="food99-help-goal-same-pct"
                title="Mesmo percentual da loja"
                text="Ajusta o preço na 99Food para manter o mesmo percentual de margem configurado para a loja."
                tone={activeGoalMode === 'same_store_pct' ? 'onActive' : 'neutral'}
              />
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center gap-1">
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                Lucro desejado (R$)
              </label>
              <ContextualHelp
                testId="food99-help-goal-custom-reais"
                title="Lucro desejado em reais"
                text="Digite quanto de lucro líquido em R$ você quer colocar no bolso por unidade vendida na 99Food."
              />
            </div>
            <SyncedNumberInput
              value={Number(simulation.profitReais.toFixed(2))}
              step="0.50"
              min={-999}
              prefix="R$"
              focusRingClass={theme.focusRingClass}
              onChangeValue={(val) => selectGoalMode('custom_reais', val)}
              ariaLabel="Lucro desejado na 99Food em reais (R$)"
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center gap-1">
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                Lucro desejado (%)
              </label>
              <ContextualHelp
                testId="food99-help-goal-custom-pct"
                title="Lucro desejado em %"
                text="Digite a margem percentual alvo conforme a Base do % selecionada acima."
              />
            </div>
            <SyncedNumberInput
              value={Number(
                (f99.profitPctBasis === 'on_net_transfer'
                  ? f99.profitPctOnNetTransfer
                  : simulation.profitPctOnPrice
                ).toFixed(1)
              )}
              step="0.5"
              min={-90}
              max={95}
              suffix="%"
              focusRingClass={theme.focusRingClass}
              onChangeValue={(val) => selectGoalMode('custom_pct', val)}
              ariaLabel="Lucro desejado na 99Food em percentual (%)"
            />
          </div>
        </div>
      </div>
      </AdvancedProfitAdjustment>
    </section>
  );
};
