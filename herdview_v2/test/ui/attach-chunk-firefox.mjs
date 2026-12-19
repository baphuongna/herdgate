// Spec 2026-12-19-herdview-v2-performance, ticket 04 (wontfix, see its Comments) — what stays of it: the terminal's code
// is its own chunk, asked for by the Workbench alone. Over the real bridge with a FAKE Herdr.
// Run: FIREFOX_BIN=... node test/ui/attach-chunk-firefox.mjs
// Checks:
//   1. a cold /w with a Herdr pane asks for the chunk that holds `src/lib/client/attach`, and the terminal mounts;
//   2. cold /agents and /machines, once their own scripts are done, never ask for that chunk.
// Measured 2026-12-19 and NOT changed: asking for that chunk earlier does not bring the first terminal text earlier.
// A dynamic import at the module's top, or a static one, only moves xterm's parse into the shell's paint window, and on
// a throttled link (150 ms, 5 Mbit/s) the earlier ask competes with the page's critical scripts: first text 3350 ms
// without the change, 3865 ms with it.
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { firefox } from "./firefox.mjs";
import { startApp } from "../helpers.ts";

const snapshot = {
  focused_pane_id: "w1:p1",
  workspaces: [{ workspace_id: "w1", label: "herdgate", focused: true }],
  tabs: [{ workspace_id: "w1", tab_id: "t1", label: "deploy", focused: true }],
  panes: [{ workspace_id: "w1", tab_id: "t1", pane_id: "w1:p1", label: "deploy", focused: true, cwd: "/home/bom/source/herdgate" }],
  agents: [{ pane_id: "w1:p1", agent: "pi", app: "pi", agent_status: "idle", msg: "" }],
  layouts: [],
};
const app = await startApp({
  fixture: "fake",
  ...(process.env.HV_APP_DIR ? { dir: process.env.HV_APP_DIR } : {}),
  seed: (hc) => { hc.rpcHandler = (m) => (m === "terminal.list" ? { machines: [], terminals: [] } : null); },
  seedTui: (tui) => {
    tui.nativeTerminal = true;
    tui.rpcHandler = (method, params) => {
      if (method === "session.snapshot") return { snapshot };
      if (method === "agents.list") return { online: true, workers: [] };
      if (method === "agent.list") return { agents: [] };
      if (method === "pane.read") return { text: "ready$ ", complete: true };
      return null;
    };
    const openAttach = tui.openAttach.bind(tui);
    tui.openAttach = async (device, params, stream) => { await openAttach(device, params, stream); setTimeout(() => { try { stream.push(new TextEncoder().encode("ready$ ")); } catch {} }, 50); };
  },
});

// Said by src/lib/client/attach.ts alone (the names of xterm's theme): finds the chunk that holds it wherever the
// build put it. Functions sent to the page are serialized: no Node-side binding may appear inside them (the harness notes).
const MARKER = "--aui-term-bright-black";
/** Every script the page asked for that says `marker`. */
const SCRIPTS_SAYING = async (marker) => {
  const found = [];
  for (const entry of performance.getEntriesByType("resource")) {
    if (!/\/_next\/static\/[^?]+\.js/.test(entry.name)) continue;
    if ((await (await fetch(entry.name)).text()).includes(marker)) found.push(new URL(entry.name).pathname);
  }
  return found;
};
const RESOURCE_COUNT = () => performance.getEntriesByType("resource").length;

const browser = await firefox();
try {
  // 1.
  const page = await browser.page(`${app.url}/w`, { width: 1440, height: 900 }, { dpr: 1 });
  await page.until(() => document.querySelector(".xterm-rows")?.textContent.includes("ready$ "), "the terminal mounted and painted", 15000);
  const [chunk] = await page.eval(SCRIPTS_SAYING, MARKER);
  assert.ok(chunk, "/w asks for the chunk that holds attach.ts");
  console.log(`1. /w: the terminal mounts; attach.ts lives in ${chunk}`);
  await page.close();

  // 2.
  for (const path of ["/agents", "/machines"]) {
    const other = await browser.page(`${app.url}${path}`, { width: 1440, height: 900 }, { dpr: 1 });
    await other.until(() => document.readyState === "complete", `${path}: loaded`, 15000);
    // Its own scripts first: wait until no resource has been added for a second (a late ask is what this finds).
    let last = -1;
    for (let quiet = 0; quiet < 1_000;) {
      const count = await other.eval(RESOURCE_COUNT);
      quiet = count === last ? quiet + 100 : 0;
      last = count;
      await delay(100);
    }
    const found = await other.eval(SCRIPTS_SAYING, MARKER);
    assert.deepEqual(found, [], `${path} asked for the attach chunk: ${found.join(", ")}`);
    console.log(`2. ${path}: ${last} resources, none is the attach chunk`);
    await other.close();
  }
} finally {
  await browser.close();
  await app.close();
}
