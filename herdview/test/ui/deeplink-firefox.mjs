// node test/ui/deeplink-firefox.mjs /absolute/path/to/build
//
// D01 (O.5a) — a pane link carries its host. Measured against an isolated loopback Gate with two
// rooms, each over its own scripted core, and the two hosts holding a pane with the same key
// (`w8:p1` — the collision the owner measured between this machine and the laptop):
//   (a) `#host=<fingerprint of B>&pane=tui:w8:p1` opens B's pane, with A holding the same key;
//   (b) the old `#pane=tui:w8:p1` asks: the chooser lists both hosts and nothing is opened on
//       either — never "the first host" — and the address bar is left as it arrived meanwhile;
//   (c) picking B in the chooser opens B's pane and the address bar becomes
//       `#host=<fingerprint of B>&pane=tui:w8:p1`, so a copied URL keeps its host;
//   (d) a reload with that URL opens B's pane again, with no question;
//   (e) a fingerprint that names no host of this fleet asks and offers nothing; a pane the named
//       host does not have opens nothing and asks nothing; a malformed link is not a link.
// The phone block repeats (b) and (c) with the kit Sheet in place of the centered Dialog.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { HerdviewCore } from "../../adapter/core.ts";
import { FakeBackend } from "../helpers.ts";
import { firefox } from "./firefox.mjs";
import { localCloud } from "../fixtures/cloud-local.ts";
import { cloudHostId } from "../../src/lib/client/hosts.ts";
import { hostFingerprint } from "../../src/lib/client/host-fingerprint.ts";

if (!process.argv[2]) throw new Error("Pass the production build directory.");
const dist = resolve(process.argv[2]);

const ROOM_A = "Synthetic TUI";
const ROOM_B = "Second TUI";
const KEY = "tui:w8:p1";
const LINK_KEY = encodeURIComponent(KEY);

