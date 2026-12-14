import React from 'react';
import { AlertCircle, ReceiptText } from 'lucide-react';
import { formatMoney, formatPercent } from '../../constants';
import { ChannelTheme } from './channelTheme';
import { SimulationResult } from './pricingSimulation';

interface FinancialSummaryExtractProps {
  sim: SimulationResult;
  theme: ChannelTheme;
}

const ExtractRow: React.FC<{
  label: string;
  value: string;
  sublabel?: string;
  strong?: boolean;
  tone?: 'default' | 'negative' | 'positive';
}> = ({ label, value, sublabel, strong = false, tone = 'default' }) => {
  const valueClass =
    tone === 'negative'
      ? 'text-red-600 dark:text-red-400 font-semibold'
      : tone === 'positive'
      ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
      : strong
      ? 'text-slate-900 dark:text-white font-bold'
      : 'text-slate-700 dark:text-slate-200 font-medium';

  return (
    <div className="flex items-start justify-between gap-3 text-xs tabular-nums">
      <div className="min-w-0">
        <span
          className={
            strong
              ? 'font-semibold text-slate-900 dark:text-slate-100'
              : 'text-slate-600 dark:text-slate-400'
          }
        >
          {label}
        </span>
        {sublabel && (
          <span className="block text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
            {sublabel}
          </span>
        )}
      </div>
      <span className={`shrink-0 ${valueClass}`}>{value}</span>
    </div>
  );
};

