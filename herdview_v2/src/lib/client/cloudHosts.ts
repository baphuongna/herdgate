/*
 * What this browser knows about the hosts it has already paired, without touching a credential's
 * secret: the Gate each device belongs to and the device's metadata, straight from
 * `cloudCredentials.ts`'s storage layout. The Machines view (E01/E02/E03/E09) reads this to draw a
 * roster before any connection is open, and to know which saved device it would open.
 *
 * Nothing here pairs, connects, forgets or rewrites an entry: `CloudDevice.saved` stays the only
 * reader of the secret, and pairing/credentials semantics are unchanged.
 */

import { CloudDevice, type CredentialStorage } from "./cloudCredentials.ts";
import { credentialStorage } from "./credential-sync.ts";
import type { Scope } from "../protocol/envelope.ts";

/** One saved device as the roster may show it: Gate, identity and the scope the Gate granted. */
export interface SavedHost {
  /** canonical Gate endpoint (`wss://…/v1/device/ws`), the same string `CloudDevice.gate` uses */
  gate: string;
  /** the Gate's hostname, for display; never a URL with credentials or a query */
  gateHost: string;
  deviceId: string;
  deviceName: string;
  /** The host's (room's) name as it was when pairing; empty for an entry saved before it was kept. */
  roomName?: string;
  roomId: string;
  scope: Scope;
  /** learn-10: when this browser first remembered the key, for the machine page's "paired … ago"; absent on an entry
   *  written before the time was kept (the page says the time was not recorded rather than inventing one). */
  pairedAt?: number | null;
}

/** The Gate's host for display, or the whole endpoint when it does not parse (never throws). */
export function gateHostOf(gate: string): string {
  try {
    const url = new URL(gate);
    return url.host || gate;
  } catch {
    return gate;
  }
}

/**
 * Every Gate this browser has a saved device for, in first-seen storage order, each with its saved
 * devices. A malformed or unreadable entry is skipped, never surfaced as a host.
 */
export function savedGates(storage: CredentialStorage | null = credentialStorage()): Array<{ gate: string; hosts: SavedHost[] }> {
  if (!storage) return [];
  // The device key starts with `herdview.cloud.device.v1:<encoded gate>:`, so the gates are the
  // distinct prefixes; `CloudDevice.saved` then parses each one's entries for us.
  const gates = new Set<string>();
  try {
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      const match = key?.match(/^herdview\.cloud\.device\.v1:([^:]+):/);
      if (!match?.[1]) continue;
      try { gates.add(decodeURIComponent(match[1])); } catch { /* not a Gate prefix */ }
    }
  } catch {
    return [];
  }
  const out: Array<{ gate: string; hosts: SavedHost[] }> = [];
  for (const gate of gates) {
    const hosts: SavedHost[] = [];
    for (const device of CloudDevice.saved(gate, storage)) {
      hosts.push({ gate: device.gate, gateHost: gateHostOf(device.gate), deviceId: device.id, deviceName: device.name, roomName: device.roomName, roomId: device.roomId, scope: device.scope, pairedAt: device.pairedAt });
      // Only metadata leaves this loop; the secret is never copied out of the device.
      device.discard();
    }
    if (hosts.length > 0) out.push({ gate, hosts });
  }
  return out;
}

/** Every saved host across Gates, one row per device, in storage order. */
export function savedHosts(storage: CredentialStorage | null = credentialStorage()): SavedHost[] {
  return savedGates(storage).flatMap((group) => group.hosts);
}

/**
 * The saved device for an exact (Gate, device) pair, loaded on demand so a connection attempt is the
 * only thing that ever holds its secret. `null` when it was forgotten or the entry is malformed.
 */
export function savedDevice(gate: string, deviceId: string, storage: CredentialStorage | null = credentialStorage()): CloudDevice | null {
  const found = CloudDevice.saved(gate, storage).find((device) => device.id === deviceId);
  return found ?? null;
}
