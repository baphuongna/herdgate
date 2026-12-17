// learn-orca-paseo-3 ticket 04 — ports on the machine page, over the real bridge with a fake Herdr:
//   1. a fixture list (6 rows) on the local host's page: owned rows first by the strength of the match, then by
//      port; the owned rows carry a link into the Workbench at the pane;
//   2. Copy URL writes the URL; Open calls window.open in a new tab with noopener;
//   3. Probe asks `ports.probe { host, port, protocol }` and the row shows the page's title and scheme;
//   4. one failed scan keeps the rows and says why; two clear them; a good one brings them back;
//   5. the pane link lands in the Workbench at that pane;
//   6. 390px: no sideways scroll.
// Shots (1440×900 and 390×844, dark) go to HV_LEARN_SHOTS or /tmp/hv-learn3-04/shots.
import { mkdirSync, writeFileSync } from "node:fs";
import { firefox } from "./firefox.mjs";
import { PHONE, click, count, text } from "./machines-harness.mjs";
import { startApp } from "../helpers.ts";
import { TESTID } from "../../scripts/testids.ts";
import assert from "node:assert/strict";

const SHOTS = process.env.HV_LEARN_SHOTS ?? "/tmp/hv-learn3-04/shots";
mkdirSync(SHOTS, { recursive: true });
const M2 = TESTID.machines;
const T = (key) => `[data-testid="${key}"]`;

const P = (port, over = {}) => ({ port, bindHost: "127.0.0.1", connectHost: "127.0.0.1", protocol: "unknown", kind: "external", ...over });
const OWNER = (paneKey, title, confidence) => ({ hostId: "local", paneKey, title, confidence });
const LIST = {
  platform: "linux", scannedAt: Date.now(),
  ports: [
    P(5432, { processName: "postgres", bindHost: "0.0.0.0", connectHost: "localhost", kind: "container", pid: 31 }),
    P(3000, { processName: "node", pid: 42, kind: "workspace", owner: OWNER("w1:p1", "api", "pid") }),
    P(22, { processName: "sshd" }),
    P(8080, { processName: "vite", pid: 43, kind: "workspace", owner: OWNER("w1:p2", "web", "command") }),
    P(4000, { processName: "python", pid: 44, kind: "workspace", owner: OWNER("w1:p3", "jobs", "cwd") }),
    P(9000, { processName: "node", pid: 45, bindHost: "::", connectHost: "localhost", advertisedUrl: "http://localhost:9000/docs" }),
  ],
};
// the server's order: owned first by confidence, then by port — the fixture above is what the adapter would send sorted
LIST.ports.sort((a, b) => {
  const rank = { pid: 0, cwd: 1, command: 2 };
  const ra = a.owner ? rank[a.owner.confidence] : 9;
  const rb = b.owner ? rank[b.owner.confidence] : 9;
  return ra !== rb ? ra - rb : a.port - b.port;
});

const app = await startApp({
  fixture: "fake",
  seed: (hc) => { hc.rpcHandler = (m) => (m === "terminal.list" ? { machines: [], terminals: [] } : null); },
  seedTui: (tui) => {
    tui.nativeTerminal = true;
    const answer = (method, params) => {
      if (method === "session.snapshot") return { snapshot: { focused_pane_id: "w1:p1", workspaces: [{ workspace_id: "w1", label: "herdgate", focused: true }], tabs: [{ workspace_id: "w1", tab_id: "t1", label: "1", focused: true }], panes: [
        { workspace_id: "w1", tab_id: "t1", pane_id: "w1:p1", label: "api", focused: true, cwd: "/home/me/api" },
        { workspace_id: "w1", tab_id: "t1", pane_id: "w1:p2", label: "web", focused: false, cwd: "/home/me/web" },
        { workspace_id: "w1", tab_id: "t1", pane_id: "w1:p3", label: "jobs", focused: false, cwd: "/home/me/jobs" },
      ], agents: [{ pane_id: "w1:p1", agent: "pi", app: "pi", agent_status: "working", msg: "Running" }], layouts: [] } };
      if (method === "agent.list") return { agents: [] };
      if (method === "agents.list") return { online: true, workers: [] };
      if (method === "pane.read") return { text: "ready$ ", complete: true };
      if (method === "ports.list") {
        if (app.failPorts) throw new Error("herdr away");
        return LIST;
      }
      if (method === "ports.probe") return params?.port === 3000 ? { ok: true, protocol: "http", title: "Vite dev", icon: null } : { ok: false, reason: "refused" };
      return null;
    };
    tui.rpcHandler = answer;
  },
});
app.failPorts = false;
const tui = app.tui;
const row = (port) => `${T(M2.portsRow)}[data-port="${port}"]`;

