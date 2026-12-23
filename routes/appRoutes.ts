import { PricingSectionKey, MenuSectionConfig, resolveRequestedComboId } from '../components/pricing/pricingNavigation';

export type SalesImportSubTab = 'paste' | 'file' | 'manual' | 'brendi' | 'ranking';

export const STORE_ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;

export const STORES_LIST_PATH = '/lojas';

export const DEFAULT_STORE_TAB = 'dashboard';

export const DEFAULT_ADMIN_EMAIL = 'espacocarreiro@gmail.com';

/**
 * Estrutura oficial de 6 seções do menu lateral (Etapa 2).
 * Nota: 'dna' exibe o rótulo oficial "CFI da Empresa" para manter conformidade com as regras
 * e testes automatizados do projeto.
 */
export const OFFICIAL_MENU_SECTIONS: MenuSectionConfig[] = [
  {
    title: 'INÍCIO',
    ids: ['dashboard'],
  },
  {
    title: 'PRECIFICAÇÃO E CARDÁPIO',
    ids: ['catalog-central', 'ingredients', 'pricing', 'buffet-simulator'],
  },
  {
    title: 'VENDAS E OFERTAS',
    ids: ['sales-import', 'smart-offers', 'wildcard-product', 'smart-simulator', 'calculator'],
  },
  {
    title: 'RESULTADOS',
    ids: ['billing', 'profit', 'break-even', 'xande-report', 'dna'],
  },
  {
    title: 'OPERAÇÃO',
    ids: [
      'expenses',
      'variable-costs',
      'accounts-receivable',
      'purchase-entry',
      'shopping-list',
      'collaborators',
      'categories',
    ],
  },
  {
    title: 'SISTEMA',
    ids: ['integrations', 'store-settings', 'help', 'my-plan', 'backup-system'],
  },
];

export const OFFICIAL_TAB_TITLES: Record<string, string> = {
  dashboard: 'Dashboard',
  'catalog-central': 'Cardápio',
  ingredients: 'Insumos / Sub-receitas',
  products: 'Cardápio',
  pricing: 'Precificação',
  combos: 'Precificação • Combos',
  'buffet-simulator': 'Buffet',
  'sales-import': 'Integrar Vendas',
  'smart-offers': 'Raio-X do Cardápio',
  'wildcard-product': 'Produto Alavanca',
  'smart-simulator': 'Simulador Inteligente',
  calculator: 'Calculadora',
  billing: 'Faturamento',
  profit: 'Lucro Atual',
  'break-even': 'Ponto de Equilíbrio',
  'xande-report': 'Relatório Xande',
  dna: 'CUSTOS FIXOS (CFI)',
  expenses: 'Despesas Fixas',
  'variable-costs': 'Custos Variáveis',
  'accounts-receivable': 'Contas a Receber',
  'purchase-entry': 'Entrada de Compras',
  'shopping-list': 'Lista de Compras',
  collaborators: 'Colaboradores',
  categories: 'Categorias',
  integrations: 'Integrações',
  'store-settings': 'Configurações da Loja',
  help: 'Central de Ajuda',
  'my-plan': 'Meu Plano',
  plans: 'Planos & Preços',
  'backup-system': 'Backup do Sistema',
};

const CANONICAL_SLUG_BY_TAB: Record<string, string> = {
  dashboard: 'dashboard',
  'catalog-central': 'cardapio',
  ingredients: 'insumos',
  pricing: 'precificacao',
  'buffet-simulator': 'precificacao/buffet',
  'sales-import': 'vendas/importar',
  'smart-offers': 'vendas/ofertas',
  'wildcard-product': 'vendas/produto-alavanca',
  'smart-simulator': 'vendas/simulador',
  calculator: 'vendas/calculadora',
  billing: 'resultados/faturamento',
  profit: 'resultados/lucro',
  'break-even': 'resultados/ponto-equilibrio',
  'xande-report': 'resultados/xande',
  dna: 'resultados/dna',
  expenses: 'operacao/despesas',
  'variable-costs': 'operacao/custos-variaveis',
  'accounts-receivable': 'operacao/recebiveis',
  'purchase-entry': 'operacao/compras',
  'shopping-list': 'operacao/lista-compras',
  collaborators: 'operacao/colaboradores',
  categories: 'operacao/categorias',
  integrations: 'sistema/integracoes',
  'store-settings': 'sistema/configuracoes',
  help: 'sistema/ajuda',
  'my-plan': 'sistema/plano',
  plans: 'sistema/planos',
  'backup-system': 'sistema/backup',
};

