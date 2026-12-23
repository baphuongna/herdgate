import { cpSync, mkdirSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import readline from "node:readline";
import { join, dirname } from "node:path";
import { homedir, hostname } from "node:os";
import { spawnSync } from "node:child_process";
import { listClouds, resolveCloud } from "../../bin/cloud-config.mjs";
import { ROOT, arg } from "./cli-context.mjs";

// ---- connect: this machine as a CONTROLLER of machines already in the herd ----
//
// `pair`/`setup` publish this machine's own TUI; `connect` is the other
// direction in one command: pair this machine as a device into other machines'
// rooms, register one SSH key per cloud, and write the matching ~/.ssh/config
// Host blocks. The owner token is asked for once on a hidden prompt and never
// stored — afterwards this machine holds only per-device SSH keys, each
// independently revocable from the PWA roster.

const connectUsage = "usage: herdgate connect [--cloud <name>] [--room <id|name>]... [--scope read|act] [--name <label>]";

function repeatArg(name) {
  const out = [];
  for (let i = 2; i < process.argv.length - 1; i++) {
    if (process.argv[i] === `--${name}` && process.argv[i + 1]) out.push(process.argv[i + 1]);
  }
  return out;
}

/** Hidden prompt on a terminal; plain stdin read when piped. Never a flag/env value. */
function promptSecret(question) {
  return new Promise((resolve, reject) => {
    let rl;
    try { rl = readline.createInterface({ input: process.stdin, output: process.stdout }); }
    catch (e) { return reject(e); }
    process.stdout.write(question);
    if (process.stdout.isTTY) rl._writeToOutput = () => {};
    rl.question("", (answer) => { try { rl.close(); } catch { /* already gone */ } resolve(answer.trim()); });
  });
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** POSIX single-quoting: safe to paste into sh/bash for any label bytes
 *  (JSON quoting leaves $ and ` live inside double quotes). */
const shellQuote = (s) => `'${String(s).replaceAll("'", "'\\''")}'`;

function gateWs(origin) {
  const url = origin.replace(/^http/, "ws") + "/v1/device/ws";
  const ws = new WebSocket(url);
  const opened = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`cannot reach ${url} in time`)), 8_000);
    ws.addEventListener("open", () => { clearTimeout(timer); resolve(); }, { once: true });
    ws.addEventListener("error", () => { clearTimeout(timer); reject(new Error(`cannot reach ${url}`)); }, { once: true });
  });
  return { ws, opened };
}

function gateNext(ws, wanted, timeoutMs = 70_000) {
  const want = Array.isArray(wanted) ? wanted : [wanted];
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => done(new Error(`the gate did not answer (${want.join("/")}) in time`)), timeoutMs);
    const onMessage = (ev) => {
      let m;
      try { m = JSON.parse(String(ev.data)); } catch { return; }
      if (m.t === "error") return done(new Error(`the gate refused: ${m.message ?? m.code}`));
      if (want.includes(m.t)) done(null, m);
    };
    const onClose = () => done(new Error("the gate closed the connection"));
    function done(err, m) {
      clearTimeout(timer);
      ws.removeEventListener("message", onMessage);
      ws.removeEventListener("close", onClose);
      if (err) reject(err);
      else resolve(m);
    }
    ws.addEventListener("message", onMessage);
    ws.addEventListener("close", onClose);
  });
}

/** The one shape a fingerprint is written in (gate-identity 02): `ssh-keygen -l`'s. */
const FINGERPRINT = /^SHA256:[A-Za-z0-9+/]{43}$/;

/** Replace (or add) this room's managed block; returns the previous alias if any.
 *  `gateHostKeyFp` is the gate's SSH host key as the gate itself said it in its hello: it goes under the
 *  Host line as a comment, where an owner reads it before ssh asks them to pin the same key. */
function upsertSshBlock({ sshConfig, cloudKey, roomId, alias, deviceId, keyFile, viaPath, origin, gateHostKeyFp }) {
  const begin = `# herdgate connect:begin ${cloudKey} ${roomId}`;
  const end = `# herdgate connect:end ${cloudKey} ${roomId}`;
  let text = existsSync(sshConfig) ? readFileSync(sshConfig, "utf8") : "";
  let previousAlias = null;
  text = text.replace(new RegExp(`${escapeRe(begin)}\\n([\\s\\S]*?)${escapeRe(end)}\\n?`, "g"), (_all, body) => {
    const hit = body.match(/^Host\s+(\\S+)/m);
    if (hit) previousAlias = hit[1];
    return "";
  });
  const taken = new Set((text.match(/^Host\s+(\\S+)/gm) ?? []).map((l) => l.replace(/^Host\s+/, "").split(/\\s+/)[0]));
  let chosen = previousAlias && !taken.has(previousAlias) ? previousAlias : alias;
  let n = 2;
  while (taken.has(chosen)) chosen = `${alias}-${n++}`;
  const block = [
    `Host ${chosen}`,
    `  # herdgate: gate host key ${gateHostKeyFp ?? "(this gate did not say)"} - what ssh asks to pin on the first connection`,
    `  HostName ${chosen}`,
    `  User ${deviceId}`,
    `  IdentityFile ${keyFile}`,
    `  HostKeyAlias herdgate-${cloudKey}`,
    `  ProxyCommand node ${viaPath} --tunnel --gate ${origin}`,
  ].join("\n");
  const trimmed = text.replace(/\n*$/, "");
  mkdirSync(dirname(sshConfig), { recursive: true, mode: 0o700 });
  writeFileSync(sshConfig, `${trimmed ? trimmed + "\n\n" : ""}${begin}\n${block}\n${end}\n`, { mode: 0o600 });
  return chosen;
}

async function connectController() {
  const clouds = listClouds();
  const cloudInput = arg("cloud") ?? (clouds.length === 1 ? clouds[0][0] : null);
  if (!cloudInput) throw new Error(`${connectUsage}\n  no --cloud given and ${clouds.length} clouds configured; see herdgate cloud list`);
  const origin = resolveCloud(cloudInput);
  const cloudKey = (/^[a-z0-9][a-z0-9_-]{0,31}$/.test(cloudInput) ? cloudInput : new URL(origin).hostname)
    .toLowerCase().replace(/[^a-z0-9-]+/g, "-");
  const scope = arg("scope") ?? "read";
  if (scope !== "read" && scope !== "act") throw new Error("--scope must be read or act");
  const deviceName = (arg("name") ?? hostname()).slice(0, 64);

  const token = await promptSecret(`Owner token for ${origin} (hidden, not stored): `);
  if (!token) throw new Error("an owner token is required to pair this machine");

  const { ws, opened } = gateWs(origin);
  await opened;
  try {
    ws.send(JSON.stringify({ v: 1, t: "hello", accountToken: token }));
    const hello = await gateNext(ws, "hello", 10_000);
    const agents = Array.isArray(hello.agents) ? hello.agents : [];
    const gateHostKeyFp = typeof hello.sshHostKeyFp === "string" && FINGERPRINT.test(hello.sshHostKeyFp) ? hello.sshHostKeyFp : null;
    if (!agents.length) throw new Error("this account has no machines to manage yet; pair a host first (herdgate pair)");

    const wanted = repeatArg("room");
    const rooms = [];
    if (wanted.length) {
      for (const w of wanted) {
        const hit = agents.find((a) => a.roomId === w || String(a.name ?? "").toLowerCase() === w.toLowerCase());
        if (!hit) throw new Error(`no machine matches --room '${w}'; available: ${agents.map((a) => `${a.name} (${a.roomId})`).join(", ")}`);
        if (!rooms.includes(hit)) rooms.push(hit);
      }
    } else if (process.stdin.isTTY) {
      console.log("Machines in this herd:");
      agents.forEach((a, i) => console.log(`  ${i + 1}. ${a.name} (${a.roomId})${a.online ? "" : " — host offline"}`));
      const answer = await new Promise((resolve) => {
        const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
        rl.question("Connect to (numbers or names, comma-separated): ", (a) => { rl.close(); resolve(a); });
      });
      for (const part of answer.split(/[\s,]+/).filter(Boolean)) {
        const n = Number(part);
        const hit = (Number.isInteger(n) && n >= 1 && n <= agents.length) ? agents[n - 1]
          : agents.find((a) => a.roomId === part || String(a.name ?? "").toLowerCase() === part.toLowerCase());
        if (!hit) throw new Error(`nothing selected matches '${part}'`);
        if (!rooms.includes(hit)) rooms.push(hit);
      }
      if (!rooms.length) throw new Error("no machine selected");
    } else {
      throw new Error(`${connectUsage}\n  stdin is not a terminal; pass --room per machine`);
    }

    // One key per cloud on this machine. The same public key may serve several
    // devices (like the phone app does); each device stays independently revocable.
    const sshDir = join(homedir(), ".ssh");
    mkdirSync(sshDir, { recursive: true, mode: 0o700 });
    const keyFile = join(sshDir, `herdgate_${cloudKey}`);
    if (!existsSync(keyFile)) {
      const r = spawnSync("ssh-keygen", ["-t", "ed25519", "-N", "", "-q", "-f", keyFile], { shell: false, windowsHide: true });
      if (r.status !== 0) throw new Error(`could not create ${keyFile} with ssh-keygen; create an ed25519 key there and re-run`);
    }
    const pubKey = readFileSync(`${keyFile}.pub`, "utf8").trim();

    // The --via transport ships with this package; keep a copy beside the key.
    const viaPath = join(sshDir, `herdgate-via-${cloudKey}.mjs`);
    cpSync(join(ROOT, "templates", "herdgate-via.mjs"), viaPath);
    if (/\s/.test(viaPath)) {
      console.error(`herdgate: warning: ${viaPath} contains spaces; OpenSSH's ProxyCommand cannot quote it — move the profile or configure Host manually`);
    }

    const sshConfig = join(sshDir, "config");
    const results = [];
    for (const room of rooms) {
      ws.send(JSON.stringify({ v: 1, t: "pair.begin", roomId: room.roomId, scope, name: `${deviceName} (cli)` }));
      const answer = await gateNext(ws, ["pair.granted", "pair.denied"], 70_000);
      if (answer.t === "pair.denied") throw new Error(`pairing with ${room.name} was denied: ${answer.reason ?? "denied"}`);
      const deviceId = answer.device?.id;
      const deviceSecret = answer.deviceSecret;
      if (!deviceId || !deviceSecret) throw new Error("the gate granted the pair without device credentials");
      const res = await fetch(`${origin}/v1/device/sshkey`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ device: deviceId, deviceSecret, pubkey: pubKey }),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok || out.ok !== true) throw new Error(`registering the SSH key for ${room.name} failed (HTTP ${res.status})`);
      const base = String(room.name || room.roomId).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "herd";
      const alias = upsertSshBlock({ sshConfig, cloudKey, roomId: room.roomId, alias: base, deviceId, keyFile, viaPath, origin, gateHostKeyFp });
      results.push({ room, alias, deviceId, fp: out.fp });
    }
    console.log(`paired this machine with ${results.length} machine(s) on ${origin} (scope ${scope}):`);
    for (const r of results) {
      console.log(`  ${r.room.name} → ssh host '${r.alias}' (device ${r.deviceId}, key ${r.fp})`);
      console.log(`    herdr machine add ${r.alias} --label ${shellQuote(r.room.name)} --remote-session default`);
    }
    if (gateHostKeyFp) console.log(`  gate host key ${gateHostKeyFp} - the first ssh connection pins it; compare it with the gate's admin page or \`herdgate status\` on a host`);
    console.log("The owner token and device secrets were not stored. The first ssh connection pins the gate's host key.");
    console.log("If this machine was connected before, revoke its previous device in the PWA roster.");
  } finally {
    try { ws.close(); } catch { /* already gone */ }
  }
  process.exit(0);
}

export function run() {
  return connectController();
}
