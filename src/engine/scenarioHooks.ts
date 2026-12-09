// Ganchos que uma aventura pode ligar na partida digital. O motor (match.ts) chama estes pontos
// sem conhecer as regras de cada aventura; cada cenário (scenarios.ts) registra os seus.

import type { AltChoice, AttackOption, AttackReport, Game } from './match';
import type { Maneuver, Rng, Unit } from './opponent';
import type { PlanHints, Pose, Pt } from './table';

/** Ficha de cenário na mesa: tesouro, gêiser, árvore, escombro, pico, ficha de pista. */
export interface ScToken {
  id: number;
  x: number;
  y: number;
  /** Raio em mm. */
  r: number;
  kind: string;
  num?: number;
  /** Virada com o número para cima. */
  up?: boolean;
  gone?: boolean;
  /** Obstáculo para quem: solo, ar ou os dois. Sem valor, não é obstáculo. */
  level?: 'ground' | 'air' | 'both';
  label?: string;
  /** Direção da ficha (fichas que se movem, como as de pulso). */
  a?: number;
}

export interface ScZone { x: number; y: number; w: number; h: number; side: 'me' | 'ai'; label: string }
export interface ScRect { x: number; y: number; w: number; h: number; label: string; tone: string }
export interface ScEdge { edge: 'N' | 'S' | 'E' | 'W'; label: string; tone: string }

export interface ScResult { win: 'me' | 'ai' | 'draw'; outcome?: string; text: string }

export interface ScState {
  slug: string;
  /** Id do lado (na aventura) que cada jogador controla. */
  me: string;
  ai: string;
  names: { me: string; ai: string };
  tokens: ScToken[];
  zones: ScZone[];
  rects: ScRect[];
  edges: ScEdge[];
  /** Contadores do cenário: fichas de tempo, fichas de objetivo do Mal etc. */
  count: Record<string, number>;
  flags: Record<string, number | boolean | string>;
  result?: ScResult;
}

export interface ScAction { id: string; label: string; desc: string }

export type OffResult = 'defeat' | 'bounce' | 'recoil' | 'escape' | 'reappear';

export interface AttackScMods { atk?: number; def?: number; notes?: string[]; armor?: number; ignoreFv?: boolean; critsFaceDown?: boolean; /** Olhos da defesa que viram esquiva (Sombra no escuro). */ eyeToDodge?: number }

export interface ScenarioHooks {
  slug: string;
  /** Sair da mesa: derrota (padrão), volta para dentro, escapa ou reaparece. */
  offBoard?(g: Game, u: Unit, pose: Pose): OffResult;
  /** Peças sólidas para quem está se movendo (ex.: fortaleza para quem está no solo do lado de fora). */
  solids?(g: Game, u: Unit): { p: Pose; s: number; air: boolean }[];
  /** Depois de mover: obstáculos, vento, telhado, linha do meio. Devolve linhas para o histórico. */
  afterMove?(g: Game, u: Unit, path: Pt[], rng: Rng): string[];
  /** Mudanças de altitude que o cenário permite agora (pousar, rasante, subir, decolar). */
  altitude?(g: Game, u: Unit, c: AltChoice): boolean;
  /** Quem decola já sai em rasante (teto baixo, muralha de energia). */
  swoopOnTakeoff?: boolean;
  /** Depois de mudar de altitude. Devolve linhas para o histórico. */
  afterAltitude?(g: Game, u: Unit, c: AltChoice): string[];
  /** Manobras que o cenário proíbe nesta posição. */
  allow?(g: Game, u: Unit, m: Maneuver): boolean;
  /** Ações do cenário disponíveis agora. */
  actions?(g: Game, u: Unit): ScAction[];
  doAction?(g: Game, u: Unit, id: string, rng: Rng): string;
  /** A IA escolhe uma ação do cenário antes das ações comuns. */
  aiAction?(g: Game, u: Unit): string | null;
  /** Quem pode ser atacado por quem. */
  targetable?(g: Game, att: Unit, def: Unit): boolean;
  /** Modificadores de ataque e defesa do cenário. */
  mods?(g: Game, att: Unit, def: Unit, o: AttackOption): AttackScMods;
  /** Ataques extras do cenário (armadilhas, empurrar a carroça). */
  extraAttacks?(g: Game, u: Unit): AttackOption[];
  resolveExtra?(g: Game, u: Unit, o: AttackOption, rng: Rng): AttackReport;
  /** A IA usa um ataque extra antes do normal. */
  aiExtra?(g: Game, u: Unit): AttackOption | null;
  /** Depois de um ataque causar dano a um alvo. */
  afterHit?(g: Game, att: Unit, def: Unit, normal: number, crit: number, o: AttackOption): string[];
  /** Começo da Ativação, antes de qualquer criatura se mover (cavaleiros de hipogrifo). */
  activationStart?(g: Game, rng: Rng): string[];
  /** Fim da Ativação, antes do Combate (basiliscos). */
  beforeCombat?(g: Game, rng: Rng): string[];
  /** Fase Final do cenário (tempo, gêiseres). */
  endPhase?(g: Game, rng: Rng): string[];
  /** Confere os objetivos. Devolve o resultado quando a aventura acaba. */
  check(g: Game, final: boolean): ScResult | null;
  /** Dicas de movimento para a IA. */
  plan?(g: Game, u: Unit): PlanHints;
  /** Ordem do combate: peças que atacam por último. */
  combatLast?(u: Unit): boolean;
}

const REG = new Map<string, ScenarioHooks>();
export const registerScenario = (h: ScenarioHooks) => { REG.set(h.slug, h); };
export const hooksFor = (g: { sc?: ScState | null }) => (g.sc ? REG.get(g.sc.slug) : undefined);