/** A host whose Herdr TUI reports one space with `panes`; every read answers from this one table. */
function coreOf(tag, label, panes) {
  const tui = new FakeBackend("tui");
  const rpc = tui.rpc.bind(tui);
  const all = panes.map((pane) => ({ ...pane, cwd: `/fixture/${tag}`, workspace_id: "w8", tab_id: "t8" }));
  tui.rpc = (method, params, scope) => {
    tui.rpcError = null;
    tui.rpcResult = method === "session.snapshot" ? { snapshot: {
      focused_pane_id: all[0].pane_id, panes: all, workspaces: [{ workspace_id: "w8", label }],
      tabs: [{ workspace_id: "w8", tab_id: "t8", label: `${tag} tab` }],
    } } : method === "terminal.list" ? { terminals: [] }
      : method === "pane.read" ? { text: `[${tag}] ${params?.pane_id ?? ""}\r\n$ ` } : {};
    return rpc(method, params, scope);
  };
  return new HerdviewCore({ backends: [tui] });
}
/** Two panes per host: the focused `first` (what a fresh page shows on its own) and the shared `w8:p1`. */
const panesOf = () => [
  { pane_id: "first", label: "first pane", agent_status: "working" },
  { pane_id: "w8:p1", label: "shared key", agent_status: "idle" },
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const set = (p, name, value) => p.eval((name, value) => {
  const label = [...document.querySelectorAll("dialog[open] label")].find((el) => el.textContent.includes(name));
  const input = label?.querySelector("input") ?? document.getElementById(label?.htmlFor ?? "");
  if (!input) throw new Error(`Input not found: ${name}`);
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}, name, value);
/** The connection dialog's Cloud Gate step (as test/ui/fleet-firefox.mjs opens it). */
const openGate = async (p, endpoint) => {
  const connectVisible = await p.eval(() => [...document.querySelectorAll("button")].some((el) => el.textContent.trim() === "Connect" && el.getClientRects().length > 0));
  if (connectVisible) await p.textClick("Connect");
  else {
    await p.click('[data-testid="hv-host-menu-trigger"]');
    await p.textClick("Host connection…", ".hv-host-menu .ui-pmc__item");
    await p.until(() => !!document.querySelector("dialog[open]"), "the connection dialog opened from the host card");
  }
  await p.textClick("Cloud Gate", '[role="radio"]');
  await set(p, "Cloud Gate", endpoint);
};
/** Pair a device on `room` and remember it (as test/ui/fleet-firefox.mjs does). */
const pair = async (p, cloud, room) => {
  let filled;
  cloud.loadOwner({ start(token) { filled = set(p, "Gate account token", token); } });
  await filled;
  await p.textClick("Load hosts to pair");
  await p.until((name) => [...document.querySelectorAll("dialog[open] option")].some((e) => e.textContent.includes(name)), `roster with ${room}`, 6000, room);
  const picked = await p.eval((name) => {
    const select = [...document.querySelectorAll("dialog[open] select")].find((el) => [...el.options].some((o) => o.textContent.includes(name)));
    const option = select && [...select.options].find((o) => o.textContent.includes(name));
    if (!option) return null;
    select.value = option.value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
    return option.value;
  }, room);
  assert.ok(picked, `the roster offers ${room}`);
  await p.click('dialog[open] input[type=checkbox]');
  await p.textClick("Pair device");
  await p.until(() => document.querySelector("dialog[open]")?.textContent.includes("Adapter ready"), "adapter hello");
  assert.equal(cloud.ownerLeaked(await p.eval(() => JSON.stringify({ text: document.body.innerText, storage: { ...localStorage } }))), false);
  await p.textClick("Close", "dialog[open] button");
  await p.until(() => !document.querySelector("dialog[open]"), "the connection dialog closed");
};
/** The saved devices of this browser: gate, id and the room's name — never the secret. */
const savedDevices = (p) => p.eval(() => Object.keys(localStorage).filter((k) => k.startsWith("herdview.cloud.device.v1:")).map((k) => {
  const v = JSON.parse(localStorage.getItem(k));
  return { gate: v.gate, id: v.id, roomName: v.roomName };
}));

const ONLINE_HOSTS = '[data-testid="x4-explorer"] .hv-x4-node:has(> .hv-x4-machine[data-kind="herdr"])[data-state="online"]';
const headerHost = (p) => p.eval(() => (document.querySelector('[data-testid="hv-host-menu-trigger"]')?.getAttribute("title") ?? "").split(" · ")[0] ?? "");
/** The primary frame's text (the fixture writes `[a] <pane id>` / `[b] <pane id>`). */
const frame = (p) => p.eval(() => document.querySelector(".hv-term-body")?.innerText ?? "");
const hash = (p) => p.eval(() => location.hash);
/** The chooser as drawn: open or not, its rows, and the reason line. */
const chooser = (p) => p.eval(() => {
  const dialog = document.querySelector('[data-testid="deeplink-chooser"][open]');
  if (!dialog) return { open: false, rows: [], reason: "", sheet: false };
  const reason = dialog.querySelector("p");
  return {
    open: true,
    sheet: dialog.classList.contains("hv-sheet"),
    title: dialog.querySelector("h2, h1")?.textContent?.trim() ?? "",
    reason: reason?.textContent?.trim() ?? "",
    // The reason is a sentence that says why the chooser is asking; a one-line clamp cut it at both
    // frames (measured: 547 px of text in a 492 px head on a desk, 322 px on a phone).
    reasonCut: reason ? reason.scrollWidth > reason.clientWidth + 1 || reason.scrollHeight > reason.clientHeight + 1 : null,
    hints: [...dialog.querySelectorAll(".hv-dialog__hint")].map((node) => node.textContent.trim()).length,
    rows: [...dialog.querySelectorAll('[data-testid="deeplink-candidate"]')].map((row) => ({
      host: row.getAttribute("data-host") ?? "", pane: row.getAttribute("data-pane") ?? "", text: row.textContent.replace(/\s+/g, " ").trim(),
    })),
  };
});
const pickRow = (p, hostId) => p.eval((hostId) => {
  const row = [...document.querySelectorAll('[data-testid="deeplink-candidate"]')].find((el) => el.getAttribute("data-host") === hostId);
  if (!row) throw new Error(`No candidate row for ${hostId}`);
  row.querySelector("button")?.click();
}, hostId);

let cloud;
let browser;
try {
  cloud = await localCloud(dist);
  await cloud.startHost(true, coreOf("a", "sample-app", panesOf()), ROOM_A);
  await cloud.startHost(true, coreOf("b", "fleet-api", panesOf()), ROOM_B);

  for (const [preset, size] of [["desktop", { width: 1440, height: 900 }], ["phone", { width: 390, height: 740 }]]) {
    browser = await firefox({ preset });
    const p = await browser.page(cloud.base + "/?offline", size);
    await openGate(p, cloud.endpoint);
    await pair(p, cloud, ROOM_A);
    await p.navigate(cloud.base + "/?offline");
    await sleep(400);
    await openGate(p, cloud.endpoint);
    await pair(p, cloud, ROOM_B);
    const devices = await savedDevices(p);
    assert.equal(devices.length, 2, "two devices are saved");
    const idOf = (room) => { const d = devices.find((item) => item.roomName === room); assert.ok(d, `a saved device for ${room}`); return cloudHostId(d.gate, d.id); };
    const A = idOf(ROOM_A);
    const B = idOf(ROOM_B);
    // The same function the page runs: a paired host's fingerprint reads the same on every device.
    const fpA = hostFingerprint(A);
    const fpB = hostFingerprint(B);
    assert.notEqual(fpA, fpB, "two hosts, two fingerprints");
    let state;

    if (preset === "desktop") {
      /* ---------- (a) the D01 link opens the host its fingerprint names ---------- */
      const linkB = `#host=${fpB}&pane=${LINK_KEY}`;
      await p.navigate(`${cloud.base}/${linkB}`);
      await p.until((selector) => document.querySelectorAll(selector).length === 2, "both paired hosts online", 15_000, ONLINE_HOSTS);
      await p.until((pattern) => (document.querySelector(".hv-term-body")?.innerText ?? "").includes(pattern), "B's pane is the one opened", 15_000, "[b] w8:p1");
      assert.equal(await headerHost(p), ROOM_B, "the Workbench shows the host the link names, although A holds the same key and was paired first");
      await p.until((expected) => location.hash === expected, "the address bar keeps the link", 4000, linkB);
      assert.equal(await chooser(p).then((state) => state.open), false, "no question: the link named its host");
      await p.screenshot();

      /* Same workspace and pane key: tool tabs and their cwd belong to their host. */
      await p.eval((hash) => { location.hash = hash; }, `#host=${fpA}&pane=${LINK_KEY}`);
      await p.until((pattern) => (document.querySelector('.hv-term-body')?.innerText ?? '').includes(pattern), 'A shared pane', 15000, '[a] w8:p1');
      await p.click('button[data-testid="pane-tools"]');
      await p.textClick('Git…', '[role="menuitem"]');
      await p.until(() => document.querySelector('[data-testid="git-tab"]')?.getAttribute('title') === '/fixture/a', 'A Git tab cwd');
      await p.eval((hash) => { location.hash = hash; }, linkB);
      await p.until((pattern) => (document.querySelector('.hv-term-body')?.innerText ?? '').includes(pattern), 'B shared pane without A tool', 15000, '[b] w8:p1');
      assert.equal(await p.eval(() => !!document.querySelector('[data-testid="git-tab"]')), false, 'B does not inherit A Git tab');
      await p.click('button[data-testid="pane-tools"]');
      await p.textClick('Git…', '[role="menuitem"]');
      await p.until(() => document.querySelector('[data-testid="git-tab"]')?.getAttribute('title') === '/fixture/b', 'B Git tab cwd');

      /* ---------- (e) a fingerprint of no host of this fleet asks, and offers nothing ---------- */
      await p.navigate(`${cloud.base}/#host=000000000000&pane=${LINK_KEY}`);
      await p.until((selector) => document.querySelectorAll(selector).length === 2, "both paired hosts online again", 15_000, ONLINE_HOSTS);
      await p.until(() => !!document.querySelector('[data-testid="deeplink-chooser"][open]'), "the chooser asks about the unknown host", 15_000);
      state = await chooser(p);
      assert.equal(state.open, true);
      assert.equal(state.reason, "This link names a host that is not in your fleet.");
      assert.deepEqual(state.rows, [], "said, with nothing to open: A holds the pane and is not offered");
      await p.click('[data-testid="deeplink-chooser"] .ui-dlgc__close');
      await p.until(() => !document.querySelector('[data-testid="deeplink-chooser"][open]'), "the × closes it");
      assert.equal(await frame(p).then((text) => text.includes("[a] w8:p1")), false, "nothing was opened on a guess");

      /* ---------- (e) a pane the named host does not have: nothing opens, nothing is asked ---------- */
      // First move B to its other pane by a D01 link (the per-host remembered pane, C22, is what a
      // fresh page shows on its own — it must not be mistaken for a pane a link opened).
      await p.navigate(`${cloud.base}/#host=${fpB}&pane=tui%3Afirst`);
      await p.until((pattern) => (document.querySelector(".hv-term-body")?.innerText ?? "").includes(pattern), "B's other pane by link", 15_000, "[b] first");
      const before = await headerHost(p);
      await p.navigate(`${cloud.base}/#host=${fpA}&pane=tui%3Anope`);
      await p.until((selector) => document.querySelectorAll(selector).length === 2, "both paired hosts online again", 15_000, ONLINE_HOSTS);
      await p.until((pattern) => (document.querySelector(".hv-term-body")?.innerText ?? "").includes(pattern), "the remembered pane is on screen", 15_000, "[b] first");
      await sleep(1200);
      assert.equal(await chooser(p).then((state) => state.open), false, "no question for a pane that is gone");
      assert.equal((await frame(p)).includes("nope"), false, "nothing was opened: not a pane that does not exist");
      assert.equal(await headerHost(p), before, "nor was the screen moved to a guess");

      /* ---------- (e) a malformed link is not a link ---------- */
      const malformed = `#host=${fpB}&pane=${LINK_KEY}&pane=x`;
      await p.navigate(`${cloud.base}/${malformed}`);
      await p.until((selector) => document.querySelectorAll(selector).length === 2, "both paired hosts online again", 15_000, ONLINE_HOSTS);
      await p.until((pattern) => (document.querySelector(".hv-term-body")?.innerText ?? "").includes(pattern), "the app renders its remembered pane", 15_000, "[b] first");
      await sleep(1200);
      assert.equal(await chooser(p).then((state) => state.open), false, "a repeated field is not a link");
      assert.equal(await hash(p), malformed, "and the address bar is left alone");
      assert.equal((await frame(p)).includes("w8:p1"), false, "the pane the link would have named was not opened");
    }

    /* ---------- (b) the old link asks: both hosts are candidates, nothing is opened ---------- */
    const legacy = `#pane=${LINK_KEY}`;
    await p.navigate(`${cloud.base}/${legacy}`);
    await p.until((selector) => document.querySelectorAll(selector).length === 2, "both paired hosts online", 15_000, ONLINE_HOSTS);
    // The local line never answers in this fixture, so the follow waits its full 10 s before asking.
    await p.until(() => !!document.querySelector('[data-testid="deeplink-chooser"][open]'), "the chooser asks which host", 20_000);
    state = await chooser(p);
    state = await chooser(p);
    assert.equal(state.open, true);
    assert.equal(state.sheet, preset === "phone", preset === "phone" ? "the compact frame asks with the kit Sheet" : "a wide frame asks with the Dialog");
    assert.equal(state.title, "Open this pane on which host?");
    assert.equal(state.reason, "The link does not name its host, and another host could hold a pane with the same name.");
    assert.equal(state.reasonCut, false, "the reason is readable, not ellipsised away");
    assert.equal(state.hints, 1, "the chooser says which key closes it");
    assert.deepEqual(state.rows.map((row) => row.host).sort(), [A, B].sort(), "both hosts that hold the pane are candidates");
    assert.deepEqual(state.rows.map((row) => row.pane), [KEY, KEY]);
    // `textContent` joins the row's label and meta with no separator; the accessible name has the comma.
    assert.deepEqual(state.rows.map((row) => row.text).sort(), [`${ROOM_A}Connected`, `${ROOM_B}Connected`].sort(), "each row names its host and its status");
    assert.equal((await frame(p)).includes("w8:p1"), false, "no pane was opened before the choice — never the first host");
    assert.equal(await hash(p), legacy, "the address bar is not rewritten under a link that has not opened");
    await p.screenshot();

    /* ---------- (c) picking B opens B's pane and the address bar carries B ---------- */
    await pickRow(p, B);
    await p.until(() => !document.querySelector('[data-testid="deeplink-chooser"][open]'), "the chooser closed");
    await p.until((pattern) => (document.querySelector(".hv-term-body")?.innerText ?? "").includes(pattern), "B's pane opened", 15_000, "[b] w8:p1");
    assert.equal(await headerHost(p), ROOM_B);
    await p.until((expected) => location.hash === expected, "the address bar now names B", 4000, `#host=${fpB}&pane=${LINK_KEY}`);
    assert.equal(await hash(p), `#host=${fpB}&pane=${LINK_KEY}`, "a copied URL keeps its host");

    /* ---------- (d) a reload with that URL opens B's pane again, with no question ---------- */
    await p.navigate(`${cloud.base}/#host=${fpB}&pane=${LINK_KEY}`);
    await p.until((pattern) => (document.querySelector(".hv-term-body")?.innerText ?? "").includes(pattern), "the reload opens B's pane", 15_000, "[b] w8:p1");
    assert.equal(await headerHost(p), ROOM_B);
    assert.equal(await chooser(p).then((state) => state.open), false, "no question on the reload");
    await sleep(800);
    assert.equal((await frame(p)).includes("[b] w8:p1"), true, "and it stays on B's pane");
    await p.screenshot();

    console.log(`Firefox ${browser.ver}: deeplink ${preset} — ${preset === "desktop" ? "the #host link opens the host it names, an unknown fingerprint asks with nothing to offer, a missing pane and a malformed link open nothing; " : ""}the old #pane link asks with both hosts, one tap opens B and the address bar becomes #host=<B>&pane=…, and a reload with it opens B again`);
    // Two lines are this fixture's, not the app's (as in fleet-firefox.mjs): the gate PWA's CSP and
    // the local bridge this fixture deliberately does not run. Everything else in the console fails.
    const expected = /Content-Security-Policy: .*style-src|ws:\/\/127\.0\.0\.1:\d+\/ws/;
    assert.deepEqual(p.err().filter((text) => !expected.test(text)), []);
    await browser.close();
    browser = undefined;
  }
} finally {
  await browser?.close();
  await cloud?.close();
}
