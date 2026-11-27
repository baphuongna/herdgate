#!/usr/bin/env node
// F4b browser audit (docs/specs/2026-11-27-ovis-usage-vendors-lock.md E8): the fork build's app in a real Chrome, over the
// real supervisor and proxy, on a private Herdr fixture, learning the Usage vendor lock the way the app does. Counts,
// route names and booleans only are persisted: never payloads, screenshots or raw DevTools. Opt-in through Chrome's
// presence (HERDGATE_FRONTEND_TEST_CHROME, default /usr/bin/google-chrome), like the F3 audit.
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
//   restart   — unlocked, a dialog open with its request in flight, then the frontend restarts as locked: from the
//               transition to unknown, zero new invocations and zero new locked-surface requests, controls stay absent
// Two independent counters are read for every case: the fork build's invocations of the locked surface recorded at
// apiFetch's entry before any client guard (window.__herdgateForkAudit, fork build only), and the CDP page/worker
// requests of the locked surface. The verdict on them is a pure function of the record, and the self-test proves that
// one locally blocked invocation and one server-blocked request each fail it.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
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
const image = process.env.HERDGATE_FRONTEND_TEST_OVIS_DIR ?? new URL("../../frontend/ovis/", import.meta.url).pathname;

/** The vendor controls the page can draw, as counts and booleans (never their content). */
const vendorControls = () => {
  const buttons = [...document.querySelectorAll("button")];
  return {
    usageMeters: document.querySelectorAll(".usage-chip, .usage-provider, .usage-strip").length,
    usageLockedNote: !!document.querySelector(".usage-note.usage-locked"),
    addAccountButtons: buttons.filter((button) => /Add account/.test(button.textContent ?? "")).length,
    signInButtons: buttons.filter((button) => (button.getAttribute("aria-label") ?? "").startsWith("Sign in to ")).length,
    hubCard: !!document.querySelector(".usage-connection-card"),
    settingsLockedNote: !!document.querySelector(".settings-note.usage-locked"),
    noAccountsHint: [...document.querySelectorAll(".settings-note")].some((note) => /No accounts yet/.test(note.textContent ?? "")),
    accountDialog: !!document.querySelector(".usage-account-dialog"),
    setupSignInLinks: document.querySelectorAll(".setup-link").length,
    signInDialog: !!document.querySelector(".usage-sign-in-dialog"),
    noteText: document.querySelector(".usage-note.usage-locked")?.textContent ?? null,
  };
};
/** The fork build's audit hook, when the page carries one (the pristine build never does). */
const auditFacts = () => {
  const audit = window.__herdgateForkAudit;
  if (!audit) return { hook: false };
  return { hook: true, capability: audit.usageVendors(), invocations: audit.lockedUsageRequests().map((entry) => `${entry.method} ${entry.path}`), history: audit.history.map((entry) => [entry.capability, entry.at]) };
};
const pageDrawn = () => !!document.querySelector(".app");

class Chrome {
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
  /** The locked-surface requests of the page tab and its service workers since `since`, by route (counts only). */
  lockedRequests(tab, since = 0) {
    return this.requestsOf(tab, since).filter((request) => lockedSurface(request.path)).map((request) => `${request.method} ${request.path}`).sort();
  }
  /** Every API route the page tab and its service workers asked since `since` (counts only). */
  apiRoutes(tab, since = 0) {
    return this.requestsOf(tab, since).filter((request) => request.path.startsWith("/api/")).map((request) => `${request.method} ${request.path}`).sort();
  }
  requestsOf(tab, since = 0) {
    const workers = new Set(this.events.filter((event) => event.method === "Target.attachedToTarget" && event.sessionId === tab && /service_worker/.test(event.params.targetInfo.type)).map((event) => event.params.sessionId));
    const of = (sessionId) => sessionId === tab ? "page" : workers.has(sessionId) ? "worker" : null;
    const requests = [];
    for (const event of this.events) {
      const by = of(event.sessionId);
      if (by === null || event.at < since) continue;
      if (event.method === "Network.requestWillBeSent") {
        const url = new URL(event.params.request.url);
        requests.push({ method: event.params.request.method, path: url.pathname });
      }
    }
    return requests;
  }
}

