# Herdview

A standalone web client in `herdview/`, independent of the retired Ovis fork. The same
`HerdviewCore` serves herdr-core (`hc`) and Herdr TUI (`tui`) through the local `/ws` bridge or a
Herdgate Cloud host (`HERDGATE_HOST_ADAPTER=herdview`; `herdr` stays the default).
See `docs/specs/2026-11-30-herdview-frontend.md` for the protocol, UX and verification limits.

## Boundaries

- **Catalog inventories are read-only.** Keep vendor files, notices and checksums. Use app wrappers
  or `--aui-*` tokens in `src/styles.css`. TavrixUI supports live previews where available;
  extra catalogs are source-only. See `vendor/tavrix/UPSTREAM.md` for licensing and source availability.
  **Re-pinning TavrixUI (10/12/2026, owner: "lấy lại toàn bộ từ git này, ghi chú lại thông tin"):** change
  `PIN_SHA` in `vendor/tools/fetch-tavrix.mjs`, run it, delete the leftovers it names, run it again until
  "Leftover code files: none", then fix what the suites measure (catalog counts, states, the hoisted-style
  list). The image at `main` `7a8b511`: 269 items, every one with source, `docs.json` per item; the 51
  whole-page screens import Next.js, so `BROKEN.json` lists them (source only, no live preview). A hoisted
  `<style>` whose text is a plain string literal is moved to a CSS chunk like a template literal; one
  interpolated at runtime stays and must be Catalog-only, named in `test/catalog-imports.test.ts`.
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
  **Exception (05/12/2026, owner's direction — the fleet, blueprint §14.O).** There is no `session`
  singleton any more: `lib/client/hosts.ts` keeps one `Session` per host (the local bridge and every
  paired host, connected together) behind `Hosts`, and components take `useHost()` (the host on
  screen, or the bound one inside `HostProvider`) and `useSession()`. The `Session` class in
  `session.ts` is unchanged; `TerminalPane.tsx` binds each frame to its host; `workbench-reads.ts`
  keys its cache by the host (`realHost`). Frame-diff against the 0.16.5 dist is identical at the
  five sizes above. Never import a session directly, never key a cache by a `useHost()` handle.
  `HostSession.state` is the state the surfaces draw: a host that has kept trying for
  `HOST_QUIET_MS` without answering reads `offline` there while its transport keeps trying (the
  session's own logic reads its live state). Read `host.state`; never re-derive that in a component.
  `docs/specs/2026-12-01-herdview-ux-blueprint.md`; screens compose recipes, not primitives.
  **Exception (05/12/2026, owner's direction — D02 E1/E3).** *E1, frame labels through `t()`.*
  `terminal/PaneToolbar.tsx` and `terminal/KeyBar.tsx` name their controls through `@/lib/i18n`
  (`pane.*`, `keybar.*`). The English is byte-for-byte the text the signed-off frame drew, so an
  English frame reads as before; a Vietnamese frame reads Vietnamese — the ⋯ menus' rows and the
  "Edit key bar" dialog change their visible words, while key names (Esc, Tab, Ctrl…) stay. Suites
  find the frame's controls by testid, never by label: `pane-tools`, `pane-find`, `pane-copy`,
  `pane-reread`, `pane-keyboard` (the pane's toolbar), `keybar` (the touch row), `keybar-edit`.
  *E3, phone key cells 44 × 44.* On a phone-width frame, and on any touch frame at least 500 px
  tall, each key's box is a 44 × 44 CSS px cell (hit-tested at its centre and four corners) whose
  drawn face is still the 18 px pill (its `::before`, inset 13 px, the same colour, border and
  radius as before); the row takes 47 px instead of 21, so the pane body is 26 px shorter. The key that
  falls out of view is not taken by the "Edit key bar" button — that is the last child of the scrolled
  row and costs the keys in view nothing — but by the ⌨ that raises the soft keyboard
  (`terminal/TerminalComposer.tsx`, `.hv-keyrow > .ui-icbc`, sized by
  `#hv-terminal .hv-keyrow :is(.ui-icbc, .ui-buttonc)`): it grows from 28 to 44 px beside the row, which
  is 16 px narrower for the keys. Measured at 390 × 844 coarse with the default keys (06/12/2026): at rest
  the row shows six whole keys (Esc, Control C, Tab, Ctrl, Enter, ←) and ↑ cut to 32 of its 44 px, and ↓
  is the first key that needs a scroll; before (the 0.16.5 dist) it showed seven whole keys (the same
  six and ↑) with ↓ cut to 26 of its 40 px. Dragged left, the row keeps every key a 44 × 44 target: ↓ and →
  each take their own centre and four corners, and the drag sends no key. A short frame
  (under 500 px tall: 844 × 390, 640 × 360) keeps the 03/12 thin band and only widens a key to 44 px.
  *Frame-diff against the 0.16.5 dist* (`frame-diff-firefox.mjs /tmp/hv-baseline/package/herdview/dist
  <build> W H pointer`, 06/12/2026): identical at 1440×900 fine and 1024×768 fine. At 390×740 coarse,
  390×740 fine, 768×1024 coarse and 1024×768 coarse, 49–50 properties differ: 39 on the key cell
  `.hv-keybar__row > .hv-key` alone (background, border and radius moved to its `::before` — the box
  itself is transparent and square —, `position: relative`, `isolation: isolate`, `min-width` 40 → 44),
  plus the inherited shell variable `--hv-bottom-stack` (19 → 45 px, the toast clearance that follows
  the row) on the nine or ten frame elements; the rects that move are `.hv-keybar` (18 → 44 px tall,
  16 px narrower) and `.hv-term-body` (26 px shorter; 30 px at 390 px wide, where the header band also
  grew 40 → 44); the xterm rows' own size and metrics are unchanged. At 640×360 and 844×390 only the
  key cell's `min-width`/`min-inline-size` (40 → 44) differ, and `.hv-keybar` is 16 px narrower at
  the same height. **The new baseline is the 0.16.10 package's dist (Cha captures it at bump time).**
  *The phone header of the same round (D04)* is shell chrome, in `src/styles/phone-compact.css`
  under "One header row on a phone": the band is one `--hv-frame` (44 px; it was a fixed 2.5 rem row,
  so `ux.frame = 48` now raises the phone band to 48 px like every other frame), every control in it
  is at least 44 × 44 at the phone width whatever the pointer, the host card's trigger is the scope
  pill (`● act` / `● read`, the protocol's word), and two controls moved into menus — the status
  bar's fold is a row of the app's ⋯, the reading tools are the first row of the pane's own ⋯ (their
  button keeps the ⋯'s box, hidden, as the anchor the popover drops from). Elsewhere on a phone
  (sheets, menus, the reading popover) controls are 44 px under the kit's own signal, a coarse
  pointer. None of it reaches the frame.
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
- **A backend failure reaches the device as a code, in one shape on every path.** `rpc` (`hc-backend.ts:115`),
  `openAttach` (`:283`) and `subscribe` (`:125`) all refuse with `AdapterError(code = HcError.kind, message =
  HcError.message)` when hc's own error is the cause; any other error passes untouched. `core.ts:426 #publicError`
  hands a device only an `AdapterError`'s code and message (elsewhere the generic `backend_error` text, the raw
  reason in the local log only), so an unwrapped `HcError` would hide herdr-core's `unavailable` from the device.
  Only `#failListeners` stays fixed: "herdr-core events stream unavailable" for a stream that could not reopen.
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
- **One local app, optionally shared over HTTPS.** No operator build or origin-based feature flags.
  The passwordless `herdgate view` is loopback-only and has full `act` access. A tunnel points to
  the authenticated listener (`server/operator-main.ts`), not to the passwordless port. After login
  it serves the normal build and the same bridge/RPC contract, including Catalog, Lab and pairing.
  Keep the `__Host-`/`Secure`/`HttpOnly`/`SameSite=Strict` cookie, exact HTTPS origin, revocation on
  logout/expiry, same-origin scripts and `no-store`. Bounded windows end at a fixed deadline (≤ 2 h);
  resident sessions end after 12 h without an authenticated request or 30 d from sign-in. The shared
  service worker respects the cache policy; adding a view or RPC must not require a second product profile.
  Behind Cloudflare Access the smoke test reads its service token from
  `HERDVIEW_ACCESS_CLIENT_ID`/`_SECRET` only (exit 2 = cannot check, not a broken window), and
  `run.sh` refuses to start on a checkout whose HEAD is not `share/pinned`.
- **Phone reading tools** portal into the header's `#hv-landscape-pane-actions` slot, the key row
  pans sideways (`touch-action: pan-x`), and font size is per screen class (`s2.fontSize.phone` /
  `.tablet`, desk keeps `s2.fontSize`) with fitting floors 9/8/7 px (`read-options.ts`).
- **Keyboard log + IME net (V2, 09/12/2026).** Every terminal mount calls `watchIme` (`lib/client/ime-watch.ts`):
  keyboard/composition/input events on xterm's textarea, each emission, focus and grid size go to the log
  (`lib/client/ime-log.ts`, newest 80) and Diagnostics › Keyboard + "Copy report" show them — kinds, key
  codes and lengths only, never a character (a terminal takes passwords and the report is pasted to
  someone else). The net under xterm forwards an `insertText` that is new text, outside a composition,
  and that xterm left behind (it forwards one only when it saw no keydown: a soft keyboard's
  `Unidentified` key with no keyup loses every character); it waits 120 ms and reads xterm's emission
  counter against a mark taken before xterm's listener, so nothing xterm forwards is sent twice, and a
  composition's committed text reported once more (Safari) is not new. **The mark is taken when the
  keydown reaches the textarea's parent, not at the input event** (10/12: xterm sends a space at its
  keypress, the browser then inserts the same character — read from the input event, that emission was
  invisible and the net sent the space again: the owner's phone typed "ismobile  still"). That echo
  (the keydown's own character, while the key is down or once after its keyup — xterm sends it again
  after a keyup) is stopped before xterm sees it. Oracle of the suite: the pane receives exactly what
  the keyboard inserted or committed, each once. `test/ui/ime-chrome.mjs` (manifest `ime`,
  `browser: "chrome"`) runs through Chrome's own IME (`test/ui/chrome.mjs`, CDP
  `Input.imeSetComposition`/`insertText`; `CHROME_BIN`, default `google-chrome`) — Firefox can only
  dispatch synthetic events. Without a session bus (`env -i`) Chrome ends a composition after its first
  update; the oracle holds either way.
- **Telex (V1, 10/12/2026 — the owner's way to Vietnamese on a phone).** His gotty-mobile carries a
  client-side Telex engine; a phone with no Vietnamese keyboard types plain letters and the app rewrites
  them on the way out. `lib/client/telex.ts` is that engine (logic unchanged): `dd`→đ, `aw`→ă, `ow`→ơ,
  `uw`→ư, a tone letter (s f r x j) on the syllable's main vowel, sent as backspaces for what was typed
  plus the rewritten syllable, so the program on the pane erases and redraws. Every text xterm emits and
  the net forwards passes `transform` in both mounts (`attach.ts`); pastes do not. On by default where
  `(pointer: coarse)`, stored as `s3.telex`, switched from the pane's ⋯ menu ("Vietnamese Telex (on/off)").
  `status` is rewritten like gotty rewrites it (`stat` + backspace + `ú`), which is what the switch is for.

### Release evidence (O9-4)

`ReleaseHistory` sits inside the Git panel's **History** tab (`components/release/`, lazy with the Git
view — no sixth tab at 390 px) and `ReleaseChecklist` is a read-only sheet over one record. Both read the
host's own proof store — `$XDG_STATE_HOME|~/.local/state` + `/herdgate/release-proof/records/`, one
`<releaseId>.json` per release written by `bin/release-proof.mjs` — through the adapter
(`adapter/release-records.ts`), **not** through Herdr: `release.list` / `release.read` answer while
herdr-core and the TUI are down, and there is no RPC that runs, approves, deploys or rolls back
(D12). `HERDGATE_RELEASE_RECORDS_DIR` overrides the directory for a test or a probe. The wire shape
is `src/lib/protocol/release.ts`: paths and secrets are dropped from `facts`/`note`, `https://` and
sha512 digests are kept, and `releaseStatusOf()` computes all four states from the record alone — the
clock never promotes a step. The store opens
**regular files only** (`stat` → `isFile()` + size, then `O_NOFOLLOW`): a FIFO left in the store
directory would otherwise block the bridge's event loop forever, since the read is synchronous. The store
also refuses any method other than the two reads by itself (`invalid`) — the bridge's `classify` is the first
line of defence, not the only one. When the local host reconnects, the shell swaps the workbench out and
back in, so the block mounts once more and reads once more; that is a mount, not a poll. `npm test` covers the filter, the store and the bridge; the browser
suite is `test/ui/release-firefox.mjs` (manifest name `release`).

## Milestone index (O9-5)

`milestone.list` merges two host-local sources (Agents `milestoneIndex()` + the release store) so a
request/verdict/verify or release/deploy/approval is found again **by ID** after a reload. No UI yet.
`at` is only a time the records wrote — never `Date.now()`, never `verification.at` (a HEAD); no time,
no row, counted in `skipped`. Rows are a whitelist: no path, verdict note, reply, brief, pane or
session. The cursor is keyset `<at-ms>:<id>` with **no** "unknown cursor" error (unlike
`review-index.mjs`): a milestone inserted between pages must not break the next page.
A deploy row's `id` carries the CLI's `deployId` (`<environment>@<MainPID>`), so the cursor grammar
admits `@`; a deploy with any other id makes no row and is counted in `release.skipped`. A `sourceRef` that
looks like an absolute path is `null` on both sides (the row stays).

## Metric series (O9-6a)

`metric.series { from, to, zone }` answers eight fixed metrics per day, counted from the very rows
`milestone.list` returns in the same gather, so the two cannot disagree about which rows exist. `zone` is
minutes from UTC (no DST): a row's day is the day of its `at` in **that** zone, so 17:00Z is the next day
at +420. `days` holds **every** day of the window including a true 0; `null` means the source never covered
that day (no rows, store `missing`, before that source's `coveredFrom`) and is never 0. `complete: false`
is a lower bound (≥ n) per source: rows `skipped`, the `coveredFrom` day, today. No cursor (deliberate,
unlike D13): the window is explicit, paging back is the caller changing `from`/`to`. `to` after today, a
93-day window or `zone` outside ±840 is `invalid`, never clamped.

## Insights › Trends (O9-6b)

`components/insights/TrendsTab.tsx` is the fifth Insights tab: three segments — Pane | Verify | Release — over
7/30/90 days counted in the **browser's** time zone (`zoneOf`/`windowFor`, `lib/client/insights-trends.ts`).
Verify and Release read `metric.series` once on mount, once per period change and once for "Read again"
(`use-metric-series.ts`): no poll, no timer, nothing while offline, and a page whose `from`/`to`/`zone` differs
from the ask is refused rather than drawn. The **day table is the source of truth** — newest first, a measured
`0` prints `0`, a lower bound prints `≥ n` (`complete: false` of that metric's own source), a day the source
never covered prints `–` with the words for it — and the bars are decoration (`aria-hidden`, hand-drawn SVG;
Tavrix's `trend-chart` calls an all-zero series empty, so it is not used). Pane reads only the session snapshot;
its in-session samples come from `paneSamples` (max 60, dropped when the host set changes), never from a clock.
Nothing here writes. Suite: `test/ui/insights-trends-firefox.mjs` (manifest `insights-trends`).

## Insights › Milestones (O9-6c)

`components/insights/MilestonesTab.tsx` is the sixth Insights tab: one wire of the host's milestones, newest
first, `milestone.list` 50 rows at a time (`lib/client/insights-milestones.ts`, `use-milestones.ts`). **One
read per action and no other**: mount, "Load more" (carrying the previous reply's `nextCursor`, which must pass
the real decoder — a hand-written cursor is normalised to `null` and the button would never be there), and
"Read again" (back to page one, replacing the wire rather than appending). The group filter — All | Request |
Verdict | Verify | Release — narrows **what is already loaded** and never asks: `+0` reads per change. Rows
dedupe by `hostId + id` (the same id on two hosts is two milestones) and are ordered `at` descending, ties by
`id` descending. A picked row opens the sheet of **that row's** id, decided by `sheetTargetOf` from the row
alone: a release row → `ReleaseChecklist` with `{ releaseId }`; a request/verdict/verify row with both ids →
`ReviewRequestSheet`, which reads `agents.report { id, requestId }` (`reviewSummaryOf` leaves delivery, verify
and verdict `null` — the sheet prints the milestone's `note` instead of facts it does not have); a row missing
one id → "This source cannot be retrieved.", never a neighbouring record. Offline keeps the loaded wire, says
what was read at what time, and asks nothing. Nothing here writes. Suite:
`test/ui/insights-milestones-firefox.mjs` (manifest `insights-milestones`).

## Checks (from `herdview/`)

```sh
npm install
npm run typecheck
npm test                                            # node --test "test/*.test.ts"
# Never a bare `node --test`: with no path it also runs every script under test/ that is not a *.test.* file
# (67 on 2026-12-10: test/perf servers, test/ui browser suites, fixtures), and those never exit — a worker
# waited three hours on one. The same applies to backticks inside double quotes in a shell command: bash runs
# them, so `grep -rn "so `node --test` can strip"` started the whole tree. Quote with single quotes.
# The browser gates in one command (manifest: test/ui/manifest.json): builds what the
# selected suites need into <dir>/build, runs each suite on its own lane with a timeout,
# reruns once on a known quirk, refuses a real suite beside leftover tabs, writes
# report.json + report.md + report.hash. --changed selects suites by input, --at <sha>
# measures a detached checkout, --real runs the disposable Herdr fixture suites.
npm run verify -- --out /tmp/hv-verify/<name> [--changed <base>] [--at <sha>] [--only a,b] [--builds web,preview,kit] [--real]
# Two verify runs may share one checkout: each names its own Vite cache (HV_VITE_CACHE_DIR under --out),
# where Vite 8 keeps its build/preview lock; without it the second build refuses ("Found another Vite build").
out=$(mktemp -d)
./node_modules/.bin/vite build --outDir "$out/build"  # do not overwrite active dist/
node test/ui/workbench-firefox.mjs "$out/build"      # isolated bridge + fake TUI
node test/ui/roster-firefox.mjs "$out/build"         # read-only roster, stale/recovery, exact pane
node test/ui/cloud-firefox.mjs "$out/build"          # isolated loopback Gate + host + fake TUI
# Real backends, but only disposable ones: the runner creates a private hc server + a named Herdr
# session under /tmp/hv-real.* per run, refuses a real suite beside leftover tabs and stops what it
# started. HV_HERDR_BIN, HV_HC_BIN and HV_PI_TUI_DIST name the binaries when they are not at
# ~/.local/bin/herdr, herdr-core and the global pi-coding-agent's pi-tui.
npm run verify -- --real --only terminal-real,terminal-native,terminal-pi --out /tmp/hv-verify/real
```

For Catalog, run `./node_modules/.bin/vite preview --host 127.0.0.1 --outDir "$out/build"`, then
`node test/ui/catalog-firefox.mjs http://127.0.0.1:4173` (or use the actual preview port). The
browser checks use a private Firefox profile; set `FIREFOX_BIN` if Firefox is not on `PATH`.
`npm run dev` uses `:5174`, proxying `/ws` to `:7474` and `/v1` to `:8787` by default. `npm run serve`
serves the built `dist/`; do not restart an active bridge for a check. Use a separate loopback port
for review, and don't expose an `act` bridge.

Editing `ovis-layout` has no UI. Live backends and deployed tunnel sign-off are separate from
fixture checks. `--only share` uses one `dist` on HTTP loopback and authenticated HTTPS.

## Sharing the app

`npm run deploy -- --expiry 2h` builds the normal Herdview app into a staging directory, swaps it
into `~/.local/share/herdview-operator/dist`, writes the window length and checkout, and restarts
`herdview-operator.service`. `npm run verify-public` then checks the login gate, the `__Host-`
cookie, an `act` hello with native terminal, the read RPCs, matching shell/Catalog/Lab assets and
the deadline. It never sends terminal input or a write RPC. The gate's window is not a limit on
`herdgate view` or a separate build.
