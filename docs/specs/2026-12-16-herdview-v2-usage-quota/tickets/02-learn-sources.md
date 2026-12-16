# 02 — Learn the remaining quota sources: chiase, cliproxy, Antigravity, Codex here, Claude here

**Status:** done. **Wave:** 1. **Blocked by:** –. **Blocks:** 03.

Read-only. Probes may call a provider's quota endpoint **at most twice** each, under `timeout 15`, and print
**statuses and shapes only** — key names, types, value ranges — never a token, a key, an account id or an email.
Spec: [01-learn](../01-learn.md), [02-spec §2](../02-spec.md).

## Questions

1. **chiase** (the owner's main Pi provider — `models.json` provider `chiase`; no key in `auth.json`, so where
   does Pi keep its key? `~/.pi/agent/auth.json` has `zai`, `glm`, `typesafe`, `openai-codex` only — check the
   provider entry's `apiKey`/`baseUrl` in `models.json`, printing the URL scheme + host only). Does chiase expose a
   quota/usage endpoint (OpenAI-style `/v1/usage`? `/dashboard/billing/usage`? a chiase-specific one)? What do its
   responses send — `x-ratelimit-*`? `retry-after` on 429? Pi's session files hold the 429/reset words — sample
   three limit messages from `~/.pi/agent/sessions/**/*.jsonl` (grep `rate limit|resets|usage limit`, case-insensitive)
   and quote the shapes with times only.
2. **cliproxy** (the second provider): same questions; its base URL tells whether it is an OpenAI-compatible
   proxy (likely headers, unlikely a quota API).
3. **Antigravity** (`agy`): what does `~/.gemini/antigravity-cli/` keep — `brain/<id>/.system_generated/logs/chunks/transcript_full/*.jsonl`,
   `conversation_summaries.db` (SQLite — `.tables`), `history.jsonl`, `cache/conversation_metadata.json`,
   `~/.config/antigravity/`? Is there a quota/usage record (token counts, model quotas, "quota exceeded" words)?
   Does the CLI have a `/usage` or `--usage` flag (`antigravity --help`, under `timeout`)? Does it store a Google /
   Gemini credential, and is there a known quota endpoint for it (Gemini API `/v1beta/models` rate limits are not
   per-account quota)? Say what is known and what is not.
4. **Codex on this machine**: `~/.codex/auth.json` exists. Report its key names only. Read Paseo's
   `codex-usage-source/server/usage.ts` for the exact request (`chatgpt.com/backend-api/wham/usage`, headers,
   the `ChatGPT-Account-ID` header if any) and, **once**, call it to confirm the live shape (`plan_type`,
   `primary_window` / `secondary_window` fields, `limit_window_seconds`, resets format). If it answers 429, stop
   and record the `retry-after`.
5. **Claude on this machine**: `~/.claude/.credentials.json` — key names only (`claudeAiOauth.accessToken`,
   `expiresAt`?). Read Paseo's `claude-usage-source/server/usage.ts` for the exact request to
   `api.anthropic.com/api/oauth/usage` (headers, the `anthropic-beta` values it sends) and call it **once** to
   confirm the live shape (`five_hour`, `seven_day`, `limits[]`, `resets_at` format).
6. **z.ai through Pi**: `auth.json` has `zai` and `glm` keys. pi-crew calls `api.z.ai/api/monitor/usage/quota/limit`
   (`provider-usage.ts:161`). Call it once with the `zai` key read from the file in-process (never echoed) and
   record the shape. Is `glm` the same API host?
7. **Pressure headers from Pi**: does Pi's `after_provider_response` event reach anything outside Pi (an
   extension can subscribe — `pi-crew` does), and does `~/.pi/agent/` already hold any per-provider header
   snapshot? If an extension is needed for S5, say what Pi's extension API offers (find it in the installed
   `@earendil-works/pi-coding-agent` type declarations under `~/.pi/agent/install/releases/<version>/`).

## Deliverable

`docs/specs/2026-12-16-herdview-v2-usage-quota/03-sources.md`: one section per question with the answer, the
evidence (file:line, status code, shape), and a line "ticket 03 can read this as: `<source id>` / cannot yet".
Probe scripts under `~/.cache/hv-learn/probes/` (not in the repo). No code change to the repo besides the doc.

## Comments

- 2026-12-16 — closed by worker `2ab21352` (commit `5bab3601` on its branch, cherry-picked to `main` as `4a6f2f9c`;
  the parent's one `agy usage --json` call appended in `99f055fa`). Result: [../03-sources.md](../03-sources.md).
  Read-now: Claude, Codex, Pi → z.ai. Not yet: chiase (no quota API; 402 `insufficient_quota` = balance), cliproxy
  (no API; 429 bodies carry `reset_seconds`), Antigravity (account must be verified in a browser first), pressure
  (needs a Pi extension). Calls made: Codex 1, Claude 1, z.ai 2, chiase 4 paths, cliproxy 3 paths, agy 1 (CLI).
