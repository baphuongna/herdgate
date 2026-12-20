/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "./index.css";

import { useId, useState, type FormEvent, type KeyboardEvent } from "react";
import {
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

type Option<T extends string> = { id: T; label: string };

const TONES: Option<AgentTone>[] = [
  { id: "friendly", label: "Friendly" },
  { id: "neutral", label: "Neutral" },
  { id: "formal", label: "Formal" },
];
const LENGTHS: Option<AgentLength>[] = [
  { id: "short", label: "Short" },
  { id: "balanced", label: "Balanced" },
  { id: "detailed", label: "Detailed" },
];

const isEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());

/** What the Tone step submits */
export type OnboardingToneValues = {
  name: string;
  tone: AgentTone;
  length: AgentLength;
  handover: boolean;
  email: string;
};

export type OnboardingToneScreenProps = Omit<OnboardingLayoutProps, "children" | "preview"> & {
  /** The domain from step 1 (knowledge source, default brand and hand-over address) */
  domain?: string;
  /** Company name; derived from the domain when unset */
  brand?: string;
  /** Short forms from step 2 */
  aliases?: string[];
  /** Assistant name; defaults to "<brand> Assistant" */
  defaultName?: string;
  defaultTone?: AgentTone;
  defaultLength?: AgentLength;
  /** Hand over to a person when unsure (default on) */
  defaultHandover?: boolean;
  /** Hand-over address; defaults to "support@<domain>" */
  defaultEmail?: string;
  /** Called on submit once the name is set and, with hand-over on, the address is valid */
  onContinue?: (values: OnboardingToneValues) => void;
  /** Steps indicator: current step and count */
  step?: number;
  steps?: number;
};

/**
 * Onboarding / Tone – step 3 of the onboarding flow: the assistant's name, tone, reply length and
 * hand-over address, with the preview's test chat answering in that voice.
 */
export function OnboardingToneScreen({
  domain = "northwind.com",
  brand: brandProp,
  aliases = ["Northwind Co."],
  defaultName,
  defaultTone = "neutral",
  defaultLength = "balanced",
  defaultHandover = true,
  defaultEmail,
  onContinue,
  onBack,
  onLogout,
  email = "alex@northwind.com",
  product = "Lumen",
  logo,
  autoFocus,
  layout,
  step = 3,
  steps = 4,
  className,
}: OnboardingToneScreenProps) {
  const brand = brandProp ?? brandFromDomain(domain);
  const [name, setName] = useState(defaultName ?? `${brand} Assistant`);
  const [tone, setTone] = useState(defaultTone);
  const [length, setLength] = useState(defaultLength);
  const [handover, setHandover] = useState(defaultHandover);
  const [handoverEmail, setHandoverEmail] = useState(defaultEmail ?? `support@${domain}`);
  const valid = !!name.trim() && (!handover || isEmail(handoverEmail));
  const id = useId();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (valid) onContinue?.({ name: name.trim(), tone, length, handover, email: handoverEmail.trim() });
  };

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
          domains={[domain]}
          agentName={name}
          tone={tone}
          length={length}
          handoverTo={handover && isEmail(handoverEmail) ? handoverEmail.trim() : undefined}
          focus="chat"
        />
      }
    >
      <OnboardingSteps step={step} steps={steps} />
      <h1 className="ui-obw-title">How should your assistant sound?</h1>
      <p className="ui-obw-sub">Give it a name, a voice and someone to ask.</p>
      <form className="ui-obw-form ui-obt" onSubmit={submit} noValidate>
        <div className="ui-obt-field">
          <label className="ui-obt-label" htmlFor={`${id}-name`}>
            Name
          </label>
          <span className="ui-obt-input">
            <input
              id={`${id}-name`}
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={40}
              spellCheck={false}
              autoComplete="off"
            />
          </span>
        </div>
        <div className="ui-obt-field">
          <span className="ui-obt-label" id={`${id}-tone`}>
            Tone
          </span>
          <Segmented options={TONES} value={tone} onChange={setTone} labelledBy={`${id}-tone`} />
        </div>
        <div className="ui-obt-field">
          <span className="ui-obt-label" id={`${id}-length`}>
            Reply length
          </span>
          <Segmented options={LENGTHS} value={length} onChange={setLength} labelledBy={`${id}-length`} />
        </div>
        <div className="ui-obt-field">
          <div className="ui-obt-switch-row">
            <span className="ui-obt-label" id={`${id}-hand`}>
              Hand over to a person
              <span className="ui-obt-note">When it can&apos;t answer for sure</span>
            </span>
            <Switch on={handover} onChange={setHandover} labelledBy={`${id}-hand`} />
          </div>
          <span className="ui-obt-input" data-off={!handover || undefined}>
            <input
              type="email"
              value={handoverEmail}
              onChange={(e) => setHandoverEmail(e.target.value)}
              disabled={!handover}
              aria-label="Hand over to"
              aria-invalid={(handover && !!handoverEmail && !isEmail(handoverEmail)) || undefined}
              autoComplete="email"
              spellCheck={false}
            />
          </span>
        </div>
        <button type="submit" className="ui-obt-go" disabled={!valid}>
          Continue
          <ObwIcon icon={ArrowRight02Icon} size={14} />
        </button>
      </form>
    </OnboardingLayout>
  );
}

/** A radio group drawn as a segmented control (arrow keys move and select, roving tabindex) */
function Segmented<T extends string>({
  options,
  value,
  onChange,
  labelledBy,
}: {
  options: Option<T>[];
  value: T;
  onChange: (value: T) => void;
  labelledBy: string;
}) {
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const dir =
      e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    const next = (options.findIndex((o) => o.id === value) + dir + options.length) % options.length;
    onChange(options[next].id);
    (e.currentTarget.children[next] as HTMLElement | undefined)?.focus();
  };
  return (
    <div className="ui-obt-seg" role="radiogroup" aria-labelledby={labelledBy} onKeyDown={onKeyDown}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          tabIndex={value === o.id ? 0 : -1}
          onClick={() => onChange(o.id)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Switch({ on, onChange, labelledBy }: { on: boolean; onChange: (on: boolean) => void; labelledBy: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-labelledby={labelledBy}
      className="ui-obt-switch"
      onClick={() => onChange(!on)}
    >
      <i />
    </button>
  );
}
