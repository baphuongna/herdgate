# 03 — Architecture

How the pieces fit, and the exact seam where Next replaces Vite. Every claim cites its source.

## 1. Shape

```
herdgate/
  herdview/            ← old app, frozen, keeps serving on 7847 until parity commit
  herdview_v2/         ← new app
    app/               App Router: layout.tsx, page.tsx, agents/, machines/, ...
    components/        NEW kit + screens, built on @tavrix/*
    lib/               copy of herdview/src/lib/** (D5, D6) — 2 named edits
      ui/              the 32 logic files from herdview/src/components (D2), import paths only
    public/            sw.js, manifest, icons, offline.html; lang-boot.js GENERATED (D19)
    .tavrix/           GENERATED, gitignored (D15)
    server/            copy of herdview/server/** (D10)
    adapter/           copy of herdview/adapter/** (D10)
    vendor/tavrix/     same vendored image, same PIN_SHA
    scripts/
      codegen-tavrix.mjs
      postbuild-shell.mjs
      postbuild-lang-boot.mjs
      deploy.mjs       copy of herdview/scripts/deploy.mjs, staging .next/ (D27)
      verify.mjs       copy of herdview/scripts/verify.mjs (D28)
      testids.ts       the one testid vocabulary (D24)
    test/              harness copied once by ticket 05; suites added per screen (D28)
```

`herdview_v2/` is a separate npm package with its own `node_modules`. It does **not** hoist into the
repo root workspace — two apps on two different bundlers must not share a resolution graph.

## 2. The server seam

`server/operator.ts:186-196` exposes two hooks to the bridge:

```ts
// server/operator.ts — as it is today
const access = {
  http(req, res, serve) { ... serve(pathname) ... },   // static files, login, session
  upgrade(req) { ... },                                 // host, url, origin, secure, lease
};
```

v2 changes exactly one line of that contract: what `serve` means.

| v1 | v2 |
|---|---|
| `serve(pathname)` reads from `dist/` (`server/static.ts`, 121 lines, three cache tiers) | `nextHandler(req, res)` — the handler `next({ dev, dir })` returns |

`operator.ts` keeps owning: the login route, the `__Host-herdview_operator` cookie, the session
check, rate limiting, and the `/ws` upgrade gate. **None of that is Next's business**, and none of it
changes.

Why this matters: the upgrade gate checks `host`, `req.url === "/ws"`, `origin`, `secure(req)`, then
the lease. Next has no first-class WebSocket API (RFC `vercel/next.js#95514` is still open), and the
custom-server pattern is the officially supported escape hatch. Keeping `createBridge()` untouched
means the riskiest part of herdview — a long-lived authenticated socket — is not in the blast radius.

