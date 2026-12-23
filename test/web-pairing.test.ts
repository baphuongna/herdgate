import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { generateKeyPairSync } from "node:crypto";
import { runInNewContext } from "node:vm";
import { setTimeout as delay } from "node:timers/promises";
import { startCloud } from "../src/cloud/gateway.ts";
import { hgFuzzy } from "../src/web/fuzzy.js";
import { DeviceSock } from "./util2.ts";
import { fakeIndexedDB } from "./util-idb.ts";
import { DeviceChannel, HostChannel, fingerprint, generateKeyPair } from "../plugin/server/e2e.mjs";

// `src/web/devicekey.js` is a plain browser module (no allowJs here): load it by a non-literal specifier.
const { openStore } = (await import(new URL("../src/web/devicekey.js", import.meta.url).href)) as { openStore: (indexedDB: unknown, name?: string) => Promise<unknown> };

// Run the actual browser module with a minimal DOM and real loopback WebSockets.
class Element {
  hidden = true;
  value = "";
  open = false;
  className = "";
  textContent = "";
  dataset: Record<string, string> = {};
  children: Element[] = [];
  handlers = new Map<string, (event: { preventDefault(): void; target: Element }) => void>();
  nodes = new Map<string, Element>();
  get content() { return this; }
  focus() {}
  close() {}
  setAttribute() {}
  cloneNode() { return new Element(); }
  append(...nodes: Element[]) { this.children.push(...nodes); }
  replaceChildren(...nodes: Element[]) { this.children = nodes; }
  find(check: (node: Element) => boolean): Element | undefined {
    if (check(this)) return this;
    for (const node of this.children) {
      const hit = node.find(check);
      if (hit) return hit;
    }
  }
  closest() { return this; }
  querySelector(id: string) {
    if (!this.nodes.has(id)) this.nodes.set(id, new Element());
    return this.nodes.get(id)!;
  }
  addEventListener(event: string, cb: (event: { preventDefault(): void; target: Element }) => void) { this.handlers.set(event, cb); }
  fire(event: string, target = this) { this.handlers.get(event)?.({ preventDefault() {}, target }); }
}

async function until(check: () => boolean, message: string) {
  for (let i = 0; i < 150; i++) {
    if (check()) return;
    await delay(20);
  }
  assert.fail(message);
}

/**
 * The app's timers belong to the test. app.js reconnects with a growing wait for as long as it runs
 * (`retryLater`, up to 30 s, with no end), and a VM left to itself keeps the process alive: on Node 22.24.0 -
 * CI's - the sockets' close reaches the app, four retry chains started after both tests were green, and the
 * file was cancelled at the per-file timeout (run 50712742081; measured here with that Node: 2 / 2 green,
 * then `Timeout: 4` until killed; with `--test-force-exit`, exit in 2 s). On 22.23.5 no close reaches the
 * app and the process ends by itself. `stop()` clears what the app still has pending - and a closed socket
 * makes the app schedule one more retry, so after `stop()` nothing more is scheduled at all.
 */
function ownedTimers() {
  const live = new Set<ReturnType<typeof setTimeout>>();
  let stopped = false;
  const set = ((fn: (...args: unknown[]) => void, ms?: number, ...rest: unknown[]) => {
    const id = setTimeout(() => { live.delete(id); fn(...rest); }, ms);
    if (stopped) clearTimeout(id); else live.add(id);
    return id;
  }) as unknown as typeof setTimeout;
  const clear = ((id: unknown) => { live.delete(id as ReturnType<typeof setTimeout>); clearTimeout(id as ReturnType<typeof setTimeout>); }) as unknown as typeof clearTimeout;
  return { setTimeout: set, clearTimeout: clear, stop: () => { stopped = true; for (const id of live) clearTimeout(id); live.clear(); } };
}

