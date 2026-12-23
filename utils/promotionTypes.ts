// Tipos de promoção em linguagem simples + efeito no lucro (R$ e %).
//
// NENHUMA fórmula nova: o lucro usa exatamente o cálculo já existente no
// sistema (pages/Profit.tsx e utils/leverProduct.ts):
//   lucro R$ = preço × (1 − CFI%/100) − CMV
//   lucro %  = lucro R$ / preço × 100
// Os deslocamentos de margem de cada tipo são os mesmos que a tela de
// Ofertas já aplicava em relação à Régua da Casa (0 / 0 / −2 / −10).

export type PromotionTypeId = 'dia' | 'salva_margem' | 'bomba' | 'chamariz';

export interface PromotionTypeInfo {
  id: PromotionTypeId;
  /** Nome próprio, já usado na tela de Ofertas. */
  name: string;
  /** Explicação curta para quem não é da área financeira. */
  plain: string;
  /** Quando faz sentido usar. */
  whenToUse: string;
  /** Cuidado principal, em linguagem simples. */
  caution: string;
  /** Pontos de lucro abaixo da Régua da Casa que este tipo aceita. */
  marginDeltaVsRegua: number;
  /** Rótulo curto do efeito esperado no lucro. */
  profitEffectLabel: string;
  tooltip: string;
}

export const PROMOTION_TYPES: PromotionTypeInfo[] = [
  {
    id: 'dia',
    name: 'Oferta do Dia',
    plain: 'Junta dois produtos que já lucram bem. O cliente leva mais, você não precisa baixar o preço.',
    whenToUse: 'Pode ficar no cardápio todo dia.',
    caution: 'Só funciona se os dois produtos tiverem lucro bom sozinhos.',
    marginDeltaVsRegua: 0,
    profitEffectLabel: 'Mantém seu lucro normal',
    tooltip: 'Oferta do Dia: o preço do combo é calculado para sobrar o mesmo percentual de lucro dos seus campeões (a Régua da Casa). Nada de desconto escondido.',
  },
  {
    id: 'salva_margem',
    name: 'Oferta Salva Margem',
    plain: 'Seu produto mais vendido lucra pouco? Junte ele com um item barato de fazer e caro de vender (batata, bebida, sobremesa). O segundo salva o lucro do primeiro.',
    whenToUse: 'Quando um campeão de vendas está com lucro fraco.',
    caution: 'Sem um produto turbinado/âncora, essa oferta não se sustenta.',
    marginDeltaVsRegua: 0,
    profitEffectLabel: 'Recupera o lucro do campeão',
    tooltip: 'Oferta Salva Margem: o combo inteiro volta a lucrar no nível da Régua da Casa, mesmo que o produto principal sozinho lucre pouco.',
  },
  {
    id: 'bomba',
    name: 'Oferta Bomba de Vendas',
    plain: 'Você aceita lucrar um pouquinho menos em cada pedido para vender bem mais pedidos.',
    whenToUse: 'Dia fraco, fim de semana chuvoso, para girar a cozinha.',
    caution: 'Só compensa se o volume subir de verdade. Se vender o mesmo tanto, você só lucrou menos.',
    marginDeltaVsRegua: -2,
    profitEffectLabel: 'Um pouco menos por pedido, mais pedidos',
    tooltip: 'Oferta Bomba de Vendas: aceita 2 pontos a menos de lucro que a Régua da Casa em troca de volume. Confira depois se os pedidos realmente aumentaram.',
  },
  {
    id: 'chamariz',
    name: 'Oferta Chamariz',
    plain: 'Preço bem chamativo para atrair gente nova. É gasto de divulgação, não é lucro.',
    whenToUse: 'Só em inauguração, lançamento ou ação pontual, com data para acabar.',
    caution: 'Nunca deixe no cardápio todo dia: ela come o lucro da loja.',
    marginDeltaVsRegua: -10,
    profitEffectLabel: 'Lucro bem menor (ou zero) por pouco tempo',
    tooltip: 'Oferta Chamariz: aceita até 10 pontos a menos de lucro que a Régua da Casa. Se a sua régua já é baixa, isso pode zerar o lucro — confira o alerta antes de publicar.',
  },
];

export function getPromotionType(id: PromotionTypeId): PromotionTypeInfo {
  return PROMOTION_TYPES.find(t => t.id === id) ?? PROMOTION_TYPES[0];
}

export interface ProfitSnapshot {
  price: number;
  profitValue: number; // R$
  profitPercent: number; // % sobre o preço
}

/** Lucro de uma venda, pela fórmula já usada no sistema. */
export function profitAtPrice(price: number, cmv: number, cfiPercent: number): ProfitSnapshot {
  const profitValue = price * (1 - cfiPercent / 100) - cmv;
  return {
    price,
    profitValue,
    profitPercent: price > 0 ? (profitValue / price) * 100 : 0,
  };
}

