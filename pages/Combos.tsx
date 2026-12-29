
import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
/* Fixed: Added missing ChefHat import from lucide-react */
import { 
  Plus, Trash, Edit2, Copy, ShoppingBag, X, AlertTriangle, HelpCircle, 
  ChefHat, Package, ListChecks, TrendingUp, ArrowRight, ChevronUp, ChevronDown,
  Calculator, Settings
} from 'lucide-react';
import { Combo, ComboItem, ComboPackagingDeductionMode } from '../types';
import { ESSENTIAL_COMBO_CATEGORIES, formatMoney, formatPercent } from '../constants';
import { IFoodLogo, Food99Logo, KeetaLogo } from '../components/PlatformLogos';
import { ExportReportButton } from '../components/ExportReportButton';
import { exportCombosReport } from '../utils/pdfExport';
import { ContextualHelp } from '../components/pricing/ContextualHelp';
import { ComboSimulatorModal } from '../components/pricing/ComboSimulatorModal';
import { PricingChannelKey } from '../components/pricing/pricingCalc';
import {
  calculateComboCmvBreakdown,
  calculateComboLegacyPrices,
  resolveComboProfitMargin,
} from '../components/pricing/comboPricingAdapter';

import { PlatformDefaultsModal } from '../components/pricing/PlatformDefaultsModal';
import { COMBO_BULK_COLUMNS, applyComboBulkValue } from '../utils/comboBulkPricing';

export interface CombosWorkspaceProps {
  embeddedInPricing?: boolean;
  onOpenGlobalConfig?: () => void;
  initialComboEditId?: string | null;
  onInitialComboEditConsumed?: () => void;
}

export const cloneComboItems = (items?: ComboItem[]): ComboItem[] =>
  Array.isArray(items) ? items.map((item) => ({ ...item })) : [];

export const findComboById = (
  combos: Combo[] | undefined | null,
  comboId?: string | null
): Combo | null => {
  if (!Array.isArray(combos) || typeof comboId !== 'string') return null;
  const normalizedId = comboId.trim();
  if (!normalizedId) return null;
  return combos.find((combo) => combo.id === normalizedId) ?? null;
};

const categoryColors = [
  'blue', 'green', 'purple', 'orange', 'cyan', 'pink', 'rose', 'fuchsia', 'indigo', 'teal', 'emerald', 'amber'
];

const getCategoryColor = (catName: string, globalCategories: string[]) => {
  let idx = globalCategories.indexOf(catName);
  if (idx === -1) {
    let hash = 0;
    for (let i = 0; i < catName.length; i++) {
      hash = catName.charCodeAt(i) + ((hash << 5) - hash);
    }
    idx = Math.abs(hash);
  }
  return categoryColors[idx % categoryColors.length];
};

const getColorClasses = (color: string) => {
  const map: Record<string, { bg: string, text: string, border: string, lightBg: string, highlight: string, tagText: string, indicator: string }> = {
    blue: { bg: 'bg-blue-600', text: 'text-white', border: 'border-blue-200 dark:border-blue-900', lightBg: 'bg-blue-100 dark:bg-blue-900/40', highlight: 'text-blue-600 dark:text-blue-400', tagText: 'text-blue-800 dark:text-blue-100', indicator: 'bg-blue-500' },
    green: { bg: 'bg-green-600', text: 'text-white', border: 'border-green-200 dark:border-green-900', lightBg: 'bg-green-100 dark:bg-green-900/40', highlight: 'text-green-600 dark:text-green-400', tagText: 'text-green-800 dark:text-green-100', indicator: 'bg-green-500' },
    purple: { bg: 'bg-purple-600', text: 'text-white', border: 'border-purple-200 dark:border-purple-900', lightBg: 'bg-purple-100 dark:bg-purple-900/40', highlight: 'text-purple-600 dark:text-purple-400', tagText: 'text-purple-800 dark:text-purple-100', indicator: 'bg-purple-500' },
    orange: { bg: 'bg-orange-600', text: 'text-white', border: 'border-orange-200 dark:border-orange-900', lightBg: 'bg-orange-100 dark:bg-orange-900/40', highlight: 'text-orange-600 dark:text-orange-400', tagText: 'text-orange-800 dark:text-orange-100', indicator: 'bg-orange-500' },
    cyan: { bg: 'bg-cyan-600', text: 'text-white', border: 'border-cyan-200 dark:border-cyan-900', lightBg: 'bg-cyan-100 dark:bg-cyan-900/40', highlight: 'text-cyan-600 dark:text-cyan-400', tagText: 'text-cyan-800 dark:text-cyan-100', indicator: 'bg-cyan-500' },
    pink: { bg: 'bg-pink-600', text: 'text-white', border: 'border-pink-200 dark:border-pink-900', lightBg: 'bg-pink-100 dark:bg-pink-900/40', highlight: 'text-pink-600 dark:text-pink-400', tagText: 'text-pink-800 dark:text-pink-100', indicator: 'bg-pink-500' },
    rose: { bg: 'bg-rose-600', text: 'text-white', border: 'border-rose-200 dark:border-rose-900', lightBg: 'bg-rose-100 dark:bg-rose-900/40', highlight: 'text-rose-600 dark:text-rose-400', tagText: 'text-rose-800 dark:text-rose-100', indicator: 'bg-rose-500' },
    fuchsia: { bg: 'bg-fuchsia-600', text: 'text-white', border: 'border-fuchsia-200 dark:border-fuchsia-900', lightBg: 'bg-fuchsia-100 dark:bg-fuchsia-900/40', highlight: 'text-fuchsia-600 dark:text-fuchsia-400', tagText: 'text-fuchsia-800 dark:text-fuchsia-100', indicator: 'bg-fuchsia-500' },
    indigo: { bg: 'bg-indigo-600', text: 'text-white', border: 'border-indigo-200 dark:border-indigo-900', lightBg: 'bg-indigo-100 dark:bg-indigo-900/40', highlight: 'text-indigo-600 dark:text-indigo-400', tagText: 'text-indigo-800 dark:text-indigo-100', indicator: 'bg-indigo-500' },
    teal: { bg: 'bg-teal-600', text: 'text-white', border: 'border-teal-200 dark:border-teal-900', lightBg: 'bg-teal-100 dark:bg-teal-900/40', highlight: 'text-teal-600 dark:text-teal-400', tagText: 'text-teal-800 dark:text-teal-100', indicator: 'bg-teal-500' },
    emerald: { bg: 'bg-emerald-600', text: 'text-white', border: 'border-emerald-200 dark:border-emerald-900', lightBg: 'bg-emerald-100 dark:bg-emerald-900/40', highlight: 'text-emerald-600 dark:text-emerald-400', tagText: 'text-emerald-800 dark:text-emerald-100', indicator: 'bg-emerald-500' },
    amber: { bg: 'bg-amber-600', text: 'text-white', border: 'border-amber-200 dark:border-amber-900', lightBg: 'bg-amber-100 dark:bg-amber-900/40', highlight: 'text-amber-600 dark:text-amber-400', tagText: 'text-amber-800 dark:text-amber-100', indicator: 'bg-amber-500' },
  };
  return map[color] || map.blue;
};

