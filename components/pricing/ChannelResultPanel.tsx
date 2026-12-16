import React from 'react';
import { formatMoney, formatPercent } from '../../constants';
import { ChannelTheme } from './channelTheme';
import { PriceScaleTier, SCALE_TIERS, SimulationResult } from './pricingSimulation';
import { ContextualHelp } from './ContextualHelp';

const TONE_UI = {
  positive: {
    container: 'bg-[#ECFDF5] border-[#A7F3D0] text-slate-900',
    emojiBg: 'bg-white border-emerald-200',
    emoji: '😄',
    profitText: 'text-emerald-700',
    headlineText: 'text-emerald-950',
    descText: 'text-emerald-900/85',
    divider: 'border-emerald-200/80',
  },
  warning: {
    container: 'bg-[#FFFBEB] border-[#FCD34D] text-slate-900',
    emojiBg: 'bg-white border-amber-200',
    emoji: '😐',
    profitText: 'text-amber-800',
    headlineText: 'text-amber-950',
    descText: 'text-amber-900/85',
    divider: 'border-amber-200/90',
  },
  loss: {
    container: 'bg-[#FEF2F2] border-[#FCA5A5] text-slate-900',
    emojiBg: 'bg-white border-red-200',
    emoji: '😟',
    profitText: 'text-red-700',
    headlineText: 'text-red-950',
    descText: 'text-red-900/85',
    divider: 'border-red-200/90',
  },
} as const;

const PROMO_OUTCOME_LABELS: Record<
  SimulationResult['promoOutcome'],
  { label: string; className: string } | null
> = {
  sem_promocao: null,
  lucrativa: {
    label: 'Promoção Lucrativa',
    className: 'bg-emerald-600 text-white border-emerald-700',
  },
  abaixo_meta: {
    label: 'Promoção Abaixo da Meta',
    className: 'bg-amber-400 text-slate-950 border-amber-500',
  },
  prejuizo: {
    label: 'Promoção em Prejuízo',
    className: 'bg-red-600 text-white border-red-700',
  },
};

const TIER_VISUAL: Record<
  PriceScaleTier,
  {
    segmentActive: string;
    pillActive: string;
    message: string;
  }
> = {
  nao_recomendado: {
    segmentActive: 'bg-red-500',
    pillActive: 'bg-red-600 text-white border-red-700 shadow-sm',
    message: 'Não recomendado — margem abaixo de 15% ou prejuízo operacional.',
  },
  media_mercado: {
    segmentActive: 'bg-amber-400',
    pillActive: 'bg-amber-400 text-slate-950 border-amber-500 shadow-sm',
    message: 'Média do mercado — positivo, porém abaixo da meta configurada.',
  },
  acima_media: {
    segmentActive: 'bg-lime-500',
    pillActive: 'bg-emerald-500 text-white border-emerald-600 shadow-sm',
    message: 'Acima da média — meta configurada atendida com folga.',
  },
  magnifico: {
    segmentActive: 'bg-emerald-600',
    pillActive: 'bg-emerald-600 text-white border-emerald-700 shadow-sm',
    message: 'Magnífico — rentabilidade bem acima da meta da loja.',
  },
  esplendido: {
    segmentActive: 'bg-teal-600',
    pillActive: 'bg-teal-700 text-white border-teal-800 shadow-sm',
    message: 'Esplêndido! Lucro acima de 40%.',
  },
};

interface MainIndicatorsPanelProps {
  sim: SimulationResult;
  targetMarginPct: number;
}

/**
 * Seção 2: Indicadores principais (Lucro líquido R$, Margem %, CMV R$) + Classificação de lucratividade (Escala Esplêndido)
 */
