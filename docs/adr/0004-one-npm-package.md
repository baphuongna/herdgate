# 0004. One npm package for everything herdgate puts on a machine

Status: accepted (the owner's word of 2026-12-20, "làm luôn theo đề xuất"; spec
`docs/specs/2026-12-20-architecture-review/`, ticket 06)

## Context

Herdgate puts ten things on a machine: the Gate and its SSH leg, the publisher, the Agents and Mirror
plugins, the PWA and the admin page, Herdview v2 with its bridge, the `herdgate` command, the Windows
installer and updater, the Herdr app mod with Herdgate Mods, and the release tooling. They could be several
packages in a workspace — a gate package, a host package, a Herdview package, one per plugin.

## Decision

One package, `@bom0792/herdgate`. Its interface is the `herdgate` command: `package.json` has no `main`
and no `exports`, because nothing imports the package as a library (`src/index.ts` is the repository's own
entry, which the bench uses).

## Why

- The install has to work on a machine that has nothing but Herdr and Node — ADR 0003 says the same of
  Herdgate Mods. One `npm i -g`, one version, one `herdgate update`. Several packages would need a rule for
  which version of which package goes with which, and herdgate does not want to own one.
- A Herdr plugin folder is copied whole into the Herdr home (`bin/herdgate.mjs:117`). A plugin cannot
  import from a package it does not contain, so separate packages would not split the plugins; they would
  only move files around them.
- The tarball is 15 MB, 64 MB unpacked at 0.21.0, two thirds of it Herdview v2's static pages. That is
  the price of one install. A package of its own for Herdview v2 was weighed on 2026-12-20 and declined.

## Considered options

- **A workspace** — `@bom0792/herdgate`, `@bom0792/herdview-v2`, …: a smaller install for a machine that
  does not want the UI, at the cost of a second fetch wherever the UI is wanted and an update that has to
  move several versions together.
- **A library entry** (`exports` for `src/index.ts`): one consumer would make that seam real. There is none.

## Consequences

- What the package carries is the `files` list in `package.json`, about sixty entries, and the release-shape
  tests read it. A new runtime goes in through that list and a test.
- Everything is versioned together: the three plugin manifests say the package's version, and npm's
  `version` script keeps them equal.
