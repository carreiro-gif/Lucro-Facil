import React, { useState, useMemo, useEffect } from 'react';
import { formatPercent } from '../constants';
import { createPortal } from 'react-dom';
import { useApp } from '../context/AppContext';
import { 
  Trophy, 
  TrendingUp, 
  AlertTriangle, 
  Trash2, 
  FileText, 
  Download, 
  Printer, 
  Search, 
  Filter, 
  ArrowUpDown, 
  Sparkles, 
  CheckCircle2, 
  Info, 
  Layers, 
  DollarSign, 
  BarChart3, 
  Calendar, 
  ShoppingBag,
  ExternalLink,
  ChevronRight,
  RefreshCw,
  X
} from 'lucide-react';
import { CategoryRankingItem, RealtimeMonthMetrics, BrendiOrder } from '../types';
import { exportCategoryRankingReport, formatCurrency, formatPct } from '../utils/pdfExport';

interface CategorySalesRankingProps {
  selectedMonth?: string;
  onNavigateToTab?: (tab: string) => void;
}

export const CategorySalesRanking: React.FC<CategorySalesRankingProps> = ({
  selectedMonth,
  onNavigateToTab
}) => {
  const { 
    storeInfo, 
    menuCategories, 
    getRealtimeMonthMetrics, 
    getCategoryRanking, 
    brendiOrders,
    isBrendiSyncing
  } = useApp();

  const currentMonthKey = selectedMonth || new Date().toISOString().slice(0, 7);
  const [activeMonth, setActiveMonth] = useState<string>(currentMonthKey);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedFilter, setSelectedFilter] = useState<'all' | 'continue' | 'save_margin' | 'potential' | 'remove'>('all');
  const [sortBy, setSortBy] = useState<'qty' | 'profit' | 'revenue' | 'cmv'>('qty');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [showDreModal, setShowDreModal] = useState<boolean>(false);
  const [showHistoryModal, setShowHistoryModal] = useState<boolean>(false);
  const [historySearch, setHistorySearch] = useState<string>('');
  const [compareMonthA, setCompareMonthA] = useState<string>(currentMonthKey);
  const [compareMonthB, setCompareMonthB] = useState<string>(() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 1);
    return d.toISOString().slice(0, 7);
  });

  // Lock body scroll, reset scroll to top and allow closing with Escape key
  useEffect(() => {
    if (showDreModal || showHistoryModal) {
      window.scrollTo({ top: 0, behavior: 'instant' });
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';

      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          setShowDreModal(false);
          setShowHistoryModal(false);
        }
      };
      window.addEventListener('keydown', handleKeyDown);

      return () => {
        document.body.style.overflow = originalOverflow;
        window.removeEventListener('keydown', handleKeyDown);
      };
    }
  }, [showDreModal, showHistoryModal]);

  // Calculate real-time metrics and items
  const metrics: RealtimeMonthMetrics = useMemo(() => {
    return getRealtimeMonthMetrics(activeMonth);
  }, [getRealtimeMonthMetrics, activeMonth]);

  const allItems: CategoryRankingItem[] = useMemo(() => {
    return getCategoryRanking(activeMonth);
  }, [getCategoryRanking, activeMonth]);

  // Extract unique categories
  const categoriesList = useMemo(() => {
    const set = new Set<string>();
    allItems.forEach(it => {
      if (it.category) set.add(it.category);
    });
    return Array.from(set);
  }, [allItems]);

  // Key Decision Champions
  const keyHighlights = useMemo(() => {
    if (allItems.length === 0) return null;

    const mostSold = [...allItems].sort((a, b) => b.totalQty - a.totalQty)[0];
    const mostProfitable = [...allItems].sort((a, b) => b.netProfit - a.netProfit)[0];
    const saveMargin = allItems.find(i => i.decision === 'save_margin');
    const toRemove = [...allItems].reverse().find(i => i.decision === 'remove');

    return {
      mostSold: mostSold?.totalQty > 0 ? mostSold : null,
      mostProfitable: mostProfitable?.netProfit > 0 ? mostProfitable : null,
      saveMargin: saveMargin || null,
      toRemove: toRemove || null
    };
  }, [allItems]);

  // Filtered and sorted items
  const displayedItems = useMemo(() => {
    return allItems
      .filter(it => {
        // Category filter
        if (selectedCategory !== 'all' && it.category !== selectedCategory) return false;
        // Decision filter
        if (selectedFilter !== 'all' && it.decision !== selectedFilter) return false;
        // Search term
        if (searchTerm.trim()) {
          const s = searchTerm.toLowerCase();
          const matchName = it.name.toLowerCase().includes(s);
          const matchCat = it.category.toLowerCase().includes(s);
          if (!matchName && !matchCat) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'qty') return b.totalQty - a.totalQty;
        if (sortBy === 'profit') return b.netProfit - a.netProfit;
        if (sortBy === 'revenue') return b.totalRevenue - a.totalRevenue;
        if (sortBy === 'cmv') return b.cmvPercent - a.cmvPercent;
        return 0;
      });
  }, [allItems, selectedCategory, selectedFilter, searchTerm, sortBy]);

  // Export PDF Report
  const handleExportPDF = () => {
    const monthNames = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
    const [year, monthNum] = activeMonth.split('-');
    const monthLabel = `${monthNames[parseInt(monthNum, 10) - 1] || activeMonth} / ${year}`;

    exportCategoryRankingReport({
      storeName: storeInfo.name || 'Hamburgueria',
      monthLabel,
      metrics,
      items: displayedItems.length > 0 ? displayedItems : allItems
    });
  };

  // Export CSV
  const handleExportCSV = () => {
    const headers = [
      'Rank Geral',
      'Produto',
      'Categoria',
      'Qtd Vendida',
      'Preço Médio (R$)',
      'Faturamento Total (R$)',
      'CMV Unitário (R$)',
      'CMV (%)',
      'CMV Total (R$)',
      'Lucro Líquido Real (R$)',
      'Margem Líquida (%)',
      'Veredito de Decisão',
      'Recomendação do Xande'
    ];

    const rows = (displayedItems.length > 0 ? displayedItems : allItems).map(it => [
      `#${it.rankOverall}`,
      `"${it.name.replace(/"/g, '""')}"`,
      `"${it.category.replace(/"/g, '""')}"`,
      it.totalQty,
      it.avgPrice.toFixed(2),
      it.totalRevenue.toFixed(2),
      it.unitCmv.toFixed(2),
      formatPercent(it.cmvPercent),
      it.totalCmv.toFixed(2),
      it.netProfit.toFixed(2),
      formatPercent(it.netMarginPercent),
      `"${it.decision.toUpperCase()}"`,
      `"${it.recommendation.replace(/"/g, '""')}"`
    ]);

    const csvContent = '\uFEFF' + [headers.join(';'), ...rows.map(r => r.join(';'))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `Ranking_Vendas_Lucro_${activeMonth}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Print
  const handlePrint = () => {
    window.print();
  };

  // Metrics for comparison
  const metricsA = useMemo(() => getRealtimeMonthMetrics(compareMonthA), [getRealtimeMonthMetrics, compareMonthA]);
  const metricsB = useMemo(() => getRealtimeMonthMetrics(compareMonthB), [getRealtimeMonthMetrics, compareMonthB]);

  // Filtered Brendi history orders for search modal
  const filteredHistoryOrders = useMemo(() => {
    if (!historySearch.trim()) return brendiOrders;
    const s = historySearch.toLowerCase();
    return brendiOrders.filter(o => {
      const idMatch = (o.orderId || o.id || '').toLowerCase().includes(s);
      const customerMatch = (o.customerName || '').toLowerCase().includes(s);
      const channelMatch = (o.channel || '').toLowerCase().includes(s);
      const itemsMatch = (o.items || []).some(it => (it.name || '').toLowerCase().includes(s));
      const totalMatch = (o.total || 0).toString().includes(s);
      return idMatch || customerMatch || channelMatch || itemsMatch || totalMatch;
    });
  }, [brendiOrders, historySearch]);

  return (
    <div className="bg-white border border-[#E2EBF0] rounded-2xl p-6 shadow-sm space-y-6">
      
      {/* Top Header & Real-time Indicator */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#E2EBF0] pb-5">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h2 className="text-lg lg:text-xl font-black text-[#0F172A] tracking-tight flex items-center gap-2">
              <Trophy className="text-[#D97706] h-5 w-5" />
              Ranking de Vendas & Rentabilidade por Categoria
            </h2>
            {metrics.isRealtimeActive && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-50 text-[#059669] border border-emerald-200 animate-pulse">
                <span className="w-1.5 h-1.5 rounded-full bg-[#059669]"></span>
                Tempo Real Brendi Ativo
              </span>
            )}
          </div>
          <p className="text-xs text-[#64748B] mt-1">
            Organizado do item que mais vendeu para o que menos vendeu. Acompanhe o lucro real no bolso após descontar CMV dos insumos e custos fixos.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Month selector */}
          <div className="relative">
            <input 
              type="month"
              value={activeMonth}
              onChange={e => setActiveMonth(e.target.value)}
              className="bg-[#F8FAFC] border border-[#CBD5E1] text-[#0F172A] text-xs font-bold rounded-xl px-3 py-2 focus:outline-none focus:border-[#2563EB] transition"
            />
          </div>

          {/* DRE Button */}
          <button
            onClick={() => {
              window.scrollTo({ top: 0, behavior: 'instant' });
              setShowDreModal(true);
            }}
            className="flex items-center gap-1.5 bg-white hover:bg-[#F8FAFC] text-[#334155] border border-[#E2EBF0] px-3.5 py-2 rounded-xl text-xs font-bold transition shadow-sm"
          >
            <DollarSign size={14} className="text-[#059669]" />
            DRE do Lucro Real
          </button>

          {/* History & Comparatives Button */}
          <button
            onClick={() => {
              window.scrollTo({ top: 0, behavior: 'instant' });
              setShowHistoryModal(true);
            }}
            className="flex items-center gap-1.5 bg-white hover:bg-[#F8FAFC] text-[#334155] border border-[#E2EBF0] px-3.5 py-2 rounded-xl text-xs font-bold transition shadow-sm"
          >
            <Calendar size={14} className="text-[#2563EB]" />
            Histórico & Comparativo
          </button>

          {/* Export PDF */}
          <button
            onClick={handleExportPDF}
            className="flex items-center gap-1.5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-black px-3.5 py-2 rounded-xl text-xs uppercase tracking-wider transition shadow-sm"
          >
            <FileText size={14} />
            Relatório PDF
          </button>

          {/* Export CSV */}
          <button
            onClick={handleExportCSV}
            title="Exportar Planilha Excel / CSV"
            className="p-2 bg-white hover:bg-[#F8FAFC] text-[#475569] border border-[#E2EBF0] rounded-xl text-xs font-bold transition"
          >
            <Download size={14} />
          </button>

          {/* Print */}
          <button
            onClick={handlePrint}
            title="Imprimir Relatório"
            className="p-2 bg-white hover:bg-[#F8FAFC] text-[#475569] border border-[#E2EBF0] rounded-xl text-xs font-bold transition"
          >
            <Printer size={14} />
          </button>
        </div>
      </div>

      {/* Real-time Financial Scorecards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Faturamento do Mês */}
        <div className="bg-[#F8FAFC] border border-[#E2EBF0] rounded-xl p-4 relative overflow-hidden">
          <div className="flex items-center justify-between text-[#64748B] text-xs font-bold uppercase tracking-wider mb-1">
            <span>Faturamento Real</span>
            <DollarSign size={14} className="text-[#D97706]" />
          </div>
          <div className="text-2xl font-black text-[#0F172A] tabular-nums">
            {formatCurrency(metrics.revenue)}
          </div>
          <div className="flex items-center justify-between text-[11px] text-[#64748B] mt-2">
            <span>{metrics.orderCount} pedidos concluídos</span>
            <span className="tabular-nums">Ticket: {formatCurrency(metrics.ticketMedio)}</span>
          </div>
        </div>

        {/* Lucro Líquido Real */}
        <div className={`border rounded-xl p-4 relative overflow-hidden ${
          metrics.netProfitReal >= 0 
            ? 'bg-emerald-50 border-emerald-200' 
            : 'bg-red-50 border-red-200'
        }`}>
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider mb-1">
            <span className={metrics.netProfitReal >= 0 ? 'text-[#059669]' : 'text-[#DC2626]'}>
              Lucro Líquido Real (Bolso)
            </span>
            <TrendingUp size={14} className={metrics.netProfitReal >= 0 ? 'text-[#059669]' : 'text-[#DC2626]'} />
          </div>
          <div className={`text-2xl font-black tabular-nums ${metrics.netProfitReal >= 0 ? 'text-[#059669]' : 'text-[#DC2626]'}`}>
            {formatCurrency(metrics.netProfitReal)}
          </div>
          <div className="flex items-center justify-between text-[11px] text-[#475569] mt-2">
            <span>Margem Líquida Real:</span>
            <span className="font-bold text-[#0F172A] tabular-nums">{formatPct(metrics.profitMargin)}</span>
          </div>
        </div>

        {/* CMV Real dos Insumos */}
        <div className="bg-[#F8FAFC] border border-[#E2EBF0] rounded-xl p-4 relative overflow-hidden">
          <div className="flex items-center justify-between text-[#64748B] text-xs font-bold uppercase tracking-wider mb-1">
            <span>CMV dos Insumos</span>
            <ShoppingBag size={14} className="text-[#DC2626]" />
          </div>
          <div className="text-2xl font-black text-[#0F172A] tabular-nums">
            {formatCurrency(metrics.cmvTotalInsumos)}
          </div>
          <div className="flex items-center justify-between text-[11px] text-[#64748B] mt-2">
            <span>Peso sobre as Vendas:</span>
            <span className={`font-bold tabular-nums ${metrics.cmvPercentAvg > 35 ? 'text-[#D97706]' : 'text-[#059669]'}`}>
              {formatPct(metrics.cmvPercentAvg)}
            </span>
          </div>
        </div>

        {/* Ponto de Equilíbrio */}
        <div className="bg-[#EFF6FF] border border-blue-200 rounded-xl p-4 relative overflow-hidden">
          <div className="flex items-center justify-between text-[#475569] text-xs font-bold uppercase tracking-wider mb-1">
            <span>Ponto de Equilíbrio</span>
            <BarChart3 size={14} className="text-[#2563EB]" />
          </div>
          <div className="text-2xl font-black text-[#0F172A] tabular-nums">
            {formatCurrency(metrics.breakEvenR$)}
          </div>
          <div className="flex items-center justify-between text-[11px] mt-2">
            {metrics.isBreakEvenReached ? (
              <span className="text-[#059669] font-bold flex items-center gap-1">
                <CheckCircle2 size={12} /> Meta Batida! Lucrando
              </span>
            ) : (
              <span className="text-[#D97706] font-bold tabular-nums">
                Faltam {formatCurrency(metrics.gapToBe)}
              </span>
            )}
            <span className="text-[#64748B] tabular-nums">Fixos: {formatCurrency(metrics.fixedCosts)}</span>
          </div>
        </div>
      </div>

      {/* 4 Decision Highlights / Recommendations */}
      {keyHighlights && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
          {/* Top Campeão */}
          {keyHighlights.mostSold && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 space-y-1.5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase text-amber-800 tracking-wider flex items-center gap-1">
                  <Trophy size={12} /> Campeão de Vendas
                </span>
                <span className="text-xs font-black text-amber-900">#{keyHighlights.mostSold.rankOverall}</span>
              </div>
              <div className="font-bold text-sm text-[#0F172A] truncate" title={keyHighlights.mostSold.name}>
                {keyHighlights.mostSold.name}
              </div>
              <div className="text-[11px] text-[#475569] flex items-center justify-between">
                <span>{keyHighlights.mostSold.totalQty} unidades</span>
                <span className="font-bold text-[#059669] tabular-nums">{formatCurrency(keyHighlights.mostSold.totalRevenue)}</span>
              </div>
            </div>
          )}

          {/* Maior Lucro Líquido */}
          {keyHighlights.mostProfitable && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 space-y-1.5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase text-[#059669] tracking-wider flex items-center gap-1">
                  <TrendingUp size={12} /> Mais Lucrativo (R$)
                </span>
                <span className="text-xs font-black text-[#059669] tabular-nums">{formatPct(keyHighlights.mostProfitable.netMarginPercent)}</span>
              </div>
              <div className="font-bold text-sm text-[#0F172A] truncate" title={keyHighlights.mostProfitable.name}>
                {keyHighlights.mostProfitable.name}
              </div>
              <div className="text-[11px] text-[#475569] flex items-center justify-between">
                <span>Lucro no Bolso:</span>
                <span className="font-bold text-[#059669] tabular-nums">{formatCurrency(keyHighlights.mostProfitable.netProfit)}</span>
              </div>
            </div>
          )}

          {/* Salva-Margem */}
          {keyHighlights.saveMargin && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 space-y-1.5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase text-amber-800 tracking-wider flex items-center gap-1">
                  <AlertTriangle size={12} /> Alerta Salva-Margem
                </span>
                <span className="text-[10px] font-bold text-amber-800 tabular-nums">CMV {formatPct(keyHighlights.saveMargin.cmvPercent)}</span>
              </div>
              <div className="font-bold text-sm text-[#0F172A] truncate" title={keyHighlights.saveMargin.name}>
                {keyHighlights.saveMargin.name}
              </div>
              <div className="text-[11px] text-amber-800">
                Vende muito mas margem está baixa. Vincule a produto turbinado!
              </div>
            </div>
          )}

          {/* Candidato a Retirada */}
          {keyHighlights.toRemove && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-3.5 space-y-1.5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase text-[#DC2626] tracking-wider flex items-center gap-1">
                  <Trash2 size={12} /> Candidato a Retirada
                </span>
                <span className="text-[10px] font-bold text-[#DC2626] tabular-nums">{keyHighlights.toRemove.totalQty} un.</span>
              </div>
              <div className="font-bold text-sm text-[#0F172A] truncate" title={keyHighlights.toRemove.name}>
                {keyHighlights.toRemove.name}
              </div>
              <div className="text-[11px] text-red-700">
                Baixa saída e baixo retorno. Avalie reformular ou retirar.
              </div>
            </div>
          )}
        </div>
      )}

      {/* Category Tabs & Quick Decision Filters */}
      <div className="space-y-3 pt-2">
        {/* Category horizontal scrolling bar */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-thin">
          <button
            onClick={() => setSelectedCategory('all')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition ${
              selectedCategory === 'all'
                ? 'bg-[#2563EB] text-white shadow-sm'
                : 'bg-[#F8FAFC] text-[#475569] hover:text-[#0F172A] hover:bg-[#EFF6FF] border border-[#E2EBF0]'
            }`}
          >
            Todas as Categorias ({allItems.length})
          </button>

          {categoriesList.map(cat => {
            const count = allItems.filter(i => i.category === cat).length;
            return (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition ${
                  selectedCategory === cat
                    ? 'bg-[#2563EB] text-white shadow-sm'
                    : 'bg-[#F8FAFC] text-[#475569] hover:text-[#0F172A] hover:bg-[#EFF6FF] border border-[#E2EBF0]'
                }`}
              >
                {cat} ({count})
              </button>
            );
          })}
        </div>

        {/* Decision Filters & Search */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
          {/* Decision verdict pill filters */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
            <button
              onClick={() => setSelectedFilter('all')}
              className={`px-2.5 py-1 rounded-lg font-bold transition whitespace-nowrap ${
                selectedFilter === 'all'
                  ? 'bg-[#EFF6FF] text-[#2563EB] border border-blue-200'
                  : 'text-[#64748B] hover:text-[#0F172A] hover:bg-[#F8FAFC]'
              }`}
            >
              Todos
            </button>
            <button
              onClick={() => setSelectedFilter('continue')}
              className={`px-2.5 py-1 rounded-lg font-bold transition whitespace-nowrap ${
                selectedFilter === 'continue'
                  ? 'bg-[#059669] text-white'
                  : 'text-[#059669] hover:bg-emerald-50'
              }`}
            >
              🟢 Vale a Pena Continuar
            </button>
            <button
              onClick={() => setSelectedFilter('save_margin')}
              className={`px-2.5 py-1 rounded-lg font-bold transition whitespace-nowrap ${
                selectedFilter === 'save_margin'
                  ? 'bg-[#D97706] text-white'
                  : 'text-[#D97706] hover:bg-amber-50'
              }`}
            >
              🟡 Salva-Margem (Alerta)
            </button>
            <button
              onClick={() => setSelectedFilter('potential')}
              className={`px-2.5 py-1 rounded-lg font-bold transition whitespace-nowrap ${
                selectedFilter === 'potential'
                  ? 'bg-[#2563EB] text-white'
                  : 'text-[#2563EB] hover:bg-[#EFF6FF]'
              }`}
            >
              🔵 Potencial / Divulgar
            </button>
            <button
              onClick={() => setSelectedFilter('remove')}
              className={`px-2.5 py-1 rounded-lg font-bold transition whitespace-nowrap ${
                selectedFilter === 'remove'
                  ? 'bg-[#DC2626] text-white'
                  : 'text-[#DC2626] hover:bg-red-50'
              }`}
            >
              🔴 O Que Devo Tirar
            </button>
          </div>

          {/* Search Input & Sort Options */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-56">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B]" size={13} />
              <input
                type="text"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                placeholder="Buscar produto..."
                className="w-full bg-[#F8FAFC] border border-[#CBD5E1] text-[#0F172A] text-xs rounded-xl pl-8 pr-3 py-1.5 focus:outline-none focus:border-[#2563EB] transition"
              />
            </div>

            <select
              value={sortBy}
              onChange={e => setSortBy(e.target.value as any)}
              className="bg-[#F8FAFC] border border-[#CBD5E1] text-[#334155] text-xs font-bold rounded-xl px-2.5 py-1.5 focus:outline-none focus:border-[#2563EB] transition cursor-pointer"
            >
              <option value="qty">Mais Vendidos (Qtd)</option>
              <option value="profit">Maior Lucro (R$)</option>
              <option value="revenue">Maior Faturamento</option>
              <option value="cmv">Maior CMV %</option>
            </select>
          </div>
        </div>
      </div>

      {/* Main Ranking Table */}
      <div className="overflow-x-auto border border-[#E2EBF0] rounded-xl bg-white">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-[#F8FAFC] border-b border-[#E2EBF0] text-[#64748B] font-bold uppercase tracking-wider text-[10px]">
              <th className="py-3 px-3 w-12 text-center">Rank</th>
              <th className="py-3 px-4">Produto / Categoria</th>
              <th className="py-3 px-3 text-center">Qtd Vendida</th>
              <th className="py-3 px-4 text-right">Faturamento Total</th>
              <th className="py-3 px-4 text-center">CMV Insumos</th>
              <th className="py-3 px-4 text-right">Lucro Líquido Real</th>
              <th className="py-3 px-3 text-center">Margem</th>
              <th className="py-3 px-4">Diagnóstico do Xande</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2EBF0]">
            {displayedItems.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-12 text-center text-[#64748B]">
                  <div className="space-y-2">
                    <p className="font-bold text-sm text-[#475569]">Nenhum produto encontrado neste filtro.</p>
                    <p className="text-xs">Tente ajustar a categoria ou o termo de busca.</p>
                  </div>
                </td>
              </tr>
            ) : (
              displayedItems.map((item, index) => {
                const isTop3 = item.rankOverall <= 3;
                const medal = item.rankOverall === 1 ? '🥇' : item.rankOverall === 2 ? '🥈' : item.rankOverall === 3 ? '🥉' : null;

                return (
                  <tr 
                    key={item.id + '_' + index}
                    className="hover:bg-[#F8FAFC] transition group"
                  >
                    {/* Rank */}
                    <td className="py-3.5 px-3 text-center font-black">
                      {medal ? (
                        <span className="text-base" title={`#${item.rankOverall}`}>{medal}</span>
                      ) : (
                        <span className="text-[#64748B] font-mono tabular-nums text-xs">#{item.rankOverall}</span>
                      )}
                    </td>

                    {/* Product Name & Category */}
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-[#0F172A] group-hover:text-[#2563EB] transition flex items-center gap-1.5">
                        {item.name}
                        {item.hasFichaTecnica ? (
                          <span className="text-[9px] px-1.5 py-0.2 bg-emerald-50 text-[#059669] border border-emerald-200 rounded font-bold" title="Ficha Técnica Cadastrada">
                            Ficha OK
                          </span>
                        ) : (
                          <span className="text-[9px] px-1.5 py-0.2 bg-[#F8FAFC] border border-[#E2EBF0] text-[#64748B] rounded font-medium" title="CMV estimado pela média">
                            Estimado
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#64748B] flex items-center gap-2 mt-0.5">
                        <span>{item.category}</span>
                        <span>•</span>
                        <span className="tabular-nums">Preço Médio: {formatCurrency(item.avgPrice)}</span>
                      </div>
                    </td>

                    {/* Qtd Vendida */}
                    <td className="py-3.5 px-3 text-center">
                      <span className="font-black text-[#2563EB] text-sm bg-[#EFF6FF] px-2.5 py-1 rounded-lg border border-blue-200 tabular-nums">
                        {item.totalQty}
                      </span>
                    </td>

                    {/* Faturamento Total */}
                    <td className="py-3.5 px-4 text-right font-bold text-[#0F172A] tabular-nums">
                      {formatCurrency(item.totalRevenue)}
                    </td>

                    {/* CMV Insumos */}
                    <td className="py-3.5 px-4 text-center">
                      <div className="font-bold text-[#0F172A] tabular-nums">
                        {formatCurrency(item.unitCmv)} <span className="text-[10px] text-[#64748B] font-normal">/un</span>
                      </div>
                      <div className={`text-[10px] font-bold tabular-nums ${
                        item.cmvPercent <= 35 ? 'text-[#059669]' : 'text-[#D97706]'
                      }`}>
                        {formatPct(item.cmvPercent)} do preço
                      </div>
                    </td>

                    {/* Lucro Líquido Real */}
                    <td className="py-3.5 px-4 text-right">
                      <div className={`font-black text-sm tabular-nums ${
                        item.netProfit >= 0 ? 'text-[#059669]' : 'text-[#DC2626]'
                      }`}>
                        {formatCurrency(item.netProfit)}
                      </div>
                      <div className="text-[10px] text-[#64748B]">
                        Após CMV e CFI
                      </div>
                    </td>

                    {/* Margem Líquida % */}
                    <td className="py-3.5 px-3 text-center">
                      <span className={`inline-block px-2 py-0.5 rounded-full font-bold text-[11px] tabular-nums ${
                        item.netMarginPercent >= 20
                          ? 'bg-emerald-50 text-[#059669] border border-emerald-200'
                          : item.netMarginPercent >= 10
                          ? 'bg-amber-50 text-amber-800 border border-amber-200'
                          : 'bg-red-50 text-[#DC2626] border border-red-200'
                      }`}>
                        {formatPct(item.netMarginPercent)}
                      </span>
                    </td>

                    {/* Veredito e Conselho */}
                    <td className="py-3.5 px-4 max-w-xs">
                      <div className="flex items-center gap-1.5 mb-1">
                        {item.decision === 'continue' && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase bg-emerald-50 text-emerald-700 border border-emerald-200">
                            🟢 Vale Continuar
                          </span>
                        )}
                        {item.decision === 'save_margin' && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase bg-amber-50 text-amber-800 border border-amber-200">
                            🟡 Salva-Margem
                          </span>
                        )}
                        {item.decision === 'potential' && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase bg-[#EFF6FF] text-[#1D4ED8] border border-blue-200">
                            🔵 Divulgar / Potencial
                          </span>
                        )}
                        {item.decision === 'remove' && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase bg-red-50 text-[#DC2626] border border-red-200">
                            🔴 Avaliar Retirada
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#475569] leading-snug">
                        {item.recommendation}
                      </p>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Modal DRE - Em tela cheia ocupando toda a área visível imediatamente sem rolagem */}
      {showDreModal && typeof document !== 'undefined' && createPortal(
        <div 
          id="modal-dre-lucro-real"
          className="fixed inset-0 top-0 left-0 right-0 bottom-0 z-[99999] w-screen h-screen min-h-[100dvh] max-h-[100dvh] bg-[#F1F6F9]/98 backdrop-blur-md flex flex-col p-3 sm:p-5 md:p-6 text-[#0F172A] animate-fade-in font-sans overflow-hidden"
        >
          <div className="max-w-3xl w-full mx-auto flex-1 flex flex-col justify-between min-h-0 gap-2 sm:gap-3">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[#E2EBF0] pb-2.5 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 text-[#059669] flex items-center justify-center shrink-0">
                  <DollarSign size={20} />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black text-[#0F172A] flex items-center gap-2 leading-tight">
                    DRE Simples: Composição do Lucro Real
                  </h3>
                  <p className="text-[11px] text-[#64748B]">
                    Demonstração transparente dos números consolidados de <strong className="text-[#0F172A]">{activeMonth}</strong>.
                  </p>
                </div>
              </div>
              <button
                id="btn-fechar-dre-modal"
                onClick={() => setShowDreModal(false)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-[#F8FAFC] text-[#475569] hover:text-[#0F172A] border border-[#E2EBF0] text-xs font-bold transition shrink-0 shadow-sm"
                title="Fechar [ESC]"
              >
                <X size={15} />
                <span className="hidden sm:inline">Fechar (ESC)</span>
              </button>
            </div>

            {/* Linhas do DRE - Compactas para caber 100% na tela visível sem rolagem */}
            <div className="flex-1 flex flex-col justify-center gap-2 min-h-0 text-xs py-1">
              {/* (+) Faturamento Bruto */}
              <div className="flex items-center justify-between p-2.5 sm:p-3 rounded-xl bg-white border border-[#E2EBF0] shadow-sm">
                <div>
                  <div className="font-bold text-[#0F172A] text-xs sm:text-sm">(+) Faturamento Total do Mês</div>
                  <div className="text-[10px] text-[#64748B]">Total bruto apurado e consolidado</div>
                </div>
                <div className="text-sm sm:text-base font-black text-[#0F172A] font-mono tabular-nums">
                  {formatCurrency(metrics.revenue)}
                </div>
              </div>

              {/* (-) CMV dos Insumos */}
              <div className="flex items-center justify-between p-2.5 sm:p-3 rounded-xl bg-white border border-[#E2EBF0] shadow-sm">
                <div>
                  <div className="font-bold text-[#DC2626] text-xs sm:text-sm">(-) CMV dos Insumos Vendidos</div>
                  <div className="text-[10px] text-[#64748B]">
                    Custo real dos ingredientes ({formatPct(metrics.cmvPercentAvg)} da venda)
                  </div>
                </div>
                <div className="text-sm sm:text-base font-black text-[#DC2626] font-mono tabular-nums">
                  - {formatCurrency(metrics.cmvTotalInsumos)}
                </div>
              </div>

              {/* (=) Margem de Contribuição Bruta */}
              <div className="flex items-center justify-between p-2.5 sm:p-3 rounded-xl bg-[#EFF6FF] border border-blue-200 shadow-sm">
                <div>
                  <div className="font-bold text-[#1D4ED8] text-xs sm:text-sm">(=) Margem de Contribuição Bruta</div>
                  <div className="text-[10px] text-[#475569]">Sobra após pagar a comida vendida</div>
                </div>
                <div className="text-sm sm:text-base font-black text-[#1D4ED8] font-mono tabular-nums">
                  {formatCurrency(metrics.revenue - metrics.cmvTotalInsumos)}
                </div>
              </div>

              {/* (-) Custos Fixos / CFI */}
              <div className="flex items-center justify-between p-2.5 sm:p-3 rounded-xl bg-white border border-[#E2EBF0] shadow-sm">
                <div>
                  <div className="font-bold text-[#D97706] text-xs sm:text-sm">(-) Custos Fixos & CFI da Loja</div>
                  <div className="text-[10px] text-[#64748B]">Aluguel, equipe, energia, taxas e despesas fixas</div>
                </div>
                <div className="text-sm sm:text-base font-black text-[#D97706] font-mono tabular-nums">
                  - {formatCurrency(metrics.fixedCosts)}
                </div>
              </div>

              {/* (=) Lucro Líquido Real Final */}
              <div className={`flex items-center justify-between p-3 sm:p-3.5 rounded-xl border-2 shadow-sm ${
                metrics.netProfitReal >= 0 
                  ? 'bg-emerald-50 border-emerald-200 text-[#059669]' 
                  : 'bg-red-50 border-red-200 text-[#DC2626]'
              }`}>
                <div>
                  <div className="font-black text-sm sm:text-base tracking-tight uppercase">(=) LUCRO LÍQUIDO REAL NO BOLSO</div>
                  <div className="text-[11px] text-[#475569] font-medium">
                    Margem Líquida Real: <strong className="text-[#0F172A] tabular-nums">{formatPct(metrics.profitMargin)}</strong>
                  </div>
                </div>
                <div className="text-lg sm:text-2xl font-black font-mono tabular-nums">
                  {formatCurrency(metrics.netProfitReal)}
                </div>
              </div>
            </div>

            {/* Dica do Xande & Botão de Fechar */}
            <div className="space-y-2 shrink-0 pt-1.5 border-t border-[#E2EBF0]">
              <div className="p-2.5 bg-white rounded-xl border border-[#E2EBF0] text-[11px] text-[#475569] leading-relaxed">
                <span className="font-bold text-[#D97706]">Dica do Xande:</span> O lucro real considera cada grama de insumo vendida na ficha técnica e desconta os custos fixos da sua operação. Bater o ponto de equilíbrio nos primeiros 10 dias garante que o restante do mês seja de lucro puro!
              </div>

              <button
                id="btn-voltar-dre"
                onClick={() => setShowDreModal(false)}
                className="w-full py-2.5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-black rounded-xl text-xs uppercase tracking-wider transition shadow-sm"
              >
                Voltar ao Lucro Atual
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Modal Histórico Permanente & Comparativos - Tela Cheia Sem Scroll na Janela */}
      {showHistoryModal && typeof document !== 'undefined' && createPortal(
        <div 
          id="modal-historico-comparativo"
          className="fixed inset-0 top-0 left-0 right-0 bottom-0 z-[99999] w-screen h-screen min-h-[100dvh] max-h-[100dvh] bg-[#F1F6F9]/98 backdrop-blur-md flex flex-col p-3 sm:p-5 text-[#0F172A] animate-fade-in font-sans overflow-hidden"
        >
          <div className="max-w-6xl w-full mx-auto flex-1 flex flex-col gap-2.5 min-h-0">
            
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[#E2EBF0] pb-2.5 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#EFF6FF] border border-blue-200 text-[#2563EB] flex items-center justify-center shrink-0">
                  <Calendar size={20} />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black text-[#0F172A] flex items-center gap-2 leading-tight">
                    Histórico Permanente & Comparativo de Vendas
                  </h3>
                  <p className="text-[11px] text-[#64748B]">
                    Histórico completo registrado no banco de dados para comparativos e auditoria.
                  </p>
                </div>
              </div>
              <button
                id="btn-fechar-historico-modal"
                onClick={() => setShowHistoryModal(false)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-[#F8FAFC] text-[#475569] hover:text-[#0F172A] border border-[#E2EBF0] text-xs font-bold transition shrink-0 shadow-sm"
                title="Fechar [ESC]"
              >
                <X size={15} />
                <span className="hidden sm:inline">Fechar (ESC)</span>
              </button>
            </div>

            {/* Painel Central com Layout Otimizado para Tela Cheia Sem Scroll */}
            <div className="flex-1 flex flex-col gap-2.5 min-h-0 overflow-hidden">
              
              {/* Comparador de Meses */}
              <div className="bg-white border border-[#E2EBF0] rounded-xl p-3 space-y-2 shrink-0 shadow-sm">
                <div className="flex items-center justify-between">
                  <div className="font-bold text-[#0F172A] text-[11px] uppercase tracking-wider flex items-center gap-1.5">
                    <ArrowUpDown size={13} className="text-[#2563EB]" />
                    Comparador Direto de Meses
                  </div>
                  <div className="text-[10px] text-[#64748B]">
                    Compare os resultados consolidados de dois períodos
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[9px] font-bold text-[#64748B] mb-0.5">Mês Base (A):</label>
                    <input 
                      type="month"
                      value={compareMonthA}
                      onChange={e => setCompareMonthA(e.target.value)}
                      className="w-full bg-[#F8FAFC] border border-[#CBD5E1] text-[#0F172A] text-xs font-bold rounded-lg px-2.5 py-1 focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                  <div>
                    <label className="block text-[9px] font-bold text-[#64748B] mb-0.5">Mês Comparativo (B):</label>
                    <input 
                      type="month"
                      value={compareMonthB}
                      onChange={e => setCompareMonthB(e.target.value)}
                      className="w-full bg-[#F8FAFC] border border-[#CBD5E1] text-[#0F172A] text-xs font-bold rounded-lg px-2.5 py-1 focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                </div>

                {/* Comparison Grid */}
                <div className="grid grid-cols-3 gap-2 text-xs">
                  {/* Faturamento */}
                  <div className="p-2 bg-[#F8FAFC] rounded-xl border border-[#E2EBF0] space-y-0.5">
                    <div className="text-[9px] text-[#64748B] font-bold uppercase">Faturamento</div>
                    <div className="font-bold text-[#0F172A] text-xs font-mono tabular-nums">{formatCurrency(metricsA.revenue)} <span className="text-[9px] text-[#64748B] font-normal">({compareMonthA})</span></div>
                    <div className="font-bold text-[#475569] text-xs font-mono tabular-nums">{formatCurrency(metricsB.revenue)} <span className="text-[9px] text-[#64748B] font-normal">({compareMonthB})</span></div>
                    <div className={`text-[10px] font-bold pt-0.5 tabular-nums ${
                      metricsA.revenue >= metricsB.revenue ? 'text-[#059669]' : 'text-[#DC2626]'
                    }`}>
                      {metricsA.revenue >= metricsB.revenue ? '▲ +' : '▼ '}
                      {formatCurrency(metricsA.revenue - metricsB.revenue)}
                    </div>
                  </div>

                  {/* Pedidos & Ticket */}
                  <div className="p-2 bg-[#F8FAFC] rounded-xl border border-[#E2EBF0] space-y-0.5">
                    <div className="text-[9px] text-[#64748B] font-bold uppercase">Pedidos / Ticket</div>
                    <div className="font-bold text-[#0F172A] text-xs tabular-nums">{metricsA.orderCount} ped. • {formatCurrency(metricsA.ticketMedio)}</div>
                    <div className="font-bold text-[#475569] text-xs tabular-nums">{metricsB.orderCount} ped. • {formatCurrency(metricsB.ticketMedio)}</div>
                    <div className="text-[10px] font-bold text-[#64748B] pt-0.5 tabular-nums">
                      Dif: {metricsA.orderCount - metricsB.orderCount} pedidos
                    </div>
                  </div>

                  {/* Lucro Real */}
                  <div className="p-2 bg-[#F8FAFC] rounded-xl border border-[#E2EBF0] space-y-0.5">
                    <div className="text-[9px] text-[#64748B] font-bold uppercase">Lucro Líquido Real</div>
                    <div className="font-bold text-[#059669] text-xs font-mono tabular-nums">{formatCurrency(metricsA.netProfitReal)}</div>
                    <div className="font-bold text-[#475569] text-xs font-mono tabular-nums">{formatCurrency(metricsB.netProfitReal)}</div>
                    <div className={`text-[10px] font-bold pt-0.5 tabular-nums ${
                      metricsA.netProfitReal >= metricsB.netProfitReal ? 'text-[#059669]' : 'text-[#DC2626]'
                    }`}>
                      {metricsA.netProfitReal >= metricsB.netProfitReal ? '▲ +' : '▼ '}
                      {formatCurrency(metricsA.netProfitReal - metricsB.netProfitReal)}
                    </div>
                  </div>
                </div>
              </div>

              {/* Histórico Permanente de Pedidos */}
              <div className="flex-1 flex flex-col gap-1.5 min-h-0">
                <div className="flex items-center justify-between shrink-0">
                  <div className="font-bold text-[#0F172A] text-[11px] uppercase tracking-wider flex items-center gap-1.5">
                    <ShoppingBag size={13} className="text-[#059669]" />
                    Pedidos Salvos no Sistema ({brendiOrders.length} registrados)
                  </div>
                  <div className="relative w-56 sm:w-64">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#64748B]" size={12} />
                    <input
                      type="text"
                      value={historySearch}
                      onChange={e => setHistorySearch(e.target.value)}
                      placeholder="Pesquisar pedido, cliente..."
                      className="w-full bg-white border border-[#CBD5E1] text-[#0F172A] text-[11px] rounded-lg pl-7 pr-2.5 py-1 focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                </div>

                <div className="border border-[#E2EBF0] rounded-xl overflow-hidden bg-white flex-1 min-h-[120px] overflow-y-auto shadow-sm">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 z-10 bg-[#F8FAFC]">
                      <tr className="border-b border-[#E2EBF0] text-[#64748B] text-[10px] font-bold uppercase">
                        <th className="py-2 px-3">Data / Hora</th>
                        <th className="py-2 px-3">ID Pedido</th>
                        <th className="py-2 px-3">Canal</th>
                        <th className="py-2 px-3">Itens</th>
                        <th className="py-2 px-3 text-right">Valor Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2EBF0]">
                      {filteredHistoryOrders.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-6 text-center text-[#64748B] text-xs">
                            Nenhum pedido encontrado.
                          </td>
                        </tr>
                      ) : (
                        filteredHistoryOrders.slice(0, 50).map(o => (
                          <tr key={o.id} className="hover:bg-[#F8FAFC] text-[11px]">
                            <td className="py-2 px-3 text-[#64748B] whitespace-nowrap tabular-nums">
                              {new Date(o.createdAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}
                            </td>
                            <td className="py-2 px-3 font-mono text-[#475569]">
                              {o.orderId?.slice(0, 8)}...
                            </td>
                            <td className="py-2 px-3">
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-[#EFF6FF] text-[#2563EB] border border-blue-200">
                                {o.channel}
                              </span>
                            </td>
                            <td className="py-2 px-3 text-[#475569] max-w-xs truncate">
                              {(o.items || []).map(i => `${i.quantity}x ${i.name}`).join(', ') || 'Sem itens'}
                            </td>
                            <td className="py-2 px-3 text-right font-bold text-[#0F172A] font-mono tabular-nums">
                              {formatCurrency(o.total || 0)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

            </div>

            {/* Footer */}
            <div className="pt-1.5 border-t border-[#E2EBF0] shrink-0">
              <button
                id="btn-voltar-historico"
                onClick={() => setShowHistoryModal(false)}
                className="w-full py-2.5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold rounded-xl text-xs uppercase tracking-wider transition shadow-sm"
              >
                Voltar ao Ranking
              </button>
            </div>

          </div>
        </div>,
        document.body
      )}

    </div>
  );
};
