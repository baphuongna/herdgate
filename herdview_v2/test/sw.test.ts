/*
 * FIX-SW1 unit checks for `public/sw.js`: the worker's fetch handler may never reject, because a
 * rejected `respondWith` is the page's "A ServiceWorker intercepted the request and encountered an
 * unexpected error" (the Firefox flake on the lazy attach chunk, requested right at app boot while
 * install/activate are still running). No browser is involved: the worker script runs in a `vm`
 * with a fake `caches`/`fetch`/`Response`/`Request`, and the fake cache models the browser
 * behaviour the race depends on — an operation on a handle whose cache has since been deleted
 * rejects (Firefox does this; a sweep can land between two `await`s of one in-flight fetch).
 *
 * The races pinned here, in the order the bug report describes them:
 *   (1) an asset fetch before install has opened any cache goes straight to the network and must
 *       not conjure the `unversioned` fallback cache into existence (activate's sweep would delete
 *       it while a handler still holds the handle);
 *   (2) an asset fetch in flight while `activate` sweeps the cache it resolved — both the fallback
 *       cache a pre-install fetch opened and a leftover cache from an older build;
 *   (3) `cache.put` rejecting (quota) must not throw away a response the network delivered;
 *   (4) offline navigation with and without the route's document in a usable cache (v2: no `/index.html`, O5 b);
 *   (5) live requests (`/ws`, `/v1/…`, `/__operator`, the health probe, vendor sources, `/sw.js`,
 *       `/shell.json`) are never answered by the worker.
 * Plus the S8b contract the fix must keep: precache by `shell.json`, cache-first for hashed names,
 * the sweep of old caches, the `unversioned` install fallback, and `hv-skip-waiting`.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ORIGIN = "http://127.0.0.1:9377";
const SW_SOURCE = readFileSync(fileURLToPath(new URL("../public/sw.js", import.meta.url)), "utf8");

/* ---------- The fake Cache Storage ---------- */

/** The one Response shape `sw.js` needs: ok/type/headers, clone, text, json. */
class FakeResponse {
  readonly status: number;
  readonly statusText: string;
  readonly ok: boolean;
  readonly type: string;
  readonly headers: Map<string, string>;
  readonly #body: string;

  constructor(body: unknown, init: { status?: number; statusText?: string; type?: string; headers?: Record<string, string> } = {}) {
    this.status = init.status ?? 200;
    this.statusText = init.statusText ?? "";
    this.ok = this.status >= 200 && this.status < 300;
    this.type = init.type ?? "basic";
    this.headers = new Map(Object.entries(init.headers ?? {}));
    this.#body = typeof body === "string" ? body : "";
  }

