export type RuleValidationStatus = 'COMPROVADA' | 'PENDENTE_DE_VALIDACAO';

export interface CodeReference {
  file: string;
  symbol: string;
  lines?: string;
}

export interface FormulaComponent {
  name: string;
  meaning: string;
}

export interface FinancialRule {
  id: string;
  title: string;
  category:
    | 'CMV_FICHA_TECNICA'
    | 'CFI_DESPESAS'
    | 'PRECIFICACAO'
    | 'COMBOS'
    | 'INDICADORES_RESULTADO'
    | 'OFERTAS_CARDAPIO'
    | 'COMERCIAL_TRIAL';
  validationStatus: RuleValidationStatus;
  plainSummary: string;
  formula?: string;
  components?: FormulaComponent[];
  criteriaAndExceptions: string[];
  practicalExample: string;
  codeReferences: CodeReference[];
  pendingNote?: string;
}

export interface GlossaryTerm {
  term: string;
  simpleDefinition: string;
  technicalContext: string;
  codeReference?: CodeReference;
}

export const FINANCIAL_RULES: FinancialRule[] = [
  {
    id: 'cmv-tecnico',
    title: 'CMV Técnico (Custo da Ficha Técnica)',
    category: 'CMV_FICHA_TECNICA',
    validationStatus: 'COMPROVADA',
    plainSummary:
      'É quanto custa, em reais ou em porcentagem, produzir uma unidade de um prato ou lanche usando exatamente as quantidades de ingredientes e embalagens cadastradas na ficha técnica.',
    formula:
      'CMV Unitário (R$) = Soma de (Custo Real Unitário do Insumo * Quantidade na Receita); CMV (%) = (CMV Unitário / Preço de Venda) * 100',
    components: [
      {
        name: 'Custo Real Unitário do Insumo',
        meaning: 'Valor unitário do ingrediente já corrigido pela perda percentual.'
      },
      {
        name: 'Quantidade na Receita',
        meaning: 'Porção exata utilizada na ficha técnica (na mesma unidade do insumo: UN, G ou ML).'
      },
      {
        name: 'Preço de Venda',
        meaning: 'Valor pelo qual o item é vendido na loja ou no canal analisado.'
      }
    ],
    criteriaAndExceptions: [
      'O sistema possui três funções distintas que não devem ser tratadas como equivalentes: AppContext.getProductCMV, cmvEngine.calculateProductCmv e AppContext.getCmvAvgPercent.',
      'AppContext.getProductCMV (context/AppContext.tsx, linhas 1410-1417): soma (getIngredientRealCost(ing) * item.quantity) sem arredondamento intermediário ou final; se o produto não tiver ingredientes ou algum ingrediente da ficha não existir no cadastro, apenas ignora o item ausente na soma (retornando R$ 0,00 quando não há itens válidos).',
      'cmvEngine.calculateProductCmv (services/cmvEngine.ts, linhas 53-90): motor canônico usado na apuração real de vendas; exige ficha não vazia e todos os insumos presentes. Arredonda o custo real unitário de cada insumo para 4 casas decimais (toFixed(4) em cmvEngine.getIngredientRealCost, linha 46) e o CMV unitário do produto para 2 casas decimais (toFixed(2), linha 87). Se algum insumo estiver ausente no cadastro, não ignora silenciosamente: marca hasValidFicha: false com unitCmv: 0 e não inventa custo nem aplica percentual estimado.',
      'AppContext.getCmvAvgPercent (context/AppContext.tsx, linhas 1488-1506): calcula a média simples do CMV% apenas dos produtos que atendem simultaneamente a três critérios: possuir ingredientes cadastrados (length > 0), getProductCMV > 0 e fixedPriceStore > 0. Se nenhum produto cumprir todos esses critérios, retorna o fallback de 35% do contexto.',
      'Faixas de referência utilizadas nos painéis consultivos (XandePanel / Help): 28% a 35% saudável; acima de 38% alerta; 41%/42% ou mais crítico.'
    ],
    practicalExample:
      'Um hambúrguer usa 1 pão (R$ 1,50), 150g de carne (R$ 5,40), 30g de queijo (R$ 1,80) e embalagem (R$ 1,30). O CMV técnico é R$ 10,00. Vendido a R$ 32,00, o CMV% é 31,25%.',
    codeReferences: [
      { file: 'context/AppContext.tsx', symbol: 'getProductCMV / getCmvAvgPercent', lines: '1410-1506' },
      { file: 'services/cmvEngine.ts', symbol: 'getIngredientRealCost / calculateProductCmv', lines: '20-90' }
    ]
  },
  {
    id: 'cmv-real-vendas',
    title: 'CMV Real por Vendas',
    category: 'CMV_FICHA_TECNICA',
    validationStatus: 'COMPROVADA',
    plainSummary:
      'É o custo total real dos ingredientes consumidos nas vendas efetivas de um período, ponderado pela quantidade e pelo mix do que realmente foi vendido.',
    formula:
      'CMV Real (%) sobre Receita Identificada = (CMV Total dos Itens Identificados / Receita dos Itens Identificados) * 100; Cobertura (%) = (Receita Identificada / Receita Total) * 100',
    components: [
      {
        name: 'Receita Identificada (matchedRevenue)',
        meaning: 'Total vendido de produtos/combos que tiveram correspondência exata e ficha técnica válida.'
      },
      {
        name: 'Receita Pendente (pendingRevenue)',
        meaning: 'Total vendido de itens sem ficha técnica válida ou não encontrados no catálogo.'
      },
      {
        name: 'CMV Total',
        meaning: 'Soma de (CMV unitário real * quantidade vendida) de cada item identificado.'
      }
    ],
    criteriaAndExceptions: [
      'Agrupa pedidos do webhook Brendi e transações importadas/manuais com deduplicação determinística por originId (priorizando dados nativos da Brendi e descartando pedidos cancelados ou artefatos corrompidos).',
      'A correspondência de item segue ordem estrita: 1) productId; 2) sourceItemId; 3) nome exato normalizado (trim + lowercase). Correspondência aproximada (fuzzy) é proibida para evitar erro silencioso.',
      'Itens duplicados com mesmo nome exato no catálogo são marcados como ambíguos e ficam pendentes.',
      'O motor retorna cmvPercent (sobre receita identificada) e cmvPercentOverall (sobre receita total).'
    ],
    practicalExample:
      'Se a loja vendeu R$ 10.000 no mês, R$ 8.000 em itens com ficha técnica válida (CMV total R$ 2.560) e R$ 2.000 em itens sem ficha, a cobertura é 80%, o CMV Real sobre identificados é 32% e o CMV global sobre o total é 25,6%.',
    codeReferences: [
      { file: 'services/cmvEngine.ts', symbol: 'findProductOrCombo / calculateCanonicalSaleCmv / calculatePeriodCmv', lines: '165-449' },
      { file: 'services/realSalesCmvService.ts', symbol: 'collectRealSales / calculateRealSalesPeriodCmv', lines: '59-249' },
      { file: 'context/AppContext.tsx', symbol: 'getOfficialFinancialMetrics', lines: '1508-1652' }
    ]
  },
  {
    id: 'perda-percentual-rendimento',
    title: 'Perda Percentual e Rendimento Líquido',
    category: 'CMV_FICHA_TECNICA',
    validationStatus: 'COMPROVADA',
    plainSummary:
      'Representa quanto do ingrediente comprado se perde no preparo (casca, apara, degelo, cozimento), fazendo com que cada grama ou unidade aproveitável custe mais caro.',
    formula:
      'Quantidade Líquida Aproveitável = Quantidade da Embalagem * (1 - Perda % / 100); Custo Real Unitário = Preço Base / Quantidade Líquida Aproveitável',
    components: [
      {
        name: 'Quantidade da Embalagem (packageQuantity)',
        meaning: 'Peso, volume ou unidades compradas (ou rendimento total da sub-receita).'
      },
      {
        name: 'Perda % (lossPercent)',
        meaning: 'Percentual perdido durante limpeza, porcionamento ou cocção (ex.: 20 para 20%).'
      },
      {
        name: 'Preço Base (basePrice)',
        meaning: 'Valor pago na embalagem (ou custo somado dos ingredientes da sub-receita).'
      }
    ],
    criteriaAndExceptions: [
      'A fórmula do sistema usa desconto percentual subtrativo (1 - lossPercent / 100), e NÃO multiplicação direta por fator decimal > 1.',
      'Se packageQuantity <= 0 ou perda >= 100% (realQty <= 0), o custo unitário retornado é 0.',
      'Exemplo de equivalência: 20% de perda (digitar 20 no campo Perda %) deixa 80% aproveitáveis (1000g -> 800g), o que equivale ao fator de correção 1,25 (1000 / 800).'
    ],
    practicalExample:
      'Um pacote de 1000g de bacon custa R$ 40,00 e perde 20% na chapa (digita-se 20 em Perda %). A quantidade aproveitável é 1000 * (1 - 0,20) = 800g. O custo real passa de R$ 0,04/g para R$ 40,00 / 800g = R$ 0,05/g.',
    codeReferences: [
      { file: 'context/AppContext.tsx', symbol: 'getIngredientRealCost', lines: '1389-1407' },
      { file: 'services/cmvEngine.ts', symbol: 'getIngredientRealCost', lines: '20-47' },
      { file: 'pages/Ingredients.tsx', symbol: 'Formulário de cadastro de insumo', lines: '1-620' }
    ]
  },
  {
    id: 'conversao-unidades',
    title: 'Unidades de Medida e Conversão',
    category: 'CMV_FICHA_TECNICA',
    validationStatus: 'COMPROVADA',
    plainSummary:
      'Define a regra de compatibilidade entre a unidade usada na compra do ingrediente e a unidade usada na receita para evitar erros de escala (como multiplicar o custo por 1000).',
    criteriaAndExceptions: [
      'Na tela Insumos / Sub-receitas (pages/Ingredients.tsx), a interface permite trabalhar diretamente com as unidades UN (unidade), G (grama) e ML (mililitro).',
      'Não existe conversão automática de KG para G nem de L para ML dentro da ficha técnica: se a receita usa gramas (G), o insumo deve ser cadastrado com packageQuantity em gramas (ex.: 1kg = 1000 G); se usa mililitros (ML), cadastrar em ML (ex.: 1L = 1000 ML).',
      'A conversão automática via fator multiplicador (conversionFactor) existe especificamente na tela Entrada de Compras (XML de NF-e), onde o item da nota fiscal do fornecedor é convertido para a unidade do insumo interno.'
    ],
    practicalExample:
      'Se você compra uma caixa com 24 pães ou um fardo de 5 kg de batata na NF-e, o conversionFactor na Entrada de Compras converte 1 fardo para 5000 G ao atualizar o insumo cadastrado em G.',
    codeReferences: [
      { file: 'types.ts', symbol: 'MeasureUnit / SupplierMapping', lines: '6-12, 223-242' },
      { file: 'pages/Ingredients.tsx', symbol: 'Seleção de unidades', lines: '1-620' },
      { file: 'pages/PurchaseEntry.tsx', symbol: 'conversionFactor / supplierMappings', lines: '1-120' }
    ]
  },
  {
    id: 'sub-receitas',
    title: 'Sub-receitas (Preparos da Casa)',
    category: 'CMV_FICHA_TECNICA',
    validationStatus: 'COMPROVADA',
    plainSummary:
      'São preparos intermediários feitos na própria cozinha (como molho especial, maionese temperada, blend de carne ou cebola caramelizada) que servem como ingrediente para vários produtos.',
    formula:
      'Custo Total da Sub-receita = Soma de (Custo Real do Sub-insumo * Quantidade usada no preparo); Custo por Unidade de Rendimento = Custo Total / (Rendimento Total * (1 - Perda % / 100))',
    components: [
      {
        name: 'isSubRecipe',
        meaning: 'Marcação que identifica que o preço base vem da composição de outros insumos, e não de preço digitado manualmente.'
      },
      {
        name: 'packageQuantity (Rendimento Total)',
        meaning: 'Quantidade final produzida pelo preparo (em UN, G ou ML).'
      },
      {
        name: 'visited (Proteção Circular)',
        meaning: 'Trava no código que impede loop infinito caso uma sub-receita tente referenciar a si mesma.'
      }
    ],
    criteriaAndExceptions: [
      'O cálculo é recursivo: se o preço de um insumo base muda, o custo da sub-receita e de todos os produtos que a utilizam é atualizado automaticamente.',
      'Possui proteção contra dependências circulares em AppContext.tsx e services/cmvEngine.ts.'
    ],
    practicalExample:
      'Uma maionese verde usa 500ml de óleo, 4 ovos e cheiro-verde, totalizando R$ 12,00 e rendendo 600 ML (com 5% de perda = 570 ML úteis). O custo real fica em R$ 0,0211/ML e entra na ficha técnica de vários lanches.',
    codeReferences: [
      { file: 'context/AppContext.tsx', symbol: 'getIngredientRealCost (isSubRecipe)', lines: '1389-1407' },
      { file: 'services/cmvEngine.ts', symbol: 'getIngredientRealCost', lines: '20-47' }
    ]
  },
  {
    id: 'cfi-empresa',
    title: 'CFI da Empresa (Custos Fixos Integrados)',
    category: 'CFI_DESPESAS',
    validationStatus: 'PENDENTE_DE_VALIDACAO',
    plainSummary:
      'É o percentual do faturamento que precisa ser reservado em cada venda para pagar a estrutura fixa da loja (aluguel, folha, contas, pró-labore) mais impostos e taxas médias de pagamento.',
    formula:
      'CFI Total (%) = Custo Fixo (%) + ((Taxa Débito + Taxa Crédito) / 2) + Impostos (%) + Royalties (%) + Marketing (%) + Taxa Voucher (%)',
    components: [
      {
        name: 'Custo Fixo (%)',
        meaning: '(Despesas Fixas Jurídicas / Faturamento) * 100, calculado pelo modo AVERAGE (média dos últimos até 12 meses com receita > 0) ou CURRENT_MONTH (mês calendário atual: currentMonth || new Date().toISOString().slice(0, 7)).'
      },
      {
        name: 'Média de Cartão',
        meaning: 'Média aritmética simples entre Taxa Débito (debitTax) e Taxa Crédito (creditTax).'
      },
      {
        name: 'Encargos e Taxas Gerais',
        meaning: 'Soma de impostos (tax), royalties, marketing e taxa de vale-refeição/voucher (voucherTax).'
      }
    ],
    criteriaAndExceptions: [
      'Em modo CURRENT_MONTH, calculateFixedCostPercent utiliza o mês calendário atual (currentMonth || new Date().toISOString().slice(0, 7)), e NÃO o último mês com receita > 0.',
      'Se a receita do período considerado for zero (revenue === 0 em CURRENT_MONTH, ou totalRevenue === 0 / nenhum mês com receita > 0 em AVERAGE), o cálculo retorna 0 imediatamente.',
      'Não existe divisor de segurança 10.000 nem cálculo alternativo sobre despesas quando a receita é zero.',
      'A fórmula geral do CFI permanece válida apenas com os componentes configurados em Dna.tsx (não inclui taxas de marketplace iFood/99Food/Keeta).',
      'PENDÊNCIA DE VALIDAÇÃO: calculateFixedCostPercent em AppContext.tsx (linhas 1441 e 1458) ainda agrupa despesas por e.month === m.month / targetMonth, enquanto getOfficialFinancialMetrics (linha 1596) usa getExpenseEffectiveMonth(e) (que respeita dueDate de parcelas).',
      'PENDÊNCIA DE VALIDAÇÃO: telas simuladoras locais (como SmartCalculator.tsx e aba Balança de BuffetSimulator.tsx) operam com campos locais próprios em vez de ler automaticamente todas as alíquotas do CFI.'
    ],
    practicalExample:
      'Se o custo fixo pesa 18% do faturamento, débito é 1,5%, crédito 3,5% (média 2,5%), impostos 6%, voucher 0%, royalties 0% e marketing 2%, o CFI Total é 18 + 2,5 + 6 + 2 = 28,5%.',
    codeReferences: [
      { file: 'context/AppContext.tsx', symbol: 'calculateFixedCostPercent / calculateTotalCfiPercent', lines: '1419-1474' },
      { file: 'pages/Dna.tsx', symbol: 'CFI da Empresa', lines: '1-289' }
    ],
    pendingNote:
      'Divergência pendente entre calculateFixedCostPercent (e.month) e getOfficialFinancialMetrics (getExpenseEffectiveMonth).'
  },
  {
    id: 'separacao-juridica-fisica',
    title: 'Separação Patrimonial (Despesas Jurídicas vs Físicas)',
    category: 'CFI_DESPESAS',
    validationStatus: 'COMPROVADA',
    plainSummary:
      'Separa as contas reais da empresa (Pessoa Jurídica) dos gastos pessoais do dono (Pessoa Física), impedindo que contas particulares distorçam o lucro e os preços do cardápio.',
    formula: 'isJuridicaExpense(despesa) = (despesa.tipo_patrimonio !== "Física")',
    components: [
      {
        name: 'Jurídica',
        meaning: 'Despesa operacional da loja. Entra no cálculo de CFI, Ponto de Equilíbrio e Lucro Operacional.'
      },
      {
        name: 'Física',
        meaning: 'Gasto pessoal do sócio/proprietário. Fica isolado e nunca entra no CFI, no Ponto de Equilíbrio nem no Lucro Operacional da loja.'
      }
    ],
    criteriaAndExceptions: [
      'Para compatibilidade com cadastros antigos, qualquer despesa sem o campo tipo_patrimonio preenchido é considerada Jurídica até que seja editada.',
      'A remuneração oficial do dono deve ser lançada como Pró-labore na categoria apropriada de despesa Jurídica.'
    ],
    practicalExample:
      'A parcela do carro pessoal do proprietário lançada para controle deve ser marcada como "Física" para não aumentar artificialmente o preço sugerido dos hambúrgueres.',
    codeReferences: [
      { file: 'utils/expenseUtils.ts', symbol: 'isJuridicaExpense', lines: '46-51' },
      { file: 'context/AppContext.tsx', symbol: 'getOfficialFinancialMetrics / calculateBreakEven', lines: '1508-1652' }
    ]
  },
  {
    id: 'competencia-despesas-parcelas',
    title: 'Competência das Despesas e Parcelamentos (1 a 240x)',
    category: 'CFI_DESPESAS',
    validationStatus: 'PENDENTE_DE_VALIDACAO',
    plainSummary:
      'Define em qual mês cada despesa ou parcela entra na conta de resultado, respeitando a data de vencimento e mantendo parcelas do mesmo grupo organizadas sem afetar dívidas isoladas.',
    formula:
      'Mês Efetivo = Primeiros 7 caracteres de dueDate (YYYY-MM) quando válido; caso contrário, utiliza expense.month',
    components: [
      {
        name: 'dueDate',
        meaning: 'Data de vencimento no formato YYYY-MM-DD (priorizada para definir o mês de competência).'
      },
      {
        name: 'installment',
        meaning: 'Objeto { current, total, id } para compras parceladas de 1 a 240 vezes.'
      }
    ],
    criteriaAndExceptions: [
      'A função getExpenseEffectiveMonth (utils/expenseUtils.ts, linhas 13-36) aplica trim(), lê os 7 primeiros caracteres e aceita exclusivamente o prefixo de competência no formato YYYY-MM validado pela expressão regular /^\\d{4}-\\d{2}$/ (como YYYY-MM-DD ou YYYY-MM). Formatos como DD/MM/YYYY não são aceitos.',
      'Parcelas do mesmo grupo compartilham installment.id; dívidas sem installment.id permanecem isoladas na edição/exclusão em lote.',
      'PENDÊNCIA DE VALIDAÇÃO: getOfficialFinancialMetrics e BreakEven utilizam getExpenseEffectiveMonth(e) (priorizando dueDate), enquanto calculateFixedCostPercent (CFI) ainda compara e.month diretamente.'
    ],
    practicalExample:
      'Uma compra em 12x feita no fim do mês com primeiro vencimento no mês seguinte terá cada parcela contabilizada no mês do respectivo vencimento (dueDate).',
    codeReferences: [
      { file: 'utils/expenseUtils.ts', symbol: 'getExpenseEffectiveMonth', lines: '1-45' },
      { file: 'pages/BreakEven.tsx', symbol: 'fixedCosts', lines: '602-608' },
      { file: 'context/AppContext.tsx', symbol: 'getOfficialFinancialMetrics / calculateFixedCostPercent', lines: '1441, 1458, 1596' }
    ],
    pendingNote:
      'Alinhamento futuro de calculateFixedCostPercent para também utilizar getExpenseEffectiveMonth depende de validação.'
  },
  {
    id: 'precificacao-loja',
    title: 'Precificação da Loja Física (Markup Inverso)',
    category: 'PRECIFICACAO',
    validationStatus: 'PENDENTE_DE_VALIDACAO',
    plainSummary:
      'Calcula o preço mínimo ideal para vender no balcão ou entrega própria de modo que, após pagar ingredientes, contas fixas e impostos da loja, sobre exatamente a margem de lucro desejada.',
    formula:
      'Preço Sugerido Loja = CMV Unitário / (1 - ((CFI Total % + Margem de Lucro Desejada %) / 100))',
    components: [
      {
        name: 'CMV Unitário',
        meaning: 'Custo da ficha técnica do produto.'
      },
      {
        name: 'CFI Total %',
        meaning: 'Percentual de estrutura fixa + taxas médias de cartão + impostos + royalties + marketing + voucher.'
      },
      {
        name: 'Margem de Lucro Desejada %',
        meaning: 'Percentual de lucro líquido desejado sobre o preço de venda.'
      }
    ],
    criteriaAndExceptions: [
      'Se (CFI Total % + Margem Desejada %) >= 100%, a conta é matematicamente inviável e o sistema retorna 0 para evitar divisão por zero ou preço negativo.',
      'O preço sugerido na aba Preço de Venda (Pricing.tsx) é calculado em tempo real. Para produtos existentes, a edição funcional do preço definitivo praticado (fixedPriceStore) ocorre na aba Lucro Atual (Profit.tsx). Para combos, ocorre em Combos (Combos.tsx) e em Lucro Atual.',
      'A tela Ofertas Inteligentes (SmartOffers.tsx) pode gravar fixedPriceStore apenas ao criar um novo produto âncora (linha 135), mas não oferece edição funcional do preço definitivo de produtos já cadastrados (o botão de edição no card, linha 530, não possui ação vinculada).',
      'PENDÊNCIA DE VALIDAÇÃO: quando o produto não possui margem individual configurada, Pricing.tsx usa fallback 20%, enquanto EMPTY_STATE inicia cfi.profitMargin em 0% e Combos/ConsultingReport utilizam fallback 15%.'
    ],
    practicalExample:
      'Com CMV de R$ 10,00, CFI Total de 30% e Margem Desejada de 20%: divisor = 1 - 0,50 = 0,50. Preço Sugerido Loja = 10 / 0,50 = R$ 20,00.',
    codeReferences: [
      { file: 'pages/Pricing.tsx', symbol: 'calculateStorePrice', lines: '166-170, 201' },
      { file: 'pages/Profit.tsx', symbol: 'handleValueChange (fixedPriceStore)', lines: '111-130' },
      { file: 'pages/SmartOffers.tsx', symbol: 'handleSaveAnchor / card Edit3', lines: '122-144, 530-532' },
      { file: 'constants.ts', symbol: 'EMPTY_STATE', lines: '1-160' }
    ],
    pendingNote:
      'Divergência entre margens padrão de 0%, 15% e 20% registrada em pendingDecisions.'
  },
  {
    id: 'precificacao-marketplace',
    title: 'Precificação por Marketplace (iFood, PV CI, 99Food, Keeta)',
    category: 'PRECIFICACAO',
    validationStatus: 'PENDENTE_DE_VALIDACAO',
    plainSummary:
      'Ajusta o preço da loja para cima nos aplicativos de delivery para que as comissões, pagamentos online, antecipação, entrega subsidiada e cupons não comam o lucro da loja.',
    formula:
      'Preço Marketplace = (Preço Base da Loja + Entrega R$ + CI R$ + Cupom Loja R$) / (1 - ((Comissão % + Pagamento Online % + Antecipação %) / 100))',
    components: [
      {
        name: 'Preço Base da Loja',
        meaning: 'PV Sugerido da Loja (em Preço de Venda) ou Preço Definitivo da Loja quando preenchido (em Combos).'
      },
      {
        name: 'Entrega R$ / CI R$ / Cupom R$',
        meaning: 'Valores em reais subsidiados pela loja no canal (frete embutido, Cupom Inteligente ou cupom próprio).'
      },
      {
        name: 'Taxas % do Canal',
        meaning: 'Soma de comissão do app + taxa de pagamento online + taxa de antecipação de recebíveis configuradas.'
      }
    ],
    criteriaAndExceptions: [
      'As taxas nunca devem ser somadas com regra de três simples sobre o preço da loja; o cálculo obrigatório é a divisão por (1 - soma das taxas %).',
      'Se a soma das taxas do canal for >= 100%, o sistema retorna 0.',
      'Em Preço de Venda (Pricing.tsx), as taxas podem ser herdadas de platformConfig ou ajustadas por produto em product.pricing.',
      'PENDÊNCIA DE VALIDAÇÃO: a tela Calculadora (SmartCalculator.tsx) usa inputs manuais próprios e padrões locais (ex.: iFood Básico 13,8% + 3,2%) sem puxar o CFI nem o platformConfig da loja.'
    ],
    practicalExample:
      'Se o preço base na loja é R$ 30,00, você embute R$ 5,00 de entrega (soma = R$ 35,00) e o canal cobra 23% + 3,2% + 1,9% = 28,1%: Preço no App = 35 / (1 - 0,281) = R$ 48,68.',
    codeReferences: [
      { file: 'pages/Pricing.tsx', symbol: 'calculateMarketplacePrice', lines: '172-176' },
      { file: 'pages/Combos.tsx', symbol: 'Cálculo de canais de combo', lines: '343-371' },
      { file: 'pages/SmartCalculator.tsx', symbol: 'Calculadora avulsa', lines: '16-125' }
    ],
    pendingNote:
      'SmartCalculator.tsx e textos de apoio operam com referências locais desconectadas de platformConfig.'
  },
  {
    id: 'combos',
    title: 'Precificação e Auditoria de Combos',
    category: 'COMBOS',
    validationStatus: 'PENDENTE_DE_VALIDACAO',
    plainSummary:
      'Calcula o custo combinado dos itens de um combo (inclusive com proteção contra a escolha mais cara no combo livre), sugere o preço mínimo da loja e alerta se o preço praticado estiver abaixo do necessário.',
    formula:
      'CMV Combo = CMV dos Itens (soma total ou top N mais caros em Escolha Livre) + Embalagem Extra; Preço Sugerido Loja = CMV Combo / (1 - ((CFI Total % + Margem do Combo %) / 100))',
    components: [
      {
        name: 'Tipo: fixed / boosted',
        meaning: 'Soma o CMV de todos os itens multiplicados pelas quantidades cadastradas.'
      },
      {
        name: 'Tipo: free_choice (Escolha Livre)',
        meaning: 'Ordena os itens do combo do maior para o menor CMV e soma os N itens mais caros (freeChoiceCount) para proteger a margem no pior cenário.'
      },
      {
        name: 'Preço Sugerido vs PV Loja (fixedPriceStore)',
        meaning: 'A coluna PREÇO SUGERIDO fica visível após CMV COMBO e antes de PV LOJA; se fixedPriceStore > 0, os marketplaces usam fixedPriceStore como base.'
      }
    ],
    criteriaAndExceptions: [
      'Quando fixedPriceStore está abaixo de pvLojaSuggested (comparação em centavos: Math.round(val * 100)), a interface destaca a diferença negativa em reais em alerta âmbar.',
      'PENDÊNCIA DE VALIDAÇÃO: novos combos no modal de Combos.tsx iniciam com profitMargin padrão de 15% (linha 281), divergindo dos 20% de fallback de Pricing.tsx.'
    ],
    practicalExample:
      'Em um combo Escolha Livre de 2 lanches onde os 3 possíveis custam R$ 11, R$ 9 e R$ 7, mais R$ 2 de embalagem: o sistema soma R$ 11 + R$ 9 + R$ 2 = R$ 22 de CMV para não haver surpresa se o cliente escolher os dois mais caros.',
    codeReferences: [
      { file: 'pages/Combos.tsx', symbol: 'calculateComboCmv / pvLojaSuggested / alerta de preço', lines: '281, 318-371, 705-839' },
      { file: 'services/cmvEngine.ts', symbol: 'calculateComboCmv', lines: '95-147' },
      { file: 'context/AppContext.tsx', symbol: 'getComboCMV', lines: '1654-1677' }
    ],
    pendingNote:
      'Margem inicial padrão de 15% no modal de combos vs 20% em precificação individual e 0% em EMPTY_STATE.'
  },
  {
    id: 'margem-contribuicao',
    title: 'Margem de Contribuição',
    category: 'INDICADORES_RESULTADO',
    validationStatus: 'COMPROVADA',
    plainSummary:
      'É o percentual (ou valor) que sobra de cada real vendido depois de pagar os custos variáveis diretos (ingredientes das vendas e outros custos variáveis). É essa sobra que paga as contas fixas e gera lucro.',
    formula:
      'Margem de Contribuição (fator) = 1 - ((CMV Real + Outros Custos Variáveis) / Faturamento); Margem de Contribuição (%) = Margem de Contribuição * 100',
    components: [
      {
        name: 'Faturamento',
        meaning: 'Receita real do período (vendas canônicas quando existentes ou faturamento mensal cadastrado).'
      },
      {
        name: 'CMV Real',
        meaning: 'Custo dos insumos/produtos efetivamente vendidos no mês.'
      },
      {
        name: 'Outros Custos Variáveis',
        meaning: 'Custos variáveis ativos no mês (excluindo categoria CMV para evitar dupla contagem).'
      }
    ],
    criteriaAndExceptions: [
      'Condição do fallback de faturamento manual (AppContext.tsx, linhas 1538-1543): state.monthlyRevenue só é utilizado como receita do período quando não existem vendas transacionais e a receita real está zerada (realSales.salesCount === 0 && revenue === 0).',
      'Particularidade técnica quando revenue === 0 (AppContext.tsx, linhas 1588-1591): variableCostFraction é definido como 0, fazendo com que o fator interno contributionMargin assuma o valor 1 (equivalente a 100%), enquanto contributionMarginPercent recebe 0. Essa assimetria interfere diretamente no cálculo do Ponto de Equilíbrio e exige cuidado na interpretação.',
      'Quanto maior a Margem de Contribuição sobre vendas reais positivas, menos a loja precisa faturar para atingir o Ponto de Equilíbrio.'
    ],
    practicalExample:
      'Se a loja fatura R$ 50.000, gasta R$ 16.000 de CMV Real e R$ 4.000 de outros custos variáveis (total variável R$ 20.000 = 40%), a Margem de Contribuição é 60% (0,60).',
    codeReferences: [
      { file: 'context/AppContext.tsx', symbol: 'getOfficialFinancialMetrics', lines: '1508-1652' },
      { file: 'pages/BreakEven.tsx', symbol: 'varPct / mcPct', lines: '585-600' }
    ]
  },
  {
    id: 'ponto-de-equilibrio',
    title: 'Ponto de Equilíbrio (PE)',
    category: 'INDICADORES_RESULTADO',
    validationStatus: 'COMPROVADA',
    plainSummary:
      'É o faturamento mínimo que a loja precisa alcançar no mês para empatar no zero a zero — pagar todas as despesas fixas e todos os custos variáveis, sem lucro e sem prejuízo.',
    formula:
      'Ponto de Equilíbrio (R$) = Despesas Fixas Jurídicas do Mês / Margem de Contribuição (fator decimal)',
    components: [
      {
        name: 'Despesas Fixas Jurídicas do Mês',
        meaning: 'Soma de expenses filtradas por getExpenseEffectiveMonth(e) === mês e isJuridicaExpense(e).'
      },
      {
        name: 'Margem de Contribuição',
        meaning: '1 - ((CMV Real + Outros Custos Variáveis) / Faturamento) quando revenue > 0.'
      },
      {
        name: 'PE em Pedidos (Unidades)',
        meaning: 'Ponto de Equilíbrio (R$) / Ticket Médio.'
      }
    ],
    criteriaAndExceptions: [
      'Despesas marcadas como "Física" não entram no Ponto de Equilíbrio.',
      'Particularidade técnica sem faturamento (revenue === 0 e fixedCosts > 0): como o fator interno contributionMargin assume 1 quando revenue === 0, getOfficialFinancialMetrics calcula breakEvenValue = fixedCosts / 1 = fixedCosts (com status "nao_atingido"), e NÃO 0.',
      'O retorno breakEvenValue = 0 por inviabilidade (contributionMargin <= 0) ocorre especificamente quando há receita positiva mas os custos variáveis totais igualam ou superam o faturamento (totalVariableCosts >= revenue > 0). Já quando revenue > 0 e fixedCosts === 0, breakEvenValue = 0 indica status "sem_custos_fixos".'
    ],
    practicalExample:
      'Com R$ 15.000 de despesas fixas jurídicas e Margem de Contribuição de 60% (0,60), o Ponto de Equilíbrio é R$ 15.000 / 0,60 = R$ 25.000,00 no mês.',
    codeReferences: [
      { file: 'context/AppContext.tsx', symbol: 'getOfficialFinancialMetrics / calculateBreakEven', lines: '1508-1652' },
      { file: 'pages/BreakEven.tsx', symbol: 'breakEvenR$ / breakEvenUnits', lines: '610-619' }
    ]
  },
  {
    id: 'lucro-operacional',
    title: 'Lucro Operacional',
    category: 'INDICADORES_RESULTADO',
    validationStatus: 'COMPROVADA',
    plainSummary:
      'É o resultado financeiro real da operação da loja no mês, mostrando quanto efetivamente sobrou (ou faltou) após descontar CMV, custos variáveis e despesas fixas da empresa.',
    formula:
      'Lucro Operacional (R$) = Faturamento - (CMV Real + Outros Custos Variáveis) - Despesas Fixas Jurídicas',
    components: [
      {
        name: 'Faturamento',
        meaning: 'Receita apurada no mês selecionado.'
      },
      {
        name: 'Custos Variáveis Totais',
        meaning: 'CMV Real das vendas + Custos Variáveis ativos (não-CMV).'
      },
      {
        name: 'Despesas Fixas Jurídicas',
        meaning: 'Despesas empresariais com competência no mês selecionado.'
      }
    ],
    criteriaAndExceptions: [
      'Diferente do lucro teórico por produto, o Lucro Operacional reflete a operação consolidada do período.',
      'Despesas Pessoa Física nunca reduzem o Lucro Operacional da loja.'
    ],
    practicalExample:
      'Faturamento de R$ 50.000 menos R$ 16.000 de CMV Real, menos R$ 4.000 de custos variáveis extras e menos R$ 15.000 de despesas fixas jurídicas resulta em Lucro Operacional de R$ 15.000,00.',
    codeReferences: [
      { file: 'context/AppContext.tsx', symbol: 'getOfficialFinancialMetrics', lines: '1508-1652' }
    ]
  },
  {
    id: 'custos-variaveis',
    title: 'Custos Variáveis e Prevenção de Dupla Contagem',
    category: 'INDICADORES_RESULTADO',
    validationStatus: 'COMPROVADA',
    plainSummary:
      'São gastos que acompanham o volume de vendas (como taxas extras de entrega, embalagens avulsas, comissões e diárias variáveis), tratados com trava automática para não somar o CMV duas vezes.',
    formula:
      'Outros Custos Variáveis = Soma de variableCosts onde (período === mês) E (status === "Ativo") E (category !== "CMV")',
    components: [
      {
        name: 'status === "Ativo"',
        meaning: 'Apenas lançamentos ativos entram nos indicadores.'
      },
      {
        name: 'category !== "CMV"',
        meaning: 'Regra de proteção que impede que compras de insumos lançadas na categoria CMV sejam somadas em cima do CMV Real calculado pelas fichas técnicas.'
      }
    ],
    criteriaAndExceptions: [
      'O período pode vir explícito em variableCost.period ou derivado dos 7 primeiros caracteres de variableCost.date (YYYY-MM).',
      'Colaboradores com taxas variáveis de entrega podem consolidar lançamentos para custos variáveis sem poluir despesas fixas.'
    ],
    practicalExample:
      'Se você lançou R$ 3.500 em "Compras de Insumos (CMV)" e R$ 1.800 em "Taxas de Entregadores" nos Custos Variáveis, o motor oficial ignora os R$ 3.500 (pois o CMV já vem das vendas/fichas) e soma apenas os R$ 1.800.',
    codeReferences: [
      { file: 'context/AppContext.tsx', symbol: 'getOfficialFinancialMetrics', lines: '1577-1583' },
      { file: 'pages/BreakEven.tsx', symbol: 'realOtherVarCosts', lines: '571-582' },
      { file: 'pages/VariableCosts.tsx', symbol: 'VariableCosts', lines: '1-120' }
    ]
  },
  {
    id: 'quatro-listas',
    title: 'As 4 Listas do Cardápio (Ofertas Inteligentes)',
    category: 'OFERTAS_CARDAPIO',
    validationStatus: 'COMPROVADA',
    plainSummary:
      'Classificação estratégica do cardápio em 4 grupos para descobrir onde estão o volume, o lucro e os gargalos antes de montar qualquer promoção.',
    criteriaAndExceptions: [
      '1. Campeões de Venda (isTopSeller): os 20% produtos que mais vendem (derivados automaticamente por salesTransactions quando não marcados manualmente).',
      '2. Produtos Parados (isSlowMover): itens com saída muito baixa (<= 2 unidades nas transações ou marcados manualmente).',
      '3. Produtos Gordos: produtos cuja margem de lucro está acima da Régua da Casa.',
      '4. Produtos Magros: produtos cuja margem de lucro está abaixo da Régua da Casa. Se um item for Campeão de Venda e Magro ao mesmo tempo, representa alerta crítico de vazamento de lucro.'
    ],
    practicalExample:
      'Se a Régua da Casa é 18%, um combo ou porção de fritas com 32% de margem é Produto Gordo; um burger carro-chefe com apenas 11% de margem é um Campeão Magro que precisa de ajuste ou oferta casada.',
    codeReferences: [
      { file: 'pages/SmartOffers.tsx', symbol: 'topSellers / slowMovers / fatProducts / thinProducts', lines: '27-75' }
    ]
  },
  {
    id: 'regua-da-casa',
    title: 'Régua da Casa',
    category: 'OFERTAS_CARDAPIO',
    validationStatus: 'COMPROVADA',
    plainSummary:
      'É a média da margem de lucro dos seus Campeões de Venda. Funciona como linha de corte oficial da loja para saber quais produtos estão engordando ou afinando seu lucro e para calcular ofertas sem prejuízo.',
    formula:
      'Régua da Casa (%) = Soma das margens de lucro dos Campeões de Venda / Quantidade de Campeões de Venda',
    components: [
      {
        name: 'Margem do Produto',
        meaning: 'product.pricing?.profitMargin quando definida, ou cfi.profitMargin como fallback.'
      },
      {
        name: 'Campeões de Venda',
        meaning: 'Produtos marcados em isTopSeller (ou top 20% em volume de vendas).'
      }
    ],
    criteriaAndExceptions: [
      'Se não houver nenhum Campeão de Venda identificado, a Régua da Casa é 0 e não separa Produtos Gordos e Magros.',
      'Qualquer produto Turbinado (Âncora) deve superar a Régua da Casa em no mínimo +10 pontos percentuais.'
    ],
    practicalExample:
      'Com 4 Campeões de Venda com margens de 16%, 20%, 22% e 14%, a Régua da Casa é (16 + 20 + 22 + 14) / 4 = 18%.',
    codeReferences: [
      { file: 'pages/SmartOffers.tsx', symbol: 'calculateRegua / currentRegua', lines: '24, 57-68' }
    ]
  },
  {
    id: 'ofertas-inteligentes',
    title: 'Ofertas Inteligentes e Produto Turbinado (Âncora)',
    category: 'OFERTAS_CARDAPIO',
    validationStatus: 'COMPROVADA',
    plainSummary:
      'Estratégia que combina produtos principais com acompanhamentos ou bebidas de alta margem (Produtos Turbinados) para aumentar o ticket médio e recuperar margem perdida sem sacrificar o caixa.',
    formula:
      'Preço Sugerido da Oferta = (CMV Produto 1 + CMV Produto 2) / (1 - ((CFI Total % + Margem Desejada da Oferta %) / 100)); Preço Adicional (Oferta Quebrada) = Max(0, Preço Sugerido da Oferta - Preço Cheio do Item Principal/Âncora)',
    components: [
      {
        name: 'Produto Turbinado (isAnchor)',
        meaning: 'Item candidato automático quando CMV% < 30% e Margem >= (Régua da Casa + 10%), como batata frita, bebidas ou sobremesas.'
      },
      {
        name: 'Oferta do Dia',
        meaning: 'Gordo + Gordo ou Gordo + Turbinado — segura para rodar continuamente.'
      },
      {
        name: 'Oferta Salva Margem',
        meaning: 'Campeão Magro + Produto Turbinado — usa o lucro alto do turbinado para elevar o lucro da transação.'
      },
      {
        name: 'Oferta Bomba de Vendas',
        meaning: 'Top Campeão + Turbinado — foco em volume e ticket médio maior que o item sozinho.'
      },
      {
        name: 'Oferta Chamariz',
        meaning: 'Desconto agressivo com sacrifício de lucro — uso restrito a inaugurações, lançamentos ou ações pontuais (não usar diariamente).'
      }
    ],
    criteriaAndExceptions: [
      'Se (CFI Total % + Margem da Oferta %) >= 100%, o preço sugerido retorna 0.',
      'No formato "quebrado", o cliente vê o preço cheio de um item e um pequeno acréscimo para levar o segundo item na oferta.'
    ],
    practicalExample:
      'Um burger (CMV R$ 11) + batata turbinada (CMV R$ 2,50), com CFI 30% e margem da oferta de 18%, resulta em CMV total R$ 13,50 / (1 - 0,48) = R$ 25,96.',
    codeReferences: [
      { file: 'pages/SmartOffers.tsx', symbol: 'potentialAnchors / offerSuggestedPrice / priceAdded', lines: '79-173' }
    ]
  },
  {
    id: 'trial-sistema-14-dias',
    title: 'Período de Teste Gratuito (Trial Oficial)',
    category: 'COMERCIAL_TRIAL',
    validationStatus: 'COMPROVADA',
    plainSummary:
      'Todo novo cadastro no Cardápio Blindado inicia com exatamente 14 dias gratuitos de acesso ao período de teste (trial) antes da necessidade de assinatura paga.',
    formula: 'Data de Término do Trial = Data de Criação da Conta + 14 dias corridos',
    components: [
      {
        name: 'trialEnd',
        meaning: 'Timestamp ISO gravado no perfil do usuário equivalente a 14 * 24 * 60 * 60 * 1000 ms após a criação.'
      }
    ],
    criteriaAndExceptions: [
      'A regra comprovada em autenticação, widget de blindagem e tela de planos é exclusivamente de 14 dias.',
      'IMPORTANTE: textos em Simular Descontos e Central de Ajuda que citam "15 dias" referem-se apenas ao tempo sugerido para avaliar a performance da Campanha Inteligente do iFood, não ao trial do software.'
    ],
    practicalExample:
      'Um usuário cadastrado no dia 01 tem acesso trial ativo até o dia 15 (14 dias completos), acompanhado pela contagem regressiva do TrialBlindagemWidget.',
    codeReferences: [
      { file: 'context/AuthContext.tsx', symbol: 'trialEnd', lines: '129, 263' },
      { file: 'components/TrialBlindagemWidget.tsx', symbol: 'endDate', lines: '59-61' },
      { file: 'pages/PlansPricing.tsx', symbol: '14 dias grátis', lines: '270, 333, 360' }
    ]
  }
];

