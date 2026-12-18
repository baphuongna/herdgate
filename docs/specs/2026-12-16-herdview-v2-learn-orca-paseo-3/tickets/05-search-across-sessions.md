# 05 — Search across every session on the machine

**Status:** ready-for-human — merged into `herdview-v2-learn-3` (`a1dbe6e2`: the worker's thirteen commits, then nine by the lead, the last `317ddcca`; the too-big count `d821868d`); gates green on the merged tree; **deployed at checkpoint 2** (`main` `9ac68569`, shell `1a2c2c0affcd`, 2026-12-18 14:09:46 UTC).
**Wave:** 3. **Blocked by:** 01 (the jump to an entry). **Blocks:** –.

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

## Built, measured 2026-12-17 to 18

`hv-n5-lead` ends at `317ddcca`; merged into `herdview-v2-learn-3` as `a1dbe6e2` (parents `c3a56bff`, `317ddcca`).
Not deployed.

- **What it is.** `adapter/transcript-search.ts` walks the session roots live (no index — N9): `*.jsonl` by
  modification time, never through a symlink, a file over 16 MiB left unopened. A file is read, checked for the
  folded words on its raw text, and parsed only when it may hold them. `src/lib/protocol/transcript-search.ts`
  matches in the whole text folded once (NFKC + case) and maps each offset back to the written text by grapheme
  (`Intl.Segmenter`), so the snippet keeps its case and its decomposed letters. A reply is 200 KiB / 200 rows at
  most and always carries `stoppedBy` — `"budget" | "limit" | "files" | null`, exactly one stopper per run.
  The pane map and the titles get a quarter of the budget; a late one is left out and the row says "closed
  session". `SearchPage.tsx` asks through the bridge (`transcript.search` is a write method: a snippet may hold a
  secret, and the core refuses it through the Gate at any scope), refuses in words by error code, ignores an
  IME's Enter (`isComposing`, keyCode 229), and offers "Open the file" when the shown words name a path and the
  pane's root is known (`&file=<rel>[:line[:column]]`; the Files tool opens at the line).
- **Measured on this machine** (8,906 session files, 3.25 GB; the query `herdgate usage`): listing + stat 0.09 s;
  inside 2 s, 32–44 files read and the 1 hit found (ten interleaved runs); a full scan of 8,893 files in 45 s
  (38 s before the lead's last hardening), the same 1 hit. 598 of the 600 newest files are not ASCII, so on real
  data the pre-check goes through `fold`. Twelve files are over the 16 MiB cap; one of 231 MB carries 9 real hits
  and is never searched.
- **Through the page** (the real bridge, the real adapter over the real roots, a fake Herdr for the panes;
  1440×900 and 390×740, fine and coarse pointer, EN and VI): one row with its where-line in view, the status
  "Stopped at 2 s — {n} files not opened", Enter to row 2.0–2.1 s.
- **Rounds.** The worker `df9306f4`: `8bcbde18` … `d527cf8f` (thirteen commits). The lead: `5c6a9269` (the typed
  door, the review tests), `57056d4f` (NFKC across characters — folding each character apart missed a letter
  written after a combining mark), `623d2082` (the sources inside the budget), `16c9f4c6` (the door refused
  nothing: a reply without `stoppedBy` came through), `f82f9415` (`search.noMatchesYet` restored — the lead's own
  brief had ordered its deletion against the word list), `00c2b21f` (a letter behind a `\uXXXX` escape or a slash
  behind `\/` was a false miss: among 62,095 escapes in the 600 newest files, 645 are Latin-1 letters and 2,513
  other BMP characters; such a file is parsed), `317ddcca` (an absolute `&file=` is not a link). Two briefs of the
  lead were wrong at source and are written down as lessons: round 2 (ten steps — the worker stopped by itself;
  the lead built the core and sent small briefs from then on) and round 6 ("search is a read" — it is `act` by
  design; the step was re-cut over fake panes so that no real pane could be typed into).
- **Gates on the merged tree `a1dbe6e2`:** typecheck 0; typecheck:test 75 (the baseline); `npm test` after the
  build 1915 tests — 1914 pass / 0 fail / 1 skipped; the whole verify **49 pass / 3 fail / 4 skipped** (484 s,
  sha256 `801f1aa9…`); the three are `main`'s own (`workbench`, `tools`, `shell`, the same signatures as at
  `c3a56bff`). 44 mutants across four rounds, each dead by a named assertion (one more was equivalent and was
  replaced by the true one). Shingles added 0 against `main`.
