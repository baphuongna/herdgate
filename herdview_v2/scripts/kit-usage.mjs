#!/usr/bin/env node
/**
 * K5 / K12 kit-usage gate (ticket 08): measures, per view, the kit components (and blocks),
 * kit wrappers (`@/components/kit`), forked `app-shell` usage (`@/screens/app-shell`), and
 * hand-written lines across the 7 Sketch-A views:
 *   Workbench, Needs you, Activity, Machines, Settings, First run, and the shell.
 *
 * Under K12, kit SaaS screens (`@tavrix/screens/*`) are NOT imported as views; the gate checks
 * component usage, the approved `app-shell` fork, zero SaaS screen imports, and hand-written
 * line ceilings. Thresholds are pinned from ticket 08's full run and enforced by
 * `test/kit-usage.test.ts` during `npm test`.
 *
 * Usage:
 *   node scripts/kit-usage.mjs           # print Markdown report
 *   node scripts/kit-usage.mjs --json    # print JSON report
 *   node scripts/kit-usage.mjs --check   # exit 1 if any threshold fails
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const DEFAULT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE_EXT = /\.(tsx?|css)$/;

/** Recursively collects matching source files under `relDir`, relative to `appRoot` using POSIX slashes. */
function walkRel(appRoot, relDir) {
  const full = join(appRoot, relDir);
  if (!existsSync(full)) return [];
  const out = [];
  for (const entry of readdirSync(full, { withFileTypes: true })) {
    const child = join(relDir, entry.name).replace(/\\/g, "/");
    if (entry.isDirectory()) out.push(...walkRel(appRoot, child));
    else if (SOURCE_EXT.test(entry.name)) out.push(child);
  }
  return out.sort();
}

function existingFiles(appRoot, files) {
  return files.filter((rel) => existsSync(join(appRoot, rel)) && statSync(join(appRoot, rel)).isFile());
}

/**
 * The 7 views named by ticket 08 (K5). Every app UI file under `src/components/{agents,explorer,
 * insights,machines,pane-tools,settings,shell,workbench}/` maps to exactly one view (checked by
 * `test/kit-usage.test.ts` so new files cannot slip outside the gate).
 * `src/screens/app-shell/` is the forked kit screen itself and is reported separately.
 */
const ACTIVITY_AGENT_PANELS = new Set([
  "src/components/agents/DiffProof.tsx",
  "src/components/agents/EvidencePanel.tsx",
  "src/components/agents/HandoffsPanel.tsx",
  "src/components/agents/ListSkeleton.tsx",
  "src/components/agents/ReleasePanel.tsx",
  "src/components/agents/ReviewPanel.tsx",
  "src/components/agents/RunTimelinePanel.tsx",
  "src/components/agents/SubagentDetail.tsx",
  "src/components/agents/SubagentsPanel.tsx",
  "src/components/agents/useWorkerDetail.ts",
]);

export const VIEWS = [
  {
    id: "workbench",
    label: "Workbench",
    collect(appRoot) {
      return [
        ...existingFiles(appRoot, ["src/app/page.tsx", "src/app/w/page.tsx"]),
        ...walkRel(appRoot, "src/components/workbench").filter((f) => f !== "src/components/workbench/FirstRunScreen.tsx"),
        ...walkRel(appRoot, "src/components/pane-tools"),
      ].sort();
    },
  },
  {
    id: "needs-you",
    label: "Needs you",
    collect(appRoot) {
      return [
        ...existingFiles(appRoot, ["src/app/needs-you/page.tsx", "src/app/agents/page.tsx"]),
        ...walkRel(appRoot, "src/components/agents").filter((f) => !ACTIVITY_AGENT_PANELS.has(f)),
      ].sort();
    },
  },
  {
    id: "activity",
    label: "Activity",
    collect(appRoot) {
      return [
        ...existingFiles(appRoot, ["src/app/activity/page.tsx", "src/app/insights/page.tsx"]),
        ...walkRel(appRoot, "src/components/insights"),
        ...walkRel(appRoot, "src/components/agents").filter((f) => ACTIVITY_AGENT_PANELS.has(f)),
      ].sort();
    },
  },
  {
    id: "machines",
    label: "Machines",
    collect(appRoot) {
      return [
        ...walkRel(appRoot, "src/app/machines"),
        ...walkRel(appRoot, "src/components/machines"),
      ].sort();
    },
  },
  {
    id: "settings",
    label: "Settings",
    collect(appRoot) {
      return [
        ...existingFiles(appRoot, ["src/app/settings/page.tsx"]),
        ...walkRel(appRoot, "src/components/settings"),
      ].sort();
    },
  },
  {
    id: "first-run",
    label: "First run",
    collect(appRoot) {
      return existingFiles(appRoot, ["src/components/workbench/FirstRunScreen.tsx"]);
    },
  },
  {
    id: "shell",
    label: "Shell",
    collect(appRoot) {
      return [
        ...existingFiles(appRoot, ["src/app/layout.tsx", "src/ui/fleet/AppShell.tsx"]),
        ...walkRel(appRoot, "src/components/shell"),
        ...walkRel(appRoot, "src/components/explorer"),
      ].sort();
    },
  },
];

