import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { join } from "node:path";
import test from "node:test";
import { promisify } from "node:util";
import { WebSocket } from "ws";
import { Chrome } from "../scripts/frontend/f3-browser.mjs";
import { fixtureFrontend, fixtureHerdr, scope, until } from "../scripts/frontend/fixture-runtime.mjs";

const exec = promisify(execFile);
const bin = process.env.TEST_HERDR_BIN;
const ovis = process.env.HERDGATE_FRONTEND_TEST_OVIS_DIR;

// Real TUI, real Ovis and real Chrome, all on a disposable Herdr session.
// Neither the user's shell nor the currently running Herdr session is used.
test("Herdgate Web drive mirrors the native grid without owning it, and can still type", {
  skip: !bin || !ovis || process.env.TEST_HERDR_BROWSER !== "1", timeout: 90_000,
}, async () => {
  const run = scope(80_000);
  try {
    assert.ok(bin && ovis);
    const name = "webgeometry";
    const fixture = await fixtureHerdr(run, { name, bin });
    const { root_pane: pane } = fixture.write(["workspace", "create", "--cwd", fixture.root, "--label", "Native geometry", "--focus"]);
    const tmux = (...args: string[]) => exec("tmux", ["-f", "/dev/null", "-S", join(run.root, "tmux.sock"), ...args],
      { env: fixture.env, cwd: fixture.root, timeout: 4000 });
    run.defer(async () => { await tmux("kill-server").catch(() => {}); });
    await tmux("new-session", "-d", "-s", "fixture", "-x", "120", "-y", "42", bin, "--session", name);
    const marker = "NATIVE_GRID_READBACK:";
    fixture.write(["pane", "run", pane.pane_id, "/bin/sh", "-c",
      "stty icanon -echo -echonl && echo NATIVE_GRID_READY && while IFS= read -r line; do printf 'NATIVE_GRID_READBACK:%s:%s\\n' \"$line\" \"$(stty size)\"; done"]);
    await until(run, async () => (await tmux("capture-pane", "-p")).stdout.includes("NATIVE_GRID_READY"));
    const grid = () => {
      const layouts: { tab_id: string; panes: { pane_id: string; rect: { width: number; height: number } }[] }[] = Object.values(fixture.snapshot().layouts);
      const rect = layouts.find(layout => layout.tab_id === pane.tab_id)?.panes.find(({ pane_id }) => pane_id === pane.pane_id)?.rect;
      if (!rect) throw new Error("fixture pane has no layout");
      return { cols: rect.width, rows: rect.height };
    };
    const native = grid();
    const service = await fixtureFrontend(run, fixture, "drive", { ovis, bun: process.env.HERDGATE_FRONTEND_TEST_BUN });
    const chrome = new Chrome(run, join(run.root, "chrome"));
    const tab = await chrome.target();
    await chrome.send("Page.navigate", { url: service.origin }, tab);
    const selector = `.pane-frame[data-layout-pane=${JSON.stringify(pane.pane_id)}]`;
    const painted = (match: string) => chrome.eval(tab, (frame, match) =>
      Array.from(document.querySelectorAll(`${frame} .ghostty-row`)).some(row => row.textContent?.includes(match)), selector, match);
    await until(run, () => painted("NATIVE_GRID_READY"), 20_000);

    // Reproduce the original failure with the web pane still open: resize the real TUI,
    // then verify the exact same new geometry appears on the web wire.
    const page = await fetch(service.origin, { headers: { accept: "text/html" }, signal: run.signal });
    assert.ok(page.ok);
    const cookie = page.headers.getSetCookie().map(line => line.split(";", 1)[0]).join("; ");
    await page.body?.cancel();
    const ws = new WebSocket(service.origin.replace("http:", "ws:") + "/ws", { headers: { origin: service.origin, cookie }, handshakeTimeout: 4000 });
    run.defer(() => ws.terminate());
    const geometries: { cols: number; rows: number; fixed?: boolean }[] = [];
    let drive = false, inputReady = false;
    const inputResults = new Map<number, boolean>();
    ws.on("error", () => {});
    ws.on("message", raw => {
      const frame = JSON.parse(String(raw));
      if (frame.type === "role-ack") drive = frame.mode === "interact";
      if (frame.pane_id !== pane.pane_id) return;
      if (frame.type === "pane-geometry") geometries.push({ cols: frame.cols, rows: frame.rows, fixed: frame.fixed });
      if (frame.type === "input-ready") inputReady = true;
      if (frame.type === "input-result") inputResults.set(frame.id, frame.ok);
    });
    const send = (frame: object) => ws.send(JSON.stringify(frame));
    await until(run, () => ws.readyState === WebSocket.OPEN);
    send({ type: "role", mode: "interact" });
    await until(run, () => drive);
    send({ type: "attach", pane_id: pane.pane_id, cols: 76, rows: 26 });
    await until(run, () => inputReady);
    assert.deepEqual(geometries.at(-1), { ...native, fixed: true }, "web must use the native grid and never claim it");
    const typeAndMeasure = async (id: number, text: "native-before" | "geometry-ok") => {
      send({ type: "input", pane_id: pane.pane_id, id, text });
      await until(run, () => inputResults.has(id));
      assert.equal(inputResults.get(id), true);
      send({ type: "keys", pane_id: pane.pane_id, keys: ["Enter"] });
      const result = await until(run, async () => (await fixture.visible(pane.pane_id))
        .match(new RegExp(`${marker}${text}:(\\d+) (\\d+)`)));
      await until(run, () => painted(marker + text));
      return { cols: Number(result[2]), rows: Number(result[1]) };
    };
    const before = await typeAndMeasure(1, "native-before");

    await tmux("resize-window", "-x", "98", "-y", "34");
    const resized = await until(run, () => {
      const next = grid();
      return next.cols === native.cols - 22 && next.rows === native.rows - 8 && next;
    });
    await until(run, () => geometries.some(rect => rect.fixed && rect.cols === resized.cols && rect.rows === resized.rows));

    // An explicit web resize frame fits only the browser. The following input receipt
    // is a wire fence: the resize was processed before checking the native grid again.
    send({ type: "resize", pane_id: pane.pane_id, cols: 60, rows: 20 });
    const readback = await typeAndMeasure(2, "geometry-ok");
    // The layout rect may include a border cell. Compare the actual PTY size delta.
    assert.deepEqual({ cols: readback.cols - before.cols, rows: readback.rows - before.rows },
      { cols: resized.cols - native.cols, rows: resized.rows - native.rows }, "PTY did not follow the native resize");
    assert.deepEqual(grid(), resized, "browser resize or typing changed Herdr's native grid");

    const health = await (await fetch(service.origin + "/api/health", { signal: run.signal })).json();
    assert.equal(health.herdr.terminal_attach, false);
    assert.equal(health.herdr.terminal_mirror, true);
  } finally {
    assert.equal(await run.close(), true, "fixture processes and state must be cleaned up");
  }
});
