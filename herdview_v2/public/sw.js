/*
 * Herdview's app-shell service worker (checklist I01, I02). Hand-written: this slice may not add a
 * dependency, so there is no Workbox here.
 *
 * - The shell list is generated at build time: `vite.config.ts` emits `/shell.json` with the build
 *   version and the hashed asset names. Install precaches exactly those files, one at a time, with
 *   `cache: "reload"`. A new build changes the bytes of this file (the build appends the version),
 *   so the browser installs a new worker.
 * - Navigations try the network first and fall back to the cached shell, then to `/offline.html`.
 *   The shell for any URL is always `index.html`: the app decides what to render from its state.
 * - `/ws`, `/v1/`, `/__operator`, the health probe and vendor sources are never cached: the protocol
 *   is a live socket and a cached frame would be a lie about session state. The four icons are precached
 *   for the installed app but not intercepted either (D1): the app swaps the tab's icon to its own glyph
 *   at mount (BackLayers, G12), which cancels the favicon load still in flight, and Firefox reports a
 *   cancelled *interception* as the "unexpected error" below (measured 4/50 loads at 390×740 on
 *   063a3b99; 0/30 with the icons out of the handler, 0/30 with the swap disabled).
 * - A replacement worker waits until the page says "reload" (`hv-skip-waiting`), so a deploy does
 *   not reload the tab under someone's fingers.
 * - A fetch handler never rejects: a rejected `respondWith` is the page's "a ServiceWorker
 *   intercepted the request and encountered an unexpected error", and a lazy chunk asked for at
 *   boot can race install/activate. Every cache step is best-effort — no cache yet, a handle the
 *   activate sweep has deleted, a full quota — and the network response is the answer whenever the
 *   cache cannot help (FIX-SW1).
 *
 * On any origin that serves the manifest `no-store`, the same worker passes through to the network
 * and sweeps earlier shell caches. The share's login, logout and expiry cannot be bypassed by an
 * offline copy, but both ways of opening the app use the same manifest and worker.
 */

const SHELL_MANIFEST = "/shell.json";
const OFFLINE_URL = "/offline.html";
const PREFIX = "herdview-shell-";
/** Only if `/shell.json` cannot be read: cache the document, nothing else. */
const FALLBACK_VERSION = "unversioned";

/** Requests the worker must never answer itself. */
function isLive(url) {
  return url.pathname === "/ws" || url.pathname.startsWith("/v1/") || url.pathname.startsWith("/__operator") ||
    url.pathname === "/herdview/health" || url.pathname === "/herdview/credentials" || url.pathname.startsWith("/herdview/vendor/") ||
    url.pathname === "/sw.js" || url.pathname === SHELL_MANIFEST;
}

/** The icons `index.html` and the manifest name: precached like the rest of the shell, but a page's
 * favicon load must not pass through the handler (see the note above). */
const ICONS = new Set(["/icon-192.png", "/icon-512.png", "/icon-maskable-512.png", "/apple-touch-icon.png"]);

const noStore = (response) => /\bno-store\b/i.test(response.headers.get("cache-control") ?? "");
const cacheable = (response) => response.ok && response.type === "basic" && !noStore(response);
const PRIVATE_SHELL = Symbol("no-store shell");

async function readManifest() {
  try {
    const response = await fetch(new Request(SHELL_MANIFEST, { cache: "reload" }));
    if (noStore(response)) return PRIVATE_SHELL;
    if (!response.ok) return null;
    const body = await response.json();
    const assets = Array.isArray(body && body.assets)
      ? body.assets.filter((item) => typeof item === "string" && item.startsWith("/") && !item.startsWith("//"))
      : [];
    const version = body && typeof body.version === "string" && body.version ? body.version : null;
    if (!version || assets.length === 0) return null;
    return { version, assets };
  } catch {
    return null;
  }
}

/** Where this worker keeps its own copy: set by install/activate, else the newest existing cache. */
let current = null;
let currentName = null;
let networkOnly = false;

/** The cache to read: this worker's own, else the newest shell cache on disk, else none — never a
 * new one. A fetch that arrives before install has opened anything must go straight to the network:
 * opening the `unversioned` fallback here would plant a cache install's activate sweep then deletes
 * under a handler that still holds the handle (FIX-SW1). */
async function shell() {
  if (networkOnly) return null;
  if (current) return current;
  const names = (await caches.keys()).filter((name) => name.startsWith(PREFIX)).sort();
  if (names.length === 0) return null;
  currentName = names[names.length - 1];
  current = await caches.open(currentName);
  return current;
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const manifest = await readManifest();
    if (manifest === PRIVATE_SHELL) {
      networkOnly = true;
      current = currentName = null;
      return;
    }
    currentName = PREFIX + (manifest?.version ?? FALLBACK_VERSION);
    const cache = await caches.open(currentName);
    // Cache.addAll ignores Cache-Control. Inspect each response, including on the fallback path
    // when the manifest was unavailable but the server may be back before the next fetch.
    const urls = new Set([...(manifest?.assets ?? ["/index.html"]), OFFLINE_URL]);
    for (const url of urls) {
      try {
        const response = await fetch(new Request(url, { cache: "reload" }));
        if (cacheable(response)) await cache.put(url, response);
      } catch {
        /* network or storage errors should not prevent activating the worker */
      }
    }
    current = cache;
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    await shell();
    for (const name of await caches.keys()) {
      if (name.startsWith(PREFIX) && name !== currentName) await caches.delete(name);
    }
    // The sweep (or a replacement worker's sweep) may have removed the cache `current` still points
    // at: drop the dead handle so the next fetch re-resolves instead of failing on a deleted cache.
    if (current && currentName && !(await caches.keys()).includes(currentName)) current = null;
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (networkOnly || request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || isLive(url) || ICONS.has(url.pathname)) return;
  event.respondWith(request.mode === "navigate" ? navigation(request) : asset(request, url));
});

/** Cache first — the names are content-hashed, so a hit is always the right bytes. Every cache
 * step is best-effort: with no cache, a handle the sweep has deleted, or a full quota, the network
 * response is the answer, and a `put` failure never throws a response the network already
 * delivered (FIX-SW1). */
async function asset(request, url) {
  let cache = null;
  try {
    cache = await shell();
    const hit = cache ? await cache.match(url.pathname) : null;
    if (hit) return hit;
  } catch {
    cache = null; // no usable cache: the network answers
  }
  try {
    const response = await fetch(request);
    if (cache && cacheable(response)) {
      try {
        await cache.put(url.pathname, response.clone());
      } catch {
        /* a full quota or a swept handle: the response itself is still good */
      }
    }
    return response;
  } catch {
    return new Response("", { status: 504, statusText: "offline" });
  }
}

async function navigation(request) {
  let cache = null;
  try {
    cache = await shell();
  } catch {
    cache = null; // the network and the error page answer without a cache
  }
  const cached = async (url) => {
    if (!cache) return null;
    try {
      return await cache.match(url);
    } catch {
      return null;
    }
  };
  try {
    const response = await fetch(request);
    if (response.ok || noStore(response)) return response;
    return (await cached("/index.html")) ?? (await cached(OFFLINE_URL)) ?? response;
  } catch {
    return (await cached("/index.html")) ?? (await cached(OFFLINE_URL)) ??
      new Response("<!doctype html><title>Offline</title>", { status: 503, headers: { "content-type": "text/html; charset=utf-8" } });
  }
}

self.addEventListener("message", (event) => {
  const data = event.data;
  if (data && data.type === "hv-skip-waiting") void self.skipWaiting();
});
