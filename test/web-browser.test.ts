/**
 * The PWA in a real browser: Firefox over WebDriver BiDi (herdview_v2's driver, test/ui/firefox.mjs), the real
 * src/web/app.js as the gate serves it, in front of a REAL loopback gate (src/cloud/gateway.ts). Node plays what the
 * browser under test is not — the machine's agent socket, a device that walked off, the phone that proposes.
 *
 * Why this file: test/source-lint.test.ts keeps as lints what nothing could drive — the roster's words, the offer
 * dialog's wiring, the sign-out on a refused token. A browser drives them. Each step names the lint it is the
 * behavioural twin of; the lint stays (it runs on every `npm test`), this file runs where FIREFOX_BIN names a Firefox.
 *
 * Run: FIREFOX_BIN=/usr/bin/firefox node --test test/web-browser.test.ts
 */
import assert from "node:assert/strict";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { startCloud } from "../src/cloud/gateway.ts";
import { fileURLToPath } from "node:url";
import { DeviceSock } from "./util2.ts";

// The functions handed to `page.eval` and `page.until` run in the page, not here. The root's tsconfig has no DOM lib
// (nothing else under src/ or test/ runs in a browser), so the handful of names they use are declared for this file alone.
declare const document: any, localStorage: any, navigator: any, window: any, Notification: any;
type HTMLElement = any; type HTMLInputElement = any; type HTMLSelectElement = any; type HTMLFormElement = any; type HTMLDialogElement = any;

type Keyish = { extractable: boolean; usages: string[] };
type SignPub = { kty: "EC"; crv: "P-256"; x: string; y: string };
type SignInKey = { privateKey: Keyish; publicKey: Keyish; pub: SignPub; kid: string; at: string };
interface DeviceKeyModule {
  newSignInKey(): Promise<SignInKey>;
  prove(privateKey: Keyish, fields: readonly string[]): Promise<string>;
}
type Recv = Record<string, any>;
interface Page {
  eval(fn: (...args: any[]) => unknown, ...args: any[]): Promise<any>;
  until(fn: (...args: any[]) => unknown, label?: string, ms?: number, ...args: any[]): Promise<any>;
  click(selector: string): Promise<void>;
  clickAt(at: { x: number; y: number }): Promise<unknown>;
  textClick(text: string, selector?: string): Promise<void>;
  navigate(url: string): Promise<unknown>;
  err(): string[];
  close(): Promise<unknown>;
}
interface Browser { ver: string; page(url: string, size?: { width: number; height: number }): Promise<Page>; close(): Promise<void> }
const web = (await import(new URL("../src/web/devicekey.js", import.meta.url).href)) as DeviceKeyModule;
const { firefox } = (await import(new URL("../herdview_v2/test/ui/firefox.mjs", import.meta.url).href)) as { firefox: () => Promise<Browser> };

const ACCOUNT = "web-browser-owner-token-not-for-production";
const skip = process.env.FIREFOX_BIN ? false : "FIREFOX_BIN names a Firefox to drive (as herdview_v2/test/ui's suites are run)";

// ---- the gate, a room with its host, devices (test/web-pair-phone.test.ts's rig) ----

async function gate(log: (line: string) => void) {
  // The PWA as the gate serves it in production: src/web/ is the gate's web root.
  const cloud = await startCloud({ accounts: [{ id: "acct", name: "owner", token: ACCOUNT }], log, webRoot: fileURLToPath(new URL("../src/web/", import.meta.url)) });
  const base = `http://127.0.0.1:${cloud.port}`;
  const owner = { headers: { authorization: `Bearer ${ACCOUNT}` } };
  const get = async (path: string, init: Record<string, unknown> = {}) =>
    fetch(base + path, { ...init, headers: { ...owner.headers, ...(init.headers as object | undefined) } });
  return { cloud, base, get, ws: base.replace("http", "ws") + "/v1/device/ws", agentUrl: base.replace("http", "ws") + "/v1/agent/ws" };
}
type Rig = Awaited<ReturnType<typeof gate>>;

