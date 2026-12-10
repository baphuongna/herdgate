/*
 * Checklist I08: a setup guide built from what the session already knows, not from a wizard that
 * writes anything. Each step is *detected* from live state (connected? which scope? does a backend
 * answer the inventory read? is a pane open?) so the list stays true after the fact.
 *
 * The first-run hint is a pref (`s8.guideDone`) written when someone presses "Done". Nothing here
 * sends a request, opens a socket or infers a state from terminal output.
 *
 * S3e (blueprint §8.10): the same four detected steps now also stand in their own dialog — opened
 * by the first hello of a device that has not seen the guide, and again from the header ⋯. The
 * progress is the kit Stepper (nothing new invented on top), the work sits in the two §8.10 groups
 * ("Connect", "Work"), and every step that is not done yet carries one action. Skip and Done both
 * write the pref; Escape, the × and the backdrop only close — the guide comes back next load.
 */

import { useEffect, useState } from "react";
import { Check, CircleDashed, DoorOpen, Plug, Server, ShieldCheck, Terminal as TerminalIcon } from "lucide-react";
import { Button } from "@tavrix/components/button/index";
import "@tavrix/components/button/index.css";
import { getPref, setPref } from "@/lib/client/prefs";
import { GUIDE_KEY, guideSteps, settingsLink, type GuideStep, type SettingsSection } from "@/lib/client/back-layers";
import { useT, type MessageKey } from "@/lib/i18n";
import { useSession } from "@/lib/client/hosts";
import { DialogSurface, SectionHeader, Stepper, type StepperStep } from "@/components/kit";
import "@/styles/kit.css";
import "@/styles/s8.css";

export function useGuideSteps(): GuideStep[] {
  const state = useSession();
  return guideSteps({
    status: state.status,
    scope: state.hello?.scope ?? null,
    backends: state.hello?.backends,
    paneCount: state.terminals.length,
  });
}

/** The first-run suggestion: true until someone presses Done. */
export function guidePending(): boolean {
  return !getPref<boolean>(GUIDE_KEY, false);
}

export function markGuideDone(): void {
  setPref(GUIDE_KEY, true);
}

export interface SetupGuideProps {
  /** Inside the Settings page: no card chrome of its own, and the Done button stays. */
  embedded?: boolean;
}

const LABEL: Record<GuideStep["id"], MessageKey> = {
  connect: "setup.step.connect",
  scope: "setup.step.scope",
  backend: "setup.step.backend",
  pane: "setup.step.pane",
};

const ICON = {
  connect: <Plug size={15} aria-hidden="true" />,
  scope: <ShieldCheck size={15} aria-hidden="true" />,
  backend: <Server size={15} aria-hidden="true" />,
  pane: <TerminalIcon size={15} aria-hidden="true" />,
} as const;

export function SetupGuide({ embedded = false }: SetupGuideProps) {
  const { t } = useT();
  const steps = useGuideSteps();
  const state = useSession();
  const done = steps.filter((step) => step.state === "done").length;
  const hidden = !guidePending();

  const body = (
    <>
      <div className="hv-s8-row" data-spread>
        <span className="hv-s8-hint" data-testid="s8-guide-progress">{done}/{steps.length}</span>
        <button type="button" className="hv-s8-button" onClick={() => markGuideDone()} data-testid="s8-guide-done">
          {t("setup.done")}
        </button>
      </div>
      <ol className="hv-s8-list" data-testid="s8-guide-steps">
        {steps.map((step) => (
          <li key={step.id} className="hv-s8-item" data-step={step.id} data-state={step.state} style={{ cursor: "default" }}>
            {step.state === "done" ? <Check size={15} aria-hidden="true" /> : <CircleDashed size={15} aria-hidden="true" />}
            <span>
              {t(LABEL[step.id])}
              <span className="hv-s8-item-desc">
                {step.id === "connect" && (state.status === "online" ? t("machines.online") : t("machines.offline"))}
                {step.id === "scope" && (state.hello?.scope === "act" ? t("setup.act") : state.hello?.scope === "read" ? t("setup.readOnly") : t("setup.pending"))}
                {step.id === "backend" && (step.detail ? t("setup.backendOnline", { backend: step.detail }) : t("setup.noBackend"))}
                {step.id === "pane" && (state.terminals.length > 0 ? String(state.terminals.length) : t("setup.noPane"))}
              </span>
            </span>
            <span className="hv-s8-sr">
              {step.state === "done" ? t("setup.done") : step.state === "failed" ? t("setup.failed") : t("setup.pending")}
            </span>
          </li>
        ))}
      </ol>
      <p className="hv-s8-hint">{hidden ? t("setup.hidden") : t("setup.desc")}</p>
    </>
  );

  if (embedded) return <div className="hv-s8-card" data-testid="s8-guide">{body}</div>;
  return (
    <section className="hv-s8-card" aria-labelledby="hv-s8-guide-title" data-testid="s8-guide">
      <h3 className="hv-s8-heading" id="hv-s8-guide-title">
        <DoorOpen size={15} aria-hidden="true" /> {t("setup.title")}
      </h3>
      {body}
    </section>
  );
}

