# 02 — A bridge that was not told where `herdr` is shows no pane at all

**Status:** done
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
   that can list worktrees can also open a pane. — *not built; whether to end the opt-in is the owner's decision,
   held in `03-should-a-bridge-find-herdr-by-itself.md` (Comments, 2026-12-20).*
2. `herdview-v2.service` gets `HERDVIEW_HERDR_BIN` in its unit (as the operator's has) — or does not need it.
3. A backend without a binary says so where the user looks: the pane's ended bar names the cause ("Herdr was not
   found on this machine's bridge"), not "Live attach is not available for this terminal".

## Tests

- `test/native-terminal.test.ts` — `status()` says `nativeTerminalOff: "no_herdr_bin"` with no executable and with
  one this user may not run, `nativeTerminal: true` only with a runnable Herdr and a live client socket; a backend
  with no binary logs one line at start and refuses `openAttach` with the reason in the message; and the rule as it
  stands is pinned — `HERDGATE_HERDR_BIN`, `HERDR_BIN_PATH` and `~/.local/bin/herdr` do not turn the native terminal on.
- `test/session.test.ts` — a device that may act reads the cause in the ended bar; an older bridge and a read-only
  device keep the old words; nothing is asked of the backend.
- `test/cloud-fake.test.ts` — the hello reader keeps `nativeTerminalOff` for the TUI backend in the one shape named.
- `test/ui/ended-words-firefox.mjs` (lane `ended-words`) — the same in a browser; shot `02-shots/ended-bar-1440x900.png`.
- The existing unit for the systemd PATH case (`herdrCliPath`, 2026-12-16).

## Acceptance

- [x] On `127.0.0.1:7475` a pane shows its frames after `systemctl --user restart herdview-v2.service` — 2026-12-20 01:16,
  the unit's drop-in `native-terminal.conf`; 89 rows, 56 with text.
- [ ] A bridge started from an agent's shell shows panes with no variable of its own. — **not met on purpose**: that
  is target 1, which ends the opt-in recorded in `62cf3c2a`; ticket 03 holds the decision. What such a bridge has
  since `a910b80a`: one line in its log and the cause on the pane.
- [x] The ended bar's words say what is missing when the binary truly is — on the branch (`a910b80a`), measured on a
  second bridge of its build; on live after the merge and the deploy.

## Comments

### 2026-12-20 — done on `herdview-v2-observed-pane` (`a910b80a`, `a5491a2e`); the unit fixed on live [Đ]

On the owner's word ("làm tiếp phần còn lại").

**Target 2, the unit.** `~/.config/systemd/user/herdview-v2.service.d/native-terminal.conf` (mode 0600, named as the
operator's): `Environment=HERDVIEW_HERDR_BIN=/home/bom/.local/bin/herdr`; `systemctl --user daemon-reload`, then
`systemctl --user restart herdview-v2.service` at 01:16 — the operator and tunnel units were not touched (the
operator's pid is the deploy's). The new process carries the variable (`/proc/<pid>/environ`); the build is the
deploy's (`5569afad6785`). **Box 1**, `127.0.0.1:7475/w#pane=tui:w8:p1` in a headless Chrome: no ended bar, 89 xterm
rows, 56 with text — the day before: the ended bar over an empty grid.

**Target 3, the words** (`a910b80a`). The TUI backend's `status()` adds `nativeTerminalOff: "no_herdr_bin"` when it is
online with no runnable Herdr terminal binary (a fixed word, no path — `s6-rpc-count` still holds); the hello reader
keeps it for the TUI backend in that one shape; the client, which refuses an attach before sending one, ends the pane
with "Herdr was not found on this machine's bridge. Live panes need HERDVIEW_HERDR_BIN on the bridge." — for a device
allowed to act only: a read-only device and an older bridge keep "Live attach is not available for this terminal".
The backend logs the same fact once at start when Herdr's server is there (where only the pane is dead), and its
refusal of an attach says it in the message. Measured on a second bridge of the branch's build (shell `dc4af9a4b381`,
port 7481, started from this agent's shell — it carries `HERDGATE_HERDR_BIN` and `HERDR_BIN_PATH`, not
`HERDVIEW_HERDR_BIN`): without the variable, the log's second line says so and the bar reads the new words (89 rows, 0
with text — the shot in `02-shots/`); with it, no bar, 89 rows, 56 with text. The bridge was stopped after (SIGINT, its
cwd checked first).

**Target 1 — not built; held for the owner in ticket 03.** The target asks that the TUI backend find its binary the
way the read-only lookups do. That is the one thing `62cf3c2a` kept back on purpose ("native terminal control stays
opt-in"), and `DEPLOY.md:79` tells the unit to carry the variable; whether to end that is the owner's decision, not
this ticket's. A test now pins the rule as it stands. **Box 2 is not met** by that decision: a bridge started from an
agent's shell still shows no pane without a variable of its own — since today it says why, in its log and on the pane,
which is what the 20 minutes of 2026-12-19 were spent finding.

**Tests.** As listed above. Mutants, each dying on the test that should catch it: the backend never says off (the
status test and the opt-in test); the refusal generic; the boot line never logged; **the fallback lookup itself** —
`process.env.HERDVIEW_HERDR_BIN ?? herdrCliPath()` (the opt-in test); the client's generic words; the new words for a
read-only device; the reader dropping the reason; the reader keeping it for `hc`. Two mutants were written wrongly
the first time (`void this.#log(…)` still logs) and rewritten — the law holds. The lane is red on `main`'s client ("Live
attach is not available for this terminal") and green here; its first version closed each app midway and the second
page was never served — four apps stay up to the end, as the other two-app lanes do.

**Gates at `a5491a2e`.** Cold typecheck 0 / 75 (none new); unit 1986 tests, 1985 pass, 0 fail, 1 skipped; root
`npm run check` clean; `npm run verify -- --only ended-words --out …` 1 / 1.

**Known.** The bar's reasons are English, as its other reasons are (`session.ts`: "Adapter not ready", …) — not this
ticket's. At 1440 with the Agent panel open the bar has room for about 110 characters: the first wording (157) was cut
inside the variable's name, the second (95) fits.

Left: nothing after the entry below.

### 2026-12-20 09:58 — deployed in 0.19.2 [Đ]

Merged `a0a069ab`, released `b0d11d37` (tag `v0.19.2`, pushed), deployed: shell `24c2b54cd42d`. The ended bar's words
(`HERDR_BIN_MISSING`, `session.ts:116`) are in one served chunk (`3bnzqq-4hr5-f.js`) and in none of 0.19.1's; the units
load the server half from the checkout at `b0d11d37`. Both units carry `HERDVIEW_HERDR_BIN` by their drop-ins, so the
words are not to be seen on this machine — they are for a bridge started without it. The whole record: the performance
spec's README, "Deployed, 2026-12-20".
