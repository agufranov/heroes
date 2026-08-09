import { describe, expect, it } from "vitest";
import { ARMIES, applyCommand, armyPower, createBattle, getReachableHexes } from "../src";

describe("deterministic battle engine", () => {
  it("creates a balanced battle with an active stack", () => {
    const state = createBattle({ blueArmyId: ARMIES[0]!.id, redArmyId: ARMIES[1]!.id, seed: 42 });
    expect(state.stacks).toHaveLength(8);
    expect(state.activeStackId).toBeTruthy();
    expect(state.revision).toBe(0);
  });

  it("keeps every predefined army inside a one-percent power corridor", () => {
    const powers = ARMIES.map(armyPower);
    expect(Math.max(...powers) / Math.min(...powers)).toBeLessThanOrEqual(1.01);
  });

  it("rejects a command from the wrong side without changing state", () => {
    const state = createBattle({ blueArmyId: ARMIES[0]!.id, redArmyId: ARMIES[1]!.id, seed: 42 });
    const active = state.stacks.find((stack) => stack.id === state.activeStackId)!;
    const wrongSide = active.side === "blue" ? "red" : "blue";
    const result = applyCommand(state, wrongSide, { type: "DEFEND", stackId: active.id });
    expect(result.ok).toBe(false);
    expect(result.state).toBe(state);
    expect(state.revision).toBe(0);
  });

  it("does not let the waiting hero cast during the opponent turn", () => {
    const state = createBattle({ blueArmyId: "dawn-vanguard", redArmyId: "ember-host", seed: 11 });
    const acting = state.stacks.find((stack) => stack.id === state.activeStackId)!;
    const waitingSide = acting.side === "blue" ? "red" : "blue";
    const target = state.stacks.find((stack) => stack.side !== waitingSide)!;
    const spellId = state.players[waitingSide].spellbook.find((id) => id === "fire-lance") ?? state.players[waitingSide].spellbook[0]!;
    const result = applyCommand(state, waitingSide, { type: "CAST", spellId, targetStackId: target.id, targetHex: target.position });
    expect(result.ok).toBe(false);
    expect(result.code).toBe("NOT_YOUR_TURN");
    expect(state.players[waitingSide].mana).toBe(state.players[waitingSide].maxMana);
  });

  it("resolves the same command and seed identically", () => {
    const first = createBattle({ blueArmyId: "ember-host", redArmyId: "dawn-vanguard", seed: 1977 });
    const second = createBattle({ blueArmyId: "ember-host", redArmyId: "dawn-vanguard", seed: 1977 });
    const stack = first.stacks.find((item) => item.id === first.activeStackId)!;
    const command = { type: "DEFEND" as const, stackId: stack.id };
    expect(applyCommand(first, stack.side, command)).toEqual(applyCommand(second, stack.side, command));
  });

  it("never returns occupied cells as reachable", () => {
    const state = createBattle({ blueArmyId: "dawn-vanguard", redArmyId: "grove-covenant" });
    const stack = state.stacks.find((item) => item.id === state.activeStackId)!;
    const occupied = new Set(state.stacks.filter((item) => item.id !== stack.id).map((item) => `${item.position.x}:${item.position.y}`));
    expect(getReachableHexes(state, stack.id).every((hex) => !occupied.has(`${hex.x}:${hex.y}`))).toBe(true);
  });
});
