# 03 — `herdgate usage --json`: the quota read on the host

**Status:** needs-triage (becomes `ready-for-agent` when 02 closes). **Wave:** 2. **Blocked by:** 02. **Blocks:** 04.

Spec: [02-spec §2–§3](../02-spec.md). Sources known so far: Claude (Anthropic OAuth usage), Codex
(`chatgpt.com/backend-api/wham/usage`), z.ai (`api.z.ai/api/monitor/usage/quota/limit`); chiase, cliproxy,
Antigravity as 02 finds them.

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
