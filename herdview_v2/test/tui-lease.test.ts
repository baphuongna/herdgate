/*
 * The Herdr TUI pane lease. A pane opens *observed* — live frames at the device's grid, no PTY size, no
 * Herdr resize lock — and only the device's real focus leases `control`, in parallel and swapped on the
 * controller's first frame; blur releases it the same way. The `herdr` binary here is
 * `test/fixtures/fake-herdr.mjs`, which tags every frame with its mode and logs starts and releases.
 *
 * Spec 2026-12-18-herdview-v2-observed-pane 01: Herdr's observer takes its size at the handshake and reads nothing
 * after (Herdr's client/mod.rs `run_terminal_session_observe`), so a grid asked for an observed pane — the pane's
 * own rows after a release, the box's columns after a resize — is another observer, swapped like a lease.
 */

import assert from "node:assert/strict";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { TuiBackend } from "../adapter/tui-backend.ts";
import type { AttachStream } from "../adapter/types.ts";
import { until } from "./helpers.ts";

type Ledger = Array<{ event: string; mode: string; type?: string }>;

class Harness {
  readonly dir = mkdtempSync(join(tmpdir(), "hv-lease-"));
  readonly log = join(this.dir, "herdr.log");
  readonly bin = join(this.dir, "herdr");
  readonly frames: string[] = [];
  /** the grid each frame was pushed with, as the pump tags its chunks */
  readonly grids: Array<[number, number] | undefined> = [];
  readonly ended: string[] = [];
  readonly leases: Array<[string, string | undefined]> = [];
  readonly backend: TuiBackend;
  #server: Server | undefined;

  constructor(env: Record<string, string> = {}) {
    const fixture = new URL("./fixtures/fake-herdr.mjs", import.meta.url).pathname;
    writeFileSync(this.bin, `#!/bin/sh\nFAKE_HERDR_LOG=${this.log} ${Object.entries(env).map(([k, v]) => `${k}=${v}`).join(" ")} exec "${process.execPath}" ${JSON.stringify(fixture)} "$@"\n`);
    chmodSync(this.bin, 0o755);
    this.#server = createServer();
    this.#server.listen(join(this.dir, "herdr-client.sock")); // what `#hasNativeTerminal` looks for next to the API socket
    this.backend = new TuiBackend({ socketPath: join(this.dir, "herdr.sock"), terminalBin: this.bin });
  }

  stream(): AttachStream {
    const h = this;
    return {
      // What the core's pump does once the device acked a frame (adapter/core.ts: the pump's accounting drives the credit).
      push: (bytes, grid) => {
        h.frames.push(new TextDecoder().decode(bytes));
        h.grids.push(grid ? [grid.cols, grid.rows] : undefined);
        h.backend.creditAttach("d1", target, bytes.byteLength);
      },
      acknowledge: () => {},
      end: (reason) => { h.ended.push(reason); },
      lease: (state, reason) => { h.leases.push([state, reason]); },
    };
  }

  transcript(): string {
    return this.frames.join("");
  }

  ledger(): Ledger {
    try { return readFileSync(this.log, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line)); } catch { return []; }
  }

  async close(): Promise<void> {
    this.backend.close();
    await new Promise<void>((done) => this.#server?.close(() => done()));
    // A fake still writing its log for a moment after its release can recreate the file under the removal: a few tries.
    for (let n = 0; ; n++) {
      try { rmSync(this.dir, { recursive: true, force: true }); return; } catch (error) { if (n >= 20) throw error; }
      await new Promise<void>((done) => setTimeout(done, 50));
    }
  }
}

const target = "tui:w1:p1";
const openObserved = (h: Harness, stream: AttachStream) => h.backend.openAttach("d1", { terminal: target, cols: 100, rows: 30, observe: true }, stream);

