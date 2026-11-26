#!/usr/bin/env node
// F2c live acceptance (docs/specs/2026-11-26-ovis-full-fork.md sections 9 and 10): a real Chrome, driven
// through CDP, against the real supervisor and the patched Ovis, over the proxy. The real Herdr session is
// only ever watched (HERDGATE_FRONTEND_ROLE=watch, read-only CLI calls, no typing on its tab); every
// mutation runs on a Herdr of this run's own, reached with role drive. Output, logs and the evidence JSON
// carry counts, booleans and enums only, never session content: terminal text is compared in memory and
// reduced to booleans. Screenshots stay in /tmp/hg-f2c (0700), not in the repository.
//
//   node scripts/frontend/acceptance.mjs
//
// Reads HERDGATE_FRONTEND_OVIS_DIR, HERDGATE_FRONTEND_BUN, HERDGATE_FRONTEND_TEST_CHROME and
// HERDR_SOCKET_PATH (the real session; watch only) from the environment.
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import WebSocket from "ws";
import { loadFrontendConfig, startFrontend } from "../../src/frontend/supervisor.ts";

const root = join(fileURLToPath(new URL("../../", import.meta.url)));
const ovisDir = process.env.HERDGATE_FRONTEND_OVIS_DIR || join(root, "frontend", "ovis");
const bun = process.env.HERDGATE_FRONTEND_BUN || join(homedir(), ".cache", "herdgate-console-toolchain", "bun-bin", "bun");
const chromeBin = process.env.HERDGATE_FRONTEND_TEST_CHROME || "/usr/bin/google-chrome";
const realSocket = process.env.HERDR_SOCKET_PATH || process.env.HERDR_SOCKET || join(homedir(), ".config", "herdr", "herdr.sock");
const artifacts = "/tmp/hg-f2c";
const SESSION = "herdgate-f2c-accept";
const evidencePath = join(root, "experiments", "ovis-fork", "evidence", "f2c-acceptance.json");
const deadline = Date.now() + Number(process.env.HERDGATE_FRONTEND_ACCEPTANCE_DEADLINE_MS || 300_000);
const log = (step, what) => console.log(`acceptance ${String(Date.now() % 100_000).padStart(5, "0")} [${step}] ${what}`);
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const STATUSES = new Set(["idle", "working", "blocked", "done", "waiting", "unknown"]);

function onTime(what) {
  if (Date.now() > deadline) throw new Error(`deadline passed while ${what}`);
}

// The CLI runs with an environment of its own: the real session's socket for reads, the private session's
// whole isolated recipe (own config, state, HOME; the Herdr this script may run inside is scrubbed).
function cliEnv(socket, extra = {}) {
  const env = { PATH: process.env.PATH, HOME: process.env.HOME, LANG: "en_US:en", ...extra };
  for (const name of Object.keys(process.env)) if (/^(HERDR|OMO|SENPI|PI)_/.test(name)) delete env[name];
  env.HERDR_SOCKET_PATH = socket;
  return env;
}
function runCli(socket, args, extra) {
  const run = spawnSync("herdr", args, { env: cliEnv(socket, extra), encoding: "utf8", timeout: 20_000 });
  if (run.status !== 0) throw new Error(`herdr ${args.join(" ")} failed: ${String(run.stderr).slice(0, 300)}`);
  return run.stdout;
}
function procTable() {
  const found = [];
  for (const entry of readdirSync("/proc")) {
    if (!/^\d+$/.test(entry)) continue;
    try {
      const stat = readFileSync(`/proc/${entry}/stat`, "utf8");
      found.push({ pid: Number(entry), ppid: Number(stat.slice(stat.lastIndexOf(")") + 2).split(" ")[1]), cmd: readFileSync(`/proc/${entry}/cmdline`, "utf8").replaceAll("\0", " ").trim() });
    } catch { /* it ended between the two reads */ }
  }
  return found;
}
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (error) { return error.code !== "ESRCH"; } };
const end = (pid, signal) => { try { process.kill(pid, signal); return true; } catch { return false; } };

