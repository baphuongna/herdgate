# 03 — The CLI has one command interface, and `bin` no longer imports `windows`

**Status:** done
**Wave:** 2
**Blocked by:** —
**Blocks:** —

`bin/herdgate.mjs` dispatches about twenty commands three ways (an `if` chain in the file, a re-spawned
node on another file, and `import()` of a module with `run(args, env, console, { version })`); it imports
`windows/npm-update.mjs` and `windows/node-runtime.mjs`, and `windows/install-cli.mjs` imports
`bin/pi-skills.mjs` and `bin/skills.mjs`. A plugin folder is copied whole into the Herdr home
(`bin/herdgate.mjs:117`), so `plugin/server/common.mjs` stays where a plugin can reach it.

- [x] `bin/skills.mjs`, `bin/skills.d.mts` and `bin/pi-skills.mjs` move to `src/host/` (where `view.mjs`,
      the other command module, already lives); `bin`, `windows`, `scripts/install-pi-skills.mjs` and the
      tests import them from there; `evidence/depgraph.mjs` shows no `bin ↔ windows` edge.
- [x] Every command `bin/herdgate.mjs` handles in the file is a module with `run(args, env, console,
      { version })`, dispatched through one table; the help text is unchanged.
- [x] Root suite 0 fail; `npm run check` 0 errors; the Windows staging tests (`windows-cli.test.ts`) green.

The two wrappers in `src/host` (`ssh.ts`, `mobile-tui-core.mjs`) stay: each says in its first lines why it
exists (one SSH policy for the host and the plugin; the Linux entry point of an adapter the Windows bundle
also carries).

## Closing — 2026-12-21

Commits on `architecture-review`: `6e7ae982` (the skills modules move), `a3ed4873` (the table),
`544b4d64` (env-doc follows the move).

- `bin/skills.mjs`, `bin/skills.d.mts`, `bin/pi-skills.mjs` → `src/host/`; `bin/herdgate.mjs`,
  `bin/home-tui.mjs`, `windows/install-cli.mjs`, `scripts/install-pi-skills.mjs` and the tests import
  them from there. Measured on the way: `src/host/` is one level deeper than `bin/`, so the two paths
  the modules build from `import.meta.url` gained a `../`; and `windows/install-cli.mjs` `inputs()` staged
  `src/host/view.mjs` as one file — it now stages every `src/host/*.mjs`. Edges (`evidence/edges.mjs`):
  `windows -> bin` 0 (was 3), `bin -> windows` 2, `windows -> src/host` 3. At directory level
  `src/host <-> windows` remains (two Windows helpers the CLI commands import, the skills modules the
  installer imports); at file level there is no cycle, and there was none before either — the review's
  "cycle" was between the directories. Moving `npm-update.mjs` and `node-runtime.mjs` would change the
  Windows bundle's layout, which cannot be tested here.
- `bin/herdgate.mjs` is 29 lines: parse `argv`, find the entry, call it, print `herdgate: <message>` on a
  throw. Every command is a module under `src/host/` with `run(args, env, console, { version, entry,
  command })`, named in one table, `src/host/commands.mjs`, in the chain's former order (which is
  behaviour: `connect`, `pair` and the skills are answered before the pinned-Node re-run on an old
  Windows Node; `cloud serve` before `cloud`; a name no entry takes prints the help). The bodies moved
  verbatim (`cli-setup-host` 214 lines, `cli-connect` 211, `cli-publisher`, `cli-tui`, `cli-skills`,
  `cli-cloud`, `cli-agents`, `cli-windows-node`, and one-line modules for version / release / usage /
  mods); `cli-context.mjs` holds what they share; `cli-help.mjs` the help text.
- Root gate on the branch tip `8e152378`: `npm run check` 0 errors; `npm test` — 1,138 tests, 1,120 pass,
  0 fail, 18 skipped (690 s). On `main` at the release it was 1,121 / 1,104 / 17. The first full run
  of the branch (`a3ed4873`) had 2 red: `test/env-doc.test.ts` (the CLI's modules had moved under
  `src/host/`, so the names they read were filed under the wrong area — fixed in `544b4d64`) and one
  snapshot test in `agents-plugin.test.ts` that passes alone (106 / 106) and in the final run.
- `herdgate --help` is byte-identical to `main`'s (61 lines, `cmp`); the exit codes of `version`, a bare
  `herdgate` (0), an unknown name (1), `--version extra`, `pi-skills foo`, `skills status`, `cloud list`,
  `usage --pretty` are as before. `windows-cli.test.ts` 6 / 6.
