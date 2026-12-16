// Matrix row `insights-real` (ticket 09 box "Overview and Activity read a real fleet, not a fixture"): Insights over a
// REAL Herdr and a REAL hc in the disposable fixture `scripts/verify.mjs --real` brings up under /tmp/hv-real.* (nothing
// here discovers a socket, a live session is never touched).
//   node test/ui/insights-real-firefox.mjs <build> /tmp/hv-real.XXXXXX <herdr-bin>   (or `npm run verify -- --real --only insights-real`)
// What it proves, through v2's own DOM (scripts/testids.ts):
//  - Overview's counters are the fleet the real backends hold: panes = Herdr's panes + hc's terminals, and the lanes are
//    the agent states Herdr itself reports (`herdr pane report-agent`: one pane blocked, one working);
//  - Activity's fleet lists one row per real pane, keyed by the real pane id, with the lane of its reported state;
//  - both follow the live fleet without a reload: a pane Herdr closes through its own socket leaves the list and the
//    counters. This step found that Herdr 0.9.5 pushes session events as `pane_closed` (underscore) and nothing re-listed
//    the inventory; `adapter/tui-backend.ts` `dottedEventType` names them by the dotted form the session reads.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { mkdir, stat } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { NdjsonClient } from "../../adapter/index.ts";
import { TESTID } from "../../scripts/testids.ts";
import { startRealApp } from "../helpers.ts";
import { firefox } from "./firefox.mjs";

const [, scratch, herdrBin] = process.argv.slice(2);
if (!/^\/tmp\/hv-real\.[a-zA-Z0-9]+$/.test(scratch ?? "") || !herdrBin) throw new Error("Pass a build, a dedicated /tmp/hv-real.* fixture directory and the Herdr binary");
const hcSocketPath = join(scratch, "hc.sock");
const tuiSocketPath = join(scratch, "config/herdr/sessions/hv-e2e/herdr.sock");
for (const socket of [hcSocketPath, tuiSocketPath]) assert.ok((await stat(socket)).isSocket(), `${socket} is a socket`);
for (const [name, dir] of [["XDG_CONFIG_HOME", "config"], ["XDG_STATE_HOME", "state"], ["XDG_DATA_HOME", "data"]]) {
  process.env[name] = join(scratch, dir);
  await mkdir(process.env[name], { recursive: true });
}

const I = TESTID.insights;
const id = (value) => `[data-testid="${value}"]`;
const SHOTS = new URL("../../../docs/specs/2026-12-10-herdview-v2-nextjs/tickets/09-shots/", import.meta.url);
mkdirSync(SHOTS, { recursive: true });

const tui = new NdjsonClient(tuiSocketPath);
const hc = new NdjsonClient(hcSocketPath);
const snapshot = () => tui.request("session.snapshot", {}).then((v) => v.snapshot ?? v);
/** hc's own terminal list, as the adapter reads it. */
const hcTerminals = async () => { const list = await hc.request("terminal.list", {}); return list.terminals ?? []; };
/** Herdr's own CLI against the fixture's socket: the pane reports its agent state the way an agent integration does. */
const reportAgent = (paneId, state, message) => execFileSync(herdrBin, ["pane", "report-agent", "--source", "hv-insights-real", "--agent", "pi", "--state", state,
  ...(message ? ["--message", message] : []), paneId], { env: { ...process.env, HERDR_SOCKET_PATH: tuiSocketPath }, stdio: "pipe" });
const waitFor = async (check, label, ms = 8000) => {
  const end = Date.now() + ms;
  for (;;) {
    const value = await check();
    if (value) return value;
    if (Date.now() > end) throw new Error(`timed out: ${label}`);
    await delay(100);
  }
};
/** Reads the real fleet counts from Activity's Today summary line (`data-panes`, `data-waiting`, `data-running`). */
const summaryCounts = (page) => page.eval((sel) => {
  const el = document.querySelector(sel);
  if (!el) return null;
  return { panes: Number(el.dataset.panes), waiting: Number(el.dataset.waiting), running: Number(el.dataset.running) };
}, id(I.activitySummary));
const sidebarPanes = (page) => page.eval((sel) => [...document.querySelectorAll(sel)].map((el) => el.dataset.key), id(TESTID.shell.paneRow));
const activityRows = (page) => page.eval((sel) => [...document.querySelectorAll(sel)].map((row) => ({ key: row.dataset.key, health: row.dataset.health })), id(I.activityRow));

