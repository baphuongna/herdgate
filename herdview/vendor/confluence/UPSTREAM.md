# Confluence UI catalog (vendored image)

- Repository: https://github.com/cavaldos/confluenceUI
- Commit: `8dc811ad7dc73df8fa9424ec81f3e582664f3782` (2026-11-29, "phrase 5")
- Upstream of the catalog: https://github.com/flohoeller/affectui (MIT, Florian Höller) for the 75
  Free items; the 193 Pro items are reconstructed from Affect UI's public demo bundles and carry no
  license.
- **2026-12-03:** the operator chose to commit the Pro sources to this (public) repository anyway,
  accepting the no-license status — see the note below. Of the 193 Pro items, 111 have content; 82
  (all 51 screens, 14 blocks, 13 illustrations, 4 motion) are 0-byte placeholders that are empty on
  the upstream repo too.
- **2026-12-01:** the Pro sources were removed from this repository's history (`herdview` branch,
  rewritten from `fc68eea2` with `git filter-branch`, dropping `code/<section>/<id>/` of the 193 Pro
  items) and are listed in `herdview/.gitignore`, so they cannot be committed again. `catalog.json` is
  unchanged: the dev catalog still lists the Pro items, as *no source*. A local-only copy of the full
  image may live on the operator's machine (`~/.cache/herdview-vendor/confluence-full/`) so the dev
  catalog can still preview them there; it is never built into a deploy (the operator build has no
  catalog chunk, and the app imports Free items only).
- **2026-12-03:** the operator reversed the removal above: every Pro source is back in the branch,
  the 193 `herdview/.gitignore` entries were deleted, and the manifest was regenerated over all
  tracked files. The app still imports Free items only, and a deploy build still ships no catalog
  chunk, so the Pro code lives in the repository, not in the product.

Copied byte-for-byte with `rsync -a` from a shallow clone; `diff -rq` against the clone is empty.
`SOURCE-MANIFEST.sha256` hashes every tracked file below except itself (451 lines: all 268 items —
75 Free, 193 Pro including the 82 empty upstream placeholders — plus licences, font, manifest and
this notice). Nothing in this
directory is edited except this notice and the manifest: changes belong to the app that imports it.

| Source in the clone | Image path | What |
| --- | --- | --- |
| `src/catalog/code/{components,screens,blocks,illustrations,motion}/<id>/` | `code/` | all 268 items tracked (446 files): 75 Free (150 files) and 193 Pro (296 files, of which 82 are 0-byte upstream placeholders — empty on the source repo too) |
| `public/catalog/components.json` | `catalog.json` | the manifest: `id`, `name`, `section`, `access` (`free` 75 / `pro` 193), `status`, `description`, `codePath`, `stylePath`, `sourceFiles` (paths are `/catalog/code/...`, served by the catalog site; read them as `code/...` here) |
| `public/catalog/AFFECTUI-LICENSE.txt` | `AFFECTUI-LICENSE.txt` | MIT notice of the Free items; keep it with anything copied out |
| `public/catalog/INTER-LICENSE.txt`, `inter.woff2` | same | the catalog's default UI font (`--aui-font` falls back to Inter) |

## What an item is

Every item is one folder: `index.tsx` (default export or named exports), often `index.css`, sometimes
`demo.tsx`, `demo-*.tsx` or a data/icon file the demo needs. The only import is `react`. There is no
animation library, no Radix, no icon package: an icon prop takes any `ReactNode` (Ovis's
`lucide-react` works) or a Hugeicons icon object, drawn inline.

- Markup uses semantic classes `ui-<4 letters>…` (`ui-bdgc__dot`) with `data-*` variants
  (`data-tone`, `data-size`, `data-status`); 38 Pro items also use Tailwind utility classes inline.
- CSS is Tailwind CSS v4: every declaration is wrapped `@apply [prop:value];`, keyframes sit in
  `@theme static {}`. Import the item's CSS after `@import "tailwindcss";`.
- Colors are `var(--aui-<token>, <fallback>)`. The `--aui-*` tokens (`--aui-surface`, `--aui-subtle`,
  `--aui-border`, `--aui-ink`, `--aui-muted`, `--aui-primary`, `--aui-info|success|warning|danger[-soft]`,
  `--aui-radius[-sm|-lg]`, `--aui-font`, `--aui-font-mono`, `--aui-focus`, shadows) are **optional global
  overrides**: nothing defines them, each file carries its own fallback. Set them once on `:root` to
  re-theme the whole catalog (the integration point for Herdgate's palette).
- Dark mode is per file: `:where(.dark, [data-theme="dark"]) .ui-…` re-declares the local variables.

## Known integration notes

- `code/components/diff-timeline/index.tsx` imports `@/components/landing-page` and `@/lib/plans`,
  two modules of the catalog site that are not in the image; patch that one file in the app that uses it.
- The catalog site's own sheets (`src/app/globals.css`, `catalog-styles.css`, `design-system/dsx.css`)
  are not copied: no component rule depends on them.
- Items most relevant to a Herdr client (terminal grid, workspace tree, agent status, approvals):
  free `badge`, `button`, `icon-button`, `dialog`, `dropdown-menu`, `context-menu`, `tooltip`, `kbd`,
  `switch`, `skeleton`, `empty-state`, `command-menu` is Pro, as are `agent-fleet`, `agent-tree`,
  `agent-lanes`, `agent-inbox`, `agent-monitor`, `agent-recap`, `approval-gates`, `approval-card`,
  `decision-card`, `away-summary`, `context-window`, `chat-composer`, `thinking-state`, `toaster`,
  `usage-meter`. No item renders a terminal.

## Re-pin

Refresh the clone at the commit above (or a new one), re-run the `rsync -a` of `src/catalog/code/`
and the four files from `public/catalog/`, regenerate the manifest from this directory over the
tracked files only (`git ls-files -z . | grep -zv 'SOURCE-MANIFEST.sha256$' | sort -z | xargs -0 sha256sum`,
paths written as `./<rel>`), commit the Pro folders too (the operator's standing 2026-12-03 decision),
and update the commit line at the top.
