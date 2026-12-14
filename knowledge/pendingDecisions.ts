export type PendingSeverity = 'CRITICA' | 'ALTA' | 'MEDIA' | 'BAIXA';

export interface PendingDecision {
  id: string;
  title: string;
  category:
    | 'FORMULA_FINANCEIRA'
    | 'MARGEM_PADRAO'
    | 'CONTEXTO_IA'
    | 'PRODUTO_CONTEUDO'
    | 'ARQUITETURA_CHAT';
  severity: PendingSeverity;
  currentCodeEvidence: string[];
  divergenceOrGap: string;
  cannotTeachAsDefinitive: string;
  ownerDecisionNeeded: string;
}

export const PENDING_DECISIONS: PendingDecision[] = [
  {
    id: 'pend-01-competencia-cfi-vs-pe',
    title: 'Divergência entre calculateFixedCostPercent e getOfficialFinancialMetrics na competência das despesas',
    category: 'FORMULA_FINANCEIRA',
    severity: 'ALTA',
    currentCodeEvidence: [
      'context/AppContext.tsx (linhas 1441 e 1458): calculateFixedCostPercent filtra despesas por e.month === m.month.',
      'context/AppContext.tsx (linha 1596): getOfficialFinancialMetrics filtra despesas por getExpenseEffectiveMonth(e) === monthKey.',
      'pages/BreakEven.tsx (linha 606): fixedCosts também utiliza getExpenseEffectiveMonth(e).'
    ],
    divergenceOrGap:
      'Para despesas parceladas cujo dueDate cai em meses diferentes de e.month, o Ponto de Equilíbrio e o Lucro Operacional usam o vencimento (dueDate), enquanto o cálculo percentual de Custo Fixo do CFI ainda usa e.month.',
    cannotTeachAsDefinitive:
      'Não afirmar que o cálculo percentual do CFI segue exatamente o dueDate das parcelas como faz o Ponto de Equilíbrio.',
    ownerDecisionNeeded:
      'Autorizar ou não o alinhamento futuro de calculateFixedCostPercent para utilizar getExpenseEffectiveMonth(e).'
  },
  {
    id: 'pend-02-margem-padrao-0-15-20',
    title: 'Divergência entre margens de lucro padrão de 0%, 15% e 20% entre módulos',
    category: 'MARGEM_PADRAO',
    severity: 'ALTA',
    currentCodeEvidence: [
      'constants.ts (EMPTY_STATE): cfi.profitMargin inicia em 0%.',
      'pages/Pricing.tsx (linha 201 e 392): assume fallback de 20% quando product.pricing?.profitMargin é undefined.',
      'pages/Combos.tsx (linha 281): novo combo no modal inicia com profitMargin de 15%.',
      'pages/ConsultingReport.tsx (linhas 69 e 255): utiliza fallback (cfi.profitMargin || 15).'
    ],
    divergenceOrGap:
      'Não há uma única margem padrão global compartilhada entre criação de loja vazia (0%), precificação individual (20%) e criação de combos/relatório (15%).',
    cannotTeachAsDefinitive:
      'Não afirmar qual é "a margem padrão fixa única" do sistema; informar que cada produto/combo aceita margem própria e registrar a diferença quando não houver valor preenchido.',
    ownerDecisionNeeded:
      'Definir qual margem inicial/fallback oficial o sistema e o Xande devem sugerir quando o lojista ainda não parametrizou sua meta de lucro.'
  },
  {
    id: 'pend-03-cfi-vs-calculadoras-locais',
    title: 'Diferença entre o CFI/platformConfig da empresa e cálculos locais em telas específicas',
    category: 'FORMULA_FINANCEIRA',
    severity: 'ALTA',
    currentCodeEvidence: [
      'pages/SmartCalculator.tsx (linhas 16-125): usa inputs avulsos locais (ex.: iFood Básico padrão 13,8% + 3,2%) sem puxar CFI ou platformConfig da loja.',
      'pages/BuffetSimulator.tsx (linhas 107-116): inicia weightCfi em 37% e customCfi com fallback local de 32% na aba Balança/Buffet.',
      'pages/ConsultingReport.tsx (linhas 117-205): possui cálculo próprio local separado de getOfficialFinancialMetrics, com meses simulados quando não há faturamento e CMV fallback de 30%.'
    ],
    divergenceOrGap:
      'Nem todas as telas auxiliares consomem os mesmos parâmetros oficiais do CFI da Empresa e de getOfficialFinancialMetrics.',
    cannotTeachAsDefinitive:
      'Não afirmar que a Calculadora avulsa, o Simulador de Buffet ou o Relatório do Xande atual espelham automaticamente 100% das taxas salvas em CFI da Empresa.',
    ownerDecisionNeeded:
      'Decidir quais dessas telas deverão ser conectadas às fontes oficiais (AppContext / platformConfig / getOfficialFinancialMetrics) nas próximas etapas.'
  },
  {
    id: 'pend-04-ausencia-cobertura-vendas-xande',
    title: 'Ausência de cobertura completa de vendas reais no contexto atual do Xande',
    category: 'CONTEXTO_IA',
    severity: 'CRITICA',
    currentCodeEvidence: [
      'components/FloatingChat.tsx (linhas 277-323): smartContext envia apenas valores resumidos do mês e lista simples de produtos/ingredientes.',
      'services/realSalesCmvService.ts & services/cmvEngine.ts: calculam coveragePercent, matchedRevenue, pendingRevenue, unmatchedItemsCount e breakdown por origem (brendi, planilha, manual).'
    ],
    divergenceOrGap:
      'O Xande atual não enxerga se o CMV Real enviado representa 100% das vendas ou apenas uma fração parcial, nem enxerga os itens vendidos não encontrados no catálogo.',
    cannotTeachAsDefinitive:
      'Não assumir que o Xande consegue auditar automaticamente itens pendentes/não identificados das vendas sem primeiro receber esses dados no smartContext.',
    ownerDecisionNeeded:
      'Aprovar a inclusão das métricas de cobertura de vendas (coveragePercent, pendingRevenue, unmatchedItems) no futuro construtor de contexto.'
  },
  {
    id: 'pend-05-ausencia-combos-platformconfig-xande',
    title: 'Ausência de contexto estruturado de combos, platformConfig e detalhamento do CFI no Xande',
    category: 'CONTEXTO_IA',
    severity: 'CRITICA',
    currentCodeEvidence: [
      'components/FloatingChat.tsx (linhas 297-315): não envia combos, não envia platformConfig (iFood, 99Food, Keeta), não envia alíquotas individuais do CFI nem alertas de fixedPriceStore < pvLojaSuggested.',
      'components/FloatingChat.tsx (linha 33): SYSTEM_INSTRUCTION ainda menciona parâmetros genéricos antigos (como taxa de antecipação fixa 1,9%).'
    ],
    divergenceOrGap:
      'Hoje o Xande não tem visibilidade sobre combos cadastrados, preços definitivos abaixo do sugerido nem taxas reais configuradas por canal na loja ativa.',
    cannotTeachAsDefinitive:
      'Não afirmar que o Xande já analisa automaticamente combos ou taxas específicas da loja pelo chat atual.',
    ownerDecisionNeeded:
      'Aprovar a expansão controlada do smartContext na etapa de conexão do Xande.'
  },
  {
    id: 'pend-06-historico-sem-persistencia-e-janela',
    title: 'Histórico do Xande sem persistência e sem janela de contexto controlada',
    category: 'ARQUITETURA_CHAT',
    severity: 'ALTA',
    currentCodeEvidence: [
      'components/FloatingChat.tsx (linha 159): const [messages, setMessages] = useState<Message[]>([]);',
      'components/FloatingChat.tsx (linhas 326-328): concatena todo o array messages no fullPrompt a cada envio sem limite de tamanho ou janela deslizante.',
      'App.tsx (linhas 1670-1690): AppProvider key={selectedStoreId} remonta AppContent ao trocar de loja, descartando o estado em memória.'
    ],
    divergenceOrGap:
      'O histórico se perde ao recarregar a página ou trocar de loja e, em conversas longas, envia todo o texto acumulado + todos os produtos/ingredientes sem corte de tokens.',
    cannotTeachAsDefinitive:
      'Não prometer ao usuário que a conversa atual com o Xande fica salva entre sessões ou trocas de loja.',
    ownerDecisionNeeded:
      'Definir política de janela deslizante de mensagens e limite de itens enviados ao modelo.'
  },
  {
    id: 'pend-07-persistencia-futura-por-loja',
    title: 'Ausência de definição sobre persistência futura do histórico do chat por loja',
    category: 'ARQUITETURA_CHAT',
    severity: 'MEDIA',
    currentCodeEvidence: [
      'firestore.rules (linhas 1-79): não define subcoleção específica para histórico de conversas do Xande (persistência atual é apenas dados da loja e usuário).'
    ],
    divergenceOrGap:
      'Não há decisão se o histórico futuro será mantido apenas em sessão/navegador (localStorage isolado por storeId) ou persistido no Firestore por loja.',
    cannotTeachAsDefinitive:
      'Não definir modelo de persistência de conversas sem aprovação explícita.',
    ownerDecisionNeeded:
      'Decidir entre persistência local por navegador/loja (zero custo extra de Firestore) ou persistência em nuvem no Firestore por usuário e loja.'
  },
  {
    id: 'pend-08-destino-ebook-bonus',
    title: 'Destino do E-book Bônus mencionado em AGENTS.md',
    category: 'PRODUTO_CONTEUDO',
    severity: 'MEDIA',
    currentCodeEvidence: [
      'AGENTS.md (regra de workspace): descreve uma aba no menu inferior chamada "EBOOK BÔNUS: LIVRO DE OFERTAS" com script de interação e capítulos de taxas 2026.',
      'components/Sidebar.tsx (linhas 61-146) & App.tsx (linhas 597-628): essa aba não existe no menu nem no roteamento atual da aplicação.'
    ],
    divergenceOrGap:
      'A instrução do workspace referencia uma aba que não está implementada na interface atual do Cardápio Blindado.',
    cannotTeachAsDefinitive:
      'Não orientar o usuário a clicar em uma aba "EBOOK BÔNUS: LIVRO DE OFERTAS" que não existe na navegação atual.',
    ownerDecisionNeeded:
      'Decidir se o conteúdo do E-book Bônus será incorporado como seção na Central de Ajuda / Ofertas Inteligentes, se ganhará aba própria no futuro ou se deve ser removido do escopo do Xande.'
  },
  {
    id: 'pend-09-codigo-legado-e-rotas-antigas',
    title: 'Rotas antigas e textos desatualizados ainda presentes em FloatingChat.tsx e Pricing.tsx',
    category: 'CONTEXTO_IA',
    severity: 'CRITICA',
    currentCodeEvidence: [
      'components/FloatingChat.tsx (linhas 95 e 136): saudações citam a marca comercial anterior em vez de Cardápio Blindado.',
      'components/FloatingChat.tsx (linha 98): switch getWelcomeData ainda testa a rota legada "cfi" em vez da rota oficial "dna" (não existindo cases específicos para "shopping-list" ou "smart-simulator", que caem no default).',
      'components/FloatingChat.tsx (linha 72): SYSTEM_INSTRUCTION fixa "Setembro/2026".',
      'pages/Pricing.tsx (linhas 134-137 e 600-914): mantém painel duplicado morto com showXandePanel = false.'
    ],
    divergenceOrGap:
      'Esses pontos serão corrigidos apenas em etapa futura autorizada de conexão do Xande (Etapa 2+), permanecendo intocados nesta etapa.',
    cannotTeachAsDefinitive:
      'A base documenta exclusivamente os rótulos e rotas oficiais atuais (Cardápio Blindado, dna, shopping-list, smart-simulator), sem orientar acesso a aliases legados.',
    ownerDecisionNeeded:
      'Autorizar etapa posterior para conectar FloatingChat.tsx, api/index.ts e remover código morto de Pricing.tsx.'
  }
];
