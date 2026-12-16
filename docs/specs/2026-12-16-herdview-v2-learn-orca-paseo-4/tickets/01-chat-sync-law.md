# 01 — Chat sync law: backoff on failure, bounds that keep small strings whole, a first page that fills

**Status:** built — ready-for-human (round 1 of the plan; merged into `herdview-v2-learn-3` at `0b453442`, finished
at `e6e24c37`); the live check below waits for the next deploy. **Wave:** 1. **Blocked by:** –. **Blocks:** 05 (a
command's Enter rides the input path).

Spec: [03-spec §1, §7–§8](../03-spec.md). Decisions: S1, S2, S3.

## Today, measured at `975a9ce9`

- `herdview_v2/src/components/workbench/use-transcript.ts:14` — `RUNNING_POLL_MS = 4_000`; `:133-139` — the
  interval runs while the last entry is a running tool; `:120-124` — a failure sets `phase: "failed"` (or
  `"unavailable"`) with a reason **and the polling stops**: the snapshot becomes `IDLE` (no entries, `:34`), so
  `running` turns false and the effect at `:133-138` clears the interval. The pane reads again only on the next
  `agentState` event, a pane switch, or re-focus. No backoff in the file. *(Corrected 2026-12-16 — the first
  version said "the interval keeps running"; the worker's question, verified by the parent at the same lines.
  So there is no "eight reads in 30 s" baseline to beat: the after-state is measured on its own — the first
  read plus 4 retries inside 30 s at 1 → 2 → 4 → 8 → 16 → 30 s.)*
- `herdview_v2/src/lib/protocol/transcript-parse.ts:16` — `MAX_TEXT = 4_000`; `:41-46` — `clip` cuts at the
  4 000th character whatever stands there.
- The first page is the tail (`adapter/transcript.ts:49`, ≤ 400 entries); earlier pages load within 96 px of
  the top (learn-06). A short transcript leaves the column half empty.

## Target

1. `src/lib/client/read-backoff.ts` (pure) + the chain in `use-transcript.ts`: 1 s → 30 s doubling, reset on
   success / `online` / visibility; the status line says "Retrying in {s}s" after the first failure.
2. `phase` gains `retrying`; the Try again button publishes it; a failed user retry returns to `failed`
   without resetting the ladder.
3. `clip`: line boundary within the last 10 %; a token ≤ 1 024 characters that starts before the cut is never
   split; idempotent.
4. After the first ready page: if the column is under 1.2 × its client height and `truncated`, `loadEarlier()`
   once.

## Tests

See [03-spec §8](../03-spec.md#8-test-plan). The RPC-count assertion is the heart: a session that fails every
read for 30 s produces exactly **five** reads (t = 0, 1, 3, 7, 15 s; the sixth only at 31 s) — measured on its
own, since today a failing pane stops after one.

## Acceptance

Suites pass; `usage`, `workbench-frame`, `learn-chat-*` unchanged; on a real `transcript_unavailable` pane the
bridge's RPC counter shows the ladder [Đ].

## Built, measured (2026-12-17, round 1)

Worker `fee23fe6` (`openai-codex/gpt-6.1-terra` max, then `chiase/deepseek-v4.1-flash` max after the codex
account's 5-hour cap): five commits on `hv-s1-sync-law` (`d3267471`…`2f31c7d6`) plus the last edits the parent
committed verbatim (`5eb269b8`); the parent finished the suite and two behaviours on the integration branch
(`e6e24c37`).

- `src/lib/client/read-backoff.ts` — the ladder 1 → 2 → 4 → 8 → 16 → 30 s, capped (`next`, `ladder`).
  `src/lib/client/transcript-read-phase.ts` — `retrying` on a manual retry; a failed manual retry is `failed`.
  `src/ui/chat/underfilled.ts` — `shouldFill(height, client, truncated, asked)`: under 1.2 × the column, once.
- `use-transcript.ts` — one effect per (active, pane, scope, online, session): a `setTimeout` chain on the
  ladder, cleared on leave/offline/unmount/success; success returns to the 4 s poll only while the last tool runs;
  a visible document resets the ladder and reads at once if the last read failed; the agent-state change is its
  own effect. Parent additions: a trigger that arrives while a read is out is kept and read after it lands.
- `transcript-parse.ts` — `clip` cuts at the last line break within the final 10 %, never inside a token of
  ≤ 1 024 characters that started before the cut; idempotent (`test/transcript-clip.test.ts`, 4).
- Chat: a status row "Retrying in {s}s" (`chat-retry`) with **Try again** (`chat-retry-button`) while failed
  *or unavailable* (the worker hid it for unavailable; the parent shows it — the session file may appear);
  i18n `ux.chat.retry.*` EN+VI.
- **Firefox, against build `912f9e298ecd`** (`test/ui/chat-sync-firefox.mjs`, matrix row `chat-sync`): reads at
  **0, 1.0, 3.1, 7.1, 15.1, 31.1 s** — five through 30 s, the sixth at the cap; the underfilled first page
  (71 px in a 735 px column) asks for one earlier page and no more until the reader asks; Try again posts
  `retrying`, a failed Try again keeps "Retrying in 30s", the second lands on `ready`; no console errors. The
  worker's suite had never run — three predicates ran inside the page where the rpc log does not live, and the
  ladder counted the first page's reads (8 instead of 5) — fixed by the parent.
- Gates at `e6e24c37` [Đ]: `typecheck` 0; `typecheck:test` 75 (baseline); v2 `npm test` 1703 / 1702 pass /
  0 fail / 1 skip (+8); provenance: the new files and the suite 0 shared runs; `WorkbenchChatView.tsx` 66
  (one below main's 67), `use-transcript.ts` 2 (= main).

**Not verified:** the live ladder on a real `transcript_unavailable` pane (needs the deploy); the other
browser suites on this branch (`usage`, `workbench-frame`, the chat suites) — run at round 6's full gates.
