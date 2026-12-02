/*
 * Kit recipe — Stepper: the one step header for a multi-step task (blueprint §8.5 "Pair a
 * device"). Each step carries its own label and state (done / active / todo); the active step
 * says `aria-current="step"`, and a 4 px progress bar (role="progressbar") tracks how far the
 * flow is. No Confluence base and no domain logic: the caller maps its own flow state to the
 * steps and renders the step's body itself.
 */
import { useT } from "@/lib/i18n";

export type StepperStep = {
  /** From t(); verb-first or a noun, one short line */
  label: string;
  state: "done" | "active" | "todo";
};

export type StepperProps = {
  steps: readonly StepperStep[];
  /** Accessible name of the whole flow, from t(); defaults to a kit word */
  label?: string;
  /** Checklists count completed steps; sequential flows show the active step's position. */
  progressBy?: "position" | "completion";
  testId?: string;
};

export function Stepper({ steps, label, progressBy = "position", testId }: StepperProps) {
  const { t } = useT();
  const activeIndex = steps.findIndex((step) => step.state === "active");
  // All done fills the bar; nothing started empties it; otherwise it fills to the active step.
  const reached = activeIndex >= 0 ? activeIndex : steps.some((step) => step.state === "done") ? steps.length - 1 : 0;
  const now = progressBy === "completion"
    ? Math.round(100 * steps.filter((step) => step.state === "done").length / Math.max(1, steps.length))
    : steps.length <= 1 ? 100 : Math.round((reached / (steps.length - 1)) * 100);
  return (
    <div className="hv-stepper" data-testid={testId}>
      <div
        className="hv-stepper__bar"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={now}
        aria-label={label ?? t("kit.stepper.progress")}
      >
        <span className="hv-stepper__fill" style={{ inlineSize: `${now}%` }} />
      </div>
      <ol className="hv-stepper__steps">
        {steps.map((step, index) => (
          <li
            key={`${index}-${step.label}`}
            className="hv-stepper__step"
            data-state={step.state}
            aria-current={step.state === "active" ? "step" : undefined}
          >
            <span className="hv-stepper__glyph" aria-hidden="true">{step.state === "done" ? "\u2713" : index + 1}</span>
            <span className="hv-stepper__label">{step.label}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
