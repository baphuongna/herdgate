/*
 * "Worth a look" rows, built from what this page really knows (blueprint §13.6; the layout is learned from
 * `screens/agent-usage/index.tsx:917–1003`, which lists spikes, jumps and budgets running out).
 *
 * Herdview has no spend spikes or budgets, so the same shape is filled with the things a person running panes
 * actually has to look at, in the order they cost the most attention:
 *   1. a pane Herdr could not restore — `critical`, that work is gone until someone looks;
 *   2. a pane that needs an answer — `warning`, it is stopped until someone answers;
 *   3. a machine the fleet's own read does not call online — `warning` when it reported being away, `note`
 *      when it reported no state at all (a machine nothing was heard from is not the same fact as a machine
 *      that said it is away);
 *   4. a notice the backend raised — `note`.
 *
 * The kind union lives here, not in the recipe: the kit imports it (as `Row.tsx` already imports the pane
 * lanes), so `lib` never reaches into `components` and the rows stay testable without a DOM.
 *
 * `critical` > `warning` > `note`, newest first inside each kind. Two things are deliberately NOT here: a
 * "everything is fine" row (a good badge is the caller's to draw, never an invented entry), and a count of
 * panes that are working — those are the counters above, and a second place saying "3 running" is noise.
 */
import { displayTitle, type Terminal, type TerminalMeta } from "../model.ts";
import type { InsightNotice } from "./insights-map.ts";

/** What kind of thing a row is — the recipe's mark and badge colour follow it, never the text alone. */
export type WorthKind = "critical" | "warning" | "note" | "good" | "unknown";

/** A machine as the fleet's own read reports it — only the fields this module reads. */
export interface WorthMachine {
  id: string;
  name: string;
  /** The backend's own word for its state; absent when it reported none */
  state?: string;
}

export interface WorthInput {
  terminals: readonly Terminal[];
  metaByKey: Readonly<Record<string, TerminalMeta>>;
  /** Pane id → why Herdr could not restore it */
  restoreErrors: Readonly<Record<string, string>>;
  notices: readonly InsightNotice[];
  machines: readonly WorthMachine[];
  /** The herdr-core inventory is confirmed; unconfirmed machines are not judged either way */
  machinesKnown: boolean;
  /** Pane key → its host's name, for the second line; absent with one host */
  where?: (key: string) => string | undefined;
  now: number;
  /** The words this module cannot own (a pane waiting with no message of its own) */
  tr: (key: "kit.worth.waiting") => string;
}

/**
 * A row plus the pane it names, so the caller can wire the one action. The module never decides what a
 * button does: a row with no `paneKey` is information, and the screen draws no action for it.
 */
/** Where the row came from. A screen that already lists one of these sources itself filters it out here,
 * rather than showing the same fact twice on one page. */
export type WorthSource = "restore" | "waiting" | "machine" | "notice";

export interface WorthEntry {
  id: string;
  kind: WorthKind;
  source: WorthSource;
  /** The line: what happened, in the screen's language */
  line: string;
  /** Where it happened — a pane, a host, a machine's word for its own state */
  detail?: string;
  /** A short count or state word; the recipe draws the kind's word when this is absent */
  badge?: string;
  /** The pane this row is about, when it is about one */
  paneKey?: string;
}

const KIND_ORDER: Record<WorthKind, number> = { critical: 0, warning: 1, note: 2, good: 3, unknown: 4 };

/**
 * The one ranking rule: what costs the most to ignore first, and inside a kind the newest first. Exported
 * because Milestones builds its rows from the milestone wire (not from `worthRows`) and must rank them the
 * same way — two tabs of one view that order the same fact differently is a bug a reader cannot see the
 * reason for.
 */
export function compareWorth(a: { kind: WorthKind; at: number }, b: { kind: WorthKind; at: number }): number {
  return KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || b.at - a.at;
}

/** Same test the fleet's own avatars use: the two words that mean "reachable". */
const reachable = (state: string | undefined): boolean => state === "online" || state === "connected";
const reportsNothing = (state: string | undefined): boolean => state == null || state === "";

export function worthRows(input: WorthInput): WorthEntry[] {
  const { terminals, metaByKey, restoreErrors, notices, machines, machinesKnown, where, now, tr } = input;
  const byId = new Map(terminals.map((terminal) => [terminal.id, terminal]));
  const rows: (WorthEntry & { at: number })[] = [];

  for (const [paneId, reason] of Object.entries(restoreErrors)) {
    const terminal = byId.get(paneId);
    // A pane Herdr names in its own restore error is not always in this snapshot: then the row states the
    // reason and names no pane, and offers no action it could not carry out.
    rows.push({
      id: `restore-${paneId}`,
      kind: "critical",
      source: "restore",
      line: reason,
      ...(terminal ? { detail: hostLine(displayTitle(terminal, metaByKey[terminal.key]), terminal.key, where), paneKey: terminal.key } : {}),
      at: now,
    });
  }

  for (const terminal of terminals) {
    if (terminal.status?.state !== "blocked") continue;
    rows.push({
      id: `blocked-${terminal.key}`,
      kind: "warning",
      source: "waiting",
      line: terminal.status.msg?.trim() || tr("kit.worth.waiting"),
      detail: hostLine(displayTitle(terminal, metaByKey[terminal.key]), terminal.key, where),
      paneKey: terminal.key,
      at: now,
    });
  }

  if (machinesKnown) {
    for (const machine of machines) {
      if (reachable(machine.state)) continue;
      rows.push({
        id: `machine-${machine.id}`,
        kind: reportsNothing(machine.state) ? "note" : "warning",
        source: "machine",
        line: machine.name,
        ...(reportsNothing(machine.state) ? {} : { detail: machine.state }),
        at: now,
      });
    }
  }

  for (const notice of notices) {
    rows.push({
      id: `notice-${notice.id}`,
      kind: "note",
      source: "notice",
      line: notice.title,
      detail: notice.text,
      ...(notice.terminalKey === undefined ? {} : { paneKey: notice.terminalKey }),
      at: notice.at,
    });
  }

  rows.sort(compareWorth);
  return rows.map(({ at: _at, ...row }) => row);
}

/** "pi-worker · Second TUI" — the host only while more than one is connected. */
function hostLine(name: string, key: string, where: WorthInput["where"]): string {
  const host = where?.(key);
  return host === undefined ? name : `${name} · ${host}`;
}

/**
 * A milestone's own status, as a finding — or `null` when the status says the row is fine.
 *
 * The words are Herdr's, not invented: a `verify` that failed lost a suite, a `verdict` that rejected lost the
 * work, and those two are the `critical` pair because each one ended a run badly. `partial` and `defer` are
 * `warning`: something is unfinished, not wrong. Anything else (verified, accept, open, a release step that
 * passed, a status this build does not know) is not a finding — a row that lists everything is not a finding.
 */
export function milestoneFinding(status: string | null): WorthKind | null {
  const word = (status ?? "").trim().toLowerCase();
  if (word === "failed" || word === "reject") return "critical";
  if (word === "partial" || word === "defer" || word === "need evidence") return "warning";
  return null;
}
