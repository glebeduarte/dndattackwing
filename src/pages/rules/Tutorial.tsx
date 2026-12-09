// Tutorial passo a passo das regras: um passo por tela, texto grande à esquerda e cena animada à direita.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { PageHead } from '../../ui/PageHead';
import { Shell } from '../../ui/Shell';
import { Link } from '../../ui/router';
import { tt } from '../../i18n/t';
import { CardZones, CREATURE_ZONES, SceneActions, SceneAltitude, SceneBox, SceneCombat, SceneDamage, SceneEnd, SceneExhaust, SceneIntro, SceneLegion, SceneManeuver, ScenePhases, ScenePlanning, SceneOrder, SceneRange, SceneSetup, SceneSummary, SceneUpgrade } from './tutorialScenes';
import { reduced } from './tutorialKit';
import './tutorial.css';

interface Step {
  id: string;
  chapter: string;
  title: string;
  body: string[];
  tip?: [kind: 'dica' | 'erro' | 'pratica', text: string];
  scene: () => ReactNode;
}

const CH_KNOW = tt("Conhecer o jogo");
const CH_PREP = tt("Preparar");
const CH_ROUND = tt("A rodada");
const CH_FIGHT = tt("Combate");
const CH_PLAY = tt("Jogar");

const STEPS: Step[] = [
  {
    id: 'mesa', chapter: CH_KNOW, title: tt("Bem-vindo à mesa"),
    body: [
      tt("D&D Attack Wing é um jogo de batalha com miniaturas. Cada jogador comanda uma legião de criaturas dos Reinos Esquecidos: dragões, gigantes, elfos, magos e tropas."),
      tt("Você vence quando todas as criaturas do adversário saem da mesa. Nas aventuras o objetivo muda, e cada uma explica o seu."),
      tt("Este tutorial ensina uma rodada completa, um passo por vez. Avance com os botões no fim da página ou com as setas do teclado. Nas ilustrações, clique e experimente."),
    ],
    tip: ['pratica', tt("Uma partida com dois dragões da caixa básica leva de 30 a 45 minutos.")],
    scene: () => <SceneIntro />,
  },
  {
    id: 'caixa', chapter: CH_KNOW, title: tt("O que vem na caixa"),
    body: [
      tt("Cada criatura tem uma miniatura, uma base com ficha, uma carta e um disco de manobras. Esses itens ficam com o dono da criatura."),
      tt("Os gabaritos, a régua, os dados, as cartas de dano e as fichas ficam no meio da mesa, ao alcance de todos."),
      tt("Clique em cada peça da ilustração para ver para que ela serve."),
    ],
    scene: () => <SceneBox />,
  },
  {
    id: 'criatura', chapter: CH_KNOW, title: tt("A carta de criatura"),
    body: [
      tt("Tudo o que uma criatura sabe fazer está na carta dela. Os quatro números coloridos à esquerda são os que você mais vai consultar."),
      tt("O vermelho é o ataque, o verde é a defesa, o amarelo é a vida e o azul é a armadura. O nível, no círculo perto do nome, decide quem se move e quem ataca primeiro."),
      tt("A ilustração passa por cada parte da carta de Balagos, o dragão vermelho da caixa básica. Clique num item da lista para parar nele."),
    ],
    scene: () => <CardZones src="/cards/c-101.webp" alt="Balagos" zones={CREATURE_ZONES} />,
  },
  {
    id: 'melhorias', chapter: CH_KNOW, title: tt("Cartas de melhoria"),
    body: [
      tt("Melhorias são cartas que você equipa nas criaturas: sopros, magias, armas e talentos. Cada uma custa pontos e ocupa um espaço."),
      tt("Os espaços ficam na coluna escura da carta de criatura, abaixo do custo. Uma melhoria só entra num espaço com o mesmo símbolo dela."),
      tt("Na aba Equipar, veja Fire Breath e Haste entrando nos espaços de Balagos e o custo dele subir de 42 para 52."),
    ],
    tip: ['dica', tt("Quando uma melhoria usa fichas de duração, ela só volta a funcionar depois que todas saírem. Sai uma por rodada, na fase final.")],
    scene: () => <SceneUpgrade />,
  },
  {
    id: 'legiao', chapter: CH_PREP, title: tt("Montar a legião"),
    body: [
      tt("Antes de jogar, os jogadores combinam um limite de pontos. O livro sugere 60 com a caixa básica, e 120 ou 200 com mais criaturas."),
      tt("Cada um monta a legião em segredo, somando criaturas e melhorias até o limite. Depois, todos revelam ao mesmo tempo."),
      tt("Três regras valem sempre: o total não passa do limite, uma carta de nome único entra uma vez só, e nenhuma criatura leva duas cópias da mesma melhoria."),
    ],
    tip: ['pratica', tt("O construtor do portal soma os pontos e avisa quando alguma regra é quebrada.")],
    scene: () => <SceneLegion />,
  },
  {
    id: 'posicionar', chapter: CH_PREP, title: tt("Preparar a mesa"),
    body: [
      tt("Joga-se numa mesa livre de 90 x 90 cm, sem tabuleiro. Cada jogador senta de um lado."),
      tt("As criaturas começam inteiras dentro da área inicial: os dois primeiros trechos da régua, contados a partir da sua borda. Cada uma pode ficar virada para onde o dono quiser."),
      tt("Posiciona-se uma criatura por vez, do menor nível para o maior. Quem tem nível baixo mostra a sua posição primeiro."),
    ],
    tip: ['dica', tt("Separe as fichas de armadura: cada criatura recebe tantas quanto o seu valor azul.")],
    scene: () => <SceneSetup />,
  },
  {
    id: 'fases', chapter: CH_ROUND, title: tt("A rodada em quatro fases"),
    body: [
      tt("O jogo avança em rodadas, e toda rodada repete as mesmas quatro fases, nesta ordem: Planejamento, Ativação, Combate e Final."),
      tt("No Planejamento, todos escolhem em segredo para onde cada criatura vai. Na Ativação, elas se movem e fazem uma ação. No Combate, cada uma pode atacar uma vez. Na fase Final, a mesa é limpa e saem as criaturas derrotadas."),
      tt("Os próximos passos mostram cada fase em detalhe."),
    ],
    scene: () => <ScenePhases />,
  },
  {
    id: 'planejamento', chapter: CH_ROUND, title: tt("Planejamento: o disco secreto"),
    body: [
      tt("No Planejamento, você gira o disco de cada criatura até a janela mostrar a manobra desejada e coloca o disco virado para baixo ao lado dela."),
      tt("Nessa fase ninguém mede nada nem testa gabaritos. A escolha é feita no olho, tentando prever para onde o inimigo vai."),
      tt("O cartão de manobras mostra tudo o que o disco oferece. Escolha uma manobra para Balagos, feche o disco e depois revele junto com o do oponente."),
    ],
    scene: () => <ScenePlanning />,
  },
  {
    id: 'manobras', chapter: CH_ROUND, title: tt("Como a criatura se move"),
    body: [
      tt("Cada manobra tem uma direção (a seta), uma velocidade (o número) e uma cor."),
      tt("Para mover, encaixe o gabarito na frente da base, levante a criatura e encaixe a traseira da base na outra ponta. A criatura avança o comprimento do gabarito mais o da própria base."),
      tt("Escolha a direção e a velocidade e veja Balagos andar. As manobras que o disco dele não tem ficam desligadas."),
    ],
    tip: ['erro', tt("Se a base sair da mesa, mesmo que só um pedaço, a criatura fugiu e está fora do jogo.")],
    scene: () => <SceneManeuver />,
  },
  {
    id: 'exaustao', chapter: CH_ROUND, title: tt("Cores e exaustão"),
    body: [
      tt("A cor da seta mostra o esforço da manobra. Verde é fácil, branca é normal e vermelha é difícil."),
      tt("Depois de uma manobra vermelha, a criatura recebe uma ficha de exaustão. Exausta, ela não faz manobras vermelhas nem ações. Cada manobra verde tira uma ficha."),
      tt("Teste na ilustração: faça duas manobras vermelhas seguidas e veja o que acontece na segunda."),
    ],
    scene: () => <SceneExhaust />,
  },
  {
    id: 'ordem', chapter: CH_ROUND, title: tt("A ordem pelo nível"),
    body: [
      tt("Na Ativação, as criaturas agem uma por vez, do menor nível para o maior. Cada uma revela o disco, faz a manobra e, se quiser, uma ação."),
      tt("No Combate, a ordem se inverte: ataca primeiro quem tem o nível mais alto."),
      tt("Por isso o nível pesa dos dois lados. Quem tem nível baixo se move antes, e o adversário já vê onde ele parou. Quem tem nível alto se move por último e ataca antes."),
    ],
    tip: ['dica', tt("Num empate de nível entre jogadores, quem tem a ficha de iniciativa conta como um nível acima.")],
    scene: () => <SceneOrder />,
  },
  {
    id: 'acoes', chapter: CH_ROUND, title: tt("Ações"),
    body: [
      tt("Depois de se mover, a criatura pode fazer uma ação. As ações que ela conhece são os ícones no pé da carta."),
      tt("A maioria das ações dá uma ficha que será gasta no Combate. Fichas que sobrarem saem na fase Final."),
      tt("Clique em cada ação para ver o que ela faz. Balagos tem Esquiva, Adquirir alvo e Investida. Concentração e Finta aparecem em outras criaturas."),
    ],
    tip: ['erro', tt("Na ação de alvo, você aponta o inimigo antes de medir. Se ele estiver longe demais, a ação é perdida.")],
    scene: () => <SceneActions />,
  },
  {
    id: 'altitude', chapter: CH_ROUND, title: tt("No ar ou no chão"),
    body: [
      tt("Criaturas voadoras começam no ar, sobre um pino transparente. Depois de mover, podem pousar, descer em rasante ou voltar a subir, uma mudança por rodada."),
      tt("A altitude decide o corpo a corpo: no ar só se ataca quem está no ar, e no chão só quem está no chão. O rasante alcança os dois níveis e também deixa a criatura exposta aos dois."),
      tt("Ataques à distância ignoram a altitude."),
    ],
    scene: () => <SceneAltitude />,
  },
  {
    id: 'alcance', chapter: CH_FIGHT, title: tt("Alcance e arcos"),
    body: [
      tt("Para atacar, o alvo precisa estar dentro do arco da arma e dentro do alcance dela."),
      tt("O arco frontal é a cunha desenhada na base. Os dragões também atacam pelo arco traseiro, com a cauda."),
      tt("O alcance é medido com a régua, de base a base, em quatro trechos. Primeiro você declara o alvo, depois mede. Se a régua não chegar, o ataque é perdido."),
    ],
    scene: () => <SceneRange />,
  },
  {
    id: 'dados', chapter: CH_FIGHT, title: tt("Atacar e defender"),
    body: [
      tt("Quem ataca rola dados vermelhos, tantos quanto o número vermelho da carta. Quem defende rola dados verdes, tantos quanto o número verde."),
      tt("Cada esquiva cancela um acerto. Depois, a armadura ignora acertos normais até o seu valor. Críticos passam pela armadura."),
      tt("Siga o ataque de Eshaedra contra Balagos com o botão da ilustração, um passo de cada vez."),
    ],
    tip: ['dica', tt("O olho do dado não vale nada sozinho. Com uma ficha de Concentração, ele vira acerto no ataque ou esquiva na defesa.")],
    scene: () => <SceneCombat />,
  },
  {
    id: 'dano', chapter: CH_FIGHT, title: tt("Dano e derrota"),
    body: [
      tt("Cada acerto que passa vira uma carta de dano virada para baixo, sem efeito. Cada crítico vira uma carta virada para cima, e o texto dela passa a valer."),
      tt("Quando as cartas de dano chegam à Vida da criatura, ela está derrotada. Mesmo assim, só sai da mesa na fase Final. Se ainda não atacou nesta rodada, ela ataca."),
      tt("Na ilustração, aplique acertos e críticos em Balagos, que tem Vida 6."),
    ],
    scene: () => <SceneDamage />,
  },
  {
    id: 'final', chapter: CH_FIGHT, title: tt("Fase final e vitória"),
    body: [
      tt("A fase Final fecha a rodada. Resolva os efeitos de fim de rodada, tire as criaturas derrotadas e devolva as fichas de ação que sobraram."),
      tt("Cada melhoria e cada carta de dano com fichas de duração perde uma. A iniciativa passa para o próximo jogador."),
      tt("Se só um jogador ainda tem criaturas na mesa, ele vence. Se não, começa outra rodada pelo Planejamento."),
    ],
    scene: () => <SceneEnd />,
  },
  {
    id: 'jogar', chapter: CH_PLAY, title: tt("Pronto para jogar"),
    body: [
      tt("Você já conhece a rodada inteira. Jogar uma partida é o jeito mais rápido de fixar as regras."),
      tt("Na Arena, você joga contra a IA: o app move as bases, rola os dados e aplica as cartas de dano. Na mesa de verdade, deixe o resumo ao lado e consulte o guia quando surgir uma dúvida."),
    ],
    scene: () => <SceneSummary />,
  },
];

