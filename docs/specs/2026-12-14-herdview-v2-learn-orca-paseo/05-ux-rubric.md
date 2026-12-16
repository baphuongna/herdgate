# 05 — The herdview UX rubric

Eighteen rules, in the order of Orca's review rubric (`orca/docs/styleguide/ux-review-rubric.md:11-32`, pinned at
`a81335d0a48`), re-worded for a terminal-centred dev tool. Each names the herdview files that must satisfy it and a
check a reviewer can run: a measurement, a DOM query, a grep, or a shot at a stated width. Use it before a review,
not after: the check is the review.

Provenance: Orca's 18 judging points and review format; Paseo's copy, states and space budgets
(`paseo/docs/design.md`, pinned at `9975a771f`); this spec's decisions L1, L9, L10 and §4; the look law K8 and the
kit law K1–K5 in `docs/specs/2026-12-12-herdview-v2-kit-first/README.md`. Nothing here is copied from Orca or Paseo —
the rules are re-worded, the file paths and the numbers are herdview's own.

Round 1 wrote the rules, the budgets and the findings; it changed no component and no string. §Findings marks the
three per screen that matter most.

**Round 2** (2026-12-15, build `698b3d74`, on `herdview-v2-learn` @ `6fda939b`): re-measured the budgets on the
current build, regenerated the twelve shots, re-checked every round-1 finding, added F17–F22, and turned the top
three per screen into `tickets/13-…md` … `21-…md` (or `wontfix` where ticket 08 is in flight). The copy pass and
`test/i18n-copy.test.ts` are in `698b3d74`; the round-2 findings are in §Findings below.

## How to check

One command produces the numbers §Budgets and most findings cite:

```
cd herdview_v2 && npm run build && FIREFOX_BIN=firefox node test/ui/_probe-budgets.mjs
# → /tmp/hv-learn-11/budgets.json  and  /tmp/hv-learn-11/shots/<what>-<width>-<theme>.png
```

`PROBE_ONLY=budgets` or `PROBE_ONLY=shots` runs one half. The probe starts the fake backend, seeds one pane with a
six-turn transcript (prose, bash, and one real image read), and reads `getBoundingClientRect()`, computed styles and
`elementFromPoint` in the page. Twenty-four numbers per viewport; no inference from the source.

## Rules

**R1 — Progressive disclosure:** the actions a session repeats stay visible; everything rarer sits behind a menu, an
overflow control or a disclosure, and no menu grows long enough to scan.
*Files:* `src/components/workbench/WorkbenchChatView.tsx` (tools toggle), `src/components/workbench/ComposerExtras.tsx`,
`src/components/settings/SettingsContent.tsx`, `src/components/shell/ShellSidebar.tsx`.
*Check:* count the controls in the primary path (`document.querySelectorAll('button,[role=button]').length`, visible
ones, page-wide): chat 32, Settings 120, Needs you 18 at 1440. Every control not used in the 1–2 step workflow must sit
behind `dropdown-menu`, `popover` or a disclosure. Shot at 1440 and 390.

**R2 — Action hierarchy:** one primary action per region, painted with the kit `button` `variant="primary"`; secondary
and rare actions never compete with it.
*Files:* `src/components/workbench/WorkbenchChatView.tsx` (the send button), `src/components/agents/NeedsYouScreen.tsx`,
`src/components/settings/settings-ui.tsx`.
*Check:* `[...document.querySelectorAll('button')].filter(b=>/primary/.test(b.className)).length` per screen: 1 on chat
(the send button, `h-7`, disabled at rest), 0 on Settings, 0 on Needs you. On the shot, exactly one filled control per
region, and it is the one the workflow needs.

**R3 — Click count:** a workflow the app can already resolve takes one or two actions from where the operator
stands; never put a chooser in front of a pane the app knows.
*Files:* `src/components/agents/NeedsYouScreen.tsx` (Open Workbench), `src/components/workbench/use-chat-state.ts`,
`src/lib/client/shortcuts.ts`.
*Check:* walk it on the shot and count. Palette → pane is Ctrl+K, type, Enter (2 keys). Needs you → its waiting pane is
"Open Workbench" plus the pane row (2 clicks, `NeedsYouScreen.tsx`). Any flow that needs a third step names the
information the app was missing.

**R4 — Default focus and Enter/Esc:** a dialog, popover or command surface focuses the field or action Enter will
fire; Esc closes it without adding noise to Cancel.
*Files:* `src/components/settings/SettingsLayer.tsx`, `src/components/kit/ConfirmGate.tsx`,
`src/screens/app-shell/shell.tsx` (the command menu), `src/components/workbench/RenameDialog.tsx`.
*Check:* open the surface, read `document.activeElement.dataset.testid`, press Enter → the primary action fires, press
Esc → closed and focus returns to the opener. Shot taken after open, before any click.

**R5 — Keyboard navigation:** long option lists get a searchable command surface, and every route is reachable from it.
*Files:* `src/components/shell/useShellCommands.tsx`, `src/components/shell/palette-sources.ts`,
`src/lib/client/shortcuts.ts`.
*Check:* Ctrl+K, type a route or section name (`machines`, `quick replies`, `activity`) — the target is in the list.
Cross-check the palette's groups against the routes in `src/app/*/page.tsx`.

**R6 — Shortcut labels:** a chip only for a binding that fires, spelled for the platform the app is running on; no raw
macOS glyph where the kit `Kbd` maps `mod` to Ctrl.
*Files:* `src/components/kit/KeyBar.tsx`, `src/lib/client/key-bindings.ts`, `src/lib/client/shortcuts.ts`,
`src/screens/app-shell/shell.tsx:711,712,719`.
*Check:* `grep -rn '⌘' src/` returns comments only; every `<kbd>` is the kit `Kbd` with `keys={["mod", …]}` so
`data-os` reads `other` on Linux and the label reads `Ctrl`; `aria-keyshortcuts` names the detected platform. The kit's
mapping is the reference: `.tavrix/components/kbd.tsx`, `NAMED.mod = { mac: "⌘", other: "Ctrl" }`.

