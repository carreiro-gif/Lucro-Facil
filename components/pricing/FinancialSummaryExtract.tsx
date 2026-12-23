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

  if (sim.channel === 'food99' && sim.food99) {
    const f99 = sim.food99;
    const log = f99.logistics;
    const hasRateio = log.hasRateio;
    const rateioTag = hasRateio ? ` (rateio 1/${log.itemsPerOrder})` : '';

    return (
      <div
        data-testid="food99-extract"
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 p-5 space-y-5"
      >
        {/* HEADER */}
        <div className="flex items-center justify-between gap-2 pb-3.5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <span className={`p-2 rounded-xl border ${theme.softBadgeClass}`}>
              <ReceiptText size={16} />
            </span>
            <div>
              <div className="flex items-center gap-1.5">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  Em resumo — 99Food
                </h4>
                <ContextualHelp
                  testId="food99-extract-help-header"
                  title="Extrato conciliado 99Food"
                  text="Detalha passo a passo o caminho do dinheiro na 99Food em 5 blocos: descontos, taxas contratuais, logística, recibo do cliente e lucro final da loja."
                />
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Extrato conciliado em 5 blocos · Produto, Taxas 99, Logística, Cliente e Loja
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-[#FFCC00] text-slate-950 text-xs font-bold">
            99Food
          </span>
        </div>

        {/* A. PRODUTO E DESCONTOS */}
        <div className="space-y-2.5" data-testid="food99-extract-block-a">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block">
            A. Produto e descontos
          </span>

          <ExtractRow
            label="Preço total do item sem ofertas"
            value={formatMoney(sim.productPrice)}
            helpTitle="Preço cheio no cardápio"
            helpTestId="food99-extract-help-full-price"
            helpText="Preço de venda cadastrado na 99Food antes da aplicação de campanhas ou cupons."
          />

          {sim.promoDiscountToCustomer > 0 && (
            <>
              <ExtractRow
                label="Desconto concedido ao cliente"
                sublabel={sim.subsidyResponsibleLabel}
                value={`− ${formatMoney(sim.promoDiscountToCustomer)}`}
                tone="negative"
                helpTitle="Desconto ao cliente"
                helpTestId="food99-extract-help-discount"
                helpText="Abatimento total exibido ao consumidor no preço do item."
              />
              {sim.platformPromoSubsidy > 0 && (
                <ExtractRow
                  label={`Contribuição 99Food (${f99.platformShareOfDiscountPct > 0 ? `${formatPercent(f99.platformShareOfDiscountPct)} do desconto` : 'reembolso'})`}
                  sublabel="Co-financiamento que abate a despesa da sua loja"
                  value={`+ ${formatMoney(sim.platformPromoSubsidy)}`}
                  tone="positive"
                  helpTitle="Contribuição 99Food"
                  helpTestId="food99-extract-help-platform-share"
                  helpText="Parcela do desconto promocional devolvida pela 99Food conforme a campanha contratada."
                />
              )}
              <ExtractRow
                label="Despesa da loja com itens em oferta"
                value={
                  sim.storePromoSubsidy > 0
                    ? `− ${formatMoney(sim.storePromoSubsidy)}`
                    : formatMoney(0)
                }
                tone={sim.storePromoSubsidy > 0 ? 'negative' : 'default'}
                helpTitle="Despesa promocional da loja"
                helpTestId="food99-extract-help-store-promo"
                helpText="Custo efetivo assumido pela loja após abater eventual reembolso da 99Food."
              />
            </>
          )}

          <ExtractRow
            label="Base de cálculo das taxas"
            sublabel={
              f99.feeBaseMode === 'after_store_promo'
                ? 'Total de ganhos após descontos da loja'
                : 'Valor do item após desconto ao cliente'
            }
            value={formatMoney(f99.feeBaseReais)}
            helpTitle="Base de cálculo das taxas"
            helpTestId="food99-extract-help-fee-base"
            helpText="Valor usado pela 99Food para aplicar comissão, pagamento online e eventual antecipação."
          />

          <div className="pt-2 border-t border-dashed border-slate-200 dark:border-slate-800">
            <ExtractRow
              label="Total de ganhos após descontos"
              value={formatMoney(f99.storeEarningsAfterPromo)}
              strong
              helpTitle="Ganhos após descontos"
              helpTestId="food99-extract-help-earnings-after-promo"
              helpText="Receita bruta do item atribuída à loja antes das cobranças percentuais e logística da 99Food."
            />
          </div>
        </div>

        {/* B. TAXAS DA 99FOOD */}
        <div
          className="pt-3.5 border-t border-slate-200 dark:border-slate-800 space-y-2.5"
          data-testid="food99-extract-block-b"
        >
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block">
            B. Taxas da 99Food
          </span>

          <ExtractRow
            label={`Comissão 99Food (${formatPercent(sim.commissionPct)})`}
            sublabel={`Base: ${formatMoney(f99.feeBaseReais)}`}
            value={`− ${formatMoney(sim.commissionReais)}`}
            tone="negative"
            helpTitle="Comissão 99Food"
            helpTestId="food99-extract-help-commission"
            helpText="Tarifa percentual da 99Food conforme a modalidade de entrega selecionada."
          />

          <ExtractRow
            label={`Pagamento online (${formatPercent(sim.onlinePaymentPct)})`}
            sublabel={`Base: ${formatMoney(f99.feeBaseReais)}`}
            value={`− ${formatMoney(sim.onlinePaymentReais)}`}
            tone="negative"
            helpTitle="Processamento de pagamento"
            helpTestId="food99-extract-help-online-payment"
            helpText="Taxa de processamento de pagamentos digitais cobrada pela 99Food por pedido."
          />

          <ExtractRow
            label={`Antecipação (${formatPercent(sim.anticipationPct)})`}
            sublabel={
              sim.anticipationPct > 0
                ? `Base: ${formatMoney(f99.feeBaseReais)}`
                : 'Não contratada / zerada (0%)'
            }
            value={
              sim.anticipationReais > 0
                ? `− ${formatMoney(sim.anticipationReais)}`
                : formatMoney(0)
            }
            tone={sim.anticipationReais > 0 ? 'negative' : 'default'}
            helpTitle="Antecipação de repasses"
            helpTestId="food99-extract-help-anticipation"
            helpText="Percentual cobrado apenas se a loja optar pelo adiantamento semanal dos recebíveis."
          />

          <div className="pt-2 border-t border-dashed border-slate-200 dark:border-slate-800">
            <ExtractRow
              label={`Total de cobranças percentuais (${formatPercent(sim.totalMarketplaceFeesPct)})`}
              value={`− ${formatMoney(sim.marketplaceFeesOnProductReais)}`}
              strong
              tone="negative"
              helpTitle="Total de taxas percentuais"
              helpTestId="food99-extract-help-total-fees"
              helpText="Soma de comissão, pagamento online e antecipação incidentes sobre a base de cálculo."
            />
          </div>
        </div>

        {/* C. LOGÍSTICA */}
        <div
          className="pt-3.5 border-t border-slate-200 dark:border-slate-800 space-y-2.5"
          data-testid="food99-extract-block-c"
        >
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block">
            C. Logística{rateioTag}
          </span>

          {log.deliveryMode === 'platform' ? (
            <>
              <ExtractRow
                label={`Custo logístico (${log.logisticsSelection === 'average' ? 'média das faixas' : log.selectedBandLabel || 'faixa'})`}
                sublabel={
                  hasRateio
                    ? `${formatMoney(log.distanceOrCourierCostPerOrder)}/pedido ÷ ${log.itemsPerOrder} itens`
                    : 'Logística 99Food por distância'
                }
                value={
                  log.distanceOrCourierAllocated > 0
                    ? `− ${formatMoney(log.distanceOrCourierAllocated)}`
                    : formatMoney(0)
                }
                tone={log.distanceOrCourierAllocated > 0 ? 'negative' : 'default'}
                helpTitle="Custo logístico 99Food"
                helpTestId="food99-extract-help-logistics-band"
                helpText="Valor descontado pela 99Food pela distância da entrega (por faixa selecionada ou média das faixas preenchidas)."
              />
              {log.surchargeAllocated > 0 && (
                <ExtractRow
                  label={`Sobretaxa do pedido${rateioTag}`}
                  value={`− ${formatMoney(log.surchargeAllocated)}`}
                  tone="negative"
                  helpTitle="Sobretaxa do pedido"
                  helpTestId="food99-extract-help-surcharge"
                  helpText="Cobrança logística adicional por pedido aplicada conforme o contrato da loja."
                />
              )}
              {log.freeDeliveryStoreCostAllocated > 0 && (
                <ExtractRow
                  label={`Frete grátis bancado pela loja${rateioTag}`}
                  value={`− ${formatMoney(log.freeDeliveryStoreCostAllocated)}`}
                  tone="negative"
                  helpTitle="Frete grátis bancado pela loja"
                  helpTestId="food99-extract-help-free-delivery-cost"
                  helpText="Custo adicional assumido pela loja quando oferece entrega grátis promocional."
                />
              )}
            </>
          ) : (
            <>
              <ExtractRow
                label={`Valor pago ao entregador${rateioTag}`}
                value={
                  log.distanceOrCourierAllocated > 0
                    ? `− ${formatMoney(log.distanceOrCourierAllocated)}`
                    : formatMoney(0)
                }
                tone={log.distanceOrCourierAllocated > 0 ? 'negative' : 'default'}
                helpTitle="Valor pago ao entregador"
                helpTestId="food99-extract-help-own-courier"
                helpText="Custo real pago ao motoboy próprio pela entrega deste pedido (dividido pelo rateio quando configurado)."
              />
              {log.customerFreightChargedPerOrder > 0 && (
                <ExtractRow
                  label={`Frete pago pelo cliente (líquido de taxas)${rateioTag}`}
                  value={`+ ${formatMoney(
                    (log.customerFreightChargedPerOrder -
                      log.freightFeesOnCustomerFreightPerOrder) /
                      log.itemsPerOrder
                  )}`}
                  tone="positive"
                  helpTitle="Frete pago pelo cliente líquido"
                  helpTestId="food99-extract-help-customer-freight-net"
                  helpText="Valor de frete recebido do consumidor já descontando as taxas percentuais incidentes sobre a entrega."
                />
              )}
              {log.freightSurplusAllocated > 0 && (
                <ExtractRow
                  label={`Saldo positivo de frete (separado)${rateioTag}`}
                  sublabel="Não somado ao lucro do produto"
                  value={`+ ${formatMoney(log.freightSurplusAllocated)}`}
                  tone="positive"
                  helpTitle="Saldo positivo de frete"
                  helpTestId="food99-extract-help-freight-surplus"
                  helpText="Sobra quando o frete líquido supera o custo do motoboy; mantida à parte para não inflar artificialmente a margem do produto."
                />
              )}
            </>
          )}

          {log.newCustomerContributionAllocated > 0 && (
            <ExtractRow
              label={`Contribuição clientes novos 1º/2º pedido (temporária)${rateioTag}`}
              sublabel="Não incluída no preço permanente recomendado"
              value={`+ ${formatMoney(log.newCustomerContributionAllocated)}`}
              tone="positive"
              helpTitle="Contribuição temporária para clientes novos"
              helpTestId="food99-extract-help-new-customer"
              helpText="Subsídio temporário para novos compradores; afeta apenas a simulação atual e não entra no preço permanente do cardápio."
            />
          )}

          <div className="pt-2 border-t border-dashed border-slate-200 dark:border-slate-800">
            <ExtractRow
              label={`Custo logístico líquido da loja${rateioTag}`}
              sublabel={
                hasRateio
                  ? `Total pedido: ${formatMoney(log.simulatedStoreLogisticsPerOrder)} ÷ ${log.itemsPerOrder} itens`
                  : undefined
              }
              value={
                log.simulatedStoreLogisticsAllocated > 0
                  ? `− ${formatMoney(log.simulatedStoreLogisticsAllocated)}`
                  : formatMoney(0)
              }
              strong
              tone={log.simulatedStoreLogisticsAllocated > 0 ? 'negative' : 'default'}
              helpTitle="Custo logístico líquido"
              helpTestId="food99-extract-help-net-logistics"
              helpText="Impacto logístico final suportado pela loja por item após rateio e eventuais compensações."
            />
          </div>
        </div>

        {/* D. CLIENTE */}
        <div
          className="pt-3.5 border-t border-slate-200 dark:border-slate-800 space-y-2.5"
          data-testid="food99-extract-block-d"
        >
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block">
            D. Do lado do cliente
          </span>

          <ExtractRow
            label="Subtotal dos itens após desconto"
            value={formatMoney(f99.productAfterCustomerDiscount)}
            helpTitle="Subtotal após desconto"
            helpTestId="food99-extract-help-customer-subtotal"
            helpText="Quanto o consumidor paga pelo produto depois dos descontos promocionais."
          />

          <ExtractRow
            label="Acréscimo de 5% (99Food)"
            sublabel="5,00% sobre o item após desconto — vai para a 99Food, neutro para a loja"
            value={`+ ${formatMoney(f99.customerSurcharge5Pct)}`}
            helpTitle="Acréscimo de 5% da 99Food"
            helpTestId="food99-extract-help-surcharge-5pct"
            helpText="Taxa de 5% cobrada diretamente do consumidor pela 99Food. É neutra para a loja: não soma na receita nem gera comissão extra."
          />

          {sim.freightChargedToCustomer > 0 && (
            <ExtractRow
              label="Frete cobrado do cliente"
              sublabel={
                log.deliveryMode === 'platform'
                  ? 'Definido e recebido pela 99Food'
                  : 'Frete da entrega própria'
              }
              value={`+ ${formatMoney(sim.freightChargedToCustomer)}`}
              helpTitle="Frete cobrado do cliente"
              helpTestId="food99-extract-help-customer-freight"
              helpText="Taxa de entrega paga pelo cliente no checkout."
            />
          )}

          <div className="pt-2 border-t border-dashed border-slate-200 dark:border-slate-800">
            <ExtractRow
              label="Cliente paga no pedido"
              value={formatMoney(sim.customerPaysTotal)}
              strong
              helpTitle="Total no recibo do cliente"
              helpTestId="food99-extract-help-customer-total"
              helpText="Valor completo exibido para o consumidor no fechamento do pedido."
            />
          </div>
        </div>

        {/* E. LOJA */}
        <div
          className="pt-3.5 border-t border-slate-200 dark:border-slate-800 space-y-2.5"
          data-testid="food99-extract-block-e"
        >
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block">
            E. Loja (Repasse, CFI, CMV e Lucro líquido)
          </span>

          <ExtractRow
            label="Ganhos do pedido (repasse 99Food p/ loja)"
            sublabel={`${formatMoney(f99.storeEarningsAfterPromo)} − taxas ${formatMoney(sim.marketplaceFeesOnProductReais)} − logística ${formatMoney(log.simulatedStoreLogisticsAllocated)}`}
            value={formatMoney(sim.netTransferToStore)}
            strong
            helpTitle="Repasse líquido da 99Food"
            helpTestId="food99-extract-help-net-transfer"
            helpText="Valor líquido que efetivamente entra no caixa da loja antes de pagar os custos fixos (CFI) e ingredientes (CMV)."
          />

          <ExtractRow
            label={`CFI da Empresa (${formatPercent(sim.totalCfiCostPct)})`}
            sublabel={`Sobre repasse líquido (${formatMoney(Math.max(0, sim.netTransferToStore))})`}
            value={`− ${formatMoney(sim.cfiReais)}`}
            tone="negative"
            helpTitle="CFI da Empresa"
            helpTestId="food99-extract-help-cfi"
            helpText="Custos Fixos Indiretos da loja (despesas fixas, impostos e estrutura) proporcionais a esta venda."
          />

          <ExtractRow
            label="CMV (Insumos + Embalagem)"
            sublabel={`Representa ${formatPercent(sim.cmvPctOnPrice)} sobre o preço do cardápio`}
            value={`− ${formatMoney(sim.cmvReais)}`}
            tone="negative"
            helpTitle="CMV (Insumos + Embalagem)"
            helpTestId="food99-extract-help-cmv"
            helpText="Custo direto das matérias-primas da ficha técnica e embalagens usadas no prato."
          />

          <div className="pt-3 border-t-2 border-slate-200 dark:border-slate-800 space-y-1.5 tabular-nums">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-bold text-slate-900 dark:text-white">
                  Lucro líquido final (R$)
                </span>
                <ContextualHelp
                  testId="food99-extract-help-profit-reais"
                  title="Lucro líquido final"
                  text="Ganho real em reais que sobra para a loja após descontar todas as cobranças da 99Food, logística, CFI e CMV."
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
                  Margem líquida (%)
                </span>
                <ContextualHelp
                  testId="food99-extract-help-profit-pct"
                  title="Margem líquida percentual"
                  text="Mostra o percentual de lucro sobre o preço do cardápio e sobre os ganhos (repasse líquido depositado)."
                />
              </div>
              <span className="font-bold text-slate-800 dark:text-slate-200">
                {formatPercent(sim.profitPctOnPrice)} sobre cardápio ·{' '}
                {formatPercent(f99.profitPctOnNetTransfer)} sobre ganhos
              </span>
            </div>
          </div>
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

  if (sim.channel === 'keeta' && sim.keeta) {
    const k = sim.keeta;
    const log = k.logistics;
    const hasRateio = log.hasRateio;
    const rateioTag = hasRateio ? ` (rateio 1/${log.itemsPerOrder})` : '';
    const netOwnFreightAllocated =
      (log.customerPaidFreightPerOrder - log.freightFeesOnCustomerFreightPerOrder) /
      log.itemsPerOrder;

    const feeBaseSublabel =
      k.feeBaseMode === 'after_store_promo'
        ? 'Sobre preço descontado da parte da loja'
        : k.feeBaseMode === 'after_customer_discount'
        ? 'Sobre valor líquido pago pelo cliente'
        : 'Sobre preço cheio do cardápio';

    return (
      <div
        data-testid="keeta-extract"
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 p-5 space-y-5"
      >
        {/* HEADER */}
        <div className="flex items-center justify-between gap-2 pb-3.5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <span className={`p-2 rounded-xl border ${theme.softBadgeClass}`}>
              <ReceiptText size={16} />
            </span>
            <div>
              <div className="flex items-center gap-1.5">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  Em resumo — Keeta (16 itens conciliados)
                </h4>
                <ContextualHelp
                  testId="keeta-extract-help-header"
                  title="Extrato conciliado Keeta (16 itens)"
                  text="Conciliação completa entre o que o cliente paga, o fluxo dentro da Keeta e o resultado líquido da sua loja em 3 grupos."
                />
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Cliente (1–4) · Plataforma Keeta (5–11) · Loja (12–16)
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-[#059669] text-white text-xs font-bold">
            Keeta
          </span>
        </div>

        {/* GRUPO 1 — CLIENTE (ITENS 1 A 4) */}
        <div className="space-y-2.5" data-testid="keeta-extract-group-cliente">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block">
            Cliente (Itens 1 a 4 — Pedido do consumidor)
          </span>

          <ExtractRow
            label="1. Preço cheio no cardápio"
            value={formatMoney(sim.productPrice)}
            helpTitle="1. Preço cheio no cardápio"
            helpTestId="keeta-extract-help-1"
            helpText="Valor anunciado do produto na Keeta antes da aplicação de qualquer cupom."
          />

          <ExtractRow
            label="2. Cupom aplicado ao produto"
            sublabel={k.coupon.responsibleLabel}
            value={
              k.coupon.discountToCustomer > 0
                ? `− ${formatMoney(k.coupon.discountToCustomer)}`
                : formatMoney(0)
            }
            tone={k.coupon.discountToCustomer > 0 ? 'negative' : 'default'}
            helpTitle="2. Cupom aplicado ao produto"
            helpTestId="keeta-extract-help-2"
            helpText="Desconto concedido ao cliente via cupom da loja ou cupom Keeta (em R$ ou %)."
          />

          <ExtractRow
            label="3. Frete pago pelo cliente no pedido"
            sublabel={
              log.deliveryDiscountPerOrder > 0
                ? `Original ${formatMoney(log.originalFreightPerOrder)} − desconto entrega ${formatMoney(log.deliveryDiscountPerOrder)}`
                : log.freightMode === 'free_store'
                ? 'Frete grátis exibido ao comprador'
                : 'Taxa de entrega sem desconto promocional'
            }
            value={
              log.customerPaidFreightPerOrder > 0
                ? `+ ${formatMoney(log.customerPaidFreightPerOrder)}`
                : formatMoney(0)
            }
            helpTitle="3. Frete pago pelo cliente"
            helpTestId="keeta-extract-help-3"
            helpText="Taxa de entrega efetivamente cobrada do consumidor após desconto na entrega ou frete grátis."
          />

          <div className="pt-2 border-t border-dashed border-slate-200 dark:border-slate-800">
            <ExtractRow
              label="4. Total pago pelo cliente"
              sublabel={`Produto líquido ${formatMoney(k.productAfterCustomerDiscount)} + frete ${formatMoney(log.customerPaidFreightPerOrder)}`}
              value={formatMoney(sim.customerPaysTotal)}
              strong
              helpTitle="4. Total pago pelo cliente"
              helpTestId="keeta-extract-help-4"
              helpText="Soma final que o consumidor paga no checkout da Keeta."
            />
          </div>
        </div>

        {/* GRUPO 2 — PLATAFORMA KEETA (ITENS 5 A 11) */}
        <div
          className="pt-3.5 border-t border-slate-200 dark:border-slate-800 space-y-2.5"
          data-testid="keeta-extract-group-plataforma"
        >
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block">
            Plataforma Keeta (Itens 5 a 11 — Base, taxas e logística{rateioTag})
          </span>

          <ExtractRow
            label="5. Base de cálculo das taxas"
            sublabel={feeBaseSublabel}
            value={formatMoney(k.feeBaseReais)}
            helpTitle="5. Base de cálculo das taxas"
            helpTestId="keeta-extract-help-5"
            helpText="Valor de referência sobre o qual incidem comissão, pagamento online e antecipação na Keeta."
          />

          <ExtractRow
            label={`6. Comissão Keeta (${formatPercent(k.commissionPct)})`}
            sublabel={`Base ${formatMoney(k.feeBaseReais)} · ${k.deliveryMode === 'platform' ? 'Logística Keeta' : 'Logística própria'}`}
            value={sim.commissionReais > 0 ? `− ${formatMoney(sim.commissionReais)}` : formatMoney(0)}
            tone={sim.commissionReais > 0 ? 'negative' : 'default'}
            helpTitle="6. Comissão Keeta"
            helpTestId="keeta-extract-help-6"
            helpText="Percentual de comissão configurado na loja para a modalidade de entrega ativa (aceita 0% quando contratual)."
          />

          <ExtractRow
            label={`7. Pagamento online (${formatPercent(k.onlinePaymentPct)})`}
            sublabel={`Base: ${formatMoney(k.feeBaseReais)}`}
            value={
              sim.onlinePaymentReais > 0
                ? `− ${formatMoney(sim.onlinePaymentReais)}`
                : formatMoney(0)
            }
            tone={sim.onlinePaymentReais > 0 ? 'negative' : 'default'}
            helpTitle="7. Pagamento online"
            helpTestId="keeta-extract-help-7"
            helpText="Taxa de processamento das transações online dentro da plataforma Keeta."
          />

          <ExtractRow
            label={`8. Antecipação (${formatPercent(k.anticipationPct)})`}
            sublabel={
              k.anticipationPct > 0
                ? `Base: ${formatMoney(k.feeBaseReais)}`
                : 'Taxa 0% configurada (sem custo adicional)'
            }
            value={
              sim.anticipationReais > 0
                ? `− ${formatMoney(sim.anticipationReais)}`
                : formatMoney(0)
            }
            tone={sim.anticipationReais > 0 ? 'negative' : 'default'}
            helpTitle="8. Antecipação"
            helpTestId="keeta-extract-help-8"
            helpText="Percentual de antecipação configurado para a loja. Se for 0%, nenhum valor é descontado."
          />

          <ExtractRow
            label={`9. Custo logístico (${k.deliveryMode === 'platform' ? 'Logística Keeta' : 'Motoboy próprio'})${rateioTag}`}
            sublabel={
              k.deliveryMode === 'platform'
                ? log.logisticsSelection === 'average'
                  ? `Média das faixas válidas (${formatMoney(log.logisticsOrCourierCostPerOrder)}/pedido)`
                  : `Faixa ${log.selectedBandLabel || 'selecionada'} (${formatMoney(log.logisticsOrCourierCostPerOrder)}/pedido)`
                : `Entrega própria (${formatMoney(log.logisticsOrCourierCostPerOrder)}/pedido)`
            }
            value={
              log.logisticsOrCourierCostAllocated > 0
                ? `− ${formatMoney(log.logisticsOrCourierCostAllocated)}`
                : formatMoney(0)
            }
            tone={log.logisticsOrCourierCostAllocated > 0 ? 'negative' : 'default'}
            helpTitle="9. Custo logístico / entregador"
            helpTestId="keeta-extract-help-9"
            helpText="Na Logística Keeta reflete o custo da faixa/média; na Logística própria reflete o valor pago ao motoboy (sem misturar os dois regimes)."
          />

          <ExtractRow
            label={`10. Crédito confirmado da Keeta (cupom + entrega)${rateioTag}`}
            sublabel={
              k.coupon.hasUnconfirmedPlatformCopay || log.hasUnconfirmedFreightSubsidy
                ? 'Parcela não confirmada considerada como R$ 0,00 por segurança'
                : 'Somente reembolsos explicitamente confirmados'
            }
            value={
              k.coupon.confirmedPlatformCouponSubsidy + log.confirmedPlatformFreightSubsidyAllocated > 0
                ? `+ ${formatMoney(
                    k.coupon.confirmedPlatformCouponSubsidy +
                      log.confirmedPlatformFreightSubsidyAllocated
                  )}`
                : formatMoney(0)
            }
            tone={
              k.coupon.confirmedPlatformCouponSubsidy + log.confirmedPlatformFreightSubsidyAllocated > 0
                ? 'positive'
                : 'default'
            }
            helpTitle="10. Crédito confirmado da Keeta"
            helpTestId="keeta-extract-help-10"
            helpText="Soma do subsídio de cupom e de entrega apenas quando confirmados contratualmente como reembolso da Keeta."
          />

          {log.deliveryMode === 'platform' ? (
            <ExtractRow
              label={`11. Desconto na entrega / frete grátis absorvido p/ loja${rateioTag}`}
              sublabel={
                log.hasUnconfirmedFreightSubsidy
                  ? 'Sem reembolso confirmado pela Keeta — absorvido no cálculo'
                  : 'Custo líquido de incentivo na entrega arcado pela loja'
              }
              value={
                log.storeAbsorbedDeliveryPromoAllocated > 0
                  ? `− ${formatMoney(log.storeAbsorbedDeliveryPromoAllocated)}`
                  : formatMoney(0)
              }
              tone={log.storeAbsorbedDeliveryPromoAllocated > 0 ? 'negative' : 'default'}
              helpTitle="11. Promoção de entrega absorvida"
              helpTestId="keeta-extract-help-11"
              helpText="Parcela de frete grátis ou desconto na entrega absorvida pelo restaurante na Logística Keeta."
            />
          ) : (
            <ExtractRow
              label={`11. Frete pago pelo cliente (líquido de taxas)${rateioTag}`}
              sublabel={
                log.freightFeesOnCustomerFreightPerOrder > 0
                  ? `Frete ${formatMoney(log.customerPaidFreightPerOrder)} − taxas s/ frete ${formatMoney(log.freightFeesOnCustomerFreightPerOrder)}`
                  : 'Valor do frete recebido na entrega própria'
              }
              value={
                netOwnFreightAllocated >= 0
                  ? `+ ${formatMoney(netOwnFreightAllocated)}`
                  : `− ${formatMoney(Math.abs(netOwnFreightAllocated))}`
              }
              tone={netOwnFreightAllocated > 0 ? 'positive' : netOwnFreightAllocated < 0 ? 'negative' : 'default'}
              helpTitle="11. Frete recebido na entrega própria"
              helpTestId="keeta-extract-help-11"
              helpText="Frete pago pelo consumidor na entrega própria, descontadas eventuais taxas percentuais sobre o frete."
            />
          )}
        </div>

        {/* GRUPO 3 — LOJA (ITENS 12 A 16) */}
        <div
          className="pt-3.5 border-t border-slate-200 dark:border-slate-800 space-y-2.5"
          data-testid="keeta-extract-group-loja"
        >
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block">
            Loja (Itens 12 a 16 — Repasse, CFI, CMV e Resultado)
          </span>

          <ExtractRow
            label="12. Repasse líquido da venda para a loja"
            sublabel={`Conciliado (diferença de arredondamento: ${formatMoney(k.reconciliationDelta)})`}
            value={formatMoney(sim.netTransferToStore)}
            strong
            helpTitle="12. Repasse líquido para a loja"
            helpTestId="keeta-extract-help-12"
            helpText="Saldo líquido que entra para a loja após cupom, taxas percentuais da Keeta e impacto logístico, antes do CFI e CMV."
          />

          <ExtractRow
            label={`13. CFI da Empresa (${formatPercent(sim.totalCfiCostPct)})`}
            sublabel={`Sobre repasse líquido (${formatMoney(Math.max(0, sim.netTransferToStore))})`}
            value={sim.cfiReais > 0 ? `− ${formatMoney(sim.cfiReais)}` : formatMoney(0)}
            tone={sim.cfiReais > 0 ? 'negative' : 'default'}
            helpTitle="13. CFI da Empresa"
            helpTestId="keeta-extract-help-13"
            helpText="Custos Fixos Indiretos da loja (despesas fixas, impostos e estrutura) proporcionais a esta venda."
          />

          <ExtractRow
            label="14. CMV (Insumos + Embalagem)"
            sublabel={`Representa ${formatPercent(sim.cmvPctOnPrice)} sobre o preço no cardápio`}
            value={sim.cmvReais > 0 ? `− ${formatMoney(sim.cmvReais)}` : formatMoney(0)}
            tone={sim.cmvReais > 0 ? 'negative' : 'default'}
            helpTitle="14. CMV (Insumos + Embalagem)"
            helpTestId="keeta-extract-help-14"
            helpText="Custo real das matérias-primas da ficha técnica e embalagens usadas na preparação deste produto."
          />

          <div className="pt-3 border-t-2 border-slate-200 dark:border-slate-800 space-y-1.5 tabular-nums">
            <ExtractRow
              label="15. Lucro líquido final (R$)"
              value={formatMoney(sim.profitReais)}
              strong
              tone={sim.profitReais < 0 ? 'negative' : 'positive'}
              helpTitle="15. Lucro líquido final (R$)"
              helpTestId="keeta-extract-help-15"
              helpText="Resultado real em reais por unidade após taxas da Keeta, logística, CFI e CMV. Valores negativos indicam prejuízo real."
            />
            <ExtractRow
              label="16. Margem líquida final (%)"
              value={`${formatPercent(sim.profitPctOnPrice)} sobre cardápio · ${formatPercent(k.profitPctOnNetTransfer)} sobre ganhos`}
              strong
              tone={sim.profitReais < 0 ? 'negative' : 'default'}
              helpTitle="16. Margem líquida final (%)"
              helpTestId="keeta-extract-help-16"
              helpText="Mostra quanto o lucro líquido representa em relação ao preço anunciado no cardápio da Keeta e sobre o repasse líquido."
            />
          </div>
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
            <div className="flex items-center gap-1.5">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                Em resumo
              </h4>
              <ContextualHelp
                testId={`${sim.channel}-extract-help-header`}
                title={`Extrato conciliado · ${theme.label}`}
                text="Demonstra a composição completa do preço pago pelo cliente, descontos, entregas, taxas, CFI da Empresa, CMV e lucro líquido."
              />
            </div>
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
          helpTitle="Preço do produto no cardápio"
          helpTestId={`${sim.channel}-extract-help-product-price`}
          helpText="Valor unitário de venda configurado ou simulado neste canal."
        />

        {effectiveDiscountShown && (
          <ExtractRow
            label="Desconto ao cliente"
            sublabel={sim.subsidyResponsibleLabel}
            value={`− ${formatMoney(
              Math.min(sim.productPrice, sim.promoDiscountToCustomer)
            )}`}
            tone="negative"
            helpTitle="Desconto ao cliente"
            helpTestId={`${sim.channel}-extract-help-discount`}
            helpText="Desconto promocional abatido do valor cobrado ao comprador."
          />
        )}

        {sim.freightChargedToCustomer > 0 && (
          <ExtractRow
            label="Frete cobrado no pedido"
            value={`+ ${formatMoney(sim.freightChargedToCustomer)}`}
            tone="positive"
            helpTitle="Frete cobrado"
            helpTestId={`${sim.channel}-extract-help-freight-charged`}
            helpText="Taxa de entrega paga pelo consumidor no pedido."
          />
        )}

        <div className="pt-2 border-t border-dashed border-slate-200 dark:border-slate-800">
          <ExtractRow
            label="Cliente paga"
            value={formatMoney(sim.customerPaysTotal)}
            strong
            helpTitle="Total pago pelo cliente"
            helpTestId={`${sim.channel}-extract-help-customer-pays`}
            helpText="Soma final paga pelo consumidor incluindo produto após desconto e frete cobrado."
          />
        </div>

        {sim.platformPromoSubsidy > 0 && (
          <ExtractRow
            label="Subsídio da plataforma"
            sublabel="Repassado ao restaurante no fechamento"
            value={`+ ${formatMoney(sim.platformPromoSubsidy)}`}
            tone="positive"
            helpTitle="Subsídio da plataforma"
            helpTestId={`${sim.channel}-extract-help-platform-subsidy`}
            helpText="Valor de cupom bancado pelo aplicativo e creditado de volta à loja."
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
              helpTitle="Custo de entrega"
              helpTestId={`${sim.channel}-extract-help-delivery-cost`}
              helpText="Despesa direta paga ao motoboy ou à logística da plataforma."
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
              helpTitle="Custo direto de entrega"
              helpTestId={`${sim.channel}-extract-help-delivery-cost-zero`}
              helpText="Na Entrega Parceira iFood a logística já faz parte da comissão percentual do canal."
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
              helpTitle="Taxas sobre o frete"
              helpTestId={`${sim.channel}-extract-help-freight-fees`}
              helpText="Percentual cobrado pelas plataformas ou adquirentes sobre a taxa de entrega paga pelo cliente."
            />
          )}

          <ExtractRow
            label="Valor líquido após entrega"
            value={formatMoney(sim.netAfterDeliveryAndFreight)}
            strong
            helpTitle="Valor líquido após entrega"
            helpTestId={`${sim.channel}-extract-help-after-delivery`}
            helpText="Saldo remanescente após o impacto do frete cobrado, custo do entregador e taxas sobre entrega."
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
                helpTitle="Comissão do canal"
                helpTestId={`${sim.channel}-extract-help-commission`}
                helpText="Comissão percentual cobrada pelo aplicativo conforme o plano da loja."
              />
              {sim.onlinePaymentPct > 0 && (
                <ExtractRow
                  label={`Pagamento Online (${formatPercent(sim.onlinePaymentPct)})`}
                  value={`− ${formatMoney(sim.onlinePaymentReais)}`}
                  tone="negative"
                  helpTitle="Pagamento online"
                  helpTestId={`${sim.channel}-extract-help-online-payment`}
                  helpText="Taxa pelo processamento dos pagamentos feitos online dentro do aplicativo."
                />
              )}
              {sim.anticipationPct > 0 && (
                <ExtractRow
                  label={`Antecipação (${formatPercent(sim.anticipationPct)})`}
                  value={`− ${formatMoney(sim.anticipationReais)}`}
                  tone="negative"
                  helpTitle="Taxa de antecipação"
                  helpTestId={`${sim.channel}-extract-help-anticipation`}
                  helpText="Custo percentual pelo recebimento antecipado dos valores vendidos no canal."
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
              helpTitle="Campanha Inteligente (CI)"
              helpTestId={`${sim.channel}-extract-help-ci`}
              helpText="Investimento fixo por pedido descontado diretamente do repasse da loja na Campanha Inteligente."
            />
          )}

          <div className="pt-2 border-t border-dashed border-slate-200 dark:border-slate-800">
            <ExtractRow
              label="Repasse líquido estimado p/ loja"
              value={formatMoney(sim.netTransferToStore)}
              strong
              helpTitle="Repasse líquido para a loja"
              helpTestId={`${sim.channel}-extract-help-net-transfer`}
              helpText="Valor líquido recebido pela loja após taxas do marketplace e logística, antes do CFI e CMV."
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
          helpTitle="CFI da Empresa"
          helpTestId={`${sim.channel}-extract-help-cfi`}
          helpText="Parcela dos custos fixos e impostos indiretos da loja aplicada sobre esta venda."
        />
        <ExtractRow
          label="CMV (Insumos + Embalagem)"
          value={`− ${formatMoney(sim.cmvReais)}`}
          tone="negative"
          helpTitle="CMV (Insumos + Embalagem)"
          helpTestId={`${sim.channel}-extract-help-cmv`}
          helpText="Custo da Mercadoria Vendida somando ficha técnica e embalagem."
        />
      </div>

      {/* 5. RESULTADO FINAL CONCILIADO */}
      <div className="pt-4 border-t-2 border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 tabular-nums">
        <div>
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-bold text-slate-900 dark:text-white">
              Lucro Líquido Estimado
            </span>
            <ContextualHelp
              testId={`${sim.channel}-extract-help-profit-reais`}
              title="Lucro líquido final"
              text="Sobra real em reais no caixa após pagar todas as taxas do canal, logística, CFI da Empresa e CMV."
            />
          </div>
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
