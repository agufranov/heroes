import { useEffect, useState, type CSSProperties } from "react";
import { CREATURES, type FactionId } from "@ironbound/game";
import dawnSheet from "../assets/units/dawn.webp";
import emberSheet from "../assets/units/ember.webp";
import forgeSheet from "../assets/units/forge.webp";
import graveSheet from "../assets/units/grave.webp";
import groveSheet from "../assets/units/grove.webp";
import tideSheet from "../assets/units/tide.webp";

const FACTION_SHEETS = {
  dawn: dawnSheet,
  grove: groveSheet,
  ember: emberSheet,
  grave: graveSheet,
  forge: forgeSheet,
  tide: tideSheet,
} satisfies Record<FactionId, string>;

const TIER_POSITIONS = {
  1: "0% center",
  2: "33.333333% center",
  3: "66.666667% center",
  4: "100% center",
} as const;

const LEFT_FACING_SOURCE_ART = new Set(["dawn-griffin"]);

type SheetStatus = "loaded" | "error";

const sheetStatuses = new Map<string, SheetStatus>();
const sheetRequests = new Map<string, Promise<SheetStatus>>();

function loadSheet(source: string): Promise<SheetStatus> {
  const settled = sheetStatuses.get(source);
  if (settled) return Promise.resolve(settled);

  const pending = sheetRequests.get(source);
  if (pending) return pending;

  const request = new Promise<SheetStatus>((resolve) => {
    const image = new Image();
    image.onload = () => {
      sheetStatuses.set(source, "loaded");
      sheetRequests.delete(source);
      resolve("loaded");
    };
    image.onerror = () => {
      sheetStatuses.set(source, "error");
      sheetRequests.delete(source);
      resolve("error");
    };
    image.src = source;
  });

  sheetRequests.set(source, request);
  return request;
}

export type UnitSpriteVariant = "field" | "medallion" | "compact" | "roster";
export type UnitSpriteFacing = "left" | "right";

interface UnitSpriteProps {
  creatureId: string;
  variant: UnitSpriteVariant;
  facing?: UnitSpriteFacing;
  className?: string;
}

type SpriteProperties = CSSProperties & {
  "--sprite-sheet": string;
  "--sprite-position": string;
};

export function UnitSprite({ creatureId, variant, facing = "right", className = "" }: UnitSpriteProps) {
  const unit = CREATURES[creatureId];
  const sheet = unit ? FACTION_SHEETS[unit.faction] : undefined;
  const [, refresh] = useState(0);

  useEffect(() => {
    if (!sheet || sheetStatuses.has(sheet)) return;

    let mounted = true;
    void loadSheet(sheet).then(() => {
      if (mounted) refresh((value) => value + 1);
    });
    return () => { mounted = false; };
  }, [sheet]);

  const status = sheet ? sheetStatuses.get(sheet) : "error";
  const renderedFacing = LEFT_FACING_SOURCE_ART.has(creatureId)
    ? facing === "left" ? "right" : "left"
    : facing;
  const spriteStyle: SpriteProperties | undefined = sheet && unit
    ? {
        "--sprite-sheet": `url("${sheet}")`,
        "--sprite-position": TIER_POSITIONS[unit.tier],
      }
    : undefined;
  const classes = [
    "unit-sprite",
    `unit-sprite--${variant}`,
    `is-facing-${renderedFacing}`,
    status === "loaded" ? "is-loaded" : "is-fallback",
    status === "error" ? "is-error" : "",
    className,
  ].filter(Boolean).join(" ");

  return (
    <span className={classes} style={spriteStyle} aria-hidden="true">
      <span className="unit-sprite__art" />
      <span className="unit-sprite__fallback">{unit?.glyph ?? "?"}</span>
    </span>
  );
}
