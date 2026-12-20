#!/usr/bin/env node
// What does a pane's image look like on the wire of `herdr terminal session control` — the stream the TUI
// adapter (plugin/server/mobile-tui-core.mjs, native attach) turns into the phone's terminal?
//
// An isolated Herdr server — its environment from test/herdr-isolated.helper.ts, and nothing but `status`
// is asked of it until its socket is seen inside the probe's own directory — with one pane whose program asks
// Herdr whether it shows Kitty graphics, sends an image (a PNG made here, the size asked), and logs every reply
// Herdr writes to its stdin. The controller is then attached, in two orders: image first, then attach (what a
// phone sees opening a pane that already shows an image), and attach first, then image (live). Every line of
// the controller's stdout is classified; a `terminal.frame` is searched for the image: the APC introducer, a
// long base64 run, a Unicode placeholder (the Kitty protocol's text stand-in for an image).
//
//   node test/tools/herdr-image-paint.mjs <pngBytes> [static|live|both] [--cols C --rows R]
//
// Stops its server through stopIsolatedHerdrServer only; deletes its directory; never names another Herdr.
import { execFile, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { deflateSync } from "node:zlib";
import { herdrIsInside, herdrStatus, isolatedHerdrEnv, stopIsolatedHerdrServer } from "../herdr-isolated.helper.ts";

const bin = process.env.TEST_HERDR_BIN ?? "herdr";
const args = process.argv.slice(2);
const sizeArg = args.find((a) => /^\d+$/.test(a));
const orderArg = args.find((a) => /^(static|live|both)$/.test(a)) ?? "both";
const flag = (name, fallback) => (args.includes(name) ? Number(args[args.indexOf(name) + 1]) : fallback);
const cols = flag("--cols", 120), rows = flag("--rows", 45);
if (!sizeArg) { console.error("usage: herdr-image-paint.mjs <pngBytes> [static|live|both] [--cols C --rows R]"); process.exit(2); }
const pngBytes = Number(sizeArg);

// ---- a PNG of the asked size: random RGB pixels in stored deflate blocks, the rest a tEXt chunk ----
const crcTable = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (b) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type, "ascii"), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, crc]); };
function pngOf(total) {
  const small = total < 700000;
  const w = small ? 384 : 1024, h = small ? 256 : 768;
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) raw.set(randomBytes(w * 3), y * (w * 3 + 1));
  const idat = deflateSync(raw, { level: 0 });
  const head = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr)]);
  const tail = Buffer.concat([chunk("IDAT", idat), chunk("IEND", Buffer.alloc(0))]);
  const fixed = head.length + tail.length;
  if (fixed + 12 > total) throw new Error(`ask at least ${fixed + 12} bytes`);
  const pad = Buffer.alloc(total - fixed - 12);
  pad.write("comment\0");
  return Buffer.concat([head, chunk("tEXt", pad), tail]);
}

