import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { MemoryRouter, Routes, Route, useParams, useLocation } from 'react-router-dom';
import {
  OFFICIAL_MENU_SECTIONS,
  OFFICIAL_TAB_TITLES,
  STORES_LIST_PATH,
  isValidStoreIdFormat,
  buildStoreRoutePath,
  resolveRouteFromTab,
  parseStoreRoute,
  canAccessStore,
  canAccessTab,
  isUserSystemAdmin,
  getDocumentTitle,
} from '../routes/appRoutes';
import { migrateSavedMenuSections } from '../components/pricing/pricingNavigation';

const readFile = (relPath: string): string =>
  fs.readFileSync(path.join(process.cwd(), relPath), 'utf8');

const TENANT_STORES = [
  { id: 'store-alpha', name: 'Burger Alpha' },
  { id: 'store_beta-2', name: 'Burger Beta' },
];

test('Etapa 2 (1-2) — BrowserRouter envolvido em index.tsx e URL é fonte da verdade em App.tsx', () => {
  const indexSrc = readFile('index.tsx');
  const appSrc = readFile('App.tsx');

  assert.match(indexSrc, /import \{ BrowserRouter \} from 'react-router-dom';/);
  assert.match(indexSrc, /<BrowserRouter>/);
  assert.match(indexSrc, /<\/BrowserRouter>/);

  assert.match(appSrc, /<Routes>/);
  assert.match(appSrc, /path=\{STORES_LIST_PATH\}/);
  assert.match(appSrc, /path="\/loja\/:storeId\/\*"/);
  assert.match(appSrc, /parseStoreRoute\(storeId, rawSubPath, location\.search\)/);
  assert.equal(/const \[activeTab, setActiveTab\] = useState/.test(appSrc), false);
});

test('Etapa 2 (3) — Menu lateral possui exatamente 6 seções oficiais sem itens duplicados', () => {
  assert.equal(OFFICIAL_MENU_SECTIONS.length, 6);
  assert.deepEqual(
    OFFICIAL_MENU_SECTIONS.map((s) => s.title),
    [
      'INÍCIO',
      'PRECIFICAÇÃO E CARDÁPIO',
      'VENDAS E OFERTAS',
      'RESULTADOS',
      'OPERAÇÃO',
      'SISTEMA',
    ]
  );

  const allIds = OFFICIAL_MENU_SECTIONS.flatMap((s) => s.ids);
  const uniqueIds = new Set(allIds);
  assert.equal(allIds.length, uniqueIds.size, 'Menu contém IDs duplicados');
  assert.equal(uniqueIds.has('products'), false, 'products não deve aparecer como item isolado');
  assert.equal(uniqueIds.has('combos'), false, 'combos não deve aparecer como item isolado');
  assert.ok(uniqueIds.has('store-settings'), 'Configurações da Loja deve estar em SISTEMA');
  assert.ok(uniqueIds.has('backup-system'), 'Backup do Sistema deve estar em SISTEMA');

  const sidebarSrc = readFile('components/Sidebar.tsx');
  for (const sec of OFFICIAL_MENU_SECTIONS) {
    assert.ok(sidebarSrc.includes(`title: '${sec.title}'`), `Seção ${sec.title} ausente em Sidebar.tsx`);
  }
  assert.match(sidebarSrc, /Trocar Loja/);
  assert.match(sidebarSrc, /Sair da Conta/);
});