/** Directories under `src/components/` whose files must all belong to one of the 7 views above. */
export const VIEW_COMPONENT_DIRS = [
  "src/components/agents",
  "src/components/explorer",
  "src/components/insights",
  "src/components/machines",
  "src/components/pane-tools",
  "src/components/settings",
  "src/components/shell",
  "src/components/workbench",
];

/** Strip JS/TS comments without collapsing line numbers. */
function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, " "))
    .replace(/(^|[^:\\])\/\/[^\n]*/g, "$1");
}

function lineCount(source) {
  if (source.length === 0) return 0;
  return source.replace(/\n$/, "").split("\n").length;
}

/** Extract imported module specifiers and named value/type imports from a single TS/TSX file. */
export function parseImports(source) {
  const clean = stripComments(source);
  const found = [];
  // Static `import ... from "spec"` (including multi-line braces).
  const staticRe = /\bimport\s+(type\s+)?([\s\S]*?)\s+from\s+["']([^"']+)["']/g;
  for (const match of clean.matchAll(staticRe)) {
    const typeOnly = Boolean(match[1]);
    const clause = match[2] ?? "";
    const specifier = match[3] ?? "";
    const names = [];
    const braced = clause.match(/\{([\s\S]*?)\}/);
    if (braced) {
      for (const raw of braced[1].split(",")) {
        const part = raw.trim();
        if (!part) continue;
        const isTypeItem = /^type\s+/.test(part);
        const name = part.replace(/^type\s+/, "").split(/\s+as\s+/)[0]?.trim();
        if (name) names.push({ name, typeOnly: typeOnly || isTypeItem });
      }
    }
    found.push({ specifier, typeOnly, names });
  }
  // Dynamic `import("spec")`.
  const dynRe = /\bimport\(\s*["']([^"']+)["']\s*\)/g;
  for (const match of clean.matchAll(dynRe)) {
    found.push({ specifier: match[1] ?? "", typeOnly: false, names: [] });
  }
  return found;
}

function increment(map, key, by = 1) {
  map.set(key, (map.get(key) ?? 0) + by);
}

function mapToSortedObject(map) {
  return Object.fromEntries([...map.entries()].sort(([a], [b]) => a.localeCompare(b)));
}

