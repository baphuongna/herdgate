/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "./index.css";

import { useEffect, useEffectEvent, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { EmptyState, Icon, Loading, Skeleton, rovingKey, useWorkArea, type AppShellProps } from "../app-shell";
import { Activity01Icon, ArrowRight01Icon, Globe02Icon, Search01Icon } from "../app-shell/icons";
import { AgentShell, agentApps, type AgentApp } from "./agent-layout";
import { ArrowTurnBackwardIcon, LockIcon, Shield01Icon, Task01Icon } from "./icons";

/*
 * Agent / Activity – what your agent did in your apps: every step as a sentence with its app's logo, who let it
 * (on its own under a rule, or you approved it), grouped by day, newest first. Tabs filter All · On its own ·
 * You approved · Undone, the search field (/) filters by sentence, task and app. A row opens its step in the work
 * area on the right: when, task, cost, what happened (details and a preview of the message), why it could (the rule,
 * with a link to Permissions) and whether it can still be taken back. Undo (button, or U on the focused/open step)
 * strikes the sentence through and tags it "Undone"; J/K and ↑/↓ move between rows.
 */

export type ActivityBy = "auto" | "approved";

export type ActivityItem = {
  id: string;
  /** When it happened (ms) */
  at: number;
  /** Id of the app in `apps` */
  app: string;
  /** The step as a sentence */
  text: string;
  task?: string;
  /** auto: on its own, allowed by a rule · approved: it asked first */
  by: ActivityBy;
  /** The permission rule that let it */
  rule?: string;
  /** When you approved it (ms) */
  approvedAt?: number;
  details?: { label: string; value: string }[];
  /** The message it sent – clamped to six lines with Show all */
  preview?: string;
  /** Until when (ms) it can be taken back, and what taking it back does */
  undo?: { until: number; how: string };
  undone?: boolean;
  /** Why it can't be taken back (or what happened when it was) */
  final?: string;
  /** Cost in EUR */
  cost?: number;
};

export type AgentActivityLabels = typeof defaultLabels;

export type AgentActivityScreenProps = Omit<AppShellProps, "children" | "onNavigate" | "workspace" | "active"> & {
  /** Workspace name (default "Fieldwork") */
  workspace?: string;
  apps?: AgentApp[];
  items?: ActivityItem[];
  /** Step open at the start (default "a1") */
  defaultSelected?: string | null;
  /** Called with the step after it was taken back */
  onUndo?: (item: ActivityItem) => void;
  /** Open task – without it the link navigates to "Tasks" */
  onOpenTask?: (task: string) => void;
  onSelect?: (id: string) => void;
  labels?: Partial<AgentActivityLabels>;
  /** Skeleton rows and panel */
  loading?: boolean;
  /** No steps yet */
  empty?: boolean;
  /** Called with a sidebar label, "Permissions" or "Tasks" */
  onNavigate?: (label: string) => void;
};

const MIN = 6e4;
const DAY = 1440;
const ago = (minutes: number) => Date.now() - minutes * MIN;

/** Upstream's sample: a day of steps today and three yesterday */
export const sampleActivity: ActivityItem[] = [
  {
    id: "a1",
    at: ago(12),
    app: "gmail",
    text: "Sent the weekly update to Priya Shah",
    task: "Weekly update",
    by: "approved",
    rule: "Send email to clients",
    approvedAt: ago(14),
    details: [
      { label: "To", value: "priya.shah@northwind.com" },
      { label: "Subject", value: "Northwind – week 46" },
    ],
    preview: "Hi Priya – three things shipped this week, and one needs your answer: the v1 end date. Details below.",
    undo: { until: ago(12) + 18e5, how: "Recalls the email – it's still unread" },
    cost: 0.04,
  },
  {
    id: "a2",
    at: ago(38),
    app: "stripe",
    text: "Refunded 38 € to Hannah Kim",
    task: "Billing webhooks",
    by: "auto",
    rule: "Issue refunds · up to 50 €",
    details: [
      { label: "Customer", value: "Hannah Kim" },
      { label: "Amount", value: "38,00 €" },
      { label: "Reason", value: "Charged twice on Nov 18" },
    ],
    final: "Refunds can't be taken back – the money is on its way",
    cost: 0.02,
  },
  {
    id: "a3",
    at: ago(64),
    app: "slack",
    text: "Posted the staging link in #platform",
    task: "Billing webhooks",
    by: "auto",
    rule: "Post in project channels",
    preview: "Staging is up with the retry fix – 48 of 48 tests pass. https://staging.fieldwork.co/billing",
    undo: { until: ago(64) + 864e5, how: "Deletes the message from #platform" },
    cost: 0.01,
  },
  {
    id: "a4",
    at: ago(95),
    app: "github",
    text: "Opened pull request #482 – Retry failed billing webhooks",
    task: "Billing webhooks",
    by: "auto",
    rule: "Open pull requests",
    details: [
      { label: "Repository", value: "fieldwork-labs/platform" },
      { label: "Changes", value: "6 files · +214 −38" },
    ],
    undo: { until: ago(95) + 7 * DAY * MIN, how: "Closes the pull request" },
    cost: 0.31,
  },
  {
    id: "a5",
    at: ago(180),
    app: "calendar",
    text: "Booked a review call with Tom Becker for Thursday 10:30",
    task: "Onboarding emails",
    by: "approved",
    rule: "Book meetings with clients",
    approvedAt: ago(186),
    undo: { until: ago(180) + 2 * DAY * MIN, how: "Cancels the meeting and tells Tom" },
    cost: 0.01,
  },
  {
    id: "a6",
    at: ago(240),
    app: "drive",
    text: "Created “Northwind – ingest design” in Clients",
    task: "Ingest pipeline",
    by: "auto",
    rule: "Create documents",
    undo: { until: ago(240) + 30 * DAY * MIN, how: "Moves the document to the trash" },
    cost: 0.12,
  },
  {
    id: "b1",
    at: ago(1560),
    app: "github",
    text: "Merged #479 – Move our apps to API v2",
    task: "API migration",
    by: "approved",
    rule: "Merge to main",
    approvedAt: ago(1580),
    final: "Merged code can't be unmerged here – revert it in GitHub",
    cost: 0.08,
  },
  {
    id: "b2",
    at: ago(1740),
    app: "gmail",
    text: "Sent an invoice reminder to Lumen Studio",
    task: "Billing webhooks",
    by: "approved",
    rule: "Send email to clients",
    approvedAt: ago(1743),
    undone: true,
    final: "Recalled – Lumen Studio paid an hour later",
    cost: 0.03,
  },
  {
    id: "b3",
    at: ago(1860),
    app: "slack",
    text: "Asked Tom Becker for the staging keys",
    task: "Billing webhooks",
    by: "approved",
    rule: "Send direct messages",
    approvedAt: ago(1862),
    final: "Too long ago to take back",
    cost: 0.01,
  },
];

const defaultLabels = {
  activity: "Activity",
  all: "All",
  auto: "On its own",
  approved: "You approved",
  undoneTab: "Undone",
  search: "Search activity",
  undo: "Undo",
  undone: "Undone",
  final: "Final",
  today: "Today",
  yesterday: "Yesterday",
  what: "What happened",
  why: "Why it could",
  undoTitle: "Taking it back",
  task: "Task",
  app: "App",
  when: "When",
  cost: "Cost",
  approvedAt: "You approved it {when}",
  approvedPlain: "It asked first, and you approved it",
  more: "Show all",
  less: "Show less",
  onItsOwn: "It did this on its own – the rule allows it",
  rule: "Rule",
  openPermissions: "Permissions",
  openTask: "Open task",
  undoFor: "Possible for {left}",
  undoneNow: "Taken back just now",
  noItem: "Nothing open",
  noItemText: "Pick a step on the left to see what happened and why it could.",
  empty: "Nothing yet",
  emptyText: "What your agent does in your apps shows up here, step by step.",
  emptyAction: "Set permissions",
  noMatch: "Nothing matches",
  noMatchText: "Try other words – or show everything.",
  showAll: "Show all",
};

const noLabels: Partial<AgentActivityLabels> = {};
const noItems: ActivityItem[] = [];

/* ── Formatting ── */

const timeFmt = new Intl.DateTimeFormat("en", { hour: "2-digit", minute: "2-digit", hour12: false });
const dayFmt = new Intl.DateTimeFormat("en", { weekday: "long", month: "short", day: "numeric" });
const relFmt = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
const costFmt = new Intl.NumberFormat("en", { style: "currency", currency: "EUR" });
const fill = (text: string, values: Record<string, string>) => text.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? "");
const dayKey = (at: number) => new Date(at).toDateString();
const clock = () => Date.now();

