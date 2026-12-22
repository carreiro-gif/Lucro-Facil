import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  AlertTriangle,
  Calculator,
  HelpCircle,
  Info,
  LayoutGrid,
  Package,
  Settings,
  ShoppingBag,
  Sparkles,
  Table2,
  X,
} from 'lucide-react';
import { Product } from '../types';
import { formatMoney, formatPercent } from '../constants';
import { IFoodLogo, Food99Logo, KeetaLogo } from '../components/PlatformLogos';
import { ExportReportButton } from '../components/ExportReportButton';
import { exportPricingReport } from '../utils/pdfExport';
import {
  calculateCfiBreakdown,
  computeProductPricingSnapshot,
} from '../components/pricing/pricingCalc';
import { ProductPricingView } from '../components/pricing/ProductPricingView';
import { PlatformDefaultsModal } from '../components/pricing/PlatformDefaultsModal';
import { ContextualHelp } from '../components/pricing/ContextualHelp';
import { PricingSectionKey } from '../components/pricing/pricingNavigation';
import { CombosWorkspace } from './Combos';
import { resolveProductCategory } from '../services/catalogAdapter';

export interface PricingPageProps {
  activeSection?: PricingSectionKey;
  onSectionChange?: (section: PricingSectionKey) => void;
  initialComboEditId?: string | null;
  onInitialComboEditConsumed?: () => void;
}

const ThHelp: React.FC<{
  label: React.ReactNode;
  helpTitle: string;
  helpText: string;
  testId: string;
  tone?: 'neutral' | 'onActive';
}> = ({ label, helpTitle, helpText, testId, tone = 'neutral' }) => (
  <div className="inline-flex items-center justify-center gap-1">
    <span>{label}</span>
    <ContextualHelp testId={testId} title={helpTitle} text={helpText} tone={tone} />
  </div>
);

