# 0005. Plugins stay plain `.mjs`; the TypeScript is compiled before it ships

Status: accepted (the owner's word of 2026-12-20, "làm luôn theo đề xuất"; spec
`docs/specs/2026-12-20-architecture-review/`, ticket 06)

## Context

Three kinds of code go into the package. The plugins (`plugin/server`, `plugin/agents`, `plugin/mirror`)
are loaded by Herdr, which runs `node server/index.mjs` on them. The `herdgate` command and the Windows
installer are `.mjs`. The Gate, the standalone host and Herdview v2's server are TypeScript. Node 22.18
and later run TypeScript by stripping types, so for a while an install ran the sources: `cloud serve` did
until 0.15.0, and the standalone Mobile TUI publisher still does from a pinned 0.21.0
(`herdgate-mobile-tui-control.service`). Two things ended that for the cloud: a clean tree had no
compiled cloud to run (C34), and Node refuses to strip types under `node_modules`
(`ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING`, which `test/npm-pack-boot.test.ts` asserts never happens).

## Decision

- A plugin is plain JavaScript with no build step, self-contained in its folder, depending on `ws` alone.
  What types it offers are hand-written `.d.mts` files beside it.
- Everything else that is TypeScript is compiled before it ships — one compiled runtime per entry:
  `dist/cloud-runtime` for the Gate, `dist/host-runtime` for the standalone host, `dist/view-v2` for
  Herdview v2's server. The package ships no `.ts` file and no tsconfig.
- In a checkout the sources still run directly (`npm start`, `npm run host`, `npm run mobile-tui`). That
  is what the type stripping is for.

## Why

- Herdr loads a plugin by path, and `herdgate setup-host` copies the folder into the Herdr home. A plugin
  that needed a compile step, or a file outside its folder, would break the install — as it did at 0.9.39,
  when a plugin imported `experiments/` and the publisher crashed at load (`test/release-shape.test.ts`).
- Running sources in production tied what a machine runs to a checkout and to Node's type stripping. A
  compiled file has bytes a release can hash and `herdgate release prove` can compare.

## Considered options

- **Compile the plugins too**: a toolchain inside every Herdr home, to gain types on 23k lines. The
  hand-written `.d.mts` files are the smaller price.
- **Keep shipping the sources and run them everywhere**: what 0.21.0 and earlier did for the host.

## Consequences

- A new TypeScript entry needs a tsconfig and a line in the release build, or it ships as source that
  nothing can run.
- The operator window (`herdview_v2/server/operator-main.ts`) is not compiled yet and runs from a
  checkout; ticket 09 of the spec above is that step.
