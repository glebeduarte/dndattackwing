// Aventuras do Organized Play (OP) de D&D Attack Wing, publicadas pela WizKids entre 2014 e 2016
// nos kits mensais das lojas. Cada guia foi escrito com as nossas palavras a partir dos PDFs
// oficiais: história resumida, preparação, regras especiais, fim e pontuação. As regras estão
// completas para a mesa; os parágrafos narrativos ficam nos PDFs da WizKids.

import { isEn } from '../i18n/t';
import EN from './organizedPlay.en.json';
import type { MapSpec } from './adventures';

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
  pdf?: string; // PDF original, hospedado no portal
  source?: string; // endereço original no site da WizKids
  map?: MapSpec; // mapa desenhado a partir do diagrama do PDF
  coverPos?: string; // object-position da capa no pôster do mural (3:4)
  cover?: string; // arte de capa (pôster no mural e topo da página) // o que se sabe de um cenário que ainda falta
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
    source: 'http://wizkidsgames.com/wp-content/uploads/2014/09/Month-1-Adventure.pdf',
    title: 'O Preço do Conhecimento',
    original: 'The Price of Knowledge',
    series: 'tirania-dos-dragoes',
    month: 'Mês 1',
    available: true,
    points: '120 por lado',
    theme: 'Visões de Tiamat nas ruínas de um templo perto de Luskan, na noite do afélio.',
    story: [
      'Numa leve depressão no alto de uma colina, não muito longe da cidade de Luskan, no norte, ficam as ruínas de um antigo anfiteatro. Pelo menos é o que a maioria das pessoas pensava que era.',
      'A verdade sinistra é que ali havia um templo da deusa dragão Tiamat, do qual cada viga, pedra e tijolo foi retirado e destruído. Restam só algumas pedras do antigo piso do templo, entre elas cinco grandes peças redondas de mármore, gastas e lisas há muito tempo. Cada uma tem a cor de uma das cabeças de Tiamat.',
      'Pouquíssimos sabem que, no afélio, quando o mundo está mais longe dos raios do Sol que lhe dão vida, pode ser possível receber visões da própria Tiamat perto dessas pedras, e sua legião tem alguns dos que guardam esse segredo. Trabalhando a favor ou contra o Culto do Dragão, você espera descobrir onde estão cinco itens de grande poder, as Máscaras do Dragão, que o Culto pretende usar na sua busca para libertar Tiamat dos Nove Infernos.',
      'Esta é a noite do afélio. Ao chegar ao alto da colina em busca de saber proibido, você vê que uma legião inimiga temível teve a mesma ideia.',
    ],
    legion: ['120 pontos por lado.'],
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
    source: 'http://wizkidsgames.com/wp-content/uploads/2014/09/Month-2-Adventure.pdf',
    title: 'A Bússola dos Tesouros Perdidos',
    original: 'The Compass of Lost Treasures',
    series: 'tirania-dos-dragoes',
    month: 'Mês 2',
    available: true,
    points: '120 por lado, dos quais 30 vêm de um booster de reforço',
    theme: 'Um cofre encantado guarda a Bússola, e a única saída é arrombar um dos portões.',
    story: [
      'Informações reunidas pela sua facção levaram suas forças a um portal pelo qual dá para recuperar a lendária Bússola dos Tesouros Perdidos. Segundo a lenda, esse artefato encontra qualquer tesouro perdido que ninguém vê há mais de mil anos. O Culto do Dragão quer usar a Bússola para achar tesouros e somá-los ao tesouro de Tiamat; a Legião dos Harpistas quer impedir.',
      'Como de costume neste conflito, espionagem e contraespionagem garantiram outra vez que um inimigo chegasse ao lugar quase no mesmo instante, por um portal parecido.',
      'Olhando o interior enorme e bem iluminado do Cofre encantado, você vê um estrado elevado no centro da sala, com algo brilhando em cima. No meio das paredes leste e oeste há dois portões levadiços enormes, sem nenhum mecanismo visível para abri-los por dentro. Mas, se um deles fosse derrubado, suas forças poderiam fugir com esse item de valor incalculável.',
    ],
    legion: ['120 pontos por lado, dos quais 30 vêm de um booster de reforço.', 'Por causa da natureza mágica do Cofre, ninguém pode ativar os feitiços Parar o Tempo (Time Stop) ou Porta Dimensional (Dimension Door).'],
    components: ['2 fichas de portão levadiço (2,5 x 15 cm)', '1 ficha de estrado (10 x 10 cm)', '1 ficha de tesouro (a Bússola)', '6 fichas de agarrar (3 do norte, 3 do sul)', '8 fichas de dano dos portões'],
    setup: [
      'Centralize os portões nas bordas leste e oeste, com o lado "fechado" para cima, e o estrado no centro exato da mesa.',
      'Ponha a Bússola sobre a ilustração do pedestal, no meio do estrado. As fichas de dano e de agarrar ficam ao lado.',
      'Os jogadores posicionam as criaturas pela preparação normal de 2 jogadores.',
    ],
    rules: [
      { title: 'Cofre selado', text: ['Ninguém sai da mesa, a não ser por um portão aberto. Quem terminaria fora da mesa ou sobre um portão fechado recua até ficar inteiro dentro, sem tocar o portão, e não é derrotado. Voadoras nessa situação pousam na hora. Incorpóreas também não atravessam paredes nem portões fechados.'] },
      { title: 'Agarrar a Bússola', text: [
        'Com a Bússola no estrado, uma criatura (ou soldado da ponta) no solo a alcance 1 dela pode fazer esta ação: pôr uma ficha de agarrar da sua cor ao lado da criatura.',
        'No fim da Ativação, logo antes do Combate, confira as fichas. Se ninguém agarrou, siga normalmente. Se uma cor tiver mais fichas, a Bússola vai para a última criatura daquele lado a pôr ficha (a de Nível mais alto). Com o mesmo número de fichas, vai para a última criatura a pôr uma (a de Nível mais alto). Depois, devolva as fichas de agarrar aos jogadores.',
      ] },
      { title: 'Deixar cair', text: ['Se quem carrega a Bússola sofre dano num ataque, role 1 dado de ataque por ponto de dano. Com acerto ou crítico em qualquer dado, a Bússola cai e o cofre a teletransporta de volta ao pedestal. Se o portador recebe dano letal, ela volta ao pedestal automaticamente.'] },
      { title: 'Portões', text: [
        'Os portões fechados podem ser atacados e contam como "criaturas" de solo para o texto das cartas. São imunes a efeitos críticos e a dano de veneno.',
        'Cada um tem Valor de Fortificação (VF) 1, que funciona como armadura mas também segura ataques que normalmente a atravessam (Sopro de Fogo, Tempestade de Gelo etc.); acertos críticos passam pelo VF normalmente. Vida 4, marcada com as fichas de dano.',
        'As fichas de dano dos portões servem para isso, já que eles são imunes a efeitos críticos. Com 4 de dano ou mais, o portão é destruído: vire a ficha para o lado "aberto".',
      ] },
      { title: 'Fugir pelo portão aberto', text: [
        'A base pode tocar um portão aberto sem ser puxada de volta. Quem termina o movimento totalmente fora da mesa com o gabarito tocando um portão aberto escapou.',
        'Quem fica só em parte fora, com a base tocando o portão aberto, permanece ali e continua em jogo, mas só a parte da base dentro da mesa pode ser alvo.',
        'Quem escapa sem a Bússola é considerado derrotado e sai do jogo. Quem escapa com ela encerra a aventura e não conta como removido nos Pontos de Cenário.',
      ] },
    ],
    end: ['Uma criatura (ou soldado da ponta) escapa com a Bússola (o fim é imediato).', 'No fim da rodada em que todas as criaturas de um jogador foram derrotadas.', 'Quando o tempo acaba.'],
    victory: ['Quem escapou com a Bússola vence.', STD_VICTORY, 'Com tempo esgotado, vence quem tem mais Pontos de Cenário.'],
    scenario: '120 menos o que sobrou da legião do adversário. A criatura que escapou com a Bússola continua contando na sua legião.',
    campaign: ['Vencedor: 2 Pontos de Campanha, mais 1 se a criatura dele escapou com a Bússola. Perdedor: 1 pela participação.'],
  },
  {
    slug: 'envenenando-o-poco',
    code: 'OP3',
    source: 'http://wizkidsgames.com/wp-content/uploads/2014/05/DDAW-Bronze-Dragon-Campaign-Sheet.pdf',
    title: 'Envenenando o Poço',
    original: 'Poisoning the Well',
    series: 'tirania-dos-dragoes',
    month: 'Mês 3',
    available: true,
    points: '120 por lado, dos quais 30 vêm de um booster de reforço',
    theme: 'A vila de Amphail se recusou a pagar o Culto, que agora quer envenenar o poço e saquear as casas.',
    story: [
      'Amphail, uma vila de fazendeiros de vida dura logo ao norte de Águas Profundas, ganhou fama de ter moradores trabalhadores, teimosos e duros na negociação. Forasteiros que apareçam por lá é bom que tenham as melhores intenções.',
      'O Culto do Dragão já cumpriu sua primeira meta, encontrar e reunir as máscaras místicas do dragão que vão permitir libertar a deusa dragão Tiamat da sua prisão em outro plano, e passou ao passo seguinte da sua receita infernal: juntar grandes quantidades de tesouro dignas de um tributo à altura dela.',
      'Para isso, o culto ameaçou incontáveis cidades, vilas e aldeias por toda Faerûn, e muitas comunidades pagaram o que podiam para ser deixadas em paz.',
      'Amphail não pagou. Os moradores se recusaram e pediram ajuda contra as forças do culto. Por isso o culto decidiu fazer deles um exemplo e mandou forças para envenenar o poço principal da vila e depois saquear as propriedades desprotegidas. Será possível resistir a elas? Alguém vai aparecer para enfrentá-las?',
    ],
    legion: ['120 pontos por lado, dos quais 30 vêm de um booster de reforço.'],
    components: ['1 ficha de poço (10 cm de diâmetro)', '2 fichas de área de suprimento de dupla face, veneno e antídoto (10 x 10 cm)', '12 fichas de dupla face, veneno e antídoto (2 pilhas de 6)'],
    setup: [
      'Antes da preparação, cada jogador põe 1 dado de ataque e 1 de defesa na mão esquerda e, em segredo, escolhe um para segurar na mão direita fechada. Os dois revelam ao mesmo tempo.',
      'Quem mostra o dado de defesa protege a vila (lado do antídoto). Quem mostra o dado de ataque quer envenená-la (lado do veneno). Envenenar é mais difícil e rende mais.',
      'Se os dois mostrarem a mesma cor, a aventura fica equilibrada e a vitória vale 2 Pontos de Campanha para qualquer um. A página 1 termina na frase que começa a explicar o caso em que as cores são diferentes; o resto está na página 2, que não temos.',
      'Pelo diagrama da página 1: o poço fica no centro exato da mesa; as duas fichas de área de suprimento ficam centralizadas nas bordas oeste e leste, cada uma com uma pilha de 6 fichas de veneno ou antídoto; as áreas iniciais são as normais, norte e sul. No exemplo do diagrama, o jogador norte é o envenenador e o sul protege a vila.',
    ],
    missing: 'Temos só a página 1 deste cenário (história, componentes, escolha de lados e diagrama). As regras especiais, o fim e a pontuação estão na página 2, que ainda falta. Se conseguir o PDF completo, ponha na pasta OP DDAW.',
  },
  {
    slug: 'a-piada-do-urso-coruja',
    code: 'OP4',
    source: 'http://wizkidsgames.com/wp-content/uploads/2014/05/DnDAW_Campaign_Hieracosphinx.pdf',
    title: 'A Piada do Urso-coruja',
    original: 'The Owlbear Joke',
    series: 'tirania-dos-dragoes',
    month: 'Mês 4',
    available: true,
    points: '120 por lado, dos quais 30 vêm de um booster de reforço',
    theme: 'Duas legiões empurram carroças de tesouro com uma horda no encalço. Basta ser mais rápido que o rival.',
    story: [
      'Uma funileira ambulante e o seu aprendiz, cada um carregando as ferramentas do ofício, se viram perseguidos por um urso-coruja. O aprendiz, vendo que o monstro chegava perto, largou todas as ferramentas, mas a mestra ficou com o martelo. O rapaz disse que devia ter pensado nisso: talvez precisassem virar e lutar, porque não ia dar para correr mais que a criatura.',
      'Nesse instante ele caiu, atingido por uma martelada no joelho, e enquanto a mestra seguia correndo ouviu-a dizer que não precisava correr mais que o urso-coruja, só mais que ele. Você riu dessa piada velha uma vez, muitos anos atrás, mas agora não está rindo. Agora está vivendo a piada (mais ou menos) e torcendo para que o outro grupo não a conheça.',
      'Sua força e a rival voltam do saque de uma fortaleza inimiga, cada uma empurrando uma enorme carroça blindada carregada de tesouro, seja para pagar tributo a Tiamat, seja para mantê-lo longe dela. Com eixos rígidos e rodas de catraca, as carroças não viram nem dão ré. Com uma legião inimiga enorme no encalço, não dá para se separar, e lutar de frente não deixa chance nenhuma de sobreviver.',
      'Mas, no fundo, você não precisa ser mais rápido que o inimigo, precisa?',
    ],
    legion: ['120 pontos por lado, dos quais 30 vêm de um booster de reforço.'],
    components: ['2 fichas de carroça blindada (10 x 15 cm, com encaixe como uma base de criatura)', '2 fichas de muro (2,5 x 25 cm)', '16 fichas de dano estrutural'],
    setup: [
      'As áreas iniciais medem 30 x 45 cm (12 x 18 polegadas) e ficam lado a lado junto da borda leste: a do norte encostada na borda norte, a do sul na borda sul.',
      'Cada jogador recebe uma carroça, posta com a frente para o oeste, a traseira a 15 cm da borda leste e a lateral a 15 cm da borda do seu lado (norte ou sul).',
      'Ponha um muro, com o lado inteiro para cima, a 30 cm da borda oeste e a 7,5 cm da borda norte, com o lado comprido paralelo à borda oeste. O outro fica a 30 cm da borda oeste e a 7,5 cm da borda sul.',
      'As fichas de dano estrutural ficam ao lado da mesa.',
      'Os jogadores posicionam as criaturas nessas áreas, sem tocar as carroças, na ordem normal de 2 jogadores. Todas começam viradas para o oeste, com as laterais da base paralelas às bordas norte e sul.',
    ],
    rules: [
      { title: 'Carroças e muros', text: [
        'Não são obstáculos comuns, mas uma criatura de solo atacada por outra de solo através deles rola +1 dado de defesa.',
        'Quem termina o movimento sobre um muro ou carroça recua até só encostar; uma voadora pode passar por cima como faria sobre uma criatura de solo.',
        'Contam como criaturas de solo para o texto das cartas, não causam dano nem tiram ação de quem bate neles, e são imunes a veneno e a efeitos críticos.',
      ] },
      { title: 'Muros', text: ['Vida 3 e VF 1. O VF funciona como armadura, mas ataques que atravessam armadura não atravessam VF; só críticos. Com 3 ou mais de dano, tire as fichas e vire o muro para o lado desabado: ele deixa de bloquear movimento e de dar cobertura.'] },
      { title: 'Carroças', text: [
        'Vida 6 e VF 2, com o dano marcado por fichas estruturais. Com 3 ou mais fichas fica mais difícil de empurrar; com 5 ou mais não se move; com 6 está destruída.',
        'Criatura no solo a alcance 1 da própria carroça rola +3 dados de defesa contra todos os ataques. Basta um soldado de uma tropa estar nessa distância para a tropa toda ganhar o bônus. A carroça não ganha o bônus, e uma carroça destruída não o dá mais.',
      ] },
      { title: 'Ação: consertar', text: ['Uma criatura de base pequena (ou soldado da ponta) no solo, com parte da carroça a alcance 1 no arco frontal, pode tirar 1 ficha de dano estrutural de uma carroça que tenha de 1 a 5. Isso pode devolver a mobilidade.'] },
      { title: 'Ataque: empurrar a carroça', text: [
        'Uma criatura no solo, com a própria carroça no arco de ataque frontal e dentro do alcance de corpo a corpo, pode empurrá-la, desde que a carroça tenha menos de 5 fichas de dano. Cada legião faz isso uma vez por rodada.',
        'Role dados de ataque iguais à arma principal (1 a menos se a carroça tiver 3 ou 4 fichas de dano). Some os acertos e críticos (não causam dano, mas podem ser modificados com fichas de mira e concentração) e mova a carroça com o gabarito reto desse número. Dá para escolher um número menor.',
        'A carroça para se fosse terminar sobre a base de uma criatura ou se bater num muro. Ela atravessa criaturas de solo comuns sem teste de atropelo.',
        'Se a carroça ou o gabarito bater num muro, ela para ali e sofre dano igual à vida atual do muro (3 menos as fichas de dano dele); o muro vira para o lado desabado.',
      ] },
      { title: 'Fuga', text: ['A carroça só escapou quando está inteira fora da mesa. Se estiver sobre a borda oeste, o próximo empurrão bem-sucedido a leva para a segurança. Até lá ainda pode ser atacada, travada ou destruída.'] },
      { title: 'A horda atrás', text: ['No começo da Fase Final, a carroça mais perto da borda leste recebe 1 ficha de dano estrutural automática. Se as duas estiverem à mesma distância, as duas recebem.'] },
    ],
    end: ['No fim da rodada em que uma carroça escapou e a outra foi destruída.', 'No fim da rodada em que um jogador ficou sem criaturas na mesa.', 'Quando o tempo acaba.'],
    victory: [
      'Se uma carroça escapou e a outra foi destruída, vence o dono da que escapou, mesmo que a última criatura dele tenha caído no mesmo turno. Essa condição passa na frente das outras.',
      STD_VICTORY,
      'Com tempo esgotado, vence quem tem mais Pontos de Cenário.',
    ],
    scenario: '120 menos o que sobrou da legião do adversário, mais 25 se a carroça do adversário não escapou.',
    campaign: ['Vencedor: 2 Pontos de Campanha, mais 1 se a carroça dele escapou primeiro. Perdedor: 1 pela participação.'],
  },
  {
    slug: 'pelas-almas-de-longsaddle',
    code: 'OP5',
    source: 'http://wizkidsgames.com/wp-content/uploads/2014/05/DnDAW_OP5-Adventure.pdf',
    title: 'Pelas Almas de Longsaddle',
    original: 'For the Souls of Longsaddle',
    series: 'tirania-dos-dragoes',
    month: 'Mês 5',
    available: true,
    points: '120 por lado, dos quais 30 vêm de um booster de reforço',
    theme: 'Tempus encerra o cerco de Longsaddle com um jogo de capturar a bandeira, e quem ganha leva tudo.',
    story: [
      'Parte do ritual do Culto do Dragão para soltar Tiamat sobre o mundo exige um grande sacrifício: tantas almas partindo de uma vez vão rasgar o tecido da barreira mística que mantém a deusa dragão do outro lado. Para isso, as forças do culto levaram boa parte da população rural da Costa da Espada e, ainda longe da meta, tentaram conquistar e saquear a vila de Longsaddle, sem saber que o inimigo tinha começado a fortificá-la como último refúgio para a gente do campo.',
      'O que deveria ser uma vitória rápida virou um cerco longo. Um lado quer capturar os moradores e levá-los vivos para o sacrifício; o outro só quer mantê-los vivos. Enquanto isso, o povo de Longsaddle passa fome com as provisões acabando. Muitos moradores e combatentes rezam por uma solução, e hoje as preces foram atendidas.',
      'Tempus, deus da batalha, é conhecido por preferir batalhas gloriosas e decisivas a longas guerras de desgaste. Quando os líderes das duas facções de repente se veem em lados opostos de um campo de batalha, entendem o que ele quer: Tempus exige que as duas facções disputem um jogo de guerra parecido com os jogos de treino praticados nos templos dele por toda parte. O deus também ordena que, neste jogo, o vencedor leve tudo.',
    ],
    components: ['2 fichas de mastro (5 x 5 cm)', '2 fichas de estandarte (2,5 cm de diâmetro, uma do norte e uma do sul)'],
    legion: ['120 pontos por lado, dos quais 30 vêm de um booster de reforço.', 'Tempus proíbe equipar Porta Dimensional (Dimension Door), Parar o Tempo (Time Stop) e Teletransporte da Esfinge (Teleportation of the Sphinx).'],
    setup: [
      'Centralize cada mastro na área inicial do seu lado, com a borda da frente a 15 cm (alcance 2) da borda inicial.',
      'Ponha cada estandarte sobre o círculo no meio do seu mastro.',
      'Os jogadores posicionam as criaturas pela preparação normal de 2 jogadores, sem sobrepor os mastros.',
    ],
    rules: [
      { title: 'Mastros', text: ['Não são obstáculos, mas qualquer criatura, no solo ou no ar, que termine o movimento sobre um mastro recua até só encostar nele.'] },
      { title: 'Ação: pegar o estandarte', text: ['Com o estandarte no mastro, uma criatura adversária (ou soldado da ponta) no solo ou em rasante, a alcance 1 do mastro, pode pôr o estandarte do adversário sobre a própria base. Ela passa a ser porta-estandarte.'] },
      { title: 'Porta-estandarte', text: [
        'Não pode fazer ataques de arma principal enquanto levar o estandarte; outros ataques são permitidos.',
        'Se qualquer parte da base estiver numa área inicial, o estandarte também conta como dentro dela.',
      ] },
      { title: 'Deixar cair', text: ['Se o porta-estandarte sofre dano num ataque, role 1 dado de ataque por ponto de dano. Com acerto ou crítico em qualquer dado, o estandarte cai e Tempus o teletransporta de volta ao seu mastro. Com dano letal, ele volta automaticamente.'] },
      { title: 'Levar para casa', text: ['No fim da rodada, se só um porta-estandarte estiver de volta na própria área inicial, a aventura acaba e o lado dele vence. Se os dois estiverem nas próprias áreas iniciais, os dois estandartes voltam aos mastros e o jogo segue.'] },
    ],
    end: ['No fim da rodada em que um, e só um, porta-estandarte está de volta à própria área inicial.', 'No fim da rodada em que todas as criaturas de um jogador foram derrotadas.', 'Quando o tempo acaba.'],
    victory: ['Vence quem levou o estandarte do adversário para a própria área inicial.', STD_VICTORY, 'Com tempo esgotado, vence quem tem mais Pontos de Cenário.'],
    scenario: '120 menos o que sobrou da legião do adversário, mais 30 se o seu porta-estandarte estiver com o estandarte do adversário no fim da aventura.',
    campaign: ['Vencedor: 2 Pontos de Campanha, mais 1 se venceu levando o estandarte para a própria área inicial. Perdedor: 1 pela participação.'],
  },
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
      'O Culto do Dragão finalmente concluiu o ritual que traz a deusa dragão Tiamat do seu covil nos Nove Infernos. Os cultistas abriram um portal para os Nove Infernos, e ela está saindo por ele agora. Se não for detida, o mundo será dela para moldar à sua imagem.',
      'Sua legião acaba de chegar ao templo de Tiamat por um par de portas enormes e encontra outra legião que entrou pelo lado oposto do templo. Ao longo das paredes há corpos: centenas, talvez mil prisioneiros sacrificados pelo culto para dar força ao ritual.',
      'Tiamat sai do poço rugindo de fúria, e a batalha começa.',
    ],
    components: ['1 trilha de dano (19 x 6 cm)', '2 marcadores de dano dos jogadores (norte, azul; sul, vermelho)', '1 marcador de dano acumulado', '1 ficha de criatura de Tiamat (15 x 15 cm)', 'Nota aos organizadores: a trilha de dano e os marcadores ficam com a loja, porque outras aventuras de OP vão precisar deles (o OP7 e o OP8 usam).'],
    legion: ['120 pontos por lado, dos quais 30 ficam reservados para um booster de reforço.', 'Sem armas de cerco: a entrada do templo tem uma escadaria longa, difícil demais para elas subirem.', 'Feitiço Parar o Tempo (Time Stop) não pode ser ativado nesta aventura.'],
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
        'Saiu do poço e fica no solo a partida toda. Os jogadores podem atacá-la. Pelos valores da ficha: arma principal 6, Agilidade 0, Vida 30, Armadura 3.',
        'É imune a efeitos críticos. Acertos críticos ainda atravessam a armadura, e cada ponto de dano crítico vale 2 de dano normal contra ela.',
        'Como mostra a ficha dela, tem cinco tipos de energia (fogo, frio, veneno, ácido e raio) e ganha 1 resultado de esquiva grátis contra ataques de melhoria desses tipos.',
        'Apesar da Agilidade 0, recebe o bônus de defesa a alcance 4 e rola 1 dado de defesa.',
        'Para o texto das cartas, conta como dragão e como criatura, e pode receber fichas de efeito. Uma ficha que a impediria de atacar é removida na hora, sem nenhum dos seus efeitos (paralisia, por exemplo).',
      ] },
      { title: 'Trilha de dano', text: ['Sempre que uma criatura causa dano a Tiamat, o dono avança o próprio marcador na trilha e avança também o marcador acumulado. Os marcadores param na marca 30. Tiamat tem só 30 de Vida, mas não há problema se a soma dos dois jogadores passar de 30 na última rodada.'] },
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
    victory: ['Se Tiamat caiu, vence quem causou mais dano a ela. Com empate no dano, veja abaixo.', STD_VICTORY, 'Com tempo esgotado, ou com Tiamat derrubada e dano empatado, vence quem tem mais Pontos de Cenário.'],
    scenario: '120 menos o que sobrou da legião do adversário, mais 4 vezes o dano que você causou a Tiamat.',
    campaign: ['Vencedor: 4 Pontos de Campanha. Perdedor: 1 pela participação.'],
  },
  {
    slug: 'o-orbe-de-devastacao',
    code: 'OP7',
    source: 'https://wizkids.com/dnd-aw-ee-mop/D&DAW%20Dev%20Orb%20Adventure_OP7%20Scenario.pdf',
    title: 'O Orbe de Devastação',
    original: 'The Devastation Orb',
    series: 'mal-elemental-op',
    month: 'Kit 1',
    available: true,
    points: '120 por lado',
    theme: 'Um orbe preso a um pedestal vai explodir a qualquer momento, e duas legiões o disputam.',
    story: [
      'Graças a boa informação e bom momento, sua legião interceptou e venceu as forças niilistas do Culto da Chama Eterna, quando os cultistas deixavam a proteção da fortaleza para soltar um orbe de devastação sobre Neverwinter.',
      'Pouco antes da derrota, os cultistas encantaram o orbe e o prenderam a um pedestal no meio do campo de batalha. Enquanto você procura um jeito de desfazer essa magia, chega outra legião querendo o orbe. Não dá para saber se ela acha que vai se livrar dele melhor que você ou se, em segredo, quer usá-lo como arma contra os inimigos.',
      'O orbe vai liberar sua fúria num momento aleatório, não muito distante. Com os dois lados nervosos por isso, os ânimos se exaltam, ameaças são gritadas e as legiões mandam as tropas se preparar para a batalha. Só um lado vai conseguir levar o objeto, ou talvez nenhum.',
    ],
    components: ['1 ficha de orbe (5 cm de diâmetro)', 'Trilha de dano e marcador acumulado do OP6 (ou qualquer trilha numerada, até desenhada à mão)'],
    legion: [
      '120 pontos por lado.',
      'Toda tropa é veterana: cada melhoria equipada numa tropa de 2 ou mais soldados custa 1 ponto a menos.',
      'Por causa da interferência dos encantamentos do culto, ninguém pode equipar Parar o Tempo (Time Stop) nem Comandante Psiônico (Psionic Commander). Também não podem ser equipadas as melhorias de prêmio de participação do OP7.',
    ],
    setup: [
      'Ponha o orbe no centro exato da mesa, com a ilustração para cima.',
      'A trilha de dano fica ao lado, com o marcador acumulado na casa 1.',
      'Os jogadores posicionam as criaturas pela preparação normal de 2 jogadores.',
    ],
    rules: [
      { title: 'Tropas', text: ['Tropas com 2 ou mais soldados rolam +1 dado de defesa. Nenhuma tropa perde mais de 1 soldado num único teste de moral, seja qual for o número de resultados rolados nesse teste.'] },
      { title: 'O orbe', text: ['É um obstáculo de solo. O dano normal por atravessá-lo não penetra armadura. Depois que uma criatura passa sobre ele e sofre as penalidades, avance o marcador 1 casa.'] },
      { title: 'Área instável', text: ['Os encantamentos do culto deixam a área em volta do orbe muito instável. Criatura (ou soldado da ponta) a alcance 1 do orbe rola +1 dado de ataque em cada ataque. Sempre que uma criatura (ou soldado) sofre dano a alcance 1 do orbe, avance o marcador 1 casa.'] },
      { title: 'Explosão, no começo de cada Fase Final', text: [
        'A trilha de dano e o marcador servem para saber quantos dados de ataque rolar na Fase Final para ver se o orbe explode. No começo de cada Fase Final, siga estes passos em ordem:',
        '1. Role tantos dados de ataque quanto o número indicado na trilha.',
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
    source: 'https://wizkids.com/dnd-aw-ee-mop/D&DAW_Adventure_OP%20Scenario8.pdf',
    title: 'O Altar do Olho Elemental Ancião',
    original: 'The Altar of the Elder Elemental Eye',
    series: 'mal-elemental-op',
    month: 'Kit 2',
    available: true,
    points: '120 por lado',
    theme: 'Dois profetas defendem o altar, e o próprio altar convence as legiões a lutar entre si.',
    story: [
      'Com estratégia brilhante, tática astuta e trabalho em equipe, sua legião chegou ao fundo de um complexo de cavernas bem defendido, maior e mais mortal do que se imaginava. Quatro cultos elementais malignos trabalham juntos para devastar o mundo, e ali fica o centro do seu poder.',
      'Com poucas perdas, vocês derrotaram um dos quatro profetas que lideram os cultos e chegaram ao que deve ser o eixo central de toda a rede de masmorras. Ali está o altar do Olho Elemental Ancião, gravado com os símbolos dos quatro elementos, e ao lado dele mais dois profetas. Enquanto se preparam para outro confronto, vocês se perguntam onde estaria o último deles, o quarto.',
      'A resposta vem logo: outra força chega por uma passagem parecida com a sua, comemorando a derrota do quarto profeta. A primeira vontade é unir forças para não enfrentar sozinhos os dois profetas restantes.',
      'Mas o próprio altar parece falar com você: aqueles soldados são rivais, não aliados, e se você não agir rápido a outra legião pode destruir a sua e roubar toda a glória das suas vitórias. Sem saber por quê, você se sente estranhamente levado a ouvir essa voz. Faz muito sentido.',
    ],
    components: ['1 ficha de altar (7,5 x 10 cm)', '2 fichas de profeta de dupla face (2,5 cm): fogo e água numa, terra e ar na outra', '6 fichas de objetivo numeradas de 1 a 6', 'Trilha de dano e os 3 marcadores do OP6 (ou qualquer trilha numerada)'],
    legion: ['120 pontos por lado.', 'Por causa da interferência arcana do altar, ninguém pode incluir o feitiço arcano Parar o Tempo (Time Stop) na legião.', 'Sem armas de cerco: a aventura acontece no fundo do subsolo, e o acesso é só por trilhas irregulares.'],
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
    source: 'https://wizkids.com/rules/dndaw/RoD%20OP9%20Campaign%20Scenario.pdf',
    title: 'A Sela do Cavaleiro',
    original: 'Saddle of the Cavalier',
    series: 'sela-do-cavaleiro',
    available: true,
    points: '120 por lado',
    theme: 'O torneio de Tempus premia o maior guerreiro montado de Faerûn.',
    story: [
      'Os sacerdotes de Tempus, deus da guerra, organizam um torneio para decidir quem é o maior guerreiro montado de Faerûn. Muitos vieram provar seu valor: mestres do combate montado e também quem quer mostrar que cavaleiros e montarias não são necessários para vencer no campo de batalha.',
      'O sumo sacerdote dá as boas-vindas em nome do Senhor das Batalhas, faz uma pausa e sorri para as forças reunidas. Ele anuncia o prêmio, a sela do cavaleiro, que espera pela força vencedora: um símbolo de triunfo que vai provar a todos que ela é a campeã das batalhas em toda Faerûn.',
      'Por fim, manda todos se prepararem: o grande torneio começa no momento em que o sol chegar ao ponto mais alto do meio-dia.',
    ],
    components: ['Nenhum'],
    legion: ['120 pontos por lado.', 'Melhorias de montaria, de cavaleiro e de cavaleiro de dragão custam 2 pontos a menos.'],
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
  {
    slug: 'a-furia-de-yeenoghu',
    code: 'OP10',
    source: 'https://wizkids.com/attackwing/wp-content/uploads/sites/4/2015/08/DDAWAdventureOP10ScenarioLegionBuild.pdf',
    title: 'A Fúria de Yeenoghu',
    original: 'The Wrath of Yeenoghu',
    series: 'furia-dos-demonios',
    month: 'Kit 1',
    available: true,
    points: '150 por lado',
    theme: 'Um acampamento de gnolls parecia pequeno, mas o resto da horda estava escondido à espera.',
    story: [
      'Os lordes demônios estão devastando o Subterrâneo, e o caos tomou conta. A maioria dos habitantes do reino subterrâneo está bem descontente com isso. A exceção notável são os gnolls, que traçam sua linhagem até Yeenoghu, o lorde demônio com cara de hiena. Hordas de gnolls montam acampamentos de guerra na superfície e se preparam para matança e destruição sem limite, para agradar o seu senhor demoníaco.',
      'Sua legião recebeu a missão de derrotar um desses acampamentos. Ao se aproximar no anoitecer, você vê só uma pequena força de gnolls em volta de uma fogueira, cercada por uma paliçada simples. Vê também uma legião rival, que também caça os gnolls, chegando pela direção oposta.',
      'Quando as duas legiões avançam contra os gnolls por lados opostos, fica claro que os gnolls, sanguinários e enlouquecidos pela batalha como são, entendem um pouco de estratégia e tática. A maioria estava escondida, deitada à espera, pronta para emboscar as duas legiões invasoras. Antes que alguém entenda direito o que está acontecendo, o caos explode por todos os lados.',
      'Você e a legião rival estão completamente cercados por gnolls sedentos de sangue. A fúria de Yeenoghu encontrou um novo campo de batalha.',
    ],
    legion: ['150 pontos por lado.'],
    components: ['7 fichas de objetivo, as posições de emboscada dos gnolls (aqui chamadas fichas de emboscada)', '30 moedas usadas como fichas de dano: 15 de um tipo para um jogador e 15 de outro tipo para o outro (no original, 15 pennies e 15 dimes)'],
    setup: [
      'Ponha uma ficha de emboscada no centro exato da mesa.',
      'Ponha as outras nas bordas: uma no meio da borda norte, uma no meio da borda sul, duas na borda leste e duas na borda oeste, logo fora das áreas iniciais.',
      'Cada jogador pega 15 fichas de dano de um tipo e as deixa do seu lado da mesa.',
      'Os jogadores posicionam as criaturas pela preparação normal de 2 jogadores.',
    ],
    rules: [
      { title: 'Escuridão', text: ['A aventura acontece logo depois do anoitecer e conta como "na escuridão".'] },
      { title: 'Emboscada', text: [
        'Cada fase de Combate começa com os ataques das fichas de emboscada. A exceção é uma tropa usando Primeiro Golpe (First Strike), que ataca antes delas.',
        'Cada ficha faz um ataque à distância de arma principal contra cada criatura que esteja encostada nela ou a alcance 1 a 3. As criaturas rolam defesa normalmente.',
      ] },
      { title: 'Os gnolls', text: [
        'Para sobreposição e texto de cartas, cada ficha de emboscada é uma criatura grande de solo (não um obstáculo).',
        'Ficha central: arma principal 5, Agilidade 1, Vida 6, Armadura 2.',
        'Fichas das bordas: arma principal 4, Agilidade 1, Vida 4, Armadura 1.',
      ] },
      { title: 'Atacar os gnolls', text: [
        'Só é possível ferir uma ficha de emboscada a alcance 1 a 3 dela. Ataques de alcance 4 ou mais não a afetam, embora ataques de área ainda afetem outras criaturas. Até um ataque de explosão falha se o atacante estiver a alcance 4 ou mais da borda da ficha.',
        'A ficha não recebe cartas de dano: quem a fere empilha fichas de dano do seu tipo sobre ela. Os dois jogadores usam a mesma pilha.',
        'É imune a efeitos críticos e não recebe fichas de efeito. Críticos atravessam a armadura, e cada ponto de dano crítico vale 2.',
      ] },
      { title: 'Conquistar a ficha', text: ['Quando a ficha recebe dano letal (contando o excesso do último ataque), ela sai de jogo na hora, sem esperar a Fase Final. Quem empilhou mais fichas de dano nela a conquista e a põe do seu lado da mesa. Empate: fica com quem pôs a primeira ficha (a de baixo da pilha).'] },
    ],
    end: ['Quando a última ficha de emboscada sai da mesa (o fim é imediato).', 'No fim da rodada em que todas as criaturas de um jogador foram derrotadas.', 'Quando o tempo acaba.'],
    victory: ['Se a última ficha de emboscada saiu, vence quem conquistou mais fichas.', STD_VICTORY, 'Com tempo esgotado, vence quem tem mais Pontos de Cenário.'],
    scenario: '150 menos o que sobrou da legião do adversário, mais 25 por ficha de emboscada conquistada.',
    campaign: ['Vencedor: 2 Pontos de Campanha, mais 1 se a aventura acabou com todas as fichas de emboscada derrotadas. Perdedor: 1 pela participação.'],
  },
  {
    slug: 'penetras-no-casamento',
    code: 'OP11',
    source: 'https://wizkids.com/attackwing/wp-content/uploads/sites/4/2015/10/DDAW-Adventure_OP11-Scenario-Legion-Build.pdf',
    title: 'Penetras no Casamento',
    original: 'Wedding Crashers',
    series: 'furia-dos-demonios',
    month: 'Kit 2',
    available: true,
    points: '120 por lado',
    theme: 'Fungos de Zuggtmoy e limos de Juiblex disputam cada palmo da caverna.',
    story: [
      'Agora que os lordes demônios invadiram o Subterrâneo, as velhas rivalidades entre eles estão esquentando. Zuggtmoy, a rainha demoníaca dos fungos, quer aumentar o próprio poder com a dominação ritual de Araumycos, um fungo colossal que pode muito bem ser o ser vivo mais antigo do mundo. Ela chama esse ritual de casamento.',
      'Juiblex, inimigo antigo de Zuggtmoy e senhor de todo tipo de limo e gosma, quer impedir ou interromper o ritual e caça Zuggtmoy pelo vasto reino subterrâneo. Por onde os dois passaram, fungos que soltam esporos e limos cáusticos disputam cada palmo de chão, parede e teto das cavernas.',
      'Por sorte, esses seres, mortais quando encontrados sozinhos, já se enfraqueceram tanto um ao outro que talvez seja possível derrotá-los, junto com seus lacaios, espalhando uma mistura capaz de ferir os dois. Sua legião recebeu essa mistura e a tarefa de limpar as hordas de fungos e limos. Uma legião rival chegou com a mesma tarefa. Resta saber se as duas vão trabalhar juntas ou competir entre si, como as criaturas que vieram destruir.',
    ],
    components: ['9 fichas de objetivo', '9 fichas de duração (fungo)', '9 fichas de armadura (limo, usadas com o lado quebrado para cima)', '9 moedas de um tipo e 9 de outro (as do jogador norte e as do jogador sul)'],
    legion: ['120 pontos por lado.', 'Feitiço Parar o Tempo (Time Stop) não pode ser ativado nesta aventura.'],
    setup: [
      'Ponha uma ficha de objetivo no centro exato da mesa e as outras 8 em volta, cada uma a 20 cm (8 polegadas) das bordas, formando uma grade de 3 x 3.',
      'Aponte para cada ficha, uma de cada vez, e role 1 dado de ataque vermelho. Com acerto ou crítico, ponha uma ficha de duração (fungo) sobre ela; com qualquer outro resultado, uma ficha de armadura com o lado quebrado para cima (limo).',
      'Se um tipo chegar a 5 fichas, pare de rolar: as fichas restantes recebem o tipo que ficou em minoria. Por exemplo: ao pôr a quinta ficha de duração (fungo), todas as fichas que faltam recebem armadura quebrada (limo).',
      'Os jogadores posicionam as criaturas pela preparação normal de 2 jogadores. As moedas marcam as áreas que cada lado limpou.',
    ],
    rules: [
      { title: 'Caverna', text: ['As bordas são paredes. Quem terminaria fora recua até ficar inteiro dentro, sem ser derrotado; voadoras pousam na hora. Incorpóreas também não atravessam.', 'O interior conta como "na escuridão".'] },
      { title: 'Teto baixo', text: ['Toda voadora começa com ficha de Rasante. No passo de mudar de altitude, cada voadora escolhe continuar em rasante ou pousar. Quem decola recebe a ficha de Rasante na hora.'] },
      { title: 'Fungo e limo', text: [
        'No Combate, uma criatura encostada ou a alcance 1 de uma ficha de objetivo ainda não limpa sofre o efeito dela.',
        'Fungo (ficha de duração): a criatura não rola mais de 3 dados de ataque em nenhum ataque.',
        'Limo (armadura quebrada): a criatura rola 2 dados de defesa a menos.',
        'Perto de duas fichas de tipos diferentes, sofre as duas penalidades. Perto de duas do mesmo tipo, sofre a penalidade só uma vez.',
      ] },
      { title: 'Fase Final', text: [
        '1. Limpar: em ordem crescente de Nível, cada criatura (ou soldado da ponta) decide se limpa uma ficha próxima. Só pode limpar quem for a única criatura encostada ou a alcance 1 daquela ficha, e cada criatura limpa no máximo uma. Criaturas com dano letal não limpam e não atrapalham. Para limpar, tire a ficha de fungo ou limo e ponha uma moeda sua. Cada legião limpa no máximo 2 fichas por Fase Final; uma criatura pode abrir mão para outra aliada. Se as 9 fichas ficarem limpas, a aventura acaba na hora, e criaturas com dano letal não saem da mesa.',
        '2. Armadura corroída: criatura de Agilidade 0 ainda a alcance 1 de um limo vira uma ficha de armadura para o lado quebrado. Sem armadura de pé, sofre 1 de dano normal.',
        '3. A infecção se espalha: uma ficha limpa vizinha na horizontal ou vertical (não na diagonal) de uma ficha com fungo ou limo pode ser reinfectada. Se houver pelo menos uma criatura encostada ou a alcance 1 dela, a infecção não se espalha. Essa defesa não depende da vontade da criatura e acontece mesmo que ela seja da facção que não limpou a ficha. Sem ninguém por perto, role 1 dado de defesa verde: em branco, a ficha continua limpa; com outro resultado, recebe o tipo da vizinha infectada e a moeda sai. Com vizinhas dos dois tipos, role 1 dado de ataque vermelho: acerto ou crítico espalha fungo; o resto, limo. Uma ficha reinfectada nesta etapa não infecta outras na mesma Fase Final.',
        '4. Siga com o resto da Fase Final.',
      ] },
    ],
    end: ['Quando as fichas que restavam são limpas na primeira etapa da Fase Final (o fim é imediato).', 'No fim da rodada em que todas as criaturas de um jogador foram derrotadas.', 'Quando o tempo acaba.'],
    victory: ['Se todas as fichas foram limpas, vence quem tem mais moedas sobre elas.', STD_VICTORY, 'Com tempo esgotado, vence quem tem mais Pontos de Cenário.'],
    scenario: '120 menos o que sobrou da legião do adversário, mais 20 por moeda sua sobre as fichas de objetivo.',
    campaign: ['Vencedor: 2 Pontos de Campanha, mais 1 se a aventura acabou com todas as fichas limpas. Perdedor: 1 pela participação.'],
  },
  {
    slug: 'as-duas-faces-da-loucura',
    code: 'OP12',
    source: 'https://wizkids.com/attackwing/wp-content/uploads/sites/4/2015/10/DDAW-Adventure_OP12-Scenario-Legion-Build.pdf',
    title: 'As Duas Faces da Loucura',
    original: 'The Two Faces of Madness',
    series: 'furia-dos-demonios',
    month: 'Kit 3',
    available: true,
    points: '160 por lado, exatamente 4 criaturas',
    theme: 'Demogorgon olha para cada par de criaturas e as faz odiar uma à outra.',
    story: [
      'Demogorgon é provavelmente o mais temível dos lordes demônios soltos há pouco no Subterrâneo, e sua legião aceitou a tarefa assustadora de enfrentá-lo e bani-lo. Você e outra legião chegam ao último paradeiro conhecido do lorde demônio e o encontram perto das margens do Lago Escuro, para a evidente diversão das suas duas cabeças, que dividem uma risada de gelar o sangue.',
      'Uma cabeça olha para um membro da sua legião, a outra olha para um membro da outra legião, e de repente o ódio das duas criaturas pelo demônio passa a ser ódio uma pela outra. Outro par é escolhido, e depois outro, até que nenhuma criatura se importa mais com o fato de o demônio gigante estar indo embora: cada uma só quer acabar com o seu par na outra legião.',
      'Enquanto a risada de Demogorgon ecoa pela caverna, você grita de raiva impotente e ouve o grito repetido pelas vozes de todos ali. Você vai deter aquele demônio. Vai mesmo. Mas antes, a abominação à sua frente precisa morrer.',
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
      { title: 'Loucura', text: ['Depois de se mover, se a criatura estiver além do alcance 4 da nêmesis e sem a nêmesis no arco frontal, ela sofre 1 de dano normal e recebe 1 Exaustão, sem dados de defesa nem armadura. Basta cumprir uma das duas condições para escapar: não há problema em não estar de frente para a nêmesis se ela estiver a alcance 4, nem em estar além do alcance 4 se ela estiver no arco frontal.'] },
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
    source: 'https://wizkids.com/attackwing/wp-content/uploads/sites/4/2015/11/DDAW-Dungeon-Raid-Adventure_OP-Scenario.pdf',
    title: 'Invasão à Masmorra',
    original: 'Dungeon Raid',
    series: 'masmorra-e-plano-astral',
    available: true,
    points: '150 por lado, só bases pequenas',
    theme: 'Uma câmara esquecida esconde a entrada de um cofre, e o chão está cheio de armadilhas.',
    story: [
      'Seu grupo topou com uma masmorra esquecida há muito tempo, que dizem estar cheia de tesouro. Os túneis que levam à câmara central são bem estreitos, e o caminho até essa sala foi trabalhoso e difícil.',
      'As coisas nunca são tão fáceis quanto parecem. Bem quando vocês chegam à câmara central e se admiram com um chão coberto de armas enferrujadas, panos rasgados, barris podres e móveis quebrados, outro grupo encontra o lugar por outro caminho.',
      'Escondida em algum ponto desta sala está a entrada de um cofre de tesouro. Quem vai encontrá-la, e quem vai acabar no meio do lixo espalhado pelo chão da masmorra?',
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
    source: 'https://wizkids.com/attackwing/wp-content/uploads/sites/4/2016/01/DDAW-Astral-Journey-Adventure_OP-Scenario.pdf',
    title: 'Jornada Astral',
    original: 'Astral Journey',
    series: 'masmorra-e-plano-astral',
    available: true,
    points: '150 por lado',
    theme: 'Seguidores de Tiamat e de Bahamut cruzam o Plano Astral, ponto a ponto, atrás de uma tábua antiga.',
    story: [
      'Uma tábua antiga, que dizem revelar onde estão três tomos poderosos, foi escondida há muito tempo no Plano Astral por uma divindade poderosa. Tiamat e Bahamut descobriram há pouco a existência dessa tábua e mandaram muitos seguidores ao Plano Astral para achar onde ela está.',
      'Os lacaios dos dois deuses dragões precisam atravessar com cuidado esse reino vasto e aberto. Para avançar por esse plano difícil, têm de passar por pontos específicos, e na ordem certa, até chegar ao objetivo. Mas precisam tomar cuidado: neste plano as leis da física funcionam de outro jeito que no Plano Material.',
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

/* ---------- mapas ----------
   Desenhados a partir dos diagramas dos PDFs, no mesmo estilo dos mapas das aventuras do livro.
   Mesa de 90 x 90 cm, norte no topo; áreas iniciais de 15 cm (alcance 2). Peças com x ou y fora
   de 0 a 90 ficam ao lado da mesa, onde o PDF manda deixar pilhas de fichas e a trilha de dano. */

export const OP_SIDES = [
  { id: 'norte', color: '#2f5fb0' },
  { id: 'sul', color: '#c0282d' },
];
const BLUE = '#2f5fb0', RED = '#c0282d', STONE = '#8a8178', PAPER = '#efe7da', TOKEN = '#b9a57b';
type T = NonNullable<MapSpec['terrain']>[number];
const north = (label = 'Jogador norte') => ({ x: 0, y: 0, w: 90, h: 15, side: 'norte', label });
const south = (label = 'Jogador sul') => ({ x: 0, y: 75, w: 90, h: 15, side: 'sul', label });
const disc = (cx: number, cy: number, d: number, o: Partial<T> = {}): T => ({ kind: 'disc', x: cx - d / 2, y: cy - d / 2, w: d, h: d, label: '', ...o });
const block = (x: number, y: number, w: number, h: number, o: Partial<T> = {}): T => ({ kind: 'block', x, y, w, h, label: '', ...o });
const walls = (label: string) => [{ edge: 'all' as const, label, color: '#55505a' }];
const track = (x: number, y: number, legend: string): T => ({ kind: 'track', x, y, w: 6, h: 19, label: '', fill: '#f6f1e8', stroke: '#6c645b', cells: 10, legend });

const OP_MAPS: Record<string, MapSpec> = {
  OP1: {
    areas: [north('Jogador 1 (norte)'), south('Jogador 2 (sul)')],
    tokens: [],
    terrain: [
      ...([[60, 17.5, '#1d1815'], [15, 30, BLUE], [45, 45, RED], [75, 60, '#3f8a4a'], [30, 72.5, '#e8e8ea']] as const).map(([x, y, c]) =>
        disc(x, y, 5, { fill: c, stroke: '#1d1815', legend: 'Pedras do Templo (5 cm), uma de cada cor de Tiamat', legendSwatch: 'linear-gradient(90deg,#1d1815 20%,#2f5fb0 20% 40%,#3f8a4a 40% 60%,#c0282d 60% 80%,#e8e8ea 80%)' })),
      ...(['#1d1815', BLUE, RED, '#3f8a4a', '#e8e8ea'] as const).map((c, k) =>
        disc(95.5, 52 + k * 3.4, 2.4, { fill: c, stroke: '#1d1815', legend: 'Fichas de Visão ao lado da mesa (5 pilhas de 2)', legendSwatch: 'linear-gradient(90deg,#1d1815 20%,#2f5fb0 20% 40%,#3f8a4a 40% 60%,#c0282d 60% 80%,#e8e8ea 80%)' })),
    ],
    note: 'Medidas do diagrama: cada Pedra fica a 15 ou 30 cm das bordas, e a do meio no centro da mesa. O PDF é em preto e branco: a Pedra negra (perto do norte) e a branca (perto do sul) seguem o diagrama; as cores das outras três são uma sugestão.',
  },
  OP2: {
    areas: [north('Jogador 1 (norte)'), south('Jogador 2 (sul)')],
    tokens: [],
    walls: walls('Paredes do cofre: ninguém sai da mesa'),
    terrain: [
      block(40, 40, 10, 10, { fill: STONE, legend: 'Estrado elevado (10 x 10 cm), no centro' }),
      disc(45, 45, 2.8, { fill: '#e0b84a', stroke: '#7a5a12', legend: 'Bússola (ficha de tesouro), sobre o estrado' }),
      block(0, 37.5, 2.5, 15, { fill: '#3b3631', stroke: '#1d1815', legend: 'Portões levadiços (2,5 x 15 cm), com o lado fechado para cima' }),
      block(87.5, 37.5, 2.5, 15, { fill: '#3b3631', stroke: '#1d1815' }),
      { kind: 'hex', x: -6.7, y: 50.3, w: 3.4, h: 3.4, label: '', fill: '#55505a', stroke: '#1d1815', legend: 'Fichas de dano dos portões, ao lado da mesa (2 pilhas de 4)' },
      { kind: 'hex', x: 93.3, y: 50.3, w: 3.4, h: 3.4, label: '', fill: '#55505a', stroke: '#1d1815' },
      block(54.5, -6.6, 3, 3, { fill: BLUE, legend: 'Fichas de agarrar ao lado da mesa (3 do norte e 3 do sul)', legendSwatch: `linear-gradient(90deg,${BLUE} 50%,${RED} 50%)` }),
      block(54.5, 93.6, 3, 3, { fill: RED }),
    ],
  },
  OP3: {
    areas: [north('Norte (no exemplo, o envenenador)'), south('Sul (no exemplo, protege a vila)')],
    tokens: [],
    terrain: [
      disc(45, 45, 10, { fill: '#3a7cb0', stroke: '#4a4540', legend: 'Poço (10 cm), no centro' }),
      disc(45, 45, 6, { fill: '#1f4f78', stroke: '#1f4f78' }),
      block(0, 40, 10, 10, { fill: '#d7e8d0', stroke: '#3f8a4a', legend: 'Área de suprimento de antídoto (10 x 10 cm)' }),
      block(80, 40, 10, 10, { fill: '#e3d6ec', stroke: '#6b3fa0', legend: 'Área de suprimento de veneno (10 x 10 cm)' }),
      disc(5, 45, 3.4, { fill: '#3f8a4a', stroke: '#24502a', text: '6', textColor: '#fff', legend: 'Pilhas de 6 fichas de dupla face, veneno e antídoto', legendSwatch: 'linear-gradient(90deg,#3f8a4a 50%,#6b3fa0 50%)' }),
      disc(85, 45, 3.4, { fill: '#6b3fa0', stroke: '#3d2160', text: '6', textColor: '#fff' }),
    ],
    note: 'Só temos a página 1 do cenário. O diagrama mostra um exemplo, com o norte envenenando a vila; quem fica com cada lado sai da escolha secreta dos dados. As áreas de suprimento são de dupla face: o lado para cima segue essa escolha.',
  },
  OP4: {
    areas: [
      { x: 60, y: 0, w: 30, h: 45, side: 'norte', label: 'Jogador norte (30 x 45 cm)' },
      { x: 60, y: 45, w: 30, h: 45, side: 'sul', label: 'Jogador sul (30 x 45 cm)' },
    ],
    tokens: [],
    terrain: [
      block(60, 15, 15, 10, { fill: PAPER, stroke: '#1d1815', text: 'N', facing: 'W', legend: 'Carroças blindadas (10 x 15 cm), de frente para o oeste' }),
      block(60, 65, 15, 10, { fill: PAPER, stroke: '#1d1815', text: 'S', facing: 'W' }),
      block(30, 7.5, 2.5, 25, { fill: STONE, stroke: '#4a4540', legend: 'Muros (2,5 x 25 cm), a 30 cm da borda oeste' }),
      block(30, 57.5, 2.5, 25, { fill: STONE, stroke: '#4a4540' }),
      { kind: 'hex', x: -6.7, y: 53, w: 3.4, h: 3.4, label: '', fill: '#3b3631', stroke: '#1d1815', legend: 'Fichas de dano estrutural ao lado da mesa (16)' },
    ],
    note: 'Cada carroça tem a traseira a 15 cm da borda leste e a lateral a 15 cm da borda do seu lado. Cada muro fica a 7,5 cm da borda norte ou sul. Todas as criaturas começam viradas para o oeste.',
  },
  OP5: {
    areas: [north(), south()],
    tokens: [],
    terrain: [
      block(42.5, 10, 5, 5, { fill: PAPER, stroke: '#1d1815', legend: 'Mastros (5 x 5 cm), com a frente a 15 cm da borda' }),
      block(42.5, 75, 5, 5, { fill: PAPER, stroke: '#1d1815' }),
      disc(45, 12.5, 2.5, { fill: BLUE, stroke: '#1d1815', legend: 'Estandarte do norte (2,5 cm), sobre o mastro' }),
      disc(45, 77.5, 2.5, { fill: RED, stroke: '#1d1815', legend: 'Estandarte do sul (2,5 cm), sobre o mastro' }),
    ],
  },
  OP6: {
    areas: [north(), south()],
    tokens: [],
    walls: walls('Paredes do templo: ninguém sai da mesa'),
    terrain: [
      block(37.5, 37.5, 15, 15, { fill: '#5a1f2a', stroke: '#1d1815', text: 'Tiamat', textColor: '#fff', facing: 'E', legend: 'Ficha de Tiamat (15 x 15 cm), virada para o leste' }),
      track(98, 30, 'Trilha de dano, ao lado da mesa (até 30)'),
      block(97.6, 25, 2.4, 2.4, { fill: BLUE, legend: 'Marcador de dano do norte' }),
      block(100.4, 25, 2.4, 2.4, { fill: RED, legend: 'Marcador de dano do sul' }),
      block(99, 21.6, 2.4, 2.4, { fill: '#8c8580', legend: 'Marcador de dano acumulado' }),
    ],
  },
  OP7: {
    areas: [north(), south()],
    tokens: [],
    terrain: [
      disc(45, 45, 5, { fill: '#e2461d', stroke: '#5a0f0f', legend: 'Orbe de devastação (5 cm): obstáculo de solo' }),
      track(98, 30, 'Trilha de dano, ao lado da mesa'),
      block(99.8, 46.2, 2.4, 2.4, { fill: '#8c8580', legend: 'Marcador acumulado, na casa 1' }),
    ],
  },
  OP8: {
    areas: [north(), south()],
    tokens: [],
    walls: walls('Paredes da masmorra: ninguém sai da mesa'),
    terrain: [
      block(82.5, 40, 7.5, 10, { fill: '#3b3631', stroke: '#1d1815', legend: 'Altar (7,5 x 10 cm), no meio da borda leste' }),
      disc(86.25, 42.6, 2.5, { fill: '#d9cfc0', stroke: '#1d1815', legend: 'Profetas (2,5 cm), sobre o altar' }),
      disc(86.25, 47.4, 2.5, { fill: '#d9cfc0', stroke: '#1d1815' }),
      track(98, 18, 'Trilha de dano, ao lado da mesa (até 20)'),
      block(97.6, 13, 2.4, 2.4, { fill: BLUE, legend: 'Marcador de dano do norte' }),
      block(100.4, 13, 2.4, 2.4, { fill: RED, legend: 'Marcador de dano do sul' }),
      block(99, 9.6, 2.4, 2.4, { fill: '#8c8580', legend: 'Marcador de dano acumulado' }),
      disc(101, 70, 5, { fill: TOKEN, text: '?', legend: 'Pilha de 6 fichas de objetivo, embaralhadas e viradas para baixo' }),
    ],
  },
  OP9: {
    areas: [north(), south()],
    tokens: [],
    note: 'Sem componentes especiais: preparação normal de 2 jogadores.',
  },
  OP10: {
    areas: [north(), south()],
    tokens: [],
    terrain: [
      ...([[45, 45], [45, 3], [45, 87], [3, 18], [3, 72], [87, 18], [87, 72]] as const).map(([x, y]) =>
        disc(x, y, 5, { fill: '#9a7b4f', stroke: '#4a3520', legend: 'Fichas de emboscada dos gnolls (7)' })),
      { kind: 'diamond', x: 94, y: 34, w: 3.4, h: 3.4, label: '', fill: BLUE, stroke: '#1d1815', legend: 'Moedas de dano do jogador norte (15)' },
      { kind: 'diamond', x: 94, y: 55, w: 3.4, h: 3.4, label: '', fill: RED, stroke: '#1d1815', legend: 'Moedas de dano do jogador sul (15)' },
    ],
    note: 'Uma emboscada no centro, uma no meio da borda norte e outra no meio da borda sul; nas bordas leste e oeste, duas de cada lado, logo fora das áreas iniciais.',
  },
  OP11: {
    areas: [north(), south()],
    tokens: [],
    walls: walls('Paredes da caverna: ninguém sai da mesa'),
    terrain: [
      ...[22, 45, 68].flatMap((y) => [22, 45, 68].map((x) =>
        disc(x, y, 4, { fill: TOKEN, legend: 'Fichas de objetivo (9): cada uma recebe fungo ou limo na preparação' }))),
      disc(95.5, 8, 2.4, { fill: BLUE, stroke: '#1d1815', legend: 'Moedas do jogador norte (9)' }),
      { kind: 'diamond', x: 93.8, y: 28.3, w: 3.4, h: 3.4, label: '', fill: '#6a8f3a', stroke: '#2f4a18', legend: 'Fichas de duração: fungo (9)' },
      { kind: 'hex', x: 93.8, y: 58.3, w: 3.4, h: 3.4, label: '', fill: '#4f9a8a', stroke: '#24504a', legend: 'Fichas de armadura quebrada: limo (9)' },
      disc(95.5, 82, 2.4, { fill: RED, stroke: '#1d1815', legend: 'Moedas do jogador sul (9)' }),
    ],
    note: 'A ficha do meio fica no centro exato; as outras 8 ficam a 20 cm (8 polegadas) das bordas.',
  },
  OP12: {
    areas: [north(), south()],
    tokens: [],
    walls: walls('Paredes da caverna: ninguém sai da mesa'),
    terrain: [
      disc(96, 4, 5, { fill: BLUE, stroke: '#1d1815', text: '1-4', textColor: '#fff', legend: 'Fichas de objetivo de 1 a 4, uma pilha por jogador (vão sobre criaturas da legião)', legendSwatch: `linear-gradient(90deg,${BLUE} 50%,${RED} 50%)` }),
      disc(96, 86, 5, { fill: RED, stroke: '#1d1815', text: '1-4', textColor: '#fff' }),
      disc(96, 30, 2.4, { fill: '#1d1815', stroke: '#1d1815', legend: '8 fichas de aventura, ao lado da mesa' }),
    ],
  },
  OP13: {
    areas: [north(), south()],
    tokens: [],
    walls: walls('Paredes da masmorra: ninguém sai da mesa'),
    terrain: [
      disc(45, 45, 4, { fill: TOKEN, text: '?', legend: 'Primeira armadilha, no centro exato' }),
      ...([[8.6, 28], [23.9, 33.8], [67.6, 27], [77.7, 39.8], [59, 51.8], [14.1, 55], [33.8, 60.4], [73.6, 62.7]] as const).map(([x, y]) =>
        disc(x, y, 4, { fill: TOKEN, text: '?', dashed: true, legend: 'Outras 8 armadilhas, viradas para baixo (uma posição possível)' })),
    ],
    note: 'Os jogadores espalham as armadilhas, viradas para baixo, fora do alcance 1 das áreas iniciais e das outras fichas.',
  },
  OP14: {
    areas: [north(), south()],
    tokens: [],
    terrain: [
      disc(45, 45, 4, { fill: TOKEN, text: '1', legend: 'Ficha 1, no centro exato' }),
      ...([[22.9, 33.9], [71.3, 32.5], [18, 63]] as const).map(([x, y]) =>
        disc(x, y, 4, { fill: TOKEN, dashed: true, legend: 'Outras fichas de objetivo (uma posição possível)' })),
      ...[30, 33.4, 36.8, 53.2, 56.6, 60].map((y) => disc(95.5, y, 2.4, { fill: '#c9a24a', stroke: '#6b5216', legend: 'Moedas, ao lado da mesa (30)' })),
    ],
    note: 'Os jogadores espalham as fichas 2 a 5 fora do alcance 2 das bordas e umas das outras; depois viram todas e retiram a ficha 5. Ficam 4 fichas na mesa.',
  },
};

// Em inglês, troca cada texto pela tradução (organizedPlay.en.json, chaveado pelo texto em português).
if (isEn) {
  const tr = (v: unknown, k = ''): unknown => {
    if (typeof v === 'string') return ['slug', 'code', 'series', 'page', 'pdf', 'source', 'original', 'kind', 'side', 'fill', 'stroke', 'textColor', 'legendSwatch', 'facing'].includes(k) ? v : (EN as Record<string, string>)[v] ?? v;
    if (Array.isArray(v)) return v.map((x) => tr(x, k));
    if (v && typeof v === 'object') { for (const [kk, x] of Object.entries(v)) (v as Record<string, unknown>)[kk] = tr(x, kk); return v; }
    return v;
  };
  tr(OP_SERIES); tr(OP_ADVENTURES); tr(OP_TOURNAMENT); tr(OP_MAPS);
}

// Todo cenário tem o PDF original em public/aventuras/op/pdf e o mapa desenhado acima.
for (const a of OP_ADVENTURES) {
  const n = a.code.slice(2);
  a.pdf = `/aventuras/op/pdf/OP${n}.pdf`;
  a.map = OP_MAPS[a.code];
  if (['OP10', 'OP11', 'OP12'].includes(a.code)) a.cover = '/aventuras/op/furia-dos-demonios.webp';
  if (['OP7', 'OP8'].includes(a.code)) a.cover = '/aventuras/op/mal-elemental.webp';
  if (a.code === 'OP13') a.cover = '/aventuras/op/invasao-a-masmorra.webp';
  if (a.code === 'OP14') a.cover = '/aventuras/op/jornada-astral.webp';
  if (a.code === 'OP9') a.cover = '/aventuras/op/sela-do-cavaleiro.webp';
  if (['OP1', 'OP2', 'OP3', 'OP4', 'OP5', 'OP6'].includes(a.code)) a.cover = '/aventuras/op/tirania-dos-dragoes.webp';
  // enquadramento no pôster: a criatura no centro da parte visível da arte
  if (a.code === 'OP9') a.coverPos = '93% 50%';
  if (['OP10', 'OP11', 'OP12'].includes(a.code)) a.coverPos = '70% 50%';
  if (a.code === 'OP14') a.coverPos = '81% 50%';
}

export const opBySlug = (s: string) => OP_ADVENTURES.find((a) => a.slug === s);
