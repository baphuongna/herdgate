/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "./index.css";

import { useMemo, useRef, useState, type CSSProperties } from "react";
import { Button } from "../../components/button";
import type { DropdownMenuItem } from "../../components/dropdown-menu";
import {
  CursorTextIcon,
  EmptyState,
  Icon,
  Loading,
  Plug01Icon,
  ShellMenu,
  Skeleton,
  UserMultiple02Icon,
  useWorkArea,
  type AppShellProps,
  type HugeIcon,
} from "../app-shell";
import {
  ArrowDown01Icon,
  ArrowRight01Icon,
  Calendar03Icon,
  Delete02Icon,
  Globe02Icon,
  PencilEdit02Icon,
  Share08Icon,
} from "../app-shell/icons";
import { AgentShell, agentApps, type AgentApp } from "../agent-activity/agent-layout";
import { LockIcon, Message01Icon, Shield01Icon } from "../agent-activity/icons";
import {
  Cancel01Icon,
  CheckmarkCircle02Icon,
  CodeIcon,
  EyeIcon,
  FileAddIcon,
  FlashIcon,
  GitMergeIcon,
  GitPullRequestIcon,
  JusticeScaleIcon,
  MailSendIcon,
  Megaphone01Icon,
  MoneyReturnIcon,
  QuestionBubbleIcon,
  Rocket01Icon,
  ShieldCheckIcon,
  ShoppingCartIcon,
  Tag01Icon,
} from "./icons";

/*
 * Agent / Permissions – what the agent (and every agent it starts) may do without asking first. "How much it does on
 * its own" is a radio group of three presets (Careful · Balanced · Hands-off, arrows move and pick) with a sentence and
 * a bar that count the rules; the preset that matches the rules best is the one checked. "Apps" lists the connected
 * apps with a mini bar per app; a row opens the app in the work area: its actions grouped Reads · Changes · Needs care,
 * a level menu per action (On its own · Asks first · Never) and per group, a money limit for refunds, and what
 * happened lately. "Red lines" lists the locked actions – they can ask or never happen, but never run on their own.
 */

export type PermissionLevel = "allow" | "ask" | "never";
export type PermissionPreset = "cautious" | "balanced" | "handsoff";
export type PermissionKind = "read" | "write" | "risky";
export type PermissionOutcome = "done" | "approved" | "declined" | "blocked";

export type PermissionRule = {
  id: string;
  /** Id of the app in `apps` */
  app: string;
  /** What the agent does, as a short phrase ("Send email to clients") */
  action: string;
  /** A second line ("Anyone outside Fieldwork") */
  detail?: string;
  icon?: HugeIcon;
  /** read: Reads · write: Changes (default) · risky: Needs care */
  kind?: PermissionKind;
  /** A red line: can't be set to "On its own" and ignores the presets */
  locked?: boolean;
  level: PermissionLevel;
  /** The level the rule had before you changed it (shown nowhere, kept for your data) */
  defaultLevel?: PermissionLevel;
  /** On its own up to this amount, asks above it (only while the level is "allow") */
  limit?: { value: number; unit: string };
  /** This week's counts */
  week?: { done?: number; asked?: number; blocked?: number };
  /** What happened lately, newest first in the panel */
  recent?: { what: string; outcome: PermissionOutcome; at: number }[];
};

export type AgentPermissionsLabels = typeof defaultLabels;

export type AgentPermissionsScreenProps = Omit<AppShellProps, "children" | "onNavigate" | "workspace" | "active"> & {
  /** Workspace name (default "Fieldwork") */
  workspace?: string;
  apps?: AgentApp[];
  rules?: PermissionRule[];
  /** App open in the work area at the start (default "stripe") */
  defaultApp?: string | null;
  /** Called with every rule whose level or limit changed */
  onChange?: (rule: PermissionRule) => void;
  /** Called with the preset picked */
  onPreset?: (preset: PermissionPreset) => void;
  /** Called with the id of the app opened */
  onSelect?: (id: string) => void;
  labels?: Partial<AgentPermissionsLabels>;
  /** Skeleton cards and panel */
  loading?: boolean;
  /** No apps connected */
  empty?: boolean;
  /** Connect app – without it the button navigates to "Integrations" */
  onConnect?: () => void;
  /** Called with a sidebar label or "Integrations" */
  onNavigate?: (label: string) => void;
};

const MIN = 6e4;
const DAY = 1440;
const ago = (minutes: number) => Date.now() - minutes * MIN;

