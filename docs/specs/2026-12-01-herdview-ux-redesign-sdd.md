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

---

## §2 Spec redesign từng module

Đọc mỗi khối theo cùng một khung: **Mục đích · Giải phẫu · Trạng thái · Tương tác · Copy (vi/en) ·
Compact · Access · Tiêu chí nghiệm thu (đo được) · File chạm + pref · Phụ thuộc**.
Ba luật chung, không lặp lại ở từng module:

1. **Một khung 44 px.** `--hv-frame: 44px` (desktop và 390). Không band nào cao hơn 44 px trừ khi nó
   là nội dung (terminal, danh sách). Mọi band phụ phải **thu được về 0**.
2. **Không đẩy layout.** Mọi thứ mở ra là overlay/portal; `getBoundingClientRect` của shell, sidebar
   và pane **không đổi** khi overlay mở. Đây là tiêu chí đo được ở mọi module bên dưới.
3. **Nhãn là chữ thường.** Không uppercase, không tracking > 0.03em trên bất kỳ nhãn nào (G67).

### §2.1 App shell, frame, BackLayers, hash router

- **Mục đích.** Nói bạn đang ở pane nào, backend nào còn sống; và là chỗ duy nhất để mở mọi thứ khác.
- **Giải phẫu** (trái → phải, một hàng, 44 px):
  `brand 24` · `view chips 3×~64` (desktop only) · `needs-you chip` · `spacer` · `⌘K` (desktop) ·
  `settings 32→44 target` · `⋮ 32→44 target`. Trên 390: `picker (flex 1)` · `explorer` · `⋮`.
  Thứ tự z của shell: content `--z-base`, sticky frame `--z-sticky`, overlay `--z-modal`.
- **Trạng thái.**
  `default` nền `--hv-rail` + hairline dưới · `hover` một bước sáng (`--aui-subtle`), không đổi cỡ ·
  `focus` ring 2 px `--aui-focus`, **tức thì** · `active` 1 px drop · `disabled` 3 kênh (opacity .55,
  `cursor: not-allowed`, thuộc tính `disabled`) · `loading` = chip `connecting` (không spinner trong frame) ·
  `empty` = không có pane: picker đọc "Choose pane" · `error`/`offline` = chip `offline` màu
  `--aui-danger` + menu có "Host connection…" · `read` = chip "Read only" (không bao giờ ẩn trên phone).
- **Tương tác.** Chuột: click. Bàn phím: `Tab` đi qua picker → needs-you → ⌘K → settings → ⋮,
  `Enter/Space` mở, `Esc` đóng lớp trên cùng. Chạm: picker mở sheet pane (nửa dưới màn hình), `⋮` mở
  sheet menu. Back của trình duyệt: mỗi overlay là **một** history entry (`BackLayers` giữ), Back đóng
  overlay chứ không rời app.
- **Copy.**
  `needsYou`: en "{n} waiting", vi "{n} đang chờ" · `picker`: en "Switch pane", vi "Đổi pane" ·
  `offline`: en "Host unreachable", vi "Không tới được host" · `readOnly`: en "Read only", vi "Chỉ đọc".
  Không dùng dấu `·` (G63): dùng hairline hoặc chip.
- **Compact** (≤ 768 px, `App.tsx:37` `PHONE`). Frame 44, **chỉ** picker + explorer + ⋮. View chips và
  ⌘K biến mất (đã có trong menu và trong palette). Chiều cao frame **không đổi** khi có/không có chip
  needs-you: chip nằm trong picker dưới dạng một chấm trạng thái có `role="status"`.
- **Access.** `role="banner"`; picker `aria-haspopup="dialog"`; chip needs-you là **button** (không phải
  badge trang trí) có `aria-label` đầy đủ; mọi control giữ ring 3:1 trên `--hv-rail`.
- **Nghiệm thu.**
  (a) `.hv-workbench-header` height === 44, sai số 0, ở cả hai bề rộng;
  (b) `overflow-x` computed là `clip` trên `html` và `body`;
  (c) 0 phần tử focus không có ring (harness `focusAudit`);
  (d) số focus stop ở 390 ≤ 8 trước khi mở picker;
  (e) test Firefox mới `test/ui/ux-frame-firefox.mjs`: đo (a), (b), (c), và Back đóng overlay.
- **File chạm.** `src/App.tsx` (≤ 2 dòng cho mỗi lát), `src/components/workbench/workbench.css`,
  `src/components/BackLayers.tsx`, `src/styles/s8.css`. Pref mới: `ux.frame` = `"44" | "48"` (chỉ để
  người dùng phóng to khi ngón tay to) — mặc định `"44"`.
- **Phụ thuộc.** `fix-u1` (Settings modal + `s5.statusBar`). Không tranh file với họ.

### §2.2 Explorer sidebar `WorkspaceTree` + peek

Xem [đặc tả Explorer: Space → Tab → Pane](./2026-12-01-herdview-explorer-redesign.md) cho cây theo ID, menu theo cấp và quy tắc đóng nhóm.

- **Mục đích.** Chọn pane trong 9–11 pane mà không phải mở 9 tab; và cho biết một pane nói gì mà
  không cần mở nó.
- **Giải phẫu.** `rail 248 px` (desktop; hiện 345) · header rail 28 px (filter + expand) · hàng workspace
  26 px · hàng pane 26 px thụt 16 px · **peek là portal popover** `position: fixed`, rộng 300 px,
  `z-index` `--z-tooltip`, `pointer-events: none`, đặt cạnh hàng được trỏ.
  Trên 390 explorer **không phải sidebar** mà là sheet (xem §2.6).
- **Trạng thái.** `default` · `hover` nền `--aux-paper-2` (một tín hiệu duy nhất) · `focus` ring trong
  hàng · `selected` nền `--aux-signal-soft` + chữ `--aux-signal-on` (đã đo 4.22 → **nâng** lên
  `--ux-signal-on`) · `pinned`/`background` = glyph, không phải nhãn uppercase · `waiting` = glyph +
  `title`, có `role="status"` nếu là pane đang chờ người · `loading` hàng xám 26 px ·
  `empty` "No pane in this filter." + một action · `error`/stale: hàng vẫn đọc được, có nhãn "last
  reported" trong `title` · `offline`: toàn rail giữ nguyên, header nói "Host unreachable".
- **Tương tác.** `↑↓` di chuyển, `→` mở rộng, `←` thu, `Enter` mở pane, `Esc` đóng peek, `⌘B` ẩn/hiện
  rail (desktop). Peek: **chỉ chuột**, dwell 400 ms, tắt khi rời hàng/Esc/cuộn/chạm/phím bất kỳ.
  Chạm trên hàng = mở pane (không bao giờ mở peek).
- **Copy.** `filterAll`: en "All", vi "Tất cả" · `empty`: en "No pane in this filter.", vi "Không có pane
  trong bộ lọc này." · `peekNote`: en "Read-only peek. Input, resize and focus never reach the pane.",
  vi "Xem nhanh chỉ đọc. Không có input, resize hay focus tới pane." · `stale`: en "last reported", vi
  "báo lúc".
