/**
 * Herdgate's local-only profile of the Ovis server (spec 2026-11-26-ovis-f3-f5-delivery.md, F3).
 *
 * The profile is named once, in the child environment, by the Herdgate supervisor (`HERDGATE_FORK=ovis-local-only`,
 * src/frontend/config.ts childEnv): never by the browser, a request header or OVIS_TELEMETRY. `forkProfile` is the one
 * decision rule; `serve()` and `createServer()` both ask it before any state is read or any listener exists, and the
 * answer is latched for the life of the process (`forkLane`), so nothing re-reads the environment afterwards: a marker
 * cleared while the server runs opens no cloud path.
 *
 * Under the profile the cloud services are not built. Their places in `RequestServices` and `createCore` are taken by
 * the absent services below: no file is read or written, no timer, helper or socket exists, the readers retained code
 * asks on every request answer "none"/"off", and any other member throws `RemovedInHerdgate` instead of pretending the
 * cloud operation succeeded. Each surface is a `Pick` of the real class, so its signatures are the class's own; the
 * Proxy hands out the surface and nothing else. (The proxy's prototype is the class itself, so the object is an
 * instance of the class it stands in for without a cast.) Web push has its own explicit mode instead, the webhook-only
 * alerts of fork-alerts.ts: `createPushService` does not run under the profile.
 *
 * The removal guard (`removedRoute`) is the one place a retired route is answered: 410 `removed_in_herdgate`, no-store,
 * every method, before upstream auth, dispatch or workers.
 *
 * This module imports nothing of the server as a value (types only): it must load under Node's strip-only TypeScript as
 * well as Bun (Herdgate's own test lane imports it), and it must not close an import cycle through dispatch.ts. The
 * callers hand in what the guard and the absent services need: the canonical-path rule, and the class a stand-in
 * has the type of.
 */
import type { AccountCatchUp } from "./account/account-catch-up.ts";
import type { AccountHolds } from "./account/holds.ts";
import type { AccountIntroductions } from "./account/introductions.ts";
import type { AccountMailbox } from "./account/mailbox.ts";
import type { RelayPairingApprovals } from "./relay/pairing-approvals.ts";
import type { RelayService } from "./relay/service.ts";
import type { DeviceStore } from "./devices.ts";
import type { JoinNotices } from "./join-notices.ts";
import type { TailnetNodes as TailnetNodesClass } from "./tailnet-nodes.ts";
import type { HerdrProfileState } from "./herdr-profile-state.ts";

export type ForkLane = "herdgate" | "pristine";

/** The only value of HERDGATE_FORK this build runs under. */
export const FORK_MARKER = "ovis-local-only";

/** The server refuses to start: the message says why and is the only thing printed. */
export class ForkRefusal extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ForkRefusal";
  }
}

/** A member of a cloud service that retained code must not ask for: loud, never a quiet success. */
export class RemovedInHerdgate extends Error {
  readonly member: string;
  constructor(member: string) {
    super(`${member} is removed in Herdgate (the Ovis account, relay, devices, push, updates and remote-PC planes are not part of this build)`);
    this.name = "RemovedInHerdgate";
    this.member = member;
  }
}

/**
 * Spec F3 item 2. `HERDGATE_FORK=ovis-local-only` is the fork; an empty or any other value is refused; no marker is
 * upstream behavior only for the labeled pristine/reference test lane (`OVIS_FORK_TESTS_PRISTINE=1`), and refused
 * otherwise.
 */
export function forkProfile(env: NodeJS.ProcessEnv): ForkLane {
  const marker = env["HERDGATE_FORK"];
  if (marker === FORK_MARKER) return "herdgate";
  if (marker === undefined && env["OVIS_FORK_TESTS_PRISTINE"] === "1") return "pristine";
  if (marker === undefined) {
    throw new ForkRefusal("This Ovis build is the Herdgate fork and starts only under its local-only profile: set HERDGATE_FORK=ovis-local-only in the server's environment (the Herdgate supervisor does). Without the marker only the pristine reference test lane runs, and it must say so with OVIS_FORK_TESTS_PRISTINE=1.");
  }
  throw new ForkRefusal(`HERDGATE_FORK=${JSON.stringify(marker)} does not name this build's profile: it must be exactly ${FORK_MARKER}, so no server was started.`);
}

