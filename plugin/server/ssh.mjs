// FROZEN after 0.24.17: reference only, excluded from local releases. See docs/frozen/STATUS.md.
/**
 * The host side of the SSH leg for the plugin publisher — the same rules as
 * src/host/ssh.ts, self-contained (a Herdr plugin ships this directory alone).
 *
 * The cloud relays `ssh.*` payloads opaquely; this module is the trusted decision point:
 * only `hc …` runs (argv, shell:false); a `read` device gets a filtered plain-mode
 * channel (mutating JSON-RPC methods refused here, framed downgraded, garbage cut off);
 * an `act` device approved on this host gets byte-transparent access.
 *
 * What a channel outputs leaves through one pacer for the whole host (see LEGACY_SSH_LIMITS):
 * the gate budgets stream frames per agent socket and used to close a publisher that outran a
 * message count with an image in flight.
 */

import { spawn } from "node:child_process";
import { MARKER, resolveHerdr, translateHerdr } from "./herdr-ssh.mjs";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { herdrChildEnv } from "./common.mjs";
import { SSH_DATA_BYTES_MAX, frameChars, sshDataBytes } from "./agent-binary.mjs";

/** Longest `b64` of one `ssh.data` (base64 characters) — the same number as src/protocol/envelope.ts. */
export const SSH_DATA_B64_MAX = 400_000;
export { SSH_DATA_BYTES_MAX };

export const READ_METHODS = new Set([
  "hello",
  "rpc.discover",
  "server.status",
  "terminal.list",
  "terminal.get",
  "terminal.read",
  "terminal.wait",
  "templates.list",
  "events.subscribe",
  "doc.get",
  "machine.list",
]);

/**
 * What a remote device may run as `hc <verb>`, by scope (gate-data-plane D5). `read` gets the
 * attach transport (`connect`; its flags are the transport's) and the probes herdr-core's
 * `machine add` sends (`--version`, `-V`, `server status`); `act` adds the verbs that do things.
 * Anything else — `server stop`, `update`, `machine add`, `rm`, `put`, `kill` for `read`… — is
 * `ssh.denied`, whatever the scope. Until 2026-12-20 the plugin ran any `hc` argv a paired `read`
 * phone asked for, `hc exec -- sh -c …` included.
 */
export const HC_ARGV = Object.freeze({
  read: Object.freeze(["connect", "--version", "-V", "server status"]),
  act: Object.freeze(["connect", "--version", "-V", "server status", "run", "exec", "send", "kill", "file"]),
});

/** The verb of an `hc …` argv as the allowlist names it: `hc` alone is `""`; `server` keeps its sub-verb. */
export function hcVerb(parts) {
  if (!parts[1]) return "";
  if (parts[1] === "server") return parts[2] ? `server ${parts[2]}` : "server";
  return parts[1];
}

const FLUSH_MS = 20;
const FLUSH_BYTES = 64 * 1024;
const MAX_MALFORMED = 50;

/**
 * What one host may put on its agent socket as bridged stream frames (`ssh.data` / `ssh.closed`):
 * per second and in one burst, by count and by bytes (of base64, the wire size). The gate enforces
 * its own numbers and names them in the agent `hello` (`limits.ssh`; SSH_STREAM_LIMITS in
 * src/protocol/envelope.ts). A gate that does not is the old one, which counted every frame as one
 * message out of 60/s, 120 burst — the same budget as `view` replies and pings — and closed the
 * whole publisher at 1008 `rate` when a remote Herdr session carried an image (2026-12-01: 10 MiB
 * was ~160 "messages" in 300 ms; every bridged session on the host died with it). So the default
 * stays inside that old contract with headroom, and `setLimits` lifts it once a gate that publishes
 * a budget has said hello.
 */
export const LEGACY_SSH_LIMITS = Object.freeze({ msgPerS: 54, msgBurst: 96, bytesPerS: 54 * 90 * 1024, burstBytes: 96 * 90 * 1024 });
/** A gate's numbers are applied at nine tenths: its clock and the host's are not the same millisecond. */
const LIMITS_HEADROOM = 0.9;
/** Above this much waiting (base64 chars) the host stops reading its children; it resumes at a quarter. */
const QUEUE_PAUSE_CHARS = 16 * 1024 * 1024;
/** A frame past this size puts its channel in the bulk lane: other channels' small frames go ahead of it. */
const BULK_CHARS = 16 * 1024;

