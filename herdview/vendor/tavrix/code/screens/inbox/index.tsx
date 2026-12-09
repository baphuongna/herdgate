/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "./index.css";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type RefObject,
} from "react";
import { Button } from "../../components/button";
import {
  AppShell,
  ArrowLeft01Icon,
  ArtifactChips,
  CheckListIcon,
  EmptyState,
  Icon,
  Loading,
  SettingsIcon,
  Skeleton,
  Wireframe,
  fileGlyph,
  rovingKey,
  useToast,
  useWorkArea,
  type AppShellProps,
  type HugeIcon,
  type ShellArtifact,
  type ShellNavGroup,
  type ShellNavItem,
  type WorkArea,
  type WorkspaceSource,
} from "../app-shell";
import { HelpCircleIcon, SidebarLeftIcon_r as Cancel01Icon, Tick02Icon } from "../app-shell/icons";
import { CheckmarkCircle02Icon } from "../agent-chat/icons";
import { Brain02Icon, InboxIcon, Message01Icon } from "../agent-chat-rail/icons";
import {
  sampleArtifacts,
  sampleItems,
  sampleOpenArtifacts,
  sampleTasks,
  type InboxAnswer,
  type InboxArtifact,
  type InboxItem,
  type InboxOption,
  type InboxTask,
} from "./data";
import { ArrowSplitIcon, ArrowTurnBackwardIcon, GridIcon } from "./icons";

export * from "./data";

/*
 * Agent / Inbox – everything the orchestrator needs from you in one list: decisions (options with pros and cons),
 * picks (thumbnails), approvals (facts to approve or decline) and questions (free text). Pick an item on the left,
 * answer it on the right; the Task tab of the work area shows the task behind it (goal, status, steps, artifacts,
 * what was decided). Sent items fold away and land under Done, where Reopen brings them back.
 * Keys: j / k or ↑ ↓ move, 1–9 pick an option, r or / write, l later, Enter sends, Escape leaves a field.
 * Below 640px the list and the item take turns (Back returns). `loading` shows skeletons, `empty` the empty inbox.
 */

export type InboxLabels = Partial<{
  inbox: string;
  open: string;
  done: string;
  send: string;
  later: string;
  approve: string;
  decline: string;
  reopen: string;
  back: string;
  recommended: string;
  reply: string;
  answer: string;
  sent: string;
  caughtUp: string;
  tasks: string;
  approval: string;
  /** "3 tasks keep running in the background" */
  running: (count: number) => string;
}>;

/** A start option of a New tab in the work area; mark is the file glyph */
export type InboxSource = WorkspaceSource;

export type InboxScreenProps = Omit<AppShellProps, "children"> & {
  workspace?: string;
  items?: InboxItem[];
  /** Tasks still running – the caught-up state names them */
  running?: number;
  defaultTab?: "open" | "done";
  /** The item open at the start (e.g. from ?item=) */
  defaultSelected?: string;
  onDecide?: (id: string, answer: InboxAnswer) => void;
  onLater?: (id: string) => void;
  onReopen?: (id: string) => void;
  onSelect?: (id: string | null) => void;
  /** The task behind each item, by task name */
  tasks?: Record<string, InboxTask>;
  /** Artifact content by file name */
  artifacts?: Record<string, InboxArtifact>;
  /** Artifacts open next to the Task tab at the start */
  defaultOpenArtifacts?: { task: string; name: string }[];
  onOpenArtifact?: (task: string, name: string) => void;
  onArtifactChange?: (name: string, artifact: ShellArtifact) => void;
  /** A New tab's start options */
  suggested?: InboxSource[];
  labels?: InboxLabels;
  loading?: boolean;
  empty?: boolean;
};

const nav = (count: number): ShellNavItem[] => [
  { label: "Thread", icon: Message01Icon },
  { label: "Inbox", icon: InboxIcon, count: count || undefined },
  { label: "Tasks", icon: CheckListIcon },
  { label: "Memory", icon: Brain02Icon },
];
const groups: ShellNavGroup[] = [{ label: "Workspace", items: [{ label: "Settings", icon: SettingsIcon }] }];

const source = (name: string, from: string): InboxSource => ({
  id: name,
  title: name,
  source: from,
  mark: fileGlyph(name),
  artifact: name,
});
const sampleSuggested = [
  source("staging", "Ingest pipeline"),
  source("rollout-plan.md", "Ingest pipeline"),
  source("canary-metrics.csv", "Ingest pipeline"),
];

const kinds: Record<InboxItem["kind"], { label: string; icon: HugeIcon }> = {
  decision: { label: "Decision", icon: ArrowSplitIcon },
  pick: { label: "Pick one", icon: GridIcon },
  approval: { label: "Approval", icon: CheckmarkCircle02Icon },
  question: { label: "Question", icon: HelpCircleIcon },
};

const defaultLabels = {
  inbox: "Inbox",
  open: "Open",
  done: "Done",
  send: "Send",
  later: "Later",
  approve: "Approve",
  decline: "Decline",
  reopen: "Reopen",
  back: "Inbox",
  recommended: "Recommended",
  reply: "Or tell it something else…",
  answer: "Write your answer…",
  sent: "Sent – it'll take it from here",
  caughtUp: "You're all caught up",
  tasks: "View tasks",
  approval: "Approval",
};

const numberFormat = new Intl.NumberFormat("en");
const relativeFormat = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

/** Short age for a row: now · 4m · 3h · Yesterday · 2d */
const shortAge = (at: number, now: number) => {
  const minutes = Math.max(0, Math.round((now - at) / 6e4));
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.round(hours / 24);
  return days === 1 ? "Yesterday" : `${days}d`;
};

/** Spoken age: just now · 4 minutes ago · 3 hours ago · yesterday */
const longAge = (at: number, now: number) => {
  const minutes = Math.max(0, Math.round((now - at) / 6e4));
  if (minutes < 1) return "just now";
  if (minutes < 60) return relativeFormat.format(-minutes, "minute");
  const hours = Math.round(minutes / 60);
  return hours < 24 ? relativeFormat.format(-hours, "hour") : relativeFormat.format(-Math.round(hours / 24), "day");
};

