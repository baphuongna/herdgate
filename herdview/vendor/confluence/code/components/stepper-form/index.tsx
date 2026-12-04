/* Adapted from Affect UI (components/stepper-form-clean.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useState, type CSSProperties, type InputHTMLAttributes, type ReactNode } from "react";
import "./index.css";

/*
 * Stepper Form – a multi-step flow with checks on finished steps, sliding steps, inline validation and
 * a success state. Values are shared so Back and Edit keep what was entered.
 */

export type StepContext<V> = {
  values: V;
  setValues: (patch: Partial<V>) => void;
  errors: Record<string, string | undefined>;
  goTo: (index: number) => void;
  next: () => void;
};
export type Step<V> = {
  id: string;
  title: string;
  heading?: string;
  description?: string;
  render: (ctx: StepContext<V>) => ReactNode;
  validate?: (values: V) => Record<string, string | undefined>;
};

export type StepperFormProps<V extends Record<string, unknown>> = {
  steps?: Step<V>[];
  initialValues?: V;
  onComplete?: (values: V) => void | Promise<void>;
  initialStep?: number;
  step?: number;
  onStepChange?: (step: number) => void;
  submitLabel?: string;
  submittingLabel?: string;
  success?: (values: V, reset: () => void) => ReactNode;
  className?: string;
};

export function StepperField({ name, label, hint, optional, error, children }: { name: string; label: string; hint?: string; optional?: boolean; error?: string; children: ReactNode }) {
  return (
    <label className="ui-stpc__field" htmlFor={`ui-stpc-${name}`}>
      <span className="ui-stpc__label">{label}{optional && <i>Optional</i>}</span>
      {children}
      {error && <span className="ui-stpc__error" id={`ui-stpc-${name}-error`} role="alert">{error}</span>}
      {hint && <span className="ui-stpc__hint">{hint}</span>}
    </label>
  );
}

export function StepperInput({ prefix, ...rest }: InputHTMLAttributes<HTMLInputElement> & { prefix?: string }) {
  return (
    <span className="ui-stpc__input-wrap">
      {prefix && <i className="ui-stpc__prefix">{prefix}</i>}
      <input className="ui-stpc__input" {...rest} />
    </span>
  );
}

export function StepperTags({ value, onChange, onDraftChange, id, placeholder = "Add and press Enter", validate, max }: { value: string[]; onChange: (v: string[]) => void; onDraftChange?: (v: string) => void; id?: string; placeholder?: string; validate?: (v: string) => string | undefined; max?: number }) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string>();
  const add = () => {
    const text = draft.trim();
    if (!text || (max && value.length >= max)) return;
    const message = validate?.(text);
    if (message) { setError(message); return; }
    if (value.includes(text)) { setError("Already added"); return; }
    setError(undefined);
    onChange([...value, text]);
    setDraft("");
    onDraftChange?.("");
  };
  return (
    <span className="ui-stpc__tags-wrap"><span className="ui-stpc__tags">
      {value.map((tag) => <button key={tag} type="button" className="ui-stpc__tag" aria-label={`Remove ${tag}`} onClick={() => onChange(value.filter((t) => t !== tag))}>{tag}<span aria-hidden="true">×</span></button>)}
      <input id={id} value={draft} placeholder={placeholder} aria-label={id ? undefined : "Add an entry"} onChange={(e) => { setDraft(e.target.value); onDraftChange?.(e.target.value); setError(undefined); }} onKeyDown={(e) => {
        if ((e.key === "Enter" && draft.trim()) || e.key === ",") { e.preventDefault(); add(); }
        else if (e.key === "Backspace" && !draft && value.length) onChange(value.slice(0, -1));
      }} onBlur={add} />
    </span>{error && <span className="ui-stpc__error" role="alert">{error}</span>}</span>
  );
}

export type Choice = { value: string; title: string; aside?: string; description?: string; badge?: string };
export function StepperChoices({ value, onChange, options, label }: { value: string; onChange: (v: string) => void; options: Choice[]; label: string }) {
  return (
    <div className="ui-stpc__choices" role="radiogroup" aria-label={label} onKeyDown={(e) => {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        const i = options.findIndex((o) => o.value === value);
        const next = (i + (e.key === "ArrowRight" ? 1 : options.length - 1)) % options.length;
        onChange(options[next].value);
        e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus();
      }
    }}>
      {options.map((option) => (
        <button key={option.value} type="button" role="radio" aria-checked={value === option.value} tabIndex={value === option.value ? 0 : -1} className="ui-stpc__choice" data-on={value === option.value || undefined} onClick={() => onChange(option.value)}>
          <span className="ui-stpc__choice-top"><b>{option.title}</b>{option.badge && <i>{option.badge}</i>}<span className="ui-stpc__ring" aria-hidden="true" /></span>
          {option.aside && <span className="ui-stpc__aside">{option.aside}</span>}
          {option.description && <em>{option.description}</em>}
        </button>
      ))}
    </div>
  );
}

