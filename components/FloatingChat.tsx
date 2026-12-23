import React, { useState, useRef, useEffect } from 'react';
import { MessageSquare, X, Send, ChevronDown, User, Bot, Sparkles } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { auth } from '../firebase';
import { buildXandeSystemInstruction } from '../knowledge/systemGuide';

interface Message {
  role: 'user' | 'model';
  text: string;
}

interface FloatingChatProps {
  activeTab: string;
}

// Base única: knowledge/systemGuide.ts (mesma da tela de Ajuda). Mudou o sistema, atualize lá.
const SYSTEM_INSTRUCTION = buildXandeSystemInstruction();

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
        message: "Oi! Sou o Xande, seu consultor do Cardápio Blindado. Vejo que você está no Contas a Pagar e Despesas Fixas. Aqui você gerencia vencimentos, credores, parcelamentos e relatórios detalhados. Quer ajuda para analisar suas contas deste mês?",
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
        message: "Oi! Sou o Xande, seu consultor do Cardápio Blindado. Vejo que você está no módulo de Colaboradores e Equipe! Aqui você controla diárias, fechamentos, salários, taxas de entrega (variáveis) e o custo real da alimentação da equipe sem poluir seu Contas a Pagar. Quer uma análise da sua mão de obra?",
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
    case 'catalog-central':
      return {
        message: "Oi! Sou o Xande, seu consultor do Cardápio Blindado. No Cardápio você monta a ficha técnica de cada produto e vê o custo (CMV) na hora. Quer ajuda com receita, foto do lanche ou preço?",
        suggestions: ["Como montar ficha técnica?", "Como colocar foto do lanche?", "Meu CMV está alto, e agora?"]
      };
    case 'smart-offers':
      return {
        message: "Oi! Sou o Xande, seu consultor do Cardápio Blindado. O Raio-X cruza venda com lucro: Estrelas, Burros de Carga, Enigmas e Abacaxis. Quer que eu explique cada grupo e a promoção certa?",
        suggestions: ["O que é Burro de Carga?", "Qual promoção usar?", "Como dar desconto sem perder lucro?"]
      };
    case 'wildcard-product':
      return {
        message: "Oi! Sou o Xande, seu consultor do Cardápio Blindado. Produto Alavanca é o item barato de fazer que o cliente valoriza e puxa a venda. Quer simular preço ou custo para bater o lucro alvo?",
        suggestions: ["O que é produto alavanca?", "Como simular?", "Quais são minhas alavancas?"]
      };
    case 'dna':
      return {
        message: "Oi! Sou o Xande, seu consultor do Cardápio Blindado. Aqui nos Custos Fixos (CFI) você vê quanto a casa consome de cada venda, por média ou por mês, e cadastra as bandeiras de cartão e voucher. Onde está sua dúvida?",
        suggestions: ["O que é CFI?", "Média ou mês escolhido?", "Como cadastrar bandeiras?"]
      };
    case 'help':
      return {
        message: "Oi! Sou o Xande, seu consultor e suporte do Cardápio Blindado. Pode perguntar qualquer coisa do sistema, com suas palavras, que eu ensino passo a passo onde clicar.",
        suggestions: ["Como começo do zero?", "Onde cadastro despesa?", "O que é CMV e CFI?"]
      };
    default:
      return {
        message: "Oi! Sou o Xande, seu consultor e suporte do Cardápio Blindado. Estou aqui para te ajudar a aumentar o lucro do seu negócio de alimentação, controlar o CMV, montar fichas técnicas e muito mais. Me conta o que você quer analisar hoje?",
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