/** What an answer reads like: Approved · Declined · Kafka – “words” */
const answerLabel = (item: InboxItem, answer: InboxAnswer) =>
  answer === "approve"
    ? "Approved"
    : answer === "decline"
      ? "Declined"
      : [item.options?.find((o) => o.id === answer.option)?.title, answer.text ? `“${answer.text}”` : ""]
          .filter(Boolean)
          .join(" – ") || "Answered";

type Draft = { option?: string; text: string };
/** A fresh draft picks the recommended option */
const freshDraft = (item: InboxItem): Draft => ({ option: item.options?.find((o) => o.recommended)?.id, text: "" });

const isTyping = (el: Element | null): el is HTMLElement =>
  !!el && (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || (el as HTMLElement).isContentEditable);

const clock = () => Date.now();

const NO_ITEMS: InboxItem[] = [];
const NO_OPEN: { task: string; name: string }[] = [];
/** How long the Sent confirmation shows before the row folds away (ms) */
const SENT_MS = 1100;

type Tab = "open" | "done";
type FocusTarget = "head" | "empty" | "row";

export function InboxScreen({
  workspace = "Fieldwork",
  items: itemsProp = sampleItems,
  running = 3,
  defaultTab = "open",
  defaultSelected,
  onDecide,
  onLater,
  onReopen,
  onSelect,
  tasks = sampleTasks,
  artifacts = sampleArtifacts,
  defaultOpenArtifacts = sampleOpenArtifacts,
  onOpenArtifact,
  onArtifactChange,
  suggested,
  labels = {},
  loading,
  empty,
  ...shellProps
}: InboxScreenProps) {
  const itemSource = empty ? NO_ITEMS : itemsProp;
  const openArtifacts = empty ? NO_OPEN : defaultOpenArtifacts;
  const L = { ...defaultLabels, ...labels };
  const runningText =
    labels.running ?? ((n: number) => (n === 1 ? "1 task keeps running in the background" : `${numberFormat.format(n)} tasks keep running in the background`));

  const [items, setItems] = useState(itemSource);
  // A new items prop replaces the list (upstream syncs it in an effect)
  const [syncedSource, setSyncedSource] = useState(itemSource);
  if (syncedSource !== itemSource) {
    setSyncedSource(itemSource);
    setItems(itemSource);
  }
  const initial = defaultSelected ? itemSource.find((i) => i.id === defaultSelected) : undefined;
  const [tab, setTab] = useState<Tab>(initial ? (initial.done ? "done" : "open") : defaultTab);
  const [picked, setPicked] = useState<Record<Tab, string | null>>({
    open: initial && !initial.done ? initial.id : null,
    done: initial?.done ? initial.id : null,
  });
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [sending, setSending] = useState<{ id: string; label: string } | null>(null);
  const [gone, setGone] = useState<string[]>([]);
  const [narrow, setNarrow] = useState(false);
  const [view, setView] = useState<"list" | "detail">(initial ? "detail" : "list");
  const [now, setNow] = useState(clock);
  const [announce, setAnnounce] = useState("");
  const [toast, showToast] = useToast();

  const rootRef = useRef<HTMLDivElement>(null);
  const rowsRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLHeadingElement>(null);
  const replyRef = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  const caughtRef = useRef<HTMLHeadingElement>(null);
  const timers = useRef<number[]>([]);
  const focusNext = useRef<FocusTarget | null>(null);
  const narrowRef = useRef(false);

  useEffect(() => {
    const id = window.setInterval(() => setNow(clock()), 3e4);
    return () => window.clearInterval(id);
  }, []);
  useEffect(() => {
    const list = timers.current;
    return () => list.forEach((t) => window.clearTimeout(t));
  }, []);
  // Below 640px the list and the item take turns
  useLayoutEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const check = () => {
      const next = el.offsetWidth < 640;
      if (next === narrowRef.current) return;
      narrowRef.current = next;
      setNarrow(next);
      setView("list");
    };
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const waiting = useMemo(() => items.filter((i) => !i.done && !gone.includes(i.id)), [items, gone]);
  const openItems = useMemo(() => items.filter((i) => !i.done), [items]);
  const doneItems = useMemo(() => items.filter((i) => i.done).sort((a, b) => b.done!.at - a.done!.at), [items]);
  const visible = tab === "open" ? waiting : doneItems;
  const rows = tab === "open" ? openItems : doneItems;
  const currentId =
    sending?.id ?? (visible.some((i) => i.id === picked[tab]) ? picked[tab] : (visible[0]?.id ?? null));
  const current = items.find((i) => i.id === currentId) ?? null;
  const draft: Draft = current ? (drafts[current.id] ?? freshDraft(current)) : { text: "" };
  const taskName = current?.task ?? "Task";

  // The Task tab's chips open artifacts through the work area it lives in
  const workAreaRef = useRef<WorkArea | null>(null);
  const workArea = useWorkArea({
    tabs: [
      {
        id: "task",
        title: (!loading && current?.task) || "Task",
        icon: CheckListIcon,
        content: loading ? (
          <TaskSkeleton />
        ) : current ? (
          <TaskPanel
            name={current.task}
            info={tasks[current.task]}
            waiting={waiting.filter((i) => i.task === current.task).length}
            decided={items
              .filter((i) => i.task === current.task && i.done && i.id !== current.id)
              .sort((a, b) => b.done!.at - a.done!.at)}
            now={now}
            onOpenDone={(id) => {
              setTab("done");
              setPicked((p) => ({ ...p, done: id }));
            }}
            onOpenArtifact={(name) => workAreaRef.current?.open(name, current.task)}
          />
        ) : (
          <div className="ui-ib-center">
            <EmptyState bare icon={CheckListIcon} title="No task open" text="The task behind the item you pick shows up here." />
          </div>
        ),
      },
      ...openArtifacts.map((a) => ({ artifact: a.name, from: a.task })),
    ],
    defaultTabs: ["task"],
    initialTabs: ["task", ...openArtifacts.map((a) => a.name)],
    artifacts,
    onOpenArtifact: (name, from) => onOpenArtifact?.(from ?? taskName, name),
    onArtifactChange,
    newTab: {
      sources: (suggested ??
        (artifacts === sampleArtifacts
          ? sampleSuggested
          : Object.keys(artifacts)
              .slice(0, 3)
              .map((name) => source(name, "Artifact")))),
    },
  });

  useLayoutEffect(() => {
    workAreaRef.current = workArea;
  });

  // An unread item turns read 600ms after it opens
  useEffect(() => {
    if (loading || !current?.unread) return;
    const id = current.id;
    const t = window.setTimeout(() => setItems((list) => list.map((i) => (i.id === id ? { ...i, unread: false } : i))), 600);
    return () => window.clearTimeout(t);
  }, [current?.id, current?.unread, loading]);

  const lastSelected = useRef<string | null>(null);
  useEffect(() => {
    if (loading || lastSelected.current === currentId) return;
    lastSelected.current = currentId;
    onSelect?.(currentId);
  }, [currentId, onSelect, loading]);

  // Focus moves after the render that shows its target
  useEffect(() => {
    const target = focusNext.current;
    if (!target) return;
    focusNext.current = null;
    if (target === "head") headRef.current?.focus({ preventScroll: true });
    else if (target === "empty") caughtRef.current?.focus({ preventScroll: true });
    else rowsRef.current?.querySelector<HTMLElement>('[role="option"][tabindex="0"]')?.focus({ preventScroll: true });
  });

  /** Re-announced even when the text repeats */
  const say = (text: string) => {
    setAnnounce("");
    window.setTimeout(() => setAnnounce(text), 30);
  };
  const focusInside = () => {
    const el = document.activeElement;
    return !el || el === document.body || !!rootRef.current?.contains(el);
  };
  const updateDraft = (id: string, patch: Partial<Draft>) =>
    setDrafts((all) => {
      const item = items.find((i) => i.id === id);
      const base = all[id] ?? (item ? freshDraft(item) : { text: "" });
      return { ...all, [id]: { ...base, ...patch } };
    });
  const pick = (id: string, focus?: FocusTarget) => {
    setPicked((p) => ({ ...p, [tab]: id }));
    if (focus) focusNext.current = focus;
  };
  const step = (delta: number) => {
    if (!visible.length || sending) return;
    const index = visible.findIndex((i) => i.id === currentId);
    const next = visible[Math.min(visible.length - 1, Math.max(0, index + delta))];
    if (!next || next.id === currentId) return;
    const inRows = !!rowsRef.current?.contains(document.activeElement);
    const inDetail = !inRows && !!rootRef.current?.querySelector(".ui-ib-detail")?.contains(document.activeElement);
    pick(next.id, inRows ? "row" : inDetail ? "head" : undefined);
  };
  const showDetail = (focus = true) => {
    if (!narrow) return;
    setView("detail");
    if (focus) focusNext.current = "head";
  };
  const showList = () => {
    setView("list");
    focusNext.current = "row";
  };
  const switchTab = (next: Tab) => {
    if (!sending) setTab(next);
  };

  const send = (item: InboxItem, answer: InboxAnswer) => {
    const label = answerLabel(item, answer);
    const hadFocus = focusInside();
    setSending({ id: item.id, label });
    onDecide?.(item.id, answer);
    const left = waiting.length - 1;
    say(`Sent. ${left > 0 ? `${numberFormat.format(left)} left.` : "You're all caught up."}`);
    if (hadFocus) focusNext.current = "head";
    const index = waiting.findIndex((i) => i.id === item.id);
    const next = waiting[index + 1] ?? waiting[index - 1];
    timers.current.push(
      window.setTimeout(() => {
        setGone((g) => [...g, item.id]);
        setPicked((p) => ({ ...p, open: next?.id ?? null }));
        setSending(null);
        if (hadFocus) focusNext.current = next ? "head" : "empty";
      }, SENT_MS),
      window.setTimeout(() => {
        setItems((list) =>
          list.map((i) => (i.id === item.id ? { ...i, unread: false, done: { answer, at: Date.now(), label } } : i)),
        );
        setGone((g) => g.filter((id) => id !== item.id));
      }, SENT_MS + 280),
    );
  };
  const nudge = (text: string) => {
    showToast(text);
    say(text);
  };
  const submit = (option?: string) => {
    if (!current || current.done || sending) return;
    const choice = option ?? draft.option;
    const text = draft.text.trim();
    if (current.kind === "approval") return send(current, text ? { text } : "approve");
    if (current.kind === "question") return text ? send(current, { text }) : nudge("Write an answer first");
    if (!choice && !text) return nudge("Pick an option first");
    send(current, { ...(choice ? { option: choice } : {}), ...(text ? { text } : {}) });
  };
  const decline = () => {
    if (current && !current.done && !sending) send(current, "decline");
  };
  const later = () => {
    if (!current || current.done || sending) return;
    if (waiting.length < 2) return nudge("It's the only one left");
    const index = waiting.findIndex((i) => i.id === current.id);
    const next = waiting[index + 1] ?? waiting[0];
    const hadFocus = focusInside();
    setItems((list) => [...list.filter((i) => i.id !== current.id), { ...current, unread: false }]);
    setPicked((p) => ({ ...p, open: next.id }));
    onLater?.(current.id);
    if (hadFocus) focusNext.current = "head";
    showToast("Moved to the end of the list");
    say(`Later. Next: ${next.question}`);
  };
  const reopen = () => {
    if (!current?.done) return;
    const item = { ...current, done: undefined };
    setItems((list) => [item, ...list.filter((i) => i.id !== item.id)]);
    setDrafts((all) => ({ ...all, [item.id]: freshDraft(item) }));
    setTab("open");
    setPicked((p) => ({ ...p, open: item.id }));
    onReopen?.(item.id);
    focusNext.current = "head";
    say(`Reopened. ${numberFormat.format(waiting.length + 1)} open.`);
  };
  const pickOption = (index: number) => {
    const option = current?.options?.[index];
    if (option && current && !current.done && !sending) updateDraft(current.id, { option: option.id });
  };
  const focusReply = () => {
    if (!current || current.done || sending) return;
    if (narrow && view === "list") setView("detail");
    window.requestAnimationFrame(() => replyRef.current?.focus());
  };

  const onWindowKey = (e: KeyboardEvent) => {
    if (loading || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
    const active = document.activeElement;
    if (active && active !== document.body && !rootRef.current?.contains(active)) return;
    if (isTyping(active)) {
      if (e.key === "Escape") {
        e.preventDefault();
        headRef.current?.focus({ preventScroll: true });
      } else if (e.key === "Enter" && !e.shiftKey && active.closest(".ui-ib-detail")) {
        e.preventDefault();
        submit();
      }
      return;
    }
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const onRow = !!active?.closest('[role="option"]');
    if (key === "Escape") {
      if (narrow && view === "detail") {
        e.preventDefault();
        showList();
      }
      return;
    }
    if (key === "j" || key === "k" || ((key === "ArrowDown" || key === "ArrowUp") && (!active || active === document.body))) {
      e.preventDefault();
      if (narrow && view === "detail" && (key === "ArrowDown" || key === "ArrowUp")) return;
      return step(key === "j" || key === "ArrowDown" ? 1 : -1);
    }
    if (tab === "open" && current) {
      if (/^[1-9]$/.test(key) && current.options?.length && (!narrow || view === "detail")) {
        e.preventDefault();
        return pickOption(Number(key) - 1);
      }
      if (key === "l") {
        e.preventDefault();
        return later();
      }
      if (key === "r" || key === "/") {
        e.preventDefault();
        return focusReply();
      }
      if (key === "Enter") {
        const radio = active?.closest<HTMLElement>('[role="radio"]');
        if (radio) {
          e.preventDefault();
          return submit(radio.dataset.option);
        }
        if (active && active !== document.body && active.closest("button, a, [role='tab']")) return;
        if (narrow && view === "list") {
          if (onRow) {
            e.preventDefault();
            showDetail();
          }
          return;
        }
        e.preventDefault();
        submit();
      }
    }
  };
  // One window listener that always runs the latest handler
  const keyHandler = useRef(onWindowKey);
  useLayoutEffect(() => {
    keyHandler.current = onWindowKey;
  });
  useEffect(() => {
    const listener = (e: KeyboardEvent) => keyHandler.current(e);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  const onRowsKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const delta = ({ ArrowDown: 1, ArrowUp: -1 } as Record<string, number>)[e.key];
    if (delta) {
      e.preventDefault();
      return step(delta);
    }
    if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      const target = e.key === "Home" ? visible[0] : visible[visible.length - 1];
      if (target && !sending) pick(target.id, "row");
      return;
    }
    if (e.key === " " && narrow) {
      e.preventDefault();
      showDetail();
    }
  };

  const showsList = !narrow || view === "list";
  const showsDetail = !narrow || view === "detail";
  const emptyInbox = (
    <div className="ui-ib-center">
      <EmptyState
        bare
        icon={InboxIcon}
        title="Nothing in your inbox yet"
        text="When the orchestrator needs a decision, an approval or an answer from you, it lands here."
        action={
          <Button variant="secondary" size="sm" icon={<Icon icon={Message01Icon} size={15} />} onClick={() => shellProps.onNavigate?.("Thread")}>
            Go to Thread
          </Button>
        }
      />
    </div>
  );
  const questionId = useId();
  const openCount = waiting.length;

  return (
    <AppShell
      active="Inbox"
      nav={nav(loading ? 0 : openCount)}
      groups={groups}
      workspace={workspace}
      workspaceMeta="Pro · Personal"
      sideCards={false}
      workArea={workArea}
      panelTitle="Task"
      panelWidth={{ default: 380, min: 300, max: 520 }}
      {...shellProps}
    >
      <div ref={rootRef} className="ui-ib" data-narrow={narrow || undefined} data-view={narrow ? view : undefined}>
        {showsList && (
          <aside className="ui-ib-list" aria-label={L.inbox}>
            <header className="ui-ib-list__head">
              <h1 className="ui-ib-list__title">
                {L.inbox}
                {!loading && (
                  <span className="ui-ib-num ui-ib-list__count" aria-label={`${numberFormat.format(openCount)} open`}>
                    {openCount > 0 ? numberFormat.format(openCount) : ""}
                  </span>
                )}
              </h1>
              <div className="ui-ib-seg" role="tablist" aria-label="Show" onKeyDown={(e) => rovingKey(e, ["open", "done"] as Tab[], tab, switchTab)}>
                {(["open", "done"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    role="tab"
                    id={`ui-ib-tab-${t}`}
                    aria-selected={tab === t}
                    aria-controls="ui-ib-rows"
                    tabIndex={tab === t ? 0 : -1}
                    onClick={() => switchTab(t)}
                  >
                    {t === "open" ? L.open : L.done}
                  </button>
                ))}
              </div>
            </header>
            {loading ? (
              <Loading label={L.inbox} className="ui-ib-rows">
                {ROW_SKELETON_Q.map((w, i) => (
                  <div key={i} className="ui-ib-row" data-skel="">
                    <span className="ui-ib-skel-line" style={{ height: 20 }}>
                      <Skeleton width={16} height={16} radius={4} />
                    </span>
                    <span className="ui-ib-row__text">
                      <SkeletonLine h={20} w={w} />
                      <SkeletonLine h={16} w={ROW_SKELETON_META[i]} small />
                    </span>
                  </div>
                ))}
              </Loading>
            ) : narrow && items.length === 0 ? (
              emptyInbox
            ) : (
              <div
                ref={rowsRef}
                id="ui-ib-rows"
                className="ui-ib-rows"
                role="listbox"
                aria-labelledby={`ui-ib-tab-${tab}`}
                onKeyDown={onRowsKey}
              >
                {rows.map((item) => (
                  <Row
                    key={item.id}
                    item={item}
                    now={now}
                    selected={item.id === currentId}
                    tabStop={item.id === currentId || (!currentId && item === rows[0])}
                    sending={sending?.id === item.id}
                    gone={gone.includes(item.id)}
                    onPick={() => {
                      if (sending) return;
                      pick(item.id);
                      showDetail(false);
                    }}
                  />
                ))}
                {rows.length === 0 && <p className="ui-ib-rows__empty">{tab === "open" ? "Nothing waiting on you" : "Nothing done yet"}</p>}
              </div>
            )}
          </aside>
        )}
        {showsDetail && (
          <section
            className="ui-ib-detail"
            aria-labelledby={!loading && current ? questionId : undefined}
            aria-label={!loading && current ? undefined : L.inbox}
          >
            {narrow && (
              <div className="ui-ib-back">
                <button type="button" className="ui-ib-btn ui-ib-btn--quiet" onClick={showList}>
                  <Icon icon={ArrowLeft01Icon} size={16} />
                  <span>{L.back}</span>
                </button>
              </div>
            )}
            {loading ? (
              <ItemSkeleton />
            ) : current ? (
              <article key={current.id} className="ui-ib-col" data-sent={sending?.id === current.id || undefined}>
                <p className="ui-ib-meta">
                  <span className="ui-ib-meta__glyph" data-kind={current.done ? "done" : current.kind} aria-hidden="true">
                    <Icon icon={current.done ? Tick02Icon : kinds[current.kind].icon} size={14} />
                  </span>
                  {current.kind === "approval" && !current.done && (
                    <span className="ui-ib-badge" data-tone="approval">
                      {L.approval}
                    </span>
                  )}
                  <span className="ui-ib-meta__text">
                    {current.task}
                    <i aria-hidden="true">·</i>
                    {current.done ? L.done : longAge(current.at, now)}
                  </span>
                </p>
                <h2 ref={headRef} id={questionId} className="ui-ib-q" tabIndex={-1} dir="auto">
                  {current.question}
                </h2>
                {current.done ? (
                  <DoneView
                    item={current}
                    now={now}
                    reopenLabel={L.reopen}
                    onReopen={reopen}
                    onOpenArtifact={(name) => workArea.open(name, current.task)}
                  />
                ) : sending?.id === current.id ? (
                  <Sent title={L.sent} detail={sending.label} />
                ) : (
                  <>
                    {current.context && (
                      <p className="ui-ib-context" dir="auto">
                        {current.context}
                      </p>
                    )}
                    <div className="ui-ib-answer">
                      {current.kind === "decision" && current.options && (
                        <Options
                          options={current.options}
                          value={draft.option}
                          recommended={L.recommended}
                          onPick={(option) => updateDraft(current.id, { option })}
                        />
                      )}
                      {current.kind === "pick" && current.options && (
                        <Variants options={current.options} value={draft.option} onPick={(option) => updateDraft(current.id, { option })} />
                      )}
                      {current.kind === "approval" && current.facts && <Facts facts={current.facts} />}
                      {current.kind === "question" && (
                        <FreeAnswer
                          inputRef={replyRef}
                          value={draft.text}
                          placeholder={L.answer}
                          suggestions={current.suggestions ?? []}
                          onChange={(text) => updateDraft(current.id, { text })}
                        />
                      )}
                    </div>
                    <div className="ui-ib-foot">
                      {current.kind !== "question" && (
                        <input
                          ref={replyRef}
                          className="ui-ib-reply"
                          type="text"
                          value={draft.text}
                          placeholder={L.reply}
                          aria-label="Tell it something else"
                          aria-keyshortcuts="R"
                          dir="auto"
                          onChange={(e) => updateDraft(current.id, { text: e.target.value })}
                        />
                      )}
                      <div className="ui-ib-actions">
                        <button type="button" className="ui-ib-btn ui-ib-btn--quiet" aria-keyshortcuts="L" onClick={later}>
                          <span>{L.later}</span>
                        </button>
                        {current.kind === "approval" && (
                          <button type="button" className="ui-ib-btn" onClick={decline}>
                            <span>{L.decline}</span>
                          </button>
                        )}
                        <SendButton
                          label={current.kind === "approval" && !draft.text.trim() ? L.approve : L.send}
                          ready={
                            current.kind === "approval" ||
                            (current.kind === "question" ? !!draft.text.trim() : !!draft.option || !!draft.text.trim())
                          }
                          onSend={() => submit()}
                        />
                      </div>
                    </div>
                  </>
                )}
              </article>
            ) : items.length === 0 ? (
              emptyInbox
            ) : tab === "open" ? (
              <CaughtUp
                headRef={caughtRef}
                title={L.caughtUp}
                text={runningText(running)}
                action={L.tasks}
                onAction={() => shellProps.onNavigate?.("Tasks")}
              />
            ) : (
              <div className="ui-ib-center">
                <EmptyState bare icon={Tick02Icon} title="Nothing done yet" text="What you answer shows up here, with what you chose." />
              </div>
            )}
          </section>
        )}
        <p className="ui-ib-sr" role="status" aria-live="polite">
          {announce}
        </p>
        {toast}
      </div>
    </AppShell>
  );
}

/* ---------- skeletons ---------- */

const ROW_SKELETON_Q = [212, 176, 236, 160, 196];
const ROW_SKELETON_META = [96, 120, 84, 108, 92];

/** A skeleton bar centred in a line box of height h */
function SkeletonLine({ h, w, small }: { h: number; w: number | string; small?: boolean }) {
  return (
    <span className="ui-ib-skel-line" style={{ height: h }}>
      <Skeleton width={w} height={small ? 8 : 10} />
    </span>
  );
}

function ItemSkeleton() {
  return (
    <Loading label="Loading the item" className="ui-ib-col">
      <div className="ui-ib-meta" data-skel="">
        <Skeleton width={14} height={14} radius={4} />
        <Skeleton width={136} height={8} />
      </div>
      <div className="ui-ib-q ui-ib-skel-q" data-skel="">
        <Skeleton width="72%" height={16} />
      </div>
      <div className="ui-ib-context ui-ib-skel-context" data-skel="">
        <SkeletonLine h={22} w="94%" />
        <SkeletonLine h={22} w="58%" />
      </div>
      <div className="ui-ib-answer">
        <div className="ui-ib-options" data-skel="">
          {[
            [120, 236],
            [96, 200],
            [148, 252],
          ].map(([title, summary], i) => (
            <div key={i} className="ui-ib-opt">
              <Skeleton width={20} height={20} radius={5} />
              <span className="ui-ib-opt__body">
                <SkeletonLine h={20} w={title} />
                <SkeletonLine h={20} w={summary} />
              </span>
            </div>
          ))}
        </div>
      </div>
      <div className="ui-ib-foot" data-skel="">
        <Skeleton className="ui-ib-skel-reply" width="auto" height={32} radius={8} />
        <div className="ui-ib-actions">
          <Skeleton width={68} height={28} radius={6} />
          <Skeleton width={64} height={28} radius={6} />
        </div>
      </div>
    </Loading>
  );
}

function TaskSkeleton() {
  return (
    <Loading label="Loading the task" className="ui-ib-task">
      <div className="ui-ib-skel-goal" data-skel="">
        <SkeletonLine h={20} w="92%" />
        <SkeletonLine h={20} w="56%" />
      </div>
      <dl className="ui-ib-task__props" data-skel="">
        {["Status", "Project", "Started"].map((label, i) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              <Skeleton width={[112, 72, 80][i]} height={10} />
            </dd>
          </div>
        ))}
      </dl>
      <section className="ui-ib-task__section" data-skel="">
        <h3 className="ui-ib-task__label">Steps</h3>
        <div className="ui-ib-steps">
          {[148, 168, 88, 120].map((w, i) => (
            <div key={i} className="ui-ib-step">
              <Skeleton width={15} height={15} radius="50%" />
              <Skeleton width={w} height={10} />
            </div>
          ))}
        </div>
      </section>
    </Loading>
  );
}

