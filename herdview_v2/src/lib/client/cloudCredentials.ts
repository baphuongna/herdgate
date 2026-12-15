import type { Cursor, GateDevice } from "./cloudProtocol.ts";
import type { Scope } from "../protocol/envelope.ts";
import { gateEndpoint, nonempty, record, sendEnvelope } from "./cloudProtocol.ts";

export type CredentialStorage = Pick<Storage, "length" | "key" | "getItem" | "setItem" | "removeItem">;
const PREFIX = "herdview.cloud.device.v1:";
const gateKey = (gate: string): string => `${PREFIX}${encodeURIComponent(gate)}:`;
const deviceKey = (gate: string, id: string): string => gateKey(gate) + encodeURIComponent(id);

/** The secret is not a public property, UI value, Session token or callback argument. */
export class CloudDevice {
  readonly gate: string;
  readonly id: string;
  readonly roomId: string;
  readonly name: string;
  /** The host's name (the Gate room's) as it was named when pairing; empty for entries saved before it was kept. */
  readonly roomName: string;
  /** The scope the Gate granted this device; a reconnect at another scope is a different identity. */
  readonly scope: Scope;
  /** When this browser first remembered the key (learn-10: the machine page shows its age). Null for an entry written
   *  before the time was kept — the page then says the time was not recorded rather than inventing one. */
  readonly pairedAt: number | null;
  #secret: string | null;

  constructor(gate: string, device: Pick<GateDevice, "id" | "roomId" | "name"> & { scope?: Scope; roomName?: string; pairedAt?: number }, secret: string) {
    this.gate = gateEndpoint(gate);
    this.id = device.id;
    this.roomId = device.roomId;
    this.name = device.name.includes(secret) ? "Herdview device" : device.name;
    // Đợt 5: the host's own name, so a fleet of several hosts is told apart without the roster; never a echo of the secret.
    const roomName = typeof device.roomName === "string" ? device.roomName.trim().slice(0, 80) : "";
    this.roomName = roomName && !roomName.includes(secret) ? roomName : "";
    this.scope = device.scope ?? "read";
    this.pairedAt = typeof device.pairedAt === "number" && Number.isFinite(device.pairedAt) && device.pairedAt > 0 ? device.pairedAt : null;
    this.#secret = secret;
  }

  authenticate(url: string, ws: WebSocket, resume?: Cursor): boolean {
    return url === this.gate && this.#secret !== null && sendEnvelope(ws, {
      t: "hello", device: this.id, deviceSecret: this.#secret, ...(resume ? { resume } : {}),
    });
  }

  remember(storage: CredentialStorage | null): boolean {
    if (!storage || !this.#secret) return false;
    try {
      // learn-10: the first time a key is remembered is its age. A later remember (the boot that adopts the machine's
      // store, a repair) keeps the first time, so "paired 3 days ago" cannot slide forward on every reload.
      const existing = storage.getItem(deviceKey(this.gate, this.id));
      const kept = existing === null ? null : (JSON.parse(existing) as { pairedAt?: unknown }).pairedAt;
      const pairedAt = typeof kept === "number" && Number.isFinite(kept) ? kept : this.pairedAt ?? Date.now();
      storage.setItem(deviceKey(this.gate, this.id), JSON.stringify({
        gate: this.gate, id: this.id, roomId: this.roomId, name: this.name, roomName: this.roomName, scope: this.scope, secret: this.#secret, pairedAt,
      }));
      return true;
    } catch { return false; }
  }

  /** Don't delete a replacement entry another tab wrote for the same identity. */
  forget(storage: CredentialStorage | null): boolean {
    if (!storage) return false;
    try {
      const key = deviceKey(this.gate, this.id);
      const entry = storage.getItem(key);
      if (entry === null) return true;
      const value: unknown = JSON.parse(entry);
      if (record(value) && value.secret === this.#secret) storage.removeItem(key);
      return storage.getItem(key) === null;
    } catch { return false; }
  }

  discard(): void { this.#secret = null; }

  static saved(gate: string, storage: CredentialStorage | null): CloudDevice[] {
    if (!storage) return [];
    try {
      const endpoint = gateEndpoint(gate);
      const prefix = gateKey(endpoint);
      const devices: CloudDevice[] = [];
      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (!key?.startsWith(prefix)) continue;
        try {
          const raw = storage.getItem(key);
          const value: unknown = raw === null ? null : JSON.parse(raw);
          if (record(value) && value.gate === endpoint && nonempty(value.id) && nonempty(value.roomId) &&
              typeof value.name === "string" && nonempty(value.secret) && key === deviceKey(endpoint, value.id)) {
            // An entry written before the scope was stored keeps the grant it was paired at (read).
            const scope: Scope = value.scope === "act" ? "act" : "read";
            devices.push(new CloudDevice(endpoint, { id: value.id, roomId: value.roomId, name: value.name, scope, roomName: typeof value.roomName === "string" ? value.roomName : "", ...(typeof value.pairedAt === "number" ? { pairedAt: value.pairedAt } : {}) }, value.secret));
          }
        } catch { /* malformed entry; never use it */ }
      }
      return devices;
    } catch { return []; }
  }
}

export function browserCredentialStorage(): CredentialStorage | null {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}
