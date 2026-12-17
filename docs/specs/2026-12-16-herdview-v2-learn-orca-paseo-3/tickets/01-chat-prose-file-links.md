# 01 — Chat prose: headings, quotes, tables, links, a copy control; file links open at the line

**Status:** ready-for-human — built on `herdview-v2-learn-3` (`5cb9161a`, round 2 of the plan); not deployed.
**Wave:** 1. **Blocked by:** –. **Blocks:** 05 (the jump to an entry — it exists now: `hv:reveal-entry`).

Spec: [03-spec §1](../03-spec.md) (`transcript.search` uses the jump), N7. Decisions: L4 (display levels stay
as they are — this ticket changes what a block looks like, not which blocks are folded).

## Today, measured at `975a9ce9`

- `herdview_v2/src/components/workbench/ChatTranscript.tsx:99-121`: `proseOf` splits inline tokens into
  `` `code` `` and `**bold**` (`:111-112`); `Prose` (`:120-121`) hangs a line that starts with `- `/`* ` as a
  bullet. A heading, a table, a quote and a link are plain text.
- `herdview_v2/src/lib/client/markdown-model.ts:15-24` already models heading, code, `hr`, quote, list, table,
  paragraph; inline code/strong/em/strike/link with `SAFE_HREF` (`:24`); `parseInline` `:26`, `parseMarkdown`
  `:51`. The File preview uses it; the chat imports none of it (`grep -n 'parseMarkdown\|parseInline'
  src/components/workbench/ChatTranscript.tsx src/ui/chat/*` → 0).
- `herdview_v2/src/components/pane-tools/FilesTool.tsx:57` — `openFile(rel)`; `src/ui/files/useOpenFile.ts:21`
  — `useOpenFile(root, start)`; `src/components/pane-tools/FilesEditor.tsx:135` — a cursor state, no "go to
  line".
- The live turn re-parses on each 4 s poll (`src/components/workbench/use-transcript.ts:14`).

## Target

