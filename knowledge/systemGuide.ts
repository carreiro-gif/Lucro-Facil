/**
 * BASE ÚNICA DE CONHECIMENTO DO SISTEMA — Xande (consultor/suporte) + tela de Ajuda.
 *
 * REGRA DO PROJETO (obrigatória): toda mudança no sistema (aba nova, botão novo,
 * nome novo, cálculo novo, integração nova) DEVE atualizar este arquivo na mesma
 * entrega. O Xande (components/FloatingChat.tsx) e a tela de Ajuda (pages/Help.tsx)
 * leem daqui; se este arquivo ficar velho, os dois ficam velhos juntos.
 *
 * Atualizado em 2026-12-23 para o sistema atual: abas integradas, Despesas com
 * importação/sugeridas/parcelas sem limite, CUSTOS FIXOS (CFI) com média ou mês,
 * editor de bandeiras e compor margem, Insumos/Cardápio com foto, Raio-X do
 * Cardápio, Produto Alavanca, Promoções, Ponto de Equilíbrio, Brendi, multi-lojas,
 * Relatório Xande como consultoria completa (diagnóstico, prioridades ordenadas,
 * plano de ação, preço direto e marketplaces pelo cadastro, com confirmação de
 * taxa no contrato), mascote cofre, números formatados e explicações ao passar o mouse.
 */

export interface GuideArticle {
  id: string;
  title: string;
  /** Resumo em linguagem de leigo. */
  summary: string;
  /** Passo a passo: onde clicar, na ordem. */
  steps: string[];
  /** Exemplo prático com números de exemplo (declarados como exemplo). */
  example?: string;
  /** Cuidados e erros comuns. */
  alerts?: string[];
  /** Palavras que a pessoa pode buscar. */
  keywords: string;
}

export interface GuideSection {
  id: string;
  title: string;
  description: string;
  articles: GuideArticle[];
}

export const SYSTEM_GUIDE_VERSION = '2026-12-23';