  clone(): FakeResponse {
    return new FakeResponse(this.#body, {
      status: this.status, statusText: this.statusText, type: this.type, headers: Object.fromEntries(this.headers),
    });
  }

  async text(): Promise<string> { return this.#body; }
  async json(): Promise<unknown> { return JSON.parse(this.#body); }
}

/** A Request stand-in: `sw.js` only reads url/method/mode/headers and hands it back to fetch/cache. */
class FakeRequest {
  readonly url: string;
  readonly method: string;
  readonly mode: string;
  readonly headers: Map<string, string>;

  constructor(input: string | { url: string }, init: { method?: string; mode?: string; headers?: Record<string, string> } = {}) {
    this.url = typeof input === "string" ? input : input.url;
    this.method = init.method ?? "GET";
    this.mode = init.mode ?? "cors";
    this.headers = new Map(Object.entries(init.headers ?? {}).map(([name, value]) => [name.toLowerCase(), value]));
  }
}

/** Shared mutable knobs between the network, the caches and the test. */
interface Knobs {
  offline: boolean;
  putRejects: boolean;
  net: (request: unknown) => Promise<FakeResponse>;
  handles: FakeCache[];
}

class FakeCache {
  readonly name: string;
  readonly #knobs: Knobs;
  readonly #entries = new Map<string, FakeResponse>();
  /** Set when `caches.delete` removed the store this handle points at. */
  deleted = false;

  constructor(name: string, knobs: Knobs) {
    this.name = name;
    this.#knobs = knobs;
  }

  #key(input: unknown): string {
    const url = typeof input === "string" ? input : (input as { url: string }).url;
    return new URL(url, ORIGIN).pathname;
  }

  #guard(op: string): void {
    if (this.deleted) throw new Error(`InvalidStateError: ${op}() on the deleted cache ${this.name}`);
  }

  async match(input: unknown): Promise<FakeResponse | undefined> {
    this.#guard("match");
    return this.#entries.get(this.#key(input));
  }

  async put(input: unknown, response: FakeResponse): Promise<void> {
    this.#guard("put");
    if (this.#knobs.putRejects) throw new Error("QuotaExceededError: the cache is full");
    this.#entries.set(this.#key(input), response.clone());
  }

  async add(request: unknown): Promise<void> {
    await this.put(request, await this.#knobs.net(request));
  }

  async addAll(requests: unknown[]): Promise<void> {
    for (const request of requests) await this.add(request);
  }

  /** Test-only: seed an entry without the network (the vm never calls this). */
  putForTest(key: string, body: string): void {
    this.#entries.set(new URL(key, ORIGIN).pathname, new FakeResponse(body));
  }
}

/**
 * Models the Cache Storage: `open` hands out live handles, `delete` removes the store and marks
 * every outstanding handle for that name dead (Firefox rejects a later `match`/`put` on them), and
 * re-`open`ing the same name is a fresh empty store.
 */
class FakeCaches {
  readonly #stores = new Map<string, FakeCache>();
  readonly #knobs: Knobs;

  constructor(knobs: Knobs) { this.#knobs = knobs; }

  async keys(): Promise<string[]> { return [...this.#stores.keys()]; }

  async open(name: string): Promise<FakeCache> {
    let store = this.#stores.get(name);
    if (!store) {
      store = new FakeCache(name, this.#knobs);
      this.#stores.set(name, store);
    }
    this.#knobs.handles.push(store);
    return store;
  }

  async delete(name: string): Promise<boolean> {
    const existed = this.#stores.delete(name);
    for (const handle of this.#knobs.handles) if (handle.name === name) handle.deleted = true;
    return existed;
  }

  /** Test seeding: a store with entries, bypassing install. */
  seed(name: string, entries: Record<string, string> = {}): void {
    const store = new FakeCache(name, this.#knobs);
    for (const [key, body] of Object.entries(entries)) store.putForTest(key, body);
    this.#stores.set(name, store);
  }
}

/* ---------- The fake network ---------- */

interface DeferredRoute { resolve: (response: FakeResponse) => void; promise: Promise<FakeResponse>; }

interface EnvOptions {
  /** The `/shell.json` body; null serves 404 (install falls back to `unversioned`). */
  manifest?: { version: string; assets: string[]; documents?: string[] } | null;
  /** pathname → response body for plain routes (status 200, type "basic"). */
  bodies?: Record<string, string>;
  noStore?: boolean;
}

function createEnv(options: EnvOptions = {}) {
  const manifest = "manifest" in options ? options.manifest : { version: "a1", assets: ["/offline.html", "/_next/static/chunks/entry-1.js", "/lang-boot.js"], documents: ["/", "/agents"] };
  const bodies = new Map<string, string>(Object.entries(options.bodies ?? {}));
  const headers: Record<string, string> = options.noStore ? { "cache-control": "private, no-store" } : {};
  /** Every pathname the network saw, in order (counting cache misses vs hits). */
  const requests: string[] = [];
  const deferred = new Map<string, DeferredRoute>();
  const knobs: Knobs = {
    offline: false,
    putRejects: false,
    handles: [],
    net: async (request: unknown): Promise<FakeResponse> => {
      const url = typeof request === "string" ? request : (request as { url: string }).url;
      const pathname = new URL(url, ORIGIN).pathname;
      requests.push(pathname);
      const pending = deferred.get(pathname);
      if (pending) {
        deferred.delete(pathname);
        return pending.promise;
      }
      if (knobs.offline) throw new TypeError("NetworkError: the network is offline");
      if (pathname === "/shell.json") {
        return manifest === null
          ? new FakeResponse("no manifest", { status: 404, headers })
          : new FakeResponse(JSON.stringify(manifest), { headers: { ...headers, "content-type": "application/json" } });
      }
      // A path without a dot is a document: the server answers it as HTML (a 404 for the one the test names).
      const type: Record<string, string> = pathname.includes(".") ? {} : { "content-type": "text/html; charset=utf-8" };
      return new FakeResponse(bodies.get(pathname) ?? `net:${pathname}`, { headers: { ...headers, ...type }, status: pathname === "/nope" ? 404 : 200 });
    },
  };
  const caches = new FakeCaches(knobs);

  /** A one-shot route whose response the test resolves later (an in-flight fetch). */
  const defer = (pathname: string): { resolve: (body?: string) => void } => {
    let settle!: (response: FakeResponse) => void;
    const promise = new Promise<FakeResponse>((resolve) => { settle = resolve; });
    deferred.set(pathname, { resolve: settle, promise });
    return { resolve: (body: string = `net:${pathname}`) => settle(new FakeResponse(body)) };
  };

  /* ---------- The worker itself, in a vm ---------- */

  const listeners = new Map<string, (event: unknown) => void>();
  const skipWaitingCalls: number[] = [];
  const self = {
    addEventListener: (type: string, listener: (event: unknown) => void): void => { listeners.set(type, listener); },
    location: { origin: ORIGIN },
    clients: { claim: async (): Promise<void> => {} },
    skipWaiting: async (): Promise<void> => { skipWaitingCalls.push(1); },
  };
  const sandbox: Record<string, unknown> = {
    self, caches, fetch: knobs.net, Request: FakeRequest, Response: FakeResponse, URL, console,
  };
  vm.createContext(sandbox);
  new vm.Script(SW_SOURCE, { filename: "sw.js" }).runInContext(sandbox);

  const fire = (type: string, event: unknown): void => {
    const listener = listeners.get(type);
    if (!listener) throw new Error(`sw.js registered no ${type} listener`);
    listener(event);
  };
  /** Fires install/activate and settles their waitUntil promises. */
  const fireLifecycle = async (type: "install" | "activate"): Promise<void> => {
    const pending: Promise<unknown>[] = [];
    fire(type, { waitUntil: (promise: Promise<unknown>) => { pending.push(promise); } });
    await Promise.allSettled(pending);
  };
  /** Fires a fetch event; reports whether the worker answered, and with what. */
  const fireFetch = async (pathname: string, init: { method?: string; mode?: string; headers?: Record<string, string> } = {}): Promise<{ handled: boolean; response?: FakeResponse; error?: Error }> => {
    let answer: Promise<unknown> | undefined;
    fire("fetch", { request: new FakeRequest(ORIGIN + pathname, init), respondWith: (promise: Promise<unknown>) => { answer = promise; } });
    const settled = answer;
    if (!settled) return { handled: false };
    try {
      return { handled: true, response: (await settled) as FakeResponse };
    } catch (error) {
      return { handled: true, error: error instanceof Error ? error : new Error(String(error)) };
    }
  };

  return {
    caches, defer, requests, fire, fireLifecycle, fireFetch, self, skipWaitingCalls,
    offline: { get: () => knobs.offline, set: (value: boolean) => { knobs.offline = value; } },
    putRejects: { get: () => knobs.putRejects, set: (value: boolean) => { knobs.putRejects = value; } },
    seed: (name: string, entries?: Record<string, string>) => caches.seed(name, entries),
  };
}

/* ---------- (5) live requests are never answered by the worker ---------- */

test("live requests never reach respondWith, whatever their method or origin", async () => {
  const env = createEnv();
  for (const pathname of ["/ws", "/v1/anything", "/__operator/login", "/herdview/health", "/herdview/credentials", "/herdview/vendor/a.js", "/sw.js", "/shell.json"]) {
    assert.equal((await env.fireFetch(pathname)).handled, false, `${pathname} must not be intercepted`);
  }
  // D1 (04/12): the icons are precached but a favicon load must not be intercepted — the app swaps the
  // tab icon at mount, and Firefox reports the cancelled interception as the page's "unexpected error".
  for (const pathname of ["/icon-192.png", "/icon-512.png", "/icon-maskable-512.png", "/apple-touch-icon.png"]) {
    assert.equal((await env.fireFetch(pathname)).handled, false, `${pathname} must not be intercepted`);
  }
  assert.equal((await env.fireFetch("/_next/static/chunks/attach-1.js", { method: "POST" })).handled, false, "a non-GET is not intercepted");
  let answered = false;
  env.fire("fetch", { request: new FakeRequest("http://elsewhere.example/_next/static/chunks/attach-1.js"), respondWith: () => { answered = true; } });
  assert.equal(answered, false, "a cross-origin request is not intercepted");
});

/* ---------- (1) a fetch before install has opened anything ---------- */

test("an asset fetch before any cache exists goes straight to the network and plants no cache", async () => {
  const env = createEnv();
  const result = await env.fireFetch("/_next/static/chunks/attach-1.js");
  assert.equal(result.error, undefined, "the handler must not reject (a rejected respondWith is the page's unexpected error)");
  assert.equal(result.response?.status, 200, "the network answers while it is alive");
  assert.equal(await result.response?.text(), "net:/_next/static/chunks/attach-1.js", "the body is the real network body");
  assert.notEqual(result.response?.status, 504, "no synthetic offline answer while the network is alive");
  // The plant the old code left behind: a `herdview-shell-unversioned` cache that activate's sweep
  // later deletes while fetch handlers still hold its handle.
  assert.deepEqual(await env.caches.keys(), [], "no fallback cache is created by a fetch");
});

/* ---------- (2) the hypothesised race: the fetch holds the cache the sweep deletes ---------- */

test("a fetch holding the fallback cache survives install and the activate sweep", async () => {
  const env = createEnv();
  // The fetch event lands before install has opened anything: the lazy chunk at app boot.
  const held = env.defer("/_next/static/chunks/attach-1.js");
  const pending = env.fireFetch("/_next/static/chunks/attach-1.js");
  // Install completes (manifest a1, precache), then activate sweeps everything but a1.
  await env.fireLifecycle("install");
  await env.fireLifecycle("activate");
  assert.deepEqual(await env.caches.keys(), ["herdview-shell-a1"], "the sweep removed the fallback cache install never owned");
  // The network delivers; the handler must answer with it, not with a rejection.
  held.resolve("attach-chunk-body");
  const result = await pending;
  assert.equal(result.error, undefined, "the handler must not reject when the cache it holds is swept away");
  assert.equal(result.response?.status, 200, "the network response is the answer");
  assert.equal(await result.response?.text(), "attach-chunk-body", "the body is the real network body");
  assert.notEqual(result.response?.status, 504, "no synthetic offline answer while the network is alive");
  // And the worker keeps working: the next chunk is cached and served as a hit.
  assert.equal((await env.fireFetch("/_next/static/chunks/attach-2.js")).error, undefined);
  const again = await env.fireFetch("/_next/static/chunks/attach-2.js");
  assert.equal(again.error, undefined);
  assert.equal(await again.response?.text(), "net:/_next/static/chunks/attach-2.js");
  assert.equal(env.requests.filter((path) => path === "/_next/static/chunks/attach-2.js").length, 1,
    "the second request is a cache hit, not another network round trip");
});

test("an in-flight fetch survives activate deleting the older cache it resolved", async () => {
  const env = createEnv();
  // A leftover shell cache from an older build: the newest one on disk.
  env.seed("herdview-shell-zz");
  const held = env.defer("/_next/static/chunks/attach-1.js");
  const pending = env.fireFetch("/_next/static/chunks/attach-1.js");
  // A new version installs (manifest a1) and activates; the sweep removes the leftover cache.
  await env.fireLifecycle("install");
  await env.fireLifecycle("activate");
  assert.deepEqual(await env.caches.keys(), ["herdview-shell-a1"], "the sweep removed the leftover cache");
  held.resolve("attach-chunk-body");
  const result = await pending;
  assert.equal(result.error, undefined, "the handler must not reject when its cache is deleted mid-flight");
  assert.equal(result.response?.status, 200, "the fetched response is returned, not lost");
  assert.equal(await result.response?.text(), "attach-chunk-body", "the body is the real network body");
});

test("a sweep that removes the cache current holds leaves the worker serving, and caching again", async () => {
  const env = createEnv();
  // Two leftovers; a fetch resolves the newest (zz) and the worker remembers it as current.
  env.seed("herdview-shell-a1", { "/": "old-index" });
  env.seed("herdview-shell-zz");
  const first = await env.fireFetch("/_next/static/chunks/attach-1.js");
  assert.equal(first.error, undefined);
  // Another worker version sweeps zz away (its activate deleted the cache this one still holds).
  assert.equal(await env.caches.delete("herdview-shell-zz"), true, "the cross-instance sweep removed zz");
  await env.fireLifecycle("activate");
  const second = await env.fireFetch("/_next/static/chunks/attach-2.js");
  assert.equal(second.error, undefined, "a fetch after the sweep must not reject on a dead handle");
  assert.equal(second.response?.status, 200, "the network answers");
  // A fresh install re-resolves, and the worker caches again: one network hit, then a cache hit.
  await env.fireLifecycle("install");
  const third = await env.fireFetch("/_next/static/chunks/attach-3.js");
  assert.equal(third.error, undefined);
  assert.equal(third.response?.status, 200);
  const fourth = await env.fireFetch("/_next/static/chunks/attach-3.js");
  assert.equal(fourth.error, undefined);
  assert.equal(await fourth.response?.text(), "net:/_next/static/chunks/attach-3.js");
  assert.equal(env.requests.filter((path) => path === "/_next/static/chunks/attach-3.js").length, 1,
    "the worker caches again after the sweep, instead of pinning a dead handle");
});

/* ---------- (3) quota: cache.put rejects ---------- */

test("a quota rejection on cache.put does not throw away the network response", async () => {
  const env = createEnv();
  await env.fireLifecycle("install");
  await env.fireLifecycle("activate");
  env.putRejects.set(true);
  const result = await env.fireFetch("/_next/static/chunks/attach-1.js");
  assert.equal(result.error, undefined, "the handler must not reject when put hits the quota");
  assert.equal(result.response?.status, 200, "the response the network delivered is still the answer");
  assert.equal(await result.response?.text(), "net:/_next/static/chunks/attach-1.js", "the body is the real network body");
  assert.notEqual(result.response?.status, 504, "no synthetic offline answer while the network is alive");
});

/* ---------- (4) offline navigation, with and without the shell ---------- */

test("an offline navigation is answered from the cached shell", async () => {
  const env = createEnv();
  await env.fireLifecycle("install");
  await env.fireLifecycle("activate");
  env.offline.set(true);
  const result = await env.fireFetch("/", { mode: "navigate" });
  assert.equal(result.error, undefined, "the navigation handler must not reject");
  assert.equal(result.response?.status, 200, "the cached document answers");
  assert.equal(await result.response?.text(), "net:/", "the body is the root document install stored");
});

test("an offline navigation with no usable cache answers 503, never a rejection", async () => {
  const bare = createEnv();
  bare.offline.set(true);
  const result = await bare.fireFetch("/", { mode: "navigate" });
  assert.equal(result.error, undefined, "with no cache at all the handler must not reject");
  assert.equal(result.response?.status, 503, "the offline page answers");
  assert.equal(await result.response?.text(), "<!doctype html><title>Offline</title>", "the built-in offline page answers");

  // A cache exists but holds no index: still answered, still no rejection.
  const seeded = createEnv();
  seeded.seed("herdview-shell-empty");
  seeded.offline.set(true);
  const empty = await seeded.fireFetch("/", { mode: "navigate" });
  assert.equal(empty.error, undefined, "a cache without the index must not make the handler reject");
  assert.equal(empty.response?.status, 503, "the offline page answers when the shell is missing");
});

/* ---------- the S8b contract the fix must keep ---------- */

test("install precaches shell.json and activate sweeps old caches; cache-first still holds", async () => {
  const env = createEnv({ manifest: { version: "a1", assets: ["/lang-boot.js", "/_next/static/chunks/entry-1.js"], documents: ["/", "/agents"] } });
  env.seed("herdview-shell-zz", { "/stale.js": "stale" });
  await env.fireLifecycle("install");
  await env.fireLifecycle("activate");
  assert.deepEqual(await env.caches.keys(), ["herdview-shell-a1"], "the old cache is swept, the versioned one stays");
  const cache = await env.caches.open("herdview-shell-a1");
  for (const key of ["/", "/agents", "/lang-boot.js", "/_next/static/chunks/entry-1.js", "/offline.html", "/shell.json"]) {
    assert.equal((await cache.match(key)) !== undefined, true, `${key} is precached`);
  }
  // Cache-first: the precached entry answers without another network round trip (install's own
  // precache fetch is the only request for that pathname).
  const result = await env.fireFetch("/_next/static/chunks/entry-1.js");
  assert.equal(result.error, undefined);
  assert.equal(await result.response?.text(), "net:/_next/static/chunks/entry-1.js", "the cached bytes answer");
  assert.equal(env.requests.filter((path) => path === "/_next/static/chunks/entry-1.js").length, 1,
    "a hashed hit never goes back to the network");
});

test("a failed manifest read still installs the unversioned document cache", async () => {
  const env = createEnv({ manifest: null });
  await env.fireLifecycle("install");
  await env.fireLifecycle("activate");
  assert.deepEqual(await env.caches.keys(), ["herdview-shell-unversioned"], "the documented fallback name is kept");
  const cache = await env.caches.open("herdview-shell-unversioned");
  assert.equal((await cache.match("/")) !== undefined, true, "the root document is cached");
});

test("the same worker never caches an authenticated no-store shell or falls back to an earlier cached copy", async () => {
  const env = createEnv({ noStore: true });
  env.seed("herdview-shell-old", { "/": "earlier shell", "/_next/static/chunks/entry-1.js": "earlier chunk" });
  await env.fireLifecycle("install");
  await env.fireLifecycle("activate");
  assert.deepEqual(await env.caches.keys(), []);
  assert.deepEqual(env.requests, ["/shell.json"], "no precache requests on a no-store origin");
  assert.equal((await env.fireFetch("/_next/static/chunks/entry-1.js")).handled, false);
  env.offline.set(true);
  assert.equal((await env.fireFetch("/", { mode: "navigate" })).handled, false, "an ended session is never served from storage");
});

test("hv-skip-waiting still calls skipWaiting", async () => {
  const env = createEnv();
  env.fire("message", { data: { type: "hv-skip-waiting" } });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(env.skipWaitingCalls.length, 1, "the reload message reaches skipWaiting");
});

/* ---------- v2 change 1: App Router (RSC) requests are never the worker's ---------- */

test("an RSC request (header or _rsc query) is never answered by the worker, so no flight payload is cached by pathname", async () => {
  const env = createEnv();
  await env.fireLifecycle("install");
  await env.fireLifecycle("activate");
  assert.equal((await env.fireFetch("/agents", { headers: { RSC: "1" } })).handled, false, "RSC header");
  assert.equal((await env.fireFetch("/agents?_rsc=abc12")).handled, false, "_rsc query");
  assert.equal((await env.fireFetch("/agents?_rsc=abc12", { headers: { RSC: "1", "Next-Router-Prefetch": "1" } })).handled, false, "prefetch");
  const cache = await env.caches.open("herdview-shell-a1");
  // The document install stored is the HTML, and a flight response was never put over it.
  assert.equal(await (await cache.match("/agents"))?.text(), "net:/agents");
});

test("the old behaviour, pinned: an unlisted same-origin non-asset GET used to be cache-first by pathname (stale for ever); now it is not touched", async () => {
  const env = createEnv();
  await env.fireLifecycle("install");
  await env.fireLifecycle("activate");
  const flight = await env.fireFetch("/agents.rsc");
  assert.equal(flight.handled, false, "not listed and not under /_next/static/: the network answers, nothing is stored");
  const cache = await env.caches.open("herdview-shell-a1");
  assert.equal(await cache.match("/agents.rsc"), undefined);
});

/* ---------- v2 change 1: cache-first is limited to /_next/static/ and the listed files ---------- */

test("cache-first applies to /_next/static/ and listed files only", async () => {
  const env = createEnv();
  await env.fireLifecycle("install");
  await env.fireLifecycle("activate");
  assert.equal((await env.fireFetch("/_next/static/chunks/lazy-9.js")).handled, true, "hashed chunk");
  assert.equal((await env.fireFetch("/lang-boot.js")).handled, true, "a file shell.json lists");
  assert.equal((await env.fireFetch("/herdview/anything.json")).handled, false, "an unlisted path");
  assert.equal((await env.fireFetch("/api/whatever")).handled, false, "an unlisted path");
});

test("a restarted worker (no memory) still knows the listed files from its own cache", async () => {
  const env = createEnv();
  env.seed("herdview-shell-a1", {
    "/shell.json": JSON.stringify({ version: "a1", assets: ["/lang-boot.js"] }),
    "/lang-boot.js": "cached-boot",
  });
  const unlisted = await env.fireFetch("/other.js");
  assert.equal(unlisted.handled, true, "the list is not in memory yet, so the decision is late and answers by passing through");
  assert.equal(await unlisted.response?.text(), "net:/other.js");
  assert.equal(await (await env.caches.open("herdview-shell-a1")).match("/other.js"), undefined, "and stores nothing");
  const listedHit = await env.fireFetch("/lang-boot.js");
  assert.equal(listedHit.handled, true);
  assert.equal(await listedHit.response?.text(), "cached-boot", "served from the cache");
  assert.deepEqual(env.requests, ["/other.js"], "the listed file never went to the network");
  assert.equal((await env.fireFetch("/another.js")).handled, false, "with the list now known an unlisted path is left alone");
});

/* ---------- v2 change 2 (O5 b): each route's document is cached on visit ---------- */

test("a visited route is stored under its own pathname and answered from it when the network is gone", async () => {
  const env = createEnv();
  await env.fireLifecycle("install");
  await env.fireLifecycle("activate");
  const online = await env.fireFetch("/insights", { mode: "navigate" });
  assert.equal(await online.response?.text(), "net:/insights");
  env.offline.set(true);
  const offline = await env.fireFetch("/insights", { mode: "navigate" });
  assert.equal(offline.error, undefined);
  assert.equal(offline.response?.status, 200, "the stored document answers");
  assert.equal(await offline.response?.text(), "net:/insights");
});

test("install stores the route documents shell.json names: /agents opens offline before it was ever visited", async () => {
  const env = createEnv();
  await env.fireLifecycle("install");
  await env.fireLifecycle("activate");
  env.offline.set(true);
  const result = await env.fireFetch("/agents/", { mode: "navigate" });
  assert.equal(await result.response?.text(), "net:/agents", "a trailing slash is the same document");
});

test("/machines/<id> is one document: any id opens offline once one was visited", async () => {
  const env = createEnv();
  await env.fireLifecycle("install");
  await env.fireLifecycle("activate");
  await env.fireFetch("/machines/host-1", { mode: "navigate" });
  env.offline.set(true);
  const other = await env.fireFetch("/machines/host-2", { mode: "navigate" });
  assert.equal(other.response?.status, 200);
  assert.equal(await other.response?.text(), "net:/machines/host-1", "the stored copy of the one /machines/_ document");
});

test("an unvisited route offline gets the offline page, never a rejection", async () => {
  const env = createEnv();
  await env.fireLifecycle("install");
  await env.fireLifecycle("activate");
  env.offline.set(true);
  const result = await env.fireFetch("/catalog", { mode: "navigate" });
  assert.equal(result.error, undefined);
  assert.equal(await result.response?.text(), "net:/offline.html", "the precached offline page");
});

test("the server's 404 is shown as the 404, not replaced by a stored page, and is not stored", async () => {
  const env = createEnv();
  await env.fireLifecycle("install");
  await env.fireLifecycle("activate");
  const result = await env.fireFetch("/nope", { mode: "navigate" });
  assert.equal(result.response?.status, 404);
  assert.equal(await (await env.caches.open("herdview-shell-a1")).match("/nope"), undefined);
});
