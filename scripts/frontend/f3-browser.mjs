#!/usr/bin/env node
// F3 browser audit (docs/specs/2026-11-26-ovis-f3-f5-delivery.md items 4 and 5): the fork's app bundle in a real Chrome,
// over the real supervisor and proxy, on a private Herdr fixture. Counts and route names only are persisted: never
// payloads, screenshots or raw DevTools. Opt-in: HERDGATE_FRONTEND_TEST_CHROME (default /usr/bin/google-chrome).
//
//   node scripts/frontend/f3-browser.mjs            # writes experiments/ovis-fork/evidence/f3-browser.json
//
// The image under test is `frontend/ovis` (HERDGATE_FRONTEND_TEST_OVIS_DIR), whose `dist` must be the fork's build. What it
// measures, per proxy role, with the page's own requests and those of its service workers classified separately:
//   mount        — Herdgate wordmark, title and PWA name; current host and workspace permissions in desktop/phone drawer;
//                  every request from navigation until the app is drawn and 10 s after, by route; a request to a retired
//                  route is a defect, and so is the bundle's own console line that it asked for one (the server's 410 is
//                  never what keeps the page quiet)
//   sw           — the served /sw.js is the fork's worker; the page's controller answers the identity handshake; the worker
//                  registers no push, pushsubscriptionchange or notification-answer handler and calls no telemetry route
//   interaction  — Settings opens and every one of its pages is visited: anything that asks a retired route is a defect
//   staleData    — localStorage holding an account URL, a server id and a relay address: the page still draws, and makes
//                  no non-origin and no retired request
//   use          — the terminal takes typing (drive), the sidebar's workspace rows open, then 30 s of polls
//   warm         — a reload under the installed fork worker
//   restart      — the Ovis server is stopped under the page and restarted by the supervisor: the page reconnects
// and once, the upgrade boundary: the SAME origin first serves the pristine build (its worker installs, its page saves
// an IndexedDB device and a pending push, localStorage an account URL and a server id), then the fork's app: the page
// draws only under the fork's worker, proven by the handshake.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createReadStream } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { fixtureFrontend, fixtureHerdr, ownChild, scope, until } from "./fixture-runtime.mjs";