let latched: ForkLane | undefined;

/**
 * The profile this process runs, decided once. The environment is read on the first call alone and the answer stands
 * for the life of the process: a marker cleared or changed afterwards changes nothing (no cloud path reopens, and a
 * pristine process never becomes the fork), so nothing may re-read the environment to find its lane.
 */
export function decideForkLane(env: NodeJS.ProcessEnv = process.env): ForkLane {
  if (latched === undefined) latched = forkProfile(env);
  return latched;
}

/** The latched profile; undefined before `decideForkLane` (a library caller, or a test that builds its own context). */
export function forkLane(): ForkLane | undefined {
  return latched;
}

/** The cloud services and remote-PC options `createServer` does not take under the profile: one is a refused start. */
const CLOUD_OPTIONS = ["relay", "accountService", "updates", "herdrUpdate", "herdrCoreInstaller", "runtimeService",
  "portal", "telemetry", "lanHttps", "registerBridge", "herdrProfiles", "siblingStateDir", "tailnet", "tailscaleOwner", "tailscaleServeOnly", "tailscaleBinary",
  "tailnetPcs", "sshCandidates", "relayPcSocket", "relayPcDirectSocket", "pcUpdateTimings", "bridgeOnly", "desktopOwner", "accountOpensAll",
  "accountAddRelayMs", "accountListAddPollMs", "accountListMemberWaitMs", "pushLoopbackHttp"] as const;

/** `createServer`'s first act: the profile, then (under it) that nothing asks for a cloud service. Before any read. */
export function forkEntry(options: Record<string, unknown>, env: NodeJS.ProcessEnv = process.env): ForkLane {
  const lane = decideForkLane(env);
  if (lane === "herdgate") {
    if (options["profile"] === "machine") throw new ForkRefusal("The machine profile (a bridge this app starts on a remote PC) is not part of the Herdgate local-only profile: remote PCs are deferred, so no server was started.");
    for (const key of CLOUD_OPTIONS) {
      const value = options[key];
      const present = value !== undefined && value !== null && value !== false;
      if (present) throw new ForkRefusal(`createServer(${key}) asks for a cloud or remote-PC service, which the Herdgate local-only profile does not have: no server was started.`);
    }
  }
  return lane;
}

// ---------------------------------------------------------------------------------------------
// Absent services
// ---------------------------------------------------------------------------------------------

type Surface<T> = { [K in keyof T]: T[K] };

/**
 * A stand-in for an instance of the class whose prototype it proxies: `surface` is all it answers for. Every other
 * member (read, call or write) throws, so a retained path that reaches for a cloud operation fails where it stands.
 */
function absent<T extends object>(ctor: { new (...args: never[]): T }, surface: Surface<Partial<T>>, name: string): T {
  const prototype = ctor.prototype as T;
  const refuse = (key: string | symbol): never => {
    throw new RemovedInHerdgate(`${name}.${typeof key === "symbol" ? key.toString() : key}`);
  };
  return new Proxy(prototype, {
    get(target, key) {
      if (!Object.hasOwn(surface, key)) return refuse(key);
      const value = (surface as Record<string | symbol, unknown>)[key];
      return typeof value === "function" ? value : value;
    },
    set(_target, key) { return refuse(key); },
    deleteProperty(_target, key) { return refuse(key); },
    has(target, key) { return Object.hasOwn(surface, key) || key in target; },
    getPrototypeOf: () => prototype,
    ownKeys: () => Reflect.ownKeys(surface),
    getOwnPropertyDescriptor: (_target, key) => (Object.hasOwn(surface, key) ? { enumerable: true, configurable: true, writable: false, value: (surface as Record<string | symbol, unknown>)[key] } : undefined),
  });
}

const nothing = (): void => {};
const unsubscribe = (): (() => void) => nothing;

export type RelaySurface = Pick<RelayService, "status" | "serverId" | "currentIdentity" | "connections" | "checkConnections" | "resume" | "shutdown" | "approvals">;

