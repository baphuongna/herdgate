// §14.O.3 — the page's side: adopt the machine's remembered pairings, move this browser's own over,
// follow other tabs, and keep working (loudly) when the machine cannot store.
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { CloudDevice } from "../src/lib/client/cloudCredentials.ts";
import { savedHosts } from "../src/lib/client/cloudHosts.ts";
import { credentialMode, credentialStorage, FORGOTTEN_KEY, MachineMirror, MAX_ENTRIES, adoptMachineCredentials, parseEntries, resetCredentialSync, sameEntries, toMove } from "../src/lib/client/credential-sync.ts";
import { setToastSink, type NotifyToast } from "../src/lib/client/notify.ts";
import { until } from "./helpers.ts";

const GATE = "wss://gate.example.test/v1/device/ws";
const keyOf = (id: string) => `herdview.cloud.device.v1:${encodeURIComponent(GATE)}:${encodeURIComponent(id)}`;
const valueOf = (id: string, room = "Laptop") => JSON.stringify({ gate: GATE, id, roomId: `r_${id}`, name: "Herdview browser", roomName: room, scope: "act", secret: `s3cret-${id}` });
const A = [keyOf("d_aaaaaaaa"), valueOf("d_aaaaaaaa", "Laptop")] as [string, string];
const B = [keyOf("d_bbbbbbbb"), valueOf("d_bbbbbbbb", "Desktop")] as [string, string];
const C = [keyOf("d_cccccccc"), valueOf("d_cccccccc", "Forgotten")] as [string, string];

function fakeStorage(initial: Record<string, string> = {}): Storage {
  const map = new Map(Object.entries(initial));
  return {
    get length() { return map.size; },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
    removeItem: (k: string) => { map.delete(k); },
  } as Storage;
}

type Answer = { status: number; body?: string; type?: string };
type Reply = Answer | Error | (() => Promise<Reply>);
/** A queued reply as the answer the page gets: an error rejects, a function is asked first. */
async function answer(reply: Reply): Promise<Answer> {
  if (reply instanceof Error) throw reply;
  return typeof reply === "function" ? answer(await reply()) : reply;
}
interface Page {
  calls: Array<{ method: string; url: string; body?: { key: string; value?: string } }>;
  /** Queue one answer per call, in the order the page makes them; a function may compute or delay it. */
  next(reply: Reply): void;
  /** Wait until every call made so far has been answered. */
  settle(): Promise<void>;
  /** What the page said to the user. */
  toasts: NotifyToast[];
}

