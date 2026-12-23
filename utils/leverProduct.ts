// Produto Alavanca: baixa saída + lucro alto, com percepção de valor.
// Conta própria do Cardápio Blindado, na mesma lógica do sistema:
// lucro = preço x (1 - DNA/CFI%) - CMV. Nunca inventa venda: saída baixa
// só é afirmada com venda importada ou marcação manual de produto parado.

export interface LeverCandidateInput {
  id: string;
  name: string;
  price: number;
  cmv: number;
  /** quantidade real vendida; null = sem dado de venda */
  qtySold: number | null;
  isSlowMover?: boolean;
  isLeverProduct?: boolean;
}

export interface LeverCandidate extends LeverCandidateInput {
  profitPercent: number | null;
  lowOutput: boolean | null; // null = saída desconhecida
  reason: 'manual' | 'automatica' | 'manual-e-automatica';
}

export function leverProfitPercent(price: number, cmv: number, cfiPercent: number): number | null {
  if (!(price > 0) || !(cmv > 0) || cfiPercent < 0 || cfiPercent >= 100) return null;
  return ((price * (1 - cfiPercent / 100) - cmv) / price) * 100;
}

export function classifyLevers(
  items: LeverCandidateInput[],
  cfiPercent: number,
  targetPercent: number,
): { levers: LeverCandidate[]; popularityReference: number | null } {
  const positiveQtys = items
    .map(i => i.qtySold)
    .filter((q): q is number => q !== null && q > 0)
    .sort((a, b) => a - b);
  const popularityReference = positiveQtys.length
    ? positiveQtys[Math.floor(positiveQtys.length / 2)]
    : null;

  const levers: LeverCandidate[] = [];
  for (const item of items) {
    const profitPercent = leverProfitPercent(item.price, item.cmv, cfiPercent);
    let lowOutput: boolean | null = null;
    if (item.isSlowMover) lowOutput = true;
    else if (item.qtySold !== null && popularityReference !== null) {
      lowOutput = item.qtySold < popularityReference;
    } else if (item.qtySold === 0) lowOutput = true;

    const automatic = lowOutput === true && profitPercent !== null && profitPercent >= targetPercent;
    const manual = !!item.isLeverProduct;
    if (!automatic && !manual) continue;
    levers.push({
      ...item,
      profitPercent,
      lowOutput,
      reason: manual && automatic ? 'manual-e-automatica' : manual ? 'manual' : 'automatica',
    });
  }

  levers.sort((a, b) => (b.profitPercent ?? -Infinity) - (a.profitPercent ?? -Infinity));
  return { levers, popularityReference };
}

export interface LeverSimulationInput {
  price: number;
  cmv: number;
  cfiPercent: number;
  targetPercent: number;
}

export interface LeverSimulation {
  valid: boolean;
  profitValue: number;
  profitPercent: number | null;
  cmvPercent: number | null;
  dnaPercent: number;
  /** larguras da barra proporcional (somam 100), mesmo com lucro negativo */
  bar: { cmv: number; dna: number; profit: number };
  reachesTarget: boolean;
  gapPercent: number | null;
  /** preço necessário, mantendo o CMV, para atingir o lucro alvo */
  requiredPrice: number | null;
  /** CMV máximo, mantendo o preço, para atingir o lucro alvo */
  requiredCmv: number | null;
}

export function simulateLever(input: LeverSimulationInput): LeverSimulation {
  const { price, cmv, cfiPercent, targetPercent } = input;
  const valid = price > 0 && cmv > 0 && cfiPercent >= 0 && cfiPercent < 100;
  const profitValue = price * (1 - cfiPercent / 100) - cmv;
  const profitPercent = valid ? (profitValue / price) * 100 : null;
  const cmvPercent = valid ? (cmv / price) * 100 : null;

  const rawCmv = Math.max(0, cmvPercent ?? 0);
  const rawDna = Math.max(0, cfiPercent);
  const rawProfit = Math.max(0, profitPercent ?? 0);
  const total = rawCmv + rawDna + rawProfit;
  const bar = total > 0
    ? { cmv: (rawCmv / total) * 100, dna: (rawDna / total) * 100, profit: (rawProfit / total) * 100 }
    : { cmv: 0, dna: 0, profit: 0 };

  const denominator = 1 - (cfiPercent + targetPercent) / 100;
  const requiredPrice = valid && denominator > 0 ? cmv / denominator : null;
  const requiredCmv = valid && denominator > 0 ? price * denominator : null;

  return {
    valid,
    profitValue,
    profitPercent,
    cmvPercent,
    dnaPercent: cfiPercent,
    bar,
    reachesTarget: profitPercent !== null && profitPercent >= targetPercent,
    gapPercent: profitPercent !== null ? targetPercent - profitPercent : null,
    requiredPrice,
    requiredCmv,
  };
}
