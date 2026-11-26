#!/usr/bin/env node
// Round 2 fixture-only acceptance. No inherited socket is ever a target. A controller
// may review isolation before arranging a separate live watch run. No screenshots or
// raw DevTools, PTY, HTTP or CLI payloads are persisted.
import { randomBytes } from "node:crypto";
import { join } from "node:path";
import { writeFileSync } from "node:fs";
import WebSocket from "ws";
import { fixtureHerdr, fixtureFrontend, ownChild, scope, until } from "./fixture-runtime.mjs";
import { gridMatches, matrix, passed, watchVerdict } from "./acceptance-gates.mjs";

class Chrome {
  constructor(run) {
    this.run = run;
    this.sequence = 0;
    this.pending = new Map();
    this.geometry = new Map();
    const profile = join(run.root, "chrome");
    const child = ownChild(run, process.env.HERDGATE_FRONTEND_TEST_CHROME ?? "/usr/bin/google-chrome", [
      "--headless=new", "--remote-debugging-pipe", `--user-data-dir=${profile}`, "--window-size=1600,1000",
      "--disable-background-networking", "--no-first-run", "--no-default-browser-check", "--disable-breakpad",
      "--disable-crash-reporter", "about:blank",
    ], { env: { PATH: process.env.PATH, HOME: run.root, XDG_CONFIG_HOME: profile, TMPDIR: run.root, LANG: "C.UTF-8" },
      stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] }, async () => {
      if (!child.stdio[3].destroyed) await this.send("Browser.close", {}, undefined, true).catch(() => {});
    });
    this.input = child.stdio[3];
    this.input.on("error", () => {});
    let buffer = "";
    child.stdio[4].setEncoding("utf8").on("data", chunk => {
      buffer += chunk;
      let end;
      while ((end = buffer.indexOf("\0")) >= 0) {
        const message = JSON.parse(buffer.slice(0, end));
        buffer = buffer.slice(end + 1);
        if (message.id) this.pending.get(message.id)?.(message);
        if (message.method === "Network.webSocketFrameReceived" && message.params?.response?.opcode === 1) {
          try {
            const f = JSON.parse(message.params.response.payloadData);
            if (f.type === "pane-geometry" && Number.isInteger(f.cols) && Number.isInteger(f.rows)) {
              this.geometry.set(`${message.sessionId}:${f.pane_id}`, { cols: f.cols, rows: f.rows });
            }
          } catch { /* ignore unrelated frames */ }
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
      this.pending.set(id, msg => msg.error ? finish(new Error(`CDP ${method} failed`), false) : finish(msg.result, true));
      this.input.write(JSON.stringify({ id, method, params, sessionId }) + "\0", error => {
        if (error) finish(new Error("CDP pipe closed"), false);
      });
    });
  }
  async target(origin) {
    const { targetId } = await this.send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await this.send("Target.attachToTarget", { targetId, flatten: true });
    await this.send("Network.enable", {}, sessionId);
    await this.send("Page.enable", {}, sessionId);
    await this.send("Emulation.setFocusEmulationEnabled", { enabled: true }, sessionId);
    await this.send("Page.navigate", { url: origin }, sessionId);
    return sessionId;
  }
  async eval(tab, fn, ...args) {
    const result = await this.send("Runtime.evaluate", { expression: `(${fn})(...${JSON.stringify(args)})`, returnByValue: true, awaitPromise: true }, tab);
    if (result.exceptionDetails) throw new Error("page probe failed");
    return result.result.value;
  }
  async click(tab, selector) {
    const point = await this.eval(tab, selector => {
      const node = document.querySelector(selector);
      if (!node || node.offsetParent === null) return null;
      const box = node.getBoundingClientRect();
      return { x: box.x + box.width / 2, y: box.y + Math.min(box.height / 2, 36) };
    }, selector);
    if (!point) throw new Error("expected visible control");
    await this.send("Input.dispatchMouseEvent", { ...point, type: "mousePressed", button: "left", clickCount: 1 }, tab);
    await this.send("Input.dispatchMouseEvent", { ...point, type: "mouseReleased", button: "left", clickCount: 1 }, tab);
  }
}
const frame = pane => `.pane-frame[data-layout-pane=${JSON.stringify(pane)}]:not([inert])`;
const state = () => ({
  app: !!document.querySelector(".app"),
  workspaces: [...document.querySelectorAll("#workspace-drawer [data-workspace]")].map(n => n.dataset.workspace),
  tab: document.querySelector('[data-tab-id][aria-selected="true"]')?.dataset.tabId ?? null,
  shown: [...document.querySelectorAll(".pane-frame:not([inert])")].filter(n => n.offsetParent && n.querySelector(".ghostty-row")).map(n => n.dataset.layoutPane),
  active: document.querySelector('.pane-frame[aria-current="true"]')?.dataset.layoutPane ?? null,
  agentPanes: [...document.querySelectorAll(".agents-sidebar .agent-item")].map(n => n.dataset.pane),
  host: !!document.querySelector("#workspace-drawer .machine-group.is-current.is-headerless"),
  viewOnly: !!document.querySelector(".terminal-banner-observe, .status-bar-watch, .context-watch, .header-tabs-watch"),
});
const equalIds = (a, b) => a.length === b.length && [...a].sort().every((id, i) => id === [...b].sort()[i]);
async function health(run, service, role) {
  const result = await fetch(`${service.origin}/api/health`, { signal: AbortSignal.any([run.signal, AbortSignal.timeout(5000)]) });
  const h = await result.json();
  return result.ok && h.ok === true && h.auth?.via === "herdgate" && h.auth.role === role && Number.isInteger(h.herdr?.protocol);
}

async function observeRefusals(run, service, herdr, pane) {
  if (!herdr.snapshot().panes.some(p => p.pane_id === pane)) throw new Error("not a fixture pane");
  const page = await fetch(service.origin, { headers: { accept: "text/html" }, signal: run.signal });
  const cookie = page.headers.getSetCookie().map(line => line.split(";", 1)[0]).join("; ");
  await page.body?.cancel();
  if (!page.ok || !cookie) return false;
  const ws = new WebSocket(service.origin.replace("http:", "ws:") + "/ws", { headers: { origin: service.origin, cookie }, handshakeTimeout: 4000 });
  const frames = [];
  ws.on("error", () => {});
  ws.on("message", raw => {
    const f = JSON.parse(String(raw));
    if (["role-ack", "error", "input-result"].includes(f.type)) frames.push(f);
  });
  try {
    await until(run, () => ws.readyState === WebSocket.OPEN);
    ws.send(JSON.stringify({ type: "role", mode: "interact" }));
    const ack = await until(run, () => frames.shift());
    if (ack.type !== "role-ack" || ack.mode !== "observe") return false;
    ws.send(JSON.stringify({ type: "keys", pane_id: pane, keys: ["Enter"] }));
    const keys = await until(run, () => frames.shift());
    if (keys.type !== "error" || keys.code !== "read_only") return false;
    const id = 41;
    ws.send(JSON.stringify({ type: "input", pane_id: pane, id, text: "fixture" }));
    const input = await until(run, () => frames.shift());
    const receipt = await until(run, () => frames.shift());
    return watchVerdict(ack, keys, input, receipt, id, pane);
  } finally { ws.terminate(); }
}

async function acceptance() {
  const run = scope();
  const rows = {};
  let watchHealth = false, driveHealth = false, abortAt = null, phase = "boot";
  const record = (row, ok, detail) => { rows[row] = { status: ok ? "pass" : "fail", detail }; };
  try {
    const watchHerdr = await fixtureHerdr(run, { name: "watch" });
    const driveHerdr = await fixtureHerdr(run, { name: "drive" });
    const make = (herdr, label) => herdr.write(["workspace", "create", "--label", label, "--cwd", herdr.root, "--no-focus"]);
    const { root_pane: w } = make(watchHerdr, "Watch fixture");
    const { root_pane: idle } = make(watchHerdr, "Idle fixture");
    const { workspace: a, root_pane: p } = make(driveHerdr, "Drive fixture");
    const { workspace: b, root_pane: other } = make(driveHerdr, "Other fixture");
    const { tab: second, root_pane: extra } = driveHerdr.write(["tab", "create", "--workspace", a.workspace_id, "--no-focus"]);
    const { pane: peer } = driveHerdr.write(["pane", "split", p.pane_id, "--direction", "right", "--no-focus"]);
    watchHerdr.write(["pane", "run", w.pane_id, "/bin/sh", "-c", "printf '\\033[2J\\033[H'; i=1; while [ $i -lt 40 ]; do if [ \"$i\" -eq 8 ]; then printf '\\n'; else printf '  fixture  row %02d\\n' \"$i\"; fi; i=$((i+1)); done; printf '  fixture  last'; exec sleep 120"]);
    watchHerdr.write(["pane", "report-agent", w.pane_id, "--source", "fixture", "--agent", "pi", "--state", "working"]);
    watchHerdr.write(["pane", "report-agent", idle.pane_id, "--source", "fixture", "--agent", "pi", "--state", "idle"]);
    const watch = await fixtureFrontend(run, watchHerdr, "watch");
    const drive = await fixtureFrontend(run, driveHerdr, "drive");
    watchHealth = await health(run, watch, "watch");
    driveHealth = await health(run, drive, "drive");
    if (!watchHealth || !driveHealth) throw new Error("fixture health failed");
    const chrome = new Chrome(run);
    const wt = await chrome.target(watch.origin);
    await until(run, async () => (await chrome.eval(wt, state)).shown.includes(w.pane_id));
    const dom = await chrome.eval(wt, state);
    const snap = watchHerdr.snapshot();
    watch.observe();
    phase = "sidebar";
    const matchingWorkspaces = equalIds(dom.workspaces, snap.workspaces.map(ws => ws.workspace_id));
    const workspaceStates = snap.workspaces.map(ws => [ws.workspace_id, ws.agent_status]);
    const agentStates = snap.agents.map(agent => [agent.pane_id, agent.agent_status]);
    const matchingAgents = equalIds(dom.agentPanes, agentStates.map(([pane]) => pane));
    const matchingStatus = await chrome.eval(wt, (workspaces, agents) => {
      const same = (selector, entries, badge) => entries.every(([id, expected]) =>
        document.querySelector(selector(id))?.querySelector(badge)?.dataset.status === expected);
      return same(id => `[data-workspace=${JSON.stringify(id)}]`, workspaces, ".workspace-header [data-status]")
        && same(id => `.agents-sidebar .agent-item[data-pane=${JSON.stringify(id)}]`, agents, ".agent-row-state [data-status]");
    }, workspaceStates, agentStates);
    const requiredStates = ["working", "idle"].every(status => agentStates.some(([, value]) => value === status));
    const title = await chrome.eval(wt, (selector) => {
      const name = document.querySelector(selector)?.getAttribute("aria-label");
      return !!name && document.title === `${name} · Ovis`;
    }, frame(w.pane_id));
    record(1, dom.host && matchingWorkspaces && matchingAgents && requiredStates && matchingStatus && title,
      { workspaceIdsMatch: matchingWorkspaces, agentPaneIdsMatch: matchingAgents, host: dom.host, statusesMatchSnapshot: matchingStatus,
        includesWorkingAndIdle: requiredStates, titleMatches: title, browserAgents: dom.agentPanes.length, snapshotAgents: snap.agents.length });

    phase = "mirror";
    const geometry = await until(run, () => chrome.geometry.get(`${wt}:${w.pane_id}`));
    const viewport = Object.values(snap.layouts).find(layout => layout.tab_id === w.tab_id)?.panes.find(pane => pane.pane_id === w.pane_id)?.rect;
    const readGrid = () => chrome.eval(wt, selector => {
      const host = document.querySelector(selector);
      const layer = host?.querySelector(".ghostty-layer");
      const rows = [...(host?.querySelectorAll(".ghostty-row") ?? [])].map(row => row.textContent);
      const cell = parseFloat(layer?.style.getPropertyValue("--ghostty-cw"));
      return { cols: Math.round(parseFloat(layer?.style.width) / cell), rows };
    }, frame(w.pane_id));
    // pane.read returns newline-terminated rows, with only unused bottom screen rows omitted.
    let measured;
    await until(run, async () => {
      const expected = (await watchHerdr.visible(w.pane_id)).replace(/\n$/, "").split("\n");
      const grid = await readGrid();
      const match = viewport?.width === geometry.cols && viewport?.height === geometry.rows
        && gridMatches(grid.rows, expected, grid.cols, grid.rows.length, geometry.cols, geometry.rows);
      measured = { gridMatches: match, domCols: grid.cols, domRows: grid.rows.length, rpcRows: expected.length,
        wireCols: geometry.cols, wireRows: geometry.rows, layoutCols: viewport?.width, layoutRows: viewport?.height,
        scope: "visible text and geometry; color, scrollback and clipboard not measured" };
      return match;
    }).catch(error => { if (!measured || error.message !== "fixture condition timed out") throw error; });
    record(2, measured.gridMatches, measured);

    phase = "watch-refusals";
    watchHerdr.snapshot();
    const refused = await observeRefusals(run, watch, watchHerdr, w.pane_id);
    record(14, dom.viewOnly && refused, { viewOnly: dom.viewOnly, distinctKeysAndInputRefusalsWithReceipt: refused });
    phase = "pwa";
    const pwa = await chrome.eval(wt, async () => {
      const link = document.querySelector('link[rel="manifest"]');
      const worker = await navigator.serviceWorker?.getRegistration();
      const status = (await fetch("/sw.js")).status;
      const manifest = link ? (await fetch(link.href)).ok : false;
      return { status, manifest, registered: !!worker && new URL(worker.scope).origin === location.origin };
    });
    record(13, pwa.status === 200 && pwa.manifest && pwa.registered, pwa);
    phase = "phone";
    await chrome.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }, wt);
    await chrome.send("Page.bringToFront", {}, wt);
    const drawer = () => ({ expanded: document.querySelector("#drawer-toggle")?.getAttribute("aria-expanded"),
      opened: document.querySelector("#workspace-drawer")?.classList.contains("is-open"),
      width: document.documentElement.clientWidth, height: document.documentElement.clientHeight,
      overflow: document.scrollingElement.scrollWidth > document.documentElement.clientWidth });
    const shut = await chrome.eval(wt, drawer);
    record(12, false, { width: shut.width, height: shut.height, drawerControlPresent: shut.expanded !== undefined });
    phase = "phone-open";
    await chrome.click(wt, "#drawer-toggle");
    const opened = await until(run, async () => { const d = await chrome.eval(wt, drawer); return d.expanded === "true" && d.opened && d; });
    phase = "phone-close";
    const escape = { key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 };
    await chrome.send("Input.dispatchKeyEvent", { ...escape, type: "keyDown" }, wt);
    await chrome.send("Input.dispatchKeyEvent", { ...escape, type: "keyUp" }, wt);
    const closed = await until(run, async () => { const d = await chrome.eval(wt, drawer); return d.expanded === "false" && !d.opened && d; });
    record(12, shut.width === 390 && shut.height === 844 && !shut.opened && !shut.overflow && !opened.overflow && !closed.overflow,
      { width: shut.width, height: shut.height, drawerOpened: true, drawerClosed: true, noOverflow: !shut.overflow && !opened.overflow && !closed.overflow, scope: "viewport and drawer only; chat not measured" });

