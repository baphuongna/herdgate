# 03 — The CLI has one command interface, and `bin` no longer imports `windows`

**Status:** ready-for-agent
**Wave:** 2
**Blocked by:** —
**Blocks:** —

`bin/herdgate.mjs` dispatches about twenty commands three ways (an `if` chain in the file, a re-spawned
node on another file, and `import()` of a module with `run(args, env, console, { version })`); it imports
`windows/npm-update.mjs` and `windows/node-runtime.mjs`, and `windows/install-cli.mjs` imports
`bin/pi-skills.mjs` and `bin/skills.mjs`. A plugin folder is copied whole into the Herdr home
(`bin/herdgate.mjs:117`), so `plugin/server/common.mjs` stays where a plugin can reach it.

- [ ] `bin/skills.mjs`, `bin/skills.d.mts` and `bin/pi-skills.mjs` move to `src/host/` (where `view.mjs`,
      the other command module, already lives); `bin`, `windows`, `scripts/install-pi-skills.mjs` and the
      tests import them from there; `evidence/depgraph.mjs` shows no `bin ↔ windows` edge.
- [ ] Every command `bin/herdgate.mjs` handles in the file is a module with `run(args, env, console,
      { version })`, dispatched through one table; the help text is unchanged.
- [ ] Root suite 0 fail; `npm run check` 0 errors; the Windows staging tests (`windows-cli.test.ts`) green.

The two wrappers in `src/host` (`ssh.ts`, `mobile-tui-core.mjs`) stay: each says in its first lines why it
exists (one SSH policy for the host and the plugin; the Linux entry point of an adapter the Windows bundle
also carries).
