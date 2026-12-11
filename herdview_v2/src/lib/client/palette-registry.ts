/*
 * The command palette's registry (ticket 11). A screen's ticket exports its actions as an array and the shell
 * registers it, so the palette never imports a screen. Pure and DOM-free: node:test covers it.
 *
 *   registerPaletteActions("agents", agentsPaletteActions)   // → returns the function that removes them again
 *
 * A source is a named list (or a function returning one, read each time the palette opens, so an action can follow
 * state). Registering the same source name again replaces it. Words are i18n keys, never text: the palette translates.
 */
import type { MessageKey } from "../i18n.ts";

/** Palette sections, in the order the palette draws them. */
export const PALETTE_GROUPS = ["go", "pane", "agents", "machines", "settings", "app"] as const;
export type PaletteGroup = (typeof PALETTE_GROUPS)[number];

export interface PaletteAction {
  /** Unique across every source: `<area>.<verb>`, e.g. `agents.open`. */
  id: string;
  group: PaletteGroup;
  labelKey: MessageKey;
  /** Extra words that find it (already lower-case or not: matching ignores case). */
  keywords?: readonly string[];
  /** Shown beside the label, e.g. "Ctrl+1". */
  hint?: string;
  /** False hides the action right now (no host, read scope, …). Absent means shown. */
  when?: () => boolean;
  run: () => void;
}

export type PaletteSource = readonly PaletteAction[] | (() => readonly PaletteAction[]);

export interface RegisterOptions {
  /** Called with the id of an action dropped because an earlier source already owns it. */
  onDuplicate?: (id: string) => void;
}

const sources = new Map<string, { source: PaletteSource; options: RegisterOptions }>();
const listeners = new Set<() => void>();

const announce = (): void => { for (const listener of [...listeners]) listener(); };

/** Adds (or replaces) a named source. Returns the function that removes exactly this registration. */
export function registerPaletteActions(name: string, source: PaletteSource, options: RegisterOptions = {}): () => void {
  const entry = { source, options };
  sources.set(name, entry);
  announce();
  return () => {
    if (sources.get(name) !== entry) return; // replaced since, or already removed: not this caller's to remove
    sources.delete(name);
    announce();
  };
}

/** Drops every source (a test, or a full reset). */
export function clearPaletteSources(): void {
  sources.clear();
  announce();
}

export function subscribePalette(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function actionsOf(source: PaletteSource): readonly PaletteAction[] {
  try {
    return typeof source === "function" ? source() : source;
  } catch {
    return []; // one broken source must not empty the palette
  }
}

function applies(action: PaletteAction): boolean {
  try {
    return action.when === undefined || action.when();
  } catch {
    return false;
  }
}

/** Everything that applies now: group order first, then registration order. First owner of an id wins. */
export function listPaletteActions(): PaletteAction[] {
  const seen = new Set<string>();
  const out: PaletteAction[] = [];
  for (const { source, options } of sources.values()) {
    for (const action of actionsOf(source)) {
      if (seen.has(action.id)) {
        options.onDuplicate?.(action.id);
        continue;
      }
      seen.add(action.id);
      if (applies(action)) out.push(action);
    }
  }
  const rank = (action: PaletteAction): number => PALETTE_GROUPS.indexOf(action.group);
  return out
    .map((action, index) => ({ action, index }))
    .sort((a, b) => rank(a.action) - rank(b.action) || a.index - b.index)
    .map(({ action }) => action);
}

/** The palette's own filter: every word of the query must appear in the label or a keyword. */
export function filterPaletteActions(actions: readonly PaletteAction[], query: string, t: (key: MessageKey) => string): PaletteAction[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...actions];
  return actions.filter((action) => {
    const haystack = [t(action.labelKey), ...(action.keywords ?? [])].join(" ").toLowerCase();
    return words.every((word) => haystack.includes(word));
  });
}
