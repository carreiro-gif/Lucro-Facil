import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  ChefHat,
  Package,
  Layers,
  Eye,
  Edit2,
  Edit3,
  Copy,
  ChevronDown,
  ChevronUp,
  Store,
  Zap,
  FolderPlus,
  AlertCircle,
  CheckCircle2,
  Clock,
  Tag,
  Trash2,
  Printer,
  Check,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Combo, MenuCategory, Product } from '../types';
import { formatMoney, formatPercent } from '../constants';
import {
  resolveCatalogPhoto,
  resolveProductPracticedPrices,
} from '../services/catalogAdapter';
import { computeRecipeLineSubtotal } from './Products';
import { ExportReportButton } from '../components/ExportReportButton';
import { exportProductsReport } from '../utils/pdfExport';
import { ContextualHelp } from '../components/pricing/ContextualHelp';
import { Food99Logo, IFoodLogo, KeetaLogo } from '../components/PlatformLogos';
import {
  buildCatalogSummary,
  canExpandProductComposition,
  CATALOG_HELP_TEXTS,
  CatalogSortKey,
  CatalogStatusFilterKey,
  CatalogTabKey,
  ChannelDisplaySlot,
  filterAndSortCatalogProducts,
  filterAndSortCombos,
  resolveAvailableCategoryFilterOptions,
  resolveChannelDisplaySlots,
  resolveCompositionModeLabel,
  resolveProductStatusDisplay,
} from '../components/catalog/catalogCentralModel';
import {
  BulkRenameModal,
  CatalogDetailsModal,
  CategoriesManagerModal,
  CategoriesPanelInline,
  ConfirmDeleteModal,
  DetailsModalTarget,
  ProductEditorModal,
} from '../components/catalog/CatalogModals';

const CHANNEL_STYLE_MAP: Record<
  ChannelDisplaySlot['key'],
  { box: string; label: string; value: string }
> = {
  loja: {
    box: 'bg-[#f1f7fa] dark:bg-sky-950/20 border-[#cfe1eb] dark:border-sky-900/40',
    label: 'text-[#1c4b66] dark:text-sky-300',
    value: 'text-[#0f2e38] dark:text-white',
  },
  ifood: {
    box: 'bg-[#fdf2f2] dark:bg-red-950/20 border-[#f5d0d0] dark:border-red-900/40',
    label: 'text-[#9b1c1c] dark:text-red-300',
    value: 'text-[#0f2e38] dark:text-white',
  },
  ifoodHits: {
    box: 'bg-[#fff5f2] dark:bg-orange-950/20 border-[#fed7cc] dark:border-orange-900/40',
    label: 'text-[#b45309] dark:text-orange-300',
    value: 'text-[#0f2e38] dark:text-white',
  },
  food99: {
    box: 'bg-[#fefce8] dark:bg-amber-950/20 border-[#f5e39e] dark:border-amber-900/40',
    label: 'text-[#854d0e] dark:text-amber-300',
    value: 'text-[#0f2e38] dark:text-white',
  },
  keeta: {
    box: 'bg-[#f0fdf4] dark:bg-emerald-950/20 border-[#bbf0c9] dark:border-emerald-900/40',
    label: 'text-[#166534] dark:text-emerald-300',
    value: 'text-[#0f2e38] dark:text-white',
  },
};

const STATUS_TEXT_COLOR: Record<string, string> = {
  emerald: 'text-emerald-700 dark:text-emerald-300',
  amber: 'text-amber-700 dark:text-amber-300',
  rose: 'text-rose-700 dark:text-rose-300',
  orange: 'text-orange-700 dark:text-orange-300',
  slate: 'text-slate-600 dark:text-slate-400',
};

const renderChannelBadge = (key: ChannelDisplaySlot['key']) => {
  switch (key) {
    case 'ifood':
      return <IFoodLogo className="w-5 h-5 shrink-0" />;
    case 'ifoodHits':
      return (
        <span className="inline-flex items-center gap-0.5 shrink-0">
          <IFoodLogo className="w-4 h-4 shrink-0" />
          <Zap size={12} className="text-orange-600 dark:text-orange-400 shrink-0" />
        </span>
      );
    case 'food99':
      return <Food99Logo className="w-5 h-5 shrink-0" />;
    case 'keeta':
      return <KeetaLogo className="w-5 h-5 shrink-0" />;
    default:
      return (
        <span className="w-5 h-5 rounded-md bg-[#dcecf2] dark:bg-sky-900/50 text-[#0f5261] dark:text-sky-300 flex items-center justify-center shrink-0">
          <Store size={12} />
        </span>
      );
  }
};