/** The relay answers "off" to the health and roster readers; no transport, identity or pairing window exists. */
export function absentRelay<C extends { new (...args: never[]): RelayService }>(Relay: C, Approvals: { new (...args: never[]): RelayPairingApprovals }): RelayService {
  const relaySurface: RelaySurface = {
    status: () => ({ phase: "off", relay: "", app: "", sessions: 0, blocked: null, error: null, error_code: null, account_named: false, relay_account: null }),
    // no identity was ever made or saved here: nothing names this PC to a relay
    serverId: () => undefined,
    currentIdentity: () => undefined,
    connections: () => new Map(),
    checkConnections: () => Promise.resolve(),
    resume: nothing,
    shutdown: () => Promise.resolve(),
    // the upstream pairing window with no file: in memory only, and nothing opens it (no relay session asks it)
    approvals: new Approvals(),
  };
  return absent(Relay, relaySurface, "relay");
}

/** No paired device, no gate, no account row: the readers of dispatch, health and the core answer "none". */
export type DeviceSurface = Pick<DeviceStore,
  "error" | "accountError" | "gated" | "failsClosed" | "opensAll" | "accountPolicyActive" | "screenApprovalActive" | "listFollowed" | "sessionsOpen"
  | "has" | "canDrive" | "match" | "list" | "addedAt" | "localRemovalRetry" | "originOf" | "isAccountRow" | "isAccountApproverSession" | "accountGroups" | "relayKeyOf"
  | "onRevoke" | "onRevokeAll" | "onRemoved" | "onPaired" | "onListedChange" | "onListAdmissions" | "onKeyRemoved" | "onPairingEnded" | "onNotice" | "onLifted" | "endWithGate"
  | "noticeReplay" | "noticeSeen" | "noticeFor" | "openNotices" | "mayAnswerNotice" | "decideNotice" | "itsMe" | "applyBlock"
  | "attachTailnetNodes" | "attachList" | "attachAccountOrder" | "attachCatchUp">;
const deviceSurface: DeviceSurface = {
  error: null,
  accountError: null,
  gated: false,
  failsClosed: false,
  opensAll: () => false,
  accountPolicyActive: () => false,
  screenApprovalActive: () => false,
  listFollowed: () => false,
  sessionsOpen: () => false,
  has: () => false,
  canDrive: () => false,
  // no cookie is a device here; unlike the registry's own `match`, nothing is written for a first cookie
  match: () => null,
  list: () => [],
  addedAt: () => undefined,
  localRemovalRetry: () => false,
  originOf: () => null,
  isAccountRow: () => false,
  isAccountApproverSession: () => false,
  accountGroups: () => ({ unlinked: [], own_word: [] }),
  relayKeyOf: () => undefined,
  onRevoke: unsubscribe,
  onRevokeAll: unsubscribe,
  onRemoved: unsubscribe,
  onPaired: unsubscribe,
  onListedChange: unsubscribe,
  onListAdmissions: unsubscribe,
  onKeyRemoved: unsubscribe,
  onPairingEnded: unsubscribe,
  onNotice: unsubscribe,
  onLifted: unsubscribe,
  endWithGate: unsubscribe,
  noticeReplay: () => null,
  noticeSeen: nothing,
  noticeFor: () => null,
  openNotices: () => [],
  mayAnswerNotice: () => false,
  decideNotice: nothing,
  itsMe: () => false,
  // a block is an account record's: with no account nothing can verify one, so none is applied (the receipt says so)
  applyBlock: (_value, got) => Promise.reject(new RemovedInHerdgate("devices.applyBlock")),
  attachTailnetNodes: nothing,
  attachList: nothing,
  attachAccountOrder: nothing,
  attachCatchUp: nothing,
};
export function absentDevices<C extends { new (...args: never[]): DeviceStore }>(Devices: C): DeviceStore {
  return absent(Devices, deviceSurface, "devices");
}

/** No join waits to be seen (`join-notices.json` is neither read nor written). */
export type JoinSurface = Pick<JoinNotices, "waiting" | "onSeen" | "onListed" | "add" | "addListed" | "settleListed" | "see">;
const joinSurface: JoinSurface = {
  waiting: () => [],
  onSeen: unsubscribe,
  onListed: unsubscribe,
  add: nothing,
  addListed: nothing,
  settleListed: nothing,
  see: () => false,
};
export function absentJoins<C extends { new (...args: never[]): JoinNotices }>(Joins: C): JoinNotices {
  return absent(Joins, joinSurface, "joins");
}

