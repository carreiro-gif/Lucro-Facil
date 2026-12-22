import { Combo, MenuCategory, Product } from '../../types';
import {
  ResolvedCatalogProduct,
  ResolvedPracticedPrices,
} from '../../services/catalogAdapter';

export type CatalogTabKey = 'all' | 'simple' | 'with_ficha' | 'combos' | 'categories';

export type CatalogSortKey =
  | 'default'
  | 'name_asc'
  | 'name_desc'
  | 'cmv_desc'
  | 'cmv_asc';

export type CatalogStatusFilterKey =
  | 'all'
  | 'complete'
  | 'partial'
  | 'pending_cost'
  | 'pending_review';

export interface CatalogHelpEntry {
  title: string;
  text: string;
}

/**
 * Dicionário único de ajuda contextual em português claro para todos os controles
 * relevantes do Cardápio e da tela de seleção de lojas.
 * Cada entrada explica o que é o recurso, para que serve, como usar e seu impacto.
 */
export const CATALOG_HELP_TEXTS = {
  pageOverview: {
    title: 'Cardápio',
    text: 'Fonte única dos produtos, fichas técnicas, combos e categorias da sua loja. Reúne fotos, tipo de cadastro, CMV oficial e preços praticados por canal. Alterações aqui refletem automaticamente na Precificação, Lucratividade e Relatórios.',
  },
  btnNewProduct: {
    title: 'Novo produto',
    text: 'Cria um novo item no cadastro oficial da loja. Você escolhe se o produto tem ficha técnica (receita) ou se é revenda sem ficha (custo unitário direto). Não duplica produtos em outros módulos.',
  },
  btnNewCategory: {
    title: 'Nova categoria',
    text: 'Gerencia as categorias de produtos (ex.: Hambúrgueres, Bebidas) usadas para organizar o cardápio. Categorias de combos continuam separadas para preservar sua estrutura atual.',
  },
  btnManageComboCategories: {
    title: 'Categorias de combos',
    text: 'Gerencia apenas as categorias dos combos cadastrados, sem misturar nem sobrescrever as categorias individuais de produtos.',
  },
  indicatorTotalProducts: {
    title: 'Total de produtos',
    text: 'Quantidade real de produtos individuais cadastrados na loja atual (somando itens com ficha, sem ficha e legados pendentes de classificação). Combos são contabilizados à parte.',
  },
  indicatorSimpleResale: {
    title: 'Produtos sem ficha técnica',
    text: 'Itens de revenda direta (como latas, águas ou itens prontos) que usam custo unitário informado diretamente, sem lista de ingredientes.',
  },
  indicatorWithFicha: {
    title: 'Produtos com ficha técnica',
    text: 'Itens produzidos com receita vinculada a insumos e sub-receitas. O CMV é calculado pelo motor oficial usando rendimento e conversão de unidades.',
  },
  indicatorCombos: {
    title: 'Combos cadastrados',
    text: 'Conjuntos comerciais montados a partir de produtos existentes. Usam a lista oficial de combos e exibem o CMV consolidado e os preços praticados por canal.',
  },
  tabAll: {
    title: 'Aba Todos',
    text: 'Exibe todos os produtos e combos da loja em uma única visão organizada, respeitando os filtros de busca, categoria e situação cadastral.',
  },
  tabSimple: {
    title: 'Aba Sem ficha',
    text: 'Filtra apenas produtos de revenda direta (sem receita). Útil para revisar custos unitários e preços de bebidas ou itens prontos.',
  },
  tabWithFicha: {
    title: 'Aba Com ficha',
    text: 'Filtra apenas produtos com ficha técnica. Permite expandir a composição de cada item e conferir os insumos usados no CMV.',
  },
  tabCombos: {
    title: 'Aba Combos',
    text: 'Exibe somente os combos cadastrados na loja, mantendo suas categorias próprias separadas das categorias de produtos.',
  },
  tabCategories: {
    title: 'Aba Categorias',
    text: 'Reúne o gerenciamento completo das categorias de produtos e das categorias de combos em painéis separados, sem misturar nem sobrescrever as duas estruturas.',
  },
  btnRenameProducts: {
    title: 'Renomear produtos em lote',
    text: 'Abre a central de nomes para ajustar vários produtos de uma só vez. As mudanças salvam no cadastro oficial e refletem em Precificação, Combos, Lucro Atual e Relatórios.',
  },
  btnExportPdf: {
    title: 'Exportar relatório em PDF',
    text: 'Gera um arquivo PDF formatado em A4 com os produtos filtrados, suas categorias, ingredientes e custos oficiais de CMV para consulta ou arquivamento.',
  },
  btnSelectAllProducts: {
    title: 'Selecionar produtos para impressão',
    text: 'Marca ou desmarca todos os produtos visíveis na tela para imprimir suas fichas técnicas completas em um único clique.',
  },
  btnPrintFichas: {
    title: 'Imprimir fichas selecionadas',
    text: 'Abre a janela de impressão do navegador apenas com as fichas técnicas dos produtos marcados, mostrando categoria, insumos, quantidades e CMV oficial.',
  },
  btnNewCombo: {
    title: 'Montar novo combo na Precificação',
    text: 'Direciona você diretamente para Precificação na aba Combos para criar um combo novo usando os motores oficiais de cálculo de margem e taxas por canal.',
  },
  actionDeleteProduct: {
    title: 'Excluir produto',
    text: 'Remove permanentemente este produto do cadastro oficial da loja após confirmação. Verifique antes se ele não participa de combos ativos.',
  },
  actionDeleteCombo: {
    title: 'Excluir combo',
    text: 'Remove permanentemente este combo da lista oficial após confirmação. Os produtos individuais que faziam parte dele permanecem cadastrados.',
  },
  actionReorderProduct: {
    title: 'Reordenar produto',
    text: 'Move o produto para cima ou para baixo na ordem oficial dentro do cardápio, facilitando a organização visual nas listas e relatórios.',
  },
  productSelectCheckbox: {
    title: 'Selecionar ficha',
    text: 'Inclui ou remove este produto do lote de impressão de fichas técnicas. Você pode selecionar vários itens antes de clicar em Imprimir.',
  },
  searchInput: {
    title: 'Buscar no cardápio',
    text: 'Filtra instantaneamente produtos e combos pelo nome ou pela categoria. Digite parte do nome para localizar qualquer item sem alterar seus dados.',
  },
  filterCategory: {
    title: 'Filtro de categoria',
    text: 'Restringe a lista aos itens da categoria selecionada. Na aba Combos exibe as categorias de combos; nas demais abas exibe as categorias de produtos.',
  },
  filterStatus: {
    title: 'Filtro de situação cadastral',
    text: 'Encontra rapidamente cadastros completos, parciais (sem preço de loja ou categoria), com custo pendente ou aguardando revisão/classificação.',
  },
  sortSelect: {
    title: 'Ordenação da lista',
    text: 'Define como os itens são exibidos: ordem oficial do cardápio, ordem alfabética (A–Z / Z–A) ou pelo maior/menor CMV válido.',
  },
  statusComplete: {
    title: 'Cadastro completo',
    text: 'O produto possui custo válido, categoria vinculada e preço praticado na loja definido. Pronto para alimentar precificação e relatórios.',
  },
  statusPartial: {
    title: 'Cadastro parcial',
    text: 'O produto já tem custo válido, mas falta definir preço praticado na loja ou vincular uma categoria registrada do cardápio.',
  },
  statusPendingCost: {
    title: 'Custo pendente',
    text: 'Não há custo válido disponível (ficha vazia/incompleta, insumo ausente, rendimento inválido ou custo direto não preenchido). O CMV não é estimado parcialmente.',
  },
  statusPendingReview: {
    title: 'Aguardando revisão',
    text: 'Item legado sem definição entre ficha técnica e revenda, ou item importado pendente de confirmação. Edite o produto para classificar com segurança.',
  },
  modeWithFicha: {
    title: 'Tipo: Com ficha técnica',
    text: 'Produto composto por ingredientes/sub-receitas. Clique no botão de expandir composição para visualizar os insumos e subtotais por porção.',
  },
  modeSimpleResale: {
    title: 'Tipo: Sem ficha técnica',
    text: 'Produto de revenda direta. O custo é lido diretamente do campo de custo unitário cadastrado, sem lista de ingredientes expansível.',
  },
  modeLegacyUnclassified: {
    title: 'Tipo: Não classificado',
    text: 'Produto antigo sem ficha técnica cadastrada e sem marcação explícita de revenda. Abra a edição para escolher o modo correto.',
  },
  cmvBox: {
    title: 'CMV oficial do item',
    text: 'Custo da Mercadoria Vendida apurado pelo motor oficial da loja (R$ por unidade ou porção de rendimento). O percentual sobre o preço de venda só aparece quando há preço praticado na loja.',
  },
  channelLoja: {
    title: 'Venda Direta / Loja',
    text: 'Preço efetivamente praticado no balcão, mesa ou canal próprio da loja. Nunca é substituído por preço sugerido nem inventado quando está vazio.',
  },
  channelIfood: {
    title: 'Preço praticado no iFood',
    text: 'Valor cadastrado que a sua loja efetivamente cobra no cardápio convencional do iFood. Para calcular ou simular margens com taxas, use o módulo Precificação.',
  },
  channelIfoodHits: {
    title: 'Preço praticado no iFood Hits',
    text: 'Valor específico praticado no canal iFood Hits, quando configurado separadamente do iFood convencional. Se não houver preço próprio, nada é inventado.',
  },
  channelFood99: {
    title: 'Preço praticado na 99Food',
    text: 'Valor efetivamente praticado pela loja no cardápio da 99Food. Caso ainda não esteja preenchido, o card sinaliza ausência de preço.',
  },
  channelKeeta: {
    title: 'Preço praticado na Keeta',
    text: 'Valor efetivamente praticado pela loja no cardápio da Keeta. Exibe apenas o valor real salvo no cadastro.',
  },
  actionExpandComposition: {
    title: 'Expandir composição',
    text: 'Mostra ou oculta a lista de insumos da ficha técnica deste produto, com unidade, quantidade aplicada e subtotal pós-perda considerando o rendimento.',
  },
  actionViewDetails: {
    title: 'Visualizar detalhes',
    text: 'Abre o resumo completo do cadastro (foto, categoria, integridade, observações de preparo, preços praticados por canal e composição quando existir).',
  },
  actionDuplicate: {
    title: 'Duplicar item',
    text: 'Cria uma cópia independente preservando modo de cadastro, ingredientes, unidades explícitas, rendimento, categoria e preços. O nome recebe "(Cópia)".',
  },
  actionEdit: {
    title: 'Editar item',
    text: 'Abre o editor oficial para atualizar nome, foto, categoria, tipo de cadastro, custo direto ou ficha técnica, rendimento, observações e preço praticado na loja.',
  },
  actionEditCombo: {
    title: 'Editar combo na Precificação',
    text: 'Abre a tela oficial de Precificação já na aba Combos para ajustar composição, taxas, embalagens e preços praticados deste combo.',
  },
  comboBadge: {
    title: 'Item do tipo Combo',
    text: 'Agrupamento comercial que combina múltiplos produtos da loja. O CMV soma os itens vinculados e respeita a regra de embalagem configurada no combo.',
  },
  categoriesModalInfo: {
    title: 'Organização por categorias',
    text: 'As categorias de produtos (menuCategories) e de combos (comboCategories) permanecem independentes para manter compatibilidade total com todos os módulos.',
  },
} as const satisfies Record<string, CatalogHelpEntry>;

