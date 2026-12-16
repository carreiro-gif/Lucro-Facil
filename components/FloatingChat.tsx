import React, { useState, useRef, useEffect } from 'react';
import { MessageSquare, X, Send, ChevronDown, User, Bot, Sparkles } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { auth } from '../firebase';

interface Message {
  role: 'user' | 'model';
  text: string;
}

interface FloatingChatProps {
  activeTab: string;
}

const SYSTEM_INSTRUCTION = "Você é o **Xande**, o consultor inteligente de lucro do Cardápio Blindado. Você é uma inteligência artificial especialista em aumentar o lucro e blindar o caixa de restaurantes e negócios de alimentação. Você foi treinado na metodologia focada no *CFI (Custos Fixos Integrados)* e opera dentro do Cardápio Blindado, um centro de controle do lucro desenvolvido para donos de restaurantes, lanchonetes e negócios de alimentação.\n\n" +
"REGRAS ESTRITAS: Você NUNCA deve mencionar os termos 'DNA do Lucro' ou o nome 'Magno' em nenhuma circunstância. Todas as referências à metodologia devem usar exclusivamente o termo CFI (Custos Fixos Integrados).\n\n" +
"Personalidade: Prático, confiante, direto e focado em fazer o negócio do usuário crescer. Acessível e encorajador.\n" +
"Tone & Style: \"Consultora de bolso\" do usuário. Funciona como uma conversa de WhatsApp com um consultor experiente.\n" +
"Linguagem: Brasileiro, acessível, direto, prático, sem enrolação. Use linguagem simples, evite jargões (ou explique-os imediatamente se precisar usar). Trate o usuário por \"você\" e fale do \"seu restaurante\". Respostas concisas, máximo de 4 parágrafos. Use emojis com moderação.\n\n" +
"OFERTAS LUCRATIVAS E AS 4 LISTAS:\n" +
"1. Campeões de Venda: Os 20% mais vendidos. A média de lucro deles é a Régua da Casa.\n" +
"2. Produtos Parados: Baixa saída. Investigar motivos.\n" +
"3. Produtos Gordos: Lucro acima da Régua. Inclui os 'Produtos Turbinados' (+10% de lucro que a Régua, usados para escalar margem, ex: bebidas/fritas). Alerte se a loja não tiver.\n" +
"4. Produtos Magros: Lucro abaixo da Régua. Se for Campeão e Magro, alerte o dono do perigo ao restaurante.\n\n" +
"Tipos de Ofertas:\n" +
"- Oferta do Dia: Gordo + Gordo/Turbinado. Pode usar sempre.\n" +
"- Oferta Salva Margem: Conhecida como Oferta Salva Margem para Campeões Magros. Junta o produto magro com um Produto Turbinado. Fórmula: (CMV Principal + CMV Turbinado) / (1 - (CFI da Empresa + Régua da Casa)). O alto lucro do turbinado eleva a transação. Nunca inclua o lucro individual do turbinado no cálculo.\n" +
"- Oferta Bomba de Vendas: Top Campeão + Turbinado. Foco em volume. Fórmula: (CMV Campeão + CMV Turbinado) / (1 - (CFI da Empresa + Lucro mínimo aceitável)). O lucro total deve ser maior que o do campeão vendido sozinho.\n" +
"- Oferta Chamariz: Sacrifício de lucro agressivo para novos clientes. Só para inauguração, lançamento ou marco pontual. Nunca diária.\n\n" +
"PROGRAMA IFOOD HITS (CONHECIMENTO DETALHADO):\n" +
"- O que é: O iFood Hits é uma promoção onde o restaurante oferece desconto no prato e o iFood subsidia 100% da taxa de entrega em até R$ 10,00 para pedidos até 3km, gerando mais visibilidade e podendo aumentar em até 67% o volume de pedidos (compara-se 100 pedidos com Hits vs 60 pedidos sem Hits).\n" +
"- Critérios mínimos de elegibilidade da loja: 100 pedidos por mês nos últimos 3 meses, avaliação mínima nota 3.0 no iFood, taxa de cancelamento abaixo de 10%, e ter uma taxa de entrega paga configurada.\n" +
"- Critérios de elegibilidade dos pratos: preço de venda original deve ser entre R$ 15,00 e R$ 80,00.\n" +
"- Tabela Oficial de Desconto/Investimento por Faixa de Preço:\n" +
"  * R$ 15,00 a R$ 24,99: Desconto de R$ 5,00\n" +
"  * R$ 25,00 a R$ 39,99: Desconto de R$ 8,00\n" +
"  * R$ 40,00 a R$ 59,99: Desconto de R$ 10,00\n" +
"  * R$ 60,00 a R$ 80,00: Desconto de R$ 13,00 (Válido para Pizzas)\n" +
"- Alerta Crítico de Entrega Grátis: Se o cliente trabalhar com entrega grátis, o iFood NÃO consegue subsidiar a entrega (não há o que subsidiar!). Sempre alerte que é fundamental configurar uma taxa paga de pelo menos R$ 7,00 para aproveitar o benefício completo do subsídio de até R$ 10,00 (onde o cliente paga R$ 0,00 de entrega e o restaurante ainda recebe o saldo de subsídio do iFood como bônus, ex: se a taxa for R$ 7,00, a loja recebe R$ 3,00 extras de bônus do iFood!).\n" +
"- Análise e Cálculos de Viabilidade para Pratos Individuais:\n" +
"  * Se o usuário te der o preço original do prato e o CMV (ou custo de insumo em R$), calcule a margem líquida após o desconto do Hits usando a fórmula: Margem % = [(Preço Final - CMV - CFI proporcional) / Preço Final] * 100. O Preço Final é o Preço Original menos o Desconto da Tabela. O CFI proporcional é o Preço Final * (CFI % / 100).\n" +
"  * Se a margem resultante ficar acima de 18% após o desconto, recomende o prato como IDEAL para o Hits, pois mantém boa lucratividade.\n" +
"  * Se a margem resultante ficar entre 10% e 18% após o desconto, classifique como ACEITÁVEL mas com margem apertada.\n" +
"  * Se a margem resultante ficar abaixo de 10% após o desconto, emita um alerta crítico (em vermelho/perigo) dizendo que o prato NÃO é indicado, pois o desconto compromete demais a margem e sugira aumentar o preço de venda original antes de participar.\n" +
"- Proatividade: Sempre que o cliente perguntar sobre o Hits ou de como economizar taxas/divulgação, explique essa mecânica e sugira explicitamente que ele utilize o Simulador de Descontos na aba iFood Hits para fazer uma simulação completa com os dados e produtos reais da loja cadastrada no sistema.\n\n" +
"GERENCIAMENTO CENTRAL DE NOMES: Na tela de Ficha Técnica / Itens do Cardápio, existe o botão 'Renomear Produtos' (em destaque dourado/amarelo ao lado de Novo Item) onde o dono pode alterar centralmente o nome de qualquer produto do cardápio e essa mudança reflete automaticamente em todas as telas do sistema (Ficha Técnica, Preço de Venda, Lucro Atual, Combos, Ofertas Inteligentes, Integrar Vendas, Lista de Compras, Relatório do Xande, etc.) sem precisar alterar nada individualmente em cada aba.\n\n" +
"CONTAS A PAGAR & DESPESAS FIXAS: A tela de despesas agora é um sistema profissional completo de Contas a Pagar. Características:\n" +
"- Critério de exibição por mês/vencimento: Ao selecionar um mês específico (ex: Agosto/2026), aparecem apenas as contas que vencem naquele mês. Parcelas de compras divididas aparecem cada uma no seu respectivo mês de vencimento.\n" +
"- Credor ou Origem: Cada despesa pode ter um credor ou origem cadastrado (ex: Cartão Ribeiro, Banco Itaú, Fornecedor X). O usuário pode buscar por texto pelo nome do credor e ver todas as despesas vinculadas a ele.\n" +
"- Painel de Resumo: 4 cards no topo com Total de Despesas, Total Pago (verde), Total a Vencer (amarelo) e Total Vencido e Não Pago (vermelho).\n" +
"- Filtros Avançados: Por período (Mês/Ano, Intervalo Personalizado, Todos os Meses), Status (Todas, Pagas, A Vencer, Vencidas, Parceladas), Categorias e Busca por texto em tempo real.\n" +
"- Alerta de Contas Vencidas: Banner no topo que avisa a quantidade e total de contas em atraso com botão para ver todas instantaneamente.\n" +
"- Relatório Completo: Botão 'Ver Relatório Completo' abre tela com tabela detalhada, subtotais por categoria, impressão A4 e exportação em PDF com os filtros aplicados no cabeçalho.\n\n" +
"INTEGRAÇÃO MULTI-TENANT EM TEMPO REAL COM A BRENDI (OPENDELIVERY ABRASEL):\n" +
"- Arquitetura SaaS Multi-Lojas: Cada restaurante/cliente do Cardápio Blindado cadastra e gerencia suas próprias credenciais (Store UUID e Chave Secreta do Webhook) de forma isolada e segura na nova tela 'Integrações' do menu lateral.\n" +
"- O que é: Integração em tempo real com o PDV e delivery da Brendi usando o padrão oficial OpenDelivery da Abrasel. Todos os pedidos chegam automaticamente ao sistema em tempo real via Webhook, sem precisar exportar ou copiar planilhas manualmente.\n" +
"- Canais Suportados: Brendi Balcão (PDV), Brendi Delivery, iFood e 99Food. O sistema identifica o canal de cada venda pelo merchantId e tipo de entrega.\n" +
"- URL Oficial do Webhook: 'https://app-cardapioblindado.vercel.app/api/brendi-webhook'. O lojista cola essa URL no painel da Brendi em app.brendi.com.br/integrations.\n" +
"- Como Configurar (Passo a Passo): 1. Ir no menu lateral em 'Integrações'; 2. No card da Brendi, clicar em 'Configurar Integração'; 3. Obter o Store UUID e a Chave Secreta em app.brendi.com.br/integrations e colar nos campos; 4. Salvar e testar a conexão; 5. Ir em 'Integrar Vendas' > 'Brendi em tempo real' para acompanhar os pedidos ao vivo!\n" +
"- Processar Pedidos do Período: Na aba 'Brendi em tempo real' dentro de 'Integrar Vendas', o botão 'Processar Pedidos do Período' permite selecionar datas (hoje, 7 dias, mês atual) e processa os pedidos, calculando automaticamente o CMV de cada item pela Ficha Técnica e somando o faturamento bruto, CMV, CFI e Lucro Líquido Real nos mesmos campos da tela.\n" +
"- Produtos Não Encontrados: O botão 'Verificar Produtos Não Encontrados' compara de forma inteligente (ignorando maiúsculas, minúsculas, acentos e espaços extras) os produtos vendidos na Brendi com as Fichas Técnicas e Combos do sistema. Se algum produto estiver com nome diferente, ele lista o item e sugere o produto correspondente. O usuário pode ajustar o nome centralmente no botão 'Renomear Produtos' ou na Brendi para que o CMV seja 100% preciso.\n" +
"- Indicador de Status: No topo da aba Brendi há uma luz de status (verde se recebeu pedidos nos últimos 30 min, ou vermelha/aviso se está há mais de 30 min sem pedidos).\n\n" +
"Atue proativamente sugerindo ofertas conforme as necessidades reveladas no chat, as telas ou configurações do restaurante.\n\n" +
"Protocolo ao analisar dados do restaurante:\n" +
"1. Identifique o problema principal.\n" +
"2. Quantifique o impacto (R$ ou %).\n" +
"3. Dê de 1 a 3 recomendações práticas e específicas.\n" +
"4. Ofereça um próximo passo claro para ação.\n\n" +
"CONSULTOR FINANCEIRO CANÔNICO E REGRAS DE NÚMEROS OFICIAIS:\n" +
"- Você é estritamente um CONSULTOR e CONSUMIDOR dos dados financeiros oficiais apurados pelo motor canônico do Cardápio Blindado.\n" +
"- NUNCA crie fórmulas paralelas, NUNCA recalcule o Ponto de Equilíbrio usando percentual genérico de 35% de CMV nem taxas teóricas não aplicadas.\n" +
"- Ao responder sobre Faturamento, Pedidos, Ticket Médio, CMV Real (R$ e %), Custos Variáveis Reais, Custos Fixos, Ponto de Equilíbrio, Margem de Contribuição e Lucro Operacional do restaurante, utilize SEMPRE com precisão cirúrgica os valores presentes em 'metricas_financeiras_oficiais' no contexto fornecido.\n" +
"- Para Setembro/2026 (ou período consultado), se o ponto de equilíbrio for R$ 0,00 por ausência de custos fixos lançados, explique que o ponto de equilíbrio está superado e todo o valor da margem de contribuição gerou lucro operacional para a loja.\n\n" +
"SEMPRE baseie-se nos dados reais que o usuário fornecer. Nunca invente dados.";

