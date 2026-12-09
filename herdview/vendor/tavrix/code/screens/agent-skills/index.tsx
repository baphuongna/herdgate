/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "./index.css";

import {
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent as ReactDragEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
  AnalyticsIcon,
  AppShell,
  ArrowLeft01Icon,
  CheckListIcon,
  EmptyState,
  Icon,
  SettingsIcon,
  Table01Icon,
  UserMultiple02Icon,
  rovingKey,
  useWorkArea,
  type AppShellProps,
  type HugeIcon,
  type ShellNavGroup,
  type ShellNavItem,
} from "../app-shell";
import {
  ArrowRight01Icon,
  Calendar03Icon,
  Delete02Icon,
  Download04Icon,
  Search01Icon,
  SidebarLeftIcon_r,
  Tick02Icon,
} from "../app-shell/icons";
import { Brain02Icon, InboxIcon, Message01Icon, Shield01Icon, Task01Icon } from "../agent-activity/icons";
import { AiMagicIcon } from "../agent-inbox-board/icons";
import { GlobalSearchIcon } from "../settings-preferences/icons";
import {
  Add01Icon,
  ChartIcon,
  CodeIcon,
  GitPullRequestIcon,
  Invoice01Icon,
  Mic01Icon,
  Note01Icon,
  Pdf01Icon,
  SlideDeckIcon,
  Store01Icon,
  TranslateIcon,
  UploadIcon,
  WeeklyReportIcon,
  WriteIcon,
} from "./icons";

/*
 * Skills – what the agent knows how to do. "Installed" lists the skills it has, each with an on/off switch;
 * "Discover" lists skills others use, each with an install button (a ring fills for 1.4 s, then the card moves up
 * into Installed with a glow). Category chips filter both (←/→), "/" focuses the search, J/K and the arrow keys move
 * between skills. A skill opens in the work area on the right: what it does, a 14-day runs chart, when it steps in,
 * its steps, what it needs (links to Permissions) and where it ran lately. "New skill" opens a dialog: describe it
 * (the agent writes it), write it yourself, upload a SKILL.md, or browse.
 *
 * Upstream's nav is the agent menu (Thread, Inbox, Tasks, Memory) plus Skills; it has no Agents entry.
 */


export type SkillTone = "purple" | "orange" | "teal" | "blue" | "amber" | "pink" | "green";
export type SkillSource = "builtin" | "yours" | "community";

export type Skill = {
  id: string;
  name: string;
  /** One line: what it does */
  description: string;
  category: string;
  icon?: HugeIcon;
  /** A tone name or any CSS colour */
  tone?: SkillTone | (string & {});
  source: SkillSource;
  /** Community author, shown as @author */
  author?: string;
  version?: string;
  /** How many people use it (Discover) */
  installs?: number;
  installed?: boolean;
  /** false turns it off */
  enabled?: boolean;
  /** Runs this week */
  uses?: number;
  /** Runs per day, oldest first (the chart shows the last 14); without it a stable sample is drawn from the id */
  daily?: number[];
  triggers?: string[];
  steps?: string[];
  needs?: string[];
  usedIn?: { task: string; at: number }[];
};

export type SkillsLabels = typeof defaultLabels;

export type AgentSkillsScreenProps = Omit<AppShellProps, "children" | "onNavigate" | "workspace"> & {
  workspace?: string;
  skills?: Skill[];
  /** The skill open in the work area at the start */
  defaultSelected?: string;
  onInstall?: (id: string) => void | Promise<unknown>;
  onRemove?: (id: string) => void;
  onToggle?: (id: string, on: boolean) => void;
  onCreate?: (skill: Skill) => void;
  onSelect?: (id: string) => void;
  labels?: Partial<SkillsLabels>;
  onNavigate?: (label: string) => void;
};

const minutesAgo = (minutes: number, now = Date.now()) => now - minutes * 6e4;
const DAY = 1440;

/** The agent menu with Skills at the end, as upstream's Skills screen shows it */
export const skillsNav = (inbox = 5): ShellNavItem[] => [
  { label: "Thread", icon: Message01Icon },
  { label: "Inbox", icon: InboxIcon, count: inbox || undefined },
  { label: "Tasks", icon: CheckListIcon },
  { label: "Memory", icon: Brain02Icon },
  { label: "Skills", icon: AiMagicIcon },
];

const skillsGroups: ShellNavGroup[] = [
  {
    label: "Workspace",
    items: [
      { label: "Schedules", icon: Calendar03Icon },
      { label: "Activity", icon: Task01Icon },
      { label: "Usage", icon: AnalyticsIcon },
      { label: "Permissions", icon: Shield01Icon },
      { label: "Settings", icon: SettingsIcon },
    ],
  },
];