let app, browser, space;
try {
  app = await startRealApp({ hcSocketPath, tuiSocketPath, tuiTerminalBin: herdrBin });
  // A bare Herdr server has no workspace: this suite owns this one, and two panes in it.
  space = (await tui.request("workspace.create", { label: "insights-real", cwd: scratch })).workspace.workspace_id;
  const first = (await snapshot()).panes.find((pane) => pane.workspace_id === space).pane_id;
  await tui.request("pane.split", { target_pane_id: first, direction: "right", focus: false });
  const mine = await waitFor(async () => { const panes = (await snapshot()).panes.filter((pane) => pane.workspace_id === space); return panes.length === 2 && panes; }, "the split pane in Herdr");
  const [asking, busy] = mine.map((pane) => pane.pane_id);
  reportAgent(asking, "blocked", "Allow the real test?");
  reportAgent(busy, "working");
  await waitFor(async () => { const panes = (await snapshot()).panes; return panes.find((p) => p.pane_id === asking)?.agent_status === "blocked" && panes.find((p) => p.pane_id === busy)?.agent_status === "working"; }, "Herdr holds the reported states", 8000);

  // What the real backends hold, read from their own sockets.
  const herdrPanes = (await snapshot()).panes;
  const hcList = await hcTerminals();
  const expected = herdrPanes.length + hcList.length;
  const lanes = { blocked: 0, working: 0 };
  for (const pane of herdrPanes) if (pane.agent_status in lanes) lanes[pane.agent_status] += 1;
  for (const terminal of hcList) { const state = terminal.status?.state; if (state in lanes) lanes[state] += 1; }
  console.log(`real fleet: ${herdrPanes.length} Herdr pane(s), ${hcList.length} hc terminal(s); blocked ${lanes.blocked}, working ${lanes.working}`);

  browser = await firefox();
  const page = await browser.page(`${app.url}/insights`, { width: 1440, height: 900 });
  await page.until(() => location.pathname === "/activity", "/insights redirects to /activity", 15000);
  await page.until((sel) => !!document.querySelector(sel), "the activity screen", 15000, id(I.screen));
  await page.until((sel) => !!document.querySelector(sel), "the Activity summary line", 20000, id(I.activitySummary));
  await waitFor(async () => {
    const c = await summaryCounts(page);
    return c && c.panes === expected && c.waiting === lanes.blocked && c.running === lanes.working;
  }, `Activity counts ${expected} panes (${lanes.blocked} waiting, ${lanes.working} running)`, 15000).catch(async (error) => {
    throw new Error(`${error.message}: drawn ${JSON.stringify(await summaryCounts(page))}`);
  });
  const initial = await summaryCounts(page);
  assert.equal(initial.panes, expected, "Activity: panes = Herdr's panes + hc's terminals");
  assert.equal(initial.waiting, lanes.blocked, "Activity: waiting = the panes Herdr reports blocked");
  assert.equal(initial.running, lanes.working, "Activity: running = the panes Herdr reports working");
  assert.ok(lanes.blocked >= 1 && lanes.working >= 1, "the fixture holds a blocked and a working pane");

  // Timeline shows the blocked Herdr pane with waiting status; sidebar lists every real Herdr pane.
  await waitFor(async () => (await activityRows(page)).some((row) => row.key?.endsWith(`tui:${asking}`)), "Activity timeline lists the blocked Herdr pane", 10000);
  const timeline = await activityRows(page);
  assert.equal(timeline.find((row) => row.key?.endsWith(`tui:${asking}`)).health, "waiting", "Activity: the blocked pane is waiting");
  await waitFor(async () => (await sidebarPanes(page)).length === expected, `sidebar lists ${expected} panes`, 10000);
  const listed = await sidebarPanes(page);
  for (const pane of herdrPanes) assert.ok(listed.includes(`tui:${pane.pane_id}`), `sidebar has Herdr pane ${pane.pane_id}: ${JSON.stringify(listed)}`);
  writeFileSync(new URL("insights-real-activity-1440-dark.png", SHOTS), await page.screenshot());

  // Live, no reload: Herdr closes the busy pane; it leaves the sidebar and the Activity summary counters follow.
  await tui.request("pane.close", { pane_id: busy });
  await waitFor(async () => !(await snapshot()).panes.some((pane) => pane.pane_id === busy), "Herdr closed the pane");
  await waitFor(async () => !(await sidebarPanes(page)).includes(`tui:${busy}`), "the closed pane leaves the sidebar", 10000).catch(async (error) => {
    const panes = (await snapshot()).panes.map((pane) => `${pane.pane_id}:${pane.agent_status}`);
    throw new Error(`${error.message}: sidebar ${JSON.stringify(await sidebarPanes(page))}, Herdr panes ${JSON.stringify(panes)}`);
  });
  assert.equal((await sidebarPanes(page)).length, expected - 1, "sidebar: one pane fewer");
  await waitFor(async () => {
    const c = await summaryCounts(page);
    return c && c.panes === expected - 1 && c.running === lanes.working - 1;
  }, "the Activity summary counters follow live", 10000);
  assert.equal((await summaryCounts(page)).waiting, lanes.blocked, "the blocked pane still needs you");

  // learn-10 against the real link: the machine page's attempts ring fills from the session's own words. A Reconnect
  // on the Local host writes `connect` entries ending `online` and a `snapshot` entry ending `ready` — the fake
  // fixture's tools suite only sees the block; here the link is real.
  const S = TESTID.settings;
  await page.navigate(`${app.url}/#settings/machines`);
  await page.until((sel) => document.querySelectorAll(sel).length > 0, "machine rows", 10000, `[data-testid="${S.machineRow}"]`);
  await page.eval((sel) => document.querySelector(sel)?.click(), `[data-testid="${S.machineRow}"]`);
  await page.until((sel) => !!document.querySelector(sel), "the machine page", 5000, `[data-testid="${S.machinePage}"]`);
  await page.until((sel) => !!document.querySelector(sel), "the attempts block", 5000, `[data-testid="${S.machineAttempts}"]`);
  const attempts = () => page.eval((sel) => [...document.querySelectorAll(`${sel} li`)].map((li) => [...li.children].map((c) => c.textContent?.trim() ?? "").join(" ")), `[data-testid="${S.machineAttempts}"]`);
  const before = await attempts();
  await page.eval((sel) => {
    const button = [...document.querySelectorAll(`${sel} button`)].find((b) => /^Reconnect$/.test(b.textContent?.trim() ?? "") && !b.disabled);
    if (!button) throw new Error("no Reconnect button on the machine page");
    button.click();
  }, `[data-testid="${S.machineConnection}"]`);
  // The link's own words, in its own order (a connecting or idle step may come first), then online, then the first snapshot ready.
  const after = await waitFor(async () => {
    const ring = await attempts();
    const online = ring.some((line) => /\bconnect\b/.test(line) && /online/i.test(line));
    const ready = ring.some((line) => /\bsnapshot\b/.test(line) && /ready/i.test(line));
    return online && ready ? ring : null;
  }, "the attempts ring holds a connect ending online and a snapshot ending ready after a Reconnect", 20000);
  assert.ok(after.length > before.length, `the ring grew: ${before.length} → ${after.length}`);
  await page.navigate(`${app.url}/#settings/machines`);
  await page.eval((sel) => document.querySelector(sel)?.click(), `[data-testid="${S.machineRow}"]`);
  await page.until((sel, min) => document.querySelectorAll(`${sel} li`).length >= min, "the ring survives a reopen", 5000, `[data-testid="${S.machineAttempts}"]`, after.length);
  assert.deepEqual(page.err(), [], "no console errors");
  console.log(`Firefox ${browser.ver}: Activity over a real Herdr + hc: ${expected} panes, lanes from Herdr's reported states, live on close; machine page attempts over the real link: ${JSON.stringify(after)}`);
} finally {
  await browser?.close();
  await app?.close();
  if (space) await tui.request("workspace.close", { workspace_id: space }).catch(() => {});
  tui.close?.();
  hc.close?.();
}