**R7 — Alignment:** one left rail per screen; text and labels left, counts and shortcuts right; the page header and the
content column share an x.
*Files:* `src/components/settings/SettingsContent.tsx`, `src/components/agents/NeedsYouScreen.tsx`,
`src/components/insights/ActivityScreen.tsx`, `src/screens/app-shell/index.css`.
*Check:* compare the header's `h1` x with the first content column's x — at 1440 Needs you's h1 is at x 279 and its
column at x 492.5; Settings' title is at x 334 and its column at x 549.5. Compare the four page headers' heights:
44, 48, 45, 82.

**R8 — Copy quality:** sentence case, no trailing period on labels, imperative buttons, concrete nouns, no filler
("please", "simply", "you can"), and no path shown in a form that hides the part that names the thing.
*Files:* `src/lib/i18n.ts`, `src/lib/i18n.vi.ts`, `test/i18n-leak.test.ts`.
*Check:* `grep -nE '"[^"]*\.",$' src/lib/i18n.ts` for labels ending in a period; read every string the three screens
paint (EN and VI); a truncated path must keep its leaf, not its root.

**R9 — Settings subtext:** one line of description per section, row or card, 80 characters as the ceiling; it names
the thing, not its mechanism.
*Files:* `src/components/settings/AppearanceSection.tsx`, `TerminalAlertsSections.tsx`,
`MachinesKeysRepliesSections.tsx`, `DataAboutSections.tsx`.
*Check:* per description element, `Math.round(h/lineHeight) === 1` and `text.length <= 80`. Today at 1440: 1 of 32
wraps and 3 exceed 80 characters (91, 88, 85); at 1024 the 489 px column makes 5 of 32 wrap.

**R10 — Dialogs and overlays:** the surface is sized to the amount of input, floats on the documented elevation, and a
full-height sheet has a bounded body, a sticky header and a reachable close.
*Files:* `src/components/settings/SettingsLayer.tsx`, `src/components/settings/DiagnosticsDialog.tsx`,
`src/components/kit/ConfirmGate.tsx`, `src/components/workbench/RenameDialog.tsx`.
*Check:* read `.ui-dlgc__body` `clientHeight` against `scrollHeight` (390: 742 vs 837) and the close button's box
(28 × 28 at x 350, y 53); the document behind the sheet stays 844 px (it does), so the sheet itself does not push the
page — the page route at 390 is 6 510 px tall on its own.

**R11 — Empty and error states:** a direct action to acquire or configure the missing thing; a persistent error stays
inline where it can be read, retried and copied; the kit `empty-state` carries it.
*Files:* `src/components/agents/NeedsYouScreen.tsx`, `src/components/machines/MachinesScreen.tsx`,
`src/components/insights/ActivityScreen.tsx`, `src/lib/i18n.ts:670` (the `frame_too_large` copy).
*Check:* render the state (no agents; a 300 KB diff) and read the copy: what failed plus one action. The frame limit in
`frame_too_large` must state the limit the code enforces — 262 144 B per Law 8 — not "256 KB".

**R12 — External links:** provider docs, token pages, billing and setup go next to the step that needs them, not in a
generic menu.
*Files:* `src/components/settings/GuideTips.tsx`, `src/components/settings/DataAboutSections.tsx`, kit `setup-guide`.
*Check:* `grep -rn 'href="https' src/components/settings/` — the setup guide link sits in the section that needs it.

