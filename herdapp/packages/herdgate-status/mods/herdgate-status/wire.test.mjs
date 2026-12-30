// node --test packages/herdgate-status/mods/herdgate-status/wire.test.mjs
//
// `wire.js` is what `gate-cli.js` reads a `herdr` process's answer with: the JSON the CLI printed,
// or the sentence the panel shows instead — and the argv a terminal runs the report with. Pure, so
// it is tested by calling it.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { read, explain, stay, isOpen, openOnly, scope } from "./wire.js";

test("the JSON the CLI printed is the answer", () => {
  const r = read({ stdout: '{"online":true,"workers":[]}\n', stderr: "", code: 0 });
  assert.deepEqual(r, { ok: true, value: { online: true, workers: [] } });
});

test("a herdgate older than --owner is told to update, not shown its own refusal", () => {
  // Before `--owner` existed, index.mjs answered every `agents` command outside a Herdr pane with
  // this sentence; the panel is not in a pane, so this is what an old CLI prints.
  const old = read({ stdout: "", stderr: "herdgate agents: Run this from inside the calling agent's Herdr pane\n", code: 1 });
  assert.equal(old.ok, false);
  assert.match(old.why, /older than the mod/);
  assert.match(old.why, /update herdgate/);
  // The same CLI from inside a Herdr pane: parseArgs refuses the flag itself.
  const inPane = read({ stdout: "", stderr: "herdgate agents: Unknown option '--owner'. To specify a positional argument starting with a '-', place it at the end of the command after '--', as in '-- \"--owner\"'\n", code: 1 });
  assert.equal(inPane.why, old.why);
});

test("any other refusal is said as the CLI said it, without the CLI naming itself first", () => {
  const r = read({ stdout: "", stderr: "herdgate agents: Unknown worker ID in this Herdr session\nmore\n", code: 1 });
  assert.deepEqual(r, { ok: false, why: "Unknown worker ID in this Herdr session" });
  // Measured on a machine whose desktop `node` is 18: the guard's sentence, behind the wrapper.
  const guard = read({ stdout: "", stderr: "herdgate: herdgate agents needs Node 22.20 or newer (this is v18.19.1); put a newer node first on PATH, or install one\n", code: 1 });
  assert.equal(guard.why, "herdgate agents needs Node 22.20 or newer (this is v18.19.1); put a newer node first on PATH, or install one");
});

test("an empty answer says the exit code, or that nothing was said", () => {
  assert.deepEqual(read({ stdout: "", stderr: "", code: 2 }), { ok: false, why: "herdgate exited 2" });
  assert.deepEqual(read({ stdout: "", stderr: "", code: 0 }), { ok: false, why: "herdgate said nothing" });
  assert.deepEqual(read(null), { ok: false, why: "herdgate said nothing" });
});

test("output that is not JSON is not taken for an answer", () => {
  assert.deepEqual(read({ stdout: "not json", stderr: "", code: 0 }), { ok: false, why: "herdgate did not answer with JSON" });
});

test("a program that could not be started is named as not installed", () => {
  assert.equal(explain(new Error("exec: herdgate: not found")), "herdgate is not installed on this machine");
  assert.equal(explain(new Error("spawn herdgate ENOENT")), "herdgate is not installed on this machine");
  assert.equal(explain("no such file or directory"), "herdgate is not installed on this machine");
});

test("any other start error keeps its first line", () => {
  assert.equal(explain(new Error("timed out after 12000 ms\nstack line")), "timed out after 12000 ms");
  assert.equal(explain("plain text"), "plain text");
});

test("a `ls -a` answer narrowed to `ls` keeps the open workers by the CLI's own rule", () => {
  const value = { online: true, workers: [
    { id: "a", status: "working" },
    { id: "b", status: "closed" },
    { id: "c", status: "gone" },
    { id: "d", status: "closed", worktree: { state: "kept" } },
    { id: "e", status: "launch_failed" },
  ] };
  const open = openOnly(value);
  assert.deepEqual(open.workers.map((w) => w.id), ["a", "d", "e"]);
  assert.equal(open.online, true);
  assert.equal(isOpen({ status: "closed", worktree: { state: "removed" } }), false);
  // Anything that is not a `{ workers }` answer is handed back as it came.
  assert.deepEqual(openOnly({ online: false }), { online: false });
  assert.equal(openOnly(null), null);
});

test("a shared answer is narrowed for the status bar even when it came from a full read", () => {
  const full = { ok: true, all: true, value: { online: true, workers: [{ id: "a", status: "working" }, { id: "b", status: "closed" }] } };
  assert.deepEqual(scope(full, false).value.workers.map(w => w.id), ["a"]);
  assert.deepEqual(scope(full, true).value.workers.map(w => w.id), ["a", "b"]);
  assert.equal(scope(full, false).all, true, "the shared answer still says it carries every record");
  const failed = { ok: false, why: "offline" };
  assert.equal(scope(failed, false), failed);
});

test("a report runs through a shell that stays open until Enter", { skip: process.platform === "win32" }, () => {
  // `terminal.open` closes the pane the moment its program exits, so the CLI runs inside a shell
  // whose script runs the program and waits: `sh -c script name program…` puts the program after $0.
  const argv = stay("/bin/sh", ["echo", "the report"]);
  assert.deepEqual(argv.slice(0, 4), ["/bin/sh", "-c", argv[2], "herdgate"]);
  assert.deepEqual(argv.slice(4), ["echo", "the report"]);
  const done = spawnSync(argv[0], argv.slice(1), { input: "\n", encoding: "utf8", timeout: 5_000 });
  assert.equal(done.status, 0);
  assert.match(done.stdout, /the report/);
  assert.match(done.stdout, /press Enter to close/);
});
