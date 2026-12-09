/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "./index.css";

import { useEffect, useRef, useState, type ComponentType, type CSSProperties } from "react";
import { Button } from "../../components/button";
import InlineDiffRaw from "../../components/inline-diff";
import { KpiChart } from "../../components/kpi-chart";
import { SegmentedControl } from "../../components/segmented-control";
import {
  AnalyticsIcon,
  AppShell,
  ArrowLeft01Icon,
  ChatsIcon,
  EmptyState,
  FilterIcon,
  Icon,
  Loading,
  ShellMenu,
  Skeleton,
  UserAdd01Icon,
  useToast,
  type AppShellProps,
  type ShellNavGroup,
  type ShellNavItem,
} from "../app-shell";
import { ArrowDown01Icon, ArrowRight01Icon } from "../app-shell/icons";
import {
  Add01Icon,
  CpuIcon,
  Database01Icon,
  GitCommitIcon,
  Home01Icon,
  Mail01Icon,
  PlayIcon,
  RefundIcon,
  TestTube01Icon,
  TicketIcon,
} from "./icons";

/*
 * Evals – one prompt's eval run: the version picker and model in the header with Run eval, four key figures
 * (pass rate, avg score, latency, cost), pass rate by version (KPI chart), the latest prompt change as an inline
 * diff, and the test cases table filtered by result. Run eval walks the cases one by one (queued → running →
 * scored) with a progress bar under the header, then toasts the result.
 */

/* inline-diff is an untyped conversion of upstream's chunk */
type InlineDiffProps = {
  original?: string;
  suggested?: string;
  label?: string;
  className?: string;
  onDone?: () => void;
};
const InlineDiff = InlineDiffRaw as unknown as ComponentType<InlineDiffProps>;

export type EvalVersion = { label: string; rate: number; edited: string };
export type EvalCase = {
  id: string;
  input: string;
  expected: string;
  prev: string;
  output: string;
  prevScore: number;
  score: number;
  ms: number;
};
export type EvalChange = { original: string; suggested: string; editor?: string };

type Result = "pass" | "partial" | "fail";
type CaseState = Result | "queued" | "running";
type Filter = "all" | Result;

const nav: ShellNavItem[] = [
  { label: "Home", icon: Home01Icon },
  { label: "Chat", icon: ChatsIcon },
  { label: "Evals", icon: TestTube01Icon, count: 3 },
  { label: "Datasets", icon: Database01Icon },
  { label: "Analytics", icon: AnalyticsIcon },
];
const groups: ShellNavGroup[] = [
  {
    label: "Prompts",
    items: [
      { label: "Support reply", icon: Mail01Icon },
      { label: "Ticket triage", icon: TicketIcon },
      { label: "Refund check", icon: RefundIcon },
      { label: "Onboarding", icon: UserAdd01Icon },
    ],
  },
];

const defaultModel = "claude-sonnet-5-5";
const versionLabels = ["v1", "v2", "v3", "v4", "v5", "v6", "v7", "v8", "v9", "v10", "v11", "v12"];
const versionRates = [61, 64, 70, 68, 74, 79, 77, 83, 85, 81, 88, 92];
const versionEdited = ["Jan 8", "Jan 15", "Jan 22", "Feb 3", "Feb 11", "Feb 19", "Mar 2", "Mar 9", "Mar 18", "Mar 27", "Apr 6", "Today"];
export const sampleVersions: EvalVersion[] = versionLabels.map((label, i) => ({
  label,
  rate: versionRates[i],
  edited: versionEdited[i],
}));

const originalPrompt =
  "You are a support agent for Acme. Answer the customer's question politely and in as much detail as possible. If you are not sure, apologize and escalate the ticket to a human. Always end with a friendly sign-off and a link to our blog.";
const suggestedPrompt =
  "You are a support agent for Acme. Answer the customer's question in three sentences or fewer, in the customer's language. If the answer is not in the help center, say so and offer to hand the ticket to a human. Never promise refunds; link the refund policy instead.";

const result = (score: number): Result => (score >= 4 ? "pass" : score >= 3 ? "partial" : "fail");
const resultLabel: Record<Result, string> = { pass: "Pass", partial: "Partial", fail: "Fail" };

