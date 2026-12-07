import { useState, type ReactNode } from 'react';
import official from '../data/officialCards.json';
import { tt } from '../i18n/t';

const CREATURES = new Set<number>(official.creature);
const UPGRADES = new Set<number>(official.upgrade);
// Cartas escaneadas pelo Scanner de Cartas: chegam como SVG com a imagem embutida.
const scanned = (official as { scanned?: { creature?: number[]; upgrade?: number[] } }).scanned ?? {};
const SCANNED_C = new Set<number>(scanned.creature ?? []);
const SCANNED_U = new Set<number>(scanned.upgrade ?? []);

export function officialCardSrc(kind: 'creature' | 'upgrade', uid: number): string | null {
  const isScanned = kind === 'creature' ? SCANNED_C.has(uid) : SCANNED_U.has(uid);
  if (isScanned) return `/cards/${kind[0]}-${uid}.svg`;
  const has = kind === 'creature' ? CREATURES.has(uid) : UPGRADES.has(uid);
  return has ? `/cards/${kind[0]}-${uid}.webp` : null;
}

// Mostra a carta oficial digitalizada quando existe, com opção de ver a versão recriada pelo portal.
export function WithOfficialCard({ kind, uid, name, children }: { kind: 'creature' | 'upgrade'; uid: number; name: string; children: ReactNode }) {
  const [mode, setMode] = useState<'original' | 'recriada'>('original');
  const src = officialCardSrc(kind, uid);
  if (!src) return <>{children}</>;
  return (
    <div className="ocard">
      <div className="ocard-toggle" role="group" aria-label={tt("Versão da carta")}>
        <button type="button" aria-pressed={mode === 'original'} onClick={() => setMode('original')}>{uid >= 9900 ? tt("Carta custom") : tt("Carta original")}</button>
        <button type="button" aria-pressed={mode === 'recriada'} onClick={() => setMode('recriada')}>{tt("Texto em português")}</button>
      </div>
      {mode === 'original'
        ? <img key={src} className="ocard-img" src={src} alt={tt("Carta {0} de {1}", uid >= 9900 ? 'custom' : 'oficial', name)} width={375} height={525} decoding="async" />
        : children}
    </div>
  );
}
