import React from 'react';
import { AlertCircle, ReceiptText } from 'lucide-react';
import { formatMoney, formatPercent } from '../../constants';
import { ChannelTheme } from './channelTheme';
import { SimulationResult } from './pricingSimulation';
import { ContextualHelp } from './ContextualHelp';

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
  helpTitle?: string;
  helpText?: string;
  helpTestId?: string;
}> = ({
  label,
  value,
  sublabel,
  strong = false,
  tone = 'default',
  helpTitle,
  helpText,
  helpTestId,
}) => {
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
        <div className="flex items-center gap-1.5">
          <span
            className={
              strong
                ? 'font-semibold text-slate-900 dark:text-slate-100'
                : 'text-slate-600 dark:text-slate-400'
            }
          >
            {label}
          </span>
          {helpText && (
            <ContextualHelp
              title={helpTitle || label}
              text={helpText}
              testId={helpTestId}
            />
          )}
        </div>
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

    const confirmedCreditSublabel =
      sim.deliveryMode === 'partner'
        ? 'Entrega parceira operada pelo iFood'
        : hits.freightSubsidyPolicy === 'confirmed_credit'
        ? `Crédito confirmado repassado à loja (${formatMoney(hits.confirmedFreightCreditPerOrder)}/pedido)`
        : hits.freightSubsidyPolicy === 'consumer_benefit_no_store_credit'
        ? 'Sem crédito confirmado para a loja (benefício assumido na operação)'
        : 'Regra de crédito não informada (tratado como R$ 0,00 por segurança)';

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
                Extrato conciliado em 4 blocos · Venda, Marketplace, Logística e Operação
              </p>
            </div>
          </div>
          <span className="text-xs font-bold text-[#C8102E] dark:text-red-400">
            iFood Hits
          </span>
        </div>

        {/* A. VENDA */}
        <div className="space-y-2.5" data-testid="hits-extract-block-1">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block">
            A. Venda
          </span>

          <ExtractRow
            label="Preço de cadastro no iFood"
            sublabel="Valor anunciado no cardápio antes do cupom"
            value={formatMoney(hits.registrationPrice)}
            helpTitle="Preço de cadastro"
            helpTestId="hits-extract-help-registration-price"
            helpText="Valor anunciado no cardápio do iFood antes da aplicação do cupom automático do programa Hits."
          />

          <ExtractRow
            label="Desconto automático Hits"
            sublabel={hits.bracketLabel ? `Faixa ${hits.bracketLabel}` : 'Sem cupom'}
            value={
              hits.automaticDiscount > 0
                ? `− ${formatMoney(hits.automaticDiscount)}`
                : formatMoney(0)
            }
            tone={hits.automaticDiscount > 0 ? 'negative' : 'default'}
            helpTitle="Cupom automático"
            helpTestId="hits-extract-help-automatic-discount"
            helpText="Desconto aplicado automaticamente pelo iFood Hits conforme a faixa de preço de cadastro em que o item se encontra."
          />

          <div className="pt-2 border-t border-dashed border-slate-200 dark:border-slate-800">
            <ExtractRow
              label="Valor pago pelo consumidor (produto)"
              sublabel="Preço de cadastro menos o cupom automático"
              value={formatMoney(hits.productAfterDiscount)}
              strong
              helpTitle="Valor pago pelo consumidor"
              helpTestId="hits-extract-help-customer-paid"
              helpText="Valor efetivamente pago pelo cliente pelo produto após o desconto automático do cupom Hits, sem incluir o frete."
            />
          </div>
        </div>

        {/* B. MARKETPLACE */}
        <div
          className="pt-3.5 border-t border-slate-200 dark:border-slate-800 space-y-2.5"
          data-testid="hits-extract-block-2"
        >
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block">
            B. Marketplace (iFood)
          </span>

          <ExtractRow
            label="Base de cálculo das taxas"
            sublabel="Incide sobre o valor após o cupom automático"
            value={formatMoney(hits.feeBaseReais)}
            helpTitle="Base de cálculo das taxas"
            helpTestId="hits-extract-help-fee-base"
            helpText="Valor usado como referência para calcular comissão, pagamento online e antecipação. Nesta simulação, considera o valor do produto após o cupom automático."
          />

          <ExtractRow
            label={`Comissão do iFood (${formatPercent(sim.commissionPct)})`}
            sublabel={`Base: ${formatMoney(hits.feeBaseReais)}`}
            value={`− ${formatMoney(sim.commissionReais)}`}
            tone="negative"
            helpTitle="Comissão do iFood"
            helpTestId="hits-extract-help-commission"
            helpText="Percentual cobrado pelo iFood sobre o pedido conforme o plano contratado pela sua loja (entrega própria ou parceira)."
          />

          <ExtractRow
            label={`Pagamento online (${formatPercent(sim.onlinePaymentPct)})`}
            sublabel={`Base: ${formatMoney(hits.feeBaseReais)}`}
            value={`− ${formatMoney(sim.onlinePaymentReais)}`}
            tone="negative"
            helpTitle="Pagamento online"
            helpTestId="hits-extract-help-online-payment"
            helpText="Taxa percentual referente ao processamento de pagamentos online realizados no aplicativo, conforme seu contrato."
          />

          <ExtractRow
            label={`Antecipação (${formatPercent(sim.anticipationPct)})`}
            sublabel={`Base: ${formatMoney(hits.feeBaseReais)}`}
            value={`− ${formatMoney(sim.anticipationReais)}`}
            tone="negative"
            helpTitle="Antecipação"
            helpTestId="hits-extract-help-anticipation"
            helpText="Taxa percentual aplicada somente se a loja contratar recebimento antecipado dos repasses. Se receber no prazo padrão (0%), permanece zerada."
          />

          <div className="pt-2 border-t border-dashed border-slate-200 dark:border-slate-800">
            <ExtractRow
              label="Repasse líquido do produto"
              sublabel={`Base ${formatMoney(hits.feeBaseReais)} − taxas ${formatMoney(sim.marketplaceFeesOnProductReais)} (${formatPercent(sim.totalMarketplaceFeesPct)})`}
              value={formatMoney(hits.productNetTransferReais)}
              strong
              helpTitle="Repasse líquido do produto"
              helpTestId="hits-extract-help-product-net-transfer"
              helpText="Quanto sobra do valor do produto após descontar comissão, pagamento online e antecipação, antes da logística e dos custos internos da loja."
            />
          </div>
        </div>

        {/* C. LOGÍSTICA */}
        <div
          className="pt-3.5 border-t border-slate-200 dark:border-slate-800 space-y-2.5"
          data-testid="hits-extract-block-3"
        >
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block">
            C. Logística{rateioTag}
          </span>

          <ExtractRow
            label="Benefício concedido ao consumidor"
            sublabel={
              sim.deliveryMode === 'partner'
                ? 'Entrega parceira operada pelo iFood'
                : `Frete grátis exibido no app (teto ${formatMoney(hits.freightSubsidyCap)}/pedido${hasProration ? ` · ${formatMoney(hits.consumerFreightBenefitReais)}/item` : ''})`
            }
            value={formatMoney(hits.consumerFreightBenefitPerOrder)}
            helpTitle="Benefício ao consumidor"
            helpTestId="hits-extract-help-consumer-benefit"
            helpText="Benefício de frete grátis exibido ao consumidor no aplicativo (teto de R$ 6,99/pedido). Esse desconto ao cliente não significa automaticamente crédito ou reembolso para a loja."
          />

          <ExtractRow
            label={`Crédito efetivo de subsídio à loja${rateioTag}`}
            sublabel={confirmedCreditSublabel}
            value={
              hits.confirmedFreightCreditReais > 0
                ? `+ ${formatMoney(hits.confirmedFreightCreditReais)}`
                : formatMoney(0)
            }
            tone={hits.confirmedFreightCreditReais > 0 ? 'positive' : 'default'}
            helpTitle="Crédito efetivo à loja"
            helpTestId="hits-extract-help-confirmed-credit"
            helpText="Valor de subsídio de frete efetivamente creditado à sua loja no repasse, conforme a regra contratual selecionada no Consultor de Entrega."
          />

          <ExtractRow
            label={`Valor pago ao entregador${rateioTag}`}
            sublabel={
              sim.deliveryMode === 'partner'
                ? 'Custo logístico adicional informado'
                : `Custo real de ${formatMoney(hits.courierCostPerOrder)}/pedido`
            }
            value={
              sim.deliveryCostPaidToCourier > 0
                ? `− ${formatMoney(sim.deliveryCostPaidToCourier)}`
                : formatMoney(0)
            }
            tone={sim.deliveryCostPaidToCourier > 0 ? 'negative' : 'default'}
            helpTitle="Valor pago ao entregador"
            helpTestId="hits-extract-help-courier-cost"
            helpText="Custo real pago ao motoboy ou entregador (com rateio por média de produtos quando configurado)."
          />

          <ExtractRow
            label={`Excedente cobrado do cliente${rateioTag}`}
            sublabel={
              hits.customerFreightPaidPerOrder > 0
                ? `Cliente paga ${formatMoney(hits.customerFreightPaidPerOrder)}/pedido acima do teto ${formatMoney(hits.freightSubsidyCap)}`
                : 'Cliente não paga frete adicional neste cenário'
            }
            value={
              hits.customerFreightAllocatedReais > 0
                ? `+ ${formatMoney(hits.customerFreightAllocatedReais)}`
                : formatMoney(0)
            }
            tone={hits.customerFreightAllocatedReais > 0 ? 'positive' : 'default'}
            helpTitle="Excedente cobrado do cliente"
            helpTestId="hits-extract-help-customer-excess"
            helpText="Parcela da taxa de entrega cobrada do consumidor acima do limite do benefício."
          />

          <ExtractRow
            label={`Custo de frete absorvido pela loja${rateioTag}`}
            sublabel={hits.excessResponsibilityLabel}
            value={
              hits.storeAbsorbedFreightReais > 0
                ? `− ${formatMoney(hits.storeAbsorbedFreightReais)}`
                : formatMoney(0)
            }
            tone={hits.storeAbsorbedFreightReais > 0 ? 'negative' : 'default'}
            helpTitle="Custo de frete absorvido pela loja"
            helpTestId="hits-extract-help-store-absorbed-freight"
            helpText="Parte do custo da entrega que não foi coberta por crédito confirmado ou pelo valor pago pelo cliente e sai do resultado da loja."
          />

          {hits.freightSurplusReais > 0 && (
            <ExtractRow
              label={`Saldo positivo de frete (separado)${rateioTag}`}
              sublabel="Não somado ao lucro do produto"
              value={`+ ${formatMoney(hits.freightSurplusReais)}`}
              tone="positive"
              helpTitle="Saldo positivo de frete"
              helpTestId="hits-extract-help-freight-surplus"
              helpText="Excedente positivo quando o valor recebido pelo frete supera o custo do entregador. Mantido separado para não distorcer o lucro do produto."
            />
          )}

          <div className="pt-2 border-t border-dashed border-slate-200 dark:border-slate-800">
            <ExtractRow
              label={`Repasse líquido após logística${rateioTag}`}
              sublabel={`Repasse produto (${formatMoney(hits.productNetTransferReais)}) − absorvido (${formatMoney(hits.storeAbsorbedFreightReais)})`}
              value={formatMoney(sim.netTransferToStore)}
              strong
              helpTitle="Repasse líquido após logística"
              helpTestId="hits-extract-help-net-after-logistics"
              helpText="Valor líquido que entra para a loja após as taxas do marketplace e o impacto líquido da entrega, antes de CFI e CMV."
            />
          </div>
        </div>

        {/* D. OPERAÇÃO */}
        <div
          className="pt-3.5 border-t border-slate-200 dark:border-slate-800 space-y-2.5"
          data-testid="hits-extract-block-4"
        >
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block">
            D. Operação (Custos internos e resultado)
          </span>

          <ExtractRow
            label={`CFI da Empresa (${formatPercent(sim.totalCfiCostPct)} sobre repasse de ${formatMoney(hits.cfiBaseReais)})`}
            sublabel={`Representa ${formatPercent(hits.cfiPctOnRegistrationPrice)} sobre o preço de cadastro (${formatMoney(hits.registrationPrice)})`}
            value={`− ${formatMoney(sim.cfiReais)}`}
            tone="negative"
            helpTitle="CFI da Empresa"
            helpTestId="hits-extract-help-cfi"
            helpText="Custos Fixos Indiretos da empresa (despesas fixas, impostos e estrutura operacional) aplicados conforme os parâmetros oficiais da loja."
          />

          <ExtractRow
            label="CMV (Insumos + Embalagem)"
            sublabel={`Representa ${formatPercent(sim.cmvPctOnPrice)} sobre o preço de cadastro (${formatMoney(hits.registrationPrice)})`}
            value={`− ${formatMoney(sim.cmvReais)}`}
            tone="negative"
            helpTitle="CMV (Insumos + Embalagem)"
            helpTestId="hits-extract-help-cmv"
            helpText="Custo da Mercadoria Vendida: soma do custo real dos ingredientes da ficha técnica e das embalagens usadas no produto."
          />

          <div className="pt-3 border-t-2 border-slate-200 dark:border-slate-800 space-y-1.5 tabular-nums">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-bold text-slate-900 dark:text-white">
                  Lucro líquido final (R$)
                </span>
                <ContextualHelp
                  testId="hits-extract-help-profit-reais"
                  title="Lucro líquido"
                  text="Ganho líquido em reais que efetivamente sobra no bolso da loja após descontar taxas do iFood, logística, CFI da Empresa e CMV."
                />
              </div>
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
              <div className="flex items-center gap-1.5">
                <span className="text-slate-500 dark:text-slate-400">
                  Lucro líquido final (%)
                </span>
                <ContextualHelp
                  testId="hits-extract-help-profit-pct"
                  title="Margem líquida"
                  text="Percentual que o lucro líquido representa sobre o preço de cadastro no iFood e sobre a base de preço da loja."
                />
              </div>
              <span className="font-bold text-slate-800 dark:text-slate-200">
                {formatPercent(sim.profitPctOnPrice)} sobre cadastro · {formatPercent(sim.profitPctOnStoreBase)} sobre loja
              </span>
            </div>
          </div>

          <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 mt-2">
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