const KEY = 'passo-';

function stepFromHash() {
  if (typeof window === 'undefined') return 0;
  const m = new RegExp(`^#${KEY}(\\d+)$`).exec(window.location.hash);
  const n = m ? Number(m[1]) - 1 : 0;
  return n >= 0 && n < STEPS.length ? n : 0;
}

function Tip({ kind, children }: { kind: 'dica' | 'erro' | 'pratica'; children: ReactNode }) {
  const label = kind === 'erro' ? tt("Erro comum") : kind === 'pratica' ? tt("Na prática") : tt("Dica");
  return <aside className={`tu-tip tu-tip-${kind}`}><strong>{label}</strong><span>{children}</span></aside>;
}

export function TutorialPage() {
  const [i, setI] = useState(stepFromHash);
  const top = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  const step = STEPS[i];

  const go = useCallback((n: number) => setI(Math.max(0, Math.min(STEPS.length - 1, n))), []);

  useEffect(() => { document.title = tt("Aprender a jogar · Attack Wing"); }, []);

  useEffect(() => {
    const h = `#${KEY}${i + 1}`;
    if (window.location.hash !== h) window.history.replaceState(null, '', h);
    const dot = top.current?.querySelector<HTMLElement>('.tu-dot.is-on');
    const row = top.current?.querySelector<HTMLElement>('.tu-chapters');
    if (dot && row && row.scrollWidth > row.clientWidth) row.scrollTo({ left: dot.offsetLeft - row.clientWidth / 2, behavior: 'auto' });
    if (first.current) { first.current = false; return; }
    const el = top.current;
    if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' });
  }, [i]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); go(i + 1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); go(i - 1); }
    };
    const onHash = () => setI(stepFromHash());
    window.addEventListener('keydown', onKey);
    window.addEventListener('hashchange', onHash);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('hashchange', onHash); };
  }, [i, go]);

  const chapters = STEPS.reduce<{ name: string; from: number; to: number }[]>((acc, s, k) => {
    const last = acc[acc.length - 1];
    if (last && last.name === s.chapter) last.to = k; else acc.push({ name: s.chapter, from: k, to: k });
    return acc;
  }, []);
  const prev = STEPS[i - 1];
  const next = STEPS[i + 1];

  return (
    <Shell>
      <div className="rg tu">
        <PageHead group="Jogar" title={tt("Aprender a jogar")} actions={<Link className="btn btn-secondary" to="/regras">{tt("Guia de regras completo")}</Link>}>
          {tt("Aprenda a jogar D&D Attack Wing em {0} passos curtos, com ilustrações que você pode tocar e repetir.", STEPS.length)}
        </PageHead>

        <div className="tu-wrap" ref={top}>
          <div className="tu-progress">
            <div className="tu-chapters">
              {chapters.map((c) => (
                <div key={c.name} className={`tu-chapter${i >= c.from && i <= c.to ? ' is-on' : i > c.to ? ' is-done' : ''}`}>
                  <span className="tu-chapter-name">{c.name}</span>
                  <div className="tu-dots">
                    {STEPS.slice(c.from, c.to + 1).map((s, k) => {
                      const n = c.from + k;
                      return (
                        <button key={s.id} type="button" className={`tu-dot${n === i ? ' is-on' : n < i ? ' is-done' : ''}`} onClick={() => go(n)} aria-label={tt("Passo {0}: {1}", n + 1, s.title)} aria-current={n === i ? 'step' : undefined} title={s.title}>
                          <span>{n + 1}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
            <div className="tu-bar"><span style={{ width: `${((i + 1) / STEPS.length) * 100}%` }} /></div>
          </div>

          <section className="tu-step" key={step.id} aria-labelledby="tu-title">
            <div className="tu-text">
              <p className="tu-kicker">{tt("Passo {0} de {1}", i + 1, STEPS.length)} · {step.chapter}</p>
              <h2 id="tu-title">{step.title}</h2>
              {step.body.map((p, k) => <p key={k} className="tu-p" style={{ animationDelay: `${120 + k * 90}ms` }}>{p}</p>)}
              {step.tip && <Tip kind={step.tip[0]}>{step.tip[1]}</Tip>}
              {step.id === 'jogar' && (
                <div className="tu-cta">
                  <Link className="btn btn-primary tu-btn-lg" to="/arena">{tt("Jogar contra a IA na Arena")}</Link>
                  <Link className="btn btn-secondary tu-btn-lg" to="/construtor">{tt("Montar uma legião")}</Link>
                  <Link className="btn btn-secondary tu-btn-lg" to="/aventuras">{tt("Ver as aventuras")}</Link>
                  <Link className="btn btn-secondary tu-btn-lg" to="/regras">{tt("Abrir o guia de consulta")}</Link>
                </div>
              )}
            </div>
            <div className="tu-stage">{step.scene()}</div>
          </section>

          <nav className="tu-nav" aria-label={tt("Navegação do tutorial")}>
            <button type="button" className="tu-nav-btn is-prev" onClick={() => go(i - 1)} disabled={!prev}>
              <span aria-hidden>←</span>
              <span><small>{tt("Anterior")}</small>{prev ? prev.title : tt("Início")}</span>
            </button>
            <span className="tu-nav-count num">{i + 1} / {STEPS.length}</span>
            {next ? (
              <button type="button" className="tu-nav-btn is-next" onClick={() => go(i + 1)}>
                <span><small>{tt("Próximo")}</small>{next.title}</span>
                <span aria-hidden>→</span>
              </button>
            ) : (
              <button type="button" className="tu-nav-btn is-next" onClick={() => go(0)}>
                <span><small>{tt("Fim do tutorial")}</small>{tt("Recomeçar do início")}</span>
                <span aria-hidden>↺</span>
              </button>
            )}
          </nav>
        </div>
      </div>
    </Shell>
  );
}