// ---------------------------------------------------------------------------------------------
// The verdict, as a pure function of the record, so that a self-test can prove what fails it
// ---------------------------------------------------------------------------------------------
const QUIET_CASES = ["delayed", "failed", "notFound", "locked"];
const anyVendorControl = (controls) => !!(controls.usageMeters || controls.addAccountButtons || controls.signInButtons || controls.hubCard || controls.accountDialog || controls.setupSignInLinks || controls.signInDialog);
const caseDefects = (name, c) => {
  const parts = [];
  if (!c.hook) parts.push("hook");
  if (QUIET_CASES.includes(name)) {
    if (c.invocations.length) parts.push("invocations");
    if (c.cdpRequests.length) parts.push("cdpRequests");
    if (anyVendorControl(c.controls)) parts.push("vendorControl");
    if (name === "locked" && (!c.controls.usageLockedNote || !c.controls.settingsLockedNote || c.controls.noteText !== NOTE)) parts.push("lockNote");
    if (name !== "locked" && (c.controls.usageLockedNote || c.controls.settingsLockedNote)) parts.push("lockNote");
  }
  if (name === "unlocked") {
    if (c.capability !== "unlocked") parts.push("capability");
    if (!c.controls.addAccountButtons || !c.controls.noAccountsHint || c.controls.usageLockedNote || c.controls.settingsLockedNote) parts.push("controls");
    // the upstream requests: the Hub's status on mount is of the locked surface, the usage report is not
    if (!c.cdpRequests.some((route) => route.startsWith("GET /api/cliproxy")) || !(c.apiRoutes ?? []).some((route) => route.startsWith("GET /api/usage"))) parts.push("requests");
  }
  if (name === "restart") {
    if (c.capability !== "locked") parts.push("capability");
    if (c.newInvocations.length) parts.push("newInvocations");
    if (c.newCdpRequests.length) parts.push("newCdpRequests");
    if (anyVendorControl(c.controls)) parts.push("vendorControl");
    if (c.dialogGone !== true) parts.push("dialogCleanup");
  }
  return parts;
};
/** `passed` only when every case ran and none has a defect; a case not run leaves the audit `incomplete`, never `passed`. */
const verdictOf = (out) => out.abortAt ? "aborted"
  : out.selfTest?.some((check) => !check.ok) || Object.entries(out.cases).some(([name, c]) => caseDefects(name, c).length) ? "failed"
  : ["delayed", "failed", "notFound", "locked", "unlocked", "restart"].some((name) => !out.cases[name]) ? "incomplete" : "passed";

/**
 * What must fail the audit, proven without a browser: the locked surface's shape, the classification of a request to
 * it, and the verdict on one locally blocked invocation and one server-blocked request — each alone. Run at the start
 * of every audit (`--self-test` runs it alone).
 */