/** Today / Yesterday / "Monday, Nov 24" */
function dayName(at: number, now: number, labels: AgentActivityLabels) {
  const midnight = (t: number) => new Date(t).setHours(0, 0, 0, 0);
  const days = Math.round((midnight(now) - midnight(at)) / 864e5);
  return days <= 0 ? labels.today : days === 1 ? labels.yesterday : dayFmt.format(at);
}

/** "12 minutes ago", "2 hours ago", "yesterday" */
function ago2(at: number, now: number) {
  const minutes = Math.max(0, Math.round((now - at) / MIN));
  if (minutes < 1) return "just now";
  if (minutes < 60) return relFmt.format(-minutes, "minute");
  const hours = Math.round(minutes / 60);
  return hours < 24 ? relFmt.format(-hours, "hour") : relFmt.format(-Math.round(hours / 24), "day");
}

/** "18 more minutes", "3 more hours", "7 more days" */
function left(until: number, now: number) {
  const minutes = Math.max(1, Math.round((until - now) / MIN));
  if (minutes < 60) return minutes === 1 ? "1 more minute" : `${minutes} more minutes`;
  const hours = Math.round(minutes / 60);
  return hours < 48 ? (hours === 1 ? "1 more hour" : `${hours} more hours`) : `${Math.round(hours / 24)} more days`;
}