export const TECHNICAL_GLOSSARY: GlossaryTerm[] = [
  {
    term: 'CMV (Custo da Mercadoria Vendida)',
    simpleDefinition: 'Quanto custam os ingredientes e embalagens usados para fazer um produto ou atender às vendas do mês.',
    technicalContext: 'Pode ser unitário técnico (ficha técnica) ou real ponderado pelas vendas do período.',
    codeReference: { file: 'services/cmvEngine.ts', symbol: 'calculateProductCmv / calculatePeriodCmv', lines: '53-449' }
  },
  {
    term: 'CFI (Custos Fixos Integrados)',
    simpleDefinition: 'O peso percentual das contas fixas da loja, impostos e taxas médias de pagamento que cada venda precisa ajudar a pagar.',
    technicalContext: 'Soma fixedCostPct + média(débito, crédito) + imposto + royalties + marketing + voucher.',
    codeReference: { file: 'context/AppContext.tsx', symbol: 'calculateTotalCfiPercent', lines: '1470-1474' }
  },
  {
    term: 'Markup Inverso (Margem Inversa)',
    simpleDefinition: 'Conta que divide o custo por (1 - soma das porcentagens) para impedir que taxas e comissões comam a margem de lucro.',
    technicalContext: 'Diferente de multiplicar ou somar % por fora, garante o percentual líquido desejado sobre o valor final.',
    codeReference: { file: 'pages/Pricing.tsx', symbol: 'calculateStorePrice / calculateMarketplacePrice', lines: '166-176' }
  },
  {
    term: 'Margem de Contribuição',
    simpleDefinition: 'Quanto sobra das vendas depois de pagar ingredientes e outros custos variáveis.',
    technicalContext: 'Representa o fôlego financeiro da operação para quitar as despesas fixas e formar lucro.',
    codeReference: { file: 'context/AppContext.tsx', symbol: 'getOfficialFinancialMetrics', lines: '1508-1652' }
  },
  {
    term: 'Ponto de Equilíbrio',
    simpleDefinition: 'Valor mínimo que a loja precisa vender no mês para não ter prejuízo nem lucro (empatar contas).',
    technicalContext: 'Calculado por Despesas Fixas Jurídicas / Margem de Contribuição.',
    codeReference: { file: 'pages/BreakEven.tsx', symbol: 'breakEvenR$', lines: '610-619' }
  },
  {
    term: 'Despesa Jurídica vs Física',
    simpleDefinition: 'Separação entre contas da empresa (entram no preço e nos relatórios) e contas pessoais do dono (ficam fora).',
    technicalContext: 'Controlado pelo campo tipo_patrimonio via isJuridicaExpense.',
    codeReference: { file: 'utils/expenseUtils.ts', symbol: 'isJuridicaExpense', lines: '46-51' }
  },
  {
    term: 'Régua da Casa',
    simpleDefinition: 'Margem média de lucro dos produtos que mais vendem na loja, usada como referência para criar ofertas lucrativas.',
    technicalContext: 'Média da margem dos itens em Campeões de Venda.',
    codeReference: { file: 'pages/SmartOffers.tsx', symbol: 'calculateRegua', lines: '57-68' }
  },
  {
    term: 'Produto Turbinado (Âncora)',
    simpleDefinition: 'Item barato de fazer e com lucro alto (ex.: batata frita, bebida, sobremesa) usado para turbinar combos e ofertas.',
    technicalContext: 'Flag isAnchor; candidato automático quando CMV% < 30% e margem >= Régua + 10%.',
    codeReference: { file: 'pages/SmartOffers.tsx', symbol: 'potentialAnchors', lines: '79-91' }
  },
  {
    term: 'PV Loja e PV CI',
    simpleDefinition: 'PV Loja é o preço sugerido para venda direta; PV CI é o preço ajustado no iFood para suportar o Cupom Inteligente.',
    technicalContext: 'PV CI incorpora ciValue (R$) no numerador antes de dividir pelo fator das taxas.',
    codeReference: { file: 'pages/Pricing.tsx', symbol: 'calculateMarketplacePrice', lines: '172-176' }
  }
];
