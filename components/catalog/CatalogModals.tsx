import React, { useEffect, useState } from 'react';
import {
  X,
  Plus,
  Trash2,
  ChefHat,
  Package,
  Layers,
  AlertTriangle,
  Info,
  ChevronUp,
  ChevronDown,
  Edit2,
  Check,
  Store,
  Zap,
  Image as ImageIcon,
  Edit3,
  Search,
  RotateCcw,
  ArrowRight,
  CheckCircle2,
  Tag,
} from 'lucide-react';
import {
  Combo,
  Ingredient,
  MeasureUnit,
  MenuCategory,
  Product,
  ProductCatalogMode,
  ProductIngredient,
} from '../../types';
import { formatMoney, formatPercent } from '../../constants';
import {
  resolveCatalogPhoto,
  resolveProductPracticedPrices,
  ResolvedCatalogProduct,
} from '../../services/catalogAdapter';
import { computeRecipeLineSubtotal } from '../../pages/Products';
import { ContextualHelp } from '../pricing/ContextualHelp';
import { Food99Logo, IFoodLogo, KeetaLogo } from '../PlatformLogos';
import {
  CATALOG_HELP_TEXTS,
  resolveChannelDisplaySlots,
  resolveCompositionModeLabel,
  resolveProductStatusDisplay,
} from './catalogCentralModel';

const getCompatibleRecipeUnits = (baseUnit: MeasureUnit): MeasureUnit[] => {
  if (baseUnit === MeasureUnit.KG || baseUnit === MeasureUnit.G) {
    return [MeasureUnit.G, MeasureUnit.KG];
  }
  if (baseUnit === MeasureUnit.L || baseUnit === MeasureUnit.ML) {
    return [MeasureUnit.ML, MeasureUnit.L];
  }
  return [baseUnit];
};

// ============================================================================
// Modal: Criar / Editar Produto
// ============================================================================

export interface ProductEditorModalProps {
  isOpen: boolean;
  editingProduct: Product | null;
  menuCategories: MenuCategory[];
  ingredients: Ingredient[];
  defaultProductProfitMargin: number;
  getIngredientRealCost: (ing: Ingredient) => number;
  getProductCMV: (prod: Product) => number;
  onClose: () => void;
  onSave: (payload: { isNew: boolean; product: Product; patch?: Partial<Product> }) => void;
  onOpenCategories: () => void;
}

