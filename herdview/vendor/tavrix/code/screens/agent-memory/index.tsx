/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "./index.css";

import {
  memo,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type RefObject,
} from "react";
import {
  CheckListIcon,
  EmptyState,
  Icon,
  Loading,
  ShellMenu,
  Skeleton,
  rovingKey,
  useWorkArea,
  type AppShellProps,
  type HugeIcon,
  type WorkArea,
} from "../app-shell";
import { ArrowDown01Icon, ArrowRight01Icon, Delete02Icon, File02Icon, Folder01Icon, Search01Icon, Tick02Icon } from "../app-shell/icons";
import { AgentShell, agentGroups } from "../agent-activity/agent-layout";
import { Brain02Icon, InboxIcon, Message01Icon } from "../agent-activity/icons";
import { SparklesIcon } from "../agent-chat/icons";
import { Add01Icon } from "../evals/icons";
import { EarthIcon, UserIcon } from "./icons";

/*
 * Agent / Memory – what the agent remembers about you and your projects, grouped "About you" and by project, each
 * row with where it came from, how often it was used and when last. Saved · To review: what it picked up on its own
 * waits for Keep / Don't keep. A row opens the memory in the work area: its text (edit in place), where it applies,
 * where it was learned (the quote, with a link to the Thread or Inbox), where it was used, and Forget. Remember (N)
 * adds a memory; / searches; the tree is a roving-tabindex tree (↑/↓, Home/End, ←/→ fold, J/K, Delete forgets).
 * Forget and Don't keep show an Undo bar for five seconds. A memory whose use count goes up gets a short sheen.
 */

const ChecklistIcon = CheckListIcon;

export type MemorySourceKind = "thread" | "decision" | "told" | "file";
export type MemorySource = {
  kind: MemorySourceKind;
  /** When it was learned (ms) */
  at: number;
  /** What you said, decided or what the file says */
  quote?: string;
  /** The question a decision answered */
  question?: string;
  /** File name for kind "file" */
  file?: string;
};
export type MemoryUse = { task: string; how: string; at: number };

export type AgentMemory = {
  id: string;
  text: string;
  /** Project it applies to – none means everywhere ("About you") */
  project?: string;
  /** Picked up on its own – waits in To review until kept */
  review?: boolean;
  source: MemorySource;
  uses?: number;
  /** Last use (ms) – when it goes up the row lights up */
  usedAt?: number;
  /** Newest first – the panel shows four */
  usedIn?: MemoryUse[];
};

export type AgentMemoryLabels = typeof defaultLabels;
export type MemoryTab = "saved" | "review";

export type AgentMemoryScreenProps = Omit<AppShellProps, "children" | "onNavigate" | "workspace" | "active" | "onChange"> & {
  /** Workspace name (default "Fieldwork") */
  workspace?: string;
  memories?: AgentMemory[];
  /** Projects in this order first; the memories' own projects follow */
  projects?: string[];
  defaultTab?: MemoryTab;
  /** Memory open at the start (default "friday") */
  defaultSelected?: string | null;
  /** Inbox count in the sidebar (default 5) */
  inboxCount?: number;
  onSelect?: (id: string) => void;
  onCreate?: (memory: AgentMemory) => void;
  /** Text or scope edited, or a kept memory sent back to review */
  onChange?: (memory: AgentMemory) => void;
  onForget?: (id: string) => void;
  /** Undo of Forget / Don't keep: the memory and where it was */
  onRestore?: (memory: AgentMemory, index: number) => void;
  onKeep?: (id: string) => void;
  /** Open – without it navigates to "Agent Inbox" (decisions) or "Thread" */
  onOpenSource?: (memory: AgentMemory) => void;
  labels?: Partial<AgentMemoryLabels>;
  /** Skeleton tree and panel */
  loading?: boolean;
  /** No memories yet */
  empty?: boolean;
  /** Called with a sidebar label, "Agent Inbox" or "Thread" */
  onNavigate?: (label: string) => void;
};

const MIN = 6e4;
const DAY = 1440;
const ago = (minutes: number) => Date.now() - minutes * MIN;