1. `src/ui/chat/prose-blocks.tsx` (new): renders `MdBlock[]` with the app tokens — headings at the chat's
   scale (h1 = the strongest prose size, never larger than the turn's name), quotes with a 2 px rule, lists
   with the kit's bullet, tables that scroll horizontally inside their own box (never widen the column), code
   fences in the existing `<pre>` look with a **copy** control in the top trailing corner (Paseo
   `docs/markdown-renderer.md:65-67`). One gap between blocks, none after the last (`:9-11`).
2. `ChatTranscript.tsx`: `Prose` calls `parseMarkdown(text)` and renders through `prose-blocks.tsx`; the
   single-line bullet rule stays for a text without a blank line (today's look for the common one-liner).
3. `src/lib/client/markdown-stabilize.ts` (new): `stabilize(text)` — closes an open fence (```` ``` ```` or
   `~~~`) and an unclosed `` ` `` / `**` at the end; applied to the **last** entry only while the pane is
   `working` (`docs/markdown-renderer.md:77`). Pure, tested.
4. `src/lib/client/file-links.ts` (new): `fileLinkOf(token, root)` — the forms `path`, `path:12`, `path:12:5`,
   `path:12-20`, `path#L12`, `path#L12-L20`, `path(12,5-20)` (`paseo/packages/app/src/assistant-file-links/parse.ts:21-23`);
   a path is a file link when it has a known extension or exists under the pane's root; `..` segments and an
   absolute path outside the root are text. In `Prose`, a file link is an `<a>` (`data-testid="chat.fileLink"`,
   `href="#file=<rel>&line=<n>"` handled by the Files tool, never a navigation) that opens the Files tool at
   the line: `openFile(rel, { line, column? })`.
5. `useOpenFile.ts` / `FilesEditor.tsx`: the start target gains `line`/`column`; the editor sets the cursor
   there and scrolls (CodeMirror `scrollIntoView`), announced by the status line it already has (`:440-441`).
6. The jump to an **entry** (for ticket 05 and the deep link `&entry=<id>`): `use-transcript.ts` exposes
   `revealEntry(id)` — loads earlier pages until the id is on screen (learn-06's `loadEarlier`), then scrolls;
   a cap of 10 pages, then "Opened at the earliest loaded line".

## Words (EN + VI, `ux.chat.*`)

"Copy" / "Sao chép", "Copied" / "Đã sao chép", "Open {file} at line {line}" (the link's title) / "Mở {file}
dòng {line}", "{n} more lines" for a table that scrolls / "Còn {n} dòng".

## Tests

- `test/markdown-prose.test.ts`: a table, a quote, a fence, a heading, a link with an unsafe scheme (stays text),
  the one-liner bullet; `stabilize` closes each open construct and leaves closed text untouched.
- `test/file-links.test.ts`: every form above; `..`, `/etc/passwd`, `foo.bar:baz` are text; a Windows path is
  text on a POSIX root.
- `test/ui/chat-prose-firefox.mjs`: a fixture transcript with all of the above; the copy button writes to the
  clipboard (the suite reads it back through `navigator.clipboard.readText()` in the harness profile); the link
  opens the Files tool at line 12 (`files.cursorPos` says so); `revealEntry` on an entry two pages up.

## Acceptance

The suite passes; the `usage`, `workbench-frame`, `learn-chat-*` suites unchanged (same DOM for the one-liner);
kit-usage ceilings not raised; shingles 0 on new files.

## Built, measured (2026-12-17, round 2 — the parent)

Commit `5cb9161a` on `herdview-v2-learn-3` (after `e6e24c37`).

- **Prose**: `src/lib/client/markdown-model.ts` `parseMarkdown(source, { keepLines })` (a paragraph keeps its
  `lines`; the File preview's call is unchanged); `src/ui/chat/prose-path.ts` (`prosePath(text)` → `"plain"` |
  `"blocks"`: a one-paragraph text keeps today's look — inline code/bold, a hanging bullet; anything with a block
  of its own goes through the markdown model); `src/ui/chat/prose-blocks.tsx` (`ProseBlocks`: heading, list,
  quote, fence with Copy (`chat-copy-block`), table — 12 rows shown then "+N more lines" (`chat-table`),
  file links (`chat-file-link`), `OpenFileAt`); `src/lib/client/markdown-stabilize.ts` closes the open constructs
  of the **live last text only** while the pane works.
- **File links**: `src/lib/client/file-links.ts` — forms `path`, `:12`, `:12:5`, `:12-20`, `#L12[-L20]`,
  `(12,5-20)`; `cleanPath` rejects `..`, outside-root, URL-like and backslash paths (extension set + known
  names); `ChatTranscript.tsx` `proseOf(text, root, onOpenFile)`; `WorkbenchChatView.tsx` `openFileAt` →
  `workbenchDock.openFileTab(..., { jumpLine, jumpColumn })`; **jump rule**: a column named → the cursor sits
  there; none named → the whole line is selected (the existing rule). `FilesEditor`/`PaneToolHost`/
  `CodeMirrorEditor` take `jumpColumn`.
- **The jump to an entry** (ticket 05 and 03 will use it): `use-transcript.ts` `loadUntil(id)` (earlier pages,
  ≤10, until the entry is loaded); `WorkbenchChatView.tsx` `revealEntry` — opens the turn, loads until the entry,
  scrolls to the row, `.hv-revealed` glow, toast `chat.entryEarliest` when absent; `window` event
  **`hv:reveal-entry`** `{ id }`.
- **Two bugs the Firefox suite found**: (1) the listener held the first render's `revealEntry` (the IDLE
  transcript: no-op `loadUntil`) — now `revealRef`, the latest closure; (2) the suite's own fixture wrote each
  line with an extra newline (the parser's ids are byte offsets) — the fixture, not the code.
- Tests [Đ]: `test/file-links.test.ts` 4, `test/markdown-prose.test.ts` 4, `workbench-dock.test.ts` +2
  (`jumpColumn`); `test/ui/chat-prose-firefox.mjs` steps 1–4 pass (heading `Kết quả`, table 12 rows + "3 more
  lines" inside the column, quote, fence + Copy → "Copied" → "Copy", links
  `[#file=src%2Fx.ts&line=12 | docs/README.md]`, the unsafe link not an anchor, Files tool opens with the status
  bar `Ln 12, Col 8 (7 sel)`, back through the tab strip; the reveal loads ≥2 earlier pages and the target row
  carries `.hv-revealed`). Shot `~/.cache/hv-learn/shots/learn3-01/chat-prose-1440-dark.png` (read).
- Gates at `5cb9161a` [Đ]: typecheck 0; typecheck:test 75 (the baseline); v2 `npm test` 1711 / 1710 pass /
  0 fail / 1 skip; shingles: new files 0, `ChatTranscript.tsx` 53 (main 59), `WorkbenchChatView.tsx` 67 (= main);
  `verify --only chat-prose` pass (re-run at `314c56d9` below: pass, 14 s).

**Not verified:** the other browser suites on the branch (round 6); a live pane's long markdown (the suite's is
synthetic); VI words in the suite (the fixture is VI, the UI EN).