const dir = mkdtempSync(join(tmpdir(), "hg-img-"));
mkdirSync(join(dir, "config", "herdr"), { recursive: true });
const env = isolatedHerdrEnv(dir);
writeFileSync(env.HERDR_CONFIG_PATH, "");
const run = (argv) => new Promise((ok, no) => execFile(bin, argv, { env, cwd: dir, timeout: 15_000, maxBuffer: 64 * 1024 * 1024 }, (e, out) => (e ? no(Object.assign(e, { stderr: String(out) })) : ok(out.toString()))));
const png = pngOf(pngBytes);
writeFileSync(join(dir, "image.png"), png);
const pngB64 = png.toString("base64");
// The pane's program: ask, wait for the trigger (or now), send the image in Kitty chunks of 4096 base64
// characters, log every reply on stdin, and stay.
writeFileSync(join(dir, "show.mjs"), `
import { readFileSync, appendFileSync, existsSync } from "node:fs";
const [pngPath, logPath, trigger] = process.argv.slice(2);
process.stdin.setRawMode?.(true); process.stdin.resume();
let got = "";
process.stdin.on("data", (d) => { got += d.toString("latin1"); appendFileSync(logPath, "IN " + JSON.stringify(d.toString("latin1")) + "\\n"); });
const esc = "\\x1b", send = (s) => process.stdout.write(s);
send(esc + "[2J" + esc + "[H" + "before the image\\r\\n");
send(esc + "[3;1H" + esc + "_Gi=31,s=1,v=1,a=q,t=d,f=24;AAAA" + esc + "\\\\");
await new Promise((r) => setTimeout(r, 600));
appendFileSync(logPath, "after the query, stdin holds " + got.length + " bytes\\n");
if (trigger !== "-") { for (let i = 0; !existsSync(trigger); i++) { await new Promise((r) => setTimeout(r, 20)); if (i > 3000) process.exit(3); } appendFileSync(logPath, "triggered\\n"); }
const b64 = readFileSync(pngPath).toString("base64");
const t0 = Date.now();
send(esc + "[4;1H");
for (let o = 0; o < b64.length; o += 4096) {
  const last = o + 4096 >= b64.length;
  send(esc + "_G" + (o === 0 ? "a=T,f=100,c=40,r=30," : "") + (last ? "m=0" : "m=1") + ";" + b64.slice(o, o + 4096) + esc + "\\\\");
}
await new Promise((r) => setTimeout(r, 800));
send(esc + "[" + "${rows - 2}" + ";1H" + "after the image\\r\\n");
appendFileSync(logPath, "sent " + b64.length + " b64 chars; stdin then holds " + got.length + " bytes; " + (Date.now() - t0) + " ms\\n");
setInterval(() => {}, 1000);
`);

const describeFrame = (msg) => {
  const raw = typeof msg.bytes === "string" ? msg.bytes : "";
  const buf = Buffer.from(raw, "base64");
  const text = buf.toString("utf8");
  const apc = text.indexOf("\x1b_G");
  const longB64 = [...text.matchAll(/\x1b_G[^;]*;([A-Za-z0-9+/]*)/g)].some((m) => m[1].length >= 4096); // an APC payload, not the frame's own base64
  const placeholder = /[\u{f0000}-\u{10ffff}]/u.test(text);
  return { encoding: msg.encoding, lineBytes: Buffer.byteLength(JSON.stringify(msg)), ansiBytes: buf.length, apcAt: apc, apcCount: text.split("\x1b_G").length - 1, apcHead: apc >= 0 ? JSON.stringify(text.slice(apc, apc + 60)) : null, longB64, placeholder, pngHead: raw.includes(pngB64.slice(0, 24)), fields: Object.keys(msg).sort().join(",") };
};