test('Etapa 2 (4-5) — Todas as rotas canônicas e buildStoreRoutePath funcionam corretamente', () => {
  const expected: Array<[string, string, string?, string?]> = [
    ['dashboard', 'dashboard'],
    ['cardapio', 'catalog-central'],
    ['insumos', 'ingredients'],
    ['precificacao', 'pricing', 'products'],
    ['precificacao/combos', 'pricing', 'combos'],
    ['precificacao/buffet', 'buffet-simulator'],
    ['vendas/importar', 'sales-import', undefined, 'paste'],
    ['vendas/brendi', 'sales-import', undefined, 'brendi'],
    ['vendas/ofertas', 'smart-offers'],
    ['vendas/simulador', 'smart-simulator'],
    ['vendas/calculadora', 'calculator'],
    ['resultados/faturamento', 'billing'],
    ['resultados/lucro', 'profit'],
    ['resultados/ponto-equilibrio', 'break-even'],
    ['resultados/xande', 'xande-report'],
    ['resultados/dna', 'dna'],
    ['operacao/despesas', 'expenses'],
    ['operacao/custos-variaveis', 'variable-costs'],
    ['operacao/recebiveis', 'accounts-receivable'],
    ['operacao/compras', 'purchase-entry'],
    ['operacao/lista-compras', 'shopping-list'],
    ['operacao/colaboradores', 'collaborators'],
    ['operacao/categorias', 'categories'],
    ['sistema/integracoes', 'integrations'],
    ['sistema/configuracoes', 'store-settings'],
    ['sistema/ajuda', 'help'],
    ['sistema/plano', 'my-plan'],
    ['sistema/planos', 'plans'],
    ['sistema/backup', 'backup-system'],
  ];

  for (const [slug, tab, pricingSection, salesSubTab] of expected) {
    const parsed = parseStoreRoute('store-alpha', slug);
    assert.equal(parsed.isUnknown, false, `Rota ${slug} deveria ser conhecida`);
    assert.equal(parsed.canonicalRedirectPath, undefined, `Rota canônica ${slug} não deve redirecionar`);
    assert.equal(parsed.tab, tab, `tab incorreta para ${slug}`);
    if (pricingSection) {
      assert.equal(parsed.pricingSection, pricingSection, `pricingSection incorreta para ${slug}`);
    }
    if (salesSubTab) {
      assert.equal(parsed.salesSubTab, salesSubTab, `salesSubTab incorreta para ${slug}`);
    }
  }

  assert.equal(buildStoreRoutePath('store-alpha', 'dashboard'), '/loja/store-alpha/dashboard');
  assert.equal(
    buildStoreRoutePath('store-alpha', 'precificacao/combos', { comboId: 'c-42' }),
    '/loja/store-alpha/precificacao/combos?comboId=c-42'
  );
});

test('Etapa 2 (6-9) — Redirecionamentos legados (products, combos, revenue, vendas, cfi) preservam destino e comboId', () => {
  assert.equal(
    parseStoreRoute('store-alpha', 'products').canonicalRedirectPath,
    '/loja/store-alpha/cardapio'
  );
  assert.equal(
    parseStoreRoute('store-alpha', 'combos').canonicalRedirectPath,
    '/loja/store-alpha/precificacao/combos'
  );
  const legacyComboWithId = parseStoreRoute('store-alpha', 'combos', '?comboId=combo-99');
  assert.equal(
    legacyComboWithId.canonicalRedirectPath,
    '/loja/store-alpha/precificacao/combos?comboId=combo-99'
  );
  assert.equal(legacyComboWithId.comboId, 'combo-99');

  const paramComboRoute = parseStoreRoute('store-alpha', 'precificacao/combos/combo-xyz');
  assert.equal(paramComboRoute.comboId, 'combo-xyz');
  assert.equal(
    paramComboRoute.canonicalRedirectPath,
    '/loja/store-alpha/precificacao/combos?comboId=combo-xyz'
  );

  assert.equal(
    parseStoreRoute('store-alpha', 'revenue').canonicalRedirectPath,
    '/loja/store-alpha/resultados/faturamento'
  );
  assert.equal(
    parseStoreRoute('store-alpha', 'vendas').canonicalRedirectPath,
    '/loja/store-alpha/vendas/importar'
  );
  assert.equal(
    parseStoreRoute('store-alpha', 'resultados/cfi').canonicalRedirectPath,
    '/loja/store-alpha/resultados/dna'
  );
  assert.equal(
    parseStoreRoute('store-alpha', 'precificacao/categorias').canonicalRedirectPath,
    '/loja/store-alpha/operacao/categorias'
  );

  // resolveRouteFromTab mantém compatibilidade com change-tab legado
  assert.equal(
    resolveRouteFromTab('store-alpha', 'products'),
    '/loja/store-alpha/cardapio'
  );
  assert.equal(
    resolveRouteFromTab('store-alpha', 'combos', undefined, 'c-12'),
    '/loja/store-alpha/precificacao/combos?comboId=c-12'
  );
  assert.equal(
    resolveRouteFromTab('store-alpha', 'pricing', 'combos', 'c-77'),
    '/loja/store-alpha/precificacao/combos?comboId=c-77'
  );
  assert.equal(
    resolveRouteFromTab('store-alpha', 'revenue'),
    '/loja/store-alpha/resultados/faturamento'
  );
  assert.equal(
    resolveRouteFromTab('store-alpha', 'sales-import', 'brendi'),
    '/loja/store-alpha/vendas/brendi'
  );
});

