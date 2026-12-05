/*
 * In-app alerts for the Agents view (F28) and the optional chime (F29).
 *
 * An alert comes from two confirmed sources only: the session's own `blocked` notices (raised by
 * `session.ts` when a current snapshot reports a pane as waiting) and a state edge this page watched
 * in `agent-clock` (a row that reached `blocked`, `done` or left the inventory). Nothing is read from
 * terminal output.
 *
 * Which alerts show is a per-device preference (`s4.alertKinds`, an array of kinds); muting a row is
 * S5's `s5.muted` pref (a list of terminal keys), read here so the two slices never edit one file. A
 * webhook would need a CSP change in `server/*` (`connect-src` is `'self'` plus the origin's wss), so
 * this module deliberately has no network code: see the S4 report.
 */

import type { MessageKey } from "../i18n.ts";
import { LANE_WORD_KEY } from "./pane-lane.ts";

export const ALERT_KINDS = ["blocked", "done", "ended"] as const;
export type AlertKind = (typeof ALERT_KINDS)[number];

/**
 * The message key of each kind's word (§9.1, D05: the pane lanes' own words — "Needs you", "Finished";
 * "Pane ended" is an event, not a state). Only the key lives here — this module has no language; the
 * chip and the Options menu translate it.
 */
export const ALERT_WORD_KEY: Record<AlertKind, MessageKey> = {
  blocked: LANE_WORD_KEY.waiting,
  done: LANE_WORD_KEY.done,
  ended: "agents4.alert.ended",
};

export interface Alert {
  id: string;
  kind: AlertKind;
  terminalKey: string;
  title: string;
  at: number;
}

export interface AlertState {
  /** This page's clock at the last snapshot it was given. */
  at: number | null;
  rows: Record<string, { state: string; title: string; backend: string }>;
  alerts: Alert[];
}

export interface AlertTerminal {
  key: string;
  backend: string;
  title: string;
  state: string | null;
}

export interface AlertNotice {
  terminalKey?: string;
  title: string;
  at: number;
  badge: string;
}

export interface AlertInput {
  at: number | null;
  terminals: readonly AlertTerminal[];
  inventory: Readonly<Record<string, string>>;
  notices: readonly AlertNotice[];
}

/** Cap: the chips are a glance, not a log. */
export const MAX_ALERTS = 6;

export const emptyAlerts = (): AlertState => ({ at: null, rows: {}, alerts: [] });

/** The kinds a stored preference names, in the documented order; unknown words are dropped. */
export function parseAlertKinds(stored: readonly string[]): AlertKind[] {
  return ALERT_KINDS.filter((kind) => stored.includes(kind));
}

/** One step: edges this page watched since the last snapshot become alerts. */
export function advanceAlerts(prev: AlertState, input: AlertInput, now: number): AlertState {
  if (input.at === null) return prev;
  const fresh: Alert[] = [];
  const rows: Record<string, { state: string; title: string; backend: string }> = {};
  for (const terminal of input.terminals) {
    const state = terminal.state ?? "unknown";
    // Only a current snapshot may move what is known: a re-checking source keeps the last word it
    // confirmed, so an edge is raised once, by the read that confirms it.
    if (input.inventory[terminal.backend] !== "current") {
      const known = prev.rows[terminal.key];
      if (known !== undefined) rows[terminal.key] = known;
      continue;
    }
    rows[terminal.key] = { state, title: terminal.title, backend: terminal.backend };
    const before = prev.rows[terminal.key];
    if (before === undefined || before.state === state) continue;
    const blocked = state === "blocked";
    const done = state === "done" && before.state !== "blocked";
    if (!blocked && !done) continue;
    fresh.push({
      id: `${terminal.key}:${state}:${now}`,
      kind: blocked ? "blocked" : "done",
      terminalKey: terminal.key,
      title: terminal.title,
      at: now,
    });
  }
  // A row that left a current inventory was closed or removed: that ends a pane, it does not finish a turn.
  for (const [key, before] of Object.entries(prev.rows)) {
    if (key in rows) continue;
    // Only a source that answered this time can say a pane it once listed is gone.
    if (input.inventory[before.backend] !== "current") continue;
    fresh.push({ id: `${key}:ended:${now}`, kind: "ended", terminalKey: key, title: before.title, at: now });
  }
  // The session's own notices are already de-duplicated by id; the newest of them lead.
  for (const notice of input.notices) {
    if (!notice.terminalKey) continue;
    if (fresh.some((alert) => alert.terminalKey === notice.terminalKey && alert.kind === "blocked")) continue;
    fresh.push({ id: `notice:${notice.terminalKey}:${notice.at}`, kind: "blocked", terminalKey: notice.terminalKey, title: notice.title, at: notice.at });
  }
  // One chip per pane and kind: the chips are a glance at what needs a person, not a log.
  const seenChip = new Set<string>();
  const alerts = [...fresh, ...prev.alerts]
    .sort((a, b) => b.at - a.at)
    .filter((alert) => {
      const chip = `${alert.terminalKey}:${alert.kind}`;
      if (seenChip.has(chip)) return false;
      seenChip.add(chip);
      return true;
    })
    .slice(0, MAX_ALERTS);
  return { at: now, rows, alerts };
}

/** The alerts this device should show: the chosen kinds, and no muted row. */
export function shownAlerts(state: AlertState, kinds: readonly AlertKind[], muted: readonly string[]): Alert[] {
  return state.alerts.filter((alert) => kinds.includes(alert.kind) && !muted.includes(alert.terminalKey));
}

export function dismissAlert(state: AlertState, id: string): AlertState {
  return { ...state, alerts: state.alerts.filter((alert) => alert.id !== id) };
}

// ---- the chime (F29) ----

type SoundKind = "blocked" | "done";

const NOTES: Record<SoundKind, readonly number[]> = { blocked: [660, 880], done: [880, 660] };

let audio: AudioContext | null = null;

function contextClass(): typeof AudioContext | undefined {
  return globalThis.AudioContext ?? (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
}

/**
 * A browser only plays audio after a gesture, so the context is created and resumed from one. Until
 * then a chime is skipped, never queued to sound late.
 */
export async function unlockSound(): Promise<boolean> {
  const Context = contextClass();
  if (!Context) return false;
  if (!audio || audio.state === "closed") audio = new Context();
  if (audio.state !== "running") {
    try {
      await audio.resume();
    } catch {
      return false;
    }
  }
  return audio.state === "running";
}

export function soundReady(): boolean {
  return audio?.state === "running";
}

/** A short two-note chime for the newest alert; silent unless the context was unlocked. */
export function chime(kind: AlertKind): boolean {
  const playing = audio;
  if (playing?.state !== "running") return false;
  const notes = NOTES[kind === "blocked" ? "blocked" : "done"];
  notes.forEach((frequency, index) => {
    const at = playing.currentTime + index * 0.16;
    const osc = playing.createOscillator();
    const gain = playing.createGain();
    osc.type = "sine";
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.25, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.28);
    osc.connect(gain).connect(playing.destination);
    osc.start(at);
    osc.stop(at + 0.3);
  });
  return true;
}
