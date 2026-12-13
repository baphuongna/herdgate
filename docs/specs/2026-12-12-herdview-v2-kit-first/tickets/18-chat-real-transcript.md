# 18 — Chat shows the pane's real conversation

**Status:** ready-for-human: built on branch (c0a807c0), deployed 2026-12-13 20:40 on main (53353083, BUILD_ID V3w61pEr); the owner opens Chat on a Claude pane, opens a `Read` row that holds a screenshot and sees the thumbnail, clicks it to full size (desktop + phone). The frame fix (2c46d76e) and the images are both on this deploy.

Owner, 2026-12-13: finish the chat feature. Of three levels offered (A — read the real transcript for pi;
B — A + Claude Code; C — B + a full composer) the recommendation was A + B and the owner took it.

## Finding

The Chat view (`WorkbenchChatView`, ticket 01 K11) drew a conversation only for a pane that matched a Herdgate
Agents worker (`agents.timeline`: tool name + duration). For a plain pi or Claude Code pane — most panes — it
said "no transcript" and offered Peek screen. Ticket 01's Comments recorded the cause: "a structured chat
transcript for arbitrary panes: left out, herdview does not have it".

It does. `agent.list` (Herdr 0.9.5) returns, per pane, `agent_session{ source, agent, kind: "path", value }` where
`value` is the session file: pi `~/.pi/agent/sessions/<dir>/<time>_<id>.jsonl`, Claude Code
`~/.claude/projects/<dir>/<session>.jsonl`. Measured on the owner's own files: a pi session of 32 776 lines
(386 user · 15 423 assistant · 16 344 toolResult entries), a Claude Code session of 966 user · 1 799 assistant,
every tool call with its arguments and result. The adapter already had the pattern for a host-local read
(`git.*`, `fs.*`): the device names a thing Herdr listed, the adapter does the work on the host.

## Fix

- **Protocol** (`src/lib/protocol/transcript.ts`): one method `transcript.read { pane, tail }`, scope `act` (a
  session can hold secrets, as a worktree can). The device never sends a path.
- **Parser** (`transcript-parse.ts`, pure): JSONL lines → `TranscriptEntry[]`: `user`, `assistant`, `tool`
  `{ name, summary, status ok|error|running, input, output, durationMs }`. Reads pi (`type: "message"`,
  `message.role`, `toolCallId` on the toolResult message) and Claude Code (`type: "assistant"|"user"`,
  `tool_use` / `tool_result` by `tool_use_id`, `isSidechain` skipped). Left out: thinking, images, meta entries,
  and a user turn that is a system string (`<system-reminder>`, `<local-command-…>`).
- **Adapter** (`adapter/transcript.ts`): asks Herdr `agent.list` (remembered 3 s), finds the pane, and reads only
  that file — from the end, at most 4 MiB — only if its folder is under a session root (`~/.pi/agent/sessions`,
  `~/.claude/projects`, codex, opencode, gemini; the realpath, so a symlink out is refused). A half-written last
  line is dropped. Codes: `transcript_unavailable` (no session for the pane: a plain shell, an SSH machine),
  `transcript_forbidden`, `transcript_not_found`, `transcript_failed`. Wired in `tui-backend.ts` beside `fs.*`.
- **Client** (`use-transcript.ts`): reads when the view opens and whenever the agent's state leaves `working`
  (a turn ended, the file grew); polls every 4 s while the last call is still `running`. `transcript-read.ts`
  checks the answer's shape.
- **View** (`ChatTranscript.tsx` + the view): a user line is a bubble on the right; assistant text sits under the
  agent's mark with `code`, **bold** and `- ` bullets (no HTML, no links, no dependency); consecutive tool calls
  share one card, each a row that opens to its input and output; the view follows the newest line unless the
  reader scrolled up. The waiting-question card, the composer and the sent-from-here log are as before; the
  Herdgate Agents worker's `agents.timeline` rows stay as the second source when there is no session file.

## Acceptance

- [x] `test/transcript.test.ts` 5 tests: pi and Claude Code fixtures → the same entries; results joined to calls;
      a call without a result is `running`; summaries and diff counts (`Edit src/a.ts +2`, `Bash <description>`,
      `Read b/README.md`); long text clipped; the call takes a pane id and never a path.
- [x] `test/transcript-adapter.test.ts` 6 tests: reads the file Herdr named (pi and Claude); unknown pane →
      `transcript_unavailable`; a file outside the session folders → `transcript_forbidden`, through a symlink too;
      Herdr down → `transcript_unavailable`; a gone file → `transcript_not_found`; only the tail is read (600 lines
      → the last 50, `truncated: true`); a half-written last line is dropped; a stray `file` param is ignored.
