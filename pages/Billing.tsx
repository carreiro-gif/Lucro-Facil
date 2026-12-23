
import React, { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { ChevronLeft, ChevronRight, DollarSign, TrendingUp, AlertCircle, HelpCircle, X, Info } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { isJuridicaExpense } from '../utils/expenseUtils';
import { avgCardRate as calcAvgCardRate, variableTaxPercent } from '../utils/cfiCalc';

const MONTHS = [
  { value: '01', label: 'Janeiro' },
  { value: '02', label: 'Fevereiro' },
  { value: '03', label: 'Março' },
  { value: '04', label: 'Abril' },
  { value: '05', label: 'Maio' },
  { value: '06', label: 'Junho' },
  { value: '07', label: 'Julho' },
  { value: '08', label: 'Agosto' },
  { value: '09', label: 'Setembro' },
  { value: '10', label: 'Outubro' },
  { value: '11', label: 'Novembro' },
  { value: '12', label: 'Dezembro' },
];

const Billing: React.FC = () => {
  const { monthlyRevenue, updateMonthlyRevenue, expenses, cfi } = useApp();
  const [viewYear, setViewYear] = useState(new Date().getFullYear());
  const [showHelp, setShowHelp] = useState(false);

  const avgCardRate = calcAvgCardRate(cfi);
  const totalVariableTax = variableTaxPercent(cfi);

  const handleYearChange = (delta: number) => {
    setViewYear(prev => prev + delta);
  };

  const [localValues, setLocalValues] = useState<Record<string, string>>({});
  const [focusedKey, setFocusedKey] = useState<string | null>(null);

  const parseBillingValue = (valueStr: string): number => {
    if (!valueStr) return 0;
    
    let clean = valueStr.replace(/R\$\s?/, '').trim();
    
    if (clean.includes('.') && clean.includes(',')) {
      clean = clean.replace(/\./g, '').replace(',', '.');
    } else if (clean.includes(',')) {
      clean = clean.replace(/\./g, '').replace(',', '.');
    } else if (clean.includes('.')) {
      const parts = clean.split('.');
      const lastPart = parts[parts.length - 1];
      if (lastPart.length === 3) {
        clean = clean.replace(/\./g, '');
      }
    }
    
    const parsed = parseFloat(clean);
    return isNaN(parsed) ? 0 : parsed;
  };

  const formatValueForDisplay = (val: number, isFocused: boolean, monthKey: string) => {
    if (isFocused) {
      return localValues[monthKey] !== undefined ? localValues[monthKey] : (val ? String(val).replace('.', ',') : '');
    } else {
      if (!val) return '';
      return val.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
  };

  const handleFocus = (monthKey: string, currentValue: number) => {
    setFocusedKey(monthKey);
    const initialText = currentValue ? currentValue.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
    setLocalValues(prev => ({
      ...prev,
      [monthKey]: initialText
    }));
  };

  const handleBlur = (monthKey: string) => {
    setFocusedKey(null);
    setLocalValues(prev => {
      const copy = { ...prev };
      delete copy[monthKey];
      return copy;
    });
  };

  const handleChange = (monthKey: string, newVal: string) => {
    setLocalValues(prev => ({
      ...prev,
      [monthKey]: newVal
    }));

    const parsedNum = parseBillingValue(newVal);

    const exists = monthlyRevenue.find(r => r.month === monthKey);
    let newData;

    if (exists) {
      newData = monthlyRevenue.map(r => r.month === monthKey ? { 
        ...r, 
        revenue: parsedNum, 
        isManual: true, 
        source: 'manual', 
        updatedAt: new Date().toISOString() 
      } : r);
    } else {
      newData = [...monthlyRevenue, { 
        month: monthKey, 
        revenue: parsedNum, 
        isManual: true, 
        source: 'manual', 
        updatedAt: new Date().toISOString() 
      }];
    }
    
    updateMonthlyRevenue(newData);
  };

  // Prepare data for the selected year
  const yearData = useMemo(() => {
    return MONTHS.map(m => {
      const monthKey = `${viewYear}-${m.value}`;
      const entry = monthlyRevenue.find(r => r.month === monthKey);
      return {
        label: m.label,
        key: monthKey,
        value: entry ? entry.revenue : 0,
        isManual: entry?.isManual,
        source: entry?.source
      };
    });
  }, [viewYear, monthlyRevenue]);

  // Calculate Average (Last 12 months with data)
  const averageRevenue = useMemo(() => {
    // 1. Filter only months with revenue > 0
    const activeMonths = monthlyRevenue.filter(r => r.revenue > 0);
    
    // 2. Sort by date string
    activeMonths.sort((a, b) => a.month.localeCompare(b.month));

    // 3. Take last 12
    const last12 = activeMonths.slice(-12);

    if (last12.length === 0) return 0;

    const sum = last12.reduce((acc, curr) => acc + curr.revenue, 0);
    return sum / last12.length;
  }, [monthlyRevenue]);

  // Data for Chart
  const chartData = yearData.map(d => ({
    name: d.label.substring(0, 3), // Jan, Fev...
    fullLabel: d.label,
    revenue: d.value
  }));

  return (
    <div className="space-y-6 animate-fade-in pb-20">
      
      {/* Header & Controls */}
      <div className="bg-white/50 dark:bg-brand-dark/50 border-b border-gray-200 dark:border-gray-800 pb-6 flex flex-col xl:flex-row justify-between items-start xl:items-center gap-6 backdrop-blur-sm rounded-xl p-4">
         <div className="w-full xl:w-auto">
            <div className="flex items-center gap-2">
                <h2 className="text-3xl font-bold text-gray-900 dark:text-white uppercase tracking-wide">Faturamento Mensal</h2>
                <button 
                    onClick={() => setShowHelp(!showHelp)} 
                    className="text-gray-400 hover:text-brand-red transition-colors"
                    title="Histórico de entradas para cálculo de ponto de equilíbrio e metas."
                >
                    <HelpCircle size={20} />
                </button>
            </div>
            <p className="text-gray-500 dark:text-gray-400 text-sm mt-1">Histórico de entradas para cálculo de ponto de equilíbrio e metas.</p>
         </div>

         <div className="flex items-center gap-4 bg-white dark:bg-gray-900 p-3 rounded-xl border border-gray-200 dark:border-gray-800 shadow-sm">
             <button title="Ver o ano anterior" onClick={() => handleYearChange(-1)} className="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg text-gray-500 dark:text-gray-400 transition"><ChevronLeft size={20}/></button>
             <div className="text-center">
               <span className="text-xs text-gray-500 uppercase font-bold">Ano Referência</span>
               <div className="text-2xl font-bold text-gray-900 dark:text-white leading-none">{viewYear}</div>
             </div>
             <button title="Ver o ano seguinte" onClick={() => handleYearChange(1)} className="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg text-gray-500 dark:text-gray-400 transition"><ChevronRight size={20}/></button>
         </div>
      </div>

      {/* Standardized Help Panel */}
      {showHelp && (
        <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-500/30 p-4 rounded-xl relative animate-fade-in shadow-sm max-w-4xl no-print">
            <button title="Fechar esta explicação" onClick={() => setShowHelp(false)} className="absolute top-2 right-2 text-blue-400 hover:text-blue-300"><X size={16}/></button>
            <h4 className="font-bold text-blue-700 dark:text-blue-300 mb-3 flex items-center gap-2"><HelpCircle size={18} /> Por que preencher isso?</h4>
            <div className="text-sm text-blue-800 dark:text-blue-200 space-y-4 leading-relaxed">
                <p>Este é o histórico do quanto sua loja vendeu (faturamento bruto).</p>
                <p>Ele é usado para calcular a média de faturamento, que por sua vez é o divisor usado para encontrar o percentual do Custo Fixo (CFI).</p>
                <p><em>Ex: Se você tem 5 mil de custo fixo e fatura 20 mil, seu custo fixo é 25%. Se você não preencher o faturamento, não saberemos esse percentual!</em></p>
                
                <div className="bg-amber-50 dark:bg-amber-900/20 p-3 rounded-lg border border-amber-200 dark:border-amber-800/50 text-xs">
                    <p className="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1"><Info size={14} /> Importante:</p>
                    <p>O faturamento preenchido aqui impacta diretamente no cálculo do % de Custo Fixo, que é fundamental para a precificação correta dos seus produtos.</p>
                </div>
            </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Left: Data Entry Table */}
        <div className="lg:col-span-1 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl overflow-hidden shadow-lg flex flex-col h-full">
            <div className="bg-gray-50 dark:bg-[#0f111a] px-6 py-4 border-b border-gray-200 dark:border-gray-800 flex items-center gap-2">
                <DollarSign className="text-brand-red" size={20} />
                <h3 className="font-bold text-gray-900 dark:text-white uppercase text-sm">Entradas {viewYear}</h3>
            </div>
            <div className="flex-1 overflow-auto">
                <table className="w-full">
                    <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                        {yearData.map((month) => {
                            const monthExpenses = (expenses || []).filter(e => e.month === month.key && isJuridicaExpense(e)).reduce((sum, e) => sum + Number(e.value), 0);
                            const fixedCostPercent = month.value > 0 ? (monthExpenses / month.value) * 100 : 0;
                            const totalCfiInstant = fixedCostPercent + totalVariableTax;

                            return (
                                <tr key={month.key} className="group hover:bg-gray-50 dark:hover:bg-gray-800/50 transition">
                                    <td className="px-6 py-3 text-sm font-medium text-gray-600 dark:text-gray-300 w-1/3">
                                        <div className="flex flex-col">
                                            <div className="flex items-center gap-1.5">
                                                <span className="font-semibold text-gray-900 dark:text-gray-200">{month.label}</span>
                                                {month.value > 0 && (
                                                    month.isManual ? (
                                                        <span className="text-[9px] px-1.5 py-0.2 rounded bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 font-bold border border-blue-200/60 dark:border-blue-900/50" title="Valor inserido manualmente">
                                                            Manual
                                                        </span>
                                                    ) : (month.source ? (
                                                        <span className="text-[9px] px-1.5 py-0.2 rounded bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 font-bold border border-purple-200/60 dark:border-purple-900/50" title={`Origem: ${month.source}`}>
                                                            {month.source}
                                                        </span>
                                                    ) : null)
                                                )}
                                            </div>
                                            {month.value > 0 && (
                                                <div className="flex flex-wrap items-center gap-1.5 mt-1 no-print">
                                                    <span className={`text-[10px] px-1.5 py-0.5 rounded font-black text-white uppercase tracking-wider ${
                                                        totalCfiInstant <= 33 ? 'bg-emerald-600' :
                                                        totalCfiInstant <= 40 ? 'bg-amber-500' :
                                                        'bg-red-600'
                                                    }`} title={`Custo Fixo: ${fixedCostPercent.toFixed(1)}% + Taxas/Impostos: ${totalVariableTax.toFixed(1)}%`}>
                                                        CFI {totalCfiInstant.toFixed(1)}%
                                                    </span>
                                                    <span className="text-[10px] text-gray-500 font-mono">
                                                        (R$ {monthExpenses.toLocaleString('pt-BR', { maximumFractionDigits: 0 })})
                                                    </span>
                                                </div>
                                            )}
                                            {month.value === 0 && monthExpenses > 0 && (
                                                <div className="text-[10px] text-amber-500 font-medium mt-1 inline-flex items-center gap-1 no-print">
                                                    <span>⚠️ Contas: R$ {monthExpenses.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}</span>
                                                </div>
                                            )}
                                        </div>
                                    </td>
                                    <td className="px-6 py-3">
                                        <div className="relative">
                                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs font-bold">R$</span>
                                            <input 
                                                type="text" 
                                                inputMode="decimal"
                                                value={formatValueForDisplay(month.value, focusedKey === month.key, month.key)}
                                                placeholder="0,00"
                                                onFocus={(e) => {
                                                    handleFocus(month.key, month.value);
                                                    setTimeout(() => e.target.select(), 0);
                                                }}
                                                onBlur={() => handleBlur(month.key)}
                                                onChange={(e) => handleChange(month.key, e.target.value)}
                                                className="w-full bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white text-right rounded-lg py-2 pl-8 pr-3 text-sm font-mono focus:ring-2 focus:ring-brand-red outline-none transition group-hover:bg-white dark:group-hover:bg-gray-700"
                                            />
                                        </div>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </div>

        {/* Right: Summary & Chart */}
        <div className="lg:col-span-2 space-y-6">
            
            {/* Average Box */}
            <div className="bg-white dark:bg-gradient-to-br dark:from-gray-900 dark:to-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-6 flex flex-col md:flex-row items-center justify-between gap-6 shadow-xl relative overflow-hidden">
                {/* Decoration for dark mode */}
                <div className="absolute top-0 right-0 p-32 bg-brand-red/5 rounded-full blur-3xl -mr-16 -mt-16 pointer-events-none opacity-0 dark:opacity-100"></div>
                
                <div className="flex items-center gap-4 z-10">
                    <div className="bg-brand-red/10 dark:bg-brand-red/20 p-4 rounded-full text-brand-red">
                        <TrendingUp size={32} />
                    </div>
                    <div>
                        <p className="text-gray-500 dark:text-gray-400 text-sm uppercase font-bold tracking-wider">Média Faturamento Mensal</p>
                        <h2 className="text-4xl font-bold text-gray-900 dark:text-white mt-1">R$ {averageRevenue.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</h2>
                        <p className="text-xs text-gray-500 mt-2 flex items-center gap-1">
                           <AlertCircle size={12} /> Calculado sobre os últimos 12 meses ativos
                        </p>
                    </div>
                </div>

                <div className="bg-gray-50 dark:bg-gray-950/50 p-4 rounded-lg border border-gray-200 dark:border-gray-700/50 max-w-xs text-xs text-gray-600 dark:text-gray-400 z-10">
                    <strong className="text-brand-red block mb-1 uppercase">Importante:</strong>
                    O faturamento preenchido aqui impacta diretamente no cálculo do <strong>% de Custo Fixo</strong>, que é fundamental para a precificação correta dos seus produtos.
                </div>
            </div>

            {/* Chart */}
            <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-6 h-96 shadow-sm">
                <h3 className="font-bold text-gray-900 dark:text-white uppercase text-sm mb-6">Evolução de Faturamento ({viewYear})</h3>
                {/* Added explicit style minHeight to fix Recharts in production */}
                <div style={{ width: '100%', height: '100%', minHeight: '350px' }}>
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={chartData}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#9CA3AF" vertical={false} opacity={0.2} />
                            <XAxis 
                                dataKey="name" 
                                stroke="#9CA3AF" 
                                tick={{fontSize: 12}} 
                                axisLine={false} 
                                tickLine={false} 
                                dy={10}
                            />
                            <YAxis 
                                stroke="#9CA3AF" 
                                tick={{fontSize: 12}} 
                                axisLine={false} 
                                tickLine={false}
                                tickFormatter={(val) => `R$ ${val/1000}k`}
                            />
                            <Tooltip 
                                contentStyle={{ backgroundColor: '#111827', border: 'none', borderRadius: '8px', color: '#F3F4F6' }}
                                formatter={(value: number) => [`R$ ${value.toLocaleString('pt-BR', {minimumFractionDigits: 2})}`, 'Faturamento']}
                                cursor={{fill: 'rgba(0,0,0,0.1)'}}
                            />
                            <Bar dataKey="revenue" radius={[4, 4, 0, 0]}>
                                {chartData.map((entry, index) => (
                                    <Cell key={`cell-${index}`} fill={entry.revenue > 0 ? '#D90429' : '#9CA3AF'} />
                                ))}
                            </Bar>
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            </div>
        </div>
      </div>
    </div>
  );
};

export default Billing;
