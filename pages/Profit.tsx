
import React, { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { ScrollText, Info, HelpCircle, X, Trophy, ListChecks } from 'lucide-react';
import { formatPercent } from '../constants';
import { Product, Combo } from '../types';
import { ExportReportButton } from '../components/ExportReportButton';
import { exportProfitReport } from '../utils/pdfExport';
import { CategorySalesRanking } from '../components/CategorySalesRanking';
import { calculateStorePrice } from '../components/pricing/pricingCalc';
import { resolveComboProfitMargin } from '../components/pricing/comboPricingAdapter';
import { resolveProductCategory, resolveProductPracticedPrices } from '../services/catalogAdapter';

const formatMoney = (value: number) => `R$ ${value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

type MergedItem = {
    type: 'product' | 'combo';
    data: Product | Combo;
};

const Profit: React.FC = () => {
  const { 
    products,
    combos,
    menuCategories,
    calculateTotalCfiPercent,
    updateProduct,
    updateCombo,
    getSortedProducts,
    getProductCMV,
    getComboCMV,
    ingredients,
    ingredientCategories,
    getIngredientRealCost,
    defaultComboProfitMargin,
    storeInfo
  } = useApp();
  const [showHelp, setShowHelp] = useState(false);
  const [activeEdit, setActiveEdit] = useState<{ id: string; type: 'price' | 'delivery'; value: string } | null>(null);
  const [profitView, setProfitView] = useState<'ranking' | 'menu'>('ranking');

  const totalCfiPercent = calculateTotalCfiPercent();
  
  const sortedCategories = useMemo(() => [...(menuCategories || [])].sort((a,b) => a.order - b.order), [menuCategories]);
  const sortedProducts = useMemo(() => getSortedProducts() || [], [getSortedProducts, products]);

  const getProductSuggestedPrice = (product: Product) => {
    const cmv = getProductCMV(product);
    const margin = product.pricing?.profitMargin !== undefined ? product.pricing.profitMargin : 20;
    return calculateStorePrice(cmv, totalCfiPercent, margin);
  };

  const getComboSuggestedPrice = (combo: Combo) => {
    const cmv = getComboCMV(combo);
    const margin = resolveComboProfitMargin(combo, defaultComboProfitMargin);
    return calculateStorePrice(cmv, totalCfiPercent, margin);
  };

  // Grouped by Category in exact order
  const filteredItemsByGroup = useMemo(() => {
    const groups: Record<string, MergedItem[]> = {};

    sortedCategories.forEach(cat => groups[cat.name] = []);
    groups['Sem Categoria'] = [];
    groups['Padrão'] = []; // For combos specifically

    (sortedProducts || []).forEach((p: Product) => {
        const resolvedCat = resolveProductCategory(p, sortedCategories);
        const resolvedCategoryName = resolvedCat.isRegistered && groups[resolvedCat.categoryName]
          ? resolvedCat.categoryName
          : (groups[p.category] ? p.category : 'Sem Categoria');
        if (groups[resolvedCategoryName]) groups[resolvedCategoryName].push({ type: 'product', data: p });
        else groups['Sem Categoria'].push({ type: 'product', data: p });
    });

    (combos || []).forEach((c: Combo) => {
        const catName = c.category || 'Padrão';
        if (!groups[catName]) {
            groups[catName] = []; // Create custom combo categories if they don't exist in product menu categories
        }
        groups[catName].push({ type: 'combo', data: c });
    });

    return groups;
  }, [sortedProducts, combos, sortedCategories]);

  const allCategoryNamesTemp = [
      ...sortedCategories.map(c => c.name),
      'Sem Categoria',
      'Padrão'
  ];
  const dynamicComboCats = Object.keys(filteredItemsByGroup).filter(c => !allCategoryNamesTemp.includes(c));
  const finalCategoryOrder = [...allCategoryNamesTemp, ...dynamicComboCats];

  const handleValueChange = (itemId: string, itemType: 'product' | 'combo', field: 'price' | 'delivery', value: string) => {
    const cleanValue = value.replace(',', '.');
    const numValue = parseFloat(cleanValue) || 0;
    
    if (itemType === 'product') {
        const product = sortedProducts.find(p => p.id === itemId);
        if (product) {
          if (field === 'price') {
            updateProduct(itemId, { fixedPriceStore: numValue });
          } else {
            const newPricing = { ...product.pricing, keeta: { ...product.pricing?.keeta, delivery: numValue } };
            updateProduct(itemId, { pricing: newPricing as any });
          }
        }
    } else {
        const combo = (combos || []).find(c => c.id === itemId);
        if (combo) {
            if (field === 'price') {
                updateCombo(itemId, { fixedPriceStore: numValue });
            } else {
                updateCombo(itemId, { keetaDelivery: numValue });
            }
        }
    }
  };

  return (
    <div className="space-y-6 pb-20 animate-fade-in">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
           <div className="flex items-center gap-2">
                <h2 className="text-3xl font-bold text-gray-900 dark:text-white uppercase">Lucro Atual & Ranking de Vendas</h2>
                <button title="Mostrar ou ocultar a explicação desta tela" onClick={() => setShowHelp(!showHelp)} className="text-gray-400 hover:text-brand-red transition-colors"><HelpCircle size={20} /></button>
           </div>
          <p className="text-gray-500 dark:text-gray-400">
            {profitView === 'ranking' 
              ? 'Classificação do produto mais vendido ao menos vendido, rentabilidade real líquida e diagnósticos estratégicos.'
              : 'Análise de margem unitária baseada no preço praticado no cardápio.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {profitView === 'menu' && (
            <ExportReportButton
              onExportPDF={() => {
                exportProfitReport({
                  storeName: storeInfo?.name || 'Minha Loja',
                  totalCfiPercent,
                  menuCategories: menuCategories || [],
                  products: sortedProducts,
                  combos: combos || [],
                  getProductCMV,
                  ingredients,
                  ingredientCategories,
                  getIngredientRealCost,
                  defaultComboProfitMargin
                });
              }}
            />
          )}
          <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-500/30 p-2.5 rounded-xl flex items-center gap-2 text-xs text-blue-800 dark:text-blue-200 shadow-sm">
             <Info className="text-blue-500 dark:text-blue-400 shrink-0" size={16} />
             <div><span className="font-bold">Nota:</span> Integrado ao Brendi e fichas técnicas.</div>
          </div>
        </div>
      </div>

      {/* Sub-tab Switcher */}
      <div className="flex flex-wrap items-center gap-2 bg-gray-100 dark:bg-gray-800/80 p-1.5 rounded-2xl w-fit border border-gray-200 dark:border-gray-700 shadow-sm">
        <button title="Ver o ranking dos produtos, do que mais vende ao que menos vende, com o lucro real"
          onClick={() => setProfitView('ranking')}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider transition ${
            profitView === 'ranking'
              ? 'bg-brand-red text-white shadow-md shadow-brand-red/30'
              : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
          }`}
        >
          <Trophy size={16} />
          <span>Ranking de Vendas & Lucro Real (Mais ao Menos Vendido)</span>
        </button>
        <button title="Ver a tabela do cardápio com os preços praticados hoje"
          onClick={() => setProfitView('menu')}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider transition ${
            profitView === 'menu'
              ? 'bg-brand-red text-white shadow-md shadow-brand-red/30'
              : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
          }`}
        >
          <ListChecks size={16} />
          <span>Cardápio & Preço Praticado (Tabela Cadastral)</span>
        </button>
      </div>

      {profitView === 'ranking' ? (
        <CategorySalesRanking />
      ) : (
        <>
          {showHelp && (
            <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-500/30 p-4 rounded-xl relative animate-fade-in mb-4">
                <button title="Fechar esta explicação" onClick={() => setShowHelp(false)} className="absolute top-2 right-2 text-blue-400 hover:text-blue-300"><X size={16}/></button>
                <h4 className="font-bold text-blue-700 dark:text-blue-300 mb-2">Ordem do Cardápio</h4>
                <p className="text-sm text-blue-800 dark:text-blue-200 leading-relaxed">
                    Esta lista respeita a organização por seções e a ordem manual que você definiu na <strong>Ficha Técnica</strong>.
                </p>
            </div>
          )}

          <div className="md:hidden flex items-center gap-2 justify-center bg-brand-red/5 dark:bg-brand-red/10 border border-brand-red/10 dark:border-brand-red/20 text-brand-red dark:text-red-400 py-2 px-3 rounded-lg text-[11px] font-bold select-none shadow-sm mb-3">
            <span className="animate-bounce">↔</span>
            <span>DESLIZE A TABELA PARA OS LADOS PARA VER TODOS OS DADOS</span>
          </div>

          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[1100px]">
            <thead>
                <tr className="bg-gray-50 dark:bg-[#0f111a] text-gray-500 dark:text-gray-400 text-xs uppercase font-bold tracking-wider">
                    <th className="px-4 py-4 w-16 text-center bg-gray-50 dark:bg-gray-900/50">Item</th>
                    <th className="px-4 py-4 bg-white dark:bg-gray-900">Produto</th>
                    <th className="px-4 py-4 bg-gray-50 dark:bg-gray-900/50 text-center w-36">PV Recomendado</th>
                    <th className="px-4 py-4 bg-white dark:bg-gray-900 text-center w-32">Venda Atual (R$)</th>
                    <th className="px-4 py-4 bg-gray-50 dark:bg-gray-900/50 text-center w-24">CFI (%)</th>
                    <th className="px-4 py-4 bg-white dark:bg-gray-900 text-center w-28">Entrega (R$)</th>
                    <th className="px-4 py-4 bg-gray-50 dark:bg-gray-900/50 text-center w-32">CMV + Emb (R$)</th>
                    <th className="px-4 py-4 bg-gray-50 dark:bg-gray-900/50 text-center w-32">Lucro Atual (R$)</th>
                    <th className="px-4 py-4 bg-gray-50 dark:bg-gray-900/50 text-center w-32">Lucro %</th>
                    <th className="px-4 py-4 bg-gray-50 dark:bg-gray-900/50 text-center w-32">Status</th>
                </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800 text-sm">
                {(() => {
                    let globalIdx = 0;
                    return (
                        <>
                            {finalCategoryOrder.map(catName => {
                                const groupItems = filteredItemsByGroup[catName] || [];
                                if (groupItems.length === 0) return null;

                                return (
                                    <React.Fragment key={catName}>
                                        <tr className="bg-gray-100 dark:bg-[#1f2937] font-extrabold select-none">
                                            <td 
                                                className="px-4 py-3 bg-gray-100 dark:bg-[#1f2937] text-gray-900 dark:text-white uppercase tracking-wider text-[11px] font-black text-left" 
                                                colSpan={10}
                                            >
                                                <span className="flex items-center gap-2">
                                                    {catName} 
                                                    <span className="bg-gray-200 dark:bg-gray-800 text-gray-600 dark:text-gray-400 text-[10px] px-2 py-0.5 rounded-full font-bold">
                                                        {groupItems.length} ITENS
                                                    </span>
                                                </span>
                                            </td>
                                        </tr>
                                        {groupItems.map(item => {
                                            globalIdx++;
                                            const currentIdx = globalIdx;
                                            const isCombo = item.type === 'combo';
                                            const data = item.data;
                                            
                                            // Handle calculation differently for Product vs Combo
                                            const cmv = isCombo ? getComboCMV(data as Combo) : getProductCMV(data as Product);
                                            const suggestedPrice = isCombo ? getComboSuggestedPrice(data as Combo) : getProductSuggestedPrice(data as Product);
                                            const lojaPracticed = isCombo
                                              ? (data.fixedPriceStore && data.fixedPriceStore > 0 ? data.fixedPriceStore : undefined)
                                              : resolveProductPracticedPrices(data as Product).loja.practicedPrice;
                                            const hasFixedPrice = !!(lojaPracticed && lojaPracticed > 0);
                                            const pvAtual = hasFixedPrice ? lojaPracticed! : suggestedPrice;
                                            const deliveryCost = isCombo 
                                                ? ((data as Combo).keetaDelivery || 0) 
                                                : ((data as Product).pricing?.keeta?.delivery || 0);

                                            const cfiCost = pvAtual * (totalCfiPercent / 100);
                                            const isEditingPrice = activeEdit?.id === data.id && activeEdit?.type === 'price';
                                            const displayPrice = isEditingPrice 
                                              ? activeEdit.value 
                                              : (pvAtual > 0 ? pvAtual.toFixed(2).replace('.', ',') : '');

                                            const isEditingDelivery = activeEdit?.id === data.id && activeEdit?.type === 'delivery';
                                            const displayDelivery = isEditingDelivery 
                                              ? activeEdit.value 
                                              : (deliveryCost > 0 ? deliveryCost.toFixed(2).replace('.', ',') : '');
                                            const totalCosts = cmv + cfiCost + deliveryCost;
                                            const profitValue = pvAtual - totalCosts;
                                            const profitPercent = pvAtual > 0 ? (profitValue / pvAtual) : 0;
                                            
                                            let statusColor = 'text-gray-500', statusBg = 'bg-gray-100 dark:bg-gray-800', statusLabel = 'N/A';
                                            if (pvAtual > 0) {
                                                if (profitValue < 0) { statusColor = 'text-red-700 dark:text-red-500'; statusBg = 'bg-red-100 dark:bg-red-900/20'; statusLabel = 'PREJUÍZO'; }
                                                else if (profitPercent < 0.15) { statusColor = 'text-amber-700 dark:text-yellow-500'; statusBg = 'bg-amber-100 dark:bg-yellow-900/20'; statusLabel = 'BAIXO'; }
                                                else { statusColor = 'text-emerald-700 dark:text-emerald-500'; statusBg = 'bg-emerald-100 dark:bg-emerald-900/20'; statusLabel = 'OK'; }
                                            }

                                            return (
                                                <tr key={data.id} className="hover:bg-gray-50 dark:hover:bg-gray-800/30 transition group">
                                                    <td className="px-4 py-3 text-center text-gray-500 dark:text-gray-500 font-mono bg-gray-50 dark:bg-gray-900/50 border-r border-gray-200 dark:border-gray-800">{currentIdx}</td>
                                                    <td className="px-4 py-3 font-medium text-gray-900 dark:text-white bg-white dark:bg-gray-900 border-r border-gray-200 dark:border-gray-800">
                                                        <div className="flex flex-col gap-1">
                                                            <div className="flex items-center gap-1.5 flex-wrap font-bold">
                                                                <span>{data.name}</span>
                                                                {isCombo && (
                                                                    <span className="text-[9px] bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400 px-1.5 py-0.5 rounded font-bold uppercase tracking-wider">
                                                                        Combo
                                                                    </span>
                                                                )}
                                                                {isCombo && (data as Combo).type === 'free_choice' && (
                                                                    <span className="text-[9px] bg-red-50 text-brand-red dark:bg-red-950/25 border border-brand-red/20 rounded px-1.5 py-0.5 font-black uppercase tracking-wider">
                                                                        Escolhe {(data as Combo).freeChoiceCount || 2} de {((data as Combo).items || []).length}
                                                                    </span>
                                                                )}
                                                            </div>
                                                            {isCombo && (
                                                                <span className="text-[10px] text-gray-400 dark:text-gray-500 font-normal leading-relaxed">
                                                                    {((data as Combo).items || []).map(it => {
                                                                        const p = products.find(prod => prod.id === it.productId);
                                                                        return `${it.quantity}x ${p ? p.name : '?'}`;
                                                                    }).join(', ')}
                                                                </span>
                                                            )}
                                                            {statusLabel === 'PREJUÍZO' && (
                                                                <div className="mt-1 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/50 rounded-md p-2 text-xs">
                                                                    <span className="font-bold text-red-700 dark:text-red-400 block mb-0.5">⚠️ ALERTA DE PREJUÍZO</span>
                                                                    <span className="text-red-600 dark:text-red-300 block">Você perde <b className="font-black">{formatMoney(Math.abs(profitValue))}</b> a cada venda.</span>
                                                                    <span className="text-red-600 dark:text-red-300 block mt-0.5">Preço mínimo p/ zerar (com suas taxas atuais): <b className="font-black">{formatMoney((cmv + deliveryCost) / (1 - (totalCfiPercent / 100)))}</b></span>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-3 text-center bg-gray-50 dark:bg-gray-900/50 border-r border-gray-200 dark:border-gray-800">
                                                        {suggestedPrice > 0 ? (
                                                          <span className={`font-mono font-bold text-sm ${
                                                            pvAtual >= suggestedPrice 
                                                              ? 'text-emerald-600 dark:text-emerald-400' 
                                                              : pvAtual >= (suggestedPrice * 0.9) 
                                                                ? 'text-amber-600 dark:text-yellow-400' 
                                                                : 'text-red-600 dark:text-red-400'
                                                          }`}>
                                                            R$ {suggestedPrice.toFixed(2)}
                                                          </span>
                                                        ) : (
                                                          <span className="text-gray-400 dark:text-gray-500 font-bold">-</span>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-3 text-center bg-white dark:bg-gray-900 border-r border-gray-200 dark:border-gray-800">
                                                        <input 
                                                           type="text" 
                                                           value={displayPrice} 
                                                           placeholder="0,00"
                                                           onFocus={() => setActiveEdit({ id: data.id, type: 'price', value: pvAtual > 0 ? pvAtual.toFixed(2).replace('.', ',') : '' })}
                                                           onChange={(e) => {
                                                             setActiveEdit({ id: data.id, type: 'price', value: e.target.value });
                                                           }}
                                                           onBlur={() => {
                                                             if (activeEdit && activeEdit.id === data.id && activeEdit.type === 'price') {
                                                               handleValueChange(data.id, item.type, 'price', activeEdit.value);
                                                             }
                                                             setActiveEdit(null);
                                                           }}
                                                           onKeyDown={(e) => {
                                                             if (e.key === 'Enter') {
                                                               (e.target as HTMLInputElement).blur();
                                                             }
                                                           }}
                                                           className={`w-full bg-gray-50 dark:bg-gray-800 border ${hasFixedPrice ? 'border-emerald-500/80 dark:border-emerald-500/55 shadow-sm' : 'border-gray-300 dark:border-gray-700'} text-gray-900 dark:text-white text-center rounded p-1.5 focus:border-brand-red outline-none font-bold`} 
                                                         />
                                                        {hasFixedPrice ? (
                                                          <span className="text-[9px] text-emerald-600 dark:text-emerald-400 font-bold uppercase block mt-1 tracking-wider select-none">Definitivo</span>
                                                        ) : (
                                                          <span className="text-[9px] text-gray-400 font-medium block mt-1 tracking-wider select-none">Sugerido</span>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-3 text-center text-gray-500 dark:text-gray-400 bg-gray-50 dark:bg-gray-900/50 border-r border-gray-200 dark:border-gray-800">{formatPercent(totalCfiPercent)}</td>
                                                    <td className="px-4 py-3 text-center bg-white dark:bg-gray-900 border-r border-gray-200 dark:border-gray-800">
                                                        <input 
                                                           type="text" 
                                                           value={displayDelivery} 
                                                           placeholder="0,00"
                                                           onFocus={() => setActiveEdit({ id: data.id, type: 'delivery', value: deliveryCost > 0 ? deliveryCost.toFixed(2).replace('.', ',') : '' })}
                                                           onChange={(e) => {
                                                             setActiveEdit({ id: data.id, type: 'delivery', value: e.target.value });
                                                           }}
                                                           onBlur={() => {
                                                             if (activeEdit && activeEdit.id === data.id && activeEdit.type === 'delivery') {
                                                               handleValueChange(data.id, item.type, 'delivery', activeEdit.value);
                                                             }
                                                             setActiveEdit(null);
                                                           }}
                                                           onKeyDown={(e) => {
                                                             if (e.key === 'Enter') {
                                                               (e.target as HTMLInputElement).blur();
                                                             }
                                                           }}
                                                           className="w-full bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white text-center rounded p-1.5 focus:border-brand-red outline-none font-mono" 
                                                         />
                                                    </td>
                                                    <td className="px-4 py-3 text-center font-mono text-gray-600 dark:text-gray-300 bg-gray-50 dark:bg-gray-900/50 border-r border-gray-200 dark:border-gray-800">R$ {cmv.toFixed(2)}</td>
                                                    <td className={`px-4 py-3 text-center font-bold font-mono bg-gray-50 dark:bg-gray-900/50 border-r border-gray-200 dark:border-gray-800 ${profitValue < 0 ? 'text-red-600' : 'text-gray-800 dark:text-gray-200'}`}>R$ {profitValue.toFixed(2)}</td>
                                                    <td className={`px-4 py-3 text-center font-bold bg-gray-50 dark:bg-gray-900/50 border-r border-gray-200 dark:border-gray-800 ${profitPercent < 0 ? 'text-red-600' : 'text-gray-800 dark:text-gray-200'}`}>{formatPercent(profitPercent * 100)}</td>
                                                    <td className="px-4 py-3 text-center bg-gray-50 dark:bg-gray-900/50"><span className={`text-[10px] uppercase font-bold px-2 py-1 rounded border border-transparent ${statusBg} ${statusColor}`}>{statusLabel}</span></td>
                                                </tr>
                                            );
                                        })}
                                    </React.Fragment>
                                );
                            })}
                        </>
                    );
                })()}
            </tbody>
            </table>
        </div>
      </div>
      </>
      )}
    </div>
  );
};

export default Profit;