/** A usable budget from the wire: four positive finite numbers, else null (the host keeps what it has). */
export function sshStreamLimits(value) {
  if (!value || typeof value !== "object") return null;
  const out = {};
  for (const field of ["msgPerS", "msgBurst", "bytesPerS", "burstBytes"]) {
    const n = value[field];
    if (typeof n !== "number" || !Number.isFinite(n) || n <= 0) return null;
    out[field] = n;
  }
  return out;
}

/** A budget a stream can still move under: two frames and one maximum frame per burst, one frame and 64 KiB per second. */
function floorLimits(l) {
  return { msgPerS: Math.max(1, l.msgPerS), msgBurst: Math.max(2, l.msgBurst), bytesPerS: Math.max(64 * 1024, l.bytesPerS), burstBytes: Math.max(256 * 1024, l.burstBytes) };
}

export function resolveHc(env = process.env) {
  const bin = (env.HERDGATE_HC_BIN ?? "").trim();
  if (bin && existsSync(bin)) return bin;
  const local = join(homedir(), ".local", "bin", "hc");
  if (existsSync(local)) return local;
  return existsSync("/usr/bin/hc") ? "/usr/bin/hc" : "hc";
}


/** Extract `hc <verb>` from herdr-core's known machine-add probes (null = not one). */
export function translateBootstrap(cmd) {
  const posix = cmd.match(/exec "\$p"\s+([^'"\n]+?)['"]?\s*$/);
  if (posix) {
    const args = posix[1].trim();
    // Strict whitelist: flags, words, equals — never shell metacharacters.
    if (/^[-a-z0-9][-a-z0-9 =]*$/i.test(args)) return `hc ${args}`;
  }
  const win = cmd.match(/herdr-core\.exe\)?\s+\(?([a-z][a-z0-9-]*)\)/);
  if (win) return `hc ${win[1]}`;
  return null;
}

// The Mobile opt-in only maps fixed probes to argv, never to a shell.
const winCore = String.raw`.\AppData\Local\Programs\herdr-core\herdr-core.exe`;
const coreWinConnect = `cmd /d /c "if exist ${winCore} (${winCore} connect) else (echo herdr-core is not installed here 1>&2 & exit /b 127)"`;
const corePosixConnect = `sh -c 'p=$(command -v herdr-core) || p=$HOME/.local/bin/herdr-core; [ -x "$p" ] || { echo "herdr-core is not installed here" >&2; exit 127; }; exec "$p" connect'`;
const mobileCoreArgs = new Map([
  ["connect", ["connect"]],
  ["connect --json", ["connect", "--json"]],
  ["--version", ["--version"]],
  ["-V", ["-V"]],
  ["server status", ["server", "status"]],
  ["server status --json", ["server", "status", "--json"]],
]);
function translateMobileCore(cmd) {
  if (cmd === coreWinConnect || cmd === corePosixConnect) return ["connect"];
  // Older phone builds send the adapter script path verbatim:
  //   hc <path>\mobile-tui-core.mjs --interactive connect
  // The path is identification only — never spawned. Recognize it (quoted or
  // bare), drop it, and map the verb through the same fixed whitelist, so a
  // phone that has not updated yet still attaches instead of falling through
  // to hc.exe with an unrecognized subcommand (live on the laptop 2026-11-23).
  const viaScript = cmd.match(/^(?:hc|herdr-core)(?:\.exe)?\s+(?:"([^"]*mobile-tui-core\.mjs)"|([^\s"]*mobile-tui-core\.mjs))\s+(?:--interactive\s+)?(.+)$/);
  if (viaScript) return mobileCoreArgs.get(viaScript[3]) ?? null;
  const match = cmd.match(/^(?:hc|herdr-core)(?:\.exe)?[ \t]+(.+)$/);
  return match ? mobileCoreArgs.get(match[1]) ?? null : null;
}

export { translateMobileCore };

