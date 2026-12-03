import { useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { catalog, useStore } from '../store';
import { Mark } from '../ui/Shell';
import '../home.css';
import { ADVENTURES, CAMPAIGNS } from '../data/adventures';
import { DAMAGE_CARDS, damageById, deckSize } from '../data/damage';
import { DamageCardView } from './Damage';

/* Ondas na ordem do jogo, com o que cada uma trouxe, contado dos dados. */
function useWaves() {
  return useMemo(() => {
    const order = (w: string) => {
      if (w === 'Starter') return 0;
      if (w === 'Wave 0') return 0.5;
      const m = /^Wave (\d+)/.exec(w);
      if (m) return Number(m[1]);
      return 999;
    };
    const map = new Map<string, { creatures: string[]; upgrades: number }>();
    for (const c of catalog.creatures) {
      const e = map.get(c.wave) ?? { creatures: [], upgrades: 0 };
      e.creatures.push(c.name);
      map.set(c.wave, e);
    }
    for (const u of catalog.upgrades) {
      const e = map.get(u.wave) ?? { creatures: [], upgrades: 0 };
      e.upgrades++;
      map.set(u.wave, e);
    }
    const waves = [...map.entries()]
      .filter(([w]) => order(w) < 999 && w !== 'Wave 0')
      .sort((a, b) => order(a[0]) - order(b[0]));
    const op = [...map.keys()].filter((w) => w.startsWith('OP')).length;
    return { waves, op };
  }, []);
}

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
  const { legion } = useStore();
  const { waves, op } = useWaves();
  const hasLegion = legion.creatures.length > 0;

  useEffect(() => {
    document.title = 'D&D Attack Wing · Construtor de legião';
  }, []);

  useEffect(() => {
    const els = document.querySelectorAll<HTMLElement>('.h-reveal');
    if (!('IntersectionObserver' in window)) return;
    document.documentElement.classList.add('h-anim');
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.classList.add('is-in');
            io.unobserve(e.target);
          }
        }
      },
      { rootMargin: '0px 0px -10% 0px' },
    );
    els.forEach((el) => io.observe(el));

    // A arte da capa desce mais devagar que a página.
    const art = document.querySelector<HTMLElement>('.h-hero-art');
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (art && !still && window.scrollY < window.innerHeight * 1.2) art.style.setProperty('--h-sy', `${window.scrollY * 0.3}px`);
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(frame);
      io.disconnect();
      document.documentElement.classList.remove('h-anim');
    };
  }, []);

  return (
    <div className="home">
      <header className="h-nav">
        <Link to="/" className="h-brand"><Mark size={30} light /> Attack Wing</Link>
        <nav aria-label="Seções">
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
        <div className="h-hero-copy">
          <img className="h-logo" src="/home/logo.png" width={300} height={129} alt="D&D Attack Wing" />
          <h1 id="h-title">Monte sua legião de dragões</h1>
          <p className="h-lead">
            O construtor de legiões de D&D Attack Wing está de volta, com {catalog.creatures.length} criaturas e {catalog.upgrades.length} upgrades. Em volta dele há um portal para jogar: {ADVENTURES.length} aventuras em português, partidas contra a IA, o baralho de dano e as regras completas.
          </p>
          <div className="h-cta">
            <Link className="h-btn" to="/construtor">{hasLegion ? `Continuar ${legion.creatures.length === 1 ? 'a legião' : `a legião de ${legion.creatures.length} criaturas`}` : 'Construir minha legião'}</Link>
            <Link className="h-link" to="/gerador">Gerar uma legião pronta</Link>
          </div>
        </div>
      </section>

      <section id="portal" className="h-portal" aria-labelledby="portal-title">
        <div className="h-portal-head h-reveal">
          <h2 id="portal-title">O que você encontra no portal</h2>
          <p>Tudo roda no navegador, de graça e sem cadastro. As legiões e as partidas ficam salvas no seu aparelho.</p>
        </div>
        <ul className="h-tools">
          {TOOLS.map(([to, title, desc, d], i) => (
            <li key={to} className="h-reveal" style={{ '--i': i } as React.CSSProperties}>
              <Link to={to}>
                <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
                <strong>{title}</strong>
                <span>{desc}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="h-adv" aria-labelledby="adv-title">
        <div className="h-adv-head h-reveal">
          <h2 id="adv-title">Campanhas para jogar em sequência</h2>
          <p>
            {CAMPAIGNS.map((c) => c.title).join(' e ')} estão transcritas em português, capítulo por capítulo, com preparação, regras especiais, objetivos de cada lado e o que acontece depois. As aventuras do portal trazem cenários novos, como a emboscada na Ponte de Boareskyr e o Poço dos Dragões com Tiamat, com terrenos para imprimir.
          </p>
          <p className="h-adv-stats">
            <span><strong>{ADVENTURES.filter((a) => a.campaign).length}</strong> capítulos de campanha</span>
            <span><strong>{ADVENTURES.filter((a) => a.origin === 'portal').length}</strong> aventuras do portal</span>
            <span><strong>{ADVENTURES.filter((a) => a.tokenSheet).length}</strong> PDFs de terreno</span>
          </p>
          <Link className="h-btn h-btn-light" to="/aventuras">Ver as aventuras</Link>
        </div>
        <div className="h-adv-wall">
          {ADVENTURES.filter((a) => a.hero).slice(0, 4).map((a) => (
            <Link key={a.slug} to={`/aventuras/${a.slug}`} className="h-adv-tile h-reveal">
              <img src={a.hero} alt="" loading="lazy" style={{ objectPosition: a.heroPosition }} />
              <span>{a.title}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="h-play" aria-labelledby="play-title">
        <div className="h-play-copy h-reveal">
          <h2 id="play-title">Sem adversário? Jogue contra a IA</h2>
          <p>
            Leve sua legião para uma mesa virtual em escala. A IA escolhe as manobras em segredo, ataca com sopros e magias e reage ao que você faz. Você move suas criaturas, escolhe a arma de cada ataque e vê as cartas das duas legiões durante a partida.
          </p>
          <p>
            Na mesa física, a página de cartas de dano faz o papel do baralho: compra ao acaso as {deckSize()} cartas da caixa, sem repetir, e lembra quantas ampulhetas restam em cada efeito.
          </p>
          <div className="h-cta">
            <Link className="h-btn" to="/jogar">Jogar contra a IA</Link>
            <Link className="h-link h-link-dark" to="/dano">Abrir as cartas de dano</Link>
          </div>
        </div>
        <div className="h-play-cards h-reveal" aria-hidden>
          {['stunned', 'crushed', 'panicked'].map((id) => damageById(id) && <DamageCardView key={id} card={damageById(id)} />)}
          <span className="h-play-note">{DAMAGE_CARDS.length} tipos de dano</span>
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
          <img src="/home/vuthala.webp" width={468} height={654} alt="Carta de Vuthala, Young Black Dragon, custo 28, nível 6" loading="lazy" />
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

        <div className="h-fan h-reveal" aria-label="Cartas de criatura">
          <img src="/home/drizzt.webp" alt="Carta de Drizzt Do'Urden, Drow Elf Ranger, custo 40" loading="lazy" />
          <img src="/home/janic.webp" alt="Carta de Janic, Adult Brass Dragon, custo 39" loading="lazy" />
          <img src="/home/vakka.webp" alt="Carta de Vakka, Ancient Silver Dragon, custo 57" loading="lazy" />
          <img src="/home/sarpiel.webp" alt="Carta de Sarpiel, Movanic Deva Angel, custo 40" loading="lazy" />
        </div>

        <div className="h-waves h-reveal">
          <h3>Do kit inicial à décima onda</h3>
          <ol className="h-wave-list">
            {waves.map(([w, e], i) => (
              <li key={w} style={{ '--i': i } as React.CSSProperties}>
                <span className="h-wave-name">{w === 'Starter' ? 'Kit inicial' : w.replace('Wave', 'Onda')}</span>
                <span className="h-wave-count"><strong>{e.creatures.length}</strong> criaturas</span>
                <span className="h-wave-names">{[...new Set(e.creatures)].slice(0, 4).join(', ')}{new Set(e.creatures).size > 4 ? '…' : ''}</span>
              </li>
            ))}
          </ol>
          <p className="h-waves-note">Além das ondas, {op} kits de jogo organizado trouxeram cartas promocionais para os torneios. Todas estão no catálogo.</p>
        </div>
      </section>

      <section id="upgrades" className="h-upgrades" aria-labelledby="upgrades-title">
        <div className="h-up-cards h-reveal">
          <img src="/home/frightful-presence.webp" width={375} height={525} alt="Carta de upgrade Frightful Presence, custo 4" loading="lazy" />
          <img src="/home/witch-bolt.webp" width={240} height={336} alt="Carta de upgrade Witch Bolt, magia arcana, custo 3" loading="lazy" />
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
