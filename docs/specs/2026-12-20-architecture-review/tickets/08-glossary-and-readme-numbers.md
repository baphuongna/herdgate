# 08 — GLOSSARY for the whole system; README's numbers

**Status:** done
**Wave:** 1
**Blocked by:** —
**Blocks:** —

`GLOSSARY.md` (37 lines) defines the teams feature and Herdr's mods only; the Gate, the room, the device,
the publisher, the scope, Herdview v2's bridge and backends have no entry. `README.md:57` says "test/ 93
files / 605 tests"; the tree has 137 files and the suite 1,121 tests.

- [x] `GLOSSARY.md` gains the system's language in the format of the domain-modeling skill: what each
      thing is, the words to avoid, no implementation detail; the existing two sections stay.
- [x] Every term is checked against the code it names (a file:line beside each new term in this ticket's
      closing comment).
- [x] README's test count no longer carries a number that drifts.

## Closing — 2026-12-21

Commit `b50ae26e`.

- `GLOSSARY.md`: 37 → 222 lines, in the domain-modeling skill's format (what each thing is, the words to
  avoid, no implementation detail); the two existing sections stayed.
- Each new term and the first line of the code that names it (the lookup is by the term's own identifier
  or phrase, in the file that owns it; several land on a file's header comment, which is where the code
  first says the word):

  Gate src/cloud/gateway.ts:9 · Account src/cloud/gateway.ts:6 · Admin page src/cloud/gateway.ts:201 · Host src/cloud/gateway.ts:8 ·
  Room src/protocol/envelope.ts:101 · Publisher plugin/server/index.mjs:31 · Agent leg src/cloud/gateway.ts:8 · Device leg
  src/cloud/gateway.ts:9 · Device secret src/web/devicekey.js:9 · Sign-in key src/cloud/gateway.ts:10 · Payload
  src/protocol/envelope.ts:6 · SSH leg src/cloud/gateway.ts:15 · TCP edge src/cloud/gateway.ts:129 · Tunnel
  src/cloud/gateway.ts:18 · Wake src/protocol/envelope.ts:88 · Device src/protocol/device.ts:2 · Scope
  src/protocol/envelope.ts:101 · Pairing code src/cloud/gateway.ts:5 · Pairing by phone src/web/app.js:355 · PWA
  src/web/app.js:3518 · Plugin plugin/herdr-plugin.toml:1 · Mirror plugin/mirror/server/index.mjs:2 · Herdgate Agents
  plugin/agents/server/index.mjs:19 · Worker plugin/agents/server/state.mjs:8 · Advisor/Committee/Handoff
  plugin/agents/server/control.mjs:19 · Receipt plugin/server/ops.mjs:24 · Herdview v2 herdview_v2/server/main.ts:4 ·
  Machine herdview_v2/src/lib/client/hosts.ts:12 · Fleet herdview_v2/src/ui/fleet/AppShell.tsx:4 · Bridge
  herdview_v2/server/bridge.ts:19 · Backend herdview_v2/adapter/types.ts:2 · Operator window herdview_v2/server/operator.ts:8 ·
  Release set scripts/build-release.sh:59 · Pinned release windows/install-cli.mjs:82 · Record bin/release-proof.mjs:2 ·
  Supervisor plugin/agents/server/supervisor.mjs:8 · Lead plugin/agents/server/team.mjs:8 · Peer plugin/agents/server/team.mjs:25 ·
  charter plugin/agents/server/charter.mjs:1 · int branch plugin/agents/server/team-git.mjs:57 · turn label
  plugin/agents/server/verify-proof.mjs:14 · approval plugin/agents/server/team.mjs:10 · lesson
  plugin/agents/server/memory.mjs:3 · handoff plugin/agents/server/handoffs.mjs:1 · watcher plugin/agents/server/watcher.mjs:2 ·
  Herdr home src/host/cli-context.mjs:24 · mod bin/mods.mjs:139 · Herdr's own mod bin/mods.mjs:334 · mod package bin/mods.mjs:104 ·
  Power Tools bin/mods.mjs:1 · layout bin/mods.mjs:25

- README's test count no longer carries a number: the sentence that said "93 files / 605 tests" (the
  suite was 137 files / 1,121 tests) now says how to run the suite and where the count is (the run).
- Root gate on the branch tip `8e152378`: `npm run check` 0 errors; `npm test` — 1,138 tests, 1,120 pass,
  0 fail, 18 skipped (690 s). On `main` at the release it was 1,121 / 1,104 / 17. The first full run
  of the branch (`a3ed4873`) had 2 red: `test/env-doc.test.ts` (the CLI's modules had moved under
  `src/host/`, so the names they read were filed under the wrong area — fixed in `544b4d64`) and one
  snapshot test in `agents-plugin.test.ts` that passes alone (106 / 106) and in the final run.
