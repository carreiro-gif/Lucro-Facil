import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChefHat,
  ChevronDown,
  ChevronUp,
  Info,
  Minus,
  Package,
  Plus,
  ReceiptText,
  RotateCcw,
  Search,
  Settings,
  SlidersHorizontal,
  Store,
  Table2,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import {
  CfiConfig,
  Ingredient,
  IngredientCategory,
  KeetaDistanceBand,
  MenuCategory,
  PlatformConfig,
  Product,
} from '../../types';
import { formatMoney, formatPercent } from '../../constants';
import { IFoodLogo, Food99Logo, KeetaLogo } from '../PlatformLogos';
import {
  buildProductComposition,
  CfiBreakdown,
  computeProductPricingSnapshot,
  getProductFinancialHealth,
  PricingChannelKey,
} from './pricingCalc';
import {
  ChannelSimOptions,
  computeChannelSimulation,
  createDefaultSimOptions,
} from './pricingSimulation';
import { CHANNEL_THEMES, ChannelTheme } from './channelTheme';
import { SyncedNumberInput } from './SyncedNumberInput';
import { ChannelSimulatorControls } from './ChannelSimulatorControls';
import { BidirectionalMarginSlider } from './BidirectionalMarginSlider';
import { MarginBasis } from './bidirectionalMarginCalc';
import { ChannelResultPanel, MainIndicatorsPanel } from './ChannelResultPanel';
import { FinancialSummaryExtract } from './FinancialSummaryExtract';
import { ContextualHelp } from './ContextualHelp';
import {
  getProductCatalogIntegrity,
  ResolvedCatalogProduct,
  resolveCatalogPhoto,
  resolveProductCategory,
  resolveProductCost,
  resolveProductPracticedPrices,
} from '../../services/catalogAdapter';
import { PracticedProfitPanel, SmartCampaignBadge } from '../PracticedProfitPanel';
import {
  buildPracticedChannelProfits,
  resolvePracticedChannelRates,
  resolveSmartCampaignStatus,
} from '../../utils/practicedChannelProfit';

interface ProductPricingViewProps {
  products: Product[];
  menuCategories: MenuCategory[];
  ingredients: Ingredient[];
  ingredientCategories: IngredientCategory[];
  cfi: CfiConfig;
  cfiBreakdown: CfiBreakdown;
  platformConfig: PlatformConfig;
  getProductCMV: (prod: Product) => number;
  resolveCatalogProductItem?: (prod: Product) => ResolvedCatalogProduct;
  getIngredientRealCost: (ing: Ingredient) => number;
  onUpdatePricing: (productId: string, key: string, value: number | boolean) => void;
  onResetChannelPricing: (productId: string, channel: 'ifood' | 'food99' | 'keeta') => void;
  onUpdateFixedPrice: (productId: string, fixedPriceStore: number) => void;
  onOpenGlobalConfig: () => void;
  onSwitchToTable: () => void;
  onSaveGlobalKeetaBands?: (bands: KeetaDistanceBand[]) => void;
}

type HealthFilter = 'all' | 'healthy' | 'attention' | 'incomplete';

const EMPTY_SELECTION_CHANNEL_PHRASE: Record<PricingChannelKey, string> = {
  loja: 'Escolha um produto do cardápio para analisar na venda direta.',
  ifood: 'Escolha um produto do cardápio para analisar no iFood.',
  food99: 'Escolha um produto do cardápio para analisar na 99Food.',
  keeta: 'Escolha um produto do cardápio para analisar na Keeta.',
};