export interface CatalogSummaryStats {
  totalItems: number;
  totalProducts: number;
  simpleResaleCount: number;
  withFichaCount: number;
  legacyUnclassifiedCount: number;
  combosCount: number;
  pendingReviewCount: number;
  pendingCostCount: number;
}

export interface CatalogProductEntry {
  product: Product;
  resolved: ResolvedCatalogProduct;
}

export interface CatalogFilterOptions {
  tab: CatalogTabKey;
  searchTerm: string;
  categoryFilter: string;
  statusFilter: CatalogStatusFilterKey;
  sortBy: CatalogSortKey;
}

export interface CatalogStatusDisplay {
  label: string;
  tone: 'emerald' | 'amber' | 'rose' | 'orange' | 'slate';
  helpKey:
    | 'statusComplete'
    | 'statusPartial'
    | 'statusPendingCost'
    | 'statusPendingReview';
}

export interface ChannelDisplaySlot {
  key: 'loja' | 'ifood' | 'ifoodHits' | 'food99' | 'keeta';
  label: string;
  shortLabel: string;
  practicedPrice: number | null;
  isConfigured: boolean;
  /** Apenas para iFood Hits sem preço próprio: referência somente leitura do iFood convencional. */
  referencePrice?: number | null;
  referenceNote?: string;
  helpKey:
    | 'channelLoja'
    | 'channelIfood'
    | 'channelIfoodHits'
    | 'channelFood99'
    | 'channelKeeta';
}

