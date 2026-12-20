/**
 * gate-data-plane #04 — a slow reader on the agent leg is held, not killed.
 *
 * Before: `sendText` terminated any socket whose buffer would pass 1 MiB — on an agent socket that was
 * every session of that host at once, because a phone (or the host's own downlink) was slow. Now the
 * sends wait in order, the room's device sockets are paused while the agent socket is held and
 * resumed when it drains, and only a sink that makes no progress for `stallMs` is closed 1013
 * `stalled`. This drives the real gate with a raw agent socket that is made slow on purpose.
 */
import assert from "node:assert/strict";
import test from "node:test";
import WebSocket from "ws";
import { startCloud } from "../src/cloud/gateway.ts";
import { DeviceSock } from "./util2.ts";
import { encode } from "../src/protocol/envelope.ts";

const ACCOUNT = "held-sinks-owner";
const FRAME = 200 * 1024; // a 200 KiB payload field — 24 of them pass the 1 MiB mark

async function bootRoom(base: string, log: (line: string) => void): Promise<{ roomToken: string; roomId: string }> {
  const code = (await fetch(`${base}/v1/agent/code`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "held-host" }) }).then((r) => r.json())) as { code: string };
  await fetch(`${base}/v1/agent/approve`, { method: "POST", headers: { authorization: `Bearer ${ACCOUNT}`, "content-type": "application/json" }, body: JSON.stringify({ code: code.code }) });
  const st = (await fetch(`${base}/v1/agent/code/${code.code}/status`).then((r) => r.json())) as { roomToken?: string; roomId?: string };
  const ws = new WebSocket(base.replace("http", "ws") + "/v1/device/ws");
  await new Promise<void>((res, rej) => { ws.once("open", () => res()); ws.once("error", rej); });
  const roomId = await new Promise<string>((res, rej) => {
    const t = setTimeout(() => rej(new Error("no hello with a room")), 5_000);
    ws.on("message", (d) => { const m = JSON.parse(String(d)); if (m.t === "hello" && Array.isArray(m.agents) && m.agents[0]?.roomId) { clearTimeout(t); res(m.agents[0].roomId); } });
    ws.send(encode({ t: "hello", accountToken: ACCOUNT, name: "owner" }));
  });
  ws.close();
  return { roomToken: st.roomToken!, roomId };
}

test("an agent socket that stops reading is held: its device socket is paused and resumed, nothing is terminated, every frame arrives in order", { timeout: 60_000 }, async () => {
  const lines: string[] = [];
  // A 64 KiB hold mark and 9.6 MiB of frames: the kernel takes ~3.5 MiB for a paused loopback socket
  // on its own (measured 2026-12-20) before the user-space buffer the gate watches grows at all.
  const cloud = await startCloud({ accounts: [{ id: "a", name: "owner", token: ACCOUNT }], log: (l) => lines.push(l), stallMs: 30_000, sendPauseBytes: 64 * 1024, heldMaxBytes: 16 * 1024 * 1024 });
  const base = `http://127.0.0.1:${cloud.port}`;
  try {
    const { roomToken, roomId } = await bootRoom(base, (l) => lines.push(l));
    // The device pairs first (`read`: no host approval needed), while the host is listening.
    const dev = new DeviceSock(base.replace("http", "ws") + "/v1/device/ws");
    const hello = await dev.hello({ accountToken: ACCOUNT });
    assert.equal(hello.t, "hello");
    await dev.send({ t: "pair.begin", roomId, name: "phone", scope: "read" });
    await dev.expect("pair.granted");
    // The agent, raw: said hello, then stopped reading.
    const agent = new WebSocket(base.replace("http", "ws") + "/v1/agent/ws");
    await new Promise<void>((res, rej) => { agent.once("open", () => res()); agent.once("error", rej); });
    const got: { t: string; seq?: number }[] = [];
    agent.on("message", (d) => got.push(JSON.parse(String(d))));
    agent.on("error", () => {});
    agent.on("close", (code, reason) => got.push({ t: `closed:${code}:${String(reason)}` }));
    agent.send(encode({ t: "hello", roomToken }));
    await new Promise<void>((res) => { const iv = setInterval(() => { if (got.some((m) => m.t === "hello")) { clearInterval(iv); res(); } }, 20); });
    agent.pause();

    // The device sends 48 frames of 200 KiB — 9.6 MiB: past what the kernel takes for a paused
    // socket, so the gate's hold is reached; the old gate would have terminated at 1 MiB.
    const raw = dev.ws as unknown as { bufferedAmount: number };
    const frames = 48;
    for (let i = 0; i < frames; i++) dev.ws.send(encode({ t: "frame", payload: { op: "bulk", n: i, blob: "x".repeat(FRAME) } }));
    await new Promise((r) => setTimeout(r, 700));

    // Held: the agent socket is open, the gate said so, and the device socket is paused (its bytes
    // are not being taken away).
    assert.equal(agent.readyState, WebSocket.OPEN, "the agent socket was not terminated");
    assert.ok(lines.some((l) => l.includes("held") && l.includes("source(s) paused")), `the hold is on the log: ${lines.filter((l) => /held|paused/.test(l)).join(" | ")}`);
    assert.ok(raw.bufferedAmount > 0 || got.filter((m) => m.t === "frame").length < frames, "the device's frames are waiting, not gone");
    assert.ok(!got.some((m) => m.t.startsWith("closed:")), "no close reached the agent");

    // The agent reads again: everything it is owed arrives, in order, and the device socket resumes.
    agent.resume();
    const until = Date.now() + 10_000;
    while (got.filter((m) => m.t === "frame").length < frames && Date.now() < until) await new Promise((r) => setTimeout(r, 50));
    const ns = got.filter((m) => m.t === "frame").map((m) => (m as unknown as { payload: { n: number } }).payload.n);
    assert.deepEqual(ns, [...Array(frames).keys()], "every frame arrived, in order");
    await new Promise((r) => setTimeout(r, 300));
    assert.equal(raw.bufferedAmount, 0, "the device socket drained after the agent read again");
    assert.equal(agent.readyState, WebSocket.OPEN, "still open at the end");
    dev.close();
    agent.close();
  } finally {
    await cloud.close();
  }
});

