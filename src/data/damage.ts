// Baralho de dano do D&D Attack Wing: 33 cartas, 15 tipos. Textos resumidos em português.
import { tt } from '../i18n/t';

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
  { id: 'dazed', name: tt("Dazed"), pt: tt("Atordoado"), copies: 2, kind: 'ampulheta', tokens: 2, effect: tt("Você não pode fazer ações.") },
  { id: 'deep-wound', name: tt("Deep Wound"), pt: tt("Ferida profunda"), copies: 2, kind: 'continua', effect: tt("No início da fase de combate, role 1 dado de ataque. Com um acerto, sofra 1 dano."), action: tt("Vire esta carta para baixo.") },
  { id: 'subdued', name: tt("Subdued"), pt: tt("Subjugado"), copies: 2, kind: 'continua', effect: tt("Você não pode fazer as ações da sua barra de ações."), action: tt("Role 1 dado de ataque. Com acerto ou crítico, vire esta carta para baixo.") },
  { id: 'double-damage', name: tt("Double Damage!"), pt: tt("Dano dobrado"), copies: 4, kind: 'imediata', now: tt("Sofra 1 dano normal adicional e vire esta carta para baixo.") },
  { id: 'crippled', name: tt("Crippled"), pt: tt("Aleijado"), copies: 2, kind: 'continua', effect: tt("Trate todas as manobras de curva como manobras vermelhas.") },
  { id: 'confused', name: tt("Confused"), pt: tt("Confuso"), copies: 2, kind: 'ampulheta', tokens: 3, effect: tt("Você não pode fazer a ação de nenhuma melhoria de Magia.") },
  { id: 'staggered', name: tt("Staggered"), pt: tt("Cambaleante"), copies: 2, kind: 'ampulheta', tokens: 2, effect: tt("Na fase de planejamento, você não pode escolher manobra maior que 1.") },
  { id: 'crushed', name: tt("Crushed"), pt: tt("Esmagado"), copies: 2, kind: 'imediata', now: tt("Role 1 dado de ataque. Com um acerto, sofra 1 dano normal; com um crítico, sofra 1 dano crítico. Depois vire esta carta para baixo.") },
  { id: 'shattered', name: tt("Shattered"), pt: tt("Despedaçado"), copies: 3, kind: 'imediata', now: tt("Vire 1 das suas fichas de Armadura para baixo. Até ser reparada por uma habilidade especial, ela não protege contra dano. Depois vire esta carta para baixo.") },
  { id: 'disarmed', name: tt("Disarmed"), pt: tt("Desarmado"), copies: 2, kind: 'imediata', now: tt("Escolha 1 dos seus Artefatos ou melhorias de Equipamento e descarte. Depois vire esta carta para baixo.") },
  { id: 'fatigued', name: tt("Fatigued"), pt: tt("Fatigado"), copies: 2, kind: 'imediata', now: tt("Receba 1 ficha de Exaustão. Depois vire esta carta para baixo.") },
  { id: 'hamstrung', name: tt("Hamstrung"), pt: tt("Jarretado"), copies: 2, kind: 'continua', effect: tt("Reduza sua Agilidade em 1 (mínimo 0)."), action: tt("Role 1 dado de ataque. Com acerto ou crítico, vire esta carta para baixo.") },
  { id: 'stunned', name: tt("Stunned"), pt: tt("Paralisado"), copies: 2, kind: 'ampulheta', tokens: 2, effect: tt("Você não pode atacar.") },
  { id: 'panicked', name: tt("Panicked"), pt: tt("Em pânico"), copies: 2, kind: 'continua', effect: tt("Você rola 1 dado de ataque a menos e 1 dado de defesa a menos em combate."), action: tt("Vire esta carta para baixo. Você não pode atacar nesta rodada.") },
  { id: 'debilitated', name: tt("Debilitated"), pt: tt("Debilitado"), copies: 2, kind: 'continua', effect: tt("Reduza o valor da sua arma primária em 1 (mínimo 0)."), action: tt("Role 1 dado de ataque. Com acerto ou crítico, vire esta carta para baixo.") },
];

export const KIND_LABEL: Record<DamageKind, string> = {
  imediata: tt("Efeito imediato"),
  ampulheta: tt("Ampulheta"),
  continua: tt("Efeito contínuo"),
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