    phase = "drive-typing";
    driveHerdr.snapshot(); // ownership + snapshot immediately before browser drive group
    const dt = await chrome.target(drive.origin);
    await chrome.send("Page.bringToFront", {}, dt);
    await until(run, async () => { const s = await chrome.eval(dt, state); return s.shown.includes(p.pane_id) && s.shown.includes(peer.pane_id); });
    await chrome.click(dt, frame(p.pane_id) + " .pane-terminal");
    // A prefix added to cat's output (never typed) distinguishes real output from terminal or client echo.
    driveHerdr.write(["pane", "run", p.pane_id, "/bin/sh", "-c", "stty icanon -echo -echonl && echo F2C_CAT_READY && /bin/cat | /bin/sed -un 's/^/F2C_READBACK:/p'"]);
    await until(run, async () => (await driveHerdr.visible(p.pane_id)).split("\n").includes("F2C_CAT_READY"));
    const marker = "F2C" + randomBytes(8).toString("hex");
    const output = `F2C_READBACK:${marker}`;
    const before = !(await driveHerdr.visible(p.pane_id)).includes(output);
    driveHerdr.snapshot(); // before the typing group, after the pane.run write and target readback
    for (const key of marker) {
      await chrome.send("Input.dispatchKeyEvent", { type: "keyDown", key, text: key }, dt);
      await chrome.send("Input.dispatchKeyEvent", { type: "keyUp", key }, dt);
    }
    const absentBeforeEnter = !(await driveHerdr.visible(p.pane_id)).includes(output);
    const enter = { key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 };
    await chrome.send("Input.dispatchKeyEvent", { ...enter, type: "keyDown", text: "\r" }, dt);
    await chrome.send("Input.dispatchKeyEvent", { ...enter, type: "keyUp" }, dt);
    await until(run, async () => (await driveHerdr.visible(p.pane_id)).split("\n").includes(output));
    const siblingClean = !(await driveHerdr.visible(peer.pane_id)).includes(marker);
    record(9, before && absentBeforeEnter && siblingClean, { scope: "typing only: echo disabled, cat output distinguished from terminal echo by an untyped prefix", absentBeforeEnter: before && absentBeforeEnter, targetOutput: true, siblingUnchanged: siblingClean });