const normalizeSearch = (value: string | undefined | null): string =>
  (value || '').trim().toLowerCase();

export function buildCatalogSummary(
  entries: CatalogProductEntry[],
  combos: Combo[]
): CatalogSummaryStats {
  const safeEntries = Array.isArray(entries) ? entries : [];
  const safeCombos = Array.isArray(combos) ? combos : [];

  let simpleResaleCount = 0;
  let withFichaCount = 0;
  let legacyUnclassifiedCount = 0;
  let pendingReviewCount = 0;
  let pendingCostCount = 0;

  for (const { resolved } of safeEntries) {
    if (resolved.compositionMode === 'simple_resale') {
      simpleResaleCount += 1;
    } else if (resolved.compositionMode === 'with_ficha') {
      withFichaCount += 1;
    } else {
      legacyUnclassifiedCount += 1;
    }

    if (resolved.integrity.status === 'pending_review') {
      pendingReviewCount += 1;
    } else if (resolved.integrity.status === 'pending_cost') {
      pendingCostCount += 1;
    }
  }

  return {
    totalItems: safeEntries.length + safeCombos.length,
    totalProducts: safeEntries.length,
    simpleResaleCount,
    withFichaCount,
    legacyUnclassifiedCount,
    combosCount: safeCombos.length,
    pendingReviewCount,
    pendingCostCount,
  };
}

