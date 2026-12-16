# 05 — Search across every session on the machine

**Status:** needs-triage. **Wave:** 3. **Blocked by:** 01 (the jump to an entry). **Blocks:** –.

Spec: [03-spec §1, §5, §8–§10](../03-spec.md). Decisions: N9 (live, bounded, honest), O13 (live before an index).

## Today, measured at `975a9ce9`

- Find in chat searches **one pane's loaded entries** (`herdview_v2/src/lib/client/chat-find.ts`,
  `src/ui/chat/ChatFind.tsx`); nothing searches across panes, across agents, or a closed session
  (`grep -rniE 'sessionSearch|searchAll|transcript\.search' src adapter server` → 0).
- `herdview_v2/adapter/transcript.ts:37-38` — the roots the transcript adapter allows: `~/.pi/agent/sessions`,
  `~/.claude/projects`, `~/.codex/sessions`, `~/.config/opencode`; `:59` `sessionFilesOf(raw)` maps a pane to
  its session file; `:178-179` the `transcript.read` parser.
- `plugin/server/pi-receipt-search.mjs:1-6` — a BM25 index over the worker **receipt journal**; "the RESULT
  handed to a device carries publicReceipt-shaped metadata only … No snippet, no sessionId" (a worker's reply
  is not this ticket's subject; the rule that a snippet stays on the machine is).
- The page frame exists (ticket 08, L-series); the palette has pluggable sources with a registry
  (`src/lib/client/palette-registry.ts`).

## Target

1. `adapter/transcript-search.ts`: `transcript.search { q, limit? }` ([03-spec §5](../03-spec.md#5-search--the-core-adaptertranscript-searchts)) —
   NFKC + case-folded substring, `q` ≥ 2 characters, files by modification time (newest first), a 2 s budget and
   `limit` ≤ 200, `truncated` with the count of files not opened; a hit `{ file, agent, pane, line, snippet, at }`
   with the pane from `sessionFilesOf`; the three formats' line shapes read by the transcript adapter's own
   parser (`src/lib/protocol/transcript-parse.ts:236`), not a new one. Local host only; a remote host refused in
   words.
2. `src/lib/protocol/transcript-search.ts`: the hit type and `toSearchReply(raw)` (unknown → `null`).
3. `src/ui/search/search-session.ts` (pure): the session of Paseo's law — sources = the local host; `pending`
   until the reply lands; `landed` once; `rows` keyed by `file:line` so a re-ask adds only what is new;
   `stillMatches` drops a row that no longer belongs; `errors` per source
   (`paseo/packages/app/src/search/index.ts:1-67`). The snapshot's words: "Searching…" while pending; **"No
   matches" only when landed**; "Stopped at 2 s — {n} files not opened" when truncated.
4. `src/ui/search/SearchPage.tsx` on the page frame: a search field (the kit `TextField`, Enter asks), the status
   line, one row per hit — agent mark, pane title (or "closed session" + the file's folder), the snippet with
   the match emphasized, the age; a click opens the pane and calls `revealEntry` (ticket 01) on the entry that
   holds the line (the entry id is looked up from the file offset by the transcript adapter). A row's menu:
   "Copy path", "Open the file" (the Files tool at the line, for a hit that is a path).
5. Route `#/search` in `src/lib/client/route.ts` (`SEGMENT`/`SLUG`), a sidebar entry beside Activity, a palette
   command "Search sessions" (`palette-registry.ts`).
6. Privacy: the page runs on the machine it searches; through the gate a remote browser sees the local
   machine's sessions only when it is the operator (the operator window's cookie) — the ticket states this in
   the page's empty state in one clause, and the adapter refuses the call when the request came through the
   gate without the operator session.

## Words (EN + VI, `search.*`)

"Search" / "Tìm kiếm"; "Search every session on this machine" / "Tìm trong mọi phiên trên máy này"; "Searching…"
/ "Đang tìm…"; "{n} matches in {files} files" / "{n} kết quả trong {files} tệp"; "No matches yet — still
searching" / "Chưa có kết quả — vẫn đang tìm"; "No matches" / "Không có kết quả"; "Stopped at 2 s — {n} files
not opened. Narrow the words." / "Dừng ở 2 s — {n} tệp chưa mở. Hãy thu hẹp từ khoá."; "closed session" /
"phiên đã đóng"; "Still searching {n} files" / "Vẫn đang tìm {n} tệp".

## Tests

- `test/transcript-search.test.ts`: fixtures of the three formats (Pi, Claude, Codex line shapes), folding
  (`Cà phê` finds `ca phe`? — NFKC + case only, no diacritic folding: a second query shows what is **not**
  folded, written down), the 2 s budget with a slow injected reader, `limit`, `truncated`, a pane mapped and a
  closed session without one, `q` too short refused in words.
- `test/search-session.test.ts`: pending → landed; a re-ask keeps placed rows; `stillMatches`; an error row.
- `test/ui/search-firefox.mjs`: fixture roots with 3 files; typing shows "Searching…" then "{n} matches"; a
  click opens the pane and the chat shows the entry (the `revealEntry` testid from ticket 01); "No matches"
  only after landing (asserted by timing: the status before the reply never says it).

## Acceptance

The suite passes; one real query on this machine (`herdgate usage` as the words) returns in under 2 s with the
hits the owner expects [Đ]; the page at 1440 and 390 shot on the page frame.