**R13 — Affordance:** familiar icons, visible hover and focus, a label or tooltip on every icon-only control, and
targets large enough to hit — 32 px with a pointer, 44 px on touch (Paseo's two button sizes).
*Files:* `src/components/kit/KeyBar.tsx`, `src/components/agents/NeedsYouScreen.tsx` (the filter row),
`src/components/workbench/WorkbenchComposer.tsx` (the scroll buttons), kit `button`, `icon-button`.
*Check:* on the 390 shot every interactive box is ≥ 44 × 44. Today: 23 of 23 in the Settings layer are under, the
Needs you filters are 24 px tall, the send button 28 px. A horizontally scrolled list must show that it scrolls
(fade or edge mask).

**R14 — Layout density:** breathing room around the primary workflow; groups visually distinct; density only where
grouping makes scanning faster.
*Files:* `src/components/workbench/WorkbenchChatView.tsx`, `src/components/settings/SettingsContent.tsx`,
`src/components/agents/NeedsYouScreen.tsx`.
*Check:* controls on the page (chat 32, Settings 120) and the page's own height (Settings 5 743 px at 1440); the key
row's overflow (`scrollWidth` against `clientWidth`: 620 vs 531 at 1440, 620 vs 115 at 1024).

**R15 — Cards and containers:** a card reads as a distinct plane through the existing `card`/`border` treatment, and
no card nests inside a card.
*Files:* `src/components/workbench/RightSidePanel.tsx`, `src/components/agents/NeedsYouScreen.tsx` (agent rows),
`src/components/settings/settings-ui.tsx`, kit `card`.
*Check:* for each card, compare `background-color` and `border-color` with the parent's, in both themes on the shot.
A repeated row that is not a card should not be framed like one.

**R16 — Side-by-side layouts:** rows by default; two columns only to save space or to let the eye compare, and then
with the column widths, baselines and wrap states settled.
*Files:* `src/components/settings/SettingsContent.tsx` (index + column grid),
`src/components/workbench/WorkbenchChatView.tsx` (the tools bar), `src/components/shell/ShellFrame.tsx`.
*Check:* shrink in 8 px steps and record where a row wraps. The tools bar's first row is 1 line at 1440, 2 lines from
1408 down to 1264, and 1 line again at 864–896 — the wrap must be monotonic and must land at the budget (500 px), not
at 774.

**R17 — Animation and reduced motion:** motion clarifies continuity, not decorates; movement is off under
`motion-reduce:`, a spinner keeps a still "working" state, and scripted scrolls go through
`motionSafeScrollBehavior()`.
*Files:* `src/screens/app-shell/index.css:1137,2308`, `src/app/globals.css:112`, `src/components/shell/AgentMark.tsx:6`,
`src/components/workbench/WorkbenchComposer.tsx:164` (a scripted `scrollBy({ behavior: "smooth" })`).
*Check:* `grep -rn 'prefers-reduced-motion' src/` — 3 files, not 1; `grep -rn 'behavior: "smooth"' src/` must resolve
through `motionSafeScrollBehavior()`; with the OS setting on, no slide, rotation or size change plays.

**R18 — SSH and latency:** assume every action runs on a remote host — the control disables at once, loading feedback
appears after ~200 ms rather than instantly, and focus stays put while the reply arrives.
*Files:* `src/components/workbench/WorkbenchChatView.tsx` (send and `sending`), `src/components/workbench/use-chat-state.ts`,
`src/lib/client/attach.ts`.
*Check:* throttle the fake backend by 2 s and watch the send control: disabled immediately (today `disabled` with
`opacity: .45`), the spinner appears no earlier than 200 ms, and focus remains in the input.

## Findings

Sixteen findings across the three screens, each tied to a rule, a shot and a measured coordinate. The coordinates
come from `getBoundingClientRect()` at that viewport in the same page that produced the PNG (device pixel ratio 1, so
a rect is a pixel position in the shot), not from reading the picture: this model cannot render images in-session —
`read` returned `model does not support images` for all twelve files. The twelve shots are
`/tmp/hv-learn-11/shots/{chat,settings-page,settings-layer,needs-you}-{1440,390}-{dark,light}.png`.

Parent review (merge `0ed1c582`) opened `chat-1440-dark.png`, `settings-layer-390-dark.png` and
`needs-you-390-dark.png`: F1, F4 and F9–F13 are on their shots as written. F2 is not on `chat-1440-dark.png` — the
chat view has no key row — and is re-anchored below to the Terminal frame, where a kit-first shot shows it.

★ marks the three per screen that matter most.

### Chat — `chat-1440-dark.png`, `chat-1440-light.png`, `chat-390-dark.png`, `chat-390-light.png`

**F1 ★ · R6 ·** The palette chip in the sidebar reads `⌘K` on this Linux host, while the Settings shortcut list
renders `Ctrl K` for the same binding — one screen, two spellings, and the sidebar's is wrong. The chip is a raw
`<kbd>⌘K</kbd>` (`shell.tsx:719`) with `title="… ⌘K"` (`:711`) and `aria-keyshortcuts="Meta+K"` (`:712`); the kit
`Kbd` it bypasses detects `Linux x86_64` and renders `Ctrl` with `data-os="other"` and the spoken name `Control K`.
· *Where:* `chat-1440-dark.png`, the sidebar's search row — chip at x 220–248, y 56–74 inside the button at x 10–254,
y 50–80. Same position in `chat-1440-light.png`.
· *Severity:* **medium** — a keyboard user on Linux is told to press a key that does not exist.
· *Smallest fix:* `<Kbd keys={["mod","k"]} />` in that button and drop the hardcoded glyph and title, so the chip and
the `aria-keyshortcuts` both come from `SHORTCUTS`' `palette.open` and the detected platform.
· **Round 2:** still holds, re-shot — `chat-1440-dark.png`; measured `kbd.text "⌘K"`, `aria-keyshortcuts "Meta+K"`, `data-os` null; `shell.tsx:711,712,719` unchanged. → **ticket 13**.

**F2 ★ · R14 ·** The Terminal frame's key row is clipped at the widest layout once the right bar is open: thirteen
keys need 620 px and the row is given 531 px in an 836 px centre, so the last keys sit behind a single right-scroll
arrow (no left arrow — the row is already at its left edge). The row is `overflow-x: auto` with conditional edge
buttons (`WorkbenchComposer.tsx:171,189`), and it is in that scrolled state from 1440 all the way down. At 1024 it is
worse: 115 px of host for 620 px of keys. The chat view has no key row (its composer is the input and Send), so this
finding belongs to the Terminal frame; the probe measured the terminal pane's composer while the page showed Chat
— same 836 px centre, so the numbers carry over.
· *Where:* Terminal mode with the Agent panel open at 1440 —
`docs/specs/2026-12-12-herdview-v2-kit-first/tickets/01-shots/home-1440-dark.png`, the key row at the foot of the
centre column (x 277–808): Esc … PgDn visible, Home and End behind the › arrow. Not on `chat-1440-dark.png`; the
rect in `budgets.json` → `workbench["1440"].keyRow` is the hidden terminal composer's.
· *Severity:* **medium** — at 1440 Home and End are the two that fall off; at 1024 roughly ten do.
· *Smallest fix:* let the row take the composer's full width before the send button (the row is `flex-1 min-w-0`
already; the constraint is the row of extras beside it), or keep only the keys the chat view uses (Esc, Tab, Ctrl,
Enter, ↑↓) and move the rest behind the existing `dropdown-menu`.
· **Round 2:** still holds, re-shot — `budgets.json`: 620 in 531 at 1440, 620 in 115 at 1024, 620 in 465 at 768; the scroll buttons stay until 560 px (`keyRowShrink`). → **ticket 14**.

