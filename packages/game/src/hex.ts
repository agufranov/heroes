import { BOARD_COLS, BOARD_ROWS, type BattleState, type Hex, type StackState } from "./types";
import { CREATURES } from "./content";

export function hexKey(hex: Hex): string {
  return `${hex.x}:${hex.y}`;
}

export function isInsideBoard(hex: Hex): boolean {
  return hex.x >= 0 && hex.x < BOARD_COLS && hex.y >= 0 && hex.y < BOARD_ROWS;
}

export function sameHex(a: Hex, b: Hex): boolean {
  return a.x === b.x && a.y === b.y;
}

export function neighbors(hex: Hex): Hex[] {
  const diagonal = hex.y % 2 === 0 ? -1 : 0;
  return [
    { x: hex.x - 1, y: hex.y },
    { x: hex.x + 1, y: hex.y },
    { x: hex.x + diagonal, y: hex.y - 1 },
    { x: hex.x + diagonal + 1, y: hex.y - 1 },
    { x: hex.x + diagonal, y: hex.y + 1 },
    { x: hex.x + diagonal + 1, y: hex.y + 1 },
  ].filter(isInsideBoard);
}

function toCube(hex: Hex): { x: number; y: number; z: number } {
  const x = hex.x - (hex.y - (hex.y & 1)) / 2;
  const z = hex.y;
  return { x, z, y: -x - z };
}

export function hexDistance(a: Hex, b: Hex): number {
  const ac = toCube(a);
  const bc = toCube(b);
  return Math.max(Math.abs(ac.x - bc.x), Math.abs(ac.y - bc.y), Math.abs(ac.z - bc.z));
}

export function stackAt(state: BattleState, hex: Hex): StackState | undefined {
  return state.stacks.find((stack) => stack.count > 0 && sameHex(stack.position, hex));
}

export function effectiveSpeed(stack: StackState): number {
  const unit = CREATURES[stack.creatureId]!;
  return Math.max(1, unit.speed + stack.effects.reduce((sum, effect) => {
    if (effect.kind === "haste") return sum + effect.value;
    if (effect.kind === "slow") return sum - effect.value;
    return sum;
  }, 0));
}

export function reachableHexes(state: BattleState, stack: StackState): Hex[] {
  const speed = effectiveSpeed(stack);
  const unit = CREATURES[stack.creatureId]!;
  const occupied = new Set(state.stacks.filter((other) => other.count > 0 && other.id !== stack.id).map((other) => hexKey(other.position)));

  if (unit.traits.includes("flying")) {
    const result: Hex[] = [];
    for (let y = 0; y < BOARD_ROWS; y += 1) {
      for (let x = 0; x < BOARD_COLS; x += 1) {
        const hex = { x, y };
        if (!occupied.has(hexKey(hex)) && hexDistance(stack.position, hex) <= speed && !sameHex(stack.position, hex)) result.push(hex);
      }
    }
    return result;
  }

  const visited = new Map<string, number>([[hexKey(stack.position), 0]]);
  const queue: Hex[] = [stack.position];
  while (queue.length > 0) {
    const current = queue.shift()!;
    const distance = visited.get(hexKey(current))!;
    if (distance >= speed) continue;
    for (const next of neighbors(current)) {
      const key = hexKey(next);
      if (occupied.has(key) || visited.has(key)) continue;
      visited.set(key, distance + 1);
      queue.push(next);
    }
  }
  visited.delete(hexKey(stack.position));
  return Array.from(visited.keys()).map((key) => {
    const [x, y] = key.split(":").map(Number);
    return { x: x!, y: y! };
  });
}

export function findAttackPosition(state: BattleState, attacker: StackState, target: StackState): Hex | null {
  if (hexDistance(attacker.position, target.position) === 1) return attacker.position;
  const reachable = reachableHexes(state, attacker);
  return reachable
    .filter((hex) => hexDistance(hex, target.position) === 1)
    .sort((a, b) => hexDistance(attacker.position, a) - hexDistance(attacker.position, b) || a.y - b.y || a.x - b.x)[0] ?? null;
}