function withPage(t: TestContext, local: Storage): Page {
  const g = globalThis as unknown as Record<string, unknown>;
  const previous = { fetch: globalThis.fetch, storage: Object.getOwnPropertyDescriptor(globalThis, "localStorage"), event: g.StorageEvent, events: ["addEventListener", "removeEventListener", "dispatchEvent"].map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const) };
  Object.defineProperty(globalThis, "localStorage", { value: local, configurable: true });
  // A page is an event target; node's global object is not, so the test lends it one.
  const target = new EventTarget();
  for (const name of ["addEventListener", "removeEventListener", "dispatchEvent"]) {
    Object.defineProperty(globalThis, name, { value: (target as unknown as Record<string, () => unknown>)[name]!.bind(target), configurable: true, writable: true });
  }
  // The page announces a re-read as a `storage` event; a DOM-less runtime gets the same class to play with.
  (globalThis as { StorageEvent?: unknown }).StorageEvent = class extends Event {
    key: string | null;
    constructor(type: string, init: { key?: string | null } = {}) { super(type); this.key = init.key ?? null; }
  };
  const queue: Reply[] = [];
  let pending = 0;
  let idle: (() => void) | null = null;
  const toasts: NotifyToast[] = [];
  const page: Page = {
    calls: [],
    next: (reply) => { queue.push(reply); },
    settle: () => pending === 0 ? Promise.resolve() : new Promise((resolve) => { idle = resolve; }),
    toasts,
  };
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const body = typeof init?.body === "string" ? JSON.parse(init.body) as { key: string; value?: string } : undefined;
    page.calls.push({ method: init?.method ?? "GET", url, body });
    pending++;
    const reply = queue.shift();
    try {
      if (!reply) throw new Error(`unscripted fetch ${init?.method ?? "GET"} ${url}`);
      const settled = await answer(reply);
      // 204 has no body by definition, and Response refuses one.
      return new Response(settled.status === 204 ? null : settled.body ?? "", { status: settled.status, headers: { "content-type": settled.type ?? "application/json" } });
    } finally {
      pending--;
      // The page's own continuation after `await fetch(...)` is a microtask of this promise: settle a turn
      // later, when every caller has seen its answer (and may have made the next call).
      if (pending === 0 && idle) setTimeout(() => { if (pending === 0 && idle) { const done = idle; idle = null; done(); } }, 0);
    }
  }) as typeof fetch;
  resetCredentialSync();
  setToastSink((toast) => { toasts.push(toast); });
  t.after(() => {
    resetCredentialSync();
    setToastSink(null);
    globalThis.fetch = previous.fetch;
    if (previous.storage) Object.defineProperty(globalThis, "localStorage", previous.storage);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
    if (previous.event) (globalThis as { StorageEvent?: unknown }).StorageEvent = previous.event;
    else delete (globalThis as { StorageEvent?: unknown }).StorageEvent;
    for (const [name, descriptor] of previous.events) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete g[name];
    }
  });
  return page;
}

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 20));
/** Queue the machine's answer to the boot question, then ask it. */
const adopted = async (page: Page, entries: Array<[string, string]>) => {
  page.next({ status: 200, body: JSON.stringify({ entries }) });
  return adoptMachineCredentials();
};
/** Another tab of this browser says it changed the machine's memory. */
const anotherTab = () => {
  const other = new BroadcastChannel("herdview.credentials.v1");
  other.postMessage("changed");
  setTimeout(() => other.close(), 50).unref();
};

test("the payload is all or nothing: a list of device entries, or the page stays on its browser", () => {
  assert.deepEqual(parseEntries({ entries: [A] }), [A]);
  assert.deepEqual(parseEntries({ entries: [] }), []);
  for (const bad of [null, {}, { entries: {} }, { entries: [[A[0]]] }, { entries: [[A[0], A[1], 1]] }, { entries: [["herdview.prefs.v1:lang", "vi"]] }, { entries: [[A[0], 5]] }, { entries: [[A[0], "x".repeat(4097)]] }, { entries: Array.from({ length: MAX_ENTRIES + 1 }, () => A) }]) {
    assert.equal(parseEntries(bad), null, JSON.stringify(bad)?.slice(0, 60));
  }
});

test("what moves to the machine: this browser's own entries the machine lacks — never one this browser forgot", () => {
  const local = fakeStorage({ [B[0]]: B[1], [C[0]]: C[1], "herdview.prefs.v1:lang": "vi", [FORGOTTEN_KEY]: JSON.stringify([C[0]]) });
  assert.deepEqual(toMove(local, new Map([A])), [B], "B moves; A is already there; C was forgotten here");
  assert.deepEqual(toMove(local, new Map([A, B])), []);
  assert.deepEqual(toMove(null, new Map()), []);
  assert.equal(sameEntries(new Map([A]), new Map([A])), true);
  assert.equal(sameEntries(new Map([A]), new Map([A, B])), false);
  assert.equal(sameEntries(new Map([A]), new Map([[A[0], "other"]])), false, "a changed entry is a change");
});

test("the mirror is a storage: synchronous for the page, and every change of this page is reported", () => {
  const mirror = new MachineMirror([A]);
  const changes: Array<[string, string | null]> = [];
  mirror.onChange = (key, value) => changes.push([key, value]);
  assert.equal(mirror.length, 1);
  assert.equal(mirror.key(0), A[0]);
  assert.equal(mirror.key(1), null);
  assert.equal(mirror.getItem(A[0]), A[1]);
  assert.equal(mirror.getItem("nothing"), null);
  mirror.setItem(B[0], B[1]);
  assert.equal(mirror.length, 2);
  mirror.setItem(B[0], "changed");
  assert.equal(mirror.getItem(B[0]), "changed");
  mirror.removeItem("nothing");
  mirror.removeItem(A[0]);
  assert.equal(mirror.getItem(A[0]), null);
  assert.deepEqual(changes, [[B[0], B[1]], [B[0], "changed"], [A[0], null]], "an unchanged removal is not a change");
});

