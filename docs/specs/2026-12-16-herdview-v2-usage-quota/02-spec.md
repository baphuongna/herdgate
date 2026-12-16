# 02 — Spec: the contract the tickets share

Numbers here are **Q**-decisions (owner) or **S**-rules (this spec). Measured facts cite their source; the
learn round is [01-learn.md](01-learn.md).

## 1. The noun

A **quota account** is one provider account that an agent on a machine can spend from: "Claude (Pro) on this
laptop", "Codex (Plus) on this laptop", "Pi → z.ai", "Pi → chiase". It has **windows** — a 5-hour window, a
weekly one, sometimes a monthly one — each with how much is used and when it resets. The tab shows accounts per
machine; it never shows tokens, cost or turns (that is spend, `01-learn.md` §1).

## 2. The read: `herdgate usage --json`, on the host

One subcommand, run **where the credentials live** (Q4). It writes one JSON document to stdout and exits 0
even when some accounts could not be read; every account carries its own status.

```ts
type QuotaStatus = "ok" | "no-credential" | "unknown-source" | "rate-limited" | "error";
interface QuotaWindow { id: string; label: string; usedPct: number | null; resetsAt: number | null; windowSeconds: number | null }
interface QuotaAccount {
  source: string;            // "claude" | "codex" | "pi:zai" | "pi:chiase" | "pi:cliproxy" | "pi:openai-codex" | "antigravity" | …
  agent: string;             // the Herdr agent name this account serves: "claude" | "codex" | "pi" | "agy"
  account: string;           // a label for the account — "Pro · bom***@…" — never a token, never a key
  plan: string | null;       // the provider's plan word when it has one ("pro", "plus", …)
  windows: QuotaWindow[];    // normalized; `usedPct` 0..100, `resetsAt` epoch ms
  status: QuotaStatus;
  why: string | null;        // one line, in the reading's language-neutral form (a code the UI words)
  retryAt: number | null;    // when rate-limited: when this account may be read again
  live: boolean;             // a pane on this machine runs this agent right now
}
interface HostQuota { host: string; herdgate: string; readAt: number; accounts: QuotaAccount[] }
```

**S1 — one call per known API, with a timeout.** Each source is called at most once per invocation with an
8-second abort; a source without a credential is reported, not called.

**S2 — backoff belongs to the account and outlives the process.** Paseo's rule (`01-learn.md` §2): after a 429
the account waits 5 → 15 → 30 → 60 minutes, with jitter; a success decays one step. Paseo keeps the wait in
memory because it is a daemon; the CLI is not, so the wait is persisted under
`~/.local/state/herdgate/quota/backoff.json` (mode 0600) and honoured by the next invocation. A `rate-limited`
account is not called before `retryAt`.

**S3 — no credential leaves the machine, none is printed.** The command reads `~/.pi/agent/auth.json`,
`~/.claude/.credentials.json`, `~/.codex/auth.json` (and `$CODEX_HOME`), Antigravity's store once known; the
document carries labels only. The command's stderr never contains a token either.

