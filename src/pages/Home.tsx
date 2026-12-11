import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { TwoTone } from '../ui/PageHead';
import { NewsPanel, PromoBar, SectionHeader, Tag } from '../ui/ds';
import { Link } from '../ui/router';
import { Mark } from '../ui/Mark';
import { BackToTop } from '../ui/BackToTop';
import stats from '../data/homeStats.json';
import '../home.css';
import { DAMAGE_CARDS, damageById, deckSize, shuffledDeck } from '../data/damage';
import { TiltCard } from '../ui/TiltCard';
import { ArenaMock } from '../home/ArenaMock';
import { useScrollFx } from '../home/useScrollFx';
import { PortalTour } from '../home/PortalTour';
import { LearnDemo } from '../home/LearnDemo';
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

/* Capítulos do tutorial (/aprender): primeiro passo, nome e o que cobre. */
const LEARN_CHAPTERS: [number, string, string][] = [
  [1, tt("Conhecer o jogo"), tt("a caixa, a carta de criatura e as melhorias")],
  [5, tt("Preparar"), tt("montar a legião e posicionar na mesa")],
  [7, tt("A rodada"), tt("disco, movimento, exaustão, ações e altitude")],
  [14, tt("Combate"), tt("alcance, dados, dano e fase final")],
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
    document.title = tt("D&D Attack Wing · Jogue online contra a IA");
  }, []);

  const root = useRef<HTMLDivElement>(null);
  useScrollFx(root);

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

  // A barra fica fixa no topo; ganha fundo quando a capa sai de vista.
  const [navSolid, setNavSolid] = useState(false);
  useEffect(() => {
    const on = () => setNavSolid(window.scrollY > 40);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);

  return (
    <div className="home" ref={root}>
      <BackToTop />
      <div className={`h-top${navSolid ? ' is-solid' : ''}`}>
      <PromoBar id="op-2026-12">
        {tt("Os cenários do Organized Play voltaram, com mapa desenhado e o PDF original.")}{' '}
        <Link to="/aventuras">{tt("Ver os cenários")}</Link>
      </PromoBar>
      <header className={`h-nav${navSolid ? ' is-solid' : ''}`}>
        <Link to="/" className="h-brand"><Mark size={30} light /> <span><span className="gold">Attack</span> Wing</span></Link>
        <nav aria-label={tt("Seções")} ref={navRef} onPointerOver={(e) => moveIndicator((e.target as HTMLElement).closest('a'))} onPointerLeave={() => moveIndicator(null)} onFocus={(e) => moveIndicator((e.target as HTMLElement).closest('a'))} onBlur={() => moveIndicator(null)}>
          <span className="h-nav-ind" aria-hidden />
          <a href="#jogar">{tt("Jogar")}</a>
          <Link to="/aprender">{tt("Aprender")}</Link>
          <Link to="/aventuras">{tt("Aventuras")}</Link>
          <a href="#portal">{tt("Ferramentas")}</a>
          <Link to="/construtor">{tt("Construtor")}</Link>
          <Link to="/regras">{tt("Regras")}</Link>
        </nav>
        <Link className="h-btn h-btn-sm" to="/arena">{tt("Jogar agora")}</Link>
        <LangSwitch className="h-lang" />
      </header>
      </div>

      <section className="h-hero" aria-labelledby="h-title">
        <img className="h-hero-art" src="/home/keyart.webp" alt={tt("Dragão de escamas prateadas solta um sopro de gelo contra uma criatura de cristal")} />
        <div className="h-hero-mist" aria-hidden />
        <div className="h-hero-copy">
          <img className="h-logo" src="/home/logo.png" width={300} height={129} alt="D&D Attack Wing" />
          <h1 id="h-title"><span className="h-title-line"><span><TwoTone>{tt("Jogue D&D Attack Wing no navegador")}</TwoTone></span></span></h1>
          <p className="h-tagline"><Tag>{tt("Grátis")}</Tag> <em>{tt("Sem cadastro, direto no navegador")}</em></p>
          <p className="h-lead">
            {tt("Uma mesa virtual em escala para jogar contra a IA, de graça e sem cadastro. Escolha uma partida livre ou uma das {0} aventuras das campanhas, gire os discos das suas criaturas e enfrente a legião adversária.", PLAYABLE_ADVENTURES.length)}
          </p>
          <p className="h-stats">
            <span><b data-count={PLAYABLE_ADVENTURES.length}>{PLAYABLE_ADVENTURES.length}</b>  {tt("aventuras jogáveis")}</span>
            <span><b data-count={stats.creatures}>{stats.creatures}</b>  {tt("criaturas")}</span>
            <span><b data-count={3}>3</b>  {tt("níveis de IA")}</span>
          </p>
          <div className="h-cta">
            <Link className="h-btn" to="/arena">{tt("Jogar agora")}</Link>
            <Link className="h-link" to="/aprender">{tt("Aprender a jogar")}</Link>
            <Link className="h-link" to="/construtor">{hasLegion ? tt("Jogar com a minha legião") : tt("Montar uma legião antes")}</Link>
          </div>
        </div>
      </section>

      <section id="aprender" className="h-learn h-rise" aria-labelledby="learn-title">
        <div className="h-learn-copy h-reveal">
          <p className="h-kicker">{tt("Nunca jogou?")}</p>
          <h2 id="learn-title"><TwoTone>{tt("Aprenda a jogar em 18 passos")}</TwoTone></h2>
          <p>{tt("Um tutorial ilustrado mostra uma rodada inteira, uma etapa por vez: a carta da criatura, o disco secreto, o movimento no gabarito, os dados e o dano. Cada ilustração responde ao toque e pode ser repetida. Leva uns 15 minutos.")}</p>
          <ol className="h-learn-chapters">
            {LEARN_CHAPTERS.map(([n, t, d]) => (
              <li key={t}>
                <Link to={`/aprender#passo-${n}`}>
                  <b>{t}</b>
                  <span>{d}</span>
                </Link>
              </li>
            ))}
          </ol>
          <div className="h-cta">
            <Link className="h-btn" to="/aprender">{tt("Começar o tutorial")}</Link>
            <Link className="h-link h-link-dark" to="/regras">{tt("Prefiro o guia de regras")}</Link>
          </div>
        </div>
        <LearnDemo />
      </section>

      <section id="jogar" className="h-play h-rise" aria-labelledby="play-title">
        <div className="h-play-copy h-reveal">
          <h2 id="play-title"><TwoTone>{tt("Uma partida inteira, sem precisar de adversário")}</TwoTone></h2>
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
            <Link className="h-btn h-btn-light" to="/arena">{tt("Jogar agora")}</Link>
            <Link className="h-link h-link-light" to="/aventuras">{tt("Escolher uma aventura")}</Link>
          </div>
        </div>
        <div className="h-play-table">
          <ArenaMock />
        </div>
      </section>

      <PortalTour />

      <section className="h-adv h-rise" aria-labelledby="adv-title">
        <div className="h-adv-head h-reveal">
          <h2 id="adv-title"><TwoTone>{tt("Campanhas para jogar em sequência")}</TwoTone></h2>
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

      <section id="jogo" className="h-game" aria-labelledby="jogo-title">
        <div className="h-game-copy h-reveal">
          <h2 id="jogo-title"><TwoTone>{tt("Dragões em miniatura, manobras às cegas")}</TwoTone></h2>
          <p>
            
            {tt("D&D Attack Wing é o jogo de miniaturas da WizKids ambientado nos Reinos Esquecidos, lançado em 2014. Cada jogador comanda uma legião de dragões, gigantes, elfos e anjos pré-pintados e escolhe em segredo a manobra de cada criatura no seu disco. As manobras se revelam ao mesmo tempo, as criaturas se movem pela mesa e o combate se resolve nos dados.")}
          </p>
          <p>
            
            {tt("A legião é montada antes da partida, contando pontos: cada criatura tem um custo e slots onde entram upgrades, que também custam pontos. É essa conta que o construtor faz por você.")}
          </p>
          <p><Link className="h-link h-link-dark" to="/aprender#passo-3">{tt("Ver cada parte da carta no tutorial")}</Link></p>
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
          <h2 id="memoria-title"><TwoTone>{tt("Um jogo de 2014 que ainda tem mesa")}</TwoTone></h2>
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
          <h2 id="upgrades-title"><TwoTone>{tt("Upgrades decidem a batalha")}</TwoTone></h2>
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
          <h2 id="manual-title"><TwoTone>{tt("As regras, do jeito mais fácil")}</TwoTone></h2>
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

      <section className="h-explore" aria-labelledby="explore-title">
        <SectionHeader id="explore-title" title={tt("Explore mais")}>
          {tt("Capítulos das campanhas, aventuras criadas no portal e os cenários do Organized Play.")}
        </SectionHeader>
        <NewsPanel
          all={tt("Tipo de aventura")}
          more={{ href: '/aventuras', label: tt("Ver todas as aventuras") }}
          tabs={[
            { key: 'portal', label: tt("Portal"), items: stats.explore.portal.map(trItem) },
            { key: 'campanhas', label: tt("Campanhas"), items: stats.explore.campanhas.map(trItem) },
            { key: 'op', label: tt("Organized Play"), items: stats.explore.op.map(trItem) },
          ]}
        />
      </section>

      <section className="h-invite" aria-labelledby="invite-title">
        <img className="h-invite-mock" src="/home/mockup-mesa.webp" width={800} height={994} loading="lazy" decoding="async" alt={tt("A Arena aberta no celular, com a mesa e as ações da criatura, entre as cartas de Janic e de outros dragões")} />
        <div className="h-invite-copy h-reveal">
          <h2 id="invite-title"><TwoTone>{tt("A mesa está pronta")}</TwoTone></h2>
          <p>{tt("Abra a Arena, escolha a aventura e o lado, e a IA joga o outro. A partida fica salva no navegador e continua de onde parou.")}</p>
          <div className="h-cta">
            <Link className="h-btn" to="/arena">{tt("Jogar agora")}</Link>
            <Link className="h-link h-link-light" to="/construtor">{tt("Montar uma legião")}</Link>
          </div>
        </div>
      </section>

      <footer className="h-footer">
        <p className="h-footer-name"><Mark size={26} light /> <span><span className="gold">Attack</span> Wing</span></p>
        <p>
          
          {tt("Ferramenta de fã, gratuita e sem fins comerciais. D&D Attack Wing, nomes, textos, ilustrações e ícones das cartas são da WizKids e da Wizards of the Coast. Dados reconstruídos a partir do antigo construtor do dndaw.com.")}
        </p>
      </footer>
    </div>
  );
}

/* Itens do painel Explore mais, com o texto no idioma do site. */
const trItem = (x: (typeof stats.explore.portal)[number]) => ({
  ...x, title: tt(x.title), kicker: tt(x.kicker), meta: x.meta.replace(' por lado', tt(" por lado")),
});

/* Uma carta sai do monte e vira. */
