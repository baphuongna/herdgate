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
 * Not registered in the remote-operator build: `server/operator.ts` serves the app under
 * `default-src 'none'; script-src 'self'` with `private, no-store`, and a shell cache there would
 * defeat that policy. `src/lib/client/shell.ts` guards on the build flag.
 */

const SHELL_MANIFEST = "/shell.json";
const OFFLINE_URL = "/offline.html";
const PREFIX = "herdview-shell-";
/** Only if `/shell.json` cannot be read: cache the document, nothing else. */
const FALLBACK_VERSION = "unversioned";

/** Requests the worker must never answer itself. */
function isLive(url) {
  return url.pathname === "/ws" || url.pathname.startsWith("/v1/") || url.pathname.startsWith("/__operator") ||
    url.pathname === "/herdview/health" || url.pathname.startsWith("/herdview/vendor/") ||
    url.pathname === "/sw.js" || url.pathname === SHELL_MANIFEST;
}

/** The icons `index.html` and the manifest name: precached like the rest of the shell, but a page's
 * favicon load must not pass through the handler (see the note above). */
const ICONS = new Set(["/icon-192.png", "/icon-512.png", "/icon-maskable-512.png", "/apple-touch-icon.png"]);

async function readManifest() {
  try {
    const response = await fetch(new Request(SHELL_MANIFEST, { cache: "reload" }));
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

async function openShell() {
  const manifest = await readManifest();
  const name = PREFIX + (manifest ? manifest.version : FALLBACK_VERSION);
  const cache = await caches.open(name);
  // `cache.name` is not reliable here: inside a worker the handle can be a proxy whose `name`
  // reads as `undefined`, which would make `activate` think this cache is someone else's. Keep the
  // name we asked for instead.
  currentName = name;
  return cache;
}

/** The cache to read: this worker's own, else the newest shell cache on disk, else none — never a
 * new one. A fetch that arrives before install has opened anything must go straight to the network:
 * opening the `unversioned` fallback here would plant a cache install's activate sweep then deletes
 * under a handler that still holds the handle (FIX-SW1). */
async function shell() {
  if (current) return current;
  const names = (await caches.keys()).filter((name) => name.startsWith(PREFIX)).sort();
  if (names.length === 0) return null;
  currentName = names[names.length - 1];
  current = await caches.open(currentName);
  return current;
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await openShell();
    const manifest = await readManifest();
    const urls = manifest ? [...manifest.assets, OFFLINE_URL] : ["/index.html", OFFLINE_URL];
    // `addAll` keeps the install atomic (the alternative is one failing icon blocking the shell) and
    // is what lets a check tell "installed" from "still copying".
    await cache.addAll(urls.map((url) => new Request(url, { cache: "reload" }))).catch(async () => {
      for (const url of urls) await cache.add(new Request(url, { cache: "reload" })).catch(() => {});
    });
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
  if (request.method !== "GET") return;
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
    if (cache && response.ok && response.type === "basic") {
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
    if (response.ok) return response;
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