/** Upstream's sample skills; times are relative to `now` */
export const sampleSkills = (now = Date.now()): Skill[] => [
  {
    id: "voice",
    name: "Brand voice",
    description: "Writes in Fieldwork's tone – short, warm, no jargon",
    category: "Writing",
    icon: WriteIcon,
    tone: "pink",
    source: "yours",
    version: "1.4",
    installed: true,
    enabled: true,
    uses: 46,
    triggers: ["Write this in our voice", "Draft an email to a client", "Make this sound like us"],
    steps: [
      "Reads the brand guide in Drive",
      "Rewrites in short sentences, active voice",
      "Swaps jargon for plain words",
      "Checks British spelling",
    ],
    needs: ["Read files in Google Drive"],
    usedIn: [
      { task: "Weekly update", at: minutesAgo(40, now) },
      { task: "Onboarding emails", at: minutesAgo(180, now) },
    ],
  },
  {
    id: "weekly",
    name: "Weekly report",
    description: "Turns a week of work into a one-page update",
    category: "Writing",
    icon: WeeklyReportIcon,
    tone: "orange",
    source: "builtin",
    installed: true,
    enabled: true,
    uses: 4,
    triggers: ["What happened this week?", "Draft the weekly update"],
    steps: ["Collects merged work and closed tasks", "Groups it by project", "Puts what needs an answer first"],
    needs: ["Read GitHub", "Read Slack channels"],
    usedIn: [{ task: "Weekly update", at: minutesAgo(2 * DAY, now) }],
  },
  {
    id: "notes",
    name: "Meeting notes",
    description: "Notes and next steps from a call recording",
    category: "Writing",
    icon: Mic01Icon,
    tone: "teal",
    source: "builtin",
    installed: true,
    enabled: false,
    uses: 0,
    triggers: ["Summarise the call", "What did we agree?"],
    steps: ["Transcribes the recording", "Pulls out decisions and owners", "Posts the notes in the project channel"],
    needs: ["Read Calendar", "Post in project channels"],
  },
  {
    id: "research",
    name: "Deep research",
    description: "Reads widely, checks sources, writes a cited brief",
    category: "Research",
    icon: GlobalSearchIcon,
    tone: "blue",
    source: "builtin",
    installed: true,
    enabled: true,
    uses: 12,
    triggers: ["Find out everything about …", "Compare these companies"],
    steps: [
      "Plans the questions",
      "Searches and reads 20–60 sources",
      "Checks every claim against two",
      "Writes a brief with citations",
    ],
    needs: ["Browse the web"],
    usedIn: [{ task: "Competitor scan", at: minutesAgo(1560, now) }],
  },
  {
    id: "scan",
    name: "Competitor watch",
    description: "Spots price, product and campaign changes on rivals' sites",
    category: "Research",
    icon: Search01Icon,
    tone: "purple",
    source: "community",
    author: "lena",
    version: "2.1",
    installs: 2840,
    installed: true,
    enabled: true,
    uses: 6,
    triggers: ["What changed at our competitors?", "Check rivals' prices"],
    steps: [
      "Opens each rival's pricing and product pages",
      "Compares them with last week",
      "Lists what changed, newest first",
    ],
    needs: ["Browse the web"],
    usedIn: [{ task: "Competitor scan", at: minutesAgo(1560, now) }],
  },
  {
    id: "review",
    name: "Code review",
    description: "Reviews a pull request for bugs, tests and naming",
    category: "Engineering",
    icon: GitPullRequestIcon,
    tone: "green",
    source: "builtin",
    installed: true,
    enabled: true,
    uses: 23,
    triggers: ["Review this PR", "Is this safe to merge?"],
    steps: ["Reads the diff and the files around it", "Runs the tests", "Comments on bugs first, style last"],
    needs: ["Read code", "Open pull requests"],
    usedIn: [
      { task: "Billing webhooks", at: minutesAgo(95, now) },
      { task: "API migration", at: minutesAgo(2 * DAY, now) },
    ],
  },
  {
    id: "release",
    name: "Release notes",
    description: "Writes release notes people outside engineering can read",
    category: "Engineering",
    icon: CodeIcon,
    tone: "amber",
    source: "yours",
    version: "0.9",
    installed: true,
    enabled: true,
    uses: 2,
    triggers: ["Write the release notes", "What's new in this version?"],
    steps: [
      "Reads merged pull requests since the last tag",
      "Leaves out the internal ones",
      "Writes it for customers, in our voice",
    ],
    needs: ["Read code"],
    usedIn: [{ task: "API migration", at: minutesAgo(4 * DAY, now) }],
  },
  {
    id: "sheets",
    name: "Spreadsheet analysis",
    description: "Cleans a sheet, finds the trend and says it in a sentence",
    category: "Data",
    icon: Table01Icon,
    tone: "green",
    source: "builtin",
    installed: true,
    enabled: true,
    uses: 9,
    triggers: ["What does this sheet say?", "Clean up this export"],
    steps: [
      "Fixes headers, dates and duplicates",
      "Looks for the trend and the outliers",
      "Answers in one sentence, then the table",
    ],
    needs: ["Read files in Google Drive"],
    usedIn: [{ task: "Client dashboard", at: minutesAgo(300, now) }],
  },
  {
    id: "charts",
    name: "Chart maker",
    description: "Picks the right chart for the numbers and draws it",
    category: "Data",
    icon: ChartIcon,
    tone: "blue",
    source: "community",
    author: "mika",
    version: "1.2",
    installs: 5120,
    installed: true,
    enabled: true,
    uses: 14,
    triggers: ["Make a chart of this", "Show it as a graph"],
    steps: ["Reads the numbers and what they compare", "Picks bar, line or table", "Draws it in the brand colors"],
    usedIn: [{ task: "Client dashboard", at: minutesAgo(310, now) }],
  },
  {
    id: "pdf",
    name: "PDF forms",
    description: "Reads and fills in PDF forms from your documents",
    category: "Documents",
    icon: Pdf01Icon,
    tone: "orange",
    source: "community",
    author: "sam",
    installs: 8410,
    triggers: ["Fill in this form", "What does this PDF ask for?"],
    steps: ["Finds the fields in the PDF", "Fills them from your documents", "Asks you about anything it can't find"],
    needs: ["Read files in Google Drive"],
  },
  {
    id: "translate",
    name: "Translate & localize",
    description: "Translates and adapts copy for each market",
    category: "Writing",
    icon: TranslateIcon,
    tone: "teal",
    source: "builtin",
    installs: 12900,
    triggers: ["Translate this to German", "Localize the pricing page"],
    steps: ["Translates the meaning, not the words", "Adapts currency, dates and examples", "Keeps your brand voice"],
  },
  {
    id: "deck",
    name: "Slide deck",
    description: "Turns a brief into a short, clean deck",
    category: "Documents",
    icon: SlideDeckIcon,
    tone: "purple",
    source: "builtin",
    installs: 10300,
    triggers: ["Make slides for this", "Turn this into a deck"],
    steps: ["Outlines the story in 5–8 slides", "One idea per slide", "Charts from your data"],
    needs: ["Create documents"],
  },
  {
    id: "invoices",
    name: "Invoice extraction",
    description: "Pulls amounts, dates and vendors out of invoices",
    category: "Data",
    icon: Invoice01Icon,
    tone: "amber",
    source: "community",
    author: "jo",
    installs: 3360,
    triggers: ["Read these invoices", "What did we pay in October?"],
    steps: ["Reads each invoice, scanned or not", "Pulls vendor, amount, date and tax", "Adds them to a sheet"],
    needs: ["Read email", "Read files in Google Drive"],
  },
  {
    id: "interviews",
    name: "Interview synthesis",
    description: "Finds the patterns across customer interviews",
    category: "Research",
    icon: UserMultiple02Icon,
    tone: "pink",
    source: "community",
    author: "nora",
    installs: 1980,
    triggers: ["What did customers say?", "Find the themes in these calls"],
    steps: ["Reads every transcript", "Groups quotes by theme", "Ranks themes by how often they come up"],
  },
  {
    id: "minutes",
    name: "Notes to tasks",
    description: "Turns any notes into tasks with owners and dates",
    category: "Writing",
    icon: Note01Icon,
    tone: "blue",
    source: "builtin",
    installs: 7600,
    triggers: ["Make tasks from these notes"],
    steps: ["Finds the actions in the notes", "Guesses owner and date, and asks when unsure", "Adds them to Tasks"],
  },
];