- **For the owner:** (1) the 16 MiB cap — one 231 MB file is never searched: raise it, or split it where it is
  written; (2) coverage — about 0.4% of the files inside 2 s; an index (N9) is the answer if that is not enough;
  (3) `search.gateRefused` ("Search runs here, not through the gate.") also shows on a loopback bridge started
  with `HERDVIEW_SCOPE=read`, where no gate is involved — a word-list change if wanted; (4) "the hits the owner
  expects" is the owner's look: the shots are `/tmp/hv-n5-shots-lead/search-real-{coarse,fine}-*.png` on this
  machine, not in the repo.
- **Not verified:** a real phone and a real keyboard (IME); Safari; "Open the file" on a real pane (it needs
  `act` against a real Herdr; proven on fixtures in §12 of the suite); the production hop
  `tui-backend → transcript.search` with a real pane map (the adapter alone and the suite's seam); the contrast
  of `<mark>`; VI by precedent, not a native check.

## The owner's decisions, 2026-12-18 — and the too-big count

The owner chose: **2(a)** the 16 MiB cap stays and the page says how many files were too large to open;
**3(a)** the live 2 s search stays, to be looked at again after about a week (an index, N9, if search becomes the
primary way in); the gate's wording and the phone's key row stay as they are.

**Built (`hv-toobig`, merged as `d821868d`).** The worker `df9306f4`: `a4149fec` — `SearchReply.tooBig`, the
words `search.tooBig` (EN "{n} files are too large to open.", VI "{n} tệp quá lớn nên chưa mở."), the sentence
after the status in every landed state and never in a pending one. The lead: `40250aec` — two things the
worker's count got wrong. (1) It counted a file only when the reader reached it, so a walk stopped by the hit
limit or the budget never reported the over-cap files behind the stop; the count is now taken over the whole
listing, the same whatever stopped the walk. (2) The door did not tie the count to the unopened files; a file
over the cap is never opened, so it is always among the unopened, and the door now refuses `tooBig > unopened`.
A consequence written down: the adapter can never land an *untruncated* reply with files over the cap
(unopened files stop the walk), so on the real path the sentence follows the files words — "N files not opened.
M files are too large to open." — and never "N matches in M files. …". The worker's suite step and session
test had used that impossible shape (`tooBig: 2, unopened: 0, truncated: false`); they now use the adapter's.

**Measured on the merged tree `d821868d`:** typecheck 0 / typecheck:test 75 (the baseline); `npm test` after the
build 1919 — 1918 pass / 0 fail / 1 skipped; the whole verify at `--concurrency 2` 51 pass / 1 fail / 4 skipped
(593 s, sha256 `7fa02492…`), the one `decision-card` "own answer reached the host" — a timing wait that passed
unchanged twice in a row right after (2/2), the known flake shape; shingles added 0 (`i18n.ts` 3 = `main`).
Mutants 5/5 dead by a named assertion (`/tmp/hv-tb-mutants-lead.sh`: the door's bound, the boundary, an under-cap
file counted, a negative count, the sentence dropped in No matches). Review test 33 counts the over-cap file
behind a limit stop and behind a budget stop; test 34 refuses the impossible count at the door.
- **Not verified:** the sentence on a real device; VI by precedent.
- **Deployed** at checkpoint 2 — `main` `9ac68569`, shell `1a2c2c0affcd`, 2026-12-18 14:09:46 UTC; the record is
  in learn-4's plan ("After round 6").
