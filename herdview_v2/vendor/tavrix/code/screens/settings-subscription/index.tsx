/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "./index.css";

import { useId, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { Button } from "../../components/button";
import { SegmentedControl } from "../../components/segmented-control";
import { TextField } from "../../components/text-field";
import {
  CreditCardIcon,
  EmptyState,
  Icon,
  Loading,
  ShellMenu,
  ShellPopover,
  Skeleton,
  UserMultiple02Icon,
  useToast,
  type HugeIcon,
} from "../app-shell";
import {
  ArrowDown01Icon,
  ArrowUpRight01Icon,
  Download04Icon,
  InformationCircleIcon,
  PencilEdit02Icon,
  PlusSignIcon,
  SidebarLeftIcon_r as Cancel01Icon,
  Tick02Icon,
  ViewIcon,
} from "../app-shell/icons";
import { AiBrain01Icon, SparklesIcon } from "../agent-chat/icons";
import { Invoice01Icon } from "../analytics/icons";
import { Database01Icon } from "../assistant-home/icons";
import { SettingsShell, SettingsSkeletonLine, type SettingsShellProps } from "../settings-profile/settings-rows";
import { useReturnFocus } from "../settings-security/focus";
import { MinusSignIcon, WorkflowsIcon } from "./icons";

/*
 * Settings / Billing – the billing page of the settings: the current plan with the upcoming bill (its lines fold
 * out) and four usage meters, the plans (monthly or yearly, −20%) with Enterprise and a comparison table, the
 * Workflows add-on with its run tiers, billing address (edited inline) and card, the invoice history and Cancel
 * subscription, which asks first in a small popover. Every action is confirmed with a toast.
 * Upstream injects the styles as <style href="ui-settings-subscription">; the ui-sb2-* prefix is upstream's.
 */


export type BillingPlan = { id: string; name: string; price: number; seats: number; renews: string };
export type BillingFeature = { strong?: string; text: string; limited?: boolean };
export type BillingOffer = { id: string; name: string; blurb: string; price: number; lead?: string; features: BillingFeature[] };
export type BillingUsage = {
  id: string;
  label: string;
  icon: HugeIcon;
  used: number;
  limit: number;
  /** After both numbers, e.g. " GB" */
  unit: string;
  /** An ⓘ after the label with this text */
  info?: string;
  /** A + that opens Members */
  add?: boolean;
};
export type BillingRunTier = { id: string; label: string; runs: number; price: number };
export type BillingInvoice = { id: string; total: number; date: string };
export type BillingAddress = { email: string; company: string; address: string; vat: string };
export type BillingPeriod = "monthly" | "yearly";

/** The plan the workspace is on */
export const billingPlan: BillingPlan = { id: "pro", name: "Pro", price: 49, seats: 6, renews: "Dec 6, 2026" };

/** The plans to upgrade to; the last one is highlighted */
export const billingOffers: BillingOffer[] = [
  {
    id: "team",
    name: "Team",
    blurb: "Chat and agents for your whole team",
    price: 69,
    features: [
      { text: "Chat with the leading models in one place" },
      { text: "Your own agents, skills and integrations" },
      { strong: "Workflows", text: "2,500 runs per month" },
      { text: "SSO, SCIM and SAML" },
      { strong: "Meetings", text: "10 recordings per member a month", limited: true },
      { strong: "Apps", text: "share each app with up to 5 people", limited: true },
    ],
  },
  {
    id: "business",
    name: "Business",
    blurb: "Unlimited meetings and app sharing, for the whole company",
    price: 89,
    lead: "Everything in Team, plus:",
    features: [
      { strong: "Unlimited meetings", text: "record, transcribe and sum up every one" },
      { strong: "Unlimited app sharing", text: "with anyone, any group or the whole workspace" },
      { strong: "4× the workflow runs", text: "10,000 per month" },
      { strong: "Governance", text: "for compliance and access control" },
    ],
  },
];

/** Rows of the comparison table: values for the current plan, then each offer */
export const billingComparison: { label: string; values: string[] }[] = [
  { label: "Members", values: ["Up to 10", "Unlimited", "Unlimited"] },
  { label: "Credits a month", values: ["50,000", "150,000", "400,000"] },
  { label: "Storage", values: ["100 GB", "1 TB", "5 TB"] },
  { label: "Workflow runs", values: ["1,000", "2,500", "10,000"] },
  { label: "Meeting recordings", values: ["3 per member", "10 per member", "Unlimited"] },
  { label: "SSO & SCIM", values: ["—", "✓", "✓"] },
  { label: "Audit log", values: ["—", "30 days", "1 year"] },
];

/** Tiers of the Workflows Business add-on */
export const billingRunTiers: BillingRunTier[] = [
  { id: "10k", label: "10k workflow runs / month", runs: 10000, price: 189 },
  { id: "40k", label: "40k workflow runs / month", runs: 40000, price: 539 },
  { id: "100k", label: "100k workflow runs / month", runs: 100000, price: 1190 },
];

export const billingUsage: BillingUsage[] = [
  { id: "seats", label: "Seats", icon: UserMultiple02Icon, used: 6, limit: 10, unit: "", add: true },
  {
    id: "credits",
    label: "Credits",
    icon: SparklesIcon,
    used: 34000,
    limit: 50000,
    unit: "",
    info: "Model use draws on credits; they reset with every bill",
  },
  { id: "storage", label: "Storage", icon: Database01Icon, used: 42.6, limit: 100, unit: " GB" },
  { id: "runs", label: "Agent runs", icon: AiBrain01Icon, used: 2310, limit: 2500, unit: "" },
];

export const billingInvoices: BillingInvoice[] = [
  { id: "INV-2026-0011", total: 294, date: "Nov 6, 2026" },
  { id: "INV-2026-0010", total: 294, date: "Oct 6, 2026" },
  { id: "INV-2026-0009", total: 245, date: "Sep 6, 2026" },
  { id: "INV-2026-0008", total: 245, date: "Aug 6, 2026" },
];

export const billingAddress: BillingAddress = {
  email: "billing@acme.com",
  company: "Acme Inc.",
  address: "Mariahilfer Straße 1, 1060 Vienna, Austria",
  vat: "",
};

/** "$49", "$12.50" – cents only when there are any once rounded (12.999 is "$13", not "$13.00") */
export const formatMoney = (value: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: Math.round(value * 100) % 100 === 0 ? 0 : 2,
  }).format(value);

const numberFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });

/** The yearly price is 20% off, rounded to whole dollars once */
const periodPrice = (price: number, period: BillingPeriod) => (period === "yearly" ? Math.round(price * 0.8) : price);

/* Widths of the gray bars while loading: usage values, billing facts per line, invoice cells */
const skeletonUsageWidths = [48, 80, 76, 72];
const skeletonFactWidths = [[112], [64], [220, 128], [80]];
const skeletonInvoiceWidths = [
  [64, 40, 72],
  [96, 40, 72],
  [96, 40, 72],
  [96, 40, 68],
  [96, 40, 72],
];

const addressFields = ["email", "company", "address", "vat"] as const;
const addressLabels: Record<keyof BillingAddress, string> = {
  email: "Email",
  company: "Company",
  address: "Address",
  vat: "VAT number",
};
const addressAutoComplete: Record<keyof BillingAddress, string> = {
  email: "email",
  company: "organization",
  address: "street-address",
  vat: "off",
};

export type SettingsSubscriptionScreenProps = Omit<SettingsShellProps, "active" | "children"> & {
  /** While billing loads: the plan, bill, usage, details and invoices as gray shapes */
  loading?: boolean;
  /** A new subscription: the history shows "No invoices yet" with a Preview first bill button */
  empty?: boolean;
};

/** A section that turns into the shell's Loading (role="status") while loading */
function BillingSection({
  loading,
  label,
  className,
  children,
}: {
  loading?: boolean;
  label: string;
  className: string;
  children: ReactNode;
}) {
  return loading ? (
    <Loading label={`Loading ${label.toLowerCase()}`} className={className}>
      {children}
    </Loading>
  ) : (
    <section className={className} aria-label={label}>
      {children}
    </section>
  );
}