/** No Tailscale login is let in, so no node is kept out (`tailnet-nodes.json` is neither read nor written). */
export type TailnetNodesSurface = Pick<TailnetNodesClass, "problem" | "anyBlocked" | "isBlocked" | "seen" | "ask" | "onBlocked">;
const tailnetNodesSurface: TailnetNodesSurface = {
  problem: null,
  anyBlocked: () => false,
  isBlocked: () => false,
  seen: nothing,
  ask: nothing,
  onBlocked: unsubscribe,
};
export function absentTailnetNodes<C extends { new (...args: never[]): TailnetNodesClass }>(TailnetNodes: C): TailnetNodesClass {
  return absent(TailnetNodes, tailnetNodesSurface, "tailnetNodes");
}

/** The account mailbox pulls nothing: no pending add, no completion receipt, no timer. */
export type AccountMailboxSurface = Pick<AccountMailbox, "lastPullAt" | "error" | "gates" | "listHeld" | "start" | "stop">;
const mailboxSurface: AccountMailboxSurface = {
  lastPullAt: null,
  error: null,
  gates: () => ({ enrolling: () => false, held: () => false, removing: () => false }),
  listHeld: () => false,
  start: nothing,
  stop: nothing,
};
export function absentAccountMailbox<C extends { new (...args: never[]): AccountMailbox }>(AccountMailbox: C): AccountMailbox {
  return absent(AccountMailbox, mailboxSurface, "accountMailbox");
}

const holdsSurface: Pick<AccountHolds, "error"> = { error: null };
export function absentAccountHolds<C extends { new (...args: never[]): AccountHolds }>(AccountHolds: C): AccountHolds {
  return absent(AccountHolds, holdsSurface, "accountHolds");
}

/** Every member of the introductions store is an account route's: none is answered. */
export function absentAccountIntroductions<C extends { new (...args: never[]): AccountIntroductions }>(AccountIntroductions: C): AccountIntroductions {
  return absent(AccountIntroductions, {} as Surface<Partial<AccountIntroductions>>, "accountIntroductions");
}

export type AccountCatchUpSurface = Pick<AccountCatchUp, "gate" | "stop" | "checkFreshness" | "step2Off">;
const catchUpSurface: AccountCatchUpSurface = {
  gate: null,
  stop: nothing,
  checkFreshness: () => 0,
  step2Off: nothing,
};
export function absentAccountCatchUp<C extends { new (...args: never[]): AccountCatchUp }>(AccountCatchUp: C): AccountCatchUp {
  return absent(AccountCatchUp, catchUpSurface, "accountCatchUp");
}

/** MachineManager's herdr-profile roster under the local-only profile: no saved machine is read, approved or written. */
export function absentHerdrProfileState<C extends { new (...args: never[]): HerdrProfileState }>(HerdrProfileState: C): HerdrProfileState {
  return absent(HerdrProfileState, {} as Surface<Partial<HerdrProfileState>>, "profileState");
}


// ---------------------------------------------------------------------------------------------
// The removal guard
// ---------------------------------------------------------------------------------------------

export const REMOVED_CODE = "removed_in_herdgate";

/**
 * The route groups this build does not have, by first path segment under /api/ (spec 2026-11-26-ovis-f3-f5-delivery.md
 * F3 item 3). The inventory of what each holds, from the pin's own constants: the account sign-in and its return
 * (auth; `/callback` is the hosted shell's return page, static.ts); the mailbox, list, witness, recovery, local-confirm
 * and lock routes (account); device pairing, `JOIN_SEEN_PATH` (/api/devices/joins/seen) and the tailnet nodes a
 * device may keep out (/api/devices/tailnet-nodes); the relay and its pairings; Portal; the visit counter; web push
 * (`handlePushRequest`: /api/push, subscribe, test, status); the updater (connectUpdater); and access, which is
 * `TAILSCALE_CONTROLS` (/api/access/tailscale/serve, /open). Two more: `/api/herdr/update` (HerdrUpdater) and
 * `/api/runtime/move` with stop, stop-all and install (`RUNTIME_MOVE_ROUTE`).
 */