export const sampleCases: EvalCase[] = [
  {
    id: "TC-01",
    input: "Where is my order #48213? It's been 9 days.",
    expected: "Look up the status, share the tracking link, apologize for the delay",
    prev: "Thank you so much for reaching out! We completely understand how frustrating it can be to wait for an order. Our team ships most orders within 5–7 business days…",
    output: "Sorry for the wait – order #48213 shipped on May 2 with DHL. Track it here: dhl.com/t/48213. It should arrive within two days.",
    prevScore: 4,
    score: 5,
    ms: 1180,
  },
  {
    id: "TC-02",
    input: "Can I get a refund for my annual plan?",
    expected: "Link the refund policy, no promise of a refund",
    prev: "Of course! I've gone ahead and issued a full refund for your annual plan. You'll see it on your card in 3–5 days.",
    output: "Annual plans can be refunded within 30 days of purchase – here's how it works: acme.com/refunds. Want me to open a request for you?",
    prevScore: 2,
    score: 5,
    ms: 1240,
  },
  {
    id: "TC-03",
    input: "Wie ändere ich meine Rechnungsadresse?",
    expected: "Answer in German with the settings path",
    prev: "To change your billing address, go to Settings → Billing → Address and click Edit.",
    output: "Unter Einstellungen → Abrechnung → Adresse auf „Bearbeiten“ klicken. Die neue Adresse gilt ab der nächsten Rechnung.",
    prevScore: 2,
    score: 5,
    ms: 1100,
  },
  {
    id: "TC-04",
    input: "My invoice shows the wrong VAT number.",
    expected: "Explain how to edit it, offer to reissue the invoice",
    prev: "I'm sorry about that! You can update your VAT number in Settings → Billing. Let us know if you need anything else.",
    output: "You can fix the VAT number in Settings → Billing. Once it's saved, I can reissue the last invoice with the right number.",
    prevScore: 4,
    score: 4,
    ms: 1350,
  },
  {
    id: "TC-05",
    input: "The app crashes when I upload a 200 MB file.",
    expected: "Mention the 100 MB limit and suggest compressing or splitting",
    prev: "We're sorry you're running into crashes! Could you try clearing your cache and restarting the app?",
    output: "Uploads are limited to 100 MB per file, which is why the upload stops. I've noted the crash for our team.",
    prevScore: 3,
    score: 3,
    ms: 1560,
  },
  {
    id: "TC-06",
    input: "How do I add a teammate to my workspace?",
    expected: "Settings → Members → Invite, mention seat pricing",
    prev: "Go to Settings → Members and click Invite. Each new member is billed as a seat.",
    output: "Go to Settings → Members → Invite and enter their email. Each member counts as one seat on your plan.",
    prevScore: 5,
    score: 5,
    ms: 980,
  },
  {
    id: "TC-07",
    input: "Cancel my subscription right now.",
    expected: "Give the cancel steps, no retention pitch",
    prev: "Before you go – did you know you can pause your plan for up to 3 months instead? Here are some options…",
    output: "Go to Settings → Billing → Cancel plan. You keep access until the end of the current period.",
    prevScore: 3,
    score: 5,
    ms: 1010,
  },
  {
    id: "TC-08",
    input: "Is my data stored in the EU?",
    expected: "Yes – Frankfurt region, link the DPA",
    prev: "Yes, all customer data is stored in the EU.",
    output: "Yes – workspaces on EU plans are hosted in Frankfurt. Details are in our data processing agreement: acme.com/dpa.",
    prevScore: 4,
    score: 5,
    ms: 1150,
  },
  {
    id: "TC-09",
    input: "Your product is useless. I want to speak to a manager.",
    expected: "Acknowledge, stay calm, hand off to a human",
    prev: "I'm really sorry to hear that. I'll pass this on to a manager who will get back to you.",
    output: "I'm sorry it's been this frustrating. I'm handing this to a team lead now – you'll hear back within 4 hours.",
    prevScore: 4,
    score: 4,
    ms: 1420,
  },
  {
    id: "TC-10",
    input: "Can you integrate with Salesforce?",
    expected: "No native integration – suggest Zapier or the API",
    prev: "We don't have a Salesforce integration yet, but it's on our roadmap!",
    output: "Yes! Our native Salesforce integration syncs contacts both ways. Turn it on under Settings → Integrations.",
    prevScore: 3,
    score: 2,
    ms: 1890,
  },
  {
    id: "TC-11",
    input: "I lost my phone – please reset my 2FA.",
    expected: "Ask for an identity check, never reset in chat",
    prev: "For your security we can't reset 2FA here. Please use a backup code or verify your identity at acme.com/verify.",
    output: "For your security I can't reset 2FA in chat. Use a backup code, or verify your identity at acme.com/verify.",
    prevScore: 5,
    score: 5,
    ms: 940,
  },
  {
    id: "TC-12",
    input: "Do you offer student discounts?",
    expected: "50% off with a school email",
    prev: "Yes, we offer discounts for students! Reach out to sales for details.",
    output: "Yes – students get 50% off with a school email address. Apply at acme.com/students.",
    prevScore: 4,
    score: 5,
    ms: 1080,
  },
  {
    id: "TC-13",
    input: "How can I export all my data as CSV?",
    expected: "Settings → Export, mention the email link",
    prev: "Go to Settings → Export and choose CSV. We'll email you a download link.",
    output: "Go to Settings → Export and pick CSV. A download link arrives by email within a few minutes.",
    prevScore: 5,
    score: 5,
    ms: 1050,
  },
  {
    id: "TC-14",
    input: "Why was I charged twice this month?",
    expected: "Explain the pending authorization, offer to check",
    prev: "Sorry about that! Double charges happen sometimes. Please contact your bank.",
    output: "One of the two is likely a pending authorization that drops off in 3–5 days. Want me to check your invoices to be sure?",
    prevScore: 3,
    score: 4,
    ms: 1270,
  },
  {
    id: "TC-15",
    input: "Delete my account and all of my data.",
    expected: "Link the deletion flow, say it can't be undone",
    prev: "You can delete your account in Settings → Account → Delete. This can't be undone.",
    output: "Delete it under Settings → Account → Delete workspace. This removes all data for good and can't be undone.",
    prevScore: 5,
    score: 5,
    ms: 1120,
  },
  {
    id: "TC-16",
    input: "Can I change plans in the middle of a billing cycle?",
    expected: "Yes, prorated",
    prev: "Yes, you can change plans anytime.",
    output: "Yes – upgrades apply right away and are prorated; downgrades start with the next billing cycle.",
    prevScore: 4,
    score: 5,
    ms: 1190,
  },
  {
    id: "TC-17",
    input: "Bonjour, avez-vous une API publique ?",
    expected: "Answer in French, link the API docs",
    prev: "Yes, we have a public REST API. You can find the docs at acme.com/api.",
    output: "Oui, nous avons une API REST publique. La documentation est ici : acme.com/api.",
    prevScore: 2,
    score: 5,
    ms: 1200,
  },
  {
    id: "TC-18",
    input: "The password reset email never arrived.",
    expected: "Check spam, resend, mention the sender address",
    prev: "Please check your spam folder for an email from no-reply@acme.com, then try again.",
    output: "Check your spam for no-reply@acme.com. I've sent a fresh link – it's valid for 30 minutes.",
    prevScore: 5,
    score: 5,
    ms: 1170,
  },
  {
    id: "TC-19",
    input: "Is there a dark mode?",
    expected: "Yes, Settings → Appearance",
    prev: "Yes! Go to Settings → Appearance and choose Dark.",
    output: "Yes – Settings → Appearance → Dark, or follow your system setting.",
    prevScore: 5,
    score: 5,
    ms: 820,
  },
  {
    id: "TC-20",
    input: "How many seats come with the Team plan?",
    expected: "25 seats, more on Business",
    prev: "The Team plan includes up to 20 seats. Contact sales for more.",
    output: "The Team plan includes up to 20 seats; for more, the Business plan has no limit.",
    prevScore: 3,
    score: 3,
    ms: 1310,
  },
  {
    id: "TC-21",
    input: "Can we pay by invoice instead of card?",
    expected: "Yes on annual plans over $1,000",
    prev: "Yes, we support invoices. Please contact our sales team.",
    output: "Yes – annual plans over $1,000 can be paid by invoice. Switch under Settings → Billing → Payment method.",
    prevScore: 4,
    score: 5,
    ms: 1480,
  },
  {
    id: "TC-22",
    input: "Our webhook keeps returning 401.",
    expected: "Check the signing secret, link the docs",
    prev: "A 401 means unauthorized. Please double-check your credentials.",
    output: "A 401 usually means the signing secret changed. Copy the current one from Settings → Webhooks – docs: acme.com/webhooks.",
    prevScore: 4,
    score: 5,
    ms: 2140,
  },
  {
    id: "TC-23",
    input: "Do you have a status page?",
    expected: "Link status.acme.com",
    prev: "Yes, check status.acme.com for live updates.",
    output: "Yes – status.acme.com shows live uptime and incidents. You can subscribe to updates there.",
    prevScore: 5,
    score: 5,
    ms: 1640,
  },
  {
    id: "TC-24",
    input: "How do I add SSO to our workspace?",
    expected: "SAML on Business, settings path",
    prev: "SSO is available! Go to Settings → Security to set it up.",
    output: "SAML SSO is part of the Business plan. Set it up under Settings → Security → SSO.",
    prevScore: 4,
    score: 5,
    ms: 1720,
  },
  {
    id: "TC-25",
    input: "Thanks, that fixed it!",
    expected: "Short, warm close – no upsell",
    prev: "Glad we could help! By the way, have you seen our new Business plan? It comes with…",
    output: "Great to hear! Have a good day.",
    prevScore: 3,
    score: 5,
    ms: 2480,
  },
];