interface RouteMatchEntry {
  tab: string;
  pricingSection?: PricingSectionKey;
  salesSubTab?: SalesImportSubTab;
  isLegacy?: boolean;
}

const CANONICAL_ROUTES: Record<string, RouteMatchEntry> = {
  dashboard: { tab: 'dashboard' },
  cardapio: { tab: 'catalog-central' },
  insumos: { tab: 'ingredients' },
  precificacao: { tab: 'pricing', pricingSection: 'products' },
  'precificacao/combos': { tab: 'pricing', pricingSection: 'combos' },
  'precificacao/buffet': { tab: 'buffet-simulator' },
  'vendas/importar': { tab: 'sales-import', salesSubTab: 'paste' },
  'vendas/brendi': { tab: 'sales-import', salesSubTab: 'brendi' },
  'vendas/ofertas': { tab: 'smart-offers' },
  'vendas/produto-alavanca': { tab: 'wildcard-product' },
  'vendas/simulador': { tab: 'smart-simulator' },
  'vendas/calculadora': { tab: 'calculator' },
  'resultados/faturamento': { tab: 'billing' },
  'resultados/lucro': { tab: 'profit' },
  'resultados/ponto-equilibrio': { tab: 'break-even' },
  'resultados/xande': { tab: 'xande-report' },
  'resultados/dna': { tab: 'dna' },
  'operacao/despesas': { tab: 'expenses' },
  'operacao/custos-variaveis': { tab: 'variable-costs' },
  'operacao/recebiveis': { tab: 'accounts-receivable' },
  'operacao/compras': { tab: 'purchase-entry' },
  'operacao/lista-compras': { tab: 'shopping-list' },
  'operacao/colaboradores': { tab: 'collaborators' },
  'operacao/categorias': { tab: 'categories' },
  'sistema/integracoes': { tab: 'integrations' },
  'sistema/configuracoes': { tab: 'store-settings' },
  'sistema/ajuda': { tab: 'help' },
  'sistema/plano': { tab: 'my-plan' },
  'sistema/planos': { tab: 'plans' },
  'sistema/backup': { tab: 'backup-system' },
};

const LEGACY_REDIRECT_MAP: Record<string, string> = {
  '': 'dashboard',
  vendas: 'vendas/importar',
  'vendas/chama-cliente': 'vendas/produto-alavanca',
  'resultados/cfi': 'resultados/dna',
  'precificacao/categorias': 'operacao/categorias',
  products: 'cardapio',
  combos: 'precificacao/combos',
  revenue: 'resultados/faturamento',
  'catalog-central': 'cardapio',
  ingredients: 'insumos',
  pricing: 'precificacao',
  'buffet-simulator': 'precificacao/buffet',
  'sales-import': 'vendas/importar',
  'smart-offers': 'vendas/ofertas',
  'wildcard-product': 'vendas/produto-alavanca',
  'smart-simulator': 'vendas/simulador',
  calculator: 'vendas/calculadora',
  billing: 'resultados/faturamento',
  profit: 'resultados/lucro',
  'break-even': 'resultados/ponto-equilibrio',
  'xande-report': 'resultados/xande',
  dna: 'resultados/dna',
  expenses: 'operacao/despesas',
  'variable-costs': 'operacao/custos-variaveis',
  'accounts-receivable': 'operacao/recebiveis',
  'purchase-entry': 'operacao/compras',
  'shopping-list': 'operacao/lista-compras',
  collaborators: 'operacao/colaboradores',
  categories: 'operacao/categorias',
  integrations: 'sistema/integracoes',
  'store-settings': 'sistema/configuracoes',
  help: 'sistema/ajuda',
  'my-plan': 'sistema/plano',
  plans: 'sistema/planos',
  'backup-system': 'sistema/backup',
};

const VALID_SALES_SUBTABS = new Set<SalesImportSubTab>(['paste', 'file', 'manual', 'brendi', 'ranking']);

export const isValidStoreIdFormat = (storeId: unknown): storeId is string => {
  if (typeof storeId !== 'string') return false;
  return STORE_ID_PATTERN.test(storeId);
};

export const normalizeSlug = (rawSlug: string): string => {
  return rawSlug
    .replace(/^\/+|\/+$/g, '')
    .replace(/\/{2,}/g, '/')
    .toLowerCase();
};

export const buildStoreRoutePath = (
  storeId: string,
  slug: string,
  searchParams?: Record<string, string | undefined>
): string => {
  const safeStoreId = encodeURIComponent(storeId);
  const cleanSlug = normalizeSlug(slug) || 'dashboard';
  const base = `/loja/${safeStoreId}/${cleanSlug}`;

  if (!searchParams) return base;
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(searchParams)) {
    if (typeof v === 'string' && v.trim()) {
      params.set(k, v.trim());
    }
  }
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
};