const defaultLabels = {
  skills: "Skills",
  installed: "Installed",
  discover: "Discover",
  search: "Search skills",
  newSkill: "New skill",
  install: "Install",
  installing: "Installing",
  done: "Installed",
  remove: "Remove",
  on: "On",
  off: "Off",
  turnOn: "Turn on",
  turnOff: "Turn off",
  builtin: "Built-in",
  yours: "Yours",
  community: "Community",
  thisWeek: "this week",
  runsWhen: "Steps in when you say",
  steps: "What it does",
  needs: "What it needs",
  usedIn: "Ran lately",
  notUsed: "Not used yet",
  permissions: "Permissions",
  noSkill: "Nothing open",
  noSkillText: "Pick a skill to see what it does and when it steps in.",
  noMatch: "No skill matches",
  noMatchText: "Try other words or another category.",
  emptyInstalled: "No skills yet",
  emptyInstalledText: "Describe what your agent should do, write it yourself or upload a SKILL.md.",
  emptyDiscover: "You have them all",
  emptyDiscoverText: "Every skill there is is already installed.",
  clear: "Clear search",
  all: "All",
  runs: "Runs",
  twoWeeksAgo: "2 weeks ago",
  today: "Today",
  categories: "Categories",
  discoverText: "Skills others use – add one and your agent can do it right away",
};

const TONES: Record<SkillTone, string> = {
  purple: "var(--agk-c-purple)",
  orange: "var(--agk-c-orange)",
  teal: "var(--agk-c-teal)",
  blue: "var(--agk-c-blue)",
  amber: "var(--agk-c-amber)",
  pink: "var(--agk-c-pink)",
  green: "var(--agk-c-green)",
};
const toneColor = (tone?: string) => (tone ? (TONES[tone as SkillTone] ?? tone) : TONES.blue);

const numberFormat = new Intl.NumberFormat("en");
const compactFormat = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const relativeFormat = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

/** "just now", "40 minutes ago", "2 hours ago", "yesterday" */
const ago = (at: number, now: number) => {
  const minutes = Math.max(0, Math.round((now - at) / 6e4));
  if (minutes < 1) return "just now";
  if (minutes < 60) return relativeFormat.format(-minutes, "minute");
  const hours = Math.round(minutes / 60);
  return hours < 24 ? relativeFormat.format(-hours, "hour") : relativeFormat.format(-Math.round(hours / 24), "day");
};

const sourceLabel = (skill: Skill, labels: SkillsLabels) =>
  skill.source === "builtin"
    ? labels.builtin
    : skill.source === "yours"
      ? labels.yours
      : skill.author
        ? `@${skill.author}`
        : labels.community;

const isTyping = (el: Element | null) =>
  !!el && (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || (el as HTMLElement).isContentEditable);

/** How long the install ring takes to fill (ms) */
const INSTALL_MS = 1400;

