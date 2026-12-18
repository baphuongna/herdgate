/*
 * `push.*` (protocol/push.ts): bốn RPC server v2 trả lời thẳng — không qua socket Herdr (như `usage.quota`).
 * Thiết bị đăng ký với server MÁY NÀY; thông báo đẩy của máy này đi từ đây (N3: máy khác đẩy từ máy đó).
 * `push.test` gửi một bản cố định tới mọi thiết bị (hoặc một) và nói kết quả từng cái — nút "Send a test
 * push" (N6). `deliver()` là đường đi chung: ticket 03 (plan) đẩy một thông báo thật qua đây. Lỗi thành
 * câu chữ; không bao giờ ném số liệu.
 */
import { createPublicKey } from "node:crypto";
import { hostname as osHostname } from "node:os";
import { AdapterError } from "./types.ts";
import {
  PUSH_KEYS_METHOD,
  PUSH_SUBSCRIBE_METHOD,
  PUSH_TEST_METHOD,
  PUSH_UNSUBSCRIBE_METHOD,
  PushParamError,
  TEST_PUSH,
  parsePushSubscribe,
  type PushReason,
  parsePushTest,
  parsePushUnsubscribe,
  type PushMethod,
  type PushPayload,
  type PushSubscriptionRecord,
  type PushTestResult,
} from "../src/lib/protocol/push.ts";
import { createPushStore, type PushStore } from "./push-store.ts";
import { send, type SendOutcome, type SendOptions, type Urgency } from "./push-send.ts";

export interface PushDeliverResult {
  readonly outcome: SendOutcome;
  readonly status: number;
}

export interface Push {
  call(method: PushMethod, params?: unknown): Promise<unknown>;
  /** One push to one device through the whole path (encrypt, sign, POST, bookkeeping). */
  deliver(subscription: PushSubscriptionRecord, payload: PushPayload, reason: PushReason, topic?: string): Promise<PushDeliverResult>;
  /** Every subscribed device with its prefs (ticket 03's watcher asks who may be told). */
  subscriptions(): Promise<readonly PushSubscriptionRecord[]>;
}

export interface PushOptions {
  store?: PushStore;
  fetch?: typeof fetch;
  now?: () => number;
  /** VAPID `sub`: a mailto or https; the default names this host. */
  subject?: string;
  hostname?: string;
  env?: NodeJS.ProcessEnv;
}

const fail = (message: string): AdapterError => new AdapterError("push_unavailable", message);

/** A raw P-256 point (04 || X || Y) the sender could not use is refused at the door, in words: the JWK import
 * checks the point is on the curve, which is the same check the encryption would fail on later. */
const onCurve = (p256dh: string): boolean => {
  const raw = Buffer.from(p256dh, "base64url");
  if (raw.length !== 65 || raw[0] !== 0x04) return false;
  try {
    createPublicKey({ key: { kty: "EC", crv: "P-256", x: raw.subarray(1, 33).toString("base64url"), y: raw.subarray(33, 65).toString("base64url") }, format: "jwk" });
    return true;
  } catch {
    return false;
  }
};
const words = (error: unknown): string => (error instanceof PushParamError ? error.message : "The push request is not shaped like one");

/** Per reason (N4): a wait is urgent and lives an hour; a finish is normal and lives a day; a test is a test. */
export const PUSH_TTL: Record<PushReason, { readonly ttl: number; readonly urgency: Urgency }> = {
  waiting: { ttl: 3_600, urgency: "high" },
  finished: { ttl: 86_400, urgency: "normal" },
  test: { ttl: 600, urgency: "normal" },
};

/** The words the Settings row shows for one device after a push. */
export function describeOutcome(outcome: SendOutcome): string {
  switch (outcome.kind) {
    case "sent":
      return `sent (${outcome.status})`;
    case "gone":
      return `gone (${outcome.status})`;
    case "retry":
      return `retry after ${Math.round(outcome.retryAfterMs / 1_000)} s (${outcome.status})`;
    case "failed":
      return `failed (${outcome.status})`;
  }
}

export function createPush(options: PushOptions = {}): Push {
  const store = options.store ?? createPushStore();
  const now = options.now ?? (() => Date.now());
  const here = options.hostname ?? osHostname();
  const subject = options.subject ?? options.env?.HERDVIEW_PUSH_SUBJECT ?? `mailto:herdview@${here}`;

  const deliver = async (subscription: PushSubscriptionRecord, payload: PushPayload, reason: PushReason, topic = `herdview-${reason}`): Promise<PushDeliverResult> => {
    const keys = await store.keys();
    const shape = PUSH_TTL[reason];
    const sendOptions: SendOptions = { ttl: shape.ttl, urgency: shape.urgency, topic, subject, fetch: options.fetch, now };
    const outcome = await send(subscription.endpoint, new TextEncoder().encode(JSON.stringify(payload)), subscription.keys, keys, sendOptions);
    if (outcome.kind === "sent") await store.mark(subscription.id, { lastSuccessAt: now() });
    else if (outcome.kind === "gone") await store.forget(subscription.id);
    else await store.mark(subscription.id, { lastStatus: describeOutcome(outcome) });
    return { outcome, status: outcome.status };
  };

  const call = async (method: PushMethod, params?: unknown): Promise<unknown> => {
    if (method === PUSH_KEYS_METHOD) {
      try {
        return { publicKey: (await store.keys()).publicKey };
      } catch {
        throw fail("The push keys could not be written on this machine");
      }
    }
    if (method === PUSH_SUBSCRIBE_METHOD) {
      const parsed = parse(params, parsePushSubscribe);
      if (!onCurve(parsed.keys.p256dh)) throw new AdapterError("push_bad_keys", "The subscription's public key is not a point on P-256");
      const record = await store.subscribe(parsed);
      return { ok: true, id: record.id };
    }
    if (method === PUSH_UNSUBSCRIBE_METHOD) {
      const { endpoint } = parse(params, parsePushUnsubscribe);
      return { ok: true, removed: await store.unsubscribe(endpoint) };
    }
    if (method === PUSH_TEST_METHOD) {
      const { id } = parse(params, parsePushTest);
      const all = await store.list();
      const targets = id === null ? all : all.filter((item) => item.id === id);
      if (id !== null && targets.length === 0) throw new AdapterError("push_not_subscribed", "No device is registered with that id on this machine");
      let sent = 0;
      const failed: { id: string; status: string }[] = [];
      for (const target of targets) {
        const result = await deliver(target, TEST_PUSH, "test");
        if (result.outcome.kind === "sent") sent += 1;
        else failed.push({ id: target.id, status: describeOutcome(result.outcome) });
      }
      const result: PushTestResult = { ok: true, sent, failed };
      return result;
    }
    throw new AdapterError("push_unknown", `Unknown push method: ${method}`);
  };

  /** A parameter parser's words, with its code, as the adapter's one error type. */
  const parse = <T>(raw: unknown, parser: (input: unknown) => T): T => {
    try {
      return parser(raw);
    } catch (error) {
      throw new AdapterError(error instanceof PushParamError ? error.code : "push_bad_request", words(error));
    }
  };

  return { call, deliver, subscriptions: () => store.list() };
}
