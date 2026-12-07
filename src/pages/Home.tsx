import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link } from '../ui/router';
import { Mark } from '../ui/Mark';
import stats from '../data/homeStats.json';
import '../home.css';
import { DAMAGE_CARDS, damageById, deckSize, shuffledDeck } from '../data/damage';
import { DamageCardView } from '../ui/DamageCard';
import { TiltCard } from '../ui/TiltCard';
import { DiceRoll } from '../ui/DiceRoll';
import { useScrollFx } from '../home/useScrollFx';
import { PortalTour } from '../home/PortalTour';
import { PLAYABLE_ADVENTURES } from '../data/playable';
import { LangSwitch } from '../ui/LangSwitch';
import { tt } from '../i18n/t';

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

const MANUAL = '/manual/attack-wing-rules-of-play.pdf';
const MANUAL_PT = '/manual/attack-wing-livro-de-regras.pdf';

const SLOTS: [string, string, string][] = [
  ['dragon', tt("Dragão"), tt("sopros, presença aterradora e golpes de cauda, só para dragões")],
  ['arcane', tt("Arcano"), tt("magias de mago e feiticeiro, com nível mínimo")],
  ['divine', tt("Divino"), tt("orações e milagres de clérigos e paladinos")],
  ['heroic', tt("Heroico"), tt("talentos de quem luta: líderes, veteranos, caçadores")],
  ['equipment', tt("Equipamento"), tt("armas, armaduras, escudos e itens mágicos")],
  ['monster', tt("Monstro"), tt("instintos e habilidades de feras e gigantes")],
];

// Carta oficial de um personagem que representa cada onda (imagens em public/home/waves).
const WAVE_CARDS: Record<string, { file: string; name: string }> = {
  'Wave 1': { file: 'wave-1', name: tt("Claugiyliamatar") },
  'Wave 2': { file: 'wave-2', name: tt("Umberlis") },
  'Wave 3': { file: 'wave-3', name: tt("Vakka") },
  'Wave 4': { file: 'wave-4', name: tt("Pacatus") },
  'Wave 5': { file: 'wave-5', name: tt("Maurghoros") },
  'Wave 6': { file: 'wave-6', name: tt("Nidhogrym") },
  'Wave 7': { file: 'wave-7', name: tt("Ulharos") },
  'Wave 8': { file: 'wave-8', name: tt("Zeno") },
  'Wave 9': { file: 'wave-9', name: tt("Vuthala") },
  'Wave 10': { file: 'wave-10', name: tt("Barsh") },
};

