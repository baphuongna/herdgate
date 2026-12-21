# Architecture review — the findings, and what was done about them

The whole of `main` was measured on 2026-12-20 (the owner asked for an assessment of the entire
architecture), and on the owner's word — "làm luôn theo đề xuất, chạy toàn bộ findings" — the ten proposals
of that report were turned into the tickets below. Measured facts carry **[Đ]**; the numbers are in
`evidence/measurements.log.txt`, taken at `main` @ `33473472` by the three scripts beside it
(`node docs/specs/2026-12-20-architecture-review/evidence/depgraph.mjs <checkout>` reproduces the graph).

## What was measured [Đ]

- One repository and one npm package, `@bom0792/herdgate`, carrying about 128k lines of hand-written code
  that is not test, vendor or `herdapp/`, for ten runtime products: the Gate and its SSH leg, three Herdr
  plugins (publisher, Agents, Mirror), the PWA and the admin page, Herdview v2 with its bridge and operator
  window, the CLI, the Windows installer and updater, the Herdr app mod with the vendored Power Tools, the
  `experiments/` tooling and the release tooling. 95k lines of tests stand beside it; 1.12M lines are
  vendored.
- The import graph over 822 modules has no unresolved import. `src` is layered one way
  (`main` → `gateway` → its eleven helpers → `protocol`); the plugins import nothing from `src` and depend
  on `ws` alone; `src/protocol/envelope.ts` is one contract with four consumers (cloud, agent SDK, host,
  the Herdview v2 client); Herdview v2's client code never imports its server code.
- The outliers: `startCloud` is 2,193 lines in one function (`src/cloud/gateway.ts:205–2397`);
  `src/web/app.js` is 4,686 lines in 156 functions; `plugin/agents/server/control.mjs` 3,218 lines;
  `plugin/server/index.mjs` dispatches 36 ops in an `if` chain. 85 of the root suite's test files read
  source text and 46 assert on it. 163 environment-variable names are the configuration surface; the
  package ships TypeScript sources and runs some of them by stripping types; `bin` and `windows` import
  each other. There is no CI and no git hook.
