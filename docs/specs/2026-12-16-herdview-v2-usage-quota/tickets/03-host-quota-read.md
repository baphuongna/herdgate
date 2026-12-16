# 03 — `herdgate usage --json`: the quota read on the host

**Status:** done. **Wave:** 2. **Blocked by:** 02 (done). **Blocks:** 04.

Spec: [02-spec §2–§3](../02-spec.md). Sources, as [03-sources.md](../03-sources.md) measured them: **read-now**
Claude (`~/.claude/.credentials.json` → `claudeAiOauth.accessToken`, `GET api.anthropic.com/api/oauth/usage`,
`anthropic-beta: oauth-2025-04-20`, `five_hour` / `seven_day` / `limits[]`), Codex (`~/.codex/auth.json` →
`tokens.access_token` + `tokens.account_id` as `ChatGPT-Account-Id`, `GET chatgpt.com/backend-api/wham/usage`,
`rate_limit.primary_window` / `secondary_window`), Pi → z.ai (`~/.pi/agent/auth.json` → `zai.key`, `GET
api.z.ai/api/monitor/usage/quota/limit`, `data.limits[]` with `percentage` and `nextResetTime` epoch ms; `glm.key`
is the same account). **Statuses, not calls**: chiase and cliproxy → `unknown-source` (no quota API); Antigravity →
`error` with `why: "verify-account"` (its CLI answers "not eligible … verify your account"); `pi:openai-codex` →
the Codex read through Pi's store, unverified live.

## Build

1. `plugin/server/quota-backoff.mjs`: the persisted 429 wait (S2) — 5 → 15 → 30 → 60 min, ≤ 20 % / ≤ 2 min
   jitter, decay by one on success; file `~/.local/state/herdgate/quota/backoff.json`, mode 0600;
   `assertNotRateLimited(account, now)`, `recordRateLimit(account, retryAfter, now, random)`,
   `decayRateLimit(account)`; deterministic under an injected `random` and `now`.
2. `plugin/server/quota.mjs` (+ `.d.mts`): `readHostQuota({ home, now, fetch, timeoutMs = 8000 })` →
   `HostQuota`. Discovery of credentials by presence (S3), one call per source (S1), S4's live marking from the
   Herdr snapshot's `agent` per pane, S5's pressure file when present, S6's `herdgate` version string. Every
   failure becomes a status + `why` code, never a throw.
3. `bin/herdgate.mjs usage` → prints the document; `--account <source>` narrows. Exit 0 always; `--quiet` for
   scripts.
4. Root tests with a local HTTP server standing in for each provider (ports from the test): the five statuses;
   the normalization of each provider's windows; the three reset formats in pi-crew's order (seconds,
   Go-duration, RFC3339; `"0"` is not a date); backoff across two invocations (persisted); no credential ever in
   stdout/stderr (assert the document against the known fake secrets); a 429 then OK then 429 oscillates no
   faster than the floor.
5. `plugin/agents/README.md` gets a "usage" section: what is read, where the wait lives, that nothing but
   labels leaves the machine.

## Acceptance

- [ ] `node bin/herdgate.mjs usage --json` on this machine lists Claude, Codex, Pi → z.ai as `ok` with windows (or `rate-limited` / `no-credential` in words); prints no token (`grep -c` of the known key prefixes `sk-`, `eyJ` = 0).
- [ ] Two invocations a second apart make one network call per source (the test counts).
- [ ] Root tests green; `test/agents-install.test.ts` still passes (the new modules are not part of the agents
   plugin bundle — they are the CLI's).
- [ ] Published-package note: this is a new CLI subcommand in the published package → ships with the next
  version (README, "Release note").

## Comments

- 2026-12-16 — built by the parent (worker `ed154063` spent three turns at its output ceiling; its
  backoff module was finished here). `plugin/server/quota-backoff.mjs`, `plugin/server/quota.mjs` +
  `quota.d.mts`, `bin/quota.mjs` behind `herdgate usage`, `test/quota.test.ts` (8) and
  `test/quota-backoff.test.ts` (5), README section. Gates: 13/13, `agents-install` 6/6, shingles 0.
  Live, twice: Claude `ok` (5h 80.8 %, wk 77.9 %, plan team), `pi:openai-codex` `ok` (15 %/18 % —
  verified live now), `pi:zai` `ok` (time 4 %, tokens 5 %), `codex` `ok` (plus), `pi:chiase` /
  `pi:cliproxy` `unknown-source`, `antigravity` `error` / `verify-account`; no 429, no backoff file.
  Env vars: `HERDGATE_STATE_DIR` (backoff file), `HERDGATE_QUOTA_URL_CLAUDE|CODEX|ZAI` (tests only).
- Decision taken: the order is live agents' groups first (claude, codex, pi, agy), then the serving
  provider first inside a group (S3 + S4), then the spec's order.
- Mistake recorded: the first test runs called the real endpoints with fake tokens (the URL override
  read a lowercase env name; ~9 calls over ten minutes, Anthropic answered 429 to the fake token) —
  fixed before any commit; the budget rule of ticket 02 was broken by the parent, not by a worker.
