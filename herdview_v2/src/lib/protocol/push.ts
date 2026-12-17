/*
 * Push (learn-orca-paseo-3, ticket 02): Web Push cho "Needs you" — hợp đồng giữa trình duyệt và server v2.
 *
 * Bốn RPC, server v2 trả lời trực tiếp (không qua socket Herdr — như `usage.quota`): `push.keys` (khóa
 * công khai VAPID của MÁY NÀY), `push.subscribe` / `push.unsubscribe` (một thiết bị), `push.test` (gửi
 * thử tới mọi thiết bị, hoặc một). Văn bản đẩy là JSON (`PushPayload`): service worker hiện `title`/`body`,
 * gộp theo `host:pane`, và một cú chạm mở `url` — deep link D12 cùng nguồn. Không gì ở đây đọc hay ghi
 * thiết bị: hợp đồng chỉ nói hình dạng và câu chữ lỗi.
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

/** Vì sao server đẩy: chờ đầu vào (N1), agent xong (O11, opt-in), hoặc nút thử (N6). */
export type PushReason = "waiting" | "finished" | "test";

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

/** Lỗi tham số: `code` để client nhận ra, `message` là câu chữ hiện trong Settings. */
export class PushParamError extends Error {
  constructor(message: string, code: string) {
    super(message);
    this.name = "PushParamError";
    this.code = code;
  }
  readonly code: string;
}

/** Văn bản đẩy trên dây (RFC 8291 giải ra đúng JSON này). `url` là path cùng nguồn kèm hash D12 — worker
 *  thay mọi thứ khác bằng `/`; `tag` của thông báo là `host:pane` để một pane chỉ chiếm một ô trên màn hình. */
export interface PushPayload {
  readonly v: 1;
  readonly title: string;
  readonly body: string;
  readonly url: string;
  /** learn-3 ticket 03: the transcript entry the note is about (the worker's click names it to the page). */
  readonly entry?: string;
  readonly host?: string;
  readonly pane?: string;
  readonly reason?: PushReason;
}

export const TEST_PUSH: PushPayload = {
  v: 1,
  title: "Herdview",
  body: "If you read this on the lock screen, push works.",
  url: "/",
};

/* ---------- Đọc một tham số chưa tin ---------- */

type Fields = Record<string, unknown>;
const fields = (raw: unknown): Fields => (raw !== null && typeof raw === "object" ? (raw as Fields) : {});
const refuse: (code: string, message: string) => never = (code, message) => { throw new PushParamError(message, code); };

const ENDPOINT_MAX = 4_096;
const BASE64URL = /^[A-Za-z0-9_-]+$/;
const HTTPS = /^https:\/\/\S+$/i;
const CLOCK = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

const textOf = (value: unknown, min: number, max: number): string | null =>
  typeof value === "string" && value.length >= min && value.length <= max ? value : null;

/** Một endpoint https, dài tối đa 4 KiB. */
const endpointOf = (value: unknown): string => {
  const text = textOf(value, 1, ENDPOINT_MAX);
  if (text === null || !HTTPS.test(text)) refuse("push_bad_endpoint", "The push endpoint is not an https URL");
  return text;
};

/** `p256dh` của Firefox/Chrome: 65 byte → 87 ký tự base64url; `auth`: 16 byte → 22 ký tự. Chấp nhận dải rộng, chỉ chặn dạng sai. */
const keysOf = (raw: unknown): PushSubscriptionKeys => {
  const pair = fields(raw);
  const p256dh = textOf(pair["p256dh"], 32, 200);
  const auth = textOf(pair["auth"], 11, 100);
  if (p256dh === null || auth === null || !BASE64URL.test(p256dh) || !BASE64URL.test(auth)) {
    refuse("push_bad_keys", "The subscription's keys are not shaped like p256dh and auth");
  }
  return { p256dh, auth };
};

const flagOf = (value: unknown, fallback: boolean): boolean => (typeof value === "boolean" ? value : fallback);

const clockOf = (value: unknown, fallback: string): string => (typeof value === "string" && CLOCK.test(value) ? value : fallback);

/** Những nút của thiết bị như server giữ: trường thiếu lấy mặc định, kiểu sai không bao giờ ném. */
export function toPushPrefs(raw: unknown): PushPrefs {
  const given = fields(raw);
  return {
    waiting: flagOf(given["waiting"], DEFAULT_PUSH_PREFS.waiting),
    finished: flagOf(given["finished"], DEFAULT_PUSH_PREFS.finished),
    quiet: flagOf(given["quiet"], DEFAULT_PUSH_PREFS.quiet),
    quietStart: clockOf(given["quietStart"], DEFAULT_PUSH_PREFS.quietStart),
    quietEnd: clockOf(given["quietEnd"], DEFAULT_PUSH_PREFS.quietEnd),
  };
}

/** `push.subscribe`'s params, or `PushParamError` with the words the Settings row shows. */
export function parsePushSubscribe(raw: unknown): PushSubscribeParams {
  const given = fields(raw);
  const named = typeof given["device"] === "string" ? given["device"].trim().slice(0, 80) : "";
  return {
    endpoint: endpointOf(given["endpoint"]),
    keys: keysOf(given["keys"]),
    device: named === "" ? "device" : named,
    lang: given["lang"] === "vi" ? "vi" : "en",
    prefs: toPushPrefs(given["prefs"]),
  };
}

/** `push.unsubscribe` names the endpoint it registered with. */
export function parsePushUnsubscribe(raw: unknown): { endpoint: string } {
  return { endpoint: endpointOf(fields(raw)["endpoint"]) };
}

/** `push.test` sends to every subscription, or to the one `id` names (4–64 hex-ish characters). */
export function parsePushTest(raw: unknown): { id: string | null } {
  const given = fields(raw);
  const id = given["id"];
  if (id === undefined || id === null || id === "") return { id: null };
  const named = textOf(id, 4, 64);
  if (named === null || !BASE64URL.test(named)) refuse("push_bad_id", "The subscription id is not shaped like one");
  return { id: named };
}

/** A document from the server, or `null` when it is not one — never an empty object standing in for a missing answer. */
export function toPushKeys(raw: unknown): PushKeys | null {
  const given = fields(raw);
  const publicKey = textOf(given["publicKey"], 32, 200);
  return publicKey !== null && BASE64URL.test(publicKey) ? { publicKey } : null;
}

export function toPushTestResult(raw: unknown): PushTestResult | null {
  const given = fields(raw);
  const failedRaw = given["failed"];
  if (given["ok"] !== true || typeof given["sent"] !== "number" || !Array.isArray(failedRaw)) return null;
  const failed: PushTestFailure[] = [];
  for (const one of failedRaw) {
    const item = fields(one);
    if (typeof item["id"] !== "string" || typeof item["status"] !== "string") continue;
    failed.push({ id: item["id"], status: item["status"] });
  }
  return { ok: true, sent: given["sent"], failed };
}
