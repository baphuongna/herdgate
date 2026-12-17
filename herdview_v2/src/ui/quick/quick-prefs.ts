import { getPref, setPref } from "../../lib/client/prefs";
import { parseQuickCommands, type QuickCommand } from "../../lib/protocol/quick-commands";

/** Phone open/closed state for the Quick row, shared across machines. */
export const QUICK_OPEN_PREF = "s9.quick.open";

export function quickListPrefKey(hostId: string): string {
  return `s9.quick.${hostId}`;
}

/** Decode one machine's stored list; a broken string scores as "no list", never as another host's rows. */
export function quickCommandsFromRaw(raw: string, hostId: string): QuickCommand[] {
  if (!raw) return [];
  let value: unknown;
  try { value = JSON.parse(raw); } catch { return []; }
  const list = parseQuickCommands(value);
  if (!list) return [];
  return list.filter((entry) => entry.hostId === hostId);
}

export function readQuickCommands(hostId: string): QuickCommand[] {
  return quickCommandsFromRaw(getPref<string>(quickListPrefKey(hostId), ""), hostId);
}

/** Serialize only rows owned by this machine; a stray row from another host is dropped, not saved. */
export function serializeQuickCommands(hostId: string, list: QuickCommand[]): string {
  return JSON.stringify(list.filter((entry) => entry.hostId === hostId));
}

export function writeQuickCommands(hostId: string, list: QuickCommand[]): void {
  setPref<string>(quickListPrefKey(hostId), serializeQuickCommands(hostId, list));
}