const stepped = new Map<DeviceSock, Recv[]>();
/** The next message of type `t` on `sock`; fails fast when the gate hung up. */
async function expect(sock: DeviceSock, t: string): Promise<Recv> {
  const held = stepped.get(sock) ?? [];
  const early = held.find((m) => m.t === t);
  if (early) {
    stepped.set(sock, held.filter((m) => m !== early));
    return early;
  }
  for (;;) {
    const m = await sock.next();
    if (m.t === t) return m;
    if (m.t === "_closed") throw new Error(`socket closed while waiting for ${t}`);
    held.push(m);
    stepped.set(sock, held);
  }
}

/** A room approved by the owner, its host online over the agent socket, saying `yes` to every `act` pairing. */
async function hostedRoom(r: Rig, name = "host") {
  const json = { "content-type": "application/json" };
  const code = await r.get("/v1/agent/code", { method: "POST", headers: json, body: JSON.stringify({ name }) });
  assert.equal(code.status, 200);
  const { code: id } = (await code.json()) as { code: string };
  const approve = await r.get("/v1/agent/approve", { method: "POST", headers: json, body: JSON.stringify({ code: id }) });
  assert.equal(approve.status, 200, "the owner approves the room");
  const { roomId } = (await approve.json()) as { roomId: string };
  const status = await r.get(`/v1/agent/code/${id}/status`);
  const { roomToken } = (await status.json()) as { roomToken: string };
  const agent = new DeviceSock(r.agentUrl);
  await agent.send({ t: "hello", roomToken, info: { name, version: "test" } });
  assert.equal((await expect(agent, "hello")).t, "hello");
  void (async () => {
    for (;;) {
      const m = await agent.next(3_600_000);
      if (m.t === "_closed") return;
      if (m.t === "pair.request") await agent.send({ t: "pair.response", requestId: m.requestId, ok: true });
    }
  })();
  return { roomId, agent };
}

/** A device paired by the owner's password, as the owner's PWA pairs one. */
async function pair(r: Rig, roomId: string, name: string, scope: "read" | "act"): Promise<{ id: string; secret: string }> {
  const owner = new DeviceSock(r.ws);
  try {
    assert.equal((await owner.hello({ accountToken: ACCOUNT, name: "owner" })).t, "hello");
    await owner.send({ t: "pair.begin", roomId, name, scope });
    const granted = await expect(owner, "pair.granted");
    return { id: String(granted.device.id), secret: String(granted.deviceSecret) };
  } finally {
    owner.close();
  }
}

/** A browser that proposes, from Node: the third hello (challenge, proof by the proposed key), then `pair.propose`. */
async function propose(r: Rig, roomId: string, name: string, scope: "read" | "act"): Promise<{ sock: DeviceSock; offered: Recv }> {
  const key = await web.newSignInKey();
  const sock = new DeviceSock(r.ws);
  await sock.send({ t: "hello", kid: key.kid, pub: key.pub });
  const c = await expect(sock, "hello.challenge");
  await sock.send({ t: "hello.prove", challengeId: c.challengeId, sig: await web.prove(key.privateKey, ["pair.propose", key.kid, c.challengeId, c.challenge]) });
  assert.equal((await expect(sock, "hello")).proposer, true);
  await sock.send({ t: "pair.propose", roomId, name, scope });
  return { sock, offered: await expect(sock, "pair.offered") };
}