/** A private Herdr (the recipe of test/frontend-access.test.ts and scripts/own-herdr.ts) with a real shell, so typing has somewhere to land. */
async function privateHerdr() {
  const rootDir = join(artifacts, "private");
  rmSync(rootDir, { recursive: true, force: true });
  for (const dir of ["home", "tmp", "config", "state", "cwd", "cwd2"]) mkdirSync(join(rootDir, dir), { recursive: true, mode: 0o700 });
  const socket = join(rootDir, "config", "herdr", "sessions", SESSION, "herdr.sock");
  if (socket.length > 100) throw new Error("the private session's socket path must fit a unix socket address");
  const env = cliEnv(socket, {
    HOME: join(rootDir, "home"), TMPDIR: join(rootDir, "tmp"), XDG_CONFIG_HOME: join(rootDir, "config"), XDG_STATE_HOME: join(rootDir, "state"),
    SHELL: "/bin/bash", HERDR_TEST_SESSION: SESSION,
  });
  const cli = (args) => { const run = spawnSync("herdr", ["--session", SESSION, ...args], { env, encoding: "utf8", timeout: 20_000 }); if (run.status !== 0) throw new Error(`herdr ${args.join(" ")} failed: ${String(run.stderr).slice(0, 300)}`); return run.stdout; };
  const leftover = procTable().find((proc) => proc.cmd === `herdr --session ${SESSION} server`);
  if (leftover) throw new Error(`a server of session ${SESSION} is already running (pid ${leftover.pid})`);
  const child = spawn("herdr", ["--session", SESSION, "server"], { env, stdio: ["ignore", "ignore", "ignore"] });
  const running = () => { const run = spawnSync("herdr", ["--session", SESSION, "status", "server"], { env, encoding: "utf8", timeout: 5_000 }); return run.status === 0 && run.stdout.includes("status: running"); };
  for (let waited = 0; waited < 15_000; waited += 100) {
    if (running()) break;
    onTime("waiting for the private Herdr");
    await sleep(100);
  }
  if (!running()) throw new Error("the private Herdr did not start");
  const stop = async () => {
    spawnSync("herdr", ["--session", SESSION, "server", "stop"], { env, encoding: "utf8", timeout: 20_000 });
    for (let waited = 0; waited < 5_000 && alive(child.pid); waited += 100) await sleep(100);
    if (alive(child.pid)) end(child.pid, "SIGKILL");
    for (let waited = 0; waited < 3_000 && alive(child.pid); waited += 100) await sleep(100);
  };
  return { socket, env, cli, root: rootDir, stop, pid: child.pid };
}