function scanFiles(appRoot, relFiles) {
  const tavrixComponents = new Map();
  const tavrixBlocks = new Map();
  const tavrixScreens = new Map();
  const kitWrappers = new Map();
  const appShell = new Map();
  let handWrittenLines = 0;

  for (const rel of relFiles) {
    const text = readFileSync(join(appRoot, rel), "utf8");
    handWrittenLines += lineCount(text);
    if (rel.endsWith(".css")) continue;
    for (const imp of parseImports(text)) {
      const spec = imp.specifier;
      if (spec.startsWith("@tavrix/components/")) {
        const name = spec.slice("@tavrix/components/".length);
        if (imp.typeOnly && imp.names.every((n) => n.typeOnly)) continue;
        increment(tavrixComponents, name);
      } else if (spec.startsWith("@tavrix/blocks/")) {
        const name = spec.slice("@tavrix/blocks/".length);
        increment(tavrixBlocks, name);
      } else if (spec.startsWith("@tavrix/screens/")) {
        const name = spec.slice("@tavrix/screens/".length);
        increment(tavrixScreens, name);
      } else if (spec === "@/components/kit" || spec.startsWith("@/components/kit/")) {
        const valueNames = imp.names.filter((n) => !n.typeOnly).map((n) => n.name);
        if (valueNames.length === 0 && !imp.typeOnly) {
          increment(kitWrappers, spec.slice("@/components/kit/".length) || "kit");
        } else {
          for (const name of valueNames) increment(kitWrappers, name);
        }
      } else if (spec === "@/screens/app-shell" || spec.startsWith("@/screens/app-shell/")) {
        const valueNames = imp.names.filter((n) => !n.typeOnly).map((n) => n.name);
        if (valueNames.length === 0 && !imp.typeOnly) {
          increment(appShell, "app-shell");
        } else {
          for (const name of valueNames) increment(appShell, name);
        }
      }
    }
  }

  const componentImports = [...tavrixComponents.values()].reduce((a, b) => a + b, 0);
  const blockImports = [...tavrixBlocks.values()].reduce((a, b) => a + b, 0);
  const kitWrapperImports = [...kitWrappers.values()].reduce((a, b) => a + b, 0);
  const appShellImports = [...appShell.values()].reduce((a, b) => a + b, 0);

  return {
    files: relFiles.length,
    handWrittenLines,
    tavrixComponents: mapToSortedObject(tavrixComponents),
    tavrixComponentCount: tavrixComponents.size,
    tavrixComponentImports: componentImports,
    tavrixBlocks: mapToSortedObject(tavrixBlocks),
    tavrixBlockCount: tavrixBlocks.size,
    tavrixBlockImports: blockImports,
    tavrixScreens: mapToSortedObject(tavrixScreens),
    tavrixScreenCount: tavrixScreens.size,
    kitWrappers: mapToSortedObject(kitWrappers),
    kitWrapperCount: kitWrappers.size,
    kitWrapperImports,
    appShell: mapToSortedObject(appShell),
    appShellSymbolCount: appShell.size,
    appShellImports,
    usesForkedAppShell: appShellImports > 0,
  };
}

