/*
 * Push (learn-orca-paseo-3, ticket 02): Web Push cho "Needs you" — hợp đồng giữa trình duyệt và server v2.
 *
 * Bốn RPC, server v2 trả lời trực tiếp (không qua socket Herdr — như `usage.quota`): `push.keys` (khóa
 * công khai VAPID của MÁY NÀY), `push.subscribe` / `push.unsubscribe` (một thiết bị), `push.test` (gửi
 * thử tới mọi thiết bị, hoặc một). Văn bản đẩy là JSON `{ title, body, tag, data }`; `data` mang ba phần
 * của deep link (`host`, `pane`, `entry`) để một cú chạm mở đúng pane. Không gì ở đây đọc hay ghi thiết
 * bị: hợp đồng chỉ nói hình dạng và câu chữ lỗi.
 *
 * Pure TypeScript, không DOM, node:test phủ.
 */

export const PUSH_METHODS = ["push.keys", "push.subscribe", "push.unsubscribe", "push.test"] as const;
export type PushMethod = (typeof PUSH_METHODS)[number];
export const isPushMethod = (method: string): method is PushMethod => (PUSH_METHODS as readonly string[]).includes(method);

export const PUSH_KEYS_METHOD = "push.keys";
export const PUSH_SUBSCRIBE_METHOD = "push.subscribe";
export const PUSH_UNSUBSCRIBE_METHOD = "push.unsubscribe";
export const PUSH_TEST_METHOD = "push.test";

/** Khóa công khai VAPID: 65 byte (uncompressed P-256), base64url — đúng dạng `pushManager.subscribe` nhận. */
export interface PushKeys {
  readonly publicKey: string;
}

/** Khóa của một thiết bị — hai chuỗi base64url trình duyệt đưa ra khi đăng ký (`PushSubscription.getKey`). */
export interface PushSubscriptionKeys {
  readonly p256dh: string;
  readonly auth: string;
}

/** Những nút của thiết bị mà server lọc theo khi đẩy (N4, O11): chờ đầu vào bật, "xong" tắt, giờ yên tĩnh. */
export interface PushPrefs {
  readonly waiting: boolean;
  readonly finished: boolean;
  readonly quiet: boolean;
  readonly quietStart: string;
  readonly quietEnd: string;
}

export const DEFAULT_PUSH_PREFS: PushPrefs = { waiting: true, finished: false, quiet: false, quietStart: "22:00", quietEnd: "07:00" };

export interface PushSubscriptionRecord {
  readonly id: string;
  readonly endpoint: string;
  readonly keys: PushSubscriptionKeys;
  readonly device: string;
  readonly lang: "en" | "vi";
  readonly prefs: PushPrefs;
  readonly createdAt: number;
  readonly lastSuccessAt?: number;
  readonly lastStatus?: string;
}

/** Tham số của `push.subscribe` sau khi kiểm; một hình dạng lạ → câu chữ, không phải ngoại lệ nửa vời. */
export interface PushSubscribeParams {
  readonly endpoint: string;
  readonly keys: PushSubscriptionKeys;
  readonly device: string;
  readonly lang: "en" | "vi";
  readonly prefs: PushPrefs;
}

export interface PushTestFailure {
  readonly id: string;
  readonly status: string;
}

export interface PushTestResult {
  readonly ok: true;
  readonly sent: number;
  readonly failed: readonly PushTestFailure[];
}

export class PushParamError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "PushParamError";
    this.code = code;
  }
}

const ENDPOINT_MAX = 4_096;
const B64URL = /^[A-Za-z0-9_-]+$/;

const isHttps = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0 && value.length <= ENDPOINT_MAX && /^https:\/\/[^\s]+$/i.test(value);

const key = (value: unknown, min: number, max: number): value is string =>
  typeof value === "string" && value.length >= min && value.length <= max && B64URL.test(value);

