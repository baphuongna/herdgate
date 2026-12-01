# Herdview

A standalone web client in `herdview/`, independent of the retired Ovis fork. The same
`HerdviewCore` serves herdr-core (`hc`) and Herdr TUI (`tui`) through the local `/ws` bridge or a
Herdgate Cloud host (`HERDGATE_HOST_ADAPTER=herdview`; `herdr` stays the default).
See `docs/specs/2026-11-30-herdview-frontend.md` for the protocol, UX and verification limits.

## Boundaries

- **Catalog inventories are read-only.** Keep vendor files, notices and checksums. Use app wrappers
  or `--aui-*` tokens in `src/styles.css`; historical Ovis references are not dependencies. The 75 Free
  Confluence items are searchable and live; extra catalogs are source-only. The 193 Pro entries carry
  no license: their sources were removed from this branch's history on 2026-12-01 and are ignored by
  `.gitignore` (a local-only copy may exist on disk for the dev catalog — never commit or import it;
  see `vendor/confluence/UPSTREAM.md` and `docs/specs/2026-12-01-herdview-ux-blueprint.md` §12.1).
- **UI system.** The whole-app UX assessment, the 12-recipe kit, the shell grid (28/40/36/22,
  composer 32, one keybar row), the glossary and the slice order S0–S6 live in
  `docs/specs/2026-12-01-herdview-ux-blueprint.md`; screens compose recipes, not primitives.
- **One envelope and one core.** `src/lib/protocol/envelope.ts` re-exports the root envelope.
  `hv:1` rides inside `frame.payload`. `attachStreamIds: true` in adapter hello advertises
  per-open `streamId` support; the browser requires it for all live attaches. A legacy client may
  still use an untagged stream, but its reopen ambiguity is not fixed. Attach chunks budget the UTF-8
  JSON size of the Local Bridge envelope and both Cloud envelopes. Use `.ts` relative imports and
  erasable TypeScript in server/adapter code (Node 22; no parameter properties or `enum`).
- **The core enforces scope.** `read` observes hc without resize/focus/input and cannot write.
  Browser writes also require synchronized inventory. Native TUI control requires `act`; `read`
  uses the snapshot mirror and never changes the PTY size or scroll position.
  For a blocked TUI agent, inspect output first, then explicitly pick Shell Text or use a specific
  pane key; don't default to `agent.prompt` or infer approval. Use fake backends for mutation tests.
- **Two handshakes on Cloud.** Use the account token only to pair, then authenticate with a paired
  device credential. Default to `read`; the host must approve `act`. Save only on opt-in, keyed by
  normalized Gate endpoint and device. Forget is local; Gate revocation is separate. Reconnect
  takes a fresh inventory after adapter hello: no RPC write replay and no promise of missed output.
- **Terminal input is explicit.** Herdr panes use `pane.send_input` (text, then a distinct `Enter`),
  never `\r` glued to the text: bracketed paste stays intact. "Paste without Enter" sends `keys: []`.
  hc attaches advertise `attachReady`: the composer, keys and resize stay disabled until the adapter
  confirms the backend stream (15 s deadline), so keystrokes never race an opening PTY. Drafts live per
  pane and survive view switches; they are dropped on host change. Closing needs confirmation.
- **Output flushes at once when the pump is idle.** `adapter/core.ts` `Pump.push` coalesces output
  on a 40 ms tick only while a chunk is already in flight; an idle pump flushes immediately, so an
  interactive echo does not pay the tick (measured: hc attach p50 55 → 10 ms, ttyd 11 ms;
  `test/perf/terminal-perf.mjs` is the harness — run it before and after touching the path).
