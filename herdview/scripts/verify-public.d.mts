// Types for scripts/verify-public.mjs (the `npm run verify-public` command), for the tests.

export const DEFAULT_ORIGIN: string;
export const DEFAULT_PASSWORD_FILE: string;
export const DEFAULT_DIST: string;
export const sha256: (bytes: Buffer) => string;
/** The asset paths an index.html names: scripts, styles, fonts, icons, the manifest. */
export function assetsOf(html: string): string[];
export interface Check { name: string; ok: boolean; detail: string }
export interface Mismatch { path: string; reason: string; public?: string; dist?: string }
export interface VerifyOptions {
  origin?: string;
  dist?: string;
  password: string;
  fetchImpl?: typeof fetch;
  WebSocketImpl?: new (url: string, options: { headers: Record<string, string> }) => SocketLike;
  now?: () => number;
  log?: (line: string) => void;
  timeoutMs?: number;
}
export interface SocketLike {
  once(event: "open" | "error" | "close", listener: (...args: unknown[]) => void): unknown;
  on(event: "message", listener: (data: Buffer) => void): unknown;
  off(event: "message", listener: (data: Buffer) => void): unknown;
  send(text: string): void;
}
export function verifyPublic(options: VerifyOptions): Promise<{ ok: boolean; checks: Check[]; mismatches: Mismatch[]; expiresAt: string | null; panes: number | string; assets: string[] }>;