- On this machine the Herdview v2 units and two gate timers run code from the working checkout
  `/home/bom/source/herdgate` (another worker's branch); one unit, `herdgate-frontend.service`, has been
  failing since 2026-12-17 on a command removed on 2026-12-01.

## What is sound, and stays

The Gate binds loopback behind cloudflared and routes payloads without parsing them; identities are
separate (account, room, device, sign-in key, SSH key). `herdview_v2/adapter/core.ts` is a deep module
with two real backends and fakes; the newer CLI commands share one `run(args, env, console, { version })`
interface; the release set is audited before it is published.

## Two proposals revised after measuring

- **"Move `common.mjs` out of `plugin/server`" was wrong.** `setup-host` copies the whole `plugin/` folder
  into the Herdr home (`bin/herdgate.mjs:117`), so a plugin may not import from outside its own folder.
  The CLI's three imports from `plugin/server` stay; what gets fixed is the `bin ↔ windows` cycle
  (ticket 03). The two small wrappers in `src/host` (`ssh.ts`, `mobile-tui-core.mjs`) are deliberate
  adapters with a stated purpose in their first lines — they stay.
- **"Pin the Herdview v2 units to the 0.21.0 static build" is half possible.** `tsconfig.view.json`
  compiles `server/main.ts` only; the operator window is not in the package. Ticket 01 pins both units to
  a clean build of the tag instead, and ticket 09 proposes putting the operator into the package.
- **Ticket 04 shrank to what the measurement showed**: the PWA's 24 gate-leg op names are already runtime
  values in `src/protocol` (`FRAME_SHAPES`, `PAYLOAD_SHAPES`); the contract that exists nowhere is the
  publisher's device-channel ops, spelled as string literals on both sides. A generated browser module
  would not reach the plugin (self-contained, and the PWA cannot import it), so the fix is one named
  list in the plugin and a two-way contract test.

## Tickets

| # | Ticket | Wave |
| --- | --- | --- |
| 01 | [Production runs released code, not the working checkout](tickets/01-production-runs-released-code.md) | 0 |
| 02 | [`startCloud` gets internal seams](tickets/02-startcloud-gets-internal-seams.md) | 2 |
| 03 | [The CLI has one command interface, and `bin` no longer imports `windows`](tickets/03-one-command-interface.md) | 2 |
| 04 | [The device-channel ops have one list, and the PWA is checked against it](tickets/04-device-channel-op-contract.md) | 1 |
| 05 | [Configuration is listed in one place](tickets/05-configuration-listed-in-one-place.md) | 1 |
| 06 | [The package's shape is decided and recorded](tickets/06-package-shape.md) | 1 |
| 07 | [A gate that runs without being asked](tickets/07-a-gate-that-runs-by-itself.md) | 1 |
| 08 | [GLOSSARY for the whole system; README's numbers](tickets/08-glossary-and-readme-numbers.md) | 1 |
| 09 | [The operator window can run from the package](tickets/09-operator-window-from-the-package.md) | — |
| 10 | [Tests assert through the interface, not on the source text](tickets/10-tests-assert-through-the-interface.md) | 2 |

Code goes to one integration branch, `architecture-review`, from `main` @ `33473472`; merged when the
owner says so. Ticket 01 is work on this machine, not in the tree.

## Progress — 2026-12-21

On the owner's word of 2026-12-20 ("chạy toàn bộ findings"). The code is nine commits on the local branch
`architecture-review` (from `main` @ `33473472`), **not pushed, not merged** — the owner's word for that.
Branch tip `8e152378`: `npm run check` 0 errors; `npm test` 1,138 — 1,120 pass / 0 fail / 18 skipped.

| # | State | Where |
| --- | --- | --- |
| 01 | done, on this machine | both Herdview v2 units from a worktree of tag `v0.21.0`; gate backup/push from the pinned release; the failed frontend unit disabled; [`evidence/production-runs-released-code.log.txt`](evidence/production-runs-released-code.log.txt) |
| 02 | done | `5cf4a30e`, merged with origin/main's `47618038` (`ed16d888`); `startCloud` 111 lines of wiring, parts in named modules; the tunables one nested object (`tunables.ts`); the record in the ticket |
| 03 | done | `6e7ae982`, `a3ed4873`, `544b4d64` |
| 04 | done | `6694cd79` |
| 05 | done | `89ef9a2e` |
| 06 | done | `accabbdb` |
| 07 | done | `4b00645c`; the hook's duration in the ticket |
| 08 | done | `b50ae26e`; term anchors in the ticket |
| 09 | done | `cadee3bd`, released in 0.22.0 (`6536dbaa`); the operator unit on this machine runs the package since 12:17 — the record in the ticket |
| 10 | done | `8e152378`; counts and the rule in the ticket, the script in `evidence/test-on-source.mjs`; the PWA's browser harness `a6a9ffce` (runs where `FIREFOX_BIN` names a Firefox) |

What the owner decides next (afternoon of 2026-12-21): on the owner's word "làm 1 2 và 3" — `main` is pushed.
`d01ce3b8` is the branch merged (with origin/main's four commits inside it), then `f8482b3b` (a runner test that
waits for its detached child) and `6536dbaa`, the 0.22.0 bump. Gated by hand on `9c36e383` (root 1,154 — 1,135
pass, 0 fail; herdview_v2 1,997 — 1,981 pass, 0 fail) and again on `6536dbaa` (the same numbers). CI on `main` at
`d01ce3b8`: green in both jobs, the root job 6 min 39 s — the web-pairing file no longer waits out the runner.
**0.22.0 is published**, and the operator unit on this machine runs it from the package (ticket 09 done). Left
from this list: ticket 02 done on branch `startcloud-seams` (`5cf4a30e`), released on its own later; the
loopback unit (7475) and the gate units still run 0.21.0 and move on the owner's word.