/** Upstream's sample: five about you, three per project, two waiting for review */
export const sampleMemories: AgentMemory[] = [
  {
    id: "short",
    text: "Lead with the decision, then the reasons – three lines or fewer",
    source: { kind: "thread", at: ago(9 * DAY), quote: "Just tell me what you'd pick first. I'll ask for the why if I need it." },
    uses: 34,
    usedAt: ago(26),
    usedIn: [
      { task: "API migration", how: "Asked about the v1 end date in two lines", at: ago(26) },
      { task: "Ingest pipeline", how: "Put the recommended queue first", at: ago(180) },
      { task: "Weekly update", how: "Opened the summary with what needs Northwind's answer", at: ago(1480) },
    ],
  },
  {
    id: "vienna",
    text: "Works from Vienna – times in CET, nothing booked before 9:00",
    source: { kind: "told", at: ago(21 * DAY), quote: "Remember that I'm in Vienna, and keep my mornings free until nine." },
    uses: 12,
    usedAt: ago(300),
    usedIn: [
      { task: "Weekly update", how: "Scheduled it for Monday 9:00 CET", at: ago(300) },
      { task: "Onboarding emails", how: "Proposed the review call for 10:30", at: ago(2 * DAY) },
    ],
  },
  {
    id: "friday",
    text: "Nothing goes out to clients on a Friday afternoon",
    source: {
      kind: "decision",
      at: ago(16 * DAY),
      question: "Send the weekly update to Northwind now?",
      quote: "Not on a Friday afternoon – Monday at 9:00.",
    },
    uses: 6,
    usedAt: ago(3060),
    usedIn: [
      { task: "Weekly update", how: "Held it until Monday 9:00", at: ago(3060) },
      { task: "Client dashboard", how: "Moved the launch email to Monday", at: ago(9 * DAY) },
    ],
  },
  {
    id: "euro",
    text: "Prices in euros with the sign after the number: 1 240 €",
    source: {
      kind: "file",
      at: ago(30 * DAY),
      file: "writing-style.md",
      quote: "Amounts: euros, a thin space for thousands, the sign after the number.",
    },
    uses: 9,
    usedAt: ago(1560),
    usedIn: [{ task: "Pricing page", how: "Wrote the three plans as 19 €, 49 € and 1 240 €", at: ago(1560) }],
  },
  {
    id: "british",
    text: "Writes in British English – colour, organise, analyse",
    source: { kind: "told", at: ago(40 * DAY), quote: "British spelling please, everywhere." },
    uses: 21,
    usedAt: ago(70),
    usedIn: [{ task: "Onboarding emails", how: "Spelled it 'personalise' in the second email", at: ago(70) }],
  },
  {
    id: "priya",
    text: "Priya Shah signs off on anything that reaches Northwind's customers",
    project: "Northwind",
    source: { kind: "thread", at: ago(12 * DAY), quote: "Anything their customers will see goes past Priya first." },
    uses: 8,
    usedAt: ago(42),
    usedIn: [
      { task: "Onboarding emails", how: "Added Priya as the reviewer of all three emails", at: ago(42) },
      { task: "Client dashboard", how: "Sent her the empty states before they shipped", at: ago(4 * DAY) },
    ],
  },
  {
    id: "events",
    text: "Order events are JSON with a version field",
    project: "Northwind",
    source: { kind: "decision", at: ago(4200), question: "Which format for the events?", quote: "JSON with a version field." },
    uses: 5,
    usedAt: ago(240),
    usedIn: [{ task: "Ingest pipeline", how: "Wrote the event schema with a version field", at: ago(240) }],
  },
  {
    id: "morning",
    text: "Their team opens the dashboard at 8:30 – the numbers are ready by 8:00",
    project: "Northwind",
    source: { kind: "thread", at: ago(8 * DAY), quote: "They all look at it first thing, around half eight." },
    uses: 3,
    usedAt: ago(3 * DAY),
    usedIn: [{ task: "Client dashboard", how: "Set the nightly refresh to finish at 7:45", at: ago(3 * DAY) }],
  },
  {
    id: "tests",
    text: "Staging gets a deploy only once every test passes – no skipping, not even for a hotfix",
    project: "Platform",
    source: { kind: "told", at: ago(25 * DAY), quote: "Never deploy with a red test. Not even a hotfix." },
    uses: 14,
    usedAt: ago(6),
    usedIn: [
      { task: "Billing webhooks", how: "Waited for all 48 tests before deploying", at: ago(6) },
      { task: "API migration", how: "Fixed a flaky test before shipping v2", at: ago(11 * DAY) },
    ],
  },
  {
    id: "v1",
    text: "Two clients still call API v1 – write to them before anything changes",
    project: "Platform",
    source: { kind: "file", at: ago(6 * DAY), file: "v1-traffic.csv" },
    uses: 2,
    usedAt: ago(190),
    usedIn: [{ task: "API migration", how: "Drafted a note to both before asking about the end date", at: ago(190) }],
  },
  {
    id: "decimal",
    text: "Scores show one decimal – 87.4, never 87.38",
    project: "Evalkit",
    source: { kind: "decision", at: ago(5 * DAY), question: "How many decimals for the scores?", quote: "One. Nobody reads the second." },
    uses: 4,
    usedAt: ago(2 * DAY),
    usedIn: [{ task: "Eval report", how: "Rounded the table to one decimal", at: ago(2 * DAY) }],
  },
  {
    id: "ping",
    text: "Wants a line in the Thread whenever staging is up",
    project: "Platform",
    review: true,
    source: { kind: "thread", at: ago(35), quote: "Can you ping me here when staging is up?" },
  },
  {
    id: "tom",
    text: "Priya is away until Nov 17 – her questions go to Tom Becker meanwhile",
    project: "Northwind",
    review: true,
    source: { kind: "thread", at: ago(180), quote: "Priya's out for two weeks, Tom covers for her." },
  },
];

const defaultLabels = {
  memory: "Memory",
  saved: "Saved",
  review: "To review",
  reviewShort: "Review",
  aboutYou: "About you",
  everywhere: "Everywhere",
  remember: "Remember",
  placeholder: "Tell it something to remember…",
  search: "Search memory",
  keep: "Keep",
  dontKeep: "Don't keep",
  forget: "Forget",
  forgotten: "Forgotten",
  kept: "Kept – it uses this from now on",
  dropped: "Not kept",
  remembered: "Remembered",
  undo: "Undo",
  appliesTo: "Applies to",
  learned: "Learned",
  used: "Used",
  cameFrom: "Where it came from",
  usedIn: "Where it was used",
  notUsed: "Not used yet",
  open: "Open",
  reviewNote: "It picked this up on its own and won't use it until you keep it",
  noMemory: "Nothing open",
  noMemoryText: "Pick a memory on the left to see where it came from and where it was used.",
  emptySaved: "Nothing remembered yet",
  emptySavedText: "What you tell it, decide in the Inbox or say in the Thread shows up here.",
  emptyReview: "Nothing to review",
  emptyReviewText: "What it picks up on its own waits here for your OK before it uses it.",
  noMatch: "No memory matches",
  noMatchText: "Try other words – or clear the search.",
  clear: "Clear search",
  writeFirst: "Write what it should remember first",
  empty: "Nothing here",
};

const num = new Intl.NumberFormat("en");
const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
const monthDay = new Intl.DateTimeFormat("en", { month: "short", day: "numeric" });
const monthDayYear = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" });
const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

/** "now", "4m", "3h", "2d" */
function shortAgo(at: number, now: number) {
  const minutes = Math.max(0, Math.round((now - at) / MIN));
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.round(minutes / 60);
  return hours < 24 ? `${hours}h` : `${Math.round(hours / 24)}d`;
}

