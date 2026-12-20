/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "./index.css";

import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { Button } from "../../components/button";
import { SegmentedControl } from "../../components/segmented-control";
import { Switch } from "../../components/switch";
import { TagInput } from "../../components/tag-input";
import { TextField } from "../../components/text-field";
import {
  AnalyticsIcon,
  AppShell,
  ArrowLeft01Icon,
  ChatsIcon,
  DashboardSquare02Icon,
  Icon,
  MenuSelect,
  useToast,
  type AppShellProps,
  type HugeIcon,
  type ShellNavItem,
} from "../app-shell";
import { ArrowRight01Icon, Copy01Icon, Link01Icon, Tick02Icon } from "../app-shell/icons";
import { Home01Icon } from "../analytics/icons";
import { ChartColumnIcon } from "../assistant-home/icons";
import {
  CustomerSupportIcon,
  GoogleCalendarLogo,
  GoogleDriveLogo,
  HubSpotLogo,
  LinearLogo,
  NotionLogo,
  SlackLogo,
  UserSearch01Icon,
} from "./icons";

/*
 * Onboarding – a four-step setup inside the app shell: name the workspace (its URL follows the name until you edit
 * it), connect tools, invite the team and create a first agent from a template. A checklist on the left tracks what
 * is done or skipped and jumps back to any step; finishing shows a success panel with next steps.
 */

export type OnboardingResult = {
  workspace: string;
  slug: string;
  teamSize: string;
  tools: string[];
  invites: string[];
  role: string;
  template: string;
};

export type OnboardingScreenProps = Omit<AppShellProps, "children"> & {
  /** Step to open on, 1–4; the steps before it count as done (default 2) */
  defaultStep?: number;
  /** Addresses already in the invite field (default jamie@acme.com) */
  defaultInvites?: string[];
  /** Called with the answers when the last step is finished or skipped */
  onComplete?: (result: OnboardingResult) => void;
};

type StepState = "done" | "skipped" | "current" | "todo";
type Direction = "next" | "back";

const NAV: ShellNavItem[] = [
  { label: "Home", icon: Home01Icon },
  { label: "Chat", icon: ChatsIcon },
  { label: "Analytics", icon: AnalyticsIcon },
  { label: "Integrations", icon: DashboardSquare02Icon },
];

const STEPS = [
  {
    id: "workspace",
    short: "Workspace",
    title: "Workspace",
    heading: "Set up your workspace",
    text: "Give it a name and an address your team will recognize.",
    time: "About 1 min",
  },
  {
    id: "tools",
    short: "Tools",
    title: "Connect your tools",
    heading: "Connect your tools",
    text: "Your agents can read from and act in the apps you connect. Change this anytime.",
    time: "About 1 min",
  },
  {
    id: "team",
    short: "Team",
    title: "Invite your team",
    heading: "Invite your team",
    text: "Work together on chats, folders and agents. They'll get an email invite.",
    time: "Under a minute",
  },
  {
    id: "agent",
    short: "Agent",
    title: "Your first agent",
    heading: "Create your first agent",
    text: "Start from a template – you can change its instructions and tools later.",
    time: "About 1 min",
  },
];

const TOOLS: { id: string; name: string; description: string; logo: ReactNode }[] = [
  { id: "slack", name: "Slack", description: "Ask your agents from any channel and get their reports there.", logo: SlackLogo },
  { id: "notion", name: "Notion", description: "Search pages while you chat and save answers as docs.", logo: NotionLogo },
  { id: "google-drive", name: "Google Drive", description: "Pick files from Drive and let agents read them for context.", logo: GoogleDriveLogo },
  { id: "hubspot", name: "HubSpot", description: "Look up contacts and deals, and log what agents find.", logo: HubSpotLogo },
  { id: "linear", name: "Linear", description: "Turn requests from chat into issues and follow them to release.", logo: LinearLogo },
  { id: "google-calendar", name: "Google Calendar", description: "Schedule agent runs and prepare briefs before meetings.", logo: GoogleCalendarLogo },
];

const TEAM_SIZES = [
  { value: "1", label: "Just me" },
  { value: "2-10", label: "2–10" },
  { value: "11-50", label: "11–50" },
  { value: "51-200", label: "51–200" },
  { value: "200+", label: "200+" },
];

const ROLES = [
  { value: "member", label: "Member" },
  { value: "admin", label: "Admin" },
  { value: "viewer", label: "Viewer" },
];