export const FinancialSummaryExtract: React.FC<FinancialSummaryExtractProps> = ({
  sim,
  theme,
}) => {
  const isMarketplace = sim.channel !== 'loja';
  const hasDelivery = sim.deliveryMode !== 'none';
  const effectiveDiscountShown =
    sim.promoType !== 'none' &&
    sim.promoType !== 'smart_campaign' &&
    sim.promoDiscountToCustomer > 0;

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 p-5 space-y-5">
      {/* HEADER */}
      <div className="flex items-center justify-between gap-2 pb-3.5 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <span className={`p-2 rounded-xl border ${theme.softBadgeClass}`}>
            <ReceiptText size={16} />
          </span>
          <div>
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
              Em resumo
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Extrato conciliado · {theme.label}
            </p>
          </div>
        </div>
        <span
          className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold ${theme.softBadgeClass}`}
        >
          {theme.label}
        </span>
      </div>

      {/* 1. ENTRADA DO CLIENTE E PROMOÇÕES */}
      <div className="space-y-2.5">
        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block">
          Pedido e promoção
        </span>

        <ExtractRow
          label="Preço do produto no cardápio"
          value={formatMoney(sim.productPrice)}
        />

        {effectiveDiscountShown && (
          <ExtractRow
            label="Desconto ao cliente"
            sublabel={sim.subsidyResponsibleLabel}
            value={`− ${formatMoney(
              Math.min(sim.productPrice, sim.promoDiscountToCustomer)
            )}`}
            tone="negative"
          />
        )}

        {sim.freightChargedToCustomer > 0 && (
          <ExtractRow
            label="Frete cobrado no pedido"
            value={`+ ${formatMoney(sim.freightChargedToCustomer)}`}
            tone="positive"
          />
        )}

        <div className="pt-2 border-t border-dashed border-slate-200 dark:border-slate-800">
          <ExtractRow
            label="Cliente paga"
            value={formatMoney(sim.customerPaysTotal)}
            strong
          />
        </div>

        {sim.platformPromoSubsidy > 0 && (
          <ExtractRow
            label="Subsídio da plataforma"
            sublabel="Repassado ao restaurante no fechamento"
            value={`+ ${formatMoney(sim.platformPromoSubsidy)}`}
            tone="positive"
          />
        )}
      </div>

      {/* 2. ENTREGA E FRETE */}
      {hasDelivery && (
        <div className="pt-3.5 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block">
            Logística e frete
          </span>

          {sim.deliveryCostPaidToCourier > 0 ? (
            <ExtractRow
              label={
                sim.deliveryMode === 'own'
                  ? 'Frete pago ao entregador'
                  : 'Taxa fixa logística da plataforma'
              }
              value={`− ${formatMoney(sim.deliveryCostPaidToCourier)}`}
              tone="negative"
            />
          ) : (
            <ExtractRow
              label={
                sim.deliveryMode === 'partner'
                  ? 'Entrega parceira iFood'
                  : 'Custo direto de entrega'
              }
              sublabel={
                sim.deliveryMode === 'partner'
                  ? 'Incluída na comissão do plano entrega'
                  : undefined
              }
              value={formatMoney(0)}
            />
          )}

          {sim.freightFeesReais > 0 && (
            <ExtractRow
              label={`Taxas incidentes sobre o frete (${formatPercent(
                sim.freightFeeRatePct
              )})`}
              sublabel={
                isMarketplace
                  ? 'App cobra comissão sobre o frete do pedido'
                  : 'Taxas variáveis de pagamento/imposto sobre o frete'
              }
              value={`− ${formatMoney(sim.freightFeesReais)}`}
              tone="negative"
            />
          )}

          <ExtractRow
            label="Valor líquido após entrega"
            value={formatMoney(sim.netAfterDeliveryAndFreight)}
            strong
          />
        </div>
      )}

      {/* 3. TAXAS DO MARKETPLACE & CAMPANHA INTELIGENTE */}
      {(isMarketplace || sim.promoType === 'smart_campaign') && (
        <div className="pt-3.5 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block">
            Taxas do canal
          </span>

          {isMarketplace && (
            <>
              <ExtractRow
                label={`Comissão (${formatPercent(sim.commissionPct)})`}
                sublabel={
                  sim.promoDiscountToCustomer > 0 && sim.promoType !== 'smart_campaign'
                    ? 'Incide sobre o valor original do prato'
                    : undefined
                }
                value={`− ${formatMoney(sim.commissionReais)}`}
                tone="negative"
              />
              {sim.onlinePaymentPct > 0 && (
                <ExtractRow
                  label={`Pagamento Online (${formatPercent(sim.onlinePaymentPct)})`}
                  value={`− ${formatMoney(sim.onlinePaymentReais)}`}
                  tone="negative"
                />
              )}
              {sim.anticipationPct > 0 && (
                <ExtractRow
                  label={`Antecipação (${formatPercent(sim.anticipationPct)})`}
                  value={`− ${formatMoney(sim.anticipationReais)}`}
                  tone="negative"
                />
              )}
            </>
          )}

          {sim.promoType === 'smart_campaign' && sim.storePromoSubsidy > 0 && (
            <ExtractRow
              label="Campanha Inteligente (CI)"
              sublabel="Investimento descontado do repasse"
              value={`− ${formatMoney(sim.storePromoSubsidy)}`}
              tone="negative"
            />
          )}

          <div className="pt-2 border-t border-dashed border-slate-200 dark:border-slate-800">
            <ExtractRow
              label="Repasse líquido estimado p/ loja"
              value={formatMoney(sim.netTransferToStore)}
              strong
            />
          </div>
        </div>
      )}

      {/* 4. CUSTOS INTERNOS */}
      <div className="pt-3.5 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block">
          Custos internos
        </span>
        <ExtractRow
          label={`CFI da Empresa (${formatPercent(sim.totalCfiCostPct)})`}
          value={`− ${formatMoney(sim.cfiReais)}`}
          tone="negative"
        />
        <ExtractRow
          label="CMV (Insumos + Embalagem)"
          value={`− ${formatMoney(sim.cmvReais)}`}
          tone="negative"
        />
      </div>

      {/* 5. RESULTADO FINAL CONCILIADO */}
      <div className="pt-4 border-t-2 border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 tabular-nums">
        <div>
          <span className="text-sm font-bold text-slate-900 dark:text-white block">
            Lucro Líquido Estimado
          </span>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {formatPercent(sim.profitPctOnPrice)} sobre o preço
          </span>
        </div>
        <div
          className={`text-2xl font-bold tracking-tight ${
            sim.profitReais >= 0
              ? 'text-emerald-600 dark:text-emerald-400'
              : 'text-red-600 dark:text-red-400'
          }`}
        >
          {formatMoney(sim.profitReais)}
        </div>
      </div>

      {/* 6. LACUNAS DOCUMENTADAS */}
      {sim.gaps.length > 0 && (
        <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 p-3.5 space-y-1.5">
          {sim.gaps.map((gap, i) => (
            <div
              key={i}
              className="flex items-start gap-2 text-xs leading-relaxed text-amber-800 dark:text-amber-300"
            >
              <AlertCircle size={14} className="shrink-0 mt-0.5" />
              <span>{gap}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