test("a socket that stays silent past the deadline is closed 1013 stalled — that socket, not the room", { timeout: 60_000 }, async () => {
  const lines: string[] = [];
  const cloud = await startCloud({ accounts: [{ id: "a", name: "owner", token: ACCOUNT }], log: (l) => lines.push(l), stallMs: 1_500, sendPauseBytes: 64 * 1024, heldMaxBytes: 64 * 1024 * 1024 });
  const base = `http://127.0.0.1:${cloud.port}`;
  try {
    const { roomToken, roomId } = await bootRoom(base, (l) => lines.push(l));
    // A `read` device pairs without the host — so the host can be slow from the start.
    const dev = new DeviceSock(base.replace("http", "ws") + "/v1/device/ws");
    await dev.hello({ accountToken: ACCOUNT });
    await dev.send({ t: "pair.begin", roomId, name: "phone", scope: "read" });
    await dev.expect("pair.granted");

    const agent = new WebSocket(base.replace("http", "ws") + "/v1/agent/ws");
    await new Promise<void>((res, rej) => { agent.once("open", () => res()); agent.once("error", rej); });
    const events: string[] = [];
    agent.on("message", (d) => events.push(`msg:${JSON.parse(String(d)).t}`));
    agent.on("error", () => {});
    agent.on("close", (code, reason) => events.push(`closed:${code}:${String(reason)}`));
    agent.send(encode({ t: "hello", roomToken }));
    await new Promise<void>((res) => { const iv = setInterval(() => { if (events.includes("msg:hello")) { clearInterval(iv); res(); } }, 20); });
    agent.pause(); // and never reads again

    for (let i = 0; i < 48; i++) dev.ws.send(encode({ t: "frame", payload: { op: "bulk", n: i, blob: "x".repeat(FRAME) } }));
    // The gate acts on its own: the close is on its log within the deadline, whether or not the
    // silent socket ever reads the close frame.
    const until = Date.now() + 10_000;
    while (!lines.some((l) => l.includes("1013 stalled")) && Date.now() < until) await new Promise((r) => setTimeout(r, 50));
    assert.ok(lines.some((l) => l.includes("1013 stalled") && l.includes("no progress")), `the reason is on the log: ${lines.filter((l) => /stalled/.test(l)).join(" | ")}`);
    // A paused socket learns of a close only when it reads again: the close frame is waiting for it.
    agent.resume();
    const deadline = Date.now() + 5_000;
    while (!events.some((e) => e.startsWith("closed:")) && Date.now() < deadline) await new Promise((r) => setTimeout(r, 50));
    assert.ok(events.includes("closed:1013:stalled"), `the agent socket was closed 1013 stalled: ${events.join(", ")}`);
    // The gate serves on: a new device hello is answered.
    const d3 = new DeviceSock(base.replace("http", "ws") + "/v1/device/ws");
    assert.equal((await d3.hello({ accountToken: ACCOUNT })).t, "hello", "the gate serves on");
    d3.close();
    dev.close();
  } finally {
    await cloud.close();
  }
});
