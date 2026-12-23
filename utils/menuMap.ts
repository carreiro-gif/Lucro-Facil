// Raio-X do Cardápio: popularidade real (vendas importadas ou marcação manual)
// x lucro (margem do produto comparada à Régua da Casa).
// Nunca inventa venda: sem dado de popularidade, o produto fica fora do mapa.

export type QuadrantId = 'estrelas' | 'puxa-publico' | 'tesouros' | 'peso';

export interface MenuMapItem {
  id: string;
  name: string;
  qtySold: number | null; // null = sem dado real de venda
  marginPercent: number;
  quadrant: QuadrantId | null; // null = sem popularidade conhecida
  popularitySource: 'vendas' | 'manual' | 'sem-dado';
}

export const QUADRANTS: Record<QuadrantId, { title: string; subtitle: string; action: string; tooltip: string; meaning: string; recommendation: string }> = {
  estrelas: {
    title: 'Estrelas do Cardápio',
    subtitle: 'Alta venda + Alto lucro',
    action: 'DIVULGAR E PROTEGER',
    tooltip: 'Estrelas: São os campeões do seu cardápio. Vendem muito e deixam excelente margem de lucro. Mantenha o padrão de qualidade, garanta que nunca faltem ingredientes e divulgue com destaque sem precisar dar descontos agressivos.',
    meaning: 'Alta venda + Alto lucro',
    recommendation: 'DIVULGAR E PROTEGER',
  },
  'puxa-publico': {
    title: 'Burros de Carga',
    subtitle: 'Alta venda + Baixo lucro',
    action: 'VENDER EM COMBO',
    tooltip: 'Burros de Carga (Chama-Cliente): Têm ótima saída e atraem pedidos, mas a margem de lucro unitária é baixa. Use esses itens como isca para vender combos junto com bebidas, acompanhamentos ou produtos de maior margem.',
    meaning: 'Alta venda + Baixo lucro',
    recommendation: 'VENDER EM COMBO',
  },
  tesouros: {
    title: 'Enigmas',
    subtitle: 'Baixa venda + Alto lucro',
    action: 'DAR MAIS DESTAQUE',
    tooltip: 'Enigmas (Tesouros Escondidos): Dão ótimo lucro por unidade vendida, mas ainda vendem pouco. Melhore as fotos no cardápio digital, coloque no topo da vitrine e treine o atendimento para sugerir esses itens.',
    meaning: 'Baixa venda + Alto lucro',
    recommendation: 'DAR MAIS DESTAQUE',
  },
  peso: {
    title: 'Abacaxis',
    subtitle: 'Baixa venda + Baixo lucro',
    action: 'REFORMULAR OU REMOVER',
    tooltip: 'Abacaxis (Peso no Cardápio): Vendem pouco e deixam pouca margem. Avalie reajustar o preço, baratear a ficha técnica, transformar em edição limitada ou retirar do cardápio para simplificar sua operação.',
    meaning: 'Baixa venda + Baixo lucro',
    recommendation: 'REFORMULAR OU REMOVER',
  },
};

export interface MenuMapInput {
  id: string;
  name: string;
  marginPercent: number;
  isTopSeller?: boolean;
  isSlowMover?: boolean;
}

/**
 * @param salesQtyByProduct quantidade real vendida por produto (vendas importadas)
 * @param regua margem de referência (Régua da Casa); se 0, usa a mediana das margens
 */
export function buildMenuMap(
  products: MenuMapInput[],
  salesQtyByProduct: Record<string, number>,
  regua: number,
): { items: MenuMapItem[]; marginReference: number; popularityReference: number | null } {
  const margins = products.map(p => p.marginPercent).sort((a, b) => a - b);
  const median = margins.length ? margins[Math.floor(margins.length / 2)] : 0;
  const marginReference = regua > 0 ? regua : median;

  const hasSales = Object.values(salesQtyByProduct).some(q => q > 0);
  const qtys = products.map(p => salesQtyByProduct[p.id] || 0).filter(q => q > 0).sort((a, b) => a - b);
  const popularityReference = hasSales && qtys.length ? qtys[Math.floor(qtys.length / 2)] : null;

  const items = products.map<MenuMapItem>(p => {
    let popular: boolean | null = null;
    let source: MenuMapItem['popularitySource'] = 'sem-dado';
    let qtySold: number | null = null;

    if (hasSales && popularityReference !== null) {
      qtySold = salesQtyByProduct[p.id] || 0;
      popular = qtySold >= popularityReference;
      source = 'vendas';
    } else if (p.isTopSeller !== undefined || p.isSlowMover !== undefined) {
      popular = !!p.isTopSeller;
      source = 'manual';
    }

    if (popular === null) {
      return { id: p.id, name: p.name, qtySold, marginPercent: p.marginPercent, quadrant: null, popularitySource: source };
    }
    const profitable = p.marginPercent >= marginReference;
    const quadrant: QuadrantId = popular
      ? (profitable ? 'estrelas' : 'puxa-publico')
      : (profitable ? 'tesouros' : 'peso');
    return { id: p.id, name: p.name, qtySold, marginPercent: p.marginPercent, quadrant, popularitySource: source };
  });

  return { items, marginReference, popularityReference };
}
