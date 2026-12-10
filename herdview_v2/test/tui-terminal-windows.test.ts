/*
 * The Herdr terminal child is started hidden. The TUI publisher runs detached on Windows — no console of
 * its own — so a console child started without `windowsHide` gets a console of its own there: measured
 * 05/12/2026 on the owner's laptop (publisher 0.16.5, host opened in Herdview): three Windows Terminal
 * windows, one per `herdr terminal session observe` of the panes in view. A child of a process that has a
 * console inherits it, so the option costs nothing elsewhere; it is not optional where there is none.
 */
import assert from "node:assert/strict";
import childProcess, { type SpawnOptions } from "node:child_process";
import { syncBuiltinESMExports } from "node:module";
import test from "node:test";
import { TuiTerminalControl } from "../adapter/tui-terminal.ts";
import type { AttachParams, AttachStream } from "../adapter/types.ts";

test("every `herdr terminal session` child the pane opens — observe, control, and the swap between them — is started with windowsHide", async () => {
  const seen: { bin: string; args: string[]; options: SpawnOptions }[] = [];
  const original = childProcess.spawn;
  // A stand-in for herdr that says nothing: a session that never opens, closed by the control itself.
  childProcess.spawn = ((bin: string, args: string[], options: SpawnOptions) => {
    seen.push({ bin, args, options });
    return original(process.execPath, ["-e", "process.stdin.resume(); setTimeout(() => process.exit(0), 60000)"], options);
  }) as unknown as typeof original;
  syncBuiltinESMExports();
  try {
    const stream: AttachStream = { push() {}, acknowledge() {}, end() {} };
    const params: AttachParams = { terminal: "tui:w1:p2", cols: 120, rows: 40, observe: true };
    const control = new TuiTerminalControl("herdr.exe", "\\\\.\\pipe\\herdr-client.sock", "w1:p2", params, stream, () => {});
    void control.ready.catch(() => {});
    await control.lease(true).catch(() => "the stand-in never opens: the lease is refused, as designed");
    const opened = seen.length;
    await control.close();
    assert.ok(opened >= 2, `observe, then the control lease: ${opened} child(ren) started`);
    for (const { bin, args, options } of seen) {
      assert.equal(bin, "herdr.exe");
      assert.deepEqual(args.slice(0, 2), ["terminal", "session"]);
      assert.equal(options.windowsHide, true, args.join(" "));
      assert.equal(options.shell, undefined, "no shell: a shell would be one more console to hide");
    }
    assert.deepEqual(seen.map(({ args }) => args[2]), ["observe", "control"]);
  } finally {
    childProcess.spawn = original;
    syncBuiltinESMExports();
  }
});