/* ---------- list ---------- */

function Row({
  item,
  now,
  selected,
  tabStop,
  sending,
  gone,
  onPick,
}: {
  item: InboxItem;
  now: number;
  selected: boolean;
  tabStop: boolean;
  sending: boolean;
  gone: boolean;
  onPick: () => void;
}) {
  const kind = kinds[item.kind];
  const age = item.done ? shortAge(item.done.at, now) : shortAge(item.at, now);
  return (
    <div className="ui-ib-row-wrap" data-gone={gone || undefined}>
      <div
        role="option"
        className="ui-ib-row"
        data-id={item.id}
        aria-selected={selected}
        aria-label={`${kind.label}: ${item.question}. ${item.task}, ${item.done ? `answered ${longAge(item.done.at, now)}` : longAge(item.at, now)}${item.unread ? ", unread" : ""}`}
        tabIndex={tabStop && !gone ? 0 : -1}
        title={item.question}
        data-sending={sending || undefined}
        onClick={onPick}
      >
        <span className="ui-ib-row__glyph" data-kind={sending || item.done ? "done" : item.kind} aria-hidden="true">
          <Icon icon={sending || item.done ? Tick02Icon : kind.icon} size={16} />
        </span>
        <span className="ui-ib-row__text">
          <span className="ui-ib-row__q" dir="auto">
            {item.question}
          </span>
          <span className="ui-ib-row__meta">
            <span className="ui-ib-row__task" dir="auto">
              {item.task}
            </span>
            <i aria-hidden="true">·</i>
            <span className="ui-ib-num">{age}</span>
          </span>
        </span>
        <span className="ui-ib-dot" data-on={item.unread || undefined} aria-hidden="true" />
      </div>
    </div>
  );
}

