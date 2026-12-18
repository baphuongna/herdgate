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
      push: (bytes) => { h.frames.push(new TextDecoder().decode(bytes)); },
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
    rmSync(this.dir, { recursive: true, force: true });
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

test("typing while the lease is still opening waits for the controller, then is delivered in order", async (t) => {
  const h = new Harness({ FAKE_HERDR_SLOW: "1" });
  t.after(() => h.close());
  await openObserved(h, h.stream());
  await until(() => h.transcript().includes("[observe 100x30]"));
  h.backend.focusAttach("d1", target, true);
  h.backend.inputAttach("d1", target, new TextEncoder().encode("a"));
  h.backend.inputAttach("d1", target, new TextEncoder().encode("b"));
  h.backend.resizeAttach("d1", target, 110, 33);
  await until(() => h.transcript().includes("<control input b>"));
  const text = h.transcript();
  assert.ok(text.indexOf("[control 100x30]") < text.indexOf("<control input a>"), "input waits for the first controller frame");
  assert.ok(text.indexOf("<control input a>") < text.indexOf("<control input b>"));
  await until(() => h.transcript().includes("<control resize 110x33>"));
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