/** `p256dh` của Firefox/Chrome: 65 byte → 87 ký tự base64url; `auth`: 16 byte → 22 ký tự. Chấp nhận dải rộng, chỉ chặn dạng sai. */
const parseKeys = (raw: unknown): PushSubscriptionKeys => {
  if (raw === null || typeof raw !== "object") throw new PushParamError("push_bad_keys", "The subscription carries no keys");
  const record = raw as Record<string, unknown>;
  if (!key(record["p256dh"], 32, 200) || !key(record["auth"], 11, 100)) throw new PushParamError("push_bad_keys", "The subscription's keys are not shaped like p256dh and auth");
  return { p256dh: record["p256dh"], auth: record["auth"] };
};

const bool = (value: unknown, fallback: boolean): boolean => (typeof value === "boolean" ? value : fallback);

const clock = (value: unknown, fallback: string): string => {
  if (typeof value !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return fallback;
  return value;
};

/** The device's knobs as the server keeps them: missing fields take the defaults, wrong types never throw. */
export function toPushPrefs(raw: unknown): PushPrefs {
  const record = raw !== null && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    waiting: bool(record["waiting"], DEFAULT_PUSH_PREFS.waiting),
    finished: bool(record["finished"], DEFAULT_PUSH_PREFS.finished),
    quiet: bool(record["quiet"], DEFAULT_PUSH_PREFS.quiet),
    quietStart: clock(record["quietStart"], DEFAULT_PUSH_PREFS.quietStart),
    quietEnd: clock(record["quietEnd"], DEFAULT_PUSH_PREFS.quietEnd),
  };
}

/** `push.subscribe`'s params, or `PushParamError` with the words the Settings row shows. */
export function parsePushSubscribe(raw: unknown): PushSubscribeParams {
  const record = raw !== null && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  if (!isHttps(record["endpoint"])) throw new PushParamError("push_bad_endpoint", "The push endpoint is not an https URL");
  const device = typeof record["device"] === "string" && record["device"].trim() !== "" ? record["device"].trim().slice(0, 80) : "device";
  const lang: "en" | "vi" = record["lang"] === "vi" ? "vi" : "en";
  return { endpoint: record["endpoint"], keys: parseKeys(record["keys"]), device, lang, prefs: toPushPrefs(record["prefs"]) };
}

/** `push.unsubscribe` names the endpoint it registered with. */
export function parsePushUnsubscribe(raw: unknown): { endpoint: string } {
  const record = raw !== null && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  if (!isHttps(record["endpoint"])) throw new PushParamError("push_bad_endpoint", "The push endpoint is not an https URL");
  return { endpoint: record["endpoint"] };
}

/** `push.test` sends to every subscription, or to the one `id` names (4–64 hex-ish characters). */
export function parsePushTest(raw: unknown): { id: string | null } {
  const record = raw !== null && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const id = record["id"];
  if (id === undefined || id === null || id === "") return { id: null };
  if (typeof id !== "string" || !/^[A-Za-z0-9_-]{4,64}$/.test(id)) throw new PushParamError("push_bad_id", "The subscription id is not shaped like one");
  return { id };
}

/** A document from the server, or `null` when it is not one — never an empty object standing in for a missing answer. */
export function toPushKeys(raw: unknown): PushKeys | null {
  const record = raw !== null && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return key(record["publicKey"], 32, 200) ? { publicKey: record["publicKey"] } : null;
}

export function toPushTestResult(raw: unknown): PushTestResult | null {
  const record = raw !== null && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  if (record["ok"] !== true || typeof record["sent"] !== "number" || !Array.isArray(record["failed"])) return null;
  const failed = record["failed"]
    .map((item) => (item !== null && typeof item === "object" ? (item as Record<string, unknown>) : null))
    .filter((item): item is Record<string, unknown> => item !== null && typeof item["id"] === "string" && typeof item["status"] === "string")
    .map((item) => ({ id: item["id"] as string, status: item["status"] as string }));
  return { ok: true, sent: record["sent"], failed };
}

/** The payload a push carries: the worker shows `title`/`body`, folds by `tag`, and a tap opens `data.url`. */
export interface PushPayload {
  readonly title: string;
  readonly body: string;
  readonly tag: string;
  readonly data: { readonly url: string; readonly host?: string; readonly pane?: string; readonly entry?: string; readonly reason?: string };
}

export const TEST_PUSH: PushPayload = {
  title: "herdview test",
  body: "If you read this on the lock screen, push works.",
  tag: "herdview-test",
  data: { url: "/" },
};