test('Etapa 2 (10-12) — Segurança multi-tenant: validação de storeId e bloqueio de loja não autorizada', () => {
  assert.equal(isValidStoreIdFormat('store-alpha'), true);
  assert.equal(isValidStoreIdFormat('store_beta-2'), true);
  assert.equal(isValidStoreIdFormat(''), false);
  assert.equal(isValidStoreIdFormat('../other'), false);
  assert.equal(isValidStoreIdFormat('store/evil'), false);
  assert.equal(isValidStoreIdFormat('a'.repeat(129)), false);
  assert.equal(isValidStoreIdFormat(null), false);

  assert.equal(canAccessStore('store-alpha', TENANT_STORES), true);
  assert.equal(canAccessStore('store_beta-2', TENANT_STORES), true);
  assert.equal(canAccessStore('store-other-tenant', TENANT_STORES), false);
  assert.equal(canAccessStore('store-alpha', []), false);
  assert.equal(canAccessStore('../store-alpha', TENANT_STORES), false);

  // StoreRouteEntry não monta AppProvider quando loja não pertence ao tenant
  const appSrc = readFile('App.tsx');
  assert.match(appSrc, /const isAuthorizedStore = storesLoaded && canAccessStore\(storeId, stores\);/);
  assert.match(appSrc, /if \(!isAuthorizedStore \|\| !storeId\)/);
  assert.match(appSrc, /Loja não encontrada ou sem permissão/);
});

test('Etapa 2 (13-14) — Guarda admin-only para Backup do Sistema e separação Trocar Loja / Sair', () => {
  assert.equal(isUserSystemAdmin({ role: 'admin', email: 'a@b.com' }), true);
  assert.equal(isUserSystemAdmin({ role: 'client', email: 'espacocarreiro@gmail.com' }), true);
  assert.equal(isUserSystemAdmin({ role: 'client', email: 'cliente@loja.com' }), false);
  assert.equal(isUserSystemAdmin(null, 'cliente@loja.com'), false);

  assert.equal(canAccessTab('backup-system', { role: 'admin', email: 'a@b.com' }), true);
  assert.equal(canAccessTab('backup-system', { role: 'client', email: 'cliente@loja.com' }), false);
  assert.equal(canAccessTab('dashboard', { role: 'client', email: 'cliente@loja.com' }), true);
  assert.equal(canAccessTab('store-settings', { role: 'client', email: 'cliente@loja.com' }), true);

  const appSrc = readFile('App.tsx');
  assert.match(appSrc, /if \(!canAccessTab\(activeTab, profile, user\?\.email\)\)/);
  assert.match(appSrc, /Acesso Restrito/);
  assert.match(appSrc, /onLogout=\{onSwitchStore\}/);
  assert.match(appSrc, /onSignOut=\{\(\) => signOut\(\)\}/);
});

test('Etapa 2 (15-16) — Rota desconhecida cai em fallback seguro e MemoryRouter resolve deep links (simulando F5)', () => {
  const unknown = parseStoreRoute('store-alpha', 'rota/que/nao/existe');
  assert.equal(unknown.isUnknown, true);
  assert.equal(unknown.tab, 'dashboard');
  assert.equal(unknown.canonicalRedirectPath, '/loja/store-alpha/dashboard');

  const Probe: React.FC = () => {
    const params = useParams();
    const loc = useLocation();
    const parsed = parseStoreRoute(params.storeId || '', params['*'] || '', loc.search);
    return React.createElement(
      'div',
      null,
      `${parsed.storeId}|${parsed.tab}|${parsed.pricingSection}|${parsed.comboId || ''}|${parsed.salesSubTab}`
    );
  };

  const comboDeepLinkHtml = ReactDOMServer.renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: ['/loja/store-alpha/precificacao/combos?comboId=cb-9'] },
      React.createElement(
        Routes,
        null,
        React.createElement(Route, { path: '/loja/:storeId/*', element: React.createElement(Probe) })
      )
    )
  );
  assert.ok(comboDeepLinkHtml.includes('store-alpha|pricing|combos|cb-9|paste'));

  const brendiDeepLinkHtml = ReactDOMServer.renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: ['/loja/store_beta-2/vendas/brendi'] },
      React.createElement(
        Routes,
        null,
        React.createElement(Route, { path: '/loja/:storeId/*', element: React.createElement(Probe) })
      )
    )
  );
  assert.ok(brendiDeepLinkHtml.includes('store_beta-2|sales-import|products||brendi'));
});

