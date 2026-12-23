// A color mark a person gives an agent, to find it again, drawn as a soft wash behind its row.
// Adapted from ray-sidebar's agent-color.js (MIT, Copyright (c) 2026 speardragon).
// Kept in shared "agent.colors": { [terminal address]: "#rrggbb" }. An address no longer running is
// dropped the next time one is set. The same file is in mark-agents-unread and spaces-sidebar
// (docs/check-shared.py): change both copies together.

import { shared, setShared, terminals } from "herdr";

export const KEY = "agent.colors";
// Eight fixed colors, readable on the dark and the light themes.
export const PALETTE = ["#EF4444", "#F97316", "#EAB308", "#22C55E", "#14B8A6", "#3B82F6", "#8B5CF6", "#EC4899"];
export const SWATCH = 22;
export const GAP = 8;
export const MENU = { width: 20 + PALETTE.length * SWATCH + (PALETTE.length - 1) * GAP, height: 112 };
const HEX = /^#[0-9a-f]{6}$/i;

export function colors() {
  const v = shared(KEY);
  return v && typeof v === "object" && !Array.isArray(v) ? v : {};
}

export const colorOf = (address) => {
  const c = colors()[address];
  return typeof c === "string" && HEX.test(c) ? c : null;
};

// Sets (or clears, with null) one agent's color. Addresses no longer running are dropped here.
export function setColor(address, color) {
  const live = new Set(terminals().map((x) => x.address));
  const rest = Object.fromEntries(Object.entries(colors())
    .filter(([a, c]) => live.has(a) && typeof c === "string" && HEX.test(c)));
  if (color && HEX.test(color)) rest[address] = color;
  else delete rest[address];
  setShared(KEY, rest);
}

// A soft wash of the color behind a row: stronger when focused or under the pointer. Overlay
// colors in this kit are eight-digit hex (the theme's own washes are written the same way).
export const tint = (color, strong = false) => (color ? `${color}${strong ? "47" : "26"}` : null);