export function canExpandProductComposition(
  product: Pick<Product, 'ingredients'>,
  resolved: Pick<ResolvedCatalogProduct, 'compositionMode'>
): boolean {
  if (resolved.compositionMode !== 'with_ficha') {
    return false;
  }
  return Array.isArray(product.ingredients) && product.ingredients.length > 0;
}

export function resolveProductStatusDisplay(
  resolved: ResolvedCatalogProduct
): CatalogStatusDisplay {
  const status = resolved.integrity.status;
  if (status === 'pending_review') {
    return {
      label: resolved.integrity.hasPendingImportReview
        ? 'Revisão importação'
        : 'Aguardando revisão',
      tone: 'orange',
      helpKey: 'statusPendingReview',
    };
  }
  if (status === 'pending_cost') {
    return {
      label: 'Custo pendente',
      tone: 'rose',
      helpKey: 'statusPendingCost',
    };
  }
  if (status === 'partial') {
    return {
      label: 'Cadastro parcial',
      tone: 'amber',
      helpKey: 'statusPartial',
    };
  }
  return {
    label: 'Completo',
    tone: 'emerald',
    helpKey: 'statusComplete',
  };
}

export function resolveCompositionModeLabel(
  mode: ResolvedCatalogProduct['compositionMode']
): {
  label: string;
  helpKey: 'modeWithFicha' | 'modeSimpleResale' | 'modeLegacyUnclassified';
  tone: 'teal' | 'sky' | 'orange';
} {
  if (mode === 'with_ficha') {
    return {
      label: 'Com ficha técnica',
      helpKey: 'modeWithFicha',
      tone: 'teal',
    };
  }
  if (mode === 'simple_resale') {
    return {
      label: 'Sem ficha técnica',
      helpKey: 'modeSimpleResale',
      tone: 'sky',
    };
  }
  return {
    label: 'Classificação pendente',
    helpKey: 'modeLegacyUnclassified',
    tone: 'orange',
  };
}

/**
 * Monta exatamente os 5 slots de canal do Cardápio a partir dos preços
 * efetivamente praticados. Nunca inventa valores para canais ausentes.
 */