export const RETIRED_GROUPS = ["auth", "account", "devices", "relay", "portal", "telemetry", "push", "updates", "access"] as const;
/**
 * Under /api/machines: remote-PC enrollment, management and update routes (remote PCs are deferred to F6). Every
 * first segment the pin's machine routes name besides `events` and `local` (dispatch.ts, machine-api.ts): `relay`
 * (with `ACCOUNT_PC_PATH` relay/account/{check,start,pair}), the Tailscale controls (`tailnet`, `address`,
 * `ssh-candidates`: the SSH profile scan), `setup`, `settings`, `install`, `update-all` and `runtime` (`PC_MOVE_PATH`).
 * A remote machine's own routes, `/api/machines/<id>/…`, are retired by REMOTE_MACHINE below.
 */
export const RETIRED_MACHINE_CONTROLS = ["tailnet", "address", "ssh-candidates", "relay", "setup", "settings", "install", "update-all", "runtime"] as const;

const group = (names: readonly string[]) => names.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
const RETIRED_API = new RegExp(`^/api/(?:${group(RETIRED_GROUPS)}|herdr/update|runtime/move)(?:/|$)`);
const RETIRED_MACHINE = new RegExp(`^/api/machines/(?:${group(RETIRED_MACHINE_CONTROLS)})(?:/|$)`);
/** `/api/machines/<id>/…`: a remote machine's own routes. `events` and `local` are this server's. */
const REMOTE_MACHINE = /^\/api\/machines\/(?!events(?:\/|$)|local(?:\/|$))[^/]+\/./;
/** The hosted account sign-in's return page (static.ts): a callback of a service this build does not have. */
const HOSTED_CALLBACK = /^\/callback(?:\/|$)/;
const LOCAL_ALIAS = "/api/machines/local/";

/** Whether a canonical `/api/…` path (or `/callback`) is retired. Segment boundaries only: `%61ccount` is not `account`. */
export function retiredPath(pathname: string): boolean {
  return RETIRED_API.test(pathname) || RETIRED_MACHINE.test(pathname) || REMOTE_MACHINE.test(pathname) || HOSTED_CALLBACK.test(pathname);
}

/**
 * The hosted relay shell: every PC's shell on the relay's origin lives under a scope of its own, `/s/<server_id>/`
 * (src/lib/shellMode.ts serverScopePath, public/sw.js shellServerId), holding the scope root, the render host `~render`,
 * the relay's read-only resources `~<target>` (shared/relay-mux.ts relayResourcePath), the shell's assets, worker and API
 * under it; and the prefix above the scopes, `/s`. Measured on the pristine build for every shape and method (GET, HEAD,
 * POST, OPTIONS; test/frontend-fork-profile.test.ts boots it and asks): the app shell, 200 HTML. Retired here whole: this
 * origin serves no hosted shell. A spelling that is no route comes first (hostedShellNonCanonical).
 */
const HOSTED_SHELL_PREFIX = "/s";
const SHELL_SCOPE_ROOT = /^\/s\/[^/]+\/$/;
export function hostedShellPath(pathname: string): boolean {
  return pathname === HOSTED_SHELL_PREFIX || pathname.startsWith(`${HOSTED_SHELL_PREFIX}/`);
}

/**
 * A hosted-shell path that is no route: nonCanonicalPath's two rules (an empty segment, an encoded separator), and a
 * trailing slash — except the prefix root `/s/` and a scope root `/s/<id>/`, whose slash is their own. Answered 404
 * not_found before any 410, as under /api/ (the pristine build serves the shell for these too). `//s/…` is not under the
 * prefix (it starts with an empty segment): the pristine build's own answer, the app shell for any unknown path, stands.
 */
export function hostedShellNonCanonical(pathname: string): boolean {
  return pathname.includes("//") || /%2f|%5c/i.test(pathname) || (pathname.endsWith("/") && pathname !== "/s/" && !SHELL_SCOPE_ROOT.test(pathname));
}

