# 02 — A bridge that was not told where `herdr` is shows no pane at all

**Status:** needs-triage
**Wave:** 1
**Blocked by:** —
**Blocks:** —

Found while measuring ticket 01 on live (2026-12-19). Not caused by that fix: the live checkpoint 2 does the same.

## Today, measured 2026-12-19 [Đ]

- **What a user sees.** On `http://127.0.0.1:7475/` (the local review bridge, `herdview-v2.service`) every Herdr
  pane shows the ended bar *"Offline — Live attach is not available for this terminal"* and an empty grid. The rest
  of the page works (machines, agents, the snapshot says `tui: online (0.9.5)`).
- **Why.** The TUI backend's terminal binary is read from one variable only — `adapter/index.ts:63`,
  `terminalBin: options.tuiTerminalBin ?? process.env.HERDVIEW_HERDR_BIN` — and a backend without it refuses every
  native attach (`adapter/tui-backend.ts:464` `openAttach`: `!this.#terminalBin` → `native_pane_unavailable`,
  sent by `adapter/core.ts:518`). The systemd unit sets no such variable and its PATH has no `~/.local/bin`
  (`/proc/<pid>/environ`: `PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:/usr/games`,
  no `HERDVIEW_HERDR_BIN`, no `HERDR_BIN_PATH`). Every other Herdr call of the same bridge goes through
  `herdrCliPath()` (`adapter/discovery.ts:163`), which honours three variable names, the PATH and the default
  install location — that is why snapshots, teams and worktrees work on 7475 and only the pane is dead.
- **The operator is fine.** `herdview-v2-operator.service` runs with `HERDVIEW_HERDR_BIN=/home/bom/.local/bin/herdr`
  (measured in its environment), so the public URL shows panes.
- **It also catches an agent.** A bridge started from an agent's shell inherits `HERDGATE_HERDR_BIN` and
  `HERDR_BIN_PATH` (the plugin environment) but not `HERDVIEW_HERDR_BIN`: three measurements of ticket 01 on such a
  bridge read "no text in 25 s" before the cause was found — 20 minutes of a session, on a pane that Herdr was
  serving fine to an observer started by hand (one frame, 27,454 bytes, 0.3 s).
- **Not new.** Known in the terminal law as "7475 can't attach"; the cause was not written down.

## Target

1. The TUI backend's terminal binary is found the way every other Herdr call is (`herdrCliPath()`), so a bridge
   that can list worktrees can also open a pane.
2. `herdview-v2.service` gets `HERDVIEW_HERDR_BIN` in its unit (as the operator's has) — or does not need it.
3. A backend without a binary says so where the user looks: the pane's ended bar names the cause ("Herdr was not
   found on this machine's bridge"), not "Live attach is not available for this terminal".

## Tests

- `test/tui-backend.test.ts` — a backend built with only `HERDGATE_HERDR_BIN` / `HERDR_BIN_PATH` / neither but a
  runnable `~/.local/bin/herdr` opens an attach.
- The existing unit for the systemd PATH case (`herdrCliPath`, 2026-12-16).

## Acceptance

- [ ] On `127.0.0.1:7475` a pane shows its frames after `systemctl --user restart herdview-v2.service`.
- [ ] A bridge started from an agent's shell shows panes with no variable of its own.
- [ ] The ended bar's words say what is missing when the binary truly is.

## Comments