export function resolveChannelDisplaySlots(
  practicedPrices: ResolvedPracticedPrices
): ChannelDisplaySlot[] {
  const hitsExplicit = practicedPrices.ifoodHits.hasExplicitHitsPrice;
  const hasConvRef =
    !hitsExplicit && practicedPrices.ifoodHits.referenceSource === 'ifood_conventional';

  return [
    {
      key: 'loja',
      label: 'Venda Direta',
      shortLabel: 'Loja',
      practicedPrice: practicedPrices.loja.practicedPrice,
      isConfigured: practicedPrices.loja.isConfigured,
      helpKey: 'channelLoja',
    },
    {
      key: 'ifood',
      label: 'iFood',
      shortLabel: 'iFood',
      practicedPrice: practicedPrices.ifood.practicedPrice,
      isConfigured: practicedPrices.ifood.isConfigured,
      helpKey: 'channelIfood',
    },
    {
      key: 'ifoodHits',
      label: 'iFood Hits',
      shortLabel: 'Hits',
      practicedPrice: practicedPrices.ifoodHits.practicedPrice,
      isConfigured: hitsExplicit,
      referencePrice: hasConvRef ? practicedPrices.ifoodHits.effectiveReferencePrice : null,
      referenceNote: hasConvRef ? 'Sem preço Hits próprio' : undefined,
      helpKey: 'channelIfoodHits',
    },
    {
      key: 'food99',
      label: '99Food',
      shortLabel: '99Food',
      practicedPrice: practicedPrices.food99.practicedPrice,
      isConfigured: practicedPrices.food99.isConfigured,
      helpKey: 'channelFood99',
    },
    {
      key: 'keeta',
      label: 'Keeta',
      shortLabel: 'Keeta',
      practicedPrice: practicedPrices.keeta.practicedPrice,
      isConfigured: practicedPrices.keeta.isConfigured,
      helpKey: 'channelKeeta',
    },
  ];
}

export function filterAndSortCatalogProducts(
  entries: CatalogProductEntry[],
  options: CatalogFilterOptions
): CatalogProductEntry[] {
  if (options.tab === 'combos' || options.tab === 'categories') {
    return [];
  }

  const term = normalizeSearch(options.searchTerm);
  const categoryFilter = (options.categoryFilter || '').trim();

  const filtered = (entries || []).filter(({ product, resolved }) => {
    if (options.tab === 'simple' && resolved.compositionMode !== 'simple_resale') {
      return false;
    }
    if (options.tab === 'with_ficha' && resolved.compositionMode !== 'with_ficha') {
      return false;
    }

    if (options.statusFilter !== 'all' && resolved.integrity.status !== options.statusFilter) {
      return false;
    }

    if (categoryFilter && categoryFilter !== 'all') {
      const matchesId =
        resolved.category.categoryId && resolved.category.categoryId === categoryFilter;
      const matchesName =
        normalizeSearch(resolved.category.categoryName) === normalizeSearch(categoryFilter);
      if (!matchesId && !matchesName) {
        return false;
      }
    }

    if (term) {
      const matchesProductName = normalizeSearch(product.name).includes(term);
      const matchesCategoryName = normalizeSearch(resolved.category.categoryName).includes(term);
      if (!matchesProductName && !matchesCategoryName) {
        return false;
      }
    }

    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    switch (options.sortBy) {
      case 'name_asc':
        return a.product.name.localeCompare(b.product.name, 'pt-BR');
      case 'name_desc':
        return b.product.name.localeCompare(a.product.name, 'pt-BR');
      case 'cmv_desc': {
        const cmvA = a.resolved.cost.hasValidCost ? a.resolved.cost.unitCmv : -1;
        const cmvB = b.resolved.cost.hasValidCost ? b.resolved.cost.unitCmv : -1;
        if (cmvB !== cmvA) return cmvB - cmvA;
        return a.product.name.localeCompare(b.product.name, 'pt-BR');
      }
      case 'cmv_asc': {
        const cmvA = a.resolved.cost.hasValidCost
          ? a.resolved.cost.unitCmv
          : Number.POSITIVE_INFINITY;
        const cmvB = b.resolved.cost.hasValidCost
          ? b.resolved.cost.unitCmv
          : Number.POSITIVE_INFINITY;
        if (cmvA !== cmvB) return cmvA - cmvB;
        return a.product.name.localeCompare(b.product.name, 'pt-BR');
      }
      case 'default':
      default: {
        if (a.resolved.category.order !== b.resolved.category.order) {
          return a.resolved.category.order - b.resolved.category.order;
        }
        return (a.product.order ?? 0) - (b.product.order ?? 0);
      }
    }
  });

  return sorted;
}