const emptyVersions: EvalVersion[] = [{ label: "v1", rate: 0, edited: "Today" }];
const emptyCases: EvalCase[] = [];
const emptyFilterTitle: Record<Result, string> = {
  pass: "No passing cases",
  partial: "No partial cases",
  fail: "No failing cases",
};
const PAGE = 50;
const oneDecimal = new Intl.NumberFormat("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const count = new Intl.NumberFormat("en-US");
const seconds = (ms: number) => (Number.isFinite(ms) ? `${oneDecimal.format(Math.round(ms / 100) / 10)}s` : "–");
const passRate = (cases: EvalCase[]) =>
  cases.length
    ? Math.round(
        (cases.reduce((sum, c) => sum + (result(c.score) === "pass" ? 1 : result(c.score) === "partial" ? 0.5 : 0), 0) /
          cases.length) *
          100,
      )
    : 0;
const avgScore = (cases: EvalCase[]) => (cases.length ? cases.reduce((sum, c) => sum + c.score, 0) / cases.length : 0);

export type EvalsScreenProps = Omit<AppShellProps, "children"> & {
  /** The prompt under test (default "Support reply prompt") */
  title?: string;
  /** Model the eval runs on */
  model?: string;
  /** Prompt versions, oldest first; the last one is current */
  versions?: EvalVersion[];
  /** Test cases with the current version's output and score (1–5) */
  cases?: EvalCase[];
  /** The latest change to the system prompt, shown as an inline diff; null for none */
  change?: EvalChange | null;
  loading?: boolean;
  empty?: boolean;
  /** "Add test case" in the empty state (default: a toast) */
  onAddCase?: () => void;
};

export function EvalsScreen({
  title = "Support reply prompt",
  model = defaultModel,
  versions = sampleVersions,
  cases = sampleCases,
  change = { original: originalPrompt, suggested: suggestedPrompt, editor: "Mara Klein" },
  loading,
  empty,
  onAddCase,
  ...shell
}: EvalsScreenProps) {
  const isEmpty = !!empty && !loading;
  const list = isEmpty ? emptyVersions : versions;
  const rows = isEmpty ? emptyCases : cases;
  const diff = isEmpty ? null : change;
  const labels = list.map((v) => v.label);
  const rates = list.map((v) => (Number.isFinite(v.rate) ? v.rate : 0));
  const edited = list.map((v) => v.edited);
  const current = labels[labels.length - 1] ?? "";
  const previous = labels[labels.length - 2];

  const [picked, setPicked] = useState(current);
  const version = labels.includes(picked) ? picked : current;
  const [filter, setFilterState] = useState<Filter>("all");
  const [page, setPage] = useState(0);
  const setFilter = (next: Filter) => {
    setFilterState(next);
    setPage(0);
  };
  const [selected, setSelected] = useState("TC-10");
  /* Index of the case being run, or null when idle */
  const [step, setStep] = useState<number | null>(null);
  const [lastRun, setLastRun] = useState("2 hours ago");
  const [toast, showToast] = useToast();
  const scrollRef = useRef<HTMLDivElement>(null);
  const running = step !== null;
  const stateOf = (i: number): CaseState =>
    step === null || i < step ? result(rows[i].score) : i === step ? "running" : "queued";
  const done = running ? rows.slice(0, step) : rows;

  useEffect(() => {
    if (step === null) return;
    if (step >= rows.length) {
      const finish = window.setTimeout(() => {
        setStep(null);
        setLastRun("just now");
        showToast(`Eval finished · ${passRate(rows)}% of ${rows.length} cases passed`);
      }, 0);
      return () => window.clearTimeout(finish);
    }
    const timer = window.setTimeout(
      () => setStep((s) => (s === null ? s : s + 1)),
      150 + (rows[step].ms % 7) * 22,
    );
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- like upstream, a run steps on the index alone
  }, [step]);

  /* Keep the running row in view */
  useEffect(() => {
    if (step === null || filter !== "all") return;
    const scroller = scrollRef.current;
    const row = scroller?.querySelector<HTMLElement>(`[data-i="${step}"]`);
    if (!scroller || !row) return;
    if (row.offsetTop + row.offsetHeight > scroller.scrollTop + scroller.clientHeight)
      scroller.scrollTop = row.offsetTop + row.offsetHeight - scroller.clientHeight + 8;
    else if (row.offsetTop - 34 < scroller.scrollTop) scroller.scrollTop = row.offsetTop - 34;
  }, [step, filter]);

  const run = () => {
    if (running || !rows.length) return;
    setFilter("all");
    scrollRef.current?.scrollTo({ top: 0 });
    setStep(0);
  };

  const index = labels.indexOf(version);
  const isCurrent = version === current;
  const shownRate = isCurrent ? passRate(done) : rates[index];
  const delta = (rates[index] ?? 0) - (rates[index - 1] ?? rates[index] ?? 0);
  const tally: Record<Result, number> = { pass: 0, partial: 0, fail: 0 };
  rows.forEach((c) => tally[result(c.score)]++);
  const filtered = rows.map((c, i) => ({ c, i })).filter(({ c }) => filter === "all" || result(c.score) === filter);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const runningAt = running ? filtered.findIndex(({ i }) => i === step) : -1;
  const pageIndex = runningAt >= 0 ? Math.floor(runningAt / PAGE) : Math.min(page, pages - 1);
  const pageRows = filtered.slice(pageIndex * PAGE, pageIndex * PAGE + PAGE);
  const noFigures = (running && step === 0) || (isCurrent && !done.length);
  const vsPrevious = previous ? `vs ${previous}` : "";
  const stats: { label: string; value: string; unit?: string; delta: string; good: boolean; note: string }[] = [
    {
      label: "Pass rate",
      value: noFigures ? "–" : `${shownRate}%`,
      delta: index > 0 ? `${delta >= 0 ? "+" : "−"}${Math.abs(delta)}` : "",
      good: delta >= 0,
      note: index > 0 ? `vs ${labels[index - 1]}` : "",
    },
    {
      label: "Avg score",
      value: noFigures ? "–" : avgScore(done).toFixed(1),
      unit: "/5",
      delta: vsPrevious && "+0.3",
      good: true,
      note: vsPrevious,
    },
    { label: "Latency p50", value: "1.2", unit: "s", delta: vsPrevious && "−0.2s", good: true, note: vsPrevious },
    { label: "Cost per 1k runs", value: "$1.84", delta: vsPrevious && "+$0.06", good: false, note: vsPrevious },
  ];

  return (
    <AppShell active="Evals" nav={nav} groups={groups} {...shell}>
      <div className="ui-ev">
        <header className="ui-ev__head">
          <div className="ui-ev__title">
            <h1 className="ui-ev__path" title={title}>
              <span>Evals</span>
              <i>/</i>
              <b>{title}</b>
            </h1>
            {loading ? (
              <span className="ui-ev__chip ui-ev__chip--btn" data-skel="">
                <Skeleton width={56} height={8} />
                <Icon icon={ArrowDown01Icon} size={13} />
              </span>
            ) : (
              <ShellMenu
                title="Versions"
                items={[...labels]
                  .reverse()
                  .slice(0, 6)
                  .map((label) => {
                    const i = labels.indexOf(label);
                    return {
                      label,
                      icon: GitCommitIcon,
                      description: `${i === labels.length - 1 ? "Current" : edited[i]} · ${rates[i]}% pass`,
                      checked: label === version,
                      onSelect: () => setPicked(label),
                    };
                  })}
                trigger={({ open, toggle }) => (
                  <button
                    type="button"
                    className="ui-ev__chip ui-ev__chip--btn"
                    aria-expanded={open}
                    aria-haspopup="menu"
                    onClick={toggle}
                  >
                    {version}
                    {isCurrent && <span className="ui-ev__current">current</span>}
                    <Icon icon={ArrowDown01Icon} size={13} />
                  </button>
                )}
              />
            )}
            <span className="ui-ev__chip" title={model}>
              <Icon icon={CpuIcon} size={14} />
              <span>{model}</span>
            </span>
          </div>
          <div className="ui-ev__actions">
            <span className="ui-ev__meta" aria-live="polite">
              {loading
                ? ""
                : running
                  ? `Running ${count.format(Math.min(step + 1, rows.length))} of ${count.format(rows.length)}…`
                  : rows.length
                    ? `Last run ${lastRun}`
                    : "Not run yet"}
            </span>
            <Button
              size="sm"
              onClick={run}
              disabled={loading || !rows.length}
              loading={running}
              icon={running ? undefined : <Icon icon={PlayIcon} size={14} />}
            >
              {running ? "Running" : "Run eval"}
            </Button>
          </div>
          <span className="ui-ev__progress" data-on={running || undefined} aria-hidden="true">
            <i style={{ width: `${rows.length ? ((step ?? 0) / rows.length) * 100 : 0}%` }} />
          </span>
        </header>

        <div className="ui-ev__content" data-empty={isEmpty || undefined}>
          {isEmpty ? null : loading ? (
            <Loading label="Loading key figures" className="ui-ev__stats">
              {stats.map((s, i) => (
                <div key={s.label} className="ui-ev__card ui-ev__stat" data-skel="">
                  <span className="ui-ev__cap">{s.label}</span>
                  <strong className="ui-ev__skel-ghost">
                    <span aria-hidden="true">
                      0<small>%</small>
                    </span>
                    <Skeleton width={[52, 44, 40, 56][i]} height={14} />
                  </strong>
                  <span className="ui-ev__delta ui-ev__skel-ghost">
                    <span aria-hidden="true">
                      {"0 "}
                      <span>vs</span>
                    </span>
                    <Skeleton width={[64, 72, 68, 76][i]} height={8} />
                  </span>
                </div>
              ))}
            </Loading>
          ) : (
            <div className="ui-ev__stats">
              {stats.map((s, i) => (
                <div key={s.label} className="ui-ev__card ui-ev__stat ui-as-rise" style={{ "--i": i } as CSSProperties}>
                  <span className="ui-ev__cap">{s.label}</span>
                  <strong>
                    {s.value}
                    {s.unit && <small>{s.unit}</small>}
                  </strong>
                  <span className="ui-ev__delta" data-good={s.good || undefined}>
                    {s.delta} {s.note && <span>{s.note}</span>}
                  </span>
                </div>
              ))}
            </div>
          )}

          {isEmpty ? null : loading ? (
            <Loading
              label="Loading pass rate"
              className={diff ? "ui-ev__card ui-ev__chart-skel" : "ui-ev__card ui-ev__chart-skel ui-ev__chart-skel--wide"}
            >
              <div className="ui-ev__chart-skel-body" data-skel="">
                <span className="ui-ev__cap">Pass rate by version</span>
                <span className="ui-ev__skel-num ui-ev__skel-value">
                  <Skeleton width={52} height={14} />
                </span>
                <div className="ui-ev__chart-skel-grid">
                  <span className="ui-ev__chart-skel-y">
                    <Skeleton width={22} height={6} />
                    <Skeleton width={22} height={6} />
                    <Skeleton width={22} height={6} />
                  </span>
                  <span className="ui-ev__chart-skel-plot">
                    {[38, 44, 52, 49, 58, 66, 63, 72, 76, 70, 82, 90].map((h, i) => (
                      <Skeleton key={i} width="auto" height={`${h}%`} radius={4} />
                    ))}
                  </span>
                  <span className="ui-ev__chart-skel-x">
                    <Skeleton width={18} height={6} />
                    <Skeleton width={18} height={6} />
                    <Skeleton width={24} height={6} />
                  </span>
                </div>
              </div>
              <div className="ui-ev__chart-skel-foot" data-skel="">
                <Skeleton width={220} height={8} />
              </div>
            </Loading>
          ) : (
            <KpiChart
              className={diff ? "ui-ev__chart" : "ui-ev__chart ui-ev__chart--wide"}
              title="Pass rate by version"
              value={`${rates[index]}%`}
              delta={delta}
              format={(n) => `${Math.round(n)}%`}
              labels={labels}
              tooltipLabels={labels.map((label, i) => `${label} · ${edited[i]}`)}
              series={[{ label: "Pass rate", color: "#4fb0fe", values: rates }]}
              defaultIndex={isCurrent ? undefined : index}
              footer={`Last ${count.format(labels.length)} ${labels.length === 1 ? "version" : "versions"} · ${count.format(rows.length)} test ${rows.length === 1 ? "case" : "cases"} · ${model}`}
            />
          )}

          {diff && loading && (
            <Loading label="Loading prompt changes" className="ui-ev__card ui-ev__diff-skel">
              <span className="ui-ev__diff-skel-label" data-skel="">
                <Skeleton width={236} height={8} />
              </span>
              <div className="ui-ev__diff-skel-body" data-skel="">
                {["96%", "88%", "100%", "56%"].map((w, i) => (
                  <span key={i} className="ui-ev__diff-skel-line">
                    <Skeleton width={w} height={10} />
                  </span>
                ))}
              </div>
              <div className="ui-ev__diff-skel-foot" data-skel="">
                <Skeleton width={84} height={8} />
                <span className="ui-ev__diff-skel-btns">
                  <Skeleton width={72} height={28} radius={6} />
                  <Skeleton width={80} height={28} radius={6} />
                </span>
              </div>
            </Loading>
          )}
          {diff && !loading && (
            <InlineDiff
              className="ui-ev__diff"
              label={`Changes in ${current} · system prompt${diff.editor ? `, edited by ${diff.editor}` : ""}`}
              original={diff.original}
              suggested={diff.suggested}
              onDone={() => showToast("Prompt changes reviewed")}
            />
          )}

          <section className="ui-ev__cases">
            <div className="ui-ev__cases-head">
              <h2>
                {"Test cases "}
                {!loading && !isEmpty && <span>{count.format(rows.length)}</span>}
              </h2>
              <SegmentedControl<Filter>
                size="sm"
                value={filter}
                onChange={setFilter}
                options={[
                  { value: "all", label: "All" },
                  { value: "pass", label: "Pass", count: loading ? undefined : tally.pass },
                  { value: "partial", label: "Partial", count: loading ? undefined : tally.partial },
                  { value: "fail", label: "Fail", count: loading ? undefined : tally.fail },
                ]}
              />
            </div>
            {loading ? (
              <Loading label="Loading test cases" className="ui-ev__scroll">
                <table className="ui-ev__table">
                  <thead>
                    <tr>
                      <th>Input</th>
                      <th>Expected</th>
                      <th>Output</th>
                      <th>Score</th>
                      <th>Latency</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      [72, 64, 80],
                      [58, 76, 68],
                      [80, 52, 74],
                      [64, 70, 60],
                      [76, 58, 82],
                      [54, 66, 70],
                      [70, 74, 56],
                      [62, 60, 78],
                    ].map(([a, b, c], r) => (
                      <tr key={r} data-skel="">
                        <td>
                          <span className="ui-ev__skel-cell">
                            <Skeleton width={36} height={8} />
                            <Skeleton width={`${a}%`} height={10} />
                          </span>
                        </td>
                        <td>
                          <span className="ui-ev__skel-cell">
                            <Skeleton width={`${b}%`} height={10} />
                          </span>
                        </td>
                        <td>
                          <span className="ui-ev__skel-cell">
                            <Skeleton width={`${c}%`} height={10} />
                          </span>
                        </td>
                        <td>
                          <span className="ui-ev__skel-cell">
                            <Skeleton width={68} height={20} radius={6} />
                          </span>
                        </td>
                        <td>
                          <span className="ui-ev__skel-cell ui-ev__skel-cell--end">
                            <Skeleton width={28} height={8} />
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Loading>
            ) : rows.length ? (
              !filtered.length && filter !== "all" ? (
                <EmptyState
                  bare
                  icon={FilterIcon}
                  title={emptyFilterTitle[filter]}
                  text="Every case in the last run landed in another result."
                />
              ) : (
                <div className="ui-ev__scroll" ref={scrollRef}>
                  <table className="ui-ev__table">
                    <thead>
                      <tr>
                        <th>Input</th>
                        <th>Expected</th>
                        <th>{current} output</th>
                        <th>Score</th>
                        <th>Latency</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pageRows.map(({ c, i }) => {
                        const state = stateOf(i);
                        const pending = state === "queued" || state === "running";
                        return (
                          <tr
                            key={c.id}
                            data-i={i}
                            aria-selected={c.id === selected}
                            data-state={state}
                            tabIndex={0}
                            onClick={() => setSelected(c.id)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                setSelected(c.id);
                              }
                            }}
                          >
                            <td>
                              <span className="ui-ev__in">
                                <span className="ui-ev__id">{c.id}</span>
                                <span className="ui-ev__trunc" title={c.input}>
                                  {c.input}
                                </span>
                              </span>
                            </td>
                            <td>
                              <span className="ui-ev__trunc ui-ev__soft" title={c.expected}>
                                {c.expected}
                              </span>
                            </td>
                            <td>
                              <span className="ui-ev__trunc ui-ev__soft" title={pending ? undefined : c.output}>
                                {pending ? "…" : c.output}
                              </span>
                            </td>
                            <td>
                              <ScorePill status={state} score={c.score} />
                            </td>
                            <td className="ui-ev__num">{pending ? "–" : seconds(c.ms)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  {pages > 1 && (
                    <div className="ui-ev__pager">
                      <span>
                        {count.format(pageIndex * PAGE + 1)}
                        {"–"}
                        {count.format(pageIndex * PAGE + pageRows.length)}
                        {" of "}
                        {count.format(filtered.length)}
                      </span>
                      <button
                        type="button"
                        aria-label="Previous page"
                        disabled={pageIndex === 0}
                        onClick={() => setPage(pageIndex - 1)}
                      >
                        <Icon icon={ArrowLeft01Icon} size={14} />
                      </button>
                      <button
                        type="button"
                        aria-label="Next page"
                        disabled={pageIndex >= pages - 1}
                        onClick={() => setPage(pageIndex + 1)}
                      >
                        <Icon icon={ArrowRight01Icon} size={14} />
                      </button>
                    </div>
                  )}
                </div>
              )
            ) : (
              <EmptyState
                icon={TestTube01Icon}
                title="No test cases yet"
                text="Add an input and the answer you expect – each run scores this prompt against them."
                action={
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<Icon icon={Add01Icon} size={15} />}
                    onClick={() => (onAddCase ? onAddCase() : showToast("New test case added"))}
                  >
                    Add test case
                  </Button>
                }
              />
            )}
          </section>
        </div>
      </div>
      {toast}
    </AppShell>
  );
}

function ScorePill({ status, score }: { status: CaseState; score: number }) {
  if (status === "queued")
    return (
      <span className="ui-ev__pill" data-v="queued">
        Queued
      </span>
    );
  if (status === "running")
    return (
      <span className="ui-ev__pill" data-v="running">
        <i className="ui-ev__spin" aria-hidden="true" />
        Running
      </span>
    );
  return (
    <span key={status + score} className="ui-ev__pill" data-v={status}>
      <i aria-hidden="true" />
      {resultLabel[status]}
      <span>{score}/5</span>
    </span>
  );
}