export function createSshBridge({ send, scopeOf, log = () => {}, resolve = resolveHc, resolveHerdrBin = resolveHerdr, session = process.env.HERDGATE_HERDR_SESSION || process.env.HERDR_SESSION || "default", platform = process.platform, tuiOnly = false, mobileHcBin = null, mobileTuiAdapter = null, trustedReadCore = null, spawnImpl = spawn, limits: initialLimits = null, queuePauseChars = QUEUE_PAUSE_CHARS }) {
  const channels = new Map();
  const key = (device, ch) => `${device}:${ch}`;

  // ---- the pacer: one queue for the whole host, drained inside the gate's stream budget ----
  // Every frame a channel produces — its data, then its `ssh.closed` — waits here in order. Two
  // lanes keep each channel's order intact while another channel's small frames (a keystroke
  // echo) go ahead of a channel that is carrying an image. Past `queuePauseChars` the host stops
  // reading its children (their pipes fill, they block) and resumes at a quarter of it. A channel
  // the gate holds (`ssh.flow`: its device stopped reading) waits here too, child unread, until
  // the gate releases it.
  let limits = floorLimits(sshStreamLimits(initialLimits) ?? LEGACY_SSH_LIMITS);
  let pauseChars = queuePauseChars;
  const small = [];
  const bulk = [];
  const bulkChannels = new Set();
  let queuedChars = 0;
  let msgDebt = 0; // frames, decaying at limits.msgPerS
  let byteDebt = 0; // chars, decaying at limits.bytesPerS
  let debtAt = Date.now();
  let drainTimer = null;
  let childrenPaused = false;

  const setChildrenPaused = (paused) => {
    if (childrenPaused === paused) return;
    childrenPaused = paused;
    for (const c of channels.values()) {
      const out = c.proc?.stdout;
      if (!out) continue;
      if (paused) out.pause();
      else if (!c.flowPaused) out.resume(); // a channel the gate holds stays held
    }
  };

  // The first frame either lane may send: a channel the gate holds (`ssh.flow`) waits where it is.
  const next = (lane) => {
    for (let i = 0; i < lane.length; i++) if (!lane[i].c.flowPaused) return i;
    return -1;
  };

  const drain = () => {
    drainTimer = null;
    const now = Date.now();
    const idle = Math.max(0, now - debtAt) / 1000;
    debtAt = now;
    msgDebt = Math.max(0, msgDebt - idle * limits.msgPerS);
    byteDebt = Math.max(0, byteDebt - idle * limits.bytesPerS);
    for (;;) {
      const lane = small.length && next(small) >= 0 ? small : bulk;
      const idx = next(lane);
      if (idx < 0) break;
      const frame = lane[idx];
      if (msgDebt + 1 > limits.msgBurst || byteDebt + frame.chars > limits.burstBytes) break;
      lane.splice(idx, 1);
      if (lane === bulk && --frame.c.bulkQueued === 0) bulkChannels.delete(frame.c);
      msgDebt += 1;
      byteDebt += frame.chars;
      queuedChars -= frame.chars;
      frame.c.queued -= 1;
      send(frame.c.device, frame.payload);
      retire(frame.c);
    }
    if (childrenPaused && queuedChars <= pauseChars / 4) setChildrenPaused(false);
    const lane = small.length && next(small) >= 0 ? small : bulk;
    const idx = next(lane);
    if (idx < 0) return; // nothing to send: empty, or every frame belongs to a held channel
    // When the head may go: both debts must decay far enough. One millisecond keeps us off the boundary.
    const head = lane[idx];
    const waitMs = Math.max(0, Math.max((msgDebt + 1 - limits.msgBurst) / limits.msgPerS, (byteDebt + head.chars - limits.burstBytes) / limits.bytesPerS) * 1000);
    drainTimer = setTimeout(drain, Math.max(1, Math.ceil(waitMs) + 1));
    drainTimer.unref?.();
  };

  const enqueue = (c, payload) => {
    const frame = { c, payload, chars: frameChars(payload) };
    c.queued = (c.queued ?? 0) + 1;
    const lane = bulkChannels.has(c) || frame.chars > BULK_CHARS ? bulk : small;
    if (lane === bulk) {
      bulkChannels.add(c);
      c.bulkQueued = (c.bulkQueued ?? 0) + 1;
    }
    lane.push(frame);
    queuedChars += frame.chars;
    if (queuedChars >= pauseChars) setChildrenPaused(true);
    if (drainTimer) {
      clearTimeout(drainTimer);
      drainTimer = null;
    }
    drain();
  };

  /** Forget the queued frames of channels `gone(c)` selects; nothing of them leaves afterwards. */
  /** A closed channel leaves the map only once its last queued frame is gone. Until then the gate's
   *  `ssh.flow` still finds it: a channel the gate held when its child exited kept its final frames
   *  waiting for a release that, with the channel already deleted, never came (a terminal that stayed
   *  open after its last byte — seen as a 1-in-3 hang of tunnel-slow-reader's edge road, 2026-12-20). */
  const retire = (c) => {
    if (c.closed && (c.queued ?? 0) <= 0) channels.delete(key(c.device, c.ch));
  };
  const dropQueued = (gone) => {
    for (const lane of [small, bulk]) {
      for (let i = lane.length - 1; i >= 0; i--) {
        if (!gone(lane[i].c)) continue;
        const [frame] = lane.splice(i, 1);
        queuedChars -= frame.chars;
        frame.c.queued -= 1;
        if (lane === bulk) frame.c.bulkQueued -= 1;
        retire(frame.c);
      }
    }
    for (const c of bulkChannels) if ((c.bulkQueued ?? 0) <= 0) bulkChannels.delete(c);
    if (!small.length && !bulk.length && drainTimer) {
      clearTimeout(drainTimer);
      drainTimer = null;
    }
    if (childrenPaused && queuedChars <= pauseChars / 4) setChildrenPaused(false);
  };

  const sendOut = (c, final, code, reason) => {
    if (c.outBuf.length > 0) {
      // Raw bytes: the publisher's `send` frames them binary on a negotiated socket, base64 otherwise (#06).
      enqueue(c, { op: "ssh.data", ch: c.ch, bytes: c.outBuf });
      c.outBuf = Buffer.alloc(0);
    }
    if (final) {
      enqueue(c, { op: "ssh.closed", ch: c.ch, ...(code !== undefined ? { code } : {}), ...(reason ? { reason } : {}) });
    }
  };
  const scheduleFlush = (c) => {
    if (c.flushTimer) return;
    c.flushTimer = setTimeout(() => {
      c.flushTimer = null;
      if (c.closed || !c.outBuf.length) return;
      sendOut(c, false);
      // On a busy interactive channel keep batching subsequent chunks. After
      // an idle period, the next response can leave without the batch delay.
      if (c.lowLatency) scheduleFlush(c);
    }, FLUSH_MS);
    c.flushTimer.unref?.();
  };

  const refuseCall = (c, id, method) => {
    const err = JSON.stringify({
      jsonrpc: "2.0",
      id: id ?? null,
      error: { code: -32600, message: `herdgate: "${method}" needs the act scope (this device is read-only)`, data: { kind: "forbidden", method } },
    });
    c.outBuf = Buffer.concat([c.outBuf, Buffer.from(err + "\n")]);
    scheduleFlush(c);
  };

  const feed = (c, buf) => {
    if (c.closed || !c.proc?.stdin?.writable) return;
    if (c.proc.stdin.writableLength + buf.length > 1024 * 1024) return kill(c, "input queue limit");
    if (c.scope === "act" || c.trustedReadCore) return void c.proc.stdin.write(buf);
    c.inBuf = Buffer.concat([c.inBuf, buf]);
    if (c.inBuf.length > 1024 * 1024) return kill(c, "input line too long");
    for (;;) {
      const nl = c.inBuf.indexOf(0x0a);
      if (nl < 0) break;
      const line = c.inBuf.subarray(0, nl);
      c.inBuf = c.inBuf.subarray(nl + 1);
      const text = line.toString("utf8").trim();
      if (!text) continue;
      let msg = null;
      try {
        msg = JSON.parse(text);
      } catch {
        msg = null;
      }
      if (!msg || typeof msg !== "object" || typeof msg.method !== "string") {
        c.malformed += 1;
        if (c.malformed > MAX_MALFORMED) {
          log(`ssh: ${c.device}/${c.ch} cut off after ${c.malformed} malformed lines`);
          kill(c, "too much malformed input");
          return;
        }
        continue;
      }
      const { method } = msg;
      if (method === "hello" && msg.params && typeof msg.params === "object" && msg.params.framed === true) {
        msg.params.framed = false; // live terminals are write streams; read stays plain
        log(`ssh: ${c.device}/${c.ch} hello framed:true downgraded (read scope)`);
      }
      if (!READ_METHODS.has(method)) {
        refuseCall(c, msg.id, method);
        continue;
      }
      c.proc.stdin.write(JSON.stringify(msg) + "\n");
    }
  };

  const kill = (c, reason) => {
    c.closed = true;
    if (c.flushTimer) clearTimeout(c.flushTimer);
    if (c.deadline) clearTimeout(c.deadline);
    c.proc?.kill("SIGKILL");
    sendOut(c, true, 130, reason);
    retire(c);
  };

  const start = (device, ch, scope, bin, args, tui = false, closeStdin = false, mobile = false) => {
    const ownScript = bin === process.execPath;
    const env = ownScript
      ? { ...process.env, HERDR_SESSION: session }
      : herdrChildEnv(process.env, tui ? { HERDR_SESSION: session } : {});
    if (ownScript) {
      delete env.HERDGATE_ROOM_TOKEN;
      delete env.HERDGATE_ACCOUNT_TOKEN;
      delete env.HERDGATE_BRIDGE_TOKEN;
    }
    let proc;
    try {
      proc = spawnImpl(bin, args, { stdio: ["pipe", "pipe", "pipe"], shell: false, windowsHide: true, env });
    } catch (e) {
      send(device, { op: "ssh.denied", ch, reason: `could not start bridged process: ${e.message}` });
      return;
    }
    // Only the dedicated local read-only adapter may parse framed read RPC itself.
    const trusted = !tui && scope === "read" && (trustedReadCore === bin || mobile);
    const lowLatency = mobile && scope === "act" && args.includes("connect");
    const c = { device, ch, scope, proc, trustedReadCore: trusted, lowLatency, inBuf: Buffer.alloc(0), outBuf: Buffer.alloc(0), flushTimer: null, malformed: 0, closed: false };
    channels.set(key(device, ch), c);
    const onData = (chunk) => {
      c.outBuf = c.outBuf.length ? Buffer.concat([c.outBuf, chunk]) : chunk;
      if (c.lowLatency && !c.flushTimer) {
        sendOut(c, false);
        scheduleFlush(c);
      } else if (c.outBuf.length >= FLUSH_BYTES) sendOut(c, false);
      else scheduleFlush(c);
    };
    proc.stdout?.on("data", onData);
    if (childrenPaused) proc.stdout?.pause();
    if (tui || trusted) {
      if (tui) send(device, { op: "ssh.data", ch, bytes: Buffer.from(MARKER) });
      proc.stderr?.on("data", (buf) => {
        if (!c.closed) enqueue(c, { op: "ssh.data", ch, stderr: true, bytes: buf });
      });
    } else {
      proc.stderr?.on("data", onData);
    }
    proc.stdin?.on("error", () => { /* child exited before consuming all input */ });
    if (closeStdin) proc.stdin?.end();
    if (closeStdin && !args.includes("remote-client-bridge")) {
      c.deadline = setTimeout(() => kill(c, "Herdr probe timed out"), 8000);
      c.deadline.unref();
    }
    proc.on("error", (e) => {
      if (c.closed) return;
      const enoent = e.code === "ENOENT";
      log(`ssh: spawn failed for ${device}/${ch}: ${e.message}`);
      channels.delete(key(device, ch));
      c.closed = true;
      if (c.flushTimer) clearTimeout(c.flushTimer);
      if (c.deadline) clearTimeout(c.deadline);
      send(device, { op: "ssh.denied", ch, reason: enoent ? `${tui ? "Herdr" : "herdr-core (hc)"} was not found on this host` : `could not start bridged process: ${e.message}` });
    });
    proc.on("close", (code, signal) => {
      if (c.closed) return;
      c.closed = true;
      if (c.flushTimer) clearTimeout(c.flushTimer);
      if (c.deadline) clearTimeout(c.deadline);
      sendOut(c, true, code ?? (signal ? 130 : 1), signal ? `terminated by ${signal}` : undefined);
      retire(c);
    });
    log(`ssh: ${device}/${ch} → ${tui ? "herdr " : "hc "}${args.join(" ")} (${scope})`);
  };

  const handleTui = (device, ch, scope, bin, result) => {
    if (result.reply !== undefined) {
      if (result.reply) send(device, { op: "ssh.data", ch, bytes: Buffer.from(result.reply) });
      send(device, { op: "ssh.closed", ch, code: result.code ?? 0 });
    } else {
      start(device, ch, scope, bin, result.args, true, result.closeStdin);
    }
  };

  return {
    handle(device, payload) {
      if (typeof payload !== "object" || payload === null) return false;
      const op = payload.op;
      if (typeof op !== "string" || !op.startsWith("ssh.")) return false;
      const ch = typeof payload.ch === "string" ? payload.ch : "";

      if (op === "ssh.flow") {
        // The gate holds a channel whose device stopped reading (its SSH window is shut) and releases
        // it when the device catches up: stop reading the child meanwhile, keep its queued frames,
        // let other channels pass. A publisher that predates this never sees the frame; one that
        // ignores it costs the gate memory, bounded by the gate's own backlog cap.
        const c = channels.get(key(device, ch));
        if (!c) return true;
        c.flowPaused = payload.paused === true;
        const out = c.proc?.stdout;
        if (out) {
          if (c.flowPaused) out.pause();
          else if (!childrenPaused) out.resume();
        }
        // The release is for the queued frames as much as for the child: a channel whose child is gone
        // (its final frames are in a lane) is released here too, or they would never leave.
        if (!c.flowPaused) {
          if (drainTimer) {
            clearTimeout(drainTimer);
            drainTimer = null;
          }
          drain();
        }
        return true;
      }

      if (op === "ssh.open") {
        const scope = scopeOf(device);
        if (!scope) {
          send(device, { op: "ssh.denied", ch, reason: "this device is not paired to this room" });
          return true;
        }
        const cmd = typeof payload.cmd === "string" ? payload.cmd.trim() : "";
        if (!ch || channels.has(key(device, ch))) return true;
        if (scope === "act") {
          const bin = resolveHerdrBin();
          const result = translateHerdr(cmd, { bin, session, os: platform });
          const script = bin && cmd === "/bin/sh -s";
          if (result || script) {
            send(device, { op: "ssh.granted", ch, scope });
            if (result) {
              handleTui(device, ch, scope, bin, result);
            } else {
              const c = { device, ch, scope, bin, script: Buffer.alloc(0), outBuf: Buffer.alloc(0), closed: false };
              channels.set(key(device, ch), c);
              c.deadline = setTimeout(() => kill(c, "Herdr probe stdin timed out"), 8000);
              c.deadline.unref();
            }
            return true;
          }
        }
        // herdr-core's `machine add` probes with shell wrappers that locate a binary
        // named `herdr-core` and `exec` it. We never run shell lines: translate the
        // KNOWN templates to `hc <verb>`; anything else shell-shaped is refused below.
        const bootstrap = cmd.includes("herdr-core") ? translateBootstrap(cmd) : null;
        const parts = (bootstrap ?? cmd).split(/\s+/).filter(Boolean);
        if (parts.length > 0 && parts[0] === "exit" && (parts.length === 1 || parts[1] === "0")) {
          // SSH clients end probe sessions with `exit` — acknowledge and close clean.
          send(device, { op: "ssh.granted", ch, scope });
          send(device, { op: "ssh.closed", ch, code: 0 });
          return true;
        }
        if (tuiOnly && mobileTuiAdapter?.device === device) {
          const args = translateMobileCore(cmd);
          if (args && scope === (mobileTuiAdapter.scope ?? "read")) {
            send(device, { op: "ssh.granted", ch, scope });
            const mode = scope === "act" ? ["--interactive"] : [];
            start(device, ch, scope, process.execPath, [mobileTuiAdapter.script, ...mode, ...args], false, false, true);
            return true;
          }
        }
        if (tuiOnly && platform === "win32" && mobileHcBin && scope === "act") {
          const args = translateMobileCore(cmd);
          if (args) {
            send(device, { op: "ssh.granted", ch, scope });
            start(device, ch, scope, mobileHcBin, args);
            return true;
          }
        }
        if (tuiOnly || parts.length === 0 || parts[0] !== "hc") {
          send(device, { op: "ssh.denied", ch, reason: scope === "read" ? "this command is not available to read devices" : "not a supported Herdr or herdr-core command" });
          return true;
        }
        const verb = hcVerb(parts);
        if (!HC_ARGV[scope].includes(verb)) {
          log(`ssh: ${device}/${ch} denied: hc ${verb || "(no verb)"} (${scope})`);
          send(device, { op: "ssh.denied", ch, reason: scope === "read" ? "this command is not available to read devices" : "not a supported Herdr or herdr-core command" });
          return true;
        }
        send(device, { op: "ssh.granted", ch, scope });
        start(device, ch, scope, resolve() ?? "hc", parts.slice(1));
        return true;
      }

      if (op === "ssh.data") {
        const c = channels.get(key(device, ch));
        if (!c) return true;
        if (scopeOf(device) !== c.scope) {
          kill(c, "device permission changed");
          return true;
        }
        // gate-data-plane #07: a `ssh.data` past the budget (400 000 base64 characters, or 192 KiB raw on
        // the binary path of #06) is answered and logged, and the channel closes with the reason — it
        // used to be dropped in silence.
        const b64 = typeof payload.b64 === "string" ? payload.b64 : "";
        const buf = sshDataBytes(payload) ?? Buffer.alloc(0);
        if (b64.length > SSH_DATA_B64_MAX || buf.length > SSH_DATA_BYTES_MAX) {
          log(`ssh: ${device}/${ch} closed: frame too large from the device (${b64 ? `${b64.length} chars` : `${buf.length} bytes`})`);
          send(device, { op: "ssh.error", ch, reason: "frame too large" });
          kill(c, "frame too large");
          return true;
        }
        if (c.script) {
          if (c.script.length + buf.length > 8192) kill(c, "Herdr probe stdin limit");
          else c.script = Buffer.concat([c.script, buf]);
        } else {
          feed(c, buf);
        }
        return true;
      }

      if (op === "ssh.eof") {
        const c = channels.get(key(device, ch));
        if (!c) return true;
        if (c.script) {
          clearTimeout(c.deadline);
          channels.delete(key(device, ch));
          const result = scopeOf(device) === "act" && translateHerdr(c.script.toString("utf8"), { bin: c.bin, session, stdin: true, os: platform });
          if (result) {
            handleTui(device, ch, c.scope, c.bin, result);
          } else {
            log(`ssh: ${device}/${ch} rejected Herdr stdin probe (${c.script.length} bytes)`);
            const bytes = Buffer.from("herdgate: unsupported Herdr probe or device permission changed; no shell executed\n");
            send(device, { op: "ssh.data", ch, bytes, stderr: true });
            send(device, { op: "ssh.closed", ch, code: 111 });
          }
        } else if (c.proc?.stdin?.writable) {
          c.proc.stdin.end();
        }
        return true;
      }

      if (op === "ssh.close") {
        const c = channels.get(key(device, ch));
        if (!c) return true;
        if (c.closed) {
          // Already closing (its child exited under a hold): its waiting frames are for a channel the
          // device no longer wants — drop them and let it go.
          dropQueued((q) => q === c);
          channels.delete(key(device, ch));
          return true;
        }
        c.closed = true;
        if (c.flushTimer) clearTimeout(c.flushTimer);
        if (c.deadline) clearTimeout(c.deadline);
        c.proc?.kill("SIGTERM");
        sendOut(c, true, 0, "closed by the device");
        retire(c);
        return true;
      }

      return false;
    },
    dropDevice(device) {
      for (const [k, c] of [...channels]) {
        if (c.device === device) {
          c.closed = true;
          if (c.flushTimer) clearTimeout(c.flushTimer);
          if (c.deadline) clearTimeout(c.deadline);
          c.proc?.kill("SIGTERM");
          channels.delete(k);
        }
      }
      dropQueued((c) => c.device === device);
    },
    closeAll() {
      for (const [, c] of [...channels]) {
        c.closed = true;
        if (c.flushTimer) clearTimeout(c.flushTimer);
        if (c.deadline) clearTimeout(c.deadline);
        c.proc?.kill("SIGTERM");
      }
      channels.clear();
      dropQueued(() => true);
    },
    /** A gate that publishes a stream budget (agent `hello` → `limits.ssh`): pace inside it, at
     * LIMITS_HEADROOM. Numbers that do not make a budget change nothing and answer false. */
    setLimits(next) {
      const parsed = sshStreamLimits(next);
      if (!parsed) return false;
      limits = floorLimits(Object.fromEntries(Object.entries(parsed).map(([field, n]) => [field, n * LIMITS_HEADROOM])));
      if (drainTimer) {
        clearTimeout(drainTimer);
        drainTimer = null;
      }
      drain();
      return true;
    },
    /** The budget in force (for logs and tests). */
    get limits() {
      return { ...limits };
    },
  };
}
