import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { damageById } from '../data/damage';
import { DamageCardView } from '../ui/DamageCard';

/* Os recursos do portal contados um por vez: o texto rola à esquerda e o palco à direita
   fica preso na tela, trocando a cena conforme o recurso que está no meio da tela.
   No celular, cada cena aparece junto do seu texto. Sem JavaScript ou com movimento
   reduzido, tudo continua legível: só a troca deixa de ser animada. */

interface Step { to: string; kicker: string; title: string; text: string; cta: string; scene: ReactNode }

const STEPS: Step[] = [
  {
    to: '/construtor', kicker: 'Construtor', title: 'Monte a legião carta por carta',
    text: 'Os passos guiam a escolha de criaturas e upgrades. Os filtros funcionam por chips, cada carta que não cabe diz o motivo, e o analisador mede pontos, sinergia, resistência e poder de fogo antes de você ir para a mesa.',
    cta: 'Abrir o construtor', scene: <SceneBuilder />,
  },
  {
    to: '/gerador', kicker: 'Gerador', title: 'Diga como quer jogar e receba uma lista',
    text: 'Responda estilo de jogo, foco, sinergia, cenário e a história da legião. O gerador monta uma lista válida dentro do limite de pontos e explica cada escolha.',
    cta: 'Gerar uma legião', scene: <SceneGenerator />,
  },
  {
    to: '/arena', kicker: 'Arena contra a IA', title: 'Uma partida inteira sem precisar de adversário',
    text: 'Partida livre ou aventura da campanha, em tela cheia. Você gira os discos, escolhe ações e ataques e rola os seus dados; o app move as bases, toca os sons do combate e mostra o dano sobre a arte das criaturas. A IA joga em três níveis, sem ver os seus discos.',
    cta: 'Entrar na Arena', scene: <SceneTable />,
  },
  {
    to: '/aventuras', kicker: 'Aventuras', title: 'Campanhas em português e cenários novos',
    text: 'Os capítulos das campanhas do livro, aventuras criadas para o portal, legiões sugeridas para cada lado e terrenos em PDF para imprimir e levar para a mesa.',
    cta: 'Ver as aventuras', scene: <SceneAdventures />,
  },
  {
    to: '/dano', kicker: 'Cartas de dano', title: 'O baralho de dano no celular',
    text: 'As 33 cartas da caixa, compradas ao acaso no dano crítico e sem repetir. A página lembra as ampulhetas e os efeitos contínuos de cada criatura até a carta virar.',
    cta: 'Abrir as cartas de dano', scene: <SceneDamage />,
  },
  {
    to: '/colecoes', kicker: 'Coleções', title: 'A coleção física organizada',
    text: 'Cada caixa e expansão com capa, miniaturas e cartas. Marque o que já tem e imprima a lista quando for separar o material.',
    cta: 'Organizar a coleção', scene: <SceneCollection />,
  },
  {
    to: '/leitor', kicker: 'Leitor de cartas', title: 'Fotografe uma carta e leia em português',
    text: 'A câmera identifica a criatura ou o upgrade no catálogo e mostra o texto traduzido, com os números da carta.',
    cta: 'Usar o leitor', scene: <SceneReader />,
  },
  {
    to: '/legioes', kicker: 'Legiões salvas', title: 'Suas listas guardadas e prontas para o torneio',
    text: 'As legiões ficam no navegador. Exporte para um arquivo de texto, importe de volta, compartilhe por link ou imprima a folha que o organizador pede.',
    cta: 'Ver legiões salvas', scene: <SceneSaved />,
  },
];

export function PortalTour() {
  const [active, setActive] = useState(0);
  const items = useRef<(HTMLElement | null)[]>([]);

  useEffect(() => {
    if (!('IntersectionObserver' in window)) return;
    // O recurso ativo é o que cruza a faixa central da tela.
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.i));
      },
      { rootMargin: '-45% 0px -45% 0px' },
    );
    items.current.forEach((n) => n && io.observe(n));
    return () => io.disconnect();
  }, []);

  return (
    <section id="portal" className="tour" aria-labelledby="portal-title">
      <header className="tour-head h-reveal">
        <p className="tour-kicker">O portal</p>
        <h2 id="portal-title">Tudo o que acontece em volta da mesa</h2>
        <p>Oito ferramentas gratuitas, sem cadastro. As legiões e as partidas ficam salvas no seu aparelho.</p>
      </header>

      <div className="tour-body" style={{ '--p': (active + 1) / STEPS.length } as React.CSSProperties}>
        <ol className="tour-steps">
          {STEPS.map((s, i) => (
            <li key={s.to} ref={(n) => { items.current[i] = n; }} data-i={i} className={i === active ? 'is-active' : undefined}>
              <p className="tour-kicker"><span className="tour-n" aria-hidden>{String(i + 1).padStart(2, '0')}</span>{s.kicker}</p>
              <h3>{s.title}</h3>
              <p className="tour-text">{s.text}</p>
              <div className="tour-inline" aria-hidden>{s.scene}</div>
              <Link className="tour-cta" to={s.to}>{s.cta} <span aria-hidden>→</span></Link>
            </li>
          ))}
        </ol>

        <div className="tour-stage" aria-hidden>
          <div className="tour-frame">
            {STEPS.map((s, i) => (
              <div key={s.to} className={`tour-scene${i === active ? ' is-on' : ''}${i < active ? ' is-past' : ''}`}>{s.scene}</div>
            ))}
            <div className="tour-count"><b>{String(active + 1).padStart(2, '0')}</b> / {String(STEPS.length).padStart(2, '0')}</div>
          </div>
          <div className="tour-progress"><i /></div>
        </div>
      </div>
    </section>
  );
}

