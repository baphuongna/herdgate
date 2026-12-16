# 01 — Chat sync law: backoff on failure, bounds that keep small strings whole, a first page that fills

**Status:** ready-for-agent — in round 1 of the plan (worker `fee23fe6`, branch `hv-s1-sync-law`); the "Today" below
was corrected on its first question. **Wave:** 1. **Blocked by:** –. **Blocks:** 05 (a command's Enter rides the input path).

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
