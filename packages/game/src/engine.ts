import { ARMIES, ARMY_BY_ID, CREATURES, SPELLS } from "./content";
import { findAttackPosition, hexDistance, hexKey, isInsideBoard, neighbors, reachableHexes, sameHex } from "./hex";
import type {
  ArmyPreset,
  BattleCommand,
  BattleEvent,
  BattlePlayer,
  BattleState,
  CommandResult,
  Hex,
  Side,
  SpellId,
  StackState,
} from "./types";

export interface CreateBattleOptions {
  id?: string;
  blueArmyId: string;
  redArmyId: string;
  blueName?: string;
  redName?: string;
  seed?: number;
}

function cloneState(state: BattleState): BattleState {
  return JSON.parse(JSON.stringify(state)) as BattleState;
}

function otherSide(side: Side): Side {
  return side === "blue" ? "red" : "blue";
}

function initiativeOf(stack: StackState): number {
  const base = CREATURES[stack.creatureId]!.initiative;
  return base + stack.effects.reduce((sum, effect) => effect.kind === "haste" ? sum + effect.value : effect.kind === "slow" ? sum - effect.value : sum, 0);
}

function buildQueue(stacks: StackState[]): string[] {
  return stacks
    .filter((stack) => stack.count > 0)
    .sort((a, b) => initiativeOf(b) - initiativeOf(a) || (a.side === b.side ? a.id.localeCompare(b.id) : a.side === "blue" ? -1 : 1))
    .map((stack) => stack.id);
}

function makePlayer(side: Side, army: ArmyPreset, name: string): BattlePlayer {
  return {
    side,
    name,
    armyId: army.id,
    mana: army.hero.mana,
    maxMana: army.hero.mana,
    spellPower: army.hero.spellPower,
    spellbook: army.hero.spells,
    castThisRound: false,
  };
}

function makeStacks(side: Side, army: ArmyPreset): StackState[] {
  const rows = army.stacks.length === 4 ? [1, 3, 5, 7] : army.stacks.map((_, index) => index * 2 + 1);
  return army.stacks.map((preset, index) => {
    const unit = CREATURES[preset.creatureId]!;
    return {
      id: `${side}-${index + 1}`,
      side,
      creatureId: preset.creatureId,
      initialCount: preset.count,
      count: preset.count,
      hpTop: unit.hp,
      position: { x: side === "blue" ? 1 : 13, y: rows[index]! },
      shots: unit.shots ?? 0,
      retaliations: unit.traits.includes("unlimited-retaliation") ? 99 : 1,
      waited: false,
      defending: false,
      effects: [],
    };
  });
}

export function createBattle(options: CreateBattleOptions): BattleState {
  const blueArmy = ARMY_BY_ID[options.blueArmyId] ?? ARMIES[0]!;
  const redArmy = ARMY_BY_ID[options.redArmyId] ?? ARMIES[1]!;
  const stacks = [...makeStacks("blue", blueArmy), ...makeStacks("red", redArmy)];
  const queue = buildQueue(stacks);
  return {
    id: options.id ?? `battle-${Date.now().toString(36)}`,
    revision: 0,
    round: 1,
    rngState: (options.seed ?? 0x51f15e) >>> 0 || 1,
    players: {
      blue: makePlayer("blue", blueArmy, options.blueName?.trim() || "Синий игрок"),
      red: makePlayer("red", redArmy, options.redName?.trim() || "Красный игрок"),
    },
    stacks,
    queue,
    activeStackId: queue[0] ?? null,
    winner: null,
    log: ["⚔ Бой начался. Инициатива определила порядок хода."],
  };
}

function nextRandom(state: BattleState): number {
  let x = state.rngState >>> 0;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  state.rngState = x >>> 0 || 1;
  return state.rngState;
}

function randomInt(state: BattleState, min: number, max: number): number {
  return min + (nextRandom(state) % (max - min + 1));
}

function effectValue(stack: StackState, kind: StackState["effects"][number]["kind"]): number {
  return stack.effects.filter((effect) => effect.kind === kind).reduce((sum, effect) => sum + effect.value, 0);
}

function totalHealth(stack: StackState): number {
  if (stack.count <= 0) return 0;
  return (stack.count - 1) * CREATURES[stack.creatureId]!.hp + stack.hpTop;
}

function setTotalHealth(stack: StackState, health: number): void {
  const maxHp = CREATURES[stack.creatureId]!.hp;
  if (health <= 0) {
    stack.count = 0;
    stack.hpTop = 0;
    return;
  }
  stack.count = Math.ceil(health / maxHp);
  stack.hpTop = ((health - 1) % maxHp) + 1;
}