test("web: the worker panel submits, tracks the settle push, fetches the report, and scopes errors", async () => {
  const accountToken = "web-worker-owner";
  const cloud = await startCloud({ accounts: [{ id: "a", name: "owner", token: accountToken }], log: () => {} });
  const base = `http://127.0.0.1:${cloud.port}`;
  const ws = base.replace("http", "ws");
  const sockets: { close(): void }[] = [];
  const stopDrainRef = { stop: () => {} };
  const timers = ownedTimers();
  try {
    const post = (path: string, body: object) => fetch(`${base}/v1/agent/${path}`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${accountToken}` }, body: JSON.stringify(body) });
    const { code } = await (await post("code", { name: "WorkerHost" })).json() as { code: string };
    assert.equal((await post("approve", { code })).status, 200);
    const { roomId, roomToken } = await (await fetch(`${base}/v1/agent/code/${code}/status`)).json() as { roomId: string; roomToken: string };
    const agent = new DeviceSock(`${ws}/v1/agent/ws`);
    sockets.push(agent);
    await agent.hello({ roomToken, info: { name: "WorkerHost", version: "test" } });
    const device = new DeviceSock(`${ws}/v1/device/ws`);
    sockets.push(device);
    await device.hello({ accountToken });
    await device.send({ t: "pair.begin", roomId, scope: "act", name: "worker-tab" });
    // act scope needs the host's approval: the cloud asks this agent, then grants.
    const approve = await agent.expect("pair.request", 2_000) as unknown as { requestId: string };
    await agent.send({ t: "pair.response", requestId: approve.requestId, ok: true });
    const grant = await device.expect("pair.granted") as unknown as { device: { id: string }; deviceSecret: string };
    device.close();

    const storage = new Map([["herdgate.token", accountToken], ["herdgate.device", grant.device.id], ["herdgate.deviceSecret", grant.deviceSecret]]);
    const source = readFileSync(new URL("../src/web/app.js", import.meta.url), "utf8").replace(/^import .*$/gm, "");
    const doc = new Element();
    const $ = (id: string) => doc.querySelector(id);
    runInNewContext(source, {
      hgFuzzy,
      document: Object.assign(doc, { getElementById: $, createElement: () => new Element() }), Element,
      navigator: { userAgent: "test" }, location: { origin: base },
      localStorage: { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => storage.set(k, v), removeItem: (k: string) => storage.delete(k) },
      WebSocket: class extends WebSocket { constructor(url: string) { super(url); sockets.push(this); } },
      generateKeyPair: async () => ({ jwk: {}, pub: new Uint8Array() }),
      DeviceChannel: class { ready() { return false; } async begin() { return { e: "mock" }; } },
      fetch, btoa, atob, setTimeout: timers.setTimeout, clearTimeout: timers.clearTimeout,
    });
    await until(() => $("room-name").textContent === "WorkerHost", "the paired device should open WorkerHost");
    await until(() => $("status").textContent === "online", "device socket should attach");

    // The host side of this test answers worker ops directly on the relay.
    const reply = (payload: object) => agent.send({ t: "frame", device: grant.device.id, payload });
    const saw = { ack: false, search: "" };
    let submits = 0;
    let usageCalls = 0;
    let stopDrain = false;
    const draining = (async () => {
      while (!stopDrain) {
        let message: { t?: string; payload?: { op?: string; id?: string; query?: string } };
        try { message = await agent.next(200) as typeof message; }
        catch { continue; } // no frame this tick — keep draining
        if (message.t !== "frame") continue;
        const op = message.payload?.op;
        if (op === "worker.health") {
          reply({ op: "worker.health.result", enabled: true, queued: 0, running: 1, heartbeat: { ts: Date.now(), source: "herdgate-scheduler", ageSeconds: 3 } });
        } else if (op === "worker.submit") {
          submits += 1;
          if (submits === 1) reply({ op: "worker.submitted", id: "11111111-2222-4333-8444-555555555555", state: "queued", duplicate: false });
          else reply({ op: "error", code: "queue-full", message: "worker queue is full (100 pending)" });
        } else if (op === "receipt.watch") {
          reply({ op: "receipt.watched", id: message.payload!.id, pending: true });
        } else if (op === "receipt.ack") {
          saw.ack = true;
        } else if (op === "receipt.body") {
          reply({ op: "receipt.body.result", id: message.payload!.id, text: "Báo cáo: xong.", bytes: 15, truncated: false });
        } else if (op === "receipt.search") {
          saw.search = String(message.payload!.query);
          reply({ op: "receipt.search.result", hits: [
            { id: "99999999-8888-4999-8999-999999999999", score: 3.21, status: "replied", principal: "schedule:nightly-build", usage: { totalTokens: 435, costUsd: 0.0006 } },
            { id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee", score: 1.1, status: "canceled", reason: "pi_aborted" },
          ] });
        } else if (op === "usage.rollup") {
          usageCalls += 1;
          if (usageCalls === 1) reply({ op: "error", code: "usage-unavailable", message: "the usage roll-up is not wired on this host" });
          else reply({
            op: "usage.rollup.result", generatedAt: 1_750_000_000_000,
            total: { requests: 5, replied: 3, failed: 1, canceled: 1, unknown: 0, tokens: 2100, costUsd: 0.0081 },
            days: [
              { date: "2025-06-01", requests: 3, replied: 2, failed: 1, tokens: 1234, costUsd: 0.0056 },
              { date: "2025-05-31", requests: 2, replied: 1, failed: 0, tokens: 866, costUsd: 0.0025 },
            ],
            byPrincipal: [
              { principal: "schedule:nightly-build", requests: 2, replied: 1, failed: 1, tokens: 900, costUsd: 0.005, lastTs: 1_750_000_000_000 },
              { principal: "(human)", requests: 1, replied: 1, failed: 0, tokens: 334, costUsd: 0.0006, lastTs: 1_749_999_640_000 },
            ],
          });
        }
      }
    })();
    void draining.catch(() => {});
    stopDrainRef.stop = () => { stopDrain = true; };

    const view = $("view");
    const workerBox = view.find((node) => node.className === "worker");
    assert.ok(workerBox, "the worker panel is part of the room view");
    workerBox.open = true;
    workerBox.fire("toggle");
    const healthLine = workerBox.children.find((node) => node.className === "muted small")!;
    await until(() => /queue 0 waiting, 1 running/.test(healthLine.textContent), "health should render queue depth and heartbeat");
    assert.match(healthLine.textContent, /heartbeat herdgate-scheduler 3s ago/);

    const form = workerBox.children.find((node) => node instanceof Element && node.children.length > 0 && node.handlers.has("submit"))!;
    const prompt = form.children[1]!;
    const workspace = form.children[3]!;
    prompt.value = "  tóm tắt commit hôm nay  ";
    workspace.value = "other";
    form.fire("submit");
    await until(() => JSON.stringify(workerBox.children.at(-1)?.children).includes("11111111"), "the submitted job should be tracked");
    await until(() => workerBox.children.at(-1)!.children.some((row) => /pending/.test(row.children[0]?.textContent ?? "")), "the watch registration should surface as pending");

    // Settle pushes to THIS device only after its watch; displaying it ACKs.
    reply({ op: "receipt.push", id: "11111111-2222-4333-8444-555555555555", status: "replied", hasBody: true });
    await until(() => workerBox.children.at(-1)!.children.some((row) => /replied/.test(row.children[0]?.textContent ?? "")), "the settle push should update the row");
    await until(() => saw.ack, "displaying the push must ACK the watch");

    const row = workerBox.children.at(-1)!.children.find((r) => /replied/.test(r.children[0]?.textContent ?? ""))!;
    const rowBody = () => workerBox.children.at(-1)!.children.some((r) => r.children.some((node) => node.textContent === "Báo cáo: xong."));
    const viewBtn = row.children.find((node) => node instanceof Element && node.handlers.has("click"))!;
    viewBtn.fire("click");
    await until(rowBody, "the report body should render after fetch");

    // A refused submit must scope its error to the panel, never blank the room.
    prompt.value = "another one";
    workspace.value = "";
    form.fire("submit");
    await until(() => /queue is full/.test(String(workerBox.children.find((node) => node.className === "error small")?.textContent)), "the panel should show the refusal");
    assert.equal($("room-name").textContent, "WorkerHost", "a worker error must not blank the room view");
    assert.ok(view.children.length > 0, "the room view stays rendered");

    // Receipt search: metadata hits render with their principal; a hit's retained
    // report reuses the gated receipt.body fetch — never a snippet from the host.
    const searchBox = workerBox.children.find((node) => node.className === "receipt-search")!;
    const searchForm = searchBox.children.find((node) => node instanceof Element && node.handlers.has("submit"))!;
    searchForm.children[1].value = "nightly build";
    searchForm.fire("submit");
    const searchList = searchBox.children.find((node) => node.className === "list")!;
    await until(() => searchList.children.some((r) => /schedule:nightly-build/.test(r.children[0]?.textContent ?? "")), "search hits should render with their principal");
    assert.ok(searchList.children.some((r) => /canceled \(pi_aborted\)/.test(r.children[0]?.textContent ?? "")), "the canceled hit keeps its verdict");
    assert.equal(saw.search, "nightly build");
    const hitRow = searchList.children.find((r) => /replied/.test(r.children[0]?.textContent ?? ""))!;
    hitRow.children.find((n) => n instanceof Element && n.handlers.has("click"))!.fire("click");
    await until(() => searchList.children.some((r) => r.children.some((n) => n.textContent === "Báo cáo: xong.")), "a search hit's report should render after the gated fetch");

    // Recap tab: jobs regrouped by whose turn it is — an unopened reply waits on you.
    const second = "bbbbbbbb-cccc-4ddd-8eee-ffffffffffff";
    reply({ op: "worker.submitted", id: second, state: "queued", duplicate: false });
    await until(() => workerBox.children.at(-1)!.children.some((r) => /bbbbbbbb · pending/.test(r.children[0]?.textContent ?? "")), "the second job's watch settles as pending");
    reply({ op: "receipt.push", id: second, status: "replied", hasBody: true });
    await until(() => workerBox.children.at(-1)!.children.some((r) => /bbbbbbbb · replied/.test(r.children[0]?.textContent ?? "")), "the second job settles as replied");
    workerBox.find((node) => node.textContent === "Recap")!.fire("click");
    const recapView = workerBox.children.find((node) => node.className === "recap-view")!;
    assert.ok(recapView.find((node) => node.textContent === "Needs you (1)"), "an unopened reply lands in Needs you");
    assert.ok(recapView.find((node) => node.textContent === "bbbbbbbb · replied"), "the recap row names the job");
    assert.ok(recapView.find((node) => node.textContent === "Done (1)"), "the report opened earlier is Done");
    assert.equal(recapView.find((node) => /^Working/.test(node.textContent)), undefined, "no in-flight jobs — the Working group hides");

    // Usage tab: an unwired host refuses the roll-up without breaking the room…
    workerBox.find((node) => node.textContent === "Usage")!.fire("click");
    const usageView = workerBox.children.find((node) => node.className === "usage-view")!;
    usageView.find((node) => node.textContent === "Fetch usage")!.fire("click");
    await until(() => Boolean(usageView.find((node) => node.textContent === "usage unavailable on this host")), "a refused roll-up is scoped to the Usage tab");
    assert.equal($("room-name").textContent, "WorkerHost", "a usage error must not blank the room view");
    // …a wired host renders the daily and per-principal tables.
    usageView.find((node) => node.textContent === "Fetch usage")!.fire("click");
    await until(() => Boolean(usageView.find((node) => node.textContent === "$0.0056")), "the days table should render with costs");
    assert.ok(usageView.find((node) => node.textContent === "2025-06-01"), "today's bucket shows its date");
    const pad2 = (n: number) => String(n).padStart(2, "0");
    const clock = (ts: number) => `${pad2(new Date(ts).getHours())}:${pad2(new Date(ts).getMinutes())}`;
    assert.ok(usageView.find((node) => node.textContent === "schedule:nightly-build"), "the principal table names its rows");
    assert.ok(usageView.find((node) => node.textContent === clock(1_750_000_000_000)), "the principal's last activity renders as local HH:MM");

    // Back to Recap: today's usage leaks into the recap footer once fetched.
    workerBox.find((node) => node.textContent === "Recap")!.fire("click");
    await until(() => Boolean(recapView.find((node) => /hôm nay: 3 requests/.test(node.textContent))), "the recap footer summarizes today's usage");
    assert.match(recapView.find((node) => /hôm nay:/.test(node.textContent))!.textContent, /1234 tokens, \$0\.0056/);
  } finally {
    stopDrainRef.stop();
    timers.stop();
    for (const socket of sockets) socket.close();
    await cloud.close();
  }
});

test("web: separate room pairings survive reload, and pinned rooms reject plaintext and a changed host key", async () => {
  const accountToken = "web-pair-owner";
  const cloud = await startCloud({ accounts: [{ id: "a", name: "owner", token: accountToken }], log: () => {} });
  const base = `http://127.0.0.1:${cloud.port}`;
  const ws = base.replace("http", "ws");
  const sockets: { close(): void }[] = [];
  const timers = ownedTimers();
  try {
    const host = async (name: string) => {
      const post = (path: string, body: object) => fetch(`${base}/v1/agent/${path}`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${accountToken}` }, body: JSON.stringify(body) });
      const { code } = await (await post("code", { name })).json() as { code: string };
      assert.equal((await post("approve", { code })).status, 200);
      const { roomId, roomToken } = await (await fetch(`${base}/v1/agent/code/${code}/status`)).json() as { roomId: string; roomToken: string };
      const agent = new DeviceSock(`${ws}/v1/agent/ws`);
      sockets.push(agent);
      await agent.hello({ roomToken, info: { name, version: "test" } });
      return { agent, roomId, roomToken };
    };
    const home = await host("Home");
    const laptop = await host("Laptop");
    const old = new DeviceSock(`${ws}/v1/device/ws`);
    sockets.push(old);
    await old.hello({ accountToken });
    await old.send({ t: "pair.begin", roomId: home.roomId, scope: "read", name: "existing" });
    const grant = await old.expect("pair.granted") as unknown as { device: { id: string }; deviceSecret: string };
    old.close();
    const storage = new Map([["herdgate.token", accountToken], ["herdgate.device", grant.device.id], ["herdgate.deviceSecret", grant.deviceSecret]]);
    const source = readFileSync(new URL("../src/web/app.js", import.meta.url), "utf8").replace(/^import .*$/gm, "");
    const idb = fakeIndexedDB(); // the Noise identity's home since gate-identity 04 (app.js's imports are stripped: openStore goes in by hand)
    const browser = (realCrypto = false) => {
      const doc = new Element();
      const $ = (id: string) => doc.querySelector(id);
      runInNewContext(source, {
        hgFuzzy, openStore, indexedDB: idb,
        document: Object.assign(doc, { getElementById: $, createElement: () => new Element() }), Element,
        navigator: { userAgent: "test" }, location: { origin: base },
        localStorage: { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => storage.set(k, v), removeItem: (k: string) => storage.delete(k) },
        WebSocket: class extends WebSocket { constructor(url: string) { super(url); sockets.push(this); } },
        generateKeyPair: realCrypto ? generateKeyPair : async () => ({ jwk: {}, pub: new Uint8Array() }),
        DeviceChannel: realCrypto ? DeviceChannel : class { ready() { return false; } async begin() { return { e: "mock" }; } },
        needsRekey: () => false,
        fetch, btoa, atob, setTimeout: timers.setTimeout, clearTimeout: timers.clearTimeout,
      });
      const row = (id: string) => $("room-list").children.find((node) => node.querySelector(".row").dataset.roomId === id);
      return { $, back: () => doc.fire("click", $("back")), row, open: (id: string) => row(id)!.querySelector(".rowbtn").fire("click") };
    };
    const roster = async (roomId: string) => ((await (await fetch(`${base}/v1/devices?room=${roomId}`, { headers: { authorization: `Bearer ${accountToken}` } })).json()) as { devices: { id: string; name: string; scope: string; connected: boolean; keys: number }[] }).devices;
    const ui = browser();
    await until(() => ui.$("room-name").textContent === "Home", "the legacy device should open Home");
    ui.back();
    ui.open(laptop.roomId);
    ui.$("pair-name").value = "home-tui";
    ui.$("pair-scope").value = "act";
    ui.$("pair-form").fire("submit");
    const ask = await laptop.agent.expect("pair.request", 1_500);
    assert.equal(ask.scope, "act");
    assert.deepEqual((await roster(home.roomId)).map(({ id, connected }) => ({ id, connected })), [{ id: grant.device.id, connected: true }]);
    assert.match(ui.$("pair-status").textContent, /Waiting for the host/);
    laptop.agent.close();
    await until(() => ui.$("pair-error").textContent.includes("host disconnected"), "host loss should end the pairing immediately, not after the approval timeout");
    assert.deepEqual(await roster(laptop.roomId), []);
    const rebound = new DeviceSock(`${ws}/v1/agent/ws`);
    sockets.push(rebound);
    await rebound.hello({ roomToken: laptop.roomToken, info: { name: "Laptop", version: "test" } });
    ui.$("pair-form").fire("submit");
    const denied = await rebound.expect("pair.request", 1_500);
    await rebound.send({ t: "pair.response", requestId: denied.requestId, ok: false });
    await until(() => ui.$("pair-error").textContent.includes("denied on the host"), "host denial must be displayed");
    assert.deepEqual(await roster(laptop.roomId), []);
    ui.$("pair-form").fire("submit");
    const retry = await rebound.expect("pair.request", 1_500);
    await rebound.send({ t: "pair.response", requestId: retry.requestId, ok: true });
    await until(() => ui.$("room-name").textContent === "Laptop", "Laptop should open after host approval");
    const view = ui.$("view");
    const ssh = view.find((node) => node.className === "ssh");
    const form = ssh?.find((node) => node.className === "pubkey-input");
    const devices = view.find((node) => node.className === "devices");
    assert.ok(ssh && form && devices, "SSH setup is available before the publisher sends a view");
    await until(() => ui.$("status").textContent === "online", "Laptop device socket should be attached");
    const paired = await roster(laptop.roomId);
    assert.deepEqual(paired.map(({ name, scope }) => ({ name, scope })), [{ name: "home-tui", scope: "act" }]);
    ssh.open = true;
    devices.open = true;
    form.value = "ssh-ed25519 pending key";
    for (const version of ["live-1", "live-2", "live-3"]) {
      await rebound.send({ t: "frame", device: paired[0].id, payload: { op: "view", view: { summary: { herdr: version } } } });
      await until(() => Boolean(view.find((node) => node.textContent === version)), "the live summary still updates");
      assert.equal(view.find((node) => node.className === "ssh"), ssh, "live frames must not replace the SSH controls");
      assert.equal(view.find((node) => node.className === "devices"), devices, "live frames must not replace the roster controls");
      assert.ok(ssh.open && devices.open);
      assert.equal(view.find((node) => node.className === "pubkey-input")?.value, "ssh-ed25519 pending key");
    }
    const { x } = generateKeyPairSync("ed25519").publicKey.export({ format: "jwk" });
    const publicBlob = Buffer.concat([Buffer.from("0000000b7373682d6564323535313900000020", "hex"), Buffer.from(x!, "base64url")]);
    form.value = `ssh-ed25519 ${publicBlob.toString("base64")} test-mobile`;
    ssh.find((node) => node.textContent === "Add key")!.fire("click");
    await until(() => Boolean(ssh.find((node) => node.textContent.endsWith(" test-mobile"))), "Add key should work after live updates");
    const phone = new DeviceSock(`${ws}/v1/device/ws`);
    sockets.push(phone);
    await phone.hello({ accountToken });
    await phone.send({ t: "pair.begin", roomId: laptop.roomId, scope: "read", name: "phone-viewer" });
    const phoneGrant = await phone.expect("pair.granted") as unknown as { device: { id: string } };
    ssh.fire("toggle");
    const picker = ssh.find((node) => node.className === "ssh-user-select");
    assert.ok(picker, "SSH panel has a username picker");
    await until(() => picker.children.some((o) => o.value === phoneGrant.device.id), "new phone is listed");
    assert.ok(!picker.children.some((o) => o.value === grant.device.id), "Home pairing stays outside the Laptop picker");
    picker.value = phoneGrant.device.id;
    picker.fire("change");
    assert.ok(ssh.find((node) => node.textContent.includes(`${phoneGrant.device.id}@`)), "SSH command follows the selected username");
    form.value = `ssh-ed25519 ${publicBlob.toString("base64")} phone-viewer`;
    ssh.find((node) => node.textContent === "Add key")!.fire("click");
    await until(() => Boolean(ssh.find((node) => node.textContent.endsWith(" phone-viewer"))), "owner adds key to the selected account");
    const stored = await roster(laptop.roomId);
    assert.equal(stored.find((d) => d.id === phoneGrant.device.id)?.keys, 1);
    assert.equal(stored.find((d) => d.id === paired[0].id)?.keys, 1, "browser account key is unchanged");
    ui.back();
    assert.match(ui.row(home.roomId)!.querySelector(".meta").textContent, /paired · read/);
    assert.match(ui.row(laptop.roomId)!.querySelector(".meta").textContent, /paired · act/);
    ui.open(home.roomId);
    await until(() => ui.$("room-name").textContent === "Home" && ui.$("status").textContent === "online", "Home should reconnect with its original key");
    assert.deepEqual((await roster(home.roomId)).map(({ id }) => id), [grant.device.id]);
    const other = browser();
    await until(() => Boolean(other.row(home.roomId) && other.row(laptop.roomId)), "reload should remember both pairings");
    other.open(laptop.roomId);
    await until(() => other.$("room-name").textContent === "Laptop" && other.$("status").textContent === "online", "second tab can open Laptop");
    assert.equal((await roster(home.roomId))[0].connected, true);
    assert.equal((await roster(laptop.roomId))[0].connected, true);

    // Use the real Noise implementation in a fresh tab with an existing pin.
    const identity = await generateKeyPair();
    const pinKey = `herdgate.e2efp.${laptop.roomId}`;
    const pin = await fingerprint(identity.pub);
    storage.set(pinKey, pin);
    const secure = browser(true);
    await until(() => Boolean(secure.row(laptop.roomId)), "secure tab sees the room");
    secure.open(laptop.roomId);
    const readPayload = async (op: string) => {
      for (;;) {
        const frame = await rebound.expect("frame");
        const payload = frame.payload as { op: string; e: string; c: string; n?: number };
        if (payload.op === op && payload.e !== "mock") return payload;
      }
    };
    const initial = await readPayload("e2e.init");
    const spoofed = { op: "view", view: { summary: { herdr: "untrusted-view" } } };
    const sendToTab = (payload: object) => rebound.send({ t: "frame", device: paired[0].id, payload });
    await sendToTab(spoofed);
    const channel = new HostChannel(identity);
    await sendToTab({ op: "e2e.reply", ...await channel.acceptInit(initial) });
    await channel.acceptFinish(await readPayload("e2e.finish"));
    await sendToTab({ op: "e2e.ready" });
    assert.deepEqual(await channel.recv(await readPayload("e2e")), { op: "view" });
    await sendToTab(await channel.send({ op: "view", view: { summary: { herdr: "verified-view" } } }));
    await until(() => Boolean(secure.$("view").find(n => n.textContent === "verified-view")), "secure tab renders authenticated content");
    assert.equal(secure.$("view").find(n => n.textContent === "untrusted-view"), undefined);
    await sendToTab(spoofed);
    const replacement = new HostChannel(await generateKeyPair());
    await sendToTab({ op: "e2e.reply", ...await replacement.acceptInit(await readPayload("e2e.init")) });
    await until(() => /Host key changed/.test(secure.$("e2e-note").textContent), "a changed key must block the room");
    assert.equal(storage.get(pinKey), pin);
    assert.equal(secure.$("view").find(n => n.textContent === "untrusted-view" || n.textContent === "verified-view"), undefined);
  } finally {
    timers.stop();
    for (const socket of sockets) socket.close();
    await cloud.close();
  }
});
