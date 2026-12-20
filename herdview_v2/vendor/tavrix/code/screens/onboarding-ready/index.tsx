/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "./index.css";

import { useEffect, useState, type ReactNode } from "react";
import {
  AgentMark,
  AgentPreview,
  ArrowRight02Icon,
  ObwIcon,
  OnboardingLayout,
  OnboardingSteps,
  brandFromDomain,
  type AgentLength,
  type AgentTone,
  type OnboardingLayoutProps,
} from "../onboarding-website/onboarding-flow";

const TONE_LABELS: Record<AgentTone, string> = { friendly: "Friendly", neutral: "Neutral", formal: "Formal" };
const LENGTH_LABELS: Record<AgentLength, string> = {
  short: "short replies",
  balanced: "balanced replies",
  detailed: "detailed replies",
};

/** The onboarding step a summary row edits: 1 Website, 2 Brand, 3 Tone */
export type OnboardingStep = 1 | 2 | 3;

export type OnboardingReadyScreenProps = Omit<OnboardingLayoutProps, "children" | "preview"> & {
  /** Knowledge sources from step 1 */
  domains?: string[];
  /** Company name; derived from the first domain when unset */
  brand?: string;
  /** Short forms from step 2 */
  aliases?: string[];
  /** Assistant name; defaults to "<brand> Assistant" */
  name?: string;
  tone?: AgentTone;
  length?: AgentLength;
  /** Hand-over address; empty when it answers everything itself */
  handoverTo?: string;
  /** "Open dashboard" */
  onFinish?: () => void;
  /** Shows an "Edit" button per row, called with the step that row belongs to */
  onEdit?: (step: OnboardingStep) => void;
  /** Steps indicator: current step and count */
  step?: number;
  steps?: number;
};

/**
 * Onboarding / Ready – the last step of the onboarding flow: a summary of what the assistant knows,
 * while the preview goes live.
 */
export function OnboardingReadyScreen({
  domains = ["northwind.com"],
  brand: brandProp,
  aliases = ["Northwind Co."],
  name,
  tone = "neutral",
  length = "balanced",
  handoverTo = "support@northwind.com",
  onFinish,
  onEdit,
  onBack,
  onLogout,
  email = "alex@northwind.com",
  product = "Lumen",
  logo,
  autoFocus,
  layout,
  step = 4,
  steps = 4,
  className,
}: OnboardingReadyScreenProps) {
  const brand = brandProp ?? brandFromDomain(domains[0]);
  const agentName = name?.trim() || `${brand} Assistant`;
  // The preview goes live 1.3 s after mounting (at once with reduced motion)
  const [live, setLive] = useState(false);
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => setLive(true), reduce ? 0 : 1300);
    return () => window.clearTimeout(timer);
  }, []);

  const text = (value: string) => (
    <span className="ui-obr-text" title={value}>
      {value}
    </span>
  );
  const rows: { label: string; step: OnboardingStep; value: ReactNode }[] = [
    {
      label: "Learns from",
      step: 1,
      value: domains.length ? (
        <span className="ui-obr-name" title={domains.join(", ")}>
          {text(domains[0])}
          {domains.length > 1 && <span className="ui-obr-more">+{domains.length - 1}</span>}
        </span>
      ) : (
        text("No sources yet")
      ),
    },
    {
      label: "Name",
      step: 3,
      value: (
        <span className="ui-obr-name">
          <AgentMark id={brand || "assistant"} />
          {text(agentName)}
        </span>
      ),
    },
    { label: "Voice", step: 3, value: text(`${TONE_LABELS[tone]}, ${LENGTH_LABELS[length]}`) },
    { label: "Hands over to", step: 3, value: text(handoverTo || "Nobody – it answers itself") },
  ];

  return (
    <OnboardingLayout
      className={className}
      email={email}
      product={product}
      logo={logo}
      autoFocus={autoFocus}
      layout={layout}
      onBack={onBack}
      onLogout={onLogout}
      preview={
        <AgentPreview
          brand={brand}
          aliases={aliases}
          domains={domains}
          agentName={agentName}
          tone={tone}
          length={length}
          handoverTo={handoverTo || undefined}
          live={live}
          focus="top"
        />
      }
    >
      <OnboardingSteps step={step} steps={steps} />
      <h1 className="ui-obw-title">Your assistant is ready</h1>
      <p className="ui-obw-sub">Here&apos;s what it knows. You can change all of it later.</p>
      <div className="ui-obw-form ui-obr">
        <dl className="ui-obr-list">
          {rows.map((row) => (
            <div key={row.label} className="ui-obr-row">
              <dt>{row.label}</dt>
              <dd>{row.value}</dd>
              {onEdit && (
                <button
                  type="button"
                  className="ui-obr-edit"
                  onClick={() => onEdit(row.step)}
                  aria-label={`Edit ${row.label.toLowerCase()}`}
                >
                  Edit
                </button>
              )}
            </div>
          ))}
        </dl>
        <button type="button" className="ui-obr-go" onClick={onFinish} data-autofocus={true}>
          Open dashboard
          <ObwIcon icon={ArrowRight02Icon} size={14} />
        </button>
      </div>
    </OnboardingLayout>
  );
}
