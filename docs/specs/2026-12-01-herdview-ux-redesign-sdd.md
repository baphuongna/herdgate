# Herdview UX redesign — SDD (audit, per-module spec, slices)

| | |
|---|---|
| **Base** | `herdview` `a998a110` (worktree `hv/ux-design`) |
| **Depth** | full redesign of the shell, in Hallmark's vocabulary; app scope, no hero, no marketing anatomy |
| **Owner of code** | this document owns no source file. It specs the slices; `fix-u1` and `fix-p1` own the code being fixed in parallel |
| **Baseline** | `fix-u1` (peek portal, `s5.statusBar`, Settings as `Dialog`) and `fix-p1` (pane-reads fan-out, 120 ms poll) are **taken as the starting point**, never re-litigated |
| **Evidence** | `docs/specs/2026-12-01-herdview-ux-redesign/{measurements.json,shots/,mockups/}`, taken per `HOW-MEASURED.md`. No image was viewed; every number below is a DOM read |
| **Operator** | one person, 9–11 TUI panes, 0 `hc`, on a 390×740 phone and a 1440×900 desktop; their words: "hiện tại khá tệ" |

The screen this document redesigns is a working instrument, not a page. Hallmark's marketing
gates therefore split three ways: some bind word for word, some are skipped by Hallmark itself in
app scope (`sloplint --scope app` skips 1, 6, 8, 9, 32, 42, 44, 46b, 58, 59, 66, 68, 77, 78, 79, 81,
82, 83, 85, F8, F15, F20), and a handful need a **waiver with a reason** because an app legitimately
does what a landing page may not.

---

## §0 Bài học Hallmark áp cho herdview

Each line is a decision the redesign obeys, with the gate that forces it. "Binds" = verbatim;
"skipped" = Hallmark's own app-scope rule; "waived" = a written exception with its guard.

```
BINDS — and the app already holds it, so the redesign must not lose it
  · G40  contrast: 137 text leaves on desktop, 0 under 4.5:1, lightest 6.09 (light theme 5.25; vi 5.25)
  · G10a no `transition: all`, no width/height/top/left animation anywhere in src/styles*.css
  · G6a  the shell is `100dvh` through --hv-usable-height, never `vh` (workbench.css:5)
  · G7a/48 every colour already rides a token; the token block lives in styles.css + themes.css
  · G2a  no gradient, no glow, no bloom: depth is a hairline and one lightness step

BINDS — and the app fails it today (fixed in the slices, §4)
  · G67  five uppercase tracked labels: s7.css:33-34, s5.css:100-101, s6.css:86-87, s2.css:64-66,
         CommandPalette.tsx:266 → body face, one step smaller, sentence case, untracked
  · G63  middle-dot meta strings: App.tsx:328,329,331,256 · CommandPalette.tsx:92,135,143, and the
         status line renders four of them → hairline columns, a verb per label
  · G26a 8 interactive elements with no focus ring (focus:desktop) → one ring, instant, 3:1
  · G39b 59 of 61 focus stops are under 44 px tall on desktop; chips are 20-24 px → 32-40 px controls
         inside a 44 px target (app UI is allowed 32-40, never 20)
  · G34  `overflow-x` is `visible` on html and body (measured) → `clip` on both, as a guard
  · G75  10.5 px functional text (2 leaves desktop, 1 phone) → floor at 11 px for anything readable
  · G73  on 390×740 the chat dock paints over the composer and the terminal (0 px of 748 survive)

SKIPPED in app scope — Hallmark's own rule, and the reason
  · G58/G13 the 80-word screen budget: an app shows a live roster; the words are data, not copy
  · G12 hero above the fold, G14 container cap, G44a hero posture: there is no hero and no page
  · G8/G32 section shapes and repetition: the "sections" are panes and dialogs
  · G77/G78/G79 section mass, head scale, dead band: no sections to weigh
  · G25 prose measure: the only long text is a terminal, which sizes itself in cells
  · G54 the eyebrow: a pane label above a list is a `<th>`/nav label, legal by the gate's own clause

WAIVED, with the guard each one has to satisfy
  · G67  waived once, narrowly: a terminal *tab strip* may show a one-glyph label ("1", "2") because
         the label IS the pane number the TUI prints, not a tracked-caps decoration
  · G39b the 44 px floor is waived on the desktop frame only; the phone gets 44 px everywhere, because
         a desk has a precise pointer and a phone does not
  · G17  tooltip 800-1000 ms on hover, 0 on focus: the peek keeps 400 ms (fix-u1's D03) because it
         answers "which pane is this" while the pointer travels; measured cost of getting it wrong is
         249 px of lost scroll viewport (peekbox.mjs), so the delay must be short and the card must float

THE THREE STATEMENTS THAT MATTER MORE THAN ANY GATE
  · "One idea per screen" becomes "one job per band": the pane's job is to show a terminal, so every
    other band must be able to leave.
  · "Show, do not describe": the peek shows real pane output; it must never be a styled div pretending.
  · "The Floor is not waivable": contrast, focus rings and honest state are the three the operator's
    own complaint ("hiện tại khá tệ") is actually about.
```