function effectiveDefense(stack: StackState): number {
  return CREATURES[stack.creatureId]!.defense + effectValue(stack, "shield") + (stack.defending ? 4 : 0);
}

function damageRange(attacker: StackState, target: StackState, ranged: boolean): { min: number; max: number } {
  const unit = CREATURES[attacker.creatureId]!;
  const delta = unit.attack - effectiveDefense(target);
  const modifier = Math.max(35, Math.min(300, 100 + delta * 5));
  const distancePenalty = ranged && hexDistance(attacker.position, target.position) > 7 ? 50 : 100;
  const blessed = effectValue(attacker, "bless") > 0;
  const minRoll = blessed ? unit.maxDamage : unit.minDamage;
  return {
    min: Math.max(1, Math.floor(attacker.count * minRoll * modifier * distancePenalty / 10_000)),
    max: Math.max(1, Math.floor(attacker.count * unit.maxDamage * modifier * distancePenalty / 10_000)),
  };
}

export function getAttackPreview(state: BattleState, attackerId: string, targetId: string): { min: number; max: number; minKills: number; maxKills: number; ranged: boolean } | null {
  const attacker = state.stacks.find((stack) => stack.id === attackerId && stack.count > 0);
  const target = state.stacks.find((stack) => stack.id === targetId && stack.count > 0);
  if (!attacker || !target || attacker.side === target.side) return null;
  const ranged = canShoot(state, attacker);
  if (!ranged && !findAttackPosition(state, attacker, target)) return null;
  const range = damageRange(attacker, target, ranged);
  const hp = CREATURES[target.creatureId]!.hp;
  const current = totalHealth(target);
  return {
    ...range,
    minKills: Math.min(target.count, target.count - Math.ceil(Math.max(0, current - range.min) / hp)),
    maxKills: Math.min(target.count, target.count - Math.ceil(Math.max(0, current - range.max) / hp)),
    ranged,
  };
}

function applyDamage(state: BattleState, target: StackState, amount: number): number {
  const before = target.count;
  setTotalHealth(target, totalHealth(target) - amount);
  return before - target.count;
}

function rollAttackDamage(state: BattleState, attacker: StackState, target: StackState, ranged: boolean): number {
  const range = damageRange(attacker, target, ranged);
  return randomInt(state, range.min, range.max);
}

function canShoot(state: BattleState, stack: StackState): boolean {
  const unit = CREATURES[stack.creatureId]!;
  if (!unit.traits.includes("ranged") || stack.shots <= 0) return false;
  return !state.stacks.some((enemy) => enemy.count > 0 && enemy.side !== stack.side && hexDistance(enemy.position, stack.position) === 1);
}

function addLog(state: BattleState, line: string): void {
  state.log = [...state.log.slice(-10), line];
}

function fail(original: BattleState, code: string, error: string): CommandResult {
  return { ok: false, state: original, events: [], code, error };
}

function livingStack(state: BattleState, id: string | undefined): StackState | undefined {
  return state.stacks.find((stack) => stack.id === id && stack.count > 0);
}

function clearDeadFromQueue(state: BattleState): void {
  const alive = new Set(state.stacks.filter((stack) => stack.count > 0).map((stack) => stack.id));
  state.queue = state.queue.filter((id) => alive.has(id));
}

function checkWinner(state: BattleState, events: BattleEvent[]): boolean {
  const blueAlive = state.stacks.some((stack) => stack.side === "blue" && stack.count > 0);
  const redAlive = state.stacks.some((stack) => stack.side === "red" && stack.count > 0);
  if (blueAlive && redAlive) return false;
  state.winner = blueAlive ? "blue" : "red";
  state.activeStackId = null;
  state.queue = [];
  events.push({ type: "victory", side: state.winner });
  addLog(state, `★ ${state.players[state.winner].name} побеждает!`);
  return true;
}

function beginNextRound(state: BattleState, events: BattleEvent[]): void {
  state.round += 1;
  for (const stack of state.stacks) {
    stack.waited = false;
    stack.defending = false;
    stack.retaliations = CREATURES[stack.creatureId]!.traits.includes("unlimited-retaliation") ? 99 : 1;
    stack.effects = stack.effects.map((effect) => ({ ...effect, rounds: effect.rounds - 1 })).filter((effect) => effect.rounds > 0);
  }
  state.players.blue.castThisRound = false;
  state.players.red.castThisRound = false;
  state.queue = buildQueue(state.stacks);
  events.push({ type: "round", round: state.round });
  addLog(state, `— Раунд ${state.round} —`);
}