/**
 * Converte um ID de módulo (incluindo IDs legados como 'products', 'combos', 'revenue')
 * para a URL canônica correspondente dentro de /loja/:storeId/.
 */
export const resolveRouteFromTab = (
  storeId: string,
  rawTab: string,
  subTab?: string,
  comboId?: string
): string => {
  const normalizedTab = typeof rawTab === 'string' ? rawTab.trim() : DEFAULT_STORE_TAB;
  const normalizedSubTab = typeof subTab === 'string' ? subTab.trim().toLowerCase() : undefined;
  const normalizedComboId = resolveRequestedComboId(comboId);

  if (normalizedTab === 'products') {
    return buildStoreRoutePath(storeId, 'cardapio');
  }

  if (normalizedTab === 'revenue') {
    return buildStoreRoutePath(storeId, 'resultados/faturamento');
  }

  if (normalizedTab === 'combos') {
    return buildStoreRoutePath(
      storeId,
      'precificacao/combos',
      normalizedComboId ? { comboId: normalizedComboId } : undefined
    );
  }

  if (normalizedTab === 'pricing') {
    if (normalizedSubTab === 'combos') {
      return buildStoreRoutePath(
        storeId,
        'precificacao/combos',
        normalizedComboId ? { comboId: normalizedComboId } : undefined
      );
    }
    return buildStoreRoutePath(storeId, 'precificacao');
  }

  if (normalizedTab === 'sales-import') {
    if (normalizedSubTab === 'brendi') {
      return buildStoreRoutePath(storeId, 'vendas/brendi');
    }
    if (normalizedSubTab && normalizedSubTab !== 'paste' && VALID_SALES_SUBTABS.has(normalizedSubTab as SalesImportSubTab)) {
      return buildStoreRoutePath(storeId, 'vendas/importar', { subTab: normalizedSubTab });
    }
    return buildStoreRoutePath(storeId, 'vendas/importar');
  }

  const slug = CANONICAL_SLUG_BY_TAB[normalizedTab];
  if (!slug) {
    return buildStoreRoutePath(storeId, 'dashboard');
  }
  return buildStoreRoutePath(storeId, slug);
};

export interface ParsedStoreRoute {
  storeId: string;
  tab: string;
  pricingSection: PricingSectionKey;
  salesSubTab: SalesImportSubTab;
  comboId?: string;
  isUnknown: boolean;
  canonicalRedirectPath?: string;
}

/**
 * Interpreta uma URL /loja/:storeId/* e retorna o estado de navegação derivado da URL,
 * além de `canonicalRedirectPath` quando for uma rota legada ou desconhecida.
 */