export const MainIndicatorsPanel: React.FC<MainIndicatorsPanelProps> = ({
  sim,
  targetMarginPct,
}) => {
  const toneUi = TONE_UI[sim.tone];
  const promoBadge = PROMO_OUTCOME_LABELS[sim.promoOutcome];
  const tierMeta = TIER_VISUAL[sim.scaleTier];
  const activeTierIndex = SCALE_TIERS.findIndex((t) => t.id === sim.scaleTier);
  const displayEmoji =
    sim.scaleTier === 'esplendido' && sim.tone === 'positive' ? '🤩' : toneUi.emoji;

  return (
    <section
      aria-label="Indicadores principais e classificação"
      className={`rounded-2xl border p-5 sm:p-6 space-y-5 transition-colors duration-200 ${toneUi.container}`}
    >
      {/* Mensagem dinâmica + Emoji */}
      <div className="flex items-start gap-3.5">
        <span
          className={`w-12 h-12 rounded-2xl border flex items-center justify-center text-2xl shrink-0 shadow-sm ${toneUi.emojiBg}`}
          role="img"
          aria-label={sim.statusHeadline}
        >
          {displayEmoji}
        </span>
        <div className="space-y-1 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className={`text-base sm:text-lg font-bold leading-snug ${toneUi.headlineText}`}>
              {sim.statusHeadline}
            </h4>
            {promoBadge && (
              <span
                className={`px-2 py-0.5 rounded-md border text-[11px] font-bold ${promoBadge.className}`}
              >
                {promoBadge.label}
              </span>
            )}
          </div>
          <p className={`text-xs sm:text-sm leading-relaxed ${toneUi.descText}`}>
            {sim.statusDescription}
          </p>
        </div>
      </div>

      {/* Bloco único com os 3 indicadores principais: Lucro líquido R$, Margem %, CMV R$ */}
      <div className={`grid grid-cols-3 gap-3 tabular-nums pt-3 border-t ${toneUi.divider}`}>
        <div className="bg-white border border-black/10 rounded-xl p-3.5 shadow-sm">
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs font-medium text-slate-500">Lucro líquido</span>
            <ContextualHelp
              testId={`${sim.channel}-main-help-profit-reais`}
              title="Lucro líquido"
              text="Valor líquido em reais que sobra no caixa da loja após descontar taxas do canal, logística, CFI da Empresa e CMV."
            />
          </div>
          <div className={`text-xl sm:text-2xl font-bold mt-0.5 ${toneUi.profitText}`}>
            {formatMoney(sim.profitReais)}
          </div>
        </div>

        <div className="bg-white border border-black/10 rounded-xl p-3.5 shadow-sm">
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs font-medium text-slate-500">Margem de lucro</span>
            <ContextualHelp
              testId={`${sim.channel}-main-help-profit-pct`}
              title="Margem de lucro"
              text="Percentual que o lucro líquido representa sobre o preço anunciado no canal."
            />
          </div>
          <div className={`text-xl sm:text-2xl font-bold mt-0.5 ${toneUi.profitText}`}>
            {formatPercent(sim.profitPctOnPrice)}
          </div>
        </div>

        <div className="bg-white border border-black/10 rounded-xl p-3.5 shadow-sm">
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs font-medium text-slate-500">CMV</span>
            <ContextualHelp
              testId={`${sim.channel}-main-help-cmv`}
              title="CMV (Custo da Mercadoria)"
              text="Soma do custo real dos ingredientes da ficha técnica e embalagens utilizadas neste produto."
            />
          </div>
          <div className="text-xl sm:text-2xl font-bold text-slate-900 mt-0.5">
            {formatMoney(sim.cmvReais)}
          </div>
        </div>
      </div>

      {/* Escala de lucratividade até Esplêndido */}
      <div
        data-testid="profitability-scale-section"
        className="bg-white border border-black/10 rounded-2xl p-4 space-y-3 shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5">
              <h5 className="text-xs sm:text-sm font-bold text-slate-900">
                Classificação de lucratividade
              </h5>
              <ContextualHelp
                testId={`${sim.channel}-main-help-profitability-scale`}
                title="Classificação de lucratividade"
                text="Termômetro que classifica a saúde do produto desde Não recomendado (abaixo de 15% ou prejuízo) até Esplêndido (acima de 40% de lucro líquido)."
              />
            </div>
            <p className="text-xs text-slate-600 mt-0.5">{tierMeta.message}</p>
          </div>
          <span className={`px-3 py-1 rounded-lg border text-xs font-bold ${tierMeta.pillActive}`}>
            {SCALE_TIERS[activeTierIndex]?.label || 'Não recomendado'}
          </span>
        </div>

        <div className="grid grid-cols-5 gap-1.5" aria-hidden="true">
          {SCALE_TIERS.map((tier, idx) => {
            const reached = idx <= activeTierIndex;
            const visual = TIER_VISUAL[tier.id];
            return (
              <div
                key={tier.id}
                className={`h-2.5 rounded-full transition-all ${
                  reached ? visual.segmentActive : 'bg-slate-200'
                }`}
              />
            );
          })}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {SCALE_TIERS.map((tier) => {
            const isActive = sim.scaleTier === tier.id;
            const visual = TIER_VISUAL[tier.id];
            return (
              <div
                key={tier.id}
                className={`px-2.5 py-2 rounded-xl border text-center text-xs font-bold transition-all flex flex-col items-center justify-center gap-0.5 ${
                  isActive
                    ? `${visual.pillActive} ring-2 ring-offset-1 ring-slate-900/15`
                    : 'bg-slate-50 border-slate-200 text-slate-500'
                }`}
              >
                <span>{tier.label}</span>
                {tier.id === 'esplendido' && (
                  <span
                    className={`text-[10px] font-medium ${
                      isActive ? 'text-teal-100' : 'text-slate-400'
                    }`}
                  >
                    &gt; 40% lucro
                  </span>
                )}
              </div>
            );
          })}
        </div>

        <p className="text-[11px] text-slate-500 leading-relaxed">
          Referência: <strong>Esplêndido</strong> acima de 40% de lucro líquido e{' '}
          <strong>Não recomendado</strong> abaixo de 15% ou prejuízo (níveis intermediários são critérios provisórios na meta de {formatPercent(targetMarginPct)}).
        </p>
      </div>
    </section>
  );
};