test("a Herdr TUI pane opens observed: live frames at the device's grid, no controller, no writes", async (t) => {
  const h = new Harness();
  t.after(() => h.close());
  await openObserved(h, h.stream());
  await until(() => h.transcript().includes("[observe 100x30]"));
  h.backend.inputAttach("d1", target, new TextEncoder().encode("ls\n"));
  h.backend.scrollAttach("d1", target, { direction: "up", lines: 3, source: "wheel" });
  h.backend.resizeAttach("d1", target, 120, 40);
  // Herdr's observer reads no command: another grid is another observer, swapped over on its first full frame.
  await until(() => h.transcript().includes("[observe 120x40]"));
  await until(() => h.ledger().some((e) => e.event === "release" && e.mode === "observe"));
  await new Promise((done) => setTimeout(done, 150));
  assert.equal(h.transcript().includes("input"), false, "an observe never writes");
  assert.equal(h.transcript().includes("scroll"), false, "Herdr 0.9.5 scrolls controllers only");
  assert.equal(h.transcript().includes("resize"), false, "and no resize either: the observer before was not told, it was replaced");
  assert.deepEqual(h.ledger().map((e) => (e.event === "command" ? `command:${e.type}` : `${e.event}:${e.mode}`)), ["start:observe", "start:observe", "release:observe"]);
  assert.deepEqual(h.leases, [], "no lease report for a resize: the pane was observed throughout");
});

test("a grid asked while an observer is opening opens one more at it: the pane lands at the grid asked last", async (t) => {
  const h = new Harness();
  t.after(() => h.close());
  await openObserved(h, h.stream());
  await until(() => h.transcript().includes("[observe 100x30]"));
  h.backend.resizeAttach("d1", target, 120, 40);
  h.backend.resizeAttach("d1", target, 121, 75);
  await until(() => h.transcript().includes("[observe 121x75]"));
  await new Promise((done) => setTimeout(done, 200));
  assert.equal(h.transcript().includes("[observe 120x40]"), false, "the grid in between never showed");
  assert.equal(h.frames.at(-1)?.includes("[observe 121x75]"), true, "the last full frame is the grid asked last");
  assert.deepEqual(h.leases, []);
  assert.deepEqual(h.ended, []);
});

test("a refused observer leaves the one before rendering: no end, no gap, the grid simply does not change", async (t) => {
  const h = new Harness({ FAKE_HERDR_FAIL_OBSERVE: "1" });
  t.after(() => h.close());
  await openObserved(h, h.stream());
  await until(() => h.transcript().includes("[observe 100x30]"));
  h.backend.resizeAttach("d1", target, 120, 40);
  await new Promise((done) => setTimeout(done, 400));
  assert.equal(h.frames.filter((f) => f.includes("[observe 100x30]")).length, 1, "the first observer's frame is the only one");
  assert.equal(h.transcript().includes("120x40"), false);
  assert.deepEqual(h.leases, []);
  assert.deepEqual(h.ended, [], "the stream did not end");
  // and the pane can still be leased afterwards
  h.backend.focusAttach("d1", target, true);
  await until(() => h.transcript().includes("[control 120x40]")); // the controller opens at the grid asked last
});

test("real focus leases control in parallel: the controller's first frame swaps over, the observer is released, writes flow", async (t) => {
  const h = new Harness();
  t.after(() => h.close());
  await openObserved(h, h.stream());
  await until(() => h.transcript().includes("[observe 100x30]"));
  h.backend.focusAttach("d1", target, true);
  await until(() => h.transcript().includes("[control 100x30]"));
  await until(() => h.ledger().some((e) => e.event === "release" && e.mode === "observe"));
  assert.deepEqual(h.leases, [["control", undefined]]);
  h.backend.inputAttach("d1", target, new TextEncoder().encode("ls\n"));
  h.backend.scrollAttach("d1", target, { direction: "down", lines: 2, source: "page_key" });
  await until(() => h.transcript().includes("<control input ls\n>") && h.transcript().includes("<control scroll down 2>"));
  assert.ok(h.transcript().indexOf("[control 100x30]") < h.transcript().indexOf("<control input"), "the full repaint comes first, then the writes");
  h.backend.focusAttach("d1", target, true); // already leased: nothing spawns
  h.backend.focusAttach("d1", target, true);
  await new Promise((done) => setTimeout(done, 100));
  assert.equal(h.ledger().filter((e) => e.event === "start").length, 2);
});