export function StepperReview({ rows, onEdit }: { rows: { label: string; value: ReactNode; step?: number }[]; onEdit?: (step: number) => void }) {
  return (
    <div className="ui-stpc__review">
      {rows.map((row) => (
        <div key={row.label}>
          <span>{row.label}</span><b>{row.value}</b>
          {row.step !== undefined && onEdit && <button type="button" onClick={() => onEdit(row.step!)}>Edit</button>}
        </div>
      ))}
    </div>
  );
}

export function StepperSuccess({ children }: { children: ReactNode }) {
  return (
    <div className="ui-stpc__success" role="status">
      <span className="ui-stpc__success-check" aria-hidden="true"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m5 10.5 3.5 3.5L15 7" pathLength={1} /></svg></span>
      <div>{children}</div>
    </div>
  );
}

const DEFAULT_STEPS: Step<Record<string, unknown>>[] = [
  {
    id: "workspace", title: "Workspace", heading: "Name your workspace", description: "This is where your team's projects live.",
    render: ({ values, setValues, errors }) => (
      <>
        <StepperField name="name" label="Workspace name" error={errors.name}><StepperInput id="ui-stpc-name" placeholder="Acme Inc." maxLength={48} aria-invalid={!!errors.name} aria-describedby={errors.name ? "ui-stpc-name-error" : undefined} value={String(values.name ?? "")} onChange={(e) => setValues({ name: e.target.value, slug: e.target.value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 32) })} /></StepperField>
        <StepperField name="slug" label="Workspace URL" hint="Lowercase letters, numbers and dashes" error={errors.slug}><StepperInput id="ui-stpc-slug" prefix="affect.app/" placeholder="acme" maxLength={32} aria-invalid={!!errors.slug} aria-describedby={errors.slug ? "ui-stpc-slug-error" : undefined} value={String(values.slug ?? "")} onChange={(e) => setValues({ slug: e.target.value })} /></StepperField>
      </>
    ),
    validate: (v) => ({ name: String(v.name ?? "").trim() ? undefined : "Give your workspace a name", slug: String(v.slug ?? "").length < 3 ? "Use at least 3 characters" : /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(v.slug)) ? undefined : "Use lowercase letters, numbers and dashes" }),
  },
  {
    id: "team", title: "Team", heading: "Invite your teammates", description: "They'll get an email with a link to join.",
    render: ({ values, setValues }) => (
      <StepperField name="invites" label="Email addresses" optional hint="Press Enter or comma to add"><StepperTags id="ui-stpc-invites" value={(values.invites as string[]) ?? []} onChange={(invites) => setValues({ invites })} onDraftChange={(inviteDraft) => setValues({ inviteDraft })} validate={(email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? undefined : "Enter a valid email address"} placeholder="name@company.com" /></StepperField>
    ),
    validate: (values) => ({ invites: String(values.inviteDraft ?? "").trim() ? "Add a valid email address before continuing" : undefined }),
  },
  {
    id: "plan", title: "Plan", heading: "Pick a plan", description: "Every plan starts with a 14‑day trial.",
    render: ({ values, setValues }) => (
      <StepperChoices label="Plan" value={String(values.plan ?? "pro")} onChange={(plan) => setValues({ plan })} options={[
        { value: "free", title: "Free", description: "Up to 3 members and 5 projects", aside: "$0" },
        { value: "pro", title: "Pro", description: "Unlimited projects, guests and history", aside: "$12 / seat", badge: "Popular" },
        { value: "business", title: "Business", description: "SSO, audit log and priority support", aside: "$24 / seat" },
      ]} />
    ),
  },
  {
    id: "review", title: "Review", heading: "Review and create", description: "Everything can be changed later in settings.",
    render: ({ values, goTo }) => (
      <StepperReview rows={[
        { label: "Workspace", value: <>{String(values.name ?? "")}<br /><span>affect.app/{String(values.slug ?? "")}</span></>, step: 0 },
        { label: "Teammates", value: (values.invites as string[] | undefined)?.join(", ") || "Just you for now", step: 1 },
        { label: "Plan", value: values.plan === "free" ? "Free · $0" : values.plan === "business" ? "Business · $24 / seat" : "Pro · $12 / seat", step: 2 },
      ]} onEdit={goTo} />
    ),
  },
];

