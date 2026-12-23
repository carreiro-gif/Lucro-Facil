// Saúde dos custos da casa (CFI) sem mudar nenhuma fórmula existente:
// só mostra o excesso acima do saudável e o que sobra de verdade,
// para o número não mascarar despesa alta demais para o faturamento.

export const CFI_HEALTHY_MAX = 33;
export const CFI_ATTENTION_MAX = 40;

export interface CfiHealth {
  totalPercent: number;
  excessPercent: number; // pontos acima do saudável (33%)
  level: 'saudavel' | 'atencao' | 'alto' | 'sem-dado';
  message: string;
  /** De cada R$ 100 vendidos, quanto os custos da casa levam. */
  per100: number;
}

export function cfiHealth(totalPercent: number, hasData = true): CfiHealth {
  const total = Number.isFinite(totalPercent) ? totalPercent : 0;
  if (!hasData || total <= 0) {
    return { totalPercent: total, excessPercent: 0, level: 'sem-dado', per100: 0,
      message: 'Ainda sem base para julgar: cadastre despesas e faturamento para o sistema mostrar se os custos da casa estão saudáveis.' };
  }
  const excess = Math.max(0, total - CFI_HEALTHY_MAX);
  if (total <= CFI_HEALTHY_MAX) return { totalPercent: total, excessPercent: 0, level: 'saudavel', per100: total,
    message: `Saudável: de cada R$ 100 vendidos, R$ ${total.toFixed(0)} pagam os custos da casa e as taxas.` };
  if (total <= CFI_ATTENTION_MAX) return { totalPercent: total, excessPercent: excess, level: 'atencao', per100: total,
    message: `Atenção: os custos da casa estão ${excess.toFixed(1).replace('.', ',')} ponto(s) acima do saudável (33%). De cada R$ 100, R$ ${total.toFixed(0)} vão para a casa e taxas, antes dos ingredientes e do lucro.` };
  return { totalPercent: total, excessPercent: excess, level: 'alto', per100: total,
    message: `Custos da casa altos: ${excess.toFixed(1).replace('.', ',')} ponto(s) acima do saudável. Ou o faturamento precisa crescer, ou alguma despesa precisa cair — do jeito que está, sobra pouco para ingrediente e lucro.` };
}

/** Lucro real estimado de uma venda, depois de ingrediente e custos da casa. */
export function realProfitPercent(cmvPercent: number, cfiPercent: number): number {
  return 100 - (Number(cmvPercent) || 0) - (Number(cfiPercent) || 0);
}
