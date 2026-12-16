/*
 * Push store (learn-orca-paseo-3, ticket 02): khóa VAPID và danh sách thiết bị đã đăng ký trên MÁY NÀY,
 * dưới thư mục state herdgate view đang dùng (`~/.local/state/herdgate/push/`). Hai file, quyền 0600,
 * ghi nguyên khối — ghi tệp tạm rồi đổi tên (cùng kiểu `plugin/server/quota-backoff.mjs` dùng). Khóa sinh
 * một lần; một `endpoint` chỉ có một bản ghi (đăng ký lại thì thay); không ghi gì khác.
 *
 * Pure của mạng và thời gian (tiêm `now`, `dir`), node:test phủ.
 */
import { createPrivateKey, createPublicKey, generateKeyPairSync, randomBytes, type KeyObject } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import type { PushSubscribeParams, PushSubscriptionRecord } from "../src/lib/protocol/push.ts";

export interface VapidKeys {
  readonly publicKey: string;
  readonly privateKey: KeyObject;
}

export type PushMark = { readonly lastSuccessAt?: number; readonly lastStatus?: string };

export interface PushStore {
  /** The machine's VAPID pair — generated and kept on the first call. */
  keys(): Promise<VapidKeys>;
  list(): Promise<readonly PushSubscriptionRecord[]>;
  subscribe(params: PushSubscribeParams): Promise<PushSubscriptionRecord>;
  /** True when the endpoint was registered here. */
  unsubscribe(endpoint: string): Promise<boolean>;
  mark(id: string, mark: PushMark): Promise<void>;
  /** A device the push service says is gone (404/410). */
  forget(id: string): Promise<void>;
}

export interface PushStoreOptions {
  dir?: string;
  env?: NodeJS.ProcessEnv;
  platform?: NodeJS.Platform;
  home?: string;
  now?: () => number;
}

/** `~/.local/state/herdgate/push` — the same rules as `viewStateDir` (server/device-store.ts), one sibling deeper. */
export function pushStateDir(env: NodeJS.ProcessEnv = process.env, platform = process.platform, home = homedir()): string {
  const base = platform === "win32" ? env.LOCALAPPDATA || join(home, "AppData", "Local")
    : platform === "darwin" ? join(home, "Library", "Application Support")
    : env.XDG_STATE_HOME || join(home, ".local", "state");
  return resolve(env.HERDGATE_PUSH_STATE || join(base, "herdgate", "push"));
}

const toB64url = (bytes: Uint8Array): string => Buffer.from(bytes).toString("base64url");

/** The raw uncompressed point `04 || X || Y`: the last 65 bytes of the SPKI DER. */
const rawPublic = (publicKey: KeyObject): string => {
  const der = publicKey.export({ type: "spki", format: "der" }) as Buffer;
  return toB64url(der.subarray(der.length - 65));
};

/** The public half of a private key, from the point the JWK already carries. */
const publicOf = (privateKey: KeyObject): KeyObject => {
  const jwk = privateKey.export({ format: "jwk" }) as { x: string; y: string };
  return createPublicKey({ key: { kty: "EC", crv: "P-256", x: jwk.x, y: jwk.y }, format: "jwk" });
};

type Jwk = { kty: string; crv: string; x: string; y: string; d: string };

interface VapidFile {
  readonly publicKey: string;
  readonly jwk: Jwk;
  readonly createdAt: number;
}

const isJwk = (value: unknown): value is Jwk => {
  const record = value !== null && typeof value === "object" ? (value as Record<string, unknown>) : {};
  return record["kty"] === "EC" && record["crv"] === "P-256" &&
    typeof record["x"] === "string" && typeof record["y"] === "string" && typeof record["d"] === "string";
};

/** Write-then-rename: a reader never sees a half-written file; the mode is 0600 from the first byte. */
function writeAtomic(path: string, text: string): void {
  const tmp = `${path}.${process.pid}.tmp`;
  writeFileSync(tmp, text, { mode: 0o600 });
  renameSync(tmp, path);
}

function readJson<T>(path: string): T | null {
  try {
    return JSON.parse(readFileSync(path, "utf8")) as T;
  } catch {
    return null;
  }
}

const isRecord = (value: unknown): value is PushSubscriptionRecord => {
  const record = value !== null && typeof value === "object" ? (value as Record<string, unknown>) : {};
  return typeof record["id"] === "string" && typeof record["endpoint"] === "string" && typeof record["createdAt"] === "number" &&
    record["keys"] !== null && typeof record["keys"] === "object";
};

export function createPushStore(options: PushStoreOptions = {}): PushStore {
  const dir = options.dir ?? pushStateDir(options.env, options.platform, options.home);
  const now = options.now ?? (() => Date.now());
  const keysPath = join(dir, "vapid.json");
  const listPath = join(dir, "subscriptions.json");
  const ensure = (): void => {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
  };
  const readList = (): PushSubscriptionRecord[] => {
    const raw = readJson<unknown>(listPath);
    return Array.isArray(raw) ? raw.filter(isRecord) : [];
  };
  const writeList = (list: readonly PushSubscriptionRecord[]): void => writeAtomic(listPath, JSON.stringify(list, null, 1));

  return {
    async keys() {
      ensure();
      const kept = readJson<VapidFile>(keysPath);
      if (kept && typeof kept.publicKey === "string" && isJwk(kept.jwk)) {
        const privateKey = createPrivateKey({ key: kept.jwk, format: "jwk" });
        if (rawPublic(publicOf(privateKey)) === kept.publicKey) return { publicKey: kept.publicKey, privateKey };
      }
      const pair = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
      const publicKey = rawPublic(pair.publicKey);
      const jwk = pair.privateKey.export({ format: "jwk" }) as Jwk;
      writeAtomic(keysPath, JSON.stringify({ publicKey, jwk, createdAt: now() }));
      return { publicKey, privateKey: pair.privateKey };
    },
    list: async () => readList(),
    async subscribe(params) {
      ensure();
      const list = readList().filter((item) => item.endpoint !== params.endpoint);
      const record: PushSubscriptionRecord = {
        id: randomBytes(6).toString("hex"),
        endpoint: params.endpoint,
        keys: params.keys,
        device: params.device,
        lang: params.lang,
        prefs: params.prefs,
        createdAt: now(),
      };
      list.push(record);
      writeList(list);
      return record;
    },
    async unsubscribe(endpoint) {
      const list = readList();
      const kept = list.filter((item) => item.endpoint !== endpoint);
      if (kept.length === list.length) return false;
      if (kept.length === 0) rmSync(listPath, { force: true });
      else writeList(kept);
      return true;
    },
    async mark(id, mark) {
      const list = readList();
      const index = list.findIndex((item) => item.id === id);
      if (index < 0) return;
      list[index] = { ...list[index]!, ...mark };
      writeList(list);
    },
    async forget(id) {
      const list = readList();
      const kept = list.filter((item) => item.id !== id);
      if (kept.length === list.length) return;
      if (kept.length === 0) rmSync(listPath, { force: true });
      else writeList(kept);
    },
  };
}
