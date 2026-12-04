// Use Pi's real fullscreen renderer without an agent, model or credentials. Only a disposable Herdr session.
// node test/ui/terminal-pi-firefox.mjs <web-build> /tmp/hv-real.XXXXXX <herdr-bin> <pi-tui-dist>
import assert from "node:assert/strict";
import { once } from "node:events";
import { stat, writeFile, unlink } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { buildCore, NdjsonClient } from "../../adapter/index.ts";
import { createBridge } from "../../server/bridge.ts";
import { firefox } from "./firefox.mjs";

const [dist, scratch, bin, piTui] = process.argv.slice(2);
if (!dist || !/^\/tmp\/hv-real\.[a-zA-Z0-9]+$/.test(scratch ?? "") || !bin || !piTui) throw new Error("Pass build, disposable fixture path, Herdr binary and Pi TUI dist");
const socket = join(scratch, "config/herdr/sessions/hv-e2e/herdr.sock");
assert.ok((await stat(socket)).isSocket());
const api = new NdjsonClient(socket);
const snapshot = async () => { const result = await api.request("session.snapshot", {}); return result.snapshot ?? result; };
const script = join(scratch, `pi-renderer-${process.pid}.mjs`);
const bridges = [];
let browser, tab, space;
try {
  await writeFile(script, `import { ProcessTerminal, Text, TuiAltScreen } from ${JSON.stringify(pathToFileURL(resolve(piTui, "index.js")).href)};
const ui = new TuiAltScreen(new ProcessTerminal(), false, undefined, { scrollToEndIndicator: () => ' ↓ Jump to latest message · Ctrl+End ' });
ui.addChild(new Text(Array.from({length: 220}, (_, i) => i === 219 ? 'PI_LATEST_FIXTURE' : 'Transcript line ' + (i + 1)).join('\\n')));
ui.start();
`);
  const label = `Pi fullscreen fixture ${process.pid}`;
  // Herdr 0.9.5 starts empty; the suite owns this space and all its tabs.
  space = (await api.request("workspace.create", { label: "fixture", cwd: scratch })).workspace.workspace_id;
  await api.request("tab.create", { workspace_id: space, label, focus: true });
  tab = (await snapshot()).tabs.find((t) => t.label === label).tab_id;
  const pane = (await snapshot()).panes.find((p) => p.tab_id === tab).pane_id;
  await api.request("pane.send_input", { pane_id: pane, text: `node ${script}`, keys: ["Enter"] });
  browser = await firefox();
  for (const native of [false, true]) {
    const labelOfMode = native ? "native" : "mirror";
    const core = buildCore({ backends: ["tui"], tuiSocketPath: socket, tuiTerminalBin: native ? bin : undefined,
      log: process.env.HV_TEST_DEBUG ? (line) => { if (/pane.send_text|attach.input/.test(line)) console.log(line); } : undefined });
    const bridge = createBridge({ core, dist: resolve(dist), vendor: resolve(dist), scope: "act", token: null, loopback: true });
    bridges.push(bridge);
    bridge.server.listen(0, "127.0.0.1");
    await once(bridge.server, "listening");
    // Report a Pi identity the same way the integration does; no user sessions are touched.
    await api.request("pane.report_agent", { pane_id: pane, source: "herdview-e2e", agent: "pi", state: "idle" });
    const snap = await snapshot();
    assert.ok(snap.panes.some((p) => p.pane_id === pane && p.agent === "pi") || snap.agents.some((a) => a.pane_id === pane && a.agent === "pi"));
    const page = await browser.page(`http://127.0.0.1:${bridge.server.address().port}/`, { width: 1440, height: 900 });
    // Firefox probe: the leaf label is the cwd basename; the tab name is secondary text.
    const leaf = `[role="treeitem"][data-id="tui:${pane}"] > .ui-tvc__row`;
    await page.until((sel, space) => !!document.querySelector(`[role="treeitem"][data-id="ws:${space}"] ${sel}`)?.getClientRects().length, "fixture pane in Explorer", 8000, leaf, space);
    await page.click(leaf);
    const text = (needle) => document.querySelector('.xterm-rows')?.textContent.includes(needle);
    await page.until(text, `${labelOfMode}: Pi shows latest transcript`, 8000, "PI_LATEST_FIXTURE");
    if (native) await page.until(() => document.querySelector('.hv-pane-status[data-tone=live]') && !!document.querySelector('[data-testid="herdr-native-terminal"]'), "native stream ready");
    await api.request("pane.send_text", { pane_id: pane, text: "\x1b[1;5H" }); // Ctrl+Home scrolls Pi itself
    const indicator = "Jump to latest message · Ctrl+End";
    await page.until(text, `${labelOfMode}: Pi draws its own jump indicator`, 8000, indicator);
    const point = await page.eval((indicator) => {
      const row = [...document.querySelectorAll('.xterm-rows > div')].find((el) => el.textContent.includes(indicator));
      const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const index = node.textContent.indexOf('latest');
        if (index < 0) continue;
        const range = document.createRange();
        range.setStart(node, index); range.setEnd(node, index + 1);
        const r = range.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      }
    }, indicator);
    assert.ok(point, "Pi indicator has a rendered click target");
    await page.hover(point);
    if (process.env.HV_TEST_DEBUG) console.log(labelOfMode, point, await page.eval(({x,y}) => {
      const node = document.elementFromPoint(x,y);
      return [node?.className, getComputedStyle(node).cursor];
    }, point));
    await page.clickAt(point);
    await page.until(text, `${labelOfMode}: clicking returns Pi to the latest message`, 6000, "PI_LATEST_FIXTURE");
    assert.equal(await page.eval(text, indicator), false);
    assert.equal(await page.eval(() => !!document.querySelector('button[aria-label="Jump to bottom"]')), false);
    assert.deepEqual(page.err(), []);
    await page.close();
    bridge.close();
  }
  console.log(`Firefox ${browser.ver}: Pi fullscreen's click reaches the latest message in snapshot and native modes; no Herdview jump button`);
} finally {
  await browser?.close();
  for (const bridge of bridges) bridge.close();
  if (space) await api.request("workspace.close", { workspace_id: space });
  await unlink(script).catch(() => {});
}