test("a page served with a device store adopts it at boot: the machine's entries, this browser's moved over, its forgotten ones left out", async (t) => {
  const local = fakeStorage({ [B[0]]: B[1], [C[0]]: C[1], "herdview.prefs.v1:lang": "vi", [FORGOTTEN_KEY]: JSON.stringify([C[0]]) });
  const page = withPage(t, local);
  let signals = 0;
  globalThis.addEventListener("storage", () => { signals++; });
  assert.equal(credentialMode(), "browser", "before the boot call");
  assert.deepEqual(savedHosts(credentialStorage()).map((host) => host.roomName), ["Desktop", "Forgotten"], "the browser's own two, until then");
  page.next({ status: 200, body: JSON.stringify({ entries: [A] }) });
  page.next({ status: 204 }); // B's upload
  assert.equal(await adoptMachineCredentials(), true);
  assert.equal(credentialMode(), "machine");
  await page.settle();
  assert.deepEqual(savedHosts(credentialStorage()).map((host) => host.roomName), ["Laptop", "Desktop"], "the machine's, then the one that moved; the forgotten one is not back");
  assert.deepEqual(page.calls.filter((call) => call.method === "PUT").map((call) => call.body), [{ key: B[0], value: B[1] }], "only B was uploaded, once");
  assert.equal(page.calls[0]?.method, "GET");
  assert.equal(page.calls[0]?.url, "/herdview/credentials");
  assert.equal(local.getItem(B[0]), null, "this browser keeps no second copy of what moved");
  assert.equal(local.getItem(C[0]), null, "nor of what it forgot");
  assert.equal(local.getItem("herdview.prefs.v1:lang"), "vi", "and its other keys are none of this' business");
  assert.equal(local.getItem(FORGOTTEN_KEY), JSON.stringify([C[0]]), "the tombstone stays, so the stale copy is never uploaded later");
  assert.equal(signals, 1, "the saved-host lists are told to re-read, once");
  assert.equal(await adoptMachineCredentials(), true, "asked again, it answers the same adoption, not a second one");
  assert.equal(page.calls.length, 2, "and sends nothing more");
});

test("without the endpoint nothing changes: a 404, a dev server's HTML, or a network error leave the browser as the only memory", async (t) => {
  const local = fakeStorage({ [B[0]]: B[1] });
  const page = withPage(t, local);
  for (const reply of [{ status: 404 }, { status: 200, body: "<!doctype html><title>app</title>", type: "text/html" }, { status: 200, body: "{not json" }]) {
    resetCredentialSync();
    page.next(reply);
    assert.equal(await adoptMachineCredentials(), false, JSON.stringify(reply));
    assert.equal(credentialMode(), "browser");
    assert.equal(credentialStorage(), local, "the browser's storage is still the one in use");
    assert.equal(local.getItem(B[0]), B[1], "and nothing was touched");
  }
  resetCredentialSync();
  page.next(new Error("offline"));
  assert.equal(await adoptMachineCredentials(), false);
  assert.equal(credentialMode(), "browser");
  assert.equal(page.calls.length, 4, "one question each, no retries inside a page");
});