/* ---------- S3e: the guide's own dialog (opened once per device, and from the header ⋯) ---------- */

/** The frames the ladder turns into a Sheet (§5.4: every dialog ≤ 560 px). */
const SHEET_QUERY = "(max-width: 560px)";

/**
 * §8.10's two work groups over the four detected steps — no step is invented for the grouping.
 * "Connect" is what stands between the browser and a backend; "Work" is what you may do once it
 * stands (the scope the hello granted, and a pane to do it in).
 */
const GROUPS: readonly { id: string; label: MessageKey; steps: readonly GuideStep["id"][] }[] = [
  { id: "connect", label: "setup.group.connect", steps: ["connect", "backend"] },
  { id: "work", label: "setup.group.work", steps: ["scope", "pane"] },
];

function useSheetFrame(): boolean {
  const [sheet, setSheet] = useState(() => window.matchMedia(SHEET_QUERY).matches);
  useEffect(() => {
    const media = window.matchMedia(SHEET_QUERY);
    const onChange = () => setSheet(media.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);
  return sheet;
}

export interface SetupGuideDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** "Pair a device": the host-connection dialog's door. */
  onPairDevice?: () => void;
  /** "Open Machines" / "Open Workbench": the views two steps point at. */
  onView: (view: "machines" | "workspaces") => void;
  /** Done (not Skip) finishes the guide; the Tips panel opens once, right after (§8.10 C). */
  onFinished?: () => void;
  /** Opens a Settings section through its route (the address-bar link is the fallback). */
  onOpenSettings?: (section: SettingsSection) => void;
}

export function SetupGuideDialog({ open, onOpenChange, onPairDevice, onView, onFinished, onOpenSettings }: SetupGuideDialogProps) {
  const { t } = useT();
  const state = useSession();
  const steps = useGuideSteps();
  const sheet = useSheetFrame();
  const done = steps.filter((step) => step.state === "done").length;
  const firstOpen = steps.findIndex((step) => step.state !== "done");
  const byId = new Map(steps.map((step) => [step.id, step]));
  const firstPendingId = steps.find((step) => step.state !== "done")?.id ?? null;

  // The Stepper is the §8.10 progress: the bar tracks how many steps the session already proves.
  const stepperSteps: StepperStep[] = steps.map((step, index) => ({
    label: t(LABEL[step.id]),
    state: step.state === "done" ? "done" : index === firstOpen ? "active" : "todo",
  }));

  const detail = (step: GuideStep): string => {
    if (step.id === "connect") return state.status === "online" ? t("machines.online") : t("machines.offline");
    if (step.id === "scope") return state.hello?.scope === "act" ? t("setup.act") : state.hello?.scope === "read" ? t("setup.readOnly") : t("setup.pending");
    if (step.id === "backend") return step.detail ? t("setup.backendOnline", { backend: step.detail }) : t("setup.noBackend");
    return state.terminals.length > 0 ? String(state.terminals.length) : t("setup.noPane");
  };

  /** One action per step that is not done yet (§8.10 B): leave the dialog, then go somewhere real. */
  const action = (step: GuideStep): { label: string; onSelect: () => void } | null => {
    if (step.state === "done") return null;
    const leave = () => onOpenChange(false);
    if (step.id === "connect" && onPairDevice != null) return { label: t("setup.action.pair"), onSelect: () => { leave(); onPairDevice(); } };
    if (step.id === "scope") return { label: t("setup.action.settings"), onSelect: () => { leave(); if (onOpenSettings) onOpenSettings("machines"); else location.hash = settingsLink("machines"); } };
    if (step.id === "backend") return { label: t("setup.action.machines"), onSelect: () => { leave(); onView("machines"); } };
    if (step.id === "pane") return { label: t("setup.action.workbench"), onSelect: () => { leave(); onView("workspaces"); } };
    return null;
  };

  return (
    <DialogSurface
      open={open}
      onOpenChange={onOpenChange}
      title={t("setup.dialogTitle")}
      description={t("setup.desc")}
      size="md"
      sheet={sheet}
      testId="s3e-guide"
      closeOnBackdrop
      footerSecondary={
        <Button variant="ghost" size="sm" data-testid="s3e-guide-skip" onClick={() => { markGuideDone(); onOpenChange(false); }}>
          {t("setup.skip")}
        </Button>
      }
      footerPrimary={
        <Button variant="primary" size="sm" data-testid="s3e-guide-done" onClick={() => { markGuideDone(); onOpenChange(false); onFinished?.(); }}>
          {t("setup.done")}
        </Button>
      }
    >
      <div className="flex flex-col gap-3 text-sm">
        {/* "3/4" is for the eye; a screen reader hears the same fact as a sentence (learned from
            `screens/onboarding-website/onboarding-flow.tsx:161`, whose bars are `role="img"` + "Step n of m"). */}
        <p className="hv-s8-hint" data-testid="s3e-guide-progress" role="img" aria-label={t("setup.stepOf", { done, n: steps.length })}>
          <span aria-hidden="true">{done}/{steps.length}</span>
        </p>
        <div className="hv-s6-pair">
          <Stepper testId="s3e-guide-stepper" label={t("setup.progressLabel")} steps={stepperSteps} progressBy="completion" />
        </div>
        {GROUPS.map((group) => (
          <section key={group.id} data-testid="s3e-guide-group">
            <SectionHeader as="h3" label={t(group.label)} />
            <ol className="hv-s8-list" data-testid="s3e-guide-steps">
              {group.steps.map((id) => {
                const step = byId.get(id);
                if (!step) return null;
                const act = action(step);
                return (
                  <li key={id} className="hv-s8-item" data-step={id} data-state={step.state} data-testid="s3e-guide-step" style={{ cursor: "default" }}>
                    {step.state === "done" ? <Check size={15} aria-hidden="true" /> : <CircleDashed size={15} aria-hidden="true" />}
                    <span className="min-w-0 flex-1">
                      {t(LABEL[step.id])}
                      <span className="hv-s8-item-desc">{detail(step)}</span>
                    </span>
                    {act && (
                      // The one thing to do opens with the focus on it (`[data-autofocus]`, the vendor
                      // Dialog's own hook; learned from `onboarding-flow.tsx:118`). The footer's Skip
                      // and Done are in DOM order ahead of the body, so this is stated, not inherited.
                      <button type="button" className="hv-s8-button shrink-0" data-testid="s3e-guide-action"
                        {...(step.id === firstPendingId ? { "data-autofocus": true } : {})} onClick={act.onSelect}>
                        {act.label}
                      </button>
                    )}
                    <span className="hv-s8-sr">
                      {step.state === "done" ? t("setup.done") : step.state === "failed" ? t("setup.failed") : t("setup.pending")}
                    </span>
                  </li>
                );
              })}
            </ol>
          </section>
        ))}
      </div>
    </DialogSurface>
  );
}
