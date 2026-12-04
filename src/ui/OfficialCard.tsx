import { useState, type ReactNode } from 'react';
import official from '../data/officialCards.json';

const CREATURES = new Set<number>(official.creature);
const UPGRADES = new Set<number>(official.upgrade);

export function officialCardSrc(kind: 'creature' | 'upgrade', uid: number): string | null {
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
      <div className="ocard-toggle" role="group" aria-label="Versão da carta">
        <button type="button" aria-pressed={mode === 'original'} onClick={() => setMode('original')}>Carta original</button>
        <button type="button" aria-pressed={mode === 'recriada'} onClick={() => setMode('recriada')}>Texto em português</button>
      </div>
      {mode === 'original'
        ? <img key={src} className="ocard-img" src={src} alt={`Carta oficial de ${name}`} width={375} height={525} decoding="async" />
        : children}
    </div>
  );
}
