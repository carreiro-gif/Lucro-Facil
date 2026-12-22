import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Layers,
  Package,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  CfiConfig,
  Combo,
  ComboPackagingDeductionMode,
  Ingredient,
  IngredientCategory,
  PlatformConfig,
  Product,
} from '../../types';
import {
  DEFAULT_COMBO_PROFIT_MARGIN,
  formatMoney,
  formatPercent,
} from '../../constants';
import { IFoodLogo, Food99Logo, KeetaLogo } from '../PlatformLogos';
import { CHANNEL_THEMES } from './channelTheme';
import { PricingChannelKey } from './pricingCalc';
import {
  ChannelSimOptions,
  applyPromoSelection,
} from './pricingSimulation';
import { MainIndicatorsPanel, ChannelResultPanel } from './ChannelResultPanel';
import { ChannelSimulatorControls } from './ChannelSimulatorControls';
import { FinancialSummaryExtract } from './FinancialSummaryExtract';
import { BidirectionalMarginSlider } from './BidirectionalMarginSlider';
import { MarginBasis } from './bidirectionalMarginCalc';
import { ContextualHelp } from './ContextualHelp';
import {
  ComboFreeChoiceScenario,
  applyExplicitComboChannelPracticedPrice,
  applyExplicitComboPackagingMode,
  buildComboBoostedOfferMetrics,
  buildComboSimulationContext,
  computeComboChannelSimulation,
  createDefaultComboSimOptions,
  migrateComboToUnifiedPricing,
} from './comboPricingAdapter';

export interface ComboSimulatorWorkspaceProps {
  combo: Combo;
  products: Product[];
  ingredients?: Ingredient[];
  ingredientCategories?: IngredientCategory[];
  getIngredientRealCost?: (ing: Ingredient) => number;
  getProductCMV: (prod: Product) => number;
  cfiConfig: CfiConfig;
  totalCfiPercent: number;
  platformConfig: PlatformConfig;
  defaultComboProfitMargin?: number;
  initialChannel?: PricingChannelKey;
  initialHitsActive?: boolean;
  onSaveComboPatch: (comboId: string, patch: Partial<Combo>) => void;
  onClose?: () => void;
}

const CHANNEL_TABS: Array<{
  id: 'loja' | 'ifood' | 'ifood_hits' | 'food99' | 'keeta';
  channel: PricingChannelKey;
  label: string;
  isHits?: boolean;
}> = [
  { id: 'loja', channel: 'loja', label: 'Venda Direta' },
  { id: 'ifood', channel: 'ifood', label: 'iFood Convencional', isHits: false },
  { id: 'ifood_hits', channel: 'ifood', label: 'iFood Hits', isHits: true },
  { id: 'food99', channel: 'food99', label: '99Food' },
  { id: 'keeta', channel: 'keeta', label: 'Keeta' },
];