/** CDP over the browser's own WebSocket endpoint: flat sessions, one helper per target. */
class Chrome {
  constructor(child, ws) {
    this.child = child; this.ws = ws; this.next = 1; this.pending = new Map(); this.listeners = []; this.sessions = [];
    ws.on("message", (data) => {
      const message = JSON.parse(String(data));
      if (message.id !== undefined) { const waiter = this.pending.get(message.id); if (waiter) { this.pending.delete(message.id); waiter(message.error ? new Error(`${message.error.message} (${message.method ?? "?"})`) : message.result); } }
      else for (const listener of this.listeners) if (listener.sessionId === message.sessionId && message.method === listener.method) listener.resolve(message.params);
    });
  }
  static async launch() {
    const profile = join(artifacts, "chrome-profile");
    rmSync(profile, { recursive: true, force: true });
    const child = spawn(chromeBin, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--disable-background-timer-throttling", "--window-size=1600,1000", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
    const endpoint = await new Promise((resolve, reject) => {
      let text = "";
      const timer = setTimeout(() => reject(new Error("Chrome did not report its DevTools endpoint")), 20_000);
      child.stderr.on("data", (chunk) => { text += String(chunk); const match = /DevTools listening on (ws:\/\/\S+)/.exec(text); if (match) { clearTimeout(timer); resolve(match[1]); } });
      child.once("exit", () => reject(new Error(`Chrome exited early (${child.exitCode})`)));
    });
    const ws = new WebSocket(endpoint, { maxPayload: 256 * 1024 * 1024 });
    await new Promise((resolve, reject) => { ws.once("open", resolve); ws.once("error", reject); });
    return new Chrome(child, ws);
  }
  send(method, params = {}, sessionId, timeoutMs = 30_000) {
    const id = this.next++;
    onTime(`sending CDP ${method}`);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error(`CDP ${method} timed out`)); }, timeoutMs);
      this.pending.set(id, (value) => { clearTimeout(timer); value instanceof Error ? reject(value) : resolve(value); });
      this.ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
  }
  event(sessionId, method, timeoutMs = 30_000) {
    return new Promise((resolve) => {
      const listener = { sessionId, method, resolve: (params) => { clearTimeout(timer); this.listeners.splice(this.listeners.indexOf(listener), 1); resolve(params); } };
      const timer = setTimeout(() => { this.listeners.splice(this.listeners.indexOf(listener), 1); resolve(undefined); }, timeoutMs);
      this.listeners.push(listener);
    });
  }
  async target(url) {
    const { targetId } = await this.send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await this.send("Target.attachToTarget", { targetId, flatten: true });
    this.sessions.push(sessionId);
    await this.send("Page.enable", {}, sessionId);
    await this.send("Runtime.enable", {}, sessionId);
    await this.send("Emulation.setFocusEmulationEnabled", { enabled: true }, sessionId);
    const loaded = this.event(sessionId, "Page.loadEventFired", 30_000);
    await this.send("Page.navigate", { url }, sessionId);
    await loaded;
    return sessionId;
  }
  /** Runs a page function, returning its JSON value. Text read here stays in this process, never in output. */
  async evaluate(sessionId, fn, ...args) {
    const expression = `(${fn.toString()})(${args.map((arg) => JSON.stringify(arg)).join(", ")})`;
    const { result, exceptionDetails } = await this.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }, sessionId);
    if (exceptionDetails) throw new Error(`page evaluation failed: ${String(exceptionDetails.exception?.description ?? exceptionDetails.text).slice(0, 400)}`);
    return result.value;
  }
  async screenshot(sessionId, name) {
    // a busy terminal can make one capture stall; a couple of retries before giving up on the picture
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const { data } = await this.send("Page.captureScreenshot", { format: "png", optimizeForSpeed: true }, sessionId, 15_000);
        const dir = join(artifacts, "screens");
        mkdirSync(dir, { recursive: true });
        writeFileSync(join(dir, `${name}.png`), Buffer.from(data, "base64"), { mode: 0o600 });
        return `${name}.png`;
      } catch (error) {
        if (attempt === 2) return null;
        await sleep(2_000);
      }
    }
    return null;
  }
  async close() {
    try { await this.send("Browser.close"); } catch { /* the socket may already be down */ }
    this.ws.close();
    for (let waited = 0; waited < 5_000 && alive(this.child.pid); waited += 100) await sleep(100);
    if (alive(this.child.pid)) { end(this.child.pid, "SIGKILL"); await sleep(300); }
  }
}

async function launchFrontend(role, socket) {
  const stateDir = mkdtempSync(join(artifacts, "service-"));
  const config = loadFrontendConfig({
    PATH: process.env.PATH, HOME: process.env.HOME, LANG: "en_US:en", HERDR_SOCKET: socket,
    HERDGATE_FRONTEND_BUN: bun, HERDGATE_FRONTEND_OVIS_DIR: ovisDir, HERDGATE_FRONTEND_STATE_DIR: stateDir,
    HERDGATE_FRONTEND_PORT: "0", HERDGATE_FRONTEND_OVIS_PORT: "0", HERDGATE_FRONTEND_ROLE: role,
  });
  const service = await startFrontend(config, { readyTimeoutMs: 25_000, waitBackoff: async () => {} });
  return { service, port: Number(new URL(service.origin).port), stateDir };
}

const health = (port) => fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(8_000) }).then((response) => response.json());