// ---- a lost frame asked back (`repaint`; WholeScreen on the client: a frame xterm could not draw) ----

test("a repaint of a controller asks its grid once more: one full frame, no new session, the lease untouched", async (t) => {
  const h = new Harness();
  t.after(() => h.close());
  await openObserved(h, h.stream());
  await until(() => h.transcript().includes("[observe 100x30]"));
  h.backend.focusAttach("d1", target, true);
  await until(() => h.transcript().includes("[control 100x30]"));
  await until(() => h.ledger().some((e) => e.event === "release" && e.mode === "observe"));
  const before = h.frames.length;
  h.backend.repaintAttach!("d1", target);
  await until(() => h.frames.length === before + 1);
  await new Promise((done) => setTimeout(done, 150));
  assert.equal(h.frames.length, before + 1, "one frame for one ask");
  assert.equal(h.frames.at(-1)?.includes("<control resize 100x30>"), true, "the grid asked last, asked again: Herdr resets its baseline on a resize, so the frame is a full one");
  assert.equal(h.ledger().filter((e) => e.event === "start").length, 2, "the controller is kept: no new session");
  assert.deepEqual(h.leases, [["control", undefined]], "no lease report");
});

test("a repaint of an observed pane opens another observer at the grid asked last: a full first frame, the one before released", async (t) => {
  const h = new Harness();
  t.after(() => h.close());
  await openObserved(h, h.stream());
  await until(() => h.transcript().includes("[observe 100x30]"));
  const before = h.frames.length;
  h.backend.repaintAttach!("d1", target);
  await until(() => h.frames.length === before + 1 && h.ledger().some((e) => e.event === "release" && e.mode === "observe"));
  await new Promise((done) => setTimeout(done, 150));
  assert.equal(h.frames.filter((f) => f.includes("[observe 100x30]")).length, 2, "the new observer's first frame is a full repaint at the same grid");
  assert.deepEqual(h.ledger().map((e) => (e.event === "command" ? `command:${e.type}` : `${e.event}:${e.mode}`)), ["start:observe", "start:observe", "release:observe"], "no command: an observer reads none");
  assert.deepEqual(h.leases, []);
  assert.deepEqual(h.ended, []);
});

test("a repaint while a controller is being replaced — the release's observer still opening — asks the controller for nothing", async (t) => {
  const h = new Harness();
  t.after(() => h.close());
  await openObserved(h, h.stream());
  await until(() => h.transcript().includes("[observe 100x30]"));
  h.backend.focusAttach("d1", target, true);
  await until(() => h.transcript().includes("[control 100x30]"));
  await until(() => h.ledger().some((e) => e.event === "release" && e.mode === "observe"));
  h.backend.focusAttach("d1", target, false); // the observer that takes over opens as the next session; the controller is current until its frame
  h.backend.repaintAttach!("d1", target);
  await until(() => h.leases.some(([state]) => state === "observe"));
  await new Promise((done) => setTimeout(done, 200));
  assert.equal(h.frames.filter((f) => f.includes("<control resize")).length, 0, "the outgoing controller was not asked: the observer opening brings its own full frame");
  assert.equal(h.frames.filter((f) => f.includes("[observe 100x30]")).length, 2, "one full frame from the observer that took over, and no other");
});

