# Confluence UI catalog (vendored image)

- Upstream: https://github.com/cavaldos/TavrixUI at `76878b70c24581e98fbe53295d373f1c09a1547d`. The fetch tool copies every file under `src/catalog/code` byte-for-byte, including zero-byte placeholders, in all 268 catalog folders. The old confluenceUI `8dc811ad` image is superseded.
- `catalog.json` takes identity, description and workflow `status` from TavrixUI's `public/catalog/components.json` for every entry (not its UI status overrides). File paths are derived from the image on disk. `access` is an upstream flag, not source availability, license, or preview status.
- **75 Free items: MIT** per the upstream README and the registry's bundled Affect UI notice, retained as `AFFECTUI-LICENSE.txt` (Florian Höller / adfects). Keep the notice when copying Free code. Inter's font and separate notice are also retained.
- **193 Pro-labeled items:** 144 have TavrixUI local demos/reconstructions, not the original Affect UI Pro source. TavrixUI has no root LICENSE/COPYING file and states no license for this material; public visibility is not permission to redistribute. 49 lack source in TavrixUI (see [NOT-OBTAINED.md](NOT-OBTAINED.md)). Of the 144 nonempty Pro index.tsx files, 66 matched the previous image, 45 changed and 33 replaced empty placeholders (T3 migration measurement).
- Runtime previews are an app integration, not a modification of vendor files. `BROKEN.json` reports imports outside the supported module graph. Revenue Chat's captured hashed demo assets stay in the image, never in the bundle; App Directory's shims are preserved but not bundled. Project Flow's content.ts and the dashboard/card/chart/task-board sibling files and styles are included as published.

Run `node herdview/vendor/tools/fetch-confluence.mjs` from the checkout after installing Herdview's existing dependencies. Re-pin only after reviewing license, identity, and migration facts. The tool does not delete leftovers. Leftover code files: none.

`SOURCE-MANIFEST.sha256` hashes every file in this image except itself.