/* ---------- answers ---------- */

function Options({
  options,
  value,
  recommended,
  onPick,
}: {
  options: InboxOption[];
  value?: string;
  recommended: string;
  onPick: (id: string) => void;
}) {
  const ids = options.map((o) => o.id);
  return (
    <div className="ui-ib-options" role="radiogroup" aria-label="Options" onKeyDown={(e) => rovingKey(e, ids, value ?? "", onPick)}>
      {options.map((option, i) => {
        const checked = value === option.id;
        const lines = [
          ...(option.pros ?? []).slice(0, 2).map((text) => ["+", text] as const),
          ...(option.cons ?? []).slice(0, 2).map((text) => ["–", text] as const),
        ];
        return (
          <button
            key={option.id}
            type="button"
            role="radio"
            className="ui-ib-opt"
            data-option={option.id}
            aria-checked={checked}
            aria-keyshortcuts={i < 9 ? String(i + 1) : undefined}
            tabIndex={checked || (!value && i === 0) ? 0 : -1}
            onClick={() => onPick(option.id)}
          >
            <span className="ui-ib-opt__num ui-ib-num" aria-hidden="true">
              {i + 1}
            </span>
            <span className="ui-ib-opt__body">
              <span className="ui-ib-opt__head">
                <span className="ui-ib-opt__title" dir="auto">
                  {option.title}
                </span>
                {option.recommended && (
                  <span className="ui-ib-badge" data-tone="rec">
                    {recommended}
                  </span>
                )}
              </span>
              {option.summary && (
                <span className="ui-ib-opt__sum" dir="auto">
                  {option.summary}
                </span>
              )}
              {lines.length > 0 && (
                <span className="ui-ib-opt__more" data-open={checked || undefined} aria-hidden={!checked}>
                  <span className="ui-ib-opt__more-in">
                    {lines.map(([sign, text]) => (
                      <span key={sign + text} className="ui-ib-opt__line" data-sign={sign === "+" ? "pro" : "con"}>
                        <b aria-hidden="true">{sign}</b>
                        <span className="ui-ib-sr">{sign === "+" ? "Pro: " : "Con: "}</span>
                        <span dir="auto">{text}</span>
                      </span>
                    ))}
                  </span>
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function Variants({ options, value, onPick }: { options: InboxOption[]; value?: string; onPick: (id: string) => void }) {
  const ids = options.map((o) => o.id);
  return (
    <div
      className="ui-ib-variants"
      role="radiogroup"
      aria-label="Variants"
      style={{ "--n": options.length } as CSSProperties}
      onKeyDown={(e) => rovingKey(e, ids, value ?? "", onPick)}
    >
      {options.map((option, i) => (
        <button
          key={option.id}
          type="button"
          role="radio"
          className="ui-ib-variant"
          data-option={option.id}
          aria-checked={value === option.id}
          aria-keyshortcuts={i < 9 ? String(i + 1) : undefined}
          tabIndex={value === option.id || (!value && i === 0) ? 0 : -1}
          onClick={() => onPick(option.id)}
        >
          <span className="ui-ib-variant__thumb">{option.preview ?? <Wireframe blocks={option.wireframe ?? []} />}</span>
          <span className="ui-ib-variant__label">
            <span className="ui-ib-variant__num ui-ib-num" aria-hidden="true">
              {i + 1}
            </span>
            <span className="ui-ib-variant__title" dir="auto">
              {option.title}
            </span>
          </span>
        </button>
      ))}
    </div>
  );
}

function Facts({ facts }: { facts: { label: string; value: string }[] }) {
  return (
    <dl className="ui-ib-facts">
      {facts.map((fact) => (
        <div key={fact.label} className="ui-ib-fact">
          <dt>{fact.label}</dt>
          <dd dir="auto" title={fact.value}>
            {fact.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function FreeAnswer({
  inputRef,
  value,
  placeholder,
  suggestions,
  onChange,
}: {
  inputRef: RefObject<HTMLTextAreaElement | null>;
  value: string;
  placeholder: string;
  suggestions: string[];
  onChange: (text: string) => void;
}) {
  return (
    <div className="ui-ib-free">
      <textarea
        ref={inputRef}
        className="ui-ib-reply ui-ib-reply--area"
        rows={3}
        value={value}
        placeholder={placeholder}
        aria-label="Your answer"
        aria-keyshortcuts="R"
        dir="auto"
        onChange={(e) => onChange(e.target.value)}
      />
      {suggestions.length > 0 && (
        <div className="ui-ib-chips" role="group" aria-label="Suggestions">
          {suggestions.slice(0, 3).map((text) => (
            <button
              key={text}
              type="button"
              className="ui-ib-chip"
              aria-pressed={value === text}
              onClick={() => {
                onChange(text);
                inputRef.current?.focus();
              }}
            >
              {text}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function SendButton({ label, ready, onSend }: { label: string; ready: boolean; onSend: () => void }) {
  return (
    <button type="button" className="ui-ib-btn ui-ib-btn--send" aria-disabled={!ready || undefined} aria-keyshortcuts="Enter" onClick={onSend}>
      <span>{label}</span>
    </button>
  );
}

/** The ring and tick that draw themselves */
function TickMark({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
      <circle className="ui-ib-sent__ring" cx="12" cy="12" r="10.25" />
      <path className="ui-ib-sent__tick" d="m7.6 12.3 3 3 5.8-6.2" pathLength={1} />
    </svg>
  );
}

function Sent({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="ui-ib-sent">
      <TickMark className="ui-ib-sent__mark" />
      <div className="ui-ib-sent__text">
        <b>{title}</b>
        <span dir="auto">{detail}</span>
      </div>
    </div>
  );
}

/* ---------- done ---------- */

function DoneView({
  item,
  now,
  reopenLabel,
  onReopen,
  onOpenArtifact,
}: {
  item: InboxItem;
  now: number;
  reopenLabel: string;
  onReopen: () => void;
  onOpenArtifact: (name: string) => void;
}) {
  const done = item.done!;
  const answer = done.answer;
  const option = typeof answer === "object" && answer.option ? item.options?.find((o) => o.id === answer.option) : undefined;
  const words = typeof answer === "object" ? answer.text : undefined;
  const label = done.label ?? answerLabel(item, answer);
  const outcome = (done.outcome ?? []).slice(0, 3);
  const files = done.artifacts ?? [];
  const hasBody =
    option?.summary ||
    (option?.pros?.length ?? 0) > 0 ||
    (item.kind === "pick" && option?.wireframe) ||
    (item.kind === "approval" && item.facts?.length) ||
    words;
  return (
    <div className="ui-ib-done">
      {item.context && (
        <p className="ui-ib-context ui-ib-context--done" dir="auto">
          {item.context}
        </p>
      )}
      <div className="ui-ib-chosen">
        <div className="ui-ib-chosen__row" data-declined={answer === "decline" || undefined}>
          <Icon icon={answer === "decline" ? Cancel01Icon : Tick02Icon} size={16} />
          <span className="ui-ib-chosen__label" dir="auto" title={label}>
            {label}
          </span>
          <span className="ui-ib-chosen__when">{longAge(done.at, now)}</span>
        </div>
        {hasBody && (
          <div className="ui-ib-chosen__body">
            {item.kind === "pick" && option?.wireframe && (
              <span className="ui-ib-chosen__thumb">
                <Wireframe blocks={option.wireframe} />
              </span>
            )}
            <div className="ui-ib-chosen__lines">
              {option?.summary && (
                <span className="ui-ib-chosen__sum" dir="auto">
                  {option.summary}
                </span>
              )}
              {option?.pros?.slice(0, 2).map((text) => (
                <span key={text} className="ui-ib-opt__line" data-sign="pro">
                  <b aria-hidden="true">+</b>
                  <span dir="auto">{text}</span>
                </span>
              ))}
              {item.kind === "approval" &&
                item.facts?.map((fact) => (
                  <span key={fact.label} className="ui-ib-chosen__fact">
                    <span>{fact.label}</span>
                    <span dir="auto" title={fact.value}>
                      {fact.value}
                    </span>
                  </span>
                ))}
              {words && (
                <span className="ui-ib-chosen__words" dir="auto">
                  “{words}”
                </span>
              )}
            </div>
          </div>
        )}
      </div>
      {(outcome.length > 0 || files.length > 0) && (
        <section className="ui-ib-since" aria-label="Since then">
          <h3 className="ui-ib-task__label">Since then</h3>
          {outcome.length > 0 && (
            <ul className="ui-ib-since__list">
              {outcome.map((line) => (
                <li key={line} dir="auto">
                  {line}
                </li>
              ))}
            </ul>
          )}
          {files.length > 0 && <ArtifactChips names={files} onOpen={onOpenArtifact} />}
        </section>
      )}
      <div className="ui-ib-actions ui-ib-actions--start">
        <button type="button" className="ui-ib-btn" onClick={onReopen}>
          <Icon icon={ArrowTurnBackwardIcon} size={16} />
          <span>{reopenLabel}</span>
        </button>
      </div>
    </div>
  );
}

function CaughtUp({
  headRef,
  title,
  text,
  action,
  onAction,
}: {
  headRef: RefObject<HTMLHeadingElement | null>;
  title: string;
  text: string;
  action: string;
  onAction: () => void;
}) {
  return (
    <div className="ui-ib-center">
      <div className="ui-ib-caught">
        <TickMark className="ui-ib-sent__mark ui-ib-caught__mark" />
        <h2 ref={headRef} className="ui-ib-caught__title" tabIndex={-1}>
          {title}
        </h2>
        <p className="ui-ib-caught__text">{text}</p>
        <button type="button" className="ui-ib-btn" onClick={onAction}>
          <Icon icon={CheckListIcon} size={16} />
          <span>{action}</span>
        </button>
      </div>
    </div>
  );
}

/* ---------- task panel (the work area's Task tab) ---------- */

/** A small progress ring */
function Ring({ value }: { value: number }) {
  const length = 2 * Math.PI * 2;
  return (
    <svg className="ui-ib-ring" viewBox="0 0 14 14" width="14" height="14" aria-hidden="true">
      <circle cx="7" cy="7" r="6" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <circle
        cx="7"
        cy="7"
        r={2}
        fill="none"
        stroke="currentColor"
        strokeWidth={4}
        strokeDasharray={`${length * Math.min(1, Math.max(0, value))} ${length}`}
        transform="rotate(-90 7 7)"
      />
    </svg>
  );
}

function TaskPanel({
  name,
  info = {},
  waiting,
  decided,
  now,
  onOpenDone,
  onOpenArtifact,
}: {
  name: string;
  info?: InboxTask;
  waiting: number;
  decided: InboxItem[];
  now: number;
  onOpenDone: (id: string) => void;
  onOpenArtifact: (name: string) => void;
}) {
  const steps = info.steps ?? [];
  const doneCount = steps.filter((s) => s.done).length;
  const nowIndex = steps.findIndex((s) => !s.done);
  const status = info.status === "done" ? "Done" : info.status === "paused" ? "Paused" : waiting > 0 ? "Waiting on you" : "Running";
  return (
    <div className="ui-ib-task" aria-label={`Task: ${name}`}>
      {info.goal && (
        <p className="ui-ib-task__goal" dir="auto">
          {info.goal}
        </p>
      )}
      <dl className="ui-ib-task__props">
        <div>
          <dt>Status</dt>
          <dd>
            {info.status === "done" ? <Icon icon={Tick02Icon} size={14} /> : <Ring value={steps.length ? doneCount / steps.length : 0} />}
            <span>{status}</span>
            {steps.length > 0 && (
              <span className="ui-ib-num ui-ib-task__faint">
                {doneCount}/{steps.length}
              </span>
            )}
          </dd>
        </div>
        {info.project && (
          <div>
            <dt>Project</dt>
            <dd>
              <span dir="auto" title={info.project}>
                {info.project}
              </span>
            </dd>
          </div>
        )}
        {info.started && (
          <div>
            <dt>Started</dt>
            <dd>
              <span>{info.started}</span>
            </dd>
          </div>
        )}
      </dl>
      {steps.length > 0 && (
        <section className="ui-ib-task__section" aria-label="Steps">
          <h3 className="ui-ib-task__label">Steps</h3>
          <ol className="ui-ib-steps">
            {steps.map((s, i) => {
              const state = s.done ? "done" : i === nowIndex ? (waiting > 0 ? "you" : "now") : "later";
              return (
                <li key={s.label} className="ui-ib-step" data-state={state}>
                  <span className="ui-ib-step__mark" aria-hidden="true">
                    {s.done && <Icon icon={Tick02Icon} size={10} stroke={2.6} />}
                  </span>
                  <span className="ui-ib-step__label" dir="auto" title={s.label}>
                    {s.label}
                  </span>
                  {state === "you" && <span className="ui-ib-step__note">Needs you</span>}
                  <span className="ui-ib-sr">
                    {state === "done" ? ", done" : state === "you" ? ", waiting on you" : state === "now" ? ", in progress" : ""}
                  </span>
                </li>
              );
            })}
          </ol>
        </section>
      )}
      {(info.artifacts?.length ?? 0) > 0 && (
        <section className="ui-ib-task__section" aria-label="Artifacts">
          <h3 className="ui-ib-task__label">
            Artifacts <span className="ui-ib-num ui-ib-task__faint">{info.artifacts!.length}</span>
          </h3>
          <ArtifactChips names={info.artifacts!} onOpen={onOpenArtifact} />
        </section>
      )}
      {decided.length > 0 && (
        <section className="ui-ib-task__section" aria-label="Decided">
          <h3 className="ui-ib-task__label">Decided</h3>
          <ul className="ui-ib-decided">
            {decided.slice(0, 3).map((item) => (
              <li key={item.id}>
                <button type="button" className="ui-ib-decided__row" onClick={() => onOpenDone(item.id)}>
                  <Icon icon={Tick02Icon} size={14} />
                  <span className="ui-ib-decided__text">
                    <span className="ui-ib-decided__q" dir="auto" title={item.question}>
                      {item.question}
                    </span>
                    <span className="ui-ib-decided__a" dir="auto">
                      {item.done!.label ?? answerLabel(item, item.done!.answer)} · {longAge(item.done!.at, now)}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