export function SettingsSubscriptionScreen({ loading, empty, ...shellProps }: SettingsSubscriptionScreenProps) {
  /* The plans heading's id, unique per screen so "See plans" scrolls this screen's list */
  const plansId = useId();
  const [toast, showToast] = useToast();
  const [period, setPeriod] = useState<BillingPeriod>("monthly");
  const [billOpen, setBillOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [tier, setTier] = useState(billingRunTiers[1]);
  const [confirming, setConfirming] = useState(false);
  const [address, setAddress] = useState(billingAddress);
  const [draft, setDraft] = useState<BillingAddress | null>(null);
  const editRef = useReturnFocus(!!draft && "address");
  const cancelRef = useRef<HTMLButtonElement>(null);

  const plan = billingPlan;
  const lastOffer = billingOffers.length - 1;
  const total = plan.price * plan.seats;
  const showLines = billOpen && !loading;

  const closeConfirm = () => {
    const inside = cancelRef.current?.parentElement?.contains(document.activeElement);
    setConfirming(false);
    if (inside) setTimeout(() => cancelRef.current?.focus());
  };
  const saveAddress = (e: FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    setAddress(draft);
    setDraft(null);
    showToast("Billing address saved");
  };
  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <SettingsShell active="Billing" {...shellProps}>
      <div className="ui-as-page ui-sb2">
        <header className="ui-sb2-top">
          <div>
            <h1 className="ui-as-page-title">Billing</h1>
            <p className="ui-as-page-sub">See your plan, what you pay and what you&apos;ve used.</p>
          </div>
          <a className="ui-sb2-docs" href="#billing-docs">
            Open docs
            <Icon icon={ArrowUpRight01Icon} size={14} />
          </a>
        </header>

        <BillingSection loading={loading} className="ui-sb2-overview" label="Current plan">
          <div className="ui-sb2-overview__main">
            <div className="ui-sb2-plan">
              <span className="ui-sb2-plan__mark" aria-hidden="true">
                <Icon icon={SparklesIcon} size={18} />
              </span>
              {loading ? (
                <span data-skel="">
                  <b>
                    <SettingsSkeletonLine width={84} bar={11} />
                  </b>
                  <small>
                    <SettingsSkeletonLine inline width={232} />
                  </small>
                </span>
              ) : (
                <span>
                  <b>{plan.name} plan</b>
                  <small>
                    {formatMoney(plan.price)} per member / month, billed {period === "yearly" ? "yearly" : "monthly"}
                  </small>
                </span>
              )}
            </div>
            <Button size="sm" onClick={() => scrollTo(plansId)}>
              Explore plans
            </Button>
          </div>
          <div className="ui-sb2-overview__bill">
            <span className="ui-sb2-bill__head">
              <b>Upcoming bill</b>
              <span
                title="Seats and add-ons for the next period, before tax"
                role="img"
                aria-label="Seats and add-ons for the next period, before tax"
              >
                <Icon icon={InformationCircleIcon} size={14} />
              </span>
            </span>
            <small>{loading ? <SettingsSkeletonLine width={128} /> : `Renews on ${plan.renews}`}</small>
            <span className="ui-sb2-bill__row">
              <button
                type="button"
                className="ui-sb2-link"
                aria-expanded={showLines}
                disabled={loading}
                onClick={() => setBillOpen((open) => !open)}
              >
                {showLines ? "Hide details" : "Show details"}
                <Icon icon={ArrowDown01Icon} size={13} />
              </button>
              <b className="ui-sb2-bill__total">
                {loading ? <SettingsSkeletonLine width={72} bar={14} /> : formatMoney(total)}
              </b>
            </span>
            {showLines && (
              <dl className="ui-sb2-bill__lines">
                <div>
                  <dt>
                    {plan.name} · {plan.seats} seats × {formatMoney(plan.price)}
                  </dt>
                  <dd>{formatMoney(total)}</dd>
                </div>
                <div>
                  <dt>Workflows · Starter</dt>
                  <dd>Included</dd>
                </div>
                <div>
                  <dt>Tax</dt>
                  <dd>Added at checkout</dd>
                </div>
              </dl>
            )}
          </div>
          <div className="ui-sb2-usage">
            {billingUsage.map((item, i) => {
              /* Share used, 0–1 (an empty or zero limit counts as nothing used) */
              const share = item.limit > 0 ? Math.min(1, Math.max(0, item.used / item.limit)) : 0;
              return (
                <div key={item.id} className="ui-sb2-usage__item">
                  <span className="ui-sb2-usage__head">
                    <Icon icon={item.icon} size={15} />
                    <b>{item.label}</b>
                    {item.info && (
                      <span title={item.info} role="img" aria-label={item.info}>
                        <Icon icon={InformationCircleIcon} size={13} />
                      </span>
                    )}
                    {item.add && (
                      <button
                        type="button"
                        className="ui-as-icon-btn"
                        aria-label="Add seats"
                        onClick={() => shellProps.onNavigate?.("Members")}
                      >
                        <Icon icon={PlusSignIcon} size={14} />
                      </button>
                    )}
                  </span>
                  {loading ? (
                    <>
                      <span className="ui-sb2-usage__value" data-skel="">
                        <SettingsSkeletonLine width={skeletonUsageWidths[i]} bar={8} />
                      </span>
                      <span className="ui-sb2-usage__bar" />
                    </>
                  ) : (
                    <>
                      <span className="ui-sb2-usage__value">
                        <b>
                          {numberFormat.format(item.used)}
                          {item.unit}
                        </b>{" "}
                        / {numberFormat.format(item.limit)}
                        {item.unit}
                      </span>
                      <span
                        className="ui-sb2-usage__bar"
                        data-high={share >= 0.9 || undefined}
                        role="img"
                        aria-label={`${Math.round(share * 100)}% used`}
                      >
                        <i style={{ width: `${share * 100}%` }} />
                      </span>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </BillingSection>

        <div className="ui-sb2-head ui-sb2-head--row" id={plansId}>
          <span>
            <h2>Plans &amp; add-ons</h2>
            <p>Change your plan any time – we prorate the difference.</p>
          </span>
          <SegmentedControl
            size="sm"
            aria-label="Billing period"
            value={period}
            onChange={setPeriod}
            options={[
              { value: "monthly", label: "Monthly" },
              { value: "yearly", label: "Yearly", badge: "−20%" },
            ]}
          />
        </div>
        <section className="ui-sb2-tray" aria-label="Plans">
          <div className="ui-sb2-tray__head">
            <span className="ui-sb2-tray__mark" aria-hidden="true">
              <Icon icon={SparklesIcon} size={16} />
            </span>
            <span>
              <small>Plan</small>
              <b>Chat, agents, meetings &amp; apps</b>
            </span>
            <span className="ui-sb2-tray__end">
              {!loading && <span className="ui-sb2-muted">{plan.seats} members</span>}
              <Button size="sm" variant="secondary" onClick={() => shellProps.onNavigate?.("Members")}>
                Manage members
              </Button>
            </span>
          </div>
          {loading ? (
            <Loading label="Loading current plan" className="ui-sb2-current">
              <b>
                <SettingsSkeletonLine width={32} bar={11} />
              </b>
              <span className="ui-sb2-tag">Current plan</span>
              <span className="ui-sb2-current__price">
                <SettingsSkeletonLine inline width={164} />
              </span>
            </Loading>
          ) : (
            <div className="ui-sb2-current">
              <b>{plan.name}</b>
              <span className="ui-sb2-tag">Current plan</span>
              <span className="ui-sb2-current__price">
                <b>{formatMoney(periodPrice(plan.price, period))}</b> per member / month
              </span>
            </div>
          )}
          <div className="ui-sb2-cards">
            {billingOffers.map((offer, i) => (
              <article key={offer.id} className="ui-sb2-card" data-pick={i === lastOffer || undefined}>
                <h3>{offer.name}</h3>
                <p className="ui-sb2-card__blurb">{offer.blurb}</p>
                {/* Keyed by the period, so a new price rises in */}
                <b key={period} className="ui-sb2-card__price">
                  {formatMoney(periodPrice(offer.price, period))}
                </b>
                <small className="ui-sb2-muted">
                  per member / month{period === "yearly" && ", billed yearly"} · models included
                </small>
                {offer.lead && <span className="ui-sb2-card__lead">{offer.lead}</span>}
                <ul>
                  {offer.features.map((feature, j) => (
                    <li key={j} data-limited={feature.limited || undefined}>
                      <Check limited={feature.limited} />
                      <span>
                        {feature.strong && <b>{feature.strong}: </b>}
                        {feature.text}
                      </span>
                    </li>
                  ))}
                </ul>
                <Button
                  size="sm"
                  variant={i === lastOffer ? "primary" : "secondary"}
                  onClick={() => showToast(`Upgrading to ${offer.name} – opening checkout`)}
                >
                  Upgrade to {offer.name}
                </Button>
              </article>
            ))}
          </div>
          <p className="ui-sb2-muted ui-sb2-byok">
            Using your own model keys? <a href="#byok">See pricing for your own keys</a>
          </p>
          <div className="ui-sb2-enterprise">
            <span>
              <b>Enterprise</b>
              <small>For large rollouts: volume pricing, a dedicated deployment and personal support</small>
            </span>
            <Button size="sm" variant="secondary" onClick={() => showToast("We'll be in touch within a day")}>
              Contact sales
            </Button>
          </div>
          <button
            type="button"
            className="ui-sb2-link ui-sb2-compare-toggle"
            aria-expanded={compareOpen}
            onClick={() => setCompareOpen((open) => !open)}
          >
            <Icon icon={ArrowDown01Icon} size={13} />
            Compare plans
          </button>
          {compareOpen && (
            <div className="ui-sb2-compare" role="table" aria-label="Compare plans">
              <div className="ui-sb2-compare__row ui-sb2-compare__row--head" role="row">
                <span role="columnheader" />
                <span role="columnheader">{plan.name}</span>
                {billingOffers.map((offer) => (
                  <span key={offer.id} role="columnheader">
                    {offer.name}
                  </span>
                ))}
              </div>
              {billingComparison.map((row) => (
                <div key={row.label} className="ui-sb2-compare__row" role="row">
                  <span role="rowheader">{row.label}</span>
                  {row.values.map((value, i) => (
                    <span key={i} role="cell">
                      {value}
                    </span>
                  ))}
                </div>
              ))}
            </div>
          )}

          <div className="ui-sb2-tray__head ui-sb2-tray__head--addon">
            <span className="ui-sb2-tray__mark" aria-hidden="true">
              <Icon icon={WorkflowsIcon} size={16} />
            </span>
            <span>
              <small>Add-on</small>
              <b>Workflows</b>
            </span>
            <span className="ui-sb2-tray__end">
              <Button size="sm" variant="secondary" onClick={() => shellProps.onNavigate?.("Workflows")}>
                Manage workflows
              </Button>
            </span>
          </div>
          <div className="ui-sb2-cards">
            <article className="ui-sb2-card">
              <h3>Starter</h3>
              <b className="ui-sb2-card__price ui-sb2-card__price--quiet">Included</b>
              <ul>
                <li>
                  <Check />
                  <span>2,500 runs / month</span>
                </li>
                <li>
                  <Check />
                  <span>Model use in workflows is billed at API prices</span>
                </li>
              </ul>
              <Button size="sm" variant="secondary" disabled>
                Current plan
              </Button>
            </article>
            <article className="ui-sb2-card" data-pick="">
              <h3>Business</h3>
              <b className="ui-sb2-card__price">{formatMoney(tier.price)}</b>
              <small className="ui-sb2-muted">per workspace / month</small>
              <ShellMenu
                items={billingRunTiers.map((option) => ({
                  label: option.label,
                  icon: WorkflowsIcon,
                  checked: option.id === tier.id,
                  onSelect: () => setTier(option),
                }))}
                trigger={({ open, toggle }) => (
                  <button
                    type="button"
                    className="ui-sb2-select"
                    aria-label="Workflow runs"
                    aria-expanded={open}
                    onClick={toggle}
                  >
                    <span>{tier.label}</span>
                    <Icon icon={ArrowDown01Icon} size={14} />
                  </button>
                )}
              />
              <ul>
                <li>
                  <Check />
                  <span>{numberFormat.format(tier.runs)} runs / month</span>
                </li>
                <li>
                  <Check />
                  <span>Model use in workflows is billed at API prices</span>
                </li>
              </ul>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => showToast(`Workflows Business – ${tier.label} – opening checkout`)}
              >
                Upgrade
              </Button>
            </article>
          </div>
        </section>

        <div className="ui-sb2-head">
          <h2>Billing details</h2>
          <p>Where the invoices go and how they&apos;re paid.</p>
        </div>
        <div className="ui-sb2-details">
          <BillingSection loading={loading} className="ui-sb2-box" label="Billing address">
            <header>
              <span>
                <b>Address</b>
                <small>Shown on every invoice</small>
              </span>
              {!draft && (
                <button
                  ref={editRef("address")}
                  type="button"
                  className="ui-as-tool"
                  aria-label="Edit address"
                  disabled={loading}
                  onClick={() => setDraft(address)}
                >
                  <Icon icon={PencilEdit02Icon} size={15} />
                </button>
              )}
            </header>
            {loading ? (
              <dl className="ui-sb2-facts" data-skel="">
                {addressFields.map((field, i) => (
                  <div key={field}>
                    <dt>{addressLabels[field]}</dt>
                    <dd>
                      {skeletonFactWidths[i].map((width, j) => (
                        <SettingsSkeletonLine key={j} width={width} />
                      ))}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : draft ? (
              <form className="ui-sb2-form" onSubmit={saveAddress} onKeyDown={(e) => e.key === "Escape" && setDraft(null)}>
                {addressFields.map((field, i) => (
                  <TextField
                    key={field}
                    label={addressLabels[field]}
                    optional={field === "vat"}
                    value={draft[field]}
                    autoFocus={i === 0}
                    type={field === "email" ? "email" : "text"}
                    autoComplete={addressAutoComplete[field]}
                    onChange={(e) => setDraft({ ...draft, [field]: e.target.value })}
                  />
                ))}
                <span className="ui-sb2-form__end">
                  <Button size="sm" variant="ghost" type="button" onClick={() => setDraft(null)}>
                    Cancel
                  </Button>
                  <Button size="sm" type="submit">
                    Save
                  </Button>
                </span>
              </form>
            ) : (
              <dl className="ui-sb2-facts">
                <div>
                  <dt>Email</dt>
                  <dd>{address.email}</dd>
                </div>
                <div>
                  <dt>Company</dt>
                  <dd>{address.company}</dd>
                </div>
                <div>
                  <dt>Address</dt>
                  <dd>{address.address}</dd>
                </div>
                <div>
                  <dt>VAT number</dt>
                  <dd data-empty={address.vat ? undefined : ""}>{address.vat || "Not provided"}</dd>
                </div>
              </dl>
            )}
          </BillingSection>
          <BillingSection loading={loading} className="ui-sb2-box" label="Payment method">
            <header>
              <span>
                <b>Payment</b>
                <small>Charged on every renewal</small>
              </span>
              <button
                type="button"
                className="ui-as-tool"
                aria-label="Add payment method"
                disabled={loading}
                onClick={() => showToast("Opening a secure form to add a card")}
              >
                <Icon icon={PlusSignIcon} size={15} />
              </button>
            </header>
            {loading ? (
              <div className="ui-sb2-card-row" data-skel="">
                <Skeleton width={40} height={26} radius={5} />
                <span>
                  <b>
                    <SettingsSkeletonLine width={96} />
                  </b>
                  <small>
                    <SettingsSkeletonLine width={88} bar={8} />
                  </small>
                </span>
                <Skeleton width={50} height={20} radius={5} />
              </div>
            ) : (
              <div className="ui-sb2-card-row">
                <span className="ui-sb2-visa" aria-hidden="true">
                  VISA
                </span>
                <span>
                  <b>Visa •••• 4242</b>
                  <small>Expires 08/2028</small>
                </span>
                <span className="ui-sb2-tag">Default</span>
              </div>
            )}
            <p className="ui-sb2-muted ui-sb2-box__note">
              <Icon icon={CreditCardIcon} size={14} />
              Cards are stored by our payment provider – never on our servers.
            </p>
          </BillingSection>
        </div>

        <div className="ui-sb2-head">
          <h2>History</h2>
          <p>Your past invoices and payments.</p>
        </div>
        {loading ? (
          <Loading label="Loading invoices" className="ui-sb2-history">
            <div className="ui-sb2-history__row ui-sb2-history__row--head" data-skel="">
              <span>Reference</span>
              <span>Total incl. tax</span>
              <span>Date</span>
              <span />
            </div>
            {skeletonInvoiceWidths.map(([reference, amount, date], i) => (
              <div key={i} className="ui-sb2-history__row" data-skel="" data-upcoming={i === 0 ? "" : undefined}>
                <span>
                  <Skeleton width={reference} height={10} />
                </span>
                <span>
                  <Skeleton width={amount} height={10} />
                </span>
                <span>
                  <Skeleton width={date} height={10} />
                </span>
                <span className="ui-sb2-history__end">
                  <Skeleton className="ui-sb2-skel-tag" width={i ? 38 : 62} height={20} radius={5} />
                  <span className="ui-sb2-skel-icon" />
                </span>
              </div>
            ))}
          </Loading>
        ) : empty ? (
          <EmptyState
            icon={Invoice01Icon}
            title="No invoices yet"
            text={`Invoices show up here after your first bill on ${plan.renews}.`}
            action={
              <Button
                variant="secondary"
                size="sm"
                icon={<Icon icon={ViewIcon} size={15} />}
                onClick={(e) => {
                  setBillOpen(true);
                  e.currentTarget
                    .closest(".ui-sb2")
                    ?.querySelector(".ui-sb2-overview")
                    ?.scrollIntoView({ behavior: "smooth", block: "start" });
                }}
              >
                Preview first bill
              </Button>
            }
          />
        ) : (
          <div className="ui-sb2-history" role="table" aria-label="Invoices">
            <div className="ui-sb2-history__row ui-sb2-history__row--head" role="row">
              <span role="columnheader">Reference</span>
              <span role="columnheader">Total incl. tax</span>
              <span role="columnheader">Date</span>
              <span role="columnheader" aria-label="Status" />
            </div>
            <div className="ui-sb2-history__row" role="row" data-upcoming="">
              <span role="cell">Upcoming</span>
              <span role="cell">{formatMoney(total)}</span>
              <span role="cell">{plan.renews}</span>
              <span role="cell" className="ui-sb2-history__end">
                <span className="ui-sb2-tag">Upcoming</span>
                <button
                  type="button"
                  className="ui-as-icon-btn"
                  aria-label="Preview upcoming invoice"
                  onClick={() => setBillOpen(true)}
                >
                  <Icon icon={ViewIcon} size={15} />
                </button>
              </span>
            </div>
            {billingInvoices.map((invoice, i) => (
              <div
                key={invoice.id}
                className="ui-sb2-history__row ui-as-rise"
                role="row"
                style={{ "--i": i } as CSSProperties}
              >
                <span role="cell" title={invoice.id}>
                  {invoice.id}
                </span>
                <span role="cell">{formatMoney(invoice.total)}</span>
                <span role="cell">{invoice.date}</span>
                <span role="cell" className="ui-sb2-history__end">
                  <span className="ui-sb2-tag" data-tone="paid">
                    Paid
                  </span>
                  <button
                    type="button"
                    className="ui-as-icon-btn"
                    aria-label={`Download ${invoice.id}`}
                    onClick={() => showToast(`${invoice.id}.pdf downloaded`)}
                  >
                    <Icon icon={Download04Icon} size={15} />
                  </button>
                </span>
              </div>
            ))}
          </div>
        )}

        <span className="ui-as-anchor ui-sb2-cancel">
          <Button
            ref={cancelRef}
            size="sm"
            variant="secondary"
            icon={<Icon icon={Cancel01Icon} size={14} />}
            aria-expanded={confirming}
            disabled={loading}
            onClick={() => setConfirming((open) => !open)}
          >
            Cancel subscription
          </Button>
          <ShellPopover open={confirming} onClose={closeConfirm} side="top" className="ui-as-menu ui-sb2-confirm">
            <b>Cancel your subscription?</b>
            <span>
              You keep {plan.name} until {plan.renews}, then the workspace moves to Free.
            </span>
            <span className="ui-sb2-form__end">
              <Button size="sm" variant="ghost" autoFocus onClick={closeConfirm}>
                Keep plan
              </Button>
              <Button
                size="sm"
                variant="destructive"
                onClick={() => {
                  closeConfirm();
                  showToast(`Cancelled – ${plan.name} stays until ${plan.renews}`);
                }}
              >
                Cancel subscription
              </Button>
            </span>
          </ShellPopover>
        </span>
      </div>
      {toast}
    </SettingsShell>
  );
}

/** The round tick (or dash, for limited features) before a feature */
function Check({ limited }: { limited?: boolean }) {
  return (
    <span className="ui-sb2-check" data-limited={limited || undefined} aria-hidden="true">
      <Icon icon={limited ? MinusSignIcon : Tick02Icon} size={11} />
    </span>
  );
}