// DOM probes: values are counts, booleans and enums; any text stays inside the page function's return of
// terminal rows, which is compared in this process and never printed or stored.
const DOM = {
  counts: () => ({
    workspaces: document.querySelectorAll("#workspace-drawer .workspace-select").length,
    currentWorkspace: [...document.querySelectorAll("#workspace-drawer .workspace-select")].findIndex((button) => button.getAttribute("aria-current") === "true"),
    agents: document.querySelectorAll("#workspace-drawer .workspace-agent").length,
    tabs: document.querySelectorAll('[role="tab"]').length,
    activeTab: [...document.querySelectorAll('[role="tab"]')].findIndex((tab) => tab.getAttribute("aria-selected") === "true"),
    frames: document.querySelectorAll(".pane-frame").length,
    framesShown: [...document.querySelectorAll(".pane-frame")].filter((frame) => frame.offsetParent !== null && !frame.inert).length,
    viewOnlyGlyphs: document.querySelectorAll(".status-bar-watch, .context-watch, .header-tabs-watch, .terminal-banner-observe").length,
    statusBarItems: document.querySelectorAll(".status-bar-item").length,
    buttons: document.querySelectorAll("button").length,
    canvasError: document.querySelectorAll(".pane-canvas-error").length,
    agentsSection: document.querySelector(".agents-sidebar") !== null,
    localStorageKeys: Object.keys(localStorage).length,
  }),
  statuses: () => [...new Set([...document.querySelectorAll("[data-status]")].map((element) => element.getAttribute("data-status")))],
  titleMatches: (label) => document.title.includes(label),
  terminalRows: () => [...document.querySelectorAll(".pane-terminal .ghostty-row")].filter((row) => row.textContent.trim().length > 0).map((row) => row.textContent),
  terminalViewportRows: () => document.querySelector(".pane-terminal") === null ? 0 : document.querySelector(".pane-terminal").querySelectorAll(".ghostty-row").length,
  activeTerminalRows: () => {
    const frame = [...document.querySelectorAll(".pane-frame")].find((one) => one.querySelector('[aria-current="true"]')) ?? document.querySelector(".pane-frame");
    if (!frame) return [];
    return [...frame.querySelectorAll(".ghostty-row")].filter((row) => row.textContent.trim().length > 0).map((row) => row.textContent);
  },
  clickTab: (index) => { const tabs = [...document.querySelectorAll('[role="tab"]')]; if (tabs[index]) { tabs[index].click(); return true; } return false; },
  zoomLabel: () => { const button = document.querySelector(".pane-frame-zoom"); return button ? (button.getAttribute("title") ?? button.getAttribute("aria-label")) : null; },
  clickZoom: () => { const button = document.querySelector(".pane-frame-zoom"); if (button) { button.click(); return true; } return false; },
  clickWorkspace: (index) => { const buttons = [...document.querySelectorAll("#workspace-drawer .workspace-select")]; if (buttons[index] && buttons[index].getAttribute("aria-current") !== "true") { buttons[index].click(); return true; } return false; },
  clickPoint: () => { const element = [...document.querySelectorAll(".pane-frame")].find((one) => one.querySelector('[aria-current="true"]')) ?? document.querySelector(".pane-terminal"); if (!element) return null; const box = element.getBoundingClientRect(); return { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + Math.min(60, box.height / 2)) }; },
  overflow: () => ({ scrollWidth: document.scrollingElement.scrollWidth, innerWidth: window.innerWidth }),
  drawerToggle: () => document.querySelector(".sidebar-toggle") !== null,
  manifestLink: () => document.querySelector('link[rel="manifest"]') !== null,
  swStatus: async () => (await fetch("/sw.js")).status,
  serviceWorker: async () => (await navigator.serviceWorker.getRegistration()) !== undefined,
};

/** Terminal text and pane.read, compared here: only the resulting booleans and counts leave this function. */
function mirrorEqual(domRows, readLines) {
  const dom = domRows.filter((line) => line.trim().length > 0).map((line) => line.replace(/\s+$/, ""));
  const read = readLines.filter((line) => line.trim().length > 0).map((line) => line.replace(/\s+$/, ""));
  const compared = Math.min(dom.length, read.length);
  let equal = compared > 0;
  for (let index = 1; index <= compared; index++) if (dom[dom.length - index].trim() !== read[read.length - index].trim()) equal = false;
  return { equal, compared, domRows: dom.length, readRows: read.length };
}

