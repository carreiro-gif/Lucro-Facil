// Jornada guiada (Etapa 2A): apenas leitura do estado existente.
// Nenhum cálculo financeiro é feito aqui; a conclusão de cada etapa é
// detectada pela presença de dados já cadastrados pelo usuário.

export interface JourneyInput {
  expenses?: unknown[] | null;
  cfi?: { debitTax?: number; creditTax?: number; voucherTax?: number; tax?: number; royalties?: number; marketing?: number; profitMargin?: number } | null;
  ingredients?: unknown[] | null;
  products?: Array<{ ingredients?: unknown[] | null; fixedPriceStore?: number | null }> | null;
  monthlyRevenue?: unknown[] | null;
}

export interface JourneyStep {
  id: string;
  label: string;
  tab: string;
  done: boolean;
  detail: string;
  prerequisite: string;
  help: string;
}

const count = (list?: unknown[] | null) => (Array.isArray(list) ? list.length : 0);

export function computeGuidedJourney(input: JourneyInput): { steps: JourneyStep[]; progressPercent: number; nextStep: JourneyStep | null } {
  const expensesCount = count(input.expenses);
  const cfi = input.cfi || {};
  const hasCardTax = [cfi.debitTax, cfi.creditTax].some((v) => typeof v === 'number' && v > 0);
  const hasMargin = typeof cfi.profitMargin === 'number' && cfi.profitMargin > 0;
  const cfiConfigured = expensesCount > 0 && hasCardTax && hasMargin;
  const ingredientsCount = count(input.ingredients);
  const products = Array.isArray(input.products) ? input.products : [];
  const productsWithRecipe = products.filter((p) => count(p?.ingredients) > 0).length;
  const productsPriced = products.filter((p) => typeof p?.fixedPriceStore === 'number' && p.fixedPriceStore > 0).length;
  const revenueCount = count(input.monthlyRevenue);

  const steps: JourneyStep[] = [
    {
      id: 'expenses', label: 'Despesas', tab: 'expenses',
      done: expensesCount > 0,
      detail: expensesCount > 0 ? `${expensesCount} despesa(s) cadastrada(s)` : 'Nenhuma despesa cadastrada',
      prerequisite: 'Nenhum pré-requisito: é o ponto de partida.',
      help: 'Cadastre os custos fixos da loja (aluguel, equipe, energia). Eles alimentam o CFI e o ponto de equilíbrio.',
    },
    {
      id: 'cfi', label: 'CFI da Empresa', tab: 'dna',
      done: cfiConfigured,
      detail: cfiConfigured ? 'Taxas e margem configuradas' : 'Taxas ainda não configuradas',
      prerequisite: 'Despesas cadastradas ajudam o CFI a refletir seu custo fixo real.',
      help: 'Informe taxas de cartão, voucher, impostos e a margem desejada. Isso entra na formação de preço.',
    },
    {
      id: 'ingredients', label: 'Insumos', tab: 'ingredients',
      done: ingredientsCount > 0,
      detail: ingredientsCount > 0 ? `${ingredientsCount} insumo(s) cadastrado(s)` : 'Nenhum insumo cadastrado',
      prerequisite: 'Nenhum pré-requisito obrigatório.',
      help: 'Cadastre ingredientes e embalagens com preço de compra. Eles formam o custo de cada ficha técnica.',
    },
    {
      id: 'catalog', label: 'Cardápio', tab: 'catalog-central',
      done: products.length > 0 && productsWithRecipe > 0,
      detail: products.length === 0 ? 'Nenhum produto cadastrado' : `${productsWithRecipe} de ${products.length} produto(s) com ficha técnica`,
      prerequisite: 'Insumos cadastrados para montar as fichas técnicas.',
      help: 'Monte os produtos com suas fichas técnicas para o sistema conhecer o custo de cada item.',
    },
    {
      id: 'pricing', label: 'Precificação', tab: 'pricing',
      done: productsPriced > 0,
      detail: productsPriced > 0 ? `${productsPriced} produto(s) com preço de loja` : 'Nenhum preço de loja definido',
      prerequisite: 'Produtos com ficha técnica e CFI configurado.',
      help: 'Confira o preço sugerido por canal e defina o preço praticado na loja.',
    },
    {
      id: 'break-even', label: 'Equilíbrio', tab: 'break-even',
      done: expensesCount > 0 && revenueCount > 0,
      detail: revenueCount > 0 ? 'Faturamento registrado para acompanhar a meta' : 'Sem faturamento registrado ainda',
      prerequisite: 'Despesas cadastradas e faturamento registrado.',
      help: 'Veja quanto a loja precisa faturar para cobrir os custos e acompanhe a meta do mês.',
    },
  ];

  const doneCount = steps.filter((s) => s.done).length;
  return {
    steps,
    progressPercent: Math.round((doneCount / steps.length) * 100),
    nextStep: steps.find((s) => !s.done) || null,
  };
}
