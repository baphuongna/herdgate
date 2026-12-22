# 0003. Power Tools is vendored under herdapp/ and installed by `herdgate mods`, not by a package manager

Status: superseded by [0006](0006-herdgate-mods-fork.md) (2026-12-22). Accepted 2026-12-18 (commits `0de22e00`, `00dd39e7`; the owner's word was "commit"). Spec: `docs/specs/2026-12-18-herdr-powertools/`.

herdgate carries a copy of [stefanoginella/herdr-powertools](https://github.com/stefanoginella/herdr-powertools)
(22 Herdr app mods) at `herdapp/` and installs from that copy with its own `herdgate mods`, because the mods needed
changes upstream does not have (Pi as a usage source, Oracle as an engine, `spotify-mini` gone) and because the
install has to work on a machine that has nothing but Herdr and herdgate. A package manager would fetch upstream's
tree, which cannot carry those changes; a submodule would make every herdgate checkout depend on a second remote
and a second history.

## Considered options

- **A git submodule, or a dependency on `herdr-powertools`.** Rejected: the tree has local changes (Q4–Q6) that a
  pointer at upstream cannot express, and `npm install` would still leave the user to run upstream's installer.
- **Upstream's own path: a clone plus the community `herdr-pkg` manager, or `docs/sync-mods.py`.** Rejected: one more
  tool to install first, from a clone; it does not know herdgate's additions or the herdgate panel's layout.
- **A herdgate-specific mod runtime (mods loaded by the publisher instead of by Herdr).** Rejected (Q2): the mods
  stay on Herdr's official app-mod surface, so upstream's tests, docs and `herdr-app check` keep applying to them.
- **Not shipping the mods, only documenting how to get Power Tools.** Rejected: the owner asked for them in herdgate.

## Consequences

- Upstream moves; the copy does not. A sync is a diff against the pinned commit in `mods.manifest.json` (`ref`),
  then the suite, `docs/check-shared.py` and `docs/gallery.py --check` on the copy.
- About 3.9 MB of runtime files ship in every npm package (1612 files; 1280 of them one icon set), plus the 36
  feature pages. Tests, editor stubs and images stay out (`package.json` `files`, with three negations).
- The npm package carries `bin/herdgate.mjs` and `herdapp/`; the host ZIP (`scripts/build-host-bundle.sh`) carries
  neither, so `herdgate mods` exists in the npm package and in a checkout only (ticket 11).
- What the command will not do, so that nobody "fixes" it: the install unit is a package, never a single mod;
  Herdr's own mods (`installed.json`) are never changed or removed; a keys binding that is set is never overridden;
  a mod that cannot load on the installed Herdr is installed and reported, not refused.
