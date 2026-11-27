/**
 * Herdgate's fork of Ovis, in the browser bundle (spec 2026-11-26-ovis-f3-f5-delivery.md, F3 items 2 and 4).
 *
 * `__HERDGATE_FORK__` is a build-time constant (vite.config.ts `define`, from `HERDGATE_FORK_BUILD=1` in the
 * environment of the fork mode of `scripts/frontend/build-frontend.sh` alone): the fork build sets it true, the
 * pristine build leaves it false, and no runtime input — the browser, a request header, saved data, a build of the
 * server — turns it on or off. Under it the two entrypoints of the cloud planes (the hosted relay shell and the
 * account sign-in return) are not in `main.tsx`'s bundle at all, the hooks and mounts that asked a retired route at
 * mount, on a roster event or in Settings are off at their boundaries, and `apiFetch` refuses a retired path before any
 * request leaves the page. Components imported statically by Settings stay in the bundle as bytes; what the fork
 * guarantees, and the audit measures, is that they never run.
 *
 * A retired-group request attempted by remaining code is a defect, not an accepted result: it is refused here with
 * the server's own `removed_in_herdgate` shape (a permanent `ApiError`, 410), so the hook that asked fails once
 * instead of retrying against a 410 it would misread, and it is logged once per path in the console.
 */
declare const __HERDGATE_FORK__: boolean;

/** This bundle is the fork's: decided at build time, never at run time. */
export const HERDGATE_FORK: boolean = typeof __HERDGATE_FORK__ === "boolean" && __HERDGATE_FORK__;

export const HERDGATE_APP_NAME = "Herdgate";
export const HERDGATE_APP_MARK = "/icons/herdgate-192.png";
export const APP_NAME = HERDGATE_FORK ? HERDGATE_APP_NAME : "Ovis";
export const APP_MARK = HERDGATE_FORK ? HERDGATE_APP_MARK : "/icons/icon-192.png?v=sheep1";

/** Apply to translated copy about this app, never to upstream credits, keys, or user-supplied text. */
export function appCopy(text: string): string {
  return HERDGATE_FORK ? text.replace(/\bOvis\b/g, HERDGATE_APP_NAME) : text;
}

export const REMOVED_CODE = "removed_in_herdgate";

/** The route groups the fork's server does not have (server/fork.ts RETIRED_GROUPS, the same inventory). */
export const RETIRED_GROUPS: readonly string[] = ["auth", "account", "devices", "relay", "portal", "telemetry", "push", "updates", "access"];
/** Under /api/machines: remote-PC enrollment, management and update routes (remote PCs are deferred to F6). */
export const RETIRED_MACHINE_CONTROLS: readonly string[] = ["tailnet", "address", "ssh-candidates", "relay", "setup", "settings", "install", "update-all", "runtime"];

const group = (names: readonly string[]) => names.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
const RETIRED_API = new RegExp(`^/api/(?:${group(RETIRED_GROUPS)}|herdr/update|runtime/move)(?:/|$)`);
const RETIRED_MACHINE = new RegExp(`^/api/machines/(?:${group(RETIRED_MACHINE_CONTROLS)})(?:/|$)`);
/** `/api/machines/<id>/…`: a remote machine's own routes. `events` and `local` are this server's. */
const REMOTE_MACHINE = /^\/api\/machines\/(?!events(?:\/|$)|local(?:\/|$))[^/]+\/./;
/** The hosted account sign-in's return page: a callback of a service the fork does not have. */
const HOSTED_CALLBACK = /^\/callback(?:\/|$)/;
const LOCAL_ALIAS = "/api/machines/local/";

/**
 * Whether a same-origin `/api/…` path (or `/callback`) is retired. Segment boundaries only, as the server judges it:
 * `%61ccount` is not `account`. A path through the local alias (`/api/machines/local/<retired>`, what a remote PC's
 * routes go by) is judged by what it names.
 */
export function retiredPath(pathname: string): boolean {
  if (pathname.startsWith(LOCAL_ALIAS)) return retiredPath(`/api/${pathname.slice(LOCAL_ALIAS.length)}`);
  return RETIRED_API.test(pathname) || RETIRED_MACHINE.test(pathname) || REMOTE_MACHINE.test(pathname) || HOSTED_CALLBACK.test(pathname);
}

const logged = new Set<string>();

/** `console.error` once per path: a retired-group request attempted by remaining code is counted as a defect. */
function report(pathname: string): void {
  if (logged.has(pathname)) return;
  logged.add(pathname);
  console.error(`Ovis: ${pathname} is removed in Herdgate, and this build's code still asked for it (a defect of this build, not a server answer)`);
}