- **Compact.** Rail biến mất khỏi layout (không phải `display:none` trên một cột 248 px — cột đó phải
  không tồn tại). Sheet explorer: `min(70dvh, 32rem)`, hàng 40 px, có search 44 px ở đầu.
- **Access.** `role="tree"` (đã có), mỗi hàng `role="treeitem"` + `aria-selected`; peek là
  `role="tooltip"` + `aria-describedby` trỏ từ hàng, **không** `role="dialog"`, **không** trap focus.
- **Nghiệm thu.**
  (a) `getBoundingClientRect()` của `.hv-s5-tree` **không đổi** khi peek mở (fix-u1 đã có; test giữ);
  (b) **mới**: chiều cao scroll viewport của tree cũng không đổi (`peekbox.mjs` hiện −249 px) — peek
  phải `position: fixed` để không tham gia layout;
  (c) hàng pane 26 px ± 1 ở 1440, 40 px ± 1 ở 390;
  (d) 0 nhãn uppercase trong rail (`getComputedStyle().textTransform !== "uppercase"`);
  (e) test Firefox `test/ui/ux-overlay-firefox.mjs` (fix-u1 sở hữu) + thêm assert (b).
- **File chạm.** `src/components/WorkspaceTree.tsx`, `src/styles/s5.css`, `src/components/workbench/workbench.css`.
  Pref: `ux.railWidth` (mặc định 248, hiện `s8.explorerWidth`) — **không** thêm key mới nếu dùng lại được.
- **Phụ thuộc.** `fix-u1` D03 là baseline; slice chỉ siết số đo và bỏ nhãn uppercase.

### §2.3 Workbench: TabStrip, SplitDividers, StatusBar

- **Mục đích.** Cho biết tab nào đang mở trong workspace này, và chia hai pane khi cần so sánh.
- **Giải phẫu.** Tab strip **28 px** (hiện 40): tab `~72 px` + glyph trạng thái 5 px + `+` 24 px.
  Divider 1 px `--aui-border-strong`, vùng kéo 8 px (không đổi layout). StatusBar **22 px**, một hàng,
  cuối hàng có nút thu 18 px (fix-u1); thu rồi = chip 20 px góc phải dưới.
- **Trạng thái.** Tab: `default` chữ muted · `selected` chữ ink + gạch dưới 2 px `--aux-signal` ·
  `hover` nền subtle · `focus` ring · `waiting` glyph signal (không phải chấm trang trí: chỉ tab đang
  chờ mới có, kèm `aria-label`) · `zoomed` glyph · `error` (tab chết) glyph danger + `title` lý do.
  StatusBar: `show` / `hide` (`s5.statusBar`), `stale` in "last reported", `offline` in danger.
- **Tương tác.** `⌘1..9` chọn tab (mới), `⌘⇧[`/`]` tab trước/sau, `⌘W` đóng tab (có confirm),
  `⌘D` split, `⌘B` explorer. Trên 390: chạm tab = chọn; nhấn giữ = menu tab (đóng/đổi tên) — bỏ 6 nút
  24 px hiện tại.
- **Copy.** `statusbar`: en "TUI › sample-app › main", không `·`; vi giữ nguyên tên riêng ·
  `waiting`: "{n} waiting" / "{n} đang chờ" · `hideBar`: en "Hide the status line", vi "Ẩn thanh trạng thái".
- **Compact.** Tab strip **28 px** (không 40). StatusBar mặc định **ẩn** trên compact (`s5.statusBar`
  default theo bề rộng, đã có trong fix-u1). Divider thành 1 px không kéo được (không split trên phone).
- **Access.** `role="tablist"` + `role="tab"` + `aria-selected`; nút thu có `aria-pressed`;
  StatusBar `role="status"` + `aria-live="polite"` chỉ cho phần "waiting" (không đọc lại toàn dòng).
- **Nghiệm thu.** (a) `.hv-s5-tabstrip` height === 28 ở cả hai bề rộng; (b) `s5-statusbar` height ≤ 22;
  (c) sau khi thu, **không còn** phần tử nào cao > 24 px ở đáy; (d) tab chờ có `aria-label` chứa
  "waiting"; (e) test `test/ui/s5-workbench-firefox.mjs` (update selector) + `ux-frame-firefox.mjs`.
- **File chạm.** `src/components/workbench-ops/{TabStrip,StatusBar,SplitDividers}.tsx`, `src/styles/s5.css`.
  Pref: `s5.statusBar` (đã có), **mới** `ux.tabStrip` = `"28" | "32"`.
- **Phụ thuộc.** `fix-u1` (StatusBar ≤ 24 + toggle) — slice chỉ hạ 28/22 và bỏ chấm.

### §2.4 Terminal: XtermView/TuiTerminalView, Composer, KeyBar, ReadingTools, FindBar

- **Mục đích.** Đây là sản phẩm. Mọi thứ khác trong app tồn tại để pane này chạy.
- **Giải phẫu** (trên → dưới, trong pane): tab strip 28 · breadcrumb 24 · **xterm flex 1** ·
  KeyBar 44 (chỉ compact, hoặc khi người dùng mở) · Composer 32 (một hàng, lớn dần khi focus) ·
  StatusBar 22 (thu được). FindBar là overlay trong pane (37 px) chứ không phải một hàng layout.
  ReadingTools là popover `--z-dropdown`, rộng 280.
