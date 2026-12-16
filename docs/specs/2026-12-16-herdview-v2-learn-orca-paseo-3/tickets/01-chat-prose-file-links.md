# 01 — Chat prose: headings, quotes, tables, links, a copy control; file links open at the line

**Status:** needs-triage. **Wave:** 1. **Blocked by:** –. **Blocks:** 05 (the jump to an entry).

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