export type DiscountStatus = 'ok' | 'abaixo-da-regua' | 'sem-lucro' | 'prejuizo' | 'invalido';

export interface DiscountSimulation {
  valid: boolean;
  before: ProfitSnapshot;
  after: ProfitSnapshot;
  discountValue: number; // R$ de desconto dado ao cliente
  profitDeltaValue: number; // quanto o lucro muda em R$ (negativo = perdeu)
  profitDeltaPoints: number; // quanto o lucro muda em pontos percentuais
  /** Maior desconto (%) que ainda deixa lucro >= 0. null se já não lucra sem desconto. */
  maxDiscountPercentWithoutLoss: number | null;
  status: DiscountStatus;
  /** Frase pronta, em linguagem simples, para mostrar ao usuário. */
  message: string;
}

/**
 * Simula um desconto sobre o preço REAL de um produto, usando o custo
 * (CMV) real dele e o CFI da loja. Não inventa número: sem preço ou sem
 * custo válidos, retorna valid=false.
 */
export function simulateDiscount(input: {
  price: number;
  cmv: number;
  cfiPercent: number;
  discountPercent: number;
  /** Régua da Casa, para avisar quando o lucro fica abaixo do normal. */
  reguaPercent?: number;
}): DiscountSimulation {
  const { price, cmv, cfiPercent, reguaPercent } = input;
  const discountPercent = Math.min(100, Math.max(0, input.discountPercent || 0));
  const valid = price > 0 && cmv > 0 && cfiPercent >= 0 && cfiPercent < 100;

  const before = profitAtPrice(price, cmv, cfiPercent);
  const discountedPrice = price * (1 - discountPercent / 100);
  const after = profitAtPrice(discountedPrice, cmv, cfiPercent);

  // Preço mínimo para lucro zero: CMV / (1 − CFI/100) — mesma conta inversa
  // já usada para sugerir preço (CMV / (1 − (CFI + margem)/100), margem 0).
  const breakEvenPrice = cfiPercent < 100 ? cmv / (1 - cfiPercent / 100) : Infinity;
  const maxDiscountPercentWithoutLoss =
    valid && before.profitValue > 0 && price > breakEvenPrice
      ? ((price - breakEvenPrice) / price) * 100
      : null;

  let status: DiscountStatus = 'ok';
  let message = 'Com esse desconto você continua lucrando.';
  if (!valid) {
    status = 'invalido';
    message = 'Falta preço de venda ou custo deste produto para simular. Cadastre os dois e volte aqui — o sistema não inventa número.';
  } else if (after.profitValue < 0) {
    status = 'prejuizo';
    message = 'Atenção: com esse desconto você perde dinheiro em cada venda. O preço não cobre nem o custo do produto e as despesas da loja.';
  } else if (after.profitValue === 0) {
    status = 'sem-lucro';
    message = 'Atenção: esse desconto zera o seu lucro. Você trabalha, entrega e não sobra nada.';
  } else if (reguaPercent !== undefined && reguaPercent > 0 && after.profitPercent < reguaPercent) {
    status = 'abaixo-da-regua';
    message = 'Você ainda lucra, mas abaixo do seu lucro normal (Régua da Casa). Use só se for para vender bem mais.';
  }

  return {
    valid,
    before,
    after,
    discountValue: price - discountedPrice,
    profitDeltaValue: after.profitValue - before.profitValue,
    profitDeltaPoints: after.profitPercent - before.profitPercent,
    maxDiscountPercentWithoutLoss,
    status,
    message,
  };
}

export interface OfferProfitComparison {
  /** Os dois produtos vendidos separados, no preço cheio de cada um. */
  separate: ProfitSnapshot;
  /** O combo vendido pelo preço sugerido da oferta. */
  combo: ProfitSnapshot;
  profitDeltaValue: number;
  profitDeltaPoints: number;
  /** true quando o combo não deixa lucro (zero ou prejuízo). */
  zeroOrNegativeProfit: boolean;
}

/**
 * Compara o lucro de vender os dois produtos separados (preço cheio)
 * com o lucro do combo no preço sugerido que a tela já calcula.
 * Mesma fórmula de lucro do sistema; nenhum preço novo é criado aqui.
 */
export function compareOfferProfit(input: {
  originalTotalPrice: number;
  comboPrice: number;
  totalCmv: number;
  cfiPercent: number;
}): OfferProfitComparison {
  const separate = profitAtPrice(input.originalTotalPrice, input.totalCmv, input.cfiPercent);
  const combo = profitAtPrice(input.comboPrice, input.totalCmv, input.cfiPercent);
  return {
    separate,
    combo,
    profitDeltaValue: combo.profitValue - separate.profitValue,
    profitDeltaPoints: combo.profitPercent - separate.profitPercent,
    zeroOrNegativeProfit: combo.profitValue <= 0,
  };
}