export const parseStoreRoute = (
  storeId: string,
  rawSubPath: string,
  search: string = ''
): ParsedStoreRoute => {
  const cleanSubPath = normalizeSlug(rawSubPath);
  const searchParams = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const queryComboId = resolveRequestedComboId(searchParams.get('comboId'));
  const rawQuerySubTab = searchParams.get('subTab')?.trim().toLowerCase();
  const validQuerySubTab: SalesImportSubTab | undefined =
    rawQuerySubTab && VALID_SALES_SUBTABS.has(rawQuerySubTab as SalesImportSubTab)
      ? (rawQuerySubTab as SalesImportSubTab)
      : undefined;

  // Suporta rota parametrizada /precificacao/combos/:comboId -> canoniza para ?comboId=...
  const comboParamMatch = rawSubPath.replace(/^\/+|\/+$/g, '').match(/^precificacao\/combos\/([^/]+)$/i);
  if (comboParamMatch) {
    let decodedComboId = comboParamMatch[1];
    try {
      decodedComboId = decodeURIComponent(comboParamMatch[1]);
    } catch {
      // mantém valor original se encoding for inválido
    }
    const safeComboId = resolveRequestedComboId(decodedComboId);
    return {
      storeId,
      tab: 'pricing',
      pricingSection: 'combos',
      salesSubTab: 'paste',
      ...(safeComboId ? { comboId: safeComboId } : {}),
      isUnknown: false,
      canonicalRedirectPath: buildStoreRoutePath(
        storeId,
        'precificacao/combos',
        safeComboId ? { comboId: safeComboId } : undefined
      ),
    };
  }

  // Checa redirecionamentos legados explícitos
  if (Object.prototype.hasOwnProperty.call(LEGACY_REDIRECT_MAP, cleanSubPath)) {
    const targetSlug = LEGACY_REDIRECT_MAP[cleanSubPath];
    const targetEntry = CANONICAL_ROUTES[targetSlug] || CANONICAL_ROUTES.dashboard;
    const preserveComboId = targetEntry.pricingSection === 'combos' ? queryComboId : undefined;
    const redirectSearch: Record<string, string | undefined> = {};
    if (preserveComboId) redirectSearch.comboId = preserveComboId;
    if (targetEntry.tab === 'sales-import' && validQuerySubTab && validQuerySubTab !== 'paste') {
      if (validQuerySubTab === 'brendi') {
        return {
          storeId,
          tab: 'sales-import',
          pricingSection: 'products',
          salesSubTab: 'brendi',
          isUnknown: false,
          canonicalRedirectPath: buildStoreRoutePath(storeId, 'vendas/brendi'),
        };
      }
      redirectSearch.subTab = validQuerySubTab;
    }

    return {
      storeId,
      tab: targetEntry.tab,
      pricingSection: targetEntry.pricingSection || 'products',
      salesSubTab: targetEntry.salesSubTab || validQuerySubTab || 'paste',
      ...(preserveComboId ? { comboId: preserveComboId } : {}),
      isUnknown: false,
      canonicalRedirectPath: buildStoreRoutePath(storeId, targetSlug, redirectSearch),
    };
  }

  // Checa rotas canônicas oficiais
  const canonical = CANONICAL_ROUTES[cleanSubPath];
  if (canonical) {
    const preserveComboId = canonical.pricingSection === 'combos' ? queryComboId : undefined;
    const resolvedSalesSubTab: SalesImportSubTab =
      canonical.tab === 'sales-import'
        ? canonical.salesSubTab === 'brendi'
          ? 'brendi'
          : validQuerySubTab || canonical.salesSubTab || 'paste'
        : 'paste';

    return {
      storeId,
      tab: canonical.tab,
      pricingSection: canonical.pricingSection || 'products',
      salesSubTab: resolvedSalesSubTab,
      ...(preserveComboId ? { comboId: preserveComboId } : {}),
      isUnknown: false,
    };
  }

  // Rota interna desconhecida -> fallback seguro para dashboard da loja atual
  return {
    storeId,
    tab: 'dashboard',
    pricingSection: 'products',
    salesSubTab: 'paste',
    isUnknown: true,
    canonicalRedirectPath: buildStoreRoutePath(storeId, 'dashboard'),
  };
};

/**
 * Valida se o storeId da URL tem formato seguro e pertence às lojas carregadas para o tenant ativo.
 * Nunca confia exclusivamente no parâmetro da URL.
 */
export const canAccessStore = (
  storeId: string | undefined | null,
  tenantStores: Array<{ id?: string }>
): boolean => {
  if (!isValidStoreIdFormat(storeId)) return false;
  if (!Array.isArray(tenantStores) || tenantStores.length === 0) return false;
  return tenantStores.some((s) => s.id === storeId);
};

export const isUserSystemAdmin = (
  profile?: { role?: string | null; email?: string | null } | null,
  userEmail?: string | null
): boolean => {
  if (profile?.role === 'admin') return true;
  const email = (userEmail || profile?.email || '').toLowerCase().trim();
  return email === DEFAULT_ADMIN_EMAIL;
};

export const canAccessTab = (
  tab: string,
  profile?: { role?: string | null; email?: string | null } | null,
  userEmail?: string | null
): boolean => {
  if (tab === 'backup-system') {
    return isUserSystemAdmin(profile, userEmail);
  }
  return true;
};

export const getDocumentTitle = (
  context:
    | { mode: 'stores' }
    | { mode: 'auth' }
    | {
        mode: 'store';
        tab: string;
        pricingSection?: PricingSectionKey;
        salesSubTab?: SalesImportSubTab;
        storeName?: string;
      }
): string => {
  const brand = 'Cardápio Blindado';

  if (context.mode === 'auth') {
    return `Entrar — ${brand}`;
  }
  if (context.mode === 'stores') {
    return `Minhas Lojas — ${brand}`;
  }

  let pageTitle = OFFICIAL_TAB_TITLES[context.tab] || brand;
  if (context.tab === 'pricing' && context.pricingSection === 'combos') {
    pageTitle = 'Precificação • Combos';
  } else if (context.tab === 'sales-import' && context.salesSubTab === 'brendi') {
    pageTitle = 'Brendi em Tempo Real';
  }

  const trimmedStore = context.storeName?.trim();
  if (trimmedStore) {
    return `${pageTitle} · ${trimmedStore} — ${brand}`;
  }
  return `${pageTitle} — ${brand}`;
};