/**
 * Spec F3 item 3. Under the profile only: the retired set answers 410 before upstream auth, dispatch and workers.
 * Order: the local alias `/api/machines/local/<retired>` passes the existing same-origin and `x-herdr-machine` checks
 * first (403 as upstream, in handleMachineRequest's order), then its canonical path is judged; a non-canonical spelling
 * (`//`, a trailing `/`, an encoded separator) is the existing `not_found`, before any 410; everything else keeps its
 * upstream answer, retained and unknown alike. (A dot segment is normalized by Bun before any handler, so `/api/./x`
 * is `/api/x`.) The matrix, measured on the pristine build and matched here: test/frontend-fork-profile.test.ts.
 */
export function removedRoute(request: Request, pathname: string, lane: ForkLane | undefined, rules: GuardRules): Response | null {
  if (lane !== "herdgate") return null;
  const method = request.method.toUpperCase();
  const nonCanonical = rules.nonCanonicalPath ?? nonCanonicalPath;
  const json = rules.jsonResponse;
  const notFound = (): Response => json({ error: { code: "not_found", message: "not found" } }, 404);
  const refused = (code: string, message: string): Response => json({ error: { code, message } }, 403);
  if (pathname.startsWith(LOCAL_ALIAS)) {
    // upstream's own checks for the alias (server/machine-api.ts handleMachineRequest), in its order: same origin, an
    // empty segment, then the app's marker on anything but a read; then its canonical path is judged. With no origin
    // rule to hand (a caller without the dispatch's), an alias is not judged: the dispatch's own checks stand
    if (rules.sameOrigin === undefined) return null;
    if (!rules.sameOrigin(request)) return refused("invalid_origin", "Use PC controls from this app");
    const canonical = `/api/${pathname.slice(LOCAL_ALIAS.length)}`;
    if (nonCanonical(pathname)) return notFound();
    if (!["GET", "HEAD"].includes(method) && request.headers.get("x-herdr-machine") !== "1") return refused("invalid_machine_request", "Use PC controls from this app");
    return retiredPath(canonical) ? removed(method, pathname, json) : null;
  }
  // an empty segment or an encoded separator is no route (upstream's not_found, measured on the pristine build for every
  // spelling of a retired path): answered here so it comes before any 410, and the same for a retained path
  if (pathname.startsWith("/api/") && nonCanonical(pathname)) return notFound();
  // the hosted relay shell's prefix, whole (hostedShellPath): no route for a spelling that is none, then 410 for every
  // method, before the static shell would answer it
  if (hostedShellPath(pathname)) return hostedShellNonCanonical(pathname) ? notFound() : removed(method, pathname, json);
  return retiredPath(pathname) ? removed(method, pathname, json) : null;
}

function removed(method: string, pathname: string, json: GuardRules["jsonResponse"]): Response {
  return json({ error: { code: REMOVED_CODE, message: `${method} ${pathname} is removed in Herdgate: the Ovis account, relay and hosted shell, device pairing, web push, hosted updates and remote-PC routes are not part of this build.` } }, 410, { "cache-control": "no-store" });
}

/**
 * What the guard borrows from the dispatch it stands before: the same rules and the same JSON answers, so a retired path
 * is judged and answered as upstream judges and answers any. This module imports nothing of the server as a value (it must
 * load under Node's strip-only TypeScript too), so the one caller, `handleRequest`, hands these in.
 */
export interface GuardRules {
  /** server/machine-security.ts `sameOrigin`; absent, no alias is judged (the dispatch's own checks stand) */
  sameOrigin?: (request: Request) => boolean;
  /** server/machine-api.ts `nonCanonicalPath` (the same rule is inlined below for a caller that has none) */
  nonCanonicalPath?: (pathname: string) => boolean;
  /** server/http.ts `jsonResponse`: every answer of the guard is built with it */
  jsonResponse: (body: unknown, status?: number, headers?: Record<string, string>) => Response;
}

/** server/machine-api.ts `nonCanonicalPath`, as the pin spells it: an empty segment, or an encoded separator. */
export function nonCanonicalPath(pathname: string): boolean {
  return pathname.includes("//") || (pathname.length > 1 && pathname.endsWith("/")) || /%2f|%5c/i.test(pathname);
}