/** The facts of the fork's refusal of a retired path; `apiFetch` makes them the `ApiError` every caller already handles. */
export interface RetiredRefusal {
  readonly pathname: string;
  readonly status: 410;
  readonly code: typeof REMOVED_CODE;
  readonly detail: string;
}

/**
 * The fork's refusal of a retired path, before any request is made. Null when the path is not retired, or when this is
 * not the fork's bundle: the caller goes on to the transport as before.
 */
export function retiredRefusal(url: string): RetiredRefusal | null {
  if (!HERDGATE_FORK) return null;
  let pathname: string;
  try {
    pathname = new URL(url, typeof location === "undefined" ? "http://localhost" : location.origin).pathname;
  } catch {
    return null;
  }
  if (!retiredPath(pathname)) return null;
  report(pathname);
  return { pathname, status: 410, code: REMOVED_CODE, detail: `${pathname} is removed in Herdgate: the Ovis account, relay, device pairing, web push, hosted updates and remote-PC routes are not part of this build.` };
}

/** What the tests and the audit read: the paths reported so far. */
export function reportedRetiredPaths(): readonly string[] {
  return [...logged];
}

// ---------------------------------------------------------------------------------------------
// The usage vendor capability (spec 2026-11-27-ovis-usage-vendors-lock.md, App behavior)
// ---------------------------------------------------------------------------------------------

export const USAGE_VENDORS_LOCKED_CODE = "usage_vendors_locked";

/**
 * What the app knows about the server's Usage vendor lock: `unknown` until the fork server answered `GET /api/herdgate/fork`
 * (and again after a failed ask, a 404 from an older server, a lost connection, or a server identity change), `locked` or
 * `unlocked` from that answer. A missing capability is never `unlocked`: while it is not, no vendor control renders and
 * no request of the locked surface leaves the page. The pristine bundle never asks and never refuses: it stays `unknown`
 * with `HERDGATE_FORK` false, and `usageVendorsRefusal` answers null before any of this is consulted.
 */
export type UsageVendorsCapability = "unknown" | "locked" | "unlocked";

/** The locked surface the server's guard refuses (server/fork.ts lockedUsagePath): the same eight paths, judged the same way. */
const LOCKED_USAGE_PREFIXES = ["/api/usage/login", "/api/cliproxy"] as const;
const LOCKED_USAGE_PATHS = ["/api/usage/accounts"] as const;