const el = (id: string) => `document.getElementById(${JSON.stringify(id)})`;
const text = (page: Page, id: string) => page.eval((id) => document.getElementById(id)?.textContent ?? "", id);
const hidden = (page: Page, id: string) => page.eval((id) => (document.getElementById(id) as HTMLElement).hidden, id);
const shown = (page: Page, id: string) => page.until((id) => !(document.getElementById(id) as HTMLElement).hidden, `${id} shown`, 8000, id);
/** Fill an input and submit its form the way a user's Enter does (validation included). */
const submit = (page: Page, form: string, values: Record<string, string>) =>
  page.eval((form, values) => {
    const f = document.getElementById(form) as HTMLFormElement;
    for (const [name, value] of Object.entries(values)) (f.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement).value = value;
    f.requestSubmit();
    return true;
  }, form, values);

test("the PWA in Firefox: a refused token signs out; the roster names the publisher; an offer is denied and approved; a revoked token signs out", { skip, timeout: 240_000 }, async (t) => {
  const r = await gate(() => {});
  t.after(() => r.cloud.close());
  const browser = await firefox();
  t.after(() => browser.close());
  const page = await browser.page(r.base + "/", { width: 1280, height: 900 });
  await shown(page, "signin");
  assert.equal(await hidden(page, "rooms"), true, "a browser with no token starts at the sign-in screen");

  // 1. A token the gate refuses signs the browser out: the status says so, the token is forgotten, and no second
  //    socket is opened for it. (Every socket the page opens is counted from here on.)
  await page.eval(() => {
    const Original = window.WebSocket;
    (window as unknown as { sockets: number }).sockets = 0;
    window.WebSocket = new Proxy(Original, { construct(target, args) { (window as unknown as { sockets: number }).sockets += 1; return new target(...(args as [])); } });
    return true;
  });
  const sockets = () => page.eval(() => (window as unknown as { sockets: number }).sockets);
  await submit(page, "signin-form", { token: "not-the-owner-token" });
  await page.until(() => document.getElementById("status")?.textContent === "signed out", "the status says signed out");
  assert.deepEqual(await page.eval(() => [(document.getElementById("token") as HTMLInputElement).value, localStorage.getItem("herdgate.token"), (document.getElementById("signin-error") as HTMLElement).hidden]), ["", null, true], "the refused token is forgotten, and the screen is back at the sign-in");
  assert.equal(await hidden(page, "signin"), false);
  await delay(1200);
  const afterRefusal = await sockets();
  await delay(2500);
  assert.equal(await sockets(), afterRefusal, "a refused token is not retried");

  // 2. The owner signs in. The Machines rows say whose presence they report — the publisher's.
  const { roomId, agent } = await hostedRoom(r);
  await submit(page, "signin-form", { token: ACCOUNT });
  await shown(page, "rooms");
  const row = await page.until(() => [...document.querySelectorAll("#room-list li")].map((li) => ({
    name: li.querySelector(".name")?.textContent ?? "", meta: li.querySelector(".meta")?.textContent ?? "",
  })).find((x) => x.meta.includes("host online")) ?? null, "a row that says host online");
  assert.deepEqual(row, { name: "host", meta: "host online" });
  assert.match(await text(page, "build"), /^herdgate \S+/, "the build line names the gate's build");

  // 3. A device that was just here: paired by the owner in Node, seen by the gate, gone.
  const walked = await pair(r, roomId, "walked-off", "read");
  {
    const sock = new DeviceSock(r.ws);
    await sock.hello({ device: walked.id, deviceSecret: walked.secret, name: "walked-off" });
    await delay(400);
    sock.close();
  }

  // 4. This browser pairs with the room - with act, for it must be able to approve an offer below - and opens it.
  await page.click("#room-list li .rowbtn");
  await shown(page, "pair");
  await submit(page, "pair-form", { name: "owner browser", scope: "act" });
  await shown(page, "room");
  assert.deepEqual([await text(page, "room-name"), await text(page, "room-state")], ["host", "host online"]);

  // 5. The owner's roster for this machine (the "Devices" block, loaded when it is opened): the publisher's own build
  //    and aliveness, and a device that left says when it was last seen.
  await page.click("details.devices > summary");
  const roster = await page.until(() => {
    const text = document.body.textContent ?? "";
    return text.includes("last seen") ? text : null;
  }, "the device that left is named with its last seen", 15_000);
  assert.match(roster, /publisher test · host · host connected/, "the publisher's build and aliveness, in one line");
  assert.match(roster, /walked-off\s+·\s+read\s+·\s+last seen web \d+s ago/, "last seen names the leg and the age");
  assert.match(roster, /owner browser\s+·\s+act\s+·\s+live\(web\)[\s\S]{0,80}\(this browser\)/, "this browser is live on the web leg, and marked as this browser");

  // 6. Settings: notifications state the truth of this browser and offer the one tap only when it can work;
  //    a sign-in key is created and attached for this device.
  await page.click("#menu");
  await page.until(() => (document.getElementById("settings") as HTMLDialogElement).open, "settings open");
  const push = await page.eval(() => ({
    status: document.getElementById("push-status")?.textContent ?? "",
    hidden: (document.getElementById("push-enable") as HTMLElement).hidden,
    support: (!("serviceWorker" in navigator) || !("PushManager" in window) || typeof Notification === "undefined") ? "unsupported" : Notification.permission,
  }));
  if (push.support === "unsupported") assert.deepEqual([push.status, push.hidden], ["Notifications: not supported in this browser. On an iPhone, add the app to the Home Screen first.", true]);
  else if (push.support === "granted") assert.equal(push.hidden, true);
  else {
    assert.equal(push.hidden, false, `the tap is offered when the browser has not answered: ${push.status}`);
    // A real pointer on the button: Firefox grants Notification.requestPermission() only inside a short-running
    // user-generated handler - a scripted click() is not one (measured: "may only be requested from inside a short
    // running user-generated event handler"), which is also what proves the tap stays on the handler's sync part.
    const at = await page.eval(() => { const r = (document.getElementById("push-enable") as HTMLElement).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await page.clickAt(at);
    const after = await page.eval(async () => {
      const before = document.getElementById("push-status")?.textContent ?? "";
      for (let i = 0; i < 20 && (document.getElementById("push-status")?.textContent ?? "") === before; i++) await new Promise((ok) => setTimeout(ok, 100));
      return { status: document.getElementById("push-status")?.textContent ?? "", hidden: (document.getElementById("push-enable") as HTMLElement).hidden, permission: Notification.permission };
    });
    if (after.permission !== "granted") {
      // Not granted: the line still tells the truth (it is not "enabled."), and the tap stays for a browser that will answer.
      assert.notEqual(after.status, "Notifications: enabled.", "a refusal subscribes nothing");
      assert.equal(after.hidden, false, "the tap stays offered");
    } else assert.deepEqual([after.status, after.hidden], ["Notifications: enabled.", true]);
    console.log(`push after a real tap in headless Firefox ${browser.ver}: permission ${after.permission}; ${after.status}`);
  }
  assert.match(await text(page, "key-status"), /Sign-in key for this browser: none\./, "a fresh browser has no sign-in key");
  await page.textClick("Create and attach sign-in key");
  const keyLine = await page.until(() => {
    const s = document.getElementById("key-status")?.textContent ?? "";
    return /Sign-in key for this browser: [A-Za-z0-9_-]+ \(created \d{4}-\d{2}-\d{2}\)\. Attached to this device\./.test(s) ? s : null;
  }, "the key is created and attached", 10_000);
  assert.doesNotMatch(keyLine, /did not go through/);
  await page.textClick("Close");
  await page.until(() => !(document.getElementById("settings") as HTMLDialogElement).open, "settings closed");

  // 7. The offer dialog: a phone proposes in Node; this browser — paired, with a key — is asked.
  const first = await propose(r, roomId, "new phone", "act");
  assert.equal(first.offered.approvers, 1, "this browser is the one approver");
  const dialog = () => page.until(() => {
    const d = document.getElementById("offer") as HTMLDialogElement;
    return d.open ? {
      name: document.getElementById("offer-name")?.textContent ?? "", room: document.getElementById("offer-room")?.textContent ?? "",
      scope: document.getElementById("offer-scope")?.textContent ?? "", noKey: (document.getElementById("offer-nokey") as HTMLElement).hidden === false,
      approveHidden: (document.getElementById("offer-approve") as HTMLElement).hidden,
    } : null;
  }, "the offer dialog");
  assert.deepEqual(await dialog(), { name: "new phone", room: "host", scope: "act", noKey: false, approveHidden: false });
  await page.click("#offer-deny");
  const denied = await expect(first.sock, "pair.denied");
  assert.equal(denied.reason, "denied on the phone", "a denied pair is answered, not swallowed");
  await page.until(() => !(document.getElementById("offer") as HTMLDialogElement).open, "the dialog closes");
  const second = await propose(r, roomId, "second phone", "read");
  await dialog();
  await page.eval((code) => { (document.getElementById("offer-code") as HTMLInputElement).value = code; return true; }, second.offered.code);
  await page.click("#offer-approve");
  const granted = await expect(second.sock, "pair.granted");
  assert.equal(granted.device.name, "second phone");
  assert.equal(granted.device.scope, "read");
  first.sock.close();
  second.sock.close();

  // 8. "Forget token" ends the session: the sign-in screen again, the token gone. (The browser's own confirm box is
  //    not the app's: the harness answers it with OK - forget the key too.)
  await page.eval(() => { window.confirm = () => true; return true; });
  await page.click("#menu");
  await page.until(() => (document.getElementById("settings") as HTMLDialogElement).open, "settings open again");
  await page.textClick("Forget token");
  await shown(page, "signin");
  assert.deepEqual(await page.eval(() => [(document.getElementById("token") as HTMLInputElement).value, localStorage.getItem("herdgate.token")]), ["", null]);
  assert.equal(await page.eval(() => (document.getElementById("settings") as HTMLDialogElement).open), false, "the settings dialog is closed with the session");

  // 9. A token the gate no longer knows (revoked while the browser kept it): the gate's 4001 signs the browser out.
  await submit(page, "signin-form", { token: ACCOUNT });
  await shown(page, "rooms");
  await page.eval(() => { localStorage.setItem("herdgate.token", "revoked-token-not-for-production"); return true; });
  await page.navigate(r.base + "/");
  await shown(page, "signin");
  assert.deepEqual(await page.eval(() => [(document.getElementById("token") as HTMLInputElement).value, localStorage.getItem("herdgate.token")]), ["", null], "the refused token is forgotten, not retried");
  //    (The reload made a new document, so the page's sockets are not counted here: the status pill is read instead.
  //    A retry would go through "offline" and connect again; a sign-out stays put.)
  assert.equal(await text(page, "status"), "signed out");
  await delay(2500);
  assert.deepEqual([await text(page, "status"), await hidden(page, "signin")], ["signed out", false], "no retry after the sign-out");

  // 10. The machine hangs up: the row says so plainly, and the room says it too.
  agent.close();
  await submit(page, "signin-form", { token: ACCOUNT });
  await shown(page, "rooms");
  await page.until(() => [...document.querySelectorAll("#room-list li .meta")].some((m) => m.textContent === "host offline"), "the row says host offline", 15_000);
  await page.click("#room-list li .rowbtn");
  await shown(page, "pair");
  await submit(page, "pair-form", { name: "owner browser", scope: "read" });
  await shown(page, "room");
  assert.equal(await text(page, "room-state"), "host offline");
  assert.match(await page.eval(() => document.getElementById("view")?.textContent ?? ""), /The host is not connected\. Start its publisher/);
  assert.deepEqual(page.err().filter((e) => !/WebSocket|4001|unknown account token/.test(e)), [], "no page errors beyond the refusals the test caused");
});