/** Upstream's sample rules */
export const sampleRules: PermissionRule[] = [
  { id: "mail-read", app: "gmail", action: "Read email", icon: EyeIcon, kind: "read", level: "allow", week: { done: 128 } },
  { id: "mail-draft", app: "gmail", action: "Draft replies", icon: PencilEdit02Icon, level: "allow", week: { done: 34 } },
  {
    id: "mail-team",
    app: "gmail",
    action: "Send email to your team",
    detail: "Anyone at Fieldwork",
    icon: MailSendIcon,
    level: "allow",
    week: { done: 12 },
  },
  {
    id: "mail-clients",
    app: "gmail",
    action: "Send email to clients",
    detail: "Anyone outside Fieldwork",
    icon: MailSendIcon,
    kind: "risky",
    level: "ask",
    week: { asked: 6 },
    recent: [
      { what: "Weekly update to Priya Shah at Northwind", outcome: "approved", at: ago(42) },
      { what: "Invoice reminder to Hannah Kim", outcome: "approved", at: ago(300) },
      { what: "Launch date to the Evalkit list – 312 people", outcome: "declined", at: ago(2 * DAY) },
    ],
  },
  {
    id: "mail-delete",
    app: "gmail",
    action: "Delete email",
    icon: Delete02Icon,
    kind: "risky",
    locked: true,
    level: "never",
    week: { blocked: 1 },
    recent: [{ what: "Delete 48 newsletters from last year", outcome: "blocked", at: ago(3 * DAY) }],
  },
  { id: "slack-read", app: "slack", action: "Read channels", icon: EyeIcon, kind: "read", level: "allow", week: { done: 211 } },
  {
    id: "slack-post",
    app: "slack",
    action: "Post in project channels",
    detail: "#northwind, #platform, #evalkit",
    icon: Message01Icon,
    level: "allow",
    week: { done: 18 },
  },
  {
    id: "slack-dm",
    app: "slack",
    action: "Send direct messages",
    icon: UserMultiple02Icon,
    level: "ask",
    defaultLevel: "allow",
    week: { asked: 4 },
    recent: [{ what: "Ask Tom Becker for the staging keys", outcome: "approved", at: ago(180) }],
  },
  {
    id: "slack-general",
    app: "slack",
    action: "Post in #general",
    detail: "1,284 members",
    icon: Megaphone01Icon,
    kind: "risky",
    locked: true,
    level: "never",
  },
  { id: "gh-read", app: "github", action: "Read code", icon: CodeIcon, kind: "read", level: "allow", week: { done: 64 } },
  { id: "gh-pr", app: "github", action: "Open pull requests", icon: GitPullRequestIcon, level: "allow", week: { done: 9 } },
  {
    id: "gh-merge",
    app: "github",
    action: "Merge to main",
    icon: GitMergeIcon,
    kind: "risky",
    locked: true,
    level: "ask",
    week: { asked: 2 },
    recent: [
      { what: "Merge #482 – Retry failed billing webhooks", outcome: "approved", at: ago(360) },
      { what: "Merge #479 – Drop the v1 API", outcome: "declined", at: ago(3120) },
    ],
  },
  { id: "gh-deploy", app: "github", action: "Deploy to production", icon: Rocket01Icon, kind: "risky", locked: true, level: "never" },
  { id: "drive-read", app: "drive", action: "Read files", icon: EyeIcon, kind: "read", level: "allow", week: { done: 47 } },
  { id: "drive-create", app: "drive", action: "Create documents", icon: FileAddIcon, level: "allow", week: { done: 6 } },
  {
    id: "drive-share",
    app: "drive",
    action: "Share outside Fieldwork",
    icon: Share08Icon,
    kind: "risky",
    level: "ask",
    week: { asked: 1 },
    recent: [{ what: "Share the Q3 report with northwind.com", outcome: "approved", at: ago(1560) }],
  },
  { id: "drive-delete", app: "drive", action: "Delete files", icon: Delete02Icon, kind: "risky", locked: true, level: "never" },
  { id: "stripe-read", app: "stripe", action: "Read payments", icon: EyeIcon, kind: "read", level: "allow", week: { done: 22 } },
  {
    id: "stripe-refund",
    app: "stripe",
    action: "Issue refunds",
    icon: MoneyReturnIcon,
    kind: "risky",
    level: "allow",
    defaultLevel: "ask",
    limit: { value: 50, unit: "€" },
    week: { done: 3, asked: 1 },
    recent: [
      { what: "Refund 38 € to Hannah Kim – charged twice", outcome: "done", at: ago(90) },
      { what: "Refund 240 € to Lumen Studio", outcome: "approved", at: ago(1740) },
      { what: "Refund 12 € to Jo Park", outcome: "done", at: ago(3 * DAY) },
    ],
  },
  { id: "stripe-prices", app: "stripe", action: "Change prices", icon: Tag01Icon, kind: "risky", locked: true, level: "never" },
  { id: "cal-read", app: "calendar", action: "See your calendar", icon: EyeIcon, kind: "read", level: "allow", week: { done: 40 } },
  { id: "cal-accept", app: "calendar", action: "Accept invites", icon: Calendar03Icon, level: "allow", week: { done: 3 } },
  {
    id: "cal-book",
    app: "calendar",
    action: "Book meetings with clients",
    icon: UserMultiple02Icon,
    kind: "risky",
    level: "ask",
    week: { asked: 2 },
  },
  { id: "web-browse", app: "web", action: "Browse the web", icon: Globe02Icon, kind: "read", level: "allow", week: { done: 96 } },
  { id: "web-forms", app: "web", action: "Fill in forms", icon: CursorTextIcon, kind: "risky", level: "ask", week: { asked: 1 } },
  {
    id: "web-buy",
    app: "web",
    action: "Buy things",
    detail: "With a saved card",
    icon: ShoppingCartIcon,
    kind: "risky",
    locked: true,
    level: "never",
    week: { blocked: 1 },
    recent: [{ what: "Buy a 49 € stock photo licence", outcome: "blocked", at: ago(4 * DAY) }],
  },
];

