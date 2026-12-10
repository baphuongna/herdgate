/*
 * The two directories the Machines view draws (UI rebuild, 10/12/2026 — learned from
 * `screens/integrations/index.tsx:29–36`): the saved pairings of the Gate in the connection dialog, and
 * the Herdr TUI's own SSH machines. Both are a tab plus a search over rows already in hand, so both are
 * pure functions here rather than rules buried in a component: the vendor's directory computes its rows
 * the same way (`filtering` + `matches`), and a screen that composes a directory should not own the
 * meaning of "Connected".
 *
 * What each function promises:
 * - `pairingsOf` — Connected means the pairing whose device is the connection in use, never "saved";
 *   the search matches the device, the host, the room id and the Gate, because those are the four words
 *   a person uses for a pairing. A pairing saved before the host's name was kept still matches its id.
 * - `herdrMachineState` — Herdr's own word (`machine status`) folded to one state, so nothing here
 *   guesses: `error` is "the check did not finish", which is not "reachable" and not "unreachable" either.
 * - `herdrMachinesShown` — a tab and a search over the label, the target and Herdr's own reason, so a
 *   pasted error message finds the machine it came from.
 */
import type { HerdrMachine } from "../protocol/herdr-machines.ts";

// ---------------------------------------------------------------- saved pairings

/** What a list needs about one saved pairing: metadata only, never the secret. */
export interface SavedPairing {
  id: string;
  /** The device's name, as it was paired */
  name: string;
  /** The host (room) it is paired to; `""` for an entry saved before the name was kept */
  roomName: string;
  roomId: string;
  scope: "read" | "act";
}

/** The three tabs of the directory: both states a pairing can be in, and one at a time. */
export const PAIRING_FILTERS = ["all", "connected", "available"] as const;
export type PairingFilter = (typeof PAIRING_FILTERS)[number];

/** The pairing in use, as the dialog knows it. */
export interface LivePairing {
  deviceId: string;
  gate: string;
}

/** True for the pairing whose device is the connection in use. */
export const pairingConnected = (pairing: SavedPairing, live: LivePairing | null): boolean =>
  live !== null && live.deviceId === pairing.id;

/**
 * The rows a tab and a search leave, the way the integrations directory computes them: the tab narrows
 * by state, the search matches the device, the host, the room and the Gate. Pure, so the rule is tested
 * without a browser.
 */
export function pairingsOf(input: {
  pairings: readonly SavedPairing[];
  filter: PairingFilter;
  query: string;
  live: LivePairing | null;
  gateHost: string;
}): SavedPairing[] {
  const { pairings, filter, query, live, gateHost } = input;
  const needle = query.trim().toLowerCase();
  return pairings.filter((pairing) => {
    const connected = pairingConnected(pairing, live);
    if (filter === "connected" && !connected) return false;
    if (filter === "available" && connected) return false;
    if (!needle) return true;
    return `${pairing.name} ${pairing.roomName} ${pairing.roomId} ${gateHost}`.toLowerCase().includes(needle);
  });
}

// ---------------------------------------------------------- the Herdr TUI's machines

/** Herdr's word for a machine, folded to one state: `error` is its own fact, not a weaker "unreachable". */
export type HerdrMachineState = "disabled" | "reachable" | "unreachable" | "failed" | "unchecked";

export const herdrMachineState = (machine: Pick<HerdrMachine, "enabled" | "status">): HerdrMachineState => {
  // A machine the user turned off is off whatever its last check said: Herdr does not dial it.
  if (!machine.enabled) return "disabled";
  if (machine.status === "reachable") return "reachable";
  if (machine.status === "unreachable") return "unreachable";
  if (machine.status === "error") return "failed";
  return "unchecked";
};

/** The tabs: the two states a person acts on, and both at once. */
export const HERDR_MACHINE_FILTERS = ["all", "reachable", "unreachable"] as const;
export type HerdrMachineFilter = (typeof HERDR_MACHINE_FILTERS)[number];

export function herdrMachinesShown(
  machines: readonly HerdrMachine[],
  filter: HerdrMachineFilter,
  query: string,
): HerdrMachine[] {
  const needle = query.trim().toLowerCase();
  return machines.filter((machine) => {
    const state = herdrMachineState(machine);
    if (filter === "reachable" && state !== "reachable") return false;
    // Not reachable is everything the check did not pass: refused, failed, off, or never checked.
    if (filter === "unreachable" && state === "reachable") return false;
    if (!needle) return true;
    return `${machine.label} ${machine.target} ${machine.error ?? ""}`.toLowerCase().includes(needle);
  });
}
