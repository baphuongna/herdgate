// A disposable Herdr fixture only, never the default session. Tests browser input against the PTY, with a real
// Herdr TUI (a private tmux server) attached to the same session: the pane the user really focuses in the browser
// takes the PTY size; an observed pane leaves it to the TUI, and blur hands it back.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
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
const core = buildCore({ backends: ["tui"], tuiSocketPath: socket, tuiTerminalBin: bin, ...(process.env.HV_SUITE_LOG ? { log: (line) => console.log("[adapter]", line) } : {}) });
const bridge = createBridge({ core, dist: resolve(dist), vendor: resolve(dist), scope: "act", token: null, loopback: true });
const tmuxSocket = join(scratch, `native-ui-${process.pid}.sock`);
const tmux = (...args) => execFileSync("tmux", ["-S", tmuxSocket, "-f", "/dev/null", ...args], { timeout: 4000, stdio: ["ignore", "pipe", "pipe"] });
let browser, tab, tuiStarted = false;
try {
  bridge.server.listen(0, "127.0.0.1");
  await once(bridge.server, "listening");
  const label = `Native resize fixture ${Date.now()}`;
  await api.request("tab.create", { workspace_id: (await snapshot()).workspaces[0].workspace_id, label, focus: true });
  tab = (await snapshot()).tabs.find((t) => t.label === label).tab_id;
  const left = (await snapshot()).panes.find((p) => p.tab_id === tab).pane_id;
  await api.request("pane.split", { target_pane_id: left, direction: "right", focus: false });
  const right = (await snapshot()).panes.find((p) => p.tab_id === tab && p.pane_id !== left).pane_id;
  // A real Herdr TUI client, 126x42, pointed at the disposable session only: it owns the panes' sizes until the browser's user focuses one.
  tmux("new-session", "-d", "-x", "126", "-y", "42", "-e", `HERDR_SOCKET_PATH=${socket}`, "-e", `XDG_CONFIG_HOME=${join(scratch, "config")}`, "-e", "HERDR_ENV=", bin);
  tuiStarted = true;
  await sleep(2500);
  browser = await firefox();
  const page = await browser.page(`http://127.0.0.1:${bridge.server.address().port}/`, { width: 1440, height: 900 });
  const leaf = (label) => [...document.querySelectorAll('.ui-tvc__row .ui-tvc__label')].some((el) => el.textContent.includes(label));
  await page.until(leaf, "new tab in explorer", 8000, label);
  await page.eval((label) => [...document.querySelectorAll('.ui-tvc__row .ui-tvc__label')].find((el) => el.textContent.includes(label)).closest('.ui-tvc__row').click(), label);
  const pane = (id) => `[data-testid="s5-tab-pane"][data-pane="${id}"]`;
  await page.until(() => document.querySelectorAll('[data-testid="herdr-native-terminal"] .xterm-rows').length === 2 && /Live/.test(document.querySelector('[data-testid="s5-tab-toolbar"]').textContent), "native pane controls open", 8000);
  const native = (id) => `${pane(id)} [data-testid="herdr-native-terminal"]`;
  const leaseIn = (sel) => document.querySelector(sel)?.dataset.nativeLease ?? "none";
  const leaseOf = (id) => page.eval(leaseIn, native(id));
  const untilLeases = (want, label) => page.until((a, b, l, r) => [document.querySelector(`${a} [data-testid="herdr-native-terminal"]`)?.dataset.nativeLease ?? "none",
    document.querySelector(`${b} [data-testid="herdr-native-terminal"]`)?.dataset.nativeLease ?? "none"].join() === [l, r].join(), label, 8000, pane(left), pane(right), ...want);
  const center = (sel) => page.eval((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, sel);
  const gridOf = () => page.eval(() => document.querySelector('[data-testid="s5-tab-toolbar"] code')?.textContent.split("×").map(Number));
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
  // The PTY's size straight from the kernel: works while the page is hidden and the renderer is paused.
  const ptySize = (id) => {
    const env = { ...process.env, HERDR_SOCKET_PATH: socket };
    const info = JSON.parse(execFileSync(bin, ["pane", "process-info", "--pane", id], { env, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
    const tty = execFileSync("ps", ["-o", "tty=", "-p", String(info.result.process_info.shell_pid)], { encoding: "utf8" }).trim();
    return execFileSync("stty", ["-F", `/dev/${tty}`, "size"], { encoding: "utf8" }).trim().split(/\s+/).map(Number);
  };
  const ptyBecomes = async (id, matches, label) => {
    let grid;
    for (let n = 0; n < 40; n++) {
      grid = ptySize(id);
      if (matches(grid)) return grid;
      await sleep(150);
    }
    assert.fail(`${label}: last PTY size ${grid} did not match`);
  };
  const size = async (id, stamp, sel = pane(id)) => {
    await command(id, `printf '${stamp} '; stty size`);
    return page.until((sel, stamp) => {
      const rows = [...document.querySelectorAll(`${sel} .xterm-rows > div`)];
      return rows.map((row) => new RegExp(`^${stamp} (\\d+) (\\d+)$`).exec(row.textContent.trim())).find(Boolean)?.slice(1).map(Number);
    }, "PTY reports its real rows and columns", 6500, sel, stamp);
  };
  const resized = async (id, stamp, matches, sel) => {
    let grid;
    for (let n = 0; n < 6; n++) {
      grid = await size(id, `${stamp}_${n}`, sel);
      if (matches(grid)) return grid;
      await sleep(100);
    }
    assert.fail(`${stamp}: last PTY size ${grid} did not match`);
  };
  // Opening the tab observes both panes: live frames, and the TUI keeps every pane at its own size.
  await untilLeases(["observe", "observe"], "both panes open observed");
  const tuiSize = [await size(left, "SIZE_TUI_L"), await size(right, "SIZE_TUI_R")];
  const toolbarSays = async () => (await page.eval(() => document.querySelector('[data-testid="s5-tab-toolbar"]')?.textContent ?? ""));
  assert.match(await toolbarSays(), /size from Herdr/);
  // A real click into the left pane leases it alone; the PTY takes the browser's grid.
  await page.clickAt(await center(`${native(left)} .xterm-screen`));
  await untilLeases(["control", "observe"], "the click leases the left pane");
  const before = [await size(left, "SIZE_BEFORE_L"), await size(right, "SIZE_BEFORE_R")];
  assert.deepEqual(before[1], tuiSize[1], "the right pane is still the TUI's");
  assert.notDeepEqual(before[0], tuiSize[0], "the left pane took the browser's grid");
  assert.deepEqual([before[0][1], before[0][0]], await gridOf(), "stty size equals the grid the toolbar shows");
  // Focus moves to the right pane: the left lease is released, the right pane takes the grid.
  await page.clickAt(await center(`${native(right)} .xterm-screen`));
  await untilLeases(["observe", "control"], "focus moves: left released, right leased");
  const released = await resized(left, "SIZE_RELEASED_L", (grid) => grid[0] === tuiSize[0][0] && grid[1] === tuiSize[0][1]);
  const rightLeased = await size(right, "SIZE_RIGHT_LEASED");
  assert.deepEqual([rightLeased[1], rightLeased[0]], await gridOf(), "the right pane now shows the grid the toolbar reports");
  console.log(`Lease: TUI sizes ${tuiSize.map((g) => g.join("×")).join(" / ")}; click → ${before[0].join("×")}; blur → ${released.join("×")}`);
  const start = await page.eval(() => {
    const box = document.querySelector('[data-testid="s5-divider-root"]').getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  });
  await page.drag(start, { x: start.x + 130, y: start.y }, { held: async () => {
    assert.ok(Math.abs(await page.eval((sel) => document.querySelector(sel).getBoundingClientRect().right, pane(left)) - start.x - 130) < 2);
  } });
  await page.until(() => !document.querySelector('.hv-s5-divider-hint'), "ratio committed");
  // Only the focused (leased) pane's PTY follows the drag; the observed one keeps the TUI's size.
  const after = [
    await size(left, "SIZE_AFTER_L"),
    await resized(right, "SIZE_AFTER_R", ([, cols]) => cols <= rightLeased[1] - 10),
  ];
  // The observed pane's size is Herdr's decision: the drag also moves Herdr's own split (`layout.set_split_ratio`),
  // so the left pane follows the TUI's new layout — never the browser's grid (≈80 columns here).
  assert.equal(after[0][0], tuiSize[0][0], "an observed pane keeps the TUI's rows");
  assert.ok(after[0][1] > tuiSize[0][1] && after[0][1] < 70, `an observed pane takes the TUI's new layout, not the browser's grid: ${after[0].join("×")}`);

  await page.viewport({ width: 1200, height: 850 });
  await page.until((cols) => Number(document.querySelector('[data-testid="s5-tab-toolbar"] code')?.textContent.split('×')[0]) < cols, "browser refits the grid after viewport resize", 6000, after[1][1]);
  const smaller = await resized(right, "SIZE_NARROWER", ([rows, cols]) => rows < after[1][0] && cols < after[1][1]);
  console.log(`Native resize: stty columns right ${rightLeased[1]}→${after[1][1]}→${smaller[1]}, observed left kept ${after[0][1]}`);

  await command(left, "for i in $(seq 1 160); do printf 'NATIVE_%03d\\n' \"$i\"; done");
  const screen = (sel, marker) => document.querySelector(`${sel} .xterm-rows`)?.textContent.includes(marker);
  // An observed pane shows the PTY from its top-left corner in the browser's grid; a grid shorter than the
  // PTY (37 rows here against 39) cuts the last lines. The user's click leases the pane: the PTY takes the
  // browser's grid and the whole screen is visible again.
  await page.until(screen, "an observed pane shows the burst", 8000, pane(left), "NATIVE_130");
  assert.equal(await page.eval(screen, pane(left), "NATIVE_160"), false, "the last lines are cut while the pane is observed at a shorter grid");
  const point = await page.eval((sel) => { const r = document.querySelector(`${sel} .xterm-screen`).getBoundingClientRect(); return { x: r.left + 32, y: r.top + r.height / 2 }; }, pane(left));
  await page.clickAt(point);
  await untilLeases(["control", "observe"], "the click leases the left pane and releases the right one");
  await page.until(screen, "live output", 8000, pane(left), "NATIVE_160");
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
  await page.until((sel) => document.querySelector(sel)?.dataset.nativeLease === "observe", "the phone pane opens observed", 8000, mobile);
  assert.ok((await padding('.hv-term-body')).every((px, side) => px >= [5, 3, 5, 3][side]), `padding on the phone: ${await padding('.hv-term-body')}`);
  // Observed at the phone's short grid, the TUI-sized screen shows from its top-left corner: the latest lines are cut.
  await page.until(screen, "the observed phone pane shows the TUI-sized screen", 8000, mobile, "NATIVE_1");
  assert.equal(await page.eval(screen, mobile, "NATIVE_160"), false, "the bottom of the TUI-sized screen is cut until the user focuses the pane");
  // A tap is a real focus: the pane leases, the PTY takes the phone's grid, and the latest lines are back.
  await page.clickAt(await page.eval((sel) => { const r = document.querySelector(`${sel} .xterm-screen`).getBoundingClientRect(); return { x: r.left + 32, y: r.top + 80 }; }, mobile));
  await page.until((sel) => document.querySelector(sel)?.dataset.nativeLease === "control", "the tap leases the phone pane", 8000, mobile);
  await page.until(screen, "the latest lines after the tap", 8000, mobile, "NATIVE_160");
  const touch = await page.eval((sel) => { const r = document.querySelector(`${sel} .xterm-screen`).getBoundingClientRect(); return { x: r.left + 32, y: r.top + 80 }; }, mobile);
  await page.drag(touch, { x: touch.x, y: touch.y + 200 }, { steps: 35, type: "touch" });
  await page.until((sel) => !document.querySelector(`${sel} .xterm-rows`).textContent.includes('NATIVE_160'), "slow touch drag shows earlier output", 6000, mobile);
  assert.ok(await offset() > 0);
  for (let i = 0; i < 6; i++) await page.wheel(touch, 320);
  await page.until(screen, "back to the live end before leaving", 8000, mobile, "NATIVE_160");
  assert.equal(await offset(), 0);
  // Leaving the tab (another tab comes to the front) is a blur: the pane is observed again and the TUI sizes it.
  const other = await page.away();
  await sleep(300);
  await page.until((sel) => document.querySelector(sel)?.dataset.nativeLease === "observe", "a hidden page releases the lease", 8000, mobile);
  // The TUI's layout for this pane since the drag: `after[0]`.
  const backToTui = await ptyBecomes(left, (grid) => grid[0] === after[0][0] && grid[1] === after[0][1], "hidden page releases the PTY to the TUI");
  await page.back(other);
  await page.until(screen, "live again after the tab returns, observed from the top-left of the TUI-sized screen", 8000, mobile, "NATIVE_1");
  await page.until((sel) => document.querySelector(sel)?.dataset.nativeLease === "observe", "returning to the tab is not a focus", 8000, mobile);
  await page.clickAt(await center(`${mobile} .xterm-screen`));
  await page.until((sel) => document.querySelector(sel)?.dataset.nativeLease === "control", "a click after returning leases again", 8000, mobile);
  await page.until(screen, "the latest lines again once leased", 8000, mobile, "NATIVE_160");
  await ptyBecomes(left, (grid) => grid[0] !== backToTui[0] || grid[1] !== backToTui[1], "a click after returning leases the PTY again");
  assert.deepEqual(page.err(), []);
  console.log(`Native scroll: offset ${scroll.offset_from_bottom}→0 on wheel down; sibling unchanged; Page Up/Down and touch on one pane at 390 px; hidden → ${backToTui.join("×")} (Firefox ${browser.ver})`);
} finally {
  await browser?.close();
  bridge.close();
  if (tuiStarted) { try { tmux("kill-server"); } catch { /* already gone */ } }
  if (tab) await api.request("tab.close", { tab_id: tab });
}
