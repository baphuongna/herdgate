/* Shared by the terminal views and the composer: draft bookkeeping, quick keys, error text. */

export type SendMode = "agent" | "shell";

export const QUICK_KEYS: readonly { label: string; keys: string[] }[] = [
  { label: "Enter", keys: ["Enter"] },
  { label: "Esc", keys: ["Escape"] },
  { label: "Tab", keys: ["Tab"] },
  { label: "↑", keys: ["Up"] },
  { label: "↓", keys: ["Down"] },
  { label: "Ctrl+C", keys: ["ctrl+c"] },
];
export const EXTRA_KEYS = [
  { label: "←", keys: ["Left"] }, { label: "→", keys: ["Right"] },
  { label: "Home", keys: ["Home"] }, { label: "End", keys: ["End"] },
  { label: "PgUp", keys: ["PageUp"] }, { label: "PgDn", keys: ["PageDown"] },
  { label: "Backspace", keys: ["Backspace"] }, { label: "Delete", keys: ["Delete"] },
  { label: "Ctrl+D", keys: ["ctrl+d"] }, { label: "Ctrl+L", keys: ["ctrl+l"] },
];
export type Drafts = { values: Map<string, string>; pending: Map<string, "draft" | "keys">; changed(): void };

export const errorText = (error: unknown): string => error instanceof Error ? error.message : String(error);
