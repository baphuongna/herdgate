// K5 / K12 kit-usage gate (ticket 08): enforces per-view kit component floors, zero kit SaaS screen
// imports, approved forked app-shell only, full component-directory coverage, and hand-written line ceilings.
import assert from "node:assert/strict";
import { dirname, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  THRESHOLDS,
  VIEWS,
  checkThresholds,
  formatReport,
  parseImports,
  scanKitUsage,
} from "../scripts/kit-usage.mjs";

const appRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

test("parseImports extracts value, mixed, multiline and dynamic imports while skipping comments", () => {
  const source = [
    '// import { Fake } from "@tavrix/screens/fake";',
    '/* import { AlsoFake } from "@tavrix/components/fake"; */',
    'import { Badge, type BadgeTone } from "@tavrix/components/badge";',
    'import type { DropdownMenuItem } from "@tavrix/components/dropdown-menu";',
    "import {",
    "  AppShell,",
    "  Icon,",
    '} from "@/screens/app-shell";',
    'const Lazy = () => import("@tavrix/blocks/kpi-board");',
  ].join("\n");

  const parsed = parseImports(source);
  assert.deepEqual(
    parsed.map((item) => item.specifier),
    ["@tavrix/components/badge", "@tavrix/components/dropdown-menu", "@/screens/app-shell", "@tavrix/blocks/kpi-board"],
  );
  assert.equal(parsed[0]!.typeOnly, false);
  assert.deepEqual(parsed[0]!.names, [
    { name: "Badge", typeOnly: false },
    { name: "BadgeTone", typeOnly: true },
  ]);
  assert.equal(parsed[1]!.typeOnly, true);
  assert.deepEqual(parsed[2]!.names, [
    { name: "AppShell", typeOnly: false },
    { name: "Icon", typeOnly: false },
  ]);
});

test("checkThresholds catches K12 SaaS screen imports, unapproved forks, dropped kit usage, and line bloat", () => {
  const report = scanKitUsage(appRoot);
  assert.deepEqual(checkThresholds(report), []);

  // K12: importing a kit SaaS screen fails the gate.
  const withScreen = structuredClone(report);
  withScreen.totals.distinctTavrixScreens = 1;
  withScreen.totals.tavrixScreens = { "agent-inbox-board": 1 };
  withScreen.views[0]!.tavrixScreenCount = 1;
  withScreen.views[0]!.tavrixScreens = { "agent-inbox-board": 1 };
  assert.ok(checkThresholds(withScreen).some((msg) => /K12 violated/.test(msg)));

  // K12: forking a second screen under src/screens/ fails the gate.
  const extraFork = structuredClone(report);
  extraFork.forkedAppShell.dirs = ["agent-inbox-board", "app-shell"];
  assert.ok(checkThresholds(extraFork).some((msg) => /src\/screens/.test(msg)));

  // K5: dropping kit component count on a view fails the gate.
  const droppedKit = structuredClone(report);
  droppedKit.views[0]!.tavrixComponentCount = 0;
  assert.ok(checkThresholds(droppedKit).some((msg) => /workbench: @tavrix\/components\/\* count/.test(msg)));

  // K5: growing hand-written lines past a view ceiling fails the gate.
  const bloated = structuredClone(report);
  bloated.views[1]!.handWrittenLines = THRESHOLDS.views["needs-you"].maxLines + 1;
  assert.ok(checkThresholds(bloated).some((msg) => /needs-you: hand-written lines/.test(msg)));

  // Unassigned files under src/components/* cannot silently bypass the gate.
  const unassigned = structuredClone(report);
  unassigned.unassigned = ["src/components/workbench/Orphan.tsx"];
  assert.ok(checkThresholds(unassigned).some((msg) => /unassigned view files/.test(msg)));
});

test("kit-usage gate: all 7 views meet K5 / K12 thresholds and every component directory is covered", () => {
  const report = scanKitUsage(appRoot);
  assert.deepEqual(
    report.views.map((view) => view.id),
    VIEWS.map((view) => view.id),
    "reports all 7 Sketch-A views",
  );
  assert.deepEqual(report.unassigned, [], "every app component file belongs to one of the 7 views");
  assert.equal(report.totals.distinctTavrixScreens, 0, "K12: no kit SaaS screens imported");
  assert.deepEqual(report.forkedAppShell.dirs, ["app-shell"], "K12: only app-shell is forked under src/screens/");
  assert.deepEqual(checkThresholds(report), [], formatReport(report));
});