- [x] `shell` suite, new step: with a session file named by the fake `agent.list`, the Chat view draws the user
      bubble, the prose, one card of two rows (`Bash git pull --ff-only 318ms`, `Edit lib/i18n.ts +3 41ms`), a row
      opens to input and output, and every `transcript.read` the adapter saw named the pane and nothing else.
- [x] Live Herdr, the owner's own pane (`wR:p1`, read-only): 32 776 lines → the last 12 entries, agent `pi`.
- [x] `npm test` 1440 (1439 pass, 1 skipped, 0 fail); kit-usage PASSED (`workbench` 5 300 → 5 650, measured
      5 525; total 15 850 → 16 150; reasons beside the thresholds).
- [x] `verify --real` 41/41 suites pass. Shots at 1440/390 dark and light in `01-shots/` (`home-chat-*`).
- [ ] Owner opens Chat on a pi and a Claude Code pane after deploy.

### 2026-12-13 — frame too large, fixed (2c46d76e)

The owner hit "frame too large" on the deploy. `transcript.read` carried every tool call's input and output: 200
entries were 371 KB, and the core refuses a frame over 256 KiB (`frame_too_large`). The list now carries the row
only (`summary`, `status`, `durationMs`, `hasBody`, an `id`); the body is a second call, `transcript.entry
{ pane, id }`, answered from what the adapter kept of the last read (60 s, 4 panes), fetched when a row is opened.
A reply over 200 KB drops its oldest entries and says `truncated`. Measured on the owner's three panes: 52, 68 and
75 KB. Two adapter tests (body by id for a pane just read only; `fitReply` keeps the newest), the parser test
checks ids and that the body is apart, the `shell` step checks the fetch names a pane and an id and nothing else.

### 2026-12-13 — images, and what the performance probe measured (c0a807c0)

The owner asked to check performance and image display of both the terminal and the chat. Findings and what was done:

**Terminal** (`test/ui/_probe-perf.mjs`, real Herdr fixture, Firefox): key → echo median 27 ms (p90 39, n = 8);
`seq 1 5000` drawn in ~100 ms with no long task; 3 s idle: 0 DOM mutations, 0 style recalcs, 0 layouts; a wheel notch
into Herdr's scrollback draws in 191 ms and back to live in 82 ms. The pane sleeps when nothing arrives. Images in the
terminal: none — xterm's DOM renderer has no image addon and Herdr forwards no sixel/kitty APC; such bytes are dropped,
not drawn (not an error). Not changed here.

**Chat — images were dropped silently.** In the owner's Claude session: 60 PNGs (12–526 KB base64, 1440×900 mostly),
all in `Read` tool results, lines up to 1 MB. Done (the owner picked "lazy, two tiers"):
- ids are the byte offset of an entry's first line (`t:41795815`): stable across reads of a file that only grows, so an
  open row survives the 4 s poll, and the address `transcript.image` reads from.
- `transcript.image { pane, id, n, offset }` → one base64 chunk ≤ 128 KiB (`{ mime, size, offset, data, next }`), read
  from the entry's offset through the same fence (`resolveFile`), nothing kept in RAM; types png/jpeg/gif/webp; an
  image over 8 MB or an entry over 16 images is not counted.
- client: chunks joined into a `data:` URL — the source both the operator's and the export's CSP already allow for
  `<img>`, so no policy was loosened. A tool row with images opens to thumbnails (fetched on open); a user line shows
  chips; a click opens a lightbox (`role="dialog"`, Escape closes).
- measured (`test/ui/_probe-chat-perf.mjs`, 200 entries + 10 real 1440×900 shots): open 185 ms with 0 long tasks
  (2287 DOM nodes); one thumbnail decoded and painted 64 ms; ten 261 ms (29 ms each), 0 long tasks; the real session:
  read 200 entries 178 ms, the largest image 2 chunks 44 ms, ~30 ms an image.
- tests: parser (offset ids, image counting for pi and Claude, svg and orphans not counted, `findEntryImages` lazy and
  not misled), adapter (chunks, `image_not_found`, invalid n/offset, the fence on images, ids stay byte offsets after
  the tail cut — a bug the probe caught), `shell` (row → thumbnail → lightbox → Escape; every chunk names pane, id, n
  and a 4-aligned offset). `test/csp.test.ts` read v1's operator; it reads this app's now.

## Open

- **SSH machines**: the session file lives on the far machine and `agent.list` names none for a remote pane, so
  the view says so. A `transcript.read` over Herdr's machine channel would need Herdr to open one.
- **Other agents** (codex, opencode, gemini): their folders are in the root list, but no parser was written for
  their shapes; such a pane reads as `ready` with no entries until one is.
- The transcript is the file as the agent wrote it: a `/clear` or a compaction leaves the earlier turns in the file,
  and the view shows the tail of the file, not of the "current" context.
