# herdview v2: learn layout from Orca, chat and settings from Paseo

**Owner's request, 2026-12-14:** *"về UI/UX bố cục các tính năng hãy học hỏi thêm
https://github.com/stablyai/orca, mục chat hay các cấu hình cũng có thể học hỏi
https://github.com/getpaseo/paseo. clone chúng về để trường kỳ học hỏi"* — then *"viết specs đầy đủ cho các
phần này, rồi đào sâu thêm 2 repo, để học nâng cấp cái cũ, bổ sung các tính năng mới cần thiết"*.

Both repositories are cloned, read-only, under `/home/bom/source/source-refs/` (`orca/` at `a81335d0a48`,
MIT; `paseo/` at `9975a771f`, Apache-2.0). The rule there is the same as for `crossdesk`: read, cite, rewrite
from the description; never copy code into herdgate (`herdgate/README.md`: *reference projects are not runtime
dependencies*).

## How to read this spec

| File | What it holds |
|---|---|
| [01-learn-orca.md](01-learn-orca.md) | What Orca's shell, rail pages, right sidebar, status bar, attention model and Settings do, each rule cited at `orca/<path>:<line>` @ `a81335d0a48` |
| [02-learn-paseo.md](02-learn-paseo.md) | Paseo's design law, form law, chat stream (collapse, outline, find, drafts, bottom anchor) and two-level Settings, cited at `paseo/<path>:<line>` @ `9975a771f` |
| [03-gap-analysis.md](03-gap-analysis.md) | herdview v2 today, measured at `537b26f8` with `herdview_v2/src/<path>:<line>`, beside each learning: keep, upgrade, add, or not taken — and why |
| [04-spec.md](04-spec.md) | The cross-cutting contracts the tickets share: prefs keys, protocol additions, i18n and testid registries, layout budgets, test plan |
| [05-worker-agreement.md](05-worker-agreement.md) | How a dispatched worker (Pi, `chiase/deepseek-v4.1-flash`, thinking max, one worktree per ticket off `herdview-v2-learn`) works, verifies, commits and answers; what the parent checks before a verdict |
| `tickets/` | One file per ticket, numbered from `01` |

