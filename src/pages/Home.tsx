import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { Mark } from '../ui/Mark';
import stats from '../data/homeStats.json';
import '../home.css';
import { DAMAGE_CARDS, damageById, deckSize, shuffledDeck } from '../data/damage';
import { DamageCardView } from '../ui/DamageCard';
import { TiltCard } from '../ui/TiltCard';
import { DiceRoll } from '../ui/DiceRoll';
import { useScrollFx } from '../home/useScrollFx';

const TOOLS: [string, string, string, string][] = [
  ['/construtor', 'Construtor de legião', 'Passos guiados, filtros por chips, o motivo de cada carta que não cabe e um analisador que mede pontos, sinergia, resistência e poder de fogo e sugere como jogar.', 'M4 6h16M4 12h16M4 18h10'],
  ['/gerador', 'Gerador de legião', 'Responda estilo de jogo, foco, sinergia, cenário e a história da legião. O gerador monta uma lista válida dentro do limite de pontos.', 'M12 3v3m0 12v3M3 12h3m12 0h3M6 6l2 2m8 8 2 2M6 18l2-2m8-8 2-2'],
  ['/jogar', 'Jogar contra a IA', 'Partida numa mesa virtual em escala: a IA planeja manobras, usa ataques especiais e mostra as cartas em jogo. Você escolhe a arma de cada ataque.', 'M7 4h10l3 6-8 10-8-10Zm-3 6h16M9 4l3 16 3-16'],
  ['/aventuras', 'Aventuras e campanhas', 'As campanhas do livro contadas em português, aventuras novas do portal, legiões sugeridas para cada lado e terrenos em PDF para imprimir.', 'M4 5l5-2 6 2 5-2v16l-5 2-6-2-5 2Zm5-2v16m6-14v16'],
  ['/dano', 'Cartas de dano', 'O baralho de dano com as 33 cartas da caixa. Compre ao acaso no dano crítico e acompanhe as ampulhetas e os efeitos contínuos de cada criatura.', 'M6 3h9l3 3v15H6Zm3 7 6 6m0-6-6 6'],
  ['/colecoes', 'Coleções', 'Cada caixa e expansão com capa, miniaturas e cartas. Marque o que você já tem e imprima a lista para organizar a coleção física.', 'M4 7h16v13H4Zm2-3h12M8 11h8M8 15h5'],
  ['/leitor', 'Leitor de cartas', 'Fotografe uma carta e o portal encontra a criatura ou o upgrade no catálogo, com o texto em português.', 'M4 8h3l2-3h6l2 3h3v11H4Zm8 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z'],
  ['/legioes', 'Legiões salvas', 'Suas listas ficam no navegador. Exporte para um arquivo de texto, importe de volta, compartilhe por link ou imprima a folha do torneio.', 'M5 4h14v16l-7-4-7 4Z'],
];

/* Regiões da carta de Vuthala, em porcentagem da imagem, na ordem da legenda. */
const REGIONS: { step: number; l: number; t: number; w: number; h: number }[] = [
  { step: 0, l: 2, t: 0, w: 20, h: 15 },
  { step: 1, l: 4, t: 14, w: 14, h: 27 },
  { step: 2, l: 0, t: 50, w: 24, h: 34 },
  { step: 3, l: 79, t: 58, w: 21, h: 34 },
  { step: 4, l: 33, t: 83, w: 28, h: 10 },
  { step: 5, l: 82, t: 4, w: 15, h: 13 },
  { step: 5, l: 81, t: 36, w: 16, h: 15 },
  { step: 5, l: 8, t: 87, w: 13, h: 11 },
];

const MANUAL = '/manual/attack-wing-livro-de-regras.pdf';

const SLOTS: [string, string, string][] = [
  ['dragon', 'Dragão', 'sopros, presença aterradora e golpes de cauda, só para dragões'],
  ['arcane', 'Arcano', 'magias de mago e feiticeiro, com nível mínimo'],
  ['divine', 'Divino', 'orações e milagres de clérigos e paladinos'],
  ['heroic', 'Heroico', 'talentos de quem luta: líderes, veteranos, caçadores'],
  ['equipment', 'Equipamento', 'armas, armaduras, escudos e itens mágicos'],
  ['monster', 'Monstro', 'instintos e habilidades de feras e gigantes'],
];