export const CombosWorkspace: React.FC<CombosWorkspaceProps> = ({
  embeddedInPricing = false,
  onOpenGlobalConfig,
  initialComboEditId = null,
  onInitialComboEditConsumed,
}) => {
  const { 
    combos, 
    products, 
    ingredients,
    ingredientCategories,
    getIngredientRealCost,
    getProductCMV, 
    getComboCMV,
    cfi,
    calculateTotalCfiPercent, 
    platformConfig,
    addCombo,
    updateCombo,
    bulkUpdateCombosPricing,
    deleteCombo,
    comboCategories = ['Padrão', 'Dados Importados'],
    addComboCategory,
    renameComboCategory,
    deleteComboCategory,
    reorderComboCategory,
    defaultProductProfitMargin,
    defaultComboProfitMargin,
    updateDefaultMargins,
    updatePlatformConfig,
    storeInfo
  } = useApp();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [showStandaloneGlobalModal, setShowStandaloneGlobalModal] = useState(false);
  const [simulatorComboId, setSimulatorComboId] = useState<string | null>(null);
  const [comboBulkKey, setComboBulkKey] = useState<string>('profitMargin');
  const [comboBulkValue, setComboBulkValue] = useState('');
  const [comboBulkMsg, setComboBulkMsg] = useState('');
  const [simulatorInitialChannel, setSimulatorInitialChannel] = useState<PricingChannelKey>('loja');

  // Form State
  const [selectedComboType, setSelectedComboType] = useState<'fixed' | 'free_choice' | 'boosted' | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [freeChoiceCount, setFreeChoiceCount] = useState<number>(2);
  const [fixedPriceStore, setFixedPriceStore] = useState<number>(0);
  const [profitMargin, setProfitMargin] = useState(defaultComboProfitMargin ?? 15); 
  const [items, setItems] = useState<ComboItem[]>([]);
  const [category, setCategory] = useState('Padrão');
  const [packagingDeductionMode, setPackagingDeductionMode] = useState<ComboPackagingDeductionMode>('keep_all');

  // Categories & Filtering State (fonte persistida por loja no GlobalState)
  const [newCategoryName, setNewCategoryName] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedViewCategory, setSelectedViewCategory] = useState<string>('Todos');

  // Gestão de Categorias via Modal
  const [isManageCategoriesOpen, setIsManageCategoriesOpen] = useState(false);
  const [editingCategoryIndex, setEditingCategoryIndex] = useState<number | null>(null);
  const [editingCategoryName, setEditingCategoryName] = useState('');

  const handleRenameCategory = (index: number, newName: string) => {
    const oldName = comboCategories[index];
    const cleanedNewName = newName.trim();
    if (!cleanedNewName || cleanedNewName === oldName) return;

    if (comboCategories.includes(cleanedNewName) && cleanedNewName !== oldName) {
      alert("Já existe uma categoria com este nome.");
      return;
    }

    renameComboCategory(oldName, cleanedNewName);
    
    // Se a visualização atual for a categoria antiga, move para a nova
    if (selectedViewCategory === oldName) {
      setSelectedViewCategory(cleanedNewName);
    }
    
    setEditingCategoryIndex(null);
  };

  const handleDeleteCategory = (index: number) => {
    const categoryToDelete = comboCategories[index];
    if (ESSENTIAL_COMBO_CATEGORIES.includes(categoryToDelete)) {
      alert("As categorias 'Padrão' e 'Dados Importados' são necessárias para o sistema e não podem ser excluídas.");
      return;
    }

    if (window.confirm(`Tem certeza que deseja excluir a categoria "${categoryToDelete}"? Todos os combos nela serão movidos para a categoria "Padrão".`)) {
      deleteComboCategory(categoryToDelete);
      
      // Se a visualização atual for a categoria deletada, volta para 'Todos'
      if (selectedViewCategory === categoryToDelete) {
        setSelectedViewCategory('Todos');
      }
    }
  };

  // Marketplace State
  const [ifoodFee, setIfoodFee] = useState(0);
  const [ifoodDelivery, setIfoodDelivery] = useState(0);
  const [ifoodCoupon, setIfoodCoupon] = useState(0);
  
  const [food99Fee, setFood99Fee] = useState(0);
  const [food99Delivery, setFood99Delivery] = useState(0);
  const [food99Coupon, setFood99Coupon] = useState(0);

  const [keetaFee, setKeetaFee] = useState(0);
  const [keetaDelivery, setKeetaDelivery] = useState(0);
  const [keetaCoupon, setKeetaCoupon] = useState(0);

  const [ciVal, setCiVal] = useState(0);

  const handleMoveCategory = (categoryName: string, direction: -1 | 1) => {
    reorderComboCategory(categoryName, direction);
  };

  const handleMoveComboOrder = (comboId: string, direction: -1 | 1, catCombos: Combo[]) => {
    const idx = catCombos.findIndex(c => c.id === comboId);
    if (idx === -1) return;
    const newIdx = idx + direction;
    if (newIdx < 0 || newIdx >= catCombos.length) return;
    
    const newVisualOrder = [...catCombos];
    const temp = newVisualOrder[idx];
    newVisualOrder[idx] = newVisualOrder[newIdx];
    newVisualOrder[newIdx] = temp;
    
    newVisualOrder.forEach((combo, index) => {
      if (combo.order !== index) {
        updateCombo(combo.id, { order: index });
      }
    });
  };
  const [customPackagingCost, setCustomPackagingCost] = useState(0);

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingId(null);
    setSelectedComboType(null);
  };

  // Body Scroll Lock & ESC Key
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isModalOpen) handleCloseModal();
    };

    if (isModalOpen) {
      document.body.style.overflow = 'hidden';
      window.addEventListener('keydown', handleEsc);
    } else {
      document.body.style.overflow = 'unset';
    }

    return () => {
      document.body.style.overflow = 'unset';
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isModalOpen]);

  // Calculated values for display
  const totalCfiPercent = calculateTotalCfiPercent();
  
  // Default Fees from Config (Rounded to avoid JS float precision issues like 12.100000000000001)
  const ifoodTotalFeeDefault = Math.round((platformConfig.ifood.fee + platformConfig.ifood.onlinePayment + platformConfig.ifood.anticipation) * 100) / 100;
  const food99TotalFeeDefault = Math.round((platformConfig.food99.fee + platformConfig.food99.onlinePayment + platformConfig.food99.anticipation) * 100) / 100;
  const keetaTotalFeeDefault = Math.round((platformConfig.keeta.fee + platformConfig.keeta.onlinePayment + platformConfig.keeta.anticipation) * 100) / 100;

  const handleOpenSimulator = (comboId: string, channel: PricingChannelKey = 'loja') => {
    setSimulatorInitialChannel(channel);
    setSimulatorComboId(comboId);
  };

  const handleOpenModal = (combo?: Combo) => {
    if (combo) {
      setSelectedComboType(combo.type || 'fixed');
      setEditingId(combo.id);
      setName(combo.name);
      setDescription(combo.description || '');
      setFreeChoiceCount(combo.freeChoiceCount || 2);
      setFixedPriceStore(combo.fixedPriceStore || 0);
      setCategory(combo.category || 'Padrão');
      setProfitMargin(resolveComboProfitMargin(combo, defaultComboProfitMargin));
      setItems(cloneComboItems(combo.items));
      setCustomPackagingCost(combo.customPackagingCost ?? 0);
      setPackagingDeductionMode(combo.packagingDeductionMode ?? 'keep_all');
      
      // Load saved values (with safe fallbacks for legacy combos)
      setIfoodFee(combo.ifoodFee ?? ifoodTotalFeeDefault);
      setIfoodDelivery(combo.ifoodDelivery ?? platformConfig.ifood.delivery);
      setIfoodCoupon(combo.ifoodCoupon ?? 0);
      setFood99Fee(combo.food99Fee ?? food99TotalFeeDefault);
      setFood99Delivery(combo.food99Delivery ?? platformConfig.food99.delivery);
      setFood99Coupon(combo.food99Coupon ?? 0);
      setKeetaFee(combo.keetaFee ?? keetaTotalFeeDefault);
      setKeetaDelivery(combo.keetaDelivery ?? 0);
      setKeetaCoupon(combo.keetaCoupon ?? 0);
      setCiVal(combo.ciValue ?? platformConfig.ifood.ciValue);
    } else {
      setSelectedComboType(null);
      setEditingId(null);
      setName('');
      setDescription('');
      setFreeChoiceCount(2);
      setFixedPriceStore(0);
      setCategory('Padrão');
      setProfitMargin(defaultComboProfitMargin ?? 15);
      setItems([]);
      setCustomPackagingCost(0);
      setPackagingDeductionMode('keep_all');
      
      // Load defaults
      setIfoodFee(ifoodTotalFeeDefault);
      setIfoodDelivery(platformConfig.ifood.delivery);
      setIfoodCoupon(0);
      setFood99Fee(food99TotalFeeDefault);
      setFood99Delivery(platformConfig.food99.delivery);
      setFood99Coupon(0);
      setKeetaFee(keetaTotalFeeDefault);
      setKeetaDelivery(0);
      setKeetaCoupon(0);
      setCiVal(platformConfig.ifood.ciValue);
    }
    setIsModalOpen(true);
  };

  // Abre diretamente o editor oficial quando navegado a partir do Cardápio com um comboId
  useEffect(() => {
    const normalizedId = typeof initialComboEditId === 'string' ? initialComboEditId.trim() : '';
    if (!normalizedId) return;

    const targetCombo = findComboById(combos, normalizedId);
    if (targetCombo) {
      handleOpenModal(targetCombo);
      onInitialComboEditConsumed?.();
      return;
    }

    if (Array.isArray(combos) && combos.length > 0) {
      onInitialComboEditConsumed?.();
    }
  }, [initialComboEditId, combos]);

  const addItem = () => {
    if (products.length > 0) {
      setItems((prev) => [...prev, { productId: products[0].id, quantity: 1 }]);
    }
  };

  const updateItem = (index: number, field: keyof ComboItem, value: any) => {
    setItems((prev) =>
      prev.map((item, i) => (i === index ? { ...item, [field]: value } : item))
    );
  };

  const removeItem = (index: number) => {
    setItems(items.filter((_, i) => i !== index));
  };

  // Calculations Logic - Centralized Adapter + Official Formula (Denominator)
  const calculateCombo = () => {
    const draftCombo: Combo = {
      id: editingId || 'draft',
      name: name || 'Novo Combo',
      description,
      category: category || 'Padrão',
      type: selectedComboType || 'fixed',
      items,
      freeChoiceCount,
      profitMargin,
      ifoodFee,
      food99Fee,
      keetaFee,
      ifoodDelivery,
      food99Delivery,
      keetaDelivery,
      ifoodCoupon,
      food99Coupon,
      keetaCoupon,
      ciValue: ciVal,
      customPackagingCost,
      fixedPriceStore,
      packagingDeductionMode,
    };

    const cmvBreakdown = calculateComboCmvBreakdown({
      combo: draftCombo,
      products: products || [],
      getProductCMV,
      ingredients,
      ingredientCategories,
      getIngredientRealCost,
      packagingDeductionMode,
    });

    const cmvCombo = cmvBreakdown.cmvFinal;
    const worstCaseCMV = cmvBreakdown.scenarios.itemsWorstCase;
    const bestCaseCMV = cmvBreakdown.scenarios.itemsBestCase;
    const avgCMV = cmvBreakdown.scenarios.itemsAverage;

    const prices = calculateComboLegacyPrices({
      cmv: cmvCombo,
      totalCfiPercent,
      profitMargin,
      fixedPriceStore,
      ifoodFee,
      ifoodDelivery,
      ifoodCoupon,
      ciValue: ciVal,
      food99Fee,
      food99Delivery,
      food99Coupon,
      keetaFee,
      keetaDelivery,
      keetaCoupon,
    });

    return {
      cmvCombo,
      cmvBreakdown,
      pvLoja: prices.pvLoja,
      pvIfood: prices.pvIfood,
      pvCi: prices.pvCi,
      pv99: prices.pv99,
      pvKeeta: prices.pvKeeta,
      worstCaseCMV,
      bestCaseCMV,
      avgCMV,
    };
  };

  const { cmvCombo, cmvBreakdown, pvLoja, pvIfood, pvCi, pv99, pvKeeta, worstCaseCMV, bestCaseCMV, avgCMV } = calculateCombo();

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name) return;
    
    const payload = {
      name,
      description,
      type: selectedComboType || 'fixed',
      freeChoiceCount,
      fixedPriceStore,
      category: category || 'Padrão',
      items: cloneComboItems(items),
      profitMargin,
      ifoodFee, 
      food99Fee, 
      keetaFee,
      ifoodDelivery,
      food99Delivery,
      keetaDelivery,
      ifoodCoupon,
      food99Coupon,
      keetaCoupon,
      ciValue: ciVal,
      customPackagingCost,
      packagingDeductionMode,
    };

    if (editingId) {
      updateCombo(editingId, payload);
    } else {
      addCombo({ ...payload, id: Date.now().toString() });
    }
    handleCloseModal();
  };

  const handleDuplicateCombo = (combo: Combo) => {
    const duplicatedCombo: Combo = {
      ...combo,
      id: Date.now().toString() + Math.random().toString(36).substr(2, 5),
      name: `${combo.name} (Cópia)`,
      category: combo.category || 'Padrão',
      items: (combo.items || []).map(item => ({ ...item }))
    };
    addCombo(duplicatedCombo);
  };

  return (
    <>
      <div className={embeddedInPricing ? 'space-y-6' : 'space-y-6 pb-20 animate-fade-in'}>
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            {embeddedInPricing ? (
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-lg font-bold text-gray-900 dark:text-white uppercase tracking-tight">
                  Precificação de Combos
                </h3>
                <button
                  type="button"
                  onClick={() => setShowHelp(!showHelp)}
                  className="text-gray-400 hover:text-brand-red transition-colors cursor-pointer"
                  title="Ajuda e Dilema de Embalagem"
                  aria-label="Ajuda da aba Combos"
                >
                  <HelpCircle size={18} />
                </button>
                <ContextualHelp
                  testId="combos-help-unified"
                  title="Combos na Precificação Unificada"
                  text="Os combos usam o mesmo CFI da Empresa, as mesmas Taxas Globais e o simulador oficial dos 5 canais dos produtos individuais. Clique na calculadora de qualquer combo para simular ou ajustar margem e preço."
                />
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <h2 className="text-3xl font-bold text-gray-900 dark:text-white uppercase">Combos</h2>
                <button 
                    onClick={() => setShowHelp(!showHelp)} 
                    className="text-gray-400 hover:text-brand-red transition-colors"
                    title="Ajuda"
                >
                    <HelpCircle size={20} />
                </button>
              </div>
            )}
            <p className="text-gray-500 dark:text-gray-400 text-sm">
              Crie combos fixos, escolha livre e turbinados com precificação automática e simulação nos 5 canais.
            </p>
          </div>
          
          <div className="flex flex-wrap items-center gap-3">
            {!embeddedInPricing && (
              <button title="Ajustar as taxas e margens padrão usadas no preço dos combos"
                type="button"
                onClick={() => {
                  if (onOpenGlobalConfig) {
                    onOpenGlobalConfig();
                  } else {
                    setShowStandaloneGlobalModal(true);
                  }
                }}
                className="px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 hover:bg-gray-50 dark:hover:bg-gray-800 text-xs font-bold text-gray-700 dark:text-gray-200 flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-sm transition-colors cursor-pointer"
              >
                <Settings size={15} className="text-gray-500 dark:text-gray-400" />
                <span>Taxas Globais</span>
              </button>
            )}
            <ExportReportButton
              onExportPDF={() => {
                exportCombosReport({
                  storeName: storeInfo?.name || 'Minha Loja',
                  combos: combos || [],
                  products: products || [],
                  totalCfiPercent: calculateTotalCfiPercent(),
                  getProductCMV,
                  ingredients,
                  ingredientCategories,
                  getIngredientRealCost,
                  defaultComboProfitMargin
                });
              }}
            />
            <button title="Montar um novo combo para vender" 
              type="button"
              onClick={() => handleOpenModal()}
              className="bg-brand-red hover:bg-red-700 text-white px-4 py-3 rounded-lg flex items-center gap-2 font-bold transition shadow-lg shadow-red-900/20 cursor-pointer"
            >
              <Plus size={18} /> <span className="hidden sm:inline">NOVO COMBO</span>
            </button>
          </div>
        </div>

        {/* Xande Help / STRATEGIC PACKAGING DILEMMA EXPLAINER */}
        {showHelp && (
          <div className="bg-blue-50 dark:bg-blue-950/35 border border-blue-200 dark:border-blue-800/50 rounded-2xl p-6 mb-4 animate-in fade-in slide-in-from-top-4 duration-300">
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center gap-2 text-blue-700 dark:text-blue-400">
                <HelpCircle size={22} className="text-blue-600 dark:text-blue-400 shrink-0"/>
                <h3 className="font-extrabold uppercase tracking-wider text-sm">Central de Ajuda dos Combos & Soluções do Xande 🎯</h3>
              </div>
              <button title="Fechar esta explicação" onClick={() => setShowHelp(false)} className="text-blue-400 hover:text-blue-600 transition-colors">
                <X size={20} />
              </button>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 leading-relaxed text-xs">
              <div className="space-y-3 text-slate-700 dark:text-gray-300">
                <p className="font-semibold text-blue-800 dark:text-blue-300 uppercase tracking-wider">Como funciona o cálculo?</p>
                <p>
                  Ao montar um combo, o sistema soma o custo de ingredientes (CMV) de todos os itens cadastrados selecionados. Em seguida, aplica a fórmula base: <br />
                  <code className="bg-gray-100 dark:bg-gray-800 px-1.5 py-0.5 rounded font-mono font-bold text-slate-800 dark:text-slate-200">Preço Base = Custo / (1 - (CFI da Empresa % + Margem de Lucro %))</code>.
                </p>
                <p>
                  Para marketplaces, o sistema acrescenta automaticamente as comissões e fretes configurados nas <strong>Taxas Globais</strong> para que a sua margem de lucro meta seja preservada intacta!
                </p>
              </div>

              <div className="space-y-2 bg-white dark:bg-gray-800/50 p-4 rounded-xl border border-blue-200 dark:border-blue-900/40 shadow-sm">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-base select-none">📦</span>
                  <p className="font-black text-slate-800 dark:text-white uppercase tracking-wider text-[11px]">Dilema de Embalagem: Kraft vs Caixa de Combo</p>
                </div>
                <p className="text-slate-600 dark:text-gray-400 text-[11px] leading-relaxed italic">
                  "No hambúrguer individual, eu gasto 1 saco Kraft. No combo com 3 lanches, coloco todos juntos em 1 única caixa e não gasta o Kraft. Como fazer?"
                </p>
                <div className="text-slate-700 dark:text-slate-300 space-y-2 text-[11px]">
                  <p><strong>Dica de Precificação de Xande:</strong></p>
                  <ul className="list-disc pl-4 space-y-1.5">
                    <li><strong>Especulação Conservadora:</strong> Deixe o saco individual na ficha do hambúrguer. A sobra de embalagem não gasta opera como uma "gordura de lucro" para cobrir perdas na cozinha ou molhos extras solicitados pelo cliente.</li>
                    <li><strong>Lógica de Embalagem Customizada:</strong> Você pode informar o custo da caixa especial de combo diretamente no campo <strong className="text-brand-red">Caixa / Ext (R$)</strong> do combo. O valor é acrescido ao custo e precificado corretamente.</li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Barra de Filtro e Busca com Visualização Organizada */}
        <div className="flex flex-col lg:flex-row justify-between gap-4 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 p-5 rounded-2xl shadow-sm">
            <div className="flex-1 flex flex-col sm:flex-row gap-4">
              {/* Pesquisa por Nome */}
              <div className="relative flex-1">
                <span className="absolute left-3.5 top-3 text-gray-400 select-none">🔍</span>
                <input
                  type="text"
                  placeholder="Pesquisar combo pelo nome..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 rounded-xl py-2.5 pl-10 pr-10 text-sm focus:ring-2 focus:ring-brand-red outline-none text-gray-900 dark:text-white placeholder:opacity-50"
                />
                {searchQuery && (
                  <button title="Apagar o texto da busca" 
                    onClick={() => setSearchQuery('')} 
                    className="absolute right-3.5 top-3 text-xs font-bold text-gray-400 hover:text-brand-red transition-colors"
                  >
                    limpar
                  </button>
                )}
              </div>

              {/* Filtro por Categoria */}
              <div className="flex gap-2 items-center">
                <span className="text-[10px] text-gray-400 uppercase font-black tracking-widest hidden md:inline shrink-0">Filtrar Categoria:</span>
                <select
                  value={selectedViewCategory}
                  onChange={(e) => setSelectedViewCategory(e.target.value)}
                  className="bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 rounded-xl p-2.5 text-sm font-bold focus:ring-2 focus:ring-brand-red text-gray-900 dark:text-white outline-none cursor-pointer"
                >
                  <option value="Todos">📁 Mostrar Todos</option>
                  {comboCategories.map((cat) => (
                    <option key={cat} value={cat}>📁 {cat}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Gerenciar Categorias de Combos de forma intuitiva */}
            <div className="flex items-center gap-2 border-t lg:border-t-0 pt-3 lg:pt-0 border-gray-100 dark:border-gray-800 shrink-0">
              <input
                type="text"
                placeholder="Criar nova categoria..."
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                className="bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 rounded-xl py-2.5 px-4 text-xs w-48 focus:ring-2 focus:ring-brand-red text-gray-900 dark:text-white font-medium outline-none"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    const cleaned = newCategoryName.trim();
                    if (cleaned && !comboCategories.includes(cleaned)) {
                      addComboCategory(cleaned);
                      setNewCategoryName('');
                    }
                  }
                }}
              />
              <button title="Criar esta nova categoria de combos"
                onClick={() => {
                  const cleaned = newCategoryName.trim();
                  if (cleaned && !comboCategories.includes(cleaned)) {
                    addComboCategory(cleaned);
                    setNewCategoryName('');
                  }
                }}
                className="bg-brand-red/10 hover:bg-brand-red text-brand-red hover:text-white px-4 py-2.5 rounded-xl text-xs font-black transition active:scale-95 uppercase tracking-wider shrink-0"
              >
                + Categorizar
              </button>
              <button
                onClick={() => setIsManageCategoriesOpen(true)}
                className="bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 px-4 py-2.5 rounded-xl text-xs font-black transition active:scale-95 uppercase tracking-wider shrink-0 mr-1"
                title="Editar ou excluir categorias existentes"
              >
                ⚙️ Gerenciar
              </button>
            </div>
          </div>

        {/* AJUSTE EM MASSA (COLUNAS COMPLETAS) — igual ao de Produtos */}
        <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-5 shadow-sm space-y-3">
          <div className="flex items-center gap-2">
            <h4 className="text-sm font-black uppercase tracking-wider text-gray-900 dark:text-white">Ajuste em Massa (Colunas Completas)</h4>
            <ContextualHelp testId="combos-help-bulk" title="Ajuste em massa dos combos" text="Escolha a coluna, digite o novo valor e aplique: todos os combos são atualizados de uma vez, igual na tabela de Produtos. Ex.: subir o lucro de todos os combos de 15% para 22%, ou mudar a taxa total do iFood de todos." />
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400">Quer alterar o lucro ou uma taxa de <strong>todos os combos</strong> simultaneamente? Selecione a coluna, preencha o novo valor e clique em aplicar. Também dá para editar direto nas caixinhas da tabela abaixo.</p>
          <div className="flex flex-col sm:flex-row gap-3">
            <select value={comboBulkKey} onChange={(e) => setComboBulkKey(e.target.value)} aria-label="Coluna do ajuste em massa dos combos" className="flex-1 bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 rounded-xl p-2.5 text-sm font-bold text-gray-900 dark:text-white outline-none cursor-pointer">
              {COMBO_BULK_COLUMNS.map((col) => (<option key={col.key} value={col.key}>{col.label}</option>))}
            </select>
            <input type="text" inputMode="decimal" placeholder="Novo valor (ex.: 22 ou 22,50)" value={comboBulkValue} onChange={(e) => setComboBulkValue(e.target.value)} aria-label="Novo valor para todos os combos" className="sm:w-56 bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 rounded-xl p-2.5 text-sm font-bold text-gray-900 dark:text-white outline-none" />
            <button type="button" title="Aplicar este valor na coluna inteira, em todos os combos" onClick={() => {
              const parsed = parseFloat(comboBulkValue.replace(',', '.'));
              if (!Number.isFinite(parsed) || parsed < 0) { setComboBulkMsg('Digite um valor válido, maior ou igual a zero.'); return; }
              const label = COMBO_BULK_COLUMNS.find((c) => c.key === comboBulkKey)?.label || comboBulkKey;
              if (!window.confirm(`Aplicar ${parsed.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} em "${label}" para TODOS os ${(combos || []).length} combos?`)) return;
              bulkUpdateCombosPricing(comboBulkKey, parsed);
              setComboBulkMsg(`Pronto: "${label}" atualizado em todos os combos.`);
            }} className="bg-brand-red hover:bg-red-700 text-white px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition cursor-pointer">Aplicar em todos</button>
          </div>
          {comboBulkMsg && <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400">{comboBulkMsg}</p>}
        </div>

        <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl overflow-hidden shadow-xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-gray-50 dark:bg-[#0f111a] text-gray-500 dark:text-gray-400 text-[10px] uppercase font-bold tracking-wider">
                  <tr>
                      <th className="px-6 py-4">Nome do Combo</th>
                      <th className="px-6 py-4 text-center">Itens</th>
                      <th className="px-6 py-4 text-center">
                        <div className="inline-flex items-center justify-center gap-1">
                          <span>Lucro Estim.</span>
                          <ContextualHelp size="sm" testId="combos-help-col-margin" title="Lucro Meta (%)" text="Margem de lucro líquido configurada para calcular o preço sugerido do combo na loja." />
                        </div>
                      </th>
                      <th className="px-3 py-4 text-center">iFood %</th>
                      <th className="px-3 py-4 text-center">99 %</th>
                      <th className="px-3 py-4 text-center">Keeta %</th>
                      <th className="px-6 py-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <span>CMV Combo</span>
                          <ContextualHelp size="sm" testId="combos-help-col-cmv" title="CMV do Combo" text="Soma dos custos dos ingredientes dos itens mais embalagem extra. Em Escolha Livre, considera o pior cenário." />
                        </div>
                      </th>
                      <th className="px-6 py-4 text-right text-emerald-700 dark:text-emerald-400">
                        <div className="inline-flex items-center justify-end gap-1">
                          <span>Preço Sugerido</span>
                          <ContextualHelp size="sm" testId="combos-help-col-suggested" title="Preço Sugerido Loja" text="Calculado por margem inversa para cobrir CMV, CFI da Empresa e atingir a margem de lucro desejada." />
                        </div>
                      </th>
                      <th className="px-6 py-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <span>PV Loja</span>
                          <ContextualHelp size="sm" testId="combos-help-col-store" title="Preço de Venda Loja" text="Preço definitivo praticado na loja (ou o sugerido, caso não haja preço fixo) usado como base nos aplicativos." />
                        </div>
                      </th>
                      <th className="px-6 py-4 text-right text-[#E53935]">
                          <div className="flex items-center justify-end gap-1">
                              <IFoodLogo className="w-3.5 h-3.5 inline shrink-0" />
                              <span>PV iFood</span>
                              <ContextualHelp size="sm" testId="combos-help-col-ifood" title="Preço iFood" text="Preço no iFood preservando o PV Loja após comissão, pagamento online, antecipação, entrega e cupom." />
                          </div>
                      </th>
                      <th className="px-6 py-4 text-right text-[#B71C1C]">
                          <div className="flex items-center justify-end gap-1">
                              <IFoodLogo className="w-3.5 h-3.5 inline shrink-0 opacity-90" />
                              <span>PV CI</span>
                              <ContextualHelp size="sm" testId="combos-help-col-ci" title="Preço iFood com CI" text="Preço iFood incluindo o valor da Campanha Inteligente (CI) configurado para este combo." />
                          </div>
                      </th>
                      <th className="px-6 py-4 text-right text-[#FBC02D]">
                          <div className="flex items-center justify-end gap-1 text-yellow-600 dark:text-[#FBC02D]">
                              <Food99Logo className="w-3.5 h-3.5 inline shrink-0" />
                              <span>PV 99</span>
                              <ContextualHelp size="sm" testId="combos-help-col-99food" title="Preço 99Food" text="Preço na 99Food calculado com as taxas, entrega e cupom do combo para preservar o ganho da loja." />
                          </div>
                      </th>
                      <th className="px-6 py-4 text-right text-[#43A047]">
                          <div className="flex items-center justify-end gap-1">
                              <KeetaLogo className="w-3.5 h-3.5 inline shrink-0" />
                              <span>PV Keeta</span>
                              <ContextualHelp size="sm" testId="combos-help-col-keeta" title="Preço Keeta" text="Preço na Keeta calculado por margem inversa para cobrir taxas, entrega subsidiada e cupom sem corroer a margem." />
                          </div>
                      </th>
                      <th className="px-6 py-4 text-center">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800 text-sm">
                  {(() => {
                    const searchedCombos = (combos || []).filter(combo => 
                      combo.name.toLowerCase().includes(searchQuery.toLowerCase())
                    );

                    const categoriesInUse = new Set(searchedCombos.map(c => c.category || 'Padrão'));
                    const categoriesToDisplay = selectedViewCategory === 'Todos'
                      ? Array.from(new Set([...comboCategories.filter(c => categoriesInUse.has(c)), ...Array.from(categoriesInUse)]))
                      : [selectedViewCategory];

                    const displayedCombosCount = searchedCombos.filter(combo => 
                      selectedViewCategory === 'Todos' || (combo.category || 'Padrão') === selectedViewCategory
                    ).length;

                    if ((combos || []).length === 0) {
                      return (
                        <tr>
                            <td colSpan={14} className="px-6 py-8 text-center text-gray-500 font-medium">Nenhum combo cadastrado. Clique em &quot;NOVO COMBO&quot; para montar o seu primeiro combo!</td>
                        </tr>
                      );
                    }

                    if (displayedCombosCount === 0) {
                      return (
                        <tr>
                            <td colSpan={14} className="px-6 py-8 text-center text-gray-500 font-medium">Nenhum combo encontrado para os filtros selecionados.</td>
                        </tr>
                      );
                    }

                    return categoriesToDisplay.map((cat, catDisplayIdx) => {
                      const categoryCombos = searchedCombos.filter(c => (c.category || 'Padrão') === cat)
                        .sort((a, b) => (a.order || 0) - (b.order || 0));
                      
                      if (categoryCombos.length === 0) return null;
                      
                      const catColorRaw = getCategoryColor(cat, comboCategories);
                      const catColorInfo = getColorClasses(catColorRaw);

                      return (
                        <React.Fragment key={cat}>
                          <tr className={`${catColorInfo.lightBg} border-y ${catColorInfo.border} select-none`}>
                            <td colSpan={14} className={`px-6 py-2 font-bold text-xs uppercase tracking-wider ${catColorInfo.highlight}`}>
                              <div className="flex items-center gap-3">
                                {selectedViewCategory === 'Todos' && searchQuery === '' && (
                                  <div className="flex flex-col opacity-50 hover:opacity-100 transition-opacity">
                                    <button title="Subir esta categoria na ordem da lista" onClick={() => handleMoveCategory(cat, -1)} disabled={catDisplayIdx === 0} className="hover:text-black dark:hover:text-white disabled:opacity-30 disabled:hover:text-inherit">
                                      <ChevronUp size={14} strokeWidth={3} />
                                    </button>
                                    <button title="Descer esta categoria na ordem da lista" onClick={() => handleMoveCategory(cat, 1)} disabled={catDisplayIdx === categoriesToDisplay.length - 1} className="hover:text-black dark:hover:text-white disabled:opacity-30 disabled:hover:text-inherit">
                                      <ChevronDown size={14} strokeWidth={3} />
                                    </button>
                                  </div>
                                )}
                                <div>
                                  <span className="mr-1">📁</span> Categoria: <span className="font-black">{cat}</span> <span className="text-[10px] opacity-70 bg-black/5 dark:bg-white/10 px-2 py-0.5 rounded-full ml-2">({categoryCombos.length} {categoryCombos.length === 1 ? 'combo' : 'combos'})</span>
                                </div>
                              </div>
                            </td>
                          </tr>
                          {categoryCombos.map((combo, comboIdx) => {
                            const cmv = getComboCMV(combo);
                            const resolvedMargin = resolveComboProfitMargin(combo, defaultComboProfitMargin);
                            const comboPrices = calculateComboLegacyPrices({
                              cmv,
                              totalCfiPercent,
                              profitMargin: resolvedMargin,
                              fixedPriceStore: combo.fixedPriceStore,
                              ifoodFee: combo.ifoodFee,
                              ifoodDelivery: combo.ifoodDelivery,
                              ifoodCoupon: combo.ifoodCoupon,
                              ciValue: combo.ciValue,
                              food99Fee: combo.food99Fee,
                              food99Delivery: combo.food99Delivery,
                              food99Coupon: combo.food99Coupon,
                              keetaFee: combo.keetaFee,
                              keetaDelivery: combo.keetaDelivery,
                              keetaCoupon: combo.keetaCoupon,
                            });

                            const pvLojaSuggested = comboPrices.pvLoja;
                            const hasFixedPrice = !!(combo.fixedPriceStore && combo.fixedPriceStore > 0);
                            const pvLojaVal = comboPrices.baseLojaPrice;
                            const roundedSuggestedCents = Math.round(pvLojaSuggested * 100);
                            const roundedStoreCents = Math.round((combo.fixedPriceStore || 0) * 100);
                            const isBelowSuggested = hasFixedPrice && roundedSuggestedCents > 0 && roundedStoreCents < roundedSuggestedCents;
                            const diffBelowSuggested = isBelowSuggested ? (roundedSuggestedCents - roundedStoreCents) / 100 : 0;

                            const pvIfoodVal = comboPrices.pvIfood;
                            const pvCiVal = comboPrices.pvCi;
                            const pv99Val = comboPrices.pv99;
                            const pvKeetaVal = comboPrices.pvKeeta;

                            return (
                              <tr key={combo.id} className="hover:bg-gray-50 dark:hover:bg-gray-800/50 transition group relative">
                                  <td className="px-6 py-4 relative">
                                    <div className={`absolute left-0 top-0 bottom-0 w-1 ${catColorInfo.indicator}`}></div>
                                    <div className="flex items-center gap-3">
                                      {searchQuery === '' && (
                                        <div className="flex flex-col opacity-0 group-hover:opacity-50 hover:!opacity-100 transition-opacity">
                                          <button title="Subir este combo na ordem da categoria" onClick={() => handleMoveComboOrder(combo.id, -1, categoryCombos)} disabled={comboIdx === 0} className="hover:text-brand-red disabled:opacity-30 disabled:hover:text-inherit">
                                            <ChevronUp size={14} strokeWidth={3} />
                                          </button>
                                          <button title="Descer este combo na ordem da categoria" onClick={() => handleMoveComboOrder(combo.id, 1, categoryCombos)} disabled={comboIdx === categoryCombos.length - 1} className="hover:text-brand-red disabled:opacity-30 disabled:hover:text-inherit">
                                            <ChevronDown size={14} strokeWidth={3} />
                                          </button>
                                        </div>
                                      )}
                                      <div className="flex flex-col gap-1.5">
                                        <div className="font-bold text-gray-900 dark:text-white flex items-center gap-2 flex-wrap">
                                          {combo.name}
                                          {combo.category && combo.category !== 'Padrão' && (
                                            <span className={`text-[10px] ${catColorInfo.lightBg} ${catColorInfo.tagText} px-2.5 py-1 rounded-md font-black uppercase tracking-wider`}>
                                              {combo.category}
                                            </span>
                                          )}
                                        </div>
                                        {/* List items inside the combo */}
                                        <div className="text-xs text-gray-500 dark:text-gray-400 flex flex-wrap gap-x-2 gap-y-1 items-center bg-gray-50 dark:bg-gray-800/40 p-2 rounded-xl border border-gray-100 dark:border-gray-800 max-w-xl">
                                          {(combo.items || []).map((it, idx) => {
                                            const p = products.find(prod => prod.id === it.productId);
                                            return (
                                              <span key={idx} className="flex items-center gap-1">
                                                <span className="font-black text-brand-red">{it.quantity}x</span>
                                                <span className="font-medium text-gray-600 dark:text-gray-300">{p ? p.name : 'Item Desconhecido'}</span>
                                                {idx < combo.items.length - 1 && <span className="opacity-40 select-none">•</span>}
                                              </span>
                                            );
                                          })}
                                        </div>
                                      </div>
                                    </div>
                                  </td>
                                  <td className="px-6 py-4 text-center">
                                    {combo.type === 'free_choice' ? (
                                      <div className="flex flex-col items-center gap-1 select-none">
                                        <div className="bg-red-50 dark:bg-red-950/25 border-2 border-brand-red/35 text-brand-red rounded-full px-3 py-1 font-black text-xs">
                                          Escolhe {combo.freeChoiceCount || 2} de {(combo.items || []).length}
                                        </div>
                                        <span className="text-[9px] uppercase font-black tracking-wider text-gray-400 dark:text-gray-500">Escolha Livre</span>
                                      </div>
                                    ) : combo.type === 'boosted' ? (
                                      <div className="flex flex-col items-center gap-1 select-none">
                                        <span className="font-black text-indigo-650 dark:text-indigo-400 text-sm">{(combo.items || []).length}</span>
                                        <span className="text-[9px] uppercase font-black tracking-wider text-gray-400 dark:text-gray-500">Turbinado</span>
                                      </div>
                                    ) : (
                                      <div className="flex flex-col items-center gap-1 select-none">
                                        <span className="font-black text-gray-700 dark:text-gray-300 text-sm">{(combo.items || []).length}</span>
                                        <span className="text-[9px] uppercase font-black tracking-wider text-gray-400 dark:text-gray-500">Fixo</span>
                                      </div>
                                    )}
                                  </td>
                                  <td className="px-3 py-4 text-center">
                                    <input type="text" inputMode="decimal" aria-label={`Lucro % de ${combo.name}`} title="Meta de lucro deste combo (%). Edite e saia do campo para salvar." defaultValue={resolvedMargin.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} key={`margin-${combo.id}-${resolvedMargin}`} onBlur={(e) => { const v = parseFloat(e.target.value.replace(',', '.')); if (Number.isFinite(v) && v >= 0 && v !== resolvedMargin) { const patched = applyComboBulkValue(combo, 'profitMargin', v); updateCombo(combo.id, { profitMargin: patched.profitMargin, pricing: patched.pricing }); } }} className="w-20 bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 rounded-lg py-1.5 px-2 text-center text-sm font-bold text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-brand-red" />
                                  </td>
                                  {(['ifoodFee','food99Fee','keetaFee'] as const).map((feeKey) => (
                                    <td key={feeKey} className="px-3 py-4 text-center">
                                      <input type="text" inputMode="decimal" aria-label={`${feeKey} de ${combo.name}`} title="Taxa total deste canal neste combo (%). Edite e saia do campo para salvar." defaultValue={(Number(combo[feeKey]) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} key={`${feeKey}-${combo.id}-${combo[feeKey]}`} onBlur={(e) => { const v = parseFloat(e.target.value.replace(',', '.')); if (Number.isFinite(v) && v >= 0 && v !== combo[feeKey]) { const patched = applyComboBulkValue(combo, feeKey, v); updateCombo(combo.id, { [feeKey]: patched[feeKey], pricing: patched.pricing } as Partial<Combo>); } }} className="w-20 bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 rounded-lg py-1.5 px-2 text-center text-sm font-bold text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-brand-red" />
                                    </td>
                                  ))}
                                  <td className="px-6 py-4 text-right font-mono text-gray-600 dark:text-gray-300">{formatMoney(cmv)}</td>
                                  <td className="px-6 py-4 text-right font-mono">
                                    <div className="flex flex-col items-end">
                                      <span className="font-bold text-emerald-700 dark:text-emerald-400">{formatMoney(pvLojaSuggested)}</span>
                                      <span className="text-[9px] text-gray-400 dark:text-gray-500 font-medium uppercase tracking-wider select-none">
                                        Meta {formatPercent(combo.profitMargin)}
                                      </span>
                                    </div>
                                  </td>
                                  <td className="px-6 py-4 text-right font-mono">
                                    <div className="flex flex-col items-end">
                                      <span className={`font-bold ${isBelowSuggested ? 'text-amber-600 dark:text-amber-400' : 'text-gray-900 dark:text-white'}`}>
                                        {formatMoney(pvLojaVal)}
                                      </span>
                                      {hasFixedPrice ? (
                                        isBelowSuggested ? (
                                          <span
                                            className="inline-flex items-center gap-1 text-[9px] text-amber-600 dark:text-amber-400 font-bold uppercase tracking-wider select-none"
                                            title={`Preço definitivo está ${formatMoney(diffBelowSuggested)} abaixo do preço sugerido (${formatMoney(pvLojaSuggested)})`}
                                          >
                                            <AlertTriangle size={10} className="shrink-0" />
                                            <span>-{formatMoney(diffBelowSuggested)}</span>
                                          </span>
                                        ) : (
                                          <span className="text-[9px] text-emerald-600 dark:text-emerald-400 font-bold uppercase tracking-wider select-none">Definitivo</span>
                                        )
                                      ) : (
                                        <span className="text-[9px] text-gray-400 font-medium uppercase tracking-wider select-none">Sugerido</span>
                                      )}
                                    </div>
                                  </td>
                                  
                                  <td className="px-6 py-4 text-right font-mono font-bold text-[#E53935]">{formatMoney(pvIfoodVal)}</td>
                                  <td className="px-6 py-4 text-right font-mono font-bold text-[#B71C1C]">{formatMoney(pvCiVal)}</td>
                                  <td className="px-6 py-4 text-right font-mono font-bold text-[#FBC02D]">{formatMoney(pv99Val)}</td>
                                  <td className="px-6 py-4 text-right font-mono font-bold text-[#43A047]">{formatMoney(pvKeetaVal)}</td>
 
                                  <td className="px-6 py-4 flex justify-center gap-3">
                                    <button
                                      type="button"
                                      onClick={() => handleOpenSimulator(combo.id, 'loja')}
                                      className="text-purple-600 dark:text-purple-400 hover:text-purple-700 dark:hover:text-purple-300"
                                      title="Simular precificação oficial nos 5 canais"
                                    >
                                      <Calculator size={16} />
                                    </button>
                                    <button onClick={() => handleOpenModal(combo)} className="text-blue-500 dark:text-blue-400 hover:text-blue-600 dark:hover:text-blue-300" title="Editar"><Edit2 size={16} /></button>
                                    <button onClick={() => handleDuplicateCombo(combo)} className="text-green-500 dark:text-green-400 hover:text-green-600 dark:hover:text-green-300" title="Duplicar"><Copy size={16} /></button>
                                    <button onClick={() => deleteCombo(combo.id)} className="text-gray-400 hover:text-red-500" title="Excluir"><Trash size={16} /></button>
                                  </td>
                              </tr>
                            );
                          })}
                        </React.Fragment>
                      );
                    });
                  })()}
                </tbody>
              </table>
            </div>
          </div>
      </div>

      {/* Editor Modal - GLOBAL LEVEL / TRUE FULL SCREEN */}
      {isModalOpen && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
          onClick={handleCloseModal}
        >
           <div 
              className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 w-[90%] md:w-full md:max-w-[800px] max-h-[90vh] flex flex-col rounded-2xl shadow-2xl relative overflow-hidden animate-fade-in"
              onClick={(e) => e.stopPropagation()}
           >
              
              {/* Header Fixado */}
              <div className="sticky top-0 z-10 flex items-center justify-between p-5 bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 shrink-0">
                 <h3 className="text-base font-bold text-gray-900 dark:text-white uppercase flex items-center gap-3">
                    <div className="bg-brand-red p-2 rounded-lg text-white">
                      <ShoppingBag size={20} />
                    </div>
                    {editingId ? 'Editar Combo' : 'Montar Novo Combo'}
                 </h3>
                 <div className="flex items-center gap-2">
                   {editingId && (
                     <button title="Simular o preço deste combo nos 5 canais de venda"
                       type="button"
                       onClick={() => {
                         const targetId = editingId;
                         handleCloseModal();
                         handleOpenSimulator(targetId, 'loja');
                       }}
                       className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                     >
                       <Calculator size={14} />
                       <span>Simulador Oficial (5 Canais)</span>
                     </button>
                   )}
                   <button title="Fechar sem salvar o combo" onClick={handleCloseModal} className="text-gray-400 hover:text-gray-700 dark:hover:text-white transition-colors p-1 rounded-lg" aria-label="Fechar modal">
                      <X size={20}/>
                   </button>
                 </div>
              </div>

              {!selectedComboType ? (
                 <div className="flex-1 overflow-y-auto p-5 sm:p-12 flex items-center justify-center">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-8 w-full max-w-6xl">
                       {/* Combo Fixo Card */}
                       <div 
                         onClick={() => setSelectedComboType('fixed')}
                         className="group cursor-pointer bg-white dark:bg-gray-800 border-[3px] border-gray-200 dark:border-gray-700 hover:border-brand-red dark:hover:border-brand-red p-10 rounded-[32px] transition-all hover:shadow-2xl hover:-translate-y-2 flex flex-col"
                       >
                          <div className="bg-brand-red/10 w-20 h-20 rounded-2xl flex items-center justify-center text-brand-red mb-8 group-hover:scale-110 transition-transform duration-300">
                             <Package size={40} strokeWidth={2} />
                          </div>
                          <h4 className="text-2xl font-black text-gray-900 dark:text-white uppercase tracking-widest mb-4">Combo Fixo</h4>
                          <p className="text-gray-500 dark:text-gray-400 text-base leading-relaxed mb-auto pb-8">
                            O mais tradicional. Você escolhe os produtos exatos (ex: 2 Burgers, 1 Fritas). O sistema calcula rapidamente o lucro base para precificar sem erro. O cliente não seleciona nada.
                          </p>
                          <div className="text-sm uppercase font-black text-brand-red flex items-center gap-2 group-hover:translate-x-2 transition-transform duration-300 pt-4 border-t border-gray-100 dark:border-gray-700/50 w-max">
                             Criar Fixo <ArrowRight size={18} strokeWidth={3} />
                          </div>
                       </div>
                       
                       {/* Escolha Livre Card */}
                       <div 
                         onClick={() => {
                           setSelectedComboType('free_choice');
                           setDescription('Escolha os seus favoritos e aproveite mais sabor pelo melhor preço');
                         }}
                         className="group cursor-pointer bg-white dark:bg-gray-800 border-[3px] border-gray-200 dark:border-gray-700 hover:border-brand-red dark:hover:border-brand-red p-10 rounded-[32px] transition-all hover:shadow-2xl hover:-translate-y-2 flex flex-col"
                       >
                          <div className="bg-brand-red/10 w-20 h-20 rounded-2xl flex items-center justify-center text-brand-red mb-8 group-hover:scale-110 transition-transform duration-300">
                             <ListChecks size={40} strokeWidth={2} />
                          </div>
                          <h4 className="text-2xl font-black text-gray-900 dark:text-white uppercase tracking-widest mb-4">Escolha Livre</h4>
                          <p className="text-gray-500 dark:text-gray-400 text-base leading-relaxed mb-auto pb-8">
                            Você define uma lista de opções e a quantidade. O cliente faz a escolha (ex: Escolha 2 dentre 5 Burgers). O sistema blinda o lucro calculando o pior cenário possível de compra.
                          </p>
                          <div className="text-sm uppercase font-black text-brand-red flex items-center gap-2 group-hover:translate-x-2 transition-transform duration-300 pt-4 border-t border-gray-100 dark:border-gray-700/50 w-max">
                             Criar Escolha Livre <ArrowRight size={18} strokeWidth={3} />
                          </div>
                       </div>

                       {/* Combo Turbinado Card */}
                       <div 
                         onClick={() => setSelectedComboType('boosted')}
                         className="group cursor-pointer bg-white dark:bg-gray-800 border-[3px] border-gray-200 dark:border-gray-700 hover:border-brand-red dark:hover:border-brand-red p-10 rounded-[32px] transition-all hover:shadow-2xl hover:-translate-y-2 flex flex-col"
                       >
                          <div className="bg-brand-red/10 w-20 h-20 rounded-2xl flex items-center justify-center text-brand-red mb-8 group-hover:scale-110 transition-transform duration-300">
                             <TrendingUp size={40} strokeWidth={2} />
                          </div>
                          <h4 className="text-2xl font-black text-gray-900 dark:text-white uppercase tracking-widest mb-4">Combo Turbinado</h4>
                          <p className="text-gray-500 dark:text-gray-400 text-base leading-relaxed mb-auto pb-8">
                            O segredo das grandes redes. Vincule um prato principal a um &quot;Produto Âncora&quot; (alto lucro). Aumenta significativamente a margem e permite ofertas atraentes.
                          </p>
                          <div className="text-sm uppercase font-black text-brand-red flex items-center gap-2 group-hover:translate-x-2 transition-transform duration-300 pt-4 border-t border-gray-100 dark:border-gray-700/50 w-max">
                             Criar Turbinado <ArrowRight size={18} strokeWidth={3} />
                          </div>
                       </div>
                    </div>
                 </div>
              ) : (
              <div className="flex-1 overflow-y-auto p-5 sm:p-12 space-y-8 w-full">
                 
                 {/* Tipo de Combo Selector inside the modal form */}
                 <div className="flex items-center gap-2">
                   <div className="flex-1 bg-gray-100 dark:bg-gray-850 p-1.5 rounded-2xl flex flex-col sm:flex-row gap-1.5 border border-gray-200 dark:border-gray-800">
                      <button title="Combo com itens fixos, sempre os mesmos" 
                        type="button"
                        onClick={() => setSelectedComboType('fixed')}
                        className={`flex-1 py-3 px-4 rounded-xl font-black text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 ${
                          selectedComboType === 'fixed' 
                            ? 'bg-brand-red text-white shadow-md shadow-red-900/10' 
                            : 'text-gray-500 hover:text-gray-900 dark:hover:text-white hover:bg-gray-200/50 dark:hover:bg-gray-800'
                        }`}
                      >
                        <Package size={16} /> Combo Fixo
                      </button>
                      <button title="Combo em que o cliente escolhe os itens que quer" 
                        type="button"
                        onClick={() => {
                          setSelectedComboType('free_choice');
                          if (!description) setDescription('Escolha os seus favoritos e aproveite mais sabor pelo melhor preço');
                        }}
                        className={`flex-1 py-3 px-4 rounded-xl font-black text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 ${
                          selectedComboType === 'free_choice' 
                            ? 'bg-brand-red text-white shadow-md shadow-red-900/10' 
                            : 'text-gray-500 hover:text-gray-900 dark:hover:text-white hover:bg-gray-200/50 dark:hover:bg-gray-800'
                        }`}
                      >
                        <ListChecks size={16} /> Escolha Livre
                      </button>
                      <button title="Combo turbinado, com itens extras para aumentar o valor da venda" 
                        type="button"
                        onClick={() => setSelectedComboType('boosted')}
                        className={`flex-1 py-3 px-4 rounded-xl font-black text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 ${
                          selectedComboType === 'boosted' 
                            ? 'bg-brand-red text-white shadow-md shadow-red-900/10' 
                            : 'text-gray-500 hover:text-gray-900 dark:hover:text-white hover:bg-gray-200/50 dark:hover:bg-gray-800'
                        }`}
                      >
                        <TrendingUp size={16} /> Combo Turbinado
                      </button>
                   </div>
                   <ContextualHelp
                     testId="combos-help-type-selector"
                     title="Modalidade do Combo"
                     text="Fixo usa itens exatos; Escolha Livre calcula pelo pior cenário de CMV; Turbinado combina item principal com produto âncora."
                   />
                 </div>

                 {/* LINHA 1: Nome, Categoria e Lucro */}
                 <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
                    <div className="md:col-span-4">
                        <label className="text-xs text-gray-500 dark:text-gray-400 uppercase font-black tracking-widest mb-2 block">Nome Comercial do Combo</label>
                        <input type="text" value={name} onChange={e => setName(e.target.value)} className="w-full bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white rounded-xl p-5 text-lg focus:ring-2 focus:ring-brand-red outline-none font-bold placeholder:opacity-30" placeholder="Ex: Combo Monstruoso 2.0" />
                    </div>
                    {selectedComboType === 'free_choice' && (
                      <div className="md:col-span-12">
                          <label className="text-xs text-gray-500 dark:text-gray-400 uppercase font-black tracking-widest mb-2 block">Descrição da Escolha</label>
                          <textarea value={description} onChange={e => setDescription(e.target.value)} className="w-full bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white rounded-xl p-5 text-lg focus:ring-2 focus:ring-brand-red outline-none placeholder:opacity-30 resize-none h-24" placeholder="Ex: Escolha 2 entre os nossos clássicos favoritos..." />
                      </div>
                    )}
                    {selectedComboType === 'free_choice' && (
                      <div className="md:col-span-3">
                          <label className="text-xs text-brand-red uppercase font-black tracking-widest mb-2 block">Qtd a Escolher</label>
                          <input type="number" min="1" value={freeChoiceCount} onChange={e => setFreeChoiceCount(parseInt(e.target.value) || 1)} className="w-full bg-red-50 dark:bg-red-900/20 border-2 border-brand-red text-brand-red rounded-xl p-5 text-xl outline-none font-black text-center" />
                      </div>
                    )}
                    <div className={selectedComboType === 'free_choice' ? "md:col-span-3" : "md:col-span-3"}>
                        <label className="text-xs text-gray-500 dark:text-gray-400 uppercase font-black tracking-widest mb-2 block font-black flex items-center justify-between">
                          <span>Categoria do Combo</span>
                        </label>
                        <select 
                          value={category} 
                          onChange={e => setCategory(e.target.value)}
                          className="w-full bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white rounded-xl p-5 text-lg focus:ring-2 focus:ring-brand-red outline-none font-bold"
                        >
                          {comboCategories.map(cat => (
                            <option key={cat} value={cat}>{cat}</option>
                          ))}
                        </select>
                    </div>
                    <div className="md:col-span-2">
                        <div className="flex items-center justify-between gap-1 mb-2">
                          <label className="text-xs text-gray-500 dark:text-gray-400 uppercase font-black tracking-widest block">Margem Meta (%)</label>
                          <ContextualHelp size="sm" testId="combos-help-margin" title="Margem Meta (%)" text="Percentual de lucro líquido desejado sobre o preço sugerido do combo na loja." />
                        </div>
                        <input type="number" step="0.1" value={profitMargin} onChange={e => setProfitMargin(parseFloat(e.target.value) || 0)} className="w-full bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white rounded-xl p-5 text-lg focus:ring-2 focus:ring-brand-red outline-none font-bold text-center" />
                    </div>
                    <div className="md:col-span-3">
                        <div className="flex items-center justify-between gap-1 mb-2">
                          <label className="text-xs text-emerald-600 dark:text-emerald-400 uppercase font-black tracking-widest block flex items-center gap-1.5">
                             <span>Caixa / Ext (R$)</span>
                             <span className="text-[9px] text-emerald-500 dark:text-emerald-400 font-bold lowercase">opcional</span>
                          </label>
                          <ContextualHelp size="sm" testId="combos-help-packaging" title="Embalagem Extra do Combo" text="Custo em R$ de caixa ou embalagem exclusiva do combo somado ao CMV antes de precificar." />
                        </div>
                        <input type="number" step="0.05" value={customPackagingCost || ''} onChange={e => setCustomPackagingCost(parseFloat(e.target.value) || 0)} className="w-full bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white rounded-xl p-5 text-xl focus:ring-2 focus:ring-brand-red outline-none font-bold text-center" placeholder="0,00" />
                    </div>
                 </div>

                 {/* Regra de Embalagens Individuais dos Itens */}
                 <div className="bg-slate-50 dark:bg-gray-800/40 border border-gray-200 dark:border-gray-700 rounded-2xl p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Package size={16} className="text-slate-600 dark:text-slate-300" />
                        <span className="text-xs font-black uppercase tracking-wider text-gray-700 dark:text-gray-200">
                          Embalagens individuais dos itens no combo
                        </span>
                        <ContextualHelp
                          size="sm"
                          testId="combos-help-packaging-mode"
                          title="Tratamento de embalagens"
                          text="Define se as embalagens individuais das fichas técnicas permanecem no CMV (conservador) ou se embalagens identificadas devem ser deduzidas quando o combo vai em caixa única."
                        />
                      </div>
                      <span className="text-xs font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                        Insumos: {formatMoney(cmvBreakdown.ingredientsCost)} · Emb. itens: {formatMoney(cmvBreakdown.appliedIndividualPackagingCost)}
                        {cmvBreakdown.excludedIndividualPackagingCost > 0
                          ? ` (deduzido ${formatMoney(cmvBreakdown.excludedIndividualPackagingCost)})`
                          : ''}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button title="Manter o custo das embalagens de todos os itens no cálculo do combo"
                        type="button"
                        onClick={() => setPackagingDeductionMode('keep_all')}
                        className={`p-3 rounded-xl border text-left text-xs transition-all cursor-pointer ${
                          packagingDeductionMode === 'keep_all'
                            ? 'border-brand-red bg-red-50/70 dark:bg-red-950/30 text-brand-red font-bold'
                            : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300'
                        }`}
                      >
                        Manter embalagens dos itens (padrão conservador)
                      </button>
                      <button title="Descontar as embalagens individuais dos itens no cálculo do combo"
                        type="button"
                        onClick={() => setPackagingDeductionMode('exclude_item_packaging')}
                        className={`p-3 rounded-xl border text-left text-xs transition-all cursor-pointer ${
                          packagingDeductionMode === 'exclude_item_packaging'
                            ? 'border-brand-red bg-red-50/70 dark:bg-red-950/30 text-brand-red font-bold'
                            : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300'
                        }`}
                      >
                        Deduzir embalagens individuais identificadas
                      </button>
                    </div>
                    {cmvBreakdown.limitations.length > 0 && (
                      <div className="text-[11px] text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 rounded-xl p-2.5 space-y-0.5">
                        {cmvBreakdown.limitations.map((msg, idx) => (
                          <p key={idx}>• {msg}</p>
                        ))}
                      </div>
                    )}
                 </div>

                 <div className="grid grid-cols-2 md:grid-cols-5 gap-6">
                     <div className="bg-gray-50 dark:bg-gray-800/40 p-5 rounded-2xl border border-gray-200 dark:border-gray-700 shadow-sm transition-transform hover:scale-[1.02] flex flex-col justify-center">
                        <div className="flex items-center justify-between gap-1 mb-1">
                          <span className="text-[10px] text-gray-500 dark:text-gray-400 uppercase font-black block tracking-tighter">
                            {selectedComboType === 'free_choice' ? 'Custo (Pior Cenário)' : 'Custo (CMV)'}
                          </span>
                          <ContextualHelp size="sm" testId="combos-help-kpi-cmv" title="Custo do Combo (CMV)" text="Soma do CMV dos itens escolhidos mais embalagem extra. Na Escolha Livre, usa os itens mais caros para blindar sua margem." />
                        </div>
                        <span className="text-2xl font-black text-brand-red mb-1">{formatMoney(cmvCombo)}</span>
                        {selectedComboType === 'free_choice' && (
                          <div className="flex justify-between items-center text-[9px] uppercase font-bold text-gray-400 dark:text-gray-500 border-t border-gray-200 dark:border-gray-700/50 pt-1 mt-1">
                             <span>Melhor: {formatMoney(bestCaseCMV)}</span>
                             <span>Média: {formatMoney(avgCMV)}</span>
                          </div>
                        )}
                        <span className="text-[10px] font-bold text-gray-400">
                          {fixedPriceStore > 0 ? formatPercent((cmvCombo / fixedPriceStore) * 100) : formatPercent(0)} do Preço
                        </span>
                     </div>
                     
                     <div className="bg-gray-50 dark:bg-gray-800/40 p-5 rounded-2xl border border-gray-200 dark:border-gray-700 shadow-sm transition-transform hover:scale-[1.02] flex flex-col justify-center">
                        <div className="flex items-center justify-between gap-1 mb-1">
                          <span className="text-[10px] text-gray-500 dark:text-gray-400 uppercase font-black block tracking-tighter">Preço Mínimo (0% Lucro)</span>
                          <ContextualHelp size="sm" testId="combos-help-kpi-min" title="Ponto de Equilíbrio do Combo" text="Menor preço possível na loja apenas para empatar CMV e CFI da Empresa sem prejuízo." />
                        </div>
                        <span className="text-2xl font-black text-gray-700 dark:text-gray-300">
                          {formatMoney(totalCfiPercent < 100 ? (cmvCombo / (1 - (totalCfiPercent / 100))) : 0)}
                        </span>
                        <span className="text-[9px] text-gray-400 uppercase font-bold mt-1">Cobre Custo + {formatPercent(totalCfiPercent)} CFI</span>
                     </div>

                     <div className="bg-emerald-50 dark:bg-emerald-900/10 p-5 rounded-2xl border border-emerald-200 dark:border-emerald-800/30 shadow-sm transition-transform hover:scale-[1.02] flex flex-col justify-center">
                        <div className="flex items-center justify-between gap-1 mb-1">
                          <span className="text-[10px] text-emerald-600 dark:text-emerald-500 uppercase font-black block tracking-tighter">Preço Sugerido</span>
                          <ContextualHelp size="sm" testId="combos-help-kpi-suggested" title="Preço Sugerido" text="Preço ideal para a loja atingir exatamente a Margem Meta após pagar CMV e CFI da Empresa." />
                        </div>
                        <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400">{formatMoney(pvLoja)}</span>
                        <span className="text-[9px] text-emerald-500 uppercase font-bold mt-1">Com {formatPercent(profitMargin)} de Margem</span>
                     </div>

                     <div className={`p-5 rounded-2xl border shadow-sm transition-transform hover:scale-[1.02] flex flex-col justify-center md:col-span-2 relative overflow-hidden ${
                       fixedPriceStore > 0 && fixedPriceStore < (totalCfiPercent < 100 ? (cmvCombo / (1 - (totalCfiPercent / 100))) : 0)
                       ? 'bg-red-50 dark:bg-red-900/20 border-red-500 shadow-red-900/30'
                       : 'bg-brand-red border-red-600 shadow-red-900/30'
                     }`}>
                        <div className="absolute top-0 right-0 p-8 bg-white/10 rounded-full blur-xl -mr-4 -mt-4 pointer-events-none"></div>
                        <div className="flex items-center justify-between gap-2 mb-2 relative z-10">
                          <span className="text-[10px] text-white/90 uppercase font-black tracking-tighter flex items-center gap-2">
                            PREÇO DEFINITIVO LOJA 
                            {fixedPriceStore > 0 && fixedPriceStore < (totalCfiPercent < 100 ? (cmvCombo / (1 - (totalCfiPercent / 100))) : 0) && (
                              <AlertTriangle size={14} className="text-red-600 dark:text-red-400 bg-white rounded-full p-0.5" />
                            )}
                          </span>
                          <ContextualHelp
                            size="sm"
                            testId="combos-help-kpi-definitive"
                            tone={fixedPriceStore > 0 && fixedPriceStore < (totalCfiPercent < 100 ? (cmvCombo / (1 - (totalCfiPercent / 100))) : 0) ? 'neutral' : 'onActive'}
                            title="Preço Definitivo Loja"
                            text="Valor final praticado no balcão/cardápio próprio. Quando preenchido, todos os preços nos apps são recalculados a partir dele."
                          />
                        </div>
                        <div className="relative z-10 flex items-center gap-3">
                           <span className="text-xl font-black text-white/70">R$</span>
                           <input type="number" step="0.01" value={fixedPriceStore || ''} onChange={e => setFixedPriceStore(parseFloat(e.target.value) || 0)} className="w-full bg-white/10 border border-white/20 text-white rounded-xl p-3 text-2xl outline-none font-black placeholder:text-white/30" placeholder="0.00" />
                        </div>
                        <div className="flex justify-between items-center mt-2 relative z-10">
                          <span className={`text-[11px] font-black uppercase ${fixedPriceStore > 0 && fixedPriceStore < (totalCfiPercent < 100 ? (cmvCombo / (1 - (totalCfiPercent / 100))) : 0) ? 'text-red-600 dark:text-red-400' : 'text-white/80'}`}>
                            Margem Real:
                          </span>
                          <span className={`text-[12px] font-black py-0.5 px-2 rounded ${fixedPriceStore > 0 && fixedPriceStore < (totalCfiPercent < 100 ? (cmvCombo / (1 - (totalCfiPercent / 100))) : 0) ? 'bg-red-100 text-red-700' : 'bg-white/20 text-white'}`}>
                            {fixedPriceStore > 0 ? formatPercent(((fixedPriceStore - cmvCombo - (fixedPriceStore * (totalCfiPercent/100))) / fixedPriceStore) * 100) : '0%'}
                          </span>
                        </div>
                     </div>
                 </div>

                 {selectedComboType === 'boosted' && (() => {
                   let principalCMV = 0;
                   let anchorCMV = 0;
                   let principalPrice = 0;
                   let anchorPrice = 0;
                   
                   items.forEach(item => {
                     const p = products.find(prod => prod.id === item.productId);
                     if (p) {
                       const cmv = getProductCMV(p) * item.quantity;
                       const price = (p.fixedPriceStore || 0) * item.quantity;
                       if (p.isAnchor) {
                         anchorCMV += cmv;
                         anchorPrice += price;
                       } else {
                         principalCMV += cmv;
                         principalPrice += price;
                       }
                     }
                   });
                   
                   const principalMargin = principalPrice > 0 ? ((principalPrice - principalCMV - (principalPrice * (totalCfiPercent/100))) / principalPrice) * 100 : 0;
                   const combinedPrice = principalPrice + anchorPrice;
                   const combinedCMV = principalCMV + anchorCMV;
                   const combinedMargin = combinedPrice > 0 ? ((combinedPrice - combinedCMV - (combinedPrice * (totalCfiPercent/100))) / combinedPrice) * 100 : 0;
                   
                   return (
                   <div className="bg-amber-50 dark:bg-amber-900/10 border-2 border-amber-200 dark:border-amber-800/50 rounded-2xl p-6 shadow-sm flex flex-col xl:flex-row xl:items-center justify-between gap-6">
                      <div className="max-w-xl">
                        <div className="flex items-center justify-between gap-3 mb-2">
                           <div className="flex items-center gap-3">
                             <TrendingUp className="text-amber-600 dark:text-amber-500" size={24} />
                             <h4 className="text-lg font-black text-amber-900 dark:text-amber-400 uppercase tracking-widest">Estratégia Turbinada</h4>
                           </div>
                           <ContextualHelp
                             testId="combos-help-boosted-strategy"
                             title="Oferta Quebrada e Turbinada"
                             text="Combina um item de alto giro com um produto âncora de alta margem para elevar o lucro da transação sem assustar no preço."
                           />
                        </div>
                        <p className="text-sm text-amber-700 dark:text-amber-500/80 leading-relaxed font-medium mb-3">
                          O lucro total do combo está focado nos produtos âncora. Ofereça duas opções de preço no cardápio: o preço direto ou a técnica da "Oferta Quebrada" (ex: pague o preço cheio da âncora + um pequeno adicional pelo produto principal).
                        </p>
                        
                        {principalPrice > 0 && anchorPrice > 0 && (
                          <div className="bg-amber-100/50 dark:bg-amber-800/20 px-4 py-3 rounded-xl border border-amber-200/60 dark:border-amber-700/30 flex items-center gap-4 text-xs">
                             <div className="flex flex-col">
                               <span className="text-amber-700/60 dark:text-amber-500/60 uppercase font-black tracking-widest text-[9px]">Margem Principal</span>
                               <span className="text-amber-900 dark:text-amber-300 font-bold">{formatPercent(principalMargin)}</span>
                             </div>
                             <div className="text-amber-400/50">→</div>
                             <div className="flex flex-col">
                               <span className="text-amber-700/60 dark:text-amber-500/60 uppercase font-black tracking-widest text-[9px]">Margem Turbinada</span>
                               <span className="text-amber-600 dark:text-amber-400 font-black">{formatPercent(combinedMargin)}</span>
                             </div>
                             <div className="ml-2 text-emerald-600 dark:text-emerald-400 font-black bg-emerald-100 dark:bg-emerald-900/30 px-2 py-1 rounded">
                               +{formatPercent(Math.max(0, combinedMargin - principalMargin))} de Lucro
                             </div>
                          </div>
                        )}
                      </div>
                      
                      <div className="flex gap-4 flex-col lg:flex-row">
                         <div className="bg-white dark:bg-gray-800 p-4 rounded-xl border border-amber-100 dark:border-amber-800/30 w-full lg:w-48 xl:w-56 text-center shadow-sm">
                            <span className="block text-[10px] text-gray-500 dark:text-gray-400 uppercase font-bold mb-1">Oferta Direta</span>
                            <span className="block text-2xl font-black text-gray-900 dark:text-gray-100">{formatMoney(pvLoja)}</span>
                         </div>
                         <div className="bg-amber-100 dark:bg-amber-800/30 p-4 rounded-xl border border-amber-200 dark:border-amber-700/50 w-full lg:w-48 xl:w-56 text-center shadow-sm">
                            <span className="block text-[10px] text-amber-800 dark:text-amber-400 uppercase font-bold mb-1">Oferta Quebrada</span>
                            <span className="block text-[12px] font-black text-amber-900 dark:text-amber-300 leading-tight flex items-center justify-center h-full pb-3">
                               Pague {formatMoney(anchorPrice > 0 ? anchorPrice : (pvLoja * 0.75))} na âncora e leve o combo por apenas + {formatMoney(anchorPrice > 0 ? Math.max(0, pvLoja - anchorPrice) : (pvLoja * 0.25))}!
                            </span>
                         </div>
                      </div>
                   </div>
                 );})()}

                 {/* LINHA 3: Items Table */}
                 <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl overflow-hidden shadow-lg">
                    <div className="bg-gray-50 dark:bg-[#0f111a] px-8 py-5 border-b border-gray-200 dark:border-gray-800 flex justify-between items-center">
                       <h4 className="text-base font-black text-gray-900 dark:text-white uppercase flex items-center gap-3 tracking-widest">
                          <ChefHat size={20} className="text-brand-red"/> 
                          {selectedComboType === 'free_choice' ? 'Lista de Opções Disponíveis' : 
                          selectedComboType === 'boosted' ? 'Produto Principal + Produtos Âncora' : 
                          'Composição Exata do Combo'}
                       </h4>
                       <button title="Incluir mais um produto ou opção neste combo" onClick={addItem} className="bg-brand-red hover:bg-red-700 text-white px-8 py-3 rounded-xl transition flex items-center gap-3 font-black shadow-xl shadow-red-900/20 uppercase text-xs tracking-widest">
                          <Plus size={18} /> {selectedComboType === 'free_choice' ? 'Incluir Opção' : 'Incluir Produto'}
                       </button>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left min-w-[900px]">
                           <thead className="bg-gray-50 dark:bg-gray-800/50 text-gray-500 text-[11px] uppercase font-black tracking-[0.2em]">
                              <tr>
                                 <th className="px-8 py-5">Produto do Cardápio</th>
                                 <th className="px-8 py-5 text-center w-40">Quantidade</th>
                                 <th className="px-8 py-5 text-right">CMV Unitário</th>
                                 <th className="px-8 py-5 text-right">Subtotal CMV</th>
                                 <th className="px-8 py-5 w-20"></th>
                              </tr>
                           </thead>
                           <tbody className="divide-y divide-gray-100 dark:divide-gray-800 text-sm">
                              {items.map((item, idx) => {
                                 const product = products.find(p => p.id === item.productId);
                                 const cmvUnit = product ? getProductCMV(product) : 0;
                                 
                                 return (
                                    <tr key={idx} className="hover:bg-gray-50 dark:hover:bg-gray-800/40 transition">
                                       <td className="px-8 py-6">
                                          <select 
                                            className="bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white text-base p-4 rounded-xl w-full outline-none focus:ring-2 focus:ring-brand-red font-bold"
                                            value={item.productId}
                                            onChange={e => updateItem(idx, 'productId', e.target.value)}
                                          >
                                             {(products || []).map(p => (
                                                <option key={p.id} value={p.id}>
                                                  {p.name} {selectedComboType === 'boosted' && p.isAnchor ? ' (🔥 Produto Âncora)' : ''}
                                                </option>
                                             ))}
                                          </select>
                                       </td>
                                       <td className="px-8 py-6 text-center">
                                          <input 
                                            type="number" 
                                            min="1"
                                            className="bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white text-xl p-4 rounded-xl w-32 text-center outline-none focus:ring-2 focus:ring-brand-red font-black"
                                            value={item.quantity}
                                            onChange={e => updateItem(idx, 'quantity', parseInt(e.target.value))}
                                          />
                                       </td>
                                       <td className="px-8 py-6 text-right text-gray-500 font-mono font-bold text-base">{formatMoney(cmvUnit)}</td>
                                       <td className="px-8 py-6 text-right text-gray-900 dark:text-gray-100 font-mono font-black text-xl">{formatMoney(cmvUnit * item.quantity)}</td>
                                       <td className="px-8 py-6 text-center">
                                          <button title="Tirar este item do combo" onClick={() => removeItem(idx)} className="text-gray-300 hover:text-red-500 transition-colors p-3" aria-label="Remover item">
                                            <Trash size={24} />
                                          </button>
                                       </td>
                                    </tr>
                                 );
                              })}
                              {items.length === 0 && (
                                 <tr><td colSpan={5} className="px-8 py-24 text-center text-gray-500 italic text-lg opacity-40">Clique no botão acima para selecionar os itens que compõem este combo.</td></tr>
                              )}
                           </tbody>
                        </table>
                    </div>
                 </div>

                 {/* LINHAS MARKETPLACES */}
                 <div className="space-y-8 pt-12 border-t border-gray-200 dark:border-gray-800">
                     <div className="flex items-center justify-center gap-2 mb-6">
                       <h4 className="text-lg font-black text-gray-900 dark:text-white uppercase tracking-[0.3em] text-center">Simulação de Vendas nos Apps</h4>
                       <ContextualHelp
                         testId="combos-help-apps-simulation"
                         title="Simulação por Aplicativo"
                         text="Calcula automaticamente o preço do combo em cada marketplace por margem inversa, somando taxas, entrega e cupom custeado pela loja."
                       />
                     </div>
                     
                     <div className="grid grid-cols-1 xl:grid-cols-2 gap-8">
                        {/* iFood Official */}
                        <div className="bg-red-50/30 dark:bg-red-950/10 p-8 rounded-3xl border border-red-100 dark:border-red-900/30 flex flex-col justify-between">
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-end mb-8">
                                <div>
                                    <label className="text-[10px] text-red-600 dark:text-red-400 uppercase font-black mb-1 block">Taxa iFood (%)</label>
                                    <input type="number" step="0.1" value={ifoodFee} onChange={e => setIfoodFee(parseFloat(e.target.value))} className="w-full bg-white dark:bg-gray-900 border border-red-200 dark:border-red-800 text-gray-900 dark:text-white rounded-xl p-4 text-base focus:ring-2 focus:ring-red-500 outline-none font-bold" />
                                </div>
                                <div>
                                    <label className="text-[10px] text-red-600 dark:text-red-400 uppercase font-black mb-1 block">Taxa Entrega (R$)</label>
                                    <input type="number" step="0.01" value={ifoodDelivery} onChange={e => setIfoodDelivery(parseFloat(e.target.value))} className="w-full bg-white dark:bg-gray-900 border border-red-200 dark:border-red-800 text-gray-900 dark:text-white rounded-xl p-4 text-base focus:ring-2 focus:ring-red-500 outline-none font-bold" />
                                </div>
                                <div>
                                    <label className="text-[10px] text-red-600 dark:text-red-400 uppercase font-black mb-1 block">Cupom Loja (R$)</label>
                                    <input type="number" step="0.01" value={ifoodCoupon} onChange={e => setIfoodCoupon(parseFloat(e.target.value))} className="w-full bg-white dark:bg-gray-900 border border-red-200 dark:border-red-800 text-gray-900 dark:text-white rounded-xl p-4 text-base focus:ring-2 focus:ring-red-500 outline-none font-bold" />
                                </div>
                            </div>
                            <div className="bg-[#E53935] p-6 rounded-2xl text-center shadow-2xl shadow-red-900/40">
                                <div className="flex items-center justify-center gap-2 mb-1">
                                  <span className="text-xs text-white/70 uppercase font-black tracking-widest">Preço para iFood (Oficial)</span>
                                  <ContextualHelp size="sm" tone="onActive" testId="combos-help-sim-ifood" title="Preço iFood Oficial" text="Preço sugerido para o iFood sem Campanha Inteligente, preservando integralmente o PV Loja." />
                                </div>
                                <span className="text-4xl font-black text-white">{formatMoney(pvIfood)}</span>
                            </div>
                        </div>

                        {/* iFood CI */}
                        <div className="bg-purple-50/30 dark:bg-purple-950/10 p-8 rounded-3xl border border-purple-100 dark:border-purple-900/30 flex flex-col justify-between">
                            <div className="mb-8">
                                <label className="text-[10px] text-purple-600 dark:text-purple-400 uppercase font-black mb-1 block">Custo Fixo CI (R$)</label>
                                <input type="number" step="0.01" value={ciVal} onChange={e => setCiVal(parseFloat(e.target.value))} className="w-full md:w-1/2 bg-white dark:bg-gray-900 border border-purple-200 dark:border-purple-800 text-gray-900 dark:text-white rounded-xl p-4 text-base focus:ring-2 focus:ring-purple-500 outline-none font-bold" />
                                <p className="text-[10px] text-purple-500 italic mt-3">*Considerando as mesmas taxas e entrega informadas no card ao lado.</p>
                            </div>
                            <div className="bg-[#B71C1C] p-6 rounded-2xl text-center shadow-2xl shadow-purple-900/40">
                                <div className="flex items-center justify-center gap-2 mb-1">
                                  <span className="text-xs text-white/70 uppercase font-black tracking-widest">Preço para iFood com CI</span>
                                  <ContextualHelp size="sm" tone="onActive" testId="combos-help-sim-ci" title="Preço iFood com CI" text="Preço do combo no iFood embutindo também o custo fixo da Campanha Inteligente (CI)." />
                                </div>
                                <span className="text-4xl font-black text-white">{formatMoney(pvCi)}</span>
                            </div>
                        </div>

                        {/* 99Food */}
                        <div className="bg-yellow-50/30 dark:bg-yellow-950/10 p-8 rounded-3xl border border-yellow-100 dark:border-yellow-900/30 flex flex-col justify-between">
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-end mb-8">
                                <div>
                                    <label className="text-[10px] text-yellow-600 dark:text-yellow-400 uppercase font-black mb-1 block">Taxa 99Food (%)</label>
                                    <input type="number" step="0.1" value={food99Fee} onChange={e => setFood99Fee(parseFloat(e.target.value))} className="w-full bg-white dark:bg-gray-900 border border-yellow-200 dark:border-yellow-800 text-gray-900 dark:text-white rounded-xl p-4 text-base focus:ring-2 focus:ring-yellow-500 outline-none font-bold" />
                                </div>
                                <div>
                                    <label className="text-[10px] text-yellow-600 dark:text-yellow-400 uppercase font-black mb-1 block">Taxa Entrega (R$)</label>
                                    <input type="number" step="0.01" value={food99Delivery} onChange={e => setFood99Delivery(parseFloat(e.target.value))} className="w-full bg-white dark:bg-gray-900 border border-yellow-200 dark:border-yellow-800 text-gray-900 dark:text-white rounded-xl p-4 text-base focus:ring-2 focus:ring-yellow-500 outline-none font-bold" />
                                </div>
                                <div>
                                    <label className="text-[10px] text-yellow-600 dark:text-yellow-400 uppercase font-black mb-1 block">Cupom Loja (R$)</label>
                                    <input type="number" step="0.01" value={food99Coupon} onChange={e => setFood99Coupon(parseFloat(e.target.value))} className="w-full bg-white dark:bg-gray-900 border border-yellow-200 dark:border-yellow-800 text-gray-900 dark:text-white rounded-xl p-4 text-base focus:ring-2 focus:ring-yellow-500 outline-none font-bold" />
                                </div>
                            </div>
                            <div className="bg-[#FBC02D] p-6 rounded-2xl text-center shadow-2xl shadow-yellow-900/40">
                                <div className="flex items-center justify-center gap-2 mb-1">
                                  <span className="text-xs text-white/70 uppercase font-black tracking-widest">Preço para 99Food</span>
                                  <ContextualHelp size="sm" tone="onActive" testId="combos-help-sim-99food" title="Preço 99Food" text="Preço do combo na 99Food garantindo que, após taxas, entrega e cupom, sobre o mesmo valor da loja." />
                                </div>
                                <span className="text-4xl font-black text-white">{formatMoney(pv99)}</span>
                            </div>
                        </div>

                        {/* Keeta */}
                        <div className="bg-green-50/30 dark:bg-green-950/10 p-8 rounded-3xl border border-green-100 dark:border-green-900/30 flex flex-col justify-between">
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-end mb-8">
                                <div>
                                    <label className="text-[10px] text-green-600 dark:text-green-400 uppercase font-black mb-1 block">Taxa KeeTa (%)</label>
                                    <input type="number" step="0.1" value={keetaFee} onChange={e => setKeetaFee(parseFloat(e.target.value))} className="w-full bg-white dark:bg-gray-900 border border-green-200 dark:border-green-800 text-gray-900 dark:text-white rounded-xl p-4 text-base focus:ring-2 focus:ring-green-500 outline-none font-bold" />
                                </div>
                                <div>
                                    <label className="text-[10px] text-green-600 dark:text-green-400 uppercase font-black mb-1 block">Taxa Entrega (R$)</label>
                                    <input type="number" step="0.01" value={keetaDelivery} onChange={e => setKeetaDelivery(parseFloat(e.target.value))} className="w-full bg-white dark:bg-gray-900 border border-green-200 dark:border-green-800 text-gray-900 dark:text-white rounded-xl p-4 text-base focus:ring-2 focus:ring-green-500 outline-none font-bold" />
                                </div>
                                <div>
                                    <label className="text-[10px] text-green-600 dark:text-green-400 uppercase font-black mb-1 block">Cupom Loja (R$)</label>
                                    <input type="number" step="0.01" value={keetaCoupon} onChange={e => setKeetaCoupon(parseFloat(e.target.value))} className="w-full bg-white dark:bg-gray-900 border border-green-200 dark:border-green-800 text-gray-900 dark:text-white rounded-xl p-4 text-base focus:ring-2 focus:ring-green-500 outline-none font-bold" />
                                </div>
                            </div>
                            <div className="bg-[#43A047] p-6 rounded-2xl text-center shadow-2xl shadow-green-900/40">
                                <div className="flex items-center justify-center gap-2 mb-1">
                                  <span className="text-xs text-white/70 uppercase font-black tracking-widest">Preço para KeeTa (Oficial)</span>
                                  <ContextualHelp size="sm" tone="onActive" testId="combos-help-sim-keeta" title="Preço Keeta Oficial" text="Preço do combo na Keeta cobrindo comissão, pagamento online, entrega e cupom da loja." />
                                </div>
                                <span className="text-4xl font-black text-white">{formatMoney(pvKeeta)}</span>
                            </div>
                        </div>
                     </div>

                 </div>

              </div>
              )}
              
              {/* Rodapé Fixado */}
              {selectedComboType && (
              <div className="sticky bottom-0 z-10 flex items-center justify-end gap-3 p-4 sm:p-5 bg-white dark:bg-gray-800 border-t border-gray-200 dark:border-gray-700 shrink-0 shadow-sm">
                 <button title="Descartar as alterações e fechar sem salvar" onClick={handleCloseModal} className="px-5 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-300 font-bold text-xs uppercase transition">Descartar</button>
                 <button title="Salvar o combo e os preços calculados" onClick={handleSave} className="px-6 py-2.5 rounded-xl bg-brand-red hover:bg-red-700 text-white font-bold text-xs uppercase shadow-lg shadow-red-900/20 transition">Salvar Combo e Preços</button>
              </div>
              )}

           </div>
        </div>
      )}

      {/* Modal de Gerenciamento de Categorias de Combos */}
      {isManageCategoriesOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-fade-in">
          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl w-[90%] md:w-full md:max-w-[800px] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            {/* Cabeçalho */}
            <div className="sticky top-0 z-10 p-5 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between bg-white dark:bg-gray-800 shrink-0">
              <div className="flex items-center gap-2">
                <span className="text-xl">📁</span>
                <h3 className="text-base font-bold text-gray-900 dark:text-white uppercase tracking-wider">Gerenciar Categorias</h3>
              </div>
              <button title="Fechar o gerenciamento de categorias" 
                onClick={() => {
                  setIsManageCategoriesOpen(false);
                  setEditingCategoryIndex(null);
                }} 
                className="text-gray-400 hover:text-gray-700 dark:hover:text-white transition-colors p-1 rounded-lg"
                aria-label="Fechar modal"
              >
                <X size={20}/>
              </button>
            </div>

            {/* Conteúdo */}
            <div className="p-6 overflow-y-auto space-y-4 flex-1">
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Aqui você pode renomear ou excluir as categorias dos seus combos de forma permanente. As categorias <strong className="text-brand-red">Padrão</strong> e <strong className="text-brand-red">Dados Importados</strong> são vitais e não podem ser excluídas.
              </p>

              <div className="divide-y divide-gray-100 dark:divide-gray-800 border-t border-b border-gray-100 dark:border-gray-800">
                {comboCategories.map((cat, idx) => {
                  const isEssential = cat === 'Padrão' || cat === 'Dados Importados';
                  const isEditing = editingCategoryIndex === idx;

                  // Conta quantos combos estão nessa categoria atualmente
                  const comboCount = (combos || []).filter(c => (c.category || 'Padrão') === cat).length;

                  return (
                    <div key={idx} className="py-3.5 flex items-center justify-between gap-4">
                      {isEditing ? (
                        <div className="flex-1 flex gap-2">
                          <input
                            type="text"
                            value={editingCategoryName}
                            onChange={(e) => setEditingCategoryName(e.target.value)}
                            className="bg-gray-100 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white rounded-xl py-2 px-3 text-sm focus:ring-2 focus:ring-brand-red outline-none font-bold flex-1"
                            autoFocus
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleRenameCategory(idx, editingCategoryName);
                              if (e.key === 'Escape') setEditingCategoryIndex(null);
                            }}
                          />
                          <button title="Salvar o novo nome desta categoria"
                            onClick={() => handleRenameCategory(idx, editingCategoryName)}
                            className="bg-emerald-500 hover:bg-emerald-600 text-white px-3 py-2 rounded-xl text-xs font-bold transition active:scale-95"
                          >
                            Salvar
                          </button>
                          <button title="Cancelar a renomeação sem salvar"
                            onClick={() => setEditingCategoryIndex(null)}
                            className="bg-gray-200 dark:bg-gray-800 hover:bg-gray-300 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300 px-3 py-2 rounded-xl text-xs font-bold transition active:scale-95"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="flex flex-col">
                            <span className="font-bold text-sm text-gray-900 dark:text-white flex items-center gap-1.5">
                              {cat}
                              {isEssential && (
                                <span className="text-[9px] bg-red-50 dark:bg-red-950/30 text-brand-red px-1.5 py-0.5 rounded font-black uppercase tracking-wider">
                                  Sistema
                                </span>
                              )}
                            </span>
                            <span className="text-[11px] text-gray-400 block mt-0.5">
                              {comboCount} {comboCount === 1 ? 'combo associado' : 'combos associados'}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              onClick={() => {
                                setEditingCategoryIndex(idx);
                                setEditingCategoryName(cat);
                              }}
                              className="text-blue-500 hover:text-blue-600 dark:text-blue-400 dark:hover:text-blue-300 p-2 rounded-lg hover:bg-blue-50 dark:hover:bg-blue-950/20 transition-colors"
                              title="Renomear categoria"
                            >
                              <Edit2 size={16} />
                            </button>
                            {!isEssential && (
                              <button
                                onClick={() => handleDeleteCategory(idx)}
                                className="text-gray-400 hover:text-red-500 p-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/20 transition-colors"
                                title="Excluir categoria"
                              >
                                <Trash size={16} />
                              </button>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Rodapé */}
            <div className="sticky bottom-0 z-10 p-4 sm:p-5 border-t border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 flex justify-end shrink-0 shadow-sm">
              <button title="Fechar esta janela"
                onClick={() => {
                  setIsManageCategoriesOpen(false);
                  setEditingCategoryIndex(null);
                }}
                className="px-5 py-2.5 bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-300 font-bold rounded-xl text-xs uppercase tracking-wider transition"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Modal Simulador Oficial de Combo nos 5 Canais */}
      {simulatorComboId && (() => {
        const targetCombo = (combos || []).find(c => c.id === simulatorComboId);
        if (!targetCombo) return null;
        return (
          <ComboSimulatorModal
            isOpen={true}
            onClose={() => setSimulatorComboId(null)}
            combo={targetCombo}
            products={products || []}
            ingredients={ingredients}
            ingredientCategories={ingredientCategories}
            getIngredientRealCost={getIngredientRealCost}
            getProductCMV={getProductCMV}
            cfiConfig={cfi}
            totalCfiPercent={totalCfiPercent}
            platformConfig={platformConfig}
            defaultComboProfitMargin={defaultComboProfitMargin}
            initialChannel={simulatorInitialChannel}
            onSaveComboPatch={(id, patch) => updateCombo(id, patch)}
          />
        );
      })()}
      {!embeddedInPricing && !onOpenGlobalConfig && (
        <PlatformDefaultsModal
          isOpen={showStandaloneGlobalModal}
          onClose={() => setShowStandaloneGlobalModal(false)}
          platformConfig={platformConfig}
          updatePlatformConfig={updatePlatformConfig}
          defaultProductProfitMargin={defaultProductProfitMargin}
          defaultComboProfitMargin={defaultComboProfitMargin}
          onUpdateDefaultMargins={updateDefaultMargins}
        />
      )}
    </>
  );
};

const Combos: React.FC<CombosWorkspaceProps> = (props) => <CombosWorkspace {...props} />;

export default Combos;