    phase = "navigation";
    const initial = driveHerdr.snapshot();
    const splitIds = Object.values(initial.layouts).find(layout => layout.tab_id === p.tab_id)?.panes.map(pane => pane.pane_id) ?? [];
    const sameTab = equalIds(splitIds, [p.pane_id, peer.pane_id]);
    await chrome.click(dt, frame(peer.pane_id) + " .pane-terminal");
    await until(run, async () => { const s = await chrome.eval(dt, state); return s.active === peer.pane_id && s.tab === p.tab_id; });
    await chrome.click(dt, frame(p.pane_id) + " .pane-terminal");
    await until(run, async () => { const s = await chrome.eval(dt, state); return s.active === p.pane_id && s.tab === p.tab_id; });
    await chrome.click(dt, frame(p.pane_id) + " .pane-frame-zoom");
    await until(run, () => Object.values(driveHerdr.snapshot().layouts).find(layout => layout.tab_id === p.tab_id)?.zoomed === true);
    await until(run, async () => equalIds((await chrome.eval(dt, state)).shown, [p.pane_id]));
    await chrome.click(dt, frame(p.pane_id) + " .pane-frame-zoom");
    await until(run, () => Object.values(driveHerdr.snapshot().layouts).find(layout => layout.tab_id === p.tab_id)?.zoomed === false);
    await chrome.click(dt, `[data-tab-id=${JSON.stringify(second.tab_id)}]`);
    const switched = await until(run, async () => { const s = await chrome.eval(dt, state); return s.tab === second.tab_id && s.active === extra.pane_id && s; });
    await chrome.click(dt, `[data-workspace=${JSON.stringify(b.workspace_id)}] .workspace-select`);
    const changed = await until(run, async () => { const s = await chrome.eval(dt, state); return s.tab === other.tab_id && s.active === other.pane_id && s; });
    const current = driveHerdr.snapshot();
    record(4, sameTab && current.tabs.some(tab => tab.tab_id === switched.tab && tab.workspace_id === a.workspace_id)
      && current.tabs.some(tab => tab.tab_id === changed.tab && tab.workspace_id === b.workspace_id),
      { splitInSameTab: sameTab, selectedBothSplitPanesById: true, zoomAndUnzoomInSnapshot: true, selectedTabAndWorkspaceById: true });

