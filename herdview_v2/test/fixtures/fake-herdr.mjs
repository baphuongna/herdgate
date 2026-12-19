// A stand-in for `herdr terminal session <observe|control> <pane> --cols --rows`: speaks the client's NDJSON
// on stdin/stdout the way Herdr 0.9.5 does, so the lease (observe ⇄ control) can be checked without a Herdr.
//   FAKE_HERDR_LOG=<file>      every start, command and release is appended as JSON lines
//   FAKE_HERDR_DENY_CONTROL=1  a control attach is refused like a takeover: `terminal.closed` then exit
//   FAKE_HERDR_SLOW=1          the first frame waits 300 ms, so a lease is still pending when a test writes
//   FAKE_HERDR_FAIL_OBSERVE=1  every observer but the first is refused (`terminal.closed`): a grid asked for an
//                              observed pane that cannot be opened (spec 2026-12-18-herdview-v2-observed-pane 01)
//   FAKE_HERDR_FAIL_OBSERVE_ONCE=1  only the second observer is refused: the one after it opens
//   FAKE_HERDR_TICK=<ms>        an observer redraws every <ms>, as a live TUI does: the frames a swap has to place
//   FAKE_HERDR_FRAME_BYTES=<n>  each redraw is padded to <n> bytes (the adapter's flow window is 256 KiB)
import { createInterface } from "node:readline";
import { appendFileSync, readFileSync } from "node:fs";

// argv: terminal session <mode> <pane> --cols N --rows N
const [mode, pane, ...rest] = process.argv.slice(4);
const arg = (name, fallback) => { const i = rest.indexOf(name); return i >= 0 ? Number(rest[i + 1]) : fallback; };
const log = (event, extra = {}) => { if (process.env.FAKE_HERDR_LOG) appendFileSync(process.env.FAKE_HERDR_LOG, JSON.stringify({ event, mode, pane, pid: process.pid, ...extra }) + "\n"); };
const frame = (text, full = false) => {
  process.stdout.write(JSON.stringify({ type: "terminal.frame", seq: 0, encoding: "ansi", width: cols, height: rows, full, bytes: Buffer.from(text, "utf8").toString("base64") }) + "\n");
};
let cols = arg("--cols", 80);
let rows = arg("--rows", 24); // a controller's resize changes both, as a PTY's size does: its frames after it are drawn at the new grid
if (mode === "observe" && (process.env.FAKE_HERDR_FAIL_OBSERVE === "1" || process.env.FAKE_HERDR_FAIL_OBSERVE_ONCE === "1")) {
  let observers = 0;
  let refusals = 0;
  const events = [];
  try { events.push(...readFileSync(process.env.FAKE_HERDR_LOG, "utf8").split("\n").filter((line) => line && JSON.parse(line).mode === "observe").map((line) => JSON.parse(line).event)); } catch {}
  observers = events.filter((event) => event === "start").length;
  refusals = events.filter((event) => event === "refused").length;
  const refuse = observers >= 1 && (process.env.FAKE_HERDR_FAIL_OBSERVE === "1" || refusals < 1); // every one after the first, or only the first one after it
  if (refuse) {
    log("refused");
    process.stdout.write(JSON.stringify({ type: "terminal.closed", reason: "observer refused" }) + "\n");
    process.exit(0);
  }
}
log("start", { cols, rows });
if (mode === "control" && process.env.FAKE_HERDR_DENY_CONTROL === "1") {
  process.stdout.write(JSON.stringify({ type: "terminal.closed", reason: "terminal attach taken over" }) + "\n");
  process.exit(0);
}
const pad = Number(process.env.FAKE_HERDR_FRAME_BYTES ?? 0);
const open = () => frame(`[${mode} ${cols}x${rows}]\r\n${" ".repeat(Math.max(0, pad - 32))}`, true);
if (process.env.FAKE_HERDR_SLOW === "1") setTimeout(open, 300); else open();
if (mode === "observe" && process.env.FAKE_HERDR_TICK) setInterval(open, Number(process.env.FAKE_HERDR_TICK));
// Herdr 0.9.5's observer reads nothing from stdin: `run_terminal_session_observe` (client/mod.rs) only writes the
// stream, so its size is the handshake's for good — a `terminal.resize` written to it draws no frame (measured
// 2026-12-18). Only a controller has the stdin thread. An observer goes when its stdin ends (the adapter's release).
if (mode === "observe") {
  process.stdin.on("end", () => { log("release"); process.exit(0); });
  process.stdin.resume();
  process.stdin.on("error", () => process.exit(0));
} else {
const lines = createInterface({ input: process.stdin });
lines.on("line", (line) => {
  let msg;
  try { msg = JSON.parse(line); } catch { return; }
  log("command", { type: msg.type });
  if (msg.type === "terminal.release") { log("release"); process.exit(0); }
  if (msg.type === "terminal.input") { frame(`<${mode} input ${Buffer.from(msg.bytes ?? "", "base64").toString("utf8")}>`); return; }
  if (msg.type === "terminal.scroll") { frame(`<${mode} scroll ${msg.direction} ${msg.lines}>`); return; }
  if (msg.type === "terminal.resize") { cols = msg.cols; rows = msg.rows; frame(`<${mode} resize ${msg.cols}x${msg.rows}>`); }
});
}
