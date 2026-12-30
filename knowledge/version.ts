export type KnowledgeValidationStatus =
  | 'EM_CONSTRUCAO'
  | 'VALIDADA_CONTRA_CODIGO_PENDENTE_CONEXAO'
  | 'PRODUCAO';

export interface KnowledgeBaseVersion {
  version: string;
  systemName: string;
  createdAt: string;
  lastReviewedAt: string;
  validationStatus: KnowledgeValidationStatus;
  verifiedAgainstCodebase: string;
  trialPolicy: {
    officialTrialDays: number;
    sources: Array<{ file: string; detail: string }>;
    clarificationOn15Days: string;
  };
  changelog: Array<{
    version: string;
    date: string;
    summary: string;
  }>;
}

export const KNOWLEDGE_BASE_VERSION: KnowledgeBaseVersion = {
  version: '2.2.1',
  systemName: 'Cardápio Blindado',
  createdAt: '2026-11-13',
  lastReviewedAt: '2026-12-30',
  validationStatus: 'VALIDADA_CONTRA_CODIGO_PENDENTE_CONEXAO',
  verifiedAgainstCodebase: 'Base única knowledge/systemGuide.ts ligada ao Xande (FloatingChat) e à tela de Ajuda atualizada em 2026-12-30, refletindo o sistema atual',
  trialPolicy: {
    officialTrialDays: 14,
    sources: [
      {
        file: 'context/AuthContext.tsx',
        detail: 'Linhas 129 e 263 definem trialEnd como data de criação + 14 dias (14 * 24 * 60 * 60 * 1000 ms).'
      },
      {
        file: 'components/TrialBlindagemWidget.tsx',
        detail: 'Linha 61 calcula contagem regressiva de 14 dias a partir de trialStart/createdAt.'
      },
      {
        file: 'components/AuthScreen.tsx',
        detail: 'Linhas 370, 406, 522, 669, 728 e 869 exibem 14 dias de blindagem/descoberta.'
      },
      {
        file: 'pages/PlansPricing.tsx',
        detail: 'Linhas 270, 333 e 360 informam 14 dias grátis.'
      },
      {
        file: 'App.tsx',
        detail: 'Linhas 561-567 calculam dias restantes até profile.trialEnd.'
      }
    ],
    clarificationOn15Days:
      'As ocorrências de "15 dias" em pages/SmartSimulator.tsx (linhas 569 e 648) e pages/Help.tsx (linha 732) referem-se exclusivamente ao prazo sugerido para monitorar resultados da Campanha Inteligente do iFood, e NÃO ao período de teste gratuito (trial) do Cardápio Blindado.'
  },
  changelog: [
    {
      version: '2.2.1',
      date: '2026-12-30',
      summary:
        'Correção do isolamento Brendi: a ligação da loja com a Brendi agora sobrevive ao recarregar a página (antes a loja dona dos pedidos também zerava). Loja sem ligação continua enxergando zero pedidos. Base do Xande/Ajuda atualizada na mesma entrega.'
    },
    {
      version: '2.2.0',
      date: '2026-12-30',
      summary:
        'Isolamento entre lojas e replicação confiável: pedidos Brendi só aparecem na loja ligada àquela Brendi em Integrações (loja sem ligação enxerga zero pedidos, nunca os de outra loja); replicar dados entre lojas lê origem e destino frescos do servidor, grava em transação, confere a persistência e só mostra sucesso depois de confirmar. Base do Xande/Ajuda atualizada na mesma entrega.'
    },
    {
      version: '2.1.0',
      date: '2026-12-30',
      summary:
        'Precificação: preço praticado igual no Cardápio e na Precificação, lucro no preço praticado por canal, selo de Campanha Inteligente por item e barra de lucro só na venda direta (mestra), com marketplaces derivando o mesmo lucro e ajuste avançado opcional. Base do Xande/Ajuda atualizada na mesma entrega.'
    },
    {
      version: '2.0.0',
      date: '2026-12-23',
      summary:
        'Xande consultor/suporte e tela de Ajuda atualizados para o sistema atual a partir da base única knowledge/systemGuide.ts: abas integradas, Despesas com importação/sugeridas/parcelas sem limite, CUSTOS FIXOS (CFI) média ou mês/editor de bandeiras/compor margem, Insumos e Cardápio com foto, Raio-X do Cardápio, Produto Alavanca, Promoções, Ponto de Equilíbrio, Brendi, multi-lojas, mascote, números formatados e hover. Regra: toda mudança no sistema atualiza a base na mesma entrega.'
    },
    {
      version: '2.0.0',
      date: '2026-11-13',
      summary:
        'Etapa 1C: correção das divergências comprovadas na Etapa 1B em regras (cmv-tecnico, cfi-empresa, competencia-despesas-parcelas, precificacao-loja, margem-contribuicao, ponto-de-equilibrio), módulos (shopping-list, dna, pricing, aliases), artigos de ajuda e pend-09, além do fortalecimento dos testes de integridade documental.'
    },
    {
      version: '1.0.0',
      date: '2026-11-13',
      summary:
        'Criação inicial da base oficial de conhecimento do Cardápio Blindado (Etapa 1A), consolidando regras financeiras comprovadas no código, catálogo completo de rotas e módulos, artigos didáticos e pendências registradas sem alterar o sistema em execução.'
    }
  ]
};