export const ProductEditorModal: React.FC<ProductEditorModalProps> = ({
  isOpen,
  editingProduct,
  menuCategories,
  ingredients,
  defaultProductProfitMargin,
  getIngredientRealCost,
  getProductCMV,
  onClose,
  onSave,
  onOpenCategories,
}) => {
  const sortedCategories = [...(menuCategories || [])].sort((a, b) => a.order - b.order);

  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [categoryName, setCategoryName] = useState('');
  const [catalogMode, setCatalogMode] = useState<ProductCatalogMode>('with_ficha');
  const [directUnitCost, setDirectUnitCost] = useState('');
  const [yieldQuantity, setYieldQuantity] = useState('');
  const [yieldUnit, setYieldUnit] = useState('');
  const [fixedPriceStore, setFixedPriceStore] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [prepNotes, setPrepNotes] = useState('');
  const [notes, setNotes] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [recipeItems, setRecipeItems] = useState<ProductIngredient[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    if (editingProduct) {
      setName(editingProduct.name);
      const byId = editingProduct.categoryId
        ? sortedCategories.find((c) => c.id === editingProduct.categoryId)
        : undefined;
      const byName = sortedCategories.find(
        (c) =>
          c.name.toLowerCase() === (editingProduct.category || '').trim().toLowerCase() ||
          c.id === editingProduct.category
      );
      const matched = byId || byName;
      setCategoryId(matched?.id || '');
      setCategoryName(matched?.name || editingProduct.category || 'Sem Categoria');

      const mode: ProductCatalogMode =
        editingProduct.catalogMode === 'simple_resale'
          ? 'simple_resale'
          : 'with_ficha';
      setCatalogMode(mode);
      setDirectUnitCost(
        typeof editingProduct.directUnitCost === 'number'
          ? String(editingProduct.directUnitCost)
          : ''
      );
      setYieldQuantity(
        typeof editingProduct.yieldQuantity === 'number'
          ? String(editingProduct.yieldQuantity)
          : ''
      );
      setYieldUnit(editingProduct.yieldUnit || '');
      setFixedPriceStore(
        typeof editingProduct.fixedPriceStore === 'number' &&
          editingProduct.fixedPriceStore > 0
          ? String(editingProduct.fixedPriceStore)
          : ''
      );
      setPhotoUrl(editingProduct.photoUrl || '');
      setPrepNotes(editingProduct.prepNotes || '');
      setNotes(editingProduct.notes || '');
      setIsActive(editingProduct.isActive !== false);
      setRecipeItems((editingProduct.ingredients || []).map((i) => ({ ...i })));
    } else {
      const firstCat = sortedCategories[0];
      setName('');
      setCategoryId(firstCat?.id || '');
      setCategoryName(firstCat?.name || 'Sem Categoria');
      setCatalogMode('with_ficha');
      setDirectUnitCost('');
      setYieldQuantity('');
      setYieldUnit('');
      setFixedPriceStore('');
      setPhotoUrl('');
      setPrepNotes('');
      setNotes('');
      setIsActive(true);
      setRecipeItems([]);
    }
  }, [isOpen, editingProduct]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const parsedDirectCost =
    directUnitCost.trim() === '' ? undefined : Number(directUnitCost.replace(',', '.'));
  const parsedYieldQty =
    yieldQuantity.trim() === '' ? undefined : Number(yieldQuantity.replace(',', '.'));
  const parsedStorePrice =
    fixedPriceStore.trim() === '' ? undefined : Number(fixedPriceStore.replace(',', '.'));

  const draftProduct: Product = {
    ...(editingProduct || {
      id: `draft_${Date.now()}`,
      order: 0,
      pricing: { profitMargin: defaultProductProfitMargin },
    }),
    name: name.trim(),
    category: categoryName || 'Sem Categoria',
    ...(categoryId ? { categoryId } : { categoryId: undefined }),
    catalogMode,
    directUnitCost: catalogMode === 'simple_resale' ? parsedDirectCost : undefined,
    yieldQuantity: catalogMode === 'with_ficha' ? parsedYieldQty : undefined,
    yieldUnit: catalogMode === 'with_ficha' && yieldUnit.trim() ? yieldUnit.trim() : undefined,
    fixedPriceStore: parsedStorePrice,
    photoUrl: photoUrl.trim() || undefined,
    prepNotes: prepNotes.trim() || undefined,
    notes: notes.trim() || undefined,
    isActive,
    ingredients: catalogMode === 'with_ficha' ? recipeItems.map((i) => ({ ...i })) : [],
  };

  const liveCmv = getProductCMV(draftProduct);

  const handleCategoryChange = (value: string) => {
    if (value === '__none__') {
      setCategoryId('');
      setCategoryName('Sem Categoria');
      return;
    }
    const found = sortedCategories.find((c) => c.id === value);
    if (found) {
      setCategoryId(found.id);
      setCategoryName(found.name);
    } else {
      setCategoryId('');
      setCategoryName(value);
    }
  };

  const handleAddIngredient = (ingId: string) => {
    if (!ingId) return;
    const ing = ingredients.find((i) => i.id === ingId);
    if (!ing) return;
    setRecipeItems((prev) => [
      ...prev,
      {
        ingredientId: ing.id,
        quantity: 1,
        recipeUnit: ing.unit,
      },
    ]);
  };

  const handleUpdateItem = (idx: number, patch: Partial<ProductIngredient>) => {
    setRecipeItems((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
    );
  };

  const handleRemoveItem = (idx: number) => {
    setRecipeItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErrorMsg('Informe o nome do produto.');
      return;
    }
    if (
      catalogMode === 'simple_resale' &&
      parsedDirectCost !== undefined &&
      (!Number.isFinite(parsedDirectCost) || parsedDirectCost <= 0)
    ) {
      setErrorMsg('O custo direto unitário precisa ser maior que zero.');
      return;
    }
    if (
      catalogMode === 'with_ficha' &&
      parsedYieldQty !== undefined &&
      (!Number.isFinite(parsedYieldQty) || parsedYieldQty <= 0)
    ) {
      setErrorMsg('O rendimento precisa ser maior que zero.');
      return;
    }
    if (
      parsedStorePrice !== undefined &&
      (!Number.isFinite(parsedStorePrice) || parsedStorePrice <= 0)
    ) {
      setErrorMsg('O preço praticado na loja precisa ser maior que zero.');
      return;
    }

    if (editingProduct) {
      const patch: Partial<Product> = {
        name: name.trim(),
        category: categoryName || 'Sem Categoria',
        categoryId: categoryId || undefined,
        catalogMode,
        directUnitCost: catalogMode === 'simple_resale' ? parsedDirectCost : undefined,
        yieldQuantity: catalogMode === 'with_ficha' ? parsedYieldQty : undefined,
        yieldUnit:
          catalogMode === 'with_ficha' && yieldUnit.trim() ? yieldUnit.trim() : undefined,
        fixedPriceStore: parsedStorePrice,
        photoUrl: photoUrl.trim() || undefined,
        prepNotes: prepNotes.trim() || undefined,
        notes: notes.trim() || undefined,
        isActive,
        ingredients: catalogMode === 'with_ficha' ? recipeItems.map((i) => ({ ...i })) : [],
      };
      onSave({ isNew: false, product: { ...editingProduct, ...patch }, patch });
    } else {
      const newProduct: Product = {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name: name.trim(),
        category: categoryName || 'Sem Categoria',
        ...(categoryId ? { categoryId } : {}),
        catalogMode,
        ...(catalogMode === 'simple_resale' && parsedDirectCost !== undefined
          ? { directUnitCost: parsedDirectCost }
          : {}),
        ...(catalogMode === 'with_ficha' && parsedYieldQty !== undefined
          ? { yieldQuantity: parsedYieldQty }
          : {}),
        ...(catalogMode === 'with_ficha' && yieldUnit.trim()
          ? { yieldUnit: yieldUnit.trim() }
          : {}),
        ...(parsedStorePrice !== undefined ? { fixedPriceStore: parsedStorePrice } : {}),
        ...(photoUrl.trim() ? { photoUrl: photoUrl.trim() } : {}),
        ...(prepNotes.trim() ? { prepNotes: prepNotes.trim() } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
        isActive,
        ingredients: catalogMode === 'with_ficha' ? recipeItems.map((i) => ({ ...i })) : [],
        pricing: { profitMargin: defaultProductProfitMargin },
        order: 0,
      };
      onSave({ isNew: true, product: newProduct });
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="catalog-product-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 border border-[#cfe2e8] dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[#e2edf0] dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#7c3aed] to-[#9333ea] text-white flex items-center justify-center shrink-0">
              {catalogMode === 'simple_resale' ? (
                <Package size={18} />
              ) : (
                <ChefHat size={18} />
              )}
            </div>
            <div className="min-w-0">
              <h3
                id="catalog-product-modal-title"
                className="text-base sm:text-lg font-bold text-[#0f2e38] dark:text-white truncate"
              >
                {editingProduct ? `Editar: ${editingProduct.name}` : 'Novo produto no cardápio'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Salva diretamente no cadastro oficial da loja.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal"
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <form
          id="catalog-central-product-form"
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6"
        >
          {errorMsg && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 px-4 py-3 text-xs font-medium flex items-center gap-2">
              <AlertTriangle size={15} className="shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Tipo de cadastro */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Tipo de cadastro
              </span>
              <ContextualHelp
                title="Tipo de cadastro"
                text="Produtos com ficha técnica têm custo apurado pela receita de insumos. Produtos sem ficha (revenda) usam custo unitário informado diretamente."
                size="sm"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setCatalogMode('with_ficha')}
                className={`p-3.5 rounded-xl border text-left transition-all flex items-start gap-3 cursor-pointer ${
                  catalogMode === 'with_ficha'
                    ? 'bg-[#e8f4f6] dark:bg-teal-950/40 border-[#0f5261] dark:border-teal-500 text-[#0f2e38] dark:text-white'
                    : 'bg-white dark:bg-slate-800/50 border-[#d6e4e8] dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <ChefHat size={18} className="shrink-0 mt-0.5 text-[#0f5261] dark:text-teal-300" />
                <div>
                  <span className="text-sm font-bold block">Com ficha técnica</span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 block">
                    CMV calculado pela receita e insumos
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setCatalogMode('simple_resale')}
                className={`p-3.5 rounded-xl border text-left transition-all flex items-start gap-3 cursor-pointer ${
                  catalogMode === 'simple_resale'
                    ? 'bg-[#e8f4f6] dark:bg-teal-950/40 border-[#0f5261] dark:border-teal-500 text-[#0f2e38] dark:text-white'
                    : 'bg-white dark:bg-slate-800/50 border-[#d6e4e8] dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Package size={18} className="shrink-0 mt-0.5 text-[#0f5261] dark:text-teal-300" />
                <div>
                  <span className="text-sm font-bold block">Sem ficha técnica</span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 block">
                    Revenda com custo unitário direto
                  </span>
                </div>
              </button>
            </div>
          </div>

          {/* Dados básicos */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                Nome do produto
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: X-Salada Artesanal"
                className="w-full bg-[#f7fbfc] dark:bg-slate-800 border border-[#cfe2e8] dark:border-slate-700 text-[#0f2e38] dark:text-white rounded-xl px-3.5 py-2.5 text-sm font-medium outline-none focus:ring-2 focus:ring-[#0f5261]/25 focus:border-[#0f5261]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                Categoria do cardápio
              </label>
              <div className="flex gap-2">
                <select
                  value={categoryId || '__none__'}
                  onChange={(e) => handleCategoryChange(e.target.value)}
                  className="flex-1 bg-[#f7fbfc] dark:bg-slate-800 border border-[#cfe2e8] dark:border-slate-700 text-[#0f2e38] dark:text-white rounded-xl px-3 py-2.5 text-sm outline-none focus:border-[#0f5261]"
                >
                  {sortedCategories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                  <option value="__none__">Sem Categoria</option>
                </select>
                <button
                  type="button"
                  onClick={onOpenCategories}
                  title="Gerenciar categorias"
                  className="px-3 rounded-xl border border-[#cfe2e8] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-[#f2f8fa] dark:hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  <Plus size={16} />
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Preço praticado na loja (R$)
                </label>
                <ContextualHelp
                  title={CATALOG_HELP_TEXTS.channelLoja.title}
                  text={CATALOG_HELP_TEXTS.channelLoja.text}
                  size="sm"
                />
              </div>
              <input
                type="number"
                step="0.01"
                min="0"
                value={fixedPriceStore}
                onChange={(e) => setFixedPriceStore(e.target.value)}
                placeholder="Ex.: 28.90 (opcional)"
                className="w-full bg-[#f7fbfc] dark:bg-slate-800 border border-[#cfe2e8] dark:border-slate-700 text-[#0f2e38] dark:text-white rounded-xl px-3.5 py-2.5 text-sm tabular-nums outline-none focus:border-[#0f5261]"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                URL da foto (opcional)
              </label>
              <input
                type="url"
                value={photoUrl}
                onChange={(e) => setPhotoUrl(e.target.value)}
                placeholder="https://..."
                className="w-full bg-[#f7fbfc] dark:bg-slate-800 border border-[#cfe2e8] dark:border-slate-700 text-[#0f2e38] dark:text-white rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-[#0f5261]"
              />
            </div>
          </div>

          {/* Custo direto (somente revenda) */}
          {catalogMode === 'simple_resale' && (
            <div className="bg-[#f2f8fa] dark:bg-slate-800/60 border border-[#cfe2e8] dark:border-slate-700 rounded-xl p-4 space-y-2">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 block">
                Custo unitário direto (R$)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={directUnitCost}
                onChange={(e) => setDirectUnitCost(e.target.value)}
                placeholder="Ex.: 3.50"
                className="w-full sm:w-56 bg-white dark:bg-slate-900 border border-[#cfe2e8] dark:border-slate-700 text-[#0f2e38] dark:text-white rounded-xl px-3.5 py-2.5 text-sm font-semibold tabular-nums outline-none focus:border-[#0f5261]"
              />
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Usado diretamente como CMV oficial para itens de revenda sem receita.
              </p>
            </div>
          )}

          {/* Ficha técnica (somente with_ficha) */}
          {catalogMode === 'with_ficha' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#f2f8fa] dark:bg-slate-800/50 border border-[#cfe2e8] dark:border-slate-700 rounded-xl p-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                    Rendimento da receita (opcional)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={yieldQuantity}
                    onChange={(e) => setYieldQuantity(e.target.value)}
                    placeholder="Ex.: 1 (padrão)"
                    className="w-full bg-white dark:bg-slate-900 border border-[#cfe2e8] dark:border-slate-700 text-[#0f2e38] dark:text-white rounded-xl px-3 py-2 text-sm tabular-nums outline-none focus:border-[#0f5261]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                    Unidade de rendimento (opcional)
                  </label>
                  <input
                    type="text"
                    value={yieldUnit}
                    onChange={(e) => setYieldUnit(e.target.value)}
                    placeholder="Ex.: porções, unidades"
                    className="w-full bg-white dark:bg-slate-900 border border-[#cfe2e8] dark:border-slate-700 text-[#0f2e38] dark:text-white rounded-xl px-3 py-2 text-sm outline-none focus:border-[#0f5261]"
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h4 className="text-sm font-bold text-[#0f2e38] dark:text-white">
                  Composição da ficha técnica
                </h4>
                <select
                  defaultValue=""
                  onChange={(e) => {
                    handleAddIngredient(e.target.value);
                    e.target.value = '';
                  }}
                  className="bg-[#f2f8fa] dark:bg-slate-800 border border-[#cfe2e8] dark:border-slate-700 text-[#0f2e38] dark:text-white text-xs font-semibold py-2 px-3 rounded-xl outline-none focus:border-[#0f5261] cursor-pointer"
                >
                  <option value="">+ Adicionar insumo</option>
                  {[...(ingredients || [])]
                    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
                    .map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name} ({i.unit})
                      </option>
                    ))}
                </select>
              </div>

              <div className="border border-[#cfe2e8] dark:border-slate-800 rounded-xl overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#f2f8fa] dark:bg-slate-800/80 text-slate-600 dark:text-slate-300">
                    <tr>
                      <th className="px-3 py-2.5 font-semibold">Insumo</th>
                      <th className="px-3 py-2.5 font-semibold text-center">Unid.</th>
                      <th className="px-3 py-2.5 font-semibold text-center">Qtd.</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Subtotal</th>
                      <th className="px-3 py-2.5 w-10"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e6eff2] dark:divide-slate-800">
                    {recipeItems.map((item, idx) => {
                      const ing = ingredients.find((i) => i.id === item.ingredientId);
                      if (!ing) {
                        return (
                          <tr key={idx}>
                            <td colSpan={4} className="px-3 py-2.5 text-rose-600 dark:text-rose-400">
                              Insumo não localizado ({item.ingredientId})
                            </td>
                            <td className="px-3 py-2.5 text-center">
                              <button
                                type="button"
                                onClick={() => handleRemoveItem(idx)}
                                className="text-slate-400 hover:text-rose-600 cursor-pointer"
                                aria-label="Remover insumo"
                              >
                                <Trash2 size={14} />
                              </button>
                            </td>
                          </tr>
                        );
                      }
                      const line = computeRecipeLineSubtotal({
                        item,
                        ingredient: ing,
                        unitCost: getIngredientRealCost(ing),
                        productYield: draftProduct,
                      });
                      const compatUnits = getCompatibleRecipeUnits(ing.unit);
                      return (
                        <tr key={idx}>
                          <td className="px-3 py-2 font-medium text-[#0f2e38] dark:text-slate-100">
                            {ing.name}
                          </td>
                          <td className="px-3 py-2 text-center">
                            {compatUnits.length > 1 ? (
                              <select
                                value={item.recipeUnit || ing.unit}
                                onChange={(e) =>
                                  handleUpdateItem(idx, {
                                    recipeUnit: e.target.value as MeasureUnit,
                                  })
                                }
                                className="bg-[#f7fbfc] dark:bg-slate-800 border border-[#cfe2e8] dark:border-slate-700 rounded-lg px-1.5 py-1 text-xs"
                              >
                                {compatUnits.map((u) => (
                                  <option key={u} value={u}>
                                    {u}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span className="text-slate-500">{line.displayUnit}</span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-center">
                            <input
                              type="number"
                              step="0.001"
                              min="0"
                              value={item.quantity}
                              onChange={(e) =>
                                handleUpdateItem(idx, {
                                  quantity: parseFloat(e.target.value) || 0,
                                })
                              }
                              className="w-20 text-center bg-[#f7fbfc] dark:bg-slate-800 border border-[#cfe2e8] dark:border-slate-700 rounded-lg px-2 py-1 text-xs tabular-nums"
                            />
                          </td>
                          <td className="px-3 py-2 text-right font-semibold tabular-nums text-[#0f2e38] dark:text-slate-100">
                            {line.subtotal !== null ? formatMoney(line.subtotal) : '—'}
                          </td>
                          <td className="px-3 py-2 text-center">
                            <button
                              type="button"
                              onClick={() => handleRemoveItem(idx)}
                              className="text-slate-400 hover:text-rose-600 cursor-pointer p-1"
                              aria-label="Remover insumo"
                            >
                              <Trash2 size={14} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                    {recipeItems.length === 0 && (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-4 py-8 text-center text-slate-500 dark:text-slate-400"
                        >
                          Nenhum insumo adicionado ainda. Use o seletor acima para montar a receita.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Observações */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                Observações de preparo (opcional)
              </label>
              <textarea
                rows={2}
                value={prepNotes}
                onChange={(e) => setPrepNotes(e.target.value)}
                placeholder="Ex.: selar o pão na manteiga"
                className="w-full bg-[#f7fbfc] dark:bg-slate-800 border border-[#cfe2e8] dark:border-slate-700 text-[#0f2e38] dark:text-white rounded-xl px-3 py-2 text-xs outline-none focus:border-[#0f5261]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                Anotações internas (opcional)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ex.: revisão de fornecedor pendente"
                className="w-full bg-[#f7fbfc] dark:bg-slate-800 border border-[#cfe2e8] dark:border-slate-700 text-[#0f2e38] dark:text-white rounded-xl px-3 py-2 text-xs outline-none focus:border-[#0f5261]"
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="rounded border-slate-300 text-[#0f5261] focus:ring-[#0f5261]"
            />
            <span>Produto ativo no cardápio</span>
          </label>
        </form>

        <div className="px-5 py-4 border-t border-[#e2edf0] dark:border-slate-800 bg-[#f7fbfc] dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 dark:text-slate-400">CMV oficial:</span>
            <span className="text-base font-bold text-[#0f5261] dark:text-teal-300 tabular-nums">
              {liveCmv > 0 ? formatMoney(liveCmv) : 'Pendente'}
            </span>
          </div>

          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-[#cfe2e8] dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="catalog-central-product-form"
              className="flex-1 sm:flex-none px-5 py-2.5 rounded-xl bg-[#0f5261] hover:bg-[#0b3e4a] text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              {editingProduct ? 'Salvar alterações' : 'Cadastrar produto'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// Modal: Gerenciar Categorias (Produtos e Combos separados)
// ============================================================================

export interface CategoriesManagerModalProps {
  isOpen: boolean;
  initialScope: 'products' | 'combos';
  menuCategories: MenuCategory[];
  comboCategories: string[];
  onClose: () => void;
  onAddMenuCategory: (name: string) => void;
  onUpdateMenuCategory: (id: string, name: string) => void;
  onDeleteMenuCategory: (id: string) => void;
  onReorderMenuCategory: (id: string, direction: 'up' | 'down') => void;
  onAddComboCategory: (name: string) => void;
  onRenameComboCategory: (oldName: string, newName: string) => void;
  onDeleteComboCategory: (name: string) => void;
}

export const CategoriesManagerModal: React.FC<CategoriesManagerModalProps> = ({
  isOpen,
  initialScope,
  menuCategories,
  comboCategories,
  onClose,
  onAddMenuCategory,
  onUpdateMenuCategory,
  onDeleteMenuCategory,
  onReorderMenuCategory,
  onAddComboCategory,
  onRenameComboCategory,
  onDeleteComboCategory,
}) => {
  const [scope, setScope] = useState<'products' | 'combos'>(initialScope);
  const [newName, setNewName] = useState('');
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState('');

  useEffect(() => {
    if (isOpen) {
      setScope(initialScope);
      setNewName('');
      setEditingKey(null);
      setEditingValue('');
    }
  }, [isOpen, initialScope]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const sortedMenu = [...(menuCategories || [])].sort((a, b) => a.order - b.order);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newName.trim();
    if (!cleaned) return;
    if (scope === 'products') {
      onAddMenuCategory(cleaned);
    } else {
      onAddComboCategory(cleaned);
    }
    setNewName('');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 border border-[#cfe2e8] dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-lg max-h-[85vh] flex flex-col overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[#e2edf0] dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-bold text-[#0f2e38] dark:text-white">
              Gerenciar categorias
            </h3>
            <ContextualHelp
              title={CATALOG_HELP_TEXTS.categoriesModalInfo.title}
              text={CATALOG_HELP_TEXTS.categoriesModalInfo.text}
              size="sm"
            />
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="px-5 pt-4 shrink-0">
          <div className="grid grid-cols-2 gap-1 p-1 bg-[#eef5f7] dark:bg-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setScope('products');
                setEditingKey(null);
              }}
              className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                scope === 'products'
                  ? 'bg-[#0f5261] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-[#0f2e38] dark:hover:text-white'
              }`}
            >
              Produtos ({sortedMenu.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setScope('combos');
                setEditingKey(null);
              }}
              className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                scope === 'combos'
                  ? 'bg-[#0f5261] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-[#0f2e38] dark:hover:text-white'
              }`}
            >
              Combos ({comboCategories.length})
            </button>
          </div>
        </div>

        <form onSubmit={handleAdd} className="px-5 py-4 flex gap-2 shrink-0">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={
              scope === 'products'
                ? 'Nova categoria de produto...'
                : 'Nova categoria de combo...'
            }
            className="flex-1 bg-[#f7fbfc] dark:bg-slate-800 border border-[#cfe2e8] dark:border-slate-700 text-[#0f2e38] dark:text-white rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-[#0f5261]"
          />
          <button
            type="submit"
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#a855f7] to-[#c026d3] hover:from-[#9333ea] hover:to-[#a21caf] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus size={15} />
            <span>Adicionar</span>
          </button>
        </form>

        <div className="px-5 pb-5 overflow-y-auto space-y-2 flex-1">
          {scope === 'products' &&
            sortedMenu.map((cat, idx) => (
              <div
                key={cat.id}
                className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-[#e2edf0] dark:border-slate-800 bg-[#f9fcfd] dark:bg-slate-800/40"
              >
                {editingKey === cat.id ? (
                  <div className="flex-1 flex items-center gap-2">
                    <input
                      type="text"
                      value={editingValue}
                      onChange={(e) => setEditingValue(e.target.value)}
                      className="flex-1 bg-white dark:bg-slate-900 border border-[#0f5261] rounded-lg px-2.5 py-1.5 text-sm outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (editingValue.trim()) {
                          onUpdateMenuCategory(cat.id, editingValue.trim());
                        }
                        setEditingKey(null);
                      }}
                      className="p-1.5 rounded-lg bg-[#0f5261] text-white cursor-pointer"
                      aria-label="Salvar categoria"
                    >
                      <Check size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingKey(null)}
                      className="p-1.5 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                      aria-label="Cancelar edição"
                    >
                      <X size={14} />
                    </button>
                  </div>
                ) : (
                  <>
                    <span className="text-sm font-medium text-[#0f2e38] dark:text-slate-100 truncate">
                      {cat.name}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => onReorderMenuCategory(cat.id, 'up')}
                        className="p-1 rounded-lg text-slate-400 hover:text-[#0f5261] disabled:opacity-30 cursor-pointer"
                        aria-label="Mover para cima"
                      >
                        <ChevronUp size={14} />
                      </button>
                      <button
                        type="button"
                        disabled={idx === sortedMenu.length - 1}
                        onClick={() => onReorderMenuCategory(cat.id, 'down')}
                        className="p-1 rounded-lg text-slate-400 hover:text-[#0f5261] disabled:opacity-30 cursor-pointer"
                        aria-label="Mover para baixo"
                      >
                        <ChevronDown size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingKey(cat.id);
                          setEditingValue(cat.name);
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-[#0f5261] cursor-pointer"
                        aria-label="Renomear categoria"
                      >
                        <Edit2 size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (
                            window.confirm(
                              `Remover a categoria "${cat.name}"? Os produtos continuarão cadastrados.`
                            )
                          ) {
                            onDeleteMenuCategory(cat.id);
                          }
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                        aria-label="Excluir categoria"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))}

          {scope === 'combos' &&
            comboCategories.map((catName) => (
              <div
                key={catName}
                className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-[#e2edf0] dark:border-slate-800 bg-[#f9fcfd] dark:bg-slate-800/40"
              >
                {editingKey === catName ? (
                  <div className="flex-1 flex items-center gap-2">
                    <input
                      type="text"
                      value={editingValue}
                      onChange={(e) => setEditingValue(e.target.value)}
                      className="flex-1 bg-white dark:bg-slate-900 border border-[#0f5261] rounded-lg px-2.5 py-1.5 text-sm outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (editingValue.trim()) {
                          onRenameComboCategory(catName, editingValue.trim());
                        }
                        setEditingKey(null);
                      }}
                      className="p-1.5 rounded-lg bg-[#0f5261] text-white cursor-pointer"
                      aria-label="Salvar categoria"
                    >
                      <Check size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingKey(null)}
                      className="p-1.5 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                      aria-label="Cancelar edição"
                    >
                      <X size={14} />
                    </button>
                  </div>
                ) : (
                  <>
                    <span className="text-sm font-medium text-[#0f2e38] dark:text-slate-100 truncate">
                      {catName}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingKey(catName);
                          setEditingValue(catName);
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-[#0f5261] cursor-pointer"
                        aria-label="Renomear categoria de combo"
                      >
                        <Edit2 size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (
                            window.confirm(
                              `Remover a categoria de combo "${catName}"? Os combos continuarão cadastrados.`
                            )
                          ) {
                            onDeleteComboCategory(catName);
                          }
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                        aria-label="Excluir categoria de combo"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))}

          {scope === 'products' && sortedMenu.length === 0 && (
            <p className="text-xs text-slate-500 text-center py-6">
              Nenhuma categoria de produto cadastrada ainda.
            </p>
          )}
          {scope === 'combos' && comboCategories.length === 0 && (
            <p className="text-xs text-slate-500 text-center py-6">
              Nenhuma categoria de combo cadastrada ainda.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// Modal: Detalhes do Produto / Combo (Somente Leitura)
// ============================================================================

export type DetailsModalTarget =
  | { kind: 'product'; product: Product; resolved: ResolvedCatalogProduct }
  | { kind: 'combo'; combo: Combo; cmv: number };

export interface CatalogDetailsModalProps {
  target: DetailsModalTarget | null;
  ingredients: Ingredient[];
  products: Product[];
  getIngredientRealCost: (ing: Ingredient) => number;
  onClose: () => void;
  onEditProduct: (prod: Product) => void;
  onEditCombo: (combo: Combo) => void;
}

const renderChannelIcon = (key: string) => {
  switch (key) {
    case 'ifood':
      return <IFoodLogo className="w-5 h-5 shrink-0" />;
    case 'ifoodHits':
      return <Zap size={15} className="text-orange-600 shrink-0" />;
    case 'food99':
      return <Food99Logo className="w-5 h-5 shrink-0" />;
    case 'keeta':
      return <KeetaLogo className="w-5 h-5 shrink-0" />;
    default:
      return <Store size={15} className="text-[#0f5261] dark:text-teal-300 shrink-0" />;
  }
};

export const CatalogDetailsModal: React.FC<CatalogDetailsModalProps> = ({
  target,
  ingredients,
  products,
  getIngredientRealCost,
  onClose,
  onEditProduct,
  onEditCombo,
}) => {
  useEffect(() => {
    if (!target) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [target, onClose]);

  if (!target) return null;

  const isProduct = target.kind === 'product';
  const item = isProduct ? target.product : target.combo;
  const photo = resolveCatalogPhoto(item);
  const practicedPrices = resolveProductPracticedPrices(item);
  const channels = resolveChannelDisplaySlots(practicedPrices);
  const unitCmv = isProduct
    ? target.resolved.cost.hasValidCost
      ? target.resolved.cost.unitCmv
      : null
    : target.cmv > 0
    ? target.cmv
    : null;
  const storePrice = practicedPrices.loja.practicedPrice;
  const cmvPercent =
    unitCmv !== null && storePrice !== null && storePrice > 0
      ? (unitCmv / storePrice) * 100
      : null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 border border-[#cfe2e8] dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[#e2edf0] dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-xl bg-[#f2f8fa] dark:bg-slate-800 border border-[#cfe2e8] dark:border-slate-700 overflow-hidden flex items-center justify-center shrink-0">
              {photo.hasPhoto && photo.photoUrl ? (
                <img
                  src={photo.photoUrl}
                  alt={item.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : isProduct ? (
                <ImageIcon size={20} className="text-slate-400" />
              ) : (
                <Layers size={20} className="text-violet-600" />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="text-lg font-bold text-[#0f2e38] dark:text-white truncate">
                {item.name}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isProduct
                  ? `${target.resolved.category.categoryName} · ${resolveCompositionModeLabel(target.resolved.compositionMode).label} · ${resolveProductStatusDisplay(target.resolved).label}`
                  : `${item.category || 'Combos'} · Combo comercial`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar detalhes"
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* CMV e Canais */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="rounded-xl bg-[#f0f7fa] dark:bg-slate-800/70 border border-[#d6e7ee] dark:border-slate-700 p-3">
              <span className="text-xs text-slate-500 dark:text-slate-400 block">
                CMV oficial
              </span>
              <span className="text-base font-bold text-[#0f2e38] dark:text-white tabular-nums block">
                {unitCmv !== null ? formatMoney(unitCmv) : 'Pendente'}
              </span>
              {cmvPercent !== null && (
                <span className="text-xs text-[#0f5261] dark:text-teal-300 tabular-nums">
                  {formatPercent(cmvPercent)} da loja
                </span>
              )}
            </div>

            {channels.map((ch) => (
              <div
                key={ch.key}
                className="rounded-xl bg-[#f9fcfd] dark:bg-slate-800/40 border border-[#e2edf0] dark:border-slate-800 p-3"
              >
                <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                  {renderChannelIcon(ch.key)}
                  <span className="truncate">{ch.label}</span>
                </div>
                <span className="text-sm font-bold text-[#0f2e38] dark:text-white tabular-nums block mt-1">
                  {ch.isConfigured && ch.practicedPrice !== null
                    ? formatMoney(ch.practicedPrice)
                    : 'Sem preço'}
                </span>
                {ch.referenceNote && ch.referencePrice !== null && (
                  <span className="text-[11px] text-slate-500 tabular-nums block">
                    Ref. iFood: {formatMoney(ch.referencePrice)}
                  </span>
                )}
              </div>
            ))}
          </div>

          {/* Alertas de integridade (somente produto) */}
          {isProduct &&
            (target.resolved.integrity.blockingIssues.length > 0 ||
              target.resolved.integrity.warnings.length > 0) && (
              <div className="space-y-2">
                {target.resolved.integrity.blockingIssues.map((msg, idx) => (
                  <div
                    key={`b_${idx}`}
                    className="rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2"
                  >
                    <AlertTriangle size={14} className="shrink-0" />
                    <span>{msg}</span>
                  </div>
                ))}
                {target.resolved.integrity.warnings.map((msg, idx) => (
                  <div
                    key={`w_${idx}`}
                    className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2"
                  >
                    <Info size={14} className="shrink-0" />
                    <span>{msg}</span>
                  </div>
                ))}
              </div>
            )}

          {/* Composição do produto com ficha */}
          {isProduct &&
            target.resolved.compositionMode === 'with_ficha' &&
            (target.product.ingredients || []).length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-[#0f2e38] dark:text-white">
                  Ingredientes da ficha técnica
                  {target.resolved.yield.hasExplicitYield && (
                    <span className="font-normal text-slate-500 ml-1">
                      · rendimento {target.resolved.yield.yieldQuantity}
                      {target.resolved.yield.yieldUnit
                        ? ` ${target.resolved.yield.yieldUnit}`
                        : ''}
                    </span>
                  )}
                </h4>
                <div className="border border-[#e2edf0] dark:border-slate-800 rounded-xl overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#f2f8fa] dark:bg-slate-800/80 text-slate-600 dark:text-slate-300">
                      <tr>
                        <th className="px-3 py-2 font-semibold">Insumo</th>
                        <th className="px-3 py-2 font-semibold text-center">Qtd.</th>
                        <th className="px-3 py-2 font-semibold text-right">Subtotal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#edf3f5] dark:divide-slate-800">
                      {(target.product.ingredients || []).map((ri, idx) => {
                        const ing = ingredients.find((i) => i.id === ri.ingredientId);
                        if (!ing) {
                          return (
                            <tr key={idx}>
                              <td colSpan={3} className="px-3 py-2 text-rose-600">
                                Insumo ausente ({ri.ingredientId})
                              </td>
                            </tr>
                          );
                        }
                        const line = computeRecipeLineSubtotal({
                          item: ri,
                          ingredient: ing,
                          unitCost: getIngredientRealCost(ing),
                          productYield: target.product,
                        });
                        return (
                          <tr key={idx}>
                            <td className="px-3 py-2 text-[#0f2e38] dark:text-slate-100">
                              {ing.name}
                            </td>
                            <td className="px-3 py-2 text-center tabular-nums text-slate-600 dark:text-slate-300">
                              {ri.quantity} {line.displayUnit}
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums font-semibold">
                              {line.subtotal !== null ? formatMoney(line.subtotal) : '—'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

          {/* Itens do combo */}
          {!isProduct && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-[#0f2e38] dark:text-white">
                Itens incluídos no combo
              </h4>
              <div className="border border-[#e2edf0] dark:border-slate-800 rounded-xl divide-y divide-[#edf3f5] dark:divide-slate-800">
                {(target.combo.items || []).map((ci, idx) => {
                  const linked = products.find((p) => p.id === ci.productId);
                  return (
                    <div
                      key={idx}
                      className="px-3.5 py-2.5 flex items-center justify-between text-xs"
                    >
                      <span className="font-medium text-[#0f2e38] dark:text-slate-100">
                        {linked?.name || `Produto (${ci.productId})`}
                      </span>
                      <span className="tabular-nums text-slate-500">
                        {ci.quantity}x
                      </span>
                    </div>
                  );
                })}
                {(!target.combo.items || target.combo.items.length === 0) && (
                  <p className="px-3.5 py-4 text-xs text-slate-500 text-center">
                    Nenhum item vinculado a este combo.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Notas */}
          {isProduct && (target.product.prepNotes || target.product.notes) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {target.product.prepNotes && (
                <div className="rounded-xl bg-[#f7fbfc] dark:bg-slate-800/50 border border-[#e2edf0] dark:border-slate-800 p-3">
                  <span className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Observações de preparo
                  </span>
                  <p className="text-slate-600 dark:text-slate-400">
                    {target.product.prepNotes}
                  </p>
                </div>
              )}
              {target.product.notes && (
                <div className="rounded-xl bg-[#f7fbfc] dark:bg-slate-800/50 border border-[#e2edf0] dark:border-slate-800 p-3">
                  <span className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Anotações internas
                  </span>
                  <p className="text-slate-600 dark:text-slate-400">
                    {target.product.notes}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="px-5 py-4 border-t border-[#e2edf0] dark:border-slate-800 flex justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
          >
            Fechar
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              if (isProduct) {
                onEditProduct(target.product);
              } else {
                onEditCombo(target.combo);
              }
            }}
            className="px-4 py-2 rounded-xl bg-[#0f5261] hover:bg-[#0b3e4a] text-white text-xs font-semibold cursor-pointer"
          >
            {isProduct ? 'Editar produto' : 'Editar na Precificação'}
          </button>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// Modal: Confirmação Segura de Exclusão (Produto / Combo / Categoria)
// ============================================================================

export interface ConfirmDeleteModalProps {
  isOpen: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDeleteModal: React.FC<ConfirmDeleteModalProps> = ({
  isOpen,
  title,
  description,
  confirmLabel = 'Confirmar exclusão',
  onConfirm,
  onCancel,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onCancel]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        data-testid="catalog-confirm-delete-modal"
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 border border-[#cfe2e8] dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4"
      >
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
            <AlertTriangle size={20} />
          </div>
          <div className="min-w-0 space-y-1">
            <h3 className="text-base font-bold text-[#0f2e38] dark:text-white">{title}</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {description}
            </p>
          </div>
        </div>
        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-xl border border-[#cfe2e8] dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            data-testid="catalog-confirm-delete-btn"
            onClick={onConfirm}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// Modal: Renomear Produtos em Lote (Central de Nomes)
// ============================================================================

export interface BulkRenameModalProps {
  isOpen: boolean;
  products: Product[];
  menuCategories: MenuCategory[];
  onClose: () => void;
  onSaveNames: (updates: Array<{ id: string; name: string }>) => void;
}

export const BulkRenameModal: React.FC<BulkRenameModalProps> = ({
  isOpen,
  products,
  menuCategories,
  onClose,
  onSaveNames,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [editedNames, setEditedNames] = useState<Record<string, string>>({});
  const [isConfirmingSave, setIsConfirmingSave] = useState(false);
  const [showUnsavedConfirm, setShowUnsavedConfirm] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const initial: Record<string, string> = {};
    (products || []).forEach((p) => {
      initial[p.id] = p.name;
    });
    setEditedNames(initial);
    setSearchTerm('');
    setIsConfirmingSave(false);
    setShowUnsavedConfirm(false);
  }, [isOpen, products]);

  const modifiedList = React.useMemo(() => {
    return (products || [])
      .map((product) => {
        const raw = editedNames[product.id];
        const nextName = (raw ?? product.name).trim();
        return { product, newName: nextName };
      })
      .filter(({ product, newName }) => newName !== '' && newName !== product.name);
  }, [products, editedNames]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (isConfirmingSave) {
        setIsConfirmingSave(false);
      } else if (showUnsavedConfirm) {
        setShowUnsavedConfirm(false);
      } else if (modifiedList.length > 0) {
        setShowUnsavedConfirm(true);
      } else {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, isConfirmingSave, showUnsavedConfirm, modifiedList.length, onClose]);

  const groupedEntries = React.useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    const catMap = new Map<string, string>();
    (menuCategories || []).forEach((c) => catMap.set(c.id, c.name));

    const groups: Record<string, Product[]> = {};
    (products || []).forEach((prod) => {
      const catName =
        (prod.categoryId && catMap.get(prod.categoryId)) ||
        prod.category ||
        'Sem Categoria';
      const draftName = editedNames[prod.id] ?? prod.name;
      if (
        term &&
        !prod.name.toLowerCase().includes(term) &&
        !draftName.toLowerCase().includes(term) &&
        !catName.toLowerCase().includes(term)
      ) {
        return;
      }
      if (!groups[catName]) groups[catName] = [];
      groups[catName].push(prod);
    });

    const catOrder = new Map<string, number>();
    (menuCategories || []).forEach((c) => catOrder.set(c.name, c.order));

    return Object.entries(groups)
      .sort(([a], [b]) => (catOrder.get(a) ?? 999) - (catOrder.get(b) ?? 999))
      .map(([catName, prods]) => ({
        catName,
        prods: prods.sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
      }));
  }, [products, menuCategories, editedNames, searchTerm]);

  if (!isOpen) return null;

  const handleRequestClose = () => {
    if (modifiedList.length > 0) {
      setShowUnsavedConfirm(true);
    } else {
      onClose();
    }
  };

  const handleSaveAll = () => {
    if (modifiedList.length > 0) {
      onSaveNames(modifiedList.map(({ product, newName }) => ({ id: product.id, name: newName })));
    }
    setIsConfirmingSave(false);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      onClick={handleRequestClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        data-testid="catalog-bulk-rename-modal"
        onClick={(e) => e.stopPropagation()}
        className="relative bg-white dark:bg-slate-900 border border-[#cfe2e8] dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[#e2edf0] dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center shrink-0">
              <Edit3 size={18} />
            </div>
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-bold text-[#0f2e38] dark:text-white truncate">
                Renomear Produtos
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Central de nomes — alterações refletem automaticamente em todas as telas do sistema.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleRequestClose}
            aria-label="Fechar modal"
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="px-5 py-3.5 border-b border-[#e2edf0] dark:border-slate-800 bg-[#f7fbfc] dark:bg-slate-900/60 flex flex-col sm:flex-row sm:items-center gap-3 shrink-0">
          <div className="flex items-center gap-2 flex-1 bg-white dark:bg-slate-800 border border-[#cfe2e8] dark:border-slate-700 rounded-xl px-3 py-2">
            <Search size={15} className="text-slate-400 shrink-0" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar produto ou categoria..."
              className="flex-1 bg-transparent text-sm text-[#0f2e38] dark:text-white outline-none min-w-0"
            />
          </div>
          <div className="flex items-center gap-2 shrink-0 text-xs">
            <span className="font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
              {modifiedList.length > 0
                ? `${modifiedList.length} ${modifiedList.length === 1 ? 'alterado' : 'alterados'}`
                : `${products.length} cadastrados`}
            </span>
            {modifiedList.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const resetMap: Record<string, string> = {};
                  (products || []).forEach((p) => {
                    resetMap[p.id] = p.name;
                  });
                  setEditedNames(resetMap);
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
              >
                <RotateCcw size={12} />
                <span>Desfazer</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {groupedEntries.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-8">
              Nenhum produto encontrado para a busca informada.
            </p>
          ) : (
            groupedEntries.map(({ catName, prods }) => (
              <div key={catName} className="space-y-2">
                <div className="flex items-center justify-between border-b border-[#e2edf0] dark:border-slate-800 pb-1.5">
                  <h4 className="text-xs font-bold text-[#0f5261] dark:text-teal-300 uppercase tracking-wide">
                    {catName}
                  </h4>
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {prods.length} {prods.length === 1 ? 'item' : 'itens'}
                  </span>
                </div>
                <div className="space-y-2">
                  {prods.map((prod) => {
                    const currentVal = editedNames[prod.id] ?? prod.name;
                    const isModified = currentVal.trim() !== '' && currentVal.trim() !== prod.name;
                    return (
                      <div
                        key={prod.id}
                        className={`rounded-xl border p-3 transition-colors ${
                          isModified
                            ? 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-300 dark:border-amber-700/60'
                            : 'bg-[#f9fcfd] dark:bg-slate-800/40 border-[#e2edf0] dark:border-slate-800'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={currentVal}
                            onChange={(e) =>
                              setEditedNames((prev) => ({ ...prev, [prod.id]: e.target.value }))
                            }
                            aria-label={`Renomear ${prod.name}`}
                            className="flex-1 bg-white dark:bg-slate-900 border border-[#cfe2e8] dark:border-slate-700 rounded-lg px-3 py-2 text-sm font-medium text-[#0f2e38] dark:text-white outline-none focus:border-amber-500"
                          />
                          {isModified && (
                            <button
                              type="button"
                              onClick={() =>
                                setEditedNames((prev) => ({ ...prev, [prod.id]: prod.name }))
                              }
                              title="Desfazer alteração deste item"
                              className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                            >
                              <RotateCcw size={14} />
                            </button>
                          )}
                        </div>
                        {isModified && (
                          <div className="flex items-center gap-1.5 mt-1.5 text-[11px] text-amber-800 dark:text-amber-300">
                            <span className="line-through text-slate-400 truncate max-w-[180px]">
                              {prod.name}
                            </span>
                            <ArrowRight size={11} className="shrink-0" />
                            <span className="font-semibold truncate">{currentVal.trim()}</span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="px-5 py-4 border-t border-[#e2edf0] dark:border-slate-800 bg-[#f7fbfc] dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {modifiedList.length > 0
              ? `${modifiedList.length} ${modifiedList.length === 1 ? 'produto será atualizado' : 'produtos serão atualizados'}.`
              : 'Edite o nome de qualquer produto para salvar em lote.'}
          </span>
          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={handleRequestClose}
              className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl border border-[#cfe2e8] dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={modifiedList.length === 0}
              onClick={() => setIsConfirmingSave(true)}
              className="flex-1 sm:flex-none px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <CheckCircle2 size={15} />
              <span>Salvar alterações ({modifiedList.length})</span>
            </button>
          </div>
        </div>

        {isConfirmingSave && (
          <div className="absolute inset-0 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 z-20">
            <div className="bg-white dark:bg-slate-900 border border-[#cfe2e8] dark:border-slate-700 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <AlertTriangle size={20} />
                </div>
                <div>
                  <h4 className="text-base font-bold text-[#0f2e38] dark:text-white">
                    Confirmar renomeação em lote?
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Os novos nomes serão atualizados imediatamente em Precificação, Combos, Lucro Atual e Relatórios.
                  </p>
                </div>
              </div>
              <div className="max-h-40 overflow-y-auto space-y-1.5 rounded-xl border border-[#e2edf0] dark:border-slate-800 bg-[#f7fbfc] dark:bg-slate-950/40 p-2.5">
                {modifiedList.map(({ product, newName }) => (
                  <div key={product.id} className="flex items-center justify-between gap-2 text-xs">
                    <span className="line-through text-slate-400 truncate">{product.name}</span>
                    <ArrowRight size={11} className="text-amber-500 shrink-0" />
                    <span className="font-semibold text-[#0f2e38] dark:text-white truncate">
                      {newName}
                    </span>
                  </div>
                ))}
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsConfirmingSave(false)}
                  className="px-4 py-2 rounded-xl border border-[#cfe2e8] dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Voltar
                </button>
                <button
                  type="button"
                  onClick={handleSaveAll}
                  className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 text-xs font-bold cursor-pointer"
                >
                  Confirmar e salvar
                </button>
              </div>
            </div>
          </div>
        )}

        {showUnsavedConfirm && (
          <div className="absolute inset-0 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 z-20">
            <div className="bg-white dark:bg-slate-900 border border-[#cfe2e8] dark:border-slate-700 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                  <AlertTriangle size={20} />
                </div>
                <div>
                  <h4 className="text-base font-bold text-[#0f2e38] dark:text-white">
                    Descartar alterações?
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Você tem {modifiedList.length}{' '}
                    {modifiedList.length === 1 ? 'alteração não salva' : 'alterações não salvas'}.
                  </p>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Descartar
                </button>
                <button
                  type="button"
                  onClick={() => setShowUnsavedConfirm(false)}
                  className="px-4 py-2 rounded-xl bg-[#0f5261] text-white text-xs font-semibold cursor-pointer"
                >
                  Continuar editando
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// Painel Inline: Gerenciamento Separado de Categorias (Aba Categorias do Cardápio)
// ============================================================================

export interface CategoriesPanelInlineProps {
  menuCategories: MenuCategory[];
  comboCategories: string[];
  productCountsByCategoryId: Record<string, number>;
  comboCountsByCategoryName: Record<string, number>;
  onAddMenuCategory: (name: string) => void;
  onUpdateMenuCategory: (id: string, name: string) => void;
  onRequestDeleteMenuCategory: (cat: MenuCategory) => void;
  onReorderMenuCategory: (id: string, direction: 'up' | 'down') => void;
  onAddComboCategory: (name: string) => void;
  onRenameComboCategory: (oldName: string, newName: string) => void;
  onRequestDeleteComboCategory: (name: string) => void;
}

export const CategoriesPanelInline: React.FC<CategoriesPanelInlineProps> = ({
  menuCategories,
  comboCategories,
  productCountsByCategoryId,
  comboCountsByCategoryName,
  onAddMenuCategory,
  onUpdateMenuCategory,
  onRequestDeleteMenuCategory,
  onReorderMenuCategory,
  onAddComboCategory,
  onRenameComboCategory,
  onRequestDeleteComboCategory,
}) => {
  const [newProdCat, setNewProdCat] = useState('');
  const [newComboCat, setNewComboCat] = useState('');
  const [editingProdId, setEditingProdId] = useState<string | null>(null);
  const [editingProdVal, setEditingProdVal] = useState('');
  const [editingComboName, setEditingComboName] = useState<string | null>(null);
  const [editingComboVal, setEditingComboVal] = useState('');

  const sortedMenu = [...(menuCategories || [])].sort((a, b) => a.order - b.order);

  const handleAddProdCat = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newProdCat.trim();
    if (!cleaned) return;
    onAddMenuCategory(cleaned);
    setNewProdCat('');
  };

  const handleAddComboCat = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newComboCat.trim();
    if (!cleaned) return;
    onAddComboCategory(cleaned);
    setNewComboCat('');
  };

  return (
    <section
      data-testid="catalog-categories-panel"
      aria-label="Gerenciamento de categorias de produtos e combos"
      className="grid grid-cols-1 lg:grid-cols-2 gap-4"
    >
      {/* Coluna 1: Categorias de Produtos (menuCategories) */}
      <div className="bg-white dark:bg-slate-900 border border-[#cfe2e8] dark:border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#eef6f8] dark:bg-teal-950/40 text-[#0f5261] dark:text-teal-300 flex items-center justify-center shrink-0">
              <Tag size={17} />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-[#0f2e38] dark:text-white">
                Categorias de Produtos ({sortedMenu.length})
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Organiza produtos com e sem ficha técnica (separadas dos combos).
              </p>
            </div>
          </div>
          <ContextualHelp
            title={CATALOG_HELP_TEXTS.btnNewCategory.title}
            text={CATALOG_HELP_TEXTS.btnNewCategory.text}
            size="sm"
          />
        </div>

        <form onSubmit={handleAddProdCat} className="flex gap-2">
          <input
            type="text"
            value={newProdCat}
            onChange={(e) => setNewProdCat(e.target.value)}
            placeholder="Nova categoria de produto..."
            className="flex-1 bg-[#f7fbfc] dark:bg-slate-800 border border-[#cfe2e8] dark:border-slate-700 text-[#0f2e38] dark:text-white rounded-xl px-3 py-2 text-sm outline-none focus:border-[#0f5261]"
          />
          <button
            type="submit"
            className="px-3.5 py-2 rounded-xl bg-[#0f5261] hover:bg-[#0b3e4a] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus size={14} />
            <span>Adicionar</span>
          </button>
        </form>

        <div className="space-y-2">
          {sortedMenu.map((cat, idx) => (
            <div
              key={cat.id}
              className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-[#e2edf0] dark:border-slate-800 bg-[#f9fcfd] dark:bg-slate-800/40"
            >
              {editingProdId === cat.id ? (
                <div className="flex-1 flex items-center gap-2">
                  <input
                    type="text"
                    value={editingProdVal}
                    onChange={(e) => setEditingProdVal(e.target.value)}
                    className="flex-1 bg-white dark:bg-slate-900 border border-[#0f5261] rounded-lg px-2.5 py-1.5 text-sm outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (editingProdVal.trim()) {
                        onUpdateMenuCategory(cat.id, editingProdVal.trim());
                      }
                      setEditingProdId(null);
                    }}
                    className="p-1.5 rounded-lg bg-[#0f5261] text-white cursor-pointer"
                    aria-label="Salvar categoria de produto"
                  >
                    <Check size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingProdId(null)}
                    className="p-1.5 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                    aria-label="Cancelar edição"
                  >
                    <X size={14} />
                  </button>
                </div>
              ) : (
                <>
                  <div className="min-w-0">
                    <span className="text-sm font-medium text-[#0f2e38] dark:text-slate-100 block truncate">
                      {cat.name}
                    </span>
                    <span className="text-[11px] text-slate-500 tabular-nums">
                      {productCountsByCategoryId[cat.id] || 0}{' '}
                      {(productCountsByCategoryId[cat.id] || 0) === 1 ? 'produto' : 'produtos'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => onReorderMenuCategory(cat.id, 'up')}
                      className="p-1 rounded-lg text-slate-400 hover:text-[#0f5261] disabled:opacity-30 cursor-pointer"
                      aria-label={`Subir ${cat.name}`}
                    >
                      <ChevronUp size={14} />
                    </button>
                    <button
                      type="button"
                      disabled={idx === sortedMenu.length - 1}
                      onClick={() => onReorderMenuCategory(cat.id, 'down')}
                      className="p-1 rounded-lg text-slate-400 hover:text-[#0f5261] disabled:opacity-30 cursor-pointer"
                      aria-label={`Descer ${cat.name}`}
                    >
                      <ChevronDown size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingProdId(cat.id);
                        setEditingProdVal(cat.name);
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-[#0f5261] cursor-pointer"
                      aria-label={`Renomear ${cat.name}`}
                    >
                      <Edit2 size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRequestDeleteMenuCategory(cat)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                      aria-label={`Excluir ${cat.name}`}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </>
              )}
            </div>
          ))}
          {sortedMenu.length === 0 && (
            <p className="text-xs text-slate-500 text-center py-6">
              Nenhuma categoria de produto cadastrada ainda.
            </p>
          )}
        </div>
      </div>

      {/* Coluna 2: Categorias de Combos (comboCategories) */}
      <div className="bg-white dark:bg-slate-900 border border-[#d6c9f0] dark:border-violet-900/50 rounded-2xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#f6f3fe] dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 flex items-center justify-center shrink-0">
              <Layers size={17} />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-[#0f2e38] dark:text-white">
                Categorias de Combos ({comboCategories.length})
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Estrutura própria para agrupar combos comerciais sem afetar produtos.
              </p>
            </div>
          </div>
          <ContextualHelp
            title={CATALOG_HELP_TEXTS.btnManageComboCategories.title}
            text={CATALOG_HELP_TEXTS.btnManageComboCategories.text}
            size="sm"
          />
        </div>

        <form onSubmit={handleAddComboCat} className="flex gap-2">
          <input
            type="text"
            value={newComboCat}
            onChange={(e) => setNewComboCat(e.target.value)}
            placeholder="Nova categoria de combo..."
            className="flex-1 bg-[#f7fbfc] dark:bg-slate-800 border border-[#d6c9f0] dark:border-violet-800/70 text-[#0f2e38] dark:text-white rounded-xl px-3 py-2 text-sm outline-none focus:border-violet-600"
          />
          <button
            type="submit"
            className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#a855f7] to-[#c026d3] hover:from-[#9333ea] hover:to-[#a21caf] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus size={14} />
            <span>Adicionar</span>
          </button>
        </form>

        <div className="space-y-2">
          {comboCategories.map((catName) => (
            <div
              key={catName}
              className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-[#ece6f8] dark:border-slate-800 bg-[#fbfaff] dark:bg-slate-800/40"
            >
              {editingComboName === catName ? (
                <div className="flex-1 flex items-center gap-2">
                  <input
                    type="text"
                    value={editingComboVal}
                    onChange={(e) => setEditingComboVal(e.target.value)}
                    className="flex-1 bg-white dark:bg-slate-900 border border-violet-600 rounded-lg px-2.5 py-1.5 text-sm outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (editingComboVal.trim()) {
                        onRenameComboCategory(catName, editingComboVal.trim());
                      }
                      setEditingComboName(null);
                    }}
                    className="p-1.5 rounded-lg bg-violet-600 text-white cursor-pointer"
                    aria-label="Salvar categoria de combo"
                  >
                    <Check size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingComboName(null)}
                    className="p-1.5 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                    aria-label="Cancelar edição"
                  >
                    <X size={14} />
                  </button>
                </div>
              ) : (
                <>
                  <div className="min-w-0">
                    <span className="text-sm font-medium text-[#0f2e38] dark:text-slate-100 block truncate">
                      {catName}
                    </span>
                    <span className="text-[11px] text-slate-500 tabular-nums">
                      {comboCountsByCategoryName[catName] || 0}{' '}
                      {(comboCountsByCategoryName[catName] || 0) === 1 ? 'combo' : 'combos'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingComboName(catName);
                        setEditingComboVal(catName);
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-violet-700 cursor-pointer"
                      aria-label={`Renomear categoria de combo ${catName}`}
                    >
                      <Edit2 size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRequestDeleteComboCategory(catName)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                      aria-label={`Excluir categoria de combo ${catName}`}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </>
              )}
            </div>
          ))}
          {comboCategories.length === 0 && (
            <p className="text-xs text-slate-500 text-center py-6">
              Nenhuma categoria de combo cadastrada ainda.
            </p>
          )}
        </div>
      </div>
    </section>
  );
};

