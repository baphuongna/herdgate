/*
 * S6c (E06/E10): pure helpers for herdr-core's own machine management — building `machine.*`
 * params and comparing host identity. No socket, no React, so the tests run them directly.
 *
 * Facts come from hc 0.1.21's schema (`/tmp/s6b-hc-schema.json`), checked 01/12:
 *   machine.add{name?, session?, target?, temporary?, via?} → Machine
 *   machine.list{} → { machines: MachineView[] }
 *   machine.connect{machine} → MachineView
 *   machine.rename{machine, new_name} → Machine
 *   machine.rm{machine} → { removed }
 * A MachineView carries host, id, name, session, since_ms, state (connecting | connected |
 * needs_login | unreachable), target, temporary, version, via, why, keeps_running_after_logout,
 * logout_linger_user. There is no CPU/RAM/disk and no fingerprint: identity is what hc itself
 * reports (host, hc version, permanent id) — the UI says so instead of inventing one.
 */

/** One hc machine, as `machine.list` and the add/connect/rename results show it. */
export interface HcMachineView {
  /** What this core calls it: `rohan` in `rohan/t7`. */
  name: string;
  /** How ssh (or `via`) reaches it: `can@10.0.0.7:2222`. */
  target: string;
  /** The other core's permanent id — the stable identity across renames. */
  id: string;
  /** What that core calls itself (its hostname). */
  host: string;
  /** Its hc version when last seen. */
  version: string;
  /** connecting | connected | needs_login | unreachable — only ever hc's own word. */
  state: string;
  /** The hc session there (null: its default). */
  session: string | null;
  /** Since when it is not connected (ms since the epoch); null while connected. */
  sinceMs: number | null;
  /** Marked short-lived (a sandbox for a task). */
  temporary: boolean;
  /** `target` is a command, not an ssh target. */
  via: boolean;
  /** Why it is not connected, when hc says. */
  why: string | null;
  /** Last observed systemd logout protection; null for old or unsupported cores. */
  keepsRunningAfterLogout: boolean | null;
  /** Remote account for `loginctl enable-linger`, when applicable. */
  logoutLingerUser: string | null;
}

const str = (value: unknown): string | null => (typeof value === "string" && value.length > 0 ? value : null);
const bool = (value: unknown): boolean | null => (typeof value === "boolean" ? value : null);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** One MachineView from hc's raw answer, or null when hc did not name the required fields. */
export function parseMachine(value: unknown): HcMachineView | null {
  if (!isRecord(value)) return null;
  const name = str(value["name"]);
  const target = str(value["target"]);
  const id = str(value["id"]);
  const host = str(value["host"]);
  const version = str(value["version"]);
  // `machine.add`/`rename` answer a Machine (no `state`); only `machine.list`/`connect` carry one.
  // A present-but-empty state is not a word hc uses, so the row is dropped rather than repaired.
  const state = value["state"] === undefined ? "" : str(value["state"]);
  if (!name || !target || !id || !host || !version || state === null) return null;
  const since = typeof value["since_ms"] === "number" && Number.isFinite(value["since_ms"]) && value["since_ms"] >= 0 ? value["since_ms"] : null;
  return {
    name, target, id, host,
    version,
    state,
    session: str(value["session"]),
    sinceMs: since,
    temporary: value["temporary"] === true,
    via: value["via"] === true,
    why: str(value["why"]),
    keepsRunningAfterLogout: bool(value["keeps_running_after_logout"]),
    logoutLingerUser: str(value["logout_linger_user"]),
  };
}

/** `machine.list` → the rows hc named; anything malformed is dropped, never repaired. */
export function parseMachineList(result: unknown): HcMachineView[] {
  const rows = isRecord(result) && Array.isArray(result["machines"]) ? result["machines"] : [];
  const out: HcMachineView[] = [];
  for (const row of rows) {
    const machine = parseMachine(row);
    if (machine) out.push(machine);
  }
  return out;
}

/** The form's fields for `machine.add`; empty strings and `false` stay out of the params. */
export function addMachineParams(input: { name?: string; session?: string; target?: string; temporary?: boolean; via?: string } = {}): Record<string, unknown> {
  const name = input.name?.trim();
  const session = input.session?.trim();
  const target = input.target?.trim();
  const via = input.via?.trim();
  return {
    ...(name ? { name } : {}),
    ...(session ? { session } : {}),
    ...(target ? { target } : {}),
    ...(input.temporary ? { temporary: true } : {}),
    ...(via ? { via } : {}),
  };
}

/** `machine.connect`/`machine.rm` address the machine by its name here. */
export function machineParams(machine: string): Record<string, unknown> {
  return { machine: machine.trim() };
}

/** `machine.rename`: only this core's name for it changes; addresses with the old one stop working. */
export function renameMachineParams(machine: string, newName: string): Record<string, unknown> {
  return { machine: machine.trim(), new_name: newName.trim() };
}

/**
 * The identity facts hc actually reported. There is no fingerprint anywhere in hc 0.1.21's schema,
 * so this is all a viewer can confirm — and the UI must say exactly that, never imply more.
 */
export function identityFacts(machine: Pick<HcMachineView, "host" | "version" | "id">): string[] {
  return [`host ${machine.host}`, `hc version ${machine.version}`, `id ${machine.id}`];
}

/** The standing disclaimer the identity panel shows, word for word (no invented fingerprint). */
export const NO_FINGERPRINT_NOTE = "hc returns no fingerprint: identity is confirmed only by the host and hc version it reports.";

/**
 * The same machine across answers: the permanent `id` decides; a core that never sent one is
 * matched by its name here, and a mismatch is never folded away.
 */
export function sameMachine(a: Pick<HcMachineView, "id" | "name">, b: Pick<HcMachineView, "id" | "name">): boolean {
  if (a.id && b.id) return a.id === b.id;
  return a.name === b.name;
}

/** hc's own state words; anything else passes through untouched rather than being renamed. */
export function machineStateWord(state: string): string {
  switch (state) {
    case "connected": return "Connected";
    case "connecting": return "Connecting";
    case "needs_login": return "Needs login";
    case "unreachable": return "Unreachable";
    default: return state;
  }
}

/** "since …" for `since_ms` — when hc last failed to reach it; null while it is connected. */
export function sinceLine(sinceMs: number | null, now = Date.now()): string | null {
  if (sinceMs === null) return null;
  const minutes = Math.max(0, Math.floor((now - sinceMs) / 60_000));
  const when = new Date(sinceMs);
  const clock = Number.isNaN(when.getTime()) ? String(sinceMs) : when.toLocaleString();
  return minutes < 1 ? `not connected since just now` : `not connected since ${clock} (${minutes} min)`;
}

/** How hc reaches it: an ssh target, or a `via` command that runs a shell line there. */
export function targetLine(machine: Pick<HcMachineView, "target" | "via">): string {
  return machine.via ? `via command: ${machine.target}` : `ssh ${machine.target}`;
}
