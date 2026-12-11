import { AnalyzerDialog } from '../ui/Analyzer';
import { PageHead } from '../ui/PageHead';
import { download, legionText, parseLegionText, pickFile } from '../legionFile';
import { encodeLegion, loadLegionFromCode } from '../engine/engine';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from '../ui/router';
import { catalog, useStore } from '../store';
import { Catalog, useFiltered, type Filters, type Selection, type Tab } from '../ui/Catalog';
import { CreatureCard, UpgradeCard } from '../ui/Cards';
import { CostLine } from '../ui/CostLine';
import { PrintDialog, PrintSheet } from '../ui/Print';
import { Roster } from '../ui/Roster';
import { Shell } from '../ui/Shell';
import { WithOfficialCard } from '../ui/OfficialCard';
import type { Creature } from '../engine/engine';
import { siteUrl, tt } from '../i18n/t';


type Pane = 'catalog' | 'roster' | 'card';

export function Builder() {
  const { legion, name, setName, code, saveCurrent, reset, notify, settings, version, replace } = useStore();
  const loc = useLocation();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>(loc.pathname === '/upgrades' ? 'upgrades' : 'creatures');
  const [filters, setFilters] = useState<Filters>({ q: '', set: '', element: '', maxCost: '', slot: '', equippable: settings.equippableOnly });
  const [selection, setSelection] = useState<Selection>(null);
  const [pane, setPane] = useState<Pane>(() => (legion.creatures.length ? 'roster' : 'catalog'));
  const [printing, setPrinting] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const list = useFiltered(tab, filters);

  useEffect(() => {
    if (loc.pathname === '/creatures' || loc.pathname === '/upgrades') navigate('/construtor', { replace: true });
  }, [loc.pathname, navigate]);

  const changeTab = (t: Tab) => {
    setTab(t);
    if (t === 'creatures') setFilters((f) => ({ ...f, slot: '' }));
    else setFilters((f) => ({ ...f, equippable: f.equippable || settings.equippableOnly }));
  };

  const onSlotClick = (slot: string, c: Creature) => {
    setTab('upgrades');
    setFilters((f) => ({ ...f, q: '', slot: slot === 'Universal' ? '' : slot, equippable: true, forKey: c.key }));
    setPane('catalog');
  };
  // sai do modo "preencher slot" quando a criatura sai da legião ou o slot é preenchido
  const focusC = filters.forKey != null ? legion.creatures.find((c) => c.key === filters.forKey) : undefined;
  useEffect(() => {
    if (filters.forKey == null) return;
    if (!focusC || !focusC.upgrades.some((s, i) => !focusC.equipped[i] && (!filters.slot || s === filters.slot))) setFilters((f) => ({ ...f, forKey: null, slot: '', equippable: settings.equippableOnly }));
  }, [version]); // eslint-disable-line react-hooks/exhaustive-deps

  const preview: Selection = selection ?? (list[0] ? { kind: tab === 'creatures' ? 'creature' : 'upgrade', uid: list[0].uid } : null);
  const shareUrl = siteUrl(`/link/${code}`);

  const copyLink = async () => {
    if (!legion.creatures.length) return notify('info', tt("Adicione criaturas antes de compartilhar."));
    try {
      await navigator.clipboard.writeText(shareUrl);
      notify('ok', tt("Link da legião copiado."));
    } catch {
      window.prompt(tt("Copie o link da legião:"), shareUrl);
    }
  };

  const totalLine = (() => {
    const n = legion.creatures.length;
    if (!n) return tt("Comece pelas criaturas: cada uma traz seus slots de upgrade.");
    const empty = legion.creatures.reduce((s, c) => s + c.equipped.filter((e) => !e).length, 0);
    const parts = [`${n} ${n === 1 ? 'criatura' : 'criaturas'}`];
    parts.push(empty ? `${empty} ${empty === 1 ? tt("slot livre") : tt("slots livres")}` : tt("todos os slots ocupados"));
    if (settings.target !== null) {
      const left = settings.target - legion.totalCost();
      parts.push(left >= 0 ? tt("{0} pts até {1}", left, settings.target) : tt("{0} pts acima de {1}", -left, settings.target));
    }
    return parts.join(' · ');
  })();
  void version;

  return (
    <Shell
      topbar={
        <label className="top-search">
          <span className="sr-only">{tt("Buscar cartas")}</span>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>
          <input
            type="search"
            placeholder={tt("Buscar entre {0} cartas", catalog.creatures.length + catalog.upgrades.length)}
            value={filters.q}
            onChange={(e) => {
              setFilters({ ...filters, q: e.target.value });
              setPane('catalog');
            }}
          />
        </label>
      }
    >
      <div className="builder" data-pane={pane}>
        <PageHead group="Montar" title={<span className="legion-title"><input aria-label={tt("Nome da legião")} value={name} onChange={(e) => setName(e.target.value)} spellCheck={false} /></span>} actions={<>
            <button className="btn btn-secondary only-wide" onClick={() => (legion.creatures.length ? setPrinting(true) : notify('info', tt("Não há o que imprimir ainda.")))}>{tt("Imprimir")}</button>
            <button className="btn btn-secondary" onClick={() => setAnalyzing(true)}>{tt("Analisar")}</button>
            <button className="btn btn-secondary" onClick={() => (legion.creatures.length ? navigate(`/arena?legiao=${encodeLegion(legion)}&nome=${encodeURIComponent(name || tt("Legião do construtor"))}`) : notify('info', tt("Monte a legião antes de jogar.")))}>{tt("Jogar contra a IA")}</button>
            <details className="file-menu">
              <summary className="btn btn-secondary" aria-label={tt("Mais ações")}>{tt("Mais")}</summary>
              <div className="file-menu-pop">
                <button className="menu-item only-narrow" onClick={() => (legion.creatures.length ? setPrinting(true) : notify('info', tt("Não há o que imprimir ainda.")))}>{tt("Imprimir")}</button>
                <button className="menu-item" onClick={copyLink}>{tt("Copiar link")}</button>
                <button className="menu-item" title={tt("Abrir uma legião de um arquivo .txt")} onClick={async () => {
                  const t = await pickFile(); if (t == null) return;
                  const [first] = parseLegionText(t);
                  if (!first) return notify('error', tt("Nenhuma legião encontrada no arquivo."));
                  replace(loadLegionFromCode(first.code, catalog).legion, first.name);
                  notify('ok', tt("{0} aberta do arquivo.", first.name));
                }}>{tt("Abrir arquivo")}</button>
                <button className="menu-item" title={tt("Baixar a legião num arquivo .txt")} onClick={() => (legion.creatures.length ? download(`${name.replace(/[^\w\- ]+/g, '').trim() || 'legiao'}.txt`, legionText(name, legion) + '\n') : notify('info', tt("Adicione criaturas antes de salvar o arquivo.")))}>{tt("Salvar arquivo")}</button>
                <hr />
                <button className="menu-item is-danger" onClick={() => {
                  if (!legion.creatures.length || window.confirm(tt("Começar uma legião nova? A atual continua nas salvas se você a salvou."))) reset();
                }}>{tt("Nova legião")}</button>
              </div>
            </details>
            <button className="btn btn-primary" onClick={saveCurrent}>{tt("Salvar legião")}</button>
        </>}>
          {totalLine}
        </PageHead>

        <div className="b-strip">
          <Steps onGo={(t) => { changeTab(t); setPane('catalog'); }} />
          <CostLine />
        </div>

        <div className="workspace">
          <div className="ws-catalog">
            <Catalog tab={tab} setTab={changeTab} filters={filters} setFilters={setFilters} selection={preview} onPreview={(s, open) => { setSelection(s); if (open && window.matchMedia('(max-width: 900px)').matches) setPane('card'); }} />
          </div>
          <div className="ws-roster">
            <Roster focus={focusC && filters.slot ? { key: focusC.key, slot: filters.slot } : null} onSlotClick={onSlotClick} onPreview={(s) => { setSelection(s); setPane('card'); }} />
          </div>
          <aside className="ws-preview panel" aria-label={tt("Carta em destaque")}>
            {preview?.kind === 'creature' && catalog.creatureByUid.get(preview.uid) && <WithOfficialCard kind="creature" uid={preview.uid} name={catalog.creatureByUid.get(preview.uid)!.name}><CreatureCard data={catalog.creatureByUid.get(preview.uid)!} /></WithOfficialCard>}
            {preview?.kind === 'upgrade' && catalog.upgradeByUid.get(preview.uid) && <WithOfficialCard kind="upgrade" uid={preview.uid} name={catalog.upgradeByUid.get(preview.uid)!.name}><UpgradeCard data={catalog.upgradeByUid.get(preview.uid)!} /></WithOfficialCard>}
          </aside>
        </div>
      </div>

      <nav className="pane-bar" aria-label={tt("Seções do construtor")}>
        {([['catalog', tt("Catálogo")], ['roster', tt("Legião {0}", legion.creatures.length ? `(${legion.creatures.length})` : '')], ['card', tt("Carta")]] as [Pane, string][]).map(([p, l]) => (
          <button key={p} className={pane === p ? 'is-active' : ''} aria-pressed={pane === p} onClick={() => setPane(p)}>{l}</button>
        ))}
      </nav>

      {analyzing && <AnalyzerDialog onClose={() => setAnalyzing(false)} />}
      {printing && <PrintDialog onClose={() => setPrinting(false)} />}
      <PrintSheet />
    </Shell>
  );
}

