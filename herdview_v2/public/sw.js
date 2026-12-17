/*
 * Herdview's app-shell service worker (checklist I01, I02). Hand-written: this slice may not add a
 * dependency, so there is no Workbox here.
 *
 * - The shell list is generated at build time: `scripts/postbuild-shell.mjs` writes `/shell.json` with
 *   the build version, the hashed asset names and the app's route documents. Install precaches exactly
 *   those files, one at a time, with `cache: "reload"`. A new build changes the bytes of this file (the
 *   build appends the version), so the browser installs a new worker.
 * - v2 change 1 (RSC): App Router navigation and prefetch are same-origin GETs carrying an `RSC` header
 *   or `_rsc` query. They are never answered from here (`isLive`), and cache-first applies only to
 *   `/_next/static/` and the files `shell.json` lists, so no flight response is ever cached by pathname.
 * - v2 change 2 (O5 b): there is no `/index.html`. A successful navigation stores its document under its
 *   own pathname (`/machines/<id>` is one document, `/machines/_`); offline, a navigation is answered by
 *   that copy, then by `/offline.html`. Install also stores the route documents `shell.json` names, so a
 *   fresh install works offline before every route has been visited.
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
 * - Web Push (learn-orca-paseo-3 ticket 02): `push` shows the server's planned payload as one
 *   notification per pane (`tag`), `notificationclick` brings a window of this origin forward and
 *   posts it `hv-push-open` with the pane, or opens one; `pushsubscriptionchange` asks the open
 *   windows to subscribe again. A payload that is not the shape is shown as nothing: the server
 *   plans, this worker only displays. No notification is composed here.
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
const FALLBACK_DOCUMENTS = ["/"];

/** An App Router navigation or prefetch: a same-origin GET with an RSC header or an `_rsc` query (v2 change 1). */
function isFlight(url, request) {
  const header = request.headers && typeof request.headers.get === "function" ? request.headers.get("rsc") : null;
  return (header !== null && header !== undefined) || url.searchParams.has("_rsc");
}

/** Requests the worker must never answer itself. */
function isLive(url, request) {
  return isFlight(url, request) || url.pathname === "/ws" || url.pathname.startsWith("/v1/") || url.pathname.startsWith("/__operator") ||
    url.pathname === "/herdview/health" || url.pathname === "/herdview/credentials" || url.pathname.startsWith("/herdview/vendor/") ||
    url.pathname === "/sw.js" || url.pathname === SHELL_MANIFEST;
}

/** The icons `index.html` and the manifest name: precached like the rest of the shell, but a page's
 * favicon load must not pass through the handler (see the note above). */
const ICONS = new Set(["/icon-192.png", "/icon-512.png", "/icon-maskable-512.png", "/apple-touch-icon.png"]);

const noStore = (response) => /\bno-store\b/i.test(response.headers.get("cache-control") ?? "");
const cacheable = (response) => response.ok && response.type === "basic" && !noStore(response);
const PRIVATE_SHELL = Symbol("no-store shell");

const isPath = (item) => typeof item === "string" && item.startsWith("/") && !item.startsWith("//");

/** The one cached document per route: `/machines/<id>` is the single document `/machines/_`; a trailing slash is the same page. */
function documentKey(pathname) {
  if (/^\/machines\/[^/]+$/.test(pathname)) return "/machines/_";
  return pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
}

const isDocument = (response) => /\btext\/html\b/i.test(response.headers.get("content-type") ?? "");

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
    const documents = Array.isArray(body.documents) ? body.documents.filter(isPath) : [];
    return { version, assets, documents };
  } catch {
    return null;
  }
}

/** Where this worker keeps its own copy: set by install/activate, else the newest existing cache. */
let current = null;
let currentName = null;
let networkOnly = false;
/** The paths `shell.json` lists (cache-first scope, v2 change 1). Set at install; a restarted worker reads them back from the cache. */
let listed = null;

/** Is this same-origin path cache-first? Hashed `/_next/static/` files and the files `shell.json` lists; nothing else. */
async function inShellScope(pathname) {
  if (pathname.startsWith("/_next/static/")) return true;
  if (listed === null) {
    try {
      const cache = await shell();
      const stored = cache ? await cache.match(SHELL_MANIFEST) : null;
      const body = stored ? await stored.json() : null;
      listed = new Set(Array.isArray(body && body.assets) ? body.assets.filter(isPath) : []);
    } catch {
      return false; // no readable list: the network answers
    }
  }
  return listed.has(pathname);
}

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
    const urls = new Set([...(manifest?.assets ?? []), ...(manifest?.documents ?? FALLBACK_DOCUMENTS), OFFLINE_URL]);
    for (const url of urls) {
      try {
        const response = await fetch(new Request(url, { cache: "reload" }));
        if (cacheable(response)) await cache.put(url, response);
      } catch {
        /* network or storage errors should not prevent activating the worker */
      }
    }
    // The list of cache-first files, kept beside them: a restarted worker has no memory but this cache.
    listed = new Set(manifest?.assets ?? []);
    try {
      if (manifest) await cache.put(SHELL_MANIFEST, new Response(JSON.stringify({ version: manifest.version, assets: manifest.assets }), { headers: { "content-type": "application/json" } }));
    } catch {
      /* without the copy a restarted worker simply passes shell files to the network */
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
  if (url.origin !== self.location.origin || isLive(url, request) || ICONS.has(url.pathname)) return;
  if (request.mode === "navigate") {
    event.respondWith(navigation(request, url));
    return;
  }
  // Cache-first only inside the shell scope; with the list known and the path outside it, the worker steps aside.
  if (url.pathname.startsWith("/_next/static/") || listed !== null) {
    if (url.pathname.startsWith("/_next/static/") || listed.has(url.pathname)) event.respondWith(asset(request, url));
    return;
  }
  event.respondWith(inShellScope(url.pathname).then((inside) => (inside ? asset(request, url) : passThrough(request))));
});

