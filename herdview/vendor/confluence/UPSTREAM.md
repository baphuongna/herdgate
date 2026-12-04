# Confluence UI catalog (vendored image)

- Catalog: the 268-item Confluence UI catalog (`components` 162, `screens` 51, `blocks` 16, `illustrations` 31,
  `motion` 8; 75 `free`, 193 `pro`) — the same catalog is published by cavaldos/confluenceUI and cavaldos/TavrixUI.
- **Free source (75 items, 259 files):** repo https://github.com/cavaldos/TavrixUI, commit `76878b70c24581e98fbe53295d373f1c09a1547d`
  (main, 2026-12-03T15:14:45Z, "fix: deploy with Next.js framework preset"). Public manifest `public/catalog/components.json`, code at `src/catalog/code/<section>/<id>/`.
  Copied byte-for-byte from a shallow clone at that commit by `vendor/tools/fetch-confluence.mjs` (User-Agent
  `herdview-vendor-check (+https://github.com/bom0792/herdgate)`); `diff -rq` against the clone is empty. It replaces the image of the same 75 items taken from
  cavaldos/confluenceUI `8dc811ad7dc73df8fa9424ec81f3e582664f3782` (2026-11-29): measured 2026-12-04 before the overwrite — 110 files identical, 40 files changed
  (small edits), 109 files added (`demo.tsx`, `demo.css`, `icons.tsx`), 0 files removed, 0 files left from `8dc811ad`.
- **Pro source (193 items, 296 files):** unchanged — still the image of cavaldos/confluenceUI
  `8dc811ad7dc73df8fa9424ec81f3e582664f3782`: reconstructed from Affect UI's public demo bundles, **no license**; 82 are 0-byte placeholders
  (51 screens, 14 blocks, 13 illustrations, 4 motion) that are empty on the upstream repo too. TavrixUI does not
  distribute Pro source ("Pro entries link to their upstream pages; their source is not distributed here") — see NOT-OBTAINED.md.