test("nothing is asked back while a session is opening or once closed: its own first frame is a full one", async (t) => {
  const h = new Harness();
  t.after(() => h.close());
  await openObserved(h, h.stream());
  await until(() => h.transcript().includes("[observe 100x30]"));
  h.backend.resizeAttach("d1", target, 120, 40); // an observer at the new grid is opening
  h.backend.repaintAttach!("d1", target);
  await until(() => h.transcript().includes("[observe 120x40]"));
  await new Promise((done) => setTimeout(done, 200));
  assert.equal(h.ledger().filter((e) => e.event === "start").length, 2, "the observer that was opening, and no other");
  assert.equal(h.frames.filter((f) => f.includes("[observe 120x40]")).length, 1);
  await h.backend.closeAttach("d1", target);
  const before = h.frames.length;
  h.backend.repaintAttach!("d1", target);
  await new Promise((done) => setTimeout(done, 150));
  assert.equal(h.frames.length, before, "a closed pane asks for nothing");
  assert.equal(h.ledger().filter((e) => e.event === "start").length, 2);
});

test("typing while the lease is still opening waits for the controller, then is delivered in order", async (t) => {
  const h = new Harness({ FAKE_HERDR_SLOW: "1" });
  t.after(() => h.close());
  await openObserved(h, h.stream());
  await until(() => h.transcript().includes("[observe 100x30]"));
  h.backend.focusAttach("d1", target, true);
  h.backend.inputAttach("d1", target, new TextEncoder().encode("a"));
  h.backend.inputAttach("d1", target, new TextEncoder().encode("b"));
  h.backend.resizeAttach("d1", target, 110, 33);
  await until(() => h.transcript().includes("<control resize 110x33>"));
  // The keys reach the controller before the resize asked meanwhile, in the order typed; Herdr drew their echo — and
  // the controller's first frame — at the grid before it, which the client's terminal left: none of those is shown
  // (the frames name the grid they were drawn at). The pane is the controller's at the asked grid from the resize on.
  assert.deepEqual(h.ledger().filter((e) => e.event === "command").map((e) => e.type), ["terminal.input", "terminal.input", "terminal.resize"], "in order at the PTY");
  assert.equal(h.transcript().includes("<control input"), false, "no echo drawn at the grid asked before");
  assert.equal(h.transcript().includes("[control 100x30]"), false, "nor the first frame at it");
  h.backend.inputAttach("d1", target, new TextEncoder().encode("c"));
  await until(() => h.transcript().includes("<control input c>"));
  assert.deepEqual(h.grids.at(-1), [110, 33], "drawn at the grid asked last");
  assert.deepEqual(h.leases, [["control", undefined]]);
});

test("blur releases the lease the same way: an observer takes over, the controller is released and the pane keeps rendering", async (t) => {
  const h = new Harness();
  t.after(() => h.close());
  await openObserved(h, h.stream());
  await until(() => h.transcript().includes("[observe 100x30]"));
  h.backend.focusAttach("d1", target, true);
  await until(() => h.transcript().includes("[control 100x30]"));
  h.backend.focusAttach("d1", target, false);
  await until(() => h.frames.filter((f) => f.includes("[observe 100x30]")).length >= 2);
  await until(() => h.ledger().some((e) => e.event === "release" && e.mode === "control"));
  assert.deepEqual(h.leases, [["control", undefined], ["observe", undefined]]);
  h.backend.inputAttach("d1", target, new TextEncoder().encode("no"));
  await new Promise((done) => setTimeout(done, 120));
  assert.equal(h.transcript().includes("<control input no>"), false);
  assert.deepEqual(h.ended, [], "the pane never ended: the swap has no gap");
});

