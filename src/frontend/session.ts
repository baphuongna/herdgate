import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

const CODE_TTL_MS = 120_000;
const CODE_ATTEMPTS = 5;
const CODE_ISSUES_PER_MINUTE = 5;
const IDLE_TTL_MS = 30 * 60_000;
const ABSOLUTE_TTL_MS = 8 * 60 * 60_000;
const PUBLIC_REDEEM_ATTEMPTS = 10;
const PUBLIC_REDEEM_WINDOW_MS = 10 * 60_000;
const MAX_PUBLIC_CLIENTS = 4096;
const MAX_SESSIONS = 32;
export const WATCHDOG_INTERVAL_MS = 2_000;
export const COOKIE = "herdgate_frontend";
export const PUBLIC_COOKIE = `__Host-${COOKIE}`;

export class HttpFault extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export interface SessionTtl { idleMs: number; absoluteMs: number }
interface Session {
  digest: Buffer;
  authority: string;
  createdAt: number;
  lastSeen: number;
  explicitLogin: boolean;
  close: Set<() => void>;
}

const hash = (value: string) => createHash("sha256").update(value, "utf8").digest();
export const isToken = (value: unknown): value is string => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);

export function createSessions(now = Date.now, ttl: SessionTtl = { idleMs: IDLE_TTL_MS, absoluteMs: ABSOLUTE_TTL_MS }) {
  const issuedAt: number[] = [];
  const sessions = new Map<string, Session>();
  const budgets = new Map<string, number[]>();
  let code: { digest: Buffer; expiresAt: number; attempts: number } | undefined;

  function issue() {
    const time = now();
    while (issuedAt.length && issuedAt[0] <= time - 60_000) issuedAt.shift();
    if (issuedAt.length >= CODE_ISSUES_PER_MINUTE) throw new HttpFault(429, "login_rate_limited", "Too many login codes requested");
    issuedAt.push(time);
    const value = randomBytes(32).toString("hex");
    code = { digest: hash(value), expiresAt: time + CODE_TTL_MS, attempts: 0 };
    return value;
  }

  function budget(client: string) {
    const time = now();
    const floor = time - PUBLIC_REDEEM_WINDOW_MS;
    const attempts = (budgets.get(client) ?? []).filter((at) => at > floor);
    if (attempts.length >= PUBLIC_REDEEM_ATTEMPTS) throw new HttpFault(429, "login_rate_limited", "Too many login attempts from this address");
    if (!budgets.has(client) && budgets.size >= MAX_PUBLIC_CLIENTS) {
      for (const [key, times] of budgets) if (times[times.length - 1] <= floor) budgets.delete(key);
      // Do not evict active budgets: alternating source addresses must not reset a live limit.
      if (budgets.size >= MAX_PUBLIC_CLIENTS) throw new HttpFault(429, "login_rate_limited", "Login address budget is full");
    }
    attempts.push(time);
    budgets.set(client, attempts);
  }

  function remove(key: string) {
    const session = sessions.get(key);
    sessions.delete(key);
    for (const close of session?.close ?? []) close();
  }

  function expire() {
    const time = now();
    if (code && code.expiresAt <= time) code = undefined;
    for (const [key, session] of sessions) {
      if (time - session.lastSeen >= ttl.idleMs || time - session.createdAt >= ttl.absoluteMs) remove(key);
    }
  }

  function mint(authority: string, explicitLogin = false) {
    expire();
    const token = randomBytes(32).toString("hex");
    const digest = hash(token);
    const time = now();
    sessions.set(digest.toString("hex"), { digest, authority, createdAt: time, lastSeen: time, explicitLogin, close: new Set() });
    if (sessions.size > MAX_SESSIONS) {
      const oldest = sessions.keys().next();
      if (!oldest.done) remove(oldest.value);
    }
    return token;
  }

  function redeem(value: unknown, authority: string) {
    expire();
    if (code && timingSafeEqual(hash(isToken(value) ? value : ""), code.digest)) {
      code = undefined;
      return mint(authority, true);
    }
    if (code && ++code.attempts >= CODE_ATTEMPTS) code = undefined;
    throw new HttpFault(401, "invalid_code", "Login code is invalid or expired");
  }

  function authenticate(value: string | undefined, authority: string, explicitLogin = false) {
    expire();
    if (!isToken(value)) return;
    const digest = hash(value);
    const key = digest.toString("hex");
    const session = sessions.get(key);
    if (session?.authority !== authority || (explicitLogin && !session.explicitLogin) || !timingSafeEqual(digest, session.digest)) return;
    session.lastSeen = now();
    return key;
  }

  return {
    issue, budget, expire, mint, redeem, authenticate, remove,
    touch(key: string) {
      expire();
      const session = sessions.get(key);
      if (!session) return false;
      session.lastSeen = now();
      return true;
    },
    track(key: string, close: () => void) {
      const session = sessions.get(key);
      if (!session) { close(); return () => {}; }
      session.close.add(close);
      return () => { session.close.delete(close); };
    },
    count() { expire(); return sessions.size; },
    clear() { for (const key of sessions.keys()) remove(key); code = undefined; budgets.clear(); issuedAt.length = 0; },
  };
}

export function sessionCookie(isPublic: boolean, value: string) {
  const name = isPublic ? PUBLIC_COOKIE : COOKIE;
  // No Max-Age on issue: the browser never needs a persistent credential. Server TTL is authoritative.
  return `${name}=${value}; Path=/; HttpOnly; SameSite=Strict${isPublic ? "; Secure" : ""}${value ? "" : "; Max-Age=0"}`;
}

export function isSessionPair(pair: string) {
  const name = pair.split("=", 1)[0].trim();
  return name === COOKIE || name === PUBLIC_COOKIE;
}

export function sessionPairValue(header: string | undefined, name: string) {
  const pairs = header?.split(";").map((pair) => pair.trim()).filter((pair) => pair.split("=", 1)[0].trim() === name);
  // A present but ambiguous cookie is still a cookie for the Origin guard, never a valid session.
  return { present: !!pairs?.length, value: pairs?.length === 1 && pairs[0].includes("=") ? pairs[0].slice(pairs[0].indexOf("=") + 1) : undefined };
}
