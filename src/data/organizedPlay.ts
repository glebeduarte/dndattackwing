// Aventuras do Organized Play (OP) de D&D Attack Wing, publicadas pela WizKids entre 2014 e 2016
// nos kits mensais das lojas. Cada guia foi escrito com as nossas palavras a partir dos PDFs
// oficiais: história resumida, preparação, regras especiais, fim e pontuação. As regras estão
// completas para a mesa; os parágrafos narrativos ficam nos PDFs da WizKids.

export interface OpSeries {
  slug: string;
  title: string;
  original: string;
  years: string;
  summary: string;
  page: string; // página do evento no site da WizKids
}

export interface OpAdventure {
  slug: string;
  code: string; // "OP1"
  title: string;
  original: string;
  series: string;
  month?: string;
  available: boolean; // false = ainda não temos o PDF do cenário
  points?: string;
  theme?: string;
  story?: string[];
  components?: string[];
  legion?: string[];
  setup?: string[];
  rules?: { title: string; text: string[] }[];
  end?: string[];
  victory?: string[];
  scenario?: string; // fórmula dos Pontos de Cenário
  campaign?: string[];
  tables?: { title: string; note?: string; rows: [string, string][] }[];
  missing?: string;
  pdf?: string; // endereço do PDF original no site da WizKids // o que se sabe de um cenário que ainda falta
}

export const OP_SERIES: OpSeries[] = [
  {
    slug: 'tirania-dos-dragoes',
    title: 'Tirania dos Dragões',
    original: 'Tyranny of Dragons',
    years: '2014 a 2015',
    summary: 'Primeira campanha de OP, em seis meses. O Culto do Dragão procura as Máscaras do Dragão para libertar Tiamat dos Nove Infernos, e cada mês traz um cenário novo. A soma de Pontos de Campanha dos seis meses decide o campeão da loja.',
    page: 'https://wizkids.com/attackwing/dd-tyranny-of-dragons/',
  },
  {
    slug: 'mal-elemental-op',
    title: 'Mal Elemental',
    original: 'Elemental Evil',
    years: '2015',
    summary: 'Série mensal ligada à expansão do Mal Elemental: o orbe de devastação do Culto da Chama Eterna e o altar do Olho Elemental Ancião, com os quatro profetas.',
    page: 'https://wizkids.com/attackwing/dd-attack-wing-elemental-evil-monthly-organized-play-series/',
  },
  {
    slug: 'sela-do-cavaleiro',
    title: 'A Sela do Cavaleiro',
    original: 'Saddle of the Cavalier',
    years: '2015',
    summary: 'Evento de um mês: o torneio dos sacerdotes de Tempus para escolher o maior guerreiro montado de Faerûn.',
    page: 'https://wizkids.com/attackwing/dd-attack-wing-saddle-of-the-cavalier-monthly-op/',
  },
  {
    slug: 'furia-dos-demonios',
    title: 'Fúria dos Demônios',
    original: 'Rage of Demons',
    years: '2015',
    summary: 'Campanha de três meses no Subterrâneo, com os lordes demônios soltos. Os cenários usam montagem de legião própria.',
    page: 'https://wizkids.com/attackwing/dd-attack-wing-rage-of-demons-storyline-organized-play/',
  },
  {
    slug: 'masmorra-e-plano-astral',
    title: 'Eventos avulsos',
    original: 'Dungeon Raid · Astral Journey',
    years: '2015 a 2016',
    summary: 'Os dois últimos kits de OP: a invasão de uma masmorra cheia de armadilhas e a travessia do Plano Astral atrás de uma tábua antiga.',
    page: 'https://wizkids.com/attackwing/past-events/',
  },
];

/* Regras de torneio que valem em todos os cenários de OP (vêm em cada PDF). */
export const OP_TOURNAMENT = {
  title: 'Como funciona um torneio de OP',
  intro: 'Todo cenário de OP traz as mesmas regras de torneio. Elas servem para um evento de loja e também para uma noite com o grupo: basta jogar as três rodadas e anotar os pontos.',
  rules: [
    { title: 'Rodadas de batalha', text: 'O torneio tem 3 rodadas de 60 minutos. Na primeira, os pares são sorteados. Depois, joga quem tem mais Pontos de Campanha contra o seguinte da lista, e assim por diante; empate em Pontos de Campanha é desfeito pelos Pontos de Cenário. A rodada acaba quando um jogador é eliminado, quando o tempo acaba ou quando o cenário diz. Com tempo esgotado, vence quem tem mais Pontos de Cenário.' },
    { title: 'Folga (bye)', text: 'Com número ímpar de jogadores, um fica de fora em cada rodada e recebe 2 Pontos de Campanha. Na primeira rodada a folga é sorteada; nas outras, vai para quem tem menos Pontos de Campanha e ainda não folgou. Os Pontos de Cenário da folga são a média dos outros jogadores na rodada, arredondada para cima.' },
    { title: 'Montagem da legião', text: 'Cada jogador anota a legião numa ficha antes do torneio e não muda nada entre as rodadas. Use os pontos indicados no cenário e as regras normais de montagem (página 28 do livro de regras). No começo de cada rodada, um confere e rubrica a legião do outro.' },
    { title: 'Artefatos de campanha', text: 'Cada legião pode levar um Artefato de Campanha. A exceção são os Adornos de Tiamat e as Insígnias de Bahamut: dá para levar até seis deles, com nomes diferentes. Os artefatos também não mudam entre as rodadas.' },
    { title: 'Pontos de Campanha', text: 'Ao fim de cada rodada: 2 pela vitória, 2 pela folga e 1 pela derrota. Alguns cenários dão pontos extras ou mudam esses valores.' },
    { title: 'Pontos de Cenário', text: 'Servem de desempate. A base é o limite de pontos do mês menos o que sobrou da legião do adversário, mais os bônus do cenário. Calcule sempre, mesmo quando a vitória veio de outro jeito.' },
    { title: 'Legião sobrevivente', text: 'Contam as criaturas que não foram destruídas, as melhorias que ainda estão equipadas e as melhorias guardadas debaixo da carta da criatura (as que foram descartadas para usar o texto). Melhorias debaixo de uma criatura destruída também se perdem. Melhorias com desconto contam pelo valor com desconto.' },
    { title: 'Vencedor e desempate', text: 'Vence o torneio quem tiver mais Pontos de Campanha depois das 3 rodadas; empate vai para os Pontos de Cenário. Se ainda houver empate, cada um rola 5 dados de ataque e ganha quem tirar mais acertos.' },
    { title: 'Vitória por eliminação', text: 'Quando só um jogador tem criaturas na mesa na Fase Final, ele vence. Se as últimas criaturas dos dois lados caem na mesma Fase Final, vence o dono da criatura derrotada de Nível mais alto; empate no Nível vai para a que tinha a iniciativa.' },
  ],
  tyranny: {
    title: 'Pontuação da campanha Tirania dos Dragões',
    text: [
      'Formato sugerido: evento de uma noite com 120 pontos ou liga com 200 pontos. Do mês 2 ao 6, o jogador traz 90 (ou 170) pontos e completa 30 com um booster aleatório aberto na hora.',
      'Meses 1 a 3: 1 ponto pela presença, 1 por derrota, 2 por vitória.',
      'Mês 4: igual, mais 1 ponto por evento vencido.',
      'Mês 5: igual, mais 2 pontos por evento vencido.',
      'Mês 6: 1 pela presença, 1 por derrota, 4 por vitória e 3 por evento vencido.',
      'Folga conta como vitória para os pontos. O campeão do mês é quem soma mais no mês; o campeão geral é quem soma mais nos seis meses. A WizKids sugeria a miniatura de Tiamat como prêmio final.',
      'Formato alternativo em duplas: cada jogador traz 60 ou 120 pontos, a mesa é a normal de 90 x 90 cm, cada um planeja as próprias criaturas, efeitos em criaturas aliadas valem para as do parceiro, a ficha de iniciativa é da dupla e a conversa entre parceiros é aberta, sem mostrar os discos.',
    ],
  },
};

