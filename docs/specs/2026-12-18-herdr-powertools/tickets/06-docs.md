# 06 — Docs per the repo's conventions

**Status:** done. **Wave:** 2. **Blocked by:** 05 (done). **Blocks:** nothing.

Spec: [README](../README.md) Q8. Result: report §7.7.

## What

The owner asked *"nó đã có đủ readme và các docs về nó chưa"*. The command had README, help and the report; it
lacked what every other feature here has, and the people on the npm package could not reach a single feature page.

## Acceptance

- [x] A spec entry with the owner's requests, the Q-numbered decisions and the frontier (this folder), one file per
      ticket with status, acceptance and closing notes.
- [x] [ADR 0003](../../../adr/0003-herdr-powertools-vendored-under-herdapp.md): vendored, installed by `herdgate mods`,
      never by a package manager.
- [x] `GLOSSARY.md`: Herdr home, mod, mod package, layout, Power Tools, Herdr's own mod.
- [x] Each package's feature page in `mods.manifest.json` (`docs`, `docsUrl`); the pages ship (`herdapp/docs/*.md`,
      `docs/agents/*.md`, no images: 36 files, +0.6 MB); `herdgate mods docs <name>` prints the page here and
      upstream; the live list and the table name the page.
- [x] `herdapp/README.md` says how to install from herdgate; `dist-readme.md` says the host ZIP has neither the CLI
      nor the Power Tools mods and points at the npm package.
- [x] Tests: every package names a page that exists; the rendered list shows it; `mods docs` output.

## Comments

**Closing commit:** the docs commit after `00dd39e7` (this folder, ADR 0003, GLOSSARY, the research report); the shipped pages and `herdgate mods docs` are in `00dd39e7`.
