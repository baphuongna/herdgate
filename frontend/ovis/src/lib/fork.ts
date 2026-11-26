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