/** §10-14's refused writes, straight over the proxy's websocket, as Ovis's own client would send them. */
async function writeRefusals(port) {
  const origin = `http://127.0.0.1:${port}`;
  const page = await fetch(origin + "/", { headers: { origin, accept: "text/html", "sec-fetch-mode": "navigate" }, redirect: "manual" });
  const cookie = page.headers.getSetCookie().map((line) => line.split(";", 1)[0]).join("; ");
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, { headers: { origin, cookie } });
  const frames = [];
  ws.on("message", (data) => frames.push(JSON.parse(String(data))));
  await new Promise((resolve, reject) => { ws.once("open", resolve); ws.once("error", reject); });
  const settle = sleep(6_000);
  ws.send(JSON.stringify({ type: "role", mode: "observe" }));
  await sleep(600);
  ws.send(JSON.stringify({ type: "input", pane_id: "none", data: "x" }));
  await sleep(600);
  ws.send(JSON.stringify({ type: "keys", pane_id: "none", keys: "x" }));
  await settle;
  ws.terminate();
  const roleAck = frames.find((frame) => frame.type === "role-ack");
  const inputResult = frames.find((frame) => frame.type === "input-result");
  const refused = frames.some((frame) => (frame.type === "input-result" || frame.type === "error") && String(frame.error?.code ?? frame.code ?? "").includes("read_only"));
  return { roleAckMode: roleAck?.mode, input: inputResult?.ok === false || refused, keys: refused };
}

