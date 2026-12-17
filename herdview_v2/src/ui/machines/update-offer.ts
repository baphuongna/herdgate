/*
 * The update offer's memory (learn-orca-paseo-4 ticket 06): pure rules over `s9.update.<host>.<agent>` =
 * `{ at, latest, dismissed[] }`. An offer shows only when the registry's latest is strictly newer than the
 * installed version (a downgrade or the same version never offers), that latest was not dismissed, and the
 * offer's day has passed (`now - at >= 24 h`). `remember` stamps a day's check (keeping the dismissed list);
 * `dismiss` adds the version to the list so "Not now" hides that version and only that version.
 */
import { isNewer } from "../../lib/protocol/agent-cli.ts";
import type { AgentName } from "../../lib/protocol/agent-cli.ts";

export const UPDATE_OFFER_DAY_MS = 24 * 60 * 60 * 1000;

export interface UpdateMemory {
  /** When the agent was last checked/offered (client clock); 0 means never. */
  readonly at: number;
  /** The latest version the registry last answered, if any. */
  readonly latest: string | null;
  /** Versions dismissed with "Not now". */
  readonly dismissed: readonly string[];
}

export const EMPTY_MEMORY: UpdateMemory = { at: 0, latest: null, dismissed: [] };

/** The preference key of one agent on one host. */
export function memoryKey(hostId: string, agent: AgentName): string {
  return `s9.update.${hostId}.${agent}`;
}

type Row = { readonly [key: string]: unknown };
function rowOf(raw: unknown): Row | null {
  if (typeof raw !== "object") return null;
  if (raw === null || Array.isArray(raw)) return null;
  return raw as Row;
}
const secondsOf = (raw: unknown): number => (typeof raw === "number" && Number.isFinite(raw) && raw >= 0 ? raw : 0);

/** The stored memory through the door: a wrong shape is the empty memory, never a guess. */
export function parseMemory(raw: unknown): UpdateMemory {
  const row = rowOf(raw);
  if (row === null) return EMPTY_MEMORY;
  const at = secondsOf(row["at"]);
  const latest = typeof row["latest"] === "string" && row["latest"] !== "" ? row["latest"] : null;
  const kept = new Set<string>();
  if (Array.isArray(row["dismissed"])) {
    for (const item of row["dismissed"]) if (typeof item === "string" && item.length > 0) kept.add(item);
  }
  return { at, latest, dismissed: [...kept] };
}

export interface OfferInput {
  readonly installed: string | null;
  readonly latest: string | null;
  readonly memory: UpdateMemory;
  readonly now: number;
}

/** True only when a newer `latest` exists, was not dismissed, and the offer's 24 h have passed. */
export function shouldOffer({ installed, latest, memory, now }: OfferInput): boolean {
  if (!isNewer(latest, installed)) return false;
  if (latest === null || memory.dismissed.includes(latest)) return false;
  return now - memory.at >= UPDATE_OFFER_DAY_MS;
}

/** A check/offer happened now: stamp the time and keep what was dismissed. */
export function remember(memory: UpdateMemory, latest: string | null, now: number): UpdateMemory {
  return { at: now, latest, dismissed: memory.dismissed };
}

/** "Not now": that version never offers again; a newer version still can. */
export function dismiss(memory: UpdateMemory, latest: string): UpdateMemory {
  if (memory.dismissed.includes(latest)) return memory;
  return { ...memory, dismissed: [...memory.dismissed, latest] };
}