/** Scans all 7 views, the kit wrappers folder, and the forked app-shell under `appRoot`. */
export function scanKitUsage(appRoot = DEFAULT_ROOT) {
  const views = VIEWS.map((view) => ({
    id: view.id,
    label: view.label,
    ...scanFiles(appRoot, view.collect(appRoot)),
  }));

  const kitWrapperFiles = walkRel(appRoot, "src/components/kit");
  const kitWrapperLayer = scanFiles(appRoot, kitWrapperFiles);

  const screensDir = join(appRoot, "src/screens");
  const forkedScreenDirs = existsSync(screensDir)
    ? readdirSync(screensDir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort()
    : [];
  const appShellFiles = walkRel(appRoot, "src/screens/app-shell");
  const forkedAppShell = {
    dirs: forkedScreenDirs,
    ...scanFiles(appRoot, appShellFiles),
  };

  // Distinct Tavrix base components reached across the 7 views + kit wrappers + forked app-shell.
  const allComponents = new Map();
  const allBlocks = new Map();
  const allScreens = new Map();
  for (const part of [...views, kitWrapperLayer, forkedAppShell]) {
    for (const [k, v] of Object.entries(part.tavrixComponents)) increment(allComponents, k, v);
    for (const [k, v] of Object.entries(part.tavrixBlocks)) increment(allBlocks, k, v);
    for (const [k, v] of Object.entries(part.tavrixScreens)) increment(allScreens, k, v);
  }

  const totalHandWrittenLines = views.reduce((sum, v) => sum + v.handWrittenLines, 0);
  const totalViewFiles = views.reduce((sum, v) => sum + v.files, 0);
  const totalViewComponentImports = views.reduce((sum, v) => sum + v.tavrixComponentImports, 0);
  const totalViewKitWrapperImports = views.reduce((sum, v) => sum + v.kitWrapperImports, 0);
  const totalViewAppShellImports = views.reduce((sum, v) => sum + v.appShellImports, 0);

  // Verify coverage of VIEW_COMPONENT_DIRS (every component file belongs to a view).
  const assigned = new Set(VIEWS.flatMap((v) => v.collect(appRoot)));
  const unassigned = VIEW_COMPONENT_DIRS.flatMap((dir) => walkRel(appRoot, dir)).filter((f) => !assigned.has(f));

  return {
    views,
    kitWrapperLayer,
    forkedAppShell,
    unassigned,
    totals: {
      viewFiles: totalViewFiles,
      handWrittenLines: totalHandWrittenLines,
      distinctTavrixComponents: allComponents.size,
      tavrixComponents: mapToSortedObject(allComponents),
      distinctTavrixBlocks: allBlocks.size,
      tavrixBlocks: mapToSortedObject(allBlocks),
      distinctTavrixScreens: allScreens.size,
      tavrixScreens: mapToSortedObject(allScreens),
      viewComponentImports: totalViewComponentImports,
      viewKitWrapperImports: totalViewKitWrapperImports,
      viewAppShellImports: totalViewAppShellImports,
    },
  };
}

/**
 * Thresholds set from ticket 08's full run (K5 + K12).
 * - Floors (`minTavrixComponents`, `minKitImports`) are exact measured floors: dropping kit usage fails.
 * - Ceilings (`maxLines`) allow ~5% headroom (rounded up to the nearest 50) for small bugfixes while
 *   catching hand-written bloat.
 * - K12: `maxTavrixScreens: 0` and `allowedForkedScreens: ["app-shell"]`.
 * - Follow-up 08b adjustments:
 *   - `minDistinctTavrixComponents` 25 -> 22 after trimming unused demo views in forked `app-shell`
 *     (`filter-menu`, `popover`, `spinner` were dead imports only used by trimmed demo helpers).
 *   - `needs-you` raised to `minTavrixComponents: 3` (`text-field` added), `minKitImports: 6`, and
 *     `maxLines: 750` (measured 695) after restoring per-card `Reply…` input and `Later` parking.
 * - Kit-first ticket 16 (owner chose sidebar sketch B): `shell` `maxLines` 2900 -> 3200 (measured 3033):
 *   two-line pane rows, a lone pane as one row, state words with ages, machine summary, a branch cache.
 * - Kit-first ticket 17 (Settings as one long page): `settings` `maxLines` 1550 -> 1700 (measured 1609): a sticky
 *   index with scroll-spy, a phone chip row, section headings, and two-column rows so controls line up.
 * - Kit-first ticket 18 (the Chat view over the pane's real session file): `workbench` `maxLines` 5300 -> 5650
 *   (measured 5525): `ChatTranscript` (prose, bubbles, foldable tool rows), `use-transcript` (read, follow the
 *   agent settling, poll while a tool runs), the view's two-source body. The protocol and adapter are outside
 *   `src/components` and count in the total only.
 * - Kit-first ticket 18, images (a `Read` of a screenshot is a tool row with an image, served in chunks by id):
 *   `workbench` `maxLines` 5650 -> 5950 (measured 5654; +5%, rounded up to 50): `TranscriptImages` (chips,
 *   thumbnails, a lightbox) in `ChatTranscript`, `imageOf` in `use-transcript` (object URLs, revoked on unmount).
 *   No new dependency: one icon copied into the kit's stroke set. Total 16150 -> 16450 by the same 300.
 * - Kit-first ticket 19 (Batch 1 — reconnect unwired v1 features & ready APIs):
 *   - `activity` `maxLines` 2050 -> 2450 (measured 2326; `minTavrixComponents` 10 -> 11): RunTimelinePanel,
 *     SubagentDetail `agents.read` screen snapshot, ReviewPanel request detail Dialog, LoopStatusCard, WorthALook.
 *   - `settings` `maxLines` 1700 -> 1900 (measured 1775): BindingRecorder, Wake lock switch, PWA InstallRow.
 *   - `shell` `maxLines` 3200 -> 3500 (measured 3325): ExpiryBanner, useNotifier + wake-lock mount, sidebar
 *     row context/⋯ menu + filter + close space/pane ConfirmGate + compact status strip, NewDialog worktree.
 *   - `maxTotalHandWrittenLines` 16450 -> 18050 (measured 17147; +5% rounded up to 50).
 * - Kit-first ticket 20 (Batch 2 — Git stashes/merge/worktrees/PR links + Files mkdir/rename/delete/search/editor):
 *   - `workbench` `maxLines` 5950 -> 6750 (measured 6403; +5% rounded up to 50): GitStashes tab, branch merge gate,
 *     worktree create/remove, PR external links, Files mkdir/rename/delete/repo-search, editor line-number gutter +
 *     in-file find + Tab indent + open-file tab strip.
 *   - `maxTotalHandWrittenLines` 18050 -> 18650 (measured 17730; +5% rounded up to 50).
 * - Kit-first ticket 21 (Batch 3 — agent control from the web + two-host split):
 *   - `needs-you` `maxLines` 750 -> 1300 (measured 1144; `minTavrixComponents` 3 -> 7): DelegateDialog (workflow from a
 *     pane), WorkerResults (results/reply, verdict, verify, diff/log, recall), Done/Idle lanes + lane
 *     filter + search. `workbench` `maxLines` 6750 -> 6900 (measured 6546): TwoHostSplit.
 *   - `maxTotalHandWrittenLines` 18650 -> 19300 (measured 18311; approved by owner).
 * - Kit-first ticket 22 (VS Code right sidebar + Level 2 CodeMirror editor + Diff/Preview tabs):
 *   - `workbench` `maxLines` 6900 -> 8250 (measured 7836; +5% rounded up to 50): RightSidePanel
 *     (Agent | Files | Git dock in AppShell's right slot), lazy-loaded CodeMirrorEditor (syntax
 *     highlighting, search/replace, fold/wrap/status bar), FilePreview (image/markdown/binary),
 *     DiffTabView (unified & split file/commit diff tabs).
 *   - `maxTotalHandWrittenLines` 19300 -> 20650 (measured 19669; +5% rounded up to 50).
 * - herdgate-teams ticket 07 (teams UI, sketch B):
 *   - `workbench` `maxLines` 8250 -> 8700 (measured 8257): TeamBoardStrip (the team line, member chips, the
 *     member table on demand) and TeamThreadView (Thread as a third pane mode: messages as data, the owner's
 *     inform/steer composer). `needs-you` `maxLines` 1300 -> 1400 (measured 1325): TeamNeedsYou (approvals with
 *     the pinned hash, escalated questions, lessons). The protocol, adapter and model are outside `src/components`.
 * - herdgate-teams merged with main (learn-07 attention): `needs-you` `maxLines` 1400 -> 1500 (measured 1418) and
 *   `shell` `maxLines` 3500 -> 3650 (measured 3544): the team cards and SUP tree rows beside main's finished cards
 *   and mute controls. `maxTotalHandWrittenLines` 20650 -> 22050 (measured 20982; +5% rounded up to 50).
 * - herdgate-teams ticket 08 C (Settings → Agents: the kinds herdgate agents may launch, per host): `settings`
 *   `maxLines` 1900 -> 2100 (measured 1991; +5% rounded up to 50). The protocol and adapter are outside `src/components`.
 * - learn-orca-paseo-4 ticket 05 (Quick commands under the key bar): `workbench` `maxLines` 8700 -> 9500 (measured
 *   9017 when raised, 9059 after review; +5% rounded up to 50): QuickRow (the chips), QuickNotice (Stop, the reason, dismiss) and QuickEditSheet
 *   (add, rename, move, delete). The runner, the tracker and the edit rules sit under `src/ui/quick`, outside
 *   `src/components`.
 */
export const THRESHOLDS = {
  maxTavrixScreens: 0,
  allowedForkedScreens: ["app-shell"],
  minDistinctTavrixComponents: 22,
  maxTotalHandWrittenLines: 22050,
  views: {
    workbench: { minTavrixComponents: 9, minKitImports: 76, maxLines: 9500 },
    "needs-you": { minTavrixComponents: 7, minKitImports: 6, maxLines: 1500 },
    activity: { minTavrixComponents: 11, minKitImports: 38, maxLines: 2450 },
    machines: { minTavrixComponents: 10, minKitImports: 49, maxLines: 2800 },
    settings: { minTavrixComponents: 11, minKitImports: 32, maxLines: 2100 },
    "first-run": { minTavrixComponents: 5, minKitImports: 6, maxLines: 550 },
    shell: { minTavrixComponents: 7, minKitImports: 49, maxLines: 3650 },
  },
};

/** Evaluates a `scanKitUsage()` report against `thresholds`; returns an array of violation strings (empty = pass). */
export function checkThresholds(report, thresholds = THRESHOLDS) {
  const failures = [];
  if (report.unassigned.length > 0) {
    failures.push(`unassigned view files: ${report.unassigned.join(", ")}`);
  }
  if (report.totals.distinctTavrixScreens > thresholds.maxTavrixScreens) {
    failures.push(`K12 violated: @tavrix/screens/* imported (${Object.keys(report.totals.tavrixScreens).join(", ")})`);
  }
  const extraForks = report.forkedAppShell.dirs.filter((d) => !thresholds.allowedForkedScreens.includes(d));
  if (extraForks.length > 0 || !report.forkedAppShell.dirs.includes("app-shell")) {
    failures.push(`K12 violated: src/screens dirs=${JSON.stringify(report.forkedAppShell.dirs)} (expected ${JSON.stringify(thresholds.allowedForkedScreens)})`);
  }
  if (report.totals.distinctTavrixComponents < thresholds.minDistinctTavrixComponents) {
    failures.push(`distinct @tavrix/components/* dropped to ${report.totals.distinctTavrixComponents} (min ${thresholds.minDistinctTavrixComponents})`);
  }
  if (report.totals.handWrittenLines > thresholds.maxTotalHandWrittenLines) {
    failures.push(`total hand-written lines grew to ${report.totals.handWrittenLines} (max ${thresholds.maxTotalHandWrittenLines})`);
  }
  for (const view of report.views) {
    const rule = thresholds.views[view.id];
    if (!rule) {
      failures.push(`missing threshold for view "${view.id}"`);
      continue;
    }
    if (view.tavrixScreenCount > 0) {
      failures.push(`${view.id}: imports @tavrix/screens/* (${Object.keys(view.tavrixScreens).join(", ")})`);
    }
    if (view.tavrixComponentCount < rule.minTavrixComponents) {
      failures.push(`${view.id}: @tavrix/components/* count ${view.tavrixComponentCount} < min ${rule.minTavrixComponents}`);
    }
    const totalKitImports = view.tavrixComponentImports + view.tavrixBlockImports + view.kitWrapperImports + view.appShellImports;
    if (totalKitImports < rule.minKitImports) {
      failures.push(`${view.id}: total kit imports ${totalKitImports} < min ${rule.minKitImports}`);
    }
    if (view.handWrittenLines > rule.maxLines) {
      failures.push(`${view.id}: hand-written lines ${view.handWrittenLines} > max ${rule.maxLines}`);
    }
  }
  return failures;
}

export function formatReport(report) {
  const lines = [];
  lines.push("# Herdview v2 kit usage (K5 / K12)");
  lines.push("");
  lines.push("| View | Files | `@tavrix/components/*` (unique / imports) | Blocks | `@/components/kit` imports | Forked `app-shell` imports | Hand-written lines |");
  lines.push("|---|---:|---:|---:|---:|---:|---:|");
  for (const v of report.views) {
    const comps = Object.keys(v.tavrixComponents).join(", ") || "—";
    lines.push(
      `| ${v.label} | ${v.files} | ${v.tavrixComponentCount} (${v.tavrixComponentImports}) — ${comps} | ${v.tavrixBlockCount} | ${v.kitWrapperImports} | ${v.appShellImports} | ${v.handWrittenLines} |`,
    );
  }
  lines.push("");
  lines.push(
    `**Totals (7 views):** ${report.totals.viewFiles} files, ${report.totals.handWrittenLines} hand-written lines; ` +
    `${report.totals.viewComponentImports} \`@tavrix/components/*\` imports, ${report.totals.viewKitWrapperImports} \`@/components/kit\` imports, ` +
    `${report.totals.viewAppShellImports} forked \`app-shell\` imports.`,
  );
  lines.push(
    `**Distinct kit items used (views + \`src/components/kit\` + forked \`app-shell\`):** ` +
    `${report.totals.distinctTavrixComponents} components (${Object.keys(report.totals.tavrixComponents).join(", ")}), ` +
    `${report.totals.distinctTavrixBlocks} blocks, ` +
    `${report.totals.distinctTavrixScreens} SaaS screens (K12: 0 expected).`,
  );
  lines.push(
    `**Forked \`app-shell\` (\`src/screens/app-shell/\`):** ${report.forkedAppShell.files} files, ` +
    `imports ${report.forkedAppShell.tavrixComponentCount} base components (${Object.keys(report.forkedAppShell.tavrixComponents).join(", ")}).`,
  );
  lines.push(
    `**Kit wrapper layer (\`src/components/kit/\`):** ${report.kitWrapperLayer.files} files, ${report.kitWrapperLayer.handWrittenLines} lines, ` +
    `adapts ${report.kitWrapperLayer.tavrixComponentCount} base components (${Object.keys(report.kitWrapperLayer.tavrixComponents).join(", ")}).`,
  );
  return lines.join("\n");
}

const isCli = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isCli) {
  const args = new Set(process.argv.slice(2));
  const report = scanKitUsage(DEFAULT_ROOT);
  const failures = checkThresholds(report);
  if (args.has("--json")) {
    console.log(JSON.stringify({ ...report, failures }, null, 2));
  } else {
    console.log(formatReport(report));
    if (failures.length > 0) {
      console.error("\nThreshold check FAILED:");
      for (const f of failures) console.error(`  - ${f}`);
    } else if (args.has("--check")) {
      console.log("\nThreshold check PASSED.");
    }
  }
  if (args.has("--check") && failures.length > 0) process.exit(1);
}