const out = { herdr: bin, pngBytes: png.length, pngB64Chars: pngB64.length, geometry: [cols, rows], orders: {} };
let server;
const orders = orderArg === "both" ? ["static", "live"] : [orderArg];
try {
  server = spawn(bin, ["server"], { env, cwd: dir, stdio: "ignore", detached: true });
  let status = null;
  for (let i = 0; ; i++) {
    status = await herdrStatus(bin, env, dir);
    if (status?.running) break;
    if (i > 80) throw new Error("the isolated Herdr server did not start");
    await delay(150);
  }
  if (!herdrIsInside(dir, status?.socket ?? null)) throw new Error(`refusing: this environment's Herdr is at ${status?.socket}, not inside ${dir}`);
  out.socket = status.socket;
  for (const order of orders) {
    await run(["workspace", "create", "--cwd", dir, "--label", "img-" + order, "--focus"]);
    const pane = JSON.parse(await run(["pane", "list"])).result.panes.find((p) => p.focused)?.pane_id;
    if (typeof pane !== "string") throw new Error("no focused pane in the isolated server");
    const log = join(dir, order + ".log"), trigger = join(dir, order + ".trigger");
    await run(["pane", "run", pane, `${process.execPath} ${join(dir, "show.mjs")} ${join(dir, "image.png")} ${log} ${order === "live" ? trigger : "-"}`]);
    if (order === "static") await delay(2500);
    const t0 = Date.now();
    const child = spawn(bin, ["terminal", "session", "control", pane, "--takeover", "--cols", String(cols), "--rows", String(rows)], { env, cwd: dir, stdio: ["pipe", "pipe", "pipe"] });
    let err = ""; child.stderr.on("data", (d) => (err += d));
    const lines = [];
    let pending = Buffer.alloc(0);
    child.stdout.on("data", (chunk) => {
      pending = Buffer.concat([pending, chunk]);
      for (;;) {
        const end = pending.indexOf(10);
        if (end < 0) break;
        lines.push({ at: Date.now() - t0, line: pending.subarray(0, end) });
        pending = pending.subarray(end + 1);
      }
    });
    await delay(order === "live" ? 1200 : 300);
    const attachAt = Date.now() - t0;
    if (order === "live") writeFileSync(trigger, "1");
    await delay(order === "live" ? 5000 : 3000);
    child.stdin.end(); await delay(300); child.kill();
    let programLog = []; try { programLog = readFileSync(log, "utf8").split("\n").filter(Boolean); } catch { /* the program never ran */ }
    const kinds = {};
    const frames = [];
    const others = [];
    for (const { at, line } of lines) {
      let msg; try { msg = JSON.parse(line.toString()); } catch { kinds.bad = (kinds.bad ?? 0) + 1; continue; }
      const key = String(msg.type) + (msg.encoding ? ":" + msg.encoding : "");
      kinds[key] = (kinds[key] ?? 0) + 1;
      if (msg.type === "terminal.frame") frames.push({ at, ...describeFrame(msg) });
      else if (others.length < 12) others.push({ at, type: msg.type, keys: Object.keys(msg).join(","), head: JSON.stringify(msg).slice(0, 160) });
    }
    const ansiRead = await run(["pane", "read", pane, "--source", "visible", "--format", "ansi", "--raw"]).catch((e) => `read failed: ${e.message}`);
    out.orders[order] = {
      controllerAttachMs: attachAt, lines: lines.length, kinds,
      frames: frames.length, biggestAnsi: Math.max(0, ...frames.map((f) => f.ansiBytes)),
      framesWithApc: frames.filter((f) => f.apcCount > 0).length, framesWithLongB64: frames.filter((f) => f.longB64).length, framesWithPngHead: frames.filter((f) => f.pngHead).length, framesWithPlaceholder: frames.filter((f) => f.placeholder).length,
      firstFrames: frames.slice(0, 4), others, programLog: programLog.map((l) => l.slice(0, 260)),
      // The last paint, readable: what the phone would be shown where the image is.
      lastPaint: frames.length ? JSON.stringify(Buffer.from(JSON.parse(lines.filter(({ at }) => at === frames[frames.length - 1].at)[0].line.toString()).bytes, "base64").toString("utf8").slice(0, 1400)) : null,
      paneReadAnsi: { bytes: Buffer.byteLength(ansiRead), apc: ansiRead.split("\x1b_G").length - 1, placeholder: /[\u{f0000}-\u{10ffff}]/u.test(ansiRead), longB64: /[A-Za-z0-9+/]{4096,}/.test(ansiRead) },
      err: err.slice(0, 300),
    };
  }
} catch (e) {
  out.error = `${String(e?.message ?? e).slice(0, 300)} | ${String(e?.stderr ?? "").slice(0, 200)}`;
} finally {
  await stopIsolatedHerdrServer(bin, env, dir);
  if (server && server.pid !== undefined && server.exitCode === null && server.signalCode === null) { try { process.kill(-server.pid, "SIGTERM"); } catch { /* already gone */ } }
  rmSync(dir, { recursive: true, force: true });
}
console.log(JSON.stringify(out, null, 1));