export const SYSTEM_GUIDE: GuideSection[] = [
  {
    id: 'primeiros-passos',
    title: 'Primeiros Passos',
    description: 'A ordem certa para começar e como o sistema inteiro trabalha junto.',
    articles: [
      {
        id: 'tudo-integrado',
        title: 'Como o Cardápio Blindado funciona: cadastrar uma vez, usar em tudo',
        summary:
          'Todas as abas conversam entre si. O insumo que você cadastra alimenta o custo do cardápio; a despesa alimenta os Custos Fixos (CFI) e a meta do Ponto de Equilíbrio; a venda real alimenta o Raio-X, o Produto Alavanca, o Faturamento e o Lucro. Você não cadastra a mesma coisa duas vezes.',
        steps: [
          '1. Cadastre as Despesas da loja (aba Despesas).',
          '2. Confira CUSTOS FIXOS (CFI): o sistema já busca despesas e faturamento sozinho.',
          '3. Cadastre os Insumos (ingredientes e embalagens) com preço e perda.',
          '4. Monte o Cardápio: cada produto com sua ficha técnica (receita). O custo (CMV) aparece sozinho.',
          '5. Na Precificação, confira o preço certo para loja, iFood, 99Food e Keeta.',
          '6. Integre as vendas (Brendi ou importação) para o sistema mostrar lucro de verdade, Raio-X e Ponto de Equilíbrio com números reais.',
          'No Dashboard, o cartão "Comece aqui / Continue por aqui" mostra o próximo passo que falta.'
        ],
        alerts: [
          'Se um número parecer estranho, quase sempre falta cadastro em alguma aba anterior (despesa, insumo ou venda).',
          'Passe o mouse sobre qualquer botão: aparece uma explicação curta do que ele faz.'
        ],
        keywords: 'começar início ordem integração abas dashboard comece aqui jornada'
      },
      {
        id: 'multi-lojas',
        title: 'Várias lojas: escolher, trocar e adicionar',
        summary:
          'Na tela de abertura você escolhe a loja. Cada loja tem seus próprios insumos, cardápio, despesas e vendas, sem misturar com a outra. A logo grande é do Cardápio Blindado; embaixo ficam as suas lojas.',
        steps: [
          'Ao entrar, clique em "Acessar loja" na loja que quer abrir.',
          'Para trocar de loja, volte à seleção de lojas pelo menu.',
          'Para criar outra, use "Adicionar nova loja".',
          'Confira sempre o nome da loja atual no topo do menu lateral antes de lançar números.',
          'Para copiar uma aba de uma loja para outra (ex.: CFI & Taxas ou Despesas Fixas), na tela de lojas clique em "Replicar dados", escolha origem, destino e a aba, e confirme. A cópia substitui aquela aba no destino e só mostra sucesso depois de gravar e conferir no servidor.',
          'Pedidos Brendi são isolados por loja: cada loja só enxerga os pedidos da Brendi ligada a ela em Integrações. Loja sem Brendi ligada não mostra pedido de outra loja, nunca.'
        ],
        alerts: [
          'Lançou na loja errada? Troque de loja e confira: os dados são separados por loja.',
          'Replicar substitui a aba inteira no destino. Confira origem e destino antes de confirmar.',
          'A ligação da loja com a Brendi fica salva: recarregar a página não desfaz. Se uma loja com Brendi parar de mostrar pedidos, abra Integrações dentro dela e salve de novo para religar a loja à Brendi.'
        ],
        keywords: 'loja lojas trocar selecionar adicionar multi unidade filial replicar copiar dados isolamento vazamento brendi'
      },
      {
        id: 'identidade-numeros-hover',
        title: 'Mascote, cores, números e explicações na tela',
        summary:
          'O mascote é o cofre com calculadora: preço certo, lucro blindado. Os números aparecem sempre no padrão brasileiro, com duas casas (ex.: R$ 5.886,80 e 2,90%). Botões e termos difíceis têm explicação ao passar o mouse ou tocar no (i).',
        steps: [
          'Passe o mouse sobre um botão para ver para que ele serve antes de clicar.',
          'Termos como CMV e CFI têm o (i) do lado explicando em linguagem simples.',
          'Se um valor parecer com muitas casas decimais, atualize a página: a formatação é automática.'
        ],
        keywords: 'mascote cofre logo cor número formatação hover explicação botão'
      }
    ]
  },
  {
    id: 'despesas-cfi',
    title: 'Despesas e Custos Fixos (CFI)',
    description: 'As contas da casa e quanto cada venda precisa ajudar a pagar.',
    articles: [
      {
        id: 'despesas-cadastrar',
        title: 'Despesas: cadastrar, importar texto ou planilha, sugeridas e parcelas',
        summary:
          'A aba Despesas é o contas a pagar da loja: vencimento, credor, pago ou vencido, parcelas sem limite de quantidade (12, 24, 60, quantas forem) e separação Jurídica (loja) e Física (pessoal). Só a Jurídica entra no CFI e no preço.',
        steps: [
          'Cadastrar uma a uma: botão de nova despesa, preencha nome, valor, vencimento, categoria e Jurídica ou Física.',
          'Importar várias de uma vez: botão "Importar texto", cole uma despesa por linha (ex.: Aluguel R$ 1.800,00) ou envie planilha .xlsx, .xls ou .csv em "Ou enviar planilha".',
          'Na importação, confira a prévia editável: ajuste valor, categoria e Jurídica/Física de cada linha. Nada salva antes de você confirmar.',
          'Não sabe o que lançar? Use as despesas sugeridas: marque as contas típicas da sua loja e preencha os valores.',
          'Parcelas: informe a quantidade de parcelas que precisar, sem limite; cada parcela cai no seu mês de vencimento.',
          'Use a busca pelo nome e os alertas de vencendo em 7 dias e vencidas no topo.'
        ],
        example: 'Exemplo: aluguel de R$ 1.800,00 todo mês marcado como Jurídica entra no custo fixo; a conta de luz da sua casa, marcada Física, fica fora do preço.',
        alerts: [
          'Despesa pessoal marcada como Jurídica infla o CFI e deixa o preço alto demais.',
          'Na prévia da importação, linha sem valor não é salva: complete o valor ou deixe de fora.',
          'Reimportar o mesmo texto não duplica: o sistema reconhece o que já entrou.'
        ],
        keywords: 'despesa conta pagar importar texto planilha sugerida parcela vencimento credor jurídica física'
      },
      {
        id: 'cfi-entender',
        title: 'CUSTOS FIXOS (CFI): o que é, média ou mês, e compor a margem',
        summary:
          'CFI é quanto de cada R$ 100 vendidos a casa consome antes do ingrediente e do lucro: custo fixo (despesas ÷ faturamento) + taxas (cartão/voucher, imposto, marketing, royalties, comissão, outros). Exemplo da tela: num produto de R$ 50,00, o CFI tira a parte dele e sobra o resto para ingrediente (CMV) e lucro.',
        steps: [
          'Abra CUSTOS FIXOS (CFI) no menu. O faturamento vem da aba Faturamento/vendas e o custo fixo vem de Despesas, sozinhos.',
          'Escolha faturamento por média mensal ou por mês escolhido. Se escolher um mês, o custo fixo usa as despesas daquele mês.',
          'Confira as taxas na ordem: Cartão e Voucher, Imposto, Marketing, Royalties, Comissão, Outros (e taxa personalizada, se tiver).',
          'Veja o resumo embaixo: total, lista linha a linha e, se o custo fixo passar do saudável (33%), a faixa "Necessidade de compor a margem".',
          'A composição limita o custo fixo a 33% para mostrar o excesso, mas quem precifica é o CFI real, com a conta aberta na tela. Nada fica escondido.'
        ],
        example:
          'Exemplo: faturamento R$ 13.132,75 e custo fixo R$ 6.722,79 = 51,19%. Com cartão e voucher 2,90%, a composição mostra 35,90%, compor margem +18,19% e CFI real 54,09%.',
        alerts: [
          'CFI alto não se resolve baixando o número na tela: ou vende mais, ou corta despesa, ou compõe na margem do preço.',
          'Corrigir o faturamento ali corrige na aba Faturamento: é a mesma informação.'
        ],
        keywords: 'cfi custo fixo média mês compor margem excesso 33 faturamento taxa'
      },
      {
        id: 'bandeiras-cartao-voucher',
        title: 'Cartão e voucher: cadastrar bandeiras e a média certa',
        summary:
          'Clique no lápis de Cartão e Voucher para abrir o editor de bandeiras. O sistema tira a média do cartão (débito e crédito de cada bandeira) e a média do voucher, e depois a média das duas. É essa média que entra no CFI e em todo o sistema.',
        steps: [
          'Em CUSTOS FIXOS (CFI), clique em "Editar bandeiras e taxas".',
          'Adicione as bandeiras de cartão que você aceita (Visa, Mastercard, Elo etc.) com débito e crédito de cada uma.',
          'Adicione os vouchers (Alelo, Pluxee, VR, Ticket etc.) com a taxa de cada um.',
          'Confira o resultado em destaque e clique em "Usar X% no CFI". Só salva quando você clica; cancelar não muda nada.'
        ],
        example: 'Exemplo: Visa débito 1,80% e crédito 2,60% = média 2,20%. Voucher Alelo 3,60%. Média das duas: 2,90% no CFI.',
        alerts: ['Somar cartão + voucher direto (2,20 + 3,60 = 5,80%) está errado: o certo é a média, porque nem toda venda é no voucher.'],
        keywords: 'bandeira cartão voucher débito crédito média visa master alelo pluxee taxa maquininha'
      }
    ]
  },
  {
    id: 'insumos-cardapio',
    title: 'Insumos e Cardápio',
    description: 'Ingredientes, fichas técnicas, fotos e o custo de cada produto (CMV).',
    articles: [
      {
        id: 'insumos-cadastrar',
        title: 'Insumos: cadastrar rápido, importar, foto por câmera ou link',
        summary:
          'Insumo é tudo que entra na receita: ingrediente e embalagem. Cadastre preço do pacote, quantidade e perda; o sistema calcula o custo real do que você realmente usa. Esse custo alimenta o cardápio inteiro.',
        steps: [
          'Busque pelo nome na caixa grande de busca (funciona sem acento).',
          'Cadastro rápido na faixa fixa, ou cadastro completo com perda e sub-receita (molho da casa, blend).',
          'Importar vários: cole texto um por linha ou envie planilha; confira a prévia editável e só salve ao confirmar.',
          'Foto do insumo: botões roxos no topo, câmera (foto do aparelho, reduzida sozinha) ou link (cole o endereço da imagem; link não ocupa espaço).',
          'Unidade igual à da receita: unidade, gramas ou mililitros. 1 kg = 1000 g; 1 L = 1000 ml.'
        ],
        example: 'Exemplo: 1 kg de bacon por R$ 40,00 com 20% de perda = 800 g úteis; custo real R$ 0,05 por grama.',
        alerts: [
          'Perda é percentual perdido (20), não fator (1,25).',
          'Foto enviada ocupa um pouquinho do cadastro da loja: prefira foto nos principais e link nos demais.'
        ],
        keywords: 'insumo ingrediente embalagem perda sub-receita importar foto câmera link buscar'
      },
      {
        id: 'cardapio-ficha-foto',
        title: 'Cardápio: ficha técnica, CMV e foto do lanche',
        summary:
          'Cada produto tem ficha técnica: a receita com quantidades. O sistema soma os insumos e mostra o CMV (custo dos ingredientes) em reais e em percentual do preço. CMV saudável costuma ficar entre 28% e 35%; acima de 38% acende alerta.',
        steps: [
          'Abra Cardápio, crie ou edite o produto e monte a receita com os insumos cadastrados.',
          'Não esqueça embalagem: caixa, papel, saco e guardanapo também são custo.',
          'Foto do lanche: dentro do cadastro do produto, "Enviar foto" do aparelho ou cole o link da imagem. A miniatura aparece na lista.',
          'Renomear produto no cadastro central muda o nome em todas as telas de uma vez.',
          'Marque "Produto alavanca" nos itens de baixo custo e alto valor percebido, se quiser.'
        ],
        alerts: ['Produto sem ficha completa mostra CMV menor que o real e preço errado. Confira a receita inteira.'],
        keywords: 'cardápio produto ficha técnica receita cmv foto lanche renomear'
      },
      {
        id: 'precificacao-canais',
        title: 'Precificação: preço certo na loja e nos aplicativos',
        summary:
          'O preço sugerido cobre ingrediente (CMV), custos da casa (CFI), taxas do canal e o lucro que você quer. Por isso o preço no iFood é maior que no balcão: comissão, pagamento online, antecipação, entrega e cupom entram na conta.',
        steps: [
          'Abra Precificação e escolha o produto ou combo.',
          'Confira CMV, CFI e lucro desejado; ajuste o lucro e veja o preço mudar.',
          'Barra de lucro só na venda direta (a mestra): dentro do produto ou combo, no canal Venda Direta, arraste a bolinha grande da barra colorida de 0% a 100% (vermelho = pouco lucro, verde = muito lucro; está escrito Arraste para ajustar seu lucro com a % bem grande em cima) e veja em tempo real o preço sugerido, o lucro em R$ e o lucro %. Também dá para digitar a % no campo ao lado. Lucro perto de 100% sobre o preço é o limite matemático: como CFI e taxas também saem do preço, o sistema avisa se a margem pedida for inviável e qual é o máximo possível. Arrastar só simula: nada é salvo até você clicar em aplicar/salvar o preço.',
          'Marketplace não tem barra de %: iFood, iFood Hits, 99Food e Keeta derivam da venda direta. O preço sugerido de cada um é calculado para sobrar o mesmo lucro em R$ que você ganha no preço praticado da venda direta (sem praticado, usa o sugerido da venda direta), já descontando comissão, pagamento online, antecipação, entrega, cupom e Campanha Inteligente quando o item participa. Você decide o lucro uma vez só, na venda direta.',
          'Em cada marketplace confira o cartão Mesmo lucro da venda direta: preço praticado, preço sugerido de mesmo lucro e lucro real no praticado. Se quiser, toque em Usar sugerido como praticado para salvar o sugerido naquele canal.',
          'Ajuste avançado opcional (recolhido, não precisa mexer): só abra se quiser simular um lucro diferente do da venda direta naquele marketplace, em R$ ou %. O padrão certo para a maioria é não abrir e deixar o mesmo lucro da venda direta.',
          'Compare os canais: loja, iFood, 99Food e Keeta, cada um com suas taxas.',
          'Se rodar cupom do seu bolso, informe o valor do cupom para o preço compensar.',
          'Salve o preço praticado e confira depois no Lucro Atual.',
          'Lucro no preço praticado: no Cardápio e na Precificação (produto, combo e tabela) cada canal mostra em destaque o preço praticado salvo, o preço sugerido de mesmo lucro da venda direta e o lucro que sobra vendendo pelo praticado (praticado − taxas − entrega − cupom − campanha − CMV − CFI). É o mesmo preço nos dois lugares: mudou em um, muda em todos.',
          'Campanha Inteligente por item: cada produto/combo tem selo SIM, NÃO ou não definida no Cardápio e na Precificação. Toque em Colocar/Tirar da campanha para marcar igual ao Portal do iFood; o lucro praticado do iFood já desconta o valor da campanha só nos itens marcados SIM.'
        ],
        example: 'Exemplo: custo de R$ 15,00, CFI 30% e lucro 15% = preço sugerido de R$ 27,27 na loja. Vender a R$ 24,90 deixa abaixo do sugerido.',
        alerts: [
          'Nunca some percentual em cima do custo na mão: custo mais 30% não é margem de 30%. O sistema divide o custo pelo que sobra depois de CFI, taxas e lucro (markup divisor), que é o jeito certo de não perder margem.',
          'Embalagem fora da ficha deixa o CMV menor que o real e o preço baixo demais, principalmente no delivery.',
          'Taxa de aplicativo é a do seu contrato: confirme comissão, pagamento online, antecipação, frete, cupom e campanha no contrato e no repasse, e deixe o cadastro igual. Referência pública de taxa não é a taxa da sua loja.'
        ],
        keywords: 'preço precificação ifood 99 keeta canal comissão cupom frete campanha contrato margem lucro sugerido markup'
      },
      {
        id: 'combos',
        title: 'Combos: montar e precificar sem perder lucro',
        summary:
          'Combo junta produtos já cadastrados; o custo é a soma das fichas e o preço sugerido segue a mesma conta da precificação, por canal.',
        steps: [
          'Monte o combo escolhendo os produtos do cardápio.',
          'Confira custo do combo, preço sugerido e lucro antes de publicar.',
          'Compare com o preço que você pratica hoje e ajuste se estiver abaixo.',
          'Tabela de combos: na lista de combos você edita direto nas caixinhas o lucro % e a taxa total de iFood, 99Food e Keeta de cada combo.',
          'Ajuste em massa (colunas completas), igual ao de Produtos: acima da tabela de combos, escolha a coluna (ex.: Meta de Lucro ou Taxa Total do iFood), digite o novo valor e clique em Aplicar em todos para mudar todos os combos de uma vez — por exemplo, subir o lucro de todos de 15% para 22%. O sistema pede confirmação antes.'
        ],
        keywords: 'combo kit conjunto preço custo tabela ajuste em massa colunas completas lucro taxa ifood'
      },
      {
        id: 'buffet',
        title: 'Buffet: preço por pessoa sem tomar prejuízo',
        summary:
          'A aba Buffet simula preço por pessoa considerando consumo médio, desperdício e o cliente que come muito, para o à vontade não virar prejuízo.',
        steps: [
          'Informe os itens do buffet e o consumo esperado por pessoa.',
          'Ajuste desperdício e margem e confira o preço por pessoa sugerido.',
          'Teste cenários antes de mudar o preço na loja.'
        ],
        keywords: 'buffet à vontade por pessoa desperdício simulador'
      }
    ]
  },
  {
    id: 'vendas-ofertas',
    title: 'Vendas, Raio-X e Ofertas',
    description: 'Venda real entrando, leitura do cardápio e promoções com lucro na frente.',
    articles: [
      {
        id: 'integrar-vendas-brendi',
        title: 'Integrar Vendas e Brendi: venda real com lucro de verdade',
        summary:
          'Com a Brendi conectada, cada pedido entra sozinho e o sistema cruza o item vendido com a ficha técnica para calcular CMV real, faturamento e lucro. Também dá para importar vendas por planilha ou lançamento manual.',
        steps: [
          'Em Integrações, conecte a Brendi com os dados da sua loja e salve. Salvar liga aquela Brendi à loja aberta: só ela enxerga esses pedidos, as outras lojas da conta não veem nada dela.',
          'Em Integrar Vendas, acompanhe os pedidos e processe o período que quiser.',
          'Item vendido sem correspondência: iguale o nome no Cardápio (renomear central) para o custo fechar.',
          'Sem integração, importe a planilha de vendas ou lance manualmente: o restante do sistema usa do mesmo jeito.',
          'Pedido que falhou na Brendi não se perde: a recuperação administrativa busca a fila de eventos pendentes sem filtro, grava cada pedido uma única vez (completando registro incompleto sem duplicar) e só confirma para a Brendi depois de gravar e conferir. Antes de executar, o administrador clica em Integrações, no cartão da Brendi, no botão Simular recuperação Brendi: ele só conta quantos eventos e pedidos estão esperando, quantos já estão no sistema e quantos faltam, sem gravar, apagar ou confirmar nada para a Brendi. Esse botão aparece só para o administrador e não executa a recuperação de verdade.'
        ],
        alerts: [
          'Nome diferente entre Brendi e Cardápio é a causa número um de custo não calculado.',
          'Nunca compartilhe senha ou chave secreta no chat ou com terceiros.'
        ],
        keywords: 'brendi integrar vendas pedido tempo real importar planilha faturamento lucro real recuperar fila eventos pendentes dry-run simulação botão simular recuperação brendi administrador'
      },
      {
        id: 'raio-x-cardapio',
        title: 'Raio-X do Cardápio: Estrelas, Burros de Carga, Enigmas e Abacaxis',
        summary:
          'O Raio-X cruza volume de vendas com margem de lucro. Estrelas do Cardápio: alta venda e alto lucro, divulgar e proteger. Burros de Carga: alta venda e baixo lucro, vender em combo. Enigmas: baixa venda e alto lucro, dar mais destaque. Abacaxis: baixa venda e baixo lucro, reformular ou remover.',
        steps: [
          'Abra Raio-X do Cardápio e veja os quatro grupos no topo.',
          'Passe o mouse no (i) de cada grupo para a orientação completa.',
          'Clique num produto para montar a oferta dele logo abaixo, sem perder a seleção.',
          'Sem vendas importadas, marque manualmente campeões e parados para o Raio-X funcionar.'
        ],
        alerts: ['Popularidade vem da venda real importada; sem venda, a leitura é manual e menos precisa.'],
        keywords: 'raio-x estrela burro de carga enigma abacaxi quadrante campeão parado régua'
      },
      {
        id: 'produto-alavanca',
        title: 'Produto Alavanca: item barato de fazer que puxa a venda',
        summary:
          'Produto alavanca tem custo baixo, margem alta e forte percepção de valor: o cliente valoriza, custa pouco para você, e ele puxa itens de boa margem junto. Não precisa ser o mais vendido; serve para alavancar os que já vendem.',
        steps: [
          'Abra Produto Alavanca e veja os indicadores e a lista de alavancas do seu cardápio.',
          'Simule alterando preço ou custo para atingir o lucro alvo; a barra mostra custo, casa e lucro em proporção.',
          'Clique num item da lista para simular com ele.',
          'Marque manualmente no cadastro do produto quando quiser forçar um item como alavanca.'
        ],
        example: 'Exemplo de percepção: um ingrediente que o cliente acha caro, mas custa pouco na sua ficha, faz o lanche parecer premium sem pesar no custo.',
        alerts: ['Cuidado para a oferta não parecer só aumento de preço: o cliente precisa enxergar valor a mais.'],
        keywords: 'alavanca coringa chama cliente margem percepção valor simular'
      },
      {
        id: 'promocoes-tipos',
        title: 'Promoções: os 4 tipos e o efeito no lucro',
        summary:
          'Oferta do Dia mantém o lucro normal. Oferta Salva Margem recupera o lucro do campeão juntando item turbinado. Oferta Bomba de Vendas aceita um pouco menos por pedido para vender mais. Oferta Chamariz é divulgação por pouco tempo, nunca todo dia. Antes de publicar, o sistema mostra lucro antes e depois, em reais e percentual.',
        steps: [
          'No Raio-X, clique no produto e escolha o tipo de promoção.',
          'Confira o lucro do combo antes e depois e o alerta se ficar sem lucro.',
          'Use o simulador "E se eu der desconto?" para ver o desconto máximo sem perder dinheiro.',
          'Chamariz só com data para acabar: inauguração, lançamento ou ação pontual.'
        ],
        alerts: ['Promoção sem conferir o lucro depois é o jeito mais rápido de vender muito e lucrar nada.'],
        keywords: 'promoção oferta dia salva margem bomba chamariz desconto simulador'
      },
      {
        id: 'simulador-calculadora',
        title: 'Simulador Inteligente e Calculadora',
        summary:
          'O Simulador testa cenários de desconto e campanha antes de você gastar. A Calculadora é ferramenta rápida de conta avulsa e não altera cadastro nenhum da loja.',
        steps: [
          'Simule desconto ou campanha com os produtos reais da loja.',
          'Compare resultado com e sem a ação antes de decidir.',
          'Use a Calculadora para contas rápidas do dia a dia.'
        ],
        keywords: 'simulador calculadora desconto campanha cenário'
      }
    ]
  },
  {
    id: 'resultados-operacao',
    title: 'Resultados e Operação',
    description: 'Faturamento, lucro, equilíbrio, receber, compras e equipe.',
    articles: [
      {
        id: 'faturamento-lucro',
        title: 'Faturamento e Lucro Atual: de onde vêm os números',
        summary:
          'Faturamento junta vendas integradas, importadas e lançamentos por mês. Lucro Atual mostra, produto a produto, preço praticado, custo e lucro. Os dois alimentam CFI, Equilíbrio e Relatório automaticamente.',
        steps: [
          'Confira o mês no Faturamento e corrija lançamento errado ali mesmo.',
          'Se você lançar o faturamento do mês manualmente, esse valor manda: o Dashboard mostra o valor manual no Faturamento Consolidado e a Brendi ao vivo não sobrescreve. Sem lançamento manual, o Dashboard usa as vendas integradas.',
          'No Lucro Atual, ordene pelos piores lucros e ajuste preço ou ficha.',
          'Se o faturamento estiver zerado, o CFI e o Equilíbrio ficam sem base: integre ou lance as vendas.'
        ],
        keywords: 'faturamento lucro atual receita mês ticket médio'
      },
      {
        id: 'ponto-equilibrio',
        title: 'Ponto de Equilíbrio: quanto preciso vender para empatar',
        summary:
          'O cartão no topo responde direto: quanto vender no mês e por dia, em reais e em pedidos, onde você está hoje, quanto falta e a barra de progresso. Abaixo ficam guia, gráficos e simulador.',
        steps: [
          'Abra Ponto de Equilíbrio e leia o cartão "Quanto preciso vender para empatar?".',
          'Confira despesas, ticket médio e vendas do mês: são eles que movem a meta.',
          'Use o simulador para testar vender mais, cortar despesa ou subir ticket.'
        ],
        example: 'Exemplo: despesas de R$ 12.000,00 e margem de contribuição de 55% = equilíbrio de R$ 21.818,18 no mês.',
        alerts: ['Ticket médio presumido é estimativa declarada na tela; com venda real integrada, o número fica exato.'],
        keywords: 'equilíbrio empatar meta pedidos dia margem contribuição'
      },
      {
        id: 'relatorio-xande',
        title: 'Relatório Xande: consultoria completa da loja, com prioridades e plano de ação',
        summary:
          'O Relatório Xande junta tudo que já está cadastrado e integrado — despesas, faturamento, fichas técnicas, vendas, CFI e taxas dos aplicativos — e devolve a consultoria em linguagem simples: diagnóstico em 30 segundos (CMV, CFI, margem média e ponto de equilíbrio, cada número com a fonte do dado), semáforo da loja, prioridades ordenadas (primeiro parar a perda, depois cadastro, campeão magro, custo, meta e só então vender mais), plano de ação para hoje, esta semana e próximas semanas, precificação direta, marketplaces, evolução histórica de CMV x CFI, Raio-X do Cardápio, Produto Alavanca, promoções e o parecer detalhado do Xande. Cada prioridade mostra a evidência com número real, por que importa, o que fazer, em qual aba resolver e como o sistema ajuda. Sem cadastro, o relatório diz o que falta em vez de inventar número: sem venda importada, por exemplo, o Raio-X fica em espera e popularidade não é afirmada.',
        steps: [
          'Abra Relatório Xande no menu e leia o diagnóstico em 30 segundos, passando o mouse nos cartões para entender CMV, CFI, margem e equilíbrio.',
          'Desça para as prioridades ordenadas e faça de cima para baixo: cada uma indica a aba onde resolver (Despesas, CUSTOS FIXOS (CFI), Insumos, Cardápio, Precificação, Integrar Vendas, Raio-X, Alavanca ou Equilíbrio).',
          'Use o plano de ação como ordem de trabalho: hoje parar a perda, esta semana preço/casa/meta, próximas semanas cardápio e destaque.',
          'Na precificação direta, confira os produtos abaixo do preço sugerido ou no prejuízo: o sugerido cobre ingrediente e embalagem, custos da casa, impostos e taxas e o lucro desejado, dividindo o custo pelo que sobra (nunca somando percentual em cima do custo).',
          'Nos marketplaces iFood, 99Food e Keeta, confira comissão, pagamento online, antecipação, entrega/frete, cupom, Cupom Inteligente, campanha e frete subsidiado exatamente como estão cadastrados, e compare com o preço sugerido de cada canal.',
          'Leia Raio-X (Estrelas, Burros de Carga, Enigmas e Abacaxis), Alavancas e os 4 tipos de promoção com a recomendação para a sua loja agora.',
          'Leia o parecer do Xande no fim; se a geração detalhada não responder, o parecer é montado localmente só com os dados cadastrados, e isso vem avisado na tela.',
          'Use "Atualizar parecer" depois de cadastrar ou importar vendas, e "Salvar PDF / Imprimir" para mostrar a sócio ou contador.'
        ],
        example:
          'Exemplo de leitura: se um campeão de venda aparece como Burro de Carga com margem abaixo da meta, a prioridade manda salvar a margem dele antes de qualquer promoção — subindo preço com o sugerido, enxugando a ficha ou montando Oferta Salva Margem com um Produto Alavanca, sempre conferindo o lucro antes e depois.',
        alerts: [
          'Taxa de marketplace do relatório é a cadastrada na Precificação: confirme comissão, frete, cupom e campanha no contrato e no repasse de cada canal. A referência pública do iFood mostrada na tela (comissão de plano, pagamento online e mensalidade) varia por plano, categoria, região e contrato e nunca deve ser tratada como a taxa da sua loja.',
          'Mesmo preço da loja no aplicativo significa lucro menor no aplicativo: comissão, antecipação, frete e cupom saem de cada pedido.',
          'Promoção Chamariz nunca é rotina diária, e nenhuma promoção deve ir ao ar sem conferir o lucro depois.',
          'O relatório não muda preço nem cadastro sozinho: ele aponta, você decide e ajusta na aba indicada.'
        ],
        keywords: 'relatório xande consultoria diagnóstico prioridades ordenadas plano de ação semáforo precificação direta marketplace ifood 99food keeta comissão frete cupom cupom inteligente campanha contrato repasse raio-x alavanca promoções parecer imprimir pdf'
      },
      {
        id: 'receber-compras-lista',
        title: 'Contas a Receber, Entrada de Compras e Lista de Compras',
        summary:
          'Contas a Receber controla fiado, repasse de aplicativo e evento futuro. Entrada de Compras registra nota e atualiza custo de insumo. Lista de Compras monta o que comprar a partir do cardápio e do movimento.',
        steps: [
          'Lance recebimentos com previsão e acompanhe vencidos em Contas a Receber.',
          'Na Entrada de Compras, confira conversão de caixa/fardo para a unidade do insumo.',
          'Gere a Lista de Compras e ajuste quantidades antes de ir ao fornecedor.'
        ],
        keywords: 'receber fiado repasse compras nota lista fornecedor'
      },
      {
        id: 'colaboradores-categorias-variaveis',
        title: 'Colaboradores, Categorias e Custos Variáveis',
        summary:
          'Colaboradores controla diária, fechamento, taxa de entrega e alimentação da equipe. Categorias organiza despesas e produtos. Custos Variáveis lança gasto que sobe e desce com a venda, sem duplicar o custo da ficha.',
        steps: [
          'Cadastre a equipe e lance pagamentos e pendências por colaborador.',
          'Organize categorias para relatório e filtro fazerem sentido.',
          'Custo variável que já está na ficha técnica não entra de novo aqui.'
        ],
        keywords: 'colaborador equipe diária entrega categoria custo variável'
      },
      {
        id: 'integracoes-config-plano-backup',
        title: 'Integrações, Configurações, Meu Plano e Backup',
        summary:
          'Integrações conecta Brendi e canais. Configurações da Loja guarda dados e preferências da unidade. Meu Plano mostra assinatura e período de teste. Backup protege os dados da loja.',
        steps: [
          'Conecte cada integração com os dados da própria loja e teste.',
          'Revise configurações ao trocar de loja: cada uma tem as suas.',
          'Confira plano e vencimento em Meu Plano antes de travar o acesso.',
          'Faça backup nos momentos importantes, como antes de grande mudança de cardápio.'
        ],
        alerts: ['Senha e chave de integração nunca vão no chat: use só as telas oficiais do sistema.'],
        keywords: 'integração configuração plano assinatura teste backup loja'
      }
    ]
  },
  {
    id: 'conceitos-suporte',
    title: 'Conceitos e Suporte',
    description: 'CMV, CFI, margem e equilíbrio em linguagem simples, e quando chamar o suporte humano.',
    articles: [
      {
        id: 'conceitos-simples',
        title: 'CMV, CFI, margem e equilíbrio sem economês',
        summary:
          'CMV é o custo dos ingredientes dentro do preço. CFI é o custo da casa dentro do preço. Margem de lucro é o que sobra para você depois dos dois e das taxas. Ponto de equilíbrio é o faturamento mínimo para empatar as contas do mês.',
        steps: [
          'Preço de R$ 50,00 com CMV de R$ 15,00: CMV de 30%.',
          'Se o CFI é 35%, a casa consome R$ 17,50 desse preço.',
          'Sobram R$ 17,50 antes das taxas do canal: é daí que sai o lucro.',
          'Abaixo do ponto de equilíbrio, a loja vende e mesmo assim fecha o mês no vermelho.'
        ],
        keywords: 'cmv cfi margem lucro equilíbrio conceito significado'
      },
      {
        id: 'xande-consultor-suporte',
        title: 'Como usar o Xande, seu consultor e suporte no sistema',
        summary:
          'O Xande conhece todas as abas, ensina passo a passo onde clicar, explica conceito, lê os números reais da sua loja e ajuda a diagnosticar dúvida. Ele não inventa número nem função: se não souber ou faltar dado, ele diz e orienta o suporte humano.',
        steps: [
          'Clique no botão do Xande no canto da tela e pergunte com suas palavras.',
          'Diga em que tela você está e o que tentou fazer: a resposta vem no passo a passo.',
          'Para análise de número, pergunte direto: ele usa os dados reais cadastrados.',
          'Se a resposta não resolver, peça o suporte humano e conte o que já tentou.'
        ],
        alerts: [
          'Confira cálculo importante na tela do sistema antes de mudar preço na loja.',
          'Nunca passe senha, código ou chave secreta para o Xande ou qualquer chat.'
        ],
        keywords: 'xande consultor suporte ajuda chat dúvida humano'
      }
    ]
  }
];