const PricingTableHeader: React.FC = () => (
  <thead className="bg-gray-50 dark:bg-[#0f111a] text-gray-500 dark:text-gray-400 text-[10px] uppercase font-bold tracking-wider">
    <tr>
      <th className="p-3 border-b border-gray-200 dark:border-gray-800 sticky top-0 left-0 z-40 bg-gray-50 dark:bg-[#0f111a] w-56 text-left shadow-[2px_0_5px_-2px_rgba(0,0,0,0.15)]">
        Produto
      </th>
      <th className="p-3 border-b border-gray-200 dark:border-gray-800 text-center bg-gray-50 dark:bg-[#0f111a] w-24 sticky top-0 z-20">
        <ThHelp
          label="CMV + Emb"
          testId="table-help-cmv"
          helpTitle="CMV + Embalagem"
          helpText="Custo total dos ingredientes e embalagens da ficha técnica do produto."
        />
      </th>
      <th className="p-3 border-b border-gray-200 dark:border-gray-800 text-center bg-gray-50 dark:bg-[#0f111a] w-20 sticky top-0 z-20">
        <ThHelp
          label="CFI %"
          testId="table-help-cfi"
          helpTitle="CFI %"
          helpText="Percentual de Custos Fixos Integrados aplicados sobre o faturamento para cobrir despesas fixas e taxas do negócio."
        />
      </th>
      <th className="p-3 border-b border-gray-200 dark:border-gray-800 text-center w-24 bg-gray-50 dark:bg-[#0f111a] sticky top-0 z-20">
        <ThHelp
          label="Lucro %"
          testId="table-help-margin"
          helpTitle="Meta de Lucro (%)"
          helpText="Margem de lucro líquido desejada que guia o cálculo dos preços sugeridos nos canais."
        />
      </th>
      <th className="p-3 border-b border-gray-200 dark:border-gray-800 text-center w-32 bg-gray-200 dark:bg-[#1f2937] text-gray-900 dark:text-white border-x border-gray-300 dark:border-gray-700 sticky top-0 z-20">
        <ThHelp
          label="PV Loja"
          testId="table-help-pv-loja"
          helpTitle="Preço de Venda Loja"
          helpText="Preço sugerido na venda direta considerando CMV, CFI da Empresa e meta de lucro."
        />
      </th>
      <th className="p-3 border-b border-red-100 dark:border-gray-800 bg-red-50 dark:bg-red-900/10 text-center border-l border-gray-200 dark:border-gray-800 w-20 text-red-900 dark:text-red-100 sticky top-0 z-20">
        <ThHelp
          label="Ifood %"
          testId="table-help-ifood-fee"
          helpTitle="Comissão iFood (%)"
          helpText="Taxa base de comissão cobrada pelo iFood conforme o plano do produto."
        />
      </th>
      <th className="p-3 border-b border-red-100 dark:border-gray-800 bg-red-50 dark:bg-red-900/10 text-center w-20 text-red-900 dark:text-red-100 sticky top-0 z-20">
        <ThHelp
          label="Online %"
          testId="table-help-ifood-online"
          helpTitle="Pagamento Online iFood (%)"
          helpText="Taxa adicional de pagamento via aplicativo ou carteira no iFood."
        />
      </th>
      <th className="p-3 border-b border-red-100 dark:border-gray-800 bg-red-50 dark:bg-red-900/10 text-center w-20 text-red-900 dark:text-red-100 sticky top-0 z-20">
        <ThHelp
          label="Antec. %"
          testId="table-help-ifood-antec"
          helpTitle="Antecipação iFood (%)"
          helpText="Taxa extra aplicada quando há antecipação de repasse no iFood."
        />
      </th>
      <th className="p-3 border-b border-red-100 dark:border-gray-800 bg-red-50 dark:bg-red-900/10 text-center w-24 text-red-900 dark:text-red-100 sticky top-0 z-20">
        <ThHelp
          label="Entrega R$"
          testId="table-help-ifood-delivery"
          helpTitle="Entrega iFood (R$)"
          helpText="Custo fixo de entrega repassado no preço sugerido do iFood."
        />
      </th>
      <th className="p-3 border-b border-red-100 dark:border-gray-800 bg-red-50 dark:bg-red-900/10 text-center w-24 text-red-900 dark:text-red-100 sticky top-0 z-20">
        <ThHelp
          label="Cupom R$"
          testId="table-help-ifood-coupon"
          helpTitle="Cupom da Loja no iFood (R$)"
          helpText="Desconto médio custeado pelo restaurante embutido no preço sugerido do iFood."
        />
      </th>
      <th className="p-3 border-b border-red-200 dark:border-gray-800 bg-[#E53935] text-center text-white font-bold border-x border-red-300 dark:border-red-800 w-32 sticky top-0 z-20">
        <div className="flex items-center justify-center gap-1">
          <IFoodLogo className="w-4 h-4 shrink-0" />
          <span>PV Ifood</span>
          <ContextualHelp
            testId="table-help-pv-ifood"
            title="Preço Sugerido iFood"
            text="Preço final calculado para preservar sua meta de lucro após CMV, CFI e taxas do iFood."
            tone="onActive"
          />
        </div>
      </th>
      <th className="p-3 border-b border-purple-100 dark:border-gray-800 bg-purple-50 dark:bg-purple-900/10 text-center w-24 text-purple-900 dark:text-purple-100 sticky top-0 z-20">
        <ThHelp
          label="CI (R$)"
          testId="table-help-ifood-ci"
          helpTitle="Cupom Inteligente / CI (R$)"
          helpText="Valor de subsídio aplicado para calcular o preço sugerido da coluna PV CI no iFood."
        />
      </th>
      <th className="p-3 border-b border-purple-200 dark:border-gray-800 bg-[#B71C1C] text-center text-white font-bold border-x border-purple-300 dark:border-purple-800 w-32 sticky top-0 z-20">
        <div className="flex items-center justify-center gap-1">
          <IFoodLogo className="w-4 h-4 shrink-0 opacity-90" />
          <span>PV CI</span>
          <ContextualHelp
            testId="table-help-pv-ci"
            title="Preço com Cupom Inteligente"
            text="Preço sugerido considerando a estratégia de Cupom Inteligente (CI) no iFood."
            tone="onActive"
          />
        </div>
      </th>
      <th className="p-3 border-b border-yellow-105 dark:border-gray-800 bg-yellow-50 dark:bg-yellow-900/10 text-center w-20 text-yellow-900 dark:text-yellow-100 sticky top-0 z-20">
        <ThHelp
          label="Taxa %"
          testId="table-help-food99-fee"
          helpTitle="Comissão 99Food (%)"
          helpText="Comissão base da 99Food aplicada ao cálculo da tabela."
        />
      </th>
      <th className="p-3 border-b border-yellow-105 dark:border-gray-800 bg-yellow-50 dark:bg-yellow-900/10 text-center w-20 text-yellow-900 dark:text-yellow-100 sticky top-0 z-20">
        <ThHelp
          label="Online %"
          testId="table-help-food99-online"
          helpTitle="Pagamento Online 99Food (%)"
          helpText="Taxa de processamento online de pagamentos na 99Food."
        />
      </th>
      <th className="p-3 border-b border-yellow-105 dark:border-gray-800 bg-yellow-50 dark:bg-yellow-900/10 text-center w-24 text-yellow-900 dark:text-yellow-100 sticky top-0 z-20">
        <ThHelp
          label="Entrega R$"
          testId="table-help-food99-delivery"
          helpTitle="Entrega 99Food (R$)"
          helpText="Custo fixo de entrega usado na coluna base da 99Food."
        />
      </th>
      <th className="p-3 border-b border-yellow-105 dark:border-gray-800 bg-yellow-50 dark:bg-yellow-900/10 text-center w-20 text-yellow-900 dark:text-yellow-100 sticky top-0 z-20">
        <ThHelp
          label="Antec. %"
          testId="table-help-food99-antec"
          helpTitle="Antecipação 99Food (%)"
          helpText="Taxa de antecipação de repasse contratada na 99Food."
        />
      </th>
      <th className="p-3 border-b border-yellow-105 dark:border-gray-800 bg-yellow-50 dark:bg-yellow-900/10 text-center w-24 text-yellow-900 dark:text-yellow-100 sticky top-0 z-20">
        <ThHelp
          label="Cupom R$"
          testId="table-help-food99-coupon"
          helpTitle="Cupom 99Food (R$)"
          helpText="Desconto em R$ assumido pelo restaurante na precificação base da 99Food."
        />
      </th>
      <th className="p-3 border-b border-yellow-200 dark:border-gray-800 bg-[#FBC02D] text-center text-white font-bold border-x border-yellow-300 dark:border-yellow-700 w-32 sticky top-0 z-20">
        <div className="flex items-center justify-center gap-1 text-black">
          <Food99Logo className="w-4 h-4 shrink-0" />
          <span>PV 99Food</span>
          <ContextualHelp
            testId="table-help-pv-food99"
            title="Preço Sugerido 99Food"
            text="Preço sugerido na 99Food na visão em tabela. Use a Visão por Produto para simular faixas de distância, campanhas e acréscimo de 5%."
            tone="onActive"
          />
        </div>
      </th>
      <th className="p-3 border-b border-green-100 dark:border-gray-800 bg-green-50 dark:bg-green-900/10 text-center w-20 text-green-900 dark:text-green-100 sticky top-0 z-20">
        <ThHelp
          label="Taxa %"
          testId="table-help-keeta-fee"
          helpTitle="Comissão Keeta (%)"
          helpText="Comissão base da Keeta configurada para o produto."
        />
      </th>
      <th className="p-3 border-b border-green-100 dark:border-gray-800 bg-green-50 dark:bg-green-900/10 text-center w-20 text-green-900 dark:text-green-100 sticky top-0 z-20">
        <ThHelp
          label="Online %"
          testId="table-help-keeta-online"
          helpTitle="Pagamento Online Keeta (%)"
          helpText="Taxa de processamento online na Keeta."
        />
      </th>
      <th className="p-3 border-b border-green-100 dark:border-gray-800 bg-green-50 dark:bg-green-900/10 text-center w-24 text-green-900 dark:text-green-100 sticky top-0 z-20">
        <ThHelp
          label="Entrega R$"
          testId="table-help-keeta-delivery"
          helpTitle="Entrega Keeta (R$)"
          helpText="Custo fixo de entrega usado na tabela para a Keeta."
        />
      </th>
      <th className="p-3 border-b border-green-100 dark:border-gray-800 bg-green-50 dark:bg-green-900/10 text-center w-20 text-green-900 dark:text-green-100 sticky top-0 z-20">
        <ThHelp
          label="Antec. %"
          testId="table-help-keeta-antec"
          helpTitle="Antecipação Keeta (%)"
          helpText="Taxa de antecipação contratada na Keeta."
        />
      </th>
      <th className="p-3 border-b border-green-100 dark:border-gray-800 bg-green-50 dark:bg-green-900/10 text-center w-24 text-green-900 dark:text-green-100 sticky top-0 z-20">
        <ThHelp
          label="Cupom R$"
          testId="table-help-keeta-coupon"
          helpTitle="Cupom Keeta (R$)"
          helpText="Valor de cupom embutido no cálculo da tabela para a Keeta."
        />
      </th>
      <th className="p-3 border-b border-green-200 dark:border-gray-800 bg-[#43A047] text-center text-white font-bold border-x border-green-300 dark:border-green-700 w-32 sticky top-0 z-20">
        <div className="flex items-center justify-center gap-1">
          <KeetaLogo className="w-4 h-4 shrink-0" />
          <span>PV Keeta</span>
          <ContextualHelp
            testId="table-help-pv-keeta"
            title="Preço Sugerido Keeta"
            text="Preço sugerido base na Keeta. Use a Visão por Produto para simular Logística Keeta/própria, faixas de distância, 4 modos de frete e cupons."
            tone="onActive"
          />
        </div>
      </th>
    </tr>
  </thead>
);