test("a release takes the grid asked right after it: the controller is never resized with it, the observer that lands has it", async (t) => {
  // attach.ts on blur, in this order: attach.focus(false), then the pane's own rows (spec observed-pane 01). The
  // observer being opened got the controller's grid; the one after it has the pane's — and the PTY never saw it.
  const h = new Harness();
  t.after(() => h.close());
  await openObserved(h, h.stream());
  await until(() => h.transcript().includes("[observe 100x30]"));
  h.backend.focusAttach("d1", target, true);
  await until(() => h.transcript().includes("[control 100x30]"));
  h.backend.focusAttach("d1", target, false);
  h.backend.resizeAttach("d1", target, 100, 75);
  await until(() => h.transcript().includes("[observe 100x75]"));
  await until(() => h.ledger().filter((e) => e.event === "release").length >= 2); // the controller and the observer in between
  assert.equal(h.transcript().includes("<control resize"), false, "the PTY was never asked for the pane's rows");
  assert.equal(h.ledger().some((e) => e.event === "command" && e.type === "terminal.resize"), false, "no observer was told either: one was opened at the grid");
  assert.deepEqual(h.leases, [["control", undefined], ["observe", undefined]], "one lease report: the pane was observed throughout the second swap");
  // The observer in between was opened at the controller's grid and asked nothing: its first frame, held until the
  // swap, is not at the grid asked last — never shown (the client's terminal is at the pane's rows by then).
  assert.equal(h.frames.filter((f) => f.includes("[observe 100x30]")).length, 1, "the observer in between, at the controller's grid, was never shown");
  assert.deepEqual(h.ended, []);
});

test("a frame from a session at another grid than the one asked last never reaches the client: an observer's and the observer's before a controller", async (t) => {
  // Measured 2026-12-19 on the real fixture: once the client has asked for another grid its terminal is at it — the
  // browser's rows for a lease, the box's columns for a resize — and until the swap the session before kept rendering
  // at its own: a 39-row frame in a 24-row terminal, and xterm's own TypeError on the row beyond it. A swap's "no
  // gap" is for one grid; a frame at another is dropped where it stands (credited, so the session is not held).
  const h = new Harness({ FAKE_HERDR_TICK: "40", FAKE_HERDR_SLOW: "1" });
  t.after(() => h.close());
  await openObserved(h, h.stream());
  await until(() => h.transcript().includes("[observe 100x30]"));
  // observed, at another grid (the box's columns changed): the observer before is not shown from the ask on
  const before = h.frames.length;
  h.backend.resizeAttach("d1", target, 100, 75);
  await until(() => h.transcript().includes("[observe 100x75]"));
  await new Promise((done) => setTimeout(done, 120));
  assert.equal(h.frames.slice(before).some((f) => f.includes("[observe 100x30]")), false, "no frame at the grid asked before from the ask on: the client's terminal is at the new one");
  assert.equal(h.frames.slice(before).every((f) => f.includes("[observe 100x75]")), true, "the frames shown are at the grid asked last");
  // observed, then leased at another grid (a phone's browser rows): the observer before the controller's first frame is not shown
  const at = h.frames.length;
  h.backend.resizeAttach("d1", target, 100, 24);
  h.backend.focusAttach("d1", target, true);
  await until(() => h.transcript().includes("[control 100x24]"));
  await new Promise((done) => setTimeout(done, 120));
  assert.equal(h.frames.slice(at).some((f) => f.includes("[observe 100x75]")), false, "the observer before the controller's first frame is not shown: its grid is not the client's");
  assert.equal(h.frames.slice(at).every((f) => f.includes("[control 100x24]")), true, "the frames shown are the controller's, at the grid asked last");
  assert.deepEqual(h.leases, [["control", undefined]]);
  assert.deepEqual(h.ended, []);
});

