"use client";

/*
 * The first-run setup guide and the Tips panel (ticket 09, matrix row `guide`). Layout borrowed from the base
 * `setup-guide` and `tips-panel` screens (T3, read, not imported). Built from T2: base dialog, setup-guide, tips-panel, button.
 * The four steps are DETECTED from the live session (`guideSteps`), never remembered by a wizard. The guide opens itself once,
 * after the session's first hello, while `s8.guideDone` is empty; Skip and Done write it. Done hands over to the Tips panel
 * once (six tips); closing the panel anywhere writes `s8.tipsDone`, which only stops that hand-over. Both can be opened
 * again from Settings > About through `openGuide()` / `openTips()`.
 */
import { Button } from "@tavrix/components/button";
import { Dialog } from "@tavrix/components/dialog";
import { SetupGuide } from "@tavrix/components/setup-guide";
import { TipsPanel } from "@tavrix/components/tips-panel";
import { useEffect, useSyncExternalStore } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { GUIDE_KEY, guideSteps, settingsLink, TIPS_KEY } from "@/lib/client/back-layers";
import { useSession } from "@/lib/client/hosts";
import { getPref, setPref } from "@/lib/client/prefs";
import { useT } from "@/lib/i18n";

type Surface = "none" | "guide" | "tips";
let surface: Surface = "none";
const listeners = new Set<() => void>();
const show = (next: Surface): void => { surface = next; for (const listener of listeners) listener(); };
const subscribe = (listener: () => void): (() => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

export const openGuide = (): void => show("guide");
export const openTips = (): void => show("tips");

const GUIDE_GROUP_SPLIT = 2;
const stepLabelKey = (id: string) => `setup.step.${id}` as "setup.step.connect";

type GuideStep = ReturnType<typeof guideSteps>[number];

/** Chỉ mở một lần, sau hello đầu tiên của phiên, khi guide chưa từng được xong hoặc bỏ qua. */
function useAutoOpenGuide(helloSeen: boolean): void {
  useEffect(() => {
    if (helloSeen && surface === "none" && !getPref<boolean>(GUIDE_KEY, false)) show("guide");
  }, [helloSeen]);
}

function GuideDialog({ open, steps }: { open: boolean; steps: readonly GuideStep[] }) {
  const { t } = useT();
  const doneCount = steps.filter((step) => step.state === "done").length;
  const tasksOf = (list: readonly GuideStep[]) => list.map((step) => ({ id: step.id, label: t(stepLabelKey(step.id)), done: step.state === "done" }));
  const finish = (): void => {
    setPref(GUIDE_KEY, true);
    show(getPref<boolean>(TIPS_KEY, false) ? "none" : "tips");
  };
  const skip = (): void => { setPref(GUIDE_KEY, true); show("none"); };
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) show("none"); }} title={t("setup.dialogTitle")} description={t("setup.desc")} size="md" data-testid={TESTID.settings.guide}
      footer={<><Button variant="ghost" size="sm" onClick={skip}>{t("setup.skip")}</Button><Button size="sm" onClick={finish}>{t("setup.done")}</Button></>}>
      <p role="img" aria-label={t("setup.stepOf", { done: doneCount, n: steps.length })} className="mb-3 text-sm tabular-nums text-(--aui-muted)">{doneCount}/{steps.length}</p>
      <SetupGuide
        title={t("setup.title")}
        groups={[
          { id: "connect", title: t("setup.group.connect"), tasks: tasksOf(steps.slice(0, GUIDE_GROUP_SPLIT)) },
          { id: "work", title: t("setup.group.work"), tasks: tasksOf(steps.slice(GUIDE_GROUP_SPLIT)) },
        ]}
      />
    </Dialog>
  );
}

function TipsDialog({ open }: { open: boolean }) {
  const { t } = useT();
  const closeTips = (): void => { setPref(TIPS_KEY, true); show("none"); };
  const go = (hash: string): void => { show("none"); location.hash = hash; };
  // learn-09 step 4: a tip names one row (the key bar, the Ctrl F binding), so its button lands on that row through the
  // `?setting=` deep link rather than at the top of the section the row sits in — the reader wanted the row, not the page.
  const tips = [
    { id: "palette", title: t("tips.palette", { keys: "Ctrl K" }), description: t("tips.palette", { keys: "Ctrl K" }), action: t("tips.openPalette") },
    { id: "picker", title: t("tips.picker"), description: t("tips.picker"), action: t("tips.openPicker") },
    { id: "repeat", title: t("tips.repeat"), description: t("tips.repeat"), action: t("tips.openKeybar"), onAction: () => go(settingsLink("shortcuts", "shortcuts.keyBar")) },
    { id: "find", title: t("tips.find", { keys: "Ctrl F" }), description: t("tips.find", { keys: "Ctrl F" }), action: t("tips.openBindings"), onAction: () => go(settingsLink("shortcuts", "shortcuts.terminal")) },
    { id: "handled", title: t("tips.handled"), description: t("tips.handled"), action: t("tips.openAgents") },
    { id: "reader", title: t("tips.reader"), description: t("tips.reader"), action: t("tips.openWorkbench") },
  ];
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) closeTips(); }} title={t("tips.title")} description={t("tips.desc")} size="md" data-testid={TESTID.settings.tips}>
      <TipsPanel title={t("tips.title")} tips={tips} onClose={closeTips} closeLabel={t("common.close")} />
    </Dialog>
  );
}

export function GuideHost() {
  const state = useSession();
  const current = useSyncExternalStore(subscribe, () => surface, () => "none" as Surface);
  useAutoOpenGuide(state.status === "online" && state.hello !== null);

  const steps = guideSteps({
    status: state.status,
    scope: state.hello?.scope ?? null,
    backends: state.hello?.backends ?? [],
    paneCount: state.terminals.length,
  });
  return (
    <>
      <GuideDialog open={current === "guide"} steps={steps} />
      <TipsDialog open={current === "tips"} />
    </>
  );
}
