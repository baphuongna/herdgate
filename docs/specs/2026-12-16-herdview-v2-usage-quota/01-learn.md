# 01 — Learn: how Orca, Paseo and pi-crew read a provider's quota

Measured 2026-12-16. Sources under `/home/bom/source/source-refs/` (`paseo/` at `9975a771f9`, Apache-2.0;
`orca/` at `a81335d0a4`, MIT) and `~/source/my_pi/pi-crew` (the owner's own Pi extension). Read, cite, rewrite;
never copy (`herdgate/README.md`: reference projects are not runtime dependencies).

## 1. Three different things called "usage"

| | What it counts | Where it comes from | Who does it |
|---|---|---|---|
| **spend** | tokens, cost, turns of a run | the agent's own session file (every assistant message carries `usage`) | Orca's `UsageOverviewPane`, herdgate's worker reports |
| **quota** | how much of the provider's allowance is left in a window (5h, week, month), and when it resets | **the provider's API**, called with the agent's stored credential | Paseo's `*-usage-source` plugins, pi-crew's `provider-usage.ts` |
| **pressure** | the last response's `x-ratelimit-*` / `retry-after` headers | the HTTP response itself | pi-crew's `provider-quota.ts` |

The owner asked for the second: *"không phải do số liệu mà là usage, quota của provider ấy"*. The third is a
cheap complement where no quota API exists (a proxy that sends standard headers).

## 2. Paseo: one plugin per provider, a quota API each

`paseo/plugins/` holds eleven: `claude-usage-source`, `codex-usage-source`, `copilot-usage-source`,
`cursor-usage-source`, `grok-usage-source`, `kimi-usage-source`, `minimax-usage-source`, `omp-usage-source`,
`opencode-go-usage-source`, `openrouter-host-usage-source`, `zai-usage-source`.

**Claude** (`claude-usage-source/server/usage.ts`, 986 lines): the token comes from the keychain service
`"Claude Code-credentials"` (`:34`); the API answers `five_hour { utilization, resets_at }` and `seven_day`
(`:51-52`, `:71`), plus model- and surface-scoped weekly limits in a `limits[]` array (`:55-66`). Windows are
normalized to `{ id, label, shortLabel, usedPct, resetsAt }` with two summary windows — "Session"/"5h" and
"Weekly"/"wk" (`:165-166`, `:243-244`, `:259-260`).

**Backoff** (`claude-usage-source/server/rate-limit.ts`): the wait belongs to the *login*, not the token —
Claude Code refreshes the token on its own (`:4-6`). Each 429 in a row waits longer, 5 → 15 → 30 → 60 minutes
(`WAIT_FLOOR_MS`, `:12`), capped at an hour (`:13`), with ≤ 20 % / ≤ 2 min jitter so several daemons do not
retry in lockstep (`:14-15`, `:43-49`); each success decays the strike by one, so `429 → OK → 429` does not
oscillate (`:9-10`, `:59`). `assertNotRateLimited` throws while the login waits (`:34-37`).

**Codex** (`codex-usage-source/server/usage.ts`): credentials from `$CODEX_HOME/auth.json` or
`~/.codex/auth.json` (`:131-132`), also from Pi's `~/.pi/agent/auth.json` when the owner runs Codex through Pi
(`stores.ts:57-74`); the API is `https://chatgpt.com/backend-api/wham/usage` (`:352`) with an OAuth access token
whose audience is `https://api.openai.com/auth` (`:453-454`); it answers `primary_window` / `secondary_window`
of `{ used_percent, limit_window_seconds, resets_at }` (`:48-54`, `:59`) and `plan_type` (`:70`). A provider
override suppresses reading the default local credential (`:200`).

## 3. Orca: a spend pane, and a "cut" with a reset time

`orca/src/renderer/src/components/stats/UsageOverviewPane.tsx` (361 lines) scans local session files of four
agents — Claude, Codex, OpenCode, Muse (`:44-78`) — into `StatCard`s, a `ProviderUsageRow` per provider, a
`TokenMixBar` and a `DailyIntensityGrid` over 42 days (`:16`, `:122-125`); it is switched on per agent
("Enable Claude", "Enable Codex", `:111-122` of the second half). That is spend, not quota — not taken.

What **is** taken: a turn that ended on a usage limit is a *cut* with `resetsAt` and `turnEndedAt`
(`native-chat/transcript/continuation/native-chat-usage-limit-cut.ts:31`); Orca will continue it by itself only
when the reset is known, after the turn ended, and at most a day ago (`:35-48`); the reset time comes from the
limit the agent reported (`:66`). Herdview's learn-usage ticket 03 built the same words ("resets …", "resetting
now", calm a minute after) in `src/lib/client/reset-words.ts` — kept for the quota tab.

## 4. pi-crew: pressure from headers, quota from the API

**Pressure** (`src/runtime/model/provider-quota.ts`): Pi's `after_provider_response` event carries `status` and
`headers` (`:15-16`); standard headers are `x-ratelimit-remaining-requests` / `-tokens`, `x-ratelimit-reset-requests`
/ `-tokens`, `retry-after` on 429 (`:17-20`). A process-local map per provider with a 5-minute TTL (`:26-42`),
entries evicted after 2 × TTL (`:140-146`). Three reset formats, tried in this order (`:73-76`): pure seconds
(`"30"`), **before** RFC3339 because V8's `Date.parse("0")` is the year 2000, not `NaN` (`:86-88`); Go-duration
compact strings as OpenAI sends them (`"6m0s"`, `"1h30m"`, `:89-95`); then RFC3339 as Anthropic sends (`:98-100`).
A provider is deprioritized when remaining is 0, or very low with a future reset (`:160-175`).

**Quota** (`src/extension/crew-vibes/provider-usage.ts`, 396 lines): reads `~/.pi/agent/auth.json` plus env
overrides (`:1-10`, `:36-55`), calls `https://api.anthropic.com/api/oauth/usage` (`:101`) for
`five_hour` / `seven_day` (`:93-94`, `:112-115`), `https://api.github.com/copilot_internal/user` for Copilot's
`quota_snapshots.premium_interactions.percent_remaining` (`:122-143`), `https://api.z.ai/api/monitor/usage/quota/limit`
(`:161`, `percentage` at `:181`) and `https://www.minimax.io/v1/token_plan/remains` (`:236`,
remaining → used at `:250-252`); one module-level cache (`:212-218`); every failure path returns `null` so a
credential-less session never crashes (`:6-7`).

**Two bugs worth their own rules.**
- `docs/bugs/model-quota-attribution.md`: a quota answer was attributed to the *session's* provider, not the
  provider that *served* the response (`:3`); Pi has no automatic provider fallback — the model is only
  reassigned by the user or an extension (`:17-21`). **Rule: a quota row names the account it was read from.**
- `docs/bugs/bug-quota-display-truncation.md`: the quota row was padded to `process.stdout.columns`, wider than
  Pi's real render width, and got right-truncated to "W..." (`:3`, `:9-16`). **Rule: measure the bar's width
  where it is drawn.**

## 5. What is on this machine [Đ]

| Agent | Credential store | Quota API | Session files |
|---|---|---|---|
| Pi | `~/.pi/agent/auth.json` — keys `zai`, `glm`, `typesafe`, `openai-codex` (OAuth: access / refresh / accountId); `models.json` providers `chiase`, `cliproxy`, `zai` | z.ai: known (`provider-usage.ts:161`); **chiase, cliproxy: unknown** → ticket 02; `openai-codex`: the Codex API below | `~/.pi/agent/sessions/<enc>/*.jsonl`, `usage` per message |
| Claude | `~/.claude/.credentials.json` (Linux has no keychain — Paseo's keychain read does not apply as-is) | Anthropic OAuth usage | `~/.claude/projects/<enc>/<id>.jsonl`; marker `usage_limit_reached`, no structured limits |
| Codex | `~/.codex/auth.json` **present** | `chatgpt.com/backend-api/wham/usage` | **no** `~/.codex/sessions/**/*.jsonl` on this machine |
| Antigravity (`agy`) | `~/.gemini/antigravity-cli/`, `~/.config/antigravity/` | **unknown** → ticket 02 | `brain/<id>/.system_generated/logs/chunks/transcript_full/*.jsonl`, `conversation_summaries.db`, `history.jsonl`, `cache/conversation_metadata.json` |

Herdr already names the agent of every pane and its session file — `agent: String`, `agent_session_id`,
`agent_session_path` (`herdr/src/api/schema/panes.rs:319-335`) — so "which agent runs here" needs no new
detection; only the provider's account behind it has to be resolved (Q4, `02-spec.md` §3).

## 6. What herdview v2 already has where the tab goes [Đ]

- The right sidebar: `RightSidebarTab = "agent" | "files" | "git"` (`src/lib/client/workbench-dock.ts:11`),
  rendered by `RightSidePanel.tsx` (`:61` falls back from `agent` to `files` when no agent is available); the
  panel exists for agent panes on desktop and collapses on narrow desktops (`ShellFrame.tsx:17,104,173`).
- Reusable from learn-usage 01–03 (kept under Q3): `src/lib/client/usage-format.ts` (one duration formatter,
  zero units dropped), `src/lib/client/reset-words.ts` (reset words only when the caller passes `now`;
  "resetting now"; calm a minute after), `src/ui/agents/evidence/use-clock.ts` (`useClock(intervalMs, running)`),
  the figures `ContextFigure` / `CostFigure` / `DurationFigure` / `Freshness` exported from
  `src/ui/agents/evidence/UsageBlock.tsx`.
- The host channel for a remote machine: herdgate's own CLI on that machine, reached the way the Explorer
  reaches a remote Herdr (`plugin/server/herdr-ssh.mjs:25,63`). A new `herdgate usage --json` subcommand rides
  the same channel (`02-spec.md` §2).