export function Home() {
  // A capa não carrega o catálogo: só confere se há uma legião em andamento.
  const hasLegion = useMemo(() => {
    try { return Boolean(JSON.parse(localStorage.getItem('aw:current') || '{}').code); } catch { return false; }
  }, []);

  useEffect(() => {
    document.title = tt("D&D Attack Wing · Construtor de legião");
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

  return (
    <div className="home" ref={root}>
      <header className="h-nav">
        <Link to="/" className="h-brand"><Mark size={30} light /> Attack Wing</Link>
        <nav aria-label={tt("Seções")} ref={navRef} onPointerOver={(e) => moveIndicator((e.target as HTMLElement).closest('a'))} onPointerLeave={() => moveIndicator(null)} onFocus={(e) => moveIndicator((e.target as HTMLElement).closest('a'))} onBlur={() => moveIndicator(null)}>
          <span className="h-nav-ind" aria-hidden />
          <a href="#jogo">{tt("O jogo")}</a>
          <a href="#portal">{tt("O portal")}</a>
          <Link to="/aventuras">{tt("Aventuras")}</Link>
          <Link to="/arena">{tt("Arena")}</Link>
          <Link to="/regras">{tt("Regras")}</Link>
        </nav>
        <Link className="h-btn h-btn-sm" to="/construtor">{hasLegion ? tt("Voltar à legião") : tt('Construir')}</Link>
        <LangSwitch className="h-lang" />
      </header>

      <section className="h-hero" aria-labelledby="h-title">
        <img className="h-hero-art" src="/home/keyart.webp" alt={tt("Dragão de escamas prateadas solta um sopro de gelo contra uma criatura de cristal")} />
        <div className="h-hero-mist" aria-hidden />
        <div className="h-hero-copy">
          <img className="h-logo" src="/home/logo.png" width={300} height={129} alt="D&D Attack Wing" />
          <h1 id="h-title"><span className="h-title-line"><span>{tt("Monte sua legião")}</span></span> <span className="h-title-line"><span>{tt("de dragões")}</span></span></h1>
          <p className="h-lead">
            
            {tt("O construtor de legiões de D&D Attack Wing está de volta, com")} {stats.creatures}  {tt("criaturas e")} {stats.upgrades}  {tt("upgrades. Em volta dele há um portal para jogar:")} {stats.adventures}  {tt("aventuras em português, partidas contra a IA, o baralho de dano e as regras completas.")}
          </p>
          <p className="h-stats">
            <span><b data-count={stats.creatures}>{stats.creatures}</b>  {tt("criaturas")}</span>
            <span><b data-count={stats.upgrades}>{stats.upgrades}</b> upgrades</span>
            <span><b data-count={stats.adventures}>{stats.adventures}</b>  {tt("aventuras")}</span>
          </p>
          <div className="h-cta">
            <Link className="h-btn" to="/construtor">{hasLegion ? tt("Continuar a legião") : tt("Construir minha legião")}</Link>
            <Link className="h-link" to="/gerador">{tt("Gerar uma legião pronta")}</Link>
          </div>
        </div>
      </section>

      <PortalTour />

      <section className="h-adv h-rise" aria-labelledby="adv-title">
        <div className="h-adv-head h-reveal">
          <h2 id="adv-title">{tt("Campanhas para jogar em sequência")}</h2>
          <p>
            {stats.campaignTitles.map((x) => tt(x)).join(tt(' e '))}  {tt("estão transcritas em português, capítulo por capítulo, com preparação, regras especiais, objetivos de cada lado e o que acontece depois. As aventuras do portal trazem cenários novos, como a emboscada na Ponte de Boareskyr e o Poço dos Dragões com Tiamat, com terrenos para imprimir.")}
          </p>
          <p className="h-adv-stats">
            <span><strong>{stats.campaignChapters}</strong>  {tt("capítulos de campanha")}</span>
            <span><strong>{stats.portalAdventures}</strong>  {tt("aventuras do portal")}</span>
            <span><strong>{stats.terrainSheets}</strong>  {tt("PDFs de terreno")}</span>
          </p>
          <Link className="h-btn h-btn-light" to="/aventuras">{tt("Ver as aventuras")}</Link>
        </div>
        <div className="h-adv-wall h-reveal">
          {stats.heroTiles.map((a) => (
            <Link key={a.slug} to={`/aventuras/${a.slug}`} className="h-adv-tile">
              <img src={a.hero.replace('.webp', '-tile.webp')} width={720} height={540} alt="" loading="lazy" decoding="async" />
              <span className="h-adv-title">{tt(a.title)}</span>
              <span className="h-adv-meta">{a.players}  {tt("jogadores ·")} {a.points.join(' x ')}  {tt("pts ·")} {tt(a.playArea)}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="h-play h-rise" aria-labelledby="play-title">
        <div className="h-play-copy h-reveal">
          <h2 id="play-title">{tt("Sem adversário? Jogue contra a IA na Arena")}</h2>
          <p>
            
            {tt("Jogue uma partida completa na mesa virtual, em escala, ou uma das")} {PLAYABLE_ADVENTURES.length}  {tt("aventuras das campanhas com as regras de cada uma. Você gira os discos das suas criaturas e escolhe as ações e os ataques. O app move as bases, rola os dados e aplica as cartas de dano. A IA decide as manobras dela antes de você, olhando só a mesa, sem ver os seus discos.")}
          </p>
          <p>
            
            {tt("A Arena abre o jogo em tela cheia, com a mesa no centro e as duas legiões nas laterais. No combate, a arte das criaturas aparece frente a frente, com o elemento do golpe, dados grandes e sons. Você rola só o seu ataque ou a sua defesa. A IA tem três níveis: Aprendiz, Veterano e Lenda.")}
          </p>
          <p>
            
            {tt("Na mesa física, a página de cartas de dano faz o papel do baralho: compra ao acaso as")} {deckSize()}  {tt("cartas da caixa, sem repetir, e lembra quantas ampulhetas restam em cada efeito.")}
          </p>
          <div className="h-cta">
            <Link className="h-btn h-btn-light" to="/arena">{tt("Entrar na Arena")}</Link>
            <Link className="h-link h-link-light" to="/dano">{tt("Abrir as cartas de dano")}</Link>
          </div>
        </div>
        <div className="h-play-table">
          <div className="h-play-cards">
            <div className="h-pile" ref={pileRef} aria-hidden><span /><span /><span /></div>
            {slots.map((id, i) => {
              const c = damageById(id);
              return (
                <TiltCard key={i} ref={(n) => { cardRefs.current[i] = n; }} className="h-dcard" label={tt("Carta de dano: {0}", c.pt)} style={{ '--fr': `${[-8, 0, 8][i]}deg` } as CSSProperties}>
                  <div className="h-flip">
                    <div className="h-face"><DamageCardView card={c} /></div>
                    <div className="h-face h-back" />
                  </div>
                </TiltCard>
              );
            })}
          </div>
          <div className="h-play-actions">
            <button type="button" className="h-btn" onClick={drawDamage}>{tt("Comprar carta de dano")}</button>
            <span className="h-play-note">{DAMAGE_CARDS.length}  {tt("tipos,")} {deckSize()}  {tt("cartas")}</span>
          </div>
          <DiceRoll />
        </div>
      </section>

      <section id="jogo" className="h-game" aria-labelledby="jogo-title">
        <div className="h-game-copy h-reveal">
          <h2 id="jogo-title">{tt("Dragões em miniatura, manobras às cegas")}</h2>
          <p>
            
            {tt("D&D Attack Wing é o jogo de miniaturas da WizKids ambientado nos Reinos Esquecidos, lançado em 2014. Cada jogador comanda uma legião de dragões, gigantes, elfos e anjos pré-pintados e escolhe em segredo a manobra de cada criatura no seu disco. As manobras se revelam ao mesmo tempo, as criaturas se movem pela mesa e o combate se resolve nos dados.")}
          </p>
          <p>
            
            {tt("A legião é montada antes da partida, contando pontos: cada criatura tem um custo e slots onde entram upgrades, que também custam pontos. É essa conta que o construtor faz por você.")}
          </p>
        </div>

        <figure className="h-anatomy h-reveal">
          <TiltCard className="h-anatomy-card" label={tt("Carta de Vuthala, Young Black Dragon, custo 28, nível 6")}>
            <img src="/home/vuthala.webp" width={468} height={654} alt="" loading="lazy" />
            {REGIONS.map((r, i) => (
              <span key={i} className="h-halo" data-step={r.step} aria-hidden style={{ left: `${r.l}%`, top: `${r.t}%`, width: `${r.w}%`, height: `${r.h}%` }} />
            ))}
          </TiltCard>
          <svg className="h-lines" aria-hidden preserveAspectRatio="none">
            {[0, 1, 2, 3, 4, 5].map((i) => <path key={i} />)}
          </svg>
          <figcaption>
            <h3>{tt("O que a carta conta")}</h3>
            <dl>
              <div><dt>{tt("Selo vermelho")}</dt><dd>{tt("o custo em pontos da criatura: Vuthala custa 28")}</dd></div>
              <div><dt>{tt("Coluna de ícones")}</dt><dd>{tt("os slots de upgrade: três de Dragão e um Arcano")}</dd></div>
              <div><dt>{tt("Blocos coloridos")}</dt><dd>{tt("ataque, agilidade, vida e armadura")}</dd></div>
              <div><dt>{tt("Escudos à direita")}</dt><dd>{tt("os ataques, com alcance e tipo")}</dd></div>
              <div><dt>{tt("Ícones no pé")}</dt><dd>{tt("as ações que a criatura pode fazer")}</dd></div>
              <div><dt>{tt("Medalhões")}</dt><dd>{tt("alinhamento, elemento e nível")}</dd></div>
            </dl>
          </figcaption>
        </figure>
      </section>

      <section id="memoria" className="h-memory" aria-labelledby="memoria-title">
        <div className="h-memory-head h-reveal">
          <h2 id="memoria-title">{tt("Um jogo de 2014 que ainda tem mesa")}</h2>
          <p>
            
            {tt("D&D Attack Wing chegou em 2014 e cresceu onda após onda: dragões cromáticos e metálicos, gigantes, anjos, elfos, cultistas e heróis como Drizzt. Depois o jogo foi descontinuado. As miniaturas deixaram as lojas, mas continuam nas prateleiras de quem joga, e as partidas seguem acontecendo.")}
          </p>
          <p>
            
            {tt("Este construtor guarda essa memória: todas as criaturas e todos os upgrades lançados, com as regras de cada carta, para que qualquer legião daquela época possa ser montada de novo.")}
          </p>
        </div>

        <div className="h-fan" role="group" aria-label={tt("Cartas de criatura")}>
          {[
            ['drizzt', tt("Carta de Drizzt Do'Urden, Drow Elf Ranger, custo 40")],
            ['janic', tt("Carta de Janic, Adult Brass Dragon, custo 39")],
            ['vakka', tt("Carta de Vakka, Ancient Silver Dragon, custo 57")],
            ['sarpiel', tt("Carta de Sarpiel, Movanic Deva Angel, custo 40")],
          ].map(([f, alt]) => (
            <TiltCard key={f} label={alt}><img src={`/home/${f}.webp`} alt="" loading="lazy" /></TiltCard>
          ))}
        </div>

      </section>

      <section className="h-timeline" aria-labelledby="waves-title">
        <div className="h-timeline-head">
          <h3 id="waves-title">{tt("Do kit inicial à décima onda")}</h3>
          <div className="h-wave-bar" aria-hidden><i /></div>
        </div>
        <div className="h-wave-view">
          <ol className="h-wave-list">
            {stats.waves.map((e) => (
              <li key={e.wave} tabIndex={0}>
                {WAVE_CARDS[e.wave] ? (
                  <figure className="h-wave-card">
                    <img src={`/home/waves/${WAVE_CARDS[e.wave].file}.webp`} alt={tt("Carta de {0}", WAVE_CARDS[e.wave].name)} width={200} height={280} loading="lazy" decoding="async" />
                  </figure>
                ) : (
                  <div className="h-minis" aria-hidden>
                    {e.minis.map((m) => (
                      <span key={m.name} className="h-mini" data-align={m.alignment}><b>{m.cost}</b><em>{m.name}</em></span>
                    ))}
                  </div>
                )}
                <span className="h-wave-name">{e.wave === 'Starter' ? tt("Kit inicial") : tt('Onda {0}', e.wave.replace('Wave ', ''))}</span>
                <span className="h-wave-count"><strong>{e.creatures}</strong>  {tt("criaturas")}{e.upgrades ? tt(" · {0} upgrades", e.upgrades) : ''}</span>
                <span className="h-wave-names">{e.names.join(', ')}{e.more ? '…' : ''}</span>
              </li>
            ))}
          </ol>
        </div>
        <p className="h-waves-note">{tt("Além das ondas,")} {stats.op}  {tt("kits de jogo organizado trouxeram cartas promocionais para os torneios. Todas estão no catálogo.")}</p>
      </section>

      <section id="upgrades" className="h-upgrades" aria-labelledby="upgrades-title">
        <div className="h-up-cards">
          <TiltCard label={tt("Carta de upgrade Frightful Presence, custo 4")}><img src="/home/frightful-presence.webp" width={375} height={525} alt="" loading="lazy" /></TiltCard>
          <TiltCard label={tt("Carta de upgrade Witch Bolt, magia arcana, custo 3")}><img src="/home/witch-bolt.webp" width={240} height={336} alt="" loading="lazy" /></TiltCard>
        </div>
        <div className="h-up-copy h-reveal">
          <h2 id="upgrades-title">{tt("Upgrades decidem a batalha")}</h2>
          <p>
            
            {tt("Cada ícone na coluna da criatura é um slot, e cada slot aceita um tipo de upgrade. O construtor só oferece o que cabe: confere o tipo do slot, o nível, o alinhamento, o tamanho da base e as cartas que já estão equipadas, e calcula custos que mudam de criatura para criatura, como os sopros que custam o ataque do dragão.")}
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
          <img src="/manual/capa-en.webp" width={579} height={868} alt={tt("Capa do livro de regras original de D&D Attack Wing, Rules of Play")} loading="lazy" />
        </a>
        <div className="h-manual-copy h-reveal">
          <h2 id="manual-title">{tt("As regras, do jeito mais fácil")}</h2>
          <p>
            
            {tt("Um guia completo para ler na tela, com diagramas de manobras, alcance, arcos e ataques em área, um combate passo a passo e um resumo para a mesa. O livro de regras original, em inglês, tem 40 páginas em PDF e pode ser baixado. Também há uma versão em português.")}
          </p>
          <div className="h-cta">
            <Link className="h-btn" to="/regras">{tt("Ler as regras no portal")}</Link>
            <a className="h-link h-link-dark" href={MANUAL} download>{tt("Baixar o PDF em inglês")}</a>
            <a className="h-link h-link-dark" href={MANUAL_PT} target="_blank" rel="noopener">{tt("Ler em português")}</a>
            <Link className="h-link h-link-dark" to="/aventuras">{tt("Jogar as aventuras do livro")}</Link>
          </div>
          <p className="h-manual-meta">{tt("PDF em inglês: 1,4 MB. PDF em português: 1,2 MB. Ambos gratuitos.")}</p>
        </div>
      </section>

      <section className="h-invite" aria-labelledby="invite-title">
        <img className="h-invite-mark" src="/brand-dragon-light.png" width={329} height={362} alt="" aria-hidden />
        <div className="h-invite-copy h-reveal">
          <h2 id="invite-title">{tt("Sua legião começa com uma criatura")}</h2>
          <p>{tt("Escolha um dragão, preencha os slots, peça a análise da legião e leve a lista para a mesa: salve no navegador, exporte para um arquivo, compartilhe por link ou imprima a folha para o torneio.")}</p>
          <div className="h-cta">
            <Link className="h-btn h-btn-light" to="/construtor">{tt("Construir minha legião")}</Link>
            <Link className="h-link h-link-light" to="/gerador">{tt("Gerar uma legião pelas regras")}</Link>
          </div>
        </div>
      </section>

      <footer className="h-footer">
        <p className="h-footer-name"><Mark size={26} light /> Attack Wing</p>
        <p>
          
          {tt("Ferramenta de fã, gratuita e sem fins comerciais. D&D Attack Wing, nomes, textos, ilustrações e ícones das cartas são da WizKids e da Wizards of the Coast. Dados reconstruídos a partir do antigo construtor do dndaw.com.")}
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