export const ProductPricingView: React.FC<ProductPricingViewProps> = ({
  products,
  menuCategories,
  ingredients,
  ingredientCategories,
  cfi,
  cfiBreakdown,
  platformConfig,
  getProductCMV,
  resolveCatalogProductItem,
  getIngredientRealCost,
  onUpdatePricing,
  onResetChannelPricing,
  onUpdateFixedPrice,
  onOpenGlobalConfig,
  onSwitchToTable,
  onSaveGlobalKeetaBands,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [healthFilter, setHealthFilter] = useState<HealthFilter>('all');
  // Estado inicial obrigatório: nenhum produto selecionado
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [activeChannel, setActiveChannel] = useState<PricingChannelKey>('loja');
  const [simOptionsByKey, setSimOptionsByKey] = useState<Record<string, ChannelSimOptions>>({});
  const [showOfficialParams, setShowOfficialParams] = useState(false);
  const [isExtractOpen, setIsExtractOpen] = useState(false);
  const [isRecipeOpen, setIsRecipeOpen] = useState(false);

  const sortedCategories = useMemo(
    () => [...(menuCategories || [])].sort((a, b) => a.order - b.order),
    [menuCategories]
  );

  const enrichedProducts = useMemo(() => {
    return products.map((product) => {
      const resolved = resolveCatalogProductItem ? resolveCatalogProductItem(product) : null;
      const cmv = resolved
        ? resolved.cost.hasValidCost
          ? resolved.cost.unitCmv
          : 0
        : getProductCMV(product);

      const category = resolved
        ? resolved.category
        : resolveProductCategory(product, sortedCategories);
      const photo = resolved ? resolved.photo : resolveCatalogPhoto(product);
      const practicedPrices = resolved
        ? resolved.practicedPrices
        : resolveProductPracticedPrices(product);
      const integrity = resolved
        ? resolved.integrity
        : getProductCatalogIntegrity({
            product,
            cost: resolveProductCost(product, ingredients, {
              calculator: {
                calculateProductCmv: () => cmv,
                engineLabel: 'ProductPricingView.getProductCMV',
              },
            }),
            category,
            practicedPrices,
            photo,
          });

      const snapshot = computeProductPricingSnapshot(
        product,
        cmv,
        cfiBreakdown.totalCfiCost,
        platformConfig
      );
      const health = getProductFinancialHealth(snapshot);
      const profits = buildPracticedChannelProfits({
        cmv,
        totalCfiCostPct: cfiBreakdown.totalCfiCost,
        storeSuggestedPrice: snapshot.storePrice,
        practicedPrices,
        rates: resolvePracticedChannelRates(product, platformConfig),
        smartCampaign: resolveSmartCampaignStatus(product),
      });
      return {
        product,
        categoryName: category.categoryName,
        photoUrl: photo.photoUrl || '',
        practicedPrices,
        profits,
        integrity,
        snapshot,
        health,
      };
    });
  }, [
    products,
    ingredients,
    getProductCMV,
    resolveCatalogProductItem,
    cfiBreakdown.totalCfiCost,
    platformConfig,
    sortedCategories,
  ]);

  const availableCategories = useMemo(() => {
    const names = sortedCategories.map((c) => c.name);
    const extras = new Set<string>();
    enrichedProducts.forEach((item) => {
      if (!names.includes(item.categoryName)) {
        extras.add(item.categoryName);
      }
    });
    return [
      ...names.filter((n) => enrichedProducts.some((p) => p.categoryName === n)),
      ...Array.from(extras),
    ];
  }, [sortedCategories, enrichedProducts]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedProducts.filter((item) => {
      if (selectedCategory !== 'all' && item.categoryName !== selectedCategory) return false;
      if (healthFilter === 'healthy' && item.health.status !== 'healthy') return false;
      if (
        healthFilter === 'attention' &&
        item.health.status !== 'warning' &&
        item.health.status !== 'danger'
      ) {
        return false;
      }
      if (healthFilter === 'incomplete' && item.health.status !== 'incomplete') return false;
      if (
        q &&
        !item.product.name.toLowerCase().includes(q) &&
        !item.categoryName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [enrichedProducts, searchQuery, selectedCategory, healthFilter]);

  const groupedFilteredItems = useMemo(() => {
    const groups: Array<{ categoryName: string; items: typeof filteredItems }> = [];
    const map = new Map<string, typeof filteredItems>();

    availableCategories.forEach((cat) => map.set(cat, []));
    filteredItems.forEach((item) => {
      const list = map.get(item.categoryName) || [];
      list.push(item);
      map.set(item.categoryName, list);
    });

    map.forEach((items, categoryName) => {
      if (items.length > 0) {
        groups.push({ categoryName, items });
      }
    });
    return groups;
  }, [filteredItems, availableCategories]);

  // Se o produto selecionado for excluído do catálogo, volta para a lista
  useEffect(() => {
    if (selectedProductId === null) return;
    const stillExists = enrichedProducts.some((item) => item.product.id === selectedProductId);
    if (!stillExists) {
      setSelectedProductId(null);
    }
  }, [enrichedProducts, selectedProductId]);

  const selectedEntry = useMemo(() => {
    if (!selectedProductId) return null;
    return enrichedProducts.find((item) => item.product.id === selectedProductId) || null;
  }, [enrichedProducts, selectedProductId]);

  const selectedComposition = useMemo(() => {
    if (!selectedEntry) return null;
    return buildProductComposition(
      selectedEntry.product,
      ingredients,
      ingredientCategories,
      getIngredientRealCost,
      selectedEntry.snapshot.cmv
    );
  }, [selectedEntry, ingredients, ingredientCategories, getIngredientRealCost]);

  const statusCounts = useMemo(() => {
    let healthy = 0;
    let attention = 0;
    let incomplete = 0;
    enrichedProducts.forEach((it) => {
      if (it.health.status === 'healthy') healthy++;
      else if (it.health.status === 'warning' || it.health.status === 'danger') attention++;
      else incomplete++;
    });
    return { total: enrichedProducts.length, healthy, attention, incomplete };
  }, [enrichedProducts]);

  const activeSimKey = selectedEntry ? `${selectedEntry.product.id}:${activeChannel}` : '';

  const activeSimOptions = useMemo<ChannelSimOptions | null>(() => {
    if (!selectedEntry) return null;
    const saved = simOptionsByKey[activeSimKey];
    if (saved) return saved;
    return createDefaultSimOptions(activeChannel, selectedEntry.snapshot, platformConfig);
  }, [selectedEntry, activeChannel, activeSimKey, simOptionsByKey, platformConfig]);

  const updateActiveSimOptions = (updater: (prev: ChannelSimOptions) => ChannelSimOptions) => {
    if (!selectedEntry) return;
    setSimOptionsByKey((prevMap) => {
      const current =
        prevMap[activeSimKey] ||
        createDefaultSimOptions(activeChannel, selectedEntry.snapshot, platformConfig);
      return {
        ...prevMap,
        [activeSimKey]: updater(current),
      };
    });
  };

  const resetActiveSimOptions = () => {
    if (!selectedEntry) return;
    setSimOptionsByKey((prevMap) => {
      const nextMap = { ...prevMap };
      delete nextMap[activeSimKey];
      return nextMap;
    });
  };

  const activeMarketplaceMarginBasis: MarginBasis =
    activeChannel === 'food99' &&
    activeSimOptions?.food99ProfitPctBasis === 'on_net_transfer'
      ? 'net_transfer'
      : activeChannel === 'keeta' &&
        activeSimOptions?.keetaProfitPctBasis === 'on_net_transfer'
      ? 'net_transfer'
      : 'sale_price';

  const handleChangeMarketplaceMarginBasis = (nextBasis: MarginBasis) => {
    if (activeChannel === 'food99') {
      updateActiveSimOptions((prev) => ({
        ...prev,
        food99ProfitPctBasis:
          nextBasis === 'net_transfer' ? 'on_net_transfer' : 'on_price',
      }));
    } else if (activeChannel === 'keeta') {
      updateActiveSimOptions((prev) => ({
        ...prev,
        keetaProfitPctBasis:
          nextBasis === 'net_transfer' ? 'on_net_transfer' : 'on_price',
      }));
    }
  };

  const activeSimulation = useMemo(() => {
    if (!selectedEntry || !activeSimOptions) return null;
    return computeChannelSimulation({
      channel: activeChannel,
      product: selectedEntry.product,
      snapshot: selectedEntry.snapshot,
      cfiConfig: cfi,
      options: activeSimOptions,
      platformConfig,
    });
  }, [selectedEntry, activeChannel, activeSimOptions, cfi, platformConfig]);

  if (products.length === 0) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-3">
        <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mx-auto">
          <UtensilsCrossed size={24} />
        </div>
        <h3 className="text-base font-bold text-slate-900 dark:text-white">
          Nenhum produto cadastrado no cardápio
        </h3>
        <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
          Cadastre seus produtos e fichas técnicas na aba Ficha Técnica para calcular preços de venda na venda direta e nos marketplaces.
        </p>
      </div>
    );
  }

  // =========================================================================
  // MODO 1: TELA INICIAL — CANAIS DE VENDA + SELEÇÃO DE PRODUTOS (SEM ANÁLISE)
  // =========================================================================
  if (!selectedEntry || !activeSimOptions || !activeSimulation) {
    return (
      <div className="space-y-5" data-testid="pricing-initial-screen">
        {/* CANAIS DE VENDA */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Canais de venda
              </h3>
              <ContextualHelp
                testId="pricing-view-help-channels"
                title="Canais de venda"
                text="Escolha o canal desejado (Venda direta, iFood, 99Food ou Keeta) e selecione um produto abaixo para simular preços, taxas, frete e margem real."
              />
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Selecione o canal e escolha um produto para analisar
            </span>
          </div>

          <ChannelSelectorGrid
            activeChannel={activeChannel}
            onSelectChannel={setActiveChannel}
          />

          {/* Estado inicial sem produto selecionado */}
          <div
            data-testid="empty-product-selection-banner"
            className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-950/60 px-5 py-5 text-center space-y-1"
          >
            <p className="text-sm font-bold text-slate-900 dark:text-white">
              Nenhum produto selecionado
            </p>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              {EMPTY_SELECTION_CHANNEL_PHRASE[activeChannel]}
            </p>
          </div>
        </section>

        {/* BUSCA, FILTROS E LISTAGEM POR CATEGORIA */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
            <div className="relative flex-1 max-w-md">
              <Search
                size={16}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar produto ou categoria..."
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl pl-10 pr-9 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-red/30 focus:border-brand-red transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  aria-label="Limpar busca"
                >
                  <X size={15} />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 dark:bg-slate-950 p-1 rounded-xl border border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setHealthFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  healthFilter === 'all'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Todos os grupos ({statusCounts.total})
              </button>
              <button
                type="button"
                onClick={() => setHealthFilter('healthy')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  healthFilter === 'healthy'
                    ? 'bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Saudáveis ({statusCounts.healthy})
              </button>
              <button
                type="button"
                onClick={() => setHealthFilter('attention')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  healthFilter === 'attention'
                    ? 'bg-white dark:bg-slate-800 text-amber-700 dark:text-amber-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Atenção / Crítico ({statusCounts.attention})
              </button>
              {statusCounts.incomplete > 0 && (
                <button
                  type="button"
                  onClick={() => setHealthFilter('incomplete')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    healthFilter === 'incomplete'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Sem ficha ({statusCounts.incomplete})
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                selectedCategory === 'all'
                  ? 'bg-brand-red text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              Todas as categorias
            </button>
            {availableCategories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-brand-red text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {filteredItems.length === 0 ? (
            <div className="py-10 text-center space-y-3 border-t border-slate-100 dark:border-slate-800">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                Nenhum produto encontrado com os filtros atuais.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('all');
                  setHealthFilter('all');
                }}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-800 dark:text-white transition-colors cursor-pointer"
              >
                Limpar filtros
              </button>
            </div>
          ) : (
            <div className="space-y-6 pt-2">
              {groupedFilteredItems.map((group) => (
                <div key={group.categoryName} className="space-y-3">
                  <div className="flex items-center justify-between pb-1.5 border-b border-slate-200 dark:border-slate-800">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {group.categoryName}
                    </h4>
                    <span className="text-xs text-slate-400 tabular-nums">
                      {group.items.length} {group.items.length === 1 ? 'produto' : 'produtos'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                    {group.items.map(({ product, categoryName, photoUrl, snapshot, health, profits }) => {
                      const channelPrice =
                        activeChannel === 'loja'
                          ? snapshot.storePrice
                          : activeChannel === 'ifood'
                          ? snapshot.ifood.price
                          : activeChannel === 'food99'
                          ? snapshot.food99.price
                          : snapshot.keeta.price;

                      return (
                        <button
                          key={product.id}
                          type="button"
                          onClick={() => setSelectedProductId(product.id)}
                          className="w-full text-left p-4 rounded-xl border-2 border-emerald-600/60 dark:border-emerald-500/50 bg-white dark:bg-slate-950/50 shadow-sm hover:bg-emerald-50/60 dark:hover:bg-slate-800/70 hover:border-emerald-600 dark:hover:border-emerald-400 hover:shadow-md transition-all cursor-pointer flex items-start gap-3.5"
                        >
                          <div className="w-12 h-12 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden flex items-center justify-center shrink-0">
                            {photoUrl ? (
                              <img
                                src={photoUrl}
                                alt={product.name}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <UtensilsCrossed
                                size={18}
                                className="text-slate-400 dark:text-slate-500"
                              />
                            )}
                          </div>

                          <div className="min-w-0 flex-1 space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                                  {product.name}
                                </p>
                                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                  {categoryName} · {(product.ingredients || []).length} itens
                                </p>
                              </div>
                              <StatusIndicator
                                status={health.status}
                                label={health.label}
                                compact
                              />
                            </div>

                            <div className="grid grid-cols-3 gap-2 pt-1.5 border-t border-slate-200/70 dark:border-slate-800 text-xs tabular-nums">
                              <div>
                                <span className="block text-[11px] text-slate-400">CMV</span>
                                <span className="font-semibold text-slate-800 dark:text-slate-200">
                                  {formatMoney(snapshot.cmv)}
                                </span>
                              </div>
                              <div>
                                <span className="block text-[11px] text-slate-400">
                                  Praticado {CHANNEL_THEMES[activeChannel].label}
                                </span>
                                <span className="font-bold text-slate-900 dark:text-white">
                                  {profits[activeChannel].practicedPrice !== null
                                    ? formatMoney(profits[activeChannel].practicedPrice!)
                                    : 'Sem preço'}
                                </span>
                                <span className="block text-[10px] text-slate-400">
                                  Sugerido {formatMoney(channelPrice)}
                                </span>
                              </div>
                              <div className="text-right">
                                <span className="block text-[11px] text-slate-400">Lucro praticado</span>
                                <span
                                  className={`font-black ${
                                    profits[activeChannel].profitReais !== null &&
                                    profits[activeChannel].profitReais! < 0
                                      ? 'text-red-600'
                                      : 'text-emerald-600 dark:text-emerald-400'
                                  }`}
                                >
                                  {profits[activeChannel].profitReais !== null
                                    ? formatMoney(profits[activeChannel].profitReais!)
                                    : '—'}
                                </span>
                                <span className="block text-[10px] text-slate-400">
                                  {profits[activeChannel].profitPct !== null
                                    ? formatPercent(profits[activeChannel].profitPct!)
                                    : ''}
                                </span>
                              </div>
                            </div>
                            {activeChannel === 'ifood' && (
                              <SmartCampaignBadge
                                status={profits.ifood.smartCampaign || 'unknown'}
                                campaignValueReais={profits.ifood.campaignReais}
                              />
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    );
  }

  // =========================================================================
  // MODO 2: TELA DE ANÁLISE DO PRODUTO (HIERARQUIA LIMPA EM 6 ETAPAS)
  // =========================================================================
  const { product, categoryName, photoUrl, practicedPrices, profits, integrity, snapshot, health } = selectedEntry;
  const theme = CHANNEL_THEMES[activeChannel];

  const hasChannelOverride = (ch: 'ifood' | 'food99' | 'keeta') => {
    const chCfg = product.pricing?.[ch];
    if (!chCfg) return false;
    return Object.entries(chCfg).some(
      ([key, value]) => key !== 'practicedPrice' && value !== undefined
    );
  };

  return (
    <div className="space-y-5" data-testid="pricing-product-analysis">
      {/* 1. IDENTIFICAÇÃO COMPACTA DO PRODUTO E CANAL */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSelectedProductId(null)}
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
            >
              <ArrowLeft size={14} />
              <span>Voltar à lista de produtos</span>
            </button>

            <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden flex items-center justify-center shrink-0">
              {photoUrl ? (
                <img
                  src={photoUrl}
                  alt={product.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <ChefHat size={20} className="text-slate-400 dark:text-slate-500" />
              )}
            </div>

            <div className="min-w-0">
              <h3 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white truncate">
                {product.name}
              </h3>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                <span>{categoryName}</span>
                <span aria-hidden="true">·</span>
                <span className={`font-semibold ${theme.accentTextClass}`}>
                  Canal: {theme.label}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {activeChannel === 'ifood' && activeSimOptions.promoType === 'ifood_hits' && practicedPrices.ifoodHits.isConfigured && practicedPrices.ifoodHits.practicedPrice !== null ? (
                    <>
                      Praticado iFood Hits:{' '}
                      <strong className="text-slate-800 dark:text-slate-200">
                        {formatMoney(practicedPrices.ifoodHits.practicedPrice)}
                      </strong>
                    </>
                  ) : activeChannel === 'ifood' && practicedPrices.ifood.isConfigured && practicedPrices.ifood.practicedPrice !== null ? (
                    <>
                      Praticado iFood:{' '}
                      <strong className="text-slate-800 dark:text-slate-200">
                        {formatMoney(practicedPrices.ifood.practicedPrice)}
                      </strong>
                    </>
                  ) : activeChannel === 'food99' && practicedPrices.food99.isConfigured && practicedPrices.food99.practicedPrice !== null ? (
                    <>
                      Praticado 99Food:{' '}
                      <strong className="text-slate-800 dark:text-slate-200">
                        {formatMoney(practicedPrices.food99.practicedPrice)}
                      </strong>
                    </>
                  ) : activeChannel === 'keeta' && practicedPrices.keeta.isConfigured && practicedPrices.keeta.practicedPrice !== null ? (
                    <>
                      Praticado Keeta:{' '}
                      <strong className="text-slate-800 dark:text-slate-200">
                        {formatMoney(practicedPrices.keeta.practicedPrice)}
                      </strong>
                    </>
                  ) : (
                    <>
                      Praticado salvo:{' '}
                      <strong className="text-slate-800 dark:text-slate-200">
                        {practicedPrices.loja.isConfigured && practicedPrices.loja.practicedPrice !== null
                          ? formatMoney(practicedPrices.loja.practicedPrice)
                          : 'Não definido'}
                      </strong>
                    </>
                  )}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <StatusIndicator status={health.status} label={health.label} />
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={onSwitchToTable}
                className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <Table2 size={14} />
                <span>Abrir na Tabela</span>
              </button>
              <ContextualHelp
                testId="pricing-view-help-table"
                title="Abrir na Visão em Tabela"
                text="Alterna para a grade comparativa com todos os produtos lado a lado por canal."
              />
            </div>
          </div>
        </div>

        {/* Troca rápida de canal mantendo o produto */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
          <ChannelSelectorGrid
            activeChannel={activeChannel}
            onSelectChannel={setActiveChannel}
            compact
          />
        </div>
      </section>

      <PracticedProfitPanel
        profits={profits}
        onToggleSmartCampaign={(next) => onUpdatePricing(product.id, 'ifood.smartCampaign', next)}
      />

      {/* 2. INDICADORES PRINCIPAIS + CLASSIFICAÇÃO DE LUCRATIVIDADE (ESPLÊNDIDO) */}
      <MainIndicatorsPanel
        sim={activeSimulation}
        targetMarginPct={snapshot.profitMargin}
      />

      {/* 3. SIMULAÇÃO DE VENDA */}
      <div className="space-y-4">
        <ChannelSimulatorControls
          channel={activeChannel}
          productId={product.id}
          snapshot={snapshot}
          platformConfig={platformConfig}
          options={activeSimOptions}
          simulation={activeSimulation}
          theme={theme}
          targetMarginPct={snapshot.profitMargin}
          onUpdateOptions={updateActiveSimOptions}
          onResetSimulation={resetActiveSimOptions}
          onSavePracticedStorePrice={
            activeChannel === 'loja'
              ? (price) => onUpdateFixedPrice(product.id, price)
              : undefined
          }
          onSavePracticedFood99Price={
            activeChannel === 'food99'
              ? (price) => onUpdatePricing(product.id, 'food99.practicedPrice', price)
              : undefined
          }
          onSavePracticedKeetaPrice={
            activeChannel === 'keeta'
              ? (price) => onUpdatePricing(product.id, 'keeta.practicedPrice', price)
              : undefined
          }
          onSaveGlobalKeetaBands={onSaveGlobalKeetaBands}
          onOpenGlobalConfig={onOpenGlobalConfig}
        />

        {/* BARRA DE LUCRO: arrastar mostra preço sugerido, lucro R$ e % em tempo real.
            Só simula; salvar exige clicar em aplicar no próprio controle. */}
        {activeChannel !== 'loja' && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6">
            <BidirectionalMarginSlider
              channel={activeChannel}
              productId={product.id}
              simulation={activeSimulation}
              theme={theme}
              targetMarginPct={snapshot.profitMargin}
              hasCustomSimulatedPrice={activeSimOptions.simulatedProductPrice !== null}
              marginBasis={activeMarketplaceMarginBasis}
              savedChannelPrice={
                product.pricing?.[activeChannel]?.practicedPrice
              }
              supportsNetTransferBasis={
                activeChannel === 'food99' || activeChannel === 'keeta'
              }
              helpIdPrefix={`product-${activeChannel}`}
              onMarginBasisChange={handleChangeMarketplaceMarginBasis}
              onChangeSimulatedPrice={(nextPrice) =>
                updateActiveSimOptions((prev) => ({
                  ...prev,
                  simulatedProductPrice: nextPrice,
                }))
              }
              onSaveChannelPrice={(price) =>
                onUpdatePricing(product.id, `${activeChannel}.practicedPrice`, price)
              }
            />
          </div>
        )}

        {/* Parâmetros oficiais salvos (recolhível, sincronizado com a Tabela) */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="relative bg-slate-50 dark:bg-[#0f111a] hover:bg-slate-100/80 dark:hover:bg-slate-800/60 transition-colors">
            <button
              type="button"
              onClick={() => setShowOfficialParams(!showOfficialParams)}
              className="w-full px-5 pr-12 py-3.5 flex items-center justify-between gap-3 cursor-pointer text-left"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <SlidersHorizontal size={15} className="text-slate-500 dark:text-slate-400 shrink-0" />
                <div className="min-w-0">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-100 block">
                    Parâmetros oficiais salvos ({theme.label})
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block truncate tabular-nums">
                    {activeChannel === 'loja'
                      ? `Meta ${formatPercent(snapshot.profitMargin)} · Praticado ${
                          snapshot.practicedPrice > 0
                            ? formatMoney(snapshot.practicedPrice)
                            : 'não definido'
                        }`
                      : `Comissão ${formatPercent(snapshot[activeChannel].fee)} · Online ${formatPercent(
                          snapshot[activeChannel].onlinePayment
                        )} · Antec ${formatPercent(snapshot[activeChannel].anticipation)}`}
                  </span>
                </div>
              </div>
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1 shrink-0">
                <span>{showOfficialParams ? 'Ocultar' : 'Editar tabela'}</span>
                {showOfficialParams ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              </span>
            </button>
            <div className="absolute right-3 top-1/2 -translate-y-1/2 z-10">
              <ContextualHelp
                testId="pricing-view-help-official-params"
                title="Parâmetros oficiais salvos"
                text="Edite aqui as taxas individuais deste produto sincronizadas em tempo real com a Visão em Tabela."
              />
            </div>
          </div>

          {showOfficialParams && (
            <div className="p-5 border-t border-slate-200 dark:border-slate-800 space-y-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Alterações feitas aqui são gravadas diretamente no produto e sincronizadas com a <strong>Visão em Tabela</strong>.
              </p>

              {activeChannel === 'loja' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Meta de Lucro Oficial (%)
                    </label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdatePricing(
                            product.id,
                            'profitMargin',
                            Math.max(0, Number((snapshot.profitMargin - 1).toFixed(1)))
                          )
                        }
                        className="h-11 w-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center text-slate-700 dark:text-white cursor-pointer shrink-0"
                        aria-label="Diminuir margem oficial em 1%"
                      >
                        <Minus size={16} />
                      </button>
                      <SyncedNumberInput
                        value={snapshot.profitMargin}
                        onChangeValue={(val) => onUpdatePricing(product.id, 'profitMargin', val)}
                        suffix="%"
                        focusRingClass={theme.focusRingClass}
                        className="flex-1"
                        ariaLabel="Margem de Lucro Oficial (%)"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onUpdatePricing(
                            product.id,
                            'profitMargin',
                            Number((snapshot.profitMargin + 1).toFixed(1))
                          )
                        }
                        className="h-11 w-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center text-slate-700 dark:text-white cursor-pointer shrink-0"
                        aria-label="Aumentar margem oficial em 1%"
                      >
                        <Plus size={16} />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Preço Praticado na Loja (R$)
                      </label>
                      <div className="flex items-center gap-2">
                        {snapshot.storePrice > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateFixedPrice(product.id, Number(snapshot.storePrice.toFixed(2)))
                            }
                            className="text-xs font-semibold text-purple-600 dark:text-purple-400 hover:underline cursor-pointer"
                          >
                            Adotar sugerido
                          </button>
                        )}
                        {snapshot.practicedPrice > 0 && (
                          <button
                            type="button"
                            onClick={() => onUpdateFixedPrice(product.id, 0)}
                            className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                          >
                            Limpar
                          </button>
                        )}
                      </div>
                    </div>
                    <SyncedNumberInput
                      value={snapshot.practicedPrice}
                      step="0.10"
                      prefix="R$"
                      placeholder="0,00"
                      focusRingClass={theme.focusRingClass}
                      onChangeValue={(val) => onUpdateFixedPrice(product.id, val)}
                      ariaLabel="Preço Praticado na Loja (R$)"
                    />
                  </div>
                </div>
              ) : (
                <MarketplaceChannelControls
                  channel={activeChannel}
                  product={product}
                  snapshot={snapshot}
                  platformConfig={platformConfig}
                  theme={theme}
                  hasOverride={hasChannelOverride(activeChannel)}
                  onUpdatePricing={onUpdatePricing}
                  onResetChannel={() => onResetChannelPricing(product.id, activeChannel)}
                  onOpenGlobalConfig={onOpenGlobalConfig}
                />
              )}
            </div>
          )}
        </div>
      </div>

      {/* 4. RESULTADO FINANCEIRO */}
      <ChannelResultPanel
        sim={activeSimulation}
        theme={theme}
        targetMarginPct={snapshot.profitMargin}
      />

      {/* 5. EXTRATO DETALHADO RECOLHÍVEL ("Em resumo") */}
      <div
        data-testid="collapsible-extract-section"
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
      >
        <div className="relative bg-slate-50 dark:bg-[#0f111a] hover:bg-slate-100/80 dark:hover:bg-slate-800/60 transition-colors">
          <button
            type="button"
            onClick={() => setIsExtractOpen(!isExtractOpen)}
            aria-expanded={isExtractOpen}
            className="w-full px-5 pr-12 py-4 flex flex-wrap items-center justify-between gap-3 cursor-pointer text-left"
          >
            <div className="flex items-center gap-2.5">
              <span className={`p-1.5 rounded-lg border ${theme.softBadgeClass}`}>
                <ReceiptText size={15} />
              </span>
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  Em resumo — Extrato detalhado
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  Conciliação completa no canal {theme.label} · Lucro líquido{' '}
                  <strong className="text-slate-800 dark:text-slate-200">
                    {formatMoney(activeSimulation.profitReais)}
                  </strong>
                </p>
              </div>
            </div>
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1 shrink-0">
              <span>{isExtractOpen ? 'Recolher' : 'Ver extrato'}</span>
              {isExtractOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </span>
          </button>
          <div className="absolute right-3 top-1/2 -translate-y-1/2 z-10">
            <ContextualHelp
              testId="pricing-view-help-extract-toggle"
              title="Extrato detalhado do canal"
              text="Abre a conciliação linha a linha entre o valor pago pelo cliente, as cobranças da plataforma, logística, repasse à loja, CFI e CMV."
            />
          </div>
        </div>

        {isExtractOpen && (
          <div className="p-4 sm:p-5 border-t border-slate-200 dark:border-slate-800">
            <FinancialSummaryExtract sim={activeSimulation} theme={theme} />
          </div>
        )}
      </div>

      {/* 6. FICHA TÉCNICA RECOLHÍVEL ("Nesse produto tem") */}
      <div
        data-testid="collapsible-recipe-section"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden"
      >
        <div className="relative bg-slate-50 dark:bg-[#0f111a] hover:bg-slate-100/80 dark:hover:bg-slate-800/60 transition-colors">
          <button
            type="button"
            onClick={() => setIsRecipeOpen(!isRecipeOpen)}
            aria-expanded={isRecipeOpen}
            className="w-full px-5 pr-12 py-4 cursor-pointer flex flex-wrap items-center justify-between gap-3 text-left"
          >
            <div className="flex items-center gap-2.5">
              <Package size={17} className="text-brand-red shrink-0" />
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                Nesse produto tem
              </h4>
            </div>
            <div className="flex items-center gap-3 text-xs tabular-nums">
              <span className="text-slate-600 dark:text-slate-300 font-medium">
                {selectedComposition?.items.length || 0}{' '}
                {(selectedComposition?.items.length || 0) === 1 ? 'item' : 'itens'} · Custo total{' '}
                <strong className="text-slate-900 dark:text-white">
                  {formatMoney(snapshot.cmv)}
                </strong>
              </span>
              <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1 font-semibold">
                <span>{isRecipeOpen ? 'Recolher' : 'Ver ficha'}</span>
                {isRecipeOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </span>
            </div>
          </button>
          <div className="absolute right-3 top-1/2 -translate-y-1/2 z-10">
            <ContextualHelp
              testId="pricing-view-help-recipe-toggle"
              title="Ficha técnica do produto"
              text="Lista todos os insumos e embalagens que compõem o CMV utilizado nos cálculos de precificação deste item."
            />
          </div>
        </div>

        {isRecipeOpen && (
          <div className="border-t border-slate-200 dark:border-slate-800">
            {!selectedComposition || selectedComposition.items.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                {integrity.hasValidDirectCost || product.catalogMode === 'simple_resale' ? (
                  <span>
                    Produto de <strong>revenda direta</strong> (sem ficha técnica de insumos) · Custo unitário direto:{' '}
                    <strong className="text-slate-700 dark:text-slate-200">{formatMoney(snapshot.cmv)}</strong>.
                  </span>
                ) : (
                  <>
                    Este produto ainda não possui insumos vinculados na aba{' '}
                    <strong>Ficha Técnica</strong>.
                  </>
                )}
              </div>
            ) : (
              <>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[360px] overflow-y-auto">
                  {selectedComposition.items.map((item, idx) => (
                    <div
                      key={`${item.ingredientId}-${idx}`}
                      className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {item.name}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {item.quantity} {item.unit} × {formatMoney(item.unitRealCost)} ·{' '}
                          {item.categoryName}
                        </p>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <p className="text-sm font-bold text-slate-900 dark:text-white">
                          {formatMoney(item.subtotal)}
                        </p>
                        <p className="text-xs text-slate-400">
                          {formatPercent(item.percentOfCmv)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="px-5 py-3.5 bg-slate-50 dark:bg-[#0f111a] border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs tabular-nums">
                  <div className="flex flex-wrap items-center gap-4 text-slate-600 dark:text-slate-300">
                    <span>
                      Total de insumos:{' '}
                      <strong>{formatMoney(selectedComposition.ingredientsSubtotal)}</strong>
                    </span>
                    <span>
                      Total de embalagens:{' '}
                      <strong>{formatMoney(selectedComposition.packagingSubtotal)}</strong>
                    </span>
                  </div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    CMV total: {formatMoney(selectedComposition.totalCmv)}
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

const ChannelSelectorGrid: React.FC<{
  activeChannel: PricingChannelKey;
  onSelectChannel: (channel: PricingChannelKey) => void;
  compact?: boolean;
}> = ({ activeChannel, onSelectChannel, compact = false }) => {
  const items: Array<{
    key: PricingChannelKey;
    title: string;
    subtitle: string;
    renderIcon: (active: boolean) => React.ReactNode;
  }> = [
    {
      key: 'loja',
      title: 'Venda direta',
      subtitle: 'Balcão e entrega própria',
      renderIcon: (active) => (
        <span
          className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
            active
              ? 'bg-white/20 text-white'
              : 'bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-300'
          }`}
        >
          <Store size={15} />
        </span>
      ),
    },
    {
      key: 'ifood',
      title: 'iFood',
      subtitle: 'Entrega própria ou parceira',
      renderIcon: () => (
        <span className="w-7 h-7 rounded-lg bg-white p-0.5 flex items-center justify-center shrink-0 shadow-sm">
          <IFoodLogo className="w-full h-full" />
        </span>
      ),
    },
    {
      key: 'food99',
      title: '99Food',
      subtitle: 'Logística própria ou 99Food',
      renderIcon: () => (
        <span className="w-7 h-7 rounded-lg bg-white p-0.5 flex items-center justify-center shrink-0 shadow-sm">
          <Food99Logo className="w-full h-full" />
        </span>
      ),
    },
    {
      key: 'keeta',
      title: 'Keeta',
      subtitle: 'Logística própria ou Keeta',
      renderIcon: () => (
        <span className="w-7 h-7 rounded-lg bg-white p-0.5 flex items-center justify-center shrink-0 shadow-sm">
          <KeetaLogo className="w-full h-full" />
        </span>
      ),
    },
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
      {items.map((item) => {
        const active = activeChannel === item.key;
        const theme = CHANNEL_THEMES[item.key];
        const channelHelpText =
          item.key === 'loja'
            ? 'Analisa venda direta no balcão ou entrega própria, considerando apenas CFI da Empresa e custos próprios de entrega.'
            : item.key === 'ifood'
            ? 'Simula precificação tradicional no iFood, Entrega Parceira, Cupom Inteligente (CI) e modo promocional iFood Hits.'
            : item.key === 'food99'
            ? 'Simula a precificação na 99Food com faixas de distância, campanhas 30/40/50% off, sobretaxa, taxa de 5% ao cliente e rateio.'
            : 'Simula a precificação na Keeta com Logística Keeta ou própria, faixas de distância, 4 modos de frete, cupons e extrato reconciliado.';

        return (
          <div key={item.key} className="relative">
            <button
              type="button"
              onClick={() => onSelectChannel(item.key)}
              aria-pressed={active}
              className={`w-full ${
                compact ? 'px-3 py-2.5 pr-8' : 'px-4 py-3.5 pr-9'
              } rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                active
                  ? theme.selectedTabClass
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
              }`}
            >
              {item.renderIcon(active)}
              <div className="min-w-0">
                <div
                  className={`text-xs sm:text-sm font-bold truncate ${
                    active ? theme.activeText : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {item.title}
                </div>
                {!compact && (
                  <div
                    className={`text-[11px] truncate ${
                      active ? theme.activeSubtext : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {item.subtitle}
                  </div>
                )}
              </div>
            </button>
            <div className="absolute top-2 right-2 z-10">
              <ContextualHelp
                testId={`pricing-channel-help-${item.key}${compact ? '-compact' : ''}`}
                title={item.title}
                text={channelHelpText}
                tone={active ? 'onActive' : 'neutral'}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};

const MarketplaceChannelControls: React.FC<{
  channel: 'ifood' | 'food99' | 'keeta';
  product: Product;
  snapshot: ReturnType<typeof computeProductPricingSnapshot>;
  platformConfig: PlatformConfig;
  theme: ChannelTheme;
  hasOverride: boolean;
  onUpdatePricing: (productId: string, key: string, value: number | boolean) => void;
  onResetChannel: () => void;
  onOpenGlobalConfig: () => void;
}> = ({
  channel,
  product,
  snapshot,
  platformConfig,
  theme,
  hasOverride,
  onUpdatePricing,
  onResetChannel,
  onOpenGlobalConfig,
}) => {
  const chData = snapshot[channel];
  const globalCfg = platformConfig[channel];

  const channelLabel =
    channel === 'ifood' ? 'iFood' : channel === 'food99' ? '99Food' : 'Keeta';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 text-xs">
        <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
          <Info size={14} className="text-slate-400 shrink-0" />
          <span>
            {hasOverride
              ? `Este produto possui ajustes individuais no ${channelLabel}.`
              : `Herdando taxas globais padrão do ${channelLabel}.`}
          </span>
        </div>
        <div className="flex items-center gap-3">
          {hasOverride && (
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={onResetChannel}
                className="text-brand-red hover:underline font-semibold flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw size={12} />
                <span>Restaurar global</span>
              </button>
              <ContextualHelp
                testId={`official-params-help-reset-${channel}`}
                title="Restaurar taxas globais"
                text={`Remove os ajustes individuais deste produto no ${channelLabel} e volta a herdar os padrões globais da loja.`}
              />
            </div>
          )}
          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              onClick={onOpenGlobalConfig}
              className="text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Settings size={12} />
              <span>Padrão global</span>
            </button>
            <ContextualHelp
              testId={`official-params-help-global-${channel}`}
              title="Abrir padrão global"
              text="Abre as configurações globais dos marketplaces para editar as taxas padrão válidas para toda a loja."
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div>
          <div className="flex items-center gap-1 mb-1">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Comissão {channelLabel} (%)
            </label>
            <ContextualHelp
              testId={`official-params-help-fee-${channel}`}
              title={`Comissão ${channelLabel}`}
              text={`Comissão base salva neste produto para o canal ${channelLabel} (sincronizada com a Visão em Tabela).`}
            />
          </div>
          <SyncedNumberInput
            value={chData.fee}
            suffix="%"
            focusRingClass={theme.focusRingClass}
            onChangeValue={(val) => onUpdatePricing(product.id, `${channel}.fee`, val)}
          />
          <span className="text-[11px] text-slate-400 mt-1 block tabular-nums">
            Padrão global: {formatPercent(globalCfg.fee)}
          </span>
        </div>

        <div>
          <div className="flex items-center gap-1 mb-1">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Pagamento Online (%)
            </label>
            <ContextualHelp
              testId={`official-params-help-online-${channel}`}
              title={`Pagamento online ${channelLabel}`}
              text="Taxa de processamento online aplicada sobre o pagamento digital dos pedidos."
            />
          </div>
          <SyncedNumberInput
            value={chData.onlinePayment}
            suffix="%"
            focusRingClass={theme.focusRingClass}
            onChangeValue={(val) =>
              onUpdatePricing(product.id, `${channel}.onlinePayment`, val)
            }
          />
          <span className="text-[11px] text-slate-400 mt-1 block tabular-nums">
            Padrão global: {formatPercent(globalCfg.onlinePayment)}
          </span>
        </div>

        <div>
          <div className="flex items-center gap-1 mb-1">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Antecipação (%)
            </label>
            <ContextualHelp
              testId={`official-params-help-anticipation-${channel}`}
              title={`Antecipação ${channelLabel}`}
              text="Percentual adicional de antecipação de recebíveis configurado para este produto."
            />
          </div>
          <SyncedNumberInput
            value={chData.anticipation}
            suffix="%"
            focusRingClass={theme.focusRingClass}
            onChangeValue={(val) =>
              onUpdatePricing(product.id, `${channel}.anticipation`, val)
            }
          />
          <span className="text-[11px] text-slate-400 mt-1 block tabular-nums">
            Padrão global: {formatPercent(globalCfg.anticipation)}
          </span>
        </div>

        <div>
          <div className="flex items-center gap-1 mb-1">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Entrega Repassada (R$)
            </label>
            <ContextualHelp
              testId={`official-params-help-delivery-${channel}`}
              title={`Entrega repassada ${channelLabel}`}
              text="Valor fixo de entrega repassado na composição do preço sugerido na tabela."
            />
          </div>
          <SyncedNumberInput
            value={chData.delivery}
            prefix="R$"
            step="0.10"
            focusRingClass={theme.focusRingClass}
            onChangeValue={(val) =>
              onUpdatePricing(product.id, `${channel}.delivery`, val)
            }
          />
          <span className="text-[11px] text-slate-400 mt-1 block tabular-nums">
            Padrão global: {formatMoney(globalCfg.delivery)}
          </span>
        </div>

        <div>
          <div className="flex items-center gap-1 mb-1">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Cupom da Loja (R$)
            </label>
            <ContextualHelp
              testId={`official-params-help-coupon-${channel}`}
              title={`Cupom da loja (${channelLabel})`}
              text="Valor médio de cupom custeado pelo restaurante embutido no cálculo da tabela."
            />
          </div>
          <SyncedNumberInput
            value={chData.coupon}
            prefix="R$"
            step="0.10"
            focusRingClass={theme.focusRingClass}
            onChangeValue={(val) =>
              onUpdatePricing(product.id, `${channel}.coupon`, val)
            }
          />
          <span className="text-[11px] text-slate-400 mt-1 block">
            Desconto assumido pelo restaurante
          </span>
        </div>

        {channel === 'ifood' && (
          <div>
            <div className="flex items-center gap-1 mb-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Cupom Inteligente / CI (R$)
              </label>
              <ContextualHelp
                testId="official-params-help-ifood-ci"
                title="Cupom Inteligente / CI"
                text="Valor de referência do Cupom Inteligente utilizado para calcular a coluna PV CI do iFood."
              />
            </div>
            <SyncedNumberInput
              value={snapshot.ifood.ciValue}
              prefix="R$"
              step="0.10"
              focusRingClass={theme.focusRingClass}
              onChangeValue={(val) => onUpdatePricing(product.id, 'ifood.ciValue', val)}
            />
            <span className="text-[11px] text-slate-400 mt-1 block tabular-nums">
              Padrão global: {formatMoney(platformConfig.ifood.ciValue)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

const StatusIndicator: React.FC<{
  status: 'healthy' | 'warning' | 'danger' | 'incomplete';
  label: string;
  compact?: boolean;
}> = ({ status, label, compact = false }) => {
  const styles = {
    healthy:
      'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60',
    warning:
      'text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/60',
    danger:
      'text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800/60',
    incomplete:
      'text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700',
  }[status];

  const Icon =
    status === 'healthy' ? CheckCircle2 : status === 'incomplete' ? Info : AlertTriangle;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border font-semibold whitespace-nowrap shrink-0 ${styles} ${
        compact ? 'px-1.5 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
      }`}
    >
      <Icon size={compact ? 11 : 13} />
      <span>{label}</span>
    </span>
  );
};
