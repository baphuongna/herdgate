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
- **The terminal frame is the signed-off build.** Since the redesign was re-applied (02/12/2026,
  `hv/redesign-apply`) the pane header, reading toolbar, composer, key bars and split frames are the
  pre-redesign components, kept byte-identical: `TerminalPane.tsx`, `terminal/{KeyBar,PaneToolbar,
  TerminalComposer,TuiTerminalView,XtermView}.tsx`, `lib/client/{attach,session}.ts`, the protocol and
  adapter files, and their suites (`terminal-*`, `s2-reading`, `s3-input`). The shell's CSS that reaches
  those class names is neutralised in `src/styles/terminal-frame.css`, scoped to `#hv-terminal` (the
  shell's chat dock, sheet and dialogs inside that panel are excluded). Parity is measured with
  `node test/ui/frame-diff-firefox.mjs <signed-off dist> <dist> [W H pointer]` (computed styles and text
  metrics of every frame element; clean at 390×740 coarse/fine, 640×360, 844×390, 1440×900 fine, 768×1024
  coarse, 1024×768 coarse/fine against the 02/12 signed-off dist). Shell suites that step into the
  redesign's terminal (band 40/44, `pane-actions`, "Write to …", reply chips, the first-frame scroll)
  stop at that step by design; `terminal-real-firefox.mjs` and `ux-chat-sheet-firefox.mjs` carry the
  hybrid's selectors.
  **Exception (03/12/2026, owner's direction): input and phone chrome.** The pane is a terminal, so
  `auto` input types straight into it on every device (`line` keeps the input line); the prompt bar is
  hidden by default everywhere and opened from the toolbar. A fine-pointer desktop draws no key rows;
  a touch device or phone draws one thin key row (`TerminalComposer keysOnly`) that scrolls sideways;
  the quick-key row and the arrow pad are gone (the key bar has those keys). At ≤560 px the tab strip
  hides, the pane header's actions join the toolbar's one ⋯ menu (`PaneToolbar paneActions`), the chat
  dock and folded status chip move into the header slots (`HEADER_SLOT_QUERY`), and Settings moves
  into the header ⋯ menu — `src/styles/phone-compact.css`. Frame-diff against the 02/12 dist is
  expected to differ on touch/phone frames and on the composer; desktop fine-pointer chrome is unchanged.
  Firefox suites that open the composer by default or click "More terminal keys" need updating.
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
- **Native Herdr streams are opt-in per host, and the pane's size follows the user's real focus.** Set
  `HERDVIEW_HERDR_BIN` to the absolute path of a trusted Herdr executable supporting `terminal session
  observe|control` (verified on 0.9.5). The adapter uses the paired client socket, never starts Herdr and
  never asks for takeover. Opening a tab *observes* every pane (`attach.open observe`): live frames at the
  browser's grid, no PTY resize, no Herdr resize lock, so the Herdr TUI keeps the pane at its own size.
  Only a real focus in the browser leases `control` for that pane (`attach.focus`): a pointer, key, wheel or
  paste inside the pane, or a focus event our own code did not raise — never the autofocus on open. The
  controller is opened in parallel and swapped in on its first frame (input typed meanwhile waits in a
  queue; the adapter reports `attach.lease` so the toolbar says "size from web" or "size from Herdr"). Blur,
  a hidden page, leaving the tab or focus moving to another pane releases it the same way, and Herdr sizes
  the pane for the TUI again. Herdr 0.9.5 scrolls controllers only, so a wheel or Page key over an observed
  pane leases (and focuses) it; an observed pane shows the TUI-sized screen from its top-left corner, so a
  shorter browser grid cuts the latest lines until the user focuses it. Wheel, touch and Page Up/Down go to
  Herdr, which owns scrollback and routes wheel events to alternate-screen or mouse-reporting apps. This is
  one controller per pane, not an independently sized view of the same PTY for every device;
  `test/tui-lease.test.ts` drives the swaps against `test/fixtures/fake-herdr.mjs`, and
  `terminal-native-firefox.mjs` measures `stty size` from a real Herdr TUI hosted in tmux.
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
  `act` bridge itself. CSP blocks third-party scripts, including Cloudflare's analytics beacon. Later the same day: on a phone the reading toolbar has no row of its own — its tools (status dot, reading tools, one ⋯ with the view switch) portal into the header's `#hv-landscape-pane-actions` slot, so the header is one 40 px row; the key row pans sideways (`touch-action: pan-x`); and the font size is stored per screen class (`s2.fontSize.phone` / `.tablet`, desk keeps `s2.fontSize`) with per-class floors 9/8/7 px (`read-options.ts` `FONT_MIN_BY_SCREEN`), which `attach.ts` uses as the fitting floor.

## Checks (from `herdview/`)

```sh
npm install
npm run typecheck
npm test                                            # node --test "test/*.test.ts"
# The browser gates in one command (manifest: test/ui/manifest.json): builds what the
# selected suites need into <dir>/build, runs each suite on its own lane with a timeout,
# reruns once on a known quirk, refuses a real suite beside leftover tabs, writes
# report.json + report.md + report.hash. --changed selects suites by input, --at <sha>
# measures a detached checkout, --real runs the disposable Herdr fixture suites.
npm run verify -- --out /tmp/hv-verify/<name> [--changed <base>] [--at <sha>] [--only a,b] [--builds web,operator] [--real]
out=$(mktemp -d)
./node_modules/.bin/vite build --outDir "$out/build"  # do not overwrite active dist/
node test/ui/workbench-firefox.mjs "$out/build"      # isolated bridge + fake TUI
node test/ui/roster-firefox.mjs "$out/build"         # read-only roster, stale/recovery, exact pane
node test/ui/cloud-firefox.mjs "$out/build"          # isolated loopback Gate + host + fake TUI
# Real backends, but only disposable ones: the runner creates a private hc server + a named Herdr
# session under /tmp/hv-real.* per run, refuses a real suite beside leftover tabs and stops what it
# started. HV_HERDR_BIN, HV_HC_BIN and HV_PI_TUI_DIST name the binaries when they are not at
# ~/.local/bin/herdr, herdr-core and the global pi-coding-agent's pi-tui.
npm run verify -- --real --only terminal-real,terminal-native,terminal-pi --builds web,operator --out /tmp/hv-verify/real
```

For Catalog, run `./node_modules/.bin/vite preview --host 127.0.0.1 --outDir "$out/build"`, then
`node test/ui/catalog-firefox.mjs http://127.0.0.1:4173` (or use the actual preview port). The
browser checks use a private Firefox profile; set `FIREFOX_BIN` if Firefox is not on `PATH`.
`npm run dev` uses `:5174`, proxying `/ws` to `:7474` and `/v1` to `:8787` by default. `npm run serve`
serves the built `dist/`; do not restart an active bridge for a check. Use a separate loopback port
for review, and don't expose an `act` bridge.

Not built: editing `ovis-layout` via `doc.set`, service worker, and Windows named-pipe discovery.
Live hc terminal and public Gate sign-off are separate from the loopback fixture checks.

## Operator window

`npm run deploy -- --expiry 2h` is the whole public window: it builds the operator app
(`VITE_HERDVIEW_OPERATOR=1`) into a staging directory, swaps it into
`~/.local/share/herdview-operator/dist`, writes the window length and the checkout for
`scripts/operator-run.sh` (installed as the unit's run script), restarts
`herdview-operator.service` (the only way a window starts) and runs `npm run verify-public`: the
login gate, the `__Host-` cookie, an `act` hello with the native terminal, denied methods, every
public asset byte-identical to the build, and the deadline printed. A public byte that differs
from the build fails the deploy; a window never stays open past 2 h.