/** A request outside the shell scope that had to be decided late (a restarted worker): the network, uncached. */
async function passThrough(request) {
  try {
    return await fetch(request);
  } catch {
    return new Response("", { status: 504, statusText: "offline" });
  }
}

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

async function navigation(request, url) {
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
  const key = documentKey(url.pathname);
  try {
    const response = await fetch(request);
    if (response.ok && cache && cacheable(response) && !response.redirected && isDocument(response)) {
      try {
        await cache.put(key, response.clone());
      } catch {
        /* a full quota or a swept handle: the page itself is still good */
      }
    }
    // A 4xx is the server's own answer (the 404 page): only a server that is down falls back to a stored copy.
    if (response.ok || response.status < 500 || noStore(response)) return response;
    return (await cached(key)) ?? (await cached(OFFLINE_URL)) ?? response;
  } catch {
    return (await cached(key)) ?? (await cached(OFFLINE_URL)) ??
      new Response("<!doctype html><title>Offline</title>", { status: 503, headers: { "content-type": "text/html; charset=utf-8" } });
  }
}

self.addEventListener("message", (event) => {
  const data = event.data;
  if (data && data.type === "hv-skip-waiting") void self.skipWaiting();
});

/* ---------- Web Push (learn-orca-paseo-3 ticket 02) ---------- */

/** The link a click opens: the server's own when it names one (it knows the entry — ticket 03); else built here from the pane, naming the host only when it is a fingerprint (a saved machine), since the parser refuses anything else. */
const clickTarget = (fromServer, host, pane, entry) => {
  if (fromServer.includes("#")) return fromServer;
  if (!pane) return "/";
  const named = host && /^[0-9a-f]{12}$/.test(host) ? `#host=${encodeURIComponent(host)}&pane=${encodeURIComponent(pane)}` : `#pane=${encodeURIComponent(pane)}`;
  return `/${named}${entry ? `&entry=${encodeURIComponent(entry)}` : ""}`;
};

const MAX_TITLE = 120;
const MAX_BODY = 300;
/** A same-origin path with a hash: `/#host=<fingerprint>&pane=<key>` (D12 deep link). Nothing else opens. */
const safeTarget = (value) => (typeof value === "string" && value.startsWith("/") && !value.startsWith("//") ? value : "/");

self.addEventListener("push", (event) => {
  let payload = null;
  try {
    payload = event.data ? event.data.json() : null;
  } catch {
    payload = null;
  }
  if (!payload || typeof payload !== "object") return;
  const title = typeof payload.title === "string" && payload.title.trim() ? payload.title.trim().slice(0, MAX_TITLE) : "Herdview";
  const body = typeof payload.body === "string" ? payload.body.slice(0, MAX_BODY) : "";
  const pane = typeof payload.pane === "string" ? payload.pane : "";
  const host = typeof payload.host === "string" ? payload.host : "";
  const tag = pane ? `${host}:${pane}` : (typeof payload.reason === "string" ? payload.reason : "herdview");
  const entry = typeof payload.entry === "string" ? payload.entry : "";
  const target = clickTarget(safeTarget(payload.url), host, pane, entry);
  event.waitUntil(self.registration.showNotification(title, {
    body,
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    tag,
    renotify: pane !== "",
    data: { url: target, host, pane, entry },
  }));
});

self.addEventListener("notificationclick", (event) => {
  const data = event.notification && event.notification.data;
  const target = safeTarget(data && data.url);
  const host = data && typeof data.host === "string" ? data.host : "";
  const pane = data && typeof data.pane === "string" ? data.pane : "";
  const entry = data && typeof data.entry === "string" ? data.entry : "";
  event.notification.close();
  event.waitUntil((async () => {
    const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    // Any window of this origin: the page routes the pane itself (`usePush` → `onOpenPaneAt`), whatever it shows now.
    const open = clients.find((client) => new URL(client.url, self.location.origin).origin === self.location.origin);
    if (open) {
      await open.focus();
      open.postMessage({ type: "hv-push-open", host, pane, entry });
      return;
    }
    await self.clients.openWindow(target);
  })());
});

self.addEventListener("pushsubscriptionchange", (event) => {
  const clients = self.clients.matchAll({ type: "window", includeUncontrolled: true });
  event.waitUntil(clients.then((open) => {
    for (const client of open) client.postMessage({ type: "hv-push-resubscribe" });
    if (event.newSubscription) return event.newSubscription;
    return null;
  }));
});
