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
  if (sim.promoType === 'ifood_hits' && sim.hits) {
    const hits = sim.hits;
    const hasProration = hits.hasConfiguredItemsPerOrder && hits.itemsPerOrder > 1;
    const rateioTag = hasProration ? ` (rateio 1/${hits.itemsPerOrder})` : '';

    return (
      <div
        data-testid="ifood-hits-extract"
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 p-5 space-y-5"
      >
        {/* HEADER */}
        <div className="flex items-center justify-between gap-2 pb-3.5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <span className={`p-2 rounded-xl border ${theme.softBadgeClass}`}>
              <ReceiptText size={16} />
            </span>
            <div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                Em resumo — iFood Hits
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Caminho completo do dinheiro · Cliente, Plataforma e Loja
              </p>
            </div>
          </div>
          <span className="text-xs font-bold text-[#C8102E] dark:text-red-400">
            iFood Hits
          </span>
        </div>

        {/* BLOCO 1 — PRODUTO E CLIENTE */}
        <div className="space-y-2.5" data-testid="hits-extract-block-1">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block">
            Bloco 1 — Cliente (Produto e frete no pedido)
          </span>

          <ExtractRow
            label="1. Preço de cadastro no iFood"
            value={formatMoney(hits.registrationPrice)}
          />

          <ExtractRow
            label="2. Cupom automático do Hits"
            sublabel={hits.bracketLabel ? `Faixa ${hits.bracketLabel}` : 'Sem cupom'}
            value={
              hits.automaticDiscount > 0
                ? `− ${formatMoney(hits.automaticDiscount)}`
                : formatMoney(0)
            }
            tone={hits.automaticDiscount > 0 ? 'negative' : 'default'}
          />

          <ExtractRow
            label="3. Preço após desconto (pago pelo cliente no produto)"
            value={formatMoney(hits.productAfterDiscount)}
            strong
          />

          <ExtractRow
            label="Frete pago pelo cliente no pedido"
            sublabel={
              hits.customerFreightPaidPerOrder > 0
                ? `Excedente ao teto de ${formatMoney(hits.freightSubsidyCap)}${hasProration ? ` · ${formatMoney(hits.customerFreightPaidPerOrder / hits.itemsPerOrder)}/item no rateio` : ''}`
                : 'Frete grátis para o cliente'
            }
            value={
              hits.customerFreightPaidPerOrder > 0
                ? `+ ${formatMoney(hits.customerFreightPaidPerOrder)}`
                : formatMoney(0)
            }
            tone={hits.customerFreightPaidPerOrder > 0 ? 'positive' : 'default'}
          />

          <div className="pt-2 border-t border-dashed border-slate-200 dark:border-slate-800">
            <ExtractRow
              label="Total pago pelo cliente"
              value={formatMoney(sim.customerPaysTotal)}
              strong
            />
          </div>
        </div>

        {/* BLOCO 2 — PLATAFORMA */}
        <div
          className="pt-3.5 border-t border-slate-200 dark:border-slate-800 space-y-2.5"
          data-testid="hits-extract-block-2"
        >
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block">
            Bloco 2 — Plataforma (iFood)
          </span>

          <ExtractRow
            label="4. Base de cálculo das taxas"
            sublabel="Incide sobre o preço após o cupom automático"
            value={formatMoney(hits.feeBaseReais)}
          />

          <ExtractRow
            label={`5. Comissão do iFood (${formatPercent(sim.commissionPct)})`}
            value={`− ${formatMoney(sim.commissionReais)}`}
            tone="negative"
          />

          <ExtractRow
            label={`6. Taxa de pagamento online (${formatPercent(sim.onlinePaymentPct)})`}
            value={`− ${formatMoney(sim.onlinePaymentReais)}`}
            tone="negative"
          />

          <ExtractRow
            label={`7. Taxa de antecipação (${formatPercent(sim.anticipationPct)})`}
            value={`− ${formatMoney(sim.anticipationReais)}`}
            tone="negative"
          />

          <ExtractRow
            label={`9. Subsídio de frete Hits${rateioTag}`}
            sublabel={
              sim.deliveryMode === 'partner'
                ? 'Entrega parceira operada pelo iFood'
                : `Subsídio de ${formatMoney(hits.freightSubsidyPerOrder)} no pedido (teto ${formatMoney(hits.freightSubsidyCap)})`
            }
            value={
              hits.freightSubsidyReais > 0
                ? `+ ${formatMoney(hits.freightSubsidyReais)}`
                : formatMoney(0)
            }
            tone={hits.freightSubsidyReais > 0 ? 'positive' : 'default'}
          />

          <ExtractRow
            label="10. Excedente do frete acima de R$ 6,99"
            sublabel={hits.excessResponsibilityLabel}
            value={formatMoney(hits.freightExcessPerOrder)}
          />

          <div className="pt-2 border-t border-dashed border-slate-200 dark:border-slate-800">
            <ExtractRow
              label={`11. Repasse líquido da plataforma${rateioTag}`}
              value={formatMoney(hits.platformNetTransferReais)}
              strong
            />
          </div>
        </div>

        {/* BLOCO 3 — LOJA */}
        <div
          className="pt-3.5 border-t border-slate-200 dark:border-slate-800 space-y-2.5"
          data-testid="hits-extract-block-3"
        >
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block">
            Bloco 3 — Loja (Operação e custos internos)
          </span>

          <ExtractRow
            label={`8. Custos logísticos / entregador${rateioTag}`}
            sublabel={
              sim.deliveryMode === 'partner'
                ? 'Entrega parceira iFood'
                : hits.storeAbsorbedFreightPerOrder > 0
                ? `Custo total ${formatMoney(hits.courierCostPerOrder)}/pedido · Loja absorve ${formatMoney(hits.storeAbsorbedFreightReais)}/item`
                : hits.courierCostPerOrder > 0
                ? `Custo ${formatMoney(hits.courierCostPerOrder)}/pedido coberto por subsídio + cliente`
                : undefined
            }
            value={
              sim.deliveryCostPaidToCourier > 0
                ? `− ${formatMoney(sim.deliveryCostPaidToCourier)}`
                : formatMoney(0)
            }
            tone={sim.deliveryCostPaidToCourier > 0 ? 'negative' : 'default'}
          />

          {hits.freightSurplusReais > 0 && (
            <ExtractRow
              label={`Saldo positivo de frete (separado)${rateioTag}`}
              sublabel="Não somado ao lucro do produto"
              value={`+ ${formatMoney(hits.freightSurplusReais)}`}
              tone="positive"
            />
          )}

          <ExtractRow
            label="12. CMV (Insumos + Embalagem)"
            value={`− ${formatMoney(sim.cmvReais)}`}
            tone="negative"
          />

          <ExtractRow
            label={`13. CFI da Empresa (${formatPercent(sim.totalCfiCostPct)})`}
            value={`− ${formatMoney(sim.cfiReais)}`}
            tone="negative"
          />

          <div className="pt-3 border-t-2 border-slate-200 dark:border-slate-800 space-y-1.5 tabular-nums">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-bold text-slate-900 dark:text-white">
                14. Lucro líquido em reais
              </span>
              <span
                className={`text-xl font-bold ${
                  sim.profitReais >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                {formatMoney(sim.profitReais)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="text-slate-500 dark:text-slate-400">
                15. Lucro líquido percentual
              </span>
              <span className="font-bold text-slate-800 dark:text-slate-200">
                {formatPercent(sim.profitPctOnPrice)} sobre cardápio · {formatPercent(sim.profitPctOnStoreBase)} sobre loja
              </span>
            </div>
          </div>
        </div>

        {/* BLOCO 4 — RESUMO DA CONFIGURAÇÃO */}
        <div
          className="pt-3.5 border-t border-slate-200 dark:border-slate-800 space-y-1.5"
          data-testid="hits-extract-block-4"
        >
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block">
            Bloco 4 — Resumo da configuração
          </span>
          <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3">
            {hits.summaryDescription}
          </p>
        </div>

        {/* LACUNAS / ALERTAS */}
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
  }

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