async function main() {
  mkdirSync(artifacts, { recursive: true });
  chmodSync(artifacts, 0o700);
  rmSync(join(artifacts, "screens"), { recursive: true, force: true });
  const started = Date.now();
  const chromeVersion = spawnSync(chromeBin, ["--version"], { encoding: "utf8" }).stdout.trim();
  const herdrVersion = spawnSync("herdr", ["--version"], { encoding: "utf8" }).stdout.trim();
  const bunVersion = spawnSync(bun, ["--version"], { encoding: "utf8" }).stdout.trim();
  if (!existsSync(join(ovisDir, "server", "index.ts"))) throw new Error(`no Ovis image at ${ovisDir}`);
  log("boot", `chrome ${chromeVersion}, herdr ${herdrVersion}, bun ${bunVersion}`);

  const herdr = await privateHerdr();
  log("herdr", `private session up (pid ${herdr.pid})`);
  const realSnapshot = () => JSON.parse(runCli(realSocket, ["api", "snapshot"])).result.snapshot;

  // the drivable workspace: one workspace with two tabs, the first tab split into two panes
  const created = JSON.parse(herdr.cli(["workspace", "create", "--cwd", join(herdr.root, "cwd"), "--label", "f2c-accept", "--no-focus"]));
  const workspaceId = created.result.workspace.workspace_id;
  const firstPane = created.result.root_pane.pane_id;
  herdr.cli(["tab", "create", "--workspace", workspaceId]);
  herdr.cli(["pane", "split", firstPane, "--direction", "right", "--no-focus"]);
  herdr.cli(["workspace", "focus", workspaceId]);
  const driveSnapshot = () => JSON.parse(herdr.cli(["api", "snapshot"])).result.snapshot;
  log("herdr", "drive workspace ready");

  const watch = await launchFrontend("watch", realSocket);
  const drive = await launchFrontend("drive", herdr.socket);
  log("frontend", `watch on 127.0.0.1:${watch.port}, drive on 127.0.0.1:${drive.port}`);

  const chrome = await Chrome.launch();
  const rows = {};
  const checks = {};
  let cleanup;
  try {
    const watchTab = await chrome.target(`http://127.0.0.1:${watch.port}/`);
    await sleep(5_000); // the websocket, machines and snapshot settle after load
    const driveTab = await chrome.target(`http://127.0.0.1:${drive.port}/`);
    await chrome.send("Page.bringToFront", {}, driveTab);
    await sleep(5_000);

    // (a) the grant is Herdgate's, in both roles, straight through the proxy
    const watchHealth = await health(watch.port);
    const driveHealth = await health(drive.port);
    checks.a = {
      watchViaHerdgate: watchHealth?.auth?.via === "herdgate", watchRole: watchHealth?.auth?.role,
      driveViaHerdgate: driveHealth?.auth?.via === "herdgate", driveRole: driveHealth?.auth?.role,
      herdrProtocol: driveHealth?.herdr?.protocol, ovisVersion: driveHealth?.version,
    };
    log("(a)", JSON.stringify(checks.a));

    // §10-1 and §10-2 on the real session, watched: sidebar, title, status, mirror
    const snapshot = realSnapshot();
    const focusedPane = snapshot.focused_pane_id;
    const readLines = runCli(realSocket, ["pane", "read", focusedPane, "--lines", "80", "--format", "text"]).split("\n");
    const counts = await chrome.evaluate(watchTab, DOM.counts);
    const agentsSidebar = counts.agentsSection;
    const statuses = await chrome.evaluate(watchTab, DOM.statuses);
    const focusedWorkspace = snapshot.workspaces.find((workspace) => workspace.focused);
    const titleMatches = focusedWorkspace ? await chrome.evaluate(watchTab, DOM.titleMatches, focusedWorkspace.label) : false;
    const domRows = await chrome.evaluate(watchTab, DOM.terminalRows);
    const mirror = mirrorEqual(domRows, readLines);
    const paneInfo = JSON.parse(runCli(realSocket, ["pane", "get", focusedPane]));
    const viewportRows = paneInfo?.result?.pane?.scroll?.viewport_rows ?? null;
    const domViewportRows = await chrome.evaluate(watchTab, DOM.terminalViewportRows);
    rows[1] = { status: counts.workspaces === snapshot.workspaces.length && titleMatches && agentsSidebar ? "pass" : "fail",
      detail: { sidebarWorkspaces: counts.workspaces, snapshotWorkspaces: snapshot.workspaces.length, agentsSidebar, domAgents: counts.agents, snapshotAgents: snapshot.agents.length, titleMatches, statusEnums: statuses, statusesKnown: statuses.every((status) => STATUSES.has(status)) } };
    rows[2] = { status: mirror.equal && domRows.length > 0 && viewportRows !== null && domViewportRows === viewportRows ? "pass" : "fail",
      detail: { mirrorRowsEqual: mirror.equal, linesCompared: mirror.compared, domRows: mirror.domRows, readRows: mirror.readRows, domViewportRows, paneViewportRows: viewportRows, viewportMatchesDom: domViewportRows === viewportRows } };
    log("rows", `1=${rows[1].status} (ws ${counts.workspaces}/${snapshot.workspaces.length}, agents ${counts.agents}/${snapshot.agents.length}) 2=${rows[2].status} (mirror ${mirror.equal}, ${mirror.compared} lines)`);

    // §10-14, part one: the glyph while watching; the refused write frames come with it below
    const watchDom = await chrome.evaluate(watchTab, DOM.counts);
    const refused = await writeRefusals(watch.port);
    rows[14] = { status: watchDom.viewOnlyGlyphs > 0 && refused.roleAckMode === "observe" && refused.input && refused.keys ? "pass" : "fail",
      detail: { viewOnlyGlyphs: watchDom.viewOnlyGlyphs, roleAckMode: refused.roleAckMode, inputRefused: refused.input, keysRefused: refused.keys } };
    log("row", `14=${rows[14].status} (glyphs ${watchDom.viewOnlyGlyphs}, role-ack ${refused.roleAckMode})`);

    // §10-12: a phone viewport, 390×844, with a screenshot
    await chrome.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }, watchTab);
    await sleep(1_500);
    const overflow = await chrome.evaluate(watchTab, DOM.overflow);
    const drawerToggle = await chrome.evaluate(watchTab, DOM.drawerToggle);
    const phoneShot = await chrome.screenshot(watchTab, "watch-phone-390");
    await chrome.send("Emulation.clearDeviceMetricsOverride", {}, watchTab);
    await sleep(500);
    rows[12] = { status: overflow.scrollWidth <= overflow.innerWidth && drawerToggle ? "pass" : "fail",
      detail: { scrollWidth: overflow.scrollWidth, innerWidth: overflow.innerWidth, drawerToggle, screenshot: phoneShot } };
    log("row", `12=${rows[12].status}`);

    // §10-13: PWA manifest and service worker
    const swStatus = await chrome.evaluate(watchTab, DOM.swStatus);
    const manifestLink = await chrome.evaluate(watchTab, DOM.manifestLink);
    const serviceWorker = await chrome.evaluate(watchTab, DOM.serviceWorker);
    rows[13] = { status: swStatus === 200 && manifestLink ? "pass" : "fail", detail: { swJsStatus: swStatus, manifestLink, serviceWorkerRegistered: serviceWorker } };
    log("row", `13=${rows[13].status}`);

    // (c) typing, on the drive session only: the pane the browser starts on is the focused one
    const marker = `hg-f2c-${randomBytes(6).toString("hex")}`;
    const point = await chrome.evaluate(driveTab, DOM.clickPoint);
    if (!point) throw new Error("no terminal to type into");
    await chrome.send("Input.dispatchMouseEvent", { type: "mousePressed", x: point.x, y: point.y, button: "left", clickCount: 1 }, driveTab);
    await chrome.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: point.x, y: point.y, button: "left", clickCount: 1 }, driveTab);
    await sleep(500);
    await chrome.send("Input.insertText", { text: `printf %s ${marker}` }, driveTab);
    await chrome.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13, text: "\r" }, driveTab);
    await chrome.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 }, driveTab);
    await sleep(3_000);
    const typedPane = driveSnapshot().focused_pane_id;
    const typed = runCli(herdr.socket, ["pane", "read", typedPane, "--lines", "40", "--format", "text"]).includes(marker);
    const domMarker = (await chrome.evaluate(driveTab, DOM.terminalRows)).some((line) => line.includes(marker));
    checks.c = { typedTextReachedPane: typed, typedTextRendered: domMarker, markerLength: marker.length };
    rows[9] = { status: typed && domMarker ? "pass" : "fail", detail: { scope: "typing only; paste, prompts and approvals are F5", typedTextReachedPane: typed, typedTextRendered: domMarker } };
    const typingShot = await chrome.screenshot(driveTab, "drive-after-typing");
    log("(c)", `typing ${typed ? "reached" : "did not reach"} the pane, rendered ${domMarker}`);

    // §10-15: the pane being watched is closed; the tab and the remaining pane keep rendering
    const closingPane = driveSnapshot().focused_pane_id;
    const beforeClose = await chrome.evaluate(driveTab, DOM.counts);
    herdr.cli(["pane", "close", closingPane]);
    await sleep(2_000);
    const afterClose = await chrome.evaluate(driveTab, DOM.counts);
    const tabsKept = driveSnapshot().tabs.length > 0;
    rows[15] = { status: tabsKept && afterClose.tabs > 0 && afterClose.framesShown > 0 && afterClose.canvasError === 0 ? "pass" : "fail",
      detail: { tabsBefore: beforeClose.tabs, tabsAfter: afterClose.tabs, framesShownBefore: beforeClose.framesShown, framesShownAfter: afterClose.framesShown, errorOverlays: afterClose.canvasError, snapshotTabsKept: tabsKept } };
    log("row", `15=${rows[15].status}`);

    // §10-4: zoom, tab and workspace switching, with a split to zoom on
    const zoomPane = driveSnapshot().focused_pane_id;
    herdr.cli(["pane", "split", zoomPane, "--direction", "right", "--no-focus"]);
    await sleep(1_500);
    const zoomStart = await chrome.evaluate(driveTab, DOM.zoomLabel);
    const zoomed = await chrome.evaluate(driveTab, DOM.clickZoom);
    await sleep(800);
    const zoomLabel = await chrome.evaluate(driveTab, DOM.zoomLabel);
    const unzoomed = await chrome.evaluate(driveTab, DOM.clickZoom);
    await sleep(800);
    const zoomLabelBack = await chrome.evaluate(driveTab, DOM.zoomLabel);
    const secondWorkspace = JSON.parse(herdr.cli(["workspace", "create", "--cwd", join(herdr.root, "cwd2"), "--label", "f2c-second", "--no-focus"]));
    await sleep(1_000);
    const beforeTab = await chrome.evaluate(driveTab, DOM.counts);
    const tabClicked = await chrome.evaluate(driveTab, DOM.clickTab, Math.min(1, beforeTab.tabs - 1));
    await sleep(1_500);
    const afterTab = await chrome.evaluate(driveTab, DOM.counts);
    const beforeWorkspace = await chrome.evaluate(driveTab, DOM.counts);
    const workspaceClicked = await chrome.evaluate(driveTab, DOM.clickWorkspace, beforeWorkspace.currentWorkspace === 0 ? 1 : 0);
    await sleep(1_500);
    const afterWorkspace = await chrome.evaluate(driveTab, DOM.counts);
    rows[4] = { status: zoomed && unzoomed && zoomLabel !== zoomStart && tabClicked && afterTab.activeTab !== beforeTab.activeTab
        && workspaceClicked && afterWorkspace.currentWorkspace !== beforeWorkspace.currentWorkspace ? "pass" : "fail",
      detail: { zoomToggled: zoomed && unzoomed, zoomLabelBefore: zoomStart, zoomLabelWhile: zoomLabel, zoomLabelAfter: zoomLabelBack,
        tabClick: tabClicked, activeTabBefore: beforeTab.activeTab, activeTabAfter: afterTab.activeTab, tabsRendered: afterTab.tabs,
        workspaceClick: workspaceClicked, currentWorkspaceBefore: beforeWorkspace.currentWorkspace, currentWorkspaceAfter: afterWorkspace.currentWorkspace,
        workspacesRendered: afterWorkspace.workspaces, secondWorkspace: secondWorkspace.result.workspace.workspace_id } };
    log("row", `4=${rows[4].status}`);

    await chrome.screenshot(watchTab, "watch-desktop");
    await chrome.screenshot(driveTab, "drive-final");
    checks.b = { titleMatches: rows[1].detail.titleMatches, sidebarMatches: rows[1].status === "pass", mirrorRowsEqual: rows[2].detail.mirrorRowsEqual, viewOnly: rows[14].detail.viewOnlyGlyphs > 0 };
    checks.d = rows[15].detail;

    // the rest of §10 is F5 (line 17 is F3): recorded as deferred, not measured here
    for (const [row, layer, to] of [[3, "L1", "F5"], [5, "L1", "F5"], [6, "L1/L2", "F5"], [7, "L1", "F5"], [8, "L1", "F5"], [10, "L2", "F5"], [11, "L2", "F5"], [16, "—", "F5"], [17, "—", "F3"]]) {
      rows[row] = { status: "deferred", detail: { layer, to } };
    }
  } finally {
    cleanup = {};
    try { await chrome.close(); cleanup.chromeClosed = !alive(chrome.child.pid); } catch (error) { cleanup.chromeClosed = false; cleanup.chromeError = String(error).slice(0, 120); }
    for (const [name, run] of [["watch", watch], ["drive", drive]]) {
      try { await run.service.close(); cleanup[`${name}Closed`] = true; } catch (error) { cleanup[`${name}Closed`] = false; cleanup[`${name}Error`] = String(error).slice(0, 120); }
    }
    await herdr.stop();
    cleanup.privateSessionStopped = !alive(herdr.pid);
    cleanup.childrenLeft = procTable().filter((proc) => proc.ppid === process.pid).map((proc) => proc.pid);
    const table = [];
    for (let row = 1; row <= 17; row++) table.push({ row, status: rows[row]?.status ?? "not-run", detail: rows[row]?.detail ?? {} });
    const evidence = {
      phase: "F2c", when: new Date().toISOString(), seconds: Math.round((Date.now() - started) / 1000),
      runtime: { node: process.version, chrome: chromeVersion, herdr: herdrVersion, bun: bunVersion, ovis: "frontend/ovis patched with frontend/patches/0001-herdgate-access.patch" },
      roles: { watch: { port: watch.port, herdr: "the real session, read-only" }, drive: { port: drive.port, herdr: `private session ${SESSION}` } },
      checks, table, screenshots: ["watch-phone-390.png", "drive-after-typing.png", "watch-desktop.png", "drive-final.png"],
      mandatory: table.filter((row) => [1, 2, 4, 9, 12, 13, 14, 15].includes(row.row)).every((row) => row.status === "pass"),
      cleanup,
    };
    mkdirSync(join(root, "experiments", "ovis-fork", "evidence"), { recursive: true });
    writeFileSync(evidencePath, `${JSON.stringify(evidence, null, 1)}\n`);
    log("evidence", `${evidencePath} (mandatory ${evidence.mandatory ? "pass" : "FAIL"})`);
  }
}

main().then(() => process.exit(0), (error) => { console.error(`acceptance failed: ${error.stack ?? error}`); process.exit(1); });
