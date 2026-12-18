import assert from "node:assert/strict";
import { test } from "node:test";
import { paneMenuItems } from "../src/components/workbench/pane-menu.ts";
import { clearInstallOffer, getInstallOffer, subscribeInstallOffer } from "../src/lib/client/install-prompt.ts";
import { translate } from "../src/lib/i18n.ts";
import { readFileSync } from "node:fs";
import type { Terminal } from "../src/lib/model.ts";

const t = (key: Parameters<typeof translate>[1]) => translate("en", key);

test("paneMenuItems exposes Find and Swap with next pane when wired", () => {
  const terminal: Terminal = {
    key: "tui:w1:p1", backend: "tui", id: "w1:p1", label: "shell",
    workspaceId: "w1", tabId: "t1", cwd: "/tmp", status: null,
  };
  let found = 0;
  let swapped = 0;
  const items = paneMenuItems({
    t, terminal, canAct: true, zoomed: false, canSwap: true, telexOn: false,
    split: () => {}, zoom: () => {},
    swapNext: () => { swapped++; },
    openFind: () => { found++; },
    openTool: () => {}, openReading: () => {}, toggleTelex: () => {},
    copyId: () => {}, requestRename: () => {}, requestClose: () => {},
  });
  const findItem = items.find((item) => item.label === t("pane.find"));
  const swapItem = items.find((item) => item.label === t("pane.swapNext"));
  assert.ok(findItem && !findItem.disabled);
  assert.ok(swapItem && !swapItem.disabled);
  findItem.onSelect?.();
  swapItem.onSelect?.();
  assert.equal(found, 1);
  assert.equal(swapped, 1);

  const noSwap = paneMenuItems({
    t, terminal, canAct: true, zoomed: false, canSwap: false, telexOn: false,
    split: () => {}, zoom: () => {}, swapNext: () => {}, openFind: () => {},
    openTool: () => {}, openReading: () => {}, toggleTelex: () => {},
    copyId: () => {}, requestRename: () => {}, requestClose: () => {},
  });
  assert.equal(noSwap.find((item) => item.label === t("pane.swapNext"))?.disabled, true);
});

test("install-prompt store defaults to unavailable and stays quiet on idempotent clear", () => {
  clearInstallOffer();
  assert.deepEqual(getInstallOffer(), { ready: false, prompt: null });
  let calls = 0;
  const off = subscribeInstallOffer(() => { calls++; });
  clearInstallOffer();
  assert.equal(calls, 0);
  off();
});

test("Batch 1 wiring stays connected in source (no dead orphans restored)", () => {
  const mustImport: Array<[string, string]> = [
    ["src/components/shell/ShellFrame.tsx", "useNotifier"],
    ["src/components/shell/ShellFrame.tsx", "holdWakeLock"],
    ["src/components/shell/ShellFrame.tsx", "ExpiryBanner"],
    ["src/components/shell/ShellSidebar.tsx", "onContextMenu"],
    ["src/components/shell/ShellSidebar.tsx", "ConfirmGate"],
    ["src/components/shell/NewDialog.tsx", "createTuiWorktree"],
    ["src/components/explorer/explorer-actions.ts", "closeTuiWorkspace"],
    ["src/components/workbench/WorkbenchScreen.tsx", "moveTuiTab"],
    // learn-3 04: the pane menu's items moved to `ui/workbench/pane-menu-items.ts` (the screen's kit-usage ceiling); the swap is still wired there.
    ["src/ui/workbench/pane-menu-items.ts", "swapTuiPanes"],
    ["src/components/workbench/TerminalView.tsx", "jumpBottom"],
    ["src/components/workbench/WorkbenchChatView.tsx", "AttachButton"],
    ["src/components/settings/TerminalAlertsSections.tsx", "probeWakeLock"],
    ["src/components/settings/MachinesKeysRepliesSections.tsx", "BindingRecorder"],
    ["src/components/settings/DataAboutSections.tsx", "subscribeInstallOffer"],
    ["src/components/agents/SubagentDetail.tsx", "RunTimelinePanel"],
    ["src/components/agents/SubagentDetail.tsx", "agents.read"],
    ["src/components/agents/ReviewPanel.tsx", "reviewDetail"],
    ["src/components/insights/ActivityScreen.tsx", "LoopStatusCard"],
    ["src/components/insights/ActivityScreen.tsx", "WorthALook"],
  ];
  for (const [file, token] of mustImport) {
    const src = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
    assert.ok(src.includes(token), `expected ${file} to reference ${token}`);
  }
});