    phase = "pane-close";
    await chrome.click(dt, `[data-workspace=${JSON.stringify(a.workspace_id)}] .workspace-select`);
    await until(run, async () => (await chrome.eval(dt, state)).tab === second.tab_id || (await chrome.eval(dt, state)).tab === p.tab_id);
    if ((await chrome.eval(dt, state)).tab !== p.tab_id) await chrome.click(dt, `[data-tab-id=${JSON.stringify(p.tab_id)}]`);
    await chrome.click(dt, frame(p.pane_id) + " .pane-terminal");
    await until(run, async () => { const s = await chrome.eval(dt, state); return s.tab === p.tab_id && s.active === p.pane_id && s.shown.includes(peer.pane_id); });
    drive.observe();
    driveHerdr.write(["pane", "close", p.pane_id]);
    const after = driveHerdr.snapshot();
    await until(run, async () => { const s = await chrome.eval(dt, state); return s.tab === p.tab_id && !s.shown.includes(p.pane_id) && s.shown.includes(peer.pane_id); });
    const kept = after.tabs.some(tab => tab.tab_id === p.tab_id) && after.panes.some(pane => pane.pane_id === peer.pane_id && pane.tab_id === p.tab_id);
    const removed = !after.panes.some(pane => pane.pane_id === p.pane_id);
    record(15, kept && removed, { sameTabKept: kept, exactPaneRemoved: removed, sameTabPeerRendered: true });
  } catch (error) {
    abortAt = phase;
    console.error(`fixture acceptance stopped at ${phase}: ${error.message === "fixture condition timed out" ? "timeout" : "probe failed"}`);
  }
  const cleanup = await run.close();
  const table = matrix(rows);
  const mandatory = !abortAt && passed(table, watchHealth && driveHealth, cleanup);
  const evidence = { phase: "F2c round 2", mode: "two private Herdr fixtures; live watch not-run pending isolation review", watchHealth, driveHealth,
    abortAt, cleanup, mandatory: !!mandatory, table };
  writeFileSync(new URL("../../experiments/ovis-fork/evidence/f2c-acceptance.json", import.meta.url), JSON.stringify(evidence, null, 2) + "\n");
  console.log(JSON.stringify({ watchHealth, driveHealth, cleanup, abortAt, mandatory: !!mandatory, rows: table.map(({ row, status }) => [row, status]) }));
  if (!mandatory) process.exitCode = 1;
}

await acceptance();
