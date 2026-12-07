import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from './router';
import { catalog, useStore } from '../store';
import { tt } from '../i18n/t';

/* Busca de cartas em qualquer página. Abre com Ctrl+K, Cmd+K ou a tecla /.
   Enter abre a carta; o botão + coloca a criatura na legião aberta. */
const norm = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

interface Hit { kind: 'creature' | 'upgrade'; uid: number; name: string; sub: string; cost: number | string }

const INDEX: (Hit & { key: string })[] = [
  ...catalog.creatures.map((c) => ({ kind: 'creature' as const, uid: c.uid, name: c.name, sub: tt("Criatura · {0} · nível {1}", c.classtype, c.level), cost: c.cost, key: norm(`${c.name} ${c.classtype} ${c.uniquename ?? ''}`) })),
  ...catalog.upgrades.map((u) => ({ kind: 'upgrade' as const, uid: u.uid, name: u.name, sub: tt("Upgrade · {0}", u.classtype), cost: u.cost, key: norm(`${u.name} ${u.classtype}`) })),
];

export function useSearchHotkey(open: () => void) {
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      const typing = t.closest(tt("input, textarea, select, [contenteditable=\"true\"]"));
      if ((e.key === 'k' || e.key === 'K') && (e.ctrlKey || e.metaKey)) { e.preventDefault(); open(); }
      else if (e.key === '/' && !typing) { e.preventDefault(); open(); }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [open]);
}

export function SearchDialog({ onClose }: { onClose(): void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const nav = useNavigate();
  const { mutate } = useStore();
  useEffect(() => { ref.current?.showModal(); }, []);

  const hits = useMemo(() => {
    const t = norm(q.trim());
    if (!t) return [];
    const words = t.split(/\s+/);
    return INDEX.filter((h) => words.every((w) => h.key.includes(w)))
      .sort((a, b) => Number(!norm(a.name).startsWith(t)) - Number(!norm(b.name).startsWith(t)) || a.name.localeCompare(b.name))
      .slice(0, 12);
  }, [q]);

  const open = (h: Hit) => { ref.current?.close(); nav(`/card/${h.kind}/${h.uid}`); };
  const add = (h: Hit) => {
    const d = catalog.creatureByUid.get(h.uid);
    if (d) mutate((l) => l.addCreature(d), tt("{0} entrou na legião.", d.name));
    input.current?.focus(); // volta ao campo: Enter continua abrindo a carta
  };

  return (
    <dialog ref={ref} className="search-dlg" onClose={onClose} aria-label={tt("Buscar cartas")} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}>
      <div className="search-box">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>
        <input
          ref={input} autoFocus value={q} placeholder={tt("Buscar entre {0} cartas", INDEX.length)} aria-label={tt("Buscar cartas")}
          onChange={(e) => { setQ(e.target.value); setSel(0); }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(hits.length - 1, s + 1)); }
            if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
            if (e.key === 'Enter' && hits[sel]) open(hits[sel]);
          }}
        />
        <kbd>{tt("Esc")}</kbd>
      </div>
      {q.trim() && (
        <ul className="search-list" role="listbox">
          {hits.length ? hits.map((h, i) => (
            <li key={`${h.kind}${h.uid}`} role="option" aria-selected={i === sel} className={i === sel ? 'is-sel' : undefined} onMouseEnter={() => setSel(i)}>
              <button type="button" className="search-hit" onClick={() => open(h)}>
                <b>{h.name}</b><span>{h.sub}</span>
              </button>
              <span className="search-cost num">{h.cost}</span>
              {h.kind === 'creature' && <button type="button" className="search-add" title={tt("Colocar na legião")} aria-label={tt("Colocar {0} na legião", h.name)} onClick={() => add(h)}>+</button>}
            </li>
          )) : <li className="search-none">{tt("Nenhuma carta com esse nome.")}</li>}
        </ul>
      )}
      {!q.trim() && <p className="search-hint">{tt("Digite o nome de uma criatura ou upgrade.")} <kbd>↑</kbd> <kbd>↓</kbd>  {tt("escolhem,")} <kbd>{tt("Enter")}</kbd>  {tt("abre a carta e")} <b>+</b>  {tt("coloca a criatura na legião.")}</p>}
    </dialog>
  );
}
