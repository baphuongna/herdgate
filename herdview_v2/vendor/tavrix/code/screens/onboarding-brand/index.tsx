/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "./index.css";

import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Add01Icon } from "../onboarding-website/icons";
import {
  AgentPreview,
  ArrowRight02Icon,
  ChipField,
  ObwIcon,
  OnboardingLayout,
  OnboardingSteps,
  brandFromDomain,
  type OnboardingLayoutProps,
} from "../onboarding-website/onboarding-flow";

/** Trims, collapses whitespace and caps a name at 60 characters */
const cleanName = (value: string) => value.trim().replace(/\s+/g, " ").slice(0, 60);
/** Case-insensitive name comparison ("Northwind" = "northwind", accents still count) */
const sameName = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: "accent" }) === 0;

export type OnboardingBrandScreenProps = Omit<OnboardingLayoutProps, "children" | "preview"> & {
  /** The domain from step 1; seeds the first name ("northwind.com" → "Northwind") */
  domain?: string;
  /** Names already added; the first is the one the assistant uses */
  defaultNames?: string[];
  /** Types this name into the field after ~1.1 s, then adds it (stops once the user types) */
  autoType?: string;
  /** Called with the names on submit (a typed name is included) */
  onContinue?: (names: string[]) => void;
  /** Steps indicator: current step and count */
  step?: number;
  steps?: number;
};

/**
 * Onboarding / Brand – step 2 of the onboarding flow: the company's name and its short forms,
 * with the assistant card in the preview introducing itself.
 */
export function OnboardingBrandScreen({
  domain = "northwind.com",
  defaultNames,
  autoType,
  onContinue,
  onBack,
  onLogout,
  email = "alex@northwind.com",
  product = "Lumen",
  logo,
  autoFocus,
  layout,
  step = 2,
  steps = 4,
  className,
}: OnboardingBrandScreenProps) {
  const [names, setNames] = useState(() => (defaultNames ?? [brandFromDomain(domain)]).map(cleanName).filter(Boolean));
  const [draft, setDraft] = useState("");
  const touched = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const hintId = useId();

  useEffect(() => {
    if (!autoType) return;
    const add = () => setNames((list) => (list.some((n) => sameName(n, autoType)) ? list : [...list, cleanName(autoType)]));
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      add();
      return;
    }
    let typed = 0;
    let timer = window.setTimeout(function tick() {
      if (touched.current) return;
      typed++;
      setDraft(autoType.slice(0, typed));
      timer =
        typed < autoType.length
          ? window.setTimeout(tick, 70 + Math.random() * 60)
          : window.setTimeout(() => {
              if (touched.current) return;
              add();
              setDraft("");
            }, 700);
    }, 1100);
    return () => window.clearTimeout(timer);
  }, [autoType]);

  const typed = cleanName(draft);
  const brand = names[0] ?? typed;
  /** The names with the typed one added (unless it is already there) */
  const withTyped = () => (typed && !names.some((n) => sameName(n, typed)) ? [...names, typed] : names);
  const commit = () => {
    if (!typed) return;
    setNames(withTyped());
    setDraft("");
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const all = withTyped();
    setNames(all);
    setDraft("");
    if (all.length) onContinue?.(all);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    touched.current = true;
    if (e.key === "Enter" && draft.trim()) {
      e.preventDefault();
      commit();
      return;
    }
    if (e.key === "Backspace" && !draft && names.length) setNames((list) => list.slice(0, -1));
    if (e.key === "," && draft) {
      e.preventDefault();
      commit();
    }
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
      preview={<AgentPreview brand={brand} aliases={names.slice(1)} domains={[domain]} focus="agent" />}
    >
      <OnboardingSteps step={step} steps={steps} />
      <h1 className="ui-obw-title">What&apos;s your company called?</h1>
      <p className="ui-obw-sub">Your assistant introduces itself with it. Add short forms, too.</p>
      <form className="ui-obw-form" onSubmit={submit} noValidate>
        <ChipField
          chips={names}
          onRemove={(name) => {
            setNames((list) => list.filter((n) => n !== name));
            inputRef.current?.focus();
          }}
          brand={brand}
          mark={false}
          label="Company names"
          hint={
            <p id={hintId} className="ui-obw-hint" aria-live="polite">
              {names.length > 1 ? "The first name is the one your assistant uses" : " "}
            </p>
          }
        >
          <input
            ref={inputRef}
            className="ui-obw-input"
            value={draft}
            onChange={(e) => {
              touched.current = true;
              setDraft(e.target.value);
            }}
            onKeyDown={onKeyDown}
            placeholder={names.length ? "Add a short form" : brandFromDomain(domain) || "Company name"}
            aria-label="Company name"
            aria-describedby={hintId}
            autoComplete="organization"
            spellCheck={false}
          />
          <button type="button" className="ui-obw-btn" aria-label="Add name" title="Add name" onClick={commit} disabled={!typed}>
            <ObwIcon icon={Add01Icon} size={14} />
          </button>
          <button
            type="submit"
            className="ui-obw-btn ui-obw-btn--go"
            aria-label="Continue"
            title="Continue"
            disabled={!names.length && !typed}
          >
            <ObwIcon icon={ArrowRight02Icon} size={14} />
          </button>
        </ChipField>
      </form>
    </OnboardingLayout>
  );
}
