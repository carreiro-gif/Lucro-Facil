export type SidebarSectionTitle =
  | 'VISÃO GERAL'
  | 'CARDÁPIO E PRECIFICAÇÃO'
  | 'FINANCEIRO E RESULTADOS'
  | 'OPERAÇÃO E COMPRAS'
  | 'FERRAMENTAS E SIMULAÇÕES'
  | 'INTEGRAÇÕES'
  | 'SUPORTE'
  | 'ADMINISTRATIVO'
  | 'ROTA_AUXILIAR';

export interface ModuleDefinition {
  id: string;
  routeTabId: string;
  sidebarLabel: string;
  appTabLabel: string;
  section: SidebarSectionTitle;
  file: string;
  inSidebar: boolean;
  adminOnly: boolean;
  whatIs: string;
  purpose: string;
  whyImportant: string;
  requiredFields: string[];
  howToUse: string[];
  practicalExample: string;
  commonErrors: string[];
  relatedModules: string[];
  completionCriteria: string[];
  relatedRuleIds: string[];
  legacyRouteAliases?: string[];
  legacyAliasNote?: string;
}

export const OFFICIAL_MODULES: ModuleDefinition[] = [
  {
    id: 'dashboard',
    routeTabId: 'dashboard',
    sidebarLabel: 'Dashboard',
    appTabLabel: 'Dashboard',
    section: 'VISÃO GERAL',
    file: 'pages/Dashboard.tsx',
    inSidebar: true,
    adminOnly: false,
    whatIs: 'Painel principal com o resumo financeiro e operacional da loja selecionada.',
    purpose: 'Reunir em uma tela os principais números do mês: faturamento, despesas fixas, CMV, margem de contribuição, ponto de equilíbrio e lucro operacional.',
    whyImportant: 'Permite identificar rapidamente se a loja está dando lucro, quanto falta para pagar as contas do mês e se existem cadastros incompletos.',
    requiredFields: [
      'Não exige cadastro próprio direto, mas depende de Faturamento, Despesas Fixas e Fichas Técnicas preenchidas para refletir a realidade.'
    ],
    howToUse: [
      'Selecione o mês de referência desejado.',
      'Compare o faturamento atual com o Ponto de Equilíbrio e com a meta mensal da loja.',
      'Observe os alertas de produtos sem ficha técnica ou itens com CMV elevado e navegue até os módulos correspondentes para corrigir.'
    ],
    practicalExample:
      'Ao abrir a loja no dia 15, você vê que já faturou R$ 18.000 de um Ponto de Equilíbrio de R$ 24.000 e que 2 lanches novos ainda estão sem ficha técnica.',
    commonErrors: [
      'Achar que o lucro está errado quando na verdade o faturamento do mês ou as despesas fixas jurídicas ainda não foram lançadas.',
      'Esquecer que vendas sem ficha técnica reduzem a cobertura do CMV Real.'
    ],
    relatedModules: ['billing', 'expenses', 'products', 'break-even', 'profit', 'sales-import'],
    completionCriteria: [
      'Loja com nome configurado, faturamento do mês presente, despesas fixas lançadas e indicadores oficiais calculados sem alertas críticos de cadastro vazio.'
    ],
    relatedRuleIds: ['cmv-real-vendas', 'margem-contribuicao', 'ponto-de-equilibrio', 'lucro-operacional']
  },
  {
    id: 'pricing',
    routeTabId: 'pricing',
    sidebarLabel: 'Preço de Venda',
    appTabLabel: 'Preço de Venda',
    section: 'CARDÁPIO E PRECIFICAÇÃO',
    file: 'pages/Pricing.tsx',
    inSidebar: true,
    adminOnly: false,
    whatIs: 'Calculadora automática de preço sugerido para loja física e marketplaces (iFood, PV CI, 99Food e Keeta).',
    purpose: 'Calcular quanto cobrar em cada canal de venda usando o Markup Inverso para proteger a margem de lucro desejada.',
    whyImportant: 'Evita o erro comum de somar porcentagens de comissão em cima do preço da loja e acabar vendendo com prejuízo nos aplicativos.',
    requiredFields: [
      'Produto cadastrado com Ficha Técnica (CMV > 0).',
      'CFI da Empresa configurado.',
      'Margem de lucro desejada (%) e taxas do canal (herdadas do CFI/platformConfig ou ajustadas por item).'
    ],
    howToUse: [
      'Verifique se o CFI da Empresa e as taxas dos aplicativos já estão configurados.',
      'Ajuste a margem desejada (%) por produto ou em lote.',
      'Se subsidiar frete (Entrega R$), Cupom Inteligente (CI R$) ou cupom próprio (Cupom R$), preencha os valores nas colunas correspondentes.',
      'Use o preço sugerido calculado para definir seu cardápio.'
    ],
    practicalExample:
      'Um burger com CMV de R$ 10,00, CFI de 30% e margem de 20% recebe PV Loja sugerido de R$ 20,00. No iFood com taxa total de 28,1% e R$ 5,00 de entrega embutida, o preço sugerido sobe para R$ 34,77.',
    commonErrors: [
      'Tentar editar o preço definitivo praticado (fixedPriceStore) nessa tela — para produtos existentes, a edição ocorre em Lucro Atual (Profit.tsx); para combos, em Combos (Combos.tsx) e Lucro Atual. A tela Ofertas Inteligentes apenas grava o preço inicial ao criar um novo produto âncora.',
      'Somar CFI % + Margem % acima de 100%, o que zera o cálculo por inviabilidade matemática.',
      'Calcular preço com produto ainda sem ficha técnica (CMV = 0).'
    ],
    relatedModules: ['products', 'dna', 'profit', 'combos', 'smart-offers'],
    completionCriteria: [
      'Produtos com ficha técnica possuindo margem meta definida e preços sugeridos válidos (> 0) nos canais utilizados pela loja.'
    ],
    relatedRuleIds: ['precificacao-loja', 'precificacao-marketplace', 'cfi-empresa']
  },
  {
    id: 'products',
    routeTabId: 'products',
    sidebarLabel: 'Ficha Técnica (CMV)',
    appTabLabel: 'Ficha Técnica (CMV)',
    section: 'CARDÁPIO E PRECIFICAÇÃO',
    file: 'pages/Products.tsx',
    inSidebar: true,
    adminOnly: false,
    whatIs: 'Cadastro central dos produtos do cardápio e suas receitas financeiras detalhadas.',
    purpose: 'Vincular cada ingrediente, sub-receita e embalagem com a quantidade exata usada em cada prato para calcular o CMV unitário real.',
    whyImportant: 'Sem ficha técnica completa, o sistema não sabe o custo real do prato, distorcendo preço de venda, combos e apuração real das vendas.',
    requiredFields: [
      'Nome do produto.',
      'Categoria do cardápio.',
      'Lista de ingredientes/insumos com quantidade exata na receita (na mesma unidade do insumo).'
    ],
    howToUse: [
      'Cadastre primeiro os insumos e embalagens em Insumos / Sub-receitas.',
      'Clique para criar um novo item, informe nome e categoria e adicione cada ingrediente com sua gramatura/unidade.',
      'Inclua também papel acoplado, caixa, saco kraft e sachês na receita.',
      'Caso precise padronizar um nome em todo o sistema (inclusive para casar com vendas da Brendi/planilha), use o botão dourado "Renomear Produtos".'
    ],
    practicalExample:
      'Para o "X-Bacon Clássico", adicione: 1 UN Pão Brioche, 160 G Blend Bovino, 30 G Cheddar, 40 G Bacon, 20 G Maionese da Casa e 1 UN Caixa + Papel.',
    commonErrors: [
      'Esquecer embalagens e descartáveis na receita, subestimando o CMV real.',
      'Cadastrar ingrediente em gramas e digitar quantidade como se fosse quilos (ou vice-versa).',
      'Deixar nome do produto diferente da integração Brendi sem usar "Renomear Produtos", causando itens não identificados nas vendas.'
    ],
    relatedModules: ['ingredients', 'categories', 'pricing', 'combos', 'profit', 'sales-import'],
    completionCriteria: [
      'Todos os produtos ativos do cardápio cadastrados com pelo menos 1 ingrediente e embalagens vinculadas (CMV > 0).'
    ],
    relatedRuleIds: ['cmv-tecnico', 'cmv-real-vendas', 'conversao-unidades']
  },
  {
    id: 'ingredients',
    routeTabId: 'ingredients',
    sidebarLabel: 'Insumos / Sub-receitas',
    appTabLabel: 'Insumos / Receitas',
    section: 'CARDÁPIO E PRECIFICAÇÃO',
    file: 'pages/Ingredients.tsx',
    inSidebar: true,
    adminOnly: false,
    whatIs: 'Cadastro de todas as matérias-primas, embalagens e preparos intermediários feitos na cozinha.',
    purpose: 'Armazenar preço de compra, quantidade da embalagem/rendimento, perda percentual e receitas de preparos internos (sub-receitas).',
    whyImportant: 'É a base de todo cálculo de CMV: qualquer erro de unidade ou perda aqui se propaga para todas as fichas técnicas e preços sugeridos.',
    requiredFields: [
      'Nome do insumo ou sub-receita.',
      'Unidade de medida (UN, G ou ML).',
      'Quantidade da embalagem (ou rendimento total da sub-receita).',
      'Preço de compra (para insumo simples) ou lista de sub-insumos (quando isSubRecipe estiver ativo).',
      'Perda percentual (%) quando houver quebra/descarte (0 se não houver).'
    ],
    howToUse: [
      'Escolha a unidade em que o ingrediente será usado nas receitas (ex.: G para carnes/queijos, ML para molhos/óleos, UN para pães/caixas).',
      'Se comprou um saco de 1 kg, cadastre 1000 na quantidade da embalagem com unidade G.',
      'Informe a perda percentual estimada (ex.: 20 para 20% de perda após limpeza/chapa).',
      'Para molhos e blends produzidos na casa, marque como Sub-receita e adicione os insumos que compõem o preparo.'
    ],
    practicalExample:
      'Bacon comprado em peça de 1 kg por R$ 40,00 com 20% de perda na fritura: Unidade = G, Quantidade Embalagem = 1000, Preço = 40,00, Perda % = 20. Custo real = R$ 0,05/G.',
    commonErrors: [
      'Digitar "1" na quantidade achando que o sistema converte KG para G automaticamente (a UI usa UN, G e ML sem conversão implícita).',
      'Digitar Fator de Correção (ex.: 1.25) no campo de Perda % em vez do percentual perdido (20).'
    ],
    relatedModules: ['products', 'categories', 'purchase-entry', 'shopping-list'],
    completionCriteria: [
      'Insumos principais, embalagens e sub-receitas da cozinha cadastrados com unidade compatível com a ficha técnica e preço atualizado.'
    ],
    relatedRuleIds: ['perda-percentual-rendimento', 'conversao-unidades', 'sub-receitas']
  },
  {
    id: 'combos',
    routeTabId: 'combos',
    sidebarLabel: 'Combos',
    appTabLabel: 'Combos',
    section: 'CARDÁPIO E PRECIFICAÇÃO',
    file: 'pages/Combos.tsx',
    inSidebar: true,
    adminOnly: false,
    whatIs: 'Módulo de montagem, precificação, auditoria de combos e configuração global das taxas de marketplace (platformConfig).',
    purpose: 'Somar o CMV dos itens do combo, sugerir o PV Loja mínimo (coluna PREÇO SUGERIDO), comparar com o preço praticado nos canais e centralizar na aba "Configurações de Marketplace" as taxas padrão globais de iFood, 99Food e Keeta.',
    whyImportant: 'Combos mal montados são a principal causa de prejuízo invisível no delivery; além da auditoria na tabela com alerta âmbar, a aba Configurações de Marketplace define as taxas globais usadas pelos aplicativos.',
    requiredFields: [
      'Nome do combo.',
      'Tipo do combo (fixed, boosted ou free_choice).',
      'Itens componentes (produtos com ficha técnica) e quantidade (ou freeChoiceCount no Escolha Livre).',
      'Margem de lucro desejada (%) do combo e custo de embalagem extra quando houver.',
      'Na aba Configurações de Marketplace: comissão %, pagamento online %, antecipação %, entrega padrão R$ e custo fixo CI R$ por aplicativo.'
    ],
    howToUse: [
      'Na aba Configurações de Marketplace dentro de Combos.tsx, configure as taxas globais padrão de iFood, 99Food e Keeta (platformConfig).',
      'Clique para criar um combo e selecione os produtos participantes.',
      'No modo Escolha Livre (free_choice), informe quantos itens o cliente pode escolher — o sistema soma automaticamente os mais caros para proteger sua margem.',
      'Confira a coluna PREÇO SUGERIDO logo após CMV COMBO e compare com o PV LOJA que você pretende cobrar.',
      'Se aparecer alerta âmbar abaixo do PV LOJA, reajuste o preço praticado ou troque acompanhamentos por itens de menor CMV.'
    ],
    practicalExample:
      'Combo com 1 Burger (CMV R$ 10) + 1 Fritas (CMV R$ 2) + 1 Refri (CMV R$ 2,50) + R$ 0,50 embalagem extra = CMV R$ 15,00. Com CFI 30% e margem 15%, Preço Sugerido = 15 / 0,55 = R$ 27,27.',
    commonErrors: [
      'Montar combo Escolha Livre usando a média dos itens em vez dos itens mais caros.',
      'Deixar PV LOJA (fixedPriceStore) menor que o PREÇO SUGERIDO ignorando o alerta âmbar.',
      'Procurar a configuração global de platformConfig em CFI da Empresa (Dna.tsx) em vez da aba Configurações de Marketplace em Combos.tsx.'
    ],
    relatedModules: ['products', 'pricing', 'smart-offers', 'dna', 'profit'],
    completionCriteria: [
      'Combos comerciais cadastrados com itens válidos, margem definida, taxas globais de marketplace parametrizadas e PV Loja revisado frente ao Preço Sugerido.'
    ],
    relatedRuleIds: ['combos', 'precificacao-marketplace', 'cfi-empresa']
  },
  {
    id: 'categories',
    routeTabId: 'categories',
    sidebarLabel: 'Categorias',
    appTabLabel: 'Categorias',
    section: 'CARDÁPIO E PRECIFICAÇÃO',
    file: 'pages/FinancialCategories.tsx',
    inSidebar: true,
    adminOnly: false,
    whatIs: 'Central de organização de Categorias Financeiras (despesas), Fornecedores e Categorias de Insumos.',
    purpose: 'Padronizar a classificação dos gastos da loja, parceiros de compra e grupos de matérias-primas.',
    whyImportant: 'Mantém relatórios, filtros de despesas e análises de estoque organizados por grupo.',
    requiredFields: [
      'Nome da categoria financeira, nome da categoria de insumo ou nome/contato do fornecedor conforme o bloco utilizado.'
    ],
    howToUse: [
      'Adicione categorias de despesas que façam sentido para sua operação além das padrão.',
      'Cadastre seus fornecedores recorrentes.',
      'Organize e reordene categorias de insumos para facilitar o controle de compras.'
    ],
    practicalExample:
      'Criar a categoria de insumos "Embalagens Delivery" e cadastrar seu fornecedor de descartáveis para acompanhar esse grupo separado de carnes.',
    commonErrors: [
      'Misturar categoria de despesa fixa com categoria de insumo.'
    ],
    relatedModules: ['expenses', 'ingredients', 'products', 'purchase-entry'],
    completionCriteria: [
      'Categorias essenciais e fornecedores principais organizados conforme necessidade da loja.'
    ],
    relatedRuleIds: ['separacao-juridica-fisica']
  },
  {
    id: 'smart-offers',
    routeTabId: 'smart-offers',
    sidebarLabel: 'Ofertas Inteligentes',
    appTabLabel: 'Ofertas de Margem',
    section: 'CARDÁPIO E PRECIFICAÇÃO',
    file: 'pages/SmartOffers.tsx',
    inSidebar: true,
    adminOnly: false,
    whatIs: 'Painel estratégico baseado nas 4 Listas do Cardápio e na Régua da Casa para criar promoções lucrativas.',
    purpose: 'Identificar Campeões de Venda, Produtos Parados, Produtos Gordos, Produtos Magros e Produtos Turbinados (Âncoras) para gerar Ofertas do Dia, Salva Margem, Bomba de Vendas e Chamariz.',
    whyImportant: 'Impede promoções que dão prejuízo e transforma acompanhamentos de alta margem em motores de lucro.',
    requiredFields: [
      'Produtos com ficha técnica, margem configurada e preço definitivo (fixedPriceStore) preenchido previamente em Lucro Atual.',
      'Marcação dos Campeões de Venda (isTopSeller) e Produtos Parados (isSlowMover) — manual ou automática via vendas.',
      'Cálculo da Régua da Casa e identificação de pelo menos um Produto Turbinado (isAnchor).'
    ],
    howToUse: [
      'Marque os campeões de venda ou importe vendas reais para seleção automática dos top 20%.',
      'Clique para calcular a Régua da Casa.',
      'Ative um item existente ou crie um novo Produto Turbinado (CMV < 30% e margem >= Régua + 10%); ao criar um novo âncora nesta tela, o preço sugerido inicial é gravado em fixedPriceStore.',
      'Escolha o tipo de oferta adequado (ex.: Salva Margem para Campeão Magro + Turbinado) e confira o preço direto ou quebrado.'
    ],
    practicalExample:
      'Um burger campeão com margem baixa (12%, abaixo da Régua de 18%) é combinado na Oferta Salva Margem com batata turbinada (margem 40%) para vender o conjunto com lucro preservado.',
    commonErrors: [
      'Usar Oferta Chamariz todos os dias em vez de apenas para inaugurações ou lançamentos pontuais.',
      'Esquecer de cadastrar Produtos Turbinados (fritas, bebidas, sobremesas).',
      'Tentar editar o fixedPriceStore de um produto já existente pelos cards de Ofertas Inteligentes (o botão de edição do card não possui ação vinculada; use Lucro Atual para editar preços definitivos de produtos).'
    ],
    relatedModules: ['products', 'combos', 'profit', 'sales-import'],
    completionCriteria: [
      'Campeões definidos, Régua da Casa calculada e pelo menos 1 Produto Turbinado (Âncora) identificado.'
    ],
    relatedRuleIds: ['quatro-listas', 'regua-da-casa', 'ofertas-inteligentes']
  },
  {
    id: 'buffet-simulator',
    routeTabId: 'buffet-simulator',
    sidebarLabel: 'Buffet & À Vontade',
    appTabLabel: 'À Vontade / Buffet',
    section: 'CARDÁPIO E PRECIFICAÇÃO',
    file: 'pages/BuffetSimulator.tsx',
    inSidebar: true,
    adminOnly: false,
    whatIs: 'Simulador especializado para operações de rodízio, buffet livre ("à vontade") e venda por quilo na balança.',
    purpose: 'Calcular o risco de perfis de consumo (inclusive grandes comedores e desperdício) no buffet livre e sugerir preço por kg e por 100g na balança.',
    whyImportant: 'Evita precificar rodízio ou buffet por quilo no chute sem considerar proteínas caras, desperdício no prato e estrutura fixa.',
    requiredFields: [
      'Na aba Buffet Livre: ingredientes servidos, custo por kg/un, dose média, preço de venda, perfis de consumo e % de quebra.',
      'Na aba Balança: itens por kg, CFI%, lucro desejado% e desperdício%.'
    ],
    howToUse: [
      'Escolha entre Buffet Livre / À Vontade ou Balança / Por Quilo.',
      'Carregue um modelo pronto ou cadastre os itens servidos com foco nas proteínas.',
      'Ajuste o % de desperdício, o CFI e a margem meta para visualizar o preço recomendado.'
    ],
    practicalExample:
      'Na balança, se o custo médio das cubas é R$ 22,00/kg, com CFI 37%, lucro 20% e desperdício 13% (divisor 0,30), o preço recomendado por kg é R$ 73,33 (R$ 7,33 a cada 100g).',
    commonErrors: [
      'Desconsiderar que na aba Balança e Buffet Livre existem sliders/campos locais de CFI que podem diferir do CFI salvo na empresa caso alterados manualmente.'
    ],
    relatedModules: ['dna', 'pricing', 'ingredients'],
    completionCriteria: [
      'Simulação salva ou validada quando a loja operar modelo de buffet livre, rodízio ou venda por quilo.'
    ],
    relatedRuleIds: ['cfi-empresa', 'precificacao-loja']
  },
  {
    id: 'billing',
    routeTabId: 'billing',
    sidebarLabel: 'Faturamento',
    appTabLabel: 'Faturamento',
    section: 'FINANCEIRO E RESULTADOS',
    file: 'pages/Billing.tsx',
    inSidebar: true,
    adminOnly: false,
    whatIs: 'Registro e histórico do faturamento mensal da loja.',
    purpose: 'Informar quanto a loja vendeu em cada mês (manualmente ou consolidado via vendas integradas) para alimentar o CFI, Dashboard e Ponto de Equilíbrio.',
    whyImportant: 'Sem o faturamento mensal, não é possível medir o peso percentual das despesas fixas (CFI%) nem comparar a meta de equilíbrio.',
    requiredFields: [
      'Mês de referência (YYYY-MM).',
      'Valor de faturamento bruto do mês (R$).'
    ],
    howToUse: [
      'Selecione ou adicione o mês desejado.',
      'Informe o faturamento mensal ou utilize os dados consolidados vindos de Integrar Vendas / Brendi.',
      'Mantenha os últimos meses preenchidos caso utilize o modo Média Histórica no CFI.'
    ],
    practicalExample:
      'Lançar R$ 45.000,00 em 2026-10 faz o CFI de R$ 9.000 em despesas fixas corresponder exatamente a 20%.',
    commonErrors: [
      'Deixar o mês atual zerado e estranhar que o Ponto de Equilíbrio e o CFI exibem avisos de faturamento insuficiente.'
    ],
    relatedModules: ['dashboard', 'dna', 'break-even', 'sales-import'],
    completionCriteria: [
      'Faturamento do mês atual (ou histórico recente) informado com valor maior que zero.'
    ],
    relatedRuleIds: ['cfi-empresa', 'ponto-de-equilibrio', 'lucro-operacional']
  },
  {
    id: 'profit',
    routeTabId: 'profit',
    sidebarLabel: 'Lucro Atual',
    appTabLabel: 'Lucro Atual',
    section: 'FINANCEIRO E RESULTADOS',
    file: 'pages/Profit.tsx',
    inSidebar: true,
    adminOnly: false,
    whatIs: 'Auditoria de margem unitária dos produtos e registro do preço definitivo praticado na loja.',
    purpose: 'Comparar o PV Loja sugerido com o preço que você realmente cobra (fixedPriceStore) e enxergar o ranking de lucratividade por categoria.',
    whyImportant: 'É aqui que você descobre quais itens do cardápio estão vendendo abaixo do preço sugerido e perdendo margem líquida.',
    requiredFields: [
      'Produtos com ficha técnica válida.',
      'Preço definitivo praticado na loja (fixedPriceStore) em R$.'
    ],
    howToUse: [
      'Preencha na coluna de preço praticado quanto você cobra hoje em cada produto.',
      'Analise a margem real em % e R$ que sobra após CMV e CFI.',
      'Alterne para o Ranking de Categorias para comparar desempenho com base nas vendas.'
    ],
    practicalExample:
      'Se o sistema sugere R$ 34,90 e você cobra R$ 29,90 no campo definitivo, o painel mostra na hora o quanto sua margem real caiu abaixo da meta.',
    commonErrors: [
      'Procurar o campo de edição de preço praticado em Preço de Venda em vez de Lucro Atual.'
    ],
    relatedModules: ['pricing', 'products', 'smart-offers', 'sales-import'],
    completionCriteria: [
      'Preços definitivos praticados preenchidos para os principais produtos do cardápio.'
    ],
    relatedRuleIds: ['precificacao-loja', 'cmv-tecnico', 'cfi-empresa']
  },
  {
    id: 'dna',
    routeTabId: 'dna',
    sidebarLabel: 'CFI da Empresa',
    appTabLabel: 'CFI da Empresa',
    section: 'FINANCEIRO E RESULTADOS',
    file: 'pages/Dna.tsx',
    inSidebar: true,
    adminOnly: false,
    whatIs: 'Tela de configuração estrutural exclusivamente dos parâmetros de Custos Fixos Integrados (CFI) da empresa.',
    purpose: 'Definir o modo de apuração do custo fixo (Média de 12 meses ou Mês Atual), taxas de cartão (débito, crédito, voucher), impostos, royalties e marketing.',
    whyImportant: 'É o painel central que calcula o peso percentual da estrutura fixa e encargos da loja para a precificação interna; não se confunde com as taxas de aplicativos (marketplaces), que ficam em outro módulo.',
    requiredFields: [
      'Modo de Custo Fixo (AVERAGE ou CURRENT_MONTH).',
      'Taxa de débito (%), crédito (%) e voucher (%).',
      'Imposto médio (%), royalties (%) e marketing (%).'
    ],
    howToUse: [
      'Escolha se o peso do custo fixo deve considerar a média histórica dos últimos até 12 meses com receita > 0 (AVERAGE) ou o mês calendário atual (CURRENT_MONTH).',
      'Preencha as taxas reais da sua maquininha, voucher, alíquota tributária (ex.: Simples Nacional), royalties e marketing.',
      'Para configurar as taxas globais de marketplaces (iFood, 99Food e Keeta), utilize a aba "Configurações de Marketplace" em Combos (Combos.tsx) ou os ajustes por produto em Preço de Venda (Pricing.tsx).'
    ],
    practicalExample:
      'Informar débito 1,5%, crédito 3,5% (média 2,5%), imposto 6%, marketing 2% e voucher 0% somados a 18% de custo fixo gera CFI Total de 28,5%.',
    commonErrors: [
      'Procurar taxas padrão globais de iFood, 99Food ou Keeta (platformConfig) dentro de CFI da Empresa (Dna.tsx) — essa configuração global fica na aba "Configurações de Marketplace" em Combos.tsx, existindo também ajustes por produto em Pricing.tsx.',
      'Tentar acessar a referência legada "cfi", que não possui redirecionamento funcional em App.tsx (a rota oficial única desta tela é "dna").',
      'Deixar impostos e maquininha zerados, gerando preços sugeridos artificialmente baixos.'
    ],
    relatedModules: ['expenses', 'billing', 'pricing', 'combos'],
    completionCriteria: [
      'Taxas de cartão, imposto, royalties, marketing, voucher e modo de custo fixo salvos.'
    ],
    relatedRuleIds: ['cfi-empresa', 'precificacao-loja'],
    legacyRouteAliases: ['cfi'],
    legacyAliasNote: 'Referência legada encontrada apenas em FloatingChat.tsx (linha 98) e restauração de backup (App.tsx, linha 1292). Não possui redirecionamento funcional na navegação de App.tsx; nunca orientar o usuário a acessar "cfi", usar apenas a rota oficial "dna".'
  },
  {
    id: 'expenses',
    routeTabId: 'expenses',
    sidebarLabel: 'Despesas Fixas',
    appTabLabel: 'Despesas Fixas',
    section: 'FINANCEIRO E RESULTADOS',
    file: 'pages/Expenses.tsx',
    inSidebar: true,
    adminOnly: false,
    whatIs: 'Contas a pagar e controle mensal das despesas fixas e parcelamentos da operação.',
    purpose: 'Registrar aluguel, energia, internet, sistemas, pró-labore, salários fixos e contas parceladas (1 a 240x), separando o que é Jurídica do que é Física.',
    whyImportant: 'Alimenta diretamente o CFI, o Ponto de Equilíbrio e o Lucro Operacional; a separação Jurídica/Física impede distorções com gastos pessoais.',
    requiredFields: [
      'Mês de referência (YYYY-MM).',
      'Descrição da despesa.',
      'Valor (R$).',
      'Categoria financeira.',
      'Tipo de patrimônio (Jurídica ou Física) e data de vencimento (dueDate) quando aplicável.'
    ],
    howToUse: [
      'Cadastre todas as contas fixas recorrentes da loja marcadas como Jurídica.',
      'Ao lançar uma conta parcelada (de 1 a 240 parcelas), informe o número de parcelas e o primeiro vencimento.',
      'Se registrar qualquer gasto pessoal para controle próprio, marque obrigatoriamente como Física.'
    ],
    practicalExample:
      'Lançar Aluguel R$ 3.500 (Jurídica), Energia R$ 1.200 (Jurídica), Pró-labore R$ 4.000 (Jurídica) e Parcela pessoal R$ 800 (Física). Apenas os R$ 8.700 Jurídicos entram no Ponto de Equilíbrio.',
    commonErrors: [
      'Esquecer de marcar despesa pessoal como Física.',
      'Lançar compra variável de insumos (carne/pão) como Despesa Fixa em vez de usar Ficha Técnica/Custos Variáveis.'
    ],
    relatedModules: ['categories', 'dna', 'break-even', 'dashboard', 'collaborators'],
    completionCriteria: [
      'Despesas fixas operacionais do mês atual cadastradas e corretamente classificadas entre Jurídica e Física.'
    ],
    relatedRuleIds: ['separacao-juridica-fisica', 'competencia-despesas-parcelas', 'cfi-empresa', 'ponto-de-equilibrio']
  },
  {
    id: 'variable-costs',
    routeTabId: 'variable-costs',
    sidebarLabel: 'Custos Variáveis',
    appTabLabel: 'Custos Variáveis',
    section: 'FINANCEIRO E RESULTADOS',
    file: 'pages/VariableCosts.tsx',
    inSidebar: true,
    adminOnly: false,
    whatIs: 'Registro de gastos mensais variáveis extras que oscilam conforme o volume de pedidos.',
    purpose: 'Controlar taxas de entregadores, fretes extras, descartáveis avulsos ou outras despesas variáveis do período sem duplicar o CMV.',
    whyImportant: 'Compõe a Margem de Contribuição e o Ponto de Equilíbrio oficiais junto com o CMV Real das vendas.',
    requiredFields: [
      'Data ou período (YYYY-MM).',
      'Descrição e valor (R$).',
      'Categoria e Status (Ativo).'
    ],
    howToUse: [
      'Lance gastos variáveis operacionais do mês (ex.: entregas avulsas de motoboy).',
      'Mantenha compras de ingredientes que já compõem fichas técnicas identificadas na categoria CMV ou controladas pela ficha para que o motor não some duas vezes.'
    ],
    practicalExample:
      'Lançar R$ 2.100,00 em "Taxas de Motoboy por Entrega" como Ativo em Outubro reduz a Margem de Contribuição real e recalcula o Ponto de Equilíbrio com precisão.',
    commonErrors: [
      'Achar que lançar na categoria CMV vai somar em cima do CMV das fichas técnicas (o motor oficial exclui category === "CMV" para evitar dupla contagem).'
    ],
    relatedModules: ['break-even', 'dashboard', 'collaborators'],
    completionCriteria: [
      'Custos variáveis extras do mês (não cobertos pela ficha técnica) devidamente lançados como Ativos.'
    ],
    relatedRuleIds: ['custos-variaveis', 'margem-contribuicao', 'ponto-de-equilibrio']
  },
  {
    id: 'break-even',
    routeTabId: 'break-even',
    sidebarLabel: 'Ponto de Equilíbrio',
    appTabLabel: 'Ponto de Equilíbrio',
    section: 'FINANCEIRO E RESULTADOS',
    file: 'pages/BreakEven.tsx',
    inSidebar: true,
    adminOnly: false,
    whatIs: 'Painel de meta mínima de faturamento mensal, meta de pedidos, simulação de cenários e guia passo a passo.',
    purpose: 'Mostrar exatamente quanto a loja precisa faturar para pagar todas as contas e permitir simular quanto o PE cai ao reduzir desperdício/CMV ou despesas fixas.',
    whyImportant: 'Dá ao dono uma meta objetiva de vendas (incluindo a meta de bater o PE nos primeiros 10 dias do mês).',
    requiredFields: [
      'Mês de referência selecionado.',
      'Despesas Fixas Jurídicas e Faturamento presentes no sistema.',
      'Opcionalmente: Nº de pedidos no mês, Ticket Médio e distribuição percentual/quantidade por canal.'
    ],
    howToUse: [
      'Selecione o mês desejado para puxar automaticamente Despesas Fixas Jurídicas, CMV Real e Custos Variáveis.',
      'Informe o número de pedidos (ou importe vendas reais) para ver o Ponto de Equilíbrio em quantidade de pedidos.',
      'Use o Guia de Sobrevivência Financeira do Xande e os simuladores para testar redução de CMV ou custos fixos.'
    ],
    practicalExample:
      'Se o PE é R$ 25.000 e o Ticket Médio é R$ 50,00, a loja precisa fazer 500 pedidos no mês para empatar; a partir do pedido 501 gera lucro operacional.',
    commonErrors: [
      'No modo percentual de distribuição por canal, deixar a soma diferente de 100%.'
    ],
    relatedModules: ['expenses', 'variable-costs', 'billing', 'dashboard', 'sales-import'],
    completionCriteria: [
      'Mês selecionado com faturamento, despesas fixas e ticket médio válidos para acompanhamento da meta de equilíbrio.'
    ],
    relatedRuleIds: ['ponto-de-equilibrio', 'margem-contribuicao', 'custos-variaveis', 'separacao-juridica-fisica']
  },
  {
    id: 'accounts-receivable',
    routeTabId: 'accounts-receivable',
    sidebarLabel: 'Contas a Receber',
    appTabLabel: 'Contas a Receber',
    section: 'FINANCEIRO E RESULTADOS',
    file: 'pages/AccountsReceivable.tsx',
    inSidebar: true,
    adminOnly: false,
    whatIs: 'Controle de valores que a loja ainda tem a receber de clientes, empresas, eventos ou repasses.',
    purpose: 'Registrar vendas a prazo/fiado, encomendas corporativas ou saldos pendentes com suporte a recebimentos parciais e origens personalizadas.',
    whyImportant: 'Evita esquecer cobranças em aberto e ajuda a acompanhar inadimplência e entrada futura de caixa.',
    requiredFields: [
      'Descrição/Cliente.',
      'Valor total (R$).',
      'Origem (fiado, ifood, 99food, keeta, brendi, empresa, evento ou customizada).',
      'Data de vencimento.'
    ],
    howToUse: [
      'Cadastre cada valor a receber com data de vencimento e origem.',
      'Ao receber uma parte ou o total, registre o pagamento informando valor, data e meio (PIX, dinheiro, cartão ou transferência).'
    ],
    practicalExample:
      'Evento corporativo de R$ 2.500 com R$ 1.000 pagos na entrada e R$ 1.500 para 15 dias fica registrado com saldo restante rastreado até a quitação.',
    commonErrors: [
      'Confundir Contas a Receber com Faturamento mensal (aqui é controle de recebíveis e quitações).'
    ],
    relatedModules: ['billing', 'dashboard'],
    completionCriteria: [
      'Lançamentos a prazo e recebimentos parciais atualizados quando a loja trabalha com fiado, encomendas ou eventos.'
    ],
    relatedRuleIds: []
  },
  {
    id: 'xande-report',
    routeTabId: 'xande-report',
    sidebarLabel: 'Relatório do Xande',
    appTabLabel: 'Relatório do Xande',
    section: 'FINANCEIRO E RESULTADOS',
    file: 'pages/ConsultingReport.tsx',
    inSidebar: true,
    adminOnly: false,
    whatIs: 'Tela de análise executiva com matriz de Engenharia de Cardápio (Estrelas, Cavalos de Batalha, Incógnitas e Abacaxis) e briefing gerado por IA.',
    purpose: 'Classificar produtos por margem vs volume e gerar diagnóstico estratégico estruturado em formato de relatório (com exportação em PDF).',
    whyImportant: 'Ajuda a decidir quais pratos promover, quais precisam de reajuste de preço/receita e quais devem sair do cardápio.',
    requiredFields: [
      'Produtos com ficha técnica, preços e transações de venda (ou histórico mensal) cadastrados.'
    ],
    howToUse: [
      'Acesse a aba para visualizar os 4 quadrantes da Engenharia de Cardápio.',
      'Gere o briefing do Xande e exporte o PDF quando precisar revisar os números com sócios.'
    ],
    practicalExample:
      'Um prato com margem alta e alto volume aparece como Estrela (promover); um prato com margem baixa e alto volume aparece como Cavalo de Batalha (revisar preço ou ficha técnica).',
    commonErrors: [
      'PENDÊNCIA DE VALIDAÇÃO: esta tela ainda possui cálculos locais próprios e meses fictícios de fallback quando não há histórico real, ainda não conectados ao getOfficialFinancialMetrics.'
    ],
    relatedModules: ['products', 'profit', 'sales-import', 'smart-offers'],
    completionCriteria: [
      'Catálogo e vendas reais cadastrados para análise de matriz sem depender de dados simulados.'
    ],
    relatedRuleIds: ['cmv-tecnico', 'cfi-empresa', 'quatro-listas']
  },
  {
    id: 'sales-import',
    routeTabId: 'sales-import',
    sidebarLabel: 'Integrar Vendas',
    appTabLabel: 'Integrar Vendas',
    section: 'OPERAÇÃO E COMPRAS',
    file: 'pages/SalesImport.tsx',
    inSidebar: true,
    adminOnly: false,
    whatIs: 'Central de entrada das vendas reais por planilha (XLSX/CSV), lançamento manual, relatório consolidado e pedidos em tempo real da Brendi.',
    purpose: 'Trazer o volume e o mix exato de produtos vendidos por canal para apurar o CMV Real ponderado e o lucro verdadeiro da loja.',
    whyImportant: 'Sem vendas reais detalhadas por item, o sistema não consegue calcular o CMV Real ponderado nem alimentar automaticamente a Engenharia de Cardápio e as 4 Listas.',
    requiredFields: [
      'Planilha de vendas, lançamento manual por item/canal ou webhook Brendi ativo.'
    ],
    howToUse: [
      'Na aba de importação, suba sua planilha de vendas ou importe o relatório consolidado.',
      'Na aba Brendi em tempo real, acompanhe pedidos recebidos e processe o período desejado.',
      'Se algum item aparecer como não encontrado no catálogo, padronize o nome em Ficha Técnica (CMV) usando "Renomear Produtos".'
    ],
    practicalExample:
      'Importar 450 pedidos do mês e clicar para conferir itens não encontrados garante que 100% dos hambúrgueres tenham o CMV descontado corretamente.',
    commonErrors: [
      'Importar planilha com nomes de pratos diferentes dos nomes cadastrados na Ficha Técnica (gerando itens unmatched).',
      'Temer duplicidade entre webhook Brendi e planilha — o motor aplica deduplicação determinística por originId.'
    ],
    relatedModules: ['integrations', 'products', 'billing', 'profit', 'dashboard'],
    completionCriteria: [
      'Vendas do mês importadas ou sincronizadas com alta taxa de cobertura (produtos casados com ficha técnica).'
    ],
    relatedRuleIds: ['cmv-real-vendas']
  },
  {
    id: 'purchase-entry',
    routeTabId: 'purchase-entry',
    sidebarLabel: 'Entrada de Compras',
    appTabLabel: 'Entrada de Compras',
    section: 'OPERAÇÃO E COMPRAS',
    file: 'pages/PurchaseEntry.tsx',
    inSidebar: true,
    adminOnly: false,
    whatIs: 'Importador de Notas Fiscais Eletrônicas (XML de NF-e) para atualizar preços de insumos e rastrear variação de fornecedores.',
    purpose: 'Ler itens da nota fiscal, mapear cada item ao insumo interno com fator de conversão e atualizar o custo de compra sem digitação manual.',
    whyImportant: 'Mantém o CMV técnico e os preços de venda protegidos contra aumentos silenciosos de fornecedores.',
    requiredFields: [
      'Arquivo XML de NF-e válido.',
      'Vínculo do item da nota ao insumo interno + unidade + fator de conversão (conversionFactor).'
    ],
    howToUse: [
      'Faça upload do arquivo XML da nota fiscal de compra.',
      'Na primeira compra de um item, vincule o nome da nota ao insumo correspondente e informe o fator de conversão (ex.: 1 caixa = 24 UN ou 1 saco = 5000 G).',
      'Confirme a entrada para gravar o histórico e atualizar o preço do insumo.'
    ],
    practicalExample:
      'Nota traz 2 fardos de batata congelada (2x 10kg) a R$ 140 cada: conversionFactor = 10000 (para insumo em G) atualiza automaticamente o insumo para R$ 0,014/G.',
    commonErrors: [
      'Deixar conversionFactor = 1 ao mapear uma caixa/fardo para um insumo cadastrado em gramas ou unidades soltas.'
    ],
    relatedModules: ['ingredients', 'categories', 'shopping-list'],
    completionCriteria: [
      'Notas fiscais recentes importadas e itens pendentes mapeados com fator de conversão correto.'
    ],
    relatedRuleIds: ['conversao-unidades', 'perda-percentual-rendimento']
  },
  {
    id: 'shopping-list',
    routeTabId: 'shopping-list',
    sidebarLabel: 'Lista de Compras',
    appTabLabel: 'Lista de Compras',
    section: 'OPERAÇÃO E COMPRAS',
    file: 'pages/ShoppingList.tsx',
    inSidebar: true,
    adminOnly: false,
    whatIs: 'Ferramenta de planejamento manual de compras e orçamento por insumo e quantidade de embalagens.',
    purpose: 'Permitir que o usuário busque diretamente os insumos cadastrados, informe quantas embalagens deseja comprar e obtenha o conteúdo total, o subtotal por item e o orçamento total com impressão ou exportação em PDF.',
    whyImportant: 'Ajuda a estimar rapidamente quanto será gasto na reposição manual de estoque usando os preços e quantidades de embalagem já cadastrados em Insumos, sem alterar CMV ou preços de venda.',
    requiredFields: [
      'Insumos previamente cadastrados em Insumos / Sub-receitas com preço (price > 0) e quantidade por embalagem (packageQuantity > 0).',
      'Quantidade inteira de embalagens (>= 1) informada manualmente pelo usuário para cada insumo adicionado.'
    ],
    howToUse: [
      'Digite parte do nome do insumo no campo de busca.',
      'Clique no insumo desejado e informe quantas embalagens (pacotes/caixas/unidades de compra) deseja adquirir.',
      'Confira na tabela o conteúdo total (embalagens * packageQuantity) e o subtotal (embalagens * price).',
      'Clique em "Imprimir" ou "Salvar PDF" para gerar o orçamento físico ou digital.'
    ],
    practicalExample:
      'Selecionar Pão Brioche (embalagem de 48 UN a R$ 60,00) e informar 3 embalagens calcula automaticamente 144 UN de conteúdo total e R$ 180,00 de subtotal no orçamento.',
    commonErrors: [
      'Esperar que a Lista de Compras exploda fichas técnicas automaticamente a partir da previsão de vendas de produtos ou considere perdas de receitas (pages/ShoppingList.tsx lê exclusivamente state.ingredients e funciona por seleção manual de insumos e embalagens).',
      'Tentar adicionar um insumo que esteja sem preço ou sem packageQuantity preenchidos no cadastro de Insumos.',
      'Tentar acessar a referência legada "shopping", que não possui redirecionamento funcional em App.tsx (a rota oficial única é "shopping-list").'
    ],
    relatedModules: ['ingredients', 'purchase-entry'],
    completionCriteria: [
      'Uso sob demanda sempre que o usuário montar um orçamento manual de reposição de insumos.'
    ],
    relatedRuleIds: ['conversao-unidades'],
    legacyRouteAliases: ['shopping'],
    legacyAliasNote: 'Referência legada sem redirecionamento funcional em App.tsx (rotas desconhecidas caem no Dashboard). Nunca orientar o usuário a acessar "shopping"; usar sempre a rota oficial "shopping-list".'
  },
  {
    id: 'collaborators',
    routeTabId: 'collaborators',
    sidebarLabel: 'Colaboradores',
    appTabLabel: 'Colaboradores',
    section: 'OPERAÇÃO E COMPRAS',
    file: 'pages/Collaborators.tsx',
    inSidebar: true,
    adminOnly: false,
    whatIs: 'Gestão operacional da equipe, fechamento de diárias/entregas, salários e consumo de refeições internas.',
    purpose: 'Registrar pagamentos da equipe por dia/semana/mês, taxas variáveis de motoboys e custo real das refeições consumidas pela equipe (usando o CMV dos produtos), com opção de consolidação financeira.',
    whyImportant: 'Impede que diárias informais e lanches da equipe fiquem invisíveis ou poluam o contas a pagar fixo de forma desorganizada.',
    requiredFields: [
      'Nome e função do colaborador.',
      'Tipo de remuneração (diária, salário fixo, taxa de entrega etc.) e frequência.'
    ],
    howToUse: [
      'Cadastre os membros da equipe na aba de time/cadastro.',
      'No Fechamento do Dia, marque quem trabalhou, taxas/entregas e status (pago ou pendente).',
      'Registre as refeições da equipe para medir o custo real pelo CMV da ficha técnica.'
    ],
    practicalExample:
      'Fechar o turno de sexta-feira com 3 cozinheiros diaristas e 2 entregadores (diária + taxa por entrega) e quitar em lote via PIX no final da semana.',
    commonErrors: [
      'Lançar manualmente em Despesas Fixas os mesmos pagamentos já consolidados pelo módulo de Colaboradores (duplicidade).'
    ],
    relatedModules: ['expenses', 'variable-costs', 'products'],
    completionCriteria: [
      'Equipe ativa cadastrada e fechamentos/refeições do período registrados.'
    ],
    relatedRuleIds: ['custos-variaveis', 'cmv-tecnico']
  },
  {
    id: 'smart-simulator',
    routeTabId: 'smart-simulator',
    sidebarLabel: 'Simular Descontos',
    appTabLabel: 'Simular Descontos',
    section: 'FERRAMENTAS E SIMULAÇÕES',
    file: 'pages/SmartSimulator.tsx',
    inSidebar: true,
    adminOnly: false,
    whatIs: 'Laboratório de viabilidade financeira para promoções: Cupons, Cashback, Fidelidade, iFood Hits e Campanha Inteligente do iFood.',
    purpose: 'Simular antes de ativar uma campanha se o volume adicional de pedidos cobre o custo do desconto/investimento e traz lucro líquido positivo.',
    whyImportant: 'Evita queimar margem com cupons ou orçamento diário no iFood sem retorno financeiro real.',
    requiredFields: [
      'Ticket médio ou preço base.',
      'Margem média da loja e parâmetros da ação promocional (valor do cupom, orçamento diário, pedidos adicionais).'
    ],
    howToUse: [
      'Escolha a aba da estratégia que deseja testar (ex.: Campanha Inteligente).',
      'Preencha o orçamento diário (ex.: R$ 100/dia no iFood), ticket médio e margem.',
      'Analise o veredito matemático e as recomendações antes de ativar no Portal do Parceiro.'
    ],
    practicalExample:
      'Simular Campanha Inteligente com R$ 100/dia e monitorar os resultados reais no portal do iFood por 15 dias para validar se o lucro adicional supera o custo da campanha (regra específica da campanha iFood, distinta do trial de 14 dias do sistema).',
    commonErrors: [
      'Confundir os "15 dias" recomendados para observar a Campanha Inteligente do iFood com o período de teste gratuito do sistema (que é de 14 dias).',
      'Tentar acessar a referência legada "ifood-simulator", que não possui redirecionamento funcional em App.tsx (a rota oficial única é "smart-simulator").'
    ],
    relatedModules: ['pricing', 'smart-offers', 'break-even'],
    completionCriteria: [
      'Simulação executada antes da ativação de cupons ou campanhas pagas.'
    ],
    relatedRuleIds: ['precificacao-marketplace', 'trial-sistema-14-dias'],
    legacyRouteAliases: ['ifood-simulator'],
    legacyAliasNote: 'Referência legada sem redirecionamento funcional em App.tsx (rotas desconhecidas caem no Dashboard). Nunca orientar o usuário a acessar "ifood-simulator"; usar sempre a rota oficial "smart-simulator".'
  },
  {
    id: 'calculator',
    routeTabId: 'calculator',
    sidebarLabel: 'Calculadora',
    appTabLabel: 'Calculadora',
    section: 'FERRAMENTAS E SIMULAÇÕES',
    file: 'pages/SmartCalculator.tsx',
    inSidebar: true,
    adminOnly: false,
    whatIs: 'Calculadora rápida e avulsa para simular preços em iFood, 99Food e Keeta a partir de um preço base desejado.',
    purpose: 'Permitir simulações rápidas pontuais de um preço base sem alterar os produtos ou combos salvos no catálogo.',
    whyImportant: 'Agiliza testes rápidos de balcão ou conferência de taxas de aplicativos sem risco de sobrescrever a tabela principal.',
    requiredFields: [
      'Preço base líquido desejado (R$).',
      'Percentuais de comissão, pagamento online, subsídios de frete/cupom.'
    ],
    howToUse: [
      'Selecione a aba do aplicativo (iFood, 99Food ou Keeta).',
      'Digite quanto quer receber líquido na loja e ajuste as taxas/subsídios desejados.'
    ],
    practicalExample:
      'Testar rapidamente por quanto anunciar um item de R$ 30,00 líquidos na Keeta com R$ 4,00 de subsídio de entrega.',
    commonErrors: [
      'Achar que alterar taxas na Calculadora avulsa altera o Preço de Venda ou o platformConfig da empresa — ela funciona apenas em memória local.'
    ],
    relatedModules: ['pricing', 'dna', 'smart-simulator'],
    completionCriteria: [
      'Uso sob demanda para simulações avulsas (não exige preenchimento obrigatório de implantação).'
    ],
    relatedRuleIds: ['precificacao-marketplace']
  },
  {
    id: 'integrations',
    routeTabId: 'integrations',
    sidebarLabel: 'Integrações',
    appTabLabel: 'Integrações',
    section: 'INTEGRAÇÕES',
    file: 'pages/Integrations.tsx',
    inSidebar: true,
    adminOnly: false,
    whatIs: 'Configuração de conexões automáticas com PDV/delivery externo, atualmente com foco na integração Brendi (OpenDelivery).',
    purpose: 'Vincular Store UUID e Chave Secreta do Webhook para receber pedidos em tempo real automaticamente.',
    whyImportant: 'Elimina digitação manual de pedidos e alimenta o cálculo de CMV Real por vendas diretamente das operações de balcão, delivery próprio, iFood e 99Food via Brendi.',
    requiredFields: [
      'Store UUID da loja na Brendi.',
      'Chave Secreta do Webhook.',
      'URL do webhook cadastrada no painel da Brendi.'
    ],
    howToUse: [
      'Obtenha o Store UUID e a Chave Secreta no painel da Brendi.',
      'Salve as credenciais no card da Brendi em Integrações.',
      'Configure a URL oficial do webhook no painel da Brendi e acompanhe os pedidos em Integrar Vendas > Brendi em tempo real.'
    ],
    practicalExample:
      'Após salvar UUID e chave secreta, todo pedido fechado no PDV ou delivery Brendi entra automaticamente na aba Integrar Vendas sem duplicar pedidos.',
    commonErrors: [
      'Esquecer de colar a URL oficial do webhook no painel externo da Brendi.',
      'Deixar nomes de produtos na Brendi diferentes da Ficha Técnica (CMV).'
    ],
    relatedModules: ['sales-import', 'products', 'help'],
    completionCriteria: [
      'Credenciais salvas e eventos de pedidos recebidos corretamente (para lojas que utilizam Brendi).'
    ],
    relatedRuleIds: ['cmv-real-vendas']
  },
  {
    id: 'help',
    routeTabId: 'help',
    sidebarLabel: 'Central de Ajuda',
    appTabLabel: 'Central de Ajuda',
    section: 'SUPORTE',
    file: 'pages/Help.tsx',
    inSidebar: true,
    adminOnly: false,
    whatIs: 'Manual interativo de dúvidas e tutoriais do sistema com acesso rápido ao chat do Xande.',
    purpose: 'Explicar passo a passo como configurar a loja, calcular CFI, perda de insumos, fichas técnicas, precificação e integração Brendi.',
    whyImportant: 'Dá autonomia ao dono do negócio para consultar conceitos a qualquer hora.',
    requiredFields: [
      'Não exige cadastro; possui campo de busca por assunto.'
    ],
    howToUse: [
      'Use a barra de busca para localizar o tema desejado.',
      'Abra os capítulos em acordeão e, se restar dúvida, clique no botão para abrir o chat do Xande.'
    ],
    practicalExample:
      'Buscar por "CFI" ou "Brendi" para revisar a fórmula ou copiar a URL oficial do webhook.',
    commonErrors: [
      'Atualmente alguns artigos estáticos citam nomes antigos de telas e explicam Fator de Correção sem destacar o campo Perda (%) — pendência mapeada para unificação na próxima etapa.'
    ],
    relatedModules: ['dashboard', 'dna', 'ingredients', 'products', 'integrations'],
    completionCriteria: [
      'Disponível permanentemente para consulta.'
    ],
    relatedRuleIds: ['cfi-empresa', 'perda-percentual-rendimento', 'trial-sistema-14-dias']
  },
  {
    id: 'my-plan',
    routeTabId: 'my-plan',
    sidebarLabel: 'Meu Plano / Financeiro',
    appTabLabel: 'Meu Plano / Financeiro',
    section: 'ADMINISTRATIVO',
    file: 'pages/MyPlan.tsx',
    inSidebar: true,
    adminOnly: false,
    whatIs: 'Área da conta que exibe o plano ativo, status (Teste Grátis / Ativo / Expirado), data de validade e benefícios.',
    purpose: 'Permitir que o assinante acompanhe seu plano atual (Blindado, Blindado Plus ou Blindado Pro) e o prazo restante do período de teste ou assinatura.',
    whyImportant: 'Garante transparência sobre limites de lojas e vencimento da assinatura.',
    requiredFields: [
      'Perfil autenticado carregado via AuthContext.'
    ],
    howToUse: [
      'Acesse para verificar seu status, data de expiração do trial de 14 dias ou validade do plano contratado.'
    ],
    practicalExample:
      'Conferir quantas lojas o plano atual permite gerenciar (1 loja no Blindado, até 5 no Blindado Plus, ilimitadas no Blindado Pro).',
    commonErrors: [
      'Confundir a validade de 14 dias do trial com o prazo de 15 dias mencionado em dicas de campanha do iFood.'
    ],
    relatedModules: ['plans', 'dashboard'],
    completionCriteria: [
      'Conta com status trial dentro dos 14 dias ou assinatura ativa.'
    ],
    relatedRuleIds: ['trial-sistema-14-dias']
  },
  {
    id: 'backup-system',
    routeTabId: 'backup-system',
    sidebarLabel: 'Backup do Sistema',
    appTabLabel: 'Backup do Sistema',
    section: 'ADMINISTRATIVO',
    file: 'pages/BackupSystem.tsx',
    inSidebar: true,
    adminOnly: true,
    whatIs: 'Ferramenta administrativa restrita para exportação completa de backup de usuários e lojas.',
    purpose: 'Gerar cópia de segurança dos perfis e subcoleções de lojas para administração da plataforma.',
    whyImportant: 'Proteção operacional exclusiva do administrador principal.',
    requiredFields: [
      'Permissão role === "admin".'
    ],
    howToUse: [
      'Disponível apenas no perfil administrador para gerar e baixar o arquivo JSON de backup.'
    ],
    practicalExample:
      'Administrador exporta backup consolidado antes de grandes manutenções.',
    commonErrors: [
      'Não está disponível para usuários finais lojistas.'
    ],
    relatedModules: ['my-plan'],
    completionCriteria: [
      'Uso administrativo eventual sob demanda.'
    ],
    relatedRuleIds: []
  },
  {
    id: 'plans',
    routeTabId: 'plans',
    sidebarLabel: 'Planos & Preços',
    appTabLabel: 'Planos & Preços',
    section: 'ROTA_AUXILIAR',
    file: 'pages/PlansPricing.tsx',
    inSidebar: false,
    adminOnly: false,
    whatIs: 'Página de contratação e comparação dos planos Blindado, Blindado Plus e Blindado Pro.',
    purpose: 'Apresentar ciclos mensal/anual, limites de lojas e iniciar o checkout de assinatura via Stone/Pagar.me.',
    whyImportant: 'Permite converter a conta após ou durante os 14 dias grátis sem perder os dados da loja.',
    requiredFields: [
      'Usuário autenticado (não exibida ao administrador principal).'
    ],
    howToUse: [
      'Escolha entre cobrança mensal ou anual, selecione o plano adequado ao número de lojas e siga para o checkout.'
    ],
    practicalExample:
      'Lojista com 2 unidades migra do plano teste de 14 dias para o plano Blindado Plus (até 5 lojas).',
    commonErrors: [
      'Esta rota é acessada por botões de assinatura/upgrade e não aparece listada na Sidebar padrão.'
    ],
    relatedModules: ['my-plan'],
    completionCriteria: [
      'Assinatura concluída quando o cliente decidir contratar ou ao término do trial de 14 dias.'
    ],
    relatedRuleIds: ['trial-sistema-14-dias']
  }
];