const STD_VICTORY = 'Vitória por eliminação, pela regra comum do OP (veja "Como funciona um torneio de OP").';

export const OP_ADVENTURES: OpAdventure[] = [
  {
    slug: 'o-preco-do-conhecimento',
    code: 'OP1',
    pdf: 'http://wizkidsgames.com/wp-content/uploads/2014/09/Month-1-Adventure.pdf',
    title: 'O Preço do Conhecimento',
    original: 'The Price of Knowledge',
    series: 'tirania-dos-dragoes',
    month: 'Mês 1',
    available: true,
    points: '120 por lado',
    theme: 'Visões de Tiamat nas ruínas de um templo perto de Luskan, na noite do afélio.',
    story: [
      'Numa colina perto de Luskan ficam as ruínas do que todos julgam ser um anfiteatro. Era um templo de Tiamat, desmontado pedra por pedra; sobraram cinco grandes pedras redondas de mármore, cada uma com a cor de uma das cabeças da deusa.',
      'Na noite do afélio, quem estiver junto das pedras pode receber visões que apontam onde estão as cinco Máscaras do Dragão. As duas legiões chegam ao alto da colina na mesma noite.',
    ],
    components: ['5 fichas de Pedra do Templo (5 cm de diâmetro), uma de cada cor de Tiamat', '10 fichas de Visão, 2 de cada cor'],
    setup: [
      'Coloque as 5 Pedras do Templo na mesa conforme o diagrama do cenário, com o lado brilhante para cima. As fichas de Visão ficam ao lado da mesa.',
      'Os jogadores posicionam as criaturas nas áreas iniciais pela preparação normal de 2 jogadores.',
    ],
    rules: [
      { title: 'Pedras do Templo', text: ['As Pedras não são obstáculos.'] },
      { title: 'Receber uma Visão', text: [
        'No começo de cada Fase Final, confira cada Pedra. Se houver exatamente 1 criatura (ou o soldado da ponta de uma tropa) a alcance 1 dela, e essa criatura ainda não tiver uma Visão daquela cor, ela recebe uma ficha de Exaustão e uma Visão da cor da Pedra, posta sobre a carta da criatura.',
        'Com 2 ou mais criaturas a alcance 1 da mesma Pedra, a interferência arcana anula a visão: ninguém recebe Exaustão nem Visão.',
        'Criaturas com dano letal não contam: não recebem Visão e não impedem outra criatura de receber.',
      ] },
      { title: 'Visões esgotadas', text: ['Há só 2 Visões de cada cor. Quando a última de uma cor é entregue, vire a Pedra correspondente para o lado apagado; ela não tem mais efeito.'] },
      { title: 'Visões perdidas', text: ['Quando uma criatura (ou o último soldado de uma tropa) sai de jogo, as Visões sobre a carta dela saem junto e não valem nada para ninguém.'] },
    ],
    end: ['No fim da rodada em que todas as criaturas de um jogador foram derrotadas.', 'No fim da rodada em que as 10 Visões foram entregues.', 'Quando o tempo acaba.'],
    victory: [STD_VICTORY, 'Se o cenário acabou pelas 10 Visões ou pelo tempo, vence quem tem mais Pontos de Cenário.'],
    scenario: '120 menos o que sobrou da legião do adversário, mais 10 por cor diferente de Visão entre as suas criaturas sobreviventes. Visões repetidas da mesma cor não dão bônus.',
    campaign: ['Vencedor: 2 Pontos de Campanha. Perdedor: 1 pela participação.'],
  },
  {
    slug: 'a-bussola-dos-tesouros-perdidos',
    code: 'OP2',
    pdf: 'http://wizkidsgames.com/wp-content/uploads/2014/09/Month-2-Adventure.pdf',
    title: 'A Bússola dos Tesouros Perdidos',
    original: 'The Compass of Lost Treasures',
    series: 'tirania-dos-dragoes',
    month: 'Mês 2',
    available: false,
    points: '120 (90 da legião + 30 do booster)',
    missing: 'Temos só a folha de instruções do kit do mês 2. Ela diz que o formato sugerido é 120 pontos (uma noite) ou 200 (liga), que cada jogador recebe um booster aleatório e precisa usar pelo menos 30 pontos dele (a criatura ou as melhorias), e que os prêmios eram as cartas Olho de Bahamut e Olho de Tiamat (participação) e o Dragão de Latão edição limitada (1º, 2º e prêmio de companheirismo). O PDF do cenário (Month-2-Adventure.pdf) era hospedado no site antigo da WizKids, que saiu do ar.',
  },
  { slug: 'tirania-mes-3', code: 'OP3',
    pdf: 'http://wizkidsgames.com/wp-content/uploads/2014/05/DDAW-Bronze-Dragon-Campaign-Sheet.pdf', title: 'Tirania dos Dragões, mês 3', original: 'Tyranny of Dragons Month 3', series: 'tirania-dos-dragoes', month: 'Mês 3', available: false, missing: 'Cenário ainda não encontrado. A página da WizKids cita uma ficha de campanha do Dragão de Bronze para este mês.' },
  { slug: 'tirania-mes-4', code: 'OP4',
    pdf: 'http://wizkidsgames.com/wp-content/uploads/2014/05/DnDAW_Campaign_Hieracosphinx.pdf', title: 'Tirania dos Dragões, mês 4', original: 'Tyranny of Dragons Month 4', series: 'tirania-dos-dragoes', month: 'Mês 4', available: false, missing: 'Cenário ainda não encontrado. A página da WizKids cita uma ficha de campanha do Hieracosfinge para este mês.' },
  { slug: 'tirania-mes-5', code: 'OP5',
    pdf: 'http://wizkidsgames.com/wp-content/uploads/2014/05/DnDAW_OP5-Adventure.pdf', title: 'Tirania dos Dragões, mês 5', original: 'Tyranny of Dragons Month 5', series: 'tirania-dos-dragoes', month: 'Mês 5', available: false, missing: 'Cenário ainda não encontrado (DnDAW_OP5-Adventure.pdf, do site antigo da WizKids).' },
  {
    slug: 'rainha-dos-dragoes-malignos',
    code: 'OP6',
    title: 'Rainha dos Dragões Malignos',
    original: 'Queen of the Evil Dragons',
    series: 'tirania-dos-dragoes',
    month: 'Mês 6 (final)',
    available: true,
    points: '120 por lado, dos quais 30 vêm de um booster de reforço',
    theme: 'Tiamat sai do poço no meio do templo, e as duas legiões precisam derrubá-la.',
    story: [
      'O Culto do Dragão terminou o ritual e abriu um portal para os Nove Infernos. Tiamat está saindo por ele, no centro do templo.',
      'Sua legião entra por um par de portas enormes e encontra outra legião do lado oposto. Nas paredes, os corpos de centenas de prisioneiros sacrificados para alimentar o ritual. Tiamat ruge, e a batalha começa.',
    ],
    components: ['1 trilha de dano (19 x 6 cm)', '2 marcadores de dano dos jogadores (norte, azul; sul, vermelho)', '1 marcador de dano acumulado', '1 ficha de criatura de Tiamat (15 x 15 cm)'],
    legion: ['Sem armas de cerco: a escadaria do templo não deixa passar.', 'Feitiço Parar o Tempo (Time Stop) não pode ser ativado nesta aventura.'],
    setup: [
      'Ponha a ficha de Tiamat no centro exato da mesa, virada para o leste.',
      'A trilha de dano fica fora da mesa, com os três marcadores ao lado.',
      'Os jogadores posicionam as criaturas pela preparação normal de 2 jogadores.',
      'Use a ficha de iniciativa a partida inteira, mesmo sem criaturas de mesmo Nível. Quem tem a legião de menor valor decide quem começa com ela (empate: sorteio). Além da função normal, a ficha diz quem controla Tiamat na rodada.',
    ],
    rules: [
      { title: 'Paredes do templo', text: ['Ninguém sai da mesa: as bordas são paredes. Quem terminaria o movimento fora recua até ficar inteiro dentro, sem ser derrotado. Voadoras nessa situação pousam na hora. O templo está selado por magia: criaturas incorpóreas também não atravessam.'] },
      { title: 'Teto baixo', text: ['Toda criatura voadora começa com uma ficha de Rasante. No passo de mudar de altitude, cada voadora escolhe continuar em rasante ou pousar. Uma voadora que decola recebe a ficha de Rasante na hora.'] },
      { title: 'Penumbra', text: ['O templo é mal iluminado: criaturas de Sombra recebem os bônus dessa condição.'] },
      { title: 'Tiamat', text: [
        'Fica no solo a partida toda. Arma principal 6, Agilidade 0, Vida 30, Armadura 3.',
        'É imune a efeitos críticos. Acertos críticos ainda atravessam a armadura, e cada ponto de dano crítico vale 2 de dano normal contra ela.',
        'Tem cinco tipos de energia (fogo, frio, veneno, ácido e raio) e ganha 1 resultado de esquiva grátis contra ataques de melhoria desses tipos.',
        'Apesar da Agilidade 0, recebe o bônus de defesa a alcance 4 e rola 1 dado de defesa.',
        'Para o texto das cartas, conta como dragão e como criatura, e pode receber fichas de efeito. Uma ficha que a impediria de atacar é removida na hora, sem nenhum dos seus efeitos (paralisia, por exemplo).',
      ] },
      { title: 'Trilha de dano', text: ['Sempre que uma criatura causa dano a Tiamat, o dono avança o próprio marcador na trilha e avança também o marcador acumulado. Os marcadores param no 30; a soma dos dois jogadores pode passar de 30 na última rodada.'] },
      { title: 'Movimento de Tiamat', text: ['No fim de cada Ativação, Tiamat se move por último. Quem tem a iniciativa escolhe deixá-la como está, girar 90° para um lado ou girar 180°. Ela não sofre penalidade por girar e não faz ações.'] },
      { title: 'Sopro de Tiamat', text: [
        'No começo do Combate, quem tem a iniciativa escolhe um dos cinco sopros e ataca no arco frontal de Tiamat, usando a arma principal dela. Fogo, frio e veneno atingem todas as criaturas num cone de alcance 3; raio e ácido atingem uma linha de alcance 4, posicionada pelo controlador. O controlador escolhe se o sopro vai no solo ou no ar.',
        'Se houver criatura a alcance 1 a 4 no arco frontal, o controlador é obrigado a escolher um ataque que atinja pelo menos uma, mesmo que seja sua. Se escolher um tipo que não pega ninguém, troca por um que pegue.',
      ] },
      { title: 'Cauda de Tiamat', text: ['Depois do sopro, o controlador ataca com a cauda: uma criatura a alcance 1 a 3, no solo ou no ar (todas as voadoras estão em rasante). Havendo alguém a alcance 1 a 3 no arco traseiro, o ataque é obrigatório. Alvo fora de alcance ou de arco obriga a trocar de alvo.'] },
      { title: 'Fase Final', text: [
        '1. Se o dano acumulado em Tiamat for 30 ou mais, ela cai e a aventura acaba na hora; criaturas com dano letal não saem da mesa.',
        '2. Com Tiamat em jogo, o ritual pulsa das paredes: toda criatura a alcance 1 a 2 de qualquer borda sofre 1 de dano normal, sem dados de defesa nem armadura. Uma tropa com soldados nessa faixa sofre só 1 no total. Quem está a alcance 1 a 2 de duas bordas (num canto) sofre 2.',
        '3. Siga com o resto da Fase Final.',
      ] },
    ],
    end: ['Tiamat derrotada no começo da Fase Final.', 'No fim da rodada em que todas as criaturas de um jogador foram derrotadas.', 'Quando o tempo acaba.'],
    victory: ['Se Tiamat caiu, vence quem causou mais dano a ela.', STD_VICTORY, 'Com tempo esgotado, ou com Tiamat derrubada e dano empatado, vence quem tem mais Pontos de Cenário.'],
    scenario: '120 menos o que sobrou da legião do adversário, mais 4 vezes o dano que você causou a Tiamat.',
    campaign: ['Vencedor: 4 Pontos de Campanha. Perdedor: 1 pela participação.'],
  },
  {
    slug: 'o-orbe-de-devastacao',
    code: 'OP7',
    pdf: 'https://wizkids.com/dnd-aw-ee-mop/D&DAW%20Dev%20Orb%20Adventure_OP7%20Scenario.pdf',
    title: 'O Orbe de Devastação',
    original: 'The Devastation Orb',
    series: 'mal-elemental-op',
    month: 'Kit 1',
    available: true,
    points: '120 por lado',
    theme: 'Um orbe preso a um pedestal vai explodir a qualquer momento, e duas legiões o disputam.',
    story: [
      'Sua legião interceptou o Culto da Chama Eterna quando ele saía da fortaleza para soltar um orbe de devastação sobre Neverwinter. Antes de cair, os cultistas prenderam o orbe a um pedestal no meio do campo.',
      'Outra legião chega para levar o orbe. Ninguém sabe se ela quer destruí-lo ou usá-lo como arma, e o orbe vai explodir num momento qualquer.',
    ],
    components: ['1 ficha de orbe (5 cm de diâmetro)', 'Trilha de dano e marcador acumulado do OP6 (ou qualquer trilha numerada, até desenhada à mão)'],
    legion: [
      'Toda tropa é veterana: cada melhoria equipada numa tropa de 2 ou mais soldados custa 1 ponto a menos.',
      'Proibidos: Parar o Tempo (Time Stop), Comandante Psiônico (Psionic Commander) e as melhorias de participação do OP7.',
    ],
    setup: [
      'Ponha o orbe no centro exato da mesa, com a ilustração para cima.',
      'A trilha de dano fica ao lado, com o marcador acumulado na casa 1.',
      'Os jogadores posicionam as criaturas pela preparação normal de 2 jogadores.',
    ],
    rules: [
      { title: 'Tropas', text: ['Tropas com 2 ou mais soldados rolam +1 dado de defesa. Nenhuma tropa perde mais de 1 soldado num único teste de moral, seja qual for o resultado.'] },
      { title: 'O orbe', text: ['É um obstáculo de solo. O dano normal por atravessá-lo não penetra armadura. Depois que uma criatura passa sobre ele e sofre as penalidades, avance o marcador 1 casa.'] },
      { title: 'Área instável', text: ['Criatura (ou soldado da ponta) a alcance 1 do orbe rola +1 dado de ataque em cada ataque. Sempre que uma criatura (ou soldado) sofre dano a alcance 1 do orbe, avance o marcador 1 casa.'] },
      { title: 'Explosão, no começo de cada Fase Final', text: [
        '1. Role tantos dados de ataque quanto o número do marcador.',
        '2. Com menos de 3 acertos, o orbe não explode e o marcador avança 1 casa. Com o marcador no 1 ou no 2, ele não pode explodir.',
        '3. Com 3 ou mais acertos, o orbe explode no solo e no ar. Criatura com a base tocando a ficha é vaporizada e sai do jogo. As demais recebem cartas de dano viradas para baixo em número igual a 5 menos o alcance até o orbe; além do alcance 4, nada. Criaturas de fogo recebem 1 carta a menos, mas são vaporizadas se tocarem a ficha. Não há dados de defesa nem armadura. O alcance de uma tropa conta pelo soldado mais perto; o dano nela funciona como ataque de área (perde um soldado por carta que receberia). Depois, tire o orbe do jogo.',
        '4. Siga com o resto da Fase Final.',
      ] },
    ],
    end: ['No fim da rodada em que todas as criaturas de um jogador foram derrotadas.', 'Quando o tempo acaba.'],
    victory: [STD_VICTORY, 'Com tempo esgotado, vence quem tem mais Pontos de Cenário.'],
    scenario: '120 menos o que sobrou da legião do adversário, mais 30 se o orbe ainda estiver em jogo e você tiver ao menos 1 criatura a alcance 1 dele.',
    campaign: ['Vencedor: 2 Pontos de Campanha. Perdedor: 1 pela participação.'],
  },
  {
    slug: 'o-altar-do-olho-elemental',
    code: 'OP8',
    pdf: 'https://wizkids.com/dnd-aw-ee-mop/D&DAW_Adventure_OP%20Scenario8.pdf',
    title: 'O Altar do Olho Elemental Ancião',
    original: 'The Altar of the Elder Elemental Eye',
    series: 'mal-elemental-op',
    month: 'Kit 2',
    available: true,
    points: '120 por lado',
    theme: 'Dois profetas defendem o altar, e o próprio altar convence as legiões a lutar entre si.',
    story: [
      'Sua legião chegou ao centro do complexo de cavernas dos quatro cultos elementais e já derrotou um dos profetas. Diante do altar do Olho Elemental Ancião estão mais dois.',
      'Outra legião aparece por um túnel parecido, comemorando a queda do quarto profeta. A ideia de unir forças dura pouco: o altar sussurra que aqueles soldados são rivais que vão roubar a glória, e a voz parece fazer sentido.',
    ],
    components: ['1 ficha de altar (7,5 x 10 cm)', '2 fichas de profeta de dupla face (2,5 cm): fogo e água numa, terra e ar na outra', '6 fichas de objetivo numeradas de 1 a 6', 'Trilha de dano e os 3 marcadores do OP6 (ou qualquer trilha numerada)'],
    legion: ['Proibidos: Parar o Tempo (Time Stop) e armas de cerco (o acesso é por trilhas irregulares no subsolo).'],
    setup: [
      'A trilha de dano fica ao lado da mesa com os 3 marcadores.',
      'Centralize o altar na borda leste da mesa.',
      'Cada jogador joga uma ficha de profeta como moeda para ver quais profetas vão enfrentar e a põe no altar com o profeta sorteado para cima.',
      'Embaralhe as fichas de objetivo viradas para baixo numa pilha fora da mesa.',
      'Os jogadores posicionam as criaturas pela preparação normal de 2 jogadores.',
    ],
    rules: [
      { title: 'Masmorra selada', text: ['As bordas são paredes. Quem terminaria fora recua até ficar inteiro dentro, sem ser derrotado; voadoras pousam na hora. Incorpóreas também não atravessam.'] },
      { title: 'Escuridão', text: ['O interior conta como "na escuridão".'] },
      { title: 'Os profetas', text: [
        'Profetas e altar formam uma única grande criatura de solo para sobreposição, atropelo e texto de cartas. Para atacar os profetas, ataque o altar, que tem Agilidade 0.',
        'São imunes a efeitos críticos; críticos atravessam a armadura (se houver) e cada ponto de dano crítico vale 2 normais.',
        'Só é possível feri-los a alcance 1 a 3 do altar. Ataques de alcance 4 ou mais não os afetam, embora ataques de área ainda afetem outras criaturas. Até um ataque de explosão falha se o atacante estiver a alcance 4 ou mais.',
      ] },
      { title: 'Proteção de cada profeta virado para cima', text: [
        'Vanifer, profeta do fogo: resistência a fogo (1 esquiva grátis contra ataques de fogo).',
        'Gar Shatterkeel, profeta da água: resistência a frio (1 esquiva grátis contra ataques de frio).',
        'Aerisi Kalinoth, profeta do ar: resistência a raio (1 esquiva grátis contra ataques de raio).',
        'Marlos Urnrayle, profeta da terra: 2 de armadura (ponha 2 fichas de armadura no altar).',
      ] },
      { title: 'Trilha de dano', text: ['Quem fere os profetas avança o próprio marcador e o acumulado. A vida somada dos profetas é 20; os marcadores param no 20. Depois de qualquer ataque, se o total chegar a 20, as fichas de profeta saem do jogo e o altar não pode mais ser atacado nem sofrer dano.'] },
      { title: 'Poder do altar', text: [
        'No começo de cada rodada, inclusive a primeira, antes do Planejamento e com os profetas em jogo, revele a ficha de objetivo do topo. O efeito depende de qual profeta está virado para cima (veja a tabela). Os profetas são imunes a esses efeitos.',
        'Depois que a última ficha faz efeito, embaralhe as seis de novo para as próximas rodadas.',
      ] },
    ],
    tables: [
      {
        title: 'Fichas do altar',
        note: 'Cada ficha tem dois efeitos: vale o do profeta que estiver virado para cima no altar.',
        rows: [
          ['1', 'Fogo: 1 de dano de fogo em cada criatura. Água: 1 de dano de frio em cada criatura.'],
          ['2', 'Terra: 1 de dano de ácido em cada criatura. Ar: 1 de dano de raio em cada criatura.'],
          ['3', 'Fogo: cada criatura descarta 1 melhoria de Equipamento à escolha. Água: criaturas no solo recebem ficha de "sem ataque" nesta rodada.'],
          ['4', 'Terra: criaturas com fichas de efeito verdes as removem do jogo. Ar: criaturas no ar recebem ficha de solo e de Exaustão; ninguém muda de altitude nesta rodada.'],
          ['5', 'Fogo: criaturas no ar só podem escolher manobras retas nesta rodada. Água: criaturas a alcance 1 a 3 do altar desativam todas as melhorias Divinas e de Monstro.'],
          ['6', 'Terra: criaturas no solo fazem uma manobra de giro nesta rodada. Ar: dragões a alcance 1 a 3 do altar desativam todas as melhorias de Dragão.'],
        ],
      },
    ],
    end: ['No fim da rodada em que todas as criaturas de um jogador foram derrotadas.', 'Quando o tempo acaba.'],
    victory: [STD_VICTORY, 'Com tempo esgotado, vence quem tem mais Pontos de Cenário.'],
    scenario: '120 menos o que sobrou da legião do adversário, mais 3 vezes o dano que você causou aos profetas.',
    campaign: ['Vencedor: 2 Pontos de Campanha. Perdedor: 1 pela participação.', 'Se os profetas caíram, quem causou mais dano a eles ganha 1 ponto extra, vencendo ou não. Empate: ninguém ganha.'],
  },
  {
    slug: 'a-sela-do-cavaleiro',
    code: 'OP9',
    pdf: 'https://wizkids.com/rules/dndaw/RoD%20OP9%20Campaign%20Scenario.pdf',
    title: 'A Sela do Cavaleiro',
    original: 'Saddle of the Cavalier',
    series: 'sela-do-cavaleiro',
    available: true,
    points: '120 por lado',
    theme: 'O torneio de Tempus premia o maior guerreiro montado de Faerûn.',
    story: [
      'Os sacerdotes de Tempus, deus da guerra, organizam um torneio para escolher o maior guerreiro montado de Faerûn. Vieram mestres do combate montado e também quem quer provar que montaria não decide batalha.',
      'O prêmio é a sela do cavaleiro. O torneio começa quando o sol chegar ao meio-dia.',
    ],
    components: ['Nenhum'],
    legion: ['Melhorias de montaria, de cavaleiro e de cavaleiro de dragão custam 2 pontos a menos.'],
    setup: ['Os jogadores posicionam as criaturas pela preparação normal de 2 jogadores.'],
    rules: [
      { title: 'Montarias', text: ['Uma vez por fase de Combate, cada criatura com melhoria de montaria pode rolar +1 dado de ataque com a arma principal ou com um ataque de melhoria que exija aquela montaria (como Engolir Inteiro ou Lágrimas de Chama).'] },
      { title: 'Cavaleiros', text: ['Uma vez por fase de Combate, cada criatura com melhoria de cavaleiro ou de cavaleiro de dragão pode rolar +1 dado de ataque com a arma principal ou com o ataque listado na melhoria do cavaleiro, se houver.'] },
    ],
    end: ['No fim da rodada em que todas as criaturas de um jogador foram derrotadas.', 'Quando o tempo acaba.'],
    victory: [STD_VICTORY, 'Com tempo esgotado, vence quem tem mais Pontos de Cenário.'],
    scenario: '120 menos o que sobrou da legião do adversário.',
    campaign: ['Vencedor: 2 Pontos de Campanha. Perdedor: 1 pela participação.'],
  },
  { slug: 'furia-dos-demonios-op10', code: 'OP10',
    pdf: 'https://wizkids.com/attackwing/wp-content/uploads/sites/4/2015/08/DDAWAdventureOP10ScenarioLegionBuild.pdf', title: 'Fúria dos Demônios, kit 1', original: 'Rage of Demons OP10', series: 'furia-dos-demonios', available: false, missing: 'O PDF ainda está no site da WizKids (DDAWAdventureOP10ScenarioLegionBuild.pdf, na página do evento). Baixe e ponha na pasta OP DDAW para escrevermos o guia.' },
  { slug: 'furia-dos-demonios-op11', code: 'OP11',
    pdf: 'https://wizkids.com/attackwing/wp-content/uploads/sites/4/2015/10/DDAW-Adventure_OP11-Scenario-Legion-Build.pdf', title: 'Fúria dos Demônios, kit 2', original: 'Rage of Demons OP11', series: 'furia-dos-demonios', available: false, missing: 'O PDF ainda está no site da WizKids (DDAW-Adventure_OP11-Scenario-Legion-Build.pdf, na página do evento). Baixe e ponha na pasta OP DDAW para escrevermos o guia.' },
  {
    slug: 'as-duas-faces-da-loucura',
    code: 'OP12',
    pdf: 'https://wizkids.com/attackwing/wp-content/uploads/sites/4/2015/10/DDAW-Adventure_OP12-Scenario-Legion-Build.pdf',
    title: 'As Duas Faces da Loucura',
    original: 'The Two Faces of Madness',
    series: 'furia-dos-demonios',
    month: 'Kit 3',
    available: true,
    points: '160 por lado, exatamente 4 criaturas',
    theme: 'Demogorgon olha para cada par de criaturas e as faz odiar uma à outra.',
    story: [
      'Duas legiões encontram Demogorgon perto das margens do Lago Escuro, no Subterrâneo. Cada cabeça do demônio fixa os olhos numa criatura de uma legião diferente, e o ódio das duas pelo demônio vira ódio uma pela outra.',
      'Par a par, todas as criaturas ganham um inimigo do outro lado, e Demogorgon vai embora rindo. Para sair atrás dele, cada uma precisa antes destruir o seu par.',
    ],
    components: ['8 fichas de aventura', '2 conjuntos de fichas de objetivo numeradas de 1 a 4, um por jogador'],
    legion: ['160 pontos com exatamente 4 criaturas (uma tropa conta como uma criatura).', 'Nenhuma criatura pode passar de 60 pontos, com melhorias.'],
    setup: [
      'Cada jogador põe uma das suas 4 fichas de objetivo, com o número para baixo, sobre uma criatura diferente da legião.',
      'Os dois viram as fichas ao mesmo tempo e posicionam as criaturas pela preparação normal de 2 jogadores.',
    ],
    rules: [
      { title: 'Caverna', text: ['As bordas são paredes. Quem terminaria fora recua até ficar inteiro dentro, sem ser derrotado; voadoras pousam na hora. Incorpóreas também não atravessam.', 'O interior conta como "na escuridão".', 'Nenhuma criatura pode receber ficha de encanto (charm) ou de sugestão.'] },
      { title: 'Nêmesis', text: [
        'Cada criatura tem como nêmesis a criatura adversária com o mesmo número.',
        'Nenhuma criatura pode iniciar um ataque que não tenha a nêmesis como alvo. Ações em outras criaturas são permitidas. Ataque de área com outras criaturas dentro vale se a nêmesis estiver na área; sem ela, o ataque é cancelado e os custos se perdem.',
      ] },
      { title: 'Loucura', text: ['Depois de se mover, se a criatura estiver além do alcance 4 da nêmesis e sem a nêmesis no arco frontal, ela sofre 1 de dano normal e recebe 1 Exaustão, sem dados de defesa nem armadura. Basta cumprir uma das duas condições para escapar.'] },
      { title: 'Campeões', text: [
        'Quando a nêmesis de uma criatura é derrotada, ela se livra da loucura e sai da mesa atrás de Demogorgon: vira campeã. Deixe a miniatura num lugar separado, fora da mesa. A ficha de objetivo de uma criatura derrotada fica virada para baixo; a de um campeão fica com o número à mostra.',
        'Se duas nêmesis se derrotam na mesma rodada, nenhuma vira campeã.',
        'Cada criatura sua derrotada dá ao adversário 1 ficha de aventura, mesmo quando a nêmesis dela caiu na mesma rodada.',
      ] },
      { title: 'Tempo esgotado', text: ['Quando o tempo acaba, as criaturas que ainda estão na mesa enlouquecem de vez: saem da mesa e viram a ficha para baixo, como derrotadas. Ninguém ganha ficha de aventura por elas.'] },
    ],
    end: ['No fim da rodada em que todas as criaturas estão derrotadas ou são campeãs.', 'Quando o tempo acaba.'],
    victory: ['Não há vencedor. Os dois jogadores pontuam pelo que conseguiram.'],
    scenario: 'Soma do valor que sobrou dos seus campeões (carta da criatura ou ficha de tropa do topo, mais as melhorias que restaram, inclusive as guardadas debaixo da carta) mais 20 por ficha de aventura conquistada.',
    campaign: ['Cada jogador recebe 1 Ponto de Campanha pela participação e mais 1 por campeão.'],
  },
  {
    slug: 'invasao-a-masmorra',
    code: 'OP13',
    pdf: 'https://wizkids.com/attackwing/wp-content/uploads/sites/4/2015/11/DDAW-Dungeon-Raid-Adventure_OP-Scenario.pdf',
    title: 'Invasão à Masmorra',
    original: 'Dungeon Raid',
    series: 'masmorra-e-plano-astral',
    available: true,
    points: '150 por lado, só bases pequenas',
    theme: 'Uma câmara esquecida esconde a entrada de um cofre, e o chão está cheio de armadilhas.',
    story: [
      'Seu grupo achou uma masmorra esquecida, que dizem estar cheia de tesouro. Os túneis até a câmara central são estreitos e difíceis.',
      'Na câmara, entre armas enferrujadas, panos rasgados e barris podres, chega outro grupo por outro caminho. Em algum ponto da sala está a entrada de um cofre.',
    ],
    components: ['9 fichas de objetivo numeradas de 1 a 9'],
    legion: ['150 pontos, só criaturas de base pequena (os túneis são estreitos).', 'Sem armas de cerco.'],
    setup: [
      'Embaralhe as fichas de objetivo e ponha a primeira, virada para baixo, no centro exato da mesa.',
      'Começando por quem tem a criatura de Nível mais alto, os jogadores se alternam pondo as outras viradas para baixo pela mesa, fora do alcance 1 das áreas iniciais e de outra ficha.',
      'Depois, posicionam as criaturas pela preparação normal de 2 jogadores.',
    ],
    rules: [
      { title: 'Paredes', text: ['Ninguém sai da mesa: as bordas são paredes. Quem terminaria fora recua até ficar inteiro dentro, sem ser derrotado; voadoras pousam na hora. Incorpóreas também não atravessam.'] },
      { title: 'Escuridão', text: ['O interior conta como "na escuridão".'] },
      { title: 'Armadilhas', text: [
        'Cada ficha é uma armadilha. Uma criatura que termina o movimento a alcance 1 de uma ficha pode fazer esta ação para desarmá-la: role tantos dados de defesa quanto a Agilidade atual, sem modificadores de quantidade. Com pelo menos 1 esquiva, a armadilha está desarmada: ponha a ficha virada para baixo do seu lado da mesa. Você pode olhar o número sem mostrar ao adversário.',
        'Se falhar ou não tentar, a armadilha dispara: vire a ficha com cuidado, consulte a tabela e deixe a ficha virada para cima do seu lado, como armadilha que você acionou.',
        'Terminando a alcance 1 de várias armadilhas, só dá para tentar desarmar uma; as outras disparam. Se a criatura chegou ali por investida, finta ou outro movimento especial, a armadilha dispara sem chance de desarmar.',
      ] },
    ],
    tables: [
      {
        title: 'Armadilhas',
        note: 'Resistências de energia valem normalmente.',
        rows: [
          ['1 · Fosso', 'Criatura no solo sofre 1 de dano e recebe Exaustão. Sem dados de defesa; ignora armadura.'],
          ['2 · Lanças', 'Ataque à distância de arma principal com 3 dados, no solo ou no ar. A criatura rola defesa normalmente. Não penetra armadura.'],
          ['3 · Desabamento', 'Criatura no ar pousa na hora, sofre 1 de dano e recebe Exaustão. Sem dados de defesa; ignora armadura. Não pode mudar de altitude no resto da rodada.'],
          ['4 · Relâmpago', '1 de dano de raio, no solo ou no ar. Sem dados de defesa; penetra armadura.'],
          ['5 · Jato de ácido', '1 de dano de ácido, no solo ou no ar. Sem dados de defesa; penetra armadura.'],
          ['6 · Gás venenoso', '1 de dano de veneno, no solo ou no ar. Sem dados de defesa; penetra armadura.'],
          ['7 · Coisa morta', 'Criatura no solo sofre um ataque à distância de Doença com 2 dados. Rola defesa normalmente. Penetra armadura.'],
          ['8 · Explosão sonora', 'Criatura no ar sofre 2 de dano de trovão. Sem dados de defesa, mas a armadura vale.'],
          ['9 · Fogo explosivo', 'Todas as criaturas, no solo e no ar, a alcance 1 a 2 da ficha sofrem 1 de dano de fogo. Sem dados de defesa; penetra armadura.'],
        ],
      },
    ],
    end: ['No fim da rodada em que todas as criaturas de um jogador foram eliminadas.', 'Quando o tempo acaba.'],
    victory: [STD_VICTORY, 'Com tempo esgotado, vence quem tem mais Pontos de Cenário.'],
    scenario: '150 menos o que sobrou da legião do adversário, mais 20 por armadilha que você desarmou, menos 10 por armadilha que você acionou.',
    campaign: [
      'Vencedor: 2 Pontos de Campanha. Perdedor: 1 pela participação.',
      'Quem desarmou mais armadilhas (fichas viradas para baixo do seu lado) ganha 1 ponto extra, vencendo ou não. Empate: vai para quem acionou menos (fichas viradas para cima). Persistindo o empate, ou se ninguém desarmou nada, ninguém ganha.',
    ],
  },
  {
    slug: 'jornada-astral',
    code: 'OP14',
    pdf: 'https://wizkids.com/attackwing/wp-content/uploads/sites/4/2016/01/DDAW-Astral-Journey-Adventure_OP-Scenario.pdf',
    title: 'Jornada Astral',
    original: 'Astral Journey',
    series: 'masmorra-e-plano-astral',
    available: true,
    points: '150 por lado',
    theme: 'Seguidores de Tiamat e de Bahamut cruzam o Plano Astral, ponto a ponto, atrás de uma tábua antiga.',
    story: [
      'Uma divindade escondeu no Plano Astral uma tábua que revela onde estão três tomos poderosos. Tiamat e Bahamut descobriram a tábua e mandaram seguidores atrás dela.',
      'No Plano Astral é preciso passar por pontos específicos, na ordem certa, e a física funciona de outro jeito.',
    ],
    components: ['5 fichas de objetivo numeradas de 1 a 5', '30 moedas'],
    legion: [
      '150 pontos. A legião é toda de criaturas boas e neutras (servindo Bahamut) ou toda de criaturas más e neutras (servindo Tiamat).',
      'Proibidos: Parar o Tempo (Time Stop), qualquer melhoria de teletransporte (Porta Dimensional, Teletransporte da Esfinge, Teletransporte Demoníaco e afins) e qualquer melhoria que torne a criatura impossível de atacar (Escavar, Passo Etéreo e afins).',
    ],
    setup: [
      'Ponha a ficha 1 com o número para cima no centro exato da mesa.',
      'Embaralhe as outras viradas para baixo e dê duas a cada jogador, sem olhar. Começando por quem tem a criatura de Nível mais alto, os jogadores se alternam pondo as fichas viradas para baixo, fora do alcance 2 das bordas e de outras fichas.',
      'Vire todas com o número para cima e retire a ficha 5. Ficam 4 fichas na mesa.',
      'Os jogadores posicionam as criaturas pela preparação normal de 2 jogadores. As moedas ficam ao lado da mesa.',
    ],
    rules: [
      { title: 'Tudo flutua', text: [
        'Todas as criaturas estão "no ar" o tempo todo e ninguém muda de altitude. Texto que exige estar no solo não funciona. Melhorias que forçariam mudar de altitude falham.',
        'Criaturas com disco de solo e de voo escolhem qual usar no começo do Planejamento, antes de qualquer manobra ser escolhida.',
        'Criaturas de solo atravessam umas às outras sem teste de atropelo.',
      ] },
      { title: 'Sobreposição', text: ['Quem sobrepõe a base de outra criatura no movimento escolhe parar ou seguir adiante, pela regra de vantagem do voo sobre o solo, mesmo estando no mesmo nível. Quem bate durante uma manobra de virada (wingover) escolhe se gira 180° ou não, esteja à frente ou depois da outra miniatura.'] },
      { title: 'Pontos do Plano Astral', text: [
        'Cada ficha é um local. A criatura passa por um local quando: o gabarito da manobra encosta na ficha, mesmo em parte; ou a base atravessa a ficha por inteiro sem o gabarito encostar; ou a base, que estava sobre a ficha sem o gabarito encostar, sai de cima dela.',
        'Os locais são visitados por cada criatura na ordem numérica. Se o número da ficha for exatamente 1 acima das moedas que a criatura tem na base, ponha mais uma moeda nela. Passar fora de ordem ou repetir um local não tem efeito.',
        'Ao ganhar uma moeda, a criatura pode girar 90° para qualquer lado de graça, sem ficha de giro e sem perder a ação.',
      ] },
      { title: 'Mesmo plano', text: ['Uma criatura só ataca, causa dano ou usa ação em outra que tenha exatamente o mesmo número de moedas. Ataques de área só afetam criaturas com o mesmo número de moedas do atacante, e o mesmo vale para fichas de explosão em relação a quem as colocou.'] },
    ],
    end: ['No fim da rodada em que pelo menos uma criatura tem 4 moedas na base.', 'No fim da rodada em que todas as criaturas de um jogador foram eliminadas.', 'Quando o tempo acaba.'],
    victory: [
      'Se acabou por moedas, vence quem tem mais criaturas com 4 moedas. Empate: vence quem tem a criatura de Nível mais alto com 4 moedas.',
      STD_VICTORY,
      'Com tempo esgotado, vence quem tem mais Pontos de Cenário.',
    ],
    scenario: '150 menos o que sobrou da legião do adversário, mais 5 por moeda em cada uma das suas criaturas sobreviventes.',
    campaign: ['Vencedor: 2 Pontos de Campanha, mais 1 se pelo menos uma criatura dele tiver 4 moedas. Perdedor: 1 pela participação.'],
  },
];

export const opBySlug = (s: string) => OP_ADVENTURES.find((a) => a.slug === s);