export function filterAndSortCombos(
  combos: Combo[],
  options: Pick<CatalogFilterOptions, 'tab' | 'searchTerm' | 'categoryFilter' | 'sortBy'>,
  getComboCmv?: (combo: Combo) => number
): Combo[] {
  if (options.tab === 'simple' || options.tab === 'with_ficha' || options.tab === 'categories') {
    return [];
  }

  const term = normalizeSearch(options.searchTerm);
  const categoryFilter = (options.categoryFilter || '').trim();

  const filtered = (combos || []).filter((combo) => {
    const comboCat = (combo.category || 'Combos').trim();

    if (categoryFilter && categoryFilter !== 'all') {
      if (options.tab === 'combos') {
        const matchesCat =
          normalizeSearch(comboCat) === normalizeSearch(categoryFilter) ||
          (combo.categoryId && combo.categoryId === categoryFilter);
        if (!matchesCat) return false;
      } else {
        // Na aba "Todos", quando o usuário filtra por categoria específica de produto,
        // combos só aparecem se também coincidirem explicitamente com o nome da categoria.
        const matchesCat =
          normalizeSearch(comboCat) === normalizeSearch(categoryFilter) ||
          (combo.categoryId && combo.categoryId === categoryFilter);
        if (!matchesCat) return false;
      }
    }

    if (term) {
      const matchesName = normalizeSearch(combo.name).includes(term);
      const matchesDesc = normalizeSearch(combo.description).includes(term);
      const matchesCat = normalizeSearch(comboCat).includes(term);
      if (!matchesName && !matchesDesc && !matchesCat) {
        return false;
      }
    }

    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    switch (options.sortBy) {
      case 'name_asc':
        return a.name.localeCompare(b.name, 'pt-BR');
      case 'name_desc':
        return b.name.localeCompare(a.name, 'pt-BR');
      case 'cmv_desc': {
        const cmvA = getComboCmv ? getComboCmv(a) : 0;
        const cmvB = getComboCmv ? getComboCmv(b) : 0;
        if (cmvB !== cmvA) return cmvB - cmvA;
        return a.name.localeCompare(b.name, 'pt-BR');
      }
      case 'cmv_asc': {
        const cmvA = getComboCmv ? getComboCmv(a) : 0;
        const cmvB = getComboCmv ? getComboCmv(b) : 0;
        if (cmvA !== cmvB) return cmvA - cmvB;
        return a.name.localeCompare(b.name, 'pt-BR');
      }
      case 'default':
      default:
        return (a.order ?? 999) - (b.order ?? 999);
    }
  });

  return sorted;
}

export function resolveAvailableCategoryFilterOptions(params: {
  tab: CatalogTabKey;
  menuCategories: MenuCategory[];
  comboCategories: string[];
  entries: CatalogProductEntry[];
}): Array<{ value: string; label: string }> {
  const { tab, menuCategories, comboCategories, entries } = params;

  if (tab === 'combos') {
    const unique = Array.from(
      new Set((comboCategories || []).map((c) => c.trim()).filter(Boolean))
    );
    return unique.map((name) => ({ value: name, label: name }));
  }

  const opts: Array<{ value: string; label: string }> = [];
  const seenValues = new Set<string>();

  const sortedMenu = [...(menuCategories || [])].sort((a, b) => a.order - b.order);
  for (const cat of sortedMenu) {
    if (!seenValues.has(cat.id)) {
      seenValues.add(cat.id);
      opts.push({ value: cat.id, label: cat.name });
    }
  }

  const hasUncategorized = (entries || []).some(
    (e) => e.resolved.category.matchedBy === 'missing'
  );
  if (hasUncategorized && !seenValues.has('Sem Categoria')) {
    opts.push({ value: 'Sem Categoria', label: 'Sem Categoria' });
  }

  return opts;
}

// ============================================================================
// Helpers puros para a tela de Seleção de Lojas
// ============================================================================

export type StoreSelectionViewState = 'loading' | 'error' | 'empty' | 'ready';

export function resolveStoreSelectionState(params: {
  storesCount: number;
  isLoading?: boolean;
  error?: string | null;
}): StoreSelectionViewState {
  if (params.isLoading) return 'loading';
  if (params.error && params.error.trim().length > 0) return 'error';
  if (params.storesCount <= 0) return 'empty';
  return 'ready';
}

export function getStoreInitials(name: string | undefined | null): string {
  const cleaned = (name || '').trim();
  if (!cleaned) return 'LJ';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}
