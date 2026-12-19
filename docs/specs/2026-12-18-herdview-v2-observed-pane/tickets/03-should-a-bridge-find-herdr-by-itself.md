# 03 — Should a bridge find Herdr's terminal binary by itself? (that would end the opt-in)

**Status:** needs-triage
**Wave:** 1
**Blocked by:** —
**Blocks:** —

Ticket 02's first target, held back from its build on 2026-12-20: it is the owner's decision, not the agent's.
One question to answer; then this ticket is `done` either way and ticket 02's second box is rewritten to match.

## The rule as it stands [Đ]

- A bridge opens Herdr panes **live** only when it was given the terminal binary: `adapter/index.ts:63`
  (`options.tuiTerminalBin ?? process.env.HERDVIEW_HERDR_BIN`). Nothing else turns it on. Every other Herdr call of the
  same bridge finds the CLI by itself (`herdrCliPath()`, `adapter/discovery.ts:163`: three variable names, the PATH,
  `~/.local/bin/herdr`) — that is why a bridge without the binary lists worktrees, teams and transcripts, and only the
  pane is dead.
- Where it was written down: commit `62cf3c2a` (2026-12-16) widened the lookups and kept this back — "native terminal
  control stays opt-in"; `DEPLOY.md:79` — "Configure `HERDVIEW_HERDR_BIN` in the unit for native terminals"; v1 had the
  same rule (`herdview/adapter/index.ts:27`).
- Pinned since ticket 02: `test/native-terminal.test.ts`, "the native terminal stays the host's explicit choice".

## What the rule withholds, and what it does not [Đ]

- **Withheld:** `openAttach` only (`adapter/tui-backend.ts`: the check is asked in two places — `status()` for the
  mark, and `openAttach`): the live stream, the input, the focus lease and the PTY resize that a lease brings.
- **Not withheld:** pane text — `pane.read` (and the polled mirror a page shows instead) is a plain RPC whatever the
  opt-in says; and every `act` RPC (closing a pane among them) on a bridge of scope `act`. A local bridge binds
  `127.0.0.1` by default, asks no token unless `HERDVIEW_TOKEN` is set, takes the scope `act` by default ("this is the
  user's own machine") and accepts a client that sends no Origin with hello and any configured token
  (`server/main.ts:1–14, 23–34`; `server/bridge.ts:91`). So the opt-in is not a confidentiality boundary. It is the
  host's word that **this bridge may drive the user's live terminals**: open them live, which sizes their PTYs and
  takes their focus.

## What it cost [Đ]

- The local review bridge on 7475 showed no pane from at least 2026-12-16 (learn-4's plan wrote it down) to
  2026-12-20 — nine days, fixed by a drop-in, no code.
- An agent's bridge inherits `HERDGATE_HERDR_BIN` and `HERDR_BIN_PATH`, never `HERDVIEW_HERDR_BIN`: three measurements
  of observed pane 01 read "no text in 25 s" before the cause was found — 20 minutes of a session (2026-12-19).
- Since ticket 02 (`a910b80a`) both cases say why: one line in the bridge's log at start, the cause on the pane.

## The two ways

**A. Keep the opt-in (today).** A unit or an agent that wants live panes says so once. The cost above is paid only by
whoever starts a bridge without knowing to; since ticket 02 the bridge tells them in two places. Nothing to build.

**B. End it.** One line — `adapter/index.ts:63` becomes
`options.tuiTerminalBin ?? process.env.HERDVIEW_HERDR_BIN ?? herdrCliPath() ?? undefined` — plus the test that pins A
rewritten to pin B, ticket 02's second box ticked, and 7475's drop-in redundant. What follows, measured: every bridge
started on this machine by anything — a unit, an agent's shell for a probe, a test's `startRealApp`, a tool — may
drive the owner's live Herdr terminals as soon as a page opens one: its PTY is sized and its focus leased. Today that
happens only on a bridge that was given the binary on purpose (the operator's window, 7475 since today, and the second
bridges the performance spec started with the variable set, under the observe-only law).

## The question

*May every bridge started on this machine drive your live Herdr terminals by default, or only those started with
`HERDVIEW_HERDR_BIN`?*

The agent's reading: **A**. The rule is recorded in two places and is the host's word about driving live terminals;
what it cost was silence, and the silence is gone. **B** is one line if the owner wants it.

## Comments