const defaultLabels = {
  permissions: "Permissions",
  intro: "What your agent – and every agent it starts – may do without asking you first",
  autonomy: "How much it does on its own",
  apps: "Apps",
  redLines: "Red lines",
  redLinesText: "These always ask – or never happen – whatever you pick above",
  cautious: "Careful",
  cautiousText: "Reads on its own, asks before it changes anything",
  balanced: "Balanced",
  balancedText: "Works on its own, asks before anything that needs care",
  handsoff: "Hands-off",
  handsoffText: "Does everything on its own – except the red lines",
  allowLong: "On its own",
  askLong: "Asks first",
  neverLong: "Never",
  allowText: "Does it without asking – you see it in the activity",
  askText: "Waits for your OK in the Inbox",
  neverText: "Won't do it, and tells you it can't",
  mixed: "Mixed",
  locked: "A red line – it can't do this on its own",
  reads: "Reads",
  changes: "Changes",
  care: "Needs care",
  upTo: "On its own up to",
  above: "asks above",
  lately: "Lately",
  nothingToDecide: "Nothing to decide yet – connect an app first",
  noActions: "The agent doesn't use this app for anything yet",
  nothingYet: "Nothing happened here this week",
  noApp: "Nothing open",
  noAppText: "Pick an app to see what the agent may do in it.",
  empty: "No apps connected",
  emptyText: "Connect an app and what the agent may do in it shows up here.",
  connect: "Connect app",
  approved: "Approved",
  declined: "Declined",
  outcomeDone: "Done",
  outcomeBlocked: "Stopped",
};

const noLabels: Partial<AgentPermissionsLabels> = {};
const LEVELS: PermissionLevel[] = ["allow", "ask", "never"];
const PRESETS: PermissionPreset[] = ["cautious", "balanced", "handsoff"];
const presetIcons: Record<PermissionPreset, HugeIcon> = {
  cautious: ShieldCheckIcon,
  balanced: JusticeScaleIcon,
  handsoff: FlashIcon,
};
const KINDS: PermissionKind[] = ["read", "write", "risky"];
const levelIcons: Record<PermissionLevel, HugeIcon> = {
  allow: CheckmarkCircle02Icon,
  ask: QuestionBubbleIcon,
  never: Cancel01Icon,
};

const numFmt = new Intl.NumberFormat("en");
const relFmt = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
const shortDate = new Intl.DateTimeFormat("en", { month: "short", day: "numeric" });
const longDate = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" });