// server/fork.ts's inventory: the retired /api/ groups, and the two retired outside it — the hosted account return page and
// the hosted relay shell's prefix (`/s`, `/s/…`: hostedShellPath), which the static shell served before the cut
const RETIRED = new RegExp("^/api/(?:auth|account|devices|relay|portal|telemetry|push|updates|access)(?:/|$)|^/api/(?:herdr/update|runtime/move)(?:/|$)|^/api/machines/(?!(?:events|local)(?:/|$))[^/]+|^/callback(?:/|$)|^/s(?:/|$)");
// judged on the pathname alone, as the server judges `new URL(request.url).pathname`: a recorded path may carry its query
const pathnameOf = (path) => path.split(/[?#]/, 1)[0];
const retired = (path) => RETIRED.test(pathnameOf(path));
const evidenceFile = new URL("../../experiments/ovis-fork/evidence/f3-browser.json", import.meta.url);
const originOf = (url) => url.replace(/^ws/, "http");
const redact = (text) => text.replace(/https?:\/\/127\.0\.0\.1:\d+/g, "<origin>");
const consoleLines = (facts) => facts.filter((line) => line.type !== "exception").map((line) => ({ by: line.by, type: line.type, text: redact(line.text), ...(line.path ? { path: line.path } : {}) }));
const exceptions = (facts) => facts.filter((line) => line.type === "exception").map((line) => redact(line.text));
const routes = (requests) => [...new Set(requests.map((request) => request.path.split("?")[0]))].sort();
const retiredRequests = (requests) => requests.filter((request) => retired(request.path)).map((request) => request.path).sort();
const nonOrigin = (requests, origin) => requests.filter((request) => request.origin !== origin).map((request) => `${request.origin}${request.path.split("?")[0]}`).sort();
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

export class Chrome {
  constructor(run, profile, extra = []) {
    this.run = run;
    this.sequence = 0;
    this.pending = new Map();
    this.events = [];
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
        else if (message.sessionId) this.events.push({ at: Date.now(), sessionId: message.sessionId, method: message.method, params: message.params });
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
    // the page's own service workers (the fork's, or an installed upstream one) report their network and console here too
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
  /** Requests, console and sockets of the page tab `tab` and of the service workers attached to it, since `since`. */
  facts(tab, since = 0) {
    const workers = new Set(this.events.filter((event) => event.method === "Target.attachedToTarget" && event.sessionId === tab && /service_worker/.test(event.params.targetInfo.type)).map((event) => event.params.sessionId));
    const of = (sessionId) => sessionId === tab ? "page" : workers.has(sessionId) ? "worker" : null;
    const requests = [];
    const console_ = [];
    const sockets = [];
    for (const event of this.events) {
      const by = of(event.sessionId);
      if (by === null || event.at < since) continue;
      if (event.method === "Network.requestWillBeSent") {
        const url = new URL(event.params.request.url);
        requests.push({ at: event.at, by, method: event.params.request.method, path: url.pathname + url.search, origin: url.origin, type: event.params.type });
      } else if (event.method === "Network.webSocketCreated") sockets.push({ at: event.at, by, url: event.params.url });
      else if (event.method === "Runtime.consoleAPICalled" && ["error", "warning", "assert"].includes(event.params.type)) {
        console_.push({ at: event.at, by, type: event.params.type, text: event.params.args.map((arg) => arg.value ?? arg.description ?? "").join(" ").slice(0, 300) });
      } else if (event.method === "Runtime.exceptionThrown") {
        console_.push({ at: event.at, by, type: "exception", text: String(event.params.exceptionDetails?.exception?.description ?? event.params.exceptionDetails?.text ?? "").slice(0, 300) });
      } else if (event.method === "Log.entryAdded" && event.params.entry.level === "error") {
        console_.push({ at: event.at, by, type: "log", text: String(event.params.entry.text).slice(0, 300), path: event.params.entry.url ? new URL(event.params.entry.url).pathname : null });
      }
    }
    return { requests, console: console_, sockets };
  }
}

// ---------------------------------------------------------------------------------------------
// The verdict, as pure functions of what was recorded, so that a self-test can prove what fails it
// ---------------------------------------------------------------------------------------------
const PHASES = ["mount", "interaction", "staleData", "use", "warm", "restart"];
const DRAWN = ["mount", "staleData", "use", "warm", "restart"];
const failedPhases = (x, phases = PHASES) => phases.filter((phase) => x[phase].retiredRequests.length || x[phase].retiredAttempts.length || x[phase].nonOriginRequests.length || x[phase].exceptions.length)
  .concat(phases.filter((phase) => DRAWN.includes(phase) && x[phase].drawn === false));
/** What is wrong with one role's record; empty when nothing is. */
const roleDefects = (r) => {
  const worker = r.servedWorker;
  const parts = failedPhases(r);
  if (!worker.forkMarker || worker.pushHandlerRegistered || worker.subscriptionChangeRegistered || worker.telemetryCallUngated || worker.subscribeUngated || !worker.identityHandler) parts.push("servedWorker");
  if (r.shell.accountMeta || r.shell.accountOrigin) parts.push("shell");
  if (!worker.skipWaiting || !worker.clientsClaim || !worker.build) parts.push("servedWorker");
  // every handshake the audit observed answered the served worker's BUILD, and the page's own meta id (mount, and the reloaded page's after the warm reload)
  if (r.mount.handshakeVersionIsWorkerBuild !== true || r.warm.handshakeVersionIsWorkerBuild !== true || r.mount.pageBuild !== worker.build || r.warm.pageBuild !== worker.build) parts.push("handshakeVersion");
  if (r.mount.cloudChunksLoaded?.length) parts.push("cloudChunksLoaded");
  const { identity, machine } = r.mount;
  if (!identity.title || !identity.wordmark || !identity.appleTitle || !identity.manifest || !r.interaction.attribution ||
      !machine.named || !machine.canCreate || !machine.workspaces || !machine.refolds || !machine.narrow) parts.push("herdgateIdentity");
  const events = r.workerEvents;
  if (!events.workerAttached || events.build !== "herdgate-fork" || events.shown?.length || events.requests?.length || events.retiredRequests.length || events.nonOriginRequests.length) parts.push("workerEvents");
  return parts;
};
const upgradeRan = (out) => out.upgrade !== null && out.upgrade.status === undefined;
const insecureRan = (out) => out.insecure.status !== "not-run";
const upgradeDefects = (u) => [...failedPhases(u, ["mount"]), ...(!u.seeded.upstreamWorker || u.mount.handshake.reply?.build !== "herdgate-fork" || u.mount.handshakeVersionIsWorkerBuild !== true || u.mount.pageBuild !== u.forkWorkerBuild || u.forkWorkerBuild === null ? ["upgrade"] : [])];
const insecureDefects = (i) => (i.isSecureContext === false && i.serviceWorker === false && i.gateShown === true && i.drawn === false && /secure context/.test(i.message ?? "") && i.apiRequests === 0 && i.sockets.length === 0 && i.exceptions.length === 0 ? [] : ["insecure"]);
/** `passed` only when the self-test holds, no role, the upgrade and the insecure origin are without defect, and both ran; a phase not run is `incomplete`, never `passed`. */
const verdictOf = (out) => out.abortAt ? "aborted"
  : out.selfTest?.some((check) => !check.ok) || Object.values(out.roles).some((r) => roleDefects(r).length) || (upgradeRan(out) && upgradeDefects(out.upgrade).length) || (insecureRan(out) && insecureDefects(out.insecure).length) ? "failed"
  : !upgradeRan(out) || !insecureRan(out) || Object.keys(out.roles).length !== 2 ? "incomplete" : "passed";

/**
 * What must fail the audit, proven without a browser: the inventory (the hosted shell's prefix included), the classification
 * of a hosted-shell request as retired in a phase, the handshake triple on mount and after the warm reload, and the verdict
 * on each. Run at the start of every audit (`--self-test` runs it alone).
 */
function selfTest() {
  const build = "a0cf1d324c62";
  const origin = "http://127.0.0.1:1";
  const phase = (extra = {}) => ({ apiRequests: 0, apiRoutes: [], retiredRequests: [], retiredAttempts: [], workerRequests: [], nonOriginRequests: [], sockets: [], exceptions: [], console: [], drawn: true, ...extra });
  const role = () => ({ originPort: 1, servedWorker: { forkMarker: true, identityHandler: true, skipWaiting: true, clientsClaim: true, pushHandlerRegistered: false, subscriptionChangeRegistered: false, telemetryCallUngated: false, subscribeUngated: false, build },
    shell: { accountMeta: false, accountOrigin: false }, workerEvents: { workerAttached: true, build: "herdgate-fork", shown: [], requests: [], retiredRequests: [], nonOriginRequests: [] },
    ...Object.fromEntries(PHASES.map((name) => [name, phase()])),
    mount: phase({ handshakeVersionIsWorkerBuild: true, pageBuild: build, cloudChunksLoaded: [], identity: { title: true, wordmark: true, appleTitle: true, manifest: true },
      machine: { named: true, canCreate: true, workspaces: true, refolds: true, narrow: true } }),
    interaction: phase({ attribution: true }), warm: phase({ handshakeVersionIsWorkerBuild: true, pageBuild: build }) });
  const out = (extra = {}) => ({ abortAt: null, roles: { drive: role(), watch: role() }, upgrade: { seeded: { upstreamWorker: true }, forkWorkerBuild: build, mount: phase({ handshake: { reply: { build: "herdgate-fork" } }, handshakeVersionIsWorkerBuild: true, pageBuild: build }) },
    insecure: { isSecureContext: false, serviceWorker: false, gateShown: true, drawn: false, message: "needs a secure context", apiRequests: 0, sockets: [], exceptions: [] }, ...extra });
  const failedWith = (bad) => verdictOf(out({ roles: { drive: bad, watch: role() } })) === "failed";
  const check = (name, ok) => ({ name, ok: ok === true });
  const hosted = phaseFacts({ requests: [{ path: "/s/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/~render", origin, by: "page", method: "GET", type: "Document" }, { path: "/assets/index-x.js", origin, by: "page", method: "GET", type: "Script" },
    { path: "/s?x=1", origin, by: "page", method: "GET", type: "Document" }, { path: "/s/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/~render?x=1", origin, by: "worker", method: "GET", type: "Fetch" },
    { path: "/callback?x=1", origin, by: "page", method: "GET", type: "Document" }, { path: "/api/account?x=1", origin, by: "page", method: "GET", type: "Fetch" }],
    console: [], sockets: [] }, origin, {});
  return [
    check("inventory: the hosted shell's prefix and /callback are retired, query or not; assets, the worker script and other paths are not",
      ["/s", "/s/", "/s/<id>/", "/s/<id>/~render", "/s?x=1", "/s/<id>/~render?x=1", "/callback", "/callback?x=1", "/callback#fragment", "/s?x=1#fragment"].every(retired) && !["/assets/index-x.js", "/sw.js", "/settings", "/sitemap.xml", "/", "/settings?x=1", "/assets/x.js?x=1", "/callbacks?x=1", "/s%3Fx"].some(retired)),
    check("phaseFacts: a hosted-shell or /callback request is a retired request of its phase, from the page or the worker, query or not",
      JSON.stringify(hosted.retiredRequests) === JSON.stringify(["/api/account?x=1", "/callback?x=1", "/s/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/~render", "/s/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/~render?x=1", "/s?x=1"])),
    check("verdict: retired paths with queries fail the audit in every phase", ["/s?x=1", "/s/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/~render?x=1", "/callback?x=1"].every((path) => PHASES.every((name) => {
      const bad = role();
      const facts = phaseFacts({ requests: [{ path, origin, by: "page" }], console: [], sockets: [] }, origin);
      bad[name] = { ...bad[name], ...facts };
      return facts.retiredRequests.length === 1 && roleDefects(bad).includes(name) && failedWith(bad);
    }))),
    check("verdict: a record without defect passes", verdictOf(out()) === "passed" && roleDefects(role()).length === 0),
    check("verdict: an unnamed single local machine fails", (() => { const bad = role(); bad.mount.machine.named = false; return failedWith(bad); })()),
    check("verdict: one hosted-shell request in any phase fails the audit", PHASES.every((name) => { const bad = role(); bad[name] = phase({ ...bad[name], retiredRequests: ["/s/<id>/~render"] }); return roleDefects(bad).includes(name) && failedWith(bad); })),
    check("verdict: the warm reload's page meta id must equal the worker's BUILD (and the reply)", (() => { const bad = role(); bad.warm.pageBuild = "000000000000"; return roleDefects(bad).includes("handshakeVersion") && failedWith(bad); })()),
    check("verdict: the insecure origin or the upgrade not run leaves the audit incomplete, never passed",
      verdictOf(out({ insecure: { status: "not-run", reason: "x" } })) === "incomplete" && verdictOf(out({ upgrade: { status: "not-run", reason: "x" } })) === "incomplete"),
  ];
}
const invoked = process.argv[1] !== undefined && pathToFileURL(process.argv[1]).href === import.meta.url;
if (invoked && process.argv.includes("--self-test")) {
  const checks = selfTest();
  console.log(JSON.stringify(checks));
  process.exit(checks.every((check) => check.ok) ? 0 : 1);
}

/**
 * Fires the three cloud events at the worker that controls the page, inside that worker (its own DevTools session): a
 * `push` with a payload, a `pushsubscriptionchange`, and a `notificationclick` on a notification whose data names a
 * prompt. Returns what the worker then did: the notifications it showed and the requests it made (counts and routes).
 */
async function fireWorkerEvents(chrome, tab) {
  const worker = chrome.events.find((event) => event.method === "Target.attachedToTarget" && event.sessionId === tab && event.params.targetInfo.type === "service_worker")?.params.sessionId;
  if (!worker) return { workerAttached: false, shown: null, requests: null };
  const answer = await chrome.eval(worker, async () => {
    const shown = [];
    const requests = [];
    // a real pane id of this page, if the page carries one: the upstream worker's answer path posts to a pane route
    const paneId = (await self.clients.matchAll({ includeUncontrolled: true })).map((client) => new URL(client.url).searchParams.get("pane") ?? new URL(client.url).hash.slice(1)).find((id) => id) ?? "f3-audit";
    const originalShow = self.registration?.showNotification?.bind(self.registration);
    if (originalShow) self.registration.showNotification = (...args) => { shown.push(String(args[0])); return Promise.resolve(); };
    const fetch_ = self.fetch;
    self.fetch = (input, init) => { requests.push(`${init?.method ?? "GET"} ${new URL(typeof input === "string" ? input : input.url, self.location.origin).pathname}`); return new Response("", { status: 410 }); };
    try {
      self.dispatchEvent(new PushEvent("push", { data: new Blob([JSON.stringify({ type: "prompt", prompt_id: "f3-audit", title: "f3", body: "f3" })]) }));
      self.dispatchEvent(new PushEvent("pushsubscriptionchange", { newSubscription: null }));
    } catch (error) { return { error: String(error?.name ?? error) }; }
    // NotificationEvent is not constructible in a worker: an Event carrying the notification's fields is what a handler reads
    const clients = await self.clients.matchAll({ includeUncontrolled: true });
    const click = new Event("notificationclick");
    Object.defineProperties(click, { notification: { value: { title: "f3", body: "f3", data: { prompt_id: "f3-audit", type: "prompt", pane_id: paneId }, close() {} } }, action: { value: "" }, client: { value: clients[0] ?? null } });
    self.dispatchEvent(click);
    await new Promise((done) => setTimeout(done, 1500));
    self.fetch = fetch_;
    if (originalShow) self.registration.showNotification = originalShow;
    return { workerAttached: true, build: typeof HERDGATE_FORK === "undefined" ? "pristine" : HERDGATE_FORK ? "herdgate-fork" : "pristine", shown, requests };
  });
  return answer;
}

// asks the controlling worker who it is, on a private port, as the fork page's own gate does
const askIdentity = () => {
  const worker = navigator.serviceWorker?.controller;
  if (!worker) return { controller: false };
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = (event) => resolve({ controller: true, reply: event.data });
    worker.postMessage({ type: "sw-identity" }, [channel.port2]);
    setTimeout(() => resolve({ controller: true, reply: null }), 2000);
  });
};
/** The build id the page's shell carries (index.html's meta, scripts/fork-build.ts): what the handshake must answer. */
const pageBuild = () => document.querySelector('meta[name="herdgate-fork-build"]')?.getAttribute("content") ?? null;
const pageState = () => ({
  app: !!document.querySelector(".app"),
  // real local data drawn: the workspace rows and the terminal rows of this PC (counts only)
  workspaces: document.querySelectorAll("#workspace-drawer [data-workspace]").length,
  ghosttyRows: document.querySelectorAll(".pane-frame .ghostty-row").length,
  gate: !!document.querySelector(".app-crash"),
});
const machineDrawer = (name, drive, toggle = false) => {
  const drawer = document.querySelector("#workspace-drawer");
  const groups = drawer?.querySelectorAll(".machine-group") ?? [];
  const row = groups[0];
  const title = row?.querySelector(".machine-header button.machine-title");
  const create = row?.querySelector(".machine-header button.machine-new");
  const workspace = row?.querySelector("[data-workspace]");
  const visible = (node) => node?.getBoundingClientRect().width > 0 && node?.getBoundingClientRect().height > 0;
  const named = groups.length === 1 && visible(title) && title.querySelector(".machine-name")?.textContent === name;
  const canCreate = visible(create) && create.disabled === !drive;
  const workspaces = visible(workspace);
  if (!toggle) return { named, canCreate, workspaces };
  if (!named || !workspaces || title.getAttribute("aria-expanded") !== "true") return false;
  title.click();
  return true;
};

async function checkBrand(chrome, tab, run, origin, role) {
  const [{ machines }, manifest] = await Promise.all(["/api/machines", "/manifest.webmanifest"].map(async (path) => {
    const response = await fetch(`${origin}${path}`, { signal: run.signal });
    if (!response.ok) throw new Error(`fixture did not serve ${path}`);
    return await response.json();
  }));
  const identity = await chrome.eval(tab, () => ({
    title: /^(?:.* · )?Herdgate$/.test(document.title),
    wordmark: [...document.querySelectorAll(".brand")].some((el) => el.getClientRects().length > 0 && el.textContent.trim() === "Herdgate" && el.querySelector('img[src="/icons/herdgate-192.png"]')?.naturalWidth === 192),
    appleTitle: document.querySelector('meta[name="apple-mobile-web-app-title"]')?.content === "Herdgate",
  }));
  identity.manifest = manifest.name === "Herdgate" && manifest.short_name === "Herdgate" && manifest.id === "/";
  const local = machines.find((machine) => machine.kind === "local");
  const drive = role === "drive";
  const desktop = await chrome.eval(tab, machineDrawer, local?.name ?? null, drive);
  const title = "#workspace-drawer .machine-header .machine-title";
  const collapsed = (open) => chrome.eval(tab, (selector, open) => document.querySelector(selector)?.getAttribute("aria-expanded") === String(open), title, open);
  let refolds = false;
  if (await chrome.eval(tab, machineDrawer, local?.name ?? null, drive, true)) {
    await until(run, () => collapsed(false));
    await chrome.click(tab, title);
    refolds = await until(run, () => collapsed(true));
  }
  let narrow = false;
  await chrome.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: false }, tab);
  try {
    await until(run, () => chrome.eval(tab, () => innerWidth === 390));
    // The layout may already have the drawer open; don't click it closed in that case.
    const shown = () => chrome.eval(tab, () => document.querySelector("#drawer-toggle")?.getAttribute("aria-expanded") === "true");
    if (!await shown()) await chrome.click(tab, "#drawer-toggle");
    if (await until(run, shown, 3000).catch(() => false)) {
      const fields = await chrome.eval(tab, machineDrawer, local?.name ?? null, drive);
      narrow = fields.named && fields.canCreate && fields.workspaces;
    }
  } finally {
    await chrome.send("Emulation.clearDeviceMetricsOverride", {}, tab);
  }
  return { identity, machine: { ...desktop, refolds, narrow } };
}

