// Scratch experiments against a throwaway gate started in this process (ephemeral ports, in-memory state).
// Nothing here touches the production unit, its state file or its ports.
import { createRequire } from "node:module";
import { request as http } from "node:http";
import { createServer } from "node:net";
const require = createRequire("/home/bom/source/herdgate/package.json");
const { WebSocket } = require("ws");
const { Client } = require("ssh2");
const { startCloud } = await import("/home/bom/source/herdgate/src/cloud/gateway.ts");

globalThis.__t0 = Date.now();
const mark = (s) => console.error(`[${((Date.now() - globalThis.__t0) / 1000).toFixed(1)}s] ${s}`);
setTimeout(() => { console.error("WATCHDOG: still running — probable hang"); process.exit(3); }, 110000).unref();

const TOKEN = "scratch-" + Math.random().toString(36).slice(2);
const logs = [];
const mk = (extra = {}) => startCloud({
  accounts: [{ id: "a_owner", name: "owner", token: TOKEN }],
  port: 0, bind: "127.0.0.1", ssh: { port: 0, bind: "127.0.0.1" }, trustedProxy: true, realIpHeader: "CF-Connecting-IP",
  log: (l) => logs.push(l), ...extra,
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const openWs = (port, path, ip) => new Promise((res, rej) => {
  const ws = new WebSocket(`ws://127.0.0.1:${port}${path}`, { headers: ip ? { "cf-connecting-ip": ip } : {}, handshakeTimeout: 4000 });
  ws.on("error", () => {});
  ws.once("open", () => res(ws));
  ws.once("error", (e) => rej(Object.assign(e, { unexpected: true })));
  ws.once("unexpected-response", (_r, r) => rej(Object.assign(new Error("HTTP " + r.statusCode), { status: r.statusCode })));
});
const httpReq = (port, method, path, ip, body, auth) => new Promise((res, rej) => {
  const data = body ? JSON.stringify(body) : null;
  const r = http({ host: "127.0.0.1", port, method, path, headers: { ...(ip ? { "cf-connecting-ip": ip } : {}), ...(auth ? { authorization: "Bearer " + auth } : {}), ...(data ? { "content-type": "application/json", "content-length": Buffer.byteLength(data) } : {}) } }, (x) => { let s = ""; x.on("data", (d) => (s += d)); x.on("end", () => res({ status: x.statusCode, json: s && s[0] === "{" ? JSON.parse(s) : null })); });
  r.on("error", rej); if (data) r.write(data); r.end();
});
/** One SSH authentication attempt over /v1/ssh/ws, the way the TCP edge does it: a local TCP shim in front of one tunnel. */
const sshAttempt = (port, ip, username, password) => new Promise(async (res) => {
  const conns = new Set();
  const shim = createServer({ pauseOnConnect: true }, (sock) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/v1/ssh/ws`, { headers: { "cf-connecting-ip": ip }, handshakeTimeout: 4000 });
    conns.add(ws); conns.add(sock);
    ws.on("error", () => sock.destroy()); ws.on("close", () => sock.destroy());
    sock.on("error", () => ws.terminate()); sock.on("close", () => ws.terminate());
    ws.on("open", () => sock.resume());
    ws.on("message", (d, bin) => { if (bin) sock.write(Buffer.from(d)); });
    sock.on("data", (d) => { if (ws.readyState === WebSocket.OPEN) ws.send(d, { binary: true }); });
  });
  await new Promise((r) => shim.listen(0, "127.0.0.1", r));
  const c = new Client();
  const done = (r) => { try { c.end(); } catch {} for (const x of conns) { try { x.terminate ? x.terminate() : x.destroy(); } catch {} } shim.close(() => {}); res(r); };
  const t = setTimeout(() => done({ ok: false, why: "timeout" }), 9000);
  c.on("ready", () => { clearTimeout(t); done({ ok: true }); });
  c.on("error", (e) => { clearTimeout(t); done({ ok: false, why: e.message }); });
  c.connect({ host: "127.0.0.1", port: shim.address().port, username, password, readyTimeout: 7000, keepaliveInterval: 0 });
});

// ---- a room and a paired `read` device, over the real wire ----
mark("cloud A starting");
const A = await mk();
mark("cloud A up on " + A.port + " ssh " + (A.ssh && A.ssh.port));
const code = (await httpReq(A.port, "POST", "/v1/agent/code", "203.0.113.1", { name: "host" })).json;
const roomId = (await httpReq(A.port, "POST", "/v1/agent/approve", undefined, { code: code.code }, TOKEN)).json.roomId;
await sleep(50);
const roomToken = (await httpReq(A.port, "GET", `/v1/agent/code/${code.code}/status`, "203.0.113.1")).json.roomToken;
mark("room token " + (roomToken ? "ok" : "MISSING"));
const dw = await openWs(A.port, "/v1/device/ws", "192.0.2.10");
const granted = await new Promise((res, rej) => {
  dw.on("message", (d) => { const m = JSON.parse(String(d));
    if (m.t === "hello") dw.send(JSON.stringify({ v: 1, t: "pair.begin", roomId, name: "exp", scope: "read" }));
    else if (m.t === "pair.granted") res(m);
    else if (m.t === "error" || m.t === "pair.denied") rej(new Error("pairing refused: " + JSON.stringify(m))); });
  dw.send(JSON.stringify({ v: 1, t: "hello", accountToken: TOKEN }));
  setTimeout(() => rej(new Error("pairing timeout")), 4000).unref();
});
dw.close();
const dev = granted.device.id, secret = granted.deviceSecret;
mark("paired " + dev);

// ================= E1: one client's failures lock out another client sharing the address =================
console.log("\n== E1  shared address on /v1/ssh/ws: 5 wrong passwords from 203.0.113.9, then the RIGHT password from the same address, then from another address");
const SHARED = "203.0.113.9";
const pre = await sshAttempt(A.port, "198.51.100.7", dev, secret);
console.log(`  sanity — right password from 198.51.100.7 → ${pre.ok ? "accepted" : "REJECTED: " + pre.why}`);
for (let i = 1; i <= 5; i++) { const r = await sshAttempt(A.port, SHARED, dev, "wrong-password-" + i); console.log(`  attempt ${i} wrong password  → ${r.ok ? "ACCEPTED(!)" : "rejected"}`); }
const victim = await sshAttempt(A.port, SHARED, dev, secret);
console.log(`  victim, right password, same address   → ${victim.ok ? "accepted" : "REJECTED: " + victim.why}`);
const control = await sshAttempt(A.port, "198.51.100.7", dev, secret);
console.log(`  control, right password, other address → ${control.ok ? "accepted" : "REJECTED: " + control.why}`);
console.log("  gate log:", [...new Set(logs.filter((l) => /203\.0\.113\.9/.test(l)).map((l) => l.replace(/d_[A-Za-z0-9]+/g, "d_<id>").replace(/"\.\.\."/, "…").replace(/auth failed for "[^"]*"/, "auth failed for …")))].join("  |  "));

// ================= E2: pre-hello sockets on /v1/device/ws are not capped; /v1/ssh/ws tunnels are =================
console.log("\n== E2  sockets opened at once from ONE address, no hello sent");
const before = process.memoryUsage().rss;
const held = []; let refused = 0;
for (let i = 0; i < 200; i++) { try { held.push(await openWs(A.port, "/v1/device/ws", "203.0.113.50")); } catch (e) { refused++; } }
await sleep(300);
console.log(`  /v1/device/ws: ${held.filter((w) => w.readyState === WebSocket.OPEN).length} of 200 OPEN at once, ${refused} refused; rss Δ ${((process.memoryUsage().rss - before) / 1048576).toFixed(1)} MB`);
for (const w of held) w.terminate();
let tunnels = 0, busy = 0; const busyCodes = new Set();
for (let i = 0; i < 12; i++) {
  try { const w = await openWs(A.port, "/v1/ssh/ws", "203.0.113.51"); w.on("close", (c) => busyCodes.add(c)); tunnels++; } catch (e) { busy++; }
}
await sleep(400);
console.log(`  /v1/ssh/ws:    ${tunnels} of 12 tunnels opened from one address (per-key cap 6); close codes seen afterwards: ${[...busyCodes].join(",") || "none"}`);

// ================= E3: without trustedProxy every loopback client is its own key: no strike ever lands =================
console.log("\n== E3  bad hellos (unknown account token) from 'one client' behind a loopback proxy: trustedProxy OFF vs ON");
const B = await mk({ trustedProxy: false });
const marks = logs.length; let n = 0;
for (let i = 0; i < 30; i++) { const w = await openWs(B.port, "/v1/device/ws"); await new Promise((r) => { w.on("close", r); w.send(JSON.stringify({ v: 1, t: "hello", accountToken: "nope" })); setTimeout(r, 1200); }); w.terminate(); n++; }
console.log(`  trustedProxy OFF: ${n} bad hellos, every one refused, blocks recorded: ${logs.slice(marks).filter((l) => /blocked/.test(l)).length}  (limit never engages behind a same-host proxy)`);
const marks2 = logs.length; let four29 = 0, closed4001 = 0;
for (let i = 0; i < 8; i++) { try { const w = await openWs(A.port, "/v1/device/ws", "203.0.113.77"); await new Promise((r) => { w.on("close", r); w.send(JSON.stringify({ v: 1, t: "hello", accountToken: "nope" })); setTimeout(r, 1200); }); w.terminate(); closed4001++; } catch (e) { if (e.status === 429) four29++; } }
console.log(`  trustedProxy ON:  8 attempts from one address → ${closed4001} refused at hello, ${four29} refused at upgrade (HTTP 429); gate log: ${logs.slice(marks2).filter((l) => /blocked/.test(l)).join(" | ") || "(none)"}`);
const legProbe = await fetch(`http://127.0.0.1:${A.port}/v1/agent/code`, { method: "POST", headers: { "cf-connecting-ip": "203.0.113.77" }, body: "{}" }).then((x) => x.status).catch((e) => e.message);
console.log(`  the same blocked address on the HTTP side: POST /v1/agent/code → ${legProbe}   (a block earned on the device leg is a block on every leg)`);

// ================= E4: the pairing-code status route has no meter =================
console.log("\n== E4  pairing codes from one address: 150 polls of an unknown code vs 11 mints");
const st = {};
for (let i = 0; i < 150; i++) { const r = await httpReq(A.port, "GET", "/v1/agent/code/ZZZZZZZZ/status", "203.0.113.5"); st[r.status] = (st[r.status] || 0) + 1; }
console.log("  GET /v1/agent/code/ZZZZZZZZ/status ×150 →", JSON.stringify(st));
const mt = {};
for (let i = 0; i < 11; i++) { const r = await httpReq(A.port, "POST", "/v1/agent/code", "203.0.113.5", { name: "x" }); mt[r.status] = (mt[r.status] || 0) + 1; }
console.log("  POST /v1/agent/code ×11               →", JSON.stringify(mt));

// ================= E5: what a publisher sees when the gate shuts down =================
console.log("\n== E5  an agent socket when the gate closes (SIGTERM path)");
const aw = await openWs(A.port, "/v1/agent/ws", "192.0.2.99");
const closed = new Promise((r) => aw.on("close", (code) => r(code)));
aw.send(JSON.stringify({ v: 1, t: "hello", roomToken }));
await sleep(150);
await A.close(); await B.close();
console.log(`  client saw close code ${await closed}   (1001 would say "going away"; 1006 says "abnormal")`);
process.exit(0);
