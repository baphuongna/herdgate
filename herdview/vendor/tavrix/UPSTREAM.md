# TavrixUI catalog (vendored image)

- Upstream: https://github.com/cavaldos/TavrixUI at `76878b70c24581e98fbe53295d373f1c09a1547d`. The fetch tool copies every file under `src/catalog/code` byte-for-byte, including zero-byte placeholders, in all 268 catalog folders.
- `catalog.json` takes identity, description and workflow `status` from TavrixUI's `public/catalog/components.json` for every entry (not its UI status overrides). File paths are derived from the image on disk. `access` is an upstream flag (`free` | `pro`), not source availability, license, or preview status; it is recorded as provenance only and Herdview shows no access mark.
- 75 items flagged `free` are MIT per the notice shipped by TavrixUI (`AFFECTUI-LICENSE.txt`).
- **193 items flagged `pro`:** 144 have TavrixUI local demos/reconstructions. TavrixUI's public pages never say Pro: every item is badged Free and the home page says Sponsor for these, but its manifest keeps the flag and its installable registry attaches the MIT notice only to the `free` items. TavrixUI has no root LICENSE/COPYING file and states no license for this material; public visibility is not permission to redistribute. 49 lack source in TavrixUI (see [NOT-OBTAINED.md](NOT-OBTAINED.md)).
- Runtime previews are an app integration, not a modification of vendor files. `BROKEN.json` reports imports outside the supported module graph. Revenue Chat's captured hashed demo assets stay in the image, never in the bundle; App Directory's shims are preserved but not bundled. Project Flow's content.ts and the dashboard/card/chart/task-board sibling files and styles are included as published.

Run `node herdview/vendor/tools/fetch-tavrix.mjs` from the checkout after installing Herdview's existing dependencies. Re-pin only after reviewing license, catalog identity, and source availability. The tool does not delete leftovers. Leftover code files: none.

`SOURCE-MANIFEST.sha256` hashes every file in this image except itself.