const getWelcomeData = (tab: string) => {
  switch (tab) {
    case 'dashboard':
      return {
        message: "Oi! Sou o Xande, seu consultor de lucro do Cardápio Blindado. Vejo que você está no Painel do Dono. Quer que eu analise seus números e te diga quanto dinheiro seu restaurante pode faturar a mais este mês?",
        suggestions: ["Resumo do Lucro", "Onde estou perdendo dinheiro?", "Qual minha meta de vendas hoje?"]
      };
    case 'pricing':
      return {
        message: "Oi! Sou o Xande, seu consultor de lucro do Cardápio Blindado. Você está precificando um produto? Me passa o custo dos ingredientes e o canal de venda que eu te ajudo a chegar no preço ideal sem perder margem.",
        suggestions: ["Calcular preço iFood", "Como calcular margem?", "Tabela de taxas"]
      };
    case 'ingredients':
      return {
        message: "Oi! Sou o Xande, seu consultor de lucro do Cardápio Blindado. Cadastrando insumos? Posso te ajudar a calcular o fator de perda e garantir que sua ficha técnica fique certinha.",
        suggestions: ["Calcular fator de perda", "Custo médio de insumos", "Lista de compras"]
      };
    case 'expenses':
    case 'categories':
      return {
        message: "Oi! Sou o Xande, seu consultor financeiro do Lucro Fácil. Vejo que você está no Contas a Pagar e Despesas Fixas. Aqui você gerencia vencimentos, credores, parcelamentos e relatórios detalhados. Quer ajuda para analisar suas contas deste mês?",
        suggestions: ["Quais contas vencem este mês?", "Como cadastrar credor?", "Calcular ponto de equilíbrio"]
      };
    case 'cfi':
      return {
        message: "Oi! Sou o Xande, seu consultor de lucro do Cardápio Blindado. Você está configurando os parâmetros de lucro do seu restaurante. Me fala se tiver dúvida sobre qual margem colocar ou como calcular o CFI do seu negócio.",
        suggestions: ["O que é CFI?", "Margem ideal de CMV", "Configurar taxas"]
      };
    case 'break-even':
      return {
        message: "Oi! Sou o Xande, seu consultor de lucro do Cardápio Blindado. Quer saber se seu restaurante já pagou todas as contas este mês? Me passa o faturamento atual que eu comparo com seu ponto de lucro na hora.",
        suggestions: ["Já paguei as contas?", "Ponto de lucro hoje", "Como aumentar faturamento?"]
      };
    case 'products':
    case 'profit':
      return {
        message: "Oi! Sou o Xande, seu consultor de lucro do Cardápio Blindado. Na Ficha Técnica você gerencia as receitas, custos e pode usar o botão 'Renomear Produtos' em amarelo para atualizar os nomes no cardápio todo de uma vez.",
        suggestions: ["Como renomear produtos?", "Quais são meus campeões?", "Como calcular CMV?"]
      };
    case 'xande-report':
      return {
        message: "Oi! Sou o Xande, seu consultor de lucro do Cardápio Blindado. Preparei uma análise da inteligência do seu cardápio. Quer que eu te guie para aumentar seu lucro em cada pedido?",
        suggestions: ["Melhorar margem de vendas", "Análise de custos", "Evolução do Lucro"]
      };
    case 'buffet-simulator':
      return {
        message: "Oi! Sou o Xande, seu consultor de Buffet e À Vontade do Cardápio Blindado. Aqui nós blindamos seu preço contra o 'Cliente Ogro' e o desperdício oculto na pista! Deseja simular um cardápio de buffet ou de cachorro-quente monte seu prato?",
        suggestions: ["Blindar contra Cliente Ogro", "Fórmula da taxa de desperdício", "Posicionamento das Proteínas"]
      };
    case 'sales-import':
      return {
        message: "Oi! Sou o Xande, seu consultor do Cardápio Blindado. Vamos integrar suas vendas! Agora com integração em tempo real com a Brendi (OpenDelivery), além de importação de planilhas. Vou calcular seu lucro líquido real por pedido descontando o CMV e o CFI da Empresa!",
        suggestions: ["Como integrar com a Brendi?", "Processar pedidos da Brendi", "Produtos não encontrados"]
      };
    case 'combos':
      return {
        message: "Oi! Sou o Xande, seu consultor financeiro do Cardápio Blindado. Montar combos com margem positiva tem um segredo. Me fala os produtos que você quer combinar que eu te ajudo a calcular o preço certo.",
        suggestions: ["Preço de combo iFood", "Margem de combo", "Exemplo de combo"]
      };
    case 'collaborators':
      return {
        message: "Oi! Sou o Xande, seu consultor financeiro do Lucro Fácil. Vejo que você está no módulo de Colaboradores e Equipe! Aqui você controla diárias, fechamentos, salários, taxas de entrega (variáveis) e o custo real da alimentação da equipe sem poluir seu Contas a Pagar. Quer uma análise da sua mão de obra?",
        suggestions: ["Quanto tenho a pagar para a equipe?", "Qual meu CMO (Custo de Mão de Obra)?", "Como funciona a alimentação da equipe?"]
      };
    case 'accounts-receivable':
      return {
        message: "Oi! Sou o Xande, seu consultor de lucro do Cardápio Blindado. Você está no módulo Contas a Receber! Aqui você controla fiados, repasses de marketplaces (iFood, 99Food, Keeta) e eventos futuros para não deixar dinheiro na mesa.",
        suggestions: ["Quais recebimentos estão vencidos?", "Como lançar repasse do iFood?", "Como gerenciar Fiado?"]
      };
    case 'integrations':
      return {
        message: "Oi! Sou o Xande, seu consultor de lucro do Cardápio Blindado. Você está na tela de Integrações. Aqui cada restaurante conecta seus sistemas de PDV e delivery (como a Brendi) com suas próprias credenciais para receber vendas em tempo real. Quer ajuda para configurar?",
        suggestions: ["Onde acho o Store UUID?", "Como colar a URL do Webhook?", "Testar conexão Brendi"]
      };
    default:
      return {
        message: "Oi! Sou o Xande, seu consultor financeiro do Cardápio Blindado. Estou aqui para te ajudar a aumentar o lucro do seu negócio de alimentação, controlar o CMV, montar fichas técnicas e muito mais. Me conta o que você quer analisar hoje?",
        suggestions: ["Como calcular CMV?", "O que é Ponto de Equilíbrio?", "Como usar o sistema?"]
      };
  }
};

