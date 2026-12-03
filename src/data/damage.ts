// Baralho de dano do D&D Attack Wing: 33 cartas, 15 tipos. Textos resumidos em português.

export type DamageKind = 'imediata' | 'ampulheta' | 'continua';

export interface DamageCard {
  id: string;
  name: string;
  pt: string;
  copies: number;
  kind: DamageKind;
  /** Marcadores de ampulheta colocados na carta. */
  tokens?: number;
  /** Texto para resolver na hora. */
  now?: string;
  /** Efeito que vale enquanto a carta está virada para cima. */
  effect?: string;
  /** Ação que a criatura pode fazer para se livrar da carta. */
  action?: string;
}

export const DAMAGE_CARDS: DamageCard[] = [
  { id: 'dazed', name: 'Dazed', pt: 'Atordoado', copies: 2, kind: 'ampulheta', tokens: 2, effect: 'Você não pode fazer ações.' },
  { id: 'deep-wound', name: 'Deep Wound', pt: 'Ferida profunda', copies: 2, kind: 'continua', effect: 'No início da fase de combate, role 1 dado de ataque. Com um acerto, sofra 1 dano.', action: 'Vire esta carta para baixo.' },
  { id: 'subdued', name: 'Subdued', pt: 'Subjugado', copies: 2, kind: 'continua', effect: 'Você não pode fazer as ações da sua barra de ações.', action: 'Role 1 dado de ataque. Com acerto ou crítico, vire esta carta para baixo.' },
  { id: 'double-damage', name: 'Double Damage!', pt: 'Dano dobrado', copies: 4, kind: 'imediata', now: 'Sofra 1 dano normal adicional e vire esta carta para baixo.' },
  { id: 'crippled', name: 'Crippled', pt: 'Aleijado', copies: 2, kind: 'continua', effect: 'Trate todas as manobras de curva como manobras vermelhas.' },
  { id: 'confused', name: 'Confused', pt: 'Confuso', copies: 2, kind: 'ampulheta', tokens: 3, effect: 'Você não pode fazer a ação de nenhuma melhoria de Magia.' },
  { id: 'staggered', name: 'Staggered', pt: 'Cambaleante', copies: 2, kind: 'ampulheta', tokens: 2, effect: 'Na fase de planejamento, você não pode escolher manobra maior que 1.' },
  { id: 'crushed', name: 'Crushed', pt: 'Esmagado', copies: 2, kind: 'imediata', now: 'Role 1 dado de ataque. Com um acerto, sofra 1 dano normal; com um crítico, sofra 1 dano crítico. Depois vire esta carta para baixo.' },
  { id: 'shattered', name: 'Shattered', pt: 'Despedaçado', copies: 3, kind: 'imediata', now: 'Vire 1 das suas fichas de Armadura para baixo. Até ser reparada por uma habilidade especial, ela não protege contra dano. Depois vire esta carta para baixo.' },
  { id: 'disarmed', name: 'Disarmed', pt: 'Desarmado', copies: 2, kind: 'imediata', now: 'Escolha 1 dos seus Artefatos ou melhorias de Equipamento e descarte. Depois vire esta carta para baixo.' },
  { id: 'fatigued', name: 'Fatigued', pt: 'Fatigado', copies: 2, kind: 'imediata', now: 'Receba 1 ficha de Exaustão. Depois vire esta carta para baixo.' },
  { id: 'hamstrung', name: 'Hamstrung', pt: 'Jarretado', copies: 2, kind: 'continua', effect: 'Reduza sua Agilidade em 1 (mínimo 0).', action: 'Role 1 dado de ataque. Com acerto ou crítico, vire esta carta para baixo.' },
  { id: 'stunned', name: 'Stunned', pt: 'Paralisado', copies: 2, kind: 'ampulheta', tokens: 2, effect: 'Você não pode atacar.' },
  { id: 'panicked', name: 'Panicked', pt: 'Em pânico', copies: 2, kind: 'continua', effect: 'Você rola 1 dado de ataque a menos e 1 dado de defesa a menos em combate.', action: 'Vire esta carta para baixo. Você não pode atacar nesta rodada.' },
  { id: 'debilitated', name: 'Debilitated', pt: 'Debilitado', copies: 2, kind: 'continua', effect: 'Reduza o valor da sua arma primária em 1 (mínimo 0).', action: 'Role 1 dado de ataque. Com acerto ou crítico, vire esta carta para baixo.' },
];

export const KIND_LABEL: Record<DamageKind, string> = {
  imediata: 'Efeito imediato',
  ampulheta: 'Ampulheta',
  continua: 'Efeito contínuo',
};

export const deckSize = () => DAMAGE_CARDS.reduce((t, c) => t + c.copies, 0);

/** Baralho completo embaralhado (lista de ids, uma entrada por cópia). */
export function shuffledDeck(rand: () => number = Math.random): string[] {
  const deck = DAMAGE_CARDS.flatMap((c) => Array.from({ length: c.copies }, () => c.id));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export const damageById = (id: string) => DAMAGE_CARDS.find((c) => c.id === id)!;