function selfTest() {
  const controls = () => ({ usageMeters: 0, usageLockedNote: false, addAccountButtons: 0, signInButtons: 0, hubCard: false, settingsLockedNote: false, noAccountsHint: false, accountDialog: false, setupSignInLinks: 0, signInDialog: false, noteText: null });
  const lockedControls = () => ({ ...controls(), usageLockedNote: true, settingsLockedNote: true, noAccountsHint: false, noteText: NOTE });
  const unlockedControls = () => ({ ...controls(), addAccountButtons: 1, signInButtons: 2, noAccountsHint: true });
  const case_ = (name, extra = {}) => ({ hook: true, capability: QUIET_CASES.includes(name) ? name === "locked" ? "locked" : "unknown" : name === "unlocked" ? "unlocked" : "locked",
    invocations: [], cdpRequests: name === "unlocked" ? ["GET /api/cliproxy"] : [], apiRoutes: name === "unlocked" ? ["GET /api/herdgate/fork", "GET /api/usage"] : [], controls: name === "locked" ? lockedControls() : name === "unlocked" ? unlockedControls() : controls(), ...(name === "restart" ? { newInvocations: [], newCdpRequests: [], dialogGone: true } : {}), ...extra });
  const out = (extra = {}) => ({ abortAt: null, cases: { delayed: case_("delayed"), failed: case_("failed"), notFound: case_("notFound"), locked: case_("locked"), unlocked: case_("unlocked"), restart: case_("restart") }, ...extra });
  const check = (name, ok) => ({ name, ok: ok === true });
  return [
    check("inventory: the eight locked paths and their children are the locked surface, query or not; the report, the status line, neighbours and assets are not",
      ["/api/usage/login", "/api/usage/login?provider=claude", "/api/usage/login/prompt", "/api/usage/login/code", "/api/usage/login/cancel", "/api/usage/accounts", "/api/cliproxy", "/api/cliproxy/login", "/api/cliproxy/callback", "/api/cliproxy?x=1"].every(lockedSurface)
      && !["/api/usage", "/api/usage?refresh=1", "/api/usage/statusline", "/api/usage/logins", "/api/usage/loginx", "/api/cliproxyx", "/api/usage/accounts/x", "/api/herdgate/fork", "/assets/index.js", "/"].some(lockedSurface)),
    check("verdict: one locally blocked invocation — recorded at apiFetch's entry, refused before it is sent — fails every quiet case",
      QUIET_CASES.every((name) => caseDefects(name, case_(name, { invocations: ["GET /api/usage/login"] })).includes("invocations"))),
    check("verdict: one server-blocked request — seen by CDP on its way to the server — fails every quiet case",
      QUIET_CASES.every((name) => caseDefects(name, case_(name, { cdpRequests: ["GET /api/cliproxy"] })).includes("cdpRequests"))),
    check("verdict: a quiet case with a vendor control drawn fails", QUIET_CASES.every((name) => {
      const bad = case_(name);
      bad.controls = { ...bad.controls, addAccountButtons: 1 };
      return caseDefects(name, bad).includes("vendorControl");
    })),
    check("verdict: the locked case needs both notes with the exact scoped text", (() => {
      const text = case_("locked", { controls: { ...lockedControls(), noteText: "a different note" } });
      const missing = case_("locked", { controls: { ...lockedControls(), settingsLockedNote: false } });
      return caseDefects("locked", text).includes("lockNote") && caseDefects("locked", missing).includes("lockNote") && caseDefects("locked", case_("locked")).length === 0;
    })()),
    check("verdict: the unlocked case needs the upstream controls and the upstream requests", (() => {
      const noControls = case_("unlocked", { controls: controls() });
      const noRequests = case_("unlocked", { cdpRequests: [], apiRoutes: ["GET /api/usage"] });
      return caseDefects("unlocked", noControls).includes("controls") && caseDefects("unlocked", noRequests).includes("requests") && caseDefects("unlocked", case_("unlocked")).length === 0;
    })()),
    check("verdict: the restart case fails on a new invocation or a new CDP request after the transition, or a dialog left open",
      ["newInvocations", "newCdpRequests", "dialogCleanup"].map((defect) => caseDefects("restart", case_("restart", defect === "newInvocations" ? { newInvocations: ["POST /api/usage/login"] } : defect === "newCdpRequests" ? { newCdpRequests: ["GET /api/cliproxy"] } : { dialogGone: false })).includes(defect)).every(Boolean)
      && caseDefects("restart", case_("restart")).length === 0),
    check("verdict: a case not run leaves the audit incomplete, never passed", verdictOf(out({ cases: { delayed: case_("delayed"), failed: case_("failed"), notFound: case_("notFound"), locked: case_("locked"), unlocked: case_("unlocked") } })) === "incomplete"),
    check("verdict: a record without defect passes, and the self-test's own checks count", verdictOf(out()) === "passed"),
  ];
}
if (process.argv.includes("--self-test")) {
  const checks = selfTest();
  console.log(JSON.stringify(checks));
  process.exit(checks.every((check) => check.ok) ? 0 : 1);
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

/** The union of two control probes: a control drawn at any step of the tour counts as drawn. */
const mergeControls = (a, b) => {
  const merged = {};
  for (const source of [a, b]) {
    if (!source) continue;
    for (const [key, value] of Object.entries(source)) {
      merged[key] = typeof value === "number" ? Math.max(merged[key] ?? 0, value) : (merged[key] ?? false) || value;
      if (key === "noteText" && value && !merged.noteText) merged.noteText = value;
    }
  }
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
  controls = mergeControls(controls, await chrome.eval(tab, vendorControls));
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
  controls = mergeControls(controls, await chrome.eval(tab, vendorControls));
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
    controls = mergeControls(controls, await chrome.eval(tab, vendorControls));
  }
  return { opened, controls };
}