- **Trạng thái.** xterm: `live` (đang poll) · `frozen` (không đổi hash → không `term.write`) ·
  `readOnly` (banner một hàng, không chặn chữ) · `offline` (giữ màn hình cuối, ghi "last drawn
  HH:mm") · `attaching` (`attachReady` chưa tới → composer + keys `disabled` 3 kênh).
  Composer: `default` placeholder = tên pane · `focus` ring inset 2 px · `draft` (chữ + nút gửi bật) ·
  `sending` (nút gửi thành spinner, **không** đổi chiều rộng) · `unsent` (draft còn sau khi đổi view:
  glyph nhỏ + `title`) · `lineMode` (chế độ Shell Text: chip nói rõ "sends text + Enter") ·
  `refused` (danger text, giữ draft).
- **Tương tác.** Gõ trực tiếp vào xterm (không composer) khi `interactive`; `⌘F` find; `⇧PgUp/PgDn`
  cuộn; `⌘↵` gửi draft; `⇧↵` xuống dòng trong draft; KeyBar gửi `Esc/Tab/Ctrl/arrows/Enter`.
  Trên phone: chạm pane = focus xterm (mở bàn phím hệ thống); KeyBar là hàng cuộn ngang 40 px.
- **Copy.** `composerPlaceholder`: en "Draft for {pane}", vi "Soạn cho {pane}" ·
  `keybarEsc`: "Esc" (giữ nguyên mọi ngôn ngữ) · `lineMode`: en "Shell Text sends the text, then Enter",
  vi "Shell Text gửi chữ, rồi Enter" · `readOnly`: en "Read-only session, input stays off",
  vi "Phiên chỉ đọc, không gửi được input".
- **Compact.** Terminal **chiếm tối đa**: frame 44 + tabs 28 = 72 px chrome; phần còn lại là xterm +
  composer 32 + keybar 44 (keybar thu được bằng pref `s3.keybar`). Chat dock **không** nằm dưới pane
  trên phone (§2.5). Mục tiêu: xterm ≥ 60% ở 390×740 khi mọi thứ mở.
- **Access.** xterm có `aria-label` "Terminal {pane}"; composer có `<label>` thật (sr-only) + `name`;
  KeyBar mỗi phím là `<button type="button">` có `aria-label` đầy đủ ("Send Escape"), không chỉ glyph;
  FindBar `role="search"`.
- **Nghiệm thu.** (a) xterm **painted height** ≥ 60% của 740 ở 390 khi composer + keybar mở;
  (b) composer height === 32 ở rest, ≤ 96 khi focus (3 dòng);
  (c) KeyBar mỗi phím ≥ 40×40 ở 390, `overflow-x` không cắt mất phím cuối mà không có affordance;
  (d) 0 nhãn 10.5 px trong composer/keybar;
  (e) test `test/ui/terminal-input-firefox.mjs` + `ux-terminal-firefox.mjs` (mới: đo (a),(b),(c)).
- **File chạm.** `src/components/terminal/{TerminalComposer,KeyBar,ReadingTools}.tsx`,
  `src/components/TerminalFindBar.tsx`, `src/components/terminal/{XtermView,TuiTerminalView}.tsx`
  (**chỉ** phần chiều cao/CSS; `fix-p1` sở hữu logic poll), `src/styles/s2.css`, `src/styles/s3.css`.
- **Phụ thuộc.** `fix-p1` (TuiTerminalView + input-queue). Slice này **không** sửa file của họ; chỉ CSS
  và props hiển thị. Pref: `s2.fontSize`, `s3.keybar` (đã có), **mới** `ux.composer` = `"line" | "panel"`.

### §2.5 Chat dock S7: ChatDock, CommandMenu `/`, NewSession, AgentManifests, TerminalPeek, Attach `@`, SessionRef, QuickReplies, Dictation, CommandOutcome

- **Mục đích.** Trả lời một agent đang chờ, và xem nó vừa nói gì — mà không cần biết RPC nào đứng sau.
- **Vấn đề đo được.** Dock là một cột dọc trong cùng cột với pane: **270 px** ở desktop, **524 px** ở
  390 (đo `terminal:desktop:dock`, `layout:mobile:boxes`). Trên phone nó **đè** composer và xterm
  (`layout:mobile:bands`: dock từ y=218 tới đáy). Bên trong: 4 nhãn uppercase (G67), hàng 22–29 px
  (G39b), riêng hàng quick replies cao **176 px** ở desktop.
- **Giải phẫu mới.** Hai hình thái, không phải một cột:
  1. **Collapsed row 28 px** ở đáy pane (desktop): `a chip trạng thái · chip quick-reply gần nhất ·
     glyph ⌘ · nút mở sheet`. Đây là *toàn bộ* dock khi không mở.
  2. **Sheet** (mở bằng click/glyph, `--z-modal`, `min(78dvh, 34rem)`) trên phone, **dialog** 720 px trên
     desktop: bên trong là các nhóm hiện tại — Outcome, Replies, Attach, Session, Manifests, Dictation —
     mỗi nhóm là một **section** 32 px header + nội dung, không phải hàng `hv-s7-row__label` uppercase.
  CommandMenu `/` là popover neo vào composer (`--z-dropdown`), không phải một band.
- **Trạng thái.** `collapsed` (default, 28 px) · `hover` một bước · `focus` ring · `open` (sheet) ·
  `empty` = không có gì để trả lời → collapsed row đọc "Nothing waiting" + ẩn hẳn sau 1 lần chạm ·
  `loading` = skeleton 3 hàng 32 px · `error` = dòng danger + retry (không toast: người dùng đang nhìn) ·
  `offline` = sheet vẫn mở, mọi action `disabled` 3 kênh, một dòng nói vì sao · `readOnly` = chip.
- **Tương tác.** `⌘J` mở/đóng sheet (mới, hợp nhất với `⌘K`); `Esc` đóng; trong sheet `↑↓` giữa các
  reply, `Enter` chọn, `⌘↵` gửi; `@` mở Attach (giữ), `/` mở CommandMenu (giữ), mic mở Dictation (giữ).
  Trên phone: chạm collapsed row = sheet; sheet có grabber kéo xuống để đóng (không cần nút X, nhưng vẫn có).
- **Copy.** `dockTitle`: en "Reply to {pane}", vi "Trả lời {pane}" · `nothingWaiting`: en "Nothing is
  waiting on this pane.", vi "Pane này không chờ gì." · `outcome`: en "What the pane reports", vi
  "Pane báo gì" (**thay** nhãn "Outcome") · `replies`: en "Replies", vi "Trả lời" (**thay** "Quick replies") ·
  `attach`: en "Attach a file", vi "Đính kèm tệp" (**thay** "@ file").
- **Compact.** Dock **không bao giờ** là cột: collapsed row 28 px, sheet khi mở. Mục tiêu: khi sheet
  đóng, xterm + composer + keybar ≥ 60% màn hình.
- **Access.** collapsed row là `<button aria-expanded aria-controls>`; sheet `role="dialog"` +
  `aria-modal` + trap focus + trả focus về row; nhóm là `<section aria-labelledby>`; chip reply ≥ 40 px
  trên touch.
- **Nghiệm thu.** (a) `.hv-s7-dock` height ≤ 28 khi collapsed, ở cả hai bề rộng;
  (b) ở 390, `layout:mobile:boxes.xterm.paintedH` ≥ 0.45 × 740 khi dock collapsed (**hiện 0**);
  (c) 0 nhãn uppercase trong dock; (d) mọi hàng trong sheet ≥ 32 px (≥ 40 px ở 390);
  (e) `Esc` đóng sheet và focus quay về collapsed row; (f) test `test/ui/s7-chat-firefox.mjs` +
  `ux-chat-sheet-firefox.mjs` (mới, đo (a),(b),(c),(e)).
- **File chạm.** `src/components/chat/*.tsx` (ChatDock, CommandMenu, QuickReplies, Attach, Dictation,
  SessionRef, CommandOutcome, AgentManifests, NewSession, TerminalPeek), `src/styles/s7.css`,
  `src/styles/s7b.css`. Pref: `ux.dock` = `"collapsed" | "open"` (mặc định `collapsed`), `s7.quickReplies` (đã có).
- **Phụ thuộc.** `fix-u1` (D quét qua loa nói "ChatDock chỉ sửa chiều cao compact"). Slice này **đổi
  hình thái**, nên phải land **sau** fix-u1 để không tranh file.
- **Chưa đo.** CommandMenu `/` và NewSession không mở được trong lượt đo của phiên này
  (`chat:commandTrigger` false, `chat:menu.items` 0). Mục này **spec từ source**, không phải từ số đo.

### §2.6 Overlay toàn cục: CommandPalette, DiagnosticsDialog, ErrorBoundary, ConnectionDialog, NewTerminalDialog, SetupGuide, Settings

- **Mục đích.** Một chỗ để làm mọi việc không phải gõ vào terminal; và một cách thoát khỏi nó bằng Esc.
- **Giải phẫu / quy ước chung** (đo: `dialog:newTerminal` 400×594, `dialog:diagnostics` 680×394,
  `guide:present` 1196×358, palette 560×600):
  | Overlay | Kích thước | Vào từ | Đóng bằng |
  |---|---|---|---|
  | CommandPalette | `min(560px, 100%)`, cao ≤ 600 | `⌘K`, `/` trong composer | Esc, chọn, backdrop |
  | Settings | desktop `min(900px, 92vw)` × ≤ 80dvh; phone bottom sheet ≤ 78dvh | ⌘, hoặc nút trong frame | Esc, ×, backdrop |
  | NewTerminalDialog | 400 px (desktop), full-height sheet ở 390 | menu ⋮ / `⌘N` | Esc, Cancel |
  | DiagnosticsDialog | 680 px, ≥ 90 words | menu ⋮ | Esc, Done |
  | ConnectionDialog | 400 px | menu ⋮ khi offline | Esc, Connect (giữ nguyên hành vi) |
  | SetupGuide | **chỉ** sheet lần đầu, không phải section thường trực | tự mở 1 lần (`s8.guideDone`) | Esc, "Got it" |
  | ErrorBoundary | thay toàn shell | crash | Reload / Retry (giữ) |
- **Trạng thái.** `closed` · `opening` (backdrop fade 220 ms, panel scale .96→1, `prefers-reduced-motion`
  → crossfade 150 ms) · `open` · `busy` (`aria-busy`, submit spinner) · `error` (dòng danger trong body,
  focus vào field lỗi) · `closing` (65% của enter, `--ease-in`). Không overlay nào animate width/height.
- **Tương tác.** Esc luôn đóng lớp trên cùng; backdrop click đóng (trừ khi `busy`); focus vào phần tử
  tương tác **đầu tiên**, không phải nút ×; focus trả về **đúng control đã mở**; Back của trình duyệt
  đóng overlay (BackLayers giữ một history entry). Trên phone: kéo grabber xuống để đóng sheet.
- **Copy.** `close`: "Close" / "Đóng" · `cancel`: "Cancel" / "Hủy" · `done`: "Done" / "Xong" ·
  `settingsStored`: en "Stored on this device", vi "Lưu trên thiết bị này" · `noMatch`: en "No setting
  matches “{q}”.", vi "Không có thiết lập nào khớp “{q}”." · `setupGuide`: en "First run", vi "Lần đầu dùng".
- **Compact.** Mọi thứ ≥ 480 px thành sheet neo đáy (`place-items: end stretch`), không phải dialog giữa
  màn hình; body cuộn được; footer action dính đáy trong safe area.
- **Access.** `<dialog>` native + `showModal()` (Confluence `Dialog` đã vậy) → trap focus miễn phí;
  `aria-labelledby` trỏ title; nút × có `aria-label`; 0 control không ring; 44 px ở touch.
- **Nghiệm thu.** (a) `getBoundingClientRect()` của `#hv-terminal` và `.xterm` **không đổi** trước/sau
  khi mở từng overlay (đo được: hiện `dialog:shift` == `dialog:before` → đã đúng, phải giữ);
  (b) Settings ở 1440 **không** bằng viewport (hiện `settings:desktop:layer` = 1440×900 → phải
  `< 0.95 viewport`); (c) ở 390, mọi overlay có `role` dialog và cao ≤ 0.8 × 740;
  (d) Esc đóng và `document.activeElement` là control đã mở;
  (e) test `test/ui/ux-overlay-firefox.mjs` (fix-u1 sở hữu) mở rộng: (a)–(d) cho cả 6 overlay.
- **File chạm.** `src/components/{CommandPalette,DiagnosticsDialog,NewTerminalDialog,ConnectionDialog,SetupGuide,SettingsView,BackLayers}.tsx`,
  `src/styles/s8.css`. Pref: `ux.sheet` = `"auto" | "dialog"` (mặc định `auto` = sheet ở compact).
- **Phụ thuộc.** `fix-u1` C (Settings/SetupGuide = modal) — **baseline**, không làm lại.

### §2.7 Views: AgentsView, MachinesView, MachineDialog, MachineDetail, ConnectionLine

- **Mục đích.** Trả lời "pane nào đang chờ tôi" (Agents) và "host nào còn sống" (Machines) mà không
  phải mở từng pane.
- **Vấn đề đo được.** Agents: **786 từ** ở desktop (G58-adjacent), 450 ở 390; hàng là chuỗi middle dot
  `sample-app · pi · tui · wR:p3` (G63); cao hàng 66–104 px. Machines: 565 từ, 0 lỗi contrast, không
  cuộn ngang (đo `machines:rows`, `agents:desktop:dump`).
- **Giải phẫu.** Agents = danh sách một dòng/pane: `glyph trạng thái · tên pane (đậm) · workspace
  (muted) · backend (muted) · key (mono, phải) · nút Open`. Cao hàng **28 px** desktop / **44 px** phone.
  Bộ lọc là segmented control 28 px ở đầu view (giữ). Chi tiết (manifest, session path, scroll) vào
  hàng mở rộng, không phải hàng chính.
  Machines = bảng 3 cột: `Tên · Trạng thái · Panes`, hairline ngang, không card lồng card; `MachineDetail`
  là dialog 480 px.
- **Trạng thái.** `loading` skeleton 5 hàng · `empty` một dòng + một action ("Open Workbench") ·
  `stale`/`revalidating` chip trên hàng · `error` dòng danger + Check again (giữ) · `offline` hàng vẫn
  đọc được, đánh dấu · `waiting` là glyph + chữ "waiting", **không** chỉ màu (G40-adjacent).
- **Tương tác.** `↑↓/Enter` mở pane; `⌘2` Agents, `⌘3` Machines; click hàng = mở rộng, click "Open" =
  mở pane (giữ kiểm tra `openableKeys`). Trên phone: hàng 44 px, "Open" là nút toàn hàng.
- **Copy.** `agentsTitle`: en "Panes waiting on you", vi "Pane đang chờ bạn" · `empty`: en "No pane is
  waiting. Agents lists a pane the moment its own status says so.", vi "Không có pane nào chờ. Agents
  chỉ liệt kê khi trạng thái của pane nói vậy." · `machinesTitle`: en "Machines", vi "Máy" ·
  `unverified`: en "Unverified", vi "Chưa xác minh".
- **Compact.** Một cột; hàng 44 px; cột backend gộp vào dòng thứ hai của hàng (28 px + 16 px).
- **Access.** Danh sách là `<ul>` + `<li>` với một `<button>` toàn hàng; `aria-label` đọc đủ
  "pi-worker, sample-app, waiting"; bảng Machines có `<th scope="col">`.
- **Nghiệm thu.** (a) số từ của Agents ở 1440 giảm từ 786 xuống ≤ 300; (b) 0 chuỗi chứa `·` trong
  `main` (G63); (c) hàng 28 px ± 1 desktop, 44 px ± 1 ở 390; (d) 0 lỗi contrast (giữ mức hiện tại);
  (e) test `test/ui/roster-firefox.mjs` (update) + `test/ui/s6c-machines-firefox.mjs`.
- **File chạm.** `src/components/{AgentsView,MachinesView}.tsx`, `src/components/agents/s4-bits.tsx`,
  `src/components/machines/{MachineDialog,MachineDetail,ConnectionLine}.tsx`, `src/styles/{s4,s6,s6c}.css`.
  Pref: `s4.alertKinds`, `s6.paneFilter` (đã có).
- **Phụ thuộc.** Không ai đang sửa các file này. Đây là nhóm **an toàn nhất** để làm sớm.

### §2.8 Nền tảng: tokens, typography, spacing, density, theme, i18n, focus ring

- **Mục đích.** Một nơi duy nhất quyết định mọi màu và mọi cỡ chữ, để 45 pref `sX.*` không sinh ra 45
  hệ typography.
- **Token mới** (đặt trong `src/styles.css` `:root`, cạnh `--aui-*`; light block trong `themes.css`):
  ```css
  --hv-frame: 44px;  --hv-tabs: 28px;  --hv-status: 22px;  --hv-keybar: 44px;  --hv-composer: 32px;
  --hv-row: 26px;    --hv-row-touch: 40px;
  --hv-text-micro: 11px;   /* floor: nothing readable under 11 (G75) */
  --hv-text-label: 11.5px; --hv-text-sm: 12.5px; --hv-text-md: 13px; --hv-text-lg: 15px;
  --hv-space-3xs: 2px; --hv-space-2xs: 4px; --hv-space-xs: 8px; --hv-space-sm: 12px;
  --hv-space-md: 16px; --hv-space-lg: 24px; --hv-space-xl: 40px;
  --hv-z-base: 1; --hv-z-raised: 10; --hv-z-dropdown: 100; --hv-z-sticky: 200;
  --hv-z-modal: 400; --hv-z-toast: 500; --hv-z-tooltip: 600;
  ```
  Màu: giữ nguyên bộ `--aui-*` đang có (0 lỗi contrast). **Thêm đúng hai** biến còn thiếu:
  `--aui-signal-on` (chữ trên nền `--aui-*-soft`, hiện chỉ 4.22:1 ở một số chỗ) và `--aui-scrim`.
  Chuyển dần sang oklch **chỉ khi** phải sửa giá trị đó; không viết lại bảng màu (rủi ro hồi quy contrast).
- **Density.** `compact` = `(width < 768px)` (`App.tsx:37`). Ba mức, không phải hai: `comfy` (desktop,
  `--hv-row: 26px`), `compact` (390, `--hv-row-touch: 40px`), và `dense` cho danh sách dài
  (`s8.density` đã có). Font pane 13 px desktop / 12 px phone (`s2.fontSize` ghi đè được).
- **Theme.** Dark là mặc định (`color-scheme: dark` trong `styles.css`). Light là **re-derive**, không
  invert (`themes.css:9-61`). Terminal **giữ tối ở cả hai theme** (đã có: `themes.css:60`,
  `html[data-theme="light"] .xterm { background: #14120f }`) vì ANSI 16 màu không đổi được.
- **i18n.** `src/lib/i18n.ts` (378 dòng, 264 cặp key) là **nguồn duy nhất** cho S8 + shell. Luật: mọi
  nhãn **mới** phải thêm cả `en` và `vi` (type `Record<MessageKey, string>` chặn nửa dịch). Nhãn của
  S2–S7 hiện là tiếng Anh trong component — slice nào chạm component đó thì chuyển nhãn sang i18n,
  không làm một lượt riêng.
- **Focus ring.** Một recipe duy nhất: `outline: 2px solid var(--aui-focus); outline-offset: 2px`
  (inset −2 trên control trong hàng), **không** animate (G15), 3:1 trên cả hai nền.
- **Nghiệm thu.** (a) mọi text leaf ≥ 11 px; (b) 0 lỗi contrast ở dark + light + vi (giữ 0 hiện tại);
  (c) 0 focus stop không ring; (d) `--hv-*` token có mặt và **không** literal nào mới ngoài token block
  (sloplint 48); (e) test `test/ui/s8-shell-firefox.mjs` + assert mới cho (a),(c).
- **File chạm.** `src/styles.css`, `src/styles/themes.css`, `src/components/workbench/workbench.css`,
  `src/lib/i18n.ts`, `src/lib/client/prefs.ts` (chỉ đọc; **không** thêm union).
- **Phụ thuộc.** Không. Đây là slice **đầu tiên** phải làm, mọi slice khác đọc token của nó.

### §2.9 Catalog (hạ nguồn — một đoạn)

Catalog là **read-only inventory** (AGENTS.md): 268 mục Confluence, chỉ demo/fixture là live. Nó không
nằm trong đường đi của người vận hành (operator build **không có** Catalog: `OPERATOR` loại nó khỏi
`viewItems`). Redesign **không** chạm: (a) `CatalogView.tsx`, `catalog.css`, `vendor/**` — bất biến;
(b) mọi thứ trong Catalog vẫn đọc token `--aui-*`, nên nó tự re-theme khi §2.8 đổi token (đó là hợp
đồng của vendor). Nếu Catalog trông lệch sau redesign, sửa **token**, không sửa vendor. Không có tiêu
chí nghiệm thu riêng; nó được phủ bởi `test/ui/catalog-firefox.mjs` (không đổi).

---

## §3 Câu trả lời xuyên module

### §3.1 Cấu trúc thông tin mới

Ba tầng, không hơn:

```
TẦNG 1 — PANE (mặc định). Chiếm phần lớn màn hình. Không có gì khác trên màn hình trừ frame 44 px.
  └ tab strip 28 · breadcrumb 24 · terminal · [composer 32] · [keybar 44] · [status 22, thu được]
TẦNG 2 — SHEET / POPOVER. Một việc, mở từ tầng 1, đóng bằng Esc. Không bao giờ đẩy tầng 1.
  └ pane picker · settings · chat sheet · explorer sheet · palette · new terminal · diagnostics
TẦNG 3 — VIEW. Đổi ngữ cảnh (Agents, Machines). Là một *nơi*, không phải overlay: có ⌘2/⌘3 riêng.
```

Điều đã bỏ: "Settings là một trang" (vào tầng 2), "Explorer hover chiếm sidebar" (tầng 2, portal),
"bottom bar to" (tầng 1, 22 px và thu được), "chat dock là một cột" (tầng 2, sheet).
Điều **không** thêm: không có sidebar thứ hai, không có rail trái, không tab lồng tab.

### §3.2 Bảng phím tắt hợp nhất (một nguồn, không ba)

Hiện tại ba nơi cùng định nghĩa phím: `App.tsx` (⌘K/⌘B/⌘1–3), `TuiTerminalView`/`XtermView`
(⌘F), `key-bindings.ts` (hành động của pane). Bảng dưới là **hợp đồng duy nhất**; slice §4 dựng nó
trong `key-bindings.ts` và mọi component đọc từ đó.

| Hành động | Desktop | Phone | Ngữ cảnh | Ghi chú |
|---|---|---|---|---|
| Command palette | `⌘K` | nút ⌘ trong menu | mọi nơi trừ xterm | **không** lấy `Ctrl+K` của PTY |
| Đổi pane | `⌘K` rồi `p` | picker ở frame | mọi nơi | palette mode `panes` (đã có) |
| Explorer | `⌘B` | sheet explorer | desktop | compact: luôn là sheet |
| Settings | `⌘,` | nút trong frame | mọi nơi | trước đây chỉ có nút |
| Chat sheet | `⌘J` | collapsed row | mọi nơi | **mới** |
| Find in pane | `⌘F` | trong menu pane | focus trong pane | giữ nguyên |
| Gửi draft | `⌘↵` | nút gửi | composer focused | giữ |
| Xuống dòng trong draft | `⇧↵` | ↵ (mềm) | composer focused | giữ |
| Gửi Esc/Tab/Ctrl | KeyBar | KeyBar | pane | giữ |
| Tab kế/trước | `⌘⇧]` / `⌘⇧[` | chạm tab | pane | **mới**; `⌘1..9` chọn tab n |
| Split | `⌘D` | (không có) | desktop | giữ |
| Đóng overlay | `Esc` | nút × / grabber | mọi nơi | thống nhất |
| Đóng pane | `⌘W` | menu tab | pane | giữ, có confirm |
| Refresh backend | `⌘⇧R` | menu ⋮ | mọi nơi | giữ |

**Luật.** (1) Không chord nào của app được cướp khi focus đang ở `.xterm` (đã có guard `App.tsx:117`).
(2) Mọi chord app sống trong `key-bindings.ts` với một `label` cho Settings → bảng phím tắt **tự sinh**,
không viết tay lần hai. (3) Phím tắt phải hiện trong `title`/`aria-keyshortcuts` của control tương ứng.

### §3.3 Hệ thống overlay (z-index, portal, đóng)

- **Thang z** (một nơi, token §2.8): `base 1 · raised 10 · dropdown 100 · sticky 200 · modal 400 ·
  toast 500 · tooltip 600`. Đo hiện tại: chỉ có `z=10` và `z=30` (divider) — tức là **không có thang**,
  mỗi component tự đặt số. Đó là lý do Settings (z 60) đè được mọi thứ mà không ai kiểm soát.
- **Portal.** Ba loại, ba luật: (a) **modal** = `<dialog>` native + `showModal()` (Confluence `Dialog`,
  đã đúng) → top layer, inert, trap focus miễn phí; (b) **popover neo** (peek, CommandMenu, ReadingTools)
  = `createPortal` vào `document.body` + `position: fixed` + toạ độ từ `getBoundingClientRect`, **flip**
  khi sát mép (16 px), `pointer-events: none` cho peek; (c) **sheet** = `<dialog>` với
  `place-items: end stretch`.
- **Đóng.** Esc luôn đóng lớp trên cùng (một listener ở `BackLayers`, không mỗi component tự nghe);
  backdrop click đóng trừ khi `busy`; grabber kéo xuống đóng sheet; focus **luôn** trả về control đã mở;
  Back của trình duyệt đóng overlay (một history entry mỗi overlay, `BackLayers` đã giữ).
- **Không bao giờ.** Hai overlay cùng `--z-modal` mở cùng lúc (Settings mở từ palette phải đóng palette
  trước); một tooltip dưới một dialog; một overlay animate `width`/`height` (G10a).

### §3.4 Mật độ (row height, font size, khoảng cách)

| Bề mặt | Desktop 1440 | Phone 390 | Nguồn |
|---|---|---|---|
| Frame | 44 | 44 | `--hv-frame` |
| Tab strip | 28 | 28 | `--hv-tabs` |
| Breadcrumb pane | 24 | 24 | literal trong pane |
| Hàng explorer | 26 | 40 | `--hv-row` / `--hv-row-touch` |
| Hàng Agents | 28 | 44 | §2.7 |
| Hàng palette / sheet | 32 | 40 | §2.6 |
| Chip / reply | 22 | 40 | §2.5 |
| KeyBar | 44 (ẩn được) | 44 | `--hv-keybar` |
| Composer | 32 (rest) → 96 (3 dòng) | 32 → 96 | `--hv-composer` |
| Status line | 22 (thu → 0) | 22 / 0 | `--hv-status` |
| Font pane | 13 px | 12 px | `s2.fontSize` |
| Font nhãn | 11.5 px | 11.5 px | `--hv-text-label` |
| Font sàn | **11 px** | **11 px** | G75 |

Khoảng cách chỉ dùng thang 2/4/8/12/16/24/40 (`--hv-space-*`). Không có 3/5/6/7 px (G24b) — sloplint
đã bắt đúng loại lỗi này trong mockup của chính spec này (24b ×3) và tôi đã sửa.

### §3.5 Tokens dark/light

Giữ bộ `--aui-*` (đã 0 lỗi contrast ở cả hai theme và `vi`, đo `contrast:*` + `variant:*`). Thêm:

| Token | Dark | Light | Vì sao |
|---|---|---|---|
| `--aui-signal-on` | `oklch(89% 0.13 82)` | `oklch(37% 0.125 70)` | chữ trên nền `*-soft`; đo được 4.22:1 ở mockup, cần ≥ 4.5 |
| `--aui-scrim` | `oklch(10% 0.01 250 / 0.6)` | `oklch(45% 0.02 250 / 0.35)` | backdrop của modal (hiện `--aui-overlay` là 0.65 cố định) |
| `--hv-*` kích thước | như §2.8 | như §2.8 | không phụ thuộc theme |

Luật dark/light (theo `dark-mode.md`): không invert; terminal **luôn tối** (ANSI 16 màu); không shadow
trên dark (dùng lightness step); mọi cặp contrast kiểm lại **số học** ở cả hai theme (harness làm được).

### §3.6 Toast / feedback

- **Không toast cho việc người dùng đang thấy** (G16): gửi draft thành công, đổi theme, thu status bar →
  im lặng. Phản hồi là chính kết quả.
- **Toast chỉ cho**: lỗi không nhìn thấy được (mất kết nối khi đang ở view khác), và hiệu ứng vô hình
  (một RPC bị từ chối). Một góc, `--z-toast`, 4–6 s, pause on hover/focus, lỗi **không** tự biến mất và
  có đúng **một** retry.
- Hiện tại `session.notify` + badge `Needs you` đang làm đúng phần lớn; redesign **giữ** và chỉ thêm
  luật "không toast khi kết quả đã hiện".

### §3.7 Trạng thái kết nối (roster trust, hc/TUI online/offline)

Đây là phần **đã đúng** và redesign chỉ được làm rõ hơn, không được nới:

| Trạng thái | Hiển thị | Được phép suy ra |
|---|---|---|
| `online` + scope `act` | chip "Interactive" | gửi phím được |
| `online` + scope `read` | chip "Read only" (luôn hiện trên phone) | chỉ đọc, composer disabled 3 kênh |
| `connecting`/`reconnecting` | chip info, không spinner trong frame | chưa biết |
| `offline` | chip danger "Host unreachable" + menu có Host connection | pane giữ màn hình cuối + "last drawn HH:mm" |
| backend `hc` online | chip `hc` | inventory `current` mới mở pane |
| backend TUI online | chip `tui` | pane mở được, không stream |
| inventory `stale`/`revalidating` | nhãn "last reported" trong `title`, hàng vẫn đọc | **không** mở, **không** đếm waiting |
| `unavailable` | không đóng góp hàng | không suy ra gì |

Luật bất biến (từ `roster-sdd`): không suy ra máy từ tên hiển thị; `waiting` chỉ từ snapshot xác nhận;
`openableKeys` kiểm lại tại thời điểm click.

### §3.8 Loading / empty / error cho từng view

| View | Loading | Empty | Error |
|---|---|---|---|
| Workbench | xterm để trống + 1 dòng "Connecting to {host}" (không skeleton giả) | "Choose a pane" + nút mở explorer/picker | banner trong pane: "The host refused the write. Read-only." + 1 action |
| Explorer | skeleton 5 hàng 26 px | "No pane in this filter." + Clear filter | giữ hàng cuối + "last reported", header nói offline |
| Agents | skeleton 5 hàng 28 px | "No pane is waiting." + Open Workbench | dòng danger + "Check again" |
| Machines | skeleton 3 hàng 56 px | "No machine reported." + How to pair | dòng danger + Check again (giữ) |
| Chat sheet | skeleton 3 hàng 32 px | "Nothing is waiting on this pane." | dòng danger + retry, không toast |
| Settings | (đồng bộ, không cần) | "No setting matches “{q}”." | — |
| Palette | (kết quả tức thì) | "No pane or command matches." | — |
| Catalog | skeleton lưới | "No item in this catalog." | giữ nguyên (hạ nguồn) |

---

## §4 Kế hoạch lát UX1..UX9

Chín lát, xếp **theo giá trị cho điện thoại** chứ không theo độ dễ. Quy ước: mỗi lát sở hữu **tập file
không giao nhau** với lát khác; `App.tsx` mỗi lát **≤ 2 dòng**; mỗi lát có **một** test Firefox mới
hoặc sửa; không lát nào chờ lát khác ngoài thứ tự dưới đây.

Hai ràng buộc về thứ tự, không phải sở thích:
`UX1` phải land **trước** mọi lát khác (nó viết ra token mà các lát đọc), và `UX3` phải land **sau**
`fix-u1`/`fix-p1` vì nó chạm cùng file với họ.

### UX1 — Token nền tảng (không đổi một pixel nào)

| | |
|---|---|
| **Mục tiêu** | §2.8: `--hv-*` (frame/tabs/status/row/space/z/type), `--aui-signal-on`, `--aui-scrim`, sàn chữ 11 px |
| **File sở hữu** | `src/styles.css`, `src/styles/themes.css`, `src/components/workbench/workbench.css`, `src/lib/i18n.ts` |
| **App.tsx** | 0 dòng |
| **Test** | `test/ui/s8-shell-firefox.mjs`: assert token có mặt, 0 text < 11 px, 0 lỗi contrast ở 2 theme |
| **Pref** | không |
| **Rủi ro** | thấp (thêm biến, không đổi giá trị cũ). Rủi ro thật: ai đó thêm literal màu mới → sloplint 48 |
| **Giá trị** | 0 cho người dùng hôm nay, nhưng là điều kiện của 8 lát sau |

### UX2 — Frame 44 px + bỏ nhãn uppercase + `overflow-x: clip` (điện thoại thấy ngay)

| | |
|---|---|
| **Mục tiêu** | §2.1 + G67 + G34: frame 50 → 44; 5 nhãn uppercase → chữ thường; `clip` |
| **File sở hữu** | `src/components/workbench/workbench.css`, `src/styles/{s2,s5,s6,s7}.css`, `src/components/CommandPalette.tsx` |
| **App.tsx** | ≤ 2 dòng (bỏ class không dùng) |
| **Test** | `test/ui/ux-frame-firefox.mjs` (mới): frame === 44 cả hai bề rộng; `overflow-x: clip`; 0 `text-transform: uppercase` |
| **Pref** | `ux.frame` (`"44"` mặc định) |
| **Rủi ro** | thấp. Nhãn uppercase đang là tín hiệu duy nhất cho "pinned/background" → phải thay bằng glyph |
| **Giá trị** | **cao**: 6 px×2 + 90 px chrome trên phone; bỏ 5 nhãn là bỏ cảm giác "máy sinh ra" |

### UX3 — Terminal chiếm lại màn hình điện thoại (lát quan trọng nhất)

| | |
|---|---|
| **Mục tiêu** | §2.5 + §2.4: chat dock 524 px → collapsed row 28 px; composer 226 → 32; xterm painted **0 → ≥ 45%** |
| **File sở hữu** | `src/components/chat/*.tsx`, `src/styles/s7.css`, `src/styles/s7b.css`, `src/components/terminal/TerminalComposer.tsx`, `src/components/terminal/KeyBar.tsx` |
| **App.tsx** | ≤ 2 dòng |
| **Test** | `test/ui/ux-chat-sheet-firefox.mjs` (mới): dock ≤ 28; `xterm.paintedH ≥ 0.45 × 740`; Esc đóng sheet, focus về row |
| **Pref** | `ux.dock` (`"collapsed"`), `ux.composer` (`"line"`) |
| **Rủi ro** | **trung bình-cao**: đổi hình thái dock là thay đổi hành vi, không chỉ CSS. Làm **sau** `fix-u1` (họ sửa `ChatDock.tsx` chiều cao compact) và **không** chạm `TuiTerminalView.tsx` (fix-p1) |
| **Giá trị** | **cao nhất**: đây là lỗi số 1 — terminal bị vẽ 0 px |

### UX4 — Explorer: peek portal + hàng 26/40 px

| | |
|---|---|
| **Mục tiêu** | §2.2: peek `position: fixed` không chiếm viewport (−249 px → 0); hàng 28 → 26 desktop / 40 phone; bỏ badge uppercase |
| **File sở hữu** | `src/components/WorkspaceTree.tsx`, `src/styles/s5.css` |
| **App.tsx** | 0 |
| **Test** | `test/ui/ux-overlay-firefox.mjs` (fix-u1 sở hữu) + assert **mới**: chiều cao scroll viewport của tree không đổi |
| **Pref** | `ux.railWidth` (dùng lại `s8.explorerWidth` nếu được) |
| **Rủi ro** | thấp (fix-u1 đã làm portal; lát này chỉ siết số đo). Nếu fix-u1 chưa land, lát này **chờ** |
| **Giá trị** | trung bình-cao: hidden rows không còn rơi khỏi màn hình khi peek |

### UX5 — Tab strip 28 + StatusBar 22 + bỏ middle dot (G63)

| | |
|---|---|
| **Mục tiêu** | §2.3: tab 40 → 28; status 27 → 22 (thu được đã có); status bar hết `·` |
| **File sở hữu** | `src/components/workbench-ops/{TabStrip,StatusBar,SplitDividers}.tsx`, `src/styles/s5.css` |
| **App.tsx** | ≤ 2 dòng (footer) |
| **Test** | `test/ui/ux-frame-firefox.mjs`: tabstrip === 28; status ≤ 22; 0 chuỗi `·` trong status |
| **Pref** | `ux.tabStrip` |
| **Rủi ro** | thấp |
| **Giá trị** | trung bình: 12 px + một grammar đọc được thay vì debug log |

### UX6 — Overlay: một thang z, một luật đóng

| | |
|---|---|
| **Mục tiêu** | §3.3 + §2.6: mọi overlay dùng `--hv-z-*`; Esc một listener ở `BackLayers`; focus trả về nguồn; Settings ≤ 0.95 viewport |
| **File sở hữu** | `src/components/{BackLayers,CommandPalette,DiagnosticsDialog,NewTerminalDialog,ConnectionDialog,SetupGuide,SettingsView}.tsx`, `src/styles/s8.css` |
| **App.tsx** | ≤ 2 dòng |
| **Test** | `test/ui/ux-overlay-firefox.mjs`: mở/đóng 6 overlay, đo `#hv-terminal` không đổi, Esc trả focus |
| **Pref** | `ux.sheet` |
| **Rủi ro** | trung bình (BackLayers là điểm chung với fix-u1) — land **sau** fix-u1 |
| **Giá trị** | trung bình: hết cảnh "Settings đè cả app", và Esc luôn là đường thoát |

### UX7 — Views: Agents một dòng/pane, Machines bảng

| | |
|---|---|
| **Mục tiêu** | §2.7: 786 → ≤ 300 từ; 0 chuỗi `·`; hàng 28/44; 0 lỗi contrast mới |
| **File sở hữu** | `src/components/{AgentsView,MachinesView}.tsx`, `src/components/agents/s4-bits.tsx`, `src/components/machines/*.tsx`, `src/styles/{s4,s6,s6c}.css` |
| **App.tsx** | 0 |
| **Test** | `test/ui/roster-firefox.mjs` (update) + `s6c-machines-firefox.mjs` |
| **Pref** | không mới |
| **Rủi ro** | **thấp nhất** — không ai đang sửa các file này. Có thể làm sớm nếu UX1 xong |
| **Giá trị** | trung bình: view ít dùng nhưng là "nơi trả lời pane nào đang chờ" |

### UX8 — Bảng phím tắt hợp nhất (`key-bindings.ts` là nguồn)

| | |
|---|---|
| **Mục tiêu** | §3.2: mọi chord trong `key-bindings.ts`; Settings tự sinh bảng; thêm `⌘,` `⌘J` `⌘⇧[`/`]` |
| **File sở hữu** | `src/lib/client/key-bindings.ts`, `src/components/SettingsView.tsx` (mục Key bindings) |
| **App.tsx** | ≤ 2 dòng (đăng ký chord mới) |
| **Test** | `test/key-bindings.test.ts` (mở rộng) + `test/ui/ux-keys-firefox.mjs` (mới) |
| **Pref** | `s3.bindings` (đã có) |
| **Rủi ro** | trung bình: `⌘J`/`⌘,` có thể đụng phím của trình duyệt; phải kiểm `event.defaultPrevented` |
| **Giá trị** | trung bình-cao: người vận hành dùng bàn phím 9–11 pane |

### UX9 — Sàn chữ, density ba mức, i18n cho nhãn mới

| | |
|---|---|
| **Mục tiêu** | §2.8: 0 text < 11 px; `comfy/compact/dense`; mọi nhãn mới có `en`+`vi` |
| **File sở hữu** | `src/lib/i18n.ts`, `src/styles.css` (chỉ density), các component đã chạm ở UX2–UX7 |
| **App.tsx** | 0 |
| **Test** | `test/i18n.test.ts` (đã có) + `test/ui/s8-shell-firefox.mjs` (assert 11 px) |
| **Pref** | `s8.density`, `s8.lang` (đã có) |
| **Rủi ro** | thấp |
| **Giá trị** | thấp nhưng là "finish": thứ cuối cùng làm nó không còn đọc như máy sinh |

### §4.1 Thứ tự thi công và cổng chất lượng

```
UX1 ─┬─ UX2 ─┬─ UX3 (sau fix-u1 + fix-p1)
     │        ├─ UX4 (sau fix-u1)
     │        └─ UX5 ─ UX6 (sau fix-u1)
     ├─ UX7 (làm được ngay sau UX1)
     └─ UX8 ─ UX9
```

**Cổng cho mỗi lát** (không lát nào merge nếu thiếu): `npm run typecheck` 0; `npm test` ≥ 318, 0 fail;
build web + operator; test Firefox của lát đó ở **390×740 và 1440×900**; **0 lỗi contrast mới** (giữ
mức 0 hiện tại); sloplint trên mockup nếu lát đó sửa mockup. Ghi số đo **trước/sau** vào report, dùng
đúng khoá trong `measurements.json` để so được.

**Nếu chỉ làm được một lát:** UX3. Nó biến "terminal bị vẽ 0 px" thành "terminal dùng được", và đó là
toàn bộ lý do có herdview trên điện thoại.

---

## §5 Những gì spec này không quyết

| Việc | Vì sao không | Ai quyết |
|---|---|---|
| Sửa `server/**`, `adapter/**`, `workbench-reads.ts`, `input-queue.ts` | `fix-p1` đang sở hữu; mọi con số latency ở đây phụ thuộc họ | `fix-p1` |
| Sửa `WorkspaceTree`, `SettingsView`, `BackLayers`, `StatusBar` | `fix-u1` đang sở hữu; spec lấy kết quả của họ làm baseline | `fix-u1` |
| Tên mặt chữ thật (Inter? JetBrains Mono?) | Đo được là chúng **không load** (`document.fonts.size === 0`); chọn face là quyết định sản phẩm, không phải UX | owner |
| Có ship Catalog cho operator hay không | Hiện operator build loại Catalog; giữ nguyên | owner |
| Chiều cao KeyBar 44 hay 40 | 44 là touch target; 40 tiết kiệm 4 px — cần một lần thử trên máy thật | owner, sau UX3 |

### Giả định đã dùng

1. Fixture 11 pane / 3 workspace là đại diện cho 9–11 pane của người vận hành.
2. `fix-u1` và `fix-p1` land như brief của họ nói; nếu không, UX3–UX6 phải chờ và số đo "after" đổi.
3. Harness `test/ui/firefox.mjs` là nguồn số đo hợp lệ (nó là harness repo đã dùng cho mọi test UI).
4. Không có ảnh nào được nhìn trong phiên này; mọi kết luận về ngoại quan đều dựa trên số đo DOM.