test("a change goes to the machine; one the machine cannot take stays with this page, is said once, and does not block the page", async (t) => {
  const page = withPage(t, fakeStorage());
  await adopted(page, [A]);
  await page.settle();
  const store = credentialStorage()!;
  page.next({ status: 204 });
  store.setItem(B[0], B[1]);
  assert.equal(store.getItem(B[0]), B[1], "visible at once");
  await page.settle();
  assert.equal(credentialMode(), "machine");
  assert.deepEqual(page.calls.at(-1), { method: "PUT", url: "/herdview/credentials", body: { key: B[0], value: B[1] } });
  // The machine refuses the next one.
  page.next({ status: 507 });
  store.setItem(keyOf("d_dddddddd"), valueOf("d_dddddddd", "Third"));
  assert.equal(credentialMode(), "machine", "not before the answer");
  await page.settle();
  assert.equal(credentialMode(), "readonly");
  assert.equal(store.getItem(keyOf("d_dddddddd")), valueOf("d_dddddddd", "Third"), "still this page's, for as long as it lives");
  assert.equal(page.toasts.length, 1);
  assert.match(page.toasts[0]!.message, /could not remember the pairing/);
  assert.equal(page.toasts[0]!.tone, "danger");
  assert.equal(JSON.stringify(page.toasts).includes("s3cret"), false, "no secret in the toast");
  page.next(new Error("down"));
  store.setItem(keyOf("d_eeeeeeee"), valueOf("d_eeeeeeee"));
  await page.settle();
  assert.equal(page.toasts.length, 1, "said once per page, not per write");
  // It comes back: the next change that lands restores the mode and tells the dialog.
  let told = 0;
  page.next({ status: 204 });
  store.setItem(keyOf("d_ffffffff"), valueOf("d_ffffffff"));
  await page.settle();
  assert.equal(credentialMode(), "machine");
});

test("forgetting in a signed-in browser forgets on the machine, and is remembered here so the stale copy never returns", async (t) => {
  const local = fakeStorage();
  const page = withPage(t, local);
  await adopted(page, [A]);
  await page.settle();
  // The device the fleet would forget: loaded from the storage the page now uses.
  const device = CloudDevice.saved(GATE, credentialStorage())[0]!;
  page.next({ status: 204 });
  assert.equal(device.forget(credentialStorage()), true);
  assert.equal(credentialStorage()!.getItem(A[0]), null);
  await page.settle();
  assert.deepEqual(page.calls.at(-1), { method: "DELETE", url: `/herdview/credentials?key=${encodeURIComponent(A[0])}`, body: undefined });
  assert.deepEqual(JSON.parse(local.getItem(FORGOTTEN_KEY)!), [A[0]], "a tombstone in this browser");
  assert.deepEqual(toMove(local, new Map()), [], "a later boot would not upload it again");
  device.discard();
});

test("another tab's change arrives without a reload; this page's own write still in flight is not undone by it", async (t) => {
  const page = withPage(t, fakeStorage());
  await adopted(page, [A]);
  await page.settle();
  let signals = 0;
  globalThis.addEventListener("storage", () => { signals++; });
  // Another tab says something changed: the machine now holds B as well.
  page.next({ status: 200, body: JSON.stringify({ entries: [A, B] }) });
  anotherTab();
  await new Promise<void>((resolve) => {
    const check = () => { if (signals > 0) resolve(); else setTimeout(check, 10); };
    check();
  });
  assert.equal(credentialStorage()!.getItem(B[0]), B[1], "re-read from the machine");
  assert.equal(signals, 1);
  // This page writes C; before that PUT lands, a re-read brings a snapshot without C.
  let release!: () => void;
  page.next(() => new Promise((resolve) => { release = () => resolve({ status: 204 }); }));
  credentialStorage()!.setItem(C[0], C[1]);
  page.next({ status: 200, body: JSON.stringify({ entries: [A, B] }) });
  anotherTab();
  await tick();
  assert.equal(credentialStorage()!.getItem(C[0]), C[1], "the entry in flight survives the snapshot");
  release();
  await page.settle();
  assert.equal(credentialStorage()!.getItem(C[0]), C[1]);
  // A re-read that changes nothing says nothing.
  signals = 0;
  const callsBefore = page.calls.length;
  page.next({ status: 200, body: JSON.stringify({ entries: [A, B, C] }) });
  anotherTab();
  await until(() => page.calls.length > callsBefore);
  await page.settle();
  assert.equal(page.calls.at(-1)?.method, "GET", "the machine was asked again");
  assert.equal(signals, 0, "no event for no change");
});