const TableNumberCellInput: React.FC<{
  value: number;
  onChangeValue: (val: number) => void;
  className: string;
  ariaLabel: string;
}> = ({ value, onChangeValue, className, ariaLabel }) => {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState('');

  const display = focused ? draft : Number.isFinite(value) ? String(value) : '0';

  return (
    <input
      type="number"
      step="0.1"
      min="0"
      aria-label={ariaLabel}
      className={className}
      value={display}
      onFocus={(e) => {
        setFocused(true);
        setDraft(Number.isFinite(value) ? String(value) : '');
        e.target.select();
      }}
      onChange={(e) => {
        const raw = e.target.value;
        setDraft(raw);
        const parsed = parseFloat(raw);
        if (!Number.isNaN(parsed) && parsed >= 0) {
          onChangeValue(parsed);
        } else if (raw === '') {
          onChangeValue(0);
        }
      }}
      onBlur={() => {
        setFocused(false);
        const parsed = parseFloat(draft);
        if (Number.isNaN(parsed) || parsed < 0) {
          onChangeValue(0);
        }
      }}
    />
  );
};

const bulkColumnsList = [
  { key: 'profitMargin', label: 'Meta de Lucro / Margem (%)', unit: '%' },
  { key: 'ifood.fee', label: 'iFood - Taxa Básica (%)', unit: '%' },
  { key: 'ifood.onlinePayment', label: 'iFood - Pagamento Online (%)', unit: '%' },
  { key: 'ifood.anticipation', label: 'iFood - Antecipação (%)', unit: '%' },
  { key: 'ifood.delivery', label: 'iFood - Taxa de Entrega (R$)', unit: 'R$' },
  { key: 'ifood.coupon', label: 'iFood - Cupom do Restaurante (R$)', unit: 'R$' },
  { key: 'ifood.ciValue', label: 'iFood - Cupom Inteligente / CI (R$)', unit: 'R$' },
  { key: 'food99.fee', label: '99Food - Taxa Básica (%)', unit: '%' },
  { key: 'food99.onlinePayment', label: '99Food - Pagamento Online (%)', unit: '%' },
  { key: 'food99.delivery', label: '99Food - Taxa de Entrega (R$)', unit: 'R$' },
  { key: 'food99.anticipation', label: '99Food - Antecipação (%)', unit: '%' },
  { key: 'food99.coupon', label: '99Food - Cupom (R$)', unit: 'R$' },
  { key: 'keeta.fee', label: 'Keeta - Taxa Básica (%)', unit: '%' },
  { key: 'keeta.onlinePayment', label: 'Keeta - Pagamento Online (%)', unit: '%' },
  { key: 'keeta.delivery', label: 'Keeta - Taxa de Entrega (R$)', unit: 'R$' },
  { key: 'keeta.anticipation', label: 'Keeta - Antecipação (%)', unit: '%' },
  { key: 'keeta.coupon', label: 'Keeta - Cupom (R$)', unit: 'R$' },
];