const SETTINGS_NAV = '[role="dialog"] nav button, [role="dialog"] [role="tablist"] button, .settings-nav button';
/** The facts of one phase, in the shape the evidence keeps. */
function phaseFacts(facts, origin, extra = {}) {
  const api = facts.requests.filter((request) => request.path.startsWith("/api/") || request.path === "/ws");
  const defects = facts.console.filter((line) => /removed in Herdgate/.test(line.text));
  // retired requests are counted over every request of the phase, the page's and the worker's, /api/ or not: a hosted-shell
  // or /callback request is retired wherever it appears
  return { apiRequests: api.length, apiRoutes: routes(api), retiredRequests: retiredRequests(facts.requests), retiredAttempts: defects.map((line) => line.text.split(" ")[1]).sort(),
    workerRequests: facts.requests.filter((request) => request.by === "worker").map((request) => request.path.split("?")[0]).sort(),
    nonOriginRequests: nonOrigin(facts.requests, origin), sockets: facts.sockets.map((socket) => new URL(socket.url).pathname),
    exceptions: exceptions(facts.console), console: consoleLines(facts.console), ...extra };
}

async function audit() {
  const run = scope(480_000);
  const out = { phase: "F3 browser audit", at: new Date().toISOString(), chrome: process.env.HERDGATE_FRONTEND_TEST_CHROME ?? "/usr/bin/google-chrome", roles: {}, insecure: { status: "not-run", reason: "not reached" }, upgrade: null,
    selfTest: selfTest(), abortAt: null, cleanup: false, verdict: null };
  let phase = "boot";
  const herdr = await fixtureHerdr(run, { name: "f3browser" });
  try {
    const { root_pane: pane } = herdr.write(["workspace", "create", "--cwd", herdr.root, "--label", "F3 browser", "--no-focus"]);
    const image = process.env.HERDGATE_FRONTEND_TEST_OVIS_DIR ?? new URL("../../frontend/ovis/", import.meta.url).pathname;
    const pristineDist = process.env.HERDGATE_FRONTEND_TEST_PRISTINE_DIST ?? "/tmp/hg-f3/pristine-dist";
    for (const role of ["drive", "watch"]) {
      phase = `${role}:frontend`;
      const frontend = await fixtureFrontend(run, herdr, role, { bun: undefined, ovis: image });
      const origin = frontend.origin;
      const served = await (await fetch(`${origin}/sw.js`, { signal: run.signal })).text();
      const shell = await (await fetch(`${origin}/`, { headers: { accept: "text/html" }, signal: run.signal })).text();
      const profile = join(run.root, `chrome-${role}`);
      mkdirSync(profile, { mode: 0o700 });
      const chrome = new Chrome(run, profile);
      const result = { originPort: Number(new URL(origin).port), servedWorker: { forkMarker: /const HERDGATE_FORK = true;/.test(served), identityHandler: /sw-identity/.test(served), skipWaiting: /skipWaiting\(/.test(served), clientsClaim: /clients\.claim\(/.test(served),
        build: /^const BUILD = "([0-9a-f]+)";$/m.exec(served)?.[1] ?? null },
        shell: { accountMeta: /ovis-pc-account-service/.test(shell), accountOrigin: /account\.ovis\.sh/.test(shell) } };
      phase = `${role}:mount`;
      const tab = await chrome.target();
      const since = Date.now();
      await chrome.send("Page.navigate", { url: origin }, tab);
      // the fork's page draws only after its worker's handshake: give it the bound the page gives itself
      const settled = await until(run, async () => { const s = await chrome.eval(tab, pageState); return (s.app || s.gate) && s; }, 25_000).catch(() => null);
      await sleep(10_000);
      const state = await chrome.eval(tab, pageState);
      const handshake = await chrome.eval(tab, askIdentity);
      const registration = await chrome.eval(tab, async () => { const r = await navigator.serviceWorker?.getRegistration(); return r ? { scope: r.scope.replace(location.origin, "<origin>"), active: r.active?.state ?? null, script: r.active ? new URL(r.active.scriptURL).pathname : null } : null; });
      // the fork's worker, asked to behave as on a push, a subscription change and a notification click (the upstream
      // worker's three cloud events): whatever it does is counted — requests, notifications — in the worker's own session
      phase = `${role}:worker-events`;
      const eventSince = Date.now();
      const events = await fireWorkerEvents(chrome, tab);
      await sleep(3000);
      result.workerEvents = { ...events, ...phaseFacts(chrome.facts(tab, eventSince), origin) };
      delete result.workerEvents.drawn;
      phase = `${role}:brand`;
      const brand = await checkBrand(chrome, tab, run, origin, role);
      const mountFacts = chrome.facts(tab, since);
      const pageBuildAt = await chrome.eval(tab, pageBuild);
      result.mount = phaseFacts(mountFacts, origin, { ...brand, drawn: settled?.app === true, workspaces: state.workspaces, ghosttyRows: state.ghosttyRows, handshake, registration, handshakeBuild: handshake.reply?.build ?? null, pageBuild: pageBuildAt,
        handshakeVersionIsWorkerBuild: handshake.reply?.version === result.servedWorker.build && handshake.reply?.version === pageBuildAt, cloudChunksLoaded: mountFacts.requests.filter((request) => /\/(SignInReturn|boot|shell)-[\w-]+\.js/.test(request.path)).map((request) => request.path.split("/").pop().split("-")[0]).sort() });
      phase = `${role}:interaction`;
      const interactSince = Date.now();
      const opened = await chrome.click(tab, '.app-header [aria-label*="ettings" i], button[title*="ettings" i], [data-action="settings"]');
      await sleep(1500);
      const pages = await chrome.eval(tab, (nav) => [...document.querySelectorAll(nav)].map((node) => node.textContent?.trim()).filter(Boolean), SETTINGS_NAV);
      const visited = [];
      let attribution = false;
      for (let index = 0; index < Math.min(pages.length, 20); index++) {
        const clicked = await chrome.eval(tab, (nav, index) => { const node = [...document.querySelectorAll(nav)][index]; if (!node) return null; node.click(); return node.textContent?.trim() ?? null; }, SETTINGS_NAV, index);
        visited.push(clicked);
        await sleep(700);
        attribution ||= await chrome.eval(tab, () => {
          const link = document.querySelector('.settings-about a[href="https://github.com/devswha/ovis"]');
          return !!link?.getClientRects().length && link.textContent.trim() === "Ovis (MIT)";
        });
      }
      result.interaction = phaseFacts(chrome.facts(tab, interactSince), origin, { settingsOpened: opened, pages: pages.length, visited: visited.filter(Boolean), attribution });
      await chrome.eval(tab, () => { document.querySelector('[role="dialog"] button[aria-label*="lose" i], [role="dialog"] .dialog-close, .settings-dialog .btn-close')?.click(); document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
      // stale cloud data must cause no request
      phase = `${role}:stale-data`;
      await chrome.eval(tab, () => {
        localStorage.setItem("ovis:account-service", "https://account.ovis.sh");
        localStorage.setItem("ovis:server-id", "a".repeat(32));
        localStorage.setItem("ovis:relay", "wss://relay.ovis.sh");
        localStorage.setItem("ovis:shell-pc", JSON.stringify({ server_id: "b".repeat(32), relay: "wss://relay.ovis.sh" }));
      });
      const staleSince = Date.now();
      await chrome.send("Page.reload", {}, tab);
      await until(run, async () => (await chrome.eval(tab, pageState)).app, 25_000).catch(() => null);
      await sleep(5_000);
      result.staleData = phaseFacts(chrome.facts(tab, staleSince), origin, { drawn: (await chrome.eval(tab, pageState)).app });
      // the retained product in use: the terminal takes typing (a drive page), the sidebar's workspace rows open, then 30 s of polls
      phase = `${role}:use`;
      const useSince = Date.now();
      const typed = await chrome.eval(tab, () => {
        const terminal = document.querySelector('.pane-frame[aria-current="true"] .pane-terminal, .pane-frame .pane-terminal');
        if (!(terminal instanceof HTMLElement)) return false;
        terminal.focus();
        return document.activeElement === terminal;
      });
      if (typed && role === "drive") {
        for (const key of "f3audit") {
          await chrome.send("Input.dispatchKeyEvent", { type: "keyDown", key, text: key }, tab);
          await chrome.send("Input.dispatchKeyEvent", { type: "keyUp", key }, tab);
        }
        for (let i = 0; i < 7; i++) {
          await chrome.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Backspace", code: "Backspace", windowsVirtualKeyCode: 8 }, tab);
          await chrome.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Backspace", code: "Backspace", windowsVirtualKeyCode: 8 }, tab);
        }
      }
      const rows = await chrome.eval(tab, () => [...document.querySelectorAll("#workspace-drawer [data-workspace]")].slice(0, 3).map((node) => node.getAttribute("data-workspace")));
      for (const id of rows) {
        await chrome.eval(tab, (id) => { const node = document.querySelector(`#workspace-drawer [data-workspace="${CSS.escape(id)}"]`); (node?.closest("button, [role=button], a") ?? node)?.click(); }, id);
        await sleep(800);
      }
      await sleep(30_000);
      result.use = phaseFacts(chrome.facts(tab, useSince), origin, { typed, workspaceRows: rows.length, seconds: 30 });
      // warm: a reload under the installed fork worker
      phase = `${role}:warm`;
      const warmSince = Date.now();
      await chrome.send("Page.reload", {}, tab);
      await until(run, async () => (await chrome.eval(tab, pageState)).app, 25_000).catch(() => null);
      await sleep(8_000);
      const warmState = await chrome.eval(tab, pageState);
      const warmHandshake = await chrome.eval(tab, askIdentity);
      const warmPageBuild = await chrome.eval(tab, pageBuild);
      result.warm = phaseFacts(chrome.facts(tab, warmSince), origin, { drawn: warmState.app, workspaces: warmState.workspaces, ghosttyRows: warmState.ghosttyRows, handshake: warmHandshake, pageBuild: warmPageBuild,
        handshakeVersionIsWorkerBuild: warmHandshake.reply?.version === result.servedWorker.build && warmHandshake.reply?.version === warmPageBuild });
      // the server stopped under the page and restarted by the supervisor: the page reconnects and asks nothing retired
      phase = `${role}:restart`;
      const restartSince = Date.now();
      const before = frontend.status();
      process.kill(frontend.pid, "SIGTERM");
      const back = await until(run, async () => { const s = frontend.status(); return s.status === "ready" && (s.restarts ?? 0) > (before.restarts ?? 0) && s; }, 45_000).catch(() => null);
      await until(run, async () => fetch(`${origin}/api/health`, { signal: AbortSignal.timeout(3000) }).then((r) => r.json(), () => null).then((h) => h?.ok === true), 45_000).catch(() => null);
      await sleep(12_000);
      result.restart = phaseFacts(chrome.facts(tab, restartSince), origin, { restarts: back?.restarts ?? null, drawn: (await chrome.eval(tab, pageState)).app });
      await chrome.send("Browser.close", {}, undefined, true).catch(() => {});
      await frontend.stop();
      out.roles[role] = result;
    }
    // an insecure origin (plain http under a name that is not loopback: no service worker container): the page fails
    // closed, says why, and asks nothing. The fork's dist from a static server, reached under a name Chrome resolves to
    // loopback (--host-resolver-rules), in a Chrome of its own with no origin treated as secure.
    phase = "insecure";
    {
      const dist = join(image, "dist");
      if (!existsSync(join(dist, "sw.js"))) {
        out.insecure = { status: "not-run", reason: `no fork dist at ${dist} (build --fork and copy it to frontend/ovis/dist)` };
      } else {
        const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".ico": "image/x-icon", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".wasm": "application/wasm" };
        const insecureHost = "f3-insecure.test";
        const static_ = createServer((request, response) => {
          const path = new URL(request.url, "http://static").pathname;
          const file = join(dist, path === "/" ? "index.html" : path);
          if (!file.startsWith(dist) || !existsSync(file)) { response.writeHead(404).end(); return; }
          response.writeHead(200, { "content-type": types[file.slice(file.lastIndexOf("."))] ?? "application/octet-stream" });
          createReadStream(file).pipe(response);
        });
        await new Promise((resolve) => static_.listen(0, "127.0.0.1", resolve));
        const origin = `http://${insecureHost}:${static_.address().port}`;
        const profile = join(run.root, "chrome-insecure");
        mkdirSync(profile, { mode: 0o700 });
        const chrome = new Chrome(run, profile, [`--host-resolver-rules=MAP ${insecureHost} 127.0.0.1`]);
        const tab = await chrome.target();
        const since = Date.now();
        await chrome.send("Page.navigate", { url: `${origin}/` }, tab);
        const settled = await until(run, async () => { const s = await chrome.eval(tab, pageState); return (s.app || s.gate) && s; }, 25_000).catch(() => null);
        await sleep(4_000);
        const context = await chrome.eval(tab, () => ({ isSecureContext: window.isSecureContext, serviceWorker: "serviceWorker" in navigator, message: document.querySelector(".app-crash .error-message")?.textContent ?? null, retry: !!document.querySelector(".app-crash button") }));
        const facts = chrome.facts(tab, since);
        out.insecure = { ...phaseFacts(facts, origin, { drawn: settled?.app === true, gateShown: settled?.gate === true, ...context }), staticServer: true };
        await chrome.send("Browser.close", {}, undefined, true).catch(() => {});
        await new Promise((resolve) => static_.close(resolve));
      }
    }
    // the upgrade boundary, once. Until the fork's worker controls the page, the installed upstream worker may still
    // handle push, notificationclick and pushsubscriptionchange: so the fork page must draw nothing and open no socket
    // until the handshake proves its worker.
    if (!existsSync(join(pristineDist, "sw.js"))) {
      out.upgrade = { status: "not-run", reason: `pristine dist not found at ${pristineDist} (set HERDGATE_FRONTEND_TEST_PRISTINE_DIST)` };
    } else {
      phase = "upgrade:seed";
      const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".ico": "image/x-icon", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".wasm": "application/wasm" };
      const upstream = createServer((request, response) => {
        const path = new URL(request.url, "http://seed").pathname;
        const file = join(pristineDist, path === "/" ? "index.html" : path);
        if (!file.startsWith(pristineDist) || !existsSync(file)) { response.writeHead(404).end(); return; }
        response.writeHead(200, { "content-type": types[file.slice(file.lastIndexOf("."))] ?? "application/octet-stream", "service-worker-allowed": "/" });
        createReadStream(file).pipe(response);
      });
      await new Promise((resolve) => upstream.listen(0, "127.0.0.1", resolve));
      const seedPort = upstream.address().port;
      const seedOrigin = `http://127.0.0.1:${seedPort}`;
      const profile = join(run.root, "chrome-upgrade");
      mkdirSync(profile, { mode: 0o700 });
      const chrome = new Chrome(run, profile, [`--unsafely-treat-insecure-origin-as-secure=${seedOrigin}`]);
      const seedTab = await chrome.target();
      await chrome.send("Page.navigate", { url: `${seedOrigin}/` }, seedTab);
      await until(run, async () => chrome.eval(seedTab, async () => (await navigator.serviceWorker?.getRegistration())?.active?.state === "activated"), 25_000).catch(() => null);
      await chrome.eval(seedTab, async () => {
        localStorage.setItem("ovis:account-service", "https://account.ovis.sh");
        localStorage.setItem("ovis:server-id", "a".repeat(32));
        const db = await new Promise((resolve, reject) => {
          const request = indexedDB.open("ovis-relay", 2);
          request.onupgradeneeded = () => { const db = request.result; if (!db.objectStoreNames.contains("devices")) db.createObjectStore("devices", { keyPath: "id" }); if (!db.objectStoreNames.contains("pending-push")) db.createObjectStore("pending-push", { keyPath: "server_id" }); };
          request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
        });
        await new Promise((resolve, reject) => {
          const tx = db.transaction(["devices", "pending-push"], "readwrite");
          tx.objectStore("devices").put({ id: "c".repeat(16), label: "synthetic phone", server_id: "a".repeat(32) });
          tx.objectStore("pending-push").put({ server_id: "a".repeat(32), endpoint: "https://push.example.test/synthetic", at: Date.now() });
          tx.oncomplete = resolve; tx.onerror = () => reject(tx.error);
        });
        db.close();
      });
      const seeded = await chrome.eval(seedTab, async () => {
        const reg = await navigator.serviceWorker?.getRegistration();
        const workerText = reg ? await (await fetch(reg.active?.scriptURL ?? "/sw.js")).text() : "";
        return { active: reg?.active?.state ?? null, upstreamWorker: workerText.length > 0 && !/const HERDGATE_FORK = true;/.test(workerText), pushHandler: /addEventListener\("push",/.test(workerText), localStorage: Object.keys(localStorage).sort() };
      });
      // what the upstream worker does on the three cloud events, by its own code, while it still controls the page:
      // the residual the spec names (its fetches are answered by the stub here, so nothing leaves Chrome)
      const upstreamEvents = await fireWorkerEvents(chrome, seedTab);
      await chrome.send("Page.close", {}, seedTab).catch(() => {});
      // the pristine static server gives way to the fork's own proxy on the same port
      await new Promise((resolve) => upstream.close(resolve));
      phase = "upgrade:fork";
      const frontend = await fixtureFrontend(run, herdr, "drive", { bun: undefined, ovis: image, port: seedPort });
      const forkWorkerBuild = /^const BUILD = "([0-9a-f]+)";$/m.exec(await (await fetch(`${seedOrigin}/sw.js`, { signal: run.signal })).text())?.[1] ?? null;
      const tab = await chrome.target();
      const since = Date.now();
      await chrome.send("Page.navigate", { url: `${seedOrigin}/` }, tab);
      const settled = await until(run, async () => { const s = await chrome.eval(tab, pageState); return (s.app || s.gate) && s; }, 25_000).catch(() => null);
      const controlMs = Date.now() - since;
      await sleep(5_000);
      const handshake = await chrome.eval(tab, askIdentity);
      const pageBuildAt = await chrome.eval(tab, pageBuild);
      const registration = await chrome.eval(tab, async () => { const r = await navigator.serviceWorker?.getRegistration(); return r ? { active: r.active?.state ?? null, script: r.active ? new URL(r.active.scriptURL).pathname : null } : null; });
      out.upgrade = { seeded, upstreamEvents, controlMs, forkWorkerBuild, mount: phaseFacts(chrome.facts(tab, since), seedOrigin, { drawn: settled?.app === true, workspaces: settled?.workspaces, handshake, registration, pageBuild: pageBuildAt,
        handshakeVersionIsWorkerBuild: handshake.reply?.version === forkWorkerBuild && handshake.reply?.version === pageBuildAt }) };
      await chrome.send("Browser.close", {}, undefined, true).catch(() => {});
      await frontend.stop();
    }
  } catch (error) {
    out.abortAt = phase;
    out.error = error.message === "fixture condition timed out" ? "timeout" : String(error.message ?? error).slice(0, 300);
  }
  out.cleanup = await run.close();
  const failed = Object.entries(out.roles).filter(([, r]) => roleDefects(r).length);
  const upgradeFailed = upgradeRan(out) && upgradeDefects(out.upgrade).length > 0;
  const insecureFailed = insecureRan(out) && insecureDefects(out.insecure).length > 0;
  out.verdict = verdictOf(out);
  mkdirSync(new URL(".", evidenceFile), { recursive: true });
  writeFileSync(evidenceFile, JSON.stringify(out, null, 2) + "\n");
  console.log(JSON.stringify({ verdict: out.verdict, abortAt: out.abortAt, error: out.error, cleanup: out.cleanup, selfTest: out.selfTest.every((check) => check.ok), failed: failed.map(([role, r]) => [role, roleDefects(r)]), upgradeFailed,
    upgradeRan, insecureFailed, roles: Object.fromEntries(Object.entries(out.roles).map(([role, r]) => [role, { mount: r.mount.apiRoutes.length, use: r.use.apiRequests, restarts: r.restart.restarts }])), upgrade: out.upgrade ? out.upgrade.status ?? { drawn: out.upgrade.mount.drawn, controlMs: out.upgrade.controlMs } : null,
    insecure: out.insecure?.status ?? { secure: out.insecure.isSecureContext, sw: out.insecure.serviceWorker, gate: out.insecure.gateShown, api: out.insecure.apiRequests } }));
  if (out.verdict !== "passed" || !out.cleanup) process.exitCode = 1;
}

if (invoked) {
  if (process.env.HERDR_TEST_LIVE === "1") throw new Error("never run the audit against the operator's session");
  await audit();
}