test('Etapa 2 (17-18) — Títulos dinâmicos (document.title) e reutilização única de StoreSettingsForm', () => {
  assert.equal(getDocumentTitle({ mode: 'auth' }), 'Entrar — Cardápio Blindado');
  assert.equal(getDocumentTitle({ mode: 'stores' }), 'Minhas Lojas — Cardápio Blindado');
  assert.equal(
    getDocumentTitle({ mode: 'store', tab: 'dashboard', storeName: 'Burger Alpha' }),
    'Dashboard · Burger Alpha — Cardápio Blindado'
  );
  assert.equal(
    getDocumentTitle({
      mode: 'store',
      tab: 'pricing',
      pricingSection: 'combos',
      storeName: 'Burger Alpha',
    }),
    'Precificação • Combos · Burger Alpha — Cardápio Blindado'
  );
  assert.equal(
    getDocumentTitle({
      mode: 'store',
      tab: 'sales-import',
      salesSubTab: 'brendi',
      storeName: 'Burger Alpha',
    }),
    'Brendi em Tempo Real · Burger Alpha — Cardápio Blindado'
  );
  assert.equal(OFFICIAL_TAB_TITLES.dna, 'CFI da Empresa');

  const storeSettingsPageSrc = readFile('pages/StoreSettings.tsx');
  const sidebarSrc = readFile('components/Sidebar.tsx');
  assert.match(storeSettingsPageSrc, /StoreSettingsForm/);
  assert.match(sidebarSrc, /setActiveTab\('store-settings'\)/);
  assert.equal(/Dados & Backup/.test(sidebarSrc), false, 'Modal duplicado deve ter sido removido da Sidebar');
});

test('Etapa 2 (19) — vercel.json mantém /api/* antes do SPA fallback e evita 404 em deep links', () => {
  const vercel = JSON.parse(readFile('vercel.json'));
  assert.ok(Array.isArray(vercel.rewrites));
  assert.equal(vercel.rewrites.length, 2);
  assert.equal(vercel.rewrites[0].source, '/api/:path*');
  assert.equal(vercel.rewrites[0].destination, '/api');
  assert.equal(vercel.rewrites[1].destination, '/index.html');
  assert.match(vercel.rewrites[1].source, /api/);

  const apiRegex = /^\/((?!api(?:\/|$)).*)$/;
  assert.equal(apiRegex.test('/api/brendi-webhook'), false);
  assert.equal(apiRegex.test('/api/create-payment'), false);
  assert.equal(apiRegex.test('/loja/123/dashboard'), true);
  assert.equal(apiRegex.test('/lojas'), true);
});

test('Etapa 2 (20) — Migração de menu salvo adiciona store-settings e mantém ausência de termos proibidos', () => {
  const oldSaved = [
    { title: 'MINHA VISÃO', ids: ['dashboard', 'products', 'combos'] },
    { title: 'FINANCEIRO', ids: ['billing', 'profit', 'expenses'] },
  ];
  const validIds = OFFICIAL_MENU_SECTIONS.flatMap((s) => s.ids);
  const migrated = migrateSavedMenuSections(oldSaved, validIds, OFFICIAL_MENU_SECTIONS);
  const flat = migrated.flatMap((s) => s.ids);
  assert.ok(flat.includes('catalog-central'));
  assert.ok(flat.includes('pricing'));
  assert.ok(flat.includes('store-settings'));
  assert.equal(flat.includes('products'), false);
  assert.equal(flat.includes('combos'), false);

  const etapa2Files = [
    'routes/appRoutes.ts',
    'components/settings/StoreSettingsForm.tsx',
    'pages/StoreSettings.tsx',
    'components/Sidebar.tsx',
    'App.tsx',
  ];
  for (const rel of etapa2Files) {
    const content = readFile(rel);
    assert.equal(/dna do lucro/i.test(content), false, `Termo proibido em ${rel}`);
    assert.equal(/\bmagno\b/i.test(content), false, `Termo proibido em ${rel}`);
  }
});
