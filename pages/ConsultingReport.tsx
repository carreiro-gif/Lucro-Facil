import React, { useState, useMemo, useEffect } from 'react';
import { cfiComposition, variableTaxPercent } from '../utils/cfiCalc';
import { buildBreakEvenSummary } from '../utils/breakEvenSummary';
import { classifyLevers } from '../utils/leverProduct';
import { PROMOTION_TYPES } from '../utils/promotionTypes';
import {
  buildProductComposition,
  computeProductPricingSnapshot,
  type ProductPricingSnapshot,
} from '../components/pricing/pricingCalc';
import { FOOD99_CAMPAIGN_CATALOG, resolveFood99EnabledCampaigns } from '../components/pricing/food99Calc';
import { ContextualHelp } from '../components/pricing/ContextualHelp';
import { TermExplain } from '../components/TermExplain';
import { useApp } from '../context/AppContext';
import { auth } from '../firebase';
import {
  Sparkles,
  TrendingUp,
  DollarSign,
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Printer,
  BookOpen,
  Target,
  Rocket,
  Tag,
  Store,
  ListChecks,
  Scale,
  ShieldCheck,
  Info,
} from 'lucide-react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { formatMoney, formatPercent } from '../constants';
import { isJuridicaExpense } from '../utils/expenseUtils';

/**
 * Relatório Xande — consultoria completa da loja.
 *
 * Regras desta tela:
 * - Nenhuma fórmula nova: CMV, CFI, preço sugerido por canal, equilíbrio,
 *   alavanca e promoções vêm dos cálculos que o sistema já usa nas outras
 *   abas (contexto, pricingCalc, cfiCalc, breakEvenSummary, leverProduct,
 *   promotionTypes). Aqui só organizamos, comparamos e priorizamos.
 * - Nada é inventado: sem cadastro, a tela diz o que falta em vez de chutar
 *   um número. Referência externa de marketplace aparece separada do
 *   cadastro da loja e nunca vira "a sua taxa".
 * - Linguagem de dono: todo termo difícil vem explicado e com hover.
 */

type Tone = 'critico' | 'atencao' | 'oportunidade' | 'positivo' | 'neutro';

interface Priority {
  id: string;
  /** Menor = fazer antes. Primeiro parar perda, depois preço/custo, depois vender mais. */
  rank: number;
  tone: Tone;
  title: string;
  /** O número real que prova o ponto (vindo do cadastro). */
  evidence: string;
  /** Por que isso importa, em linguagem simples. */
  why: string;
  /** O que fazer, na prática. */
  action: string;
  /** Em qual aba do sistema resolver. */
  where: string;
  /** Como o sistema ajuda nesse ponto. */
  systemHelp: string;
}

const TONE_STYLES: Record<Tone, { badge: string; box: string; label: string }> = {
  critico: { badge: 'bg-red-100 text-red-800', box: 'border-red-200 bg-red-50/60', label: 'Urgente' },
  atencao: { badge: 'bg-amber-100 text-amber-800', box: 'border-amber-200 bg-amber-50/60', label: 'Atenção' },
  oportunidade: { badge: 'bg-blue-100 text-blue-800', box: 'border-blue-200 bg-blue-50/60', label: 'Oportunidade' },
  positivo: { badge: 'bg-emerald-100 text-emerald-800', box: 'border-emerald-200 bg-emerald-50/60', label: 'Ponto forte' },
  neutro: { badge: 'bg-slate-100 text-slate-700', box: 'border-slate-200 bg-slate-50', label: 'Conferir' },
};

const monthLabel = (monthKey: string): string => {
  if (!/^\d{4}-\d{2}$/.test(monthKey || '')) return monthKey || 'período atual';
  const date = new Date(`${monthKey}-02T12:00:00`);
  if (Number.isNaN(date.getTime())) return monthKey;
  const label = date.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  return label.charAt(0).toUpperCase() + label.slice(1);
};

const namesOf = (items: Array<{ product: { name: string } }>, limit = 3): string =>
  items.slice(0, limit).map(i => i.product.name).join(', ');

const SectionTitle: React.FC<{ icon: React.ReactNode; title: string; subtitle: string; help: string }> = ({
  icon, title, subtitle, help,
}) => (
  <div className="mb-4">
    <h2 className="flex items-center gap-2 text-base font-extrabold uppercase tracking-tight text-gray-900">
      {icon}
      {title}
      <ContextualHelp title={title} text={help} />
    </h2>
    <p className="mt-1 text-xs leading-relaxed text-gray-500">{subtitle}</p>
  </div>
);

const KpiCard: React.FC<{
  label: React.ReactNode;
  value: string;
  detail: string;
  help: string;
  tone?: Tone;
}> = ({ label, value, detail, help, tone = 'neutro' }) => (
  <div
    title={help}
    className={`consulting-card rounded-2xl border p-4 shadow-sm ${TONE_STYLES[tone].box} bg-white`}
  >
    <p className="flex items-center gap-1 text-[10px] font-black uppercase tracking-widest text-gray-500">
      {label}
      <ContextualHelp title={typeof label === 'string' ? label : 'Indicador'} text={help} size="sm" />
    </p>
    <p className="mt-1 text-xl font-black text-gray-900">{value}</p>
    <p className="mt-1 text-[11px] leading-relaxed text-gray-600">{detail}</p>
  </div>
);