`next.config.ts` needed: `output` unset (we run a server, not `next start`'s built-in one),
`turbo`/Turbopack for CSS rules, and `cacheComponents` **off** until ticket 10 has numbers — the
vendor sets it `true` for its own catalog site, which is a different workload.

## 3. Routing

`src/lib/client/route.ts` defines six views: `workspaces | agents | machines | insights | catalog`,
plus `machines/<id>`. It is pure and already unit-tested (D7).

The App Router tree is **generated from that file**, not hand-maintained beside it:

| `RouteView` | URL | RSC? |
|---|---|---|
| `workspaces` | `/` and `/w` | no — it is the terminal |
| `agents` | `/agents` | no |
| `machines` | `/machines`, `/machines/[id]` | no — its rows come from the browser's own sessions (D14) |
| `insights` | `/insights` | no — same fleet as Machines |
| `catalog` | `/catalog` | yes, if ticket 10 measures it sooner |

That is the whole list. `route.ts` has no catalog item and no Git, Files or Settings view, so none of
those is a route: the open catalog item stays view state, as today; **Git and Files are tools inside
a pane** (today's `pane-tools/`, tabbed by `host-pane-tabs.ts`); Settings is a layer. Adding a route
means editing `route.ts` first, named under D6.

Legacy links redirect client-side: `#/agents` → `/agents`, `#/machines/<id>` → `/machines/<id>`,
`#pane=<key>` → opens the pane over `/`, `#settings/<section>` → opens the settings layer (D8).

The pane deep links and the settings layer are **not** routes — they are layers over a route, and
they stay that way. `back-layers.ts` (743 lines) owns the layer stack and survives untouched.

## 4. `@tavrix/*` by codegen (D15)

`catalog.json` is a 269-item array: `{ id, name, section, codePath, stylePath, access, status,
description }`. Sections: components 163, screens 51, illustrations 31, blocks 16, motion 8.

`scripts/codegen-tavrix.mjs` reads `catalog.json` and `BROKEN.json`, then writes:

```
.tavrix/components/button.tsx   →  export * from "../../vendor/tavrix/code/components/button/index.tsx";
```

One file per catalog id, 216 of them, skipping the 53 in `BROKEN.json`. Two reasons this beats
`resolve.alias`:

1. TypeScript sees real files, so `paths` needs no wildcard guessing and editor go-to-definition
   works.
2. Turbopack resolves real files, so there is no alias configuration to keep in sync with a generated
   set.

The directory is gitignored and regenerated by `prebuild`. Ticket 03 unit-tests the output: count,
key set equals `catalog.json` minus `BROKEN.json`, and no file for a blocked id.

**Note for ticket 10:** under Next the 51 screens stop being blocked, because `next/navigation`
exists. `BROKEN.json` is vendor data and is not edited (T2). Instead the codegen takes a *local*
deny-list that starts empty, and the measurement is how many of the 51 actually import cleanly and
render. Expected 51; measured or it did not happen.

## 5. Tokens

One table, Tavrix's (D17). Eleven custom properties, dark in `:root`, light in `.light`:

```css
/* the base's own definitions — read, never written */
:root { --shell: #0c0c0d; --canvas: #121213; --surface: #19191b; --raised: #1f1f21;
        --stage: #1f1f21; --line: #28282a; --ink: #ededed; --muted: #9a9a9c;
        --accent: #ee83c5; --accent-ink: #361328; --primary: #c9affd; }
.light { --shell: #f6f6f7; --canvas: #ffffff; --surface: #fafafb; --raised: #f2f2f4;
         --stage: #f4f4f5; --line: #e2e2e7; --ink: #1c1c20; --muted: #65646c;
         --accent: #a22173; --accent-ink: #ffffff; --primary: #6234ac; }
```

`@theme inline` maps them to Tailwind colour names (`--color-shell`, `--color-canvas`, …) so
`bg-surface`, `text-muted`, `border-line` work in the new screens with no CSS file at all.

The app's global stylesheet imports Tailwind and the base's tokens, and defines **nothing else**.
Consequence to state plainly: **herdview loses its amber identity.** The old app had a second style
option ("Herdview amber" beside "TavrixUI") with its own 179-line token block. Under Q4 that option
is gone — one look, the base's. If the owner wants an amber variant later, it is a `.light`-shaped
token override in a class, not a parallel palette.

App CSS rules, enforced by a lint test in ticket 03:

- no `#rrggbb` / `rgb()` / `hsl()` literal outside the base's token blocks
- no `--aui-*`
- no `!important` in app CSS
- layout in utilities; a component stylesheet only for what utilities cannot express

## 6. CSP and the language boot

`lang-boot.ts` (40 lines) keeps its decision (`bootLang()`: stored preference, else the browser tag)
and changes how it starts the fetch. Today it calls `import("./src/lib/i18n.vi.ts")`, which works
only because Vite bundles it as an entry and rewrites that import to the hashed chunk. A file in
`public/` is not bundled, so in v2:

1. `next build` emits the `i18n.vi` chunk under a hashed name
2. `scripts/postbuild-lang-boot.mjs` finds the **one** emitted chunk that holds it (a marker string
   from `i18n.vi.ts`; zero or two matches fail the build) and writes `public/lang-boot.js` with that
   URL in it — the file is generated and gitignored
3. when Vietnamese is wanted, `lang-boot.js` adds `<link rel="preload">` for that URL, using the same
   `as` and CORS mode the chunk is later loaded with, so `loadLang()`'s request is served by the
   preload, not fetched a second time

It is loaded from the root layout's `<head>` as a `'self'` script. Whether `next/script`
`beforeInteractive` adds inline script of its own is open question O6; if it does, a plain
`<script src="/lang-boot.js">` is used.

Next injects an inline bootstrap payload into every SSR document. Whether the operator's
`script-src 'self'` (`server/operator.ts:111`, the only CSP herdview is served under) blocks it is
**the first measurement of the batch** (ticket 01). If it does, the fix is a per-response
nonce minted in `access.http`, not a weakened policy.

## 7. Shell and service worker

`scripts/postbuild-shell.mjs` runs after `next build`:

1. list the files the client needs from `.next/static/` (which Next 16 manifest names them is
   **[?]** — `app-build-manifest.json` may not exist under Turbopack; read what the build actually
   writes, and unit-test that every listed path is served)
2. compose the same shape the old plugin wrote: `{ version, assets[] }` where `version` is
   `sha256(assets.join("\n")).slice(0,12)`
3. write `shell.json` where the server serves it
4. append `/* shell <version> */` to the served copy of `sw.js`

`sw.js` precaches and serves assets correctly as it is. **Navigation is the exception:** offline it
answers with the cached `/index.html`, which Next does not produce — open question O5, decided in
ticket 11 with a measurement.

The **bug** is fixed in the page. Today the replacement worker waits for `hv-skip-waiting`, posted
only by `reloadForUpdate()` (`BackLayers.tsx:92`) — a button press. In v2 the page listens for
`updatefound` on the registration and, when the new worker reaches `installed` with an active one
present, posts the message. A worker that installs after boot is caught the same way — a check made
once at boot would miss it. On `controllerchange` the page reloads **only at a safe moment**: the
next time it is hidden, or the next route change — never while the composer holds an unsent draft
or a key went to a terminal in the last few seconds. Until then the old chunks stay in the old
cache, so the running page keeps working. The user is not asked to notice a deploy.

## 8. Data flow, and why RSC stops at Catalog

```
        server (Node)                         browser
  ┌──────────────────────┐          ┌─────────────────────────┐
  │ adapter/**  ── spawn │          │  RSC: catalog only.     │
  │      │               │          │  Other routes: skeleton │
  │      ▼               │  HTTP    │  + cached last-known    │
  │  bridge  ─── /ws ────┼─────────▶│           │             │
  │      │               │   WS     │           ▼             │
  │  operator (auth)     │          │  client store  ◀── live │
  └──────────────────────┘          └─────────────────────────┘
```

**One live data path.** Every update arrives over `/ws`, in the client store, exactly as today
(`session.ts`, `hosts.ts`, `machines.ts`). No screen has two sources.

This is the reason only Catalog is RSC (D14). `terminal`, `agents` and `workbench` *are* the socket.
Machines and Insights look read-only, but their rows come from each host's own session — some
through the Cloud Gate — and from what this browser cached; the server knows only its local
bridge. A frame it drew would be wrong, or empty, the moment it arrived.

## 9. Test seam

`test/ui/manifest.json` declares `serves` (`preview` for catalog, `kit` for the kit build, default is
the app build), `fixture` (`fake` 43, `real` 3), `inputs`, `devices`, `proves`. Harness
`test/ui/firefox.mjs` boots Firefox via the project's preset, navigates, drives DOM, screenshots.

`herdview/` is frozen (D1), so v2 does not add a build entry to its runner. Ticket 05 copies the
harness — `test/helpers.ts`, `test/ui/firefox.mjs`, `scripts/verify.mjs` — into `herdview_v2/` with a
manifest of zero suites, and each screen ticket adds its rows (D28). The matrix in
`07-behaviour-matrix.md` is what turns green into *meaningful*.