/** "just now", "4 minutes ago", "3 hours ago", "9 days ago", then "Oct 12" (or "Oct 12, 2025" in another year) */
function longAgo(at: number, now: number) {
  const minutes = Math.max(0, Math.round((now - at) / MIN));
  if (minutes < 1) return "just now";
  if (minutes < 60) return relative.format(-minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (hours < 24) return relative.format(-hours, "hour");
  const days = Math.round(hours / 24);
  if (days < 28) return relative.format(-days, "day");
  return new Date(at).getFullYear() === new Date(now).getFullYear() ? monthDay.format(at) : monthDayYear.format(at);
}

const sourceIcons: Record<MemorySourceKind, HugeIcon> = { thread: Message01Icon, decision: InboxIcon, told: UserIcon, file: File02Icon };
/** The short source in a row: Thread, Decision, You or the file name */
const sourceShort = (s: MemorySource) =>
  s.kind === "thread" ? "Thread" : s.kind === "decision" ? "Decision" : s.kind === "told" ? "You" : (s.file ?? "File");
/** The source as a sentence: "From the Thread", "You told it", "From writing-style.md" */
const sourceLong = (s: MemorySource) =>
  s.kind === "thread"
    ? "From the Thread"
    : s.kind === "decision"
      ? "From a decision"
      : s.kind === "told"
        ? "You told it"
        : `From ${s.file ?? "a file"}`;
const times = (n: number) => (n === 1 ? "once" : n === 2 ? "twice" : `${num.format(n)} times`);

const isTyping = (el: Element | null) =>
  !!el && (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || (el as HTMLElement).isContentEditable);

/** Focus without the focus ring (data-quiet until blur) */
function quietFocus(el: HTMLElement | null) {
  if (!el) return;
  el.setAttribute("data-quiet", "");
  el.addEventListener("blur", () => el.removeAttribute("data-quiet"), { once: true });
  el.focus({ preventScroll: true });
}

/** Group key of memories without a project */
const ABOUT = "@about";
const TONES = ["blue", "green", "orange", "teal", "amber", "pink"];
/** A project's colour by its place in the list; "About you" is purple */
const toneOf = (project: string | undefined, projects: string[]) =>
  project ? `var(--am-c-${TONES[Math.max(0, projects.indexOf(project)) % TONES.length]})` : "var(--am-c-purple)";
const groupKey = (key: string) => `g:${key}`;
const memoryKey = (id: string) => `m:${id}`;
const RECALL_MS = 1600;
const UNDO_MS = 5e3;
const NO_MEMORIES: AgentMemory[] = [];
const NO_LABELS: Partial<AgentMemoryLabels> = {};
const TABS: MemoryTab[] = ["saved", "review"];
const SKEL_GROUPS = [5, 3, 2];
const SKEL_HEADS = [64, 80, 56];
const SKEL_TEXT = [264, 212, 296, 180, 236, 248, 196, 284, 220, 172];
const SKEL_SOURCE = [56, 72, 48, 64, 56, 72, 60, 48, 68, 52];

type Undo = { memory: AgentMemory; index: number; text: string; kept?: boolean };
type RowActions = { open: (id: string) => void; keep: (id: string) => void; drop: (id: string) => void; focus: (id: string) => void };

export function AgentMemoryScreen({
  workspace = "Fieldwork",
  memories = sampleMemories,
  projects,
  defaultTab = "saved",
  defaultSelected = "friday",
  inboxCount = 5,
  onSelect,
  onCreate,
  onChange,
  onForget,
  onRestore,
  onKeep,
  onOpenSource,
  labels: labelOverrides = NO_LABELS,
  loading,
  empty = false,
  onNavigate,
  ...shellProps
}: AgentMemoryScreenProps) {
  const labels = useMemo(() => ({ ...defaultLabels, ...labelOverrides }), [labelOverrides]);
  const given = empty && !loading ? NO_MEMORIES : memories;
  const [list, setList] = useState(given);
  const [recalled, setRecalled] = useState<string[]>([]);
  /* A new memories prop replaces the list; memories used since the last one light up */
  const [listFrom, setListFrom] = useState(given);
  if (listFrom !== given) {
    const before = new Map(listFrom.map((m) => [m.id, m.usedAt ?? 0]));
    const bumped = given.filter((m) => before.has(m.id) && (m.usedAt ?? 0) > (before.get(m.id) ?? 0)).map((m) => m.id);
    setListFrom(given);
    setList(given);
    if (bumped.length) setRecalled((r) => [...new Set([...r, ...bumped])]);
  }
  const [tab, setTab] = useState<MemoryTab>(defaultTab);
  const [selected, setSelected] = useState<string | null>(defaultSelected);
  const [folded, setFolded] = useState<string[]>([]);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [composing, setComposing] = useState(false);
  const [draft, setDraft] = useState("");
  const [draftProject, setDraftProject] = useState<string | undefined>(undefined);
  const [fresh, setFresh] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<string | null>(null);
  const [undo, setUndo] = useState<Undo | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [announce, setAnnounce] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const treeRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const newRef = useRef<HTMLButtonElement>(null);
  const pendingFocus = useRef<string | null>(null);
  const workAreaRef = useRef<WorkArea | null>(null);
  const recallTimers = useRef(new Set<string>());

  /* Focus rings on the tree only after keyboard use */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      const navKey =
        ["Tab", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End"].includes(key) ||
        ((key === "j" || key === "k") && !isTyping(document.activeElement));
      if (navKey && !e.metaKey && !e.ctrlKey && !e.altKey) rootRef.current?.setAttribute("data-kb", "");
    };
    const onPointer = () => rootRef.current?.removeAttribute("data-kb");
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onPointer, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onPointer, true);
    };
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 3e4);
    return () => window.clearInterval(id);
  }, []);

  /* A recalled row: refresh the clock so its time reads "now", and end its sheen after RECALL_MS */
  useEffect(() => {
    if (!recalled.length) return;
    const tick = window.setTimeout(() => setNow(Date.now()));
    const started = recalled.filter((id) => !recallTimers.current.has(id));
    if (started.length) {
      started.forEach((id) => recallTimers.current.add(id));
      window.setTimeout(() => {
        started.forEach((id) => recallTimers.current.delete(id));
        setRecalled((r) => r.filter((id) => !started.includes(id)));
      }, RECALL_MS);
    }
    return () => window.clearTimeout(tick);
  }, [recalled]);

  useEffect(() => {
    if (!fresh) return;
    const id = window.setTimeout(() => setFresh(null), 460);
    return () => window.clearTimeout(id);
  }, [fresh]);

  useEffect(() => {
    if (!undo) return;
    const id = window.setTimeout(() => setUndo(null), UNDO_MS);
    return () => window.clearTimeout(id);
  }, [undo]);

  const projectNames = useMemo(() => {
    const names = [...(projects ?? [])];
    for (const m of list) if (m.project && !names.includes(m.project)) names.push(m.project);
    return names;
  }, [projects, list]);

  const q = query.trim().toLowerCase();
  const shown = list.filter(
    (m) => (tab === "review" ? m.review : !m.review) && (!q || m.text.toLowerCase().includes(q) || (m.project ?? "").toLowerCase().includes(q)),
  );
  const groups = [ABOUT, ...projectNames]
    .map((key) => ({ key, name: key === ABOUT ? labels.aboutYou : key, items: shown.filter((m) => (m.project ?? ABOUT) === key) }))
    .filter((g) => g.items.length > 0);
  const keys = groups.flatMap((g) => [groupKey(g.key), ...(folded.includes(g.key) ? [] : g.items.map((m) => memoryKey(m.id)))]);
  const tabStop =
    focusKey && keys.includes(focusKey) ? focusKey : selected && keys.includes(memoryKey(selected)) ? memoryKey(selected) : (keys[0] ?? null);
  const current = list.find((m) => m.id === selected) ?? null;
  const savedCount = list.filter((m) => !m.review).length;
  const reviewCount = list.length - savedCount;

  const say = (text: string) => {
    setAnnounce("");
    window.setTimeout(() => setAnnounce(text), 30);
  };
  /* Make a row the tab stop and focus it – now if it is in the DOM, else after the next render */
  const focusRow = (key: string) => {
    setFocusKey(key);
    const el = treeRef.current?.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`);
    if (el) el.focus({ preventScroll: false });
    else pendingFocus.current = key;
  };
  useEffect(() => {
    const key = pendingFocus.current;
    if (!key) return;
    pendingFocus.current = null;
    treeRef.current?.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: false });
  });

  const change = (memory: AgentMemory) => {
    setList((l) => l.map((m) => (m.id === memory.id ? memory : m)));
    onChange?.(memory);
  };
  /** The next memory row after (or else before) a memory, for the selection after it leaves */
  const neighbour = (id: string) => {
    const at = keys.indexOf(memoryKey(id));
    return keys.slice(at + 1).find((k) => k.startsWith("m:")) ?? keys.slice(0, at).reverse().find((k) => k.startsWith("m:"));
  };
  const remove = (id: string, why: "forget" | "drop") => {
    const index = list.findIndex((m) => m.id === id);
    const memory = list[index];
    if (!memory || leaving) return;
    const next = neighbour(id);
    const hadFocus = !!treeRef.current?.contains(document.activeElement);
    setLeaving(id);
    window.setTimeout(
      () => {
        setLeaving(null);
        setList((l) => l.filter((m) => m.id !== id));
        if (selected === id) setSelected(next ? next.slice(2) : null);
        if (next && hadFocus) focusRow(next);
        else setFocusKey(next ?? null);
        onForget?.(id);
      },
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 300,
    );
    const text = why === "forget" ? labels.forgotten : labels.dropped;
    setUndo({ memory, index, text });
    say(`${text}: ${memory.text}`);
  };
  const restore = () => {
    if (!undo) return;
    const { memory, index } = undo;
    setList((l) => (l.some((m) => m.id === memory.id) ? l : [...l.slice(0, index), memory, ...l.slice(index)]));
    setFresh(memory.id);
    setUndo(null);
    setSelected(memory.id);
    setTab(memory.review ? "review" : "saved");
    say(`Back: ${memory.text}`);
    onRestore?.(memory, index);
  };
  const keep = (id: string) => {
    const memory = list.find((m) => m.id === id);
    if (!memory) return;
    setList((l) => l.map((m) => (m.id === id ? { ...m, review: false } : m)));
    say(labels.kept);
    const next = neighbour(id);
    if (tab === "review") {
      setSelected(next ? next.slice(2) : id);
      if (next) setFocusKey(next);
    }
    setUndo({ memory, index: list.indexOf(memory), text: labels.kept, kept: true });
    onKeep?.(id);
  };
  const unkeep = () => {
    if (!undo) return;
    const memory = { ...(list.find((m) => m.id === undo.memory.id) ?? undo.memory), review: true };
    setList((l) => l.map((m) => (m.id === memory.id ? memory : m)));
    setUndo(null);
    say(`Back to review: ${memory.text}`);
    onChange?.(memory);
  };

  const workArea = useWorkArea({
    tabs: [
      {
        id: "memory",
        title: (!loading && current?.text) || labels.memory,
        icon: Brain02Icon,
        content: loading ? (
          <PanelSkeleton />
        ) : current ? (
          <MemoryPanel
            key={current.id}
            memory={current}
            projects={projectNames}
            now={now}
            labels={labels}
            onChange={change}
            onForget={() => remove(current.id, current.review ? "drop" : "forget")}
            onKeep={() => keep(current.id)}
            onOpenSource={() =>
              onOpenSource ? onOpenSource(current) : onNavigate?.(current.source.kind === "decision" ? "Agent Inbox" : "Thread")
            }
          />
        ) : (
          <div className="ui-am-panel ui-am-panel--empty">
            <EmptyState bare title={labels.noMemory} text={labels.noMemoryText} />
          </div>
        ),
      },
    ],
    defaultTabs: ["memory"],
    newTab: false,
  });
  useLayoutEffect(() => {
    workAreaRef.current = workArea;
  });

  const move = (by: number) => {
    if (!keys.length) return;
    const at = tabStop ? keys.indexOf(tabStop) : -1;
    const next = keys[Math.min(keys.length - 1, Math.max(0, at + by))];
    if (next) focusRow(next);
  };
  const openMemory = (id: string) => {
    setSelected(id);
    setFocusKey(memoryKey(id));
    workAreaRef.current?.show("memory");
    onSelect?.(id);
  };
  const fold = (key: string, close: boolean) => {
    setFolded((f) => (close ? (f.includes(key) ? f : [...f, key]) : f.filter((k) => k !== key)));
    if (close && tabStop?.startsWith("m:") && (list.find((m) => memoryKey(m.id) === tabStop)?.project ?? ABOUT) === key) focusRow(groupKey(key));
  };
  const showTab = (next: MemoryTab) => {
    setTab(next);
    setFocusKey(null);
  };
  const startNew = () => {
    if (tab !== "saved") showTab("saved");
    if (draftProject === undefined && current?.project) setDraftProject(current.project);
    setComposing(true);
    window.requestAnimationFrame(() => inputRef.current?.focus());
  };
  const closeNew = (refocus = true) => {
    setComposing(false);
    setDraft("");
    if (refocus) window.requestAnimationFrame(() => quietFocus(newRef.current));
  };
  const create = () => {
    const text = draft.trim();
    if (!text) {
      say(labels.writeFirst);
      inputRef.current?.focus();
      return;
    }
    const memory: AgentMemory = {
      id: `mem-${Date.now().toString(36)}`,
      text,
      project: draftProject || undefined,
      source: { kind: "told", at: Date.now(), quote: text },
      uses: 0,
    };
    const group = memory.project ?? ABOUT;
    setList((l) => {
      const at = l.findIndex((m) => (m.project ?? ABOUT) === group);
      return at < 0 ? [...l, memory] : [...l.slice(0, at), memory, ...l.slice(at)];
    });
    setFolded((f) => f.filter((k) => k !== group));
    setQuery("");
    setFresh(memory.id);
    setSelected(memory.id);
    setFocusKey(memoryKey(memory.id));
    setDraft("");
    inputRef.current?.focus();
    onCreate?.(memory);
    say(`${labels.remembered}: ${text}`);
  };

  /* Page keys: N remembers, / searches, J / K (and ↑/↓ from the page) move through the tree, Escape closes Remember */
  const onWindowKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
    const active = document.activeElement;
    if (
      (active && active !== document.body && !rootRef.current?.contains(active)) ||
      isTyping(active) ||
      active?.closest(".ui-as-popover") ||
      (loading && ["j", "k", "J", "K", "ArrowDown", "ArrowUp"].includes(e.key))
    )
      return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const inTree = !!treeRef.current?.contains(active);
    if (key === "Escape" && composing) {
      e.preventDefault();
      return closeNew();
    }
    if (key === "n") {
      e.preventDefault();
      return startNew();
    }
    if (key === "/") {
      e.preventDefault();
      return searchRef.current?.focus();
    }
    if (key === "j" || key === "k" || ((key === "ArrowDown" || key === "ArrowUp") && (!active || active === document.body))) {
      e.preventDefault();
      if (!inTree && tabStop) focusRow(tabStop);
      else move(key === "j" || key === "ArrowDown" ? 1 : -1);
    }
  });
  useEffect(() => {
    const listener = (e: KeyboardEvent) => onWindowKey(e);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  /* Tree keys on a focused row */
  const onTreeKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const key = (e.target as HTMLElement).closest<HTMLElement>("[data-key]")?.dataset.key;
    if (!key) return;
    const isGroup = key.startsWith("g:");
    const id = key.slice(2);
    const run = (fn: () => void) => {
      e.preventDefault();
      fn();
    };
    switch (e.key) {
      case "ArrowDown":
        return run(() => move(1));
      case "ArrowUp":
        return run(() => move(-1));
      case "Home":
        return run(() => keys[0] && focusRow(keys[0]));
      case "End":
        return run(() => keys.length && focusRow(keys[keys.length - 1]));
      case "ArrowRight":
        return isGroup ? run(() => (folded.includes(id) ? fold(id, false) : move(1))) : undefined;
      case "ArrowLeft":
        return run(isGroup ? () => fold(id, true) : () => focusRow(groupKey(list.find((m) => m.id === id)?.project ?? ABOUT)));
      case "Enter":
      case " ":
        return run(() => (isGroup ? fold(id, !folded.includes(id)) : openMemory(id)));
      case "Delete":
      case "Backspace":
        return isGroup ? undefined : run(() => remove(id, tab === "review" ? "drop" : "forget"));
    }
  };

  /* Rows are memoised: they get one stable set of actions that always calls the latest handlers */
  const actionsRef = useRef<RowActions | null>(null);
  useLayoutEffect(() => {
    actionsRef.current = {
      open: openMemory,
      keep,
      drop: (id) => remove(id, "drop"),
      focus: (id) => setFocusKey(memoryKey(id)),
    };
  });
  const rowActions = useMemo<RowActions>(
    () => ({
      open: (id) => actionsRef.current?.open(id),
      keep: (id) => actionsRef.current?.keep(id),
      drop: (id) => actionsRef.current?.drop(id),
      focus: (id) => actionsRef.current?.focus(id),
    }),
    [],
  );

  const nothing = shown.length === 0;

  return (
    <AgentShell
      active="Memory"
      inbox={inboxCount}
      groups={agentGroups(["Settings"])}
      workspace={workspace}
      workArea={workArea}
      panelTitle={labels.memory}
      panelWidth={{ default: 380, min: 300, max: 520 }}
      onNavigate={onNavigate}
      {...shellProps}
    >
      <div ref={rootRef} className="ui-am">
        <header className="ui-am-head">
          <h1 className="ui-am-title">
            {labels.memory}
            {!loading && (
              <span className="ui-am-num ui-am-title__count" aria-label={`${num.format(savedCount)} ${labels.saved}`.toLowerCase()}>
                {num.format(savedCount)}
              </span>
            )}
          </h1>
          <div className="ui-am-seg" role="tablist" aria-label="Show" onKeyDown={(e) => rovingKey(e, TABS, tab, showTab)}>
            {TABS.map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                id={`ui-am-tab-${t}`}
                aria-selected={tab === t}
                aria-controls="ui-am-list"
                tabIndex={tab === t ? 0 : -1}
                onClick={() => showTab(t)}
              >
                {t === "saved" ? (
                  labels.saved
                ) : (
                  <>
                    <span className="ui-am-seg__long">{labels.review}</span>
                    <span className="ui-am-seg__short">{labels.reviewShort}</span>
                  </>
                )}
                {t === "review" && !loading && reviewCount > 0 && (
                  <span key={reviewCount} className="ui-am-badge ui-am-num">
                    <span aria-hidden="true">{num.format(reviewCount)}</span>
                    <span className="ui-am-sr">, {num.format(reviewCount)} waiting</span>
                  </span>
                )}
              </button>
            ))}
          </div>
          <label className="ui-am-search">
            <Icon icon={Search01Icon} size={14} />
            <input
              ref={searchRef}
              type="search"
              value={query}
              placeholder={labels.search}
              aria-label={labels.search}
              aria-keyshortcuts="/"
              aria-controls="ui-am-list"
              dir="auto"
              onChange={(e) => {
                setQuery(e.target.value);
                setFocusKey(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault();
                  if (query) setQuery("");
                  else e.currentTarget.blur();
                } else if (e.key === "ArrowDown" && !loading && keys.length) {
                  e.preventDefault();
                  focusRow(keys.find((k) => k.startsWith("m:")) ?? keys[0]);
                }
              }}
            />
          </label>
          <button
            ref={newRef}
            type="button"
            className="ui-am-btn ui-am-head__new"
            aria-label={labels.remember}
            aria-keyshortcuts="N"
            aria-expanded={composing}
            onClick={() => (composing ? inputRef.current?.focus() : startNew())}
          >
            <Icon icon={Add01Icon} size={14} />
            <span>{labels.remember}</span>
          </button>
        </header>
        {composing && (
          <NewMemory
            inputRef={inputRef}
            value={draft}
            project={draftProject}
            projects={projectNames}
            labels={labels}
            onChange={setDraft}
            onProject={(p) => {
              setDraftProject(p);
              window.setTimeout(() => inputRef.current?.focus(), 0);
            }}
            onCreate={create}
            onClose={() => closeNew()}
          />
        )}
        <div className="ui-am-scroll">
          {loading ? (
            <TreeSkeleton />
          ) : nothing ? (
            <div id="ui-am-list" className="ui-am-center" role="tabpanel" aria-labelledby={`ui-am-tab-${tab}`}>
              <EmptyState
                bare
                icon={q ? Search01Icon : tab === "saved" ? Brain02Icon : ChecklistIcon}
                title={q ? labels.noMatch : tab === "saved" ? labels.emptySaved : labels.emptyReview}
                text={q ? labels.noMatchText : tab === "saved" ? labels.emptySavedText : labels.emptyReviewText}
                action={
                  q ? (
                    <button type="button" className="ui-am-btn" onClick={() => setQuery("")}>
                      {labels.clear}
                    </button>
                  ) : tab === "saved" ? (
                    <button type="button" className="ui-am-btn" onClick={startNew}>
                      <Icon icon={Add01Icon} size={14} />
                      <span>{labels.remember}</span>
                    </button>
                  ) : undefined
                }
              />
            </div>
          ) : (
            <div
              ref={treeRef}
              id="ui-am-list"
              className="ui-am-tree"
              role="tree"
              aria-labelledby={`ui-am-tab-${tab}`}
              onKeyDown={onTreeKey}
            >
              {groups.map((group, g) => {
                const open = !folded.includes(group.key);
                return (
                  <div key={group.key} className="ui-am-group" role="none">
                    <GroupHead
                      name={group.name}
                      about={group.key === ABOUT}
                      tone={toneOf(group.key === ABOUT ? undefined : group.key, projectNames)}
                      groupId={group.key}
                      count={group.items.length}
                      open={open}
                      tabStop={tabStop === groupKey(group.key)}
                      pos={g + 1}
                      size={groups.length}
                      onToggle={() => {
                        setFocusKey(groupKey(group.key));
                        fold(group.key, open);
                      }}
                      onFocus={() => setFocusKey(groupKey(group.key))}
                    />
                    {open &&
                      group.items.map((memory, i) => (
                        <MemoryRow
                          key={memory.id}
                          memory={memory}
                          now={now}
                          labels={labels}
                          selected={memory.id === selected}
                          tabStop={tabStop === memoryKey(memory.id)}
                          recalled={recalled.includes(memory.id)}
                          fresh={memory.id === fresh}
                          leaving={memory.id === leaving}
                          pos={i + 1}
                          size={group.items.length}
                          actions={rowActions}
                        />
                      ))}
                  </div>
                );
              })}
            </div>
          )}
        </div>
        {undo && <UndoBar key={undo.memory.id + undo.text} text={undo.text} labels={labels} onUndo={undo.kept ? unkeep : restore} />}
        <p className="ui-am-sr" role="status" aria-live="polite">
          {announce}
        </p>
      </div>
    </AgentShell>
  );
}

function TreeSkeleton() {
  return (
    <Loading className="ui-am-tree">
      {SKEL_GROUPS.map((rows, g) => (
        <div key={g} className="ui-am-group">
          <div className="ui-am-ghead" data-skel="">
            <span className="ui-am-ghead__icon">
              <Skeleton width={14} height={14} radius={4} />
            </span>
            <Skeleton width={SKEL_HEADS[g]} height={8} />
            <span className="ui-am-ghead__chev" />
          </div>
          {Array.from({ length: rows }, (_, i) => {
            const n = SKEL_GROUPS.slice(0, g).reduce((sum, r) => sum + r, 0) + i;
            return (
              <div key={i} className="ui-am-row" data-skel="">
                <span className="ui-am-glyph">
                  <Skeleton width={14} height={14} radius={4} />
                </span>
                <span className="ui-am-skel-text">
                  <Skeleton width={SKEL_TEXT[n % SKEL_TEXT.length]} height={10} />
                </span>
                <span className="ui-am-row__source ui-am-skel-cell">
                  <Skeleton width={SKEL_SOURCE[n % SKEL_SOURCE.length]} height={8} />
                </span>
                <span className="ui-am-row__uses ui-am-skel-cell">
                  <Skeleton width={18} height={8} />
                </span>
                <span className="ui-am-row__time ui-am-skel-cell">
                  <Skeleton width={20} height={8} />
                </span>
              </div>
            );
          })}
        </div>
      ))}
    </Loading>
  );
}

function PanelSkeleton() {
  return (
    <Loading className="ui-am-panel">
      <span className="ui-am-skel-lines">
        <span className="ui-am-skel-line" style={{ height: 22 }}>
          <Skeleton width="92%" height={12} />
        </span>
        <span className="ui-am-skel-line" style={{ height: 22 }}>
          <Skeleton width="48%" height={12} />
        </span>
      </span>
      <div className="ui-am-props">
        {[96, 168, 104].map((w, i) => (
          <div key={i}>
            <Skeleton width={48} height={8} />
            <Skeleton width={w} height={10} />
          </div>
        ))}
      </div>
      <div className="ui-am-section">
        <span className="ui-am-skel-line" style={{ height: 16 }}>
          <Skeleton width={72} height={8} />
        </span>
        <div className="ui-am-quote">
          <span className="ui-am-skel-line" style={{ height: 16 }}>
            <Skeleton width="76%" height={8} />
          </span>
          <span className="ui-am-skel-line">
            <Skeleton width="64%" height={10} />
          </span>
          <span className="ui-am-skel-line" style={{ height: 28 }}>
            <Skeleton width={120} height={8} />
          </span>
        </div>
      </div>
      <div className="ui-am-section">
        <span className="ui-am-skel-line" style={{ height: 16 }}>
          <Skeleton width={56} height={8} />
        </span>
        <ul className="ui-am-uses">
          {[
            [128, 196],
            [104, 168],
          ].map(([a, b], i) => (
            <li key={i}>
              <Skeleton width={14} height={14} radius={4} />
              <span className="ui-am-uses__text">
                <span className="ui-am-skel-line">
                  <Skeleton width={a} height={10} />
                </span>
                <span className="ui-am-skel-line" style={{ height: 16 }}>
                  <Skeleton width={b} height={8} />
                </span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </Loading>
  );
}

function GroupHead({
  name,
  about,
  tone,
  groupId,
  count,
  open,
  tabStop,
  pos,
  size,
  onToggle,
  onFocus,
}: {
  name: string;
  about: boolean;
  tone: string;
  groupId: string;
  count: number;
  open: boolean;
  tabStop: boolean;
  pos: number;
  size: number;
  onToggle: () => void;
  onFocus: () => void;
}) {
  return (
    <div
      // Upstream's group rows are expandable tree items without aria-selected
      // eslint-disable-next-line jsx-a11y/role-has-required-aria-props
      role="treeitem"
      className="ui-am-ghead"
      data-key={groupKey(groupId)}
      aria-level={1}
      aria-expanded={open}
      aria-posinset={pos}
      aria-setsize={size}
      aria-label={`${name}, ${count === 1 ? "1 memory" : `${num.format(count)} memories`}`}
      tabIndex={tabStop ? 0 : -1}
      style={{ "--am-tone": tone } as CSSProperties}
      onClick={onToggle}
      onFocus={onFocus}
    >
      <span className="ui-am-ghead__icon" aria-hidden="true">
        <Icon icon={about ? UserIcon : Folder01Icon} size={14} />
      </span>
      <span className="ui-am-ghead__name" dir="auto" title={name}>
        {name}
      </span>
      <span className="ui-am-num ui-am-ghead__count" aria-hidden="true">
        {num.format(count)}
      </span>
      <span className="ui-am-ghead__chev" aria-hidden="true">
        <Icon icon={ArrowDown01Icon} size={14} />
      </span>
    </div>
  );
}

const MemoryRow = memo(function MemoryRow({
  memory,
  now,
  labels,
  selected,
  tabStop,
  recalled,
  fresh,
  leaving,
  pos,
  size,
  actions,
}: {
  memory: AgentMemory;
  now: number;
  labels: AgentMemoryLabels;
  selected: boolean;
  tabStop: boolean;
  recalled: boolean;
  fresh: boolean;
  leaving: boolean;
  pos: number;
  size: number;
  actions: RowActions;
}) {
  const uses = memory.uses ?? 0;
  const label = [
    memory.text,
    memory.review ? labels.review : "",
    sourceLong(memory.source),
    memory.review ? "" : uses ? `used ${times(uses)}${memory.usedAt ? `, last ${longAgo(memory.usedAt, now)}` : ""}` : labels.notUsed.toLowerCase(),
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <div
      role="treeitem"
      className="ui-am-row"
      data-key={memoryKey(memory.id)}
      data-recalled={recalled || undefined}
      data-fresh={fresh || undefined}
      data-leaving={leaving || undefined}
      data-review={memory.review || undefined}
      aria-level={2}
      aria-posinset={pos}
      aria-setsize={size}
      aria-selected={selected}
      aria-label={label}
      tabIndex={tabStop ? 0 : -1}
      onClick={() => actions.open(memory.id)}
      onFocus={() => actions.focus(memory.id)}
    >
      <span className="ui-am-glyph" aria-hidden="true">
        <Icon icon={memory.review ? SparklesIcon : sourceIcons[memory.source.kind]} size={14} />
      </span>
      <span className="ui-am-row__text" dir="auto" title={memory.text}>
        {memory.text}
      </span>
      {memory.review ? (
        <span className="ui-am-row__acts" aria-hidden="true">
          <span
            className="ui-am-btn ui-am-btn--quiet ui-am-btn--sm"
            onClick={(e) => {
              e.stopPropagation();
              actions.drop(memory.id);
            }}
          >
            {labels.dontKeep}
          </span>
          <span
            className="ui-am-btn ui-am-btn--sm"
            onClick={(e) => {
              e.stopPropagation();
              actions.keep(memory.id);
            }}
          >
            {labels.keep}
          </span>
        </span>
      ) : (
        <>
          <span className="ui-am-row__source" aria-hidden="true" dir="auto" title={sourceShort(memory.source)}>
            {sourceShort(memory.source)}
          </span>
          <span className="ui-am-num ui-am-row__uses" aria-hidden="true">
            {uses > 0 && <span key={uses}>{uses < 1e3 ? num.format(uses) : compact.format(uses)}×</span>}
          </span>
          <span className="ui-am-num ui-am-row__time" aria-hidden="true">
            {memory.usedAt ? shortAgo(memory.usedAt, now) : ""}
          </span>
        </>
      )}
    </div>
  );
});

/** Grow a textarea with its text, up to max px */
const autoSize = (el: HTMLTextAreaElement, max = 168) => {
  el.style.height = "auto";
  el.style.height = `${Math.min(el.scrollHeight, max)}px`;
};

/** Where a memory applies: Everywhere or a project */
function ScopeMenu({
  project,
  projects,
  labels,
  compact: isCompact,
  onPick,
}: {
  project: string | undefined;
  projects: string[];
  labels: AgentMemoryLabels;
  compact?: boolean;
  onPick: (project: string | undefined) => void;
}) {
  const name = project ?? labels.everywhere;
  return (
    <ShellMenu
      align="end"
      title={labels.appliesTo}
      className="ui-am-scope"
      trigger={({ open, toggle }) => (
        <button
          type="button"
          className={`ui-am-btn ui-am-btn--quiet${isCompact ? "" : " ui-am-scope__btn"}`}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label={`${labels.appliesTo}: ${name}`}
          onClick={toggle}
        >
          <span className="ui-am-scope__icon" style={{ color: project ? toneOf(project, projects) : undefined }}>
            <Icon icon={project ? Folder01Icon : EarthIcon} size={14} />
          </span>
          <span className="ui-am-scope__name">{name}</span>
          <Icon icon={ArrowDown01Icon} size={12} />
        </button>
      )}
      items={[
        { label: labels.everywhere, icon: EarthIcon, checked: !project, onSelect: () => onPick(undefined) },
        ...projects.map((p, i) => ({ label: p, icon: Folder01Icon, checked: p === project, divider: i === 0, onSelect: () => onPick(p) })),
      ]}
    />
  );
}

function NewMemory({
  inputRef,
  value,
  project,
  projects,
  labels,
  onChange,
  onProject,
  onCreate,
  onClose,
}: {
  inputRef: RefObject<HTMLTextAreaElement | null>;
  value: string;
  project: string | undefined;
  projects: string[];
  labels: AgentMemoryLabels;
  onChange: (value: string) => void;
  onProject: (project: string | undefined) => void;
  onCreate: () => void;
  onClose: () => void;
}) {
  return (
    <div className="ui-am-new" role="group" aria-label={labels.remember}>
      <span className="ui-am-glyph ui-am-new__glyph" aria-hidden="true">
        <Icon icon={UserIcon} size={14} />
      </span>
      <textarea
        ref={inputRef}
        className="ui-am-new__input"
        rows={1}
        value={value}
        placeholder={labels.placeholder}
        aria-label={labels.placeholder}
        aria-describedby="ui-am-new-hint"
        dir="auto"
        onChange={(e) => {
          onChange(e.target.value);
          autoSize(e.currentTarget);
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            onCreate();
            e.currentTarget.style.height = "";
          } else if (e.key === "Escape") {
            e.preventDefault();
            onClose();
          }
        }}
      />
      <span id="ui-am-new-hint" className="ui-am-sr">
        Enter remembers it, Shift+Enter starts a new line
      </span>
      <ScopeMenu project={project} projects={projects} labels={labels} compact onPick={onProject} />
      <button type="button" className="ui-am-btn ui-am-btn--dark" aria-disabled={!value.trim() || undefined} onClick={onCreate}>
        {labels.remember}
      </button>
    </div>
  );
}

function MemoryPanel({
  memory,
  projects,
  now,
  labels,
  onChange,
  onForget,
  onKeep,
  onOpenSource,
}: {
  memory: AgentMemory;
  projects: string[];
  now: number;
  labels: AgentMemoryLabels;
  onChange: (memory: AgentMemory) => void;
  onForget: () => void;
  onKeep: () => void;
  onOpenSource: () => void;
}) {
  const [text, setText] = useState(memory.text);
  const [textFrom, setTextFrom] = useState(memory.text);
  if (textFrom !== memory.text) {
    setTextFrom(memory.text);
    setText(memory.text);
  }
  const textRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (textRef.current) autoSize(textRef.current, 400);
  }, [text]);
  /* Re-measure when the panel's width changes (the work area resizes) */
  useEffect(() => {
    const el = textRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let width = 0;
    const ro = new ResizeObserver(([entry]) => {
      if (Math.abs(entry.contentRect.width - width) < 1) return;
      width = entry.contentRect.width;
      autoSize(el, 400);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const commit = () => {
    const next = text.trim();
    if (!next) return setText(memory.text);
    if (next !== memory.text) onChange({ ...memory, text: next });
  };
  const uses = memory.uses ?? 0;
  const usedIn = (memory.usedIn ?? []).slice(0, 4);
  const source = memory.source;
  return (
    <div className="ui-am-panel" aria-label={`Memory: ${memory.text}`}>
      {memory.review && (
        <p className="ui-am-note">
          <Icon icon={SparklesIcon} size={14} />
          <span>{labels.reviewNote}</span>
        </p>
      )}
      <textarea
        ref={textRef}
        className="ui-am-panel__text"
        rows={1}
        value={text}
        aria-label="What it remembers"
        dir="auto"
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            e.currentTarget.blur();
          } else if (e.key === "Escape") {
            e.preventDefault();
            setText(memory.text);
            window.requestAnimationFrame(() => textRef.current?.blur());
          }
        }}
      />
      <dl className="ui-am-props">
        <div>
          <dt>{labels.appliesTo}</dt>
          <dd>
            <ScopeMenu project={memory.project} projects={projects} labels={labels} onPick={(p) => onChange({ ...memory, project: p })} />
          </dd>
        </div>
        <div>
          <dt>{labels.learned}</dt>
          <dd>
            <Icon icon={sourceIcons[source.kind]} size={14} />
            <span dir="auto" title={sourceLong(source)}>
              {sourceLong(source)}
            </span>
            <span className="ui-am-faint">· {longAgo(source.at, now)}</span>
          </dd>
        </div>
        {!memory.review && (
          <div>
            <dt>{labels.used}</dt>
            <dd>
              <span>{uses ? times(uses) : labels.notUsed}</span>
              {uses > 0 && memory.usedAt && <span className="ui-am-faint">· last {longAgo(memory.usedAt, now)}</span>}
            </dd>
          </div>
        )}
      </dl>
      {(source.quote || source.question || source.file) && (
        <section className="ui-am-section" aria-label={labels.cameFrom}>
          <h3 className="ui-am-label">{labels.cameFrom}</h3>
          <figure className="ui-am-quote">
            {source.question && (
              <p className="ui-am-quote__q" dir="auto">
                {source.question}
              </p>
            )}
            {source.quote && (
              <blockquote className="ui-am-quote__text" dir="auto">
                {source.quote}
              </blockquote>
            )}
            <figcaption className="ui-am-quote__foot">
              <Icon icon={sourceIcons[source.kind]} size={13} />
              <span dir="auto">
                {source.kind === "file"
                  ? (source.file ?? "File")
                  : source.kind === "decision"
                    ? "You, in the Inbox"
                    : source.kind === "told"
                      ? "You, to the agent"
                      : "You, in the Thread"}
              </span>
              <span className="ui-am-faint">· {longAgo(source.at, now)}</span>
              {source.kind !== "told" && (
                <button type="button" className="ui-am-link" onClick={onOpenSource}>
                  <span>{labels.open}</span>
                  <Icon icon={ArrowRight01Icon} size={12} />
                </button>
              )}
            </figcaption>
          </figure>
        </section>
      )}
      {!memory.review && (
        <section className="ui-am-section" aria-label={labels.usedIn}>
          <h3 className="ui-am-label">
            {labels.usedIn} {usedIn.length > 0 && <span className="ui-am-num ui-am-faint">{usedIn.length}</span>}
          </h3>
          {usedIn.length ? (
            <ul className="ui-am-uses">
              {usedIn.map((use) => (
                <li key={use.task + use.at}>
                  <span className="ui-am-uses__mark" aria-hidden="true">
                    <Icon icon={ChecklistIcon} size={13} />
                  </span>
                  <span className="ui-am-uses__text">
                    <span className="ui-am-uses__task" dir="auto" title={use.task}>
                      {use.task}
                    </span>
                    <span className="ui-am-uses__how" dir="auto" title={use.how}>
                      {use.how} · {longAgo(use.at, now)}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="ui-am-faint ui-am-panel__none">{labels.notUsed}</p>
          )}
        </section>
      )}
      <div className="ui-am-panel__acts">
        {memory.review ? (
          <>
            <button type="button" className="ui-am-btn ui-am-btn--quiet" onClick={onForget}>
              {labels.dontKeep}
            </button>
            <button type="button" className="ui-am-btn ui-am-btn--dark" onClick={onKeep}>
              <Icon icon={Tick02Icon} size={14} />
              <span>{labels.keep}</span>
            </button>
          </>
        ) : (
          <button type="button" className="ui-am-btn ui-am-btn--quiet ui-am-btn--danger" aria-keyshortcuts="Delete" onClick={onForget}>
            <Icon icon={Delete02Icon} size={14} />
            <span>{labels.forget}</span>
          </button>
        )}
      </div>
    </div>
  );
}

function UndoBar({ text, labels, onUndo }: { text: string; labels: AgentMemoryLabels; onUndo: () => void }) {
  return (
    <div className="ui-am-undo" role="group" aria-label={text}>
      <Icon icon={Tick02Icon} size={14} />
      <span className="ui-am-undo__text">{text}</span>
      <button type="button" className="ui-am-undo__btn" onClick={onUndo}>
        {labels.undo}
      </button>
    </div>
  );
}