const canUndo = (item: ActivityItem, now: number) => !item.undone && !!item.undo && item.undo.until > now;

const isTyping = (el: Element | null) =>
  !!el && (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || (el as HTMLElement).isContentEditable);

/* Skeleton widths, cycled */
const SKEL_DAYS = [6, 3];
const SKEL_TEXT = [236, 188, 272, 164, 220, 200, 252, 176, 212];
const SKEL_META = [128, 104, 148, 92, 120, 136, 112, 140, 96];
const SKEL_END = [52, 44, 52, 52, 44, 44, 40, 52, 40];

type Filter = "all" | "auto" | "approved" | "undone";
const FILTERS: Filter[] = ["all", "auto", "approved", "undone"];

export function AgentActivityScreen({
  workspace = "Fieldwork",
  apps = agentApps,
  items = sampleActivity,
  defaultSelected = "a1",
  onUndo,
  onOpenTask,
  onSelect,
  labels: labelsProp = noLabels,
  loading,
  empty = false,
  onNavigate,
  ...shellProps
}: AgentActivityScreenProps) {
  const labels = useMemo(() => ({ ...defaultLabels, ...labelsProp }), [labelsProp]);
  const source = empty && !loading ? noItems : items;
  const [list, setList] = useState(source);
  const [listSource, setListSource] = useState(source);
  if (listSource !== source) {
    setListSource(source);
    setList(source);
  }
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string | null>(defaultSelected);
  const [struck, setStruck] = useState<string[]>([]);
  const [now, setNow] = useState(clock);
  const [announce, setAnnounce] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 3e4);
    return () => window.clearInterval(id);
  }, []);

  /* Clear, then set, so the same text is announced again */
  const say = (text: string) => {
    setAnnounce("");
    window.setTimeout(() => setAnnounce(text), 30);
  };

  const q = query.trim().toLowerCase();
  const sorted = [...list].sort((a, b) => b.at - a.at);
  const counts: Record<Filter, number> = {
    all: list.length,
    auto: list.filter((i) => i.by === "auto").length,
    approved: list.filter((i) => i.by === "approved").length,
    undone: list.filter((i) => i.undone).length,
  };
  const shown = sorted.filter(
    (i) =>
      (filter === "all" || (filter === "undone" ? i.undone : i.by === filter)) &&
      (!q || `${i.text} ${i.task ?? ""} ${apps.find((a) => a.id === i.app)?.name ?? ""}`.toLowerCase().includes(q)),
  );
  const days: { key: string; name: string; items: ActivityItem[] }[] = [];
  for (const item of shown) {
    const key = dayKey(item.at);
    const last = days[days.length - 1];
    if (last?.key === key) last.items.push(item);
    else days.push({ key, name: dayName(item.at, now, labels), items: [item] });
  }
  const open = list.find((i) => i.id === selected) ?? null;
  const appOf = (id: string) => apps.find((a) => a.id === id);

  const undo = (id: string) => {
    const item = list.find((i) => i.id === id);
    if (!item || !canUndo(item, clock())) return;
    const next = { ...item, undone: true };
    setList((l) => l.map((i) => (i.id === id ? next : i)));
    setStruck((s) => [...s, id]);
    window.setTimeout(() => setStruck((s) => s.filter((x) => x !== id)), 1200);
    say(`${labels.undone}: ${item.text}`);
    onUndo?.(next);
  };

  const openTask = open?.task;
  const workArea = useWorkArea({
    tabs: [
      {
        id: "item",
        title: (!loading && open?.text) || labels.activity,
        icon: Task01Icon,
        content: loading ? (
          <PanelSkeleton />
        ) : open ? (
          <StepPanel
            key={open.id}
            item={open}
            app={appOf(open.app)}
            now={now}
            labels={labels}
            onUndo={() => undo(open.id)}
            onPermissions={() => onNavigate?.("Permissions")}
            onOpenTask={openTask ? () => (onOpenTask ? onOpenTask(openTask) : onNavigate?.("Tasks")) : undefined}
          />
        ) : (
          <div className="ui-aga-panel ui-aga-panel--empty">
            <EmptyState bare title={labels.noItem} text={labels.noItemText} />
          </div>
        ),
      },
    ],
    defaultTabs: ["item"],
    newTab: false,
  });

  const select = (id: string) => {
    setSelected(id);
    workArea.show("item");
    onSelect?.(id);
  };

  const rows = () => [...(listRef.current?.querySelectorAll<HTMLElement>(".ui-aga-row__main") ?? [])];
  const move = (step: number) => {
    const all = rows();
    if (!all.length) return;
    const at = all.indexOf(document.activeElement as HTMLElement);
    const target =
      at < 0
        ? selected
          ? (all.find((r) => r.dataset.id === selected) ?? all[0])
          : all[0]
        : all[Math.min(all.length - 1, Math.max(0, at + step))];
    target?.focus();
  };

  /* / search · J/K rows · U undo – while focus is on the page or inside the screen and not in a field */
  const onWindowKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
    const active = document.activeElement;
    if ((loading && e.key !== "/") || (active && active !== document.body && !rootRef.current?.contains(active)) || isTyping(active))
      return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (key === "/") {
      e.preventDefault();
      searchRef.current?.focus();
      return;
    }
    if (key === "j" || key === "k") {
      e.preventDefault();
      move(key === "j" ? 1 : -1);
      return;
    }
    if (key === "u") {
      const id = (active?.closest("[data-id]") as HTMLElement | null)?.dataset.id ?? selected;
      if (id) {
        e.preventDefault();
        undo(id);
      }
    }
  });
  useEffect(() => {
    const handler = (e: KeyboardEvent) => onWindowKey(e);
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const onListKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      move(e.key === "ArrowDown" ? 1 : -1);
    }
  };

  const filterName = (f: Filter) =>
    f === "all" ? labels.all : f === "auto" ? labels.auto : f === "approved" ? labels.approved : labels.undoneTab;

  return (
    <AgentShell
      active="Activity"
      workspace={workspace}
      workArea={workArea}
      panelTitle="Step"
      panelWidth={{ default: 400, min: 320, max: 540 }}
      onNavigate={onNavigate}
      {...shellProps}
    >
      <div ref={rootRef} className="ui-aga">
        <header className="ui-aga-head">
          <h1 className="ui-aga-title">{labels.activity}</h1>
          <div className="ui-aga-seg" role="tablist" aria-label="Show" onKeyDown={(e) => rovingKey(e, FILTERS, filter, setFilter)}>
            {FILTERS.map((f) => (
              <button
                key={f}
                type="button"
                role="tab"
                aria-selected={filter === f}
                aria-controls="ui-aga-list"
                tabIndex={filter === f ? 0 : -1}
                onClick={() => setFilter(f)}
              >
                <span className="ui-aga-seg__name">{filterName(f)}</span>
                {!loading && <span className="ui-aga-seg__n">{counts[f]}</span>}
              </button>
            ))}
          </div>
          <label className="ui-aga-search">
            <Icon icon={Search01Icon} size={14} />
            <input
              ref={searchRef}
              type="search"
              value={query}
              placeholder={labels.search}
              aria-label={labels.search}
              aria-keyshortcuts="/"
              aria-controls="ui-aga-list"
              dir="auto"
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault();
                  if (query) setQuery("");
                  else e.currentTarget.blur();
                } else if (e.key === "ArrowDown") {
                  e.preventDefault();
                  rows()[0]?.focus();
                }
              }}
            />
          </label>
        </header>
        <div className="ui-aga-scroll">
          {loading ? (
            <ListSkeleton />
          ) : days.length === 0 ? (
            <div id="ui-aga-list" className="ui-aga-center">
              <EmptyState
                bare
                icon={list.length ? Search01Icon : Activity01Icon}
                title={list.length ? labels.noMatch : labels.empty}
                text={list.length ? labels.noMatchText : labels.emptyText}
                action={
                  list.length ? (
                    <button
                      type="button"
                      className="ui-aga-btn"
                      onClick={() => {
                        setQuery("");
                        setFilter("all");
                      }}
                    >
                      {labels.showAll}
                    </button>
                  ) : (
                    <button type="button" className="ui-aga-btn" onClick={() => onNavigate?.("Permissions")}>
                      <Icon icon={Shield01Icon} size={14} />
                      {labels.emptyAction}
                    </button>
                  )
                }
              />
            </div>
          ) : (
            <div ref={listRef} id="ui-aga-list" className="ui-aga-list" onKeyDown={onListKey}>
              {days.map((day) => (
                <section key={day.key} className="ui-aga-day" aria-label={day.name}>
                  <DayHead name={day.name} count={day.items.length} />
                  <ul className="ui-aga-rows">
                    {day.items.map((item) => (
                      <Row
                        key={item.id}
                        item={item}
                        app={appOf(item.app)}
                        now={now}
                        labels={labels}
                        selected={item.id === selected}
                        struck={struck.includes(item.id)}
                        onOpen={() => select(item.id)}
                        onUndo={() => undo(item.id)}
                      />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </div>
        <p className="ui-aga-sr" role="status" aria-live="polite">
          {announce}
        </p>
      </div>
    </AgentShell>
  );
}

function DayHead({ name, count }: { name: string; count: number }) {
  return (
    <h2 className="ui-aga-dhead">
      <span>{name}</span>
      <span className="ui-aga-dhead__n">{count}</span>
    </h2>
  );
}

type RowProps = {
  item: ActivityItem;
  app?: AgentApp;
  now: number;
  labels: AgentActivityLabels;
  selected: boolean;
  struck: boolean;
  onOpen: () => void;
  onUndo: () => void;
};

function Row({ item, app, now, labels, selected, struck, onOpen, onUndo }: RowProps) {
  const undoable = canUndo(item, now);
  const who = item.by === "auto" ? labels.auto : labels.approved;
  const mainRef = useRef<HTMLButtonElement>(null);
  const time = timeFmt.format(item.at);
  return (
    <li
      className="ui-aga-row"
      data-id={item.id}
      data-selected={selected || undefined}
      data-undone={item.undone || undefined}
      data-struck={struck || undefined}
    >
      <button
        ref={mainRef}
        type="button"
        className="ui-aga-row__main"
        data-id={item.id}
        aria-current={selected || undefined}
        aria-label={`${time}, ${item.text}${app ? `, in ${app.name}` : ""}${item.task ? `, for ${item.task}` : ""}, ${who}${item.undone ? `, ${labels.undone}` : ""}`}
        onClick={onOpen}
      >
        <span className="ui-aga-num ui-aga-row__time">{time}</span>
        <AppMark app={app ?? { id: item.app, name: item.app }} size={26} />
        <span className="ui-aga-row__text">
          <span className="ui-aga-row__line" dir="auto" title={item.text}>
            <span className="ui-aga-row__sentence">{item.text}</span>
          </span>
          <span className="ui-aga-row__meta">
            <span className="ui-aga-who" data-by={item.by}>
              <span className="ui-aga-dot" aria-hidden="true" />
              {who}
            </span>
            {item.task && (
              <span className="ui-aga-row__task" dir="auto" title={item.task}>
                · {item.task}
              </span>
            )}
          </span>
        </span>
      </button>
      <span className="ui-aga-row__end">
        {item.undone ? (
          <span className="ui-aga-tag">{labels.undone}</span>
        ) : undoable ? (
          <button
            type="button"
            className="ui-aga-btn ui-aga-btn--sm"
            aria-keyshortcuts="U"
            aria-label={`${labels.undo}: ${item.text}`}
            title={item.undo?.how}
            onClick={() => {
              onUndo();
              window.requestAnimationFrame(() => mainRef.current?.focus());
            }}
          >
            <Icon icon={ArrowTurnBackwardIcon} size={13} />
            <span>{labels.undo}</span>
          </button>
        ) : (
          <span className="ui-aga-final" title={item.final}>
            <Icon icon={LockIcon} size={12} />
            {labels.final}
          </span>
        )}
      </span>
    </li>
  );
}

/** An app's logo on a white (or `tile`-coloured) rounded square, or its glyph on gray */
export function AppMark({ app, size = 26 }: { app: AgentApp; size?: number }) {
  const glyph = Math.round(size * 0.56);
  return (
    <span
      className="ui-aga-mark"
      data-logo={app.logo ? "" : undefined}
      data-tile={app.tile ? "" : undefined}
      style={{ width: size, height: size, ["--aga-glyph" as string]: `${glyph}px`, ...(app.tile ? { background: app.tile } : null) }}
      aria-hidden="true"
    >
      {app.logo ?? <Icon icon={app.icon ?? Globe02Icon} size={glyph} />}
    </span>
  );
}

type StepPanelProps = {
  item: ActivityItem;
  app?: AgentApp;
  now: number;
  labels: AgentActivityLabels;
  onUndo: () => void;
  onPermissions: () => void;
  onOpenTask?: () => void;
};

function StepPanel({ item, app, now, labels, onUndo, onPermissions, onOpenTask }: StepPanelProps) {
  const undoable = canUndo(item, now);
  return (
    <div className="ui-aga-panel" aria-label={item.text}>
      <div className="ui-aga-panel__head">
        {app && <AppMark app={app} size={36} />}
        <span className="ui-aga-panel__titles">
          <h2 className="ui-aga-panel__title" dir="auto" data-undone={item.undone || undefined}>
            {item.text}
          </h2>
          <span className="ui-aga-panel__sub" title={[app?.name, app?.account].filter(Boolean).join(" · ")}>
            {app?.name}
            {app?.account ? ` · ${app.account}` : ""}
          </span>
        </span>
      </div>
      <dl className="ui-aga-props">
        <div>
          <dt>{labels.when}</dt>
          <dd>
            {dayName(item.at, now, labels)} {timeFmt.format(item.at)}{" "}
            <span className="ui-aga-faint">· {ago2(item.at, now)}</span>
          </dd>
        </div>
        {item.task && (
          <div>
            <dt>{labels.task}</dt>
            <dd>
              <span dir="auto" title={item.task}>
                {item.task}
              </span>
              {onOpenTask && (
                <button type="button" className="ui-aga-link" onClick={onOpenTask} aria-label={`${labels.openTask}: ${item.task}`}>
                  <Icon icon={ArrowRight01Icon} size={12} />
                </button>
              )}
            </dd>
          </div>
        )}
        {item.cost != null && (
          <div>
            <dt>{labels.cost}</dt>
            <dd className="ui-aga-num">{costFmt.format(item.cost)}</dd>
          </div>
        )}
      </dl>
      {(item.details?.length || item.preview) && (
        <section className="ui-aga-section" aria-label={labels.what}>
          <h3 className="ui-aga-label">{labels.what}</h3>
          <div className="ui-aga-card ui-aga-what">
            {item.details?.length ? (
              <dl className="ui-aga-details">
                {item.details.map((d) => (
                  <div key={d.label}>
                    <dt>{d.label}</dt>
                    <dd dir="auto">{d.value}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
            {item.preview && <Preview text={item.preview} labels={labels} />}
          </div>
        </section>
      )}
      <section className="ui-aga-section" aria-label={labels.why}>
        <h3 className="ui-aga-label">{labels.why}</h3>
        <div className="ui-aga-card ui-aga-why">
          <span className="ui-aga-who" data-by={item.by}>
            <span className="ui-aga-dot" aria-hidden="true" />
            {item.by === "auto" ? labels.auto : labels.approved}
          </span>
          <p className="ui-aga-why__text">
            {item.by === "auto"
              ? labels.onItsOwn
              : item.approvedAt
                ? fill(labels.approvedAt, { when: ago2(item.approvedAt, now) })
                : labels.approvedPlain}
          </p>
          {item.rule && (
            <p className="ui-aga-why__rule">
              <Icon icon={Shield01Icon} size={13} />
              <span dir="auto">{item.rule}</span>
              <button type="button" className="ui-aga-link ui-aga-link--text" onClick={onPermissions}>
                {labels.openPermissions}
                <Icon icon={ArrowRight01Icon} size={12} />
              </button>
            </p>
          )}
        </div>
      </section>
      <section className="ui-aga-section" aria-label={labels.undoTitle}>
        <h3 className="ui-aga-label">{labels.undoTitle}</h3>
        {item.undone ? (
          <p className="ui-aga-note">
            <Icon icon={ArrowTurnBackwardIcon} size={14} />
            <span>{item.final ?? labels.undoneNow}</span>
          </p>
        ) : undoable && item.undo ? (
          <div className="ui-aga-card ui-aga-undo">
            <span className="ui-aga-undo__text">
              <span className="ui-aga-undo__how">{item.undo.how}</span>
              <span className="ui-aga-faint">{fill(labels.undoFor, { left: left(item.undo.until, now) })}</span>
            </span>
            <button type="button" className="ui-aga-btn ui-aga-btn--dark" aria-keyshortcuts="U" onClick={onUndo}>
              <Icon icon={ArrowTurnBackwardIcon} size={14} />
              <span>{labels.undo}</span>
            </button>
          </div>
        ) : (
          <p className="ui-aga-note">
            <Icon icon={LockIcon} size={14} />
            <span>{item.final ?? labels.final}</span>
          </p>
        )}
      </section>
    </div>
  );
}

/** The message it sent, clamped to six lines; Show all appears only when it is clamped */
function Preview({ text, labels }: { text: string; labels: AgentActivityLabels }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLQuoteElement>(null);
  const [clamped, setClamped] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (el) setClamped(el.scrollHeight > el.clientHeight + 1);
  }, [text]);
  return (
    <div className="ui-aga-preview-wrap">
      <blockquote ref={ref} className="ui-aga-preview" data-open={open || undefined} dir="auto">
        {text}
      </blockquote>
      {(clamped || open) && (
        <button
          type="button"
          className="ui-aga-link ui-aga-link--text ui-aga-preview__more"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? labels.less : labels.more}
        </button>
      )}
    </div>
  );
}

function ListSkeleton() {
  return (
    <Loading className="ui-aga-list">
      {SKEL_DAYS.map((count, d) => (
        <div key={d} className="ui-aga-day">
          <div className="ui-aga-dhead" data-skel="">
            <Skeleton width={d ? 64 : 40} height={8} />
          </div>
          <ul className="ui-aga-rows">
            {Array.from({ length: count }, (_, n) => {
              const r = SKEL_DAYS.slice(0, d).reduce((a, b) => a + b, 0) + n;
              return (
                <li key={n} className="ui-aga-row" data-skel="">
                  <span className="ui-aga-row__main">
                    <span className="ui-aga-row__time ui-aga-skel-line">
                      <Skeleton width={30} height={8} />
                    </span>
                    <Skeleton width={26} height={26} radius={7} />
                    <span className="ui-aga-row__text">
                      <span className="ui-aga-skel-line">
                        <Skeleton width={SKEL_TEXT[r % SKEL_TEXT.length]} height={10} />
                      </span>
                      <span className="ui-aga-skel-line" style={{ height: 16 }}>
                        <Skeleton width={SKEL_META[r % SKEL_META.length]} height={8} />
                      </span>
                    </span>
                  </span>
                  <span className="ui-aga-row__end">
                    <Skeleton width={SKEL_END[r % SKEL_END.length]} height={8} />
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </Loading>
  );
}

function PanelSkeleton() {
  return (
    <Loading className="ui-aga-panel">
      <div className="ui-aga-panel__head">
        <Skeleton width={36} height={36} radius={7} />
        <span className="ui-aga-panel__titles ui-aga-skel-titles">
          <span className="ui-aga-skel-line" style={{ height: 22 }}>
            <Skeleton width={220} height={12} />
          </span>
          <span className="ui-aga-skel-line" style={{ height: 16 }}>
            <Skeleton width={132} height={8} />
          </span>
        </span>
      </div>
      <div className="ui-aga-props">
        {[148, 112, 64].map((w, i) => (
          <div key={i}>
            <Skeleton width={36} height={8} />
            <Skeleton width={w} height={10} />
          </div>
        ))}
      </div>
      {[3, 2].map((lines, s) => (
        <div key={s} className="ui-aga-section">
          <span className="ui-aga-skel-line" style={{ height: 16 }}>
            <Skeleton width={s ? 72 : 96} height={8} />
          </span>
          <div className="ui-aga-card ui-aga-what">
            {Array.from({ length: lines }, (_, i) => (
              <span key={i} className="ui-aga-skel-line">
                <Skeleton width={["88%", "72%", "56%"][i]} height={10} />
              </span>
            ))}
          </div>
        </div>
      ))}
    </Loading>
  );
}