export const ComboSimulatorWorkspace: React.FC<ComboSimulatorWorkspaceProps> = ({
  combo,
  products,
  ingredients,
  ingredientCategories = [],
  getIngredientRealCost,
  getProductCMV,
  cfiConfig,
  totalCfiPercent,
  platformConfig,
  defaultComboProfitMargin = DEFAULT_COMBO_PROFIT_MARGIN,
  initialChannel = 'loja',
  initialHitsActive = false,
  onSaveComboPatch,
  onClose,
}) => {
  const [activeChannel, setActiveChannel] = useState<PricingChannelKey>(initialChannel);
  const [freeChoiceScenario, setFreeChoiceScenario] =
    useState<ComboFreeChoiceScenario>('worst');
  const [packagingMode, setPackagingMode] = useState<ComboPackagingDeductionMode>(
    combo.packagingDeductionMode ?? 'keep_all'
  );
  const [showExtract, setShowExtract] = useState<boolean>(true);
  const [showComposition, setShowComposition] = useState<boolean>(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    setPackagingMode(combo.packagingDeductionMode ?? 'keep_all');
  }, [combo.id, combo.packagingDeductionMode]);

  const context = useMemo(
    () =>
      buildComboSimulationContext({
        combo,
        products,
        getProductCMV,
        totalCfiPercent,
        platformConfig,
        defaultComboProfitMargin,
        ingredients,
        ingredientCategories,
        getIngredientRealCost,
        freeChoiceScenario,
        packagingDeductionModeOverride: packagingMode,
      }),
    [
      combo,
      products,
      getProductCMV,
      totalCfiPercent,
      platformConfig,
      defaultComboProfitMargin,
      ingredients,
      ingredientCategories,
      getIngredientRealCost,
      freeChoiceScenario,
      packagingMode,
    ]
  );

  const [simOptionsByChannel, setSimOptionsByChannel] = useState<
    Record<PricingChannelKey, ChannelSimOptions>
  >(() => {
    const ifoodBase = createDefaultComboSimOptions('ifood', context, platformConfig);
    return {
      loja: createDefaultComboSimOptions('loja', context, platformConfig),
      ifood:
        initialChannel === 'ifood' && initialHitsActive
          ? applyPromoSelection(ifoodBase, 'ifood_hits')
          : ifoodBase,
      food99: createDefaultComboSimOptions('food99', context, platformConfig),
      keeta: createDefaultComboSimOptions('keeta', context, platformConfig),
    };
  });

  // Reinicializa opções apenas quando muda o Combo selecionado
  useEffect(() => {
    const ifoodBase = createDefaultComboSimOptions('ifood', context, platformConfig);
    setSimOptionsByChannel({
      loja: createDefaultComboSimOptions('loja', context, platformConfig),
      ifood:
        initialChannel === 'ifood' && initialHitsActive
          ? applyPromoSelection(ifoodBase, 'ifood_hits')
          : ifoodBase,
      food99: createDefaultComboSimOptions('food99', context, platformConfig),
      keeta: createDefaultComboSimOptions('keeta', context, platformConfig),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [combo.id]);

  const activeOptions = simOptionsByChannel[activeChannel];

  const activeSimulation = useMemo(
    () =>
      computeComboChannelSimulation({
        channel: activeChannel,
        context,
        cfiConfig,
        options: activeOptions,
        platformConfig,
      }),
    [activeChannel, context, cfiConfig, activeOptions, platformConfig]
  );

  const theme = CHANNEL_THEMES[activeChannel];
  const isHitsActive =
    activeChannel === 'ifood' && activeOptions.promoType === 'ifood_hits';

  const boostedMetrics = useMemo(
    () =>
      buildComboBoostedOfferMetrics({
        context,
        simulation: activeSimulation,
      }),
    [context, activeSimulation]
  );

  const showNotice = (msg: string) => {
    setSavedNotice(msg);
  };

  const handleUpdateActiveOptions = (
    updater: (prev: ChannelSimOptions) => ChannelSimOptions
  ) => {
    setSimOptionsByChannel((prev) => ({
      ...prev,
      [activeChannel]: updater(prev[activeChannel]),
    }));
  };

  const handleResetActiveOptions = () => {
    setSimOptionsByChannel((prev) => ({
      ...prev,
      [activeChannel]: createDefaultComboSimOptions(
        activeChannel,
        context,
        platformConfig
      ),
    }));
  };

  const handleSelectChannelTab = (tab: (typeof CHANNEL_TABS)[number]) => {
    setActiveChannel(tab.channel);
    if (tab.channel === 'ifood') {
      setSimOptionsByChannel((prev) => ({
        ...prev,
        ifood: applyPromoSelection(
          prev.ifood,
          tab.isHits ? 'ifood_hits' : prev.ifood.promoType === 'ifood_hits' ? 'none' : prev.ifood.promoType
        ),
      }));
    }
  };

  const handleSaveChannelPrice = (
    targetChannel: PricingChannelKey,
    price: number
  ) => {
    const updatedCombo = applyExplicitComboChannelPracticedPrice(
      combo,
      targetChannel,
      price
    );
    onSaveComboPatch(combo.id, {
      fixedPriceStore: updatedCombo.fixedPriceStore,
      pricing: updatedCombo.pricing,
      pricingMode: updatedCombo.pricingMode,
      packagingDeductionMode: updatedCombo.packagingDeductionMode,
    });
    const label = CHANNEL_THEMES[targetChannel].label;
    showNotice(`Preço praticado em ${label} salvo (${formatMoney(price)}).`);
  };

  const handleSavePackagingMode = (nextMode: ComboPackagingDeductionMode) => {
    setPackagingMode(nextMode);
    const updated = applyExplicitComboPackagingMode(combo, nextMode);
    onSaveComboPatch(combo.id, {
      packagingDeductionMode: updated.packagingDeductionMode,
    });
    showNotice(
      nextMode === 'exclude_item_packaging'
        ? 'Modo de embalagem atualizado: embalagens identificadas dos itens serão deduzidas.'
        : 'Modo de embalagem atualizado: todas as embalagens dos itens foram mantidas no CMV.'
    );
  };

  const handleExplicitSyncGlobalRates = () => {
    const migrated = migrateComboToUnifiedPricing(combo, {
      syncWithPlatformConfig: true,
    });
    onSaveComboPatch(combo.id, {
      pricing: migrated.pricing,
      pricingMode: migrated.pricingMode,
      packagingDeductionMode: migrated.packagingDeductionMode,
    });
    showNotice('Combo sincronizado explicitamente com as taxas globais atuais.');
  };

  const activeMarketplaceMarginBasis: MarginBasis =
    activeChannel === 'food99' &&
    activeOptions.food99ProfitPctBasis === 'on_net_transfer'
      ? 'net_transfer'
      : activeChannel === 'keeta' &&
        activeOptions.keetaProfitPctBasis === 'on_net_transfer'
      ? 'net_transfer'
      : 'sale_price';

  const handleChangeMarketplaceMarginBasis = (nextBasis: MarginBasis) => {
    if (activeChannel === 'food99') {
      handleUpdateActiveOptions((prev) => ({
        ...prev,
        food99ProfitPctBasis:
          nextBasis === 'net_transfer' ? 'on_net_transfer' : 'on_price',
      }));
      return;
    }
    if (activeChannel === 'keeta') {
      handleUpdateActiveOptions((prev) => ({
        ...prev,
        keetaProfitPctBasis:
          nextBasis === 'net_transfer' ? 'on_net_transfer' : 'on_price',
      }));
    }
  };

  const comboTypeLabel =
    combo.type === 'free_choice'
      ? `Escolha Livre (${combo.freeChoiceCount || 2} de ${(combo.items || []).length})`
      : combo.type === 'boosted'
      ? 'Combo Turbinado'
      : 'Combo Fixo';

  return (
    <div
      data-testid="combo-simulator-workspace"
      className="flex flex-col h-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
    >
      {/* CABEÇALHO DO SIMULADOR */}
      <div className="sticky top-0 z-20 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-4 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-brand-red text-white flex items-center justify-center shrink-0 shadow-sm">
              <ShoppingBag size={20} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                  {combo.name || 'Combo sem nome'}
                </h3>
                <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  {comboTypeLabel}
                </span>
                <span
                  data-testid="combo-pricing-origin-badge"
                  className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${
                    context.isLegacyOrigin
                      ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-300'
                      : 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300'
                  }`}
                >
                  {context.isLegacyOrigin
                    ? 'Taxas próprias preservadas (legado)'
                    : 'Integrado ao padrão global'}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                Categoria: <strong>{combo.category || 'Padrão'}</strong> · CMV aplicado:{' '}
                <strong className="text-slate-800 dark:text-slate-200">
                  {formatMoney(context.appliedCmv)}
                </strong>{' '}
                · CFI da Empresa: <strong>{formatPercent(totalCfiPercent)}</strong> · Meta:{' '}
                <strong>{formatPercent(context.snapshot.profitMargin)}</strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {context.isLegacyOrigin && (
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleExplicitSyncGlobalRates}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw size={13} />
                  <span>Sincronizar com global</span>
                </button>
                <ContextualHelp
                  testId="combo-sim-help-sync-global"
                  title="Sincronizar taxas com padrão global"
                  text="Migra este combo de forma explícita e não destrutiva para acompanhar as taxas globais das plataformas, preservando seus preços praticados."
                />
              </div>
            )}

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar simulador de combo"
                className="p-2 rounded-xl text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X size={20} />
              </button>
            )}
          </div>
        </div>

        {/* SELETOR DE 5 CANAIS */}
        <div className="flex flex-wrap items-center gap-2">
          {CHANNEL_TABS.map((tab) => {
            const tabTheme = CHANNEL_THEMES[tab.channel];
            const isSelected =
              tab.channel === activeChannel &&
              (tab.channel !== 'ifood' || Boolean(tab.isHits) === isHitsActive);

            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`combo-channel-tab-${tab.id}`}
                onClick={() => handleSelectChannelTab(tab)}
                className={`px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
                  isSelected
                    ? tabTheme.selectedTabClass
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {tab.channel === 'ifood' && <IFoodLogo className="w-4 h-4 shrink-0" />}
                {tab.channel === 'food99' && <Food99Logo className="w-4 h-4 shrink-0" />}
                {tab.channel === 'keeta' && <KeetaLogo className="w-4 h-4 shrink-0" />}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {savedNotice && (
          <div
            data-testid="combo-sim-saved-notice"
            className="rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/30 px-3.5 py-2 flex items-center justify-between gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-200"
          >
            <span className="flex items-center gap-1.5">
              <Check size={14} />
              <span>{savedNotice}</span>
            </span>
            <button
              type="button"
              onClick={() => setSavedNotice(null)}
              className="text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              Ocultar
            </button>
          </div>
        )}
      </div>

      {/* CORPO ROLÁVEL */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
        {/* CONTROLES ESPECÍFICOS DE COMBO (ESCOLHA LIVRE + EMBALAGEM + PREÇOS PRATICADOS) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Modo de embalagem e composição */}
          <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Package size={15} className="text-slate-500" />
                <span className="text-xs font-bold text-slate-900 dark:text-white">
                  Embalagens e Composição do CMV
                </span>
                <ContextualHelp
                  testId="combo-sim-help-packaging"
                  title="Dedução de embalagens individuais"
                  text="Escolha entre manter todas as embalagens individuais dos itens no CMV ou deduzir automaticamente apenas as embalagens identificadas nas fichas técnicas quando o combo usa caixa própria."
                />
              </div>
              <span className="text-xs font-bold tabular-nums text-slate-700 dark:text-slate-200">
                CMV: {formatMoney(context.appliedCmv)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                data-testid="combo-packaging-keep-all"
                onClick={() => handleSavePackagingMode('keep_all')}
                className={`p-2.5 rounded-xl border text-left text-xs transition-all cursor-pointer ${
                  packagingMode === 'keep_all'
                    ? 'border-purple-600 bg-purple-50 dark:bg-purple-950/30 text-purple-900 dark:text-purple-100 font-bold'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/40 text-slate-600 dark:text-slate-300'
                }`}
              >
                <span className="block">Manter embalagens individuais</span>
                <span className="text-[11px] font-normal opacity-80">
                  Soma integral dos itens + caixa extra
                </span>
              </button>

              <button
                type="button"
                data-testid="combo-packaging-exclude"
                onClick={() => handleSavePackagingMode('exclude_item_packaging')}
                className={`p-2.5 rounded-xl border text-left text-xs transition-all cursor-pointer ${
                  packagingMode === 'exclude_item_packaging'
                    ? 'border-purple-600 bg-purple-50 dark:bg-purple-950/30 text-purple-900 dark:text-purple-100 font-bold'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/40 text-slate-600 dark:text-slate-300'
                }`}
              >
                <span className="block">Deduzir embalagens dos itens</span>
                <span className="text-[11px] font-normal opacity-80">
                  Remove só embalagens identificadas
                </span>
              </button>
            </div>

            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              <span>
                Insumos:{' '}
                <strong className="text-slate-800 dark:text-slate-200">
                  {formatMoney(context.cmvBreakdown.ingredientsCost)}
                </strong>
              </span>
              <span>
                Emb. itens:{' '}
                <strong className="text-slate-800 dark:text-slate-200">
                  {formatMoney(context.cmvBreakdown.appliedIndividualPackagingCost)}
                </strong>
              </span>
              {context.cmvBreakdown.excludedIndividualPackagingCost > 0 && (
                <span className="text-emerald-700 dark:text-emerald-400">
                  Deduzido:{' '}
                  <strong>
                    − {formatMoney(context.cmvBreakdown.excludedIndividualPackagingCost)}
                  </strong>
                </span>
              )}
              <span>
                Caixa/Ext combo:{' '}
                <strong className="text-slate-800 dark:text-slate-200">
                  {formatMoney(context.cmvBreakdown.additionalPackagingCost)}
                </strong>
              </span>
            </div>

            {context.limitations.length > 0 && (
              <div
                data-testid="combo-sim-limitations"
                className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/30 p-2.5 text-[11px] text-amber-900 dark:text-amber-200 space-y-1"
              >
                <div className="font-bold flex items-center gap-1">
                  <AlertTriangle size={12} />
                  <span>Observações de composição e embalagem:</span>
                </div>
                <ul className="list-disc pl-4 space-y-0.5">
                  {context.limitations.map((msg, i) => (
                    <li key={i}>{msg}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Cenários Escolha Livre OU Resumo de Preços Praticados Salvos */}
          <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            {combo.type === 'free_choice' ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Layers size={15} className="text-brand-red" />
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      Cenário de Escolha Livre
                    </span>
                    <ContextualHelp
                      testId="combo-sim-help-free-choice"
                      title="Cenários de Escolha Livre"
                      text="Por padrão, a precificação protege sua margem usando o Pior Cenário (itens mais caros). Aqui você pode simular também os cenários Médio e Melhor Cenário."
                    />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 tabular-nums">
                  {(
                    [
                      {
                        id: 'worst' as const,
                        label: 'Pior cenário',
                        cmv: context.cmvBreakdown.scenarios.worstCase,
                      },
                      {
                        id: 'average' as const,
                        label: 'Médio',
                        cmv: context.cmvBreakdown.scenarios.average,
                      },
                      {
                        id: 'best' as const,
                        label: 'Melhor cenário',
                        cmv: context.cmvBreakdown.scenarios.bestCase,
                      },
                    ] as const
                  ).map((scen) => (
                    <button
                      key={scen.id}
                      type="button"
                      data-testid={`combo-free-choice-${scen.id}`}
                      onClick={() => setFreeChoiceScenario(scen.id)}
                      className={`p-2.5 rounded-xl border text-left text-xs transition-all cursor-pointer ${
                        freeChoiceScenario === scen.id
                          ? 'border-brand-red bg-red-50 dark:bg-red-950/30 text-brand-red font-bold'
                          : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/40 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <span className="block">{scen.label}</span>
                      <span className="block text-[11px] mt-0.5 tabular-nums">
                        CMV {formatMoney(scen.cmv)}
                      </span>
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Sparkles size={15} className="text-slate-500" />
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    Preços Praticados Salvos por Canal
                  </span>
                </div>
                {context.totalIndividualProductsPrice > 0 && (
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    Soma itens avulsos:{' '}
                    <strong>{formatMoney(context.totalIndividualProductsPrice)}</strong>
                  </span>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 tabular-nums">
              {(
                [
                  { key: 'loja' as const, label: 'Venda Direta' },
                  { key: 'ifood' as const, label: 'iFood' },
                  { key: 'food99' as const, label: '99Food' },
                  { key: 'keeta' as const, label: 'Keeta' },
                ] as const
              ).map((entry) => {
                const savedVal = context.practicedPrices[entry.key];
                const isActive = activeChannel === entry.key;
                return (
                  <div
                    key={entry.key}
                    data-testid={`combo-saved-price-${entry.key}`}
                    className={`rounded-xl border px-2.5 py-2 text-xs ${
                      isActive
                        ? 'border-purple-300 dark:border-purple-800 bg-purple-50/50 dark:bg-purple-950/20'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40'
                    }`}
                  >
                    <span className="block text-[10px] text-slate-500 dark:text-slate-400 font-semibold">
                      {entry.label}
                    </span>
                    <strong className="text-slate-900 dark:text-white">
                      {savedVal > 0 ? formatMoney(savedVal) : '—'}
                    </strong>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* ESTRATÉGIA TURBINADA (QUANDO COMBO TURBINADO) */}
        {combo.type === 'boosted' && (
          <div
            data-testid="combo-boosted-strategy-panel"
            className="rounded-2xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/25 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
          >
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <TrendingUp size={18} className="text-amber-600 dark:text-amber-400" />
                <span className="text-sm font-bold text-amber-950 dark:text-amber-200">
                  Estratégia Combo Turbinado ({theme.label})
                </span>
                <ContextualHelp
                  testId="combo-sim-help-boosted"
                  title="Oferta Direta vs Oferta Quebrada"
                  text="Compara o preço único do combo (Oferta Direta) com a técnica da Oferta Quebrada: cobrar o valor cheio do item âncora mais um adicional pequeno pelo produto principal."
                />
              </div>
              <p className="text-xs text-amber-900/80 dark:text-amber-200/80 tabular-nums">
                CMV Principal: <strong>{formatMoney(boostedMetrics.principalItemsCmv)}</strong> ·
                CMV Âncora: <strong>{formatMoney(boostedMetrics.anchorItemsCmv)}</strong>
                {boostedMetrics.principalItemsPrice > 0 &&
                  boostedMetrics.anchorItemsPrice > 0 && (
                    <>
                      {' '}
                      · Margem Principal{' '}
                      <strong>{formatPercent(boostedMetrics.principalMarginPct)}</strong> →
                      Combinada{' '}
                      <strong>{formatPercent(boostedMetrics.combinedStoreMarginPct)}</strong> (
                      +{boostedMetrics.marginLiftPP.toFixed(1).replace('.', ',')} p.p.)
                    </>
                  )}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 shrink-0 tabular-nums">
              <div className="rounded-xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800/50 px-3.5 py-2.5 text-center">
                <span className="block text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">
                  Oferta Direta
                </span>
                <strong className="text-base font-bold text-slate-900 dark:text-white">
                  {formatMoney(boostedMetrics.directOfferPrice)}
                </strong>
              </div>
              <div className="rounded-xl bg-amber-100/80 dark:bg-amber-900/40 border border-amber-300 dark:border-amber-700/60 px-3.5 py-2.5 text-center">
                <span className="block text-[10px] font-bold uppercase text-amber-900 dark:text-amber-300">
                  Oferta Quebrada
                </span>
                <strong className="text-xs font-bold text-amber-950 dark:text-amber-100 block mt-0.5">
                  Âncora {formatMoney(boostedMetrics.anchorReferencePrice)} +{' '}
                  {formatMoney(boostedMetrics.brokenOfferRemainder)}
                </strong>
              </div>
            </div>
          </div>
        )}

        {/* INDICADORES PRINCIPAIS DO MOTOR OFICIAL */}
        <MainIndicatorsPanel
          sim={activeSimulation}
          targetMarginPct={context.snapshot.profitMargin}
        />

        {/* SIMULADOR OFICIAL DO CANAL */}
        <ChannelSimulatorControls
          channel={activeChannel}
          productId={combo.id}
          snapshot={context.snapshot}
          platformConfig={platformConfig}
          options={activeOptions}
          simulation={activeSimulation}
          theme={theme}
          targetMarginPct={context.snapshot.profitMargin}
          onUpdateOptions={handleUpdateActiveOptions}
          onResetSimulation={handleResetActiveOptions}
          onSavePracticedStorePrice={
            activeChannel === 'loja'
              ? (price) => handleSaveChannelPrice('loja', price)
              : undefined
          }
          onSavePracticedFood99Price={
            activeChannel === 'food99'
              ? (price) => handleSaveChannelPrice('food99', price)
              : undefined
          }
          onSavePracticedKeetaPrice={
            activeChannel === 'keeta'
              ? (price) => handleSaveChannelPrice('keeta', price)
              : undefined
          }
        />

        {/* CONTROLE BIDIRECIONAL INTEGRADO TAMBÉM NOS CANAIS DE MARKETPLACE */}
        {activeChannel !== 'loja' && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6">
            <BidirectionalMarginSlider
              channel={activeChannel}
              productId={combo.id}
              simulation={activeSimulation}
              theme={theme}
              targetMarginPct={context.snapshot.profitMargin}
              hasCustomSimulatedPrice={activeOptions.simulatedProductPrice !== null}
              marginBasis={activeMarketplaceMarginBasis}
              savedChannelPrice={context.practicedPrices[activeChannel]}
              supportsNetTransferBasis={
                activeChannel === 'food99' || activeChannel === 'keeta'
              }
              helpIdPrefix={`combo-${activeChannel}`}
              onMarginBasisChange={handleChangeMarketplaceMarginBasis}
              onChangeSimulatedPrice={(nextPrice) =>
                handleUpdateActiveOptions((prev) => ({
                  ...prev,
                  simulatedProductPrice: nextPrice,
                }))
              }
              onSaveChannelPrice={(price) =>
                handleSaveChannelPrice(activeChannel, price)
              }
            />
          </div>
        )}

        {/* RESULTADO FINANCEIRO CONSOLIDADO */}
        <ChannelResultPanel
          sim={activeSimulation}
          theme={theme}
          targetMarginPct={context.snapshot.profitMargin}
        />

        {/* EXTRATO FINANCEIRO CONCILIADO */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowExtract(!showExtract)}
            className="w-full px-5 py-3.5 bg-slate-50 dark:bg-[#0f111a] flex items-center justify-between text-left cursor-pointer"
          >
            <span className="text-xs font-bold text-slate-900 dark:text-white">
              Extrato financeiro conciliado — Em resumo ({theme.label})
            </span>
            <span className="text-xs font-semibold text-slate-500 flex items-center gap-1">
              <span>{showExtract ? 'Ocultar' : 'Mostrar'}</span>
              {showExtract ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </span>
          </button>
          {showExtract && (
            <div className="p-4 sm:p-5">
              <FinancialSummaryExtract sim={activeSimulation} theme={theme} />
            </div>
          )}
        </div>

        {/* DETALHAMENTO DOS ITENS DO COMBO */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowComposition(!showComposition)}
            className="w-full px-5 py-3.5 bg-slate-50 dark:bg-[#0f111a] flex items-center justify-between text-left cursor-pointer"
          >
            <span className="text-xs font-bold text-slate-900 dark:text-white">
              Detalhamento dos itens e embalagens do combo ({context.cmvBreakdown.itemDetails.length} itens)
            </span>
            <span className="text-xs font-semibold text-slate-500 flex items-center gap-1">
              <span>{showComposition ? 'Ocultar' : 'Mostrar'}</span>
              {showComposition ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </span>
          </button>
          {showComposition && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs tabular-nums">
                <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 uppercase text-[10px]">
                  <tr>
                    <th className="px-4 py-2.5">Produto</th>
                    <th className="px-4 py-2.5 text-center">Qtd</th>
                    <th className="px-4 py-2.5 text-right">Insumos</th>
                    <th className="px-4 py-2.5 text-right">Emb. Identif.</th>
                    <th className="px-4 py-2.5 text-right">Deduzido</th>
                    <th className="px-4 py-2.5 text-right">CMV Aplicado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {context.cmvBreakdown.itemDetails.map((item, idx) => (
                    <tr key={`${item.productId}-${idx}`}>
                      <td className="px-4 py-2.5 font-medium text-slate-800 dark:text-slate-100">
                        {item.productName}
                        {item.isAnchor && (
                          <span className="ml-1.5 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                            (Âncora)
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-center">{item.quantity}x</td>
                      <td className="px-4 py-2.5 text-right">
                        {formatMoney(item.totalIngredientsCmv)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {item.packagingIdentified
                          ? formatMoney(item.totalIdentifiedPackagingCmv)
                          : 'Não ident.'}
                      </td>
                      <td className="px-4 py-2.5 text-right text-emerald-700 dark:text-emerald-400">
                        {item.excludedPackagingCmv > 0
                          ? `− ${formatMoney(item.excludedPackagingCmv)}`
                          : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold">
                        {formatMoney(item.appliedCmv)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export interface ComboSimulatorModalProps extends ComboSimulatorWorkspaceProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ComboSimulatorModal: React.FC<ComboSimulatorModalProps> = ({
  isOpen,
  onClose,
  ...workspaceProps
}) => {
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      window.addEventListener('keydown', handleEsc);
    }
    return () => {
      document.body.style.overflow = 'unset';
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/65 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-6xl h-[92vh] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden bg-slate-50 dark:bg-slate-950"
        onClick={(e) => e.stopPropagation()}
      >
        <ComboSimulatorWorkspace {...workspaceProps} onClose={onClose} />
      </div>
    </div>
  );
};
