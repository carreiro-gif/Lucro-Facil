export interface HelpArticleEntry {
  id: string;
  sectionId:
    | 'primeiros-passos'
    | 'cmv-insumos'
    | 'cfi-despesas'
    | 'precificacao-combos'
    | 'ofertas-vendas'
    | 'integracoes-operacao'
    | 'campanhas-trial';
  sectionTitle: string;
  title: string;
  plainSummary: string;
  steps: string[];
  practicalExample: string;
  alerts: string[];
  relatedModuleIds: string[];
  relatedRuleIds: string[];
}

export const HELP_ARTICLES: HelpArticleEntry[] = [
  {
    id: 'configuracao-inicial-ordem-correta',
    sectionId: 'primeiros-passos',
    sectionTitle: 'Primeiros Passos',
    title: 'Como configurar sua loja pela primeira vez na ordem certa',
    plainSummary:
      'Preencher o Cardápio Blindado na ordem correta garante que seu CFI, suas fichas técnicas e os preços sugeridos funcionem sem distorções desde o primeiro dia.',
    steps: [
      '1. Acesse Despesas Fixas e cadastre contas recorrentes da empresa (aluguel, luz, água, internet, pró-labore, salários fixos), marcando-as como Jurídica.',
      '2. Acesse CFI da Empresa (dna) para preencher taxas de débito, crédito, voucher, imposto médio, marketing e royalties (e escolher o modo de custo fixo: Média ou Mês Atual).',
      '3. Se vender em aplicativos, acesse Combos > Configurações de Marketplace para definir as taxas globais padrão de iFood, 99Food e Keeta (também ajustáveis por produto em Preço de Venda).',
      '4. Acesse Faturamento e registre quanto a loja vendeu ou costuma vender por mês.',
      '5. Acesse Insumos / Sub-receitas e cadastre ingredientes, molhos da casa e embalagens usando sempre a unidade que vai na receita (UN, G ou ML) e o % de perda.',
      '6. Acesse Ficha Técnica (CMV), crie seus produtos e monte a receita completa incluindo embalagens.',
      '7. Confira Preço de Venda e registre os preços definitivos praticados em Lucro Atual (para produtos) e em Combos.'
    ],
    practicalExample:
      'Se você tentar olhar o Preço de Venda antes de cadastrar Despesas Fixas e Faturamento, o peso da sua estrutura fixa estará zerado ou subestimado.',
    alerts: [
      'Gastos pessoais do proprietário devem ser marcados como Física em Despesas Fixas para não contaminar os preços do cardápio.',
      'Nunca esqueça papel acoplado, saco kraft e caixas dentro da Ficha Técnica (CMV).'
    ],
    relatedModuleIds: ['expenses', 'dna', 'combos', 'billing', 'ingredients', 'products', 'pricing', 'profit'],
    relatedRuleIds: ['cfi-empresa', 'separacao-juridica-fisica', 'cmv-tecnico', 'precificacao-loja']
  },
  {
    id: 'cadastro-insumos-perda-e-unidades',
    sectionId: 'cmv-insumos',
    sectionTitle: 'Insumos e Ficha Técnica (CMV)',
    title: 'Como cadastrar insumos, perdas (%) e sub-receitas sem errar a escala',
    plainSummary:
      'O sistema calcula o custo real do insumo dividindo o preço da embalagem pela quantidade aproveitável após descontar o percentual de perda.',
    steps: [
      'Escolha a unidade compatível com a receita em Insumos / Sub-receitas: UN (unidade), G (grama) ou ML (mililitro).',
      'Converta pacotes de quilo ou litro na quantidade da embalagem: 1 kg = 1000 G; 1 L = 1000 ML.',
      'Informe no campo Perda (%) quanto se perde na limpeza, degelo ou preparo (ex.: se de 1000g sobram 800g úteis, a perda é 20%).',
      'Para molhos, temperos ou blends produzidos na casa, ative Sub-receita, adicione os insumos usados e informe o rendimento total.'
    ],
    practicalExample:
      '1 kg de bacon por R$ 40,00 com 20% de perda na chapa: cadastre 1000 G, preço R$ 40,00 e perda 20. O sistema calcula 800 G úteis e custo real de R$ 0,05/G.',
    alerts: [
      'Não digite Fator de Correção (ex.: 1,25) no campo Perda (%): o campo espera o percentual perdido (20), porque a fórmula do código faz Quantidade * (1 - Perda / 100).',
      'Na importação de nota fiscal (Entrada de Compras XML), use o conversionFactor para transformar caixas ou fardos da NF-e na unidade UN/G/ML do insumo.'
    ],
    relatedModuleIds: ['ingredients', 'products', 'purchase-entry'],
    relatedRuleIds: ['perda-percentual-rendimento', 'conversao-unidades', 'sub-receitas']
  },
  {
    id: 'cfi-e-separacao-patrimonial',
    sectionId: 'cfi-despesas',
    sectionTitle: 'CFI e Despesas',
    title: 'Como funciona o CFI da Empresa e a separação entre Jurídica e Física',
    plainSummary:
      'O CFI transforma suas despesas fixas mensais e encargos de venda em uma porcentagem que cada prato ajuda a pagar, mantendo contas pessoais fora da conta da empresa.',
    steps: [
      'Em Despesas Fixas, classifique toda conta da loja como Jurídica e qualquer gasto particular do dono como Física.',
      'Para compras parceladas (1 a 240x), informe a data de vencimento (dueDate) para que cada parcela caia na competência correta nos relatórios mensais.',
      'Em CFI da Empresa, escolha entre média de até 12 meses (AVERAGE) ou mês atual (CURRENT_MONTH) e preencha taxas de cartão, voucher, impostos, royalties e marketing.'
    ],
    practicalExample:
      'Despesas Fixas Jurídicas de R$ 10.000 sobre Faturamento de R$ 50.000 = 20% de Custo Fixo. Somando 2,5% de média de cartão + 6% de imposto = 28,5% de CFI Total.',
    alerts: [
      'Despesas antigas sem o campo tipo_patrimonio preenchido são tratadas como Jurídica até serem reclassificadas.',
      'Existe pendência técnica registrada entre calculateFixedCostPercent (que lê month) e getOfficialFinancialMetrics (que lê dueDate via getExpenseEffectiveMonth).'
    ],
    relatedModuleIds: ['dna', 'expenses', 'billing'],
    relatedRuleIds: ['cfi-empresa', 'separacao-juridica-fisica', 'competencia-despesas-parcelas']
  },
  {
    id: 'precificacao-inversa-e-combos',
    sectionId: 'precificacao-combos',
    sectionTitle: 'Precificação e Combos',
    title: 'Como calcular o Preço de Venda na Loja, nos Apps e nos Combos',
    plainSummary:
      'O Cardápio Blindado utiliza o Markup Inverso (divisão por 1 menos o total de taxas) para garantir que comissão de aplicativo e CFI não destruam sua margem de lucro.',
    steps: [
      'No canal Loja Física, o sistema divide o CMV por (1 - (CFI % + Margem Desejada %)/100).',
      'Nos Marketplaces (iFood, PV CI, 99Food e Keeta), soma-se ao preço base eventuais valores de Entrega R$, CI R$ e Cupom R$, dividindo por (1 - (Comissão % + Pagamento Online % + Antecipação %)/100).',
      'Em Combos, confira a coluna PREÇO SUGERIDO logo após CMV COMBO para comparar com seu PV LOJA definitivo (fixedPriceStore).'
    ],
    practicalExample:
      'Combo com CMV R$ 15,00, CFI 30% e margem 15%: Preço Sugerido = 15 / (1 - 0,45) = R$ 27,27. Se você colocar PV Loja de R$ 24,90, a tabela exibirá alerta âmbar de -R$ 2,37 abaixo do sugerido.',
    alerts: [
      'Para alterar e salvar o preço definitivo praticado na loja (fixedPriceStore) de produtos existentes, utilize a aba Lucro Atual; para combos, utilize Combos ou Lucro Atual. A tela Ofertas Inteligentes não oferece edição do preço definitivo de produtos já cadastrados (apenas grava o preço inicial ao criar um novo produto âncora).',
      'As taxas globais padrão dos aplicativos (platformConfig) são configuradas na aba Configurações de Marketplace dentro de Combos, ou ajustadas por item em Preço de Venda.',
      'A aba Calculadora é uma ferramenta avulsa em memória e não altera configurações salvas da loja.'
    ],
    relatedModuleIds: ['pricing', 'combos', 'profit', 'calculator'],
    relatedRuleIds: ['precificacao-loja', 'precificacao-marketplace', 'combos']
  },
  {
    id: 'ofertas-inteligentes-regua-da-casa',
    sectionId: 'ofertas-vendas',
    sectionTitle: 'Ofertas e Engenharia de Cardápio',
    title: 'Como usar as 4 Listas, a Régua da Casa e os Produtos Turbinados',
    plainSummary:
      'Antes de baixar preços, você divide o cardápio nas 4 Listas, descobre a margem média dos campeões (Régua da Casa) e combina itens com acompanhamentos de alto lucro.',
    steps: [
      'Em Ofertas Inteligentes, verifique ou marque os Campeões de Venda (top 20% em volume) e os Produtos Parados.',
      'Clique para calcular a Régua da Casa (média de margem dos campeões).',
      'Identifique ou cadastre Produtos Turbinados (Âncoras) com CMV abaixo de 30% e margem pelo menos 10% acima da Régua da Casa.',
      'Use Oferta Salva Margem quando um Campeão de Venda estiver no grupo Produto Magro; use Oferta do Dia para Gordo + Turbinado; restrinja Oferta Chamariz a lançamentos ou inaugurações.'
    ],
    practicalExample:
      'Se sua Régua da Casa é 18%, uma batata frita com CMV de 18% e margem de 35% é Turbinada e pode ser vendida junto de um burger magro para salvar a margem do pedido.',
    alerts: [
      'Nunca rode Oferta Chamariz diariamente sem acompanhar o caixa.'
    ],
    relatedModuleIds: ['smart-offers', 'combos', 'sales-import'],
    relatedRuleIds: ['quatro-listas', 'regua-da-casa', 'ofertas-inteligentes']
  },
  {
    id: 'ponto-de-equilibrio-e-custos-variaveis',
    sectionId: 'ofertas-vendas',
    sectionTitle: 'Resultado e Equilíbrio',
    title: 'Entendendo Margem de Contribuição, Custos Variáveis e Ponto de Equilíbrio',
    plainSummary:
      'O Ponto de Equilíbrio revela exatamente quanto faturar no mês para cobrir despesas fixas jurídicas, CMV Real das vendas e custos variáveis extras.',
    steps: [
      'Lance gastos variáveis operacionais extras (como taxas de motoboy) em Custos Variáveis com status Ativo.',
      'Mantenha vendas e faturamento atualizados para apurar o CMV Real ponderado.',
      'Acompanhe em Ponto de Equilíbrio o valor mínimo em R$ e em quantidade de pedidos para empatar as contas do mês.'
    ],
    practicalExample:
      'Com R$ 12.000 de despesas fixas jurídicas e Margem de Contribuição de 55%, o Ponto de Equilíbrio é R$ 12.000 / 0,55 = R$ 21.818,18.',
    alerts: [
      'Lançamentos em Custos Variáveis na categoria "CMV" são ignorados automaticamente no cálculo de outros custos variáveis para não somar duas vezes em cima das fichas técnicas.'
    ],
    relatedModuleIds: ['break-even', 'variable-costs', 'expenses', 'dashboard'],
    relatedRuleIds: ['margem-contribuicao', 'ponto-de-equilibrio', 'lucro-operacional', 'custos-variaveis']
  },
  {
    id: 'brendi-e-integracao-vendas',
    sectionId: 'integracoes-operacao',
    sectionTitle: 'Integrações e Vendas Reais',
    title: 'Como conectar a Brendi e garantir que 100% das vendas calculem CMV Real',
    plainSummary:
      'A integração Brendi recebe pedidos via OpenDelivery sem duplicação e cruza cada item vendido com a Ficha Técnica pelo ID ou nome exato.',
    steps: [
      'Em Integrações, informe o Store UUID e a Chave Secreta obtidos no painel da Brendi.',
      'Configure a URL oficial do webhook no painel da Brendi.',
      'Em Integrar Vendas, processe os pedidos do período desejado ou importe planilhas XLSX/CSV complementares.',
      'Caso algum item apareça sem correspondência, use o botão Renomear Produtos em Ficha Técnica (CMV) para igualar o nome exato.'
    ],
    practicalExample:
      'Se na Brendi o item se chama "X-Bacon Duplo" e no Cardápio Blindado estava "Bacon Duplo", basta renomear em Ficha Técnica (CMV) para que todas as telas reconheçam o produto.',
    alerts: [
      'O motor de CMV Real nunca faz correspondência aproximada (fuzzy) para não atribuir receita ao prato errado.'
    ],
    relatedModuleIds: ['integrations', 'sales-import', 'products'],
    relatedRuleIds: ['cmv-real-vendas']
  },
  {
    id: 'trial-14-dias-vs-campanha-15-dias',
    sectionId: 'campanhas-trial',
    sectionTitle: 'Trial e Campanhas',
    title: 'Diferença entre o Trial de 14 dias do sistema e os 15 dias da Campanha Inteligente iFood',
    plainSummary:
      'O período gratuito de avaliação do Cardápio Blindado é de 14 dias corridos; já a recomendação de 15 dias refere-se apenas ao teste de Campanha Inteligente no iFood.',
    steps: [
      'Ao criar sua conta, acompanhe seus 14 dias grátis de blindagem no painel e em Meu Plano / Financeiro.',
      'Ao usar Simular Descontos para testar a Campanha Inteligente do iFood (ex.: R$ 100/dia), acompanhe a performance no Portal do Parceiro iFood por 15 dias antes de aumentar orçamento.'
    ],
    practicalExample:
      'São dois prazos independentes: 14 dias para testar a plataforma Cardápio Blindado e 15 dias para validar retorno de mídia dentro do iFood.',
    alerts: [
      'Nunca confunda prazo operacional de campanha de marketplace com duração do período de teste do software.'
    ],
    relatedModuleIds: ['my-plan', 'plans', 'smart-simulator', 'help'],
    relatedRuleIds: ['trial-sistema-14-dias']
  }
];