export function StepperForm<V extends Record<string, unknown>>({
  steps = DEFAULT_STEPS as unknown as Step<V>[],
  initialValues = {} as V,
  onComplete,
  initialStep = 0,
  step,
  onStepChange,
  submitLabel = "Finish",
  submittingLabel = "Creating…",
  success,
  className,
}: StepperFormProps<V>) {
  const defaults = () => Object.is(steps, DEFAULT_STEPS) ? { name: "Northwind Studio", slug: "northwind-studio", plan: "pro", ...initialValues } as V : { ...initialValues };
  const [values, setValues] = useState<V>(defaults);
  const [ownStep, setOwnStep] = useState(initialStep);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [direction, setDirection] = useState(1);
  const [submitError, setSubmitError] = useState("");
  const current = step ?? ownStep;
  const item = steps[Math.min(current, steps.length - 1)];
  const isLast = current >= steps.length - 1;

  const goTo = (next: number) => {
    if (next < 0 || next >= steps.length || submitting) return;
    setDirection(next < current ? -1 : 1);
    if (step === undefined) setOwnStep(next);
    onStepChange?.(next);
    setErrors({});
    setSubmitError("");
  };
  const patch = (part: Partial<V>) => { setValues((v) => ({ ...v, ...part })); setErrors((old) => { const next = { ...old }; Object.keys(part).forEach((key) => delete next[key]); return next; }); };
  const next = async () => {
    const found = item?.validate?.(values) ?? {};
    if (Object.values(found).some(Boolean)) { setErrors(found); return; }
    if (!isLast) { goTo(current + 1); return; }
    if (submitting) return;
    setSubmitting(true);
    setSubmitError("");
    try {
      await onComplete?.(values);
      setDone(true);
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : "Something went wrong. Please try again.");
    } finally { setSubmitting(false); }
  };
  const reset = () => { setValues(defaults()); setDone(false); goTo(0); };

  return (
    <section className={["ui-stpc", className].filter(Boolean).join(" ")} style={{ "--ui-stpc-n": steps.length } as CSSProperties} aria-label="Setup steps">
      <div className="ui-stpc__head">
        <ol className="ui-stpc__steps" aria-label="Progress">
          {steps.map((s, i) => {
            const finished = done || i < current;
            const content = <><span className="ui-stpc__bar" aria-hidden="true" /><span className="ui-stpc__num">{finished ? <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m2.5 6.2 2.3 2.3 4.7-5" pathLength="1" /></svg> : i + 1}</span><span className="ui-stpc__step-title">{s.title}</span><span className="ui-stpc__sr">{finished ? " (done)" : i === current ? " (current)" : ""}</span></>;
            return <li key={s.id} data-state={finished ? "done" : i === current ? "current" : "open"} aria-current={!done && i === current ? "step" : undefined}>{finished && !done ? <button type="button" disabled={submitting} onClick={() => goTo(i)}>{content}</button> : <span className="ui-stpc__step-static">{content}</span>}</li>;
          })}
        </ol>
        <div className="ui-stpc__compact" aria-hidden="true">{done ? `All ${steps.length} steps done` : <>Step {current + 1} of {steps.length} <span>·</span> <b>{item?.title}</b></>}</div>
      </div>
      <form className="ui-stpc__card" noValidate onSubmit={(event) => { event.preventDefault(); void next(); }}>
        <div className="ui-stpc__content" key={done ? "success" : item?.id} data-dir={direction}>
          {done ? (success ? success(values, reset) : <StepperSuccess><h2>{String((values as Record<string, unknown>).name ?? "Workspace")} is ready</h2><p>Your trial runs for 14 days.</p><button type="button" className="ui-stpc__back" onClick={reset}>Start over</button></StepperSuccess>) : <><h2>{item?.heading ?? item?.title}</h2>{item?.description && <p className="ui-stpc__desc">{item.description}</p>}<div className="ui-stpc__fields">{item?.render({ values, setValues: patch, errors, goTo, next })}</div></>}
        </div>
        {!done && <div className="ui-stpc__actions">
          {current > 0 && <button type="button" className="ui-stpc__back" disabled={submitting} onClick={() => goTo(current - 1)}>‹ &nbsp;Back</button>}
          {submitError && <span className="ui-stpc__error" role="alert">{submitError}</span>}
          <button type="submit" className="ui-stpc__continue" disabled={submitting}>{submitting ? submittingLabel : isLast ? submitLabel : "Continue"}</button>
        </div>}
      </form>
      <p className="ui-stpc__sr" role="status" aria-live="polite">{done ? "All done" : `Step ${current + 1} of ${steps.length}: ${item?.title ?? ""}`}</p>
    </section>
  );
}