- **Native Herdr control is opt-in per host.** Set `HERDVIEW_HERDR_BIN` to the absolute path of a
  trusted Herdr executable supporting `terminal session control` (verified on 0.9.5). The adapter
  uses the paired client socket, never starts Herdr or asks for takeover, and releases control on
  tab switch or disconnect. Xterm fits the pane to the browser; once its grid settles, Herdr resizes
  the actual PTY. Wheel, touch and Page Up/Down go to Herdr, which owns scrollback and routes wheel
  events to alternate-screen or mouse-reporting apps when appropriate. This is one controller per
  pane, not an independently sized view of the same PTY for every device. Herdr 0.9.5 also locks the
  PTY at the controller's size until it releases: while the web shows a tab (even unfocused), Herdr TUI
  cannot resize that tab's panes; the release-on-blur prototype is parked in
  `docs/specs/2026-12-01-herdview-terminal-native/` (analysis and options in
  `docs/specs/2026-12-01-herdview-terminal-native-sdd.md` §5; Herdr's own `terminal session observe`
  renders at the viewer's size without the lock but takes no scroll — the leading fix).
  The fit addon subtracts only the `.xterm` element's own padding, so `XtermView` mounts xterm in a
  padding-free inner box inside the padded clip box; a Herdview "Jump to bottom" button no longer
  exists (wheel, touch and Page keys return to the live end, as in a real terminal). In a pane Herdr
  reports as `pi`, the fullscreen renderer's "↓ Jump to latest message · Ctrl+End" indicator is a link
  that sends Ctrl+End (Herdr's frames carry no mouse mode to forward); `terminal-pi-firefox.mjs`
  runs Pi's real `TuiAltScreen` to prove the click in both modes.
- **The snapshot mirror supports older and read-only hosts.** `mountTuiTerminal` paints xterm at
  the pane's real `cols`×`rows` (never resizes
  the pane), repainted from `pane.read format:"ansi"` (`source:"visible"`) in one write, polled
  120 ms focused / 700 ms unfocused on a visible page, re-read after sends and `pane.scroll_changed`.
  The mirror skips identical frames; coordinated subscribers share reads without replacing each other.
  Scroll hints only
  cover changes to scroll state; keep polling for in-place and non-scrolling output (see
  `test/perf/tui-scroll-invalidation.mjs`). Keys decode to Herdr key names or raw
  bytes (`pane.send_text`), text and paste go through `send_input` (`src/lib/client/keys.ts`,
  `input-queue.ts`: ordered, one send in flight, no retry). xterm must get a spelled-out
  `fontFamily`: its cell probe is a canvas `ctx.font`, which cannot resolve `var()`. The cursor
  is drawn at the end of the last row; the API exposes no cursor position.
- **A remote operator endpoint is separate from the local bridge.** `server/operator.ts` (entry
  `server/operator-main.ts`) serves only the built app behind a password on an exact HTTPS origin
  through Cloudflare Tunnel, with `VITE_HERDVIEW_OPERATOR=1` (no Catalog, no connection dialog). Its
  allow-list covers terminal operations only (no `machine.exec`, `doc.set`, `layout.apply`, remote `--on`),
  the cookie is `__Host-`/`Secure`/`HttpOnly`/`SameSite=Strict`, every login revokes older sockets, and
  logout or expiry (≤ 2 h) does too. It never reuses the read-only review password and never binds the
  `act` bridge itself. CSP blocks third-party scripts, including Cloudflare's analytics beacon.

## Checks (from `herdview/`)

```sh
npm install
npm run typecheck
out=$(mktemp -d)
./node_modules/.bin/vite build --outDir "$out/build"  # do not overwrite active dist/
npm test                                            # node --test "test/*.test.ts"
node test/ui/workbench-firefox.mjs "$out/build"      # isolated bridge + fake TUI
node test/ui/roster-firefox.mjs "$out/build"         # read-only roster, stale/recovery, exact pane
node test/ui/cloud-firefox.mjs "$out/build"          # isolated loopback Gate + host + fake TUI
# Real backends, but only disposable ones (a private hc server + a named Herdr session under
# /tmp/hv-real.*): start both yourself, then
node test/ui/terminal-real-firefox.mjs "$out/operator" /tmp/hv-real.XXXXXX
node test/ui/terminal-native-firefox.mjs "$out/build" /tmp/hv-real.XXXXXX "$HOME/.local/bin/herdr"
node test/ui/terminal-pi-firefox.mjs "$out/build" /tmp/hv-real.XXXXXX "$HOME/.local/bin/herdr" "$(npm root -g)/@earendil-works/pi-coding-agent/node_modules/@earendil-works/pi-tui/dist"
```

For Catalog, run `./node_modules/.bin/vite preview --host 127.0.0.1 --outDir "$out/build"`, then
`node test/ui/catalog-firefox.mjs http://127.0.0.1:4173` (or use the actual preview port). The
browser checks use a private Firefox profile; set `FIREFOX_BIN` if Firefox is not on `PATH`.
`npm run dev` uses `:5174`, proxying `/ws` to `:7474` and `/v1` to `:8787` by default. `npm run serve`
serves the built `dist/`; do not restart an active bridge for a check. Use a separate loopback port
for review, and don't expose an `act` bridge.

Not built: editing `ovis-layout` via `doc.set`, service worker, and Windows named-pipe discovery.
Live hc terminal and public Gate sign-off are separate from the loopback fixture checks.
