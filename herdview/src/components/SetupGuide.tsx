/*
 * Checklist I08: a setup guide built from what the session already knows, not from a wizard that
 * writes anything. Each step is *detected* from live state (connected? which scope? does a backend
 * answer the inventory read? is a pane open?) so the list stays true after the fact.
 *
 * The first-run hint is a pref (`s8.guideDone`) written when someone presses "Done". Nothing here
 * sends a request, opens a socket or infers a state from terminal output.
 */

import { Check, CircleDashed, DoorOpen, Plug, Server, ShieldCheck, Terminal as TerminalIcon } from "lucide-react";
import { getPref, setPref } from "@/lib/client/prefs";
import { GUIDE_KEY, guideSteps, type GuideStep } from "@/lib/client/back-layers";
import { useT, type MessageKey } from "@/lib/i18n";
import { useSession } from "@/lib/client/session";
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
