// Types for scripts/verify-public.mjs (the `npm run verify-public` command), for the tests.

export const DEFAULT_ORIGIN: string;
export const DEFAULT_PASSWORD_FILE: string;
export const DEFAULT_DIST: string;
export const sha256: (bytes: Buffer) => string;
/** The asset paths an index.html names: scripts, styles, fonts, icons, the manifest. */
export function assetsOf(html: string): string[];
/** A Cloudflare Access login redirect, or the two variables that answer it. */
export const ACCESS_FRONT: RegExp;
export const ACCESS_NEEDS_TOKEN: string;
export const ACCESS_WS_SKIP: string;
export const accessBlockedDetail: (status: number, host: string) => string;
export interface Access { clientId: string; clientSecret: string }
/** `HERDVIEW_ACCESS_CLIENT_ID` + `HERDVIEW_ACCESS_CLIENT_SECRET`: both or neither; a half-set pair throws. */
export function accessFromEnv(env?: Record<string, string | undefined>): Access | undefined;
export interface Check { name: string; ok: boolean; detail: string; skip?: true }
export interface Mismatch { path: string; reason: string; public?: string; dist?: string }
export interface VerifyOptions {
  resident?: boolean;
  origin?: string;
  dist?: string;
  password: string;
  /** A Cloudflare Access service token, sent as `CF-Access-Client-Id`/`-Secret` on every request. */
  access?: Access;
  fetchImpl?: typeof fetch;
  WebSocketImpl?: new (url: string, options: { headers: Record<string, string> }) => SocketLike;
  now?: () => number;
  log?: (line: string) => void;
  timeoutMs?: number;
  /** How long the first GET is repeated while the edge answers 5xx (a tunnel still waking up); default 20 s. */
  warmupMs?: number;
  /** The pause between those retries; default 500 ms. */
  sleepMs?: number;
  sleep?: (ms: number) => Promise<void>;
}
export interface SocketLike {
  once(event: "open" | "error" | "close", listener: (...args: unknown[]) => void): unknown;
  on(event: "message", listener: (data: Buffer) => void): unknown;
  off(event: "message", listener: (data: Buffer) => void): unknown;
  send(text: string): void;
}
export function verifyPublic(options: VerifyOptions): Promise<{ ok: boolean; checks: Check[]; mismatches: Mismatch[]; expiresAt: string | null; panes: number | string | null; assets: string[]; blocked: "cloudflare-access" | null; detail: string | null }>;