**Judged read in four lines** (Hallmark's `redesign.md` § Before). *What it is for:* one operator
watching 9–11 agent panes and typing into the one that needs them. *What works and stays:* the
roster's honesty (never infers a machine, marks stale), the contrast (0 failures), the terminal as a
terminal (ANSI mirror, real cols×rows), the draft that survives a view switch. *What reads as
generated:* five uppercase tracked labels as section names, middle-dot meta strings as the status
bar's grammar, a 27 px status line carrying a debug log. *What is broken:* on the operator's own
phone the terminal is painted 0 px because the chat dock covers it.

---

## §1 Audit theo gates

Measured on `a998a110` at 1440×900 and 390×740, dark theme, plus light and `vi` variants.
`W` = worst-first rank in §1.3. Each row: module → gate → finding → how it was read → tier → fix.

### §1.1 Chrome and shell (module 1)

| Module | Gate | Finding | Evidence | Tier | Direction |
|---|---|---|---|---|---|
| Frame | G39b | frame row is **50 px** on desktop and phone; 90 px of a 740 px phone is gone before any pane content | `shell:mobile:chrome` header 50 + tabs 40; `shell:desktop:chrome` | Floor | 44 px, one row: picker, needs-you, one menu |
| Frame | G63 | "Needs you · 3" — a middle dot as a universal separator | `App.tsx:256`, `shell:desktop:header-text` | Floor | "3 waiting" with a hairline column, or a chip that says the verb |
| Frame | G26a/G39b | 8 controls with **no** focus ring; 59/61 stops under 44 px, e.g. `Workbench=99x20`, `Open settings=28x30` | `focus:desktop` | Floor | one ring, 3:1, instant; 32 px visual inside a 44 px target |
| Frame | G67 | nothing — but the rebuild must not add a tracked-caps wordmark | `fontAudit` shows the font falls back | Floor | carry the wordmark as type at 600 |
| Footer/StatusBar | G63 | the status line's grammar is dots: `Herdr session › sample-app › tab 1 › pane 1 · interactive · current · 3 waiting` | `workbench:desktop:statusText` | Floor | hairline columns; keep one dot only for live state |
| Footer/StatusBar | G39b | 27 px tall and uses all 1440 px width for a debug tail | `workbench:desktop:statusbar` 443×27 | Finish | 22 px, secondary facts into `title` (`fix-u1` already does this) |
| Footer/StatusBar | — | absent on the phone, so "is my host alive" has no answer there | `shell:mobile:chrome` status null | — | a 20 px corner chip that opens the same line |
| html/body | G34 | `overflow-x: visible` on both; no `clip` guard | `shell:*:overflow` hx/bx `visible` | Floor | `overflow-x: clip` on both |
| Type | G48/G75 | the tokens name **Inter** and **JetBrains Mono**, and `document.fonts.size === 0`: the declared faces never load. xterm's cell probe measures 78 px per 10 chars, identical to generic monospace | `type:desktop:fonts` | Floor (token lies) | either ship the two faces or stop naming them; a terminal must not draw in a face the design did not choose |

### §1.2 Explorer (module 2)

| Module | Gate | Finding | Evidence | Tier | Direction |
|---|---|---|---|---|---|
| Peek | G73/G39b | the peek is a row **inside** the sidebar: opening it costs the tree's scroll viewport exactly its own height, 662 → 413 px | `peekbox.mjs` delta `viewportH -249` | Floor | portal popover, `position: fixed`, `pointer-events: none` (`fix-u1` D03) |
| Peek | G17 | a hover card that needs a dwell delay, and mis-fires on touch | `WorkspaceTree.tsx` pointerover | Finish | mouse only, 400 ms, drop on leave/Escape/scroll/press |
| Tree rows | G39b | pane row 28 px on desktop, 13 px type; workspace row 140 px (it wraps its children, not a row height) | `rows.mjs` paneRow 28, `wsRow` 140 | Reflex | 26 px at the desk, 40 px on touch, no row taller than its content |
| Tree | G67 | `.hv-s5-row-badge` sets 10 px uppercase with tracking (pinned/background marks) | `s5.css:100-101` | Floor | sentence case, muted, a glyph or a verb |
| Tree | G63 | 22 rows over 3 workspaces with 4 middle-dot-free labels — clean; keep it that way | `explorer:desktop:rows` 22 | — | — |
| Tree (phone) | G39b | the explorer is a dialog; its menu items measure 32 px | `explorer:mobile:menuItemH` | Reflex | 40 px rows inside the sheet |

### §1.3 Workbench (module 3) and terminal (module 4)

| Module | Gate | Finding | Evidence | Tier | Direction |
|---|---|---|---|---|---|
| Pane | G73 | **on 390×740 the terminal is painted 0 px**: the chat dock starts at y=218 and runs to the foot, 522 px | `layout:mobile:boxes` xterm `paintedH 0 / rawH 748`; `layout:mobile:bands` y218 h522 "chat dock" | Floor | the dock is a sheet, not a strip; the pane never yields its floor |
| Pane | G73 | on desktop the terminal is 420 of its 748 px; the dock takes 270 px of the same column | `layout:desktop:boxes` | Floor | the dock collapses to one 28 px row, opens on demand |
| TabStrip | G39b | 40 px on both widths; tab close/move are 24×24 | `workbench:mobile:tabCount` 2, `focus:mobile` `Close tab 1=24x24` | Reflex | 28 px strip, actions into a row menu at ≥40 px |
| Composer | G39b | 226 px tall on the phone while painting 20 px (it is behind the dock); a 22 px input line | `terminal:mobile:composer`, `layout:mobile:boxes` composer `paintedH 20/rawH 226` | Floor | one 32 px line that grows to 3 lines on focus, never a panel |
| KeyBar | G39b | 7 keys at 36 px on the phone, `overflow: auto hidden` — a scroll row with no affordance | `terminal:mobile:keyH`, `workbench.css:99` | Reflex | 40 px keys, edge fade, sticky `Esc`/`Enter` |
| KeyBar | G75 | labels inside keys are 10.5 px | `upperLabels` `Fold@10.5px` | Reflex | 11.5 px labels |
| ReadingTools | G39b | 24×24 trigger and 6 rows of 12 px in a 280×324 popover | `terminal:desktop:reading`, `reading:popover` | Reflex | 32 px trigger, 32 px rows |
| FindBar | — | 37 px row over the pane; 873 px input | `find:bar` | Finish | keep: it is transient and correctly thin |
| xterm | G75 | pane body is 13 px; the operator's phone has no monospace choice | `terminal:desktop:xtermFont` | — | keep 13 px at the desk, 12 px minimum on the phone, `s2.fontSize` already owns it |

### §1.4 Chat dock and the S7 surfaces (module 5)

| Module | Gate | Finding | Evidence | Tier | Direction |
|---|---|---|---|---|---|
| ChatDock | G73 | 270 px on desktop, 524 px on the phone, and `:empty` is the only way it leaves | `terminal:desktop:dock` 270; `layout:mobile:boxes` dock 524 | Floor | one collapsed row; a sheet for the rest |
| ChatDock rows | G39b | internal rows 22-29 px; chips 22-24 px; the quick-reply row alone is 176 px tall on desktop | `rows.mjs` dockerChildren 24/24/29/176 | Reflex | 32 px rows, the reply row folded to one scroll line |
| ChatDock | G67 | four uppercase section names: `Outcome`, `Quick replies`, `@ file`, `Fold` at 11 px with 0.22 px tracking | `s7.css:33-34`, `rows.mjs` upperLabels | Floor | sentence case ("What the pane reports", "Replies") |
| CommandMenu `/` | G39b | the slash menu did not open from the dock in this build; only a trigger existed | `chat:commandTrigger` false, `chat:menu.items` 0 | unverified | **not measured** — spec from source only (§2.5), flagged |
| Attach/SessionRef/Dictation | G67/G75 | all use `.hv-s7-row__label` uppercase at 11 px | `s7.css:33-34` shared class | Floor | one label recipe, sentence case |
| NewSession | — | 221 lines, a wizard; not opened in this pass | — | unverified | spec from source (§2.5) |

### §1.5 Overlays (module 6) and views (module 7)

| Module | Gate | Finding | Evidence | Tier | Direction |
|---|---|---|---|---|---|
| Settings | G73 | today it is a full-screen layer, not a dialog: it replaces the whole 1440×900 and the phone's 390×740 | `settings:desktop:layer` = full viewport; `shift:desktop:settings` | Floor | `Dialog` 900×80dvh (`fix-u1`), a sheet at 390 |
| Settings | G58-adjacent | 479 words on desktop, 403 on the phone in one layer, ten sections listed at once | `shift:desktop:settings.words`, `settings:mobile:dump` | Reflex | one section per visit; the index is a list of 10 nouns |
| Palette | G39b | 33 rows on desktop, 22 on the phone; the panel is 560×600, the input 32 px | `shift:desktop:palette`, `palette:desktop:rows` | Finish | keep the panel; 32 px rows on the phone |
| NewTerminalDialog | G39b | 400×594, fields are selects, focus lands on a `SELECT` | `dialog:newTerminal` | Finish | 44 px fields at 390 |
| Diagnostics | G39b | 680×394, the whole protocol budget (256 KB, 60 msg/s) printed as a caption | `dialog:diagnostics` | Finish | keep; it is a debug endpooint and says so |
| SetupGuide | G68-adjacent | a guide inside Settings with 10 sections beside it | `guide:present` guide 1196×358 | Finish | a first-run sheet only, never a permanent section |
| AgentsView | G63 | rows are middle-dot meta strings: `sample-app · pi · tui · wR:p3` | `agents:desktop:dump` | Floor | hairline columns: pane, workspace, backend, key |
| AgentsView | G58-adj | 786 words on desktop, 450 on the phone in one view | `agents:desktop:words` | Reflex | one line per pane; the detail on demand |
| MachinesView | — | 565 words, 0 contrast failures, no sideways scroll | `machines:rows` | — | keep; unify its label recipe with Agents |
| ErrorBoundary | — | present, 79 lines, no measurement | — | unverified | keep as is |

### §1.6 The ten worst, ranked by "can the operator use it on the phone"

| # | Finding | Number | Gate |
|---|---|---|---|
| 1 | **The terminal is painted 0 px on 390×740**; the chat dock covers it from y=218 | `layout:mobile:boxes` 0/748 | G73 |
| 2 | The phone composer is 226 px tall and only 20 px of it is visible: it is *behind* the dock | `layout:mobile:boxes` 20/226 | G73 |
| 3 | On desktop the pane loses 270 px of its column to the dock; the terminal is 420/748 | `layout:desktop:boxes` | G73 |
| 4 | 90 px of a 740 px phone is frame + tab strip before any content | `shell:mobile:chrome` 50+40 | G39b |
| 5 | 8 controls have no focus ring at all; 59/61 stops are under 44 px | `focus:desktop` | G26a, G39b |
| 6 | Peek costs the tree its own height in scroll viewport (662→413) — hidden rows drop below the fold | `peekbox.mjs` −249 | G73 |
| 7 | Settings takes the entire screen instead of sitting over the pane it came from | `settings:*:layer` = viewport | G73 |
| 8 | Five uppercase tracked labels name the app's own bands (`Outcome`, `Quick replies`, `@ file`, `Fold`, `All`) | `s7.css:33-34`, `s6.css:86-87` | G67 |
| 9 | The status line speaks in middle dots and spends 443 px on a debug tail; nothing on the phone | `workbench:desktop:statusText` | G63 |
| 10 | The declared faces never load (`document.fonts.size === 0`); the terminal draws in generic monospace | `type:desktop:fonts` | G48/G75 |

**What the redesign must not break.** The three things this UI already gets right, in the operator's
own interest: (a) contrast, 0 failures in either theme and in `vi`; (b) the roster's honesty, which
never invents a machine and marks stale inventory instead of guessing; (c) the terminal as a terminal,
ANSI mirrored in one write with a real cols×rows. Every slice is scored against those three.