const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function AgentSkillsScreen({
  workspace = "Fieldwork",
  skills,
  defaultSelected = "voice",
  onInstall,
  onRemove,
  onToggle,
  onCreate,
  onSelect,
  labels: labelsProp,
  onNavigate,
  ...props
}: AgentSkillsScreenProps) {
  const labels = useMemo(() => ({ ...defaultLabels, ...labelsProp }), [labelsProp]);
  const [sample] = useState(() => sampleSkills());
  const source = skills ?? sample;
  const [list, setList] = useState(source);
  // A new skills prop replaces the list
  const [synced, setSynced] = useState(source);
  if (synced !== source) {
    setSynced(source);
    setList(source);
  }
  const [category, setCategory] = useState("all");
  /** The New skill dialog is open; it portals into the app root */
  const [creating, setCreating] = useState<Element | null>(null);
  const newRef = useRef<HTMLButtonElement>(null);
  const discoverRef = useRef<HTMLElement>(null);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(defaultSelected);
  const [installing, setInstalling] = useState<string[]>([]);
  const [fresh, setFresh] = useState<string | null>(null);
  const [now] = useState(() => Date.now());
  const [status, setStatus] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const announce = (text: string) => {
    setStatus("");
    window.setTimeout(() => setStatus(text), 30);
  };

  useEffect(() => {
    if (!fresh) return;
    const timer = window.setTimeout(() => setFresh(null), 1200);
    return () => window.clearTimeout(timer);
  }, [fresh]);

  const q = query.trim().toLowerCase();
  const matches = (s: Skill) =>
    !q || `${s.name} ${s.description} ${s.category} ${s.author ?? ""}`.toLowerCase().includes(q);
  const categories = ["all", ...new Set(list.map((s) => s.category))];
  const shown = (s: Skill) => matches(s) && (category === "all" || s.category === category);
  const installedList = list.filter((s) => s.installed && !installing.includes(s.id) && shown(s));
  const discoverList = list.filter((s) => (!s.installed || installing.includes(s.id)) && shown(s));
  const open = list.find((s) => s.id === selected) ?? null;

  const toggle = (id: string, on: boolean) => {
    const skill = list.find((s) => s.id === id);
    if (!skill) return;
    setList((all) => all.map((s) => (s.id === id ? { ...s, enabled: on } : s)));
    announce(`${skill.name}: ${on ? labels.on : labels.off}`);
    onToggle?.(id, on);
  };

  const install = async (id: string) => {
    const skill = list.find((s) => s.id === id);
    if (!skill || skill.installed || installing.includes(id)) return;
    setInstalling((ids) => [...ids, id]);
    announce(`${labels.installing} ${skill.name}`);
    const ring = new Promise((resolve) => window.setTimeout(resolve, INSTALL_MS));
    await Promise.all([ring, Promise.resolve(onInstall?.(id))]);
    setList((all) => all.map((s) => (s.id === id ? { ...s, installed: true, enabled: true, uses: 0 } : s)));
    announce(`${skill.name}: ${labels.done}`);
    window.setTimeout(() => {
      setInstalling((ids) => ids.filter((i) => i !== id));
      setFresh(id);
    }, 800);
  };

  const remove = (id: string) => {
    const skill = list.find((s) => s.id === id);
    if (!skill) return;
    setList((all) => all.map((s) => (s.id === id ? { ...s, installed: false, enabled: false } : s)));
    announce(`${skill.name}: removed`);
    onRemove?.(id);
  };

  const workArea = useWorkArea({
    tabs: [
      {
        id: "skill",
        title: open ? open.name : labels.skills,
        icon: open?.icon ?? AiMagicIcon,
        content: open ? (
          <SkillPanel
            key={open.id}
            skill={open}
            installing={installing.includes(open.id) && !open.installed}
            now={now}
            labels={labels}
            onToggle={(on) => toggle(open.id, on)}
            onInstall={() => install(open.id)}
            onRemove={() => remove(open.id)}
            onPermissions={() => onNavigate?.("Permissions")}
          />
        ) : (
          <div className="ui-agk-panel ui-agk-panel--empty">
            <EmptyState bare title={labels.noSkill} text={labels.noSkillText} />
          </div>
        ),
      },
    ],
    defaultTabs: ["skill"],
    newTab: false,
  });

  const openCreate = () => setCreating(rootRef.current?.closest(".ui-as-app") ?? null);

  const create = (skill: Skill) => {
    setList((all) => [...all.filter((s) => s.id !== skill.id), skill]);
    setCreating(null);
    setCategory("all");
    setQuery("");
    setFresh(skill.id);
    setSelected(skill.id);
    workArea.show("skill");
    announce(`${skill.name}: ${labels.done}`);
    onCreate?.(skill);
  };

  const browse = () => {
    setCreating(null);
    setCategory("all");
    setQuery("");
    window.setTimeout(() => {
      const section = discoverRef.current;
      section?.scrollIntoView({ block: "start", behavior: reducedMotion() ? "auto" : "smooth" });
      section?.querySelector<HTMLElement>("[data-skill]")?.focus({ preventScroll: true });
    }, 30);
  };

  const select = (id: string) => {
    setSelected(id);
    workArea.show("skill");
    onSelect?.(id);
  };

  const cards = () => [...(listRef.current?.querySelectorAll<HTMLElement>("[data-skill]") ?? [])];
  const step = (by: number) => {
    const all = cards();
    if (!all.length) return;
    const at = all.indexOf(document.activeElement as HTMLElement);
    (at < 0 ? (all.find((el) => el.dataset.skill === selected) ?? all[0]) : all[Math.min(all.length - 1, Math.max(0, at + by))])?.focus();
  };

  /* "/" focuses the search, J / K move between skills while focus is on the page (not in a field or the dialog) */
  const onWindowKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
    const active = document.activeElement;
    if (
      (active && active !== document.body && !rootRef.current?.contains(active)) ||
      isTyping(active) ||
      document.querySelector(".ui-agk-modal")
    )
      return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (key === "/") {
      e.preventDefault();
      searchRef.current?.focus();
      return;
    }
    if (key === "j" || key === "k") {
      e.preventDefault();
      step(key === "j" ? 1 : -1);
    }
  });
  useEffect(() => {
    const handler = (e: KeyboardEvent) => onWindowKey(e);
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const onListKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).dataset.skill === undefined) return;
    if (!["ArrowDown", "ArrowRight", "ArrowUp", "ArrowLeft"].includes(e.key)) return;
    e.preventDefault();
    step(e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : -1);
  };

  const newSkillLabel = (
    <>
      <Icon icon={Add01Icon} size={14} />
      <span>{labels.newSkill}</span>
    </>
  );

  return (
    <AppShell
      active="Skills"
      nav={skillsNav()}
      groups={skillsGroups}
      workspace={workspace}
      workspaceMeta="Pro · Personal"
      sideCards={false}
      workArea={workArea}
      panelTitle="Skill"
      panelWidth={{ default: 380, min: 300, max: 520 }}
      onNavigate={onNavigate}
      {...props}
    >
      <div ref={rootRef} className="ui-agk">
        <header className="ui-agk-head">
          <h1 className="ui-agk-title">{labels.skills}</h1>
          <label className="ui-agk-search">
            <Icon icon={Search01Icon} size={14} />
            <input
              ref={searchRef}
              type="search"
              value={query}
              placeholder={labels.search}
              aria-label={labels.search}
              aria-keyshortcuts="/"
              aria-controls="ui-agk-list"
              dir="auto"
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault();
                  if (query) setQuery("");
                  else e.currentTarget.blur();
                } else if (e.key === "ArrowDown") {
                  e.preventDefault();
                  cards()[0]?.focus();
                }
              }}
            />
          </label>
          <button
            ref={newRef}
            type="button"
            className="ui-agk-btn ui-agk-head__new"
            aria-label={labels.newSkill}
            aria-haspopup="dialog"
            onClick={openCreate}
          >
            {newSkillLabel}
          </button>
        </header>
        <div className="ui-agk-scroll">
          <div ref={listRef} id="ui-agk-list" className="ui-agk-body" onKeyDown={onListKey}>
            {categories.length > 2 && (
              <div
                className="ui-agk-chips"
                role="tablist"
                aria-label={labels.categories}
                onKeyDown={(e) => rovingKey(e, categories, category, setCategory)}
              >
                {categories.map((c) => (
                  <button
                    key={c}
                    type="button"
                    role="tab"
                    aria-selected={category === c}
                    tabIndex={category === c ? 0 : -1}
                    onClick={() => setCategory(c)}
                  >
                    {c === "all" ? labels.all : c}
                  </button>
                ))}
              </div>
            )}
            {installedList.length === 0 && discoverList.length === 0 ? (
              <div className="ui-agk-center">
                <EmptyState
                  bare
                  icon={q ? Search01Icon : AiMagicIcon}
                  title={q ? labels.noMatch : labels.emptyInstalled}
                  text={q ? labels.noMatchText : labels.emptyInstalledText}
                  action={
                    q ? (
                      <button type="button" className="ui-agk-btn" onClick={() => setQuery("")}>
                        {labels.clear}
                      </button>
                    ) : (
                      <button type="button" className="ui-agk-btn" onClick={openCreate}>
                        {newSkillLabel}
                      </button>
                    )
                  }
                />
              </div>
            ) : (
              <>
                <section className="ui-agk-sect" aria-label={labels.installed}>
                  <h2 className="ui-agk-shead">
                    {labels.installed}
                    <span key={installedList.length} className="ui-agk-shead__n ui-agk-num">
                      {installedList.length}
                    </span>
                  </h2>
                  {installedList.length ? (
                    <ul className="ui-agk-tiles">
                      {installedList.map((s) => (
                        <InstalledCard
                          key={s.id}
                          skill={s}
                          labels={labels}
                          selected={s.id === selected}
                          fresh={s.id === fresh}
                          onOpen={() => select(s.id)}
                          onToggle={(on) => toggle(s.id, on)}
                        />
                      ))}
                    </ul>
                  ) : (
                    <p className="ui-agk-note">{q ? labels.noMatch : labels.emptyInstalledText}</p>
                  )}
                </section>
                {discoverList.length > 0 && (
                  <section ref={discoverRef} className="ui-agk-sect ui-agk-sect--discover" aria-label={labels.discover}>
                    <h2 className="ui-agk-shead">
                      {labels.discover}
                      <span className="ui-agk-shead__n ui-agk-num">{discoverList.filter((s) => !s.installed).length}</span>
                    </h2>
                    <p className="ui-agk-shead__text">{labels.discoverText}</p>
                    <ul className="ui-agk-tiles">
                      {discoverList.map((s) => (
                        <DiscoverCard
                          key={s.id}
                          skill={s}
                          labels={labels}
                          selected={s.id === selected}
                          state={s.installed ? "done" : installing.includes(s.id) ? "installing" : "idle"}
                          onOpen={() => select(s.id)}
                          onInstall={() => install(s.id)}
                        />
                      ))}
                    </ul>
                  </section>
                )}
              </>
            )}
          </div>
        </div>
        {creating &&
          createPortal(
            <NewSkill
              categories={categories.filter((c) => c !== "all")}
              taken={list.map((s) => s.id)}
              onCreate={create}
              onBrowse={browse}
              onClose={() => {
                setCreating(null);
                newRef.current?.focus();
              }}
            />,
            creating,
          )}
        <p className="ui-agk-sr" role="status" aria-live="polite">
          {status}
        </p>
      </div>
    </AppShell>
  );
}