const Pricing: React.FC<PricingPageProps> = ({
  activeSection,
  onSectionChange,
  initialComboEditId,
  onInitialComboEditConsumed,
}) => {
  const {
    cfi,
    products,
    ingredients,
    ingredientCategories,
    menuCategories,
    platformConfig,
    calculateFixedCostPercent,
    updateProduct,
    bulkUpdateProductsPricing,
    updatePlatformConfig,
    defaultProductProfitMargin,
    defaultComboProfitMargin,
    updateDefaultMargins,
    getSortedProducts,
    getProductCMV,
    resolveCatalogProductItem,
    getIngredientRealCost,
    storeInfo,
  } = useApp();

  const [internalSection, setInternalSection] = useState<PricingSectionKey>('products');
  const currentSection: PricingSectionKey = activeSection ?? internalSection;
  const handleSelectSection = (nextSection: PricingSectionKey) => {
    setInternalSection(nextSection);
    if (onSectionChange) {
      onSectionChange(nextSection);
    }
  };

  const [viewMode, setViewMode] = useState<'product' | 'table'>('product');
  const [showGlobalConfigModal, setShowGlobalConfigModal] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  const [selectedBulkKey, setSelectedBulkKey] = useState('profitMargin');
  const [bulkValString, setBulkValString] = useState('');
  const [bulkStatusMsg, setBulkStatusMsg] = useState('');
  const [bulkErrorMsg, setBulkErrorMsg] = useState('');
  const [showBulkConfirmModal, setShowBulkConfirmModal] = useState(false);

  const fixedCostPct = calculateFixedCostPercent();
  const cfiBreakdown = useMemo(
    () => calculateCfiBreakdown(cfi, fixedCostPct),
    [cfi, fixedCostPct]
  );
  const totalCfiCost = cfiBreakdown.totalCfiCost;

  const sortedCategories = useMemo(
    () => [...(menuCategories || [])].sort((a, b) => a.order - b.order),
    [menuCategories]
  );
  const sortedProducts = useMemo(
    () => getSortedProducts() || [],
    [getSortedProducts, products]
  );

  // Grouped by Category in exact order
  const filteredProductsByGroup = useMemo(() => {
    const groups: Record<string, Product[]> = {};

    sortedCategories.forEach((cat) => {
      groups[cat.name] = [];
    });
    groups['Sem Categoria'] = [];

    (sortedProducts || []).forEach((p) => {
      const resolvedCat = resolveProductCategory(p, sortedCategories);
      const resolvedCategoryName =
        resolvedCat.isRegistered && groups[resolvedCat.categoryName]
          ? resolvedCat.categoryName
          : groups[p.category]
          ? p.category
          : 'Sem Categoria';

      if (groups[resolvedCategoryName]) groups[resolvedCategoryName].push(p);
      else groups['Sem Categoria'].push(p);
    });

    return groups;
  }, [sortedProducts, sortedCategories]);

  const handleApplyBulkUpdate = () => {
    const val = parseFloat(bulkValString);
    if (isNaN(val) || val < 0) {
      setBulkErrorMsg('Por favor, insira um valor válido positivo (ou zero).');
      setTimeout(() => setBulkErrorMsg(''), 5000);
      return;
    }
    setBulkErrorMsg('');
    setShowBulkConfirmModal(true);
  };

  const handleConfirmBulkUpdate = () => {
    const val = parseFloat(bulkValString);
    if (isNaN(val) || val < 0) return;

    bulkUpdateProductsPricing(selectedBulkKey, val);

    const selectedCol = bulkColumnsList.find((c) => c.key === selectedBulkKey);
    const unit = selectedCol ? selectedCol.unit : '';

    setBulkStatusMsg(
      `Sucesso! Todos os lanches foram alterados para ${val}${unit} na coluna ${
        selectedCol?.label || 'selecionada'
      }.`
    );
    setBulkValString('');
    setShowBulkConfirmModal(false);
    setTimeout(() => setBulkStatusMsg(''), 7050);
  };

  const handleUpdatePricing = (productId: string, key: string, value: number) => {
    const safeValue = Number.isFinite(value) && value >= 0 ? value : 0;
    const product = sortedProducts.find((p) => p.id === productId);
    if (!product) return;

    const newPricing = { ...(product.pricing || {}) };
    if (key.includes('.')) {
      const [parent, child] = key.split('.') as ['ifood' | 'ifoodHits' | 'food99' | 'keeta', string];
      newPricing[parent] = {
        ...(newPricing[parent] || {}),
        [child]: safeValue,
      } as any;
    } else if (key === 'profitMargin') {
      newPricing.profitMargin = safeValue;
    }

    updateProduct(productId, { pricing: newPricing });
  };

  const handleResetChannelPricing = (
    productId: string,
    channel: 'ifood' | 'food99' | 'keeta'
  ) => {
    const product = sortedProducts.find((p) => p.id === productId);
    if (!product) return;
    const newPricing = { ...(product.pricing || {}) };
    if (channel === 'ifood' && newPricing.ifood?.practicedPrice !== undefined) {
      newPricing.ifood = { practicedPrice: newPricing.ifood.practicedPrice };
    } else if (channel === 'food99' && newPricing.food99?.practicedPrice !== undefined) {
      newPricing.food99 = { practicedPrice: newPricing.food99.practicedPrice };
    } else if (channel === 'keeta' && newPricing.keeta?.practicedPrice !== undefined) {
      newPricing.keeta = { practicedPrice: newPricing.keeta.practicedPrice };
    } else {
      delete newPricing[channel];
    }
    updateProduct(productId, { pricing: newPricing });
  };

  const handleUpdateFixedPrice = (productId: string, fixedPriceStore: number) => {
    const safeValue = Number.isFinite(fixedPriceStore) && fixedPriceStore >= 0 ? fixedPriceStore : 0;
    updateProduct(productId, { fixedPriceStore: safeValue });
  };

  const renderCategoryTable = (groupKey: string, categoryTitle: string, groupItems: Product[]) => {
    if (groupItems.length === 0) return null;

    return (
      <div
        key={groupKey}
        className="border border-gray-200 dark:border-gray-800 rounded-xl shadow-lg min-w-[2400px] bg-white dark:bg-gray-900"
      >
        <div className="bg-gray-100 dark:bg-[#1f2937] px-4 py-3 border-b border-gray-200 dark:border-gray-800 flex items-center gap-3 sticky left-0 z-50 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)]">
          <h3 className="text-sm font-black text-gray-900 dark:text-white uppercase tracking-wider">
            {categoryTitle}
          </h3>
          <span className="bg-gray-200 dark:bg-gray-800 text-gray-700 dark:text-gray-300 text-[10px] px-2 py-0.5 rounded-full font-bold tabular-nums">
            {groupItems.length} {groupItems.length === 1 ? 'ITEM' : 'ITENS'}
          </span>
        </div>

        <table className="w-full text-left border-collapse" style={{ tableLayout: 'fixed' }}>
          <PricingTableHeader />
          <tbody className="divide-y divide-gray-100 dark:divide-gray-800 text-xs tabular-nums">
            {groupItems.map((product, pIndex) => {
              const cmv = getProductCMV(product);
              const snap = computeProductPricingSnapshot(
                product,
                cmv,
                totalCfiCost,
                platformConfig
              );

              const isOdd = pIndex % 2 === 1;
              const rowBgClass = isOdd
                ? 'bg-slate-100/60 dark:bg-slate-800/10 hover:bg-slate-200/50 dark:hover:bg-slate-800/25'
                : 'bg-white dark:bg-gray-900/25 hover:bg-slate-50 dark:hover:bg-gray-800/25';
              const stickyBgClass = isOdd
                ? 'bg-[#f1f5f9] dark:bg-[#111320]'
                : 'bg-white dark:bg-[#181a28]';

              return (
                <tr key={product.id} className={`${rowBgClass} transition group`}>
                  <td
                    className={`p-3 font-bold text-gray-900 dark:text-white sticky left-0 z-20 ${stickyBgClass} border-r border-gray-200 dark:border-gray-800 group-hover:bg-gray-50 dark:group-hover:bg-gray-800 transition-colors text-left shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)] whitespace-nowrap overflow-hidden text-ellipsis max-w-[224px]`}
                    title={product.name}
                  >
                    {product.name}
                  </td>
                  <td className="p-3 text-gray-500 dark:text-gray-400 text-center font-mono bg-gray-50/20 dark:bg-gray-900/10">
                    {formatMoney(snap.cmv)}
                  </td>
                  <td className="p-3 text-center text-gray-600 dark:text-gray-400 bg-gray-50/20 dark:bg-gray-900/10">
                    {formatPercent(totalCfiCost)}
                  </td>
                  <td className="p-3 text-center bg-gray-50/20 dark:bg-gray-900/10">
                    <TableNumberCellInput
                      ariaLabel={`${product.name} Lucro %`}
                      className="bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white w-14 py-1 text-center rounded focus:outline-none focus:ring-1 focus:ring-brand-red"
                      value={snap.profitMargin}
                      onChangeValue={(val) => handleUpdatePricing(product.id, 'profitMargin', val)}
                    />
                  </td>
                  <td className="p-3 text-center font-bold text-base text-gray-900 dark:text-white bg-gray-200/40 dark:bg-gray-800/30 border-x border-gray-300 dark:border-gray-700">
                    {formatMoney(snap.storePrice)}
                  </td>

                  {/* iFood */}
                  <td className="p-3 text-center bg-red-50/30 dark:bg-red-900/5 border-l border-gray-200 dark:border-gray-800">
                    <TableNumberCellInput
                      ariaLabel={`${product.name} iFood Taxa %`}
                      className="w-10 bg-transparent text-gray-900 dark:text-gray-300 text-center outline-none border-b border-transparent hover:border-red-300 dark:hover:border-gray-600 focus:border-brand-red"
                      value={snap.ifood.fee}
                      onChangeValue={(val) => handleUpdatePricing(product.id, 'ifood.fee', val)}
                    />
                  </td>
                  <td className="p-3 text-center bg-red-50/30 dark:bg-red-900/5">
                    <TableNumberCellInput
                      ariaLabel={`${product.name} iFood Online %`}
                      className="w-10 bg-transparent text-gray-900 dark:text-gray-300 text-center outline-none border-b border-transparent hover:border-red-300 dark:hover:border-gray-600 focus:border-brand-red"
                      value={snap.ifood.onlinePayment}
                      onChangeValue={(val) =>
                        handleUpdatePricing(product.id, 'ifood.onlinePayment', val)
                      }
                    />
                  </td>
                  <td className="p-3 text-center bg-red-50/30 dark:bg-red-900/5">
                    <TableNumberCellInput
                      ariaLabel={`${product.name} iFood Antecipação %`}
                      className="w-10 bg-transparent text-gray-900 dark:text-gray-300 text-center outline-none border-b border-transparent hover:border-red-300 dark:hover:border-gray-600 focus:border-brand-red"
                      value={snap.ifood.anticipation}
                      onChangeValue={(val) =>
                        handleUpdatePricing(product.id, 'ifood.anticipation', val)
                      }
                    />
                  </td>
                  <td className="p-3 text-center bg-red-50/30 dark:bg-red-900/5">
                    <TableNumberCellInput
                      ariaLabel={`${product.name} iFood Entrega R$`}
                      className="w-12 bg-transparent text-gray-900 dark:text-gray-300 text-center outline-none border-b border-transparent hover:border-red-300 dark:hover:border-gray-600 focus:border-brand-red"
                      value={snap.ifood.delivery}
                      onChangeValue={(val) =>
                        handleUpdatePricing(product.id, 'ifood.delivery', val)
                      }
                    />
                  </td>
                  <td className="p-3 text-center bg-red-50/30 dark:bg-red-900/5">
                    <TableNumberCellInput
                      ariaLabel={`${product.name} iFood Cupom R$`}
                      className="w-12 bg-transparent text-gray-900 dark:text-gray-300 text-center outline-none border-b border-transparent hover:border-red-300 dark:hover:border-gray-600 focus:border-brand-red"
                      value={snap.ifood.coupon}
                      onChangeValue={(val) => handleUpdatePricing(product.id, 'ifood.coupon', val)}
                    />
                  </td>
                  <td className="p-3 text-center font-bold text-base text-white bg-[#E53935] border-x border-red-300 dark:border-red-800">
                    <div className="flex items-center justify-center gap-1.5">
                      <IFoodLogo className="w-4 h-4 shrink-0 brightness-110" />
                      <span>{formatMoney(snap.ifood.price)}</span>
                    </div>
                  </td>
                  <td className="p-3 text-center bg-purple-50/30 dark:bg-purple-900/5">
                    <TableNumberCellInput
                      ariaLabel={`${product.name} iFood CI R$`}
                      className="w-12 bg-transparent text-gray-900 dark:text-gray-300 text-center outline-none border-b border-transparent hover:border-purple-300 dark:hover:border-gray-600 focus:border-purple-500"
                      value={snap.ifood.ciValue}
                      onChangeValue={(val) => handleUpdatePricing(product.id, 'ifood.ciValue', val)}
                    />
                  </td>
                  <td className="p-3 text-center font-bold text-base text-white bg-[#B71C1C] border-x border-purple-300 dark:border-purple-800">
                    <div className="flex items-center justify-center gap-1.5">
                      <IFoodLogo className="w-4 h-4 shrink-0 brightness-110 opacity-90" />
                      <span>{formatMoney(snap.ifood.ciPrice)}</span>
                    </div>
                  </td>

                  {/* 99Food */}
                  <td className="p-3 text-center bg-yellow-50/30 dark:bg-yellow-900/5">
                    <TableNumberCellInput
                      ariaLabel={`${product.name} 99Food Taxa %`}
                      className="w-10 bg-transparent text-gray-900 dark:text-gray-300 text-center outline-none border-b border-transparent hover:border-yellow-300 dark:hover:border-gray-600 focus:border-yellow-500"
                      value={snap.food99.fee}
                      onChangeValue={(val) => handleUpdatePricing(product.id, 'food99.fee', val)}
                    />
                  </td>
                  <td className="p-3 text-center bg-yellow-50/30 dark:bg-yellow-900/5">
                    <TableNumberCellInput
                      ariaLabel={`${product.name} 99Food Online %`}
                      className="w-10 bg-transparent text-gray-900 dark:text-gray-300 text-center outline-none border-b border-transparent hover:border-yellow-300 dark:hover:border-gray-600 focus:border-yellow-500"
                      value={snap.food99.onlinePayment}
                      onChangeValue={(val) =>
                        handleUpdatePricing(product.id, 'food99.onlinePayment', val)
                      }
                    />
                  </td>
                  <td className="p-3 text-center bg-yellow-50/30 dark:bg-yellow-900/5">
                    <TableNumberCellInput
                      ariaLabel={`${product.name} 99Food Entrega R$`}
                      className="w-12 bg-transparent text-gray-900 dark:text-gray-300 text-center outline-none border-b border-transparent hover:border-yellow-300 dark:hover:border-gray-600 focus:border-yellow-500"
                      value={snap.food99.delivery}
                      onChangeValue={(val) =>
                        handleUpdatePricing(product.id, 'food99.delivery', val)
                      }
                    />
                  </td>
                  <td className="p-3 text-center bg-yellow-50/30 dark:bg-yellow-900/5">
                    <TableNumberCellInput
                      ariaLabel={`${product.name} 99Food Antecipação %`}
                      className="w-10 bg-transparent text-gray-900 dark:text-gray-300 text-center outline-none border-b border-transparent hover:border-yellow-300 dark:hover:border-gray-600 focus:border-yellow-500"
                      value={snap.food99.anticipation}
                      onChangeValue={(val) =>
                        handleUpdatePricing(product.id, 'food99.anticipation', val)
                      }
                    />
                  </td>
                  <td className="p-3 text-center bg-yellow-50/30 dark:bg-yellow-900/5">
                    <TableNumberCellInput
                      ariaLabel={`${product.name} 99Food Cupom R$`}
                      className="w-12 bg-transparent text-gray-900 dark:text-gray-300 text-center outline-none border-b border-transparent hover:border-yellow-300 dark:hover:border-gray-600 focus:border-yellow-500"
                      value={snap.food99.coupon}
                      onChangeValue={(val) => handleUpdatePricing(product.id, 'food99.coupon', val)}
                    />
                  </td>
                  <td className="p-3 text-center font-bold text-base text-white bg-[#FBC02D] border-x border-yellow-300 dark:border-yellow-700">
                    <div className="flex items-center justify-center gap-1.5 text-black">
                      <Food99Logo className="w-4 h-4 shrink-0" />
                      <span>{formatMoney(snap.food99.price)}</span>
                    </div>
                  </td>

                  {/* Keeta */}
                  <td className="p-3 text-center bg-green-50/30 dark:bg-green-900/5">
                    <TableNumberCellInput
                      ariaLabel={`${product.name} Keeta Taxa %`}
                      className="w-10 bg-transparent text-gray-900 dark:text-gray-300 text-center outline-none border-b border-transparent hover:border-green-300 dark:hover:border-gray-600 focus:border-green-500"
                      value={snap.keeta.fee}
                      onChangeValue={(val) => handleUpdatePricing(product.id, 'keeta.fee', val)}
                    />
                  </td>
                  <td className="p-3 text-center bg-green-50/30 dark:bg-green-900/5">
                    <TableNumberCellInput
                      ariaLabel={`${product.name} Keeta Online %`}
                      className="w-10 bg-transparent text-gray-900 dark:text-gray-300 text-center outline-none border-b border-transparent hover:border-green-300 dark:hover:border-gray-600 focus:border-green-500"
                      value={snap.keeta.onlinePayment}
                      onChangeValue={(val) =>
                        handleUpdatePricing(product.id, 'keeta.onlinePayment', val)
                      }
                    />
                  </td>
                  <td className="p-3 text-center bg-green-50/30 dark:bg-green-900/5">
                    <TableNumberCellInput
                      ariaLabel={`${product.name} Keeta Entrega R$`}
                      className="w-12 bg-transparent text-gray-900 dark:text-gray-300 text-center outline-none border-b border-transparent hover:border-green-300 dark:hover:border-gray-600 focus:border-green-500"
                      value={snap.keeta.delivery}
                      onChangeValue={(val) => handleUpdatePricing(product.id, 'keeta.delivery', val)}
                    />
                  </td>
                  <td className="p-3 text-center bg-green-50/30 dark:bg-green-900/5">
                    <TableNumberCellInput
                      ariaLabel={`${product.name} Keeta Antecipação %`}
                      className="w-10 bg-transparent text-gray-900 dark:text-gray-300 text-center outline-none border-b border-transparent hover:border-green-300 dark:hover:border-gray-600 focus:border-green-500"
                      value={snap.keeta.anticipation}
                      onChangeValue={(val) =>
                        handleUpdatePricing(product.id, 'keeta.anticipation', val)
                      }
                    />
                  </td>
                  <td className="p-3 text-center bg-green-50/30 dark:bg-green-900/5">
                    <TableNumberCellInput
                      ariaLabel={`${product.name} Keeta Cupom R$`}
                      className="w-12 bg-transparent text-gray-900 dark:text-gray-300 text-center outline-none border-b border-transparent hover:border-green-300 dark:hover:border-gray-600 focus:border-green-500"
                      value={snap.keeta.coupon}
                      onChangeValue={(val) => handleUpdatePricing(product.id, 'keeta.coupon', val)}
                    />
                  </td>
                  <td className="p-3 text-center font-bold text-base text-white bg-[#43A047] border-x border-green-300 dark:border-green-700">
                    <div className="flex items-center justify-center gap-1.5">
                      <KeetaLogo className="w-4 h-4 shrink-0" />
                      <span>{formatMoney(snap.keeta.price)}</span>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div className="w-full space-y-6 pb-20 animate-fade-in relative">
      {/* Header & Main Action Strip */}
      <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-3xl font-bold text-gray-900 dark:text-white uppercase tracking-tight">
              Precificação
            </h2>
            <button
              type="button"
              onClick={() => setShowHelp(!showHelp)}
              className="text-gray-400 hover:text-brand-red transition-colors cursor-pointer"
              title="Como funciona"
              aria-label="Como funciona esta tela"
            >
              <HelpCircle size={20} />
            </button>
          </div>
          <p className="text-gray-500 dark:text-gray-400 mt-1">
            Sugestão de preços baseada no seu CMV, CFI da Empresa e metas de lucro por canal.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* View Mode Switcher (Produtos) */}
          {currentSection === 'products' && (
            <div
              className="inline-flex items-center p-1 rounded-xl bg-gray-100 dark:bg-gray-900 border border-gray-200 dark:border-gray-800"
              role="tablist"
              aria-label="Modo de visualização da precificação"
            >
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'product'}
                onClick={() => setViewMode('product')}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  viewMode === 'product'
                    ? 'bg-white dark:bg-gray-800 text-gray-900 dark:text-white shadow-sm'
                    : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
                }`}
              >
                <LayoutGrid size={15} className={viewMode === 'product' ? 'text-brand-red' : ''} />
                <span>Visão por Produto</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'table'}
                onClick={() => setViewMode('table')}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  viewMode === 'table'
                    ? 'bg-white dark:bg-gray-800 text-gray-900 dark:text-white shadow-sm'
                    : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
                }`}
              >
                <Table2 size={15} className={viewMode === 'table' ? 'text-brand-red' : ''} />
                <span>Visão em Tabela</span>
              </button>
            </div>
          )}

          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              data-testid="pricing-open-global-config"
              onClick={() => setShowGlobalConfigModal(true)}
              className="px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 hover:bg-gray-50 dark:hover:bg-gray-800 text-xs font-bold text-gray-700 dark:text-gray-200 flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-sm transition-colors cursor-pointer"
            >
              <Settings size={15} className="text-gray-500 dark:text-gray-400" />
              <span>Taxas Globais</span>
            </button>
            <ContextualHelp
              testId="pricing-page-help-global-config"
              title="Taxas Globais e Margens Padrão"
              text="Abre as configurações padrão de iFood, 99Food e Keeta desta loja, além das margens padrão de lucro para novos produtos (20%) e novos combos (15%)."
            />
          </div>

          {currentSection === 'products' && (
            <ExportReportButton
              onExportPDF={() => {
                exportPricingReport({
                  storeName: storeInfo?.name || 'Minha Loja',
                  cfiTotal: totalCfiCost,
                  menuCategories: menuCategories || [],
                  products: sortedProducts,
                  platformConfig,
                  getProductCMV,
                });
              }}
            />
          )}

          <button
            type="button"
            onClick={() => {
              window.dispatchEvent(new CustomEvent('open-global-xande'));
            }}
            className="relative overflow-hidden bg-gradient-to-r from-amber-500 via-amber-600 to-amber-500 text-slate-900 px-4 py-2.5 rounded-xl font-bold text-sm shadow-md hover:shadow-lg transition-transform hover:-translate-y-0.5 active:translate-y-0 flex items-center gap-2 border border-amber-400 group cursor-pointer whitespace-nowrap shrink-0"
          >
            <span className="absolute inset-0 w-full h-full bg-white/10 translate-y-full group-hover:translate-y-0 transition-transform duration-300" />
            <Sparkles size={16} className="text-slate-900 animate-pulse" />
            <span>Consultar o Xande ⚡</span>
            <span className="flex h-2 w-2 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-brand-red opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-brand-red" />
            </span>
          </button>

          <div className="bg-white dark:bg-gray-900 px-3.5 py-2 rounded-xl border border-gray-200 dark:border-gray-800 text-sm flex items-center gap-3 shadow-sm">
            <div>
              <span className="block text-[10px] text-gray-500 uppercase font-bold">
                CFI Total (Fixo+Var)
              </span>
              <span className="text-base font-bold text-brand-red tabular-nums">
                {formatPercent(totalCfiCost)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Navegação Interna Unificada: Produtos | Combos */}
      <div className="flex items-center justify-between border-b border-gray-200 dark:border-gray-800 gap-4">
        <div
          className="flex items-center gap-6"
          role="tablist"
          aria-label="Áreas da Precificação"
        >
          <button
            type="button"
            role="tab"
            data-testid="pricing-tab-products"
            aria-selected={currentSection === 'products'}
            onClick={() => handleSelectSection('products')}
            className={`pb-3.5 px-1.5 text-sm font-bold uppercase tracking-wider flex items-center gap-2 transition-all relative cursor-pointer ${
              currentSection === 'products'
                ? 'text-brand-red'
                : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
            }`}
          >
            <Package size={16} />
            <span>Produtos</span>
            {currentSection === 'products' && (
              <div className="absolute bottom-0 left-0 w-full h-1 bg-brand-red rounded-t-full" />
            )}
          </button>

          <button
            type="button"
            role="tab"
            data-testid="pricing-tab-combos"
            aria-selected={currentSection === 'combos'}
            onClick={() => handleSelectSection('combos')}
            className={`pb-3.5 px-1.5 text-sm font-bold uppercase tracking-wider flex items-center gap-2 transition-all relative cursor-pointer ${
              currentSection === 'combos'
                ? 'text-brand-red'
                : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
            }`}
          >
            <ShoppingBag size={16} />
            <span>Combos</span>
            {currentSection === 'combos' && (
              <div className="absolute bottom-0 left-0 w-full h-1 bg-brand-red rounded-t-full" />
            )}
          </button>
        </div>

        <div className="pb-2.5 flex items-center gap-2">
          <ContextualHelp
            testId="pricing-help-sections"
            title="Precificação Unificada: Produtos e Combos"
            text="Alterne entre Produtos individuais e Combos na mesma tela. Ambos usam o mesmo CFI da Empresa, Taxas Globais e simuladores dos 5 canais."
          />
        </div>
      </div>

      {showHelp && (
        <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-500/30 p-4 rounded-xl relative animate-fade-in shadow-sm">
          <button
            type="button"
            onClick={() => setShowHelp(false)}
            className="absolute top-3 right-3 text-blue-400 hover:text-blue-300 cursor-pointer"
            aria-label="Fechar ajuda"
          >
            <X size={16} />
          </button>
          <h4 className="font-bold text-blue-700 dark:text-blue-300 mb-1.5">
            Como usar esta tela?
          </h4>
          <p className="text-sm text-blue-800 dark:text-blue-200 leading-relaxed">
            Em <strong>Produtos</strong>, você alterna entre a <strong>Visão por Produto</strong> e a <strong>Visão em Tabela</strong> (incluindo ajustes em lote). Em <strong>Combos</strong>, você monta combinações fixas, escolha livre ou turbinadas e abre o simulador oficial dos 5 canais. Em <strong>Taxas Globais</strong>, centraliza as taxas dos aplicativos e as margens padrão para novos cadastros.
          </p>
        </div>
      )}

      {/* VIEW 1: PRODUTOS — VISÃO POR PRODUTO (DEFAULT) */}
      {currentSection === 'products' && viewMode === 'product' && (
        <ProductPricingView
          products={sortedProducts}
          menuCategories={menuCategories || []}
          ingredients={ingredients || []}
          ingredientCategories={ingredientCategories || []}
          cfi={cfi}
          cfiBreakdown={cfiBreakdown}
          platformConfig={platformConfig}
          getProductCMV={getProductCMV}
          resolveCatalogProductItem={resolveCatalogProductItem}
          getIngredientRealCost={getIngredientRealCost}
          onUpdatePricing={handleUpdatePricing}
          onResetChannelPricing={handleResetChannelPricing}
          onUpdateFixedPrice={handleUpdateFixedPrice}
          onOpenGlobalConfig={() => setShowGlobalConfigModal(true)}
          onSwitchToTable={() => setViewMode('table')}
          onSaveGlobalKeetaBands={(bands) =>
            updatePlatformConfig({
              keeta: {
                ...platformConfig.keeta,
                distanceBands: bands,
              },
            })
          }
        />
      )}

      {/* VIEW 2: PRODUTOS — VISÃO EM TABELA (ORIGINAL PRESERVED) */}
      {currentSection === 'products' && viewMode === 'table' && (
        <div className="space-y-6">
          {/* CARD DE AJUSTE MASSIVO DE COLUNAS */}
          <div className="bg-gradient-to-r from-purple-900/5 via-brand-red-[2%] to-purple-900/5 dark:from-purple-950/10 dark:via-red-950/5 dark:to-purple-950/10 border border-purple-200/40 dark:border-purple-800/20 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
              <div className="space-y-1">
                <h3 className="text-xs font-black text-purple-900 dark:text-purple-300 uppercase tracking-widest flex items-center gap-2">
                  <Sparkles
                    size={16}
                    className="text-purple-600 dark:text-purple-400 animate-pulse shrink-0"
                  />
                  Ajuste em Massa (Colunas Completas)
                </h3>
                <p className="text-xs text-slate-600 dark:text-gray-400 leading-relaxed">
                  Deseja alterar um percentual de lucro ou uma taxa de entrega de todos os lanches simultaneamente? Basta selecionar o campo, preencher o novo valor e clicar no botão.
                </p>
              </div>
              {bulkStatusMsg && (
                <span className="bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/30 px-3.5 py-1.5 rounded-xl text-[10px] font-black leading-tight animate-fade-in uppercase tracking-wider shadow-sm shrink-0">
                  ✓ {bulkStatusMsg}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-5 space-y-1">
                <div className="flex items-center gap-1 px-0.5">
                  <label className="text-[9px] uppercase font-bold tracking-wider text-gray-500 dark:text-gray-400">
                    Coluna para Alteração
                  </label>
                  <ContextualHelp
                    testId="pricing-bulk-help-column"
                    title="Coluna para ajuste em lote"
                    text="Selecione qual coluna da tabela (meta de lucro, comissão, online, antecipação, entrega ou cupom) será atualizada em todos os produtos."
                  />
                </div>
                <select
                  value={selectedBulkKey}
                  onChange={(e) => setSelectedBulkKey(e.target.value)}
                  className="w-full bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-gray-900 dark:text-white rounded-xl px-4 py-3 text-xs focus:ring-2 focus:ring-purple-500 outline-none font-bold uppercase cursor-pointer"
                >
                  {bulkColumnsList.map((col) => (
                    <option key={col.key} value={col.key}>
                      {col.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3 space-y-1">
                <div className="flex items-center gap-1 px-0.5">
                  <label className="text-[9px] uppercase font-bold tracking-wider text-gray-500 dark:text-gray-400">
                    Novo Valor ({bulkColumnsList.find((c) => c.key === selectedBulkKey)?.unit})
                  </label>
                  <ContextualHelp
                    testId="pricing-bulk-help-value"
                    title="Novo valor em lote"
                    text="Informe o valor numérico (inclusive 0) que substituirá a coluna selecionada em todos os itens do cardápio."
                  />
                </div>
                <div className="relative">
                  {bulkColumnsList.find((c) => c.key === selectedBulkKey)?.unit === 'R$' && (
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 font-bold text-xs font-mono">
                      R$
                    </span>
                  )}
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Ex: 12 ou 0"
                    value={bulkValString}
                    onChange={(e) => setBulkValString(e.target.value)}
                    className={`w-full bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-gray-900 dark:text-white rounded-xl ${
                      bulkColumnsList.find((c) => c.key === selectedBulkKey)?.unit === 'R$'
                        ? 'pl-9'
                        : 'pl-4'
                    } pr-9 py-3 text-xs focus:ring-2 focus:ring-purple-500 outline-none font-bold font-mono`}
                  />
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 font-bold text-xs uppercase font-sans">
                    {bulkColumnsList.find((c) => c.key === selectedBulkKey)?.unit}
                  </span>
                </div>
              </div>

              <div className="md:col-span-4 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleApplyBulkUpdate}
                  disabled={!bulkValString}
                  className={`flex-1 uppercase text-[10px] font-black tracking-widest py-3.5 px-4 rounded-xl flex items-center justify-center gap-2 transition duration-200 border shadow-sm ${
                    bulkValString
                      ? 'bg-purple-600 dark:bg-purple-700 hover:bg-purple-700 dark:hover:bg-purple-600 hover:border-purple-700 text-white border-transparent cursor-pointer'
                      : 'bg-gray-100 dark:bg-gray-800 text-gray-400 border-gray-200 dark:border-gray-800 cursor-not-allowed'
                  }`}
                >
                  <Calculator size={14} />
                  Aplicar a Todos os Lanches
                </button>
                <ContextualHelp
                  testId="pricing-bulk-help-apply"
                  title="Aplicar ajuste em lote"
                  text="Abre a confirmação antes de gravar o novo valor em todos os produtos cadastrados."
                />
              </div>
            </div>

            {bulkErrorMsg && (
              <div className="p-3 bg-red-100 border border-red-200 text-red-700 dark:bg-red-950/20 dark:border-red-900/30 dark:text-red-400 rounded-xl text-[11px] font-bold flex items-center gap-2 animate-fade-in">
                <AlertTriangle size={14} className="shrink-0" />
                <span>{bulkErrorMsg}</span>
              </div>
            )}

            <div className="p-3 bg-amber-50 dark:bg-amber-950/20 rounded-xl border border-amber-200/50 dark:border-amber-900/20 text-amber-800 dark:text-amber-400 text-[10px] leading-relaxed flex items-start gap-2">
              <Info size={14} className="shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <span>
                <strong>Autonomia Total:</strong> Isso atualiza a coluna inteira para os produtos em lote. A qualquer momento, você ainda pode clicar diretamente nas caixas da tabela de preços abaixo e digitar valores específicos para qualquer produto individualmente!
              </span>
            </div>
          </div>

          <div className="md:hidden flex items-center gap-2 justify-center bg-brand-red/5 dark:bg-brand-red/10 border border-brand-red/10 dark:border-brand-red/20 text-brand-red dark:text-red-400 py-2 px-3 rounded-lg text-[11px] font-bold select-none shadow-sm mb-3">
            <span className="animate-bounce">↔</span>
            <span>DESLIZE AS TABELAS PARA A DIREITA PARA COMPARAR OS CANAIS DE VENDA</span>
          </div>

          <div className="overflow-x-auto pb-8 space-y-10">
            {sortedCategories.map((cat) =>
              renderCategoryTable(cat.id, cat.name, filteredProductsByGroup[cat.name] || [])
            )}
            {renderCategoryTable(
              'sem-categoria',
              'Sem Categoria',
              filteredProductsByGroup['Sem Categoria'] || []
            )}
          </div>
        </div>
      )}

      {/* VIEW 3: COMBOS UNIFICADOS NA PRECIFICAÇÃO */}
      {currentSection === 'combos' && (
        <CombosWorkspace
          embeddedInPricing
          onOpenGlobalConfig={() => setShowGlobalConfigModal(true)}
          initialComboEditId={initialComboEditId}
          onInitialComboEditConsumed={onInitialComboEditConsumed}
        />
      )}

      {/* MODAL DE CONFIGURAÇÃO GLOBAL DOS MARKETPLACES E MARGENS PADRÃO */}
      <PlatformDefaultsModal
        isOpen={showGlobalConfigModal}
        onClose={() => setShowGlobalConfigModal(false)}
        platformConfig={platformConfig}
        updatePlatformConfig={updatePlatformConfig}
        defaultProductProfitMargin={defaultProductProfitMargin}
        defaultComboProfitMargin={defaultComboProfitMargin}
        onUpdateDefaultMargins={updateDefaultMargins}
      />

      {/* MODAL DE CONFIRMAÇÃO DE AJUSTE MASSIVO */}
      {showBulkConfirmModal && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-fade-in">
          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl w-full max-w-md shadow-2xl p-6 space-y-4 text-left">
            <div className="flex items-start gap-3">
              <span className="p-2.5 bg-purple-50 dark:bg-purple-950/50 text-purple-600 dark:text-purple-400 rounded-xl shrink-0">
                <Sparkles size={20} />
              </span>
              <div className="space-y-1">
                <h3 className="text-sm font-black text-gray-950 dark:text-white uppercase tracking-wider">
                  Confirmar Alteração em Lote
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
                  Deseja mesmo alterar a coluna{' '}
                  <strong className="text-purple-600 dark:text-purple-400 font-bold font-sans">
                    "{bulkColumnsList.find((c) => c.key === selectedBulkKey)?.label || 'selecionada'}"
                  </strong>{' '}
                  para o valor{' '}
                  <strong className="text-gray-900 dark:text-white font-mono">
                    {parseFloat(bulkValString)}
                    {bulkColumnsList.find((c) => c.key === selectedBulkKey)?.unit}
                  </strong>
                  ?
                </p>
              </div>
            </div>

            <div className="p-4 bg-amber-50 dark:bg-amber-950/20 rounded-xl border border-amber-200/50 dark:border-amber-900/10 space-y-2">
              <h4 className="text-[10px] font-black uppercase text-amber-800 dark:text-amber-400 tracking-wider flex items-center gap-1.5 font-sans">
                <AlertTriangle size={14} className="text-amber-600 dark:text-amber-400 shrink-0" />
                Aviso Importante
              </h4>
              <p className="text-[11px] leading-relaxed text-amber-700 dark:text-amber-300 font-sans">
                Esta ação irá alterar o valor de <strong className="font-bold">TODOS</strong> os{' '}
                {sortedProducts.length || 0} lanches e produtos cadastrados no sistema de forma
                simultânea.
              </p>
              <p className="text-[10px] leading-relaxed text-amber-600/80 dark:text-amber-400/80 font-sans">
                *Você ainda pode ajustar linhas específicas manualmente na tabela de preços se precisar de exceções.
              </p>
            </div>

            <div className="flex gap-2 pt-2 font-sans">
              <button
                type="button"
                onClick={() => setShowBulkConfirmModal(false)}
                className="flex-1 py-3 px-4 bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 font-bold rounded-xl text-xs uppercase tracking-wide transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmBulkUpdate}
                className="flex-1 py-3 px-4 bg-purple-600 hover:bg-purple-700 dark:bg-purple-700 dark:hover:bg-purple-600 text-white font-bold rounded-xl text-xs uppercase tracking-wide shadow-md shadow-purple-500/10 hover:shadow-lg transition cursor-pointer"
              >
                Confirmar e Aplicar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Pricing;