const browser = await firefox();
try {
  // the local host's row links to its page (`/machines/host%3Aactive%3A…`): opened the way a person does
  const openLocal = async (p, w) => {
    await p.eval(() => { localStorage.setItem("herdview.pref.s8.lang", "en"); });
    await p.eval(() => { document.documentElement.dataset.theme = "dark"; });
    await p.until((sel) => [...document.querySelectorAll(sel)].some((a) => /host%3Aactive/.test(a.getAttribute("href") ?? "")), "the local host's row", 15000, `${T(M2.rowName)} a`);
    await p.eval((sel) => { const a = [...document.querySelectorAll(sel)].find((el) => /host%3Aactive/.test(el.getAttribute("href") ?? "")); a.click(); }, `${T(M2.rowName)} a`);
    void w;
  };
  const page = await browser.page(`${app.url}/machines`, { width: 1440, height: 900 }, { firstRun: true });
  await openLocal(page);
  // 1. the section on the local host's page
  await page.until((sel) => document.querySelector(sel)?.dataset.state === "ok", "ports read", 15000, T(M2.ports));
  await page.until((sel) => document.querySelectorAll(sel).length === 6, "six rows", 8000, T(M2.portsRow));
  const order = await page.eval((s) => [...document.querySelectorAll(s)].map((e) => Number(e.dataset.port)), T(M2.portsRow));
  assert.deepEqual(order, [3000, 4000, 8080, 22, 5432, 9000], "owned first by strength (pid, cwd, command), then by port");
  assert.equal(await count(page, T(M2.portsPane)), 3, "the three owned rows link to their pane");
  const href = await page.eval((s) => document.querySelector(s)?.getAttribute("href"), `${row(3000)} ${T(M2.portsPane)}`);
  assert.match(href ?? "", /^\/w#host=[0-9a-f]{12}&pane=w1%3Ap1$/, `the pane link names the pane: ${href}`);
  assert.equal(await text(page, `${row(3000)} ${T(M2.portsPane)}`), "api");
  assert.match(await text(page, row(5432)), /postgres · container/, "a container's process, kind in words");
  assert.match(await text(page, row(9000)), /9000node · external · ::—/, "a wildcard bind is named beside the row; its advertised URL is what Open opens (step 3)");

  // 2. copy writes the URL; 3. open calls window.open (new tab, noopener)
  await page.eval(() => { window.__copied = []; window.__opened = []; navigator.clipboard.writeText = (t) => { window.__copied.push(t); return Promise.resolve(); }; window.open = (url, name, feats) => { window.__opened.push([url, name, feats]); return { closed: false }; }; });
  await click(page, `${row(3000)} ${T(M2.portsCopy)}`);
  await page.until((sel) => document.querySelector(sel) !== null, "copied", 5000, `${row(3000)} ${T(M2.portsCopy)}[data-state="copied"]`);
  assert.deepEqual(await page.eval(() => window.__copied), ["http://127.0.0.1:3000/"]);
  assert.equal(await text(page, `${row(3000)} ${T(M2.portsCopy)}`), "Copied", "the button says so in words");
  await click(page, `${row(9000)} ${T(M2.portsOpen)}`);
  await click(page, `${row(3000)} ${T(M2.portsOpen)}`);
  assert.deepEqual(await page.eval(() => window.__opened), [["http://localhost:9000/docs", "_blank", "noopener,noreferrer"], ["http://127.0.0.1:3000/", "_blank", "noopener,noreferrer"]]);

  await page.eval(() => { window.open = () => null; });
  await click(page, `${row(3000)} ${T(M2.portsOpen)}`);
  assert.match(await text(page, T(M2.ports)), /If no tab opened, copy the URL instead/, "noopener does not prove a popup was blocked");

  // 4. probe: the RPC carries host/port/protocol; the row shows the page's title and scheme; a refused one says so
  await click(page, `${row(3000)} ${T(M2.portsProbe)}`);
  await page.until((sel) => document.querySelector(sel)?.dataset.protocol === "http", "probed", 8000, row(3000));
  const probeCall = tui.rpcCalls.filter((c) => c.method === "ports.probe").at(-1);
  assert.deepEqual(probeCall?.params, { host: "127.0.0.1", port: 3000, protocol: "http" });
  assert.match(await text(page, row(3000)), /Vite dev · node/, "the title replaces the process name, which stays beside it");
  assert.match(await text(page, row(3000)), /\bhttp\b/, "the probed protocol is visible, not only a data attribute");
  await click(page, `${row(8080)} ${T(M2.portsProbe)}`);
  await page.until((sel) => document.querySelector(sel) !== null, "probe result line", 8000, T(M2.portsProbeResult));
  assert.match(await text(page, T(M2.portsProbeResult)), /8080: refused/);
  assert.equal(await page.eval((s) => document.querySelector(s)?.dataset.protocol, row(8080)), "unknown", "a refused probe changes nothing in the scheme");

  // 5. one failed scan keeps the rows and says why; two clear them; a good one brings them back
  app.failPorts = true;
  await click(page, T(M2.portsCheck));
  await page.until((section, error) => document.querySelector(section)?.dataset.state === "failed" && document.querySelector(error) !== null, "failed once", 8000, T(M2.ports), T(M2.portsError));
  assert.equal(await count(page, T(M2.portsRow)), 6, "kept through one failure");
  assert.match(await text(page, T(M2.portsError)), /Not readable: the backend failed/);
  await click(page, T(M2.portsCheck));
  await page.until((sel) => document.querySelectorAll(sel).length === 0, "cleared on the second", 8000, T(M2.portsRow));
  assert.match(await text(page, T(M2.portsError)), /Not readable: the backend failed/, "the reason stays");
  assert.doesNotMatch(await text(page, T(M2.ports)), /0 listeners|No listener/, "a failed read is not a measured zero");
  app.failPorts = false;
  await click(page, T(M2.portsCheck));
  await page.until((section, rows) => document.querySelector(section)?.dataset.state === "ok" && document.querySelectorAll(rows).length === 6, "back", 8000, T(M2.ports), T(M2.portsRow));
  assert.equal(await count(page, T(M2.portsError)), 0, "the error goes with a good read");
  const listCalls = tui.rpcCalls.filter((c) => c.method === "ports.list").length;
  assert.ok(listCalls >= 4 && listCalls <= 6, `the section asked only when it should (${listCalls} list calls: mount, check, check, check — no poll within the test)`);
  assert.match(await text(page, T(M2.portsAgo)) ?? "", /read \d+s ago/);
  await page.eval((sel) => document.querySelector(sel)?.scrollIntoView({ block: "start" }), T(M2.ports));
  await new Promise((r) => setTimeout(r, 300));
  writeFileSync(`${SHOTS}/ports-1440-dark.png`, await page.screenshot());

  // 6. Start with api focused. The link must select web, not just put its id in the URL.
  await click(page, `${row(8080)} ${T(M2.portsPane)}`);
  await page.until(() => location.pathname === "/w" && /pane=w1%3Ap2/.test(location.hash), "workbench at the pane", 15000);
  await page.until((s) => document.querySelector(s)?.dataset.active === "true", "web is selected instead of api", 15000, `${T(TESTID.shell.paneRow)}[data-key="tui:w1:p2"]`);

  // 6b. The fresh scan already covers web. No fixed wait for the settle timer.
  await click(page, T(TESTID.workbench.paneMenu));
  await page.until(() => !!document.querySelector('[role="menuitem"]'), "pane menu opened", 5000);
  const items = await page.eval(() => [...document.querySelectorAll('[role="menuitem"]')].map((e) => e.textContent.trim()));
  assert.deepEqual(items.filter((label) => label.startsWith("Open port ")), ["Open port 8080…"], "only web's port, not another pane's");
  await page.eval(() => document.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", key: "Escape", bubbles: true })));

  // 7. 390px: no sideways scroll
  const phone = await browser.page(`${app.url}/machines`, PHONE, { firstRun: true });
  await openLocal(phone);
  await phone.until((sel) => document.querySelectorAll(sel).length === 6, "phone rows", 15000, T(M2.portsRow));
  assert.equal(await phone.eval(() => document.documentElement.scrollWidth <= window.innerWidth), true, "no sideways scroll at 390");
  await phone.eval((sel) => document.querySelector(sel)?.scrollIntoView({ block: "start" }), T(M2.ports));
  await new Promise((r) => setTimeout(r, 300));
  writeFileSync(`${SHOTS}/ports-390-dark.png`, await phone.screenshot());
  assert.deepEqual(page.err().filter((e) => !/favicon/.test(e)), [], "no page errors");
  console.log(`ports ok — shots ${SHOTS}/ports-{1440,390}-dark.png`);
} finally {
  await browser.close();
  await app.close();
}
