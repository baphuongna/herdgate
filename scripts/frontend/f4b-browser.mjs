#!/usr/bin/env node
// F4b browser audit (docs/specs/2026-11-27-ovis-usage-vendors-lock.md E8): the fork build's app in a real Chrome, over the
// real supervisor and proxy, on a private Herdr fixture, learning the Usage vendor lock the way the app does. The record
// holds counts, booleans and enums only — never payloads, paths, route strings, note text, timestamps or raw DevTools.
// Opt-in through Chrome's presence (HERDGATE_FRONTEND_TEST_CHROME, default /usr/bin/google-chrome), like the F3 audit.
//
//   node scripts/frontend/f4b-browser.mjs            # writes experiments/ovis-fork/evidence/f4b-usage-vendors.json
//   node scripts/frontend/f4b-browser.mjs --self-test
//
// The image under test is `frontend/ovis` (HERDGATE_FRONTEND_TEST_OVIS_DIR), whose `dist` must be the fork build. The
// cases, each with the Usage strip in the sidebar, Settings → Agents open and the setup guide open:
//   delayed   — the page's ask of /api/herdgate/fork never answers (the page's own fetch is wrapped): capability unknown
//   failed    — the ask fails as a network error does: capability unknown
//   notFound  — an older server answers 404: capability unknown
//   locked    — the real locked fork server: the scoped note, no vendor control
//   unlocked  — the real unlocked fork server (the fixture's operator setting on): upstream controls and requests
//   restart   — unlocked, the add-account dialog open with its provider-list request held in flight at the response
//               stage (Fetch domain: the request has left, its answer has not arrived), then the frontend restarts as
//               locked: from the capability's real transition to unknown (the page's history, with times) zero new
//               invocations and zero new locked-surface requests — counters compared as chronological prefixes, not
//               set sizes — the dialog is gone with its cleanup gated, and the held answer, delivered late as one that
//               would unlock, is discarded
// Two independent counters are read for every case: the fork build's invocations of the locked surface recorded at
// apiFetch's entry before any client guard (window.__herdgateForkAudit, fork build only), and the CDP page/worker
// requests of the locked surface (Network enabled on the page and on every attached service worker). The verdict is a
// pure function of the record — the capability each case must hold, the surfaces visited, the endpoint's answers, the
// note's four locales, and the restart's transition and dialog included — and the self-test proves that one locally
// blocked invocation and one server-blocked request each fail it, and that every missing observation does too.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer as createHttpServer } from "node:http";
import { join } from "node:path";
import { fixtureFrontend, fixtureHerdr, ownChild, scope, until } from "./fixture-runtime.mjs";