/* ---------- cenas ---------- */

function SceneBuilder() {
  return (
    <div className="sc sc-builder">
      <img className="sc-card c1" src="/home/vuthala.webp" alt="" loading="lazy" />
      <img className="sc-card c2" src="/home/frightful-presence.webp" alt="" loading="lazy" />
      <img className="sc-card c3" src="/home/witch-bolt.webp" alt="" loading="lazy" />
      <div className="sc-points"><span>Pontos</span><b>118 / 120</b><i /></div>
      <div className="sc-chip a">Dragão</div><div className="sc-chip b">Mau</div><div className="sc-chip c">Nível 6+</div>
    </div>
  );
}

function SceneGenerator() {
  return (
    <div className="sc sc-gen">
      <div className="sc-q"><span>Estilo</span><b>Agressivo</b></div>
      <div className="sc-q"><span>Foco</span><b>Sopros</b></div>
      <div className="sc-q"><span>História</span><b>Culto do Dragão</b></div>
      <div className="sc-arrow" />
      <ul className="sc-list">
        <li><b>Vuthala</b><span>28</span></li>
        <li><b>Frightful Presence</b><span>4</span></li>
        <li><b>Shadow Dragon</b><span>35</span></li>
        <li><b>Total</b><span>120</span></li>
      </ul>
    </div>
  );
}

function SceneTable() {
  return (
    <div className="sc sc-table">
      <div className="sc-grid" />
      <div className="sc-base you"><i /><span>Você</span></div>
      <div className="sc-base ai"><i /><span>IA</span></div>
      <div className="sc-arc" />
      <div className="sc-path" />
    </div>
  );
}

function SceneAdventures() {
  return (
    <div className="sc sc-adv">
      <img className="p1" src="/aventuras/hero-poco-dos-dragoes-tile.webp" alt="" loading="lazy" />
      <img className="p2" src="/aventuras/hero-ponte-de-boareskyr-tile.webp" alt="" loading="lazy" />
      <img className="p3" src="/aventuras/hero-ninho-na-tempestade-tile.webp" alt="" loading="lazy" />
    </div>
  );
}

function SceneDamage() {
  return (
    <div className="sc sc-dmg">
      <div className="sc-pile" />
      <div className="d1"><DamageCardView card={damageById('dazed')} /></div>
      <div className="d2"><DamageCardView card={damageById('double-damage')} /></div>
    </div>
  );
}

function SceneCollection() {
  return (
    <div className="sc sc-col">
      {['drizzt', 'janic', 'vakka', 'sarpiel'].map((f, i) => (
        <div key={f} className={`sc-slot s${i}`}><img src={`/home/${f}.webp`} alt="" loading="lazy" /><span className="sc-check">✓</span></div>
      ))}
    </div>
  );
}

function SceneReader() {
  return (
    <div className="sc sc-reader">
      <div className="sc-phone"><img src="/home/vakka.webp" alt="" loading="lazy" /><i className="sc-scan" /></div>
      <div className="sc-read"><b>Vakka</b><span>Dragão de prata ancião · 57 pts</span><span>Depois que Vakka se move, você pode escolher 1 criatura aliada…</span></div>
    </div>
  );
}

function SceneSaved() {
  return (
    <div className="sc sc-saved">
      <div className="sc-sheet">
        <b>Culto do Dragão</b>
        <span>Vuthala · Frightful Presence</span>
        <span>Shadow Dragon</span>
        <span>Total 120</span>
      </div>
      <div className="sc-file">legiao.txt</div>
      <div className="sc-link">dndattackwing.vercel.app/link/…</div>
    </div>
  );
}