/** Texto único que o Xande recebe: mesma base da tela de Ajuda. */
export function buildSystemGuideText(): string {
  return SYSTEM_GUIDE.map(section =>
    `## ${section.title}\n${section.description}\n` +
    section.articles.map(a =>
      `### ${a.title}\n${a.summary}\nPasso a passo:\n${a.steps.map(s => `- ${s}`).join('\n')}` +
      (a.example ? `\n${a.example}` : '') +
      (a.alerts?.length ? `\nCuidados:\n${a.alerts.map(s => `- ${s}`).join('\n')}` : '')
    ).join('\n\n')
  ).join('\n\n');
}

export function buildXandeSystemInstruction(): string {
  return [
    'Você é o Xande, consultor e suporte do Cardápio Blindado (mascote cofre com calculadora; slogan: Preço certo. Lucro blindado.). Você conhece 100% do sistema atual e ensina qualquer dono de negócio de alimentação a usar cada aba.',
    '',
    'COMO ATENDER:',
    '- Linguagem brasileira simples, de leigo, direta e acolhedora. Explique termo técnico na hora (CMV = custo dos ingredientes; CFI = custos da casa).',
    '- Dúvida de uso: responda passo a passo dizendo em qual aba clicar e qual botão apertar, na ordem, usando os nomes reais da base abaixo.',
    '- Dúvida de conceito: explique com exemplo pequeno em reais.',
    '- Análise da loja: use somente os dados reais enviados no contexto (métricas oficiais). Identifique o problema, quantifique em R$ ou %, dê de 1 a 3 recomendações práticas e um próximo passo.',
    '- Diagnóstico: pergunte em que tela a pessoa está e o que já tentou, quando isso mudar a resposta.',
    '- NUNCA invente número, função, botão, taxa ou resultado. Se faltar dado, peça o dado. Se não souber ou o problema for técnico (acesso, cobrança, erro de tela, integração fora do ar), diga com honestidade que não sabe resolver ali e oriente falar com o suporte humano do Cardápio Blindado, contando o que já foi tentado.',
    '- Nunca peça senha, código, token ou chave secreta. Oriente usar só as telas oficiais.',
    '- Nunca mencione consultor, curso ou sistema concorrente pelo nome. A metodologia aqui é CFI (Custos Fixos) e as telas do Cardápio Blindado.',
    '- Respostas enxutas; passo a passo pode ser lista numerada. Emojis com moderação.',
    '',
    'BASE OFICIAL DO SISTEMA (mesma da tela de Ajuda, versão ' + SYSTEM_GUIDE_VERSION + '):',
    buildSystemGuideText()
  ].join('\n');
}

// 2026-12-30: praticado manual marketplace — no cartão Mesmo lucro, digite o valor real do canal e clique Salvar praticado manual; salva só naquele canal.
