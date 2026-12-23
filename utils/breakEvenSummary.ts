// Resumo simples e visual do Ponto de Equilíbrio.
// Não cria fórmula nova: só organiza os números que a tela já calcula
// (meta em R$, pedidos para empatar, faltante, progresso, faturamento).
// Nunca inventa venda: "faltam X pedidos" só aparece com pedidos reais
// ou informados; sem isso, o faltante é mostrado em R$.

export interface BreakEvenSummaryInput {
  /** meta do mês em R$ (calculateBreakEven) */
  breakEvenValue: number;
  /** pedidos para empatar no mês (meta / ticket médio, já calculado na tela) */
  breakEvenUnits: number;
  /** quanto falta em R$ para a meta (já calculado na tela) */
  gapToBe: number;
  /** progresso real em % (pode passar de 100) */
  progressPct: number;
  /** faturamento registrado do mês */
  revenue: number;
  /** pedidos reais ou informados manualmente; 0 = sem dado de pedidos */
  effectiveOrders: number;
  /** ticket médio usado na conta */
  ticketMedio: number;
  /** true quando o ticket é o valor presumido (fallback), não real/informado */
  ticketIsAssumed: boolean;
  /** despesas fixas do mês, para dizer o que falta cadastrar */
  fixedCosts: number;
  /** margem de contribuição (1 = 100%); <= 0 impede a meta */
  mcPct: number;
}

export type BreakEvenStatus = 'sem-meta' | 'sem-vendas' | 'abaixo' | 'batida';

export interface BreakEvenSummary {
  status: BreakEvenStatus;
  /** pedidos para empatar no mês (arredondado para cima); null sem meta/ticket */
  ordersPerMonth: number | null;
  /** pedidos por dia na base de 30 dias; null sem meta/ticket */
  ordersPerDay: number | null;
  /** meta em R$; null quando ainda não dá para calcular */
  goalValue: number | null;
  /** faturamento registrado; null quando nenhuma venda foi registrada */
  currentRevenue: number | null;
  /** pedidos reais/informados; null quando não há dado de pedidos */
  currentOrders: number | null;
  /** faltam X pedidos; só com pedidos reais/informados, senão null */
  missingOrders: number | null;
  /** faltante em R$; usado quando não há dado de pedidos */
  missingValue: number | null;
  /** progresso real em % (pode passar de 100) */
  progressPct: number;
  /** largura da barra, limitada a 100% */
  progressBarPct: number;
  /** ticket presumido: os pedidos são estimativa */
  ticketIsAssumed: boolean;
  ticketMedio: number;
  /** o que falta cadastrar para a resposta ficar completa */
  missingData: string[];
}

export function buildBreakEvenSummary(input: BreakEvenSummaryInput): BreakEvenSummary {
  const {
    breakEvenValue,
    breakEvenUnits,
    gapToBe,
    progressPct,
    revenue,
    effectiveOrders,
    ticketMedio,
    ticketIsAssumed,
    fixedCosts,
    mcPct,
  } = input;

  const hasGoal = breakEvenValue > 0;
  const hasOrdersData = effectiveOrders > 0;
  const hasSalesData = revenue > 0 || hasOrdersData;
  const goalReached = hasGoal && hasSalesData && gapToBe <= 0;

  const missingData: string[] = [];
  if (!hasGoal) {
    if (fixedCosts <= 0) {
      missingData.push('as despesas fixas do mês (aluguel, equipe, contas e sistema)');
    } else if (mcPct <= 0) {
      missingData.push('revisar os custos variáveis/CMV do mês: do jeito que estão, eles comem todo o faturamento e não sobra margem para pagar as despesas fixas');
    } else {
      missingData.push('os dados do mês para calcular a meta (despesas e custos)');
    }
  }
  if (!hasSalesData) {
    missingData.push('as vendas do mês (faturamento ou número de pedidos)');
  } else if (revenue > 0 && !hasOrdersData) {
    missingData.push('o número de pedidos do mês (para transformar o faltante em pedidos)');
  }

  let status: BreakEvenStatus;
  if (!hasGoal) status = 'sem-meta';
  else if (!hasSalesData) status = 'sem-vendas';
  else if (goalReached) status = 'batida';
  else status = 'abaixo';

  // Faltam X pedidos: só com pedidos reais/informados e meta em pedidos.
  // Se os pedidos já passaram da conta mas o R$ ainda não bateu (ticket
  // real menor), não diz "faltam 0": volta para o faltante em R$.
  let missingOrders: number | null = null;
  if (status === 'abaixo' && hasOrdersData && breakEvenUnits > 0) {
    const diff = Math.ceil(breakEvenUnits - effectiveOrders);
    if (diff > 0) missingOrders = diff;
  }

  // Faltante em R$ acompanha o de pedidos (quando há faturamento registrado)
  // e vira a resposta principal quando não há dado de pedidos.
  const missingValue = status === 'abaixo' && revenue > 0 ? gapToBe : null;

  return {
    status,
    ordersPerMonth: hasGoal && breakEvenUnits > 0 ? Math.ceil(breakEvenUnits) : null,
    ordersPerDay: hasGoal && breakEvenUnits > 0 ? breakEvenUnits / 30 : null,
    goalValue: hasGoal ? breakEvenValue : null,
    currentRevenue: revenue > 0 ? revenue : null,
    currentOrders: hasOrdersData ? effectiveOrders : null,
    missingOrders,
    missingValue,
    progressPct: hasGoal ? progressPct : 0,
    progressBarPct: hasGoal ? Math.min(100, Math.max(0, progressPct)) : 0,
    ticketIsAssumed,
    ticketMedio,
    missingData,
  };
}