/** "just now", "42 minutes ago", "5 hours ago", "2 days ago", "Nov 3" */
function timeAgo(at: number, now: number) {
  const minutes = Math.max(0, Math.round((now - at) / MIN));
  if (minutes < 1) return "just now";
  if (minutes < 60) return relFmt.format(-minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (hours < 24) return relFmt.format(-hours, "hour");
  const days = Math.round(hours / 24);
  if (days < 28) return relFmt.format(-days, "day");
  return new Date(at).getFullYear() === new Date(now).getFullYear() ? shortDate.format(at) : longDate.format(at);
}

const levelName = (level: PermissionLevel, labels: AgentPermissionsLabels) =>
  level === "allow" ? labels.allowLong : level === "ask" ? labels.askLong : labels.neverLong;
const kindOf = (rule: PermissionRule): PermissionKind => rule.kind ?? "write";
const kindName = (kind: PermissionKind, labels: AgentPermissionsLabels) =>
  kind === "read" ? labels.reads : kind === "write" ? labels.changes : labels.care;

/** The level a preset gives a rule (red lines keep theirs) */
function presetLevel(preset: PermissionPreset, rule: PermissionRule): PermissionLevel {
  if (rule.locked) return rule.level;
  const kind = kindOf(rule);
  if (preset === "cautious") return kind === "read" ? "allow" : kind === "write" ? "ask" : "never";
  return preset === "balanced" && kind === "risky" ? "ask" : "allow";
}

type Counts = Record<PermissionLevel, number>;

function countLevels(rules: PermissionRule[]): Counts {
  const counts: Counts = { allow: 0, ask: 0, never: 0 };
  for (const rule of rules) counts[rule.level]++;
  return counts;
}

/** "3 on its own · asks before 1 · never 1" */
function summary(rules: PermissionRule[]) {
  const c = countLevels(rules);
  return (
    [c.allow ? `${c.allow} on its own` : "", c.ask ? `asks before ${c.ask}` : "", c.never ? `never ${c.never}` : ""]
      .filter(Boolean)
      .join(" · ") || "Nothing yet"
  );
}

const TONES = ["orange", "purple", "teal", "green", "blue", "amber", "pink"];
const noApps: AgentApp[] = [];
const noRules: PermissionRule[] = [];

export function AgentPermissionsScreen({
  workspace = "Fieldwork",
  apps = agentApps,
  rules = sampleRules,
  defaultApp = "stripe",
  onChange,
  onPreset,
  onSelect,
  labels = noLabels,
  loading,
  empty = false,
  onConnect,
  onNavigate,
  ...props
}: AgentPermissionsScreenProps) {
  const L = useMemo(() => ({ ...defaultLabels, ...labels }), [labels]);
  const isEmpty = empty && !loading;
  const appList = isEmpty ? noApps : apps;
  const ruleSource = isEmpty ? noRules : rules;

  /* The rules are edited here; a new `rules` prop (or the empty state) starts over */
  const [list, setList] = useState(ruleSource);
  const [listSource, setListSource] = useState(ruleSource);
  if (listSource !== ruleSource) {
    setListSource(ruleSource);
    setList(ruleSource);
  }

  const [selected, setSelected] = useState(defaultApp);
  const [now] = useState(() => Date.now());
  const [announce, setAnnounce] = useState("");

  /* Clear, then set, so the same text is announced again */
  const say = (text: string) => {
    setAnnounce("");
    window.setTimeout(() => setAnnounce(text), 30);
  };

  const counts = countLevels(list);
  /* The preset the rules match best (ties go to Balanced) */
  const preset =
    PRESETS.map((p) => ({ p, off: list.filter((rule) => rule.level !== presetLevel(p, rule)).length })).sort(
      (a, b) => a.off - b.off || (a.p === "balanced" ? -1 : 0),
    )[0]?.p ?? null;
  const app = appList.find((a) => a.id === selected) ?? null;
  const toneOf = (id: string) =>
    `var(--apm-c-${TONES[Math.max(0, appList.findIndex((a) => a.id === id)) % TONES.length]})`;

  /** Sets the level `pick` returns for each rule (null: unchanged); red lines never become "allow" */
  const apply = (pick: (rule: PermissionRule) => PermissionLevel | null) => {
    const changed: PermissionRule[] = [];
    const next = list.map((rule) => {
      const level = pick(rule);
      if (!level || level === rule.level || (rule.locked && level === "allow")) return rule;
      const updated = { ...rule, level };
      changed.push(updated);
      return updated;
    });
    if (!changed.length) return next;
    setList(next);
    changed.forEach((rule) => onChange?.(rule));
    return next;
  };

  const pickPreset = (p: PermissionPreset) => {
    const next = apply((rule) => presetLevel(p, rule));
    onPreset?.(p);
    const c = countLevels(next);
    say(`${L[p]}: ${c.allow} on its own, asks before ${c.ask}, never ${c.never}`);
  };

  const setLevel = (id: string, level: PermissionLevel) => {
    const rule = list.find((r) => r.id === id);
    if (!rule) return;
    apply((r) => (r.id === id ? level : null));
    say(`${rule.action}: ${levelName(level, L)}`);
  };

  const setLimit = (rule: PermissionRule, value: number) => {
    if (!rule.limit || value === rule.limit.value) return;
    const updated = { ...rule, limit: { ...rule.limit, value } };
    setList((current) => current.map((r) => (r.id === rule.id ? updated : r)));
    onChange?.(updated);
  };

  const tabLook =
    !loading && app?.logo
      ? {
          /* Upstream passes the app's mark with its name */
          label: (
            <span className="ui-apm-tablabel">
              <AppMark app={app} tone={toneOf(app.id)} size={16} />
              <span>{app.name}</span>
            </span>
          ),
        }
      : { icon: (!loading && app?.icon) || Shield01Icon };

  const work = useWorkArea({
    tabs: [
      {
        id: "app",
        title: (!loading && app?.name) || L.apps,
        ...tabLook,
        content: loading ? (
          <PanelSkeleton labels={L} />
        ) : app ? (
          <AppPanel
            key={app.id}
            app={app}
            tone={toneOf(app.id)}
            rules={list.filter((r) => r.app === app.id)}
            now={now}
            labels={L}
            onLevel={setLevel}
            onGroup={(kind, level) => {
              apply((r) => (r.app === app.id && kindOf(r) === kind ? level : null));
              say(`${app.name}, ${kindName(kind, L)}: ${levelName(level, L)}`);
            }}
            onLimit={setLimit}
          />
        ) : (
          <div className="ui-apm-panel ui-apm-panel--empty">
            <EmptyState bare title={L.noApp} text={L.noAppText} />
          </div>
        ),
      },
    ],
    defaultTabs: ["app"],
    newTab: false,
  });

  const open = (id: string) => {
    setSelected(id);
    work.show("app");
    onSelect?.(id);
  };

  const redLines = list.filter((r) => r.locked);

  return (
    <AgentShell
      active="Permissions"
      workspace={workspace}
      workArea={work}
      panelTitle="App"
      panelWidth={{ default: 400, min: 320, max: 540 }}
      onNavigate={onNavigate}
      {...props}
    >
      <div className="ui-apm">
        <header className="ui-apm-head">
          <h1 className="ui-apm-title">{L.permissions}</h1>
        </header>
        <div className="ui-apm-scroll">
          <div className="ui-apm-page">
            <p className="ui-apm-intro">{L.intro}</p>
            <AutonomyCard preset={preset} counts={counts} labels={L} onPick={pickPreset} loading={loading} />
            <section className="ui-apm-section" aria-labelledby="ui-apm-apps">
              <h2 id="ui-apm-apps" className="ui-apm-label">
                {L.apps} {!loading && <span className="ui-apm-num ui-apm-faint">{appList.length}</span>}
              </h2>
              {loading ? (
                <AppsSkeleton labels={L} />
              ) : appList.length ? (
                <ul className="ui-apm-card ui-apm-apps">
                  {appList.map((a) => (
                    <AppRow
                      key={a.id}
                      app={a}
                      tone={toneOf(a.id)}
                      rules={list.filter((r) => r.app === a.id)}
                      selected={a.id === selected}
                      onOpen={() => open(a.id)}
                    />
                  ))}
                </ul>
              ) : (
                <EmptyState
                  icon={Plug01Icon}
                  title={L.empty}
                  text={L.emptyText}
                  action={
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={<Icon icon={Plug01Icon} size={15} />}
                      onClick={() => (onConnect ? onConnect() : onNavigate?.("Integrations"))}
                    >
                      {L.connect}
                    </Button>
                  }
                />
              )}
            </section>
            {loading ? (
              <RedLinesSkeleton labels={L} />
            ) : (
              redLines.length > 0 && (
                <RedLines rules={redLines} apps={appList} toneOf={toneOf} labels={L} onLevel={setLevel} />
              )
            )}
          </div>
        </div>
        <p className="ui-apm-sr" role="status" aria-live="polite">
          {announce}
        </p>
      </div>
    </AgentShell>
  );
}

/* ── How much it does on its own ───────────────────────────────────────────────────────────────────────────────── */

function AutonomyCard({
  preset,
  counts,
  labels,
  onPick,
  loading,
}: {
  preset: PermissionPreset | null;
  counts: Counts;
  labels: AgentPermissionsLabels;
  onPick: (preset: PermissionPreset) => void;
  loading?: boolean;
}) {
  const total = counts.allow + counts.ask + counts.never || 1;
  const tiles = useRef<(HTMLButtonElement | null)[]>([]);
  return (
    <section className="ui-apm-section" aria-labelledby="ui-apm-autonomy">
      <h2 id="ui-apm-autonomy" className="ui-apm-label">
        {labels.autonomy}
      </h2>
      <div className="ui-apm-card ui-apm-auto">
        <div
          className="ui-apm-tiles"
          role="radiogroup"
          aria-labelledby="ui-apm-autonomy"
          onKeyDown={(e) => {
            const step = ({ ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 } as Record<string, number>)[e.key];
            if (!step) return;
            e.preventDefault();
            const from = preset ? PRESETS.indexOf(preset) : step > 0 ? -1 : PRESETS.length;
            const next = PRESETS[(from + step + PRESETS.length) % PRESETS.length];
            onPick(next);
            tiles.current[PRESETS.indexOf(next)]?.focus();
          }}
          style={{ "--apm-at": preset ? PRESETS.indexOf(preset) : 1 } as CSSProperties}
        >
          <span className="ui-apm-tiles__thumb" aria-hidden="true" />
          {PRESETS.map((p, i) => (
            <button
              key={p}
              ref={(el) => {
                tiles.current[i] = el;
              }}
              type="button"
              role="radio"
              className="ui-apm-tile"
              aria-checked={preset === p}
              tabIndex={preset === p || (!preset && i === 1) ? 0 : -1}
              onClick={() => onPick(p)}
            >
              <span className="ui-apm-tile__head">
                <span className="ui-apm-tile__icon" aria-hidden="true">
                  <Icon icon={presetIcons[p]} size={15} />
                </span>
                <span className="ui-apm-tile__name">{labels[p]}</span>
              </span>
              <span className="ui-apm-tile__text">{labels[`${p}Text`]}</span>
            </button>
          ))}
        </div>
        {loading ? (
          <Loading label={labels.autonomy} className="ui-apm-means">
            <SkelLine h={20} w={312} />
            <Skeleton width="100%" height={4} radius={2} />
          </Loading>
        ) : (
          <div className="ui-apm-means">
            {counts.allow + counts.ask + counts.never === 0 ? (
              <p className="ui-apm-means__line">{labels.nothingToDecide}</p>
            ) : (
              <p className="ui-apm-means__line">
                {"Does "}
                <b className="ui-apm-num">{numFmt.format(counts.allow)}</b> {counts.allow === 1 ? "thing" : "things"}
                {" on its own"}
                <span className="ui-apm-faint">{" · "}</span>
                {"asks before"} <b className="ui-apm-num">{numFmt.format(counts.ask)}</b>
                <span className="ui-apm-faint">{" · "}</span>
                {"never does "}
                <b className="ui-apm-num">{numFmt.format(counts.never)}</b>
              </p>
            )}
            <div className="ui-apm-bar" aria-hidden="true">
              {LEVELS.map((level) => (
                <span
                  key={level}
                  className="ui-apm-bar__seg"
                  data-level={level}
                  style={{ flexGrow: counts[level] / total }}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

/* ── Skeletons ─────────────────────────────────────────────────────────────────────────────────────────────────── */

const appNameW = [64, 52, 58, 104, 48, 120, 40];
const appAccountW = [112, 132, 92, 140, 100];
const appWordsW = [148, 120, 168, 104, 136];
const actionW = [128, 104, 152, 96, 140, 116, 88];
const actionDetailW = [56, 72, 64, 48, 80];

/** A skeleton bar centred in a line of the text's height */
function SkelLine({ h, w, small }: { h: number; w: number; small?: boolean }) {
  return (
    <span className="ui-apm-skel-line" style={{ height: h }}>
      <Skeleton width={w} height={small ? 8 : 10} />
    </span>
  );
}

function AppsSkeleton({ labels }: { labels: AgentPermissionsLabels }) {
  return (
    <Loading label={labels.apps} className="ui-apm-card ui-apm-apps">
      {appNameW.map((w, i) => (
        <div key={i} className="ui-apm-app" data-skel="">
          <Skeleton width={28} height={28} radius={7} />
          <span className="ui-apm-app__text">
            <SkelLine h={20} w={w} />
            <SkelLine h={16} w={appAccountW[i % appAccountW.length]} small />
          </span>
          <span className="ui-apm-app__summary">
            <Skeleton width={36} height={4} radius={2} />
            <Skeleton className="ui-apm-skel-words" width={appWordsW[i % appWordsW.length]} height={8} />
          </span>
          <span className="ui-apm-app__chev ui-apm-skel-chev" />
        </div>
      ))}
    </Loading>
  );
}

function RedLinesSkeleton({ labels }: { labels: AgentPermissionsLabels }) {
  return (
    <section className="ui-apm-section" aria-labelledby="ui-apm-red">
      <h2 id="ui-apm-red" className="ui-apm-label">
        <Icon icon={LockIcon} size={12} />
        {labels.redLines}
      </h2>
      <p className="ui-apm-note">{labels.redLinesText}</p>
      <Loading label={labels.redLines} className="ui-apm-card ui-apm-actions">
        {actionW.map((w, i) => (
          <div key={i} className="ui-apm-action" data-skel="">
            <Skeleton width={22} height={22} radius={7} />
            <span className="ui-apm-action__text">
              <SkelLine h={20} w={w} />
              <SkelLine h={16} w={actionDetailW[i % actionDetailW.length]} small />
            </span>
            <span className="ui-apm-skel-choice">
              <Skeleton width={56} height={10} />
            </span>
          </div>
        ))}
      </Loading>
    </section>
  );
}

function PanelSkeleton({ labels }: { labels: AgentPermissionsLabels }) {
  return (
    <Loading className="ui-apm-panel">
      <div className="ui-apm-panel__head" data-skel="">
        <Skeleton width={36} height={36} radius={7} />
        <span className="ui-apm-panel__titles">
          <span className="ui-apm-skel-line" style={{ height: 22 }}>
            <Skeleton width={72} height={12} />
          </span>
          <SkelLine h={16} w={96} small />
        </span>
      </div>
      {[1, 2].map((rows, g) => (
        <div key={g} className="ui-apm-group" data-skel="">
          <div className="ui-apm-group__head">
            <SkelLine h={16} w={[40, 72][g]} small />
          </div>
          <div className="ui-apm-card ui-apm-actions">
            {Array.from({ length: rows }, (_, n) => (
              <div key={n} className="ui-apm-action" data-limit={(g === 1 && n === 0) || undefined}>
                <Skeleton width={16} height={16} radius={4} />
                <span className="ui-apm-action__text">
                  <SkelLine h={20} w={actionW[g * 2 + n]} />
                </span>
                <span className="ui-apm-skel-choice">
                  <Skeleton width={56} height={10} />
                </span>
                {g === 1 && n === 0 && (
                  <span className="ui-apm-limit">
                    <SkelLine h={24} w={176} small />
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      ))}
      <div className="ui-apm-group" data-skel="">
        <h3 className="ui-apm-label">{labels.lately}</h3>
        <div className="ui-apm-card ui-apm-events">
          {[200, 152, 176].map((w, i) => (
            <div key={i} className="ui-apm-skel-event">
              <span className="ui-apm-events__text">
                <SkelLine h={20} w={w} />
                <SkelLine h={16} w={[120, 136, 104][i]} small />
              </span>
              <Skeleton width={44} height={18} radius={4} />
            </div>
          ))}
        </div>
      </div>
    </Loading>
  );
}

/* ── Apps ──────────────────────────────────────────────────────────────────────────────────────────────────────── */

function AppRow({
  app,
  tone,
  rules,
  selected,
  onOpen,
}: {
  app: AgentApp;
  tone: string;
  rules: PermissionRule[];
  selected: boolean;
  onOpen: () => void;
}) {
  const words = summary(rules);
  return (
    <li>
      <button
        type="button"
        className="ui-apm-app"
        aria-current={selected || undefined}
        aria-label={`${app.name}${app.account ? `, ${app.account}` : ""}: ${words}`}
        onClick={onOpen}
      >
        <AppMark app={app} tone={tone} />
        <span className="ui-apm-app__text">
          <span className="ui-apm-app__name" dir="auto" title={app.name}>
            {app.name}
          </span>
          {app.account && (
            <span className="ui-apm-app__account" dir="auto" title={app.account}>
              {app.account}
            </span>
          )}
        </span>
        <span className="ui-apm-app__summary">
          <MiniBar rules={rules} />
          <span className="ui-apm-app__words">{words}</span>
        </span>
        <span className="ui-apm-app__chev" aria-hidden="true">
          <Icon icon={ArrowRight01Icon} size={12} />
        </span>
      </button>
    </li>
  );
}

/** The app's logo on a white (or `tile`) square, its glyph on a tinted one, or its first letter */
function AppMark({ app, tone, size = 28 }: { app: AgentApp; tone: string; size?: number }) {
  const glyph = Math.round(size * 0.56);
  if (app.logo)
    return (
      <span
        className="ui-apm-mark"
        data-logo=""
        data-tile={app.tile ? "" : undefined}
        style={
          {
            width: size,
            height: size,
            "--apm-glyph": `${glyph}px`,
            ...(app.tile ? { background: app.tile } : null),
          } as CSSProperties
        }
        aria-hidden="true"
      >
        {app.logo}
      </span>
    );
  return (
    <span
      className="ui-apm-mark"
      style={{ "--apm-tone": tone, width: size, height: size } as CSSProperties}
      aria-hidden="true"
    >
      {app.icon ? (
        <Icon icon={app.icon} size={glyph} />
      ) : (
        <b className="ui-apm-mark__letter" style={{ fontSize: Math.round(size * 0.46) }}>
          {firstLetter(app.name)}
        </b>
      )}
    </span>
  );
}

function firstLetter(name: string) {
  const text = name.trim();
  const first =
    typeof Intl.Segmenter === "function"
      ? new Intl.Segmenter().segment(text)[Symbol.iterator]().next().value?.segment
      : Array.from(text)[0];
  return (first ?? "?").toUpperCase();
}

/** A 36px bar split by the app's levels */
function MiniBar({ rules }: { rules: PermissionRule[] }) {
  const counts = countLevels(rules);
  if (!rules.length) return null;
  return (
    <span className="ui-apm-mini" aria-hidden="true">
      {LEVELS.map((level) =>
        counts[level] ? (
          <span
            key={level}
            className="ui-apm-mini__seg"
            data-level={level}
            style={{ flexGrow: counts[level] / rules.length }}
          />
        ) : null,
      )}
    </span>
  );
}

/* ── Red lines ─────────────────────────────────────────────────────────────────────────────────────────────────── */

function RedLines({
  rules,
  apps,
  toneOf,
  labels,
  onLevel,
}: {
  rules: PermissionRule[];
  apps: AgentApp[];
  toneOf: (id: string) => string;
  labels: AgentPermissionsLabels;
  onLevel: (id: string, level: PermissionLevel) => void;
}) {
  return (
    <section className="ui-apm-section" aria-labelledby="ui-apm-red">
      <h2 id="ui-apm-red" className="ui-apm-label">
        <Icon icon={LockIcon} size={12} />
        {labels.redLines}
      </h2>
      <p className="ui-apm-note">{labels.redLinesText}</p>
      <ul className="ui-apm-card ui-apm-actions">
        {rules.map((rule) => {
          const app = apps.find((a) => a.id === rule.app);
          return (
            <li key={rule.id} className="ui-apm-action">
              {app ? <AppMark app={app} tone={toneOf(app.id)} size={22} /> : null}
              <span className="ui-apm-action__text">
                <span className="ui-apm-action__name" dir="auto" title={rule.action}>
                  {rule.action}
                </span>
                <span className="ui-apm-action__detail" dir="auto">
                  {app?.name}
                  {rule.detail ? ` · ${rule.detail}` : ""}
                </span>
              </span>
              <LevelMenu rule={rule} labels={labels} onPick={(level) => onLevel(rule.id, level)} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The level button and its menu: On its own (not for red lines) · Asks first · Never */
function LevelMenu({
  rule,
  labels,
  onPick,
  mixed,
}: {
  rule: Pick<PermissionRule, "level" | "locked" | "action">;
  labels: AgentPermissionsLabels;
  onPick: (level: PermissionLevel) => void;
  mixed?: boolean;
}) {
  const items: DropdownMenuItem[] = LEVELS.filter((level) => !(rule.locked && level === "allow")).map((level) => ({
    label: levelName(level, labels),
    description: level === "allow" ? labels.allowText : level === "ask" ? labels.askText : labels.neverText,
    icon: levelIcons[level],
    checked: !mixed && rule.level === level,
    onSelect: () => onPick(level),
  }));
  const current = mixed ? labels.mixed : levelName(rule.level, labels);
  return (
    <ShellMenu
      align="end"
      title={rule.locked ? labels.locked : undefined}
      className="ui-apm-level"
      trigger={({ open, toggle }) => (
        <button
          type="button"
          className="ui-apm-choice"
          data-level={mixed ? "mixed" : rule.level}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label={`${rule.action}: ${current}`}
          onClick={toggle}
        >
          {rule.locked ? (
            <Icon icon={LockIcon} size={11} />
          ) : (
            <span className="ui-apm-dot" data-level={mixed ? "mixed" : rule.level} />
          )}
          <span>{current}</span>
          <Icon icon={ArrowDown01Icon} size={12} />
        </button>
      )}
      items={items}
    />
  );
}

/* ── The app in the work area ──────────────────────────────────────────────────────────────────────────────────── */

function AppPanel({
  app,
  tone,
  rules,
  now,
  labels,
  onLevel,
  onGroup,
  onLimit,
}: {
  app: AgentApp;
  tone: string;
  rules: PermissionRule[];
  now: number;
  labels: AgentPermissionsLabels;
  onLevel: (id: string, level: PermissionLevel) => void;
  onGroup: (kind: PermissionKind, level: PermissionLevel) => void;
  onLimit: (rule: PermissionRule, value: number) => void;
}) {
  const events = rules
    .flatMap((rule) => (rule.recent ?? []).map((event) => ({ ...event, rule })))
    .sort((a, b) => b.at - a.at)
    .slice(0, 5);
  const outcomes: Record<PermissionOutcome, string> = {
    done: labels.outcomeDone,
    approved: labels.approved,
    declined: labels.declined,
    blocked: labels.outcomeBlocked,
  };
  return (
    <div className="ui-apm-panel" aria-label={app.name}>
      <div className="ui-apm-panel__head">
        <AppMark app={app} tone={tone} size={36} />
        <span className="ui-apm-panel__titles">
          <h2 className="ui-apm-panel__title" dir="auto" title={app.name}>
            {app.name}
          </h2>
          {app.account && (
            <span className="ui-apm-panel__account" dir="auto">
              {app.account}
            </span>
          )}
        </span>
      </div>
      {rules.length === 0 && <p className="ui-apm-note">{labels.noActions}</p>}
      {KINDS.map((kind) => {
        const group = rules.filter((rule) => kindOf(rule) === kind);
        if (!group.length) return null;
        const same = new Set(group.map((rule) => rule.level)).size === 1 ? group[0].level : null;
        const allLocked = group.every((rule) => rule.locked);
        return (
          <section key={kind} className="ui-apm-group" aria-label={kindName(kind, labels)}>
            <div className="ui-apm-group__head">
              <h3 className="ui-apm-label">
                {kindName(kind, labels)} <span className="ui-apm-num ui-apm-faint">{group.length}</span>
              </h3>
              {group.length > 1 && (
                <LevelMenu
                  rule={{ level: same ?? "ask", locked: allLocked, action: `All ${kindName(kind, labels).toLowerCase()}` }}
                  mixed={!same}
                  labels={labels}
                  onPick={(level) => onGroup(kind, level)}
                />
              )}
            </div>
            <ul className="ui-apm-card ui-apm-actions">
              {group.map((rule) => (
                <li key={rule.id} className="ui-apm-action" data-limit={(rule.limit && rule.level === "allow") || undefined}>
                  <span className="ui-apm-action__icon" aria-hidden="true">
                    <Icon icon={rule.icon ?? Globe02Icon} size={15} />
                  </span>
                  <span className="ui-apm-action__text">
                    <span className="ui-apm-action__name" dir="auto" title={rule.action}>
                      {rule.action}
                    </span>
                    {rule.detail && (
                      <span className="ui-apm-action__detail" dir="auto" title={rule.detail}>
                        {rule.detail}
                      </span>
                    )}
                  </span>
                  <LevelMenu rule={rule} labels={labels} onPick={(level) => onLevel(rule.id, level)} />
                  {rule.limit && rule.level === "allow" && (
                    <LimitField rule={rule} limit={rule.limit} labels={labels} onLimit={(value) => onLimit(rule, value)} />
                  )}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <section className="ui-apm-group" aria-label={labels.lately}>
        <h3 className="ui-apm-label">{labels.lately}</h3>
        {events.length ? (
          <ul className="ui-apm-card ui-apm-events">
            {events.map((event) => (
              <li key={event.what + event.at}>
                <span className="ui-apm-events__text">
                  <span className="ui-apm-events__what" dir="auto" title={event.what}>
                    {event.what}
                  </span>
                  <span className="ui-apm-events__when" dir="auto">
                    {event.rule.action}
                    {" · "}
                    {timeAgo(event.at, now)}
                  </span>
                </span>
                <span className="ui-apm-badge" data-outcome={event.outcome}>
                  {outcomes[event.outcome]}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="ui-apm-note">{labels.nothingYet}</p>
        )}
      </section>
    </div>
  );
}

/** "On its own up to [50] € asks above" – a string draft, committed on blur or Enter, Escape restores */
function LimitField({
  rule,
  limit,
  labels,
  onLimit,
}: {
  rule: PermissionRule;
  limit: { value: number; unit: string };
  labels: AgentPermissionsLabels;
  onLimit: (value: number) => void;
}) {
  const [draft, setDraft] = useState(String(limit.value));
  const [shown, setShown] = useState(limit.value);
  if (shown !== limit.value) {
    setShown(limit.value);
    setDraft(String(limit.value));
  }
  return (
    <span className="ui-apm-limit">
      {labels.upTo}
      <span className="ui-apm-limit__field">
        <input
          inputMode="numeric"
          value={draft}
          style={{ width: `${Math.min(12, Math.max(3, draft.length)) + 0.5}ch` }}
          aria-label={`${rule.action}: ${labels.upTo} (${limit.unit})`}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => {
            const value = Math.round(Number(draft.replace(/[^\d.]/g, "")));
            if (draft.trim() === "" || !Number.isFinite(value)) return setDraft(String(limit.value));
            onLimit(Math.max(0, value));
            setDraft(String(Math.max(0, value)));
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") setDraft(String(limit.value));
          }}
        />
        <span aria-hidden="true">{limit.unit}</span>
      </span>
      {labels.above}
    </span>
  );
}

export type { AgentApp };
