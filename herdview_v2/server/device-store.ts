/*
 * The pairings a machine remembers for its Herdview pages (blueprint §14.O.3). Until now a pairing
 * was remembered in one browser's localStorage and nowhere else: another browser, a cleared
 * profile or a shared machine started from nothing. With a store, the process that serves the page
 * (the loopback bridge, the operator window) keeps the same entries in a private file, and every page
 * it serves reads them from there.
 *
 * The entries are exactly what the browser would have held — the keys and raw JSON values of
 * `cloudCredentials.ts` — so the page parses them with the code it already has. The server never
 * interprets a secret: it checks the shape, that the key is the entry's own (Gate, device) pair,
 * and bounds on count and size, and writes the whole file atomically with mode 0600.
 *
 * The file is re-read before every change, so two servers sharing one file (the local view and the
 * operator window of one machine) only race inside a single write.
 */
import { closeSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, statSync, unlinkSync, writeSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { randomBytes } from "node:crypto";

const PREFIX = "herdview.cloud.device.v1:";
/** What `encodeURIComponent` leaves alone, plus its `%XX`. */
const PART = "[A-Za-z0-9._~!*'()%~-]+";
const KEY = new RegExp(`^${PREFIX.replaceAll(".", "\\.")}(${PART}):(${PART})$`);
export const DEVICE_STORE_MAX = 64;
export const DEVICE_ENTRY_MAX_BYTES = 4096;

export type PutResult = "stored" | "invalid" | "full" | "failed";

export interface DeviceStore {
  /** Every entry as the browser's storage holds it, in first-remembered order. */
  entries(): Array<[string, string]>;
  put(key: string, value: string): PutResult;
  /** `true` once the key is not stored (it never was, or it is removed now). */
  remove(key: string): boolean;
  /** The file behind the store, for the line a server prints at start. */
  readonly file: string;
}

/**
 * The directory Herdview's bridges own, so the operator window remembers into the same file as the
 * loopback bridge. (The rules were `statePaths` in the v1 `src/host/view.mjs` until 2026-12-20, kept here.)
 */
export function viewStateDir(env: NodeJS.ProcessEnv = process.env, platform = process.platform, home = homedir()): string {
  const base = platform === "win32" ? env.LOCALAPPDATA || join(home, "AppData", "Local")
    : platform === "darwin" ? join(home, "Library", "Application Support")
    : env.XDG_STATE_HOME || join(home, ".local", "state");
  return resolve(env.HERDGATE_VIEW_STATE || join(base, "herdgate", "view"));
}

export const deviceStoreFile = (dir: string): string => join(dir, "devices.json");

const text = (value: unknown, max: number): value is string => typeof value === "string" && value.length <= max && !/[\u0000-\u001f\u007f]/.test(value);
const nonempty = (value: unknown, max: number): value is string => text(value, max) && value !== "";

/**
 * The entry a page may hand over: the record `CloudDevice.remember` writes. The Gate is a ws(s)
 * URL; the secret is an opaque string. Anything else is refused, never repaired.
 */
export function validEntry(key: string, raw: string): boolean {
  if (typeof key !== "string" || typeof raw !== "string" || key.length > 600 || raw.length > DEVICE_ENTRY_MAX_BYTES || !KEY.test(key)) return false;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return false;
  }
  if (value === null || typeof value !== "object") return false;
  const entry = value as Record<string, unknown>;
  if (!nonempty(entry.gate, 300) || !nonempty(entry.id, 80) || !nonempty(entry.roomId, 80) || !text(entry.name, 80) || !nonempty(entry.secret, 256)) return false;
  if (entry.scope !== "read" && entry.scope !== "act") return false;
  if (entry.roomName !== undefined && !text(entry.roomName, 80)) return false;
  let gate: URL;
  try {
    gate = new URL(entry.gate);
  } catch {
    return false;
  }
  if ((gate.protocol !== "wss:" && gate.protocol !== "ws:") || gate.host === "") return false;
  // The key is the entry's own identity: a value stored under another device's key would be read as that device.
  return key === `${PREFIX}${encodeURIComponent(entry.gate)}:${encodeURIComponent(entry.id)}`;
}

const privateEnough = (file: string): boolean => {
  const stat = statSync(file, { throwIfNoEntry: false });
  if (!stat?.isFile()) return false;
  const uid = process.getuid?.();
  return uid === undefined || (stat.uid === uid && (stat.mode & 0o077) === 0);
};

/** The store's file, kept to one shape: `{ "version": 1, "devices": { key: rawValue } }`. */
export function fileDeviceStore(file: string, log: (line: string) => void = () => {}): DeviceStore {
  const read = (): Record<string, string> => {
    let raw: string;
    try {
      raw = readFileSync(file, "utf8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return {};
      log(`device store: cannot read ${file} (${(error as Error).message}); treating it as empty`);
      return {};
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      log(`device store: ${file} is not JSON; treating it as empty (the next change replaces it)`);
      return {};
    }
    const devices = (parsed as { devices?: unknown } | null)?.devices;
    if (parsed === null || typeof parsed !== "object" || devices === undefined || devices === null || typeof devices !== "object") return {};
    const out: Record<string, string> = {};
    for (const [key, value] of Object.entries(devices as Record<string, unknown>)) {
      if (typeof value === "string" && validEntry(key, value)) out[key] = value;
      else log("device store: one malformed entry skipped");
    }
    return out;
  };

  const write = (devices: Record<string, string>): boolean => {
    const tmp = `${file}.tmp-${process.pid}-${randomBytes(4).toString("hex")}`;
    let fd: number | null = null;
    try {
      mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
      fd = openSync(tmp, "wx", 0o600);
      writeSync(fd, `${JSON.stringify({ version: 1, devices }, null, 2)}\n`);
      fsyncSync(fd);
      closeSync(fd);
      fd = null;
      renameSync(tmp, file); // the readers see either the old file or the new one
      return true;
    } catch (error) {
      if (fd !== null) closeSync(fd);
      try {
        unlinkSync(tmp);
      } catch { /* nothing was written, or it is gone already */ }
      log(`device store: cannot write ${file} (${(error as Error).message})`);
      return false;
    }
  };

  if (!privateEnough(file) && statSync(file, { throwIfNoEntry: false }) !== undefined) {
    log(`device store: ${file} is readable by others; the next change rewrites it with mode 0600`);
  }

  return {
    file,
    entries: () => Object.entries(read()),
    put: (key, value) => {
      if (!validEntry(key, value)) return "invalid";
      const devices = read();
      if (devices[key] === undefined && Object.keys(devices).length >= DEVICE_STORE_MAX) return "full";
      devices[key] = value;
      return write(devices) ? "stored" : "failed";
    },
    remove: (key) => {
      const devices = read();
      if (devices[key] === undefined) return true;
      delete devices[key];
      return write(devices);
    },
  };
}