function finishTurn(state: BattleState, events: BattleEvent[], wait = false): void {
  const current = state.queue.shift();
  clearDeadFromQueue(state);
  if (wait && current && livingStack(state, current)) state.queue.push(current);
  if (checkWinner(state, events)) return;
  if (state.queue.length === 0) beginNextRound(state, events);
  state.activeStackId = state.queue[0] ?? null;
  events.push({ type: "turn", stackId: state.activeStackId });
}

function replaceEffect(stack: StackState, kind: StackState["effects"][number]["kind"], value: number, rounds: number): void {
  stack.effects = stack.effects.filter((effect) => effect.kind !== kind);
  stack.effects.push({ kind, value, rounds });
}

function resolveCast(state: BattleState, side: Side, command: Extract<BattleCommand, { type: "CAST" }>, events: BattleEvent[]): string | null {
  const player = state.players[side];
  const spell = SPELLS[command.spellId];
  if (!spell || !player.spellbook.includes(command.spellId)) return "Этого заклинания нет в книге героя.";
  if (player.castThisRound) return "Герой уже колдовал в этом раунде.";
  if (player.mana < spell.cost) return "Недостаточно маны.";

  let targets: StackState[] = [];
  if (spell.target === "hex") {
    if (!command.targetHex || !isInsideBoard(command.targetHex)) return "Выберите клетку для заклинания.";
    targets = state.stacks.filter((stack) => stack.count > 0 && stack.side !== side && hexDistance(stack.position, command.targetHex!) <= 1);
    if (targets.length === 0) return "В области заклинания нет врагов.";
  } else {
    const target = livingStack(state, command.targetStackId);
    if (!target) return "Цель больше недоступна.";
    if (spell.target === "ally" && target.side !== side) return "Заклинание действует только на союзников.";
    if (spell.target === "enemy" && target.side === side) return "Заклинание действует только на врагов.";
    targets = [target];
  }

  player.mana -= spell.cost;
  player.castThisRound = true;
  events.push({ type: "spell", side, spellId: command.spellId, targetStackIds: targets.map((target) => target.id) });

  for (const target of targets) {
    if (command.spellId === "fire-lance") {
      const amount = 65 + 30 * player.spellPower;
      const killed = applyDamage(state, target, amount);
      events.push({ type: "damage", targetId: target.id, amount, killed });
    } else if (command.spellId === "frost-ring") {
      const amount = 34 + 18 * player.spellPower;
      const killed = applyDamage(state, target, amount);
      events.push({ type: "damage", targetId: target.id, amount, killed });
    } else if (command.spellId === "haste") {
      replaceEffect(target, "haste", 2, 2);
      events.push({ type: "status", stackId: target.id, effect: "haste" });
    } else if (command.spellId === "stone-skin") {
      replaceEffect(target, "shield", 4, 2);
      events.push({ type: "status", stackId: target.id, effect: "shield" });
    } else if (command.spellId === "renewal") {
      const unit = CREATURES[target.creatureId]!;
      const amount = 55 + 25 * player.spellPower;
      setTotalHealth(target, Math.min(target.initialCount * unit.hp, totalHealth(target) + amount));
    }
  }
  addLog(state, `${player.name} применяет «${spell.name}».`);
  checkWinner(state, events);
  return null;
}