export function Home() {
  // A capa não carrega o catálogo: só confere se há uma legião em andamento.
  const hasLegion = useMemo(() => {
    try { return Boolean(JSON.parse(localStorage.getItem('aw:current') || '{}').code); } catch { return false; }
  }, []);

  useEffect(() => {
    document.title = 'D&D Attack Wing · Construtor de legião';
  }, []);

  const root = useRef<HTMLDivElement>(null);
  useScrollFx(root);

  // Cartas de dano da seção de jogo: três na mesa e um monte para comprar mais.
  const deck = useRef<string[]>([]);
  const [slots, setSlots] = useState(['stunned', 'crushed', 'panicked']);
  const drawn = useRef(0);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const pileRef = useRef<HTMLDivElement>(null);
  const [lastDraw, setLastDraw] = useState<number | null>(null);
  const drawDamage = () => {
    if (!deck.current.length) deck.current = shuffledDeck();
    const id = deck.current.shift()!;
    const slot = drawn.current++ % 3;
    setSlots((s) => s.map((v, i) => (i === slot ? id : v)));
    setLastDraw(slot);
  };
  useEffect(() => {
    if (lastDraw === null) return;
    const c = cardRefs.current[lastDraw];
    const flip = c?.querySelector('.h-flip');
    if (!c || !flip || !pileRef.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const p = pileRef.current.getBoundingClientRect();
    const r = c.getBoundingClientRect();
    const angle = [-8, 0, 8][lastDraw];
    gsapFlip(c, flip, `${p.left + p.width / 2 - (r.left + r.width / 2)}px`, angle);
  }, [slots, lastDraw]);

  // Indicador vermelho do menu e brilho que segue o mouse nos blocos do portal.
  const navRef = useRef<HTMLElement>(null);
  const moveIndicator = (a: HTMLElement | null) => {
    const nav = navRef.current;
    if (!nav) return;
    if (!a) { nav.style.setProperty('--io', '0'); return; }
    nav.style.setProperty('--ix', `${a.offsetLeft}px`);
    nav.style.setProperty('--iw', `${a.offsetWidth / 100}`);
    nav.style.setProperty('--io', '1');
  };
  const spot = (e: React.PointerEvent<HTMLElement>) => {
    const a = (e.target as HTMLElement).closest('a');
    if (!a) return;
    const r = a.getBoundingClientRect();
    a.style.setProperty('--x', `${e.clientX - r.left}px`);
    a.style.setProperty('--y', `${e.clientY - r.top}px`);
  };

  return (
    <div className="home" ref={root}>
      <header className="h-nav">
        <Link to="/" className="h-brand"><Mark size={30} light /> Attack Wing</Link>
        <nav aria-label="Seções" ref={navRef} onPointerOver={(e) => moveIndicator((e.target as HTMLElement).closest('a'))} onPointerLeave={() => moveIndicator(null)} onFocus={(e) => moveIndicator((e.target as HTMLElement).closest('a'))} onBlur={() => moveIndicator(null)}>
          <span className="h-nav-ind" aria-hidden />
          <a href="#jogo">O jogo</a>
          <a href="#portal">O portal</a>
          <Link to="/aventuras">Aventuras</Link>
          <Link to="/jogar">Jogar contra a IA</Link>
          <Link to="/regras">Regras</Link>
        </nav>
        <Link className="h-btn h-btn-sm" to="/construtor">{hasLegion ? 'Voltar à legião' : 'Construir'}</Link>
      </header>

      <section className="h-hero" aria-labelledby="h-title">
        <img className="h-hero-art" src="/home/keyart.webp" alt="Dragão de escamas prateadas solta um sopro de gelo contra uma criatura de cristal" />
        <div className="h-hero-mist" aria-hidden />
        <div className="h-hero-copy">
          <img className="h-logo" src="/home/logo.png" width={300} height={129} alt="D&D Attack Wing" />
          <h1 id="h-title"><span className="h-title-line"><span>Monte sua legião</span></span> <span className="h-title-line"><span>de dragões</span></span></h1>
          <p className="h-lead">
            O construtor de legiões de D&D Attack Wing está de volta, com {stats.creatures} criaturas e {stats.upgrades} upgrades. Em volta dele há um portal para jogar: {stats.adventures} aventuras em português, partidas contra a IA, o baralho de dano e as regras completas.
          </p>
          <p className="h-stats">
            <span><b data-count={stats.creatures}>{stats.creatures}</b> criaturas</span>
            <span><b data-count={stats.upgrades}>{stats.upgrades}</b> upgrades</span>
            <span><b data-count={stats.adventures}>{stats.adventures}</b> aventuras</span>
          </p>
          <div className="h-cta">
            <Link className="h-btn" to="/construtor">{hasLegion ? 'Continuar a legião' : 'Construir minha legião'}</Link>
            <Link className="h-link" to="/gerador">Gerar uma legião pronta</Link>
          </div>
        </div>
      </section>

      <section id="portal" className="h-portal" aria-labelledby="portal-title">
        <div className="h-portal-head h-reveal">
          <h2 id="portal-title">O que você encontra no portal</h2>
          <p>Tudo roda no navegador, de graça e sem cadastro. As legiões e as partidas ficam salvas no seu aparelho.</p>
        </div>
        <ul className="h-tools h-reveal" onPointerMove={spot}>
          {TOOLS.map(([to, title, desc, d]) => (
            <li key={to}>
              <Link to={to}>
                <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
                <strong>{title}</strong>
                <span>{desc}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="h-adv h-rise" aria-labelledby="adv-title">
        <div className="h-adv-head h-reveal">
          <h2 id="adv-title">Campanhas para jogar em sequência</h2>
          <p>
            {stats.campaignTitles.join(' e ')} estão transcritas em português, capítulo por capítulo, com preparação, regras especiais, objetivos de cada lado e o que acontece depois. As aventuras do portal trazem cenários novos, como a emboscada na Ponte de Boareskyr e o Poço dos Dragões com Tiamat, com terrenos para imprimir.
          </p>
          <p className="h-adv-stats">
            <span><strong>{stats.campaignChapters}</strong> capítulos de campanha</span>
            <span><strong>{stats.portalAdventures}</strong> aventuras do portal</span>
            <span><strong>{stats.terrainSheets}</strong> PDFs de terreno</span>
          </p>
          <Link className="h-btn h-btn-light" to="/aventuras">Ver as aventuras</Link>
        </div>
        <div className="h-adv-wall h-reveal">
          {stats.heroTiles.map((a) => (
            <Link key={a.slug} to={`/aventuras/${a.slug}`} className="h-adv-tile">
              <img src={a.hero.replace('.webp', '-tile.webp')} width={720} height={540} alt="" loading="lazy" decoding="async" />
              <span className="h-adv-title">{a.title}</span>
              <span className="h-adv-meta">{a.players} jogadores · {a.points.join(' x ')} pts · {a.playArea}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="h-play h-rise" aria-labelledby="play-title">
        <div className="h-play-copy h-reveal">
          <h2 id="play-title">Sem adversário? Jogue contra a IA</h2>
          <p>
            Leve sua legião para uma mesa virtual em escala. A IA escolhe as manobras em segredo, ataca com sopros e magias e reage ao que você faz. Você move suas criaturas, escolhe a arma de cada ataque e vê as cartas das duas legiões durante a partida.
          </p>
          <p>
            Na mesa física, a página de cartas de dano faz o papel do baralho: compra ao acaso as {deckSize()} cartas da caixa, sem repetir, e lembra quantas ampulhetas restam em cada efeito.
          </p>
          <div className="h-cta">
            <Link className="h-btn h-btn-light" to="/jogar">Jogar contra a IA</Link>
            <Link className="h-link h-link-light" to="/dano">Abrir as cartas de dano</Link>
          </div>
        </div>
        <div className="h-play-table">
          <div className="h-play-cards">
            <div className="h-pile" ref={pileRef} aria-hidden><span /><span /><span /></div>
            {slots.map((id, i) => {
              const c = damageById(id);
              return (
                <TiltCard key={i} ref={(n) => { cardRefs.current[i] = n; }} className="h-dcard" label={`Carta de dano: ${c.pt}`} style={{ '--fr': `${[-8, 0, 8][i]}deg` } as CSSProperties}>
                  <div className="h-flip">
                    <div className="h-face"><DamageCardView card={c} /></div>
                    <div className="h-face h-back" />
                  </div>
                </TiltCard>
              );
            })}
          </div>
          <div className="h-play-actions">
            <button type="button" className="h-btn" onClick={drawDamage}>Comprar carta de dano</button>
            <span className="h-play-note">{DAMAGE_CARDS.length} tipos, {deckSize()} cartas</span>
          </div>
          <DiceRoll />
        </div>
      </section>

      <section id="jogo" className="h-game" aria-labelledby="jogo-title">
        <div className="h-game-copy h-reveal">
          <h2 id="jogo-title">Dragões em miniatura, manobras às cegas</h2>
          <p>
            D&D Attack Wing é o jogo de miniaturas da WizKids ambientado nos Reinos Esquecidos, lançado em 2014. Cada jogador comanda uma legião de dragões, gigantes, elfos e anjos pré-pintados e escolhe em segredo a manobra de cada criatura no seu disco. As manobras se revelam ao mesmo tempo, as criaturas se movem pela mesa e o combate se resolve nos dados.
          </p>
          <p>
            A legião é montada antes da partida, contando pontos: cada criatura tem um custo e slots onde entram upgrades, que também custam pontos. É essa conta que o construtor faz por você.
          </p>
        </div>

        <figure className="h-anatomy h-reveal">
          <TiltCard className="h-anatomy-card" label="Carta de Vuthala, Young Black Dragon, custo 28, nível 6">
            <img src="/home/vuthala.webp" width={468} height={654} alt="" loading="lazy" />
            {REGIONS.map((r, i) => (
              <span key={i} className="h-halo" data-step={r.step} aria-hidden style={{ left: `${r.l}%`, top: `${r.t}%`, width: `${r.w}%`, height: `${r.h}%` }} />
            ))}
          </TiltCard>
          <svg className="h-lines" aria-hidden preserveAspectRatio="none">
            {[0, 1, 2, 3, 4, 5].map((i) => <path key={i} />)}
          </svg>
          <figcaption>
            <h3>O que a carta conta</h3>
            <dl>
              <div><dt>Selo vermelho</dt><dd>o custo em pontos da criatura: Vuthala custa 28</dd></div>
              <div><dt>Coluna de ícones</dt><dd>os slots de upgrade: três de Dragão e um Arcano</dd></div>
              <div><dt>Blocos coloridos</dt><dd>ataque, agilidade, vida e armadura</dd></div>
              <div><dt>Escudos à direita</dt><dd>os ataques, com alcance e tipo</dd></div>
              <div><dt>Ícones no pé</dt><dd>as ações que a criatura pode fazer</dd></div>
              <div><dt>Medalhões</dt><dd>alinhamento, elemento e nível</dd></div>
            </dl>
          </figcaption>
        </figure>
      </section>

      <section id="memoria" className="h-memory" aria-labelledby="memoria-title">
        <div className="h-memory-head h-reveal">
          <h2 id="memoria-title">Um jogo de 2014 que ainda tem mesa</h2>
          <p>
            D&D Attack Wing chegou em 2014 e cresceu onda após onda: dragões cromáticos e metálicos, gigantes, anjos, elfos, cultistas e heróis como Drizzt. Depois o jogo foi descontinuado. As miniaturas deixaram as lojas, mas continuam nas prateleiras de quem joga, e as partidas seguem acontecendo.
          </p>
          <p>
            Este construtor guarda essa memória: todas as criaturas e todos os upgrades lançados, com as regras de cada carta, para que qualquer legião daquela época possa ser montada de novo.
          </p>
        </div>

        <div className="h-fan" role="group" aria-label="Cartas de criatura">
          {[
            ['drizzt', "Carta de Drizzt Do'Urden, Drow Elf Ranger, custo 40"],
            ['janic', 'Carta de Janic, Adult Brass Dragon, custo 39'],
            ['vakka', 'Carta de Vakka, Ancient Silver Dragon, custo 57'],
            ['sarpiel', 'Carta de Sarpiel, Movanic Deva Angel, custo 40'],
          ].map(([f, alt]) => (
            <TiltCard key={f} label={alt}><img src={`/home/${f}.webp`} alt="" loading="lazy" /></TiltCard>
          ))}
        </div>

      </section>

      <section className="h-timeline" aria-labelledby="waves-title">
        <div className="h-timeline-head">
          <h3 id="waves-title">Do kit inicial à décima onda</h3>
          <div className="h-wave-bar" aria-hidden><i /></div>
        </div>
        <div className="h-wave-view">
          <ol className="h-wave-list">
            {stats.waves.map((e) => (
              <li key={e.wave} tabIndex={0}>
                <div className="h-minis" aria-hidden>
                  {e.minis.map((m) => (
                    <span key={m.name} className="h-mini" data-align={m.alignment}><b>{m.cost}</b><em>{m.name}</em></span>
                  ))}
                </div>
                <span className="h-wave-name">{e.wave === 'Starter' ? 'Kit inicial' : e.wave.replace('Wave', 'Onda')}</span>
                <span className="h-wave-count"><strong>{e.creatures}</strong> criaturas{e.upgrades ? ` · ${e.upgrades} upgrades` : ''}</span>
                <span className="h-wave-names">{e.names.join(', ')}{e.more ? '…' : ''}</span>
              </li>
            ))}
          </ol>
        </div>
        <p className="h-waves-note">Além das ondas, {stats.op} kits de jogo organizado trouxeram cartas promocionais para os torneios. Todas estão no catálogo.</p>
      </section>

      <section id="upgrades" className="h-upgrades" aria-labelledby="upgrades-title">
        <div className="h-up-cards">
          <TiltCard label="Carta de upgrade Frightful Presence, custo 4"><img src="/home/frightful-presence.webp" width={375} height={525} alt="" loading="lazy" /></TiltCard>
          <TiltCard label="Carta de upgrade Witch Bolt, magia arcana, custo 3"><img src="/home/witch-bolt.webp" width={240} height={336} alt="" loading="lazy" /></TiltCard>
        </div>
        <div className="h-up-copy h-reveal">
          <h2 id="upgrades-title">Upgrades decidem a batalha</h2>
          <p>
            Cada ícone na coluna da criatura é um slot, e cada slot aceita um tipo de upgrade. O construtor só oferece o que cabe: confere o tipo do slot, o nível, o alinhamento, o tamanho da base e as cartas que já estão equipadas, e calcula custos que mudam de criatura para criatura, como os sopros que custam o ataque do dragão.
          </p>
          <ul className="h-slots">
            {SLOTS.map(([icon, name, desc]) => (
              <li key={icon}>
                <img src={`/icons/${icon}.png`} width={36} height={36} alt="" />
                <span><strong>{name}</strong> {desc}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="manual" className="h-manual" aria-labelledby="manual-title">
        <a className="h-manual-cover h-reveal" href={MANUAL} download>
          <img src="/manual/capa.webp" width={579} height={819} alt="Capa do livro de regras de D&D Attack Wing" loading="lazy" />
        </a>
        <div className="h-manual-copy h-reveal">
          <h2 id="manual-title">As regras, do jeito mais fácil</h2>
          <p>
            Um guia completo para ler na tela, com diagramas de manobras, alcance, arcos e ataques em área, um combate passo a passo e um resumo para a mesa. O livro de regras original, com 40 páginas em PDF, continua disponível para baixar.
          </p>
          <div className="h-cta">
            <Link className="h-btn" to="/regras">Ler as regras no portal</Link>
            <a className="h-link h-link-dark" href={MANUAL} download>Baixar o PDF</a>
            <Link className="h-link h-link-dark" to="/aventuras">Jogar as aventuras do livro</Link>
          </div>
          <p className="h-manual-meta">PDF do livro: 1,2 MB, gratuito.</p>
        </div>
      </section>

      <section className="h-invite" aria-labelledby="invite-title">
        <img className="h-invite-mark" src="/brand-dragon-light.png" width={329} height={362} alt="" aria-hidden />
        <div className="h-invite-copy h-reveal">
          <h2 id="invite-title">Sua legião começa com uma criatura</h2>
          <p>Escolha um dragão, preencha os slots, peça a análise da legião e leve a lista para a mesa: salve no navegador, exporte para um arquivo, compartilhe por link ou imprima a folha para o torneio.</p>
          <div className="h-cta">
            <Link className="h-btn h-btn-light" to="/construtor">Construir minha legião</Link>
            <Link className="h-link h-link-light" to="/gerador">Gerar uma legião pelas regras</Link>
          </div>
        </div>
      </section>

      <footer className="h-footer">
        <p className="h-footer-name"><Mark size={26} light /> Attack Wing</p>
        <p>
          Ferramenta de fã, gratuita e sem fins comerciais. D&D Attack Wing, nomes, textos, ilustrações e ícones das cartas são da WizKids e da Wizards of the Coast. Dados reconstruídos a partir do antigo construtor do dndaw.com.
        </p>
      </footer>
    </div>
  );
}

/* Uma carta sai do monte e vira. */
async function gsapFlip(card: HTMLElement, flip: Element, fx: string, angle: number) {
  const { gsap } = await import('gsap');
  gsap.fromTo(card, { '--fx': fx, '--fr': '0deg' }, { '--fx': '0px', '--fr': `${angle}deg`, duration: 0.7, ease: 'power3.out' });
  gsap.fromTo(flip, { rotationY: 180 }, { rotationY: 0, duration: 0.7, ease: 'power2.out', delay: 0.1 });
}