**Correction, 2026-12-14 (before the first dispatch):** the workbench has **three** input surfaces — the
terminal inline composer (`WorkbenchComposer.tsx`, Shell / Text / Key = delivery kind, one line by design),
the chat sheet (`ChatSections.tsx`, kit `TextArea`, Shell / Agent / Key) and the chat view's own `<input>`
(`WorkbenchChatView.tsx:372-407`, no mode, draft lost on every toggle). Tickets 01–02 and rows A1, A2, A4 of
03 were re-measured and rewritten around them; 06 was corrected too (`before` is an entry id, and
`transcript.entry` needs a file fallback because the body cache holds only the pane's last read).

Decisions here are **L**-numbered. They add to the K-series of `2026-12-12-herdview-v2-kit-first`, which
stays in force (kit components only, testids once, EN + VI in one commit, the 46 suites as a floor, the
kit-usage gate).

## Decisions

| # | Decision |
|---|---|
| **L1** | **Learn the written laws, not the look.** Both repos encode their UX in a document every change must follow (`orca/docs/STYLEGUIDE.md`, `paseo/docs/design.md`) and a review rubric (`orca/docs/styleguide/ux-review-rubric.md`). herdview gets its own rubric in the same shape ([ticket 11](tickets/11-ux-rubric.md)); the rules are re-worded for a terminal-centred dev tool and each names the herdview file that must satisfy it. |
| **L2** | **The terminal stays the centre (K10).** A chat or settings feature is taken only when it serves a pane or the fleet: the composer, reading a long transcript, attention to agents, settings per machine. **Not taken**, with the reason in [03](03-gap-analysis.md#not-taken-with-the-reason): bots, connectors, provider/model chips, a message queue for plain panes, edit-and-resend, pane cards that follow the terminal's colour polarity (the terminal frame is frozen, Q6). |
| **L3** | **Measured first.** Every ticket opens with *today* measured on a named commit (`file:line`), then *target*. Nothing in this spec was inferred from a screenshot. |
| **L4** | **Chat display becomes a setting with three levels — Full / Collapse tool calls / Collapse turns — and the default is today's look** (tool calls folded one row each), so no suite changes until the owner flips it. The live turn stays unfolded while it runs and folds when it ends (`paseo/packages/app/src/agent-stream/turn-collapse/model.ts:18-50`). |
| **L5** | **Attention has reasons and is cleared by viewing.** Today a pane is "waiting" or it is not (`herdview_v2/src/components/agents/useBoardRows.ts:123`). Adopted: `waiting` (a question), `finished` (the agent's state left `working` while the pane was not on screen), `bell`; a reason is cleared when the pane is on screen; a machine or space can be muted. "Finished" is real Herdr state, never a guess. Nothing from a dispatched worker reaches the person: its result goes to its coordinator (Orca's `coordinatorOnlyNews`, `orca/src/renderer/src/attention/agent-attention-policy.ts:15-16`). |
| **L6** | **Settings stay one long page on desktop and phone** (ticket 17, the owner's choice A). What grows: the search finds a **row**, not a section, by label and keywords; a deep link can name a row and highlight it (`#settings/<section>?setting=<id>`), so an error can send the reader to the one switch that fixes it. |
| **L7** | **One page per machine** under Settings › Machines (`#settings/machines/<id>`), the list + detail pattern Paseo uses for hosts (`paseo/packages/app/src/screens/settings-screen.tsx:182-240`). It carries what is per machine today (name, pairing, keys, bridge) and what is new per machine (alert mute, terminal profile override). |
| **L8** | **Law 8 binds every new reply.** `transcript.read { before }` answers ≤ 200 KiB of JSON, like every `git.*` and `fs.*` reply since `4af28bb4`; an older page that would not fit is cut at an entry boundary and says `truncated`. |
| **L9** | **In-flight feedback is chosen by duration, and the back-out path stays quiet** (`orca/docs/STYLEGUIDE.md:82`, `:85`): 0–100 ms nothing; 100 ms–1 s disabled; 1–3 s disabled + spinner or label swap; 3 s+ stage labels; disable at once, show loading after ~200 ms. Cancel, Close and Dismiss are ghost, with no shortcut chip. Changing state never moves layout: the box is reserved first (`paseo/docs/design.md:234`). |
| **L10** | **Copy does not overclaim** (`orca/docs/STYLEGUIDE.md:81`): result verbs ("saved", "paired", "removed") only after a real result; sentence case, no trailing period on labels and single-clause hints, imperative buttons, in-flight labels as "Saving…" (`paseo/docs/design.md:194-200`). EN and VI in the same commit (K7). |

## Tickets

Waves are risk order: chat first (the owner reads it daily, each ticket is small and local), then attention
and the page frame (they touch the shell), then Settings and the audits.

| # | Ticket | Wave | Blocked by |
|---|---|---|---|
| 01 | [Composer: one mode table, a growing input, Enter / Shift+Enter and a "Send shortcut" setting](tickets/01-composer-modes-input.md) | 1 | – |
| 02 | [Draft kept per pane across navigation and reload](tickets/02-chat-draft.md) | 1 | 01 |
| 03 | ["Jump to latest" pill with the count of new lines; the composer's surroundings as a fixture](tickets/03-chat-jump-latest-fixture.md) | 1 | 01 |
| 04 | [Chat display: Full / Collapse tool calls / Collapse turns, with a summary line per turn](tickets/04-chat-display-levels.md) | 2 | 01 |
| 05 | [Outline rail and find in chat](tickets/05-chat-outline-find.md) | 2 | 04 |
| 06 | [Load earlier turns: `transcript.read { before }`](tickets/06-transcript-earlier.md) | 2 | – |
| 07 | [Attention: waiting / finished / bell, cleared by viewing, mute per machine or space](tickets/07-attention-reasons.md) | 3 | – |
| 08 | [One page frame for Needs you, Machines and Activity; right-bar counts and per-view visibility](tickets/08-page-frame-right-bar.md) | 3 | 07 |
| 09 | [Settings search finds a row; a deep link highlights it](tickets/09-settings-search-row.md) | 3 | – |
| 10 | [One page per machine; hint states on settings rows](tickets/10-settings-machine-page.md) | 3 | 09 |
| 11 | [UX rubric for herdview, applied to Chat, Settings and Needs you](tickets/11-ux-rubric.md) | 3 | 01, 09 |
| 12 | [Forms: lifecycle audit of the dialogs](tickets/12-forms-lifecycle-audit.md) | 3 | – |

All tickets start as `needs-triage`: the owner picks the wave order. Code goes to one integration branch,
`herdview-v2-learn`, merged into `main` only on the owner's word.

## Open decisions for the owner

| # | Question | Recommendation |
|---|---|---|
| **O4** | While the agent runs, should Enter in the composer send now (typed into the pane — today), or queue the message? Paseo offers interrupt / steer / queue (`paseo/packages/app/src/i18n/resources/en.ts:3133-3153`). | **Send now.** A plain pane has no queue; the composer shows the pane's `working` state and a one-line hint. A queue exists only for Herdgate Agents workers (`2026-12-08-agents-queue`), and that stays where it is |
| **O5** | Phone menus: a dropdown (today, `PhoneNavChrome.tsx`) or a bottom sheet / page, as Paseo does for touch (`paseo/docs/menus.md`)? | **Keep the dropdown** until one menu holds more than six items; then a sheet |
| **O6** | Chat text size, code size and contrast as Settings (Orca: `orca/src/renderer/src/components/native-chat/appearance/`)? | **Not now.** The terminal font size setting exists; add chat sizes when the owner asks for them |
| **O7** | A "Sidebar" settings section to show, hide and reorder sidebar items (Paseo: `paseo/packages/app/src/screens/settings/sidebar/sidebar-nav-section.tsx`)? | **Not now.** Ticket 16 (compact / full) and the explorer prefs (pin, hide, move) cover the need |
| **O8** | Phone Settings as pushed full-screen pages with a back header (Paseo §9) instead of the long page with chips (ticket 17)? | **Keep ticket 17's page.** Re-open only if the chip row measurably fails on the phone |
