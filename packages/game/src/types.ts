export const BOARD_COLS = 15;
export const BOARD_ROWS = 9;

export type Side = "blue" | "red";
export type FactionId = "dawn" | "grove" | "ember" | "grave" | "forge" | "tide";
export type Trait = "ranged" | "flying" | "no-retaliation" | "unlimited-retaliation";
export type EffectKind = "haste" | "slow" | "bless" | "shield";
export type SpellId = "fire-lance" | "haste" | "stone-skin" | "renewal" | "frost-ring";

export interface Hex {
  x: number;
  y: number;
}

export interface CreatureDefinition {
  id: string;
  faction: FactionId;
  name: string;
  plural: string;
  glyph: string;
  tier: 1 | 2 | 3 | 4;
  attack: number;
  defense: number;
  minDamage: number;
  maxDamage: number;
  hp: number;
  speed: number;
  initiative: number;
  shots?: number;
  traits: Trait[];
  value: number;
  ability: string;
}

export interface ArmyPreset {
  id: string;
  faction: FactionId;
  name: string;
  epithet: string;
  description: string;
  color: string;
  accent: string;
  emblem: string;
  hero: {
    name: string;
    title: string;
    spellPower: number;
    mana: number;
    spells: SpellId[];
  };
  stacks: Array<{ creatureId: string; count: number }>;
}

export interface SpellDefinition {
  id: SpellId;
  name: string;
  school: string;
  glyph: string;
  cost: number;
  target: "enemy" | "ally" | "hex";
  description: string;
  formula: string;
}

export interface StackEffect {
  kind: EffectKind;
  rounds: number;
  value: number;
}

export interface StackState {
  id: string;
  side: Side;
  creatureId: string;
  initialCount: number;
  count: number;
  hpTop: number;
  position: Hex;
  shots: number;
  retaliations: number;
  waited: boolean;
  defending: boolean;
  effects: StackEffect[];
}

export interface BattlePlayer {
  side: Side;
  name: string;
  armyId: string;
  mana: number;
  maxMana: number;
  spellPower: number;
  spellbook: SpellId[];
  castThisRound: boolean;
}

export interface BattleState {
  id: string;
  revision: number;
  round: number;
  rngState: number;
  players: Record<Side, BattlePlayer>;
  stacks: StackState[];
  queue: string[];
  activeStackId: string | null;
  winner: Side | null;
  log: string[];
}

export interface BattleChatMessage {
  id: string;
  side: Side;
  senderName: string;
  text: string;
  sentAt: number;
}

export type BattleCommand =
  | { type: "MOVE"; stackId: string; to: Hex }
  | { type: "ATTACK"; stackId: string; targetId: string }
  | { type: "WAIT"; stackId: string }
  | { type: "DEFEND"; stackId: string }
  | { type: "CAST"; spellId: SpellId; targetStackId?: string; targetHex?: Hex }
  | { type: "SURRENDER" };

export type BattleEvent =
  | { type: "move"; stackId: string; from: Hex; to: Hex }
  | { type: "damage"; sourceId?: string; targetId: string; amount: number; killed: number; retaliation?: boolean }
  | { type: "spell"; side: Side; spellId: SpellId; targetStackIds: string[] }
  | { type: "status"; stackId: string; effect: EffectKind }
  | { type: "round"; round: number }
  | { type: "turn"; stackId: string | null }
  | { type: "victory"; side: Side };

export interface CommandResult {
  ok: boolean;
  state: BattleState;
  events: BattleEvent[];
  error?: string;
  code?: string;
}

export type ClientMessage =
  | { type: "hello"; resumeToken?: string }
  | { type: "queue.join"; armyId: string; playerName: string }
  | { type: "queue.leave" }
  | {
      type: "battle.command";
      matchId: string;
      requestId: string;
      expectedRevision: number;
      command: BattleCommand;
    }
  | { type: "battle.chat.send"; matchId: string; requestId: string; text: string }
  | { type: "ping"; sentAt: number };

export type ServerMessage =
  | { type: "welcome"; sessionId: string; resumeToken: string; contentVersion: string }
  | { type: "queue.waiting"; armyId: string }
  | { type: "queue.left" }
  | { type: "battle.started"; matchId: string; side: Side; state: BattleState; chat: BattleChatMessage[] }
  | {
      type: "battle.state";
      matchId: string;
      state: BattleState;
      events: BattleEvent[];
      acceptedRequestId: string;
    }
  | { type: "battle.rejected"; requestId?: string; code: string; message: string; state?: BattleState }
  | { type: "battle.chat"; matchId: string; message: BattleChatMessage }
  | { type: "battle.chat.rejected"; requestId?: string; code: string; message: string }
  | { type: "opponent.connection"; connected: boolean }
  | { type: "pong"; sentAt: number; serverAt: number };