test("a session kept at another grid — its swap refused — is not held by the frames dropped: asked its grid again, it renders", async (t) => {
  // The frames dropped are credited where they stand. Were they not, the session still current at the grid asked
  // before would fill the adapter's 256 KiB window with frames nobody showed, be paused, and stay silent for good
  // when the client asked its grid again (a box made narrower, then wide again; the observer for the narrow grid
  // refused). The redraws here are 150 KB, two of them past the window.
  const h = new Harness({ FAKE_HERDR_FAIL_OBSERVE: "1", FAKE_HERDR_TICK: "5", FAKE_HERDR_FRAME_BYTES: "150000" });
  t.after(() => h.close());
  await openObserved(h, h.stream());
  await until(() => h.transcript().includes("[observe 100x30]"));
  h.backend.resizeAttach("d1", target, 100, 75);
  await new Promise((done) => setTimeout(done, 400)); // the observer for it is refused at once (it never starts); its frames keep coming
  assert.equal(h.ledger().filter((e) => e.event === "start").length, 1, "the observer for the new grid was refused: the one before is still the session");
  assert.equal(h.frames.some((f) => f.includes("100x75")), false, "nothing at the grid that could not be opened");
  const before = h.frames.length;
  h.backend.resizeAttach("d1", target, 100, 30); // its grid again
  await until(() => h.frames.length > before + 2, 3000); // it renders again
  assert.equal(h.frames.slice(before).every((f) => f.includes("[observe 100x30]")), true, "its frames, at the grid asked");
  assert.deepEqual(h.ended, []);
});

test("an observer that could not be opened is tried again when the client asks its grid once more: the pane lands at it", async (t) => {
  // The client asks once per grid, about once a second as its snapshots come in (attach.ts, the re-fit). An observer
  // refused once leaves the pane at the grid before, unshown; the next ask of the same grid is the retry.
  const h = new Harness({ FAKE_HERDR_FAIL_OBSERVE_ONCE: "1" });
  t.after(() => h.close());
  await openObserved(h, h.stream());
  await until(() => h.transcript().includes("[observe 100x30]"));
  h.backend.resizeAttach("d1", target, 100, 75);
  await new Promise((done) => setTimeout(done, 200));
  assert.equal(h.transcript().includes("100x75"), false, "refused once: nothing at that grid yet");
  h.backend.resizeAttach("d1", target, 100, 75); // the same grid, asked again
  await until(() => h.transcript().includes("[observe 100x75]"), 3000);
  await until(() => h.ledger().some((e) => e.event === "release" && e.mode === "observe"));
  assert.equal(h.frames.at(-1)?.includes("[observe 100x75]"), true, "the last full frame is the grid asked");
  assert.deepEqual(h.leases, []);
  assert.deepEqual(h.ended, []);
});

test("a controller still opening when another grid is asked takes it at the swap: its first frame, at the grid before, is not shown; the ones after are", async (t) => {
  // attach.ts on a window's resize during a lease's opening: the grid is asked while the controller is pending, and the
  // client's terminal is at the new grid before the controller's first frame (the old one's) arrives.
  const h = new Harness({ FAKE_HERDR_SLOW: "1" });
  t.after(() => h.close());
  await openObserved(h, h.stream());
  await until(() => h.transcript().includes("[observe 100x30]"));
  h.backend.focusAttach("d1", target, true);
  h.backend.resizeAttach("d1", target, 100, 75);
  await until(() => h.transcript().includes("<control resize 100x75>"), 3000);
  assert.equal(h.transcript().includes("[control 100x30]"), false, "the controller's first frame, at the grid asked before, was not shown");
  h.backend.inputAttach("d1", target, new TextEncoder().encode("ls\n"));
  await until(() => h.transcript().includes("<control input ls\n>"), 3000);
  assert.ok(h.transcript().indexOf("<control resize 100x75>") < h.transcript().indexOf("<control input"), "the resize came first, then the writes");
  assert.deepEqual(h.leases, [["control", undefined]]);
  assert.deepEqual(h.ended, []);
});

