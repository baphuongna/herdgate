# 01 — Chat sync law: backoff on failure, bounds that keep small strings whole, a first page that fills

**Status:** needs-triage. **Wave:** 1. **Blocked by:** –. **Blocks:** 05 (a command's Enter rides the input path).

Spec: [03-spec §1, §7–§8](../03-spec.md). Decisions: S1, S2, S3.

## Today, measured at `975a9ce9`

- `herdview_v2/src/components/workbench/use-transcript.ts:14` — `RUNNING_POLL_MS = 4_000`; `:133-139` — the
  interval runs while the last entry is a running tool; `:119-125` — a failure sets `phase: "failed"` (or
  `"unavailable"`) with a reason and **the interval keeps running**. No backoff in the file.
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
read for 30 s produces **five** reads, not eight.

## Acceptance

Suites pass; `usage`, `workbench-frame`, `learn-chat-*` unchanged; on a real `transcript_unavailable` pane the
bridge's RPC counter shows the ladder [Đ].