const TEMPLATES: { id: string; name: string; text: string; meta: string; icon: HugeIcon }[] = [
  {
    id: "weekly-report",
    name: "Weekly report",
    text: "Pulls numbers and updates from your tools into a short Monday summary.",
    meta: "Every Monday",
    icon: ChartColumnIcon,
  },
  {
    id: "lead-research",
    name: "Lead research",
    text: "Researches new sign-ups and adds company notes to your CRM.",
    meta: "On new leads",
    icon: UserSearch01Icon,
  },
  {
    id: "support-triage",
    name: "Support triage",
    text: "Sorts incoming requests, drafts replies and flags anything urgent.",
    meta: "On new tickets",
    icon: CustomerSupportIcon,
  },
];

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const URL_PREFIX = "app.workspace.ai/";
const ARROWS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

const slugify = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32)
    .replace(/-+$/, "");

/* `--i` staggers the rows' entry animation */
const stagger = (i: number) => ({ "--i": i }) as CSSProperties;

export function OnboardingScreen({
  defaultStep = 2,
  defaultInvites = ["jamie@acme.com"],
  onComplete,
  ...shell
}: OnboardingScreenProps) {
  const workspaceName = shell.workspace?.trim() ?? "Acme";
  const firstName = (shell.user?.name ?? "Alex Morgan").trim().split(/\s+/)[0];
  /* 0–3 are the steps, 4 is the success panel */
  /* Out-of-range starts are clamped to the four steps (upstream renders nothing for them) */
  const first = Math.min(Math.max(Math.round(defaultStep) || 1, 1), STEPS.length) - 1;
  const [step, setStep] = useState(first);
  const [dir, setDir] = useState<Direction>("next");
  const [states, setStates] = useState<Record<number, "done" | "skipped">>(() =>
    Object.fromEntries(Array.from({ length: first }, (_, i) => [i, "done" as const])),
  );
  const [name, setName] = useState(workspaceName);
  const [slug, setSlug] = useState(slugify(workspaceName));
  /* Once the URL was edited by hand it stops following the name */
  const [slugEdited, setSlugEdited] = useState(false);
  const [teamSize, setTeamSize] = useState("2-10");
  const [nameMissing, setNameMissing] = useState(false);
  const [connected, setConnected] = useState(() => new Set(["slack"]));
  const [connecting, setConnecting] = useState(() => new Set<string>());
  const [invites, setInvites] = useState(defaultInvites);
  const [role, setRole] = useState("member");
  const [template, setTemplate] = useState("weekly-report");
  const [creating, setCreating] = useState(false);
  const [toast, showToast] = useToast();
  const card = useRef<HTMLDivElement>(null);

  /* A new step moves focus to its heading, so screen readers announce it */
  const shownStep = useRef(step);
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    card.current?.querySelector<HTMLElement>(".ui-onb-step__title")?.focus({ preventScroll: true });
  }, [step]);

  const timers = useRef<number[]>([]);
  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach((t) => window.clearTimeout(t));
  }, []);
  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms));

  const result = (): OnboardingResult => ({
    workspace: name.trim(),
    slug,
    teamSize,
    tools: [...connected],
    invites,
    role,
    template,
  });
  const go = (next: number) => {
    if (next === step) return;
    setDir(next > step ? "next" : "back");
    setStep(next);
  };
  const mark = (i: number, state: "done" | "skipped") => setStates((s) => ({ ...s, [i]: state }));
  const finish = () => {
    mark(3, "done");
    onComplete?.(result());
    go(4);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (creating) return;
    if (step === 0 && !name.trim()) {
      setNameMissing(true);
      return;
    }
    if (step === 3) {
      setCreating(true);
      later(() => {
        setCreating(false);
        finish();
      }, 1100);
      return;
    }
    mark(step, "done");
    go(step + 1);
  };
  const skip = () => {
    if (states[step] !== "done") mark(step, "skipped");
    if (step === 3) {
      onComplete?.(result());
      go(4);
    } else go(step + 1);
  };
  const restart = () => {
    setStates({});
    setDir("back");
    setStep(0);
  };
  /* Connecting takes a moment (spinner), disconnecting is immediate */
  const toggleTool = (id: string) => {
    if (connecting.has(id)) return;
    if (connected.has(id)) {
      setConnected((s) => new Set([...s].filter((t) => t !== id)));
      return;
    }
    setConnecting((s) => new Set(s).add(id));
    later(() => {
      setConnecting((s) => new Set([...s].filter((t) => t !== id)));
      setConnected((s) => new Set(s).add(id));
    }, 800);
  };
  const templateKeys = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!(e.key in ARROWS)) return;
    e.preventDefault();
    const current = TEMPLATES.findIndex((t) => t.id === template);
    const next = TEMPLATES[(current + ARROWS[e.key] + TEMPLATES.length) % TEMPLATES.length];
    setTemplate(next.id);
    e.currentTarget.querySelector<HTMLElement>(`[data-id="${next.id}"]`)?.focus();
  };

  const finished = step === 4;
  const doneCount = Object.values(states).filter((s) => s === "done").length;
  const current = STEPS[Math.min(step, 3)];
  const chosen = TEMPLATES.find((t) => t.id === template) ?? TEMPLATES[0];
  const shownName = name.trim() || workspaceName;
  const trimmedSlug = slug.replace(/-+$/, "");
  /* The line under a finished step in the checklist */
  const summary = (i: number) =>
    i === 0
      ? `${shownName ? `${shownName} · ` : ""}${teamSize === "1" ? "Just you" : `${TEAM_SIZES.find((s) => s.value === teamSize)?.label} people`}`
      : i === 1
        ? connected.size
          ? `${connected.size} ${connected.size === 1 ? "tool" : "tools"} connected`
          : "No tools yet"
        : i === 2
          ? invites.length
            ? `${invites.length} ${invites.length === 1 ? "invite" : "invites"} sent`
            : "Just you for now"
          : chosen.name;
  const submitLabel = step === 3 ? "Create agent" : step === 2 && invites.length > 0 ? "Send invites" : "Continue";

  return (
    <AppShell active="Home" nav={NAV} {...shell}>
      <header className="ui-onb-bar">
        <span className="ui-onb-path">
          <span>Home</span>
          <i>/</i>
          <b>Getting started</b>
        </span>
      </header>
      <div className="ui-onb">
        <div className="ui-onb-card" ref={card}>
          {finished ? (
            <OnboardingSuccess
              key="done"
              workspace={shownName}
              agent={chosen.name}
              tools={connected.size}
              invites={states[2] === "done" ? invites.length : 0}
              onNavigate={shell.onNavigate}
              onRestart={restart}
            />
          ) : (
            <form className="ui-onb-form" onSubmit={submit} noValidate>
              <div key={step} className="ui-onb-step" data-dir={dir}>
                <div className="ui-onb-step__head">
                  <span className="ui-onb-kicker">
                    Step {step + 1} of {STEPS.length}
                  </span>
                  <h2 className="ui-onb-step__title" tabIndex={-1}>
                    {current.heading}
                  </h2>
                  <p className="ui-onb-step__text">{current.text}</p>
                </div>
                {step === 0 && (
                  <div className="ui-onb-fields">
                    <TextField
                      className="ui-onb-text"
                      label="Workspace name"
                      size="lg"
                      value={name}
                      placeholder="e.g. Acme"
                      error={nameMissing ? "Give your workspace a name to continue." : undefined}
                      onChange={(e) => {
                        setName(e.target.value);
                        setNameMissing(false);
                        if (!slugEdited) setSlug(slugify(e.target.value));
                      }}
                    />
                    <TextField
                      className="ui-onb-text"
                      label="Workspace URL"
                      size="lg"
                      prefix={URL_PREFIX}
                      value={slug}
                      placeholder="acme"
                      spellCheck={false}
                      autoCapitalize="none"
                      hint={
                        slug ? (
                          <>
                            {"Your team signs in at "}
                            <b>
                              {URL_PREFIX}
                              {trimmedSlug}
                            </b>
                          </>
                        ) : (
                          "Letters, numbers and dashes"
                        )
                      }
                      onChange={(e) => {
                        setSlugEdited(true);
                        /* Keep a trailing dash while typing so "acme-" can become "acme-corp" */
                        setSlug(slugify(e.target.value) + (e.target.value.endsWith("-") ? "-" : ""));
                      }}
                    />
                    <div className="ui-onb-field">
                      <span className="ui-onb-label" id="ui-onb-size">
                        How many people will use it?
                      </span>
                      <SegmentedControl
                        options={TEAM_SIZES}
                        value={teamSize}
                        onChange={setTeamSize}
                        fullWidth
                        aria-labelledby="ui-onb-size"
                      />
                    </div>
                  </div>
                )}
                {step === 1 && (
                  <ul className="ui-onb-tools">
                    {TOOLS.map((tool, i) => {
                      const on = connected.has(tool.id);
                      const busy = connecting.has(tool.id);
                      return (
                        <li key={tool.id} className="ui-onb-tool" style={stagger(i)}>
                          <span className="ui-onb-logo">{tool.logo}</span>
                          <span className="ui-onb-tool__text">
                            <span className="ui-onb-tool__name">
                              {tool.name}
                              {on && <span className="ui-onb-tool__state">Connected</span>}
                            </span>
                            <span className="ui-onb-tool__desc">{tool.description}</span>
                          </span>
                          {busy && <span className="ui-onb-spinner" aria-hidden="true" />}
                          <Switch
                            aria-label={`Connect ${tool.name}`}
                            aria-busy={busy || undefined}
                            checked={on || busy}
                            onChange={() => toggleTool(tool.id)}
                          />
                        </li>
                      );
                    })}
                  </ul>
                )}
                {step === 2 && (
                  <InviteStep
                    invites={invites}
                    onChange={setInvites}
                    role={role}
                    onRole={setRole}
                    link={`${URL_PREFIX}${trimmedSlug || "acme"}/join`}
                    onCopy={() => showToast("Invite link copied")}
                  />
                )}
                {step === 3 && (
                  <div className="ui-onb-templates" role="radiogroup" aria-label="Agent template" onKeyDown={templateKeys}>
                    {TEMPLATES.map((t, i) => (
                      <button
                        key={t.id}
                        type="button"
                        role="radio"
                        aria-checked={template === t.id}
                        tabIndex={template === t.id ? 0 : -1}
                        data-id={t.id}
                        className="ui-onb-template"
                        style={stagger(i)}
                        onClick={() => setTemplate(t.id)}
                      >
                        <span className="ui-onb-template__top">
                          <span className="ui-onb-template__icon">
                            <Icon icon={t.icon} size={17} />
                          </span>
                          <span className="ui-onb-template__check" aria-hidden="true">
                            <Icon icon={Tick02Icon} size={12} stroke={2.4} />
                          </span>
                        </span>
                        <b className="ui-onb-template__name">{t.name}</b>
                        <span className="ui-onb-template__text">{t.text}</span>
                        <span className="ui-onb-template__meta">{t.meta}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <footer className="ui-onb-foot">
                <button type="button" className="ui-onb-skip" onClick={skip}>
                  Skip for now
                </button>
                <span className="ui-onb-foot__actions">
                  {step > 0 && (
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={<Icon icon={ArrowLeft01Icon} size={14} />}
                      onClick={() => go(step - 1)}
                      disabled={creating}
                    >
                      Back
                    </Button>
                  )}
                  <Button
                    size="sm"
                    type="submit"
                    loading={creating}
                    iconRight={step < 3 ? <Icon icon={ArrowRight01Icon} size={14} /> : undefined}
                  >
                    {creating ? "Creating agent" : submitLabel}
                  </Button>
                </span>
              </footer>
            </form>
          )}
        </div>
        <aside className="ui-onb-aside" aria-label="Setup checklist">
          <div className="ui-onb-hello">
            <span className="ui-onb-kicker">{finished ? "All set" : "Getting started"}</span>
            <h1 className="ui-onb-title">
              {shownName ? `Welcome to ${shownName}` : "Welcome"}
              {firstName && `, ${firstName}`}
            </h1>
            <p className="ui-onb-sub">{finished ? "Your workspace is ready." : "A few quick steps – about two minutes."}</p>
          </div>
          <div className="ui-onb-check">
            <div className="ui-onb-check__head">
              <span className="ui-onb-check__bar" aria-hidden="true">
                <i style={{ transform: `scaleX(${doneCount / STEPS.length})` }} />
              </span>
              <span className="ui-onb-check__count">
                <span key={doneCount}>{doneCount}</span> of {STEPS.length} done
              </span>
            </div>
            <ol className="ui-onb-check__list">
              {STEPS.map((s, i) => {
                const state: StepState = states[i] ?? (i === step ? "current" : "todo");
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      className="ui-onb-check__item"
                      title={state === "done" ? summary(i) : undefined}
                      data-state={state}
                      aria-current={i === step ? "step" : undefined}
                      onClick={() => go(i)}
                    >
                      <span className="ui-onb-check__mark" aria-hidden="true">
                        {state === "done" ? (
                          <Icon key="done" icon={Tick02Icon} size={11} stroke={2.6} />
                        ) : state === "skipped" ? (
                          <i className="ui-onb-dash" />
                        ) : null}
                      </span>
                      <span className="ui-onb-check__text">
                        <span className="ui-onb-check__label">{s.title}</span>
                        <span className="ui-onb-check__sub">
                          {state === "done"
                            ? summary(i)
                            : state === "skipped"
                              ? "Skipped – pick it up anytime"
                              : state === "current"
                                ? "In progress"
                                : s.time}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
          <button type="button" className="ui-onb-help" onClick={() => showToast("We'll email you a link to book the call")}>
            <span className="ui-onb-help__icon">
              <Icon icon={CustomerSupportIcon} size={15} />
            </span>
            <span>
              <b>Need a hand?</b>
              <span>Book a free 15-minute setup call</span>
            </span>
          </button>
        </aside>
      </div>
      {toast}
    </AppShell>
  );
}

function InviteStep({
  invites,
  onChange,
  role,
  onRole,
  link,
  onCopy,
}: {
  invites: string[];
  onChange: (invites: string[]) => void;
  role: string;
  onRole: (role: string) => void;
  link: string;
  onCopy: () => void;
}) {
  return (
    <div className="ui-onb-fields">
      <div className="ui-onb-field">
        <span className="ui-onb-label" aria-hidden="true">
          Email addresses
        </span>
        <div className="ui-onb-invite-row">
          <TagInput
            className="ui-onb-invites"
            aria-label="Email addresses"
            value={invites}
            onChange={onChange}
            placeholder="name@company.com"
            avatar
            splitOnSpace
            normalize={(t) => t.trim().toLowerCase()}
            validate={(t) => (EMAIL.test(t) ? true : `“${t}” doesn't look like an email address.`)}
            hint="Separate several addresses with a comma or space."
          />
          <MenuSelect value={role} options={ROLES} onChange={onRole} className="ui-onb-role" />
        </div>
      </div>
      <div className="ui-onb-link">
        <span className="ui-onb-link__icon">
          <Icon icon={Link01Icon} size={15} />
        </span>
        <span className="ui-onb-link__text">
          <b>Or share an invite link</b>
          <span>{link}</span>
        </span>
        <Button
          variant="secondary"
          size="sm"
          icon={<Icon icon={Copy01Icon} size={14} />}
          onClick={() => {
            /* Upstream shows the toast even when the write fails; only claim "copied" once it succeeded */
            navigator.clipboard
              ?.writeText(`https://${link}`)
              .then(onCopy)
              .catch(() => {});
          }}
        >
          Copy link
        </Button>
      </div>
    </div>
  );
}

const NEXT_STEPS = (agent: string, tools: number, invites: number) => [
  { label: `Say hello to your ${agent} agent`, text: "Open a chat and give it its first task.", icon: ChatsIcon, to: "Chat" },
  {
    label: tools ? "Connect more tools" : "Connect your first tool",
    text: tools ? `${tools} connected – add the rest when you need them.` : "Agents get far more useful with your data.",
    icon: DashboardSquare02Icon,
    to: "Integrations",
  },
  {
    label: "See how your workspace is doing",
    text: invites ? `${invites} ${invites === 1 ? "teammate is" : "teammates are"} on the way.` : "Usage, agent runs and time saved.",
    icon: AnalyticsIcon,
    to: "Analytics",
  },
];

function OnboardingSuccess({
  workspace,
  agent,
  tools,
  invites,
  onNavigate,
  onRestart,
}: {
  workspace: string;
  agent: string;
  tools: number;
  invites: number;
  onNavigate?: (label: string) => void;
  onRestart: () => void;
}) {
  return (
    <div className="ui-onb-success">
      <div className="ui-onb-success__body">
        <span className="ui-onb-success__badge" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M6.5 12.5l3.5 3.5 7.5-8" pathLength={1} />
          </svg>
        </span>
        <h2 className="ui-onb-step__title" tabIndex={-1}>
          {workspace || "Your workspace"} is ready
        </h2>
        <p className="ui-onb-step__text">Your {agent} agent is set up and waiting for its first task.</p>
        <ul className="ui-onb-next">
          {NEXT_STEPS(agent, tools, invites).map((item, i) => (
            <li key={item.label} style={stagger(i)}>
              <button type="button" className="ui-onb-next__item" onClick={() => onNavigate?.(item.to)}>
                <span className="ui-onb-next__icon">
                  <Icon icon={item.icon} size={16} />
                </span>
                <span className="ui-onb-next__text">
                  <b>{item.label}</b>
                  <span>{item.text}</span>
                </span>
                <Icon icon={ArrowRight01Icon} size={14} />
              </button>
            </li>
          ))}
        </ul>
      </div>
      <footer className="ui-onb-foot">
        <button type="button" className="ui-onb-skip" onClick={onRestart}>
          Start over
        </button>
        <Button size="sm" iconRight={<Icon icon={ArrowRight01Icon} size={14} />} onClick={() => onNavigate?.("Chat")}>
          Open chat
        </Button>
      </footer>
    </div>
  );
}