export function usageVendorsSurface(pathname: string): boolean {
  if ((LOCKED_USAGE_PATHS as readonly string[]).includes(pathname)) return true;
  return LOCKED_USAGE_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

// The pristine bundle is upstream by construction: the capability is `unlocked` before anything is asked, no ask is
// ever made (lib/usageVendors.ts refreshUsageVendors no-ops there) and no refusal is ever returned, so every control
// upstream renders, renders. The fork build starts `unknown` and asks.
let usageVendorsCapability: UsageVendorsCapability = HERDGATE_FORK ? "unknown" : "unlocked";
let usageVendorsAttemptId = 0;
// while the page's connection to the server is down, no ask leaves and no answer settles: the server behind it may be
// another one when it returns, so a new answer may not reopen controls before the reconnection is seen (spec 2026-11-27)
let usageVendorsOnline = true;
const usageVendorsListeners = new Set<() => void>();
const lockedUsageRequestsMade: { readonly method: string; readonly path: string; readonly at: number }[] = [];
const lockedUsageReported = new Set<string>();

/** The capability as this page knows it, `unknown` until the fork server answers. */
export function usageVendors(): UsageVendorsCapability {
  return usageVendorsCapability;
}

/** Every listener told when the capability changes; the hook in lib/usageVendors.ts subscribes with this. */
export function subscribeUsageVendors(listener: () => void): () => void {
  usageVendorsListeners.add(listener);
  return () => { usageVendorsListeners.delete(listener); };
}

const usageVendorsChanged = (): void => {
  for (const listener of usageVendorsListeners) listener();
};

/** Begins one ask of the fork server: the attempt id its answer must still carry to count. */
export function usageVendorsAttempt(): number {
  return ++usageVendorsAttemptId;
}

/**
 * The answer of one ask, `body` null when the request failed or answered nothing usable (a 404 from an older server is
 * one: `unknown`, never `unlocked`). An answer whose attempt is no longer current is a stale in-flight ask, discarded;
 * while the connection is down every answer is discarded — the ask that carried it was begun before the loss, and the
 * page re-asks only once it is connected again.
 */
export function usageVendorsSettled(attempt: number, body: { fork?: unknown; usage_vendors?: unknown } | null): void {
  if (attempt !== usageVendorsAttemptId || !usageVendorsOnline) return;
  const answer = body !== null && body.fork === "herdgate" && (body.usage_vendors === "locked" || body.usage_vendors === "unlocked")
    ? (body.usage_vendors as "locked" | "unlocked") : "unknown";
  if (answer === usageVendorsCapability) return;
  usageVendorsCapability = answer;
  usageVendorsChanged();
}

/**
 * The connection was lost, or the server this page talks to is another one (a restart under an open page may have latched
 * another value): the capability is `unknown` at once, every in-flight answer is void, and it is asked again before any
 * vendor control or request is allowed.
 */
export function usageVendorsLost(): void {
  usageVendorsAttemptId++;
  if (usageVendorsCapability === "unknown") return;
  usageVendorsCapability = "unknown";
  usageVendorsChanged();
}

/** The page's connection to the server, as the roster hook sees it: down loses the capability at once and holds every
 *  ask and answer until the connection is back — `usageVendorsAskable` is what `refreshUsageVendors` asks under, and
 *  the caller re-asks once connected. The pristine build never needs it: its capability is `unlocked` by construction. */
export function usageVendorsReachable(online: boolean): void {
  usageVendorsOnline = online;
  if (!online) usageVendorsLost();
}

/** Whether an ask may leave the page now: the fork build with its connection up. */
export function usageVendorsAskable(): boolean {
  return HERDGATE_FORK && usageVendorsOnline;
}

/** Every invocation of the locked surface this bundle made, recorded at `apiFetch`'s entry before any client guard. */
export function lockedUsageRequests(): readonly { readonly method: string; readonly path: string; readonly at: number }[] {
  return lockedUsageRequestsMade;
}

/**
 * The audit hook of the fork build (spec 2026-11-27, E8): read-only, on `window` alone, never a build input. It carries the
 * invocation counter and the capability as this page knows it, with the times both changed, so the browser audit
 * (scripts/frontend/f4b-browser.mjs) can tell an invocation issued before a transition from one issued after it.
 */
export interface HerdgateForkAudit {
  readonly usageVendors: () => UsageVendorsCapability;
  readonly lockedUsageRequests: () => readonly { readonly method: string; readonly path: string; readonly at: number }[];
  readonly history: readonly { readonly capability: UsageVendorsCapability; readonly at: number }[];
}
if (HERDGATE_FORK && typeof window !== "undefined") {
  const history: { capability: UsageVendorsCapability; at: number }[] = [{ capability: usageVendorsCapability, at: Date.now() }];
  (window as { __herdgateForkAudit?: HerdgateForkAudit }).__herdgateForkAudit = { usageVendors, lockedUsageRequests, history };
  subscribeUsageVendors(() => history.push({ capability: usageVendors(), at: Date.now() }));
}

/** The facts of the fork's local refusal of a locked-surface request, as `ApiError` shapes them. */
export interface UsageVendorsRefusal {
  readonly method: string;
  readonly path: string;
  readonly status: 403;
  readonly code: typeof USAGE_VENDORS_LOCKED_CODE;
  readonly detail: string;
}

/**
 * The fork's boundary for the locked surface, before any request leaves the page: the invocation is recorded first (so
 * a locally refused call still counts, whatever guard refused it), and while the capability is not `unlocked` the request
 * is refused here as the server's own 403 — the app must not lean on the server's answer. Null when the path is not of
 * the locked surface, when the capability is unlocked (upstream behavior), or in the pristine bundle.
 */
export function usageVendorsRefusal(url: string, init?: RequestInit): UsageVendorsRefusal | null {
  if (!HERDGATE_FORK) return null;
  let pathname: string;
  try {
    pathname = new URL(url, typeof location === "undefined" ? "http://localhost" : location.origin).pathname;
  } catch {
    return null;
  }
  if (!usageVendorsSurface(pathname)) return null;
  const method = (init?.method ?? "GET").toUpperCase();
  lockedUsageRequestsMade.push({ method, path: pathname, at: Date.now() });
  if (usageVendorsCapability === "unlocked") return null;
  const key = `${method} ${pathname}`;
  if (!lockedUsageReported.has(key)) {
    lockedUsageReported.add(key);
    console.error(`Ovis: ${method} ${pathname} is locked on this host, and this build's code still asked for it (a defect of this build, not a server answer)`);
  }
  return { method, path: pathname, status: 403, code: USAGE_VENDORS_LOCKED_CODE, detail: `${pathname} is locked on this host: the Usage feature's vendor access is off, so no vendor sign-in, account change or Hub request is answered.` };
}

// ---------------------------------------------------------------------------------------------
// The worker gate (spec F3 item 4, "Upgrade boundary")
// ---------------------------------------------------------------------------------------------

export const FORK_WORKER_BUILD = "herdgate-fork";
/**
 * This bundle's fork build id: the value the fork build stamps into public/sw.js's `BUILD` (scripts/build-id.ts `buildId`,
 * a hash of the built files' names and of the fork worker's own bytes), written with the same computation into one
 * `<meta>` of index.html (scripts/fork-build.ts) and read by the page at module load (`servedBuildId`). It is a function
 * of the finished bundle, so it cannot be a `define`; and it is not written into a content-named chunk, whose bytes
 * would then change under an unchanged URL: index.html is the file the worker's navigation handler fetches from the
 * network first, so a page never carries a stale id. A page accepts a controller's answer only for this id: a worker of
 * another build of the fork (an older one still installed, caching other files) is not vouched for by this page.
 * Unstamped (no meta: a shell that is not the fork build's), it matches no worker: the gate fails closed.
 */
export const FORK_BUILD_META = "herdgate-fork-build";
export function servedBuildId(document: Pick<Document, "querySelector">): string | null {
  return document.querySelector(`meta[name="${FORK_BUILD_META}"]`)?.getAttribute("content") ?? null;
}
/** How long the page waits for its controller to prove itself before it shows the error state. */
export const WORKER_GATE_MS = 15_000;

/**
 * - `unsupported`: this context has no service worker container at all (not a secure context: plain http on an address
 *   other than loopback; or service workers disabled). Nothing can vouch for the page, so nothing is drawn.
 * - `unstamped`: the shell carries no build id, so this page cannot say which worker would vouch for it.
 * - `unavailable`: a container, but no worker took control of the page within the bound.
 * - `timeout`: a worker controls the page but did not prove itself this build's within the bound.
 */
export type WorkerGate = { ok: true; version: string } | { ok: false; reason: "unsupported" | "unstamped" | "unavailable" | "timeout" };

/**
 * The page asks the worker that controls it for its identity and accepts only the fork's answer, through a
 * `MessageChannel` of its own (a `window` message could come from any script), for this bundle's build id, and only from
 * the worker it asked while that worker still controls the page. Until the fork worker controls the page, an
 * already-installed upstream worker may still handle push, notificationclick and pushsubscriptionchange, so the page
 * that loaded under it draws no product data and opens no socket: `main.tsx` mounts only once this resolves `ok`.
 *
 * No controller on load is normal for the first load after a new worker registered (`skipWaiting` then `clients.claim()`
 * makes it the controller a moment later): the gate waits for `controllerchange` within its bound. A controller that
 * changes during the exchange makes the old worker's reply void: it is discarded, and the new controller is asked.
 * With no service worker container there is nothing to prove and the gate fails closed (`unsupported`).
 */
export function forkWorkerGate(container: ServiceWorkerContainer | undefined, expected: string | null, timeoutMs = WORKER_GATE_MS): Promise<WorkerGate> {
  if (!HERDGATE_FORK) return Promise.resolve({ ok: true, version: "" });
  if (container === undefined) return Promise.resolve({ ok: false, reason: "unsupported" });
  if (expected === null) return Promise.resolve({ ok: false, reason: "unstamped" });
  return new Promise((resolve) => {
    let settled = false;
    const ports: MessagePort[] = [];
    const finish = (result: WorkerGate) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      container.removeEventListener("controllerchange", changed);
      for (const port of ports) port.close();
      resolve(result);
    };
    const ask = () => {
      const worker = container.controller;
      if (!worker) return;
      const channel = new MessageChannel();
      ports.push(channel.port1);
      channel.port1.onmessage = (event) => {
        const data = event.data as { type?: unknown; build?: unknown; version?: unknown } | null;
        // the fork's worker, of this build (the id the page and sw.js share), and still the controller when it answers
        if (data?.type !== "sw-identity" || data.build !== FORK_WORKER_BUILD || data.version !== expected) return;
        if (container.controller !== worker) return;
        finish({ ok: true, version: data.version });
      };
      // a worker of another build (an older one, after a worker-only change: its BUILD is not the served one) never
      // answers this: the gate stays open for the new controller, and runs out of time and says so if none takes over
      worker.postMessage({ type: "sw-identity" }, [channel.port2]);
    };
    const changed = () => ask();
    const timer = setTimeout(() => finish({ ok: false, reason: container.controller === null ? "unavailable" : "timeout" }), timeoutMs);
    container.addEventListener("controllerchange", changed);
    ask();
  });
}