- **License of the Free items: MIT, copyright the upstream author** (Florian Höller / adfects, https://github.com/flohoeller/affectui).
  The TavrixUI repository itself has **no LICENSE/COPYING file at its root** (`git ls-files` at the pinned commit) and
  `package.json` has no `license` field; the MIT text that covers the Free
  code is `public/catalog/AFFECTUI-LICENSE.txt`, copied here as `AFFECTUI-LICENSE.txt` ("MIT License" / "Copyright (c) 2026 Florian Höller
  (adfects)" / "Permission is hereby granted, free of charge, …"). It applies because:
  1. the shadcn registry route (`src/app/r/[file]/route.ts`, `licensePath`) packs that notice into every Free item;
  2. 69/75 `index.tsx` and 70/75 `index.css` open with a header that cites
     it ("Adapted|Copied from Affect UI (<file>), MIT. See /catalog/AFFECTUI-LICENSE.txt."); `index.tsx` without the
     header: `popover`, `hover-card`, `otp-input`, `form-field`, `number-input`, `icon-button`;
  3. README: the "license MIT" badge and the License section ("Free items are adapted from an MIT-licensed registry;
     keep the MIT notice included with the source files"); the catalog docs: "Only Free items are available through the
     registry. They include the Affect UI MIT license";
  4. the upstream https://github.com/flohoeller/affectui at `519c50e5` carries a `LICENSE` whose text is identical to the notice (MIT, same
     copyright line); its `components/`, `blocks/`, `illustrations/`, `motion/` are the files the headers name.
  109 demo/icon files (75 with a header citing the notice) sit outside the two files the registry
  ships and are covered by the README/registry statement only. `INTER-LICENSE.txt` + `inter.woff2`: the catalog's default
  UI font (`--aui-font` falls back to Inter), copied unchanged. Keep the notices with anything copied out.
- **2026-12-01:** the Pro sources were removed from this repository's history (`herdview` branch, rewritten from
  `fc68eea2` with `git filter-branch`, dropping `code/<section>/<id>/` of the 193 Pro items).
- **2026-12-03:** the operator reversed the removal: every Pro source is back in the branch and the manifest covers all
  tracked files. The app imports Free items only, and a deploy build ships no catalog chunk, so the Pro code lives in
  the repository, not in the product.
- **2026-12-04:** the operator chose "overwrite what is there": the Free items now come from TavrixUI `76878b70`
  (newer than confluenceUI `8dc811ad`, same catalog), and the duplicate `vendor/tavrix` library was removed.
  `catalog.json` keeps its schema (a list; `id, name, section, codePath, access, status, stylePath, description, sourceFiles`):
  the 75 Free entries got `description` (from the TavrixUI manifest, when present), `codePath`, `stylePath` and
  `sourceFiles` (as on disk); the 193 Pro entries are byte-identical to before. `status` is upstream's
  workflow bookkeeping, carried over from the `8dc811ad` entries (all `ready`) and not used by Herdview: at the pinned commit
  the TavrixUI manifest says 66 `ready`, 9 `pending` while its
  `.status-overrides.json` (what its own UI shows) says 1 `pending`, 74 `done`.

`SOURCE-MANIFEST.sha256` hashes every file below except itself (561 lines: 555 under `code/` plus the catalog, the two licences, the font and these two notices; sorted by byte order).
Nothing in this directory is edited except the notices and the manifest: changes belong to the app that imports it.

| Source in the clone | Image path | What |
| --- | --- | --- |
| `src/catalog/code/{components,blocks,illustrations,motion}/<id>/` | `code/` | the 75 Free items, every file (259); the 193 Pro folders are untouched |
| `public/catalog/components.json` | `catalog.json` (Free entries only) | `id`, `name`, `section`, `access`, `status`, `description`, `codePath`, `stylePath`, `sourceFiles` (paths are `/catalog/code/...`, served by the catalog site; read them as `code/...` here) |
| `public/catalog/AFFECTUI-LICENSE.txt` | `AFFECTUI-LICENSE.txt` | MIT notice of the Free items; keep it with anything copied out |
| `public/catalog/INTER-LICENSE.txt`, `inter.woff2` | same | the catalog's default UI font |

## What an item is

Every item is one folder: `index.tsx` (default export or named exports), `index.css`, and — for 57 of the 75
Free items — the upstream demo `demo.tsx` (47 with an `export default`, 10 with only a named
`<Name>Demo` export: `select`, `switch`, `text-field`, `tooltip`, `skeleton`, `spinner`, `tree-view`, `toggle-group`, `resizable`, `logo-marquee`), 51 with `demo.css`, `tree-view` with `icons.tsx`. The only import is `react`. There is no
animation library, no Radix, no icon package: an icon prop takes any `ReactNode` (Ovis's `lucide-react` works) or a Hugeicons icon
object, drawn inline.

- Markup uses semantic classes `ui-<4 letters>…` (`ui-bdgc__dot`) with `data-*` variants (`data-tone`, `data-size`, `data-status`); 38 Pro items also use Tailwind utility classes inline.
- CSS is Tailwind CSS v4: every declaration is wrapped `@apply [prop:value];`, keyframes sit in `@theme static {}`. Import the item's CSS after `@import "tailwindcss";`.
- 9 Free items import their own stylesheet from `index.tsx` (`import "./index.css";`: `badge`, `breadcrumb`, `card`, `checkbox`, `color-picker`, `date-picker`, `number-input`, `button`, `change-summary`) — the
  registry-file packaging; importing the CSS a second time is harmless (same module).
- `index.tsx` of every Free item imports no other item. Demos import a sibling Free item: `dialog → button`, `tooltip → icon-button`, `empty-state → button`.
- Colors are `var(--aui-<token>, <fallback>)`. The `--aui-*` tokens (`--aui-surface`, `--aui-subtle`, `--aui-border`, `--aui-ink`, `--aui-muted`, `--aui-primary`, `--aui-info|success|warning|danger[-soft]`, `--aui-radius[-sm|-lg]`, `--aui-font`, `--aui-font-mono`, `--aui-focus`, shadows) are **optional global overrides**: nothing defines them, each file carries its own fallback. Set them once on `:root` to re-theme the whole catalog (the integration point for Herdgate's palette).
- Dark mode is per file: `:where(.dark, [data-theme="dark"]) .ui-…` re-declares the local variables.

## Known integration notes

- `code/components/diff-timeline/index.tsx` (Pro) imports `@/components/landing-page` and `@/lib/plans`, two modules of the catalog site that are not in the image; patch that one file in the app that uses it.
- The catalog site's own sheets (`src/app/globals.css`, `catalog-styles.css`, `design-system/dsx.css`) are not copied: no component rule depends on them.
- Herdview's live preview (`scripts/catalog-vite.ts`) loads `demo.tsx` when an item has one, else a reviewed export of `index.tsx`; Herdview-owned fixtures live in `src/components/catalog/PreviewFixtures.tsx`.
- Items most relevant to a Herdr client (terminal grid, workspace tree, agent status, approvals): free `badge`, `button`, `icon-button`, `dialog`, `dropdown-menu`, `context-menu`, `tooltip`, `kbd`, `switch`, `skeleton`, `empty-state`; `command-menu` is Pro, as are `agent-fleet`, `agent-tree`, `agent-lanes`, `agent-inbox`, `agent-monitor`, `agent-recap`, `approval-gates`, `approval-card`, `decision-card`, `away-summary`, `context-window`, `chat-composer`, `thinking-state`, `toaster`, `usage-meter`. No item renders a terminal.

## Re-pin

Change `PIN_SHA` in `herdview/vendor/tools/fetch-confluence.mjs`, re-measure the hand-measured facts it embeds
(`MEASURED_SHA`), run `node herdview/vendor/tools/fetch-confluence.mjs`, and commit. The tool refreshes the 75
Free folders and their catalog entries only; the 193 Pro folders and entries are kept as they are in the repository
(there is no script that rebuilds them from the demo bundles), and the manifest is regenerated over every file in this
directory. Files that a newer upstream no longer ships are not deleted: the tool lists them here — none today.