/* ── Parts ─────────────────────────────────────────────────────────────────────────────────────────────────────── */

function SkillMark({ skill, size = 24 }: { skill: Skill; size?: number }) {
  return (
    <span
      className="ui-agk-mark"
      style={{ "--agk-tone": toneColor(skill.tone), width: size, height: size } as CSSProperties}
      aria-hidden="true"
    >
      <Icon icon={skill.icon ?? AiMagicIcon} size={Math.round(size * 0.58)} />
    </span>
  );
}

/** Runs per day for the chart: the skill's own, or a stable sample around this week's uses */
function dailyRuns(skill: Skill) {
  if (skill.daily?.length) return skill.daily.slice(-14);
  const uses = skill.uses ?? 0;
  let seed = [...skill.id].reduce((h, c) => h * 31 + c.charCodeAt(0), 7) >>> 0;
  const random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  return Array.from({ length: 14 }, (_, i) =>
    uses ? Math.max(0, Math.round((uses / 7) * (i < 7 ? 0.7 : 1) * (0.35 + random() * 1.3))) : 0,
  );
}

function RunsChart({ skill, labels }: { skill: Skill; labels: SkillsLabels }) {
  const days = dailyRuns(skill);
  const half = Math.max(1, ...days) / 2;
  const magnitude = 10 ** Math.floor(Math.log10(half));
  const mid = Math.max(1, [1, 2, 5, 10].map((m) => m * magnitude).find((v) => v >= half) ?? half);
  const top = mid * 2;
  const week = days.slice(-7).reduce((sum, n) => sum + n, 0);
  const off = skill.enabled === false;
  if (!days.some(Boolean)) return null;
  return (
    <section className="ui-agk-section" aria-label={labels.runs}>
      <h3 className="ui-agk-label ui-agk-runs__head">
        {labels.runs}
        <span className="ui-agk-faint ui-agk-num">{`${numberFormat.format(skill.uses || week)}× ${labels.thisWeek}`}</span>
      </h3>
      <div
        className="ui-agk-chart"
        style={{ "--agk-tone": toneColor(skill.tone) } as CSSProperties}
        data-off={off || undefined}
        aria-hidden="true"
      >
        <div className="ui-agk-chart__y ui-agk-num">
          {[top, mid, 0].map((v) => (
            <span key={v}>{numberFormat.format(v)}</span>
          ))}
        </div>
        <div className="ui-agk-chart__plot">
          <i />
          <i />
          <i />
          <div className="ui-agk-runs">
            {days.map((n, i) => (
              <span
                key={i}
                data-now={i >= days.length - 7 || undefined}
                style={{ height: n ? `${Math.max(4, (n / top) * 100)}%` : "2px", animationDelay: `${i * 24}ms` }}
              />
            ))}
          </div>
        </div>
        <span />
        <div className="ui-agk-runs__axis">
          <span>{labels.twoWeeksAgo}</span>
          <span>{labels.today}</span>
        </div>
      </div>
    </section>
  );
}

function InstalledCard({
  skill,
  labels,
  selected,
  fresh,
  onOpen,
  onToggle,
}: {
  skill: Skill;
  labels: SkillsLabels;
  selected: boolean;
  fresh: boolean;
  onOpen: () => void;
  onToggle: (on: boolean) => void;
}) {
  const on = skill.enabled !== false;
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (fresh) ref.current?.scrollIntoView({ block: "nearest", behavior: reducedMotion() ? "auto" : "smooth" });
  }, [fresh]);
  return (
    <li
      ref={ref}
      className="ui-agk-card"
      data-selected={selected || undefined}
      data-off={!on || undefined}
      data-fresh={fresh || undefined}
    >
      <button
        type="button"
        className="ui-agk-card__main"
        data-skill={skill.id}
        aria-current={selected || undefined}
        aria-label={`${skill.name}: ${skill.description}. ${sourceLabel(skill, labels)}${skill.uses ? `, ${skill.uses}× ${labels.thisWeek}` : ""}${on ? "" : `, ${labels.off}`}`}
        onClick={onOpen}
      >
        <span className="ui-agk-card__top">
          <SkillMark skill={skill} size={20} />
          <span className="ui-agk-card__name" dir="auto" title={skill.name}>
            {skill.name}
          </span>
        </span>
        <span className="ui-agk-card__desc" dir="auto">
          {skill.description}
        </span>
        <span className="ui-agk-card__foot">
          <span className="ui-agk-chip" dir="auto">
            {sourceLabel(skill, labels)}
          </span>
        </span>
      </button>
      <span className="ui-agk-card__corner">
        <Switch on={on} label={`${skill.name}: ${on ? labels.turnOff : labels.turnOn}`} onChange={onToggle} />
      </span>
    </li>
  );
}

function Switch({ on, label, onChange }: { on: boolean; label: string; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      className="ui-agk-switch"
      onClick={() => onChange(!on)}
    >
      <span className="ui-agk-switch__knob" aria-hidden="true" />
    </button>
  );
}

type InstallState = "idle" | "installing" | "done";

function DiscoverCard({
  skill,
  labels,
  selected,
  state,
  onOpen,
  onInstall,
}: {
  skill: Skill;
  labels: SkillsLabels;
  selected: boolean;
  state: InstallState;
  onOpen: () => void;
  onInstall: () => void;
}) {
  return (
    <li className="ui-agk-card" data-selected={selected || undefined} data-state={state}>
      <button
        type="button"
        className="ui-agk-card__main"
        data-skill={skill.id}
        aria-label={`${skill.name}: ${skill.description}. ${sourceLabel(skill, labels)}`}
        onClick={onOpen}
      >
        <span className="ui-agk-card__top">
          <SkillMark skill={skill} size={20} />
          <span className="ui-agk-card__name" dir="auto" title={skill.name}>
            {skill.name}
          </span>
        </span>
        <span className="ui-agk-card__desc" dir="auto">
          {skill.description}
        </span>
        <span className="ui-agk-card__foot">
          <span className="ui-agk-chip" dir="auto">
            {sourceLabel(skill, labels)}
          </span>
          {skill.installs ? (
            <span className="ui-agk-card__count ui-agk-num">
              {compactFormat.format(skill.installs)} use it
            </span>
          ) : null}
        </span>
      </button>
      <span className="ui-agk-card__corner">
        <InstallButton state={state} labels={labels} name={skill.name} onInstall={onInstall} small />
      </span>
    </li>
  );
}

