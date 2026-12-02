// A disposable Herdr fixture only, never the default session. Tests browser input against the PTY.
import assert from "node:assert/strict";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";
import { stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { buildCore, NdjsonClient } from "../../adapter/index.ts";
import { createBridge } from "../../server/bridge.ts";
import { firefox } from "./firefox.mjs";

const [dist, scratch, bin] = process.argv.slice(2);
if (!dist || !/^\/tmp\/hv-real\.[a-zA-Z0-9]+$/.test(scratch ?? "") || !bin) throw new Error("Pass build, disposable fixture directory and Herdr binary");
const socket = join(scratch, "config/herdr/sessions/hv-e2e/herdr.sock");
assert.ok((await stat(socket)).isSocket());
const api = new NdjsonClient(socket);
const snapshot = async () => { const result = await api.request("session.snapshot", {}); return result.snapshot ?? result; };
const core = buildCore({ backends: ["tui"], tuiSocketPath: socket, tuiTerminalBin: bin });
const bridge = createBridge({ core, dist: resolve(dist), vendor: resolve(dist), scope: "act", token: null, loopback: true });
let browser, tab;
try {
  bridge.server.listen(0, "127.0.0.1");
  await once(bridge.server, "listening");
  const label = `Native resize fixture ${Date.now()}`;
  await api.request("tab.create", { workspace_id: (await snapshot()).workspaces[0].workspace_id, label, focus: true });
  tab = (await snapshot()).tabs.find((t) => t.label === label).tab_id;
  const left = (await snapshot()).panes.find((p) => p.tab_id === tab).pane_id;
  await api.request("pane.split", { target_pane_id: left, direction: "right", focus: false });
  const right = (await snapshot()).panes.find((p) => p.tab_id === tab && p.pane_id !== left).pane_id;
  browser = await firefox();
  const page = await browser.page(`http://127.0.0.1:${bridge.server.address().port}/`, { width: 1440, height: 900 });
  const leaf = (label) => [...document.querySelectorAll('.ui-tvc__row .ui-tvc__label')].some((el) => el.textContent.includes(label));
  await page.until(leaf, "new tab in explorer", 8000, label);
  await page.eval((label) => [...document.querySelectorAll('.ui-tvc__row .ui-tvc__label')].find((el) => el.textContent.includes(label)).closest('.ui-tvc__row').click(), label);
  const pane = (id) => `[data-testid="s5-tab-pane"][data-pane="${id}"]`;
  await page.until(() => document.querySelectorAll('[data-testid="herdr-native-terminal"] .xterm-rows').length === 2 && /Live/.test(document.querySelector('[data-testid="s5-tab-toolbar"]').textContent), "native pane controls open", 8000);
  // The grid must sit inside the pane's own padding on every side. The fit addon subtracts only the
  // `.xterm` element's padding, so with the padding on the mount box the right and bottom padding
  // were consumed (0.8 px and 0.2 px left) and the last column and row looked cut off.
  const padding = (box) => page.eval((box) => {
    const outer = document.querySelector(box).getBoundingClientRect();
    const screen = document.querySelector(`${box} .xterm-screen`).getBoundingClientRect();
    return [screen.left - outer.left, screen.top - outer.top, outer.right - screen.right, outer.bottom - screen.bottom];
  }, box);
  for (const id of [left, right]) {
    assert.ok((await padding(pane(id))).every((px, side) => px >= [5, 3, 5, 3][side]), `padding around ${id}: ${await padding(pane(id))}`);
  }
  const command = (id, text) => api.request("pane.send_input", { pane_id: id, text, keys: ["Enter"] });
  const size = async (id, stamp) => {
    await command(id, `printf '${stamp} '; stty size`);
    return page.until((sel, stamp) => {
      const rows = [...document.querySelectorAll(`${sel} .xterm-rows > div`)];
      return rows.map((row) => new RegExp(`^${stamp} (\\d+) (\\d+)$`).exec(row.textContent.trim())).find(Boolean)?.slice(1).map(Number);
    }, "PTY reports its real rows and columns", 6500, pane(id), stamp);
  };
  const resized = async (id, stamp, matches) => {
    let grid;
    for (let n = 0; n < 6; n++) {
      grid = await size(id, `${stamp}_${n}`);
      if (matches(grid)) return grid;
      await sleep(100);
    }
    assert.fail(`${stamp}: last PTY size ${grid} did not match`);
  };
  // Native control applies the initial PTY resize asynchronously. Compare the real PTY to the
  // current local xterm grid before taking the baseline, without weakening the later drag gates.
  const settled = async (id, stamp) => {
    let actual, drawn;
    for (let n = 0; n < 30; n++) {
      actual = await size(id, `${stamp}_${n}`);
      drawn = await page.eval((sel) => {
        const el = document.querySelector(`${sel} [data-testid="herdr-native-terminal"]`);
        return [Number(el?.dataset.gridRows), Number(el?.dataset.gridCols)];
      }, pane(id));
      if (actual[0] === drawn[0] && actual[1] === drawn[1]) return actual;
      await sleep(150);
    }
    assert.fail(`${stamp}: PTY ${actual} != drawn grid ${drawn}`);
  };
  const before = [await settled(left, "SIZE_BEFORE_L"), await settled(right, "SIZE_BEFORE_R")];
  const start = await page.eval(() => {
    const box = document.querySelector('[data-testid="s5-divider-root"]').getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  });
  await page.drag(start, { x: start.x + 130, y: start.y }, { held: async () => {
    assert.ok(Math.abs(await page.eval((sel) => document.querySelector(sel).getBoundingClientRect().right, pane(left)) - start.x - 130) < 2);
  } });
  await page.until(() => !document.querySelector('.hv-s5-divider-hint'), "ratio committed");
  const after = [
    await resized(left, "SIZE_AFTER_L", ([, cols]) => cols >= before[0][1] + 10),
    await resized(right, "SIZE_AFTER_R", ([, cols]) => cols <= before[1][1] - 10),
  ];
  await page.viewport({ width: 1200, height: 850 });
  await page.until((cols) => Number(document.querySelector('[data-testid="s5-tab-toolbar"] code')?.textContent.split('×')[0]) < cols, "browser refits the grid after viewport resize", 6000, after[0][1]);
  const smaller = await resized(left, "SIZE_NARROWER", ([rows, cols]) => rows < after[0][0] && cols < after[0][1]);
  console.log(`Native resize: stty columns left ${before[0][1]}→${after[0][1]}→${smaller[1]}, right ${before[1][1]}→${after[1][1]}`);

  await command(left, "for i in $(seq 1 160); do printf 'NATIVE_%03d\\n' \"$i\"; done");
  const screen = (sel, marker) => document.querySelector(`${sel} .xterm-rows`)?.textContent.includes(marker);
  await page.until(screen, "live output", 8000, pane(left), "NATIVE_160");
  const point = await page.eval((sel) => { const r = document.querySelector(`${sel} .xterm-screen`).getBoundingClientRect(); return { x: r.left + 32, y: r.top + r.height / 2 }; }, pane(left));
  for (let i = 0; i < 3; i++) await page.wheel(point, -320);
  await page.until((sel) => /NATIVE_0\d\d/.test(document.querySelector(`${sel} .xterm-rows`).textContent) && !document.querySelector(`${sel} .xterm-rows`).textContent.includes('NATIVE_160'), "native wheel shows older lines", 8000, pane(left));
  const scroll = (await snapshot()).panes.find((p) => p.pane_id === left).scroll;
  assert.ok(scroll?.offset_from_bottom > 0, JSON.stringify(scroll));
  assert.equal((await snapshot()).panes.find((p) => p.pane_id === right).scroll?.offset_from_bottom ?? 0, 0);
  for (let i = 0; i < 4; i++) await page.wheel(point, 320);
  await page.until(screen, "wheel down returns to live", 8000, pane(left), "NATIVE_160");
  const offset = async () => (await snapshot()).panes.find((p) => p.pane_id === left).scroll.offset_from_bottom;
  assert.equal(await offset(), 0);
  // Keep a plain foreground program on the PTY for Page Up/Down: interactive shells can enable
  // application-cursor mode at their prompt, where Herdr intentionally forwards the keys instead.
  await command(left, "printf '\\033[?1lNATIVE_PAGING\\n'; sleep 20");
  await page.until(screen, "plain foreground program for paging", 6000, pane(left), "NATIVE_PAGING");
  await page.eval((sel) => {
    const input = document.querySelector(`${sel} textarea.xterm-helper-textarea`);
    input.focus();
    if (input !== document.activeElement || input.readOnly) throw new Error('Native terminal has no writable keyboard focus');
  }, pane(left));
  await page.key("\uE00E"); // W3C Page Up
  await page.until((sel) => !document.querySelector(`${sel} .xterm-rows`).textContent.includes('NATIVE_160'), "Page Up shows earlier output", 6000, pane(left));
  assert.ok(await offset() > 0);
  await page.key("\uE00F"); // W3C Page Down
  await page.until(screen, "Page Down returns to live", 6000, pane(left), "NATIVE_160");
  assert.equal(await offset(), 0);
  assert.equal(await page.eval(() => document.querySelectorAll('[aria-label="Pane view"]').length), 0, "no History mode toggle needed");
  await page.viewport({ width: 390, height: 740 });
  const mobile = '[data-testid="herdr-native-terminal"]';
  await page.until(() => document.querySelectorAll('[data-testid="herdr-native-terminal"] .xterm-rows').length === 1 && !document.querySelector('[data-testid="s5-tab-layout"]'), "phone keeps one native pane", 8000);
  assert.ok((await padding('.hv-term-body')).every((px, side) => px >= [5, 3, 5, 3][side]), `padding on the phone: ${await padding('.hv-term-body')}`);
  await page.until(screen, "the native controller reopened on the phone-sized pane", 8000, mobile, "NATIVE_160");
  const touch = await page.eval((sel) => { const r = document.querySelector(`${sel} .xterm-screen`).getBoundingClientRect(); return { x: r.left + 32, y: r.top + 80 }; }, mobile);
  await page.drag(touch, { x: touch.x, y: touch.y + 200 }, { steps: 35, type: "touch" });
  await page.until((sel) => !document.querySelector(`${sel} .xterm-rows`).textContent.includes('NATIVE_160'), "slow touch drag shows earlier output", 6000, mobile);
  assert.ok(await offset() > 0);
  assert.deepEqual(page.err(), []);
  console.log(`Native scroll: offset ${scroll.offset_from_bottom}→0 on wheel down; sibling unchanged; Page Up/Down and touch on one pane at 390 px (Firefox ${browser.ver})`);
} finally {
  await browser?.close();
  bridge.close();
  if (tab) await api.request("tab.close", { tab_id: tab });
}