interface ChannelResultPanelProps {
  sim: SimulationResult;
  theme: ChannelTheme;
  targetMarginPct?: number;
}

/**
 * Seção 4: Resultado financeiro consolidado (Cliente paga, Produto, Frete cobrado quando aplicável, CFI, CMV, Lucro líquido, Margem líquida)
 */
export const ChannelResultPanel: React.FC<ChannelResultPanelProps> = ({
  sim,
  theme,
}) => {
  const toneUi = TONE_UI[sim.tone];
  const tierMeta = TIER_VISUAL[sim.scaleTier];
  const activeTierLabel =
    SCALE_TIERS.find((t) => t.id === sim.scaleTier)?.label || 'Não recomendado';

  const isHits = sim.promoType === 'ifood_hits';
  const resultHelpPrefix = isHits ? 'hits-result-help' : `${sim.channel}-result-help`;

  return (
    <section
      data-testid="channel-result-panel"
      aria-label="Resultado financeiro"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 border-b border-slate-100 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-1.5">
            <h4 className="text-base font-bold text-slate-900 dark:text-white">
              Resultado financeiro
            </h4>
            <ContextualHelp
              testId={`${resultHelpPrefix}-overview`}
              title="Resultado financeiro consolidado"
              text={`Resumo completo do quanto o cliente paga, quanto vai para ${theme.label}, CFI da Empresa, CMV e o lucro líquido final por pedido.`}
            />
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Resumo consolidado da venda no canal <strong>{theme.label}</strong>
          </p>
        </div>
        <span className={`px-3 py-1 rounded-lg border text-xs font-bold ${tierMeta.pillActive}`}>
          {activeTierLabel}
        </span>
      </div>

      {/* Cliente paga vs Composição do pagamento */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
        <div className="md:col-span-5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-4 tabular-nums">
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Cliente paga
            </span>
            <ContextualHelp
              testId={`${resultHelpPrefix}-customer-pays`}
              title="Total pago pelo consumidor"
              text={
                isHits
                  ? 'Soma do valor do produto após o cupom automático Hits com eventual frete excedente pago pelo cliente no pedido.'
                  : sim.channel === 'food99'
                  ? 'Total pago pelo cliente no pedido da 99Food: produto após desconto + acréscimo de 5% (repassado integralmente à 99Food) + frete.'
                  : sim.channel === 'keeta'
                  ? 'Total efetivamente pago pelo cliente na Keeta após cupom e eventual desconto na taxa de entrega.'
                  : 'Valor final pago pelo cliente considerando produto após descontos e eventual frete cobrado.'
              }
            />
          </div>
          <div className={`text-2xl sm:text-3xl font-bold mt-1 ${theme.accentTextClass}`}>
            {formatMoney(sim.customerPaysTotal)}
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1 mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-800">
            {sim.promoType === 'ifood_hits' && sim.hits && (
              <>
                <div className="flex justify-between gap-2">
                  <span>Preço no cardápio:</span>
                  <strong className="text-slate-900 dark:text-white">
                    {formatMoney(sim.hits.registrationPrice)}
                  </strong>
                </div>
                {sim.hits.automaticDiscount > 0 && (
                  <div className="flex justify-between gap-2 text-red-600 dark:text-red-400">
                    <span>Cupom Hits:</span>
                    <strong>− {formatMoney(sim.hits.automaticDiscount)}</strong>
                  </div>
                )}
              </>
            )}
            {sim.channel === 'keeta' && sim.keeta && sim.keeta.coupon.discountToCustomer > 0 && (
              <>
                <div className="flex justify-between gap-2">
                  <span>Preço no cardápio:</span>
                  <strong className="text-slate-900 dark:text-white">
                    {formatMoney(sim.productPrice)}
                  </strong>
                </div>
                <div className="flex justify-between gap-2 text-red-600 dark:text-red-400">
                  <span>Cupom aplicado:</span>
                  <strong>− {formatMoney(sim.keeta.coupon.discountToCustomer)}</strong>
                </div>
              </>
            )}
            <div className="flex justify-between gap-2">
              <span>
                {sim.promoType === 'ifood_hits' ||
                ((sim.channel === 'food99' || sim.channel === 'keeta') &&
                  sim.promoDiscountToCustomer > 0)
                  ? 'Produto após desconto:'
                  : 'Valor do produto:'}
              </span>
              <strong className="text-slate-900 dark:text-white">
                {formatMoney(sim.productChargedToCustomer)}
              </strong>
            </div>
            {sim.channel === 'food99' && sim.food99 && (
              <div className="flex justify-between gap-2 text-amber-700 dark:text-amber-400">
                <span>Acréscimo 5% (vai p/ 99Food):</span>
                <strong>+ {formatMoney(sim.food99.customerSurcharge5Pct)}</strong>
              </div>
            )}
            {sim.freightChargedToCustomer > 0 && (
              <div className="flex justify-between gap-2">
                <span>
                  {sim.promoType === 'ifood_hits' ? 'Frete (excedente):' : 'Frete cobrado:'}
                </span>
                <strong className="text-slate-900 dark:text-white">
                  + {formatMoney(sim.freightChargedToCustomer)}
                </strong>
              </div>
            )}
            {sim.channel === 'keeta' &&
              sim.keeta &&
              sim.keeta.logistics.deliveryDiscountPerOrder > 0 && (
                <div className="flex justify-between gap-2 text-amber-700 dark:text-amber-400">
                  <span>Desconto na entrega:</span>
                  <strong>− {formatMoney(sim.keeta.logistics.deliveryDiscountPerOrder)}</strong>
                </div>
              )}
            {sim.channel === 'keeta' &&
              sim.keeta &&
              sim.keeta.logistics.storeAbsorbedDeliveryPromoAllocated > 0 && (
                <div className="flex justify-between gap-2 text-red-600 dark:text-red-400">
                  <span>Frete absorvido p/ loja:</span>
                  <strong>
                    − {formatMoney(sim.keeta.logistics.storeAbsorbedDeliveryPromoAllocated)}
                  </strong>
                </div>
              )}
            {sim.promoType === 'ifood_hits' && sim.hits && sim.hits.storeAbsorbedFreightReais > 0 && (
              <div className="flex justify-between gap-2 text-amber-700 dark:text-amber-400">
                <span>Frete absorvido p/ loja:</span>
                <strong>− {formatMoney(sim.hits.storeAbsorbedFreightReais)}</strong>
              </div>
            )}
            {sim.promoType === 'ifood_hits' && sim.hits && sim.hits.freightSurplusReais > 0 && (
              <div className="flex justify-between gap-2 text-emerald-700 dark:text-emerald-400">
                <span>Saldo de frete (separado):</span>
                <strong>+ {formatMoney(sim.hits.freightSurplusReais)}</strong>
              </div>
            )}
          </div>
        </div>

        {/* CFI · CMV · Lucro líquido · Margem líquida */}
        <div className="md:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3.5">
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs text-slate-500 dark:text-slate-400">CFI</span>
              <ContextualHelp
                testId={`${resultHelpPrefix}-cfi`}
                title="CFI da Empresa"
                text="Custos Fixos Indiretos da empresa (despesas fixas, impostos e estrutura) proporcionais a esta venda."
              />
            </div>
            <div className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
              {formatMoney(sim.cfiReais)}
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {formatPercent(sim.cfiPctOnPrice)}
            </span>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3.5">
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs text-slate-500 dark:text-slate-400">CMV</span>
              <ContextualHelp
                testId={`${resultHelpPrefix}-cmv`}
                title="CMV"
                text="Custo da Mercadoria Vendida: soma dos insumos da ficha técnica e embalagens do produto."
              />
            </div>
            <div className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
              {formatMoney(sim.cmvReais)}
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {formatPercent(sim.cmvPctOnPrice)}
            </span>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3.5">
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Lucro líquido
              </span>
              <ContextualHelp
                testId={`${resultHelpPrefix}-profit-reais`}
                title="Lucro líquido"
                text={`Valor líquido em reais que sobra para a loja após taxas (${theme.label}), logística, CFI da Empresa e CMV.`}
              />
            </div>
            <div
              className={`text-base font-bold mt-0.5 ${
                sim.profitReais >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-red-600 dark:text-red-400'
              }`}
            >
              {formatMoney(sim.profitReais)}
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">por pedido</span>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3.5">
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Margem líquida
              </span>
              <ContextualHelp
                testId={`${resultHelpPrefix}-profit-pct`}
                title="Margem líquida"
                text={
                  isHits
                    ? 'Percentual do lucro líquido em relação ao preço de cadastro anunciado no iFood.'
                    : 'Percentual do lucro líquido em relação ao preço de venda no canal (e sobre os ganhos quando aplicável).'
                }
              />
            </div>
            <div
              className={`text-base font-bold mt-0.5 ${
                sim.profitReais >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-red-600 dark:text-red-400'
              }`}
            >
              {formatPercent(sim.profitPctOnPrice)}
            </div>
            <span className={`text-[11px] font-semibold ${toneUi.profitText === 'text-emerald-700' ? 'text-emerald-600 dark:text-emerald-400' : toneUi.profitText === 'text-amber-800' ? 'text-amber-600 dark:text-amber-400' : 'text-red-600 dark:text-red-400'}`}>
              {sim.channel === 'food99' && sim.food99
                ? `${formatPercent(sim.food99.profitPctOnNetTransfer)} dos ganhos`
                : sim.channel === 'keeta' && sim.keeta
                ? `${formatPercent(sim.keeta.profitPctOnNetTransfer)} sobre ganhos`
                : 'sobre venda'}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
};
