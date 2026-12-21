/*
 * The app-wide notifier (blueprint §13.5, Settings → Notifications): which events this device is
 * told about outside the Agents view, as an OS notification and/or the chime.
 *
 * Two confirmed sources only, the same rule as alerts.ts:
 *   - `waiting`: a pane a *current* snapshot reports as `blocked` that was not blocked before;
 *   - `disconnected`: the transport staying `reconnecting` / `offline` for the grace period after
 *     leaving `online`.
 * The first snapshot only learns (a pane already waiting on load is not news), a re-checking source
 * keeps what it knew, and a muted pane (S5 `s5.muted`) never notifies.
 *
 * `error` has a switch in Settings but no source yet: neither backend reports a failed agent.
 * UI-only (core later): when a status carries an error, add the edge here.
 *
 * Pure and DOM-free so node:test covers it; the delivery lives in components/useNotifier.ts.
 */
import { isQuietNow } from "./settings-data.ts";
import { hostFingerprint } from "./host-fingerprint.ts";

export type NotifyKind = "waiting" | "disconnected";

export interface NotifyEvent {
  id: string;
  kind: NotifyKind;
  /** The pane's title for `waiting`; empty for a connection event. */
  title: string;
  terminalKey?: string;
}

export interface NotifyPrefs {
  os: boolean;
  sound: boolean;
  waiting: boolean;
  error: boolean;
  disconnected: boolean;
  quiet: boolean;
  quietStart: string;
  quietEnd: string;
}

export interface WatchInput {
  status: string;
  inventory: Readonly<Record<string, string>>;
  terminals: readonly { key: string; backend: string; title: string; state: string | null }[];
  muted: readonly string[];
}

/** A drop must last this long before it becomes an OS note; most retries succeed within a second or two. */
export const DISCONNECTED_GRACE_MS = 5_000;

export interface Watch {
  /** False until the first step: that one only learns. */
  primed: boolean;
  status: string;
  /** Last confirmed state per pane key. */
  states: Record<string, string>;
  /** When the host left `online` for a dropped status, or null while it is not in a drop. */
  downSince: number | null;
  /** True once the current drop was announced, so a long outage stays one note. */
  downAnnounced: boolean;
}

export const emptyWatch = (): Watch => ({ primed: false, status: "idle", states: {}, downSince: null, downAnnounced: false });

const DROPPED = new Set(["reconnecting", "offline"]);

/** One snapshot: the new watch, the edges it confirmed, and how long until a pending drop is due. */
export function watchStep(prev: Watch, input: WatchInput, now = Date.now()): { watch: Watch; events: NotifyEvent[]; retryIn?: number } {
  const events: NotifyEvent[] = [];
  const states: Record<string, string> = {};
  for (const pane of input.terminals) {
    const state = pane.state ?? "unknown";
    const known = prev.states[pane.key];
    // Only a current read may move what is known (alerts.ts rule): a stale source keeps its word.
    if (input.inventory[pane.backend] !== "current") {
      if (known !== undefined) states[pane.key] = known;
      continue;
    }
    states[pane.key] = state;
    if (!prev.primed || state !== "blocked" || known === "blocked") continue;
    if (input.muted.includes(pane.key)) continue;
    events.push({ id: `waiting:${pane.key}:${now}`, kind: "waiting", title: pane.title, terminalKey: pane.key });
  }

  let downSince = prev.downSince;
  let downAnnounced = prev.downAnnounced;
  if (input.status === "online") {
    downSince = null;
    downAnnounced = false;
  } else if (prev.primed && prev.status === "online" && DROPPED.has(input.status)) {
    downSince = now;
    downAnnounced = false;
  } else if (DROPPED.has(input.status) && downSince !== null && !downAnnounced && now - downSince >= DISCONNECTED_GRACE_MS) {
    events.push({ id: `disconnected:${now}`, kind: "disconnected", title: "" });
    downAnnounced = true;
  }
  const retryIn = DROPPED.has(input.status) && downSince !== null && !downAnnounced
    ? Math.max(0, DISCONNECTED_GRACE_MS - (now - downSince))
    : undefined;
  return { watch: { primed: true, status: input.status, states, downSince, downAnnounced }, events, retryIn };
}

/** The events this device wants now: its switches, outside quiet hours, with somewhere to go. */
/** What the server's `attention.notify` carries (adapter/attention-watch.ts); anything else is ignored. */
export interface AttentionNotify {
  readonly paneKey: string;
  readonly reason: "waiting" | "finished";
  readonly entry: string | null;
  readonly title: string;
  readonly body: string;
  readonly shouldNotify: boolean;
}

/** The message when it is the shape, else null (untrusted: it came over a socket). */
export function parseAttentionNotify(data: unknown): AttentionNotify | null {
  if (typeof data !== "object" || data === null) return null;
  const raw = data as Record<string, unknown>;
  const paneKey = typeof raw["paneKey"] === "string" && raw["paneKey"].length >= 1 && raw["paneKey"].length <= 200 ? raw["paneKey"] : null;
  if (paneKey === null) return null;
  const reason = raw["reason"] === "waiting" || raw["reason"] === "finished" ? raw["reason"] : null;
  if (reason === null) return null;
  const text = (field: unknown, max: number): string => (typeof field === "string" ? field.slice(0, max) : "");
  return {
    paneKey,
    reason,
    entry: typeof raw["entry"] === "string" && raw["entry"] ? raw["entry"].slice(0, 200) : null,
    title: text(raw["title"], 200),
    body: text(raw["body"], 300),
    shouldNotify: raw["shouldNotify"] === true,
  };
}

export function deliverable(events: readonly NotifyEvent[], prefs: NotifyPrefs, date: Date): NotifyEvent[] {
  if (!prefs.os && !prefs.sound) return [];
  if (prefs.quiet && isQuietNow(prefs.quietStart, prefs.quietEnd, date)) return [];
  return events.filter((event) => (event.kind === "waiting" ? prefs.waiting : prefs.disconnected));
}

/**
 * The OS notification's `tag`: repeats for one pane fold into one notification instead of a
 * stack, so it names the host too (D01) — two hosts of the fleet hold panes with the same key
 * (`tui:w8:p1` on a laptop and on its desk), and they are two panes, not one.
 */
export function notificationTag(hostId: string, event: { kind: NotifyKind; terminalKey?: string }): string {
  return `${hostFingerprint(hostId)}|${event.terminalKey || event.kind}`;
}