export function applyCommand(original: BattleState, side: Side, command: BattleCommand): CommandResult {
  if (original.winner) return fail(original, "BATTLE_ENDED", "Бой уже завершён.");
  const state = cloneState(original);
  const events: BattleEvent[] = [];

  if (command.type === "SURRENDER") {
    state.winner = otherSide(side);
    state.queue = [];
    state.activeStackId = null;
    events.push({ type: "victory", side: state.winner });
    addLog(state, `${state.players[side].name} покидает поле боя.`);
    state.revision += 1;
    return { ok: true, state, events };
  }

  if (command.type === "CAST") {
    const castingTurn = livingStack(state, state.activeStackId ?? undefined);
    if (!castingTurn || castingTurn.side !== side) return fail(original, "NOT_YOUR_TURN", "Колдовать можно только во время хода своей армии.");
    const castError = resolveCast(state, side, command, events);
    if (castError) return fail(original, "INVALID_SPELL", castError);
    state.revision += 1;
    return { ok: true, state, events };
  }

  const active = livingStack(state, state.activeStackId ?? undefined);
  if (!active || active.side !== side) return fail(original, "NOT_YOUR_TURN", "Сейчас ход соперника.");
  if (command.stackId !== active.id) return fail(original, "WRONG_STACK", "Действовать может только активный отряд.");

  if (command.type === "MOVE") {
    if (!isInsideBoard(command.to)) return fail(original, "OUTSIDE_BOARD", "Эта клетка находится за пределами поля.");
    const legal = new Set(reachableHexes(state, active).map(hexKey));
    if (!legal.has(hexKey(command.to))) return fail(original, "UNREACHABLE", "Отряд не может дойти до этой клетки.");
    const from = { ...active.position };
    active.position = { ...command.to };
    events.push({ type: "move", stackId: active.id, from, to: { ...command.to } });
    addLog(state, `${CREATURES[active.creatureId]!.plural} меняют позицию.`);
    finishTurn(state, events);
  } else if (command.type === "WAIT") {
    if (active.waited) return fail(original, "ALREADY_WAITED", "Этот отряд уже ждал в текущем раунде.");
    active.waited = true;
    addLog(state, `${CREATURES[active.creatureId]!.plural} выжидают.`);
    finishTurn(state, events, true);
  } else if (command.type === "DEFEND") {
    active.defending = true;
    addLog(state, `${CREATURES[active.creatureId]!.plural} занимают оборону (+4).`);
    finishTurn(state, events);
  } else if (command.type === "ATTACK") {
    const target = livingStack(state, command.targetId);
    if (!target || target.side === side) return fail(original, "INVALID_TARGET", "Выберите живой вражеский отряд.");

    const ranged = canShoot(state, active);
    if (ranged) {
      active.shots -= 1;
    } else {
      const attackFrom = findAttackPosition(state, active, target);
      if (!attackFrom) return fail(original, "OUT_OF_REACH", "До цели нельзя добраться за один ход.");
      if (!sameHex(active.position, attackFrom)) {
        const from = { ...active.position };
        active.position = { ...attackFrom };
        events.push({ type: "move", stackId: active.id, from, to: { ...attackFrom } });
      }
    }

    const amount = rollAttackDamage(state, active, target, ranged);
    const killed = applyDamage(state, target, amount);
    events.push({ type: "damage", sourceId: active.id, targetId: target.id, amount, killed });
    addLog(state, `${CREATURES[active.creatureId]!.plural} наносят ${amount} урона${killed ? ` (потери: ${killed})` : ""}.`);

    const attackerUnit = CREATURES[active.creatureId]!;
    if (!ranged && target.count > 0 && active.count > 0 && target.retaliations > 0 && !attackerUnit.traits.includes("no-retaliation")) {
      const retaliation = rollAttackDamage(state, target, active, false);
      const retaliationKilled = applyDamage(state, active, retaliation);
      if (target.retaliations < 99) target.retaliations -= 1;
      events.push({ type: "damage", sourceId: target.id, targetId: active.id, amount: retaliation, killed: retaliationKilled, retaliation: true });
      addLog(state, `${CREATURES[target.creatureId]!.plural} отвечают: ${retaliation} урона.`);
    }
    finishTurn(state, events);
  }

  state.revision += 1;
  return { ok: true, state, events };
}

export function activeStack(state: BattleState): StackState | null {
  return livingStack(state, state.activeStackId ?? undefined) ?? null;
}

export function getReachableHexes(state: BattleState, stackId: string): Hex[] {
  const stack = livingStack(state, stackId);
  return stack ? reachableHexes(state, stack) : [];
}

export function getStacksInArea(state: BattleState, center: Hex, radius = 1): StackState[] {
  return state.stacks.filter((stack) => stack.count > 0 && hexDistance(stack.position, center) <= radius);
}

export function isBattleCommand(value: unknown): value is BattleCommand {
  if (!value || typeof value !== "object") return false;
  const command = value as Record<string, unknown>;
  if (command.type === "SURRENDER") return true;
  if (command.type === "WAIT" || command.type === "DEFEND") return typeof command.stackId === "string";
  if (command.type === "ATTACK") return typeof command.stackId === "string" && typeof command.targetId === "string";
  if (command.type === "MOVE") {
    const to = command.to as Record<string, unknown> | undefined;
    return typeof command.stackId === "string" && !!to && Number.isInteger(to.x) && Number.isInteger(to.y);
  }
  if (command.type === "CAST") {
    return typeof command.spellId === "string" && command.spellId in SPELLS;
  }
  return false;
}