test("every frame handed to the core names the grid its session rendered at: the one asked last when it was pushed", async (t) => {
  // The client's terminal is at the grid asked last (attach.ts drops a frame that arrives after it moved on, by
  // this grid). A frame pushed with another grid than the one its bytes were drawn for would be dropped for good or
  // parsed at the wrong one; a frame with no grid at all is never dropped.
  const h = new Harness();
  t.after(() => h.close());
  await openObserved(h, h.stream());
  await until(() => h.frames.some((f) => f.includes("[observe 100x30]")));
  assert.deepEqual(h.grids, [[100, 30]], "the observer's first frame, at the grid asked for it");
  h.backend.focusAttach("d1", target, true);
  await until(() => h.frames.some((f) => f.includes("[control 100x30]")));
  h.backend.resizeAttach("d1", target, 100, 75); // the controller is asked the new grid in place
  await until(() => h.frames.some((f) => f.includes("<control resize 100x75>")));
  h.backend.focusAttach("d1", target, false); // an observer takes over at the pane's rows: its first frame is held until the swap
  await until(() => h.frames.filter((f) => f.includes("[observe 100x75]")).length >= 1);
  await new Promise((done) => setTimeout(done, 120));
  const shown = h.frames.map((frame, at) => ({ frame, grid: h.grids[at] }));
  assert.equal(shown.some((f) => f.grid === undefined), false, "a TUI frame always names its grid");
  // The fake names the grid a session renders at where it changes: a session's first frame (`[mode WxH]`) and a
  // controller's resize (`<control resize WxH>`). The frames after either are drawn at that grid, until the next.
  let drawn: [number, number] | undefined;
  for (const { frame, grid } of shown) {
    const tag = /\[(?:observe|control) (\d+)x(\d+)\]|<control resize (\d+)x(\d+)>/.exec(frame);
    if (tag) drawn = tag[1] !== undefined ? [Number(tag[1]), Number(tag[2])] : [Number(tag[3]), Number(tag[4])];
    assert.deepEqual(grid, drawn, `pushed at the grid it was drawn for: ${frame.slice(0, 24)}`);
  }
  assert.deepEqual(drawn, [100, 75], "the frames seen end at the pane's rows after the release");
  assert.deepEqual(h.ended, []);
});

test("a refused or taken-over lease keeps the pane rendering, observed, and says why", async (t) => {
  const h = new Harness({ FAKE_HERDR_DENY_CONTROL: "1" });
  t.after(() => h.close());
  await openObserved(h, h.stream());
  await until(() => h.transcript().includes("[observe 100x30]"));
  h.backend.focusAttach("d1", target, true);
  h.backend.inputAttach("d1", target, new TextEncoder().encode("lost"));
  await until(() => h.leases.length === 1);
  await new Promise((done) => setTimeout(done, 150));
  assert.deepEqual(h.leases, [["denied", "Another device took control of this pane"]]);
  assert.equal(h.frames.some((f) => f.startsWith("[control")), false);
  assert.deepEqual(h.ended, [], "a refused lease is not the end of the stream");
  assert.equal(h.ledger().filter((e) => e.event === "start").length, 2, "only the refused controller was tried");
});

test("closing releases the controller and the observer alike, once", async (t) => {
  const h = new Harness();
  let closed = 0;
  t.after(() => h.close());
  await h.backend.openAttach("d1", { terminal: target, cols: 90, rows: 28, observe: false }, { ...h.stream(), lease: undefined, end: (r) => { closed++; h.ended.push(r); } });
  await until(() => h.transcript().includes("[control 90x28]"));
  await h.backend.closeAttach("d1", target);
  await until(() => h.ledger().filter((e) => e.event === "release").length === 1);
  assert.equal(closed, 0, "a plain close is the device's own doing, not an end the stream reports");
  await h.backend.openAttach("d1", { terminal: target, cols: 90, rows: 28, observe: true }, h.stream());
  await until(() => h.transcript().includes("[observe 90x28]"));
  await h.backend.closeAttach("d1", target);
  await until(() => h.ledger().filter((e) => e.event === "release").length === 2);
  assert.deepEqual(h.ended, []);
});
