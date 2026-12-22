# 0006. Herdgate Mods is a fork owned by herdgate, not an upstream copy

Status: accepted (the owner's word of 2026-12-22, "fork thì làm làm lại hoàn chỉnh mới theo herdgate").
Supersedes [0003](0003-herdr-powertools-vendored-under-herdapp.md).

## Context

ADR 0003 vendored `stefanoginella/herdr-powertools` under `herdapp/` as a plain copy with its upstream
name, layout (`herdr-powertools`), settings mod (`powertools-settings`), shared keys (`powertools.*`),
cache paths and development scaffolding (upstream CI, hooks, gallery and sync scripts). herdgate
already changes the tree (Pi in Agent Usage, Oracle in Database Explorer, no `spotify-mini`), so
the upstream identity was misleading: the shipped product is herdgate's fork, not upstream's.

## Decision

- **The tree is herdgate's fork: Herdgate Mods.** All product identifiers use herdgate's name:
  layout `herdgate-mods`, settings package/mod `herdgate-settings`, shared keys `herdgate.features`
  and `herdgate.tasks`, cache `~/.cache/herdgate/codex-plans`, keys backup
  `keys.json.bak-herdgate`, and "Herdgate Settings" / "Herdgate Mods" in the UI and docs.
- **No upstream reference in product code, docs or manifest.** `mods.manifest.json` carries no
  `source`, `ref`, `refDate` or `docsUrl`; `herdgate mods` prints and lists only what is bundled.
- **Upstream repository scaffolding is removed** from `herdapp/`: CI, git hooks, contributor files,
  gallery, screenshots tooling, sync/install scripts and the upstream README/AGENTS/RECIPE are gone.
  The fork keeps the packages, layout, keys, feature pages, agent notes and `docs/check-shared.py`.
- **Licence and attribution stay.** `herdapp/LICENSE` (Apache-2.0) and `herdapp/NOTICE` remain, and
  `NOTICE` names the fork origin and keeps the upstream copyright and the Herdr-derived files list.
  Apache-2.0 requires retaining those notices; they are the only place the upstream repository is
  named in shipped files.
- Dated historical records (`docs/specs/2026-12-18-herdr-powertools/`,
  `docs/research/2026-12-18-herdr-powertools/`, ADR 0003) stay as history and are not rewritten.

## Consequences

- A user with an older install loses the old layout/keys names on upgrade: the layout is now
  `herdgate-mods`, settings are under `herdgate.*`, and the keys backup suffix changed. The install
  command copies the new layout and merges keys without overriding bindings already set.
- The mods feature has three actions: **install**, **update** and **remove** (`list` shows the
  status). `update` replaces each installed package whose copy or version differs from the bundle.
  Install and update merge keys, install the `herdgate-mods` layout when its mods are there and
  make it current in the running app (`layout.switch`) or in `shared.json`, so Herdr reloads and
  shows the mods without a restart or extra choice. Every mod's `mod.json` carries a `version`
  synced from `package.json`; `list` shows installed/not, new version, and bundled/installed
  versions.
- An apply is visible while it runs: a bar over the whole work (packages, layout, keys, checks), the
  step it is on, the row being worked on highlighted cyan, finished rows green and failed checks
  red, and the colours stay after the apply ends.
- Install and update also tidy the old names in the Herdr home (`powertools-settings` mod,
  `herdr-powertools` layout, `layouts.herdr-powertools` choices, `powertools.features`,
  `keys.json.bak-powertools`), migrating choices to the new names once their replacement is
  installed; Herdr's own mods are never touched.
- The `herdapp/` tree has no upstream remote or sync script: upstream changes are no longer pulled
  in mechanically. `herdapp/NOTICE` and `LICENSE` record what the fork is derived from.
- `herdgate mods list --json` no longer has `source` or `ref`; it carries `builtFor`, `home`, `herdr`,
  `layout` and the mods.