**F3 ★ · R16 ·** The tools bar wraps to two rows at a bar width of 774 px — the viewport has to fall to 1408 px for it
to happen — and then un-wraps again at 864–896 px, where the right bar becomes a drawer and the bar regains width.
§4 budgets the wrap at 500 px (Paseo's compact content width). So the bar wraps 274 px early and non-monotonically:
shrinking the window makes it wrap, then un-wrap, then wrap twice.
· *Where:* `chat-1440-dark.png`, the tools bar just above the composer (bar 806 px wide, first row 24 px, 4 buttons at
1440); the wrap state is in `budgets.json` → `toolsShrink` (1408 → 1264: 2 lines).
· *Severity:* **medium** — a two-line toolbar on a 1440 px screen costs the transcript 24 px of height for nothing.
· *Smallest fix:* below `--aui-text`-labelled buttons' fit width, drop the four labels to icons and keep the tooltips
(kit `icon-button`), so the row stays one line to the 500 px budget instead of wrapping at 774.
· **Round 2:** still holds, re-shot — `toolsShrink`: 2 lines 1408–1160 (bar 774), 3 at 1152, 4 at 1088, 5 at 904, 1 at 896 (bar 868), then 2 at 800, 3 at 536, 4 at 472. → **ticket 15**.

**F4 · R8 ·** The right bar prints the pane's working directory end-truncated: `…/worktrees/herdgat…` at 213 px against
475 px of content. End ellipsis cuts the leaf, which is the only part that names the folder; the full path survives
only in a `title` tooltip, which a touch user never sees.
· *Where:* `chat-1440-dark.png`, right bar `dd` at x 1203–1416, y 139–156.
· *Severity:* **low** — the tooltip is there for a mouse.
· *Smallest fix:* middle-truncate (keep the last two segments) or put the leaf first with the root in the tooltip.
· **Round 2:** still holds, re-shot — `chat-1440-dark.png` right bar `dd` at x 1203.2, y 138.8: `scrollWidth` 483 in a 212.8 px box; `title` holds the full path.

### Settings page — `settings-page-1440-dark.png`, `settings-page-1440-light.png`

**F5 ★ · R9 ·** Three of the page's 32 subtexts exceed the 80-character aim (91, 88, 85) and the longest wraps to two
lines at 1440; at 1024 five wrap, including a 45-character one made to wrap by the narrower column. The 91-character
`TavrixUI matches the component kit (as in the Catalog); Herdview keeps…` also explains a mechanism rather than the
setting, which R9 puts out of bounds.
· *Where:* `settings-page-1440-dark.png`, the Appearance section, subtext under the colour-style row (x 550–1081, two
lines); the other two under Alerts' quiet hours and About's install row.
· *Severity:* **medium** — every wrapped subtext pushes the next row down on a page that is already 6.4 screens tall.
· *Smallest fix:* cut each to one clause of ≤ 80 characters ("Same components as the kit catalogue" / "Silent hours;
nothing plays or notifies").
· **Round 2:** **partly fixed** by the copy pass (`698b3d74`): at 1440 the 23 body subtexts are 0 wrap and 0 over 80 (was 1 wrap, 3 over 80); still holds at 1024 — 5 of 23 wrap (the 78-char chat-display hint in a 195 px cell, the 72-char install line in 320 px).

**F6 ★ · R7 ·** At 1440 the frame is 1 080 px (x 309.5–1389.5), the index 192 px (x 333.5) and the column 760 px
(x 549.5). That is 1 000 of 1 080 px used: a 24 px gutter on the left of the index and 80 px of empty frame on the
right of the column, so the content is not centred in its own frame and the two margins disagree by 56 px.
· *Where:* `settings-page-1440-dark.png`, the full frame between x 309.5 and 1389.5, y 48 down.
· *Severity:* **low** — visible as an off-centre page on a wide screen.
· *Smallest fix:* centre the two-track grid in the frame (`mx-auto` on the grid) so the trailing gap equals the
leading gutter; no new size, both already in §4.
· **Round 2:** still holds, re-shot — frame x 309.5 w 1 080, column x 549.5 w 760 → 80 px trailing gap against the 24 px left gutter (`r2-measure.json`).

**F7 ★ · R1 ·** The Settings page is 5 743 px tall at 1440 — 6.4 screens — with every advanced section expanded: 120
buttons on the page (sidebar included) and 39 shortcut chips, no section collapsed. §4 has no budget for this, but R1
does: rare rows belong behind a disclosure.
· *Where:* `settings-page-1440-dark.png` is the first 900 px; the page continues to y 5 743 (`settings["1440"]`
`frameInner.h`).
· *Severity:* **medium** — finding a section means scrolling, and the index nav is the only way back.
· *Smallest fix:* wrap Machines & pairing, Quick replies and Data in a disclosure (kit `card` + a disclosure header),
collapsed by default; the index nav then has 5 visible sections to jump between.
· **Round 2:** still holds, reduced — `frameInner` 5 548 px (was 5 743) and 47 visible controls (was 120) after ticket 09's `AdvancedRows` (Data and About: `DataAboutSections.tsx:99,214`); still 6.5 screens. → **ticket 17**.

**F8 · R8 ·** The page's visible title is an `h2` "Settings" (18 px) sitting in the index column, while the `h1` is
`sr-only` at 13 px — so assistive tech hears "Settings" twice, and the eye reads the page title as a nav label that
happens to be 18 px, the same size as the section heading "General" 216 px to its right.
· *Where:* `settings-page-1440-dark.png`, top-left of the frame: title at x 334–649, y 72–100; "General" at x 550,
y 142.
· *Severity:* **low**.
· *Smallest fix:* one `h1` above the content column at the section-heading size, and the index column keeps only its
group label.
· **Round 2:** still holds, re-shot — `h1` is 1 × 1 at 13 px (`SettingsScreen.tsx:37`), visible `h2` "Settings" 18 px at x 333.5 (`SettingsContent.tsx:133`).

### Settings layer (phone) — `settings-layer-390-dark.png`, `settings-layer-390-light.png`

**F9 ★ · R13 ·** The layer's section nav is a silent horizontal scroller: a `ul` with `overflow-x: auto` whose content
is 617 px inside a 344 px box, so "Machines & pairing" is cut at the right edge (x 283–420, the nav ends at 364) and
"Quick replies" (424–524) and "Data" (528–576) sit entirely off a 390 px screen. The half-cut chip is the only cue that
the row moves — there is no fade and no edge mask. Scrolling it does bring them in (x 283 → 10 after a 300 px scroll),
so the two sections are reachable but look absent.
· *Where:* `settings-layer-390-dark.png`, the chip row at y 176–208, x 0–390, inside a nav spanning y 114–214.
· *Severity:* **medium** — two of eight Settings sections read as missing on a phone.
· *Smallest fix:* the repo already has the cure — `scrollFadeMask` in `WorkbenchComposer.tsx` — so mask both edges of
the strip, or use the kit `segmented-control` which wraps.
· **Round 2:** still holds, re-shot — layer `ul` (`SettingsContent.tsx:250`) 617 in 344, `overflow-x: auto`, `maskImage: none`; 4 of 8 chips off screen; the page's phone chip row has a fade (`:199`), the layer's does not. → **ticket 18**.

**F10 ★ · R13 ·** Every interactive control in the layer is under the 44 px touch minimum: 23 of 23. The close button
is 28 × 28, the nav chips are 32 px tall, and the row controls are 28 px. Paseo's rule is 32 px with a pointer and
44 px on touch, and the same app already uses `size-11` (44 px) for the two icon buttons on Needs you's phone header.
· *Where:* `settings-layer-390-dark.png`, close button at x 350–378, y 53–81; the chip row at y 176–208.
· *Severity:* **high** — every control in the sheet is a thumb miss.
· *Smallest fix:* `size-11` / `min-h-11` on the phone breakpoint only (Tailwind 11 = 44 px), as the key bar already
does with `min-w-11!`.
· **Round 2:** still holds for most controls — nav chips now carry `pointer-coarse:min-h-11` (`SettingsContent.tsx:260`); at the probe's fine pointer 19 of 19 layer controls are under 44: close 28 × 28, search 28, segmented options 24, section info 24, steppers 24. → **ticket 16**.

**F11 · R10 ·** The sheet's body is 742 px tall holding 837 px of content inside an 844 px dialog — 95 px of the sheet
needs an inner scroll — and the page behind it is the same 844 px, so nothing is clipped, but the close control is a
28 px square floating at the sheet's top-right with no sticky header band to keep it there while the body scrolls.
· *Where:* `settings-layer-390-dark.png`, panel y 40–844, body y 102–844; close button at x 350–378, y 53–81.
· *Severity:* **medium**.
· *Smallest fix:* sticky header on the sheet with a 44 px close (kit `dialog` + `scroll-area`), so the close stays put
while the body scrolls.
· **Round 2:** still holds, re-shot — `.ui-dlgc__body` 742 vs 906 (was 837; the layer's search and nav added 69 px); close 28 × 28 at x 350, y 53, no sticky band.

**F12 · R9 ·** The layer's first section header is 72 px tall against 42 px for the "Size" header further down, because
the General section's subtext wraps to two lines in the layer's 344 px column — the same string is one line at 1440.
R9's one-line rule fails on the phone for a string that passes on the desktop.
· *Where:* `settings-layer-390-dark.png`, header at x 20–364, y 238–310; compare "Size" at y 654–696.
· *Severity:* **low**.
· *Smallest fix:* cut the General subtext to one clause that still fits the 344 px phone column, so the header is one
line at both widths.
· **Round 2:** **struck — fixed by ticket 09** (`4ee1be50`): `SectionHeading` puts the section description in the kit tooltip (`settings-ui.tsx:97-106`), so the General section heading is 28 px like every other; the group headers "Look" 20 px vs "Size" 42 px differ only by the Size hint.

### Needs you — `needs-you-1440-dark.png`, `needs-you-1440-light.png`, `needs-you-390-dark.png`, `needs-you-390-light.png`

**F13 ★ · R13 ·** The phone filter row is 24 px tall — All 31 × 24, Needs you 77 × 24, Running 63 × 24, Finished
64 × 24, Idle 37 × 24 — in a header that also holds two 44 × 44 icon buttons, so the same row mixes two touch scales
and the five controls a thumb uses most are the small ones.
· *Where:* `needs-you-390-dark.png`, filter row at y 44–68, x 0–390; the 44 px buttons at either end.
· *Severity:* **high** — the row is the screen's primary control on a phone.
· *Smallest fix:* `min-h-11` on the filter chips at the phone breakpoint (44 px, as in Paseo's touch rule), or
collapse the five into the kit `segmented-control` at 44 px.
· **Round 2:** still holds, re-shot — at 390: All 31 × 24, Needs you 77 × 24, Running 63 × 24, Finished 64 × 24, Idle 37 × 24; same 24 px at 1440 (`NeedsYouScreen.tsx:349-361`, `size="sm"`). → **ticket 19**.

**F14 ★ · R2 ·** Nothing on the screen reads as the next action: zero primary buttons at either width, and a waiting
agent's two actions — "Open Workbench" (116 × 24) and "Delegate…" (116 × 24) — carry the same weight as the filter
chips beside them.
· *Where:* `needs-you-1440-dark.png`, the agent row at y 60–460, buttons at x 279–395.
· *Severity:* **medium** — the screen's whole purpose is to point at the next thing to do.
· *Smallest fix:* `variant="primary"` on "Open Workbench" for the focused row, matching the chat's single filled
control (kit `button`).
· **Round 2:** still holds, re-anchored — 0 primary controls at 1440 and 390; the waiting card's row-open is a plain 694 × 71.6 button, its choices are 34 px desktop / 38 px phone, and the named actions (header "Delegate…" 78 × 24, empty-state "Open Workbench" 116 × 24) are secondary (`NeedsYouScreen.tsx:155-220,323,417`). → **ticket 20**.

**F15 ★ · R7 ·** Four routes, three header heights and two title sizes: Needs you 44 px (45 on the phone, title 16 px,
15 px on the phone), Machines and Activity 48 px via `SecondaryTopNav`, and Activity 82 px on the phone because its
filter row wraps under the title. Settings' title is 18 px. Nothing is aligned across the shell.
· *Where:* `needs-you-1440-dark.png`, header band y 0–44; compare `needs-you-390-dark.png` (y 0–45) with
`settings-page-1440-dark.png` (title 18 px).
· *Severity:* **medium** — switching routes moves the title and resizes it.
· *Smallest fix:* one header component for the four routes at one height (`min-h-11`, matching Needs you's 44 px), one
title size, and Activity's filters move into the body instead of wrapping the header.
· **Round 2:** still holds, re-shot — Needs you 44 (45 phone), Machines 48 (45 phone), Activity 48 (82 phone); h1 16 px / 15 px vs Settings 18 px. **wontfix here: ticket 08 is in flight** and moves these three pages onto `PageFrame` (52 desktop / 48 phone).

**F16 · R7 ·** The page header and the content column share no left rail: at 1440 the h1 starts at x 279 but the body
column starts at 492.5 (a 720 px column centred in the 1 175 px main), so the title sits 213 px to the left of
everything it heads.
· *Where:* `needs-you-1440-dark.png`, h1 at x 279–1312, y 10–33; the card column at x 492.5–1212.5, y 60 down.
· *Severity:* **low**.
· *Smallest fix:* constrain the header to the same 720 px column and align both to it (the column's `max-w-[720px]`
already exists in `NeedsYouScreen.tsx`).
· **Round 2:** still holds, re-shot — h1 x 279, column x 492.5 at 1440. **wontfix here: ticket 08 is in flight** owns the `PageFrame` header and gutter.

### Round 2 — re-shot 2026-12-15 on `698b3d74`

The probe was re-run after `npm run build` on this branch (`budgets.json` → `commit: 698b3d74…`, `measuredAt:
2026-12-15T04:50Z`) and regenerated the twelve shots (`{chat,settings-page,settings-layer,needs-you}-{1440,390}-{dark,
light}.png`). The cited shots are copied into `tickets/11-shots/`. **This model still cannot render images** —
`read` answers `model does not support images` for every PNG — so every statement below is a DOM measurement from
the probe or `/tmp/hv-learn-11/r2-measure.mjs` (a copy of the probe under `/tmp`; the repo probe was not edited).

**New in round 2**

**F17 · R13 · Chat** — The Send button is 124 × 28 px at 1440 and 72 × 28 at 390 (`h-7` in
`WorkbenchChatView.tsx:480`), under Paseo's 32 px pointer and 44 px touch minimums; the same row's tools toggle is
28 × 28 (`:466`). *Where:* `chat-1440-dark.png` / `chat-390-dark.png`, composer row at y 832 (1440) and y 808 (390).
*Severity:* **medium** — the primary action is the smallest control in its row.

**F18 · R13 · Chat (phone)** — Every composer control is under 44 px at 390: the mode chip 44.1 × 24
(`workbench-send-mode`), the tools toggle 28 × 28, Send 72 × 28, and the Terminal/Chat view tabs 32 × 28. *Where:*
`chat-390-dark.png`, bottom row y 808–836 and top tabs y 8–36. *Severity:* **medium**.

**F19 · R13 · Settings page** — All 8 section info buttons are 24 × 24 (`IconButton size="sm"` in
`settings-ui.tsx:103`), and 45 of the 47 controls on the page are under 44 px at 1440. *Where:*
`settings-page-1440-dark.png`, beside each heading `General` … `About` (e.g. x 619, y 144). *Severity:* **low**.

**F20 · R17 · Settings page** — `SettingsContent.tsx:103` calls `scrollIntoView({ behavior: "smooth" })` directly;
the reduced-motion path used elsewhere is `jumpBehavior(prefersReducedMotion())` (`ui/settings/reveal.ts:36`,
`ui/chat/follow-bottom.ts:48`), so an index-nav jump still animates with reduced motion on. *Where:*
`settings-page-1440-dark.png`, index nav `General` click (x 334–526). *Severity:* **medium**.

**F21 · R13 · Needs you** — The header "Delegate…" button is 78 × 24 at 1440 and 390 (`NeedsYouScreen.tsx:323`);
`pointer-coarse:min-h-11` only helps coarse pointers, leaving the desktop target at 24 px (< 32). *Where:*
`needs-you-1440-dark.png` at x 1348, y 9.5; `needs-you-390-dark.png` at x 256, y 10. *Severity:* **medium**.

**F22 · R13 · Needs you (phone)** — The waiting-card choice buttons are 38 px tall at 390 (`min-h-[38px]`,
`NeedsYouScreen.tsx:167`), Reply…/Later are 24 px (`:206-215`), and the running/done lane rows are 40 px
(`min-h-10`, `:447` and `:526`). *Where:* `needs-you-390-dark.png`, card at y 131–298, done row at y 425. *Severity:*
**medium**.

**Alive at round 2** (`shot · element · rule · one line`)

- `chat-1440-dark.png` · sidebar search chip · R6 · reads ⌘K on Linux while the Settings list says Ctrl K (F1, still holds).
- `chat-1440-dark.png` · Terminal key row (measured; not on the chat shot) · R14 · 620 px of keys in 531 px at 1440, 115 px at 1024, never wraps (F2, still holds).
- `chat-1440-dark.png` · composer tools bar · R16 · first wrap at 1408 (bar 774), 3–5 lines below, un-wrap at 896 to 1 line then wrap again (F3, still holds).
- `chat-1440-dark.png` · right-bar `dd` path · R8 · end-ellipsis hides the leaf: 483 px of path in 213 px (F4, still holds).
- `chat-1440-dark.png`, `chat-390-dark.png` · Send button · R13 · 124 × 28 desktop / 72 × 28 phone (F17, new).
- `chat-390-dark.png` · phone composer row and view tabs · R13 · mode chip 24, toggle 28, Send 28, tabs 28 tall (F18, new).
- `settings-page-1440-dark.png` · Appearance subtext at 1024 · R9 · 1440 clean after the copy pass; 1024 still wraps 5 of 23 (F5, partly fixed).
- `settings-page-1440-dark.png` · frame gutters · R7 · 80 px right gap vs 24 px left gutter (F6, still holds).
- `settings-page-1440-dark.png` · page body · R1 · 5 548 px tall, 47 controls visible (F7, still holds, reduced).
- `settings-page-1440-dark.png` · page title · R8/R7 · h2 "Settings" 18 px over a 1 × 1 sr-only h1 (F8, still holds).
- `settings-page-1440-dark.png` · section info buttons · R13 · 8 × 24 × 24, under 32 px pointer (F19, new).
- `settings-page-1440-dark.png` · index nav jump · R17 · raw `behavior: "smooth"` bypasses `jumpBehavior` (F20, new).
- `settings-layer-390-dark.png` · section nav strip · R13 · 617 in 344, no mask, 4 of 8 chips off screen (F9, still holds).
- `settings-layer-390-dark.png` · layer controls · R13 · 19 of 19 under 44 at the probe; close/search 28, options/info/steppers 24 (F10, still holds).
- `settings-layer-390-dark.png` · sheet body and close · R10 · body 742 vs 906; close 28 × 28, no sticky band (F11, still holds).
- `needs-you-390-dark.png` · filter row · R13 · All 31 × 24, Needs you 77 × 24, Running 63 × 24, Finished 64 × 24, Idle 37 × 24 (F13, still holds).
- `needs-you-1440-dark.png` · waiting card and header · R2 · 0 primary controls; choices 34 px, Delegate 78 × 24, empty-state action secondary (F14, still holds).
- `needs-you-390-dark.png` · page header · R7 · 44/48/48/45, Activity phone 82; titles 16/18/15 (F15, still holds — wontfix, ticket 08).
- `needs-you-1440-dark.png` · header vs column · R7 · h1 x 279, column x 492.5 (F16, still holds — wontfix, ticket 08).
- `needs-you-1440-dark.png`, `needs-you-390-dark.png` · header Delegate button · R13 · 78 × 24 at both widths (F21, new).
- `needs-you-390-dark.png` · waiting-card choices and done row · R13 · choices 38 px, Reply…/Later 24 px, done row 40 px (F22, new).

**Struck:** F12 — fixed by ticket 09 (section description moved into the kit tooltip; General heading 28 px).

**Top three per screen → tickets**

- **Chat:** F1 → [13](tickets/13-palette-chip-linux.md), F2 → [14](tickets/14-key-row-clips.md), F3 → [15](tickets/15-tools-bar-wrap.md).
- **Settings (page + layer):** F10 → [16](tickets/16-settings-layer-touch-targets.md), F7 → [17](tickets/17-settings-page-long.md), F9 → [18](tickets/18-settings-layer-nav-fade.md).
- **Needs you:** F13 → [19](tickets/19-needs-you-filter-touch.md), F14 → [20](tickets/20-needs-you-primary-action.md), F21/F22 → [21](tickets/21-needs-you-touch-targets.md). F15/F16 are `wontfix` here — ticket 08 in flight owns the `PageFrame` header and gutter.

### Round 3 — the parent's eye-check 2026-12-15 on `5266ed93` → `653d4871`

The parent opened all 37 shots of tickets 08–13 (08: 13, six of them re-shot on the fixed build; 09: 8; 10: 4; 11: 12)
as contact sheets, then measured anything that looked off in the DOM at 390 and 1440. Two were real; three things
measured clean and are recorded so nobody re-opens them.

**Fixed on the spot** — the machine page's Back button stacked "‹" over "Back" on the phone (`10-shots/machine-page-390-light.png`,
old file): the arrow was passed as a child of the kit `Button`, so the label's width morph (measured from the text
alone) gave the button 44 px and the content 28 × 30 in two lines. `653d4871` passes it through the kit's `icon`
slot as `ActivityScreen.tsx:237` does — 60 × 24, one line [Đ]; `tools` 31/31, `settings-machine-page` 6/6.

**F23 · R8/R7 · Activity (phone)** — A "Worth a look" row gives its line `min-w-0 flex-1` between the tone dot and
two fixed cells, the agent name and "Open in Workbench" (`WorthALook.tsx:66`, unchanged since `16c31cd9`); at 390
the line gets **80 px** (x 100–180) beside a 38 px name and a 130 px button, line-height 16 — "Choose target cluster
to deploy" is 3 lines, "Run npm test -- --only s4-agents? Do you want to proceed?" is 6. *Where:*
`08-shots/activity-frame-390-dark.png`, rows at y 145–375. *Severity:* **medium**. → [22](tickets/22-activity-worth-a-look-phone.md).

**F24 · R8 · Machines toolbar** — The sort control after "Refresh machines" is a chevron-only 24 px button
(`MachinesScreen.tsx:269-279`, the kit sort menu compact): the current order ("Source order") is not visible until
the menu opens, and the target is under the 32 px pointer minimum. *Where:* `08-shots/machines-frame-1440-dark.png`,
x 1105–1177. *Severity:* **low**. → [23](tickets/23-machines-sort-label.md).

**F25 · R2 · Needs you header** — The count badge renders `waiting.length` unconditionally (`NeedsYouScreen.tsx:294-302`):
a muted "0" beside the title when nothing waits (`11-shots/needs-you-1440-dark.png`). A zero count is noise next to
the page's own empty state. *Severity:* **low**. → folded into [20](tickets/20-needs-you-primary-action.md).

**Measured clean** (so the next reader does not chase them): (1) the Needs you lane filter at 390 — the last chip
"Idle" looked cut under 3× zoom; it is 275→312 inside the band 16→374, the kit fade is 0 px, no overflow, and the
rounded corner shows under a contrast stretch (`~/.cache/hv-learn/sheets/lanes-cmp.png`). (2) The Machines phone
toolbar: the search field is 174→374, inside the 16 px gutter — only its placeholder is clipped. (3) The cross-page
links (Machines / Activity / Settings) are `hidden sm:flex` on the phone by design (`ActivityScreen.tsx:446`); the
header's ⋯ menu carries them there.

**Observed, not a finding:** the Needs you toolbar band mounts only once the board confirms (`NeedsYouScreen.tsx:310`,
`board.confirmed ? … : undefined`), so the header stands alone for the load and the band pops in under it — the same
wait the body's skeleton shows; fine at 3 s, worth a steady placeholder if loads ever read slower.

## Budgets

Measured on `698b3d74` (round 2, 2026-12-15; round 1 was `ebf7be7a`) by `herdview_v2/test/ui/_probe-budgets.mjs` at
1440 × 900, 1024 × 768, 768 × 740 and 390 × 844. Targets are §4 of this spec. Every number is a
`getBoundingClientRect()`, a computed style, or `elementFromPoint` at that viewport; the JSON is
`/tmp/hv-learn-11/budgets.json` (`commit: 698b3d74…`, `measuredAt: 2026-12-15T04:50:19Z`).

| Region | 1440 | 1024 | 768 | 390 | Target (§4) | Verdict |
|---|---|---|---|---|---|---|
| Left sidebar (desktop) | 264 docked | 264 docked | off-canvas drawer | off-canvas drawer | 240 preferred, 200 min, collapsible | **disagrees**: 264 fixed, 24 px over the preferred width, and no collapse control in the frame |
| Right bar | 340 docked | 340 docked | 340 docked at x 428 | closed | 280–460 | width **ok**; **disagrees** at 768, where it stays docked over the centre instead of becoming a drawer |
| Workbench centre | 836 | 420 | 428 usable (grid track reads 164, main spans 1/-1) | 390 | ≥ 400, below which the right bar drawers | **passes by 20 px** at 1024 and 28 px at 768 — the guard that fires is the 900 px container query, not the 400 px budget |
| Chat composer / tools bar | bar 806, first row 1 line (2 lines from 1408) | 2 lines | 2 lines | phone bar | wraps under 500 px | **disagrees**: first wrap at viewport 1408 (bar 774), ~274 px early; then 3 lines at 1152, 4 at 1088, 5 at 904, un-wraps to 1 at 896 (bar 868), wraps again at 800 / 536 / 472 |
| Key row (Terminal frame, right bar open; the chat view has none) | 620 content in 531 host (89 clipped, right arrow only) | 620 in 115 (505 clipped) | 620 in 465 (155 clipped) | 620 in 620, phone scroller, no buttons | "centre minimum before the key bar wraps" | **disagrees with the question**: the row never wraps — it is `overflow-x: auto` — and it already clips at 1440; the scroll buttons stay until 560 px |
| Settings column + gutters | 760 in a 1 080 frame, gutters 24 | 489, gutters 24 | 714, gutters 24 | 352, gutters 16 | 760 in 1 080; phone full width − 16 | 1440 **ok**, 390 **ok** (352 = 384 − 32); 1024 and 768 fall short because the two-column grid, not because of the cap |
| Page headers | Needs you 44, Machines 48, Activity 48 | 44 / 48 / 48 | 44 / 48 / 48 | 45 / 45 / **82** | not budgeted in §4 | **disagrees with itself**: three heights, two title sizes, and Activity's phone header doubles to hold its filters |
| Compact boundary | shell drawers ≤ 900 | ≤ 900 | ≤ 900 | shell drawers, phone composer | one boundary per region; the composer's phone shape under 640 | **disagrees**: the phone shape arrives at 560 (`use-phone.ts`), not 640 |

One line per disagreement, in the order that costs the operator most:

1. The key row clips at every desktop width (505 px at 1024), so the "centre minimum before the bar wraps" has no
   answer — replace the row's scroll with a narrower set of keys, or accept clipping below a stated width.
2. The tools bar wraps at 774 px, not at the 500 px budget, and re-wraps as the window shrinks (1408 → 1264, then
   864–896) — the wrap is not monotonic.
3. At 768 the right bar stays docked and covers the centre from x 428, so the "below 400 px the bar drawers" rule never
   fires; the sidebar is the one that leaves. The two drawers use one threshold, not two budgets.
4. The sidebar's 264 px is the app-shell default, not §4's 240 preferred; 24 px of every desktop layout goes to it.
5. Three header heights for four routes (44 / 48 / 45, plus 82 on Activity's phone) where §4 assumes one.
6. The composer's phone shape starts at 560 px, not 640 — §4 and `use-phone.ts` disagree, and 560 is what ships.
7. The Settings column is 489 px at 1024 against a 760 px target — §4's frame target cannot be met while the index nav
   holds 192 px and the shell holds 264 px.

**Round 2 — what moved.** Every numeric cell above is unchanged from round 1 except the tools-bar history row. What
moved in the measurements outside the table, and why: the Settings page is **5 548 px** tall at 1440 (was 5 743,
−195) and shows **47 visible controls** (was 120) after ticket 09's `AdvancedRows` folds and the copy pass; at 1024
the frame is 5 752.5 (was 5 804.8). Body subtexts (`probe-measure.mjs`): 23 at 1440, **0 wrap / 0 over 80** (was 1
wrap / 3 over 80); at 1024 5 wrap (was 6). The Settings layer's body scroll grew to **906** (was 837) because ticket
09 added the layer's search field and nav. Tickets 04, 05, 07 and 12 changed none of the numbers in the table;
ticket 09 changed the Settings page/controls and the layer body; the copy pass (`698b3d74`) changed the subtexts.

Not measurable in this fixture: the right bar's drawer transition on touch (the panel is closed at 390 and its open
state needs a tap); the key row's behaviour at 740 px of height versus 900 (height does not change it); and Activity's
phone header beyond its height (its filter wrap was measured only as a height).

## What the measurement changed

Four facts contradicted the ticket, the spec, or one another. Recorded here, not fixed:

- `prefers-reduced-motion` appears in **3** files (`app-shell/index.css:1137,2308`, `globals.css:112`, and named in
  `AgentMark.tsx:6`), not "1 file today".
- The phone breakpoint is **560 px** (`lib/client/use-phone.ts`, `lib/client/breakpoints.ts`), not 640 or 600.
- `ShellFrame` passes the sidebar 264 / 340 px defaults with a 220–360 and 280–460 range, not the app-shell's 272 / 360,
  and the panel's max is 460, not 560.
- `git.error.frame_too_large` says "256 KB" (`i18n.ts:700`, `i18n.vi.ts:676`) while Law 8 sets the frame at 262 144 B
  and the reply JSON at 200 KiB — the copy understates the limit (still true at round 2).
- At round 2 `prefers-reduced-motion` is read in **5** files (`app-shell/index.css:1137,2308`, `globals.css:112`,
  `ChatTranscript.tsx:276`, `ui/chat/follow-bottom.ts:49`), while two scripted scrolls still bypass it
  (`SettingsContent.tsx:103`, `WorkbenchComposer.tsx:164`).