const ConsultingReport: React.FC = () => {
  const {
    products,
    combos = [],
    ingredients = [],
    ingredientCategories = [],
    getProductCMV,
    getIngredientRealCost,
    resolveProductCostInfo,
    calculateTotalCfiPercent,
    calculateFixedCostPercent,
    getOfficialFinancialMetrics,
    expenses = [],
    monthlyRevenue = [],
    salesTransactions = [],
    cfi,
    platformConfig,
    storeInfo,
  } = useApp();

  const totalCfiPercent = calculateTotalCfiPercent();
  const fixedCostPct = calculateFixedCostPercent();
  const cfiComp = cfiComposition(cfi, fixedCostPct);
  const official = getOfficialFinancialMetrics();
  const periodLabel = monthLabel(official.period);

  // ---------- Volume real de vendas (popularidade) ----------
  const volumeMap = useMemo(() => {
    const map: Record<string, number> = {};
    products.forEach(p => { map[p.id] = 0; });
    (salesTransactions || []).forEach(tx => {
      if (map[tx.productId] !== undefined) map[tx.productId] += tx.qty;
    });
    return map;
  }, [products, salesTransactions]);

  const hasSalesData = useMemo(
    () => (Object.values(volumeMap) as number[]).some(q => q > 0),
    [volumeMap],
  );

  const medianVolume = useMemo(() => {
    const quantities = (Object.values(volumeMap) as number[]).filter(q => q > 0);
    if (quantities.length === 0) return 1;
    quantities.sort((a, b) => a - b);
    const mid = Math.floor(quantities.length / 2);
    return quantities.length % 2 !== 0 ? quantities[mid] : (quantities[mid - 1] + quantities[mid]) / 2;
  }, [volumeMap]);

  // Meta de lucro cadastrada; sem cadastro, a tela usa 15% só como referência
  // provisória para separar "lucra bem" de "lucra pouco" — e avisa isso.
  const targetIsFallback = !(cfi.profitMargin && cfi.profitMargin > 0);
  const targetMarginThreshold = targetIsFallback ? 0.15 : cfi.profitMargin / 100;
  const targetMarginPct = targetMarginThreshold * 100;

  // ---------- Produtos: custo, preço, margem e quadrante ----------
  // Mesma conta de lucro já usada aqui e em Lucro Atual:
  // sobra = preço praticado − CMV − parte do CFI − entrega cadastrada no produto.
  const structuredProducts = useMemo(() => {
    return products.map(product => {
      const cmv = getProductCMV(product);
      const pv = product.fixedPriceStore || 0;
      const delivery = product.pricing?.keeta?.delivery || 0;
      const cfiCost = pv * (totalCfiPercent / 100);
      const profitVal = pv - (cmv + cfiCost + delivery);
      const profitPct = pv > 0 ? profitVal / pv : 0;
      const qtySold = volumeMap[product.id] || 0;
      const snapshot: ProductPricingSnapshot = computeProductPricingSnapshot(
        product, cmv, totalCfiPercent, platformConfig,
      );
      const composition = (product.ingredients || []).length > 0
        ? buildProductComposition(product, ingredients, ingredientCategories, getIngredientRealCost, cmv)
        : null;

      const isHighVolume = qtySold >= Math.max(1, medianVolume);
      const isHighMargin = profitPct >= targetMarginThreshold;
      let classification: 'estrela' | 'burro_carga' | 'enigma' | 'abacaxi' = 'abacaxi';
      if (isHighVolume && isHighMargin) classification = 'estrela';
      else if (isHighVolume && !isHighMargin) classification = 'burro_carga';
      else if (!isHighVolume && isHighMargin) classification = 'enigma';

      return {
        product, cmv, pv, delivery, profitVal, profitPct, qtySold,
        isHighVolume, isHighMargin, classification, snapshot, composition,
        cmvPct: pv > 0 && cmv > 0 ? (cmv / pv) * 100 : null,
        hasCost: cmv > 0,
        hasPrice: pv > 0,
      };
    });
  }, [products, getProductCMV, totalCfiPercent, volumeMap, medianVolume, targetMarginThreshold, platformConfig, ingredients, ingredientCategories, getIngredientRealCost]);

  // Quadrante só com preço, custo e venda real: sem isso, popularidade e
  // margem seriam chute. Produto incompleto aparece na lista de cadastro.
  const quadrantProducts = useMemo(
    () => (hasSalesData ? structuredProducts.filter(p => p.hasCost && p.hasPrice) : []),
    [structuredProducts, hasSalesData],
  );
  const estrelas = quadrantProducts.filter(p => p.classification === 'estrela');
  const burrosCarga = quadrantProducts.filter(p => p.classification === 'burro_carga');
  const enigmas = quadrantProducts.filter(p => p.classification === 'enigma');
  const abacaxis = quadrantProducts.filter(p => p.classification === 'abacaxi');
  const campeoesMagros = burrosCarga.filter(item => item.qtySold > medianVolume * 1.3);

  const semCusto = structuredProducts.filter(p => !p.hasCost);
  const semPreco = structuredProducts.filter(p => p.hasCost && !p.hasPrice);
  const comPrecoECusto = structuredProducts.filter(p => p.hasCost && p.hasPrice);
  const noPrejuizo = comPrecoECusto.filter(p => p.profitVal < 0)
    .sort((a, b) => a.profitVal - b.profitVal);
  const abaixoSugerido = comPrecoECusto
    .filter(p => p.snapshot.storePrice > 0 && p.pv < p.snapshot.storePrice - 0.005)
    .sort((a, b) => (b.snapshot.storePrice - b.pv) - (a.snapshot.storePrice - a.pv));
  const cmvAlto = comPrecoECusto.filter(p => (p.cmvPct ?? 0) > 38)
    .sort((a, b) => (b.cmvPct ?? 0) - (a.cmvPct ?? 0));
  const fichaSemEmbalagem = structuredProducts.filter(p =>
    p.product.catalogMode !== 'simple_resale'
    && (p.product.ingredients || []).length > 0
    && p.composition !== null
    && p.composition.packagingSubtotal <= 0,
  );

  const menuAvgCmvPct = comPrecoECusto.length > 0
    ? comPrecoECusto.reduce((sum, p) => sum + (p.cmvPct ?? 0), 0) / comPrecoECusto.length
    : null;
  const avgPracticedMarginPct = comPrecoECusto.length > 0
    ? comPrecoECusto.reduce((sum, p) => sum + p.snapshot.practicedProfitPct, 0) / comPrecoECusto.length
    : null;
  // CMV real do período só quando há venda detalhada com custo apurado;
  // senão, média simples do cardápio precificado, sempre rotulada.
  const cmvRealPeriodo = official.revenue > 0 && official.realCmv > 0 ? official.cmvPercent : null;
  const cmvParaDiagnostico = cmvRealPeriodo ?? menuAvgCmvPct;
  const cmvFonte = cmvRealPeriodo !== null
    ? `CMV real das vendas de ${periodLabel.toLowerCase()}`
    : 'média simples dos produtos com preço e custo cadastrados';

  // ---------- Ponto de equilíbrio (métricas oficiais + resumo existente) ----------
  const breakEvenUnits = official.ticketMedio > 0 && official.breakEvenValue > 0
    ? official.breakEvenValue / official.ticketMedio
    : 0;
  const beSummary = buildBreakEvenSummary({
    breakEvenValue: official.breakEvenValue,
    breakEvenUnits,
    gapToBe: Math.max(0, official.breakEvenValue - official.revenue),
    progressPct: official.progressPercent,
    revenue: official.revenue,
    effectiveOrders: official.ordersCount,
    ticketMedio: official.ticketMedio,
    ticketIsAssumed: false, // sem ticket real/informado, não estimamos pedidos
    fixedCosts: official.fixedCosts,
    mcPct: official.contributionMarginPercent / 100,
  });

  // ---------- Produto Alavanca (mesma classificação da aba) ----------
  const { levers } = useMemo(() => classifyLevers(
    products.map(p => {
      const resolved = resolveProductCostInfo(p);
      return {
        id: p.id,
        name: p.name,
        price: p.fixedPriceStore || 0,
        cmv: resolved?.hasValidCost ? resolved.unitCmv : getProductCMV(p),
        qtySold: hasSalesData ? (volumeMap[p.id] || 0) : null,
        isSlowMover: p.isSlowMover,
        isLeverProduct: p.isLeverProduct,
      };
    }),
    totalCfiPercent,
    cfi.profitMargin,
  ), [products, resolveProductCostInfo, getProductCMV, hasSalesData, volumeMap, totalCfiPercent, cfi.profitMargin]);

  // ---------- Histórico CMV x CFI (mesma conta de antes, sem chute) ----------
  const historicalTrendData = useMemo(() => {
    const revenuesByMonth = [...(monthlyRevenue || [])].sort((a, b) => a.month.localeCompare(b.month));
    if (revenuesByMonth.length === 0) return [];
    const taxesAndOtherCfi = variableTaxPercent(cfi);

    return revenuesByMonth.map(rev => {
      const monthKey = rev.month;
      const monthRevVal = rev.revenue || 0;
      const monthExpensesSum = (expenses || [])
        .filter(e => e.month === monthKey && isJuridicaExpense(e))
        .reduce((sum, e) => sum + (e.value || 0), 0);
      const cfiPercentCalculated = monthRevVal > 0
        ? (monthExpensesSum / monthRevVal) * 100 + taxesAndOtherCfi
        : null;

      const monthTransactions = (salesTransactions || []).filter(tx => tx.date?.startsWith(monthKey));
      let cmvPercentCalculated: number | null = null;
      if (monthTransactions.length > 0) {
        let totalTxCmvCost = 0;
        let totalTxRevenue = 0;
        let hasUnknownProduct = false;
        monthTransactions.forEach(tx => {
          const prod = products.find(p => p.id === tx.productId);
          if (prod) totalTxCmvCost += getProductCMV(prod) * tx.qty;
          else hasUnknownProduct = true;
          totalTxRevenue += tx.pricePaidByCustomer * tx.qty;
        });
        // Item vendido sem ficha correspondente: o mês fica sem ponto no
        // gráfico em vez de ganhar um CMV estimado.
        if (!hasUnknownProduct && totalTxRevenue > 0) {
          cmvPercentCalculated = (totalTxCmvCost / totalTxRevenue) * 100;
        }
      } else if (menuAvgCmvPct !== null) {
        cmvPercentCalculated = menuAvgCmvPct;
      }

      return {
        month: monthKey,
        Revenue: monthRevVal,
        CfiPercent: cfiPercentCalculated !== null ? parseFloat(cfiPercentCalculated.toFixed(2)) : null,
        CmvPercent: cmvPercentCalculated !== null ? parseFloat(cmvPercentCalculated.toFixed(2)) : null,
      };
    });
  }, [monthlyRevenue, expenses, salesTransactions, products, getProductCMV, cfi, menuAvgCmvPct]);

  const latestHistory = historicalTrendData.length > 0
    ? historicalTrendData[historicalTrendData.length - 1]
    : null;

  // ---------- Semáforo rápido (mesmos limites de antes) ----------
  const storeCheckup = useMemo(() => {
    const tips: Array<{ tone: Tone; text: string }> = [];

    if (cmvParaDiagnostico === null) {
      tips.push({ tone: 'atencao', text: 'Ainda não dá para calcular o CMV: faltam produtos com preço e ficha técnica, ou vendas do período.' });
    } else if (cmvParaDiagnostico > 38) {
      tips.push({ tone: 'critico', text: `CMV em perigo: ${formatPercent(cmvParaDiagnostico)} (${cmvFonte}). De cada R$ 100 vendidos, ${formatMoney(cmvParaDiagnostico)} vão só para ingredientes e embalagem.` });
    } else if (cmvParaDiagnostico > 35) {
      tips.push({ tone: 'atencao', text: `CMV no limite: ${formatPercent(cmvParaDiagnostico)} (${cmvFonte}). Cupom e frete grátis por sua conta podem empurrar esse número para o prejuízo.` });
    } else {
      tips.push({ tone: 'positivo', text: `CMV sob controle: ${formatPercent(cmvParaDiagnostico)} (${cmvFonte}). Compras e porções estão alinhadas com o preço.` });
    }

    if (historicalTrendData.length === 0) {
      tips.push({ tone: 'atencao', text: `Sem faturamento mensal cadastrado, o CFI atual de ${formatPercent(totalCfiPercent)} ainda não tem histórico para comparar. Registre os meses em Faturamento ou integre as vendas.` });
    } else if (totalCfiPercent > 45) {
      tips.push({ tone: 'critico', text: `CFI sufocante: ${formatPercent(totalCfiPercent)}. Mais de 45% de cada venda paga custo da casa e taxas antes do ingrediente e do lucro.` });
    } else if (totalCfiPercent > 35) {
      tips.push({ tone: 'atencao', text: `CFI de atenção: ${formatPercent(totalCfiPercent)}. As contas da casa estão pesando sobre o faturamento atual.` });
    } else {
      tips.push({ tone: 'positivo', text: `CFI saudável: ${formatPercent(totalCfiPercent)}. A casa consome uma parte controlada de cada venda.` });
    }

    if (campeoesMagros.length > 0) {
      tips.push({ tone: 'critico', text: `Sangria silenciosa: ${campeoesMagros.length} campeão(ões) de venda com margem abaixo da meta (${namesOf(campeoesMagros)}). Quanto mais vende, mais o lucro escapa. Monte Oferta Salva Margem com um item turbinado.` });
    }
    if (enigmas.length > 2) {
      tips.push({ tone: 'atencao', text: `Dinheiro escondido: ${enigmas.length} itens lucram bem e vendem pouco (${namesOf(enigmas, 2)}). Foto melhor, topo do cardápio e combo podem acordar esses itens.` });
    }
    if (!hasSalesData) {
      tips.push({ tone: 'atencao', text: 'Sem vendas importadas, popularidade é desconhecida: o Raio-X abaixo fica em espera e nenhuma venda é inventada. Integre a Brendi ou importe as vendas.' });
    }
    return tips;
  }, [cmvParaDiagnostico, cmvFonte, historicalTrendData.length, totalCfiPercent, campeoesMagros, enigmas, hasSalesData]);

  // ---------- Marketplaces: só o que está cadastrado na loja ----------
  const channelCards = useMemo(() => {
    const overrides = (key: 'ifood' | 'food99' | 'keeta') =>
      products.filter(p => p.pricing?.[key] && Object.values(p.pricing[key]!).some(v => v !== undefined)).length;
    const couponInfo = (pick: (s: ProductPricingSnapshot) => number) => {
      const values = structuredProducts.map(p => pick(p.snapshot)).filter(v => v > 0);
      return values.length > 0
        ? `${values.length} produto(s) com cupom cadastrado, maior de ${formatMoney(Math.max(...values))}`
        : 'nenhum cupom por produto cadastrado';
    };
    const feeBaseLabel = (mode?: string) => mode === 'after_customer_discount'
      ? 'taxas sobre o valor depois do desconto ao cliente'
      : mode === 'before_discount'
        ? 'taxas sobre o preço cheio, antes do desconto'
        : 'taxas sobre o valor depois da promoção da loja';

    const ifood = platformConfig.ifood;
    const food99 = platformConfig.food99;
    const keeta = platformConfig.keeta;
    const enabled99 = resolveFood99EnabledCampaigns(food99);
    const campaigns99 = (['off_30', 'off_40', 'off_50'] as const)
      .filter(id => enabled99[id])
      .map(id => FOOD99_CAMPAIGN_CATALOG[id].label);
    const bands99 = (food99.distanceBands || []).filter(b => b.cost !== null && b.cost !== undefined).length;
    const bandsKeeta = (keeta.distanceBands || []).filter(b => b.logisticsCost !== null && b.logisticsCost !== undefined).length;
    const keetaFreightMode = {
      free_store: 'frete grátis pela loja',
      charged_full: 'frete integral ao cliente',
      partial_subsidy: 'subsídio parcial do frete',
      delivery_discount: 'desconto na entrega',
    }[keeta.defaultFreightMode ?? 'free_store'];

    return [
      {
        id: 'ifood' as const,
        name: 'iFood',
        feesPct: ifood.fee + ifood.onlinePayment + ifood.anticipation,
        lines: [
          `Comissão cadastrada: ${formatPercent(ifood.fee)}`,
          `Pagamento online: ${formatPercent(ifood.onlinePayment)} · Antecipação: ${formatPercent(ifood.anticipation)}`,
          `Entrega cadastrada por pedido: ${formatMoney(ifood.delivery)}`,
          `Cupom Inteligente (CI) cadastrado: ${formatMoney(ifood.ciValue)} por pedido`,
          `Cupom da loja: ${couponInfo(s => s.ifood.coupon)}`,
          `${overrides('ifood')} produto(s) com ajuste individual de iFood`,
        ],
        watch: 'Confira se comissão, antecipação e CI batem com o seu contrato e com o repasse. Cupom e campanha que saem do seu bolso precisam estar no preço.',
      },
      {
        id: 'food99' as const,
        name: '99Food',
        feesPct: food99.fee + food99.onlinePayment + food99.anticipation,
        lines: [
          `Comissão com logística própria cadastrada: ${formatPercent(food99.fee)} · com logística da 99Food: ${food99.platformDeliveryFee !== undefined ? formatPercent(food99.platformDeliveryFee) : 'não cadastrada separada'}`,
          `Pagamento online: ${formatPercent(food99.onlinePayment)} · Antecipação: ${formatPercent(food99.anticipation)}`,
          `Entrega cadastrada por pedido: ${formatMoney(food99.delivery)}`,
          `Campanhas marcadas como habilitadas: ${campaigns99.length > 0 ? campaigns99.join('; ') : 'nenhuma'}`,
          `Frete grátis padrão: ${food99.defaultFreeDeliveryActive ? `ativo, custo da loja de ${formatMoney(food99.defaultFreeDeliveryStoreCost ?? 0)} por pedido` : 'inativo'} · frete ao cliente cadastrado: ${formatMoney(food99.defaultCustomerFreight ?? 0)}`,
          `Base das taxas: ${feeBaseLabel(food99.feeBaseMode)} · faixas de distância com custo preenchido: ${bands99}`,
          `Cupom da loja: ${couponInfo(s => s.food99.coupon)}`,
          `${overrides('food99')} produto(s) com ajuste individual de 99Food`,
        ],
        watch: 'Campanha percentual e frete grátis comem margem em silêncio: só deixe habilitado o que você simulou na Precificação e confirmou no contrato.',
      },
      {
        id: 'keeta' as const,
        name: 'Keeta',
        feesPct: keeta.fee + keeta.onlinePayment + keeta.anticipation,
        lines: [
          `Comissão com logística própria cadastrada: ${formatPercent(keeta.fee)} · com logística da Keeta: ${keeta.platformDeliveryFee !== undefined ? formatPercent(keeta.platformDeliveryFee) : 'não cadastrada separada'}`,
          `Pagamento online: ${formatPercent(keeta.onlinePayment)} · Antecipação: ${formatPercent(keeta.anticipation)}`,
          `Entrega cadastrada por pedido: ${formatMoney(keeta.delivery)}`,
          `Modo de frete padrão: ${keetaFreightMode} · frete ao cliente cadastrado: ${formatMoney(keeta.defaultCustomerFreight ?? 0)}`,
          `Desconto de entrega cadastrado: ${formatMoney(keeta.defaultDeliveryDiscount ?? 0)} · parte da loja: ${formatPercent(keeta.defaultDeliveryDiscountStoreSharePct ?? 100)} · reembolso da plataforma ${keeta.defaultDeliveryDiscountConfirmedPlatformReimbursed ? 'confirmado no cadastro' : 'não confirmado no cadastro'}`,
          `Base das taxas: ${feeBaseLabel(keeta.feeBaseMode)} · faixas de distância com custo preenchido: ${bandsKeeta}`,
          `Cupom da loja: ${couponInfo(s => s.keeta.coupon)}`,
          `${overrides('keeta')} produto(s) com ajuste individual de Keeta`,
        ],
        watch: 'Frete subsidiado e desconto de entrega são custo por pedido: em ticket baixo, eles pesam mais que a comissão. Confirme quem paga cada parte no contrato.',
      },
    ];
  }, [platformConfig, products, structuredProducts]);

  const channelZeroFee = channelCards.filter(c => c.feesPct <= 0);
  const campaignOrFreightActive =
    channelCards[1].lines.some(l => l.startsWith('Campanhas') && !l.endsWith('nenhuma'))
    || platformConfig.food99.defaultFreeDeliveryActive
    || (platformConfig.keeta.defaultDeliveryDiscount ?? 0) > 0
    || platformConfig.ifood.ciValue > 0;

  // ---------- Prioridades ordenadas ----------
  const priorities = useMemo<Priority[]>(() => {
    const list: Priority[] = [];
    const push = (p: Priority) => list.push(p);

    if (noPrejuizo.length > 0) {
      push({
        id: 'prejuizo', rank: 0, tone: 'critico',
        title: 'Parar a perda: produto vendido no prejuízo',
        evidence: `${noPrejuizo.length} produto(s) com sobra negativa no preço praticado: ${noPrejuizo.slice(0, 3).map(p => `${p.product.name} (${formatMoney(p.profitVal)} por venda)`).join(', ')}.`,
        why: 'Cada venda desses itens tira dinheiro do caixa em vez de colocar. Volume alto aqui só acelera o buraco.',
        action: 'Reprecifique hoje pela Precificação (preço sugerido já cobre custo, casa e lucro), reduza o custo da ficha ou pause o item até corrigir. Não promova item no prejuízo.',
        where: 'Precificação e Cardápio (ficha técnica)',
        systemHelp: 'A Precificação mostra o preço sugerido por canal e a sobra no preço atual; o Lucro Atual lista quem está no vermelho.',
      });
    }

    if (semCusto.length > 0 || semPreco.length > 0) {
      push({
        id: 'cadastro', rank: 1, tone: 'critico',
        title: 'Completar o cadastro que sustenta todas as contas',
        evidence: `${semCusto.length} produto(s) sem custo calculado${semCusto.length ? ` (${namesOf(semCusto)})` : ''} e ${semPreco.length} com custo, mas sem preço praticado${semPreco.length ? ` (${namesOf(semPreco)})` : ''}, de ${products.length} no cardápio.`,
        why: 'Sem ficha técnica não existe CMV de verdade, e sem preço não existe margem. Todo o resto do relatório fica cego nesses itens.',
        action: 'Monte a ficha com ingredientes e embalagem, confira perda e preço de compra dos insumos, e informe o preço que você pratica hoje.',
        where: 'Insumos e Cardápio',
        systemHelp: 'Cadastrar uma vez alimenta Precificação, Raio-X, Alavanca, Equilíbrio e este relatório ao mesmo tempo.',
      });
    }

    if (!hasSalesData) {
      push({
        id: 'vendas', rank: 1, tone: 'atencao',
        title: 'Trazer a venda real para dentro do sistema',
        evidence: 'Nenhuma venda detalhada importada: popularidade, CMV real do período e ticket médio não podem ser afirmados.',
        why: 'Sem saber o que realmente vende, qualquer decisão de cardápio vira opinião. É a venda real que separa campeão de item parado.',
        action: 'Conecte a Brendi ou importe as vendas do período. Enquanto isso, marque campeões e parados manualmente no Raio-X.',
        where: 'Integrar Vendas e Integrações',
        systemHelp: 'Com a venda dentro, Raio-X, Alavanca, Faturamento, Lucro e Equilíbrio passam a usar número real, sem digitação repetida.',
      });
    }

    if (campeoesMagros.length > 0) {
      push({
        id: 'campeoes-magros', rank: 1, tone: 'critico',
        title: 'Salvar a margem dos campeões de venda',
        evidence: `${campeoesMagros.length} item(ns) vendem acima da mediana (${medianVolume.toLocaleString('pt-BR')} un.) e lucram abaixo da meta de ${formatPercent(targetMarginPct)}: ${namesOf(campeoesMagros)}.`,
        why: 'São os itens que o cliente mais pede. Margem fraca neles derruba o resultado do mês inteiro, mesmo com a loja cheia.',
        action: 'Suba o preço aos poucos conferindo o sugerido, enxugue o custo da ficha sem perder qualidade, ou junte um item turbinado em Oferta Salva Margem.',
        where: 'Raio-X do Cardápio, Precificação e Produto Alavanca',
        systemHelp: 'O Raio-X aponta o campeão magro, a Precificação mostra o preço que recupera a meta e a oferta mostra o lucro antes e depois.',
      });
    } else if (burrosCarga.length > 0) {
      push({
        id: 'burros-carga', rank: 3, tone: 'atencao',
        title: 'Burros de Carga: vendem bem, lucram pouco',
        evidence: `${burrosCarga.length} item(ns) nessa situação: ${namesOf(burrosCarga)}.`,
        why: 'Eles atraem pedido, mas deixam pouca sobra. Não é caso de tirar do cardápio: é caso de melhorar a conta deles.',
        action: 'Teste preço um pouco maior, revise porção e ingrediente caro da ficha e venda junto com bebida, acompanhamento ou sobremesa de margem boa.',
        where: 'Raio-X do Cardápio e Precificação',
        systemHelp: 'Combo e oferta são precificados com a mesma conta do produto, mostrando se a junção realmente salva a margem.',
      });
    }

    if (cmvParaDiagnostico !== null && cmvParaDiagnostico > 35) {
      push({
        id: 'cmv', rank: cmvParaDiagnostico > 38 ? 1 : 3,
        tone: cmvParaDiagnostico > 38 ? 'critico' : 'atencao',
        title: 'Baixar o CMV sem perder qualidade',
        evidence: `CMV de ${formatPercent(cmvParaDiagnostico)} (${cmvFonte})${cmvAlto.length ? `; ${cmvAlto.length} produto(s) acima de 38%: ${cmvAlto.slice(0, 3).map(p => `${p.product.name} (${formatPercent(p.cmvPct ?? 0)})`).join(', ')}` : ''}.`,
        why: 'CMV alto geralmente é preço baixo, porção sem padrão, desperdício, insumo caro ou embalagem esquecida na ficha — não falta de cliente.',
        action: 'Padronize a ficha e a porção, confira a perda cadastrada, renegocie os insumos que mais pesam e reprecifique quem ficou para trás.',
        where: 'Insumos, Cardápio e Entrada de Compras',
        systemHelp: 'A ficha soma ingrediente e embalagem com perda; atualizar o preço de compra do insumo recalcula o cardápio inteiro.',
      });
    }

    if (cfiComp.marginCompositionExcess > 0) {
      push({
        id: 'cfi-excesso', rank: 2, tone: 'critico',
        title: 'Custo fixo acima do saudável: compor na margem ou enxugar a casa',
        evidence: `Custo fixo real de ${formatPercent(cfiComp.fixedCostReal)} do faturamento, ${formatPercent(cfiComp.marginCompositionExcess)} acima do teto saudável de 33%. CFI real total: ${formatPercent(cfiComp.realTotal)} (custo fixo + taxas de ${formatPercent(cfiComp.variableTaxes)}).`,
        why: 'Quando a casa consome demais de cada venda, sobra pouco espaço para ingrediente e lucro — o preço precisa carregar esse excesso ou a despesa precisa cair.',
        action: 'Revise as maiores despesas, confira se despesa pessoal não entrou como Jurídica e use a composição de margem da tela de CFI ao reprecificar.',
        where: 'Despesas e CUSTOS FIXOS (CFI)',
        systemHelp: 'A tela de CFI abre a conta linha a linha, separa o excesso e precifica pelo CFI real, sem esconder número.',
      });
    } else if (totalCfiPercent > 35) {
      push({
        id: 'cfi', rank: 3, tone: 'atencao',
        title: 'CFI pesando: vender mais ou gastar menos',
        evidence: `CFI real de ${formatPercent(totalCfiPercent)} (custo fixo ${formatPercent(fixedCostPct)} + taxas ${formatPercent(cfiComp.variableTaxes)}).`,
        why: 'CFI cai quando o faturamento sobe sem a despesa subir junto, ou quando despesa desnecessária sai. Baixar o número na tela sem mudar a realidade só maquia o preço.',
        action: 'Confira média ou mês escolhido no CFI, as bandeiras de cartão/voucher e as despesas do período antes de mexer em preço.',
        where: 'CUSTOS FIXOS (CFI) e Despesas',
        systemHelp: 'Faturamento e despesas chegam sozinhos das outras abas; você só confere e decide.',
      });
    }

    if (beSummary.status === 'abaixo') {
      push({
        id: 'equilibrio', rank: 2, tone: 'critico',
        title: `Fechar o mês acima do ponto de equilíbrio`,
        evidence: `Meta de ${formatMoney(beSummary.goalValue ?? 0)} em ${periodLabel.toLowerCase()}, faturamento registrado de ${formatMoney(beSummary.currentRevenue ?? 0)} (${formatPercent(beSummary.progressPct)} da meta)${beSummary.missingValue ? `, faltam ${formatMoney(beSummary.missingValue)}` : ''}${beSummary.missingOrders ? `, cerca de ${beSummary.missingOrders.toLocaleString('pt-BR')} pedidos no ticket atual` : ''}.`,
        why: 'Abaixo do equilíbrio, a loja vende, trabalha e mesmo assim fecha o mês no vermelho.',
        action: 'Ataque dos dois lados: margem dos campeões e ticket médio (combo e acompanhamento) para a meta cair, e volume nos dias fracos para o faturamento subir.',
        where: 'Ponto de Equilíbrio',
        systemHelp: 'A aba mostra meta em reais e pedidos, quanto falta e simulador de vender mais, cortar despesa ou subir ticket.',
      });
    } else if (beSummary.status === 'sem-meta' || beSummary.status === 'sem-vendas') {
      push({
        id: 'equilibrio-dados', rank: 2, tone: 'atencao',
        title: 'Dar base para o ponto de equilíbrio',
        evidence: beSummary.missingData.length
          ? `Falta cadastrar: ${beSummary.missingData.join('; ')}.`
          : 'Ainda não há meta calculável para o período.',
        why: 'Sem meta clara, o dono só descobre no fim do mês se empatou. Com a meta, dá para corrigir a rota no meio do caminho.',
        action: 'Cadastre despesas fixas do mês e as vendas do período; depois acompanhe a barra de progresso toda semana.',
        where: 'Despesas, Faturamento e Ponto de Equilíbrio',
        systemHelp: 'Assim que despesa e venda entram, a meta e o faltante aparecem sozinhos aqui e na aba de Equilíbrio.',
      });
    }

    if (abaixoSugerido.length > 0) {
      push({
        id: 'preco-abaixo', rank: 2, tone: 'atencao',
        title: 'Preço praticado abaixo do sugerido',
        evidence: `${abaixoSugerido.length} de ${comPrecoECusto.length} produtos precificados estão abaixo do preço sugerido da loja. Maiores diferenças: ${abaixoSugerido.slice(0, 3).map(p => `${p.product.name} (pratica ${formatMoney(p.pv)}, sugerido ${formatMoney(p.snapshot.storePrice)})`).join(', ')}.`,
        why: 'O sugerido já embute custo, casa, taxas e o lucro desejado. Cobrar abaixo dele é abrir mão de margem em cada venda, sem perceber.',
        action: 'Ajuste primeiro quem vende mais e quem tem maior diferença. Se o mercado não aceita o sugerido, mexa no custo ou na porção — não só no preço.',
        where: 'Precificação',
        systemHelp: 'A conta divide o custo pelo que sobra depois de CFI, taxas e lucro (markup divisor). Somar percentual em cima do custo subestima o preço.',
      });
    }

    if (channelZeroFee.length > 0 || campaignOrFreightActive) {
      push({
        id: 'marketplace', rank: 3, tone: 'atencao',
        title: 'Conferir marketplace pelo contrato, não pela memória',
        evidence: channelZeroFee.length > 0
          ? `Taxas zeradas no cadastro de: ${channelZeroFee.map(c => c.name).join(', ')}. Se você vende nesses canais, o preço sugerido está sem a comissão.`
          : 'Há cupom, campanha ou frete subsidiado ativo no cadastro de algum canal.',
        why: 'Comissão, pagamento online, antecipação, frete e cupom saem de cada pedido. Taxa errada no cadastro vira preço errado no aplicativo.',
        action: 'Compare o cadastro com contrato e repasse de cada canal, confirme quem paga cupom e frete, e só então trave o preço do aplicativo.',
        where: 'Precificação (configuração dos marketplaces)',
        systemHelp: 'Cada canal tem preço próprio calculado com as taxas cadastradas; produto com ajuste individual mantém o ajuste.',
      });
    }

    if (fichaSemEmbalagem.length > 0) {
      push({
        id: 'embalagem', rank: 4, tone: 'atencao',
        title: 'Conferir embalagem dentro da ficha técnica',
        evidence: `${fichaSemEmbalagem.length} produto(s) com ficha, mas sem embalagem identificada no custo: ${namesOf(fichaSemEmbalagem)}.`,
        why: 'Caixa, papel, saco e guardanapo custam em todo pedido de delivery. Fora da ficha, o CMV parece menor e o preço nasce baixo.',
        action: 'Inclua a embalagem de cada item na ficha (ou confirme que ela já está embutida em outro insumo).',
        where: 'Insumos e Cardápio',
        systemHelp: 'A composição do custo separa ingrediente de embalagem na Precificação, para você enxergar os dois.',
      });
    }

    if (abacaxis.length > 0) {
      push({
        id: 'abacaxis', rank: 4, tone: 'atencao',
        title: 'Abacaxis: reformular, encurtar ou tirar',
        evidence: `${abacaxis.length} item(ns) vendem pouco e lucram pouco: ${namesOf(abacaxis)}.`,
        why: 'Item parado ocupa estoque, validade e atenção da cozinha, e ainda deixa pouca sobra quando vende.',
        action: 'Reformule receita e preço, transforme em edição limitada ou retire. Não gaste promoção para empurrar abacaxi.',
        where: 'Raio-X do Cardápio e Cardápio',
        systemHelp: 'O Raio-X separa o grupo e a ficha mostra onde o custo está pesando.',
      });
    }

    if (enigmas.length > 0 || levers.length > 0) {
      push({
        id: 'oportunidade', rank: 5, tone: 'oportunidade',
        title: 'Acordar quem lucra bem e vende pouco',
        evidence: `${enigmas.length} Enigma(s) no Raio-X${enigmas.length ? ` (${namesOf(enigmas)})` : ''} e ${levers.length} Produto(s) Alavanca${levers.length ? ` (${levers.slice(0, 3).map(l => l.name).join(', ')})` : ''}.`,
        why: 'Esses itens já têm a parte difícil pronta: margem. Falta o cliente enxergar. Cada venda a mais neles vale mais que venda a mais em item magro.',
        action: 'Foto e descrição melhores, topo da categoria, sugestão no atendimento e combo com campeão de venda.',
        where: 'Raio-X do Cardápio e Produto Alavanca',
        systemHelp: 'A aba Alavanca simula preço e custo até o lucro alvo e lista as alavancas do seu cardápio.',
      });
    }

    if (estrelas.length > 0) {
      push({
        id: 'estrelas', rank: 6, tone: 'positivo',
        title: 'Proteger as Estrelas, sem desconto desnecessário',
        evidence: `${estrelas.length} Estrela(s): ${namesOf(estrelas)} — alta venda e margem a partir da meta de ${formatPercent(targetMarginPct)}.`,
        why: 'Estrela é o pilar do resultado. Desconto nela só transfere seu lucro para quem já compraria.',
        action: 'Mantenha padrão e disponibilidade, dê destaque no cardápio e teste preço com cuidado, um passo de cada vez.',
        where: 'Raio-X do Cardápio',
        systemHelp: 'Popularidade vem da venda real e a margem, da ficha: a estrela de hoje é conferida a cada importação.',
      });
    }

    if (list.length === 0) {
      push({
        id: 'manter', rank: 6, tone: 'positivo',
        title: 'Manter o ritmo e revisar todo mês',
        evidence: 'Nenhum alerta crítico apareceu com os dados cadastrados.',
        why: 'Preço e custo envelhecem: insumo sobe, taxa muda e o cardápio desanda em silêncio.',
        action: 'Reimporte as vendas, confira CMV, CFI e equilíbrio e reprecifique o que mudou.',
        where: 'Relatório Xande',
        systemHelp: 'Este relatório se atualiza sozinho conforme você cadastra e vende.',
      });
    }

    return list.sort((a, b) => a.rank - b.rank).slice(0, 8);
  }, [noPrejuizo, semCusto, semPreco, products.length, hasSalesData, campeoesMagros, burrosCarga, medianVolume, targetMarginPct, cmvParaDiagnostico, cmvFonte, cmvAlto, cfiComp, totalCfiPercent, fixedCostPct, beSummary, periodLabel, abaixoSugerido, comPrecoECusto.length, channelZeroFee, campaignOrFreightActive, fichaSemEmbalagem, abacaxis, enigmas, levers, estrelas]);

  // Plano de ação: as prioridades viram ordem de trabalho sugerida.
  const actionPlan = useMemo(() => {
    const hoje = priorities.filter(p => p.rank <= 1);
    const semana = priorities.filter(p => p.rank === 2 || p.rank === 3);
    const mes = priorities.filter(p => p.rank >= 4);
    return [
      { title: 'Hoje: parar a perda', items: hoje, empty: 'Nada urgente com os dados atuais. Use o dia para conferir cadastro e vendas.' },
      { title: 'Esta semana: preço, casa e meta', items: semana, empty: 'Sem pendência dessa faixa. Revise preços dos campeões e o progresso do equilíbrio.' },
      { title: 'Próximas semanas: cardápio que vende melhor', items: mes, empty: 'Sem pendência dessa faixa. Mantenha destaque nas Estrelas e revise o Raio-X após importar vendas.' },
    ];
  }, [priorities]);

  const promoNow = (id: string): string => {
    switch (id) {
      case 'dia':
        return estrelas.length > 0
          ? `Na sua loja agora: combine Estrelas (${namesOf(estrelas, 2)}) sem baixar preço.`
          : 'Na sua loja agora: só monte com dois itens de lucro comprovado na ficha.';
      case 'salva_margem':
        return campeoesMagros.length > 0 || burrosCarga.length > 0
          ? `Na sua loja agora: junte ${namesOf(campeoesMagros.length ? campeoesMagros : burrosCarga, 1)} com ${levers[0]?.name || enigmas[0]?.product.name || 'um item turbinado de margem alta'}.`
          : 'Na sua loja agora: guarde para quando um campeão estiver magro.';
      case 'bomba':
        return beSummary.status === 'abaixo'
          ? `Na sua loja agora: pode ajudar a fechar os ${formatMoney(beSummary.missingValue ?? 0)} que faltam para o equilíbrio — confira se o volume subiu depois.`
          : 'Na sua loja agora: use em dia fraco, medindo se os pedidos realmente aumentaram.';
      default:
        return noPrejuizo.length > 0
          ? 'Na sua loja agora: não use enquanto houver item no prejuízo. Primeiro corrija o preço.'
          : 'Na sua loja agora: só com data para acabar e lucro depois conferido na tela.';
    }
  };

  // ---------- Parecer detalhado do Xande (IA) ----------
  const [xandeBriefing, setXandeBriefing] = useState<string>('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [briefingIsLocal, setBriefingIsLocal] = useState(false);

  const buildLocalBriefing = (): string => {
    const lines: string[] = [];
    lines.push(`Diagnóstico de ${storeInfo.name || 'sua loja'} com os dados cadastrados:`);
    lines.push(`- CFI real (custos da casa): ${formatPercent(totalCfiPercent)} — custo fixo ${formatPercent(fixedCostPct)} + taxas ${formatPercent(cfiComp.variableTaxes)}.`);
    lines.push(cmvParaDiagnostico !== null
      ? `- CMV: ${formatPercent(cmvParaDiagnostico)} (${cmvFonte}).`
      : '- CMV: ainda não calculável por falta de preço, ficha ou venda detalhada.');
    lines.push(official.revenue > 0
      ? `- ${periodLabel}: faturamento registrado de ${formatMoney(official.revenue)}${official.breakEvenValue > 0 ? `, meta de equilíbrio de ${formatMoney(official.breakEvenValue)} (${formatPercent(official.progressPercent)} atingido)` : ', sem meta de equilíbrio calculável ainda'}.`
      : `- ${periodLabel}: sem faturamento registrado para comparar com o equilíbrio.`);
    lines.push(hasSalesData
      ? `- Raio-X: ${estrelas.length} Estrela(s), ${burrosCarga.length} Burro(s) de Carga, ${enigmas.length} Enigma(s) e ${abacaxis.length} Abacaxi(s), entre produtos com preço, custo e venda.`
      : '- Raio-X em espera: sem venda importada, popularidade não é afirmada.');
    lines.push('');
    lines.push('Prioridades, nesta ordem:');
    priorities.slice(0, 5).forEach((p, i) => {
      lines.push(`${i + 1}. ${p.title}. ${p.evidence} Faça assim: ${p.action} (aba: ${p.where})`);
    });
    lines.push('');
    lines.push('Marketplace: use somente as taxas cadastradas na Precificação e confirme comissão, frete, cupom e campanha no contrato e no repasse de cada canal. Referência externa não é a sua taxa.');
    return lines.join('\n');
  };

  const fetchXandeCustomReport = async () => {
    setIsGenerating(true);
    try {
      const channelSummary = channelCards.map(c =>
        `- ${c.name}: taxas percentuais cadastradas somam ${formatPercent(c.feesPct)}; ${c.lines.join('; ')}.`,
      ).join('\n');
      const prioritySummary = priorities.map((p, i) =>
        `${i + 1}. [${TONE_STYLES[p.tone].label}] ${p.title} — evidência: ${p.evidence} Ação sugerida: ${p.action} Aba: ${p.where}.`,
      ).join('\n');

      const prompt = `
Você é o Xande, consultor financeiro do Cardápio Blindado, especialista em gestão e precificação de negócios de alimentação.
Escreva a consultoria da loja "${storeInfo.name || 'Minha Loja'}" em linguagem brasileira simples, de dono para dono, explicando qualquer termo técnico na hora.

DADOS REAIS CADASTRADOS (use somente estes números; o que estiver como "não calculável/sem dado" deve ser dito como falta de dado, nunca estimado):
- Período de referência: ${periodLabel}. Faturamento registrado: ${official.revenue > 0 ? formatMoney(official.revenue) : 'sem registro'}; pedidos: ${official.ordersCount > 0 ? official.ordersCount : 'sem dado'}; ticket médio: ${official.ticketMedio > 0 ? formatMoney(official.ticketMedio) : 'sem dado'}.
- CFI real (custos da casa): ${formatPercent(totalCfiPercent)}, sendo custo fixo ${formatPercent(fixedCostPct)} + taxas sobre a venda ${formatPercent(cfiComp.variableTaxes)}. Excesso de custo fixo acima do teto saudável de 33%: ${formatPercent(cfiComp.marginCompositionExcess)}.
- CMV: ${cmvParaDiagnostico !== null ? `${formatPercent(cmvParaDiagnostico)} (${cmvFonte})` : 'não calculável ainda'}.
- Margem média no preço praticado (produtos com preço e custo): ${avgPracticedMarginPct !== null ? formatPercent(avgPracticedMarginPct) : 'sem dado'}. Meta de lucro cadastrada: ${targetIsFallback ? 'não cadastrada (a tela usa 15,00% só como referência provisória)' : formatPercent(cfi.profitMargin)}.
- Ponto de equilíbrio do período: ${official.breakEvenValue > 0 ? `meta de ${formatMoney(official.breakEvenValue)}, progresso de ${formatPercent(official.progressPercent)}${beSummary.missingValue ? `, faltam ${formatMoney(beSummary.missingValue)}` : ''}` : 'sem meta calculável'}.
- Cardápio: ${products.length} produtos, ${combos.length} combos, ${semCusto.length} sem custo calculado, ${semPreco.length} sem preço praticado, ${noPrejuizo.length} no prejuízo no preço atual, ${abaixoSugerido.length} abaixo do preço sugerido da loja.
- Vendas detalhadas importadas: ${hasSalesData ? 'sim' : 'não'}.
- Raio-X (popularidade da venda real x margem, só produtos com preço e custo): Estrelas ${estrelas.length} (${namesOf(estrelas) || 'nenhuma'}); Burros de Carga ${burrosCarga.length} (${namesOf(burrosCarga) || 'nenhum'}); Enigmas ${enigmas.length} (${namesOf(enigmas) || 'nenhum'}); Abacaxis ${abacaxis.length} (${namesOf(abacaxis) || 'nenhum'}).
- Produtos Alavanca identificados: ${levers.length}${levers.length ? ` (${levers.slice(0, 3).map(l => l.name).join(', ')})` : ''}.
- Marketplaces, somente cadastro da loja:
${channelSummary}
- Prioridades já ordenadas pelo sistema:
${prioritySummary}

Estruture a resposta em 5 blocos curtos, com estes títulos:
1) DIAGNÓSTICO EM LINGUAGEM SIMPLES (o que está bom, o que está vazando e por quê, sempre amarrado aos números acima)
2) PRIORIDADES, NESTA ORDEM (respeite a ordem recebida; para cada uma, uma frase de evidência e uma de ação)
3) PLANO DE AÇÃO (hoje, esta semana, próximas semanas)
4) PREÇO DIRETO E MARKETPLACES (diferença entre vender na loja e no aplicativo; cupom, frete e campanha só com custo conferido; mande confirmar taxa no contrato e no repasse)
5) COMO O SISTEMA TE AJUDA (cite a aba certa para cada passo: Despesas, CUSTOS FIXOS (CFI), Insumos, Cardápio, Precificação, Integrar Vendas, Raio-X do Cardápio, Produto Alavanca, Ponto de Equilíbrio)

Regras rígidas:
- Nunca invente número, taxa, produto, venda ou resultado. Se faltar dado, diga o que cadastrar.
- Não trate referência externa de taxa como taxa desta loja.
- Nunca use os termos "DNA do Lucro" ou "Magno", nem cite consultor, curso ou sistema concorrente pelo nome. A metodologia é CFI (Custos Fixos).
- Promoção Chamariz nunca é rotina diária; promoção sem lucro depois conferido deve ser desaconselhada.
- No máximo 650 palavras. Direto, prático e encorajador, sem prometer resultado.
      `;

      const idToken = await auth.currentUser?.getIdToken();
      if (!idToken) throw new Error('Sessão expirada. Faça login novamente para gerar o parecer.');

      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          systemInstruction: 'Você é um bot consultor de relatórios estático',
          fullPrompt: prompt,
        }),
      });
      if (!response.ok) throw new Error('Erro na API do chat. Configure a chave no servidor.');

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let answerText = '';
      setXandeBriefing('');
      setBriefingIsLocal(false);
      if (!reader) throw new Error('No body returned from stream');
      let done = false;
      while (!done) {
        const { value, done: doneReading } = await reader.read();
        done = doneReading;
        if (value) {
          answerText += decoder.decode(value, { stream: !done });
          setXandeBriefing(answerText);
        }
      }
      if (!answerText.trim()) throw new Error('Resposta vazia');
    } catch (e) {
      console.error(e);
      setBriefingIsLocal(true);
      setXandeBriefing(buildLocalBriefing());
    } finally {
      setIsGenerating(false);
    }
  };

  useEffect(() => {
    fetchXandeCustomReport();
    // Recalcula quando os dados que alimentam a consultoria mudam.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products, totalCfiPercent, monthlyRevenue, expenses, salesTransactions, platformConfig, cfi]);

  const handlePrintReport = () => window.print();

  const quadrantCards = [
    {
      id: 'estrelas', title: 'Estrelas do Cardápio', subtitle: 'Alta venda + margem boa',
      items: estrelas, box: 'border-emerald-200 bg-emerald-50/50', badge: 'bg-emerald-100 text-emerald-800',
      meaning: 'Pilares da casa: o cliente pede e sobra dinheiro.',
      action: 'Divulgar e proteger. Destaque no cardápio, padrão impecável e nada de desconto desnecessário.',
      help: 'Estrela vende muito e lucra a partir da meta. É o item para proteger qualidade e disponibilidade.',
    },
    {
      id: 'burros', title: 'Burros de Carga', subtitle: 'Alta venda + margem fraca',
      items: burrosCarga, box: 'border-amber-200 bg-amber-50/50', badge: 'bg-amber-100 text-amber-800',
      meaning: 'Atraem pedido, mas deixam pouca sobra por venda.',
      action: 'Vender em combo, revisar ficha e testar preço um pouco maior. Não tirar do cardápio sem tentar corrigir.',
      help: 'Burro de Carga é popular, mas a margem fica abaixo da meta. O conserto é preço, custo ou combo com item de margem boa.',
    },
    {
      id: 'enigmas', title: 'Enigmas', subtitle: 'Baixa venda + margem boa',
      items: enigmas, box: 'border-blue-200 bg-blue-50/50', badge: 'bg-blue-100 text-blue-800',
      meaning: 'Lucro escondido: margem boa, pouca saída.',
      action: 'Dar destaque: foto, nome, descrição, topo da categoria e combo com campeão.',
      help: 'Enigma lucra bem e vende pouco. Geralmente falta o cliente enxergar, não falta margem.',
    },
    {
      id: 'abacaxis', title: 'Abacaxis', subtitle: 'Baixa venda + margem fraca',
      items: abacaxis, box: 'border-red-200 bg-red-50/50', badge: 'bg-red-100 text-red-800',
      meaning: 'Peso no cardápio: ocupam estoque e cozinha e sobra pouco.',
      action: 'Reformular receita e preço, virar edição limitada ou remover. Não promover.',
      help: 'Abacaxi vende pouco e lucra pouco. Só fica se tiver um papel claro, como item infantil ou opção específica.',
    },
  ];

  const pricingTableRows = [...abaixoSugerido, ...noPrejuizo.filter(p => !abaixoSugerido.includes(p))]
    .slice(0, 5);
  const channelTableRows = (pricingTableRows.length > 0 ? pricingTableRows : comPrecoECusto.slice(0, 5));

  return (
    <div className="space-y-6 pb-20">
      <style>{`
        @media print {
          body, html { background-color: white !important; color: black !important; font-size: 11px !important; margin: 0 !important; padding: 0 !important; }
          aside, nav, header, button, form, .no-print { display: none !important; }
          .printable-report { display: block !important; width: 100% !important; max-width: 100% !important; margin: 0 !important; padding: 1.5cm !important; box-shadow: none !important; border: none !important; background: transparent !important; }
          .consulting-card { break-inside: avoid; }
          .recharts-responsive-container { width: 100% !important; height: 250px !important; }
          .page-break { page-break-before: always; padding-top: 1cm; }
        }
      `}</style>

      {/* Cabeçalho */}
      <div className="no-print flex flex-col justify-between gap-4 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm md:flex-row md:items-center">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="h-6 w-6 text-brand-yellow" />
            <h1 className="text-2xl font-black tracking-tight text-gray-900">RELATÓRIO E CONSULTORIA DO XANDE</h1>
            <ContextualHelp
              title="Relatório Xande"
              text="Consultoria completa da loja com os dados já cadastrados: diagnóstico, prioridades na ordem de fazer, plano de ação, preço direto e nos aplicativos, Raio-X, Alavanca e promoções. Nada aqui muda preço ou cadastro sozinho."
            />
          </div>
          <p className="mt-1 max-w-3xl text-sm leading-relaxed text-gray-500">
            Diagnóstico da loja inteira em linguagem simples: o que está bom, onde o dinheiro vaza,
            o que fazer primeiro e em qual aba resolver. Tudo com os números reais já integrados —
            sem dado, a tela diz o que falta em vez de chutar.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            title="Gerar de novo o parecer detalhado do Xande com os dados mais recentes da loja"
            onClick={fetchXandeCustomReport}
            disabled={isGenerating}
            className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-2 text-xs font-bold text-gray-700 transition hover:bg-gray-100 disabled:opacity-60"
          >
            {isGenerating ? 'Gerando parecer...' : 'Atualizar parecer'}
          </button>
          <button
            type="button"
            title="Imprimir o relatório completo ou salvar em PDF para mostrar a sócio ou contador"
            onClick={handlePrintReport}
            className="flex items-center gap-1.5 rounded-lg bg-brand-red px-4 py-2 text-xs font-black text-white shadow-sm transition hover:bg-red-700"
          >
            <Printer className="h-4 w-4" />
            Salvar PDF / Imprimir
          </button>
        </div>
      </div>

      <div className="printable-report space-y-6">
        {/* Cabeçalho só da impressão */}
        <div className="mb-6 hidden border-b-2 border-gray-900 pb-3 print:block">
          <div className="flex items-end justify-between">
            <div>
              <h1 className="text-xl font-extrabold uppercase tracking-tight text-gray-900">Relatório e Consultoria do Xande</h1>
              <p className="text-xs text-gray-500">Cardápio Blindado — preço certo, lucro blindado</p>
            </div>
            <div className="text-right">
              <p className="text-[10px] font-bold text-gray-700">LOJA: {storeInfo.name || 'ESTABELECIMENTO DE ALIMENTAÇÃO'}</p>
              <p className="text-[9px] text-gray-400">Gerado em {new Date().toLocaleDateString('pt-BR')} · período de referência: {periodLabel}</p>
            </div>
          </div>
        </div>

        {/* 1) Diagnóstico em números */}
        <section title="Os números principais da loja, cada um com a fonte do dado" className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <SectionTitle
            icon={<Scale className="h-5 w-5 text-brand-red" />}
            title="1. Diagnóstico em 30 segundos"
            subtitle={`Período de referência: ${periodLabel}. Passe o mouse em qualquer cartão para entender o número sem economês.`}
            help="CMV é o custo dos ingredientes e da embalagem dentro do preço. CFI é o custo da casa dentro do preço. Margem é o que sobra para você. Equilíbrio é quanto precisa vender no mês para empatar as contas."
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label={<TermExplain term="CMV" />}
              value={cmvParaDiagnostico !== null ? formatPercent(cmvParaDiagnostico) : 'Sem dado'}
              detail={cmvParaDiagnostico !== null
                ? `Fonte: ${cmvFonte}. Referência de atenção: acima de 35% aperta, acima de 38% é perigo.`
                : 'Cadastre ficha técnica e preço, ou importe vendas, para o CMV aparecer.'}
              help="CMV: de cada R$ 100 vendidos, quanto vai para ingredientes e embalagem. Menor é melhor, sem perder qualidade nem porção combinada com o cliente."
              tone={cmvParaDiagnostico === null ? 'atencao' : cmvParaDiagnostico > 38 ? 'critico' : cmvParaDiagnostico > 35 ? 'atencao' : 'positivo'}
            />
            <KpiCard
              label={<TermExplain term="CFI" />}
              value={formatPercent(totalCfiPercent)}
              detail={`Custo fixo ${formatPercent(fixedCostPct)} + taxas ${formatPercent(cfiComp.variableTaxes)}${cfiComp.marginCompositionExcess > 0 ? ` · excesso de ${formatPercent(cfiComp.marginCompositionExcess)} acima do teto saudável` : ''}.`}
              help="CFI junta despesas fixas diluídas no faturamento e taxas sobre a venda (cartão, voucher, imposto e outras cadastradas). É a parte de cada venda que paga a casa antes do lucro."
              tone={totalCfiPercent > 45 ? 'critico' : totalCfiPercent > 35 ? 'atencao' : 'positivo'}
            />
            <KpiCard
              label="Margem média no preço atual"
              value={avgPracticedMarginPct !== null ? formatPercent(avgPracticedMarginPct) : 'Sem dado'}
              detail={avgPracticedMarginPct !== null
                ? `Média simples de ${comPrecoECusto.length} produto(s) com preço e custo. Meta cadastrada: ${targetIsFallback ? 'não cadastrada (referência provisória de 15,00%)' : formatPercent(cfi.profitMargin)}.`
                : 'Sem produto com preço e custo, não há margem para mostrar.'}
              help="Margem é o que sobra do preço depois do custo do produto e dos custos da casa. Média simples do cardápio: produto que vende mais pesa mais no mês, por isso o Raio-X olha item a item."
              tone={avgPracticedMarginPct === null ? 'atencao' : avgPracticedMarginPct < 0 ? 'critico' : avgPracticedMarginPct < targetMarginPct ? 'atencao' : 'positivo'}
            />
            <KpiCard
              label="Ponto de equilíbrio"
              value={beSummary.goalValue !== null ? formatMoney(beSummary.goalValue) : 'Sem meta'}
              detail={beSummary.status === 'batida'
                ? `Meta batida: faturamento de ${formatMoney(beSummary.currentRevenue ?? 0)} (${formatPercent(beSummary.progressPct)}). Daqui para frente, a margem de contribuição vira resultado.`
                : beSummary.status === 'abaixo'
                  ? `Faturado ${formatMoney(beSummary.currentRevenue ?? 0)} (${formatPercent(beSummary.progressPct)} da meta)${beSummary.missingValue ? ` · faltam ${formatMoney(beSummary.missingValue)}` : ''}${beSummary.ordersPerMonth ? ` · meta de cerca de ${beSummary.ordersPerMonth.toLocaleString('pt-BR')} pedidos no mês` : ''}.`
                  : `Falta base para calcular: ${beSummary.missingData.join('; ') || 'despesas e vendas do mês'}.`}
              help="Ponto de equilíbrio é o faturamento mínimo do mês para empatar: nem lucro, nem prejuízo. Abaixo dele, a loja trabalha e fecha no vermelho."
              tone={beSummary.status === 'batida' ? 'positivo' : beSummary.status === 'abaixo' ? 'critico' : 'atencao'}
            />
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div title="Resumo do mês de referência com os dados integrados" className="consulting-card rounded-xl border border-slate-200 bg-slate-50 p-4">
              <h3 className="text-xs font-black uppercase tracking-widest text-gray-500">Mês de referência</h3>
              <ul className="mt-2 space-y-1 text-xs leading-relaxed text-gray-700">
                <li>Faturamento registrado: <strong>{official.revenue > 0 ? formatMoney(official.revenue) : 'sem registro'}</strong></li>
                <li>Pedidos: <strong>{official.ordersCount > 0 ? official.ordersCount.toLocaleString('pt-BR') : 'sem dado'}</strong> · Ticket médio: <strong>{official.ticketMedio > 0 ? formatMoney(official.ticketMedio) : 'sem dado'}</strong></li>
                <li>Despesas fixas do mês: <strong>{formatMoney(official.fixedCosts)}</strong></li>
                <li>Margem de contribuição: <strong>{official.revenue > 0 && official.realCmv > 0 ? `${formatPercent(official.contributionMarginPercent)} (${formatMoney(official.contributionMarginValue)})` : 'só aparece com venda detalhada e custo apurado'}</strong></li>
              </ul>
            </div>
            <div title="Quanto do cardápio já tem cadastro suficiente para a conta fechar" className="consulting-card rounded-xl border border-slate-200 bg-slate-50 p-4">
              <h3 className="text-xs font-black uppercase tracking-widest text-gray-500">Base de cadastro</h3>
              <ul className="mt-2 space-y-1 text-xs leading-relaxed text-gray-700">
                <li><strong>{products.length}</strong> produtos e <strong>{combos.length}</strong> combos no cardápio</li>
                <li><strong>{comPrecoECusto.length}</strong> com preço e custo · <strong>{semCusto.length}</strong> sem custo · <strong>{semPreco.length}</strong> sem preço</li>
                <li><strong>{noPrejuizo.length}</strong> no prejuízo · <strong>{abaixoSugerido.length}</strong> abaixo do preço sugerido</li>
                <li>Vendas detalhadas: <strong>{hasSalesData ? 'importadas' : 'ainda não importadas'}</strong></li>
              </ul>
            </div>
            <div title="Como ler este relatório sem se perder" className="consulting-card rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
              <h3 className="text-xs font-black uppercase tracking-widest text-emerald-800">Como ler</h3>
              <p className="mt-2 text-xs leading-relaxed text-gray-700">
                Primeiro pare a perda, depois arrume preço e custo, só então busque vender mais.
                As prioridades abaixo já vêm nessa ordem, cada uma com a evidência, a ação e a aba onde resolver.
              </p>
            </div>
          </div>
        </section>

        {/* Semáforo */}
        <section title="Alertas e pontos fortes, do mais grave para o mais leve" className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <SectionTitle
            icon={<ShieldCheck className="h-5 w-5 text-brand-red" />}
            title="Semáforo da loja"
            subtitle="O que acendeu vermelho, amarelo ou verde com os dados de hoje."
            help="Vermelho pede ação antes de qualquer promoção. Amarelo pede conferência nesta semana. Verde é para proteger e repetir."
          />
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {storeCheckup.map((tip, idx) => (
              <div key={idx} title={tip.text} className={`consulting-card flex items-start gap-2.5 rounded-xl border p-3 ${TONE_STYLES[tip.tone].box}`}>
                {tip.tone === 'critico'
                  ? <AlertTriangle className="h-5 w-5 shrink-0 text-red-600" />
                  : tip.tone === 'positivo'
                    ? <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                    : <HelpCircle className="h-5 w-5 shrink-0 text-amber-500" />}
                <p className="text-xs font-semibold leading-relaxed text-gray-800">{tip.text}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 2) Prioridades */}
        <section title="Prioridades ordenadas: faça de cima para baixo" className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <SectionTitle
            icon={<ListChecks className="h-5 w-5 text-brand-red" />}
            title="2. Prioridades, nesta ordem"
            subtitle="Ordem pensada para dono de alimentação: parar perda, completar cadastro, salvar campeão, baixar custo, bater a meta e só depois acelerar venda."
            help="Cada prioridade traz a evidência (o número real), por que importa, o que fazer, em qual aba e como o sistema ajuda. Comece pela primeira e desça a lista."
          />
          <ol className="space-y-3">
            {priorities.map((p, idx) => (
              <li key={p.id} title={`${p.title} — aba: ${p.where}`} className={`consulting-card rounded-2xl border p-4 ${TONE_STYLES[p.tone].box}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gray-900 text-xs font-black text-white">{idx + 1}</span>
                  <h3 className="text-sm font-extrabold text-gray-900">{p.title}</h3>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase tracking-widest ${TONE_STYLES[p.tone].badge}`}>{TONE_STYLES[p.tone].label}</span>
                  <span className="text-[11px] font-bold text-gray-500">Onde resolver: {p.where}</span>
                </div>
                <div className="mt-3 grid grid-cols-1 gap-3 text-xs leading-relaxed text-gray-700 md:grid-cols-2">
                  <p><strong className="text-gray-900">Evidência:</strong> {p.evidence}</p>
                  <p><strong className="text-gray-900">Por que importa:</strong> {p.why}</p>
                  <p><strong className="text-gray-900">Faça assim:</strong> {p.action}</p>
                  <p><strong className="text-gray-900">Como o sistema ajuda:</strong> {p.systemHelp}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* 3) Plano de ação */}
        <section title="Plano de ação sugerido a partir das prioridades" className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <SectionTitle
            icon={<Target className="h-5 w-5 text-brand-red" />}
            title="3. Plano de ação"
            subtitle="Sugestão de ordem de trabalho. Não é promessa de resultado: é a sequência que evita gastar com promoção antes de corrigir preço e custo."
            help="Hoje: parar perda e completar dado. Esta semana: preço, casa e meta do mês. Próximas semanas: cardápio, destaque e revisão com venda nova importada."
          />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {actionPlan.map(block => (
              <div key={block.title} title={block.title} className="consulting-card rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <h3 className="text-sm font-extrabold text-gray-900">{block.title}</h3>
                {block.items.length === 0 ? (
                  <p className="mt-2 text-xs leading-relaxed text-gray-600">{block.empty}</p>
                ) : (
                  <ul className="mt-2 space-y-2 text-xs leading-relaxed text-gray-700">
                    {block.items.map(p => (
                      <li key={p.id} title={p.evidence}>
                        <strong className="text-gray-900">{p.title}.</strong> {p.action}
                        <span className="block font-bold text-gray-500">Aba: {p.where}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
          <p className="mt-4 flex items-start gap-2 rounded-xl border border-blue-200 bg-blue-50/60 p-3 text-xs leading-relaxed text-gray-700" title="Revisão contínua da consultoria">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
            <span>
              <strong>Revisão que mantém o lucro:</strong> toda semana, importe as vendas e confira equilíbrio e campeões.
              Todo mês, revise preço de insumo que subiu, despesa nova e taxa de aplicativo. Preço bom hoje vira preço fraco
              quando o custo muda e ninguém recalcula.
            </span>
          </p>
        </section>

        {/* 4) Precificação direta */}
        <section title="Preço na loja: custo, casa, taxas e lucro dentro do mesmo preço" className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <SectionTitle
            icon={<DollarSign className="h-5 w-5 text-brand-red" />}
            title="4. Precificação direta: o preço que paga tudo"
            subtitle="Preço certo não é custo mais um percentual qualquer. Ele precisa cobrir ingrediente e embalagem, custos da casa, impostos e taxas, e ainda deixar o lucro que você quer."
            help="A conta do sistema divide o custo pelo que sobra depois de CFI, taxas e lucro desejado. É o markup divisor: somar percentual em cima do custo parece margem, mas não é, e costuma deixar o preço baixo demais."
          />
          <div className="grid grid-cols-1 gap-3 text-xs leading-relaxed text-gray-700 md:grid-cols-5">
            {[
              ['1. Custo do produto', 'Ingredientes + embalagem, com perda, pela ficha técnica.'],
              ['2. Custos da casa', `CFI real de ${formatPercent(totalCfiPercent)} em cada venda.`],
              ['3. Impostos e taxas', `Taxas sobre a venda de ${formatPercent(cfiComp.variableTaxes)} já estão no CFI. Imposto confirme com seu contador.`],
              ['4. Lucro desejado', targetIsFallback ? 'Meta ainda não cadastrada: cadastre em CUSTOS FIXOS (CFI).' : `Meta cadastrada de ${formatPercent(cfi.profitMargin)}.`],
              ['5. Preço sugerido', 'Custo dividido pelo que sobra. É esse preço que a Precificação mostra por canal.'],
            ].map(([title, text]) => (
              <div key={title} title={text} className="consulting-card rounded-xl border border-slate-200 bg-slate-50 p-3">
                <h3 className="text-xs font-extrabold text-gray-900">{title}</h3>
                <p className="mt-1">{text}</p>
              </div>
            ))}
          </div>

          {pricingTableRows.length === 0 ? (
            <p className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 text-xs leading-relaxed text-gray-700" title="Nenhum produto abaixo do sugerido ou no prejuízo">
              {comPrecoECusto.length > 0
                ? 'Nenhum produto com preço e custo está abaixo do sugerido ou no prejuízo. Continue conferindo quando insumo ou taxa mudar.'
                : 'Ainda não há produto com preço e custo para comparar com o sugerido. Complete ficha e preço no Cardápio.'}
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto" title="Produtos que pedem ajuste de preço primeiro">
              <table className="w-full min-w-[760px] text-left text-xs">
                <thead>
                  <tr className="border-b border-gray-200 text-[10px] uppercase tracking-widest text-gray-500">
                    <th className="py-2 pr-3" title="Produto cadastrado no Cardápio">Produto</th>
                    <th className="py-2 pr-3" title="Ingredientes e embalagem da ficha técnica">Custo (CMV)</th>
                    <th className="py-2 pr-3" title="Preço que você pratica hoje na loja">Preço atual</th>
                    <th className="py-2 pr-3" title="Preço sugerido pelo sistema para cobrir custo, casa, taxas e lucro">Sugerido na loja</th>
                    <th className="py-2 pr-3" title="Quanto sobra por venda no preço atual, depois de custo e custos da casa">Sobra por venda</th>
                    <th className="py-2" title="Margem no preço atual comparada à meta">Margem atual</th>
                  </tr>
                </thead>
                <tbody>
                  {pricingTableRows.map(p => (
                    <tr key={p.product.id} title={`${p.product.name}: confira na Precificação antes de mudar o preço`} className="border-b border-gray-100">
                      <td className="max-w-[220px] truncate py-2 pr-3 font-bold text-gray-900" title={p.product.name}>{p.product.name}</td>
                      <td className="py-2 pr-3">{formatMoney(p.cmv)} ({formatPercent(p.cmvPct ?? 0)})</td>
                      <td className="py-2 pr-3">{formatMoney(p.pv)}</td>
                      <td className="py-2 pr-3 font-bold text-blue-700">{p.snapshot.storePrice > 0 ? formatMoney(p.snapshot.storePrice) : 'Sem sugerido'}</td>
                      <td className={`py-2 pr-3 font-bold ${p.profitVal < 0 ? 'text-red-700' : 'text-emerald-700'}`}>{formatMoney(p.profitVal)}</td>
                      <td className="py-2">{formatPercent(p.snapshot.practicedProfitPct)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-2 text-[11px] leading-relaxed text-gray-500">
                Sobra por venda usa a mesma conta de Lucro Atual: preço − custo − parte do CFI − entrega cadastrada no produto.
                Ajuste na Precificação, onde dá para simular por canal antes de valer.
              </p>
            </div>
          )}
        </section>

        {/* 5) Marketplaces */}
        <section title="iFood, 99Food e Keeta com as taxas cadastradas da sua loja" className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <SectionTitle
            icon={<Store className="h-5 w-5 text-brand-red" />}
            title="5. Marketplaces: iFood, 99Food e Keeta"
            subtitle="Aqui só entra o que está cadastrado para a sua loja na Precificação. Mesmo preço da loja no aplicativo significa lucro menor no aplicativo, porque comissão, pagamento, antecipação, frete e cupom saem do pedido."
            help="Cada canal tem preço sugerido próprio. Confira comissão, pagamento online, antecipação, entrega, cupom e campanha no contrato e no repasse: cadastro desatualizado vira preço errado."
          />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {channelCards.map(channel => (
              <article key={channel.id} title={`${channel.name}: cadastro atual da loja, confirme no contrato`} className="consulting-card rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-extrabold text-gray-900">{channel.name}</h3>
                  <span
                    title="Soma de comissão com logística própria, pagamento online e antecipação cadastrados. Com logística da plataforma, a comissão pode ser outra (veja nas linhas do cartão). Frete e cupom em reais entram por pedido, além desse percentual."
                    className={`rounded-full px-2 py-0.5 text-[11px] font-black ${channel.feesPct > 0 ? 'bg-blue-100 text-blue-800' : 'bg-red-100 text-red-800'}`}
                  >
                    Taxas: {formatPercent(channel.feesPct)}
                  </span>
                </div>
                <ul className="mt-3 space-y-1.5 text-xs leading-relaxed text-gray-700">
                  {channel.lines.map(line => <li key={line} title={line}>{line}</li>)}
                </ul>
                <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-gray-700" title={channel.watch}>
                  <strong className="text-gray-900">Olho vivo:</strong> {channel.watch}
                </p>
              </article>
            ))}
          </div>

          <div className="mt-4 rounded-2xl border border-amber-300 bg-amber-50 p-4" title="Referência externa não substitui o seu contrato">
            <h3 className="flex items-center gap-2 text-sm font-extrabold text-gray-900">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              Confirme a taxa no seu contrato — referência externa não é a sua taxa
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-gray-700">
              Como referência pública, o iFood divulga comissão de 12,00% no Plano Básico e 23,00% no Plano Entrega,
              mais 3,20% de pagamento online, e mensalidade de R$ 110,00 ou R$ 150,00 quando o faturamento do mês
              passa de R$ 1.800,00. Esses valores variam por plano, categoria, região, volume e contrato.
              <strong> Não use esses números como se fossem os da sua loja:</strong> confira os seus no contrato e no
              Portal do Parceiro e deixe o cadastro da Precificação igual ao contrato. Para 99Food e Keeta, este
              relatório usa somente o cadastro da loja, sem cravar número de fora.
            </p>
            <a
              href="https://blog-parceiros.ifood.com.br/taxas-ifood"
              target="_blank"
              rel="noreferrer"
              title="Abrir a página oficial do iFood sobre taxas para conferir a referência pública"
              className="no-print mt-2 inline-block text-xs font-black text-blue-700 underline"
            >
              Conferir a referência oficial do iFood
            </a>
          </div>

          {channelTableRows.length > 0 && (
            <div className="mt-4 overflow-x-auto" title="Preço sugerido por canal para os produtos prioritários">
              <h3 className="mb-2 text-sm font-extrabold text-gray-900">Preço sugerido por canal (produtos prioritários)</h3>
              <table className="w-full min-w-[820px] text-left text-xs">
                <thead>
                  <tr className="border-b border-gray-200 text-[10px] uppercase tracking-widest text-gray-500">
                    <th className="py-2 pr-3" title="Produto cadastrado">Produto</th>
                    <th className="py-2 pr-3" title="Preço praticado hoje na loja">Atual na loja</th>
                    <th className="py-2 pr-3" title="Sugerido para venda direta, sem comissão de aplicativo">Sugerido loja</th>
                    <th className="py-2 pr-3" title="Sugerido no iFood com as taxas, entrega e cupom cadastrados">Sugerido iFood</th>
                    <th className="py-2 pr-3" title="Sugerido na 99Food com as taxas, entrega e cupom cadastrados">Sugerido 99Food</th>
                    <th className="py-2" title="Sugerido na Keeta com as taxas, entrega e cupom cadastrados">Sugerido Keeta</th>
                  </tr>
                </thead>
                <tbody>
                  {channelTableRows.map(p => (
                    <tr key={p.product.id} title={`${p.product.name}: simule campanhas e frete na Precificação antes de publicar`} className="border-b border-gray-100">
                      <td className="max-w-[220px] truncate py-2 pr-3 font-bold text-gray-900" title={p.product.name}>{p.product.name}</td>
                      <td className="py-2 pr-3">{formatMoney(p.pv)}</td>
                      <td className="py-2 pr-3 font-bold">{formatMoney(p.snapshot.storePrice)}</td>
                      <td className="py-2 pr-3">{formatMoney(p.snapshot.ifood.price)}{p.snapshot.ifood.ciValue > 0 ? ` · com CI ${formatMoney(p.snapshot.ifood.ciPrice)}` : ''}</td>
                      <td className="py-2 pr-3">{formatMoney(p.snapshot.food99.price)}</td>
                      <td className="py-2">{formatMoney(p.snapshot.keeta.price)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-2 text-[11px] leading-relaxed text-gray-500">
                Sugerido de aplicativo parte do sugerido da loja e embute taxas percentuais, entrega e cupom cadastrados,
                pela mesma conta da Precificação. Campanha percentual, frete grátis e subsídio mudam a conta:
                simule no consultor de cada canal antes de aceitar.
              </p>
            </div>
          )}
        </section>

        {/* Histórico */}
        <section title="Evolução de CMV e CFI mês a mês" className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <SectionTitle
            icon={<TrendingUp className="h-5 w-5 text-brand-red" />}
            title="Evolução histórica: CMV x CFI"
            subtitle="Duas linhas que precisam andar sob controle. Mês sem venda detalhada usa a média do cardápio precificado no CMV; mês sem base fica sem ponto, sem chute."
            help="CMV subindo pede ficha, porção, compra e preço. CFI subindo pede faturamento maior, despesa menor ou composição na margem. O espaço que sobra depois dos dois é onde mora o lucro."
          />
          <div className="mb-3 flex gap-4 text-[11px] font-bold">
            <span className="flex items-center gap-1.5 text-blue-700" title="Custos da casa em percentual do faturamento"><span className="h-3 w-3 rounded-full bg-blue-500" /> CFI (casa)</span>
            <span className="flex items-center gap-1.5 text-red-700" title="Custo dos ingredientes e da embalagem em percentual"><span className="h-3 w-3 rounded-full bg-red-600" /> CMV (ingredientes)</span>
            {latestHistory && (
              <span className="text-gray-500" title="Último mês com faturamento cadastrado">
                Último mês: {monthLabel(latestHistory.month)} · faturamento {formatMoney(latestHistory.Revenue)}
              </span>
            )}
          </div>
          <div className="h-72" style={{ minHeight: '260px', width: '100%' }}>
            {historicalTrendData.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-gray-200 bg-slate-50 p-6 text-center" title="Cadastre faturamento mensal para ver a evolução">
                <p className="text-sm font-bold text-gray-700">Nenhum faturamento mensal registrado ainda</p>
                <p className="mt-1 max-w-md text-xs leading-relaxed text-gray-500">
                  Cadastre os meses em Faturamento ou integre as vendas para enxergar se CMV e CFI estão melhorando ou piorando.
                </p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={historicalTrendData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.15} vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 10, fontWeight: 'bold' }} stroke="#9CA3AF" axisLine={false} />
                  <YAxis unit="%" tick={{ fontSize: 10, fontWeight: 'bold' }} stroke="#9CA3AF" axisLine={false} />
                  <Tooltip formatter={(value: any) => [value === null || value === undefined ? 'sem dado' : formatPercent(Number(value))]} labelStyle={{ fontWeight: 'bold', color: '#111827' }} />
                  <Line type="monotone" dataKey="CfiPercent" name="CFI da Empresa" stroke="#3b82f6" strokeWidth={3} activeDot={{ r: 8 }} dot={{ strokeWidth: 2, r: 4 }} connectNulls={false} />
                  <Line type="monotone" dataKey="CmvPercent" name="CMV de ingredientes" stroke="#dc2626" strokeWidth={3} activeDot={{ r: 8 }} dot={{ strokeWidth: 2, r: 4 }} connectNulls={false} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        <div className="page-break" />

        {/* 6) Raio-X */}
        <section title="Raio-X do Cardápio: popularidade da venda real cruzada com margem" className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <SectionTitle
            icon={<BookOpen className="h-5 w-5 text-brand-red" />}
            title="6. Raio-X do Cardápio"
            subtitle={hasSalesData
              ? `Popularidade vem da venda real importada (mediana de ${medianVolume.toLocaleString('pt-BR')} un.); margem boa é a partir da meta de ${formatPercent(targetMarginPct)}${targetIsFallback ? ' (referência provisória, meta não cadastrada)' : ''}. Só entram produtos com preço e custo.`
              : 'Sem venda importada, popularidade é desconhecida e nenhum produto é classificado. Integre as vendas ou marque campeões e parados no Raio-X.'}
            help="Engenharia de cardápio cruza quanto vende com quanto sobra por venda. Estrela protege, Burro de Carga corrige margem, Enigma ganha destaque e Abacaxi reformula ou sai."
          />
          {!hasSalesData ? (
            <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-gray-700" title="Popularidade desconhecida sem venda importada">
              <strong>Raio-X em espera.</strong> O sistema não inventa venda: conecte a Brendi em Integrações,
              importe em Integrar Vendas ou marque manualmente campeões e parados na aba Raio-X do Cardápio.
              {semCusto.length + semPreco.length > 0
                ? ` Além disso, ${semCusto.length + semPreco.length} produto(s) ainda precisam de custo ou preço para entrar na leitura.`
                : ''}
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
              {quadrantCards.map(card => (
                <article key={card.id} title={card.help} className={`consulting-card flex flex-col justify-between rounded-2xl border p-4 ${card.box}`}>
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase tracking-widest ${card.badge}`}>{card.title}</span>
                      <span className="text-xs font-black text-gray-700">{card.items.length} itens</span>
                    </div>
                    <h3 className="mt-2 text-sm font-extrabold text-gray-900">{card.subtitle}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-gray-600">{card.meaning}</p>
                    {card.items.length > 0 ? (
                      <ul className="mt-3 space-y-1.5 border-t border-dashed border-gray-300 pt-2 text-[11px] text-gray-700">
                        {card.items.slice(0, 6).map(item => (
                          <li key={item.product.id} title={`${item.product.name}: vendeu ${item.qtySold.toLocaleString('pt-BR')} un., preço ${formatMoney(item.pv)}, sobra ${formatMoney(item.profitVal)} por venda (${formatPercent(item.profitPct * 100)})`} className="flex justify-between gap-2 font-semibold">
                            <span className="truncate" title={item.product.name}>{item.product.name}</span>
                            <span className="shrink-0">{item.qtySold.toLocaleString('pt-BR')} un. · {formatPercent(item.profitPct * 100)}</span>
                          </li>
                        ))}
                        {card.items.length > 6 && <li className="text-gray-500">e mais {card.items.length - 6} item(ns) na aba Raio-X</li>}
                      </ul>
                    ) : (
                      <p className="mt-3 border-t border-dashed border-gray-300 pt-2 text-[11px] text-gray-500">Nenhum produto neste grupo com os dados atuais.</p>
                    )}
                  </div>
                  <p className="mt-3 rounded-lg bg-white/70 p-2 text-[11px] font-bold leading-relaxed text-gray-800" title={card.action}>
                    Ação: {card.action}
                  </p>
                </article>
              ))}
            </div>
          )}
          {(semCusto.length > 0 || semPreco.length > 0) && (
            <p className="mt-3 text-[11px] leading-relaxed text-gray-500" title="Produtos fora do Raio-X por cadastro incompleto">
              Fora da leitura por cadastro incompleto: {semCusto.length} sem custo e {semPreco.length} sem preço.
              Complete no Cardápio para eles entrarem no próximo Raio-X.
            </p>
          )}
        </section>

        {/* 7) Alavanca e promoções */}
        <section title="Produto Alavanca e promoções com lucro conferido antes de publicar" className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <SectionTitle
            icon={<Rocket className="h-5 w-5 text-brand-red" />}
            title="7. Produto Alavanca e promoções"
            subtitle="Alavanca é item de custo enxuto, margem alta e valor percebido pelo cliente. Promoção boa é a que mostra o lucro antes e depois — desconto sem conta é só margem indo embora."
            help="Use alavanca para salvar campeão magro e subir ticket. Oferta do Dia mantém lucro, Salva Margem recupera campeão, Bomba troca um pouco de margem por volume e Chamariz é divulgação por pouco tempo, nunca rotina."
          />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <article title="Alavancas identificadas no seu cardápio" className="consulting-card rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
              <h3 className="flex items-center gap-2 text-sm font-extrabold text-gray-900">
                <Rocket className="h-4 w-4 text-amber-600" /> Alavancas da sua loja ({levers.length})
              </h3>
              {levers.length === 0 ? (
                <p className="mt-2 text-xs leading-relaxed text-gray-700">
                  Nenhuma alavanca identificada ainda{cfi.profitMargin > 0 ? ` com lucro alvo de ${formatPercent(cfi.profitMargin)}` : ' (lucro alvo não cadastrado no CFI)'}.
                  Procure item barato de fazer e valorizado pelo cliente — bebida, acompanhamento, sobremesa ou ingrediente
                  percebido como premium — e simule na aba Produto Alavanca.
                </p>
              ) : (
                <ul className="mt-2 space-y-2 text-xs leading-relaxed text-gray-700">
                  {levers.slice(0, 5).map(lever => (
                    <li key={lever.id} title={`${lever.name}: simule preço e custo na aba Produto Alavanca`} className="rounded-xl bg-white/80 p-2">
                      <strong className="text-gray-900">{lever.name}</strong>
                      <span className="block">
                        Preço {lever.price > 0 ? formatMoney(lever.price) : 'sem preço'} · custo {lever.cmv > 0 ? formatMoney(lever.cmv) : 'sem custo'}
                        {lever.profitPercent !== null ? ` · lucro ${formatPercent(lever.profitPercent)}` : ' · lucro a calcular'}
                        {lever.qtySold !== null ? ` · vendeu ${lever.qtySold.toLocaleString('pt-BR')} un.` : lever.lowOutput ? ' · marcado como parado' : ' · saída sem dado'}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-3 text-[11px] font-bold leading-relaxed text-gray-600">
                Como o sistema ajuda: a aba Produto Alavanca simula preço e custo até o lucro alvo, sem alterar o cardápio.
              </p>
            </article>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-2">
              {PROMOTION_TYPES.map(promo => (
                <article key={promo.id} title={promo.tooltip} className="consulting-card rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <h3 className="flex items-center gap-2 text-sm font-extrabold text-gray-900">
                    <Tag className="h-4 w-4 text-brand-red" /> {promo.name}
                  </h3>
                  <p className="mt-1 text-[11px] font-black uppercase tracking-widest text-blue-700">{promo.profitEffectLabel}</p>
                  <p className="mt-2 text-xs leading-relaxed text-gray-700">{promo.plain}</p>
                  <p className="mt-2 text-xs leading-relaxed text-gray-700"><strong className="text-gray-900">Quando usar:</strong> {promo.whenToUse}</p>
                  <p className="mt-1 text-xs leading-relaxed text-gray-700"><strong className="text-gray-900">Cuidado:</strong> {promo.caution}</p>
                  <p className="mt-2 rounded-lg bg-white p-2 text-xs font-semibold leading-relaxed text-gray-800" title="Recomendação com os dados atuais da loja">
                    {promoNow(promo.id)}
                  </p>
                </article>
              ))}
            </div>
          </div>
          <p className="mt-4 rounded-xl border border-blue-200 bg-blue-50/60 p-3 text-xs leading-relaxed text-gray-700" title="Monte a oferta no Raio-X e confira o lucro antes e depois">
            <strong>Como montar sem errar:</strong> no Raio-X do Cardápio, clique no produto, escolha o tipo de oferta e
            confira lucro antes e depois, em reais e percentual. Use também o simulador de desconto para saber o desconto
            máximo sem perder dinheiro. Cupom de aplicativo entra na mesma conta: quem paga o cupom precisa estar no preço.
          </p>
        </section>

        {/* Parecer do Xande */}
        <section title="Parecer detalhado do Xande com os números deste relatório" className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <SectionTitle
            icon={<Sparkles className="h-5 w-5 text-brand-yellow" />}
            title="Parecer do Xande"
            subtitle={briefingIsLocal
              ? 'A geração detalhada não respondeu agora, então este parecer foi montado localmente, só com os dados cadastrados e as prioridades acima.'
              : 'Leitura detalhada gerada a partir dos mesmos números reais deste relatório. Confira qualquer decisão de preço na aba correspondente antes de aplicar.'}
            help="O parecer interpreta diagnóstico, prioridades, plano, canais e abas do sistema. Ele não inventa número: sem dado, ele manda cadastrar."
          />
          {isGenerating && !xandeBriefing ? (
            <div className="space-y-2 py-4 animate-pulse" title="Gerando o parecer detalhado">
              <div className="h-3.5 w-11/12 rounded bg-gray-200" />
              <div className="h-3.5 w-full rounded bg-gray-200" />
              <div className="h-3.5 w-4/5 rounded bg-gray-200" />
            </div>
          ) : (
            <div className="whitespace-pre-line text-sm leading-relaxed text-gray-800">
              {xandeBriefing || buildLocalBriefing()}
            </div>
          )}
          <p className="no-print mt-4 border-t border-gray-200 pt-3 text-[11px] leading-relaxed text-gray-500">
            Relatório gerado cruzando despesas, faturamento, fichas técnicas, vendas e taxas cadastradas.
            Taxa de marketplace deve ser confirmada no contrato e no repasse de cada canal; imposto, com seu contador.
          </p>
        </section>
      </div>
    </div>
  );
};

export default ConsultingReport;