const CatalogItemPhoto: React.FC<{
  item: Product | Combo;
  kind: 'product' | 'combo';
  isSimple?: boolean;
}> = ({ item, kind, isSimple }) => {
  const [failed, setFailed] = useState(false);
  const photo = resolveCatalogPhoto(item);
  const showImg = photo.hasPhoto && Boolean(photo.photoUrl) && !failed;

  return (
    <div className="w-12 h-12 rounded-xl bg-[#eef6f8] dark:bg-slate-800 border border-[#cfe2e8] dark:border-slate-700 flex items-center justify-center overflow-hidden shrink-0">
      {showImg ? (
        <img
          src={photo.photoUrl!}
          alt={item.name}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : kind === 'combo' ? (
        <Layers size={20} className="text-violet-600 dark:text-violet-300" />
      ) : isSimple ? (
        <Package size={20} className="text-sky-700 dark:text-sky-300" />
      ) : (
        <ChefHat size={20} className="text-[#0f5261] dark:text-teal-300" />
      )}
    </div>
  );
};

const CatalogCentral: React.FC = () => {
  const {
    storeInfo,
    products,
    ingredients,
    menuCategories,
    combos,
    comboCategories,
    addProduct,
    updateProduct,
    deleteProduct,
    reorderProduct,
    addCombo,
    deleteCombo,
    addMenuCategory,
    updateMenuCategory,
    deleteMenuCategory,
    reorderMenuCategory,
    addComboCategory,
    renameComboCategory,
    deleteComboCategory,
    resolveCatalogProductItem,
    getIngredientRealCost,
    getProductCMV,
    getComboCMV,
    defaultProductProfitMargin,
  } = useApp();

  const [activeTab, setActiveTab] = useState<CatalogTabKey>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<CatalogStatusFilterKey>('all');
  const [sortBy, setSortBy] = useState<CatalogSortKey>('default');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);

  // Modals state
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isCategoriesModalOpen, setIsCategoriesModalOpen] = useState(false);
  const [categoriesModalScope, setCategoriesModalScope] = useState<'products' | 'combos'>(
    'products'
  );
  const [isRenameModalOpen, setIsRenameModalOpen] = useState(false);
  const [detailsTarget, setDetailsTarget] = useState<DetailsModalTarget | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: 'product'; product: Product }
    | { kind: 'combo'; combo: Combo }
    | { kind: 'menuCategory'; category: MenuCategory }
    | { kind: 'comboCategory'; name: string }
    | null
  >(null);

  const safeComboCategories = useMemo(
    () => (Array.isArray(comboCategories) ? comboCategories : []),
    [comboCategories]
  );

  // Resolve all products through the official canonical adapter (zero duplicate CMV logic!)
  const resolvedProductEntries = useMemo(
    () =>
      (products || []).map((product) => ({
        product,
        resolved: resolveCatalogProductItem(product),
      })),
    [products, ingredients, menuCategories, resolveCatalogProductItem]
  );

  const summary = useMemo(
    () => buildCatalogSummary(resolvedProductEntries, combos || []),
    [resolvedProductEntries, combos]
  );

  const categoryFilterOptions = useMemo(
    () =>
      resolveAvailableCategoryFilterOptions({
        tab: activeTab,
        menuCategories: menuCategories || [],
        comboCategories: safeComboCategories,
        entries: resolvedProductEntries,
      }),
    [activeTab, menuCategories, safeComboCategories, resolvedProductEntries]
  );

  const filteredProducts = useMemo(
    () =>
      filterAndSortCatalogProducts(resolvedProductEntries, {
        tab: activeTab,
        searchTerm,
        categoryFilter,
        statusFilter,
        sortBy,
      }),
    [resolvedProductEntries, activeTab, searchTerm, categoryFilter, statusFilter, sortBy]
  );

  const filteredCombos = useMemo(
    () =>
      filterAndSortCombos(
        combos || [],
        {
          tab: activeTab,
          searchTerm,
          categoryFilter,
          sortBy,
        },
        (combo) => getComboCMV(combo)
      ),
    [combos, activeTab, searchTerm, categoryFilter, sortBy, getComboCMV]
  );

  const totalVisible = filteredProducts.length + filteredCombos.length;

  const productCountsByCategoryId = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const { resolved } of resolvedProductEntries) {
      const catId = resolved.category.categoryId;
      if (catId) {
        counts[catId] = (counts[catId] || 0) + 1;
      }
    }
    return counts;
  }, [resolvedProductEntries]);

  const comboCountsByCategoryName = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const combo of combos || []) {
      const catName = (combo.category || 'Combos').trim();
      counts[catName] = (counts[catName] || 0) + 1;
    }
    return counts;
  }, [combos]);

  const allVisibleProductsSelected =
    filteredProducts.length > 0 &&
    filteredProducts.every(({ product }) => selectedProductIds.includes(product.id));

  const toggleSelectProduct = (productId: string) => {
    setSelectedProductIds((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId]
    );
  };

  const toggleSelectAllVisibleProducts = () => {
    if (allVisibleProductsSelected) {
      const visibleSet = new Set(filteredProducts.map(({ product }) => product.id));
      setSelectedProductIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      const next = new Set(selectedProductIds);
      filteredProducts.forEach(({ product }) => next.add(product.id));
      setSelectedProductIds(Array.from(next));
    }
  };

  const handlePrintSelected = () => {
    if (selectedProductIds.length === 0 && filteredProducts.length > 0) {
      setSelectedProductIds(filteredProducts.map(({ product }) => product.id));
      setTimeout(() => window.print(), 50);
      return;
    }
    if (selectedProductIds.length === 0) return;
    window.print();
  };

  const handleBulkSaveNames = (updates: Array<{ id: string; name: string }>) => {
    updates.forEach(({ id, name }) => {
      updateProduct(id, { name });
    });
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    if (deleteTarget.kind === 'product') {
      deleteProduct(deleteTarget.product.id);
      setSelectedProductIds((prev) => prev.filter((id) => id !== deleteTarget.product.id));
    } else if (deleteTarget.kind === 'combo') {
      deleteCombo(deleteTarget.combo.id);
    } else if (deleteTarget.kind === 'menuCategory') {
      deleteMenuCategory(deleteTarget.category.id);
    } else if (deleteTarget.kind === 'comboCategory') {
      deleteComboCategory(deleteTarget.name);
    }
    setDeleteTarget(null);
  };

  const handleTabChange = (nextTab: CatalogTabKey) => {
    setActiveTab(nextTab);
    setCategoryFilter('all');
    if (nextTab === 'combos' || nextTab === 'categories') {
      setStatusFilter('all');
    }
  };

  const toggleExpand = (key: string) => {
    setExpandedIds((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleOpenNewProduct = () => {
    setEditingProduct(null);
    setIsProductModalOpen(true);
  };

  const handleOpenEditProduct = (product: Product) => {
    setEditingProduct(product);
    setIsProductModalOpen(true);
  };

  const handleSaveProduct = (payload: {
    isNew: boolean;
    product: Product;
    patch?: Partial<Product>;
  }) => {
    if (payload.isNew) {
      addProduct(payload.product);
    } else if (payload.patch) {
      updateProduct(payload.product.id, payload.patch);
    }
  };

  const handleDuplicateProduct = (product: Product) => {
    const duplicated: Product = {
      ...product,
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
      name: `${product.name} (Cópia)`,
      ingredients: (product.ingredients || []).map((ing) => ({
        ...ing,
        quantity: Number(ing.quantity) || 0,
      })),
      pricing: product.pricing ? JSON.parse(JSON.stringify(product.pricing)) : undefined,
      importMetadata: undefined,
    };
    addProduct(duplicated);
  };

  const handleDuplicateCombo = (combo: Combo) => {
    const duplicated: Combo = {
      ...combo,
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
      name: `${combo.name} (Cópia)`,
      items: (combo.items || []).map((i) => ({ ...i })),
      pricing: combo.pricing ? JSON.parse(JSON.stringify(combo.pricing)) : undefined,
      importMetadata: undefined,
    };
    addCombo(duplicated);
  };

  const handleEditComboInPricing = (comboOrId?: Combo | string) => {
    const rawId = typeof comboOrId === 'string' ? comboOrId : comboOrId?.id;
    const comboId = typeof rawId === 'string' && rawId.trim() ? rawId.trim() : undefined;
    window.dispatchEvent(
      new CustomEvent('change-tab', {
        detail: {
          tab: 'pricing',
          subTab: 'combos',
          ...(comboId ? { comboId } : {}),
        },
      })
    );
  };

  const handleOpenCategories = (scope: 'products' | 'combos') => {
    setCategoriesModalScope(scope);
    setIsCategoriesModalOpen(true);
  };

  const handleClearFilters = () => {
    setSearchTerm('');
    setCategoryFilter('all');
    setStatusFilter('all');
    setSortBy('default');
  };

  const hasActiveFilters =
    searchTerm.trim() !== '' ||
    categoryFilter !== 'all' ||
    statusFilter !== 'all' ||
    sortBy !== 'default';

  const tabItems: Array<{
    key: CatalogTabKey;
    label: string;
    count: number;
    helpKey: 'tabAll' | 'tabSimple' | 'tabWithFicha' | 'tabCombos' | 'tabCategories';
  }> = [
    { key: 'all', label: 'Todos', count: summary.totalItems, helpKey: 'tabAll' },
    {
      key: 'simple',
      label: 'Sem ficha',
      count: summary.simpleResaleCount,
      helpKey: 'tabSimple',
    },
    {
      key: 'with_ficha',
      label: 'Com ficha',
      count: summary.withFichaCount,
      helpKey: 'tabWithFicha',
    },
    { key: 'combos', label: 'Combos', count: summary.combosCount, helpKey: 'tabCombos' },
    {
      key: 'categories',
      label: 'Categorias',
      count: (menuCategories || []).length + safeComboCategories.length,
      helpKey: 'tabCategories',
    },
  ];

  const renderChannelGrid = (
    item: Product | Combo,
    unitCmv: number | null,
    cmvIsValid: boolean,
    itemKey: string
  ) => {
    const practicedPrices = resolveProductPracticedPrices(item);
    const slots = resolveChannelDisplaySlots(practicedPrices);
    const storePrice = practicedPrices.loja.practicedPrice;
    const cmvPct =
      cmvIsValid && unitCmv !== null && storePrice !== null && storePrice > 0
        ? (unitCmv / storePrice) * 100
        : null;

    return (
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {/* Bloco CMV oficial */}
        <div className="rounded-xl bg-[#f0f7fa] dark:bg-slate-800/80 border border-[#d6e7ee] dark:border-slate-700 p-3 flex flex-col justify-between gap-1.5 min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#0f5261] dark:text-teal-300">
              <span className="px-1.5 py-0.5 rounded-md bg-[#0f5261] text-white text-[10px] font-bold leading-none">
                CMV
              </span>
            </span>
            <ContextualHelp
              title={CATALOG_HELP_TEXTS.cmvBox.title}
              text={CATALOG_HELP_TEXTS.cmvBox.text}
              size="sm"
              testId={`help-cmv-${itemKey}`}
            />
          </div>
          <div className="min-w-0">
            <span className="text-sm font-bold text-[#0f2e38] dark:text-white tabular-nums block truncate">
              {cmvIsValid && unitCmv !== null ? formatMoney(unitCmv) : 'Pendente'}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums block truncate">
              {cmvPct !== null
                ? `${formatPercent(cmvPct)} sobre loja`
                : cmvIsValid
                ? 'Sem preço loja'
                : 'Revise o custo'}
            </span>
          </div>
        </div>

        {/* 5 Canais praticados */}
        {slots.map((slot) => {
          const style = CHANNEL_STYLE_MAP[slot.key];
          const help = CATALOG_HELP_TEXTS[slot.helpKey];
          return (
            <div
              key={slot.key}
              className={`rounded-xl border p-3 flex flex-col justify-between gap-1.5 min-w-0 ${style.box}`}
            >
              <div className="flex items-center justify-between gap-1">
                <div className={`flex items-center gap-1.5 min-w-0 ${style.label}`}>
                  {renderChannelBadge(slot.key)}
                  <span className="text-[11px] font-semibold truncate">
                    {slot.label}
                  </span>
                </div>
                <ContextualHelp
                  title={help.title}
                  text={help.text}
                  size="sm"
                  testId={`help-ch-${slot.key}-${itemKey}`}
                />
              </div>
              <div className="min-w-0">
                <span
                  className={`text-sm font-bold tabular-nums block truncate ${
                    slot.isConfigured
                      ? style.value
                      : 'text-slate-400 dark:text-slate-500 font-medium text-xs'
                  }`}
                >
                  {slot.isConfigured && slot.practicedPrice !== null
                    ? formatMoney(slot.practicedPrice)
                    : slot.key === 'ifoodHits'
                    ? 'Sem preço Hits'
                    : 'Sem preço'}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums block truncate">
                  {slot.isConfigured
                    ? 'Praticado'
                    : slot.referencePrice !== null && slot.referencePrice !== undefined
                    ? `Ref. iFood: ${formatMoney(slot.referencePrice)}`
                    : 'Não definido'}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <>
    <div
      data-testid="catalog-central-page"
      className="w-full space-y-5 bg-[#e8f3f6]/75 dark:bg-slate-950/60 border border-[#cfe2e8] dark:border-slate-800/80 rounded-2xl p-4 sm:p-6 print:hidden"
    >
      {/* Cabeçalho principal + CTAs icônicos da referência visual */}
      <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0f2e38] dark:text-white">
              Cardápio
            </h1>
            <span className="text-xs font-medium text-[#0f5261] dark:text-teal-300 tabular-nums">
              · {summary.totalItems} {summary.totalItems === 1 ? 'item' : 'itens'}
            </span>
            <ContextualHelp
              title={CATALOG_HELP_TEXTS.pageOverview.title}
              text={CATALOG_HELP_TEXTS.pageOverview.text}
              size="md"
              testId="help-catalog-overview"
            />
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
            Ambiente unificado de produtos, fichas técnicas, combos e categorias — com CMV oficial e preços praticados por canal.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="inline-flex items-center rounded-xl bg-gradient-to-r from-[#7c3aed] to-[#9333ea] hover:from-[#6d28d9] hover:to-[#7e22ce] text-white shadow-sm transition-all pr-1.5">
            <button
              type="button"
              onClick={handleOpenNewProduct}
              data-testid="btn-catalog-new-product"
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 rounded-xl"
            >
              <Plus size={17} />
              <span>Novo produto</span>
            </button>
            <ContextualHelp
              title={CATALOG_HELP_TEXTS.btnNewProduct.title}
              text={CATALOG_HELP_TEXTS.btnNewProduct.text}
              tone="onActive"
              size="sm"
              testId="help-btn-new-product"
            />
          </div>

          <div className="inline-flex items-center rounded-xl bg-gradient-to-r from-[#a855f7] to-[#c026d3] hover:from-[#9333ea] hover:to-[#a21caf] text-white shadow-sm transition-all pr-1.5">
            <button
              type="button"
              onClick={() =>
                handleOpenCategories(activeTab === 'combos' ? 'combos' : 'products')
              }
              data-testid="btn-catalog-new-category"
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 rounded-xl"
            >
              <FolderPlus size={17} />
              <span>Nova categoria</span>
            </button>
            <ContextualHelp
              title={CATALOG_HELP_TEXTS.btnNewCategory.title}
              text={CATALOG_HELP_TEXTS.btnNewCategory.text}
              tone="onActive"
              size="sm"
              testId="help-btn-new-category"
            />
          </div>
        </div>
      </header>

      {/* Indicadores reais (clicáveis para filtrar a aba correspondente) */}
      <section
        aria-label="Indicadores do cardápio"
        className="grid grid-cols-2 lg:grid-cols-4 bg-white dark:bg-slate-900 border border-[#cfe2e8] dark:border-slate-800 rounded-2xl divide-y lg:divide-y-0 lg:divide-x divide-[#e2edf0] dark:divide-slate-800 overflow-hidden"
      >
        {[
          {
            label: 'Total de produtos',
            value: summary.totalProducts,
            sub:
              summary.pendingReviewCount > 0
                ? `${summary.pendingReviewCount} pendente(s) revisão`
                : 'Cadastro oficial',
            targetTab: 'all' as CatalogTabKey,
            help: CATALOG_HELP_TEXTS.indicatorTotalProducts,
            testId: 'indicator-total-products',
          },
          {
            label: 'Sem ficha',
            value: summary.simpleResaleCount,
            sub: 'Revenda direta',
            targetTab: 'simple' as CatalogTabKey,
            help: CATALOG_HELP_TEXTS.indicatorSimpleResale,
            testId: 'indicator-simple',
          },
          {
            label: 'Com ficha',
            value: summary.withFichaCount,
            sub:
              summary.pendingCostCount > 0
                ? `${summary.pendingCostCount} com custo pendente`
                : 'Receita vinculada',
            targetTab: 'with_ficha' as CatalogTabKey,
            help: CATALOG_HELP_TEXTS.indicatorWithFicha,
            testId: 'indicator-with-ficha',
          },
          {
            label: 'Combos',
            value: summary.combosCount,
            sub: `${safeComboCategories.length} ${
              safeComboCategories.length === 1 ? 'categoria própria' : 'categorias próprias'
            }`,
            targetTab: 'combos' as CatalogTabKey,
            help: CATALOG_HELP_TEXTS.indicatorCombos,
            testId: 'indicator-combos',
          },
        ].map((metric, idx) => (
          <div
            key={metric.label}
            className={`p-4 flex items-start justify-between gap-2 hover:bg-[#f7fbfc] dark:hover:bg-slate-800/50 transition-colors cursor-pointer ${
              idx % 2 === 1 ? 'border-l border-[#e2edf0] dark:border-slate-800 lg:border-l-0' : ''
            }`}
            onClick={() => handleTabChange(metric.targetTab)}
            role="button"
            tabIndex={0}
            data-testid={metric.testId}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleTabChange(metric.targetTab);
              }
            }}
          >
            <div className="min-w-0 space-y-0.5">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block truncate">
                {metric.label}
              </span>
              <span className="text-2xl font-bold text-[#0f2e38] dark:text-white tabular-nums block leading-tight">
                {metric.value}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 block truncate">
                {metric.sub}
              </span>
            </div>
            <ContextualHelp
              title={metric.help.title}
              text={metric.help.text}
              size="sm"
              testId={`help-${metric.testId}`}
            />
          </div>
        ))}
      </section>

      {/* Painel de abas segmentadas e filtros */}
      <section
        aria-label="Abas e filtros"
        className="bg-white dark:bg-slate-900 border border-[#cfe2e8] dark:border-slate-800 rounded-2xl p-4 space-y-3.5"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Abas segmentadas */}
          <div
            role="tablist"
            aria-label="Filtrar por tipo de item"
            className="flex flex-wrap items-center gap-1.5 p-1 bg-[#eef5f7] dark:bg-slate-800 rounded-xl"
          >
            {tabItems.map((tab) => {
              const active = activeTab === tab.key;
              const help = CATALOG_HELP_TEXTS[tab.helpKey];
              return (
                <div
                  key={tab.key}
                  className={`inline-flex items-center rounded-lg transition-colors pr-1 ${
                    active
                      ? 'bg-[#0f5261] text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-700/60'
                  }`}
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={active}
                    data-testid={`tab-catalog-${tab.key}`}
                    onClick={() => handleTabChange(tab.key)}
                    className="px-3 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`tabular-nums text-[11px] ${
                        active ? 'text-teal-100' : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                  <ContextualHelp
                    title={help.title}
                    text={help.text}
                    tone={active ? 'onActive' : 'neutral'}
                    size="sm"
                    testId={`help-tab-${tab.key}`}
                  />
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeTab !== 'categories' && activeTab !== 'combos' && (
              <>
                <div className="inline-flex items-center rounded-xl border border-[#cfe2e8] dark:border-slate-700 bg-[#f7fbfc] dark:bg-slate-800 pr-1">
                  <button
                    type="button"
                    onClick={toggleSelectAllVisibleProducts}
                    data-testid="btn-catalog-select-all"
                    className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-semibold text-[#0f2e38] dark:text-slate-200 cursor-pointer whitespace-nowrap"
                  >
                    <Check
                      size={14}
                      className={
                        allVisibleProductsSelected ? 'text-[#0f5261] dark:text-teal-300' : 'text-slate-400'
                      }
                    />
                    <span>{allVisibleProductsSelected ? 'Desmarcar' : 'Selecionar'}</span>
                  </button>
                  <ContextualHelp
                    title={CATALOG_HELP_TEXTS.btnSelectAllProducts.title}
                    text={CATALOG_HELP_TEXTS.btnSelectAllProducts.text}
                    size="sm"
                  />
                </div>

                {selectedProductIds.length > 0 && (
                  <div className="inline-flex items-center rounded-xl bg-[#0f5261] text-white pr-1">
                    <button
                      type="button"
                      onClick={handlePrintSelected}
                      data-testid="btn-catalog-print-fichas"
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <Printer size={14} />
                      <span>Imprimir ({selectedProductIds.length})</span>
                    </button>
                    <ContextualHelp
                      title={CATALOG_HELP_TEXTS.btnPrintFichas.title}
                      text={CATALOG_HELP_TEXTS.btnPrintFichas.text}
                      tone="onActive"
                      size="sm"
                    />
                  </div>
                )}

                <div className="inline-flex items-center gap-1">
                  <ExportReportButton
                    title="Exportar PDF"
                    onPrint={handlePrintSelected}
                    onExportPDF={() => {
                      exportProductsReport({
                        storeName: storeInfo?.name || 'Minha Loja',
                        products: filteredProducts.map(({ product }) => product),
                        menuCategories: menuCategories || [],
                        ingredients: ingredients || [],
                        getProductCMV,
                        getIngredientRealCost,
                      });
                    }}
                  />
                  <ContextualHelp
                    title={CATALOG_HELP_TEXTS.btnExportPdf.title}
                    text={CATALOG_HELP_TEXTS.btnExportPdf.text}
                    size="sm"
                  />
                </div>

                <div className="inline-flex items-center rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 transition-colors pr-1">
                  <button
                    type="button"
                    onClick={() => setIsRenameModalOpen(true)}
                    data-testid="btn-catalog-rename-products"
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    <Edit3 size={14} />
                    <span>Renomear Produtos</span>
                  </button>
                  <ContextualHelp
                    title={CATALOG_HELP_TEXTS.btnRenameProducts.title}
                    text={CATALOG_HELP_TEXTS.btnRenameProducts.text}
                    size="sm"
                  />
                </div>
              </>
            )}

            {activeTab === 'combos' && (
              <div className="inline-flex items-center rounded-xl bg-[#0f5261] hover:bg-[#0b3e4a] text-white pr-1">
                <button
                  type="button"
                  onClick={() => handleEditComboInPricing()}
                  data-testid="btn-catalog-new-combo"
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Plus size={14} />
                  <span>Novo combo</span>
                </button>
                <ContextualHelp
                  title={CATALOG_HELP_TEXTS.btnNewCombo.title}
                  text={CATALOG_HELP_TEXTS.btnNewCombo.text}
                  tone="onActive"
                  size="sm"
                />
              </div>
            )}

            {activeTab !== 'categories' && hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="text-xs font-semibold text-[#0f5261] dark:text-teal-300 hover:underline self-start md:self-auto cursor-pointer whitespace-nowrap"
              >
                Limpar filtros
              </button>
            )}
          </div>
        </div>

        {/* Barra de busca, categoria, situação e ordenação */}
        {activeTab !== 'categories' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {/* Busca */}
          <div className="flex items-center gap-1.5 bg-[#f7fbfc] dark:bg-slate-800 border border-[#cfe2e8] dark:border-slate-700 rounded-xl px-3 py-2 focus-within:border-[#0f5261] focus-within:ring-2 focus-within:ring-[#0f5261]/20">
            <Search size={15} className="text-slate-400 shrink-0" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={
                activeTab === 'combos'
                  ? 'Buscar combo...'
                  : 'Buscar produto ou combo...'
              }
              data-testid="catalog-search-input"
              className="flex-1 bg-transparent text-sm text-[#0f2e38] dark:text-white placeholder:text-slate-400 outline-none min-w-0"
            />
            <ContextualHelp
              title={CATALOG_HELP_TEXTS.searchInput.title}
              text={CATALOG_HELP_TEXTS.searchInput.text}
              size="sm"
              testId="help-search-input"
            />
          </div>

          {/* Categoria */}
          <div className="flex items-center gap-1.5 bg-[#f7fbfc] dark:bg-slate-800 border border-[#cfe2e8] dark:border-slate-700 rounded-xl px-3 py-2">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filtrar por categoria"
              data-testid="catalog-category-filter"
              className="flex-1 bg-transparent text-sm text-[#0f2e38] dark:text-white outline-none cursor-pointer min-w-0"
            >
              <option value="all" className="bg-white dark:bg-slate-900">
                {activeTab === 'combos'
                  ? 'Todas as categorias de combos'
                  : 'Todas as categorias'}
              </option>
              {categoryFilterOptions.map((opt) => (
                <option
                  key={opt.value}
                  value={opt.value}
                  className="bg-white dark:bg-slate-900"
                >
                  {opt.label}
                </option>
              ))}
            </select>
            <ContextualHelp
              title={CATALOG_HELP_TEXTS.filterCategory.title}
              text={CATALOG_HELP_TEXTS.filterCategory.text}
              size="sm"
              testId="help-filter-category"
            />
          </div>

          {/* Situação cadastral */}
          <div
            className={`flex items-center gap-1.5 bg-[#f7fbfc] dark:bg-slate-800 border border-[#cfe2e8] dark:border-slate-700 rounded-xl px-3 py-2 ${
              activeTab === 'combos' ? 'opacity-50' : ''
            }`}
          >
            <select
              value={statusFilter}
              disabled={activeTab === 'combos'}
              onChange={(e) =>
                setStatusFilter(e.target.value as CatalogStatusFilterKey)
              }
              aria-label="Filtrar por situação cadastral"
              data-testid="catalog-status-filter"
              className="flex-1 bg-transparent text-sm text-[#0f2e38] dark:text-white outline-none cursor-pointer disabled:cursor-not-allowed min-w-0"
            >
              <option value="all" className="bg-white dark:bg-slate-900">
                Todas as situações
              </option>
              <option value="complete" className="bg-white dark:bg-slate-900">
                Completo
              </option>
              <option value="partial" className="bg-white dark:bg-slate-900">
                Cadastro parcial
              </option>
              <option value="pending_cost" className="bg-white dark:bg-slate-900">
                Custo pendente
              </option>
              <option value="pending_review" className="bg-white dark:bg-slate-900">
                Aguardando revisão
              </option>
            </select>
            <ContextualHelp
              title={CATALOG_HELP_TEXTS.filterStatus.title}
              text={CATALOG_HELP_TEXTS.filterStatus.text}
              size="sm"
              testId="help-filter-status"
            />
          </div>

          {/* Ordenação */}
          <div className="flex items-center gap-1.5 bg-[#f7fbfc] dark:bg-slate-800 border border-[#cfe2e8] dark:border-slate-700 rounded-xl px-3 py-2">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as CatalogSortKey)}
              aria-label="Ordenar lista"
              data-testid="catalog-sort-select"
              className="flex-1 bg-transparent text-sm text-[#0f2e38] dark:text-white outline-none cursor-pointer min-w-0"
            >
              <option value="default" className="bg-white dark:bg-slate-900">
                Ordem do cardápio
              </option>
              <option value="name_asc" className="bg-white dark:bg-slate-900">
                Nome (A → Z)
              </option>
              <option value="name_desc" className="bg-white dark:bg-slate-900">
                Nome (Z → A)
              </option>
              <option value="cmv_desc" className="bg-white dark:bg-slate-900">
                Maior CMV
              </option>
              <option value="cmv_asc" className="bg-white dark:bg-slate-900">
                Menor CMV
              </option>
            </select>
            <ContextualHelp
              title={CATALOG_HELP_TEXTS.sortSelect.title}
              text={CATALOG_HELP_TEXTS.sortSelect.text}
              size="sm"
              testId="help-sort-select"
            />
          </div>
        </div>
        )}
      </section>

      {/* Aba dedicada: Gerenciamento separado de Categorias */}
      {activeTab === 'categories' ? (
        <CategoriesPanelInline
          menuCategories={menuCategories || []}
          comboCategories={safeComboCategories}
          productCountsByCategoryId={productCountsByCategoryId}
          comboCountsByCategoryName={comboCountsByCategoryName}
          onAddMenuCategory={addMenuCategory}
          onUpdateMenuCategory={updateMenuCategory}
          onRequestDeleteMenuCategory={(category) =>
            setDeleteTarget({ kind: 'menuCategory', category })
          }
          onReorderMenuCategory={reorderMenuCategory}
          onAddComboCategory={addComboCategory}
          onRenameComboCategory={renameComboCategory}
          onRequestDeleteComboCategory={(name) =>
            setDeleteTarget({ kind: 'comboCategory', name })
          }
        />
      ) : (
      <>
      {/* Resumo de resultados */}
      <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 px-1">
        <span className="tabular-nums">
          Exibindo <strong className="text-[#0f2e38] dark:text-white">{totalVisible}</strong>{' '}
          {totalVisible === 1 ? 'item' : 'itens'}
        </span>
        {activeTab === 'combos' && (
          <button
            type="button"
            onClick={() => handleTabChange('categories')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0f5261] dark:text-teal-300 hover:underline cursor-pointer"
          >
            <Tag size={13} />
            <span>Categorias de combos</span>
          </button>
        )}
      </div>

      {/* Estado vazio */}
      {totalVisible === 0 && (
        <div
          data-testid="catalog-empty-state"
          className="bg-white dark:bg-slate-900 border border-[#cfe2e8] dark:border-slate-800 rounded-2xl p-10 text-center space-y-4"
        >
          <div className="w-12 h-12 mx-auto rounded-xl bg-[#eef6f8] dark:bg-slate-800 text-[#0f5261] dark:text-teal-300 flex items-center justify-center">
            {activeTab === 'combos' ? <Layers size={24} /> : <ChefHat size={24} />}
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="text-base font-bold text-[#0f2e38] dark:text-white">
              {hasActiveFilters
                ? 'Nenhum item corresponde aos filtros atuais'
                : activeTab === 'combos'
                ? 'Nenhum combo cadastrado nesta loja'
                : 'Seu Cardápio ainda está vazio'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {hasActiveFilters
                ? 'Limpe ou ajuste a busca, categoria ou situação para visualizar outros itens.'
                : activeTab === 'combos'
                ? 'Monte combos na tela de Precificação para acompanhar o CMV e preços por canal aqui.'
                : 'Cadastre seu primeiro produto com ficha técnica ou de revenda para começar a organizar preços por canal.'}
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2.5">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="px-4 py-2 rounded-xl border border-[#cfe2e8] dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-[#0f2e38] dark:text-white cursor-pointer"
              >
                Limpar filtros
              </button>
            )}
            {activeTab === 'combos' ? (
              <button
                type="button"
                onClick={() => handleEditComboInPricing()}
                className="px-4 py-2 rounded-xl bg-[#0f5261] text-white text-xs font-semibold cursor-pointer"
              >
                Ir para Precificação • Combos
              </button>
            ) : (
              <button
                type="button"
                onClick={handleOpenNewProduct}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#7c3aed] to-[#9333ea] text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
              >
                <Plus size={14} />
                <span>Cadastrar primeiro produto</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Lista de Produtos */}
      {filteredProducts.length > 0 && (
        <section aria-label="Produtos do cardápio" className="space-y-3">
          {filteredProducts.map(({ product, resolved }) => {
            const isExpandable = canExpandProductComposition(product, resolved);
            const isExpanded = Boolean(expandedIds[`prod_${product.id}`]);
            const modeMeta = resolveCompositionModeLabel(resolved.compositionMode);
            const statusMeta = resolveProductStatusDisplay(resolved);
            const modeHelp = CATALOG_HELP_TEXTS[modeMeta.helpKey];
            const statusHelp = CATALOG_HELP_TEXTS[statusMeta.helpKey];

            return (
              <article
                key={product.id}
                data-testid={`catalog-product-card-${product.id}`}
                className="bg-white dark:bg-slate-900 border border-[#cfe2e8] dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 transition-shadow hover:shadow-sm"
              >
                {/* Topo do card: checkbox + foto + identidade + ações */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="flex flex-col items-center gap-1 pt-2 shrink-0">
                      <input
                        type="checkbox"
                        checked={selectedProductIds.includes(product.id)}
                        onChange={() => toggleSelectProduct(product.id)}
                        aria-label={`Selecionar ${product.name} para impressão`}
                        className="w-4 h-4 rounded border-slate-300 text-[#0f5261] focus:ring-[#0f5261] cursor-pointer"
                      />
                    </div>
                    <CatalogItemPhoto
                      item={product}
                      kind="product"
                      isSimple={resolved.compositionMode === 'simple_resale'}
                    />
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base font-bold text-[#0f2e38] dark:text-white leading-snug">
                          {product.name}
                        </h3>
                        {product.isActive === false && (
                          <span className="text-[11px] font-medium text-slate-400">
                            · Inativo
                          </span>
                        )}
                      </div>

                      {/* Metadados em texto limpo com separadores e ajuda contextual */}
                      <div className="flex items-center gap-2 flex-wrap text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          {resolved.category.categoryName}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <span>{modeMeta.label}</span>
                          <ContextualHelp
                            title={modeHelp.title}
                            text={modeHelp.text}
                            size="sm"
                          />
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`inline-flex items-center gap-1 font-medium ${STATUS_TEXT_COLOR[statusMeta.tone]}`}
                        >
                          {statusMeta.tone === 'emerald' ? (
                            <CheckCircle2 size={12} aria-hidden="true" />
                          ) : statusMeta.tone === 'orange' ? (
                            <Clock size={12} aria-hidden="true" />
                          ) : (
                            <AlertCircle size={12} aria-hidden="true" />
                          )}
                          <span>{statusMeta.label}</span>
                          <ContextualHelp
                            title={statusHelp.title}
                            text={statusHelp.text}
                            size="sm"
                          />
                        </span>
                        {resolved.yield.hasExplicitYield && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">
                              Rende {resolved.yield.yieldQuantity}
                              {resolved.yield.yieldUnit
                                ? ` ${resolved.yield.yieldUnit}`
                                : ''}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Ações reais do card */}
                  <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                    {isExpandable && (
                      <div className="inline-flex items-center rounded-lg border border-[#cfe2e8] dark:border-slate-700 bg-[#f7fbfc] dark:bg-slate-800 pr-1">
                        <button
                          type="button"
                          onClick={() => toggleExpand(`prod_${product.id}`)}
                          data-testid={`btn-expand-prod-${product.id}`}
                          aria-expanded={isExpanded}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#0f5261] dark:text-teal-300 cursor-pointer whitespace-nowrap"
                        >
                          {isExpanded ? (
                            <ChevronUp size={14} />
                          ) : (
                            <ChevronDown size={14} />
                          )}
                          <span>
                            {isExpanded ? 'Ocultar ficha' : 'Ver ficha'}
                          </span>
                        </button>
                        <ContextualHelp
                          title={CATALOG_HELP_TEXTS.actionExpandComposition.title}
                          text={CATALOG_HELP_TEXTS.actionExpandComposition.text}
                          size="sm"
                        />
                      </div>
                    )}

                    <div className="inline-flex items-center rounded-lg border border-[#d6e4e8] dark:border-slate-700 bg-white dark:bg-slate-800 pr-0.5">
                      <button
                        type="button"
                        onClick={() =>
                          setDetailsTarget({ kind: 'product', product, resolved })
                        }
                        title="Visualizar detalhes"
                        aria-label={`Detalhes de ${product.name}`}
                        className="p-2 text-slate-600 dark:text-slate-300 hover:text-[#0f5261] dark:hover:text-teal-300 cursor-pointer"
                      >
                        <Eye size={15} />
                      </button>
                      <ContextualHelp
                        title={CATALOG_HELP_TEXTS.actionViewDetails.title}
                        text={CATALOG_HELP_TEXTS.actionViewDetails.text}
                        size="sm"
                      />
                    </div>

                    <div className="inline-flex items-center rounded-lg border border-[#d6e4e8] dark:border-slate-700 bg-white dark:bg-slate-800 pr-0.5">
                      <button
                        type="button"
                        onClick={() => handleDuplicateProduct(product)}
                        title="Duplicar produto"
                        aria-label={`Duplicar ${product.name}`}
                        className="p-2 text-slate-600 dark:text-slate-300 hover:text-[#0f5261] dark:hover:text-teal-300 cursor-pointer"
                      >
                        <Copy size={15} />
                      </button>
                      <ContextualHelp
                        title={CATALOG_HELP_TEXTS.actionDuplicate.title}
                        text={CATALOG_HELP_TEXTS.actionDuplicate.text}
                        size="sm"
                      />
                    </div>

                    <div className="inline-flex items-center rounded-lg border border-[#d6e4e8] dark:border-slate-700 bg-white dark:bg-slate-800 pr-0.5">
                      <button
                        type="button"
                        onClick={() => handleOpenEditProduct(product)}
                        title="Editar produto"
                        aria-label={`Editar ${product.name}`}
                        className="p-2 text-slate-600 dark:text-slate-300 hover:text-[#7c3aed] dark:hover:text-violet-300 cursor-pointer"
                      >
                        <Edit2 size={15} />
                      </button>
                      <ContextualHelp
                        title={CATALOG_HELP_TEXTS.actionEdit.title}
                        text={CATALOG_HELP_TEXTS.actionEdit.text}
                        size="sm"
                      />
                    </div>

                    {sortBy === 'default' && (
                      <div className="inline-flex items-center rounded-lg border border-[#d6e4e8] dark:border-slate-700 bg-white dark:bg-slate-800 pr-0.5">
                        <button
                          type="button"
                          onClick={() => reorderProduct(product.id, 'up')}
                          title="Mover para cima"
                          aria-label={`Mover ${product.name} para cima`}
                          className="p-1.5 text-slate-500 dark:text-slate-300 hover:text-[#0f5261] cursor-pointer"
                        >
                          <ChevronUp size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => reorderProduct(product.id, 'down')}
                          title="Mover para baixo"
                          aria-label={`Mover ${product.name} para baixo`}
                          className="p-1.5 text-slate-500 dark:text-slate-300 hover:text-[#0f5261] cursor-pointer"
                        >
                          <ChevronDown size={14} />
                        </button>
                        <ContextualHelp
                          title={CATALOG_HELP_TEXTS.actionReorderProduct.title}
                          text={CATALOG_HELP_TEXTS.actionReorderProduct.text}
                          size="sm"
                        />
                      </div>
                    )}

                    <div className="inline-flex items-center rounded-lg border border-rose-200/80 dark:border-rose-900/50 bg-white dark:bg-slate-800 pr-0.5">
                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ kind: 'product', product })}
                        title="Excluir produto"
                        aria-label={`Excluir ${product.name}`}
                        data-testid={`btn-delete-prod-${product.id}`}
                        className="p-2 text-slate-500 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 size={15} />
                      </button>
                      <ContextualHelp
                        title={CATALOG_HELP_TEXTS.actionDeleteProduct.title}
                        text={CATALOG_HELP_TEXTS.actionDeleteProduct.text}
                        size="sm"
                      />
                    </div>
                  </div>
                </div>

                {/* Grade CMV + 5 Canais praticados */}
                {renderChannelGrid(
                  product,
                  resolved.cost.hasValidCost ? resolved.cost.unitCmv : null,
                  resolved.cost.hasValidCost,
                  `prod-${product.id}`
                )}

                {/* Composição expansível (estritamente para with_ficha com ingredientes) */}
                {isExpandable && isExpanded && (
                  <div
                    data-testid={`composition-prod-${product.id}`}
                    className="border-t border-[#e2edf0] dark:border-slate-800 pt-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-xs font-bold text-[#0f2e38] dark:text-white">
                        Resumo da composição ({product.ingredients.length}{' '}
                        {product.ingredients.length === 1 ? 'insumo' : 'insumos'})
                      </h4>
                      {resolved.yield.hasExplicitYield && (
                        <span className="text-[11px] text-slate-500 tabular-nums">
                          Valores proporcionais ao rendimento ({resolved.yield.yieldQuantity}
                          {resolved.yield.yieldUnit ? ` ${resolved.yield.yieldUnit}` : ''})
                        </span>
                      )}
                    </div>

                    <div className="overflow-x-auto border border-[#e2edf0] dark:border-slate-800 rounded-xl">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#f4f9fb] dark:bg-slate-800/70 text-slate-600 dark:text-slate-300">
                          <tr>
                            <th className="px-3 py-2 font-semibold">Insumo</th>
                            <th className="px-3 py-2 font-semibold text-center">
                              Unid.
                            </th>
                            <th className="px-3 py-2 font-semibold text-center">
                              Qtd. na receita
                            </th>
                            <th className="px-3 py-2 font-semibold text-right">
                              Subtotal
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#eef4f6] dark:divide-slate-800">
                          {(product.ingredients || []).map((ri, idx) => {
                            const ing = ingredients.find((i) => i.id === ri.ingredientId);
                            if (!ing) {
                              return (
                                <tr key={idx}>
                                  <td
                                    colSpan={4}
                                    className="px-3 py-2 text-rose-600 dark:text-rose-400"
                                  >
                                    Insumo ausente ({ri.ingredientId})
                                  </td>
                                </tr>
                              );
                            }
                            const line = computeRecipeLineSubtotal({
                              item: ri,
                              ingredient: ing,
                              unitCost: getIngredientRealCost(ing),
                              productYield: product,
                            });
                            return (
                              <tr key={idx}>
                                <td className="px-3 py-2 font-medium text-[#0f2e38] dark:text-slate-100">
                                  {ing.name}
                                </td>
                                <td className="px-3 py-2 text-center text-slate-500">
                                  {line.displayUnit}
                                </td>
                                <td className="px-3 py-2 text-center tabular-nums text-slate-600 dark:text-slate-300">
                                  {ri.quantity}
                                </td>
                                <td className="px-3 py-2 text-right tabular-nums font-semibold text-[#0f2e38] dark:text-slate-100">
                                  {line.subtotal !== null
                                    ? formatMoney(line.subtotal)
                                    : 'Incompatível'}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {product.prepNotes && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        <strong className="text-slate-700 dark:text-slate-300">
                          Preparo:
                        </strong>{' '}
                        {product.prepNotes}
                      </p>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </section>
      )}

      {/* Lista de Combos */}
      {filteredCombos.length > 0 && (
        <section aria-label="Combos cadastrados" className="space-y-3 pt-2">
          {activeTab === 'all' && filteredProducts.length > 0 && (
            <div className="flex items-center gap-2 px-1 pt-2 border-t border-[#cfe2e8] dark:border-slate-800">
              <Layers size={15} className="text-violet-600 dark:text-violet-400" />
              <h2 className="text-sm font-bold text-[#0f2e38] dark:text-white">
                Combos ({filteredCombos.length})
              </h2>
              <ContextualHelp
                title={CATALOG_HELP_TEXTS.comboBadge.title}
                text={CATALOG_HELP_TEXTS.comboBadge.text}
                size="sm"
              />
            </div>
          )}

          {filteredCombos.map((combo) => {
            const cmv = getComboCMV(combo);
            const isExpanded = Boolean(expandedIds[`combo_${combo.id}`]);
            const itemCount = (combo.items || []).reduce(
              (sum, i) => sum + (Number(i.quantity) || 0),
              0
            );

            return (
              <article
                key={combo.id}
                data-testid={`catalog-combo-card-${combo.id}`}
                className="bg-white dark:bg-slate-900 border border-[#d6c9f0] dark:border-violet-900/50 rounded-2xl p-4 sm:p-5 space-y-4 transition-shadow hover:shadow-sm"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <CatalogItemPhoto item={combo} kind="combo" />
                    <div className="min-w-0 space-y-1">
                      <h3 className="text-base font-bold text-[#0f2e38] dark:text-white leading-snug">
                        {combo.name}
                      </h3>
                      <div className="flex items-center gap-2 flex-wrap text-xs text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1 font-semibold text-violet-700 dark:text-violet-300">
                          <Layers size={12} aria-hidden="true" />
                          <span>Combo</span>
                          <ContextualHelp
                            title={CATALOG_HELP_TEXTS.comboBadge.title}
                            text={CATALOG_HELP_TEXTS.comboBadge.text}
                            size="sm"
                          />
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{combo.category || 'Combos'}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {itemCount} {itemCount === 1 ? 'unidade vinculada' : 'unidades vinculadas'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                    {(combo.items || []).length > 0 && (
                      <button
                        type="button"
                        onClick={() => toggleExpand(`combo_${combo.id}`)}
                        aria-expanded={isExpanded}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#d6c9f0] dark:border-violet-800 bg-[#f6f3fe] dark:bg-violet-950/30 text-xs font-semibold text-violet-700 dark:text-violet-300 cursor-pointer whitespace-nowrap"
                      >
                        {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                        <span>{isExpanded ? 'Ocultar itens' : 'Ver itens'}</span>
                      </button>
                    )}

                    <div className="inline-flex items-center rounded-lg border border-[#d6e4e8] dark:border-slate-700 bg-white dark:bg-slate-800 pr-0.5">
                      <button
                        type="button"
                        onClick={() => setDetailsTarget({ kind: 'combo', combo, cmv })}
                        title="Visualizar detalhes do combo"
                        aria-label={`Detalhes de ${combo.name}`}
                        className="p-2 text-slate-600 dark:text-slate-300 hover:text-[#0f5261] cursor-pointer"
                      >
                        <Eye size={15} />
                      </button>
                      <ContextualHelp
                        title={CATALOG_HELP_TEXTS.actionViewDetails.title}
                        text={CATALOG_HELP_TEXTS.actionViewDetails.text}
                        size="sm"
                      />
                    </div>

                    <div className="inline-flex items-center rounded-lg border border-[#d6e4e8] dark:border-slate-700 bg-white dark:bg-slate-800 pr-0.5">
                      <button
                        type="button"
                        onClick={() => handleDuplicateCombo(combo)}
                        title="Duplicar combo"
                        aria-label={`Duplicar ${combo.name}`}
                        className="p-2 text-slate-600 dark:text-slate-300 hover:text-[#0f5261] cursor-pointer"
                      >
                        <Copy size={15} />
                      </button>
                      <ContextualHelp
                        title={CATALOG_HELP_TEXTS.actionDuplicate.title}
                        text={CATALOG_HELP_TEXTS.actionDuplicate.text}
                        size="sm"
                      />
                    </div>

                    <div className="inline-flex items-center rounded-lg border border-[#d6e4e8] dark:border-slate-700 bg-white dark:bg-slate-800 pr-0.5">
                      <button
                        type="button"
                        onClick={() => handleEditComboInPricing(combo.id)}
                        title="Editar combo na Precificação"
                        aria-label={`Editar ${combo.name}`}
                        data-testid={`btn-edit-combo-${combo.id}`}
                        className="p-2 text-slate-600 dark:text-slate-300 hover:text-violet-700 dark:hover:text-violet-300 cursor-pointer"
                      >
                        <Edit2 size={15} />
                      </button>
                      <ContextualHelp
                        title={CATALOG_HELP_TEXTS.actionEditCombo.title}
                        text={CATALOG_HELP_TEXTS.actionEditCombo.text}
                        size="sm"
                      />
                    </div>

                    <div className="inline-flex items-center rounded-lg border border-rose-200/80 dark:border-rose-900/50 bg-white dark:bg-slate-800 pr-0.5">
                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ kind: 'combo', combo })}
                        title="Excluir combo"
                        aria-label={`Excluir ${combo.name}`}
                        data-testid={`btn-delete-combo-${combo.id}`}
                        className="p-2 text-slate-500 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 size={15} />
                      </button>
                      <ContextualHelp
                        title={CATALOG_HELP_TEXTS.actionDeleteCombo.title}
                        text={CATALOG_HELP_TEXTS.actionDeleteCombo.text}
                        size="sm"
                      />
                    </div>
                  </div>
                </div>

                {renderChannelGrid(combo, cmv > 0 ? cmv : null, cmv > 0, `combo-${combo.id}`)}

                {isExpanded && (combo.items || []).length > 0 && (
                  <div className="border-t border-[#ece6f8] dark:border-slate-800 pt-3 space-y-2">
                    <h4 className="text-xs font-bold text-[#0f2e38] dark:text-white">
                      Produtos que compõem este combo
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {(combo.items || []).map((ci, idx) => {
                        const prod = products.find((p) => p.id === ci.productId);
                        return (
                          <div
                            key={idx}
                            className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#f8f5fe] dark:bg-slate-800/60 border border-[#e6dcf9] dark:border-slate-700 text-xs"
                          >
                            <span className="font-medium text-[#0f2e38] dark:text-slate-100 truncate">
                              {prod?.name || `Produto (${ci.productId})`}
                            </span>
                            <span className="tabular-nums font-bold text-violet-700 dark:text-violet-300 ml-2 shrink-0">
                              {ci.quantity}x
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </section>
      )}
      </>
      )}

      {/* Modais */}
      <ProductEditorModal
        isOpen={isProductModalOpen}
        editingProduct={editingProduct}
        menuCategories={menuCategories || []}
        ingredients={ingredients || []}
        defaultProductProfitMargin={defaultProductProfitMargin ?? 20}
        getIngredientRealCost={getIngredientRealCost}
        getProductCMV={getProductCMV}
        onClose={() => setIsProductModalOpen(false)}
        onSave={handleSaveProduct}
        onOpenCategories={() => handleOpenCategories('products')}
      />

      <CategoriesManagerModal
        isOpen={isCategoriesModalOpen}
        initialScope={categoriesModalScope}
        menuCategories={menuCategories || []}
        comboCategories={safeComboCategories}
        onClose={() => setIsCategoriesModalOpen(false)}
        onAddMenuCategory={addMenuCategory}
        onUpdateMenuCategory={updateMenuCategory}
        onDeleteMenuCategory={deleteMenuCategory}
        onReorderMenuCategory={reorderMenuCategory}
        onAddComboCategory={addComboCategory}
        onRenameComboCategory={renameComboCategory}
        onDeleteComboCategory={deleteComboCategory}
      />

      <BulkRenameModal
        isOpen={isRenameModalOpen}
        products={products || []}
        menuCategories={menuCategories || []}
        onClose={() => setIsRenameModalOpen(false)}
        onSaveNames={handleBulkSaveNames}
      />

      <CatalogDetailsModal
        target={detailsTarget}
        ingredients={ingredients || []}
        products={products || []}
        getIngredientRealCost={getIngredientRealCost}
        onClose={() => setDetailsTarget(null)}
        onEditProduct={handleOpenEditProduct}
        onEditCombo={handleEditComboInPricing}
      />

      <ConfirmDeleteModal
        isOpen={Boolean(deleteTarget)}
        title={
          deleteTarget?.kind === 'product'
            ? `Excluir "${deleteTarget.product.name}"?`
            : deleteTarget?.kind === 'combo'
            ? `Excluir combo "${deleteTarget.combo.name}"?`
            : deleteTarget?.kind === 'menuCategory'
            ? `Remover categoria "${deleteTarget.category.name}"?`
            : deleteTarget?.kind === 'comboCategory'
            ? `Remover categoria de combo "${deleteTarget.name}"?`
            : ''
        }
        description={
          deleteTarget?.kind === 'product'
            ? 'Este produto será removido do cadastro oficial da loja. Verifique se ele não está vinculado a algum combo.'
            : deleteTarget?.kind === 'combo'
            ? 'O combo será removido da lista oficial. Os produtos individuais que compõem este combo continuarão cadastrados.'
            : deleteTarget?.kind === 'menuCategory'
            ? 'A categoria será removida, mas todos os produtos continuarão salvos no cardápio.'
            : 'A categoria de combo será removida, mas os combos existentes continuarão cadastrados.'
        }
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>

    {/* Visualização de impressão para fichas técnicas selecionadas */}
    <div className="hidden print:block bg-white text-black p-4">
      {selectedProductIds.map((id) => {
        const prod = (products || []).find((p) => p.id === id);
        if (!prod) return null;
        const resolvedPrint = resolveCatalogProductItem(prod);
        const cmv = resolvedPrint.cost.hasValidCost ? resolvedPrint.cost.unitCmv : 0;
        return (
          <div
            key={prod.id}
            className="break-inside-avoid mb-8 border border-gray-300 p-6 rounded-lg"
          >
            <div className="flex justify-between items-center border-b border-gray-300 pb-4 mb-4">
              <div>
                <h2 className="text-2xl font-black uppercase">{prod.name}</h2>
                <p className="text-sm text-gray-500 uppercase tracking-widest">
                  {resolvedPrint.category.categoryName}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-gray-500 uppercase font-bold">Custo Total (CMV)</p>
                <p className="text-xl font-black font-mono">R$ {cmv.toFixed(2)}</p>
              </div>
            </div>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-gray-200">
                <tr>
                  <th className="py-2 font-bold uppercase text-xs">Insumo</th>
                  <th className="py-2 font-bold uppercase text-xs text-center">Und.</th>
                  <th className="py-2 font-bold uppercase text-xs text-center">Qtd.</th>
                  <th className="py-2 font-bold uppercase text-xs text-right">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {(prod.ingredients || []).map((item, idx) => {
                  const ingInfo = (ingredients || []).find((i) => i.id === item.ingredientId);
                  if (!ingInfo) return null;
                  const lineDisplay = computeRecipeLineSubtotal({
                    item,
                    ingredient: ingInfo,
                    unitCost: getIngredientRealCost(ingInfo),
                    productYield: prod,
                  });
                  return (
                    <tr key={idx}>
                      <td className="py-2 font-bold text-xs uppercase">{ingInfo.name}</td>
                      <td className="py-2 text-center text-xs">{lineDisplay.displayUnit}</td>
                      <td className="py-2 text-center text-xs">{item.quantity}</td>
                      <td className="py-2 text-right font-mono text-xs">
                        {lineDisplay.subtotal !== null
                          ? `R$ ${lineDisplay.subtotal.toFixed(2)}`
                          : '—'}
                      </td>
                    </tr>
                  );
                })}
                {(!prod.ingredients || prod.ingredients.length === 0) && (
                  <tr>
                    <td colSpan={4} className="py-4 text-center text-gray-400 italic text-xs">
                      Sem insumos cadastrados.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        );
      })}
    </div>
    </>
  );
};

export default CatalogCentral;