function InstallButton({
  state,
  labels,
  name,
  onInstall,
  wide,
  small,
}: {
  state: InstallState;
  labels: SkillsLabels;
  name: string;
  onInstall: () => void;
  wide?: boolean;
  small?: boolean;
}) {
  return (
    <button
      type="button"
      className="ui-agk-btn ui-agk-install"
      data-state={state}
      data-wide={wide || undefined}
      data-small={small || undefined}
      aria-label={
        state === "idle"
          ? `${labels.install} ${name}`
          : state === "installing"
            ? `${labels.installing} ${name}`
            : `${name}: ${labels.done}`
      }
      aria-disabled={state !== "idle" || undefined}
      title={small && state === "idle" ? `${labels.install} ${name}` : undefined}
      onClick={() => state === "idle" && onInstall()}
    >
      <span className="ui-agk-install__icon" aria-hidden="true">
        {state === "idle" ? (
          <Icon icon={small ? Add01Icon : Download04Icon} size={14} />
        ) : state === "installing" ? (
          <svg viewBox="0 0 16 16" width="14" height="14">
            <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeWidth="2" opacity="0.2" />
            <circle
              className="ui-agk-install__ring"
              cx="8"
              cy="8"
              r="6"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              pathLength={1}
              transform="rotate(-90 8 8)"
            />
          </svg>
        ) : (
          <Icon icon={Tick02Icon} size={14} />
        )}
      </span>
      <span key={state} className={small ? "ui-agk-sr" : "ui-agk-install__text"}>
        {state === "idle" ? labels.install : state === "installing" ? labels.installing : labels.done}
      </span>
    </button>
  );
}

/* ── New skill dialog ──────────────────────────────────────────────────────────────────────────────────────────── */

/** The agent's pixel mark; `busy` makes it pulse */
const PIXEL_DELAYS = [0, 120, 240, 120, 240, 360, 240, 360, 480];
function AgentMark({ busy }: { busy?: boolean }) {
  return (
    <span className="ui-agk-agent" data-busy={busy || undefined} aria-hidden="true">
      {[1, 0, 1, 1, 1, 1, 1, 0, 1].map((on, i) => (
        <i key={i} data-on={on ? "" : undefined} style={{ animationDelay: `${PIXEL_DELAYS[i]}ms` }} />
      ))}
    </span>
  );
}

const IDEAS = [
  "Summarise every sales call into the CRM",
  "Turn bug reports into issues with steps to reproduce",
  "Write LinkedIn posts in our voice",
];
const CATEGORY_ICONS: Record<string, HugeIcon> = {
  Writing: WriteIcon,
  Research: GlobalSearchIcon,
  Engineering: CodeIcon,
  Data: Table01Icon,
  Documents: Note01Icon,
};
const CATEGORY_TONES: Record<string, SkillTone> = {
  Writing: "pink",
  Research: "blue",
  Engineering: "green",
  Data: "teal",
  Documents: "orange",
};
const slug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "skill";
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** A short name from a description: the words after the first comma (when it leaves enough), minus filler words */
function nameFrom(words: string[]) {
  const filler = /^(in|into|for|with|to|from|on|at|by|every|each|and|that|so|our|my|the|a|an)$/i;
  const comma = words.findIndex((w) => /,$/.test(w));
  const rest = (comma >= 0 && comma < words.length - 2 ? words.slice(comma + 1) : words).map((w) =>
    w.replace(/[,;:]$/, ""),
  );
  let picked = rest.length > 2 ? rest.slice(1) : rest;
  while (picked.length > 1 && filler.test(picked[0])) picked = picked.slice(1);
  const stop = picked.findIndex((w, i) => i > 0 && filler.test(w));
  return capitalize((stop > 0 ? picked.slice(0, stop) : picked.slice(0, 4)).join(" ") || words.slice(0, 4).join(" "));
}

type Draft = { name: string; description: string; instructions: string; category: string; from?: string };

/** What the agent "writes" from a description */
function draftFrom(text: string, categories: string[]): Draft {
  const words = text
    .replace(/[.!?]+$/, "")
    .split(/\s+/)
    .filter(Boolean);
  const guess = /code|bug|pull request|deploy|issue/i.test(text)
    ? "Engineering"
    : /sheet|data|number|chart|crm/i.test(text)
      ? "Data"
      : /research|find|compare/i.test(text)
        ? "Research"
        : "Writing";
  return {
    name: nameFrom(words),
    description: capitalize(text.trim()),
    instructions: [
      "Reads what you share and finds what else it needs",
      `${capitalize(words.join(" "))}`,
      "Checks the result and asks you when something is unclear",
    ].join("\n"),
    category: categories.includes(guess) ? guess : (categories[0] ?? "Writing"),
  };
}

