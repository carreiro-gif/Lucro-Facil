import React, { useState } from 'react';
import { 
  BarChart3, 
  Calendar, 
  DollarSign, 
  ShoppingBag, 
  Tag, 
  TrendingUp, 
  ShieldCheck, 
  Trash2, 
  ChevronDown, 
  ChevronUp, 
  Percent,
  Sparkles,
  HelpCircle,
  AlertCircle
} from 'lucide-react';
import { BrendiConsolidatedReport } from '../utils/brendiReportParser';
import { formatMoney, formatPercent } from '../constants';
import { BrendiLogo, IFoodLogo, Food99Logo, WhatsAppLogo } from './PlatformLogos';

interface BrendiConsolidatedCardProps {
  report: BrendiConsolidatedReport;
  onDelete?: (reportId: string) => void;
  hasRealtimeOverlap?: boolean;
  realtimeRevenue?: number;
}

export const BrendiConsolidatedCard: React.FC<BrendiConsolidatedCardProps> = ({
  report,
  onDelete,
  hasRealtimeOverlap = false,
  realtimeRevenue = 0
}) => {
  const [showDailyDetails, setShowDailyDetails] = useState(false);
  const [showCouponDetails, setShowCouponDetails] = useState(false);

  const getPlatformIcon = (name: string) => {
    const norm = name.toLowerCase();
    if (norm.includes('ifood')) return <IFoodLogo className="w-4 h-4 shrink-0" />;
    if (norm.includes('99') || norm.includes('food99')) return <Food99Logo className="w-4 h-4 shrink-0" />;
    if (norm.includes('whatsapp') || norm.includes('whats')) return <WhatsAppLogo className="w-4 h-4 shrink-0" />;
    return <ShoppingBag className="w-4 h-4 text-[#7C3AED] shrink-0" />;
  };

  return (
    <div className="bg-white border-2 border-violet-200 hover:border-violet-300 rounded-2xl p-5 text-[#0F172A] shadow-sm space-y-5 transition animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E2EBF0] pb-4">
        <div className="flex items-start sm:items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-violet-50 border border-violet-200 text-[#7C3AED] flex items-center justify-center shrink-0">
            <BrendiLogo className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base font-black text-[#0F172A] tracking-tight">
                Relatório Consolidado Brendi
              </h3>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-violet-50 text-[#7C3AED] border border-violet-200 uppercase tracking-wider">
                Consolidado Oficial
              </span>
              <span className="flex items-center gap-1 text-[10px] font-bold text-[#059669] bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                <ShieldCheck size={12} />
                Sub-seções Blindadas
              </span>
            </div>
            <div className="flex items-center gap-2 text-xs text-[#64748B] mt-1">
              <Calendar size={13} className="text-[#7C3AED]" />
              <span>Período: <strong className="text-[#0F172A]">{report.period.formattedPeriod}</strong></span>
              {report.fileName && (
                <span className="hidden md:inline text-[#64748B]">({report.fileName})</span>
              )}
            </div>
          </div>
        </div>

        {onDelete && (
          <button
            type="button"
            onClick={() => {
              if (window.confirm(`Deseja realmente remover o relatório consolidado do período ${report.period.formattedPeriod}?`)) {
                onDelete(report.id);
              }
            }}
            className="flex items-center gap-1 text-xs font-bold text-[#64748B] hover:text-[#DC2626] px-3 py-1.5 rounded-lg hover:bg-red-50 transition self-end sm:self-center"
            title="Excluir este relatório"
          >
            <Trash2 size={14} />
            <span>Remover</span>
          </button>
        )}
      </div>

      {/* Overlap Notice if Realtime exists */}
      {hasRealtimeOverlap && (
        <div className="bg-violet-50 border border-violet-200 rounded-xl p-3.5 flex items-start gap-3 text-xs text-[#475569]">
          <AlertCircle size={16} className="text-[#7C3AED] shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <strong className="text-violet-900 block font-bold">Aviso de Não Duplicação:</strong>
            <p className="leading-relaxed">
              Sua loja possui pedidos do Brendi em tempo real ativos no mês (totalizando <span className="font-bold text-[#0F172A] font-mono tabular-nums">{formatMoney(realtimeRevenue)}</span>). Para evitar duplicidade e manter a integridade, este relatório de {report.period.formattedPeriod} fica registrado para conferência de métricas e auditoria de canais, sem sobrepor o faturamento ao vivo.
            </p>
          </div>
        </div>
      )}

      {/* 4 Core Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-[#F8FAFC] p-3.5 rounded-xl border border-[#E2EBF0]">
          <span className="text-[10px] font-black uppercase tracking-wider text-[#64748B] block">
            Vendas Totais
          </span>
          <span className="text-lg sm:text-xl font-black text-[#059669] font-mono tabular-nums mt-1 block">
            {formatMoney(report.metrics.totalSales)}
          </span>
          <span className="text-[10px] text-[#64748B]">
            Faturamento do período
          </span>
        </div>

        <div className="bg-[#F8FAFC] p-3.5 rounded-xl border border-[#E2EBF0]">
          <span className="text-[10px] font-black uppercase tracking-wider text-[#64748B] block">
            Total de Pedidos
          </span>
          <span className="text-lg sm:text-xl font-black text-[#0F172A] font-mono tabular-nums mt-1 block">
            {report.metrics.totalOrders} pedidos
          </span>
          <span className="text-[10px] text-[#7C3AED] font-semibold">
            {report.metrics.ordersWithCoupon > 0 ? `${report.metrics.ordersWithCoupon} c/ cupom` : 'Concluídos'}
          </span>
        </div>

        <div className="bg-[#F8FAFC] p-3.5 rounded-xl border border-[#E2EBF0]">
          <span className="text-[10px] font-black uppercase tracking-wider text-[#64748B] block">
            Ticket Médio
          </span>
          <span className="text-lg sm:text-xl font-black text-[#D97706] font-mono tabular-nums mt-1 block">
            {formatMoney(report.metrics.averageTicket)}
          </span>
          <span className="text-[10px] text-[#64748B]">
            Média por pedido
          </span>
        </div>

        <div className="bg-[#F8FAFC] p-3.5 rounded-xl border border-[#E2EBF0]">
          <span className="text-[10px] font-black uppercase tracking-wider text-[#64748B] block">
            Cupons & Patrocinado
          </span>
          <span className="text-lg sm:text-xl font-black text-[#2563EB] font-mono tabular-nums mt-1 block">
            {formatMoney(report.metrics.couponInvestment + report.metrics.sponsoredInvestment)}
          </span>
          <span className="text-[10px] text-[#64748B]">
            {formatMoney(report.metrics.couponInvestment)} cupons | {formatMoney(report.metrics.sponsoredInvestment)} patr.
          </span>
        </div>
      </div>

      {/* Platform Breakdown */}
      {report.platformDistribution.length > 0 && (
        <div className="space-y-3 pt-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black uppercase tracking-wider text-[#475569] flex items-center gap-1.5">
              <BarChart3 size={14} className="text-[#7C3AED]" />
              Distribuição por Plataforma ({report.platformDistribution.length} canais)
            </span>
            <span className="text-[11px] text-[#64748B]">
              Soma total exata: <strong className="text-[#059669] font-mono tabular-nums">{formatMoney(report.metrics.totalSales)}</strong>
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {report.platformDistribution.map((plat, idx) => (
              <div 
                key={idx}
                className="bg-[#F8FAFC] border border-[#E2EBF0] rounded-xl p-3 flex flex-col justify-between gap-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 truncate">
                    {getPlatformIcon(plat.platform)}
                    <span className="text-xs font-bold text-[#0F172A] truncate">
                      {plat.platform}
                    </span>
                  </div>
                  <span className="text-xs font-black text-[#7C3AED] font-mono tabular-nums shrink-0">
                    {formatPercent(plat.percent || (report.metrics.totalSales > 0 ? (plat.revenue / report.metrics.totalSales) * 100 : 0))}
                  </span>
                </div>

                {/* Progress bar */}
                <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
                  <div 
                    className="bg-[#7C3AED] h-1.5 rounded-full transition-all"
                    style={{ width: `${Math.min(100, Math.max(2, plat.percent || (plat.revenue / report.metrics.totalSales) * 100))}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                  <span>{plat.orders} {plat.orders === 1 ? 'pedido' : 'pedidos'}</span>
                  <span className="font-bold text-[#0F172A] font-mono tabular-nums">{formatMoney(plat.revenue)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Collapsible Daily Sales Table */}
      {report.dailySales.length > 0 && (
        <div className="border-t border-[#E2EBF0] pt-3">
          <button
            type="button"
            onClick={() => setShowDailyDetails(!showDailyDetails)}
            className="w-full flex items-center justify-between py-2 text-xs font-bold text-[#475569] hover:text-[#0F172A] transition"
          >
            <span className="flex items-center gap-2">
              <Calendar size={14} className="text-[#7C3AED]" />
              Ver Vendas Diárias Detalhadas ({report.dailySales.length} dias de operação)
            </span>
            {showDailyDetails ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>

          {showDailyDetails && (
            <div className="overflow-x-auto mt-3 bg-[#F8FAFC] rounded-xl border border-[#E2EBF0] p-2 animate-fade-in">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-[#E2EBF0] text-[#64748B] font-bold uppercase text-[10px]">
                    <th className="py-2 px-3">Data</th>
                    <th className="py-2 px-3 text-right">Vendas (R$)</th>
                    <th className="py-2 px-3 text-center">Pedidos</th>
                    <th className="py-2 px-3 text-center">Clientes</th>
                    <th className="py-2 px-3 text-right">Ticket Médio</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2EBF0]">
                  {report.dailySales.map((d, i) => {
                    const avg = d.orders > 0 ? d.sales / d.orders : 0;
                    return (
                      <tr key={i} className="hover:bg-white text-[#475569]">
                        <td className="py-2 px-3 font-mono tabular-nums font-medium text-[#0F172A]">{d.date}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-[#059669]">{formatMoney(d.sales)}</td>
                        <td className="py-2 px-3 text-center font-mono tabular-nums">{d.orders}</td>
                        <td className="py-2 px-3 text-center font-mono tabular-nums text-[#64748B]">{d.customers}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-[#475569]">{formatMoney(avg)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Collapsible Coupon Usage Table */}
      {report.couponsUsed.length > 0 && (
        <div className="border-t border-[#E2EBF0] pt-3">
          <button
            type="button"
            onClick={() => setShowCouponDetails(!showCouponDetails)}
            className="w-full flex items-center justify-between py-2 text-xs font-bold text-[#475569] hover:text-[#0F172A] transition"
          >
            <span className="flex items-center gap-2">
              <Tag size={14} className="text-[#2563EB]" />
              Ver Cupons Utilizados ({report.couponsUsed.length} cupons)
            </span>
            {showCouponDetails ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>

          {showCouponDetails && (
            <div className="overflow-x-auto mt-3 bg-[#F8FAFC] rounded-xl border border-[#E2EBF0] p-2 animate-fade-in">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-[#E2EBF0] text-[#64748B] font-bold uppercase text-[10px]">
                    <th className="py-2 px-3">Código</th>
                    <th className="py-2 px-3">Origem</th>
                    <th className="py-2 px-3 text-center">Usos</th>
                    <th className="py-2 px-3 text-right">Investido</th>
                    <th className="py-2 px-3 text-right">Patrocinado</th>
                    <th className="py-2 px-3 text-right">Total Faturado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2EBF0]">
                  {report.couponsUsed.map((c, i) => (
                    <tr key={i} className="hover:bg-white text-[#475569]">
                      <td className="py-2 px-3 font-mono font-bold text-[#7C3AED]">{c.code}</td>
                      <td className="py-2 px-3 text-[#64748B]">{c.origin || 'Geral'}</td>
                      <td className="py-2 px-3 text-center font-mono tabular-nums">{c.count}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-[#DC2626]">{formatMoney(c.investedAmount)}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-[#2563EB]">{formatMoney(c.sponsoredAmount)}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-[#059669]">{formatMoney(c.totalRevenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
