"use client";

import { useId, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";

export type PricingPlan = {
  name: string;
  monthly: number;
  yearly: number;
  badge?: string;
  limits: { label: string; value: string }[];
  sync: string;
  integrations: string;
  features: { label: string; included: boolean }[];
};

type PricingPlansProps = {
  plans: PricingPlan[];
  title?: string;
  subtitle?: string;
  onSelect?: (plan: PricingPlan, billing: "monthly" | "yearly") => void;
};

const apps = ["Google Analytics", "Stripe", "Gmail", "Slack", "Google Calendar", "HubSpot", "Notion"];

function LimitIcon({ index }: { index: number }) {
  return <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{index % 3 === 0 ? <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></> : index % 3 === 1 ? <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5M16 4.8a3.5 3.5 0 0 1 0 6.4M18.5 14.8c1.6.9 2.6 2.6 3 5.2" /></> : <path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2.5h7.5A2.5 2.5 0 0 1 21 10v7.5a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5Z" />}</svg>;
}

function PlanCard({ plan, billing, onSelect }: { plan: PricingPlan; billing: "monthly" | "yearly"; onSelect?: PricingPlansProps["onSelect"] }) {
  const [open, setOpen] = useState(true);
  const id = useId();
  const price = billing === "yearly" ? plan.yearly : plan.monthly;

  return (
    <article className="ui-ppc__card" data-featured={plan.badge ? "" : undefined}>
      <p className="ui-ppc__name"><span className="ui-ppc__clip">{plan.name}</span>{plan.badge && <span className="ui-ppc__badge ui-ppc__clip">{plan.badge}</span>}</p>
      <p className="ui-ppc__price"><span className="ui-ppc__amount" aria-label={`$${price}`}><span key={price} className="ui-ppc__digit" aria-hidden="true">${price}</span></span><span className="ui-ppc__per">per month</span></p>
      <p className="ui-ppc__billed">Billed {billing}</p>
      <button type="button" className="ui-ppc__cta" data-primary={plan.badge ? "" : undefined} onClick={() => onSelect?.(plan, billing)}><span className="ui-ppc__clip">Start free trial</span></button>
      <ul className="ui-ppc__limits">{plan.limits.map(({ label, value }, index) => <li key={label}><span className="ui-ppc__limit-label"><span className="ui-ppc__icon"><LimitIcon index={index} /></span><span className="ui-ppc__clip">{label}</span></span><span className="ui-ppc__limit-value ui-ppc__clip">{value}</span></li>)}</ul>
      <button type="button" className="ui-ppc__toggle" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>{open ? "Hide details" : "Show details"}<svg className="ui-ppc__chevron" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="m3 7.5 3-3 3 3" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" /></svg></button>
      <div id={id} className="ui-ppc__details" data-open={open ? "" : undefined} inert={!open}>
        <div className="ui-ppc__details-inner">
          <div className="ui-ppc__section-head"><span className="ui-ppc__eyebrow">Integrations</span><span className="ui-ppc__chip">{plan.sync}</span></div>
          <div className="ui-ppc__section-sub"><span>Native sync</span><span className="ui-ppc__tag">{plan.integrations}</span></div>
          <div className="ui-ppc__apps">{apps.map((name) => <span key={name} className="ui-ppc__app" role="img" aria-label={name} title={name} style={{ backgroundImage: `url(/pricing-plans/${name.toLowerCase().replaceAll(" ", "-")}.svg)`, backgroundSize: "60%", backgroundRepeat: "no-repeat", backgroundPosition: "center" }} />)}</div>
          <ul className="ui-ppc__features">{plan.features.map(({ label, included }) => <li key={label} data-included={included ? "" : undefined}><span className="ui-ppc__mark" aria-hidden="true">{included ? "✓" : "×"}</span><span className="ui-ppc__feature">{label}<span className="ui-ppc__sr"> ({included ? "included" : "not included"})</span></span></li>)}</ul>
        </div>
      </div>
    </article>
  );
}

export function PricingPlans({ plans, title = "Choose your plan", subtitle = "Find the right plan for your team. Start with a 14-day free trial.", onSelect }: PricingPlansProps) {
  const [billing, setBilling] = useState<"monthly" | "yearly">("yearly");
  const options = useRef<(HTMLButtonElement | null)[]>([]);
  const changeWithArrow = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
    event.preventDefault();
    const next = billing === "monthly" ? "yearly" : "monthly";
    setBilling(next);
    options.current[next === "monthly" ? 0 : 1]?.focus();
  };

  return (
    <section className="ui-ppc">
      <header className="ui-ppc__head"><h2 className="ui-ppc__title">{title}</h2><p className="ui-ppc__subtitle">{subtitle}</p></header>
      <div className="ui-ppc__switch" role="radiogroup" aria-label="Billing period" onKeyDown={changeWithArrow} style={{ "--ui-ppc-w1": "74px", "--ui-ppc-w2": "111px" } as CSSProperties}>
        <span className="ui-ppc__thumb" aria-hidden="true" />
        {(["monthly", "yearly"] as const).map((value, index) => <button key={value} ref={(element) => { options.current[index] = element; }} type="button" className="ui-ppc__option" role="radio" aria-checked={billing === value} tabIndex={billing === value ? 0 : -1} onClick={() => setBilling(value)}>{value === "monthly" ? "Monthly" : <>Yearly <span className="ui-ppc__save">−20%</span></>}</button>)}
      </div>
      {plans.length ? <div className="ui-ppc__plans" style={{ "--ui-ppc-cols": Math.min(plans.length, 3) } as CSSProperties}>{plans.map((plan) => <PlanCard key={plan.name} plan={plan} billing={billing} onSelect={onSelect} />)}</div> : <p className="ui-ppc__empty">No plans available.</p>}
    </section>
  );
}