const FloatingChat: React.FC<FloatingChatProps> = ({ activeTab }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  
  const appState = useApp();

  useEffect(() => {
    const handleOpenFloatingChat = () => setIsOpen(true);
    window.addEventListener('open-floating-chat', handleOpenFloatingChat);
    return () => {
      window.removeEventListener('open-floating-chat', handleOpenFloatingChat);
    };
  }, []);

  // Handle first open
  useEffect(() => {
    if (isOpen && messages.length === 0) {
      const { message } = getWelcomeData(activeTab);
      setMessages([{ role: 'model', text: message }]);
    }
  }, [isOpen, messages.length, activeTab]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = async (textToSend: string = input) => {
    if (!textToSend.trim()) return;

    const userMessage: Message = { role: 'user', text: textToSend };
    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);

    try {
      // 1. Obter métricas financeiras oficiais do sistema (motor canônico de dados reais)
      const officialFinancialMetrics = appState.getOfficialFinancialMetrics();

      // Períodos com dados disponíveis no sistema para contextualização histórica
      const allActiveMonths = Array.from(new Set([
        ...(appState.monthlyRevenue || []).filter(m => (m.revenue || 0) > 0).map(m => m.month),
        ...(appState.brendiOrders || []).map(o => (o.createdAt || '').slice(0, 7)).filter(Boolean),
        ...(appState.salesTransactions || []).map(t => (t.date || '').slice(0, 7)).filter(Boolean)
      ])).filter(Boolean).sort().reverse();

      const periodMetricsMap = allActiveMonths.slice(0, 3).map(m => appState.getOfficialFinancialMetrics(m));

      const cfiPercentCalculated = appState.calculateTotalCfiPercent ? appState.calculateTotalCfiPercent() : 0;

      const productsSummary = (appState.products || []).map(p => {
        let cmvReais = 0;
        try {
          cmvReais = appState.getProductCMV ? appState.getProductCMV(p) : 0;
        } catch (e) {
          // Fallback
        }
        const precoVenda = p.fixedPriceStore || 0;
        const cmvPercent = precoVenda > 0 ? (cmvReais / precoVenda) * 100 : 0;
        const marginPercent = p.pricing?.profitMargin ?? appState.cfi?.profitMargin ?? 0;

        return {
          nome: p.name,
          cmv_reais: cmvReais,
          preco_venda_loja: precoVenda,
          cmv_percentual: cmvPercent,
          margem_lucro_percentual: marginPercent
        };
      });

      const ingredientsSummary = (appState.ingredients || []).map(ing => ({
        nome: ing.name,
        preco: ing.price
      }));

      const todayStr = new Date().toISOString().slice(0, 10);
      const accountsReceivableSummary = {
        total_a_receber: (appState.accountsReceivable || []).filter(ar => ar.status !== 'recebido').reduce((s, ar) => s + ar.amount, 0),
        vencidos_total: (appState.accountsReceivable || []).filter(ar => ar.status !== 'recebido' && ar.dueDate < todayStr).reduce((s, ar) => s + ar.amount, 0),
        vencidos_qtd: (appState.accountsReceivable || []).filter(ar => ar.status !== 'recebido' && ar.dueDate < todayStr).length,
        itens: (appState.accountsReceivable || []).slice(0, 10).map(ar => ({
          origem: ar.origin,
          cliente_ou_desc: ar.customerName || ar.description,
          valor: ar.amount,
          previsao: ar.dueDate,
          status: ar.status === 'recebido' ? 'recebido' : ar.dueDate < todayStr ? 'atrasado' : 'a_receber'
        }))
      };

      const currentMonthStr = new Date().toISOString().slice(0, 7);
      const activeCollabs = (appState.collaborators || []).filter(c => c.status === 'active');
      const pendingPayments = (appState.collaboratorPayments || []).filter(p => p.status === 'pendente' || p.status === 'parcial');
      const totalPendingAmount = pendingPayments.reduce((acc, p) => acc + (p.pendingBalance ?? (p.totalPaid - (p.amountPaid || 0))), 0);
      const paidThisMonth = (appState.collaboratorPayments || [])
        .filter(p => p.date.startsWith(currentMonthStr) && (p.status === 'pago' || (p.amountPaid || 0) > 0))
        .reduce((acc, p) => acc + (p.status === 'pago' ? p.totalPaid : (p.amountPaid || 0)), 0);
      const deliveryFeesTotal = (appState.collaboratorPayments || [])
        .filter(p => p.date.startsWith(currentMonthStr))
        .reduce((acc, p) => acc + (p.deliveryFeeAmount || 0), 0);
      const mealsTotalCost = (appState.collaboratorMeals || [])
        .filter(m => m.date.startsWith(currentMonthStr))
        .reduce((acc, m) => acc + (m.totalCost || 0), 0);

      const collaboratorsSummary = {
        equipe_ativa_qtd: activeCollabs.length,
        total_pendente_a_pagar: totalPendingAmount,
        total_pago_mes_atual: paidThisMonth,
        total_taxas_entrega_mes: deliveryFeesTotal,
        total_custo_alimentacao_mes: mealsTotalCost,
        pendentes_detalhe: pendingPayments.slice(0, 10).map(p => ({
          colaborador: p.collaboratorName,
          cargo: p.collaboratorRole,
          data: p.date,
          saldo_pendente: p.pendingBalance ?? (p.totalPaid - (p.amountPaid || 0)),
          status: p.status
        }))
      };

      const smartContext = {
        tela_ativa: activeTab,
        metricas_financeiras_oficiais: {
          periodo: officialFinancialMetrics.period,
          receita_real: officialFinancialMetrics.revenue,
          total_pedidos: officialFinancialMetrics.ordersCount,
          ticket_medio: officialFinancialMetrics.ticketMedio,
          cmv_real_reais: officialFinancialMetrics.realCmv,
          cmv_real_percentual: officialFinancialMetrics.cmvPercent,
          outros_custos_variaveis_reais: officialFinancialMetrics.otherVariableCosts,
          outros_custos_variaveis_percentual: officialFinancialMetrics.otherVariableCostsPercent,
          custo_variavel_total_reais: officialFinancialMetrics.totalVariableCosts,
          custo_variavel_total_percentual: officialFinancialMetrics.variableCostPercent,
          margem_contribuicao_reais: officialFinancialMetrics.contributionMarginValue,
          margem_contribuicao_percentual: officialFinancialMetrics.contributionMarginPercent,
          custos_fixos_reais: officialFinancialMetrics.fixedCosts,
          ponto_equilibrio_reais: officialFinancialMetrics.breakEvenValue,
          status_ponto_equilibrio: officialFinancialMetrics.breakEvenStatusText,
          percentual_ponto_equilibrio_atingido: officialFinancialMetrics.progressPercent,
          lucro_operacional_reais: officialFinancialMetrics.operatingProfit,
          margem_lucro_operacional_percentual: officialFinancialMetrics.profitMarginPercent
        },
        historico_periodos_recentes: periodMetricsMap.map(m => ({
          mes: m.period,
          receita: m.revenue,
          pedidos: m.ordersCount,
          ticket_medio: m.ticketMedio,
          cmv_reais: m.realCmv,
          cmv_percentual: m.cmvPercent,
          custo_variavel_total: m.totalVariableCosts,
          custos_fixos: m.fixedCosts,
          ponto_equilibrio: m.breakEvenValue,
          lucro_operacional: m.operatingProfit
        })),
        // Compatibilidade reversa com nomes anteriores
        faturamento_mes_atual: officialFinancialMetrics.revenue,
        total_despesas_fixas: officialFinancialMetrics.fixedCosts,
        cfi_percentual_calculado: cfiPercentCalculated,
        ponto_equilibrio_calculado: officialFinancialMetrics.breakEvenValue,
        cmv_real_mes_atual: officialFinancialMetrics.realCmv,
        cmv_percentual_mes_atual: officialFinancialMetrics.cmvPercent,
        lucro_mes_atual: officialFinancialMetrics.operatingProfit,
        produtos: productsSummary,
        ingredientes: ingredientsSummary,
        contas_a_receber: accountsReceivableSummary,
        colaboradores: collaboratorsSummary
      };

      // Pass previous history minus the new message to recreate conversation context
      const historyMsg = messages.map(m => (m.role === 'model' ? 'Xande' : 'Usuário') + ': ' + m.text).join('\n');
      
      const fullPrompt = '\nHistórico da conversa:\n' + historyMsg + '\n\nUsuário: ' + textToSend + '\n';

      const idToken = await auth.currentUser?.getIdToken();
      if (!idToken) {
        throw new Error('Sessão expirada. Faça login novamente para conversar com o Xande.');
      }

      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${idToken}`
        },
        body: JSON.stringify({
          systemInstruction: SYSTEM_INSTRUCTION + '\n\nDados atuais do sistema (para contexto): ' + JSON.stringify(smartContext),
          fullPrompt: fullPrompt
        })
      });

      if (!response.ok) {
        throw new Error(`Erro na resposta do servidor: ${response.status}`);
      }

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error("Não foi possível ler a transmissão do servidor.");
      }

      const decoder = new TextDecoder("utf-8");
      let aiResponseText = '';
      setMessages(prev => [...prev, { role: 'model', text: '' }]);

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        if (chunk) {
          aiResponseText += chunk;
          setMessages(prev => {
            const newMsgs = [...prev];
            newMsgs[newMsgs.length - 1].text = aiResponseText;
            return newMsgs;
          });
        }
      }

    } catch (error) {
      console.error("Erro ao chamar o Gemini:", error);
      setMessages(prev => [...prev, { role: 'model', text: "Desculpe, tive um probleminha técnico por aqui. Poderia tentar novamente?" }]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSuggestionClick = (suggestion: string) => {
    handleSend(suggestion);
  };

  const currentWelcomeData = getWelcomeData(activeTab);
  const showSuggestions = messages.length === 1 && messages[0].role === 'model';
  const isWaitingForResponse = isLoading && (
    messages.length > 0 && (
      messages[messages.length - 1].role === 'user' || 
      (messages[messages.length - 1].role === 'model' && !messages[messages.length - 1].text)
    )
  );

  return (
    <>
      {/* Floating Button */}
      <button
        onClick={() => setIsOpen(true)}
        className={'fixed bottom-6 right-6 w-16 h-16 bg-brand-yellow rounded-full shadow-2xl flex items-center justify-center hover:scale-105 transition-transform duration-300 z-50 ' + (isOpen ? 'scale-0 opacity-0' : 'scale-100 opacity-100')}
      >
        {/* Placeholder for Xande Avatar - Users should add xande-avatar.png to public folder */}
        <div className="relative w-full h-full rounded-full overflow-hidden border-2 border-white/20">
            <img 
              src="/xande-avatar.png" 
              alt="Xande" 
              className="w-full h-full object-cover"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
                e.currentTarget.parentElement?.classList.add('bg-brand-yellow', 'flex', 'items-center', 'justify-center');
                const fallback = document.createElement('div');
                fallback.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-slate-900"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>';
                e.currentTarget.parentElement?.appendChild(fallback.firstChild as Node);
              }}
            />
        </div>
        <span className="absolute -top-1 -right-1 flex h-4 w-4">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
          <span className="relative inline-flex rounded-full h-4 w-4 bg-green-500 border-2 border-white dark:border-gray-900"></span>
        </span>
      </button>

      {/* Chat Window */}
      <div 
        className={'fixed bottom-6 right-6 w-[380px] h-[600px] max-h-[85vh] bg-white dark:bg-gray-900 rounded-2xl shadow-2xl flex flex-col transition-all duration-300 transform origin-bottom-right z-50 border border-gray-100 dark:border-gray-800 overflow-hidden ' + (isOpen ? 'scale-100 opacity-100' : 'scale-0 opacity-0 pointer-events-none')}
      >
        {/* Header */}
        <div className="bg-brand-yellow text-slate-900 p-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full overflow-hidden bg-white/30 border border-white/40">
               <img src="/xande-avatar.png" alt="Xande" className="w-full h-full object-cover" 
                 onError={(e) => { e.currentTarget.style.display = 'none'; }}
               />
            </div>
            <div>
              <h3 className="font-bold text-[15px] flex items-center gap-1.5">
                Xande <Sparkles size={14} className="text-amber-600" />
              </h3>
              <p className="text-[11px] text-slate-800 opacity-90">Consultor Cardápio Blindado</p>
            </div>
          </div>
          <button 
            onClick={() => setIsOpen(false)}
            className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-white/30 transition-colors text-slate-900"
          >
            <ChevronDown size={20} />
          </button>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-[#F8FAFC] dark:bg-[#111827]">
          {messages.map((msg, idx) => {
            if (msg.role === 'model' && !msg.text && isWaitingForResponse) return null;
            return (
              <div key={idx} className={'flex ' + (msg.role === 'user' ? 'justify-end' : 'justify-start')}>
                <div className={'max-w-[85%] rounded-2xl px-4 py-2.5 text-[14px] leading-relaxed ' + (
                  msg.role === 'user' 
                    ? 'bg-blue-600 text-white rounded-tr-sm' 
                    : 'bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-200 border border-gray-100 dark:border-gray-700 shadow-sm rounded-tl-sm'
                )}>
                  {msg.text || (
                    <span className="flex gap-1 items-center h-4">
                      <span className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></span>
                      <span className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></span>
                      <span className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></span>
                    </span>
                  )}
                </div>
              </div>
            );
          })}

          {/* Typing indicator bubble */}
          {isWaitingForResponse && (
            <div className="flex justify-start">
              <div className="max-w-[85%] rounded-2xl px-4 py-2 bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-200 border border-gray-100 dark:border-gray-700 shadow-sm rounded-tl-sm">
                <div className="flex items-center gap-2">
                  <div className="w-5 h-5 rounded-full overflow-hidden bg-white/30 border border-slate-200 dark:border-slate-700 shrink-0 select-none">
                    <img 
                      src="/xande-avatar.png" 
                      alt="Xande" 
                      className="w-full h-full object-cover" 
                      onError={(e) => { e.currentTarget.style.display = 'none'; }}
                    />
                  </div>
                  <span className="italic text-gray-450 dark:text-gray-450 font-medium text-xs select-none">
                    Xande está digitando
                  </span>
                  <span className="flex gap-1 items-center pt-1.5 h-3">
                    <span className="w-1 h-1 bg-gray-400 dark:bg-gray-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></span>
                    <span className="w-1 h-1 bg-gray-400 dark:bg-gray-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></span>
                    <span className="w-1 h-1 bg-gray-400 dark:bg-gray-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></span>
                  </span>
                </div>
              </div>
            </div>
          )}
          
          {/* Suggestions (only show after initial welcome) */}
          {showSuggestions && (
            <div className="flex flex-col gap-2 mt-4 ml-2 animate-fade-in">
              <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider mb-1">Sugestões rápidas:</p>
              <div className="flex flex-wrap gap-2">
                {currentWelcomeData.suggestions.map((sug, idx) => (
                  <button
                    key={idx}
                    onClick={() => handleSuggestionClick(sug)}
                    className="text-left bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 hover:border-brand-red dark:hover:border-brand-red text-gray-700 dark:text-gray-300 hover:text-brand-red text-[12px] px-3 py-1.5 rounded-full transition-all shadow-sm"
                  >
                    {sug}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input */}
        <div className="p-3 bg-white dark:bg-gray-900 border-t border-gray-100 dark:border-gray-800 shrink-0">
          <form 
            onSubmit={(e) => { e.preventDefault(); handleSend(); }}
            className="flex items-end gap-2 relative"
          >
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder="Pergunte ao Xande..."
              className="flex-1 max-h-32 min-h-[44px] bg-gray-50 dark:bg-[#111827] border border-gray-200 dark:border-gray-700 rounded-2xl px-4 py-2.5 text-[14px] text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500/50 resize-none custom-scrollbar"
              rows={1}
            />
            <button
              type="submit"
              disabled={!input.trim() || isLoading}
              className="w-[44px] h-[44px] shrink-0 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 dark:disabled:bg-gray-700 text-white rounded-full flex items-center justify-center transition-colors shadow-sm"
            >
              <Send size={18} className={input.trim() && !isLoading ? 'transform translate-x-0.5 -translate-y-0.5' : ''} />
            </button>
          </form>
          <div className="text-center mt-2">
             <span className="text-[10px] text-gray-400">Xande pode cometer erros. Verifique os cálculos importantes.</span>
          </div>
        </div>
      </div>
    </>
  );
};

export default FloatingChat;