/* Passo a passo: o que já está feito e o que falta para fechar a legião. */
function Steps({ onGo }: { onGo(t: Tab): void }) {
  const { legion, settings, savedId, version } = useStore();
  void version;
  const n = legion.creatures.length;
  const empty = legion.creatures.reduce((s, c) => s + c.equipped.filter((e) => !e).length, 0);
  const slots = legion.creatures.reduce((s, c) => s + c.equipped.length, 0);
  const total = legion.totalCost();
  const target = settings.target;
  const over = target != null && total > target;
  const steps = [
    { done: n > 0, title: tt("Escolha as criaturas"), text: n ? tt("{0} na legião", n) : tt("Toque em + numa criatura do catálogo"), go: () => onGo('creatures') },
    { done: n > 0 && empty === 0, title: tt("Preencha os slots"), text: !n ? tt("Cada criatura traz seus slots") : empty ? tt("{0} de {1} slots livres: toque em um na legião", empty, slots) : tt("Todos os slots ocupados"), go: () => onGo('upgrades') },
    { done: n > 0 && !over && !!savedId, title: tt("Confira e salve"), text: over ? tt("{0} pts acima do limite de {1}", total - target!, target) : target != null ? tt("{0} de {1} pts{2}", total, target, savedId ? tt(" · salva") : '') : `${total} pts`, warn: over },
  ];
  const cur = steps.findIndex((s) => !s.done);
  return (
    <ol className="steps" aria-label={tt("Etapas da legião")}>
      {steps.map((s, i) => (
        <li key={s.title} className={`${s.done ? 'is-done' : ''}${i === cur ? ' is-current' : ''}${s.warn ? ' is-warn' : ''}`}>
          <button type="button" onClick={s.go} disabled={!s.go}>
            <span className="steps-n num">{s.done ? '✓' : i + 1}</span>
            <span className="steps-t"><b data-n={i + 1}>{s.title}</b><small>{s.text}</small></span>
          </button>
        </li>
      ))}
    </ol>
  );
}