**S4 — a quota row names the account it was read from** (pi-crew's attribution bug, `01-learn.md` §4). A Pi
pane can serve several providers; the row is per provider account, and the pane's current provider — read from
its session file's last model when there is one — is marked first.

**S5 — the serving provider's headers are a fallback, not a source.** Where no quota API exists but the proxy
sends `x-ratelimit-*` / `retry-after` (chiase and cliproxy are candidates — ticket 02), a Pi extension may write
the last headers to `~/.local/state/herdgate/quota/pressure/<provider>.json`; the read reports that account as
`ok` with one window whose `usedPct` is derived from remaining / limit only when both headers are present,
else `unknown-source` with the pressure line in `why`. Pi's three reset formats and their order are pi-crew's
(`provider-quota.ts:73-100`: seconds, Go-duration, RFC3339; numeric before `Date.parse`).

**S6 — remote machines.** The v2 server runs the command on the machine through the channel the Explorer
already uses for a remote Herdr (`plugin/server/herdr-ssh.mjs`), with `timeout`; a machine whose herdgate is
older than this subcommand answers `unknown-source` for every account with `why: "herdgate <version> has no usage read"`.
The server caches each host's document for 60 seconds.

## 3. Which accounts a machine shows

Every account with a credential on that machine, grouped by agent, each marked `live` when a pane runs that
agent (Herdr's `agent` field per pane, `01-learn.md` §5). A provider that is configured but never credentialed
is not listed. The order: the machine's live agents first, then the rest, each group in a fixed order
(claude, codex, pi, agy, then others by name).

## 4. The tab

**Q2: a separate tab "Usage"** in the right sidebar: `RightSidebarTab` gains `"usage"`
(`src/lib/client/workbench-dock.ts:11`). The tab is offered on desktop whenever the right panel is eligible for
the pane (`ShellFrame.tsx:173`); it does not require an agent pane — a person on a terminal pane still wants to
know what the agents on this machine have left. *Built 16/12:* the panel is now offered for every pane; on a pane
with neither an agent nor a workspace it stays closed until the header's toggle opens it on Usage (the one tab
it has there) — no 280 px taken unasked. The dock keeps no tab across a reload for any tab; Usage is the same.

**Machine.** The tab shows the machine of the active pane's host; when more than one host is known, a small
host switcher above the list (the same host words the Explorer uses).

**One account, one block** — the figure grammar of learn-usage (`01-learn.md` §6), nothing new to read:

```
Claude · Pro · bom***@…            ● live
▓▓▓▓▓▓▓░░░  5h   68 % · resets 12:35 AM
▓▓░░░░░░░░  wk   21 % · resets Mon 7:00 PM
read 2 min ago
```

- **S7 — two bars at most** (the two summary windows; Paseo's "5h" / "wk", `usage.ts:165-166`); further
  windows are a line each below.
- **S8 — the words are learn-usage's**: `reset-words.ts` ("resets <clock>", "resetting now", calm a minute
  after; weekday form when the reset is not today — `formatDuration`'s rule); `Freshness` ("read 2 min ago").
- **S9 — every status is said in one line**: `no-credential` → "No Claude login on this machine";
  `unknown-source` → "chiase has no quota read yet" (+ pressure when S5 gives one); `rate-limited` →
  "Rate limited by Anthropic · retries 3:10 PM"; `error` → the why code in words. Nothing is hidden because it
  failed (learn-usage U2: cost unknown is drawn, not dropped).
- **S10 — measured where drawn**: bars are laid out by the kit `meter`/progress item already in the kit, and
  the suite measures the block's width in the real right panel at 1440 and at the narrowest desktop that keeps
  the panel open (pi-crew's truncation bug, `01-learn.md` §4). A block is ≤ 120 px tall at 13 px type.
- **S11 — the read is quiet** (Q5): on tab open, then at most once per host per 60 seconds while the tab is
  visible; `useClock(30 s)` re-words the reset lines; the tab closing stops both.

## 5. i18n, testids, suites

- EN and VI in the same commit; keys under `ux.quota.*` (tab word, host line, status lines, window labels
  "5h" / "wk" stay as symbols in both languages). *Built 16/12:* `ux.usage.*` was already the Evidence block's
  (learn-usage 02), so the tab took `ux.quota.*`; the tab word is `workbench.rightTab.usage`.
- Testids once in `scripts/testids.ts`: `ux.usage.tab`, `ux.usage.host`, `ux.usage.account`,
  `ux.usage.window.<id>`, `ux.usage.status`.
- Harness: a `QUOTA_HOSTS` fixture (two hosts; Claude ok with two windows; Codex `rate-limited` with `retryAt`
  in the past and in the future; a Pi account `unknown-source`; Antigravity `no-credential`; one account with
  `resetsAt` 20 s ahead so the suite reads "resetting now"), `usageQuotaApp({ quota })`, answers swapped per
  page load through `stack.tui.answer`. One stack per suite; Firefox laws as before.
- Suite `usage-quota-firefox.mjs`: tab opens from a terminal pane and from an agent pane; host switch; the
  five statuses each in words; the reset tick ("resets …" → "resetting now" → calm); VI on screen; width
  measured at 1440 and at the panel's narrowest desktop.

## 6. Modules (new logic in `src/lib/client` / `src/lib/protocol` / `src/ui`; kit for the drawing)

| Module | Holds |
|---|---|
| `plugin/server/quota.mjs` (+ `.d.mts`) | the read: credential discovery, one call per source, S1–S5; `herdgate usage --json` in `bin/herdgate.mjs` |
| `plugin/server/quota-backoff.mjs` | the persisted 429 wait (S2) |
| `src/lib/protocol/quota.ts` | `HostQuota` and its parser (an old server → `missing("usage quota")`) |
| `adapter/quota.ts` | the `usage.quota` RPC (family `usage`, so health counts it as its own family): the local read in round 1, the remote channel later; 60 s cache per host |
| `src/ui/usage/{quota-view.ts, use-quota.ts, UsageTab.tsx}` | the view-model (groups, order, words), the hook (S11), the tab |
| `src/ui/usage/figures.tsx` | the four figures, moved here from `evidence/UsageBlock.tsx` by ticket 01 |

## 7. Worker agreement — additions

- Never call a provider API from a test or a suite; the harness answers.
- Never print, log or commit a credential; ticket 02's probes print statuses and shapes only.
- Every wait under `timeout`; no build in the main checkout.