async function audit() {
  const run = scope(600_000);
  const out = { phase: "F4b browser audit", at: new Date().toISOString(), chrome: process.env.HERDGATE_FRONTEND_TEST_CHROME ?? "/usr/bin/google-chrome", cases: {}, endpoint: null, noteLocales: null,
    selfTest: selfTest(), abortAt: null, cleanup: false, verdict: null };
  let phase = "boot";
  const herdr = await fixtureHerdr(run, { name: "f4bbrowser" });
  try {
    const { root_pane: pane } = herdr.write(["workspace", "create", "--cwd", herdr.root, "--label", "F4b browser", "--no-focus"]);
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
      out.cases[name] = { hook: facts.hook, capability: facts.capability, invocations: facts.invocations, cdpRequests: chrome.lockedRequests(tab, since), controls: mergeControls(controls, await chrome.eval(tab, vendorControls)), surfaces: opened };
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
      out.cases.locked = { hook: facts.hook, capability: facts.capability, invocations: facts.invocations, cdpRequests: chrome.lockedRequests(tab, since), controls: mergeControls(controls, await chrome.eval(tab, vendorControls)), surfaces: opened };
      // the endpoint the app asked with, as the page settled it, and as it answers through the proxy (both roles)
      out.endpoint = { inPage: facts.capability, drive: await fetch(`${origin}/api/herdgate/fork`, { signal: run.signal }).then((response) => response.json()).catch(() => null) };
      await chrome.send("Browser.close", {}, undefined, true).catch(() => {});
      await frontend.stop();
      const watch = await fixtureFrontend(run, herdr, "watch", { bun: undefined, ovis: image });
      out.endpoint.watch = await fetch(`${watch.origin}/api/herdgate/fork`, { signal: run.signal }).then((response) => response.json()).catch(() => null);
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
      out.cases.unlocked = { hook: facts.hook, capability: facts.capability, invocations: facts.invocations, cdpRequests: chrome.lockedRequests(tab, since), apiRoutes: chrome.apiRoutes(tab, since), controls: mergeControls(controls, await chrome.eval(tab, vendorControls)), surfaces: opened };
      out.endpoint.unlocked = await fetch(`${origin}/api/herdgate/fork`, { signal: run.signal }).then((response) => response.json()).catch(() => null);
      await chrome.send("Browser.close", {}, undefined, true).catch(() => {});
      await frontend.stop();
    }

    // (f): unlocked, a dialog open with its request in flight, then the frontend restarts as locked on the same port.
    // From the capability's transition to unknown: zero new invocations, zero new locked-surface CDP requests, the
    // dialog is gone with its cleanup gated, and the controls stay absent through the locked answer.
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
      await chrome.send("Page.navigate", { url: origin }, tab);
      await until(run, async () => (await chrome.eval(tab, pageDrawn).catch(() => false)), 25_000).catch(() => null);
      await sleep(4000);
      // Settings → Agents open, the guide not yet (it would cover the dialog the restart needs in flight)
      const { opened, controls: before } = await openSurfaces(run, chrome, tab, { guide: false });
      await sleep(1000);
      // the dialog with its request in flight: the add-account dialog fetches the provider list as it opens
      const dialogOpen = await chrome.eval(tab, () => {
        const node = [...document.querySelectorAll("button")].find((button) => /Add account/.test(button.textContent ?? ""));
        if (!node) return false;
        node.click();
        return true;
      });
      await sleep(1200);
      const dialogDrawn = await chrome.eval(tab, () => !!document.querySelector(".usage-account-dialog"));
      // the request is in flight now: restart the frontend, as locked, on the same origin
      await first.stop();
      const second = await fixtureFrontend(run, herdr, "drive", { bun: undefined, ovis: image, usageVendors: "off", port });
      await usageOn(origin).catch(() => {});
      // the transition to unknown, then the locked answer: the page's own history tells both, with the times
      const transition = await until(run, async () => {
        const facts = await chrome.eval(tab, auditFacts).catch(() => null);
        return facts && facts.history.includes("unknown") && facts;
      }, 30_000).catch(() => null);
      const atTransition = await chrome.eval(tab, () => (window.__herdgateForkAudit ? window.__herdgateForkAudit.lockedUsageRequests().length : -1));
      const cdpAtTransition = chrome.lockedRequests(tab, since).length;
      await until(run, async () => (await chrome.eval(tab, () => window.__herdgateForkAudit?.usageVendors() === "locked").catch(() => false)), 60_000).catch(() => null);
      await sleep(6000);
      const facts = await chrome.eval(tab, auditFacts);
      const settled = await chrome.eval(tab, vendorControls);
      // the third surface once the lock settled: the setup guide opens and stays quiet, like the settings page before it
      const toured = await openSurfaces(run, chrome, tab).catch(() => ({ opened: {}, controls: {} }));
      await sleep(3000);
      const after = await chrome.eval(tab, auditFacts);
      out.cases.restart = { hook: facts.hook, capability: facts.capability, history: facts.history, dialogOpen: dialogDrawn === true, dialogGone: dialogDrawn !== true || (await chrome.eval(tab, () => !document.querySelector(".usage-account-dialog"))),
        invocationsBefore: atTransition, invocations: after.invocations, newInvocations: after.invocations.slice(atTransition),
        cdpBefore: cdpAtTransition, cdpRequests: chrome.lockedRequests(tab, since), newCdpRequests: chrome.lockedRequests(tab, since).slice(cdpAtTransition),
        controls: mergeControls(settled, mergeControls(toured.controls, await chrome.eval(tab, vendorControls))), surfaces: opened, surfacesAfter: toured.opened, transition: transition !== null };
      out.endpoint.restarted = await fetch(`${origin}/api/herdgate/fork`, { signal: run.signal }).then((response) => response.json()).catch(() => null);
      await chrome.send("Browser.close", {}, undefined, true).catch(() => {});
      await second.stop();
    }
  } catch (error) {
    out.abortAt = phase;
    out.error = error.message === "fixture condition timed out" ? "timeout" : String(error.message ?? error).slice(0, 300);
  }
  out.cleanup = await run.close();
  out.verdict = verdictOf(out);
  mkdirSync(new URL(".", evidenceFile), { recursive: true });
  writeFileSync(evidenceFile, JSON.stringify(out, null, 2) + "\n");
  console.log(JSON.stringify({ verdict: out.verdict, abortAt: out.abortAt, error: out.error, cleanup: out.cleanup, selfTest: out.selfTest.every((check) => check.ok),
    failed: Object.entries(out.cases).filter(([name, c]) => caseDefects(name, c).length).map(([name, c]) => [name, caseDefects(name, c)]),
    cases: Object.fromEntries(Object.entries(out.cases).map(([name, c]) => [name, { capability: c.capability, invocations: c.invocations?.length ?? 0, cdpRequests: c.cdpRequests?.length ?? 0 }])),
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
await audit();