/** A draft from an uploaded SKILL.md: front matter name/description, else the first heading and paragraph */
function draftFromFile(file: File, text: string, categories: string[]): Draft {
  const front = /^---\n([\s\S]*?)\n---\n?/.exec(text);
  const field = (key: string) =>
    front &&
    RegExp(`^${key}:\\s*(.+)$`, "m")
      .exec(front[1])?.[1]
      .trim()
      .replace(/^["']|["']$/g, "");
  const body = front ? text.slice(front[0].length) : text;
  const heading = /^#\s+(.+)$/m.exec(body)?.[1];
  const paragraph = body
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .find((p) => p && !p.startsWith("#"));
  const fileName = file.name.replace(/\.(md|zip)$/i, "").replace(/[-_]+/g, " ");
  return {
    name: capitalize(field("name")?.replace(/[-_]+/g, " ") || heading || (fileName.toLowerCase() === "skill" ? "" : fileName)),
    description: field("description") || paragraph?.replace(/\s+/g, " ").slice(0, 200) || "",
    instructions: body.replace(/^#\s+.+$/m, "").trim(),
    category: categories[0] ?? "Writing",
    from: file.name,
  };
}

type Step = "choose" | "describe" | "writing" | "write" | "upload";

function NewSkill({
  categories,
  taken,
  onCreate,
  onBrowse,
  onClose,
}: {
  categories: string[];
  taken: string[];
  onCreate: (skill: Skill) => void;
  onBrowse: () => void;
  onClose: () => void;
}) {
  const [step, setStep] = useState<Step>("choose");
  const [prompt, setPrompt] = useState("");
  const blank = (): Draft => ({ name: "", description: "", instructions: "", category: categories[0] ?? "Writing" });
  const [draft, setDraft] = useState<Draft>(blank);
  const [over, setOver] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const timer = useRef(0);

  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => {
    boxRef.current?.querySelector<HTMLElement>("[data-first]")?.focus();
  }, [step]);

  const edit = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const write = () => {
    if (!prompt.trim()) return;
    setStep("writing");
    timer.current = window.setTimeout(() => {
      setDraft(draftFrom(prompt, categories));
      setStep("write");
    }, 1600);
  };
  const upload = async (file?: File) => {
    if (!file) return;
    const text = /\.md$/i.test(file.name) || file.type.startsWith("text") ? await file.text() : "";
    setDraft(draftFromFile(file, text, categories));
    setStep("write");
  };
  const ready = !!(draft.name.trim() && draft.description.trim());
  const create = () => {
    if (!ready) return;
    let id = slug(draft.name);
    for (let n = 2; taken.includes(id); n++) id = `${slug(draft.name)}-${n}`;
    const steps = draft.instructions
      .split("\n")
      .map((line) => line.replace(/^\s*([-*•]|\d+[.)])\s*/, "").trim())
      .filter((line) => line && !line.startsWith("#"))
      .slice(0, 8);
    onCreate({
      id,
      name: draft.name.trim(),
      description: draft.description.trim(),
      category: draft.category,
      icon: CATEGORY_ICONS[draft.category] ?? AiMagicIcon,
      tone: CATEGORY_TONES[draft.category] ?? "pink",
      source: "yours",
      version: "1.0",
      installed: true,
      enabled: true,
      uses: 0,
      steps: steps.length ? steps : undefined,
    });
  };
  const back =
    step === "choose" ? null : () => setStep(step === "write" && draft.from === undefined && prompt ? "describe" : "choose");

  const heads: Record<Step, [string, string]> = {
    choose: ["New skill", "Teach your agent something it can do again and again"],
    describe: ["Describe it", "Say what it should do – your agent writes the skill"],
    writing: ["Describe it", "Your agent is writing the skill"],
    write: [
      draft.from || prompt ? "Check the skill" : "Write it yourself",
      draft.from
        ? `From ${draft.from}`
        : prompt
          ? "Your agent wrote it – change anything you like"
          : "Name it, say when to use it and what to do",
    ],
    upload: ["Upload a file", "A SKILL.md – or a .zip with its files"],
  };
  const ways: { key: string; title: string; text: string; mark?: ReactNode; icon?: HugeIcon; go: () => void }[] = [
    {
      key: "describe",
      title: "Describe it",
      text: "Say what it should do – your agent writes it",
      mark: <AgentMark />,
      go: () => setStep("describe"),
    },
    {
      key: "write",
      title: "Write it yourself",
      text: "Name, when to use it and the steps",
      icon: WriteIcon,
      go: () => {
        setPrompt("");
        setDraft(blank());
        setStep("write");
      },
    },
    {
      key: "upload",
      title: "Upload a file",
      text: "A SKILL.md or a .zip with its files",
      icon: UploadIcon,
      go: () => {
        setPrompt("");
        setStep("upload");
      },
    },
    { key: "browse", title: "Browse skills", text: "Skills others use, ready to add", icon: Store01Icon, go: onBrowse },
  ];

  const onBoxKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      if (step === "describe") write();
      else if (step === "write") create();
    }
    if (e.key !== "Tab") return;
    const focusable = [
      ...e.currentTarget.querySelectorAll<HTMLElement>(
        "button:not(:disabled), input, textarea, [tabindex]:not([tabindex='-1'])",
      ),
    ].filter((el) => el.offsetParent !== null);
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last?.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first?.focus();
    }
  };

  const onDrop = (e: ReactDragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setOver(false);
    void upload(e.dataTransfer.files[0]);
  };

  return (
    <div className="ui-agk-modal" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={boxRef}
        className="ui-agk-modal__box"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ui-agk-new-title"
        aria-describedby="ui-agk-new-sub"
        onKeyDown={onBoxKey}
      >
        <header className="ui-agk-modal__head">
          {back ? (
            <button
              type="button"
              className="ui-agk-modal__icon-btn"
              aria-label="Back"
              onClick={back}
              disabled={step === "writing"}
            >
              <Icon icon={ArrowLeft01Icon} size={15} />
            </button>
          ) : null}
          <span className="ui-agk-modal__heading">
            <b id="ui-agk-new-title">{heads[step][0]}</b>
            <small id="ui-agk-new-sub">{heads[step][1]}</small>
          </span>
          <button type="button" className="ui-agk-modal__icon-btn" aria-label="Close" onClick={onClose}>
            <Icon icon={SidebarLeftIcon_r} size={15} />
          </button>
        </header>
        <div key={step} className="ui-agk-modal__body">
          {step === "choose" && (
            <ul
              className="ui-agk-ways"
              onKeyDown={(e) => {
                if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
                e.preventDefault();
                const all = [...e.currentTarget.querySelectorAll<HTMLElement>(".ui-agk-way")];
                all[(all.indexOf(document.activeElement as HTMLElement) + (e.key === "ArrowDown" ? 1 : all.length - 1)) % all.length]?.focus();
              }}
            >
              {ways.map((way, i) => (
                <li key={way.key}>
                  <button type="button" className="ui-agk-way" data-first={i === 0 || undefined} onClick={way.go}>
                    <span className="ui-agk-way__icon" aria-hidden="true">
                      {way.mark ?? (way.icon && <Icon icon={way.icon} size={16} />)}
                    </span>
                    <span className="ui-agk-way__text">
                      <b>{way.title}</b>
                      <small>{way.text}</small>
                    </span>
                    <Icon icon={ArrowRight01Icon} size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {step === "describe" && (
            <div className="ui-agk-form">
              <label className="ui-agk-field">
                <span>What should your agent be able to do?</span>
                <textarea
                  data-first
                  rows={4}
                  value={prompt}
                  placeholder="e.g. Every Friday, collect what shipped and write a short update for the team"
                  dir="auto"
                  onChange={(e) => setPrompt(e.target.value)}
                />
              </label>
              <div className="ui-agk-ideas" aria-label="Ideas">
                {IDEAS.map((idea) => (
                  <button key={idea} type="button" onClick={() => setPrompt(idea)}>
                    {idea}
                  </button>
                ))}
              </div>
            </div>
          )}
          {step === "writing" && (
            <div className="ui-agk-writing" role="status">
              <AgentMark busy />
              <span>Writing the skill…</span>
            </div>
          )}
          {step === "upload" && (
            <label
              className="ui-agk-drop"
              data-over={over || undefined}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(true);
              }}
              onDragLeave={() => setOver(false)}
              onDrop={onDrop}
            >
              <input
                data-first
                type="file"
                accept=".md,.zip,text/markdown,application/zip"
                className="ui-agk-drop__input"
                onChange={(e) => void upload(e.target.files?.[0])}
              />
              <span className="ui-agk-drop__icon" aria-hidden="true">
                <Icon icon={UploadIcon} size={18} />
              </span>
              <b>Drop a SKILL.md here</b>
              <small>or click to choose a file · .md or .zip</small>
            </label>
          )}
          {step === "write" && (
            <div className="ui-agk-form">
              <label className="ui-agk-field">
                <span>Name</span>
                <input
                  data-first
                  value={draft.name}
                  placeholder="Weekly status report"
                  maxLength={60}
                  dir="auto"
                  onChange={(e) => edit({ name: e.target.value })}
                />
              </label>
              <label className="ui-agk-field">
                <span>When to use it</span>
                <textarea
                  rows={2}
                  value={draft.description}
                  placeholder="When I ask for an update on what happened this week"
                  maxLength={200}
                  dir="auto"
                  onChange={(e) => edit({ description: e.target.value })}
                />
              </label>
              <label className="ui-agk-field">
                <span>
                  Instructions <em>one step per line</em>
                </span>
                <textarea
                  rows={5}
                  value={draft.instructions}
                  placeholder={"Collect merged work and closed tasks\nGroup it by project\nPut what needs an answer first"}
                  dir="auto"
                  onChange={(e) => edit({ instructions: e.target.value })}
                />
              </label>
              <div className="ui-agk-field">
                <span id="ui-agk-new-cat">Category</span>
                <div className="ui-agk-chips ui-agk-chips--form" role="radiogroup" aria-labelledby="ui-agk-new-cat">
                  {categories.map((c) => (
                    <button
                      key={c}
                      type="button"
                      role="radio"
                      aria-checked={draft.category === c}
                      onClick={() => edit({ category: c })}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
        {(step === "describe" || step === "write") && (
          <footer className="ui-agk-modal__foot">
            <button type="button" className="ui-agk-modal__cancel" onClick={onClose}>
              Cancel
            </button>
            {step === "describe" ? (
              <button type="button" className="ui-agk-modal__go" disabled={!prompt.trim()} onClick={write}>
                Write the skill
              </button>
            ) : (
              <button type="button" className="ui-agk-modal__go" disabled={!ready} onClick={create}>
                Create skill
              </button>
            )}
          </footer>
        )}
      </div>
    </div>
  );
}

/* ── Work area panel ───────────────────────────────────────────────────────────────────────────────────────────── */

function SkillPanel({
  skill,
  installing,
  now,
  labels,
  onToggle,
  onInstall,
  onRemove,
  onPermissions,
}: {
  skill: Skill;
  installing: boolean;
  now: number;
  labels: SkillsLabels;
  onToggle: (on: boolean) => void;
  onInstall: () => void;
  onRemove: () => void;
  onPermissions: () => void;
}) {
  const on = skill.enabled !== false;
  return (
    <div className="ui-agk-panel" aria-label={skill.name}>
      <div className="ui-agk-panel__head">
        <SkillMark skill={skill} size={40} />
        <span className="ui-agk-panel__titles">
          <h2 className="ui-agk-panel__title" dir="auto">
            {skill.name}
          </h2>
          <span className="ui-agk-panel__sub ui-agk-num" dir="auto">
            {sourceLabel(skill, labels)}
            {skill.version ? ` · v${skill.version}` : ""}
            {skill.installs ? ` · ${compactFormat.format(skill.installs)} use it` : ""}
          </span>
        </span>
      </div>
      <p className="ui-agk-panel__desc" dir="auto">
        {skill.description}
      </p>
      <div className="ui-agk-panel__acts">
        {skill.installed ? (
          <>
            <button type="button" className="ui-agk-btn" onClick={() => onToggle(!on)}>
              <span className="ui-agk-dot" data-on={on || undefined} aria-hidden="true" />
              <span>{on ? labels.turnOff : labels.turnOn}</span>
            </button>
            {skill.source !== "builtin" && (
              <button type="button" className="ui-agk-btn ui-agk-btn--quiet" onClick={onRemove}>
                <Icon icon={Delete02Icon} size={14} />
                <span>{labels.remove}</span>
              </button>
            )}
          </>
        ) : (
          <InstallButton
            state={installing ? "installing" : "idle"}
            labels={labels}
            name={skill.name}
            onInstall={onInstall}
            wide
          />
        )}
      </div>
      {skill.installed && <RunsChart skill={skill} labels={labels} />}
      {skill.triggers?.length ? (
        <section className="ui-agk-section" aria-label={labels.runsWhen}>
          <h3 className="ui-agk-label">{labels.runsWhen}</h3>
          <ul className="ui-agk-triggers">
            {skill.triggers.map((t) => (
              <li key={t} dir="auto">
                “{t}”
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {skill.steps?.length ? (
        <section className="ui-agk-section" aria-label={labels.steps}>
          <h3 className="ui-agk-label">{labels.steps}</h3>
          <ol className="ui-agk-steps">
            {skill.steps.map((s, i) => (
              <li key={s}>
                <span className="ui-agk-steps__n ui-agk-num" aria-hidden="true">
                  {i + 1}
                </span>
                <span dir="auto">{s}</span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}
      {skill.needs?.length ? (
        <section className="ui-agk-section" aria-label={labels.needs}>
          <h3 className="ui-agk-label">{labels.needs}</h3>
          <div className="ui-agk-needs">
            {skill.needs.map((need) => (
              <span key={need} className="ui-agk-need" dir="auto">
                <Icon icon={Shield01Icon} size={12} />
                {need}
              </span>
            ))}
            <button type="button" className="ui-agk-link" onClick={onPermissions}>
              {labels.permissions}
              <Icon icon={ArrowRight01Icon} size={12} />
            </button>
          </div>
        </section>
      ) : null}
      {skill.installed && (
        <section className="ui-agk-section" aria-label={labels.usedIn}>
          <h3 className="ui-agk-label">{labels.usedIn}</h3>
          {skill.usedIn?.length ? (
            <ul className="ui-agk-used">
              {skill.usedIn.map((u) => (
                <li key={u.task + u.at}>
                  <span className="ui-agk-used__task" dir="auto" title={u.task}>
                    {u.task}
                  </span>
                  <span className="ui-agk-faint">{ago(u.at, now)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="ui-agk-note">{labels.notUsed}</p>
          )}
        </section>
      )}
    </div>
  );
}