// the locked surface, judged as src/lib/fork.ts usageVendorsSurface judges it (server/fork.ts lockedUsagePath)
const LOCKED_PREFIXES = ["/api/usage/login", "/api/cliproxy"];
const LOCKED_PATHS = ["/api/usage/accounts"];
const pathnameOf = (path) => path.split(/[?#]/, 1)[0];
const lockedSurface = (path) => {
  const pathname = pathnameOf(path);
  if (LOCKED_PATHS.includes(pathname)) return true;
  return LOCKED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
};
const NOTE = "Vendor usage is locked on this host. The Usage feature does not read subscription sign-ins or call usage providers unless the operator turns it on.";
const evidenceFile = new URL("../../experiments/ovis-fork/evidence/f4b-usage-vendors.json", import.meta.url);
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
/** The endpoint's usage-vendors answer as an enum — `null` when it did not answer as the fork does. */
const answer = (json) => json !== null && json.fork === "herdgate" && typeof json.usage_vendors === "string" ? json.usage_vendors : null;
const image = process.env.HERDGATE_FRONTEND_TEST_OVIS_DIR ?? new URL("../../frontend/ovis/", import.meta.url).pathname;

/** The vendor controls the page can draw, as counts and booleans (never their content): `note` is the exact scoped
 *  text the page must draw, judged only where a note is drawn (absence is the boolean beside it). */
const vendorControls = (note) => {
  const buttons = [...document.querySelectorAll("button")];
  const noteNode = document.querySelector(".usage-note.usage-locked");
  return {
    usageMeters: document.querySelectorAll(".usage-chip, .usage-provider, .usage-strip").length,
    usageLockedNote: !!noteNode,
    addAccountButtons: buttons.filter((button) => /Add account/.test(button.textContent ?? "")).length,
    signInButtons: buttons.filter((button) => (button.getAttribute("aria-label") ?? "").startsWith("Sign in to ")).length,
    hubCard: !!document.querySelector(".usage-connection-card"),
    settingsLockedNote: !!document.querySelector(".settings-note.usage-locked"),
    noAccountsHint: [...document.querySelectorAll(".settings-note")].some((element) => /No accounts yet/.test(element.textContent ?? "")),
    accountDialog: !!document.querySelector(".usage-account-dialog"),
    setupSignInLinks: document.querySelectorAll(".setup-link").length,
    signInDialog: !!document.querySelector(".usage-sign-in-dialog"),
    noteMatches: noteNode === null ? null : (noteNode.textContent ?? null) === note,
  };
};
/** The fork build's audit hook, when the page carries one (the pristine build never does). Internal: times included. */
const auditFacts = () => {
  const audit = window.__herdgateForkAudit;
  if (!audit) return { hook: false };
  return { hook: true, capability: audit.usageVendors(), invocations: audit.lockedUsageRequests().map((entry) => [`${entry.method} ${entry.path}`, entry.at]), history: audit.history.map((entry) => [entry.capability, entry.at]) };
};
const pageDrawn = () => !!document.querySelector(".app");

// ---------------------------------------------------------------------------------------------
// The CDP record of requests, as a pure function of the event list, so that a self-test can prove what it counts
// ---------------------------------------------------------------------------------------------
/** The sessions of the page tab and of the service workers attached to it, as a set, from the event list. */
const sessionsOf = (events, tab) => {
  const workers = new Set(events.filter((event) => event.method === "Target.attachedToTarget" && event.sessionId === tab && /service_worker/.test(event.params.targetInfo.type)).map((event) => event.params.sessionId));
  return { of: (sessionId) => sessionId === tab ? "page" : workers.has(sessionId) ? "worker" : null };
};
/** Every request of the page tab and its service workers since `since`, chronological, with the times it was sent. */
export function requestsOf(events, tab, since = 0) {
  const { of } = sessionsOf(events, tab);
  const requests = [];
  for (const event of events) {
    if (event.at < since || event.method !== "Network.requestWillBeSent") continue;
    const by = of(event.sessionId);
    if (by === null) continue;
    const url = new URL(event.params.request.url);
    requests.push({ by, method: event.params.request.method, path: url.pathname, at: event.at });
  }
  return requests;
}
/** The locked-surface requests of the page tab and its service workers since `since`, chronological (internal). */
export function lockedRequestsOf(events, tab, since = 0) {
  return requestsOf(events, tab, since).filter((request) => lockedSurface(request.path));
}
/** The identities at or before a moment in time, from timestamped [identity, at] pairs — the restart's prefix. */
export const identitiesUpTo = (pairs, at) => pairs.filter(([, time]) => time <= at).map(([identity]) => identity);
/** The identities strictly after a moment in time — the restart's "new" set: an invocation between the real
 *  transition and its observation, or during the post-lock surface tour, lands here and fails the audit. */
export const identitiesAfter = (pairs, at) => pairs.filter(([, time]) => time > at).map(([identity]) => identity);
/** The requests paused by a held response (Fetch domain), chronological (internal: url and method stay here,
 *  the evidence carries only counts and booleans). */
export function pausedRequestsOf(events) {
  return events.filter((event) => event.method === "Fetch.requestPaused").map((event) => {
    const url = URL.parse(event.params.request?.url ?? "");
    return { requestId: event.params.requestId, at: event.at, sessionId: event.sessionId, method: event.params.request?.method ?? "GET", path: url?.pathname ?? "" };
  });
}

class Chrome {
  constructor(run, profile, extra = []) {
    this.run = run;
    this.sequence = 0;
    this.pending = new Map();
    this.events = [];
    this.hold = null;
    /** failed worker instrumentations this instance saw: a worker whose requests Network cannot see would make
     *  the audit blind exactly where the app could hide vendor traffic, so every failure is a defect. */
    this.workerInstrumentationFailures = 0;
    const child = ownChild(run, process.env.HERDGATE_FRONTEND_TEST_CHROME ?? "/usr/bin/google-chrome", [
      "--headless=new", "--remote-debugging-pipe", `--user-data-dir=${profile}`, "--window-size=1600,1000",
      "--disable-background-networking", "--no-first-run", "--no-default-browser-check", "--disable-breakpad",
      "--disable-crash-reporter", "--remote-allow-origins=*", ...extra, "about:blank",
    ], { env: { PATH: process.env.PATH, HOME: run.root, XDG_CONFIG_HOME: profile, TMPDIR: run.root, LANG: "C.UTF-8" },
      stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] }, async () => {
      if (!child.stdio[3].destroyed) await this.send("Browser.close", {}, undefined, true).catch(() => {});
    });
    this.input = child.stdio[3];
    this.input.on("error", () => {});
    let buffer = "";
    child.stdio[4].setEncoding("utf8").on("data", (chunk) => {
      buffer += chunk;
      let end;
      while ((end = buffer.indexOf("\0")) >= 0) {
        const message = JSON.parse(buffer.slice(0, end));
        buffer = buffer.slice(end + 1);
        if (message.id) this.pending.get(message.id)?.(message);
        else if (message.sessionId) {
          this.events.push({ at: Date.now(), sessionId: message.sessionId, method: message.method, params: message.params });
          // every attached worker reports its own requests: a worker request of the locked surface must be counted,
          // not evaded (review round 1) — also while a response hold is active
          if (message.method === "Target.attachedToTarget" && /service_worker/.test(message.params.targetInfo.type)) {
            const worker = message.params.sessionId;
            void this.send("Network.enable", {}, worker).then(() => {}, () => { this.workerInstrumentationFailures++; });
            if (this.hold) void this.send("Fetch.enable", { patterns: [{ urlPattern: this.hold.pattern, requestStage: "Response" }] }, worker).then(() => {}, () => { this.workerInstrumentationFailures++; });
          }
        }
      }
    });
  }
  send(method, params = {}, sessionId, closing = false) {
    const id = ++this.sequence;
    const signal = this.run.signal;
    if (!closing) signal.throwIfAborted();
    return new Promise((resolve, reject) => {
      const finish = (value, ok) => {
        clearTimeout(timer);
        this.pending.delete(id);
        signal.removeEventListener("abort", abort);
        (ok ? resolve : reject)(value);
      };
      const abort = () => finish(new Error("CDP deadline"), false);
      const timer = setTimeout(abort, closing ? 1500 : 10000);
      if (!closing) signal.addEventListener("abort", abort, { once: true });
      this.pending.set(id, (msg) => (msg.error ? finish(new Error(`CDP ${method} failed: ${msg.error.message}`), false) : finish(msg.result, true)));
      this.input.write(JSON.stringify({ id, method, params, sessionId }) + "\0", (error) => {
        if (error) finish(new Error("CDP pipe closed"), false);
      });
    });
  }
  async target() {
    const { targetId } = await this.send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await this.send("Target.attachToTarget", { targetId, flatten: true });
    await this.send("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: false, flatten: true }, sessionId);
    for (const domain of ["Network", "Page", "Runtime", "Log"]) await this.send(`${domain}.enable`, {}, sessionId);
    await this.send("Emulation.setFocusEmulationEnabled", { enabled: true }, sessionId);
    return sessionId;
  }
  async eval(tab, fn, ...args) {
    const result = await this.send("Runtime.evaluate", { expression: `(${fn})(...${JSON.stringify(args)})`, returnByValue: true, awaitPromise: true }, tab);
    if (result.exceptionDetails) throw new Error(`page probe failed: ${result.exceptionDetails.exception?.description ?? result.exceptionDetails.text}`);
    return result.result.value;
  }
  async click(tab, selector) {
    const point = await this.eval(tab, (selector) => {
      const node = document.querySelector(selector);
      if (!node || node.offsetParent === null) return null;
      const box = node.getBoundingClientRect();
      return { x: box.x + box.width / 2, y: box.y + Math.min(box.height / 2, 36) };
    }, selector);
    if (!point) return false;
    await this.send("Input.dispatchMouseEvent", { ...point, type: "mousePressed", button: "left", clickCount: 1 }, tab);
    await this.send("Input.dispatchMouseEvent", { ...point, type: "mouseReleased", button: "left", clickCount: 1 }, tab);
    return true;
  }
  lockedRequests(tab, since = 0) {
    return lockedRequestsOf(this.events, tab, since);
  }
  apiRequests(tab, since = 0) {
    return requestsOf(this.events, tab, since).filter((request) => request.path.startsWith("/api/"));
  }
  pausedRequests() {
    return pausedRequestsOf(this.events);
  }
  /** Holds responses of `pattern` at the response stage: the requests leave (counted, allowed), their answers do not
   *  arrive until fulfillHeld releases them — on the page and on every worker, now and as workers attach. */
  async holdResponses(tab, pattern) {
    this.hold = { pattern, sessions: [tab] };
    for (const event of this.events) {
      if (event.method === "Target.attachedToTarget" && event.sessionId === tab && /service_worker/.test(event.params.targetInfo.type)) this.hold.sessions.push(event.params.sessionId);
    }
    for (const session of this.hold.sessions) await this.send("Fetch.enable", { patterns: [{ urlPattern: pattern, requestStage: "Response" }] }, session);
  }
  /** Delivers a held response's answer late, as the body the server would have sent. The answer says whether the
   *  delivery itself succeeded — an error here would otherwise be swallowed and read as "discarded by the app". */
  async fulfillHeld(request, body) {
    await this.send("Fetch.fulfillRequest", { requestId: request.requestId, responseCode: 200, responseHeaders: [{ name: "content-type", value: "application/json" }, { name: "cache-control", value: "no-store" }], body: Buffer.from(JSON.stringify(body)).toString("base64") }, request.sessionId).catch((error) => {
      if (process.env.F4B_DEBUG) console.error(`fulfill ${request.method} ${request.path} session=${request.sessionId === undefined ? "page" : "worker"}: ${error.message}`);
      throw error;
    });
    return true;
  }
  /** Moves the hold to another pattern: requests already paused stay paused (their answers still wait), while
   *  only requests matching the new pattern are intercepted from now on. */
  async retargetHold(tab, pattern) {
    if (!this.hold) return;
    this.hold.pattern = pattern;
    for (const session of this.hold.sessions) await this.send("Fetch.enable", { patterns: [{ urlPattern: pattern, requestStage: "Response" }] }, session);
  }
  async releaseHold(tab) {
    if (!this.hold) return;
    for (const session of this.hold.sessions) await this.send("Fetch.disable", {}, session).catch(() => {});
    this.hold = null;
  }
}

// ---------------------------------------------------------------------------------------------
// The verdict, as a pure function of the record, so that a self-test can prove what fails it
// ---------------------------------------------------------------------------------------------
const QUIET_CASES = ["delayed", "failed", "notFound", "locked"];
const CASES = ["delayed", "failed", "notFound", "locked", "unlocked", "restart"];
const expectedCapability = (name) => name === "locked" ? "locked" : name === "unlocked" ? "unlocked" : name === "restart" ? "locked" : "unknown";
const anyVendorControl = (controls) => !!(controls.usageMeters || controls.addAccountButtons || controls.signInButtons || controls.hubCard || controls.accountDialog || controls.setupSignInLinks || controls.signInDialog);
const surfacesVisited = (surfaces) => !!surfaces && surfaces.settings === true && surfaces.agentsPage === true && surfaces.guide === true;
/** What is wrong with one case's record; empty when nothing is. */
const caseDefects = (name, c) => {
  const parts = [];
  if (!c.hook) parts.push("hook");
  if (c.capability !== expectedCapability(name)) parts.push("capability");
  // a worker CDP could not instrument would make every counter blind exactly where traffic could hide
  if ((c.workerFailures ?? 0) !== 0) parts.push("workerInstrumentation");
  if (name === "restart") {
    if (!c.surfaces?.settings || !c.surfaces?.agentsPage || !surfacesVisited(c.surfacesAfter)) parts.push("surfaces");
  } else if (!surfacesVisited(c.surfaces)) parts.push("surfaces");
  if (QUIET_CASES.includes(name)) {
    if (c.invocations !== 0) parts.push("invocations");
    if (c.cdpRequests !== 0) parts.push("cdpRequests");
    if (anyVendorControl(c.controls)) parts.push("vendorControl");
    // the accounts hint is an unlocked-only control: unknown draws nothing of the vendor surface either
    if (c.controls.noAccountsHint) parts.push("accountsHint");
    if (name === "locked" && (!c.controls.usageLockedNote || !c.controls.settingsLockedNote || c.controls.noteMatches !== true)) parts.push("lockNote");
    if (name !== "locked" && (c.controls.usageLockedNote || c.controls.settingsLockedNote || c.controls.noteMatches === false)) parts.push("lockNote");
  }
  if (name === "unlocked") {
    if (!c.controls.addAccountButtons || !c.controls.noAccountsHint || c.controls.usageLockedNote || c.controls.settingsLockedNote) parts.push("controls");
    // the upstream requests: the Hub's status on mount is of the locked surface, the usage report is not
    if (!c.hubStatusAsked || !c.usageReportAsked) parts.push("requests");
  }
  if (name === "restart") {
    if (c.transition !== true) parts.push("transition");
    if (c.dialogOpen !== true) parts.push("dialogOpen");
    if (c.dialogGone !== true) parts.push("dialogCleanup");
    // both held requests existed: the stale capability ask of the previous boot, and the dialog's provider list
    if (c.heldCapability !== true || c.heldProviderList !== true) parts.push("heldRequest");
    // both late deliveries left Chrome successfully — an error here must not read as "discarded by the app"
    if (c.staleCapabilityDelivered !== true) parts.push("staleDelivery");
    if (c.providerListDelivered !== true && c.providerListCanceled !== true) parts.push("staleDelivery");
    // the stale unlock answer is discarded: the capability stays locked, no vendor control appears
    if (c.staleCapabilityDiscarded !== true) parts.push("staleDiscarded");
    // the dialog's own answer arrives and is ignored: the dialog stays gone, nothing of it is drawn
    if (c.providerListIgnored !== true) parts.push("staleDiscarded");
    if (c.prefixStable !== true) parts.push("prefixStable");
    if (c.invocationsNew !== 0) parts.push("newInvocations");
    if (c.cdpRequestsNew !== 0) parts.push("newCdpRequests");
    if (anyVendorControl(c.controls)) parts.push("vendorControl");
    if (c.controls.noAccountsHint) parts.push("accountsHint");
    if (c.history?.at(-1) !== "locked") parts.push("historyEndsLocked");
  }
  return parts;
};
/** What is wrong with the instrumentation control (a real service worker's request of the locked surface on an
 *  isolated fixture); empty when the counters provably see worker traffic. */
const workerControlDefects = (control) => !control || control.byWorker < 1 || control.workerFailures !== 0 ? ["workerControl"] : [];
/** What is wrong with the endpoint's answers; empty when nothing is. */
const endpointDefects = (endpoint) => !endpoint || endpoint.fork !== true || ["inPage", "drive", "watch", "restarted"].some((key) => endpoint[key] !== "locked") || endpoint.unlocked !== "unlocked" ? ["endpoint"] : [];
/** `passed` only when every case ran without defect, the endpoint answered as expected and the note is in all four
 *  locales; anything not observed leaves the audit `incomplete`, never `passed`. */
const verdictOf = (out) => out.abortAt ? "aborted"
  : out.selfTest?.some((check) => !check.ok) || CASES.some((name) => out.cases[name] && caseDefects(name, out.cases[name]).length) || endpointDefects(out.endpoint).length
    || !["en", "ja", "ko", "zh"].every((language) => out.noteLocales?.[language] === true) || workerControlDefects(out.workerControl).length ? "failed"
  : CASES.some((name) => !out.cases[name]) ? "incomplete" : "passed";

/**
 * What must fail the audit, proven without a browser: the locked surface's shape, the counting of a worker's request,
 * the chronological-prefix comparison, and the verdict on one locally blocked invocation and one server-blocked
 * request — each alone — and on every missing observation the verdict needs. Run at the start of every audit
 * (`--self-test` runs it alone).
 */
function selfTest() {
  const controls = () => ({ usageMeters: 0, usageLockedNote: false, addAccountButtons: 0, signInButtons: 0, hubCard: false, settingsLockedNote: false, noAccountsHint: false, accountDialog: false, setupSignInLinks: 0, signInDialog: false, noteMatches: null });
  const lockedControls = () => ({ ...controls(), usageLockedNote: true, settingsLockedNote: true, noteMatches: true });
  const unlockedControls = () => ({ ...controls(), addAccountButtons: 1, noAccountsHint: true });
  const surfaces = () => ({ settings: true, agentsPage: true, guide: true });
  const case_ = (name, extra = {}) => ({ hook: true, capability: expectedCapability(name), invocations: 0, cdpRequests: 0,
    controls: name === "locked" ? lockedControls() : name === "unlocked" ? unlockedControls() : controls(), surfaces: surfaces(),
    ...(name === "unlocked" ? { hubStatusAsked: true, usageReportAsked: true } : {}),
    ...(name === "restart" ? { transition: true, dialogOpen: true, dialogGone: true, heldCapability: true, heldProviderList: true, staleCapabilityDelivered: true, staleCapabilityDiscarded: true, providerListDelivered: true, providerListCanceled: false, providerListIgnored: true, prefixStable: true, invocationsNew: 0, cdpRequestsNew: 0, history: ["unknown", "unlocked", "unknown", "locked"], surfacesAfter: surfaces() } : {}),
    ...extra });
  const endpoint = () => ({ fork: true, inPage: "locked", drive: "locked", watch: "locked", unlocked: "unlocked", restarted: "locked" });
  const out = (extra = {}) => ({ abortAt: null, cases: Object.fromEntries(CASES.map((name) => [name, case_(name)])), endpoint: endpoint(),
    noteLocales: { en: true, ja: true, ko: true, zh: true }, workerControl: { requests: 1, byWorker: 1, workerFailures: 0 }, ...extra });
  const check = (name, ok) => ({ name, ok: ok === true });
  // a page tab, a worker attached to it, and one request each: the worker's counts like the page's
  const tab = "tab";
  const events = [
    { at: 1, sessionId: tab, method: "Target.attachedToTarget", params: { targetInfo: { type: "service_worker" }, sessionId: "worker" } },
    { at: 2, sessionId: tab, method: "Network.requestWillBeSent", params: { request: { method: "GET", url: "http://127.0.0.1:1/api/usage" } } },
    { at: 3, sessionId: "worker", method: "Network.requestWillBeSent", params: { request: { method: "GET", url: "http://127.0.0.1:1/api/cliproxy" } } },
    { at: 4, sessionId: tab, method: "Network.requestWillBeSent", params: { request: { method: "POST", url: "http://127.0.0.1:1/api/usage/login/prompt?x=1" } } },
    { at: 5, sessionId: "other", method: "Network.requestWillBeSent", params: { request: { method: "GET", url: "http://127.0.0.1:1/api/usage/accounts" } } },
  ];
  return [
    check(  // inventory: the eight locked paths and their children are the locked surface, query or not; the report, the status line, neighbours and assets are not
    "inventory",
      ["/api/usage/login", "/api/usage/login?provider=claude", "/api/usage/login/prompt", "/api/usage/login/code", "/api/usage/login/cancel", "/api/usage/accounts", "/api/cliproxy", "/api/cliproxy/login", "/api/cliproxy/callback", "/api/cliproxy?x=1"].every(lockedSurface)
      && !["/api/usage", "/api/usage?refresh=1", "/api/usage/statusline", "/api/usage/logins", "/api/usage/loginx", "/api/cliproxyx", "/api/usage/accounts/x", "/api/herdgate/fork", "/assets/index.js", "/"].some(lockedSurface)),
    check(  // counting: a service worker's request of the locked surface is counted with the page's, and another session's is not
    "worker-counted",
      JSON.stringify(lockedRequestsOf(events, tab).map((request) => `${request.method} ${request.path}`)) === JSON.stringify(["GET /api/cliproxy", "POST /api/usage/login/prompt"])
      && requestsOf(events, tab).length === 3),
    check(  // verdict: one locally blocked invocation — recorded at apiFetch's entry, refused before it is sent — fails every quiet case
    "local-invocation-fails",
      QUIET_CASES.every((name) => caseDefects(name, case_(name, { invocations: 1 })).includes("invocations"))),
    check(  // verdict: one server-blocked request — seen by CDP on its way to the server — fails every quiet case
    "cdp-request-fails",
      QUIET_CASES.every((name) => caseDefects(name, case_(name, { cdpRequests: 1 })).includes("cdpRequests"))),
    check(  // verdict: a quiet case with a vendor control drawn fails
    "vendor-control-fails", QUIET_CASES.every((name) => {
      const bad = case_(name);
      bad.controls = { ...bad.controls, addAccountButtons: 1 };
      return caseDefects(name, bad).includes("vendorControl");
    })),
    check(  // verdict: a quiet case that did not reach its expected capability fails, locked or unknown
    "capability-fails", (() => {
      const flapped = case_("delayed", { capability: "locked" });
      const early = case_("locked", { capability: "unknown" });
      return caseDefects("delayed", flapped).includes("capability") && caseDefects("locked", early).includes("capability");
    })()),
    check(  // verdict: a case whose surfaces were not all visited fails, in every case including the restart
    "surfaces-fail", CASES.every((name) => {
      const bad = case_(name, { surfaces: { settings: true, agentsPage: false, guide: true } });
      return caseDefects(name, bad).includes("surfaces");
    })),
    check(  // verdict: the locked case needs both notes with the exact scoped text
    "locked-notes-fail", (() => {
      const text = case_("locked", { controls: { ...lockedControls(), noteMatches: false } });
      const missing = case_("locked", { controls: { ...lockedControls(), settingsLockedNote: false } });
      return caseDefects("locked", text).includes("lockNote") && caseDefects("locked", missing).includes("lockNote") && caseDefects("locked", case_("locked")).length === 0;
    })()),
    check(  // verdict: the unlocked case needs the upstream controls and the upstream requests
    "unlocked-controls-fail", (() => {
      const noControls = case_("unlocked", { controls: controls() });
      const noRequests = case_("unlocked", { hubStatusAsked: false });
      return caseDefects("unlocked", noControls).includes("controls") && caseDefects("unlocked", noRequests).includes("requests") && caseDefects("unlocked", case_("unlocked")).length === 0;
    })()),
    check(  // verdict: the restart case fails on a missing transition, a dialog that never opened, a request never held, a late answer not discarded, an unstable prefix, a new invocation, a new CDP request, unvisited surfaces or a history that does not end locked
    "restart-observations-fail",
      (() => {
        const defects = {
          transition: { transition: false }, dialogOpen: { dialogOpen: false }, dialogCleanup: { dialogGone: false },
          heldRequest: { heldCapability: false, heldProviderList: false },
          staleDelivery: { staleCapabilityDelivered: false, providerListDelivered: false, providerListCanceled: false },
          staleDiscarded: { staleCapabilityDiscarded: false, providerListIgnored: false }, prefixStable: { prefixStable: false },
          newInvocations: { invocationsNew: 1 }, newCdpRequests: { cdpRequestsNew: 1 },
          historyEndsLocked: { history: ["unknown", "unlocked"] }, surfaces: { surfacesAfter: { settings: true, agentsPage: true, guide: false } },
        };
        return Object.entries(defects).every(([defect, extra]) => caseDefects("restart", case_("restart", extra)).includes(defect))
          && caseDefects("restart", case_("restart")).length === 0;
      })()),
    check(  // verdict: the endpoint's answers are part of the verdict, each of them, and so are the note's locales
    "endpoint-locales-fail", (() => {
      const keys = ["inPage", "drive", "watch", "restarted", "unlocked", "fork"];
      const badEndpoint = (key, value) => verdictOf(out({ endpoint: { ...endpoint(), [key]: value } })) === "failed";
      return keys.every((key) => badEndpoint(key, key === "unlocked" ? "locked" : key === "fork" ? false : "unlocked"))
        && verdictOf(out({ noteLocales: { en: true, ja: false, ko: true, zh: true } })) === "failed"
        && verdictOf(out({ noteLocales: { en: true, ja: true, ko: true } })) === "failed"
        && verdictOf(out({ noteLocales: null })) === "failed";
    })()),
    check(  // verdict: a case whose worker instrumentation failed is failed, and so is a control that saw no worker traffic
    "worker-instrumentation-fails", (() => {
      const workerFailed = case_("locked", { workerFailures: 1 });
      return caseDefects("locked", workerFailed).includes("workerInstrumentation")
        && verdictOf(out({ workerControl: { requests: 1, byWorker: 0, workerFailures: 0 } })) === "failed"
        && verdictOf(out({ workerControl: { requests: 1, byWorker: 1, workerFailures: 1 } })) === "failed"
        && verdictOf(out({ workerControl: null })) === "failed";
    })()),
    check(  // verdict: the accounts hint is an unlocked-only control — a quiet case that draws it fails, locked or unknown
    "accounts-hint-fails", QUIET_CASES.every((name) => {
      const bad = case_(name);
      bad.controls = { ...bad.controls, noAccountsHint: true };
      return caseDefects(name, bad).includes("accountsHint");
    })),
    check(  // slicing: identities are split at the transition's own time — before it the prefix, after it the new set,
    // so an invocation between the real transition and its observation, or during the tour, is counted as new
    "transition-slicing", (() => {
      const pairs = [["GET /api/cliproxy", 10], ["GET /api/usage/login", 20], ["POST /api/usage/login", 30], ["GET /api/cliproxy", 40]];
      const transitionAt = 25;
      const prefix = identitiesUpTo(pairs, transitionAt);
      const fresh = identitiesAfter(pairs, transitionAt);
      return JSON.stringify(prefix) === JSON.stringify(["GET /api/cliproxy", "GET /api/usage/login"])
        && JSON.stringify(fresh) === JSON.stringify(["POST /api/usage/login", "GET /api/cliproxy"])
        && identitiesUpTo(pairs, 0).length === 0 && identitiesAfter(pairs, 40).length === 0
        && identitiesUpTo(pairs, 20).length === 2 && identitiesAfter(pairs, 20).length === 2;
    })()),
    check(  // verdict: the dialog's own reply may be torn down by the app's unmount-abort — a canceled interception with
    // the dialog already gone is the app's discard; a failure without that attribution is a defect
    "stale-delivery-classes", (() => {
      const delivered = case_("restart");
      const canceled = case_("restart", { providerListDelivered: false, providerListCanceled: true });
      const unexplained = case_("restart", { providerListDelivered: false, providerListCanceled: false });
      return caseDefects("restart", delivered).length === 0
        && caseDefects("restart", canceled).length === 0
        && caseDefects("restart", unexplained).includes("staleDelivery");
    })()),
    check(  // verdict: a note mismatch cannot be masked by a probe where no note exists (a sticky false in the merge)
    "note-mismatch-sticky", (() => {
      const mismatch = mergeControls({ usageLockedNote: true, noteMatches: false }, { usageLockedNote: false, noteMatches: null });
      const masked = mergeControls({ usageLockedNote: false, noteMatches: null }, { usageLockedNote: true, noteMatches: true });
      return mismatch.noteMatches === false && caseDefects("locked", case_("locked", { controls: { ...lockedControls(), noteMatches: false } })).includes("lockNote")
        && masked.noteMatches === true;
    })()),
    check(  // verdict: a case not run leaves the audit incomplete, never passed
    "incomplete-not-passed", verdictOf(out({ cases: Object.fromEntries(CASES.slice(0, 5).map((name) => [name, case_(name)])) })) === "incomplete"),
    check(  // verdict: a record without defect passes, and the self-test's own checks count
    "clean-record-passes", verdictOf(out()) === "passed"),
  ];
}
// the page's own fetch wrapped, before the app loads, for the three capability-answer cases: the wrap is the page's,
// and the app's every other request passes through untouched
const intercept = (mode) => `(() => {
  const fetch_ = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const url = typeof input === "string" ? input : input && input.url;
    if (typeof url === "string") {
      let pathname = null;
      try { pathname = new URL(url, location.origin).pathname; } catch { pathname = null; }
      if (pathname === "/api/herdgate/fork") {
        if (${mode === "delay"}) return new Promise(() => {});
        if (${mode === "fail"}) return Promise.reject(new TypeError("fixture: the endpoint did not answer"));
        return Promise.resolve(new Response("{}", { status: 404, headers: { "content-type": "application/json" } }));
      }
    }
    return fetch_(input, init);
  };
})();`;

/** The scoped note, as each dictionary carries it (the English text is the key itself): a presence check, never content. */
function noteLocales() {
  const note = { en: true };
  for (const language of ["ja", "ko", "zh"]) {
    const source = readFileSync(join(image, "src/lib/i18n." + language + ".ts"), "utf8");
    note[language] = source.includes('"' + NOTE + '":');
  }
  return note;
}

/** showUsage on through the API the app itself uses, before the page loads (the Usage strip is a sidebar row). */
async function usageOn(origin) {
  const current = await (await fetch(`${origin}/api/preferences`, { signal: AbortSignal.timeout(8000) })).json();
  const settings = { ...current.settings, showUsage: true };
  const response = await fetch(`${origin}/api/preferences`, { method: "PUT", headers: { "content-type": "application/json", origin, "x-herdr-machine": "1" }, body: JSON.stringify({ settings }), signal: AbortSignal.timeout(8000) });
  if (response.status !== 200) throw new Error(`showUsage could not be turned on (${response.status})`);
}

/** The union of two control probes: a control drawn at any step of the tour counts as drawn (counts keep their
 *  maximum, booleans their true, `noteMatches` its true — a probe without the note judges nothing). */
const mergeControls = (a, b) => {
  const merged = {};
  for (const [key, first] of Object.entries(a ?? {})) {
    const second = (b ?? {})[key];
    if (typeof first === "number" || typeof second === "number") merged[key] = Math.max(first ?? 0, second ?? 0);
    else if (key === "noteMatches") merged[key] = first === false || second === false ? false : first === true || second === true ? true : first ?? second ?? null;
    else merged[key] = first === true || second === true ? true : first === false || second === false ? false : first ?? second ?? false;
  }
  for (const [key, second] of Object.entries(b ?? {})) if (!(key in merged)) merged[key] = second;
  return merged;
};

/** Opens the three surfaces the spec names: the sidebar's Usage (already mounted), Settings → Agents, and the setup guide.
 *  The controls are probed at each step and merged, because the guide replaces the settings dialog it opens from. */
async function openSurfaces(run, chrome, tab, { guide = true } = {}) {
  const opened = { settings: false, agentsPage: false, guide: false };
  let controls = {};
  // the header's button toggles the dialog: if it is already open (a page that kept it through a restart), keep it
  const alreadyOpen = (await chrome.eval(tab, () => !!document.querySelector('[role="dialog"] .settings-tabs')).catch(() => false)) === true;
  opened.settings = alreadyOpen || await chrome.click(tab, '.app-header [aria-label*="ettings" i], button[title*="ettings" i], [data-action="settings"]');
  await sleep(1500);
  controls = mergeControls(controls, await chrome.eval(tab, vendorControls, NOTE));
  let agentTab = false;
  for (let attempt = 0; attempt < 10 && !agentTab; attempt++) {
    agentTab = (await chrome.eval(tab, () => {
      const node = document.querySelector('.settings-tab[data-settings-page="agents"]');
      if (!node) return false;
      node.click();
      return true;
    })) === true;
    if (!agentTab) await sleep(500);
  }
  opened.agentsPage = agentTab;
  await sleep(1500);
  controls = mergeControls(controls, await chrome.eval(tab, vendorControls, NOTE));
  if (guide) {
    // the setup guide opens from the Agents page, and the settings dialog closes for it
    const byText = await chrome.eval(tab, () => {
      const node = [...document.querySelectorAll("button")].find((button) => /Open setup guide/.test(button.textContent ?? ""));
      if (!node) return false;
      node.click();
      return true;
    });
    opened.guide = byText === true;
    await sleep(2000);
    controls = mergeControls(controls, await chrome.eval(tab, vendorControls, NOTE));
  }
  return { opened, controls };
}

/** The restart's loss, as the page's own history tells it: the first `unknown` after the last `unlocked` (the
 *  mount-time connect flapping stays before that), with its time — or null when the page never settled first. */
const lossTransitionAt = (history) => {
  let lastUnlocked = -1;
  for (let index = 0; index < history.length; index++) if (history[index][0] === "unlocked") lastUnlocked = index;
  if (lastUnlocked < 0) return null;
  for (let index = lastUnlocked + 1; index < history.length; index++) if (history[index][0] === "unknown") return { at: history[index][1] };
  return null;
};

async function audit() {
  const run = scope(600_000);
  const out = { phase: "F4b browser audit", chromeFound: existsSync(process.env.HERDGATE_FRONTEND_TEST_CHROME ?? "/usr/bin/google-chrome"), cases: {}, endpoint: null, noteLocales: null,
    selfTest: selfTest(), abortAt: null, errored: false, cleanup: false, verdict: null };
  let phase = "boot";
  const herdr = await fixtureHerdr(run, { name: "f4bbrowser" });
  try {
    herdr.write(["workspace", "create", "--cwd", herdr.root, "--label", "F4b browser", "--no-focus"]);
    if (!existsSync(join(image, "dist/sw.js"))) throw new Error(`no fork dist at ${image}/dist (build --fork and copy it to frontend/ovis/dist)`);
    out.noteLocales = noteLocales();

    // (a)(b)(c): the page's own ask of the fork endpoint never answers, fails, or answers 404 — the capability stays
    // unknown, and nothing of the vendor surface is drawn or asked
    for (const [name, mode] of [["delayed", "delay"], ["failed", "fail"], ["notFound", "404"]]) {
      phase = `case:${name}`;
      const frontend = await fixtureFrontend(run, herdr, "drive", { bun: undefined, ovis: image });
      const origin = frontend.origin;
      await usageOn(origin);
      const profile = join(run.root, `chrome-${name}`);
      mkdirSync(profile, { mode: 0o700 });
      const chrome = new Chrome(run, profile);
      const tab = await chrome.target();
      await chrome.send("Page.addScriptToEvaluateOnNewDocument", { source: intercept(mode) }, tab);
      const since = Date.now();
      await chrome.send("Page.navigate", { url: origin }, tab);
      await until(run, async () => (await chrome.eval(tab, pageDrawn).catch(() => false)), 25_000).catch(() => null);
      await sleep(4000);
      const { opened, controls } = await openSurfaces(run, chrome, tab);
      await sleep(3000);
      const facts = await chrome.eval(tab, auditFacts);
      const cdp = chrome.lockedRequests(tab, since);
      const workerFailures = chrome.workerInstrumentationFailures;
      out.cases[name] = { hook: facts.hook, capability: facts.capability, invocations: facts.invocations.length, cdpRequests: cdp.length, workerFailures,
        controls: mergeControls(controls, await chrome.eval(tab, vendorControls, NOTE)), surfaces: opened };
      await chrome.send("Browser.close", {}, undefined, true).catch(() => {});
      await frontend.stop();
    }

    // (d): the locked fork server — the scoped note where the meters and the accounts hint would be, nothing else
    phase = "case:locked";
    {
      const frontend = await fixtureFrontend(run, herdr, "drive", { bun: undefined, ovis: image });
      const origin = frontend.origin;
      await usageOn(origin);
      const profile = join(run.root, "chrome-locked");
      mkdirSync(profile, { mode: 0o700 });
      const chrome = new Chrome(run, profile);
      const tab = await chrome.target();
      const since = Date.now();
      await chrome.send("Page.navigate", { url: origin }, tab);
      await until(run, async () => (await chrome.eval(tab, pageDrawn).catch(() => false)), 25_000).catch(() => null);
      await sleep(4000);
      const { opened, controls } = await openSurfaces(run, chrome, tab);
      await sleep(3000);
      const facts = await chrome.eval(tab, auditFacts);
      const cdp = chrome.lockedRequests(tab, since);
      const workerFailures = chrome.workerInstrumentationFailures;
      out.cases.locked = { hook: facts.hook, capability: facts.capability, invocations: facts.invocations.length, cdpRequests: cdp.length, workerFailures,
        controls: mergeControls(controls, await chrome.eval(tab, vendorControls, NOTE)), surfaces: opened };
      // the endpoint the app asked with, as the page settled it, and as it answers through the proxy (both roles)
      const driveJson = await fetch(`${origin}/api/herdgate/fork`, { signal: run.signal }).then((response) => response.json()).catch(() => null);
      out.endpoint = { inPage: facts.capability, drive: answer(driveJson), watch: null, unlocked: null, restarted: null, fork: driveJson?.fork === "herdgate" };
      await chrome.send("Browser.close", {}, undefined, true).catch(() => {});
      await frontend.stop();
      const watch = await fixtureFrontend(run, herdr, "watch", { bun: undefined, ovis: image });
      const watchJson = await fetch(`${watch.origin}/api/herdgate/fork`, { signal: run.signal }).then((response) => response.json()).catch(() => null);
      out.endpoint.watch = answer(watchJson);
      if (watchJson?.fork !== "herdgate") out.endpoint.fork = false;
      await watch.stop();
    }

    // (e): the unlocked fork server — the upstream controls and the upstream requests
    phase = "case:unlocked";
    {
      const frontend = await fixtureFrontend(run, herdr, "drive", { bun: undefined, ovis: image, usageVendors: "on" });
      const origin = frontend.origin;
      await usageOn(origin);
      const profile = join(run.root, "chrome-unlocked");
      mkdirSync(profile, { mode: 0o700 });
      const chrome = new Chrome(run, profile);
      const tab = await chrome.target();
      const since = Date.now();
      await chrome.send("Page.navigate", { url: origin }, tab);
      await until(run, async () => (await chrome.eval(tab, pageDrawn).catch(() => false)), 25_000).catch(() => null);
      await sleep(4000);
      const { opened, controls } = await openSurfaces(run, chrome, tab);
      await sleep(3000);
      const facts = await chrome.eval(tab, auditFacts);
      const cdp = chrome.lockedRequests(tab, since);
      const workerFailures = chrome.workerInstrumentationFailures;
      const api = chrome.apiRequests(tab, since);
      out.cases.unlocked = { hook: facts.hook, capability: facts.capability, invocations: facts.invocations.length, cdpRequests: cdp.length, workerFailures,
        hubStatusAsked: cdp.some((request) => request.method === "GET" && request.path === "/api/cliproxy"),
        usageReportAsked: api.some((request) => request.method === "GET" && request.path === "/api/usage"),
        controls: mergeControls(controls, await chrome.eval(tab, vendorControls, NOTE)), surfaces: opened };
      const json = await fetch(`${origin}/api/herdgate/fork`, { signal: run.signal }).then((response) => response.json()).catch(() => null);
      out.endpoint.unlocked = answer(json);
      if (json?.fork !== "herdgate") out.endpoint.fork = false;
      await chrome.send("Browser.close", {}, undefined, true).catch(() => {});
      await frontend.stop();
    }

    // (f): unlocked, with TWO answers held in flight — the page's own capability ask of the previous boot (the mount
    // ask, held before anything else, unlock-shaped when delivered) and the add-account dialog's provider-list request
    // — then the frontend restarts as locked on the same port. From the capability's real transition to unknown, its
    // time read from the page's history, zero new invocations and zero new locked-surface requests through
    // stabilization AND the post-lock surface tour — the counters sliced at the transition's time and compared as
    // chronological prefixes — the dialog is gone with its cleanup gated, and both late deliveries leave Chrome
    // successfully and are discarded by the app: the stale unlock answer (capability stays locked) and the dialog's
    // own provider-list answer (nothing of it is drawn), each in its real response shape.
    phase = "case:restart";
    {
      const port = await freePort(run);
      const first = await fixtureFrontend(run, herdr, "drive", { bun: undefined, ovis: image, usageVendors: "on", port });
      const origin = first.origin;
      await usageOn(origin);
      const profile = join(run.root, "chrome-restart");
      mkdirSync(profile, { mode: 0o700 });
      const chrome = new Chrome(run, profile);
      const tab = await chrome.target();
      const since = Date.now();
      // the stale capability reply of the previous boot: the mount ask is held at the response stage from the start,
      // before anything else — its answer will only ever arrive after the restart, as one that would unlock
      await chrome.holdResponses(tab, `${origin}/api/herdgate/fork*`);
      await chrome.send("Page.navigate", { url: origin }, tab);
      await until(run, async () => (await chrome.eval(tab, pageDrawn).catch(() => false)), 25_000).catch(() => null);
      const staleAsk = await until(run, async () => chrome.pausedRequests().find((request) => request.path === "/api/herdgate/fork") ?? null, 15_000).catch(() => null);
      // the hold moves to the dialog's surface: later capability asks pass through, the mount ask stays paused
      await chrome.retargetHold(tab, `${origin}/api/usage/login*`);
      await until(run, async () => (await chrome.eval(tab, () => window.__herdgateForkAudit?.usageVendors() === "unlocked").catch(() => false)), 25_000).catch(() => null);
      await sleep(2000);
      // Settings → Agents open, the guide not yet (it would cover the dialog the restart needs in flight)
      const { opened, controls: before } = await openSurfaces(run, chrome, tab, { guide: false });
      await sleep(1000);
      // the dialog, and its provider-list request held at the response stage: the request leaves, its answer does not
      const dialogClick = await chrome.eval(tab, () => {
        const node = [...document.querySelectorAll("button")].find((button) => /Add account/.test(button.textContent ?? ""));
        if (!node) return false;
        node.click();
        return true;
      });
      await sleep(1500);
      const listAsk = chrome.pausedRequests().find((request) => request.path.startsWith("/api/usage/login")) ?? null;
      const dialogDrawn = await chrome.eval(tab, () => !!document.querySelector(".usage-account-dialog"));
      const dialogOpen = dialogClick === true && dialogDrawn === true && listAsk !== null;
      // no more interceptions: everything the restarted page asks passes through
      await chrome.retargetHold(tab, `${origin}/herdgate-nothing-matches*`);
      // the requests are in flight now: restart the frontend, as locked, on the same origin
      await first.stop();
      const second = await fixtureFrontend(run, herdr, "drive", { bun: undefined, ovis: image, usageVendors: "off", port });
      await usageOn(origin).catch(() => {});
      // the real transition to unknown after the capability had settled — its time is where the counters are sliced
      const transition = await until(run, async () => {
        const facts = await chrome.eval(tab, auditFacts).catch(() => null);
        return facts && facts.hook && lossTransitionAt(facts.history) !== null ? { at: lossTransitionAt(facts.history).at } : null;
      }, 30_000).catch(() => null);
      const transitionAt = transition?.at ?? null;
      await until(run, async () => (await chrome.eval(tab, () => window.__herdgateForkAudit?.usageVendors() === "locked").catch(() => false)), 60_000).catch(() => null);
      await sleep(4000);
      // late delivery 1: the stale capability answer of the previous boot, unlock-shaped, through the real response
      // shape the fork endpoint answers with — it must leave Chrome successfully and be discarded by the app
      const staleCapabilityDelivered = staleAsk !== null ? await chrome.fulfillHeld(staleAsk, { fork: "herdgate", usage_vendors: "unlocked" }).then(() => true, () => false) : false;
      // late delivery 2: the dialog's own provider-list answer, its real upstream shape — delivered successfully and
      // ignored: the dialog is gone, nothing of it may be drawn
      const providerListBody = { providers: [
        { id: "claude", cli: "Claude Code", installed: true, local: true, separate_home: true },
        { id: "codex", cli: "Codex CLI", installed: true, local: true, separate_home: true },
        { id: "cursor", cli: "Cursor CLI (agent)", installed: true, local: true, separate_home: false },
        { id: "copilot", cli: "GitHub CLI (gh)", installed: true, local: true, separate_home: false },
        { id: "grok", cli: "Grok", installed: true, local: true, separate_home: false },
        { id: "antigravity", cli: "Antigravity CLI (agy)", installed: true, local: true, separate_home: false },
        { id: "opencode", cli: "opencode", installed: true, local: true, separate_home: false },
      ] };
      // late delivery 2: the dialog's own provider-list answer, its real upstream shape. The app may have torn the
      // request down itself at the capability flip — the dialog's unmount aborts its fetch, the app's own discard,
      // stronger than ignoring an answer — so a delivery that fails as an invalidated interception while the dialog
      // is already unmounted is the app's cancellation, attributed with both facts; anything else fails the audit.
      let providerListDelivered = false;
      let providerListCanceled = false;
      if (listAsk !== null) {
        const dialogGoneBefore = !(await chrome.eval(tab, () => !!document.querySelector(".usage-account-dialog")));
        const outcome = await chrome.fulfillHeld(listAsk, providerListBody)
          .then(() => "delivered", (error) => /InterceptionId/i.test(String(error?.message)) ? "canceled" : "failed");
        providerListDelivered = outcome === "delivered";
        providerListCanceled = outcome === "canceled" && dialogGoneBefore;
      }
      await sleep(2500);
      const facts = await chrome.eval(tab, auditFacts);
      const settled = await chrome.eval(tab, vendorControls, NOTE);
      const staleCapabilityDiscarded = facts.capability === "locked" && !anyVendorControl(settled);
      const providerListIgnored = staleCapabilityDiscarded && !(await chrome.eval(tab, () => !!document.querySelector(".usage-account-dialog")));
      // the third surface once the lock settled: the setup guide opens and stays quiet, like the settings page before it
      const toured = await openSurfaces(run, chrome, tab).catch(() => ({ opened: {}, controls: {} }));
      await sleep(3000);
      // the final counters, read after the tour: sliced at the transition's time, compared as chronological prefixes,
      // with nothing at all after the transition — neither between it and this observation, nor during the tour
      const final = await chrome.eval(tab, auditFacts);
      const invocationPairs = final.invocations.map(([route, at]) => [route, at]);
      const cdpPairs = chrome.lockedRequests(tab, since).map((request) => [`${request.method} ${request.path}`, request.at]);
      const invocationsAfter = invocationPairs.map(([identity]) => identity);
      const invocationsBefore = transitionAt !== null ? identitiesUpTo(invocationPairs, transitionAt) : null;
      const cdpAfter_ = cdpPairs.map(([identity]) => identity);
      const cdpBefore = transitionAt !== null ? identitiesUpTo(cdpPairs, transitionAt) : null;
      const prefixStable = invocationsBefore !== null && cdpBefore !== null
        && JSON.stringify(invocationsAfter.slice(0, invocationsBefore.length)) === JSON.stringify(invocationsBefore)
        && JSON.stringify(cdpAfter_.slice(0, cdpBefore.length)) === JSON.stringify(cdpBefore);
      await chrome.releaseHold(tab);
      out.cases.restart = { hook: facts.hook, capability: final.capability, history: final.history.map(([capability]) => capability), workerFailures: chrome.workerInstrumentationFailures,
        transition: transitionAt !== null, dialogOpen, dialogGone: dialogOpen !== true || providerListIgnored,
        heldCapability: staleAsk !== null, heldProviderList: listAsk !== null,
        staleCapabilityDelivered, staleCapabilityDiscarded, providerListDelivered, providerListCanceled, providerListIgnored,
        invocations: invocationsAfter.length, invocationsNew: transitionAt !== null ? identitiesAfter(invocationPairs, transitionAt).length : 0,
        cdpRequests: cdpAfter_.length, cdpRequestsNew: transitionAt !== null ? identitiesAfter(cdpPairs, transitionAt).length : 0,
        prefixStable, controls: mergeControls(settled, mergeControls(toured.controls, await chrome.eval(tab, vendorControls, NOTE))),
        surfaces: opened, surfacesAfter: toured.opened };
      const json = await fetch(`${origin}/api/herdgate/fork`, { signal: run.signal }).then((response) => response.json()).catch(() => null);
      out.endpoint.restarted = answer(json);
      if (json?.fork !== "herdgate") out.endpoint.fork = false;
      await chrome.send("Browser.close", {}, undefined, true).catch(() => {});
      await second.stop();
    }

    // the instrumentation's own control, a negative one: a purpose-built isolated fixture — no Ovis app, no Herdr
    // session, its own Chrome — whose service worker fetches a locked-surface path. The counters must SEE the
    // worker's request, or they are blind exactly where vendor traffic could hide; a failed worker instrumentation
    // fails here too, before any case is believed.
    phase = "case:workerControl";
    {
      const fixtureOrigin = await new Promise((resolve) => {
        const server = createHttpServer((request, response) => {
          if (request.url === "/sw.js") {
            response.writeHead(200, { "content-type": "application/javascript" }).end(
              'self.addEventListener("message", (event) => { if (event.data === "ask") event.waitUntil(fetch("/api/usage/login").catch(() => {})); });\n');
          } else if (request.url === "/") {
            response.writeHead(200, { "content-type": "text/html" }).end(
              '<!doctype html><script>(async () => { const registration = await navigator.serviceWorker.register("/sw.js"); await navigator.serviceWorker.ready; registration.active.postMessage("ask"); })();</script>');
          } else {
            response.writeHead(403, { "content-type": "application/json" }).end("{}");
          }
        });
        server.listen(0, "127.0.0.1", () => resolve(`http://127.0.0.1:${server.address().port}`));
        run.defer(() => { server.close(); });
      });
      const profile = join(run.root, "chrome-worker-control");
      mkdirSync(profile, { mode: 0o700 });
      const chrome = new Chrome(run, profile);
      const tab = await chrome.target();
      const since = Date.now();
      await chrome.send("Page.navigate", { url: fixtureOrigin }, tab);
      await until(run, async () => chrome.lockedRequests(tab, since).some((request) => request.by === "worker"), 20_000).catch(() => null);
      const requests = chrome.lockedRequests(tab, since);
      out.workerControl = { requests: requests.length, byWorker: requests.filter((request) => request.by === "worker").length, workerFailures: chrome.workerInstrumentationFailures };
      await chrome.send("Browser.close", {}, undefined, true).catch(() => {});
    }
  } catch (error) {
    out.abortAt = phase;
    out.errored = true;
  }
  out.cleanup = await run.close();
  out.verdict = verdictOf(out);
  mkdirSync(new URL(".", evidenceFile), { recursive: true });
  writeFileSync(evidenceFile, JSON.stringify(out, null, 2) + "\n");
  console.log(JSON.stringify({ verdict: out.verdict, abortAt: out.abortAt, errored: out.errored, cleanup: out.cleanup,
    selfTest: out.selfTest.every((check) => check.ok), failed: Object.entries(out.cases).filter(([name, c]) => caseDefects(name, c).length).map(([name, c]) => [name, caseDefects(name, c)]),
    cases: Object.fromEntries(Object.entries(out.cases).map(([name, c]) => [name, { capability: c.capability, invocations: c.invocations, cdpRequests: c.cdpRequests }])),
    endpoint: out.endpoint, noteLocales: out.noteLocales }));
  if (out.verdict !== "passed" || !out.cleanup) process.exitCode = 1;
}

/** A loopback port the restart case can pin (the page must keep its origin across the restart). */
async function freePort(run) {
  const { createServer } = await import("node:http");
  for (let attempt = 0; attempt < 20; attempt++) {
    const probe = createServer();
    const ready = new Promise((resolve) => probe.listen(0, "127.0.0.1", resolve));
    await ready;
    const port = probe.address().port;
    await new Promise((resolve) => probe.close(resolve));
    if (port > 0) return port;
  }
  throw new Error("no free loopback port for the restart case");
}

if (process.env.HERDR_TEST_LIVE === "1") throw new Error("never run the audit against the operator's session");
if (process.argv.includes("--self-test")) {
  const checks = selfTest();
  console.log(JSON.stringify(checks));
  process.exit(checks.every((check) => check.ok) ? 0 : 1);
}
await audit();
