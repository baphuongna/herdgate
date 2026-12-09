/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "./index.css";

import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Button } from "../../components/button";
import { Switch } from "../../components/switch";
import { TextArea } from "../../components/text-area";
import { TextField } from "../../components/text-field";
import {
  AppShell,
  ArrowUp01Icon,
  ChatsIcon,
  CheckListIcon,
  CreditCardIcon,
  EmptyState,
  FilterIcon,
  Icon,
  Loading,
  ShellMenu,
  Skeleton,
  UserIcon,
  useToast,
  type AppShellProps,
  type HugeIcon,
  type ShellNavGroup,
  type ShellNavItem,
} from "../app-shell";
import { ArrowDown01Icon, Link01Icon, PlusSignIcon, SidebarLeftIcon_r, SortingAZ01Icon } from "../app-shell/icons";
import { CheckmarkCircle02Icon } from "../agent-chat/icons";
import { ArrowUp02Icon, InboxIcon, Notification03Icon } from "../agent-chat-rail/icons";
import {
  Attachment01Icon,
  Bug01Icon,
  DragDropVerticalIcon,
  Layers01Icon,
  Mail01Icon,
  MaximizeScreenIcon,
  MinimizeScreenIcon,
  ProjectIcon,
  StarIcon,
  Tag01Icon,
} from "./icons";

/*
 * Issues / Kanban – a board of issues in priority columns inside the App Shell: drag cards between and within
 * columns (a line shows where it lands), filter columns, sort cards, switch Board / List, scope All · Open ·
 * Completed, and "New task" opens a Create task dialog. A card (click, Enter or Space) opens the issue in place –
 * title and description you edit inline, sub-issues, activity with comments, and a Details card whose menus change
 * status, priority (its column), assignee, labels and project; ↑ ↓ step through the issues, Escape goes back.
 * `loading` shows skeleton cards, `empty` the "No tasks yet" state.
 */

export type KanbanTone = "low" | "medium" | "high" | "done";
export type KanbanStatus = "review" | "attention" | "progress" | "fixed";
/** A column; tone picks its priority mark (done shows a check) */
export type KanbanColumn = { id: string; label: string; tone: KanbanTone };
export type KanbanCard = {
  /** Its number makes the issue id: k7 → #107 */
  id: string;
  column: string;
  title: string;
  description?: string;
  status?: KanbanStatus;
  comments?: number;
  attachments?: number;
  assignee?: string;
  labels?: string[];
  project?: string;
};

export type KanbanScreenProps = Omit<AppShellProps, "children"> & {
  columns?: KanbanColumn[];
  cards?: KanbanCard[];
  /** Skeleton cards in every column */
  loading?: boolean;
  /** No cards: the "No tasks yet" state */
  empty?: boolean;
};

const NAV: ShellNavItem[] = [
  { label: "Inbox", icon: InboxIcon, count: 3 },
  { label: "Activity", icon: Notification03Icon, count: 2 },
  { label: "My issues", icon: UserIcon },
  { label: "Board", icon: Layers01Icon },
  { label: "Projects", icon: ProjectIcon },
];
const GROUPS: ShellNavGroup[] = [
  {
    label: "Problems",
    items: [
      { label: "Password reset emails failing", icon: Mail01Icon },
      { label: "Payments failing for some users", icon: CreditCardIcon },
      { label: "Dashboard loads slowly", icon: Bug01Icon },
    ],
  },
];

export const sampleColumns: KanbanColumn[] = [
  { id: "low", label: "Low priority", tone: "low" },
  { id: "medium", label: "Medium priority", tone: "medium" },
  { id: "high", label: "High priority", tone: "high" },
  { id: "done", label: "Completed", tone: "done" },
];
export const sampleCards: KanbanCard[] = [
  { id: "k1", column: "low", title: "Reset password flow issue", description: "Users who signed up with Google but later added a password can't reset it.", status: "review", comments: 32, attachments: 1 },
  { id: "k2", column: "low", title: "Avatar upload ignores crop", description: "The cropped area is shown in the editor, but the full image is saved.", status: "progress", comments: 8, attachments: 2 },
  { id: "k3", column: "low", title: "Export settings to CSV", description: "Admins want to download the workspace settings as a CSV for their audits.", status: "progress", comments: 6, attachments: 1 },
  { id: "k4", column: "medium", title: "Session tokens expire too early", description: "Sessions end after 20 minutes instead of the expected 24 hours, so people sign in again and again.", status: "attention", comments: 32, attachments: 1 },
  { id: "k5", column: "medium", title: "Broken password reset link", description: "Reset emails go out, but the magic link opens a 404 page.", status: "review", comments: 32, attachments: 1 },
  { id: "k6", column: "medium", title: "Slow dashboard load", description: "The analytics dashboard takes 6–8 seconds to render.", status: "review", comments: 14, attachments: 1 },
  { id: "k7", column: "high", title: "Checkout fails on Safari", description: "Customers on Safari 17 can't complete a purchase in the checkout flow.", status: "attention", comments: 32, attachments: 1 },
  { id: "k8", column: "high", title: "Video calls drop after 10 minutes", description: "Calls with more than four people end without a warning after about ten minutes.", status: "attention", comments: 18, attachments: 2 },
  { id: "k9", column: "high", title: "Webhook retries pile up", description: "Failed deliveries retry every second instead of backing off, and the queue keeps growing.", status: "review", comments: 9, attachments: 1 },
  { id: "k10", column: "done", title: "WebSocket disconnects", description: "Live updates stopped after the connection idled for a minute.", status: "fixed", comments: 32 },
  { id: "k11", column: "done", title: "Mobile app crash on login", description: "Order creation failed now and then, leaving people with lost carts.", status: "fixed", comments: 32 },
];

const PEOPLE = ["Mara Klein", "Jonas Weber", "Lea Braun", "Tom Fischer"];
const LABELS = ["Bug", "Auth", "Billing", "Performance", "Mobile", "Web"];
const PROJECTS = ["Q3 Reliability", "Checkout revamp", "Onboarding"];
const STATUS_LABEL: Record<KanbanStatus, string> = {
  review: "Ready for review",
  attention: "Needs attention",
  progress: "In progress",
  fixed: "Fixed",
};
const STATUSES = Object.keys(STATUS_LABEL) as KanbanStatus[];

type SortMode = "Manual" | "Title" | "Most comments";
const SORTS: SortMode[] = ["Manual", "Title", "Most comments"];
const SORT_ICON: Record<SortMode, HugeIcon> = { Manual: DragDropVerticalIcon, Title: SortingAZ01Icon, "Most comments": ChatsIcon };
type Scope = "all" | "open" | "done";
const SCOPES: [Scope, string][] = [
  ["all", "All tasks"],
  ["open", "Open"],
  ["done", "Completed"],
];

/** Priority bars (one to three lit) or, for a done column, a check */
const PriorityMark = ({ tone }: { tone: KanbanTone }) =>
  tone === "done" ? (
    <svg className="ui-kbn-mark ui-kbn-mark--done" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ) : (
    <svg className="ui-kbn-mark" data-tone={tone} viewBox="0 0 16 16" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <rect key={i} x={2.5 + i * 4} y={10 - i * 3} width="3" height={3.5 + i * 3} rx="1" data-on={i < { low: 1, medium: 2, high: 3 }[tone] || undefined} />
      ))}
    </svg>
  );

const StatusMark = ({ status }: { status: KanbanStatus }) =>
  status === "attention" ? (
    <svg className="ui-kbn-status" data-status={status} viewBox="0 0 14 14" aria-hidden="true">
      <path d="M7 2.2 12.4 11.4H1.6Z" fill="currentColor" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  ) : (
    <svg className="ui-kbn-status" data-status={status} viewBox="0 0 14 14" aria-hidden="true">
      {status === "fixed" ? (
        <circle cx="7" cy="7" r="3.5" fill="currentColor" />
      ) : (
        <>
          <circle cx="7" cy="7" r="5.4" fill="none" stroke="currentColor" strokeWidth="1.5" opacity="0.3" />
          <path d={status === "review" ? "M7 3.4A3.6 3.6 0 0 1 7 10.6Z" : "M7 3.4A3.6 3.6 0 0 1 10.6 7H7Z"} fill="currentColor" />
        </>
      )}
    </svg>
  );

/** Arrow keys, Home and End move between a group's buttons and pick the one they land on */
const roveAndPick = (event: KeyboardEvent<HTMLElement>) => {
  if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
  const buttons = [...event.currentTarget.querySelectorAll("button")];
  const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
  const next =
    event.key === "Home"
      ? 0
      : event.key === "End"
        ? buttons.length - 1
        : (index + (event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 1) + buttons.length) % buttons.length;
  event.preventDefault();
  buttons[next]?.focus();
  buttons[next]?.click();
};

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const formatCount = (n: number) => (Math.abs(n) >= 1e3 ? compact.format(n) : String(n));

/** Enter or Space on the element itself (not a child) activates it */
const activateKey = (event: KeyboardEvent<HTMLElement>, run: () => void) => {
  if (event.target !== event.currentTarget || (event.key !== "Enter" && event.key !== " ")) return;
  event.preventDefault();
  run();
};

/** Keeps Tab inside the dialog */
const trapTab = (event: KeyboardEvent<HTMLElement>) => {
  if (event.key !== "Tab") return;
  const items = [
    ...event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), input:not([type="hidden"]), textarea, [tabindex]:not([tabindex="-1"])'),
  ].filter((el) => el.offsetParent !== null || el.matches(".ui-swc__input"));
  if (!items.length) return;
  const first = items[0];
  const last = items[items.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
};

/** A skeleton bar centred in a line of the given height */
const SkelLine = ({ width, height = 10, line = 20, className }: { width: number | string; height?: number; line?: number; className?: string }) => (
  <span className={className ? `ui-kbn-skel-line ${className}` : "ui-kbn-skel-line"} style={{ height: line }}>
    <Skeleton width={width} height={height} />
  </span>
);

/** Title widths of the skeleton cards, per column */
const SKEL_WIDTHS = [
  [168, 132, 150],
  [184, 144, 120],
  [140, 176, 156],
  [150, 172],
];

const SkelCard = ({ tone, w }: { tone: KanbanTone; w: number }) => (
  <article className="ui-kbn-card" data-skel="">
    <b className="ui-kbn-card__title">
      <PriorityMark tone={tone} />
      <SkelLine width={w} />
    </b>
    <span className="ui-kbn-skel-text">
      <SkelLine width="92%" height={9} line={19} />
      <SkelLine width={w - 40} height={9} line={19} />
    </span>
    <span className="ui-kbn-card__foot">
      <span className="ui-kbn-card__state">
        <Skeleton width={13} height={13} radius="50%" />
        <SkelLine width={88} height={8} line={24} />
      </span>
      <SkelLine width={56} height={8} line={24} />
    </span>
  </article>
);

const cardNumber = (card: { id: string }) => Number(card.id.replace(/\D/g, "")) || 0;
/** k7 → "#107" */
const issueId = (card: { id: string }) => `#${100 + cardNumber(card)}`;
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => Array.from(part)[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
const Avatar = ({ name }: { name: string }) => (
  <span className="ui-kbn-avatar" aria-hidden="true">
    {initials(name)}
  </span>
);

const cardStyle = (i: number) => ({ "--i": i }) as CSSProperties;

type MenuTrigger = (props: { open: boolean; toggle: () => void }) => ReactNode;

export function KanbanScreen({ columns = sampleColumns, cards: initialCards = sampleCards, loading, empty, ...shell }: KanbanScreenProps) {
  const isEmpty = !!empty && !loading;
  const [cards, setCards] = useState<KanbanCard[]>(() => (isEmpty ? [] : initialCards));
  const [wasEmpty, setWasEmpty] = useState(isEmpty);
  if (wasEmpty !== isEmpty) {
    setWasEmpty(isEmpty);
    setCards(isEmpty ? [] : initialCards);
  }
  const [view, setView] = useState<"board" | "list">("board");
  const [sort, setSort] = useState<SortMode>("Manual");
  const [hidden, setHidden] = useState<string[]>([]);
  const [favorite, setFavorite] = useState(false);
  const [dragging, setDragging] = useState<string | null>(null);
  const [dropAt, setDropAt] = useState<{ column: string; before: string | null } | null>(null);
  const [toast, showToast] = useToast();
  const [openId, setOpenId] = useState<string | null>(null);
  const [scope, setScope] = useState<Scope>("all");
  /** The Create task dialog: the column it starts in and the app root it portals into */
  const [creating, setCreating] = useState<{ column: string; host: Element } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const nextNumber = useRef(Math.max(0, ...initialCards.map(cardNumber)) + 1);

  const create = (card: Omit<KanbanCard, "id">) => {
    const id = `k${nextNumber.current++}`;
    setCards((list) => [...list, { ...card, id }]);
    showToast(`${issueId({ id })} created`);
  };
  const openCreate = (column: string) => {
    const host = rootRef.current?.closest(".ui-as-app");
    if (host) setCreating({ column, host });
  };

  const openCard = loading ? undefined : cards.find((card) => card.id === openId);

  // Opening an issue focuses it; closing it focuses its card again
  const lastOpen = useRef<string | null>(null);
  useEffect(() => {
    const previous = lastOpen.current;
    lastOpen.current = openId;
    const root = rootRef.current;
    if (!root) return;
    if (openId && !previous) root.querySelector<HTMLElement>(".ui-kbn-issue")?.focus({ preventScroll: true });
    if (!openId && previous) root.querySelector<HTMLElement>(`[data-card="${previous}"]`)?.focus();
  }, [openId]);

  // Escape closes the issue unless a menu or the dialog is open
  useEffect(() => {
    if (!openId) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || document.querySelector(".ui-as-popover, .ui-kbn-modal")) return;
      setOpenId(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [openId]);

  const patch = (id: string, change: Partial<KanbanCard>) => setCards((list) => list.map((card) => (card.id === id ? { ...card, ...change } : card)));
  const sorted = (list: KanbanCard[]) =>
    sort === "Title"
      ? [...list].sort((a, b) => a.title.localeCompare(b.title))
      : sort === "Most comments"
        ? [...list].sort((a, b) => (b.comments ?? 0) - (a.comments ?? 0))
        : list;
  const inColumn = (column: string) => sorted(cards.filter((card) => card.column === column));
  const shown = columns.filter(
    (column) => !hidden.includes(column.id) && (scope === "all" || (scope === "done" ? column.tone === "done" : column.tone !== "done")),
  );

  const move = (column: string, drop: string | null) => {
    if (!dragging) return;
    /* Dropped on (the upper half of) the dragged card itself: it stays put, i.e. goes before the card after it */
    let before = drop;
    if (before === dragging) {
      const list = inColumn(column);
      before = list[list.findIndex((c) => c.id === dragging) + 1]?.id ?? null;
    }
    setCards((list) => {
      const card = list.find((c) => c.id === dragging);
      if (!card) return list;
      const rest = list.filter((c) => c.id !== dragging);
      const at = before ? rest.findIndex((c) => c.id === before) : rest.length;
      rest.splice(at < 0 ? rest.length : at, 0, { ...card, column });
      return rest;
    });
    const target = columns.find((c) => c.id === column);
    const card = cards.find((c) => c.id === dragging);
    if (target && card && card.column !== column) showToast(`Moved to ${target.label}`);
  };
  const endDrag = () => {
    setDragging(null);
    setDropAt(null);
  };
  /** Over a card: the drop line goes above it, or above the next card when the pointer is in its lower half */
  const overCard = (event: DragEvent<HTMLElement>, column: string, card: KanbanCard) => {
    if (!dragging) return;
    event.preventDefault();
    event.stopPropagation();
    const box = event.currentTarget.getBoundingClientRect();
    const list = inColumn(column);
    const before = event.clientY > box.top + box.height / 2 ? (list[list.findIndex((c) => c.id === card.id) + 1]?.id ?? null) : card.id;
    if (dropAt?.column !== column || dropAt.before !== before) setDropAt({ column, before });
  };

  const foot = (card: KanbanCard) => (
    <span className="ui-kbn-card__foot">
      {card.status && (
        <span className="ui-kbn-card__state">
          <StatusMark status={card.status} />
          <span>{STATUS_LABEL[card.status]}</span>
        </span>
      )}
      <span className="ui-kbn-card__counts">
        {card.comments !== undefined && (
          <span title={`${card.comments.toLocaleString("en-US")} ${card.comments === 1 ? "comment" : "comments"}`}>
            <Icon icon={ChatsIcon} size={13} />
            {formatCount(card.comments)}
          </span>
        )}
        {card.attachments !== undefined && (
          <span title={`${card.attachments.toLocaleString("en-US")} ${card.attachments === 1 ? "attachment" : "attachments"}`}>
            <Icon icon={Attachment01Icon} size={13} />
            {formatCount(card.attachments)}
          </span>
        )}
      </span>
    </span>
  );

  const renderCard = (card: KanbanCard, column: KanbanColumn, i: number) => (
    <Fragment key={card.id}>
      {dropAt?.column === column.id && dropAt.before === card.id && dragging !== card.id && <span className="ui-kbn-drop" aria-hidden="true" />}
      <article
        className="ui-kbn-card ui-as-rise"
        style={cardStyle(i)}
        data-dragging={dragging === card.id || undefined}
        draggable
        tabIndex={0}
        role="button"
        data-card={card.id}
        aria-label={card.title}
        onDragStart={(event) => {
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("text/plain", card.title);
          window.setTimeout(() => setDragging(card.id));
        }}
        onDragOver={(event) => overCard(event, column.id, card)}
        onDragEnd={endDrag}
        onClick={() => setOpenId(card.id)}
        onKeyDown={(event) => activateKey(event, () => setOpenId(card.id))}
      >
        <b className="ui-kbn-card__title">
          <PriorityMark tone={column.tone} />
          <span title={card.title}>{card.title}</span>
        </b>
        <p className="ui-kbn-card__text" data-empty={!card.description || undefined} title={card.description || undefined}>
          {card.description || "No description"}
        </p>
        {foot(card)}
      </article>
    </Fragment>
  );

  const tools = () => {
    if (openCard) {
      /* Step through the cards on the board (shown columns); an issue moved out of them counts among all columns */
      const visible = shown.flatMap((column) => inColumn(column.id));
      const order = visible.some((card) => card.id === openCard.id) ? visible : columns.flatMap((column) => inColumn(column.id));
      const at = order.findIndex((card) => card.id === openCard.id);
      return (
        <span className="ui-kbn__tools">
          <span className="ui-kbn__pos">
            {at + 1} / {order.length}
          </span>
          <button type="button" className="ui-as-icon-btn" aria-label="Previous issue" disabled={at <= 0} onClick={() => setOpenId(order[at - 1].id)}>
            <Icon icon={ArrowUp01Icon} size={15} />
          </button>
          <button
            type="button"
            className="ui-as-icon-btn"
            aria-label="Next issue"
            disabled={at >= order.length - 1}
            onClick={() => setOpenId(order[at + 1].id)}
          >
            <Icon icon={ArrowDown01Icon} size={15} />
          </button>
          <button type="button" className="ui-as-icon-btn" aria-label="Close issue" onClick={() => setOpenId(null)}>
            <Icon icon={SidebarLeftIcon_r} size={15} />
          </button>
        </span>
      );
    }
    const filterTrigger: MenuTrigger = ({ open, toggle }) => (
      <button type="button" className="ui-kbn__tool" aria-expanded={open} data-active={hidden.length > 0 || undefined} onClick={toggle}>
        <Icon icon={FilterIcon} size={15} />
        Filter
        {hidden.length > 0 && <span className="ui-kbn__badge">{hidden.length}</span>}
      </button>
    );
    const sortTrigger: MenuTrigger = ({ open, toggle }) => (
      <button type="button" className="ui-kbn__tool" aria-expanded={open} onClick={toggle}>
        <Icon icon={SortingAZ01Icon} size={15} />
        Sort by
        <Icon icon={ArrowDown01Icon} size={14} />
      </button>
    );
    return (
      <span className="ui-kbn__tools">
        <ShellMenu
          align="end"
          title="Show columns"
          className="ui-kbn__menu"
          items={columns.map((column) => ({
            label: column.label,
            logo: <PriorityMark tone={column.tone} />,
            checked: !hidden.includes(column.id),
            onSelect: () => setHidden((ids) => (ids.includes(column.id) ? ids.filter((id) => id !== column.id) : [...ids, column.id])),
          }))}
          trigger={filterTrigger}
        />
        <ShellMenu
          align="end"
          title="Sort cards"
          className="ui-kbn__menu"
          items={SORTS.map((mode) => ({ label: mode, icon: SORT_ICON[mode], checked: mode === sort, onSelect: () => setSort(mode) }))}
          trigger={sortTrigger}
        />
        <span className="ui-kbn__seg" role="radiogroup" aria-label="View" onKeyDown={roveAndPick}>
          {(["board", "list"] as const).map((v) => (
            <button key={v} type="button" role="radio" aria-checked={view === v} tabIndex={view === v ? 0 : -1} onClick={() => setView(v)}>
              {v === "board" ? "Board" : "List"}
            </button>
          ))}
        </span>
      </span>
    );
  };

  const firstColumn = () => shown[0]?.id ?? columns[0]?.id ?? "";

  const body = () => {
    if (openCard) return <IssueDetail key={openCard.id} card={openCard} columns={columns} onChange={(change) => patch(openCard.id, change)} showToast={showToast} />;
    if (!loading && cards.length === 0)
      return (
        <div className="ui-kbn__none">
          <EmptyState
            icon={CheckListIcon}
            title="No tasks yet"
            text="Issues and tasks show up here in their columns – add the first one to get started."
            action={
              <Button variant="secondary" size="sm" icon={<Icon icon={PlusSignIcon} size={15} />} onClick={() => openCreate(firstColumn())}>
                New task
              </Button>
            }
          />
        </div>
      );
    if (view === "board")
      return (
        <div key="board" className="ui-kbn__board">
          {shown.map((column, ci) => {
            const list = inColumn(column.id);
            return (
              <section
                key={column.id}
                className="ui-kbn-col ui-as-rise"
                style={cardStyle(ci)}
                aria-label={column.label}
                data-over={(dragging && dropAt?.column === column.id) || undefined}
                onDragOver={(event) => {
                  if (!dragging) return;
                  event.preventDefault();
                  if (dropAt?.column !== column.id || dropAt.before !== null) setDropAt({ column: column.id, before: null });
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  if (dropAt) move(dropAt.column, dropAt.before);
                  endDrag();
                }}
              >
                <header className="ui-kbn-col__head">
                  <PriorityMark tone={column.tone} />
                  <span className="ui-kbn-col__label" title={column.label}>
                    {column.label}
                  </span>
                  {!loading && <span className="ui-kbn-col__count">{list.length}</span>}
                </header>
                {loading ? (
                  <Loading label={`Loading ${column.label}`} className="ui-kbn-col__cards">
                    {SKEL_WIDTHS[ci % SKEL_WIDTHS.length].map((w, i) => (
                      <SkelCard key={i} tone={column.tone} w={w} />
                    ))}
                  </Loading>
                ) : (
                  <div className="ui-kbn-col__cards">
                    {list.length === 0 && !dragging && <p className="ui-kbn-col__empty">No issues</p>}
                    {list.map((card, i) => renderCard(card, column, i))}
                    {dropAt?.column === column.id && dropAt.before === null && dragging && <span className="ui-kbn-drop" aria-hidden="true" />}
                    {!dragging && (
                      <button type="button" className="ui-kbn-col__add" aria-label={`New task in ${column.label}`} onClick={() => openCreate(column.id)}>
                        <Icon icon={PlusSignIcon} size={15} />
                      </button>
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      );
    return (
      <div key="list" className="ui-kbn__list">
        {shown.map((column, ci) => {
          const list = inColumn(column.id);
          return (
            <section key={column.id} className="ui-kbn-group" aria-label={column.label}>
              <header className="ui-kbn-group__head">
                <PriorityMark tone={column.tone} />
                <span className="ui-kbn-group__label" title={column.label}>
                  {column.label}
                </span>
                {!loading && <span className="ui-kbn-col__count">{list.length}</span>}
              </header>
              {loading && (
                <Loading label={`Loading ${column.label}`} className="ui-kbn-skel-rows">
                  {SKEL_WIDTHS[ci % SKEL_WIDTHS.length].map((w, i) => (
                    <div key={i} className="ui-kbn-row" data-skel="">
                      <SkelLine className="ui-kbn-row__id" width={28} height={8} line={16} />
                      <SkelLine className="ui-kbn-skel-title" width={w} />
                      <SkelLine className="ui-kbn-row__text" width={`${[72, 58, 66][i % 3]}%`} />
                      <span className="ui-kbn-row__end">
                        <span className="ui-kbn-card__foot">
                          <span className="ui-kbn-card__state">
                            <Skeleton width={13} height={13} radius="50%" />
                            <SkelLine width={88} height={8} line={24} />
                          </span>
                          <SkelLine className="ui-kbn-skel-counts" width={56} height={8} line={24} />
                        </span>
                      </span>
                    </div>
                  ))}
                </Loading>
              )}
              {!loading && list.length === 0 && <p className="ui-kbn-col__empty">No issues</p>}
              {!loading &&
                list.map((card, i) => (
                  <div
                    key={card.id}
                    className="ui-kbn-row ui-as-rise"
                    style={cardStyle(i)}
                    tabIndex={0}
                    role="button"
                    data-card={card.id}
                    onClick={() => setOpenId(card.id)}
                    onKeyDown={(event) => activateKey(event, () => setOpenId(card.id))}
                  >
                    <span className="ui-kbn-row__id">{issueId(card)}</span>
                    <b className="ui-kbn-row__title" title={card.title}>
                      {card.title}
                    </b>
                    {card.description && (
                      <span className="ui-kbn-row__text" title={card.description}>
                        {card.description}
                      </span>
                    )}
                    <span className="ui-kbn-row__end">{foot(card)}</span>
                  </div>
                ))}
            </section>
          );
        })}
      </div>
    );
  };

  return (
    <AppShell active="Board" nav={NAV} groups={GROUPS} {...shell}>
      <div ref={rootRef} className="ui-kbn">
        <header className="ui-kbn__bar">
          <span className="ui-kbn__path">
            <span>Inbox</span>
            <i>/</i>
            {openCard ? (
              <>
                <button type="button" className="ui-kbn__crumb" onClick={() => setOpenId(null)}>
                  Overview
                </button>
                <i>/</i>
                <b className="ui-kbn__crumb-issue" title={openCard.title}>
                  <span>{issueId(openCard)}</span> {openCard.title}
                </b>
              </>
            ) : (
              <b>Overview</b>
            )}
            <button
              type="button"
              className="ui-as-icon-btn ui-kbn__star"
              aria-label={favorite ? "Remove from favorites" : "Add to favorites"}
              aria-pressed={favorite}
              onClick={() => setFavorite((on) => !on)}
            >
              <Icon icon={StarIcon} size={15} />
            </button>
          </span>
          {tools()}
        </header>
        {!openCard && (
          <div className="ui-kbn__toolbar">
            <span className="ui-kbn__scopes" role="tablist" aria-label="Issues" onKeyDown={roveAndPick}>
              {SCOPES.map(([id, label]) => (
                <button key={id} type="button" role="tab" aria-selected={scope === id} tabIndex={scope === id ? 0 : -1} onClick={() => setScope(id)}>
                  {label}
                  {!loading && (
                    <span>
                      {id === "all"
                        ? cards.length
                        : cards.filter((card) => (columns.find((c) => c.id === card.column)?.tone === "done") === (id === "done")).length}
                    </span>
                  )}
                </button>
              ))}
            </span>
            <button type="button" className="ui-kbn__new" onClick={() => openCreate(firstColumn())}>
              <Icon icon={PlusSignIcon} size={14} />
              New task
            </button>
          </div>
        )}
        {body()}
      </div>
      {creating &&
        createPortal(<CreateTask columns={columns} column={creating.column} onCreate={create} onClose={() => setCreating(null)} />, creating.host)}
      {toast}
    </AppShell>
  );
}

/** The Create task dialog: title, description, and status, priority, assignee, labels and project on the side */
function CreateTask({
  columns,
  column,
  onCreate,
  onClose,
}: {
  columns: KanbanColumn[];
  column: string;
  onCreate: (card: Omit<KanbanCard, "id">) => void;
  onClose: () => void;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<KanbanStatus>("progress");
  const [columnId, setColumnId] = useState(column);
  const [assignee, setAssignee] = useState<string>();
  const [labels, setLabels] = useState<string[]>([]);
  const [project, setProject] = useState<string>();
  const [another, setAnother] = useState(false);
  const [wide, setWide] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const target = columns.find((c) => c.id === columnId) ?? columns[0];
  const [returnFocus] = useState(() => (typeof document === "undefined" ? null : (document.activeElement as HTMLElement | null)));

  useEffect(() => {
    titleRef.current?.focus();
    return () => returnFocus?.focus?.();
  }, [returnFocus]);
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape" && !document.querySelector(".ui-kbn-modal .ui-as-popover")) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const submit = () => {
    const text = title.trim();
    if (!text) return titleRef.current?.focus();
    onCreate({ column: columnId, title: text, description: description.trim() || undefined, status, comments: 0, assignee, labels, project });
    if (!another) return onClose();
    setTitle("");
    setDescription("");
    titleRef.current?.focus();
  };
  const row = (label: string, control: ReactNode) => (
    <div className="ui-kbn-create__row">
      <span>{label}</span>
      {control}
    </div>
  );

  return (
    <div className="ui-kbn-modal" onPointerDown={(event) => event.target === event.currentTarget && onClose()}>
      <div
        className="ui-kbn-modal__box"
        data-wide={wide || undefined}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ui-kbn-create-title"
        onKeyDown={(event) => {
          trapTab(event);
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
            event.preventDefault();
            submit();
          }
        }}
      >
        <header className="ui-kbn-modal__head">
          <span className="ui-kbn-modal__icon" aria-hidden="true">
            <Icon icon={PlusSignIcon} size={15} />
          </span>
          <span className="ui-kbn-modal__heading">
            <b id="ui-kbn-create-title">Create task</b>
            <small>Goes to the {target.label.toLowerCase()} column</small>
          </span>
          <button type="button" className="ui-as-icon-btn" aria-label={wide ? "Smaller window" : "Bigger window"} onClick={() => setWide((on) => !on)}>
            <Icon icon={wide ? MinimizeScreenIcon : MaximizeScreenIcon} size={15} />
          </button>
          <button type="button" className="ui-as-icon-btn" aria-label="Close" onClick={onClose}>
            <Icon icon={SidebarLeftIcon_r} size={15} />
          </button>
        </header>
        <div className="ui-kbn-create">
          <div className="ui-kbn-create__main">
            <TextField
              ref={titleRef}
              className="ui-kbn-create__field"
              inputClassName="ui-kbn-create__title"
              label="Title"
              size="lg"
              value={title}
              placeholder="What needs to happen?"
              autoFocus
              onChange={(event) => setTitle(event.target.value)}
            />
            <TextArea
              className="ui-kbn-create__field"
              label="Description"
              minRows={wide ? 12 : 5}
              maxRows={wide ? 24 : 12}
              value={description}
              placeholder="Add details, steps or links…"
              onChange={(event) => setDescription(event.target.value)}
            />
            <button type="button" className="ui-kbn__tool ui-kbn-create__attach">
              <Icon icon={Attachment01Icon} size={15} />
              Attach files
            </button>
          </div>
          <div className="ui-kbn-create__side" aria-label="Details">
            {row(
              "Status",
              <ShellMenu
                align="end"
                items={STATUSES.map((s) => ({ label: STATUS_LABEL[s], logo: <StatusMark status={s} />, checked: s === status, onSelect: () => setStatus(s) }))}
                trigger={({ open, toggle }) => (
                  <button type="button" className="ui-kbn-props__value" aria-expanded={open} onClick={toggle}>
                    <StatusMark status={status} />
                    {STATUS_LABEL[status]}
                  </button>
                )}
              />,
            )}
            {row(
              "Priority",
              <ShellMenu
                align="end"
                items={columns.map((c) => ({ label: c.label, logo: <PriorityMark tone={c.tone} />, checked: c.id === columnId, onSelect: () => setColumnId(c.id) }))}
                trigger={({ open, toggle }) => (
                  <button type="button" className="ui-kbn-props__value" aria-expanded={open} title={target.label} onClick={toggle}>
                    <PriorityMark tone={target.tone} />
                    <span className="ui-kbn-create__clip">{target.label}</span>
                  </button>
                )}
              />,
            )}
            {row(
              "Assignee",
              <ShellMenu
                align="end"
                items={PEOPLE.map((name) => ({
                  label: name,
                  logo: <Avatar name={name} />,
                  checked: name === assignee,
                  onSelect: () => setAssignee(name === assignee ? undefined : name),
                }))}
                trigger={({ open, toggle }) => (
                  <button type="button" className="ui-kbn-props__value" aria-expanded={open} data-empty={!assignee || undefined} onClick={toggle}>
                    {assignee ? <Avatar name={assignee} /> : <Icon icon={UserIcon} size={14} />}
                    <span className="ui-kbn-create__clip">{assignee ?? "Nobody"}</span>
                  </button>
                )}
              />,
            )}
            {row(
              "Labels",
              <ShellMenu
                align="end"
                title="Labels"
                items={LABELS.map((label) => ({
                  label,
                  icon: Tag01Icon,
                  checked: labels.includes(label),
                  onSelect: () => setLabels((list) => (list.includes(label) ? list.filter((l) => l !== label) : [...list, label])),
                }))}
                trigger={({ open, toggle }) => (
                  <button type="button" className="ui-kbn-props__value" aria-expanded={open} data-empty={!labels.length || undefined} onClick={toggle}>
                    <Icon icon={Tag01Icon} size={14} />
                    <span className="ui-kbn-create__clip">{labels.length ? labels.join(", ") : "None"}</span>
                  </button>
                )}
              />,
            )}
            {row(
              "Project",
              <ShellMenu
                align="end"
                items={PROJECTS.map((name) => ({
                  label: name,
                  icon: ProjectIcon,
                  checked: name === project,
                  onSelect: () => setProject(name === project ? undefined : name),
                }))}
                trigger={({ open, toggle }) => (
                  <button type="button" className="ui-kbn-props__value" aria-expanded={open} data-empty={!project || undefined} onClick={toggle}>
                    <Icon icon={ProjectIcon} size={14} />
                    <span className="ui-kbn-create__clip">{project ?? "None"}</span>
                  </button>
                )}
              />,
            )}
          </div>
        </div>
        <footer className="ui-kbn-modal__foot">
          <Switch className="ui-kbn-switch" size="sm" label="Create another" checked={another} onChange={(event) => setAnother(event.target.checked)} />
          <button type="button" className="ui-kbn-modal__cancel" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="ui-kbn-modal__create" onClick={submit}>
            Create task<kbd>⌘↵</kbd>
          </button>
        </footer>
      </div>
    </div>
  );
}

type SubIssue = { id: number; title: string; done: boolean };
type LogEntry = { id: number; who: string; text: string; when: string; comment?: boolean };

/** An issue opened in place of the board: editable title and description, sub-issues, activity and a Details card */
function IssueDetail({
  card,
  columns,
  onChange,
  showToast,
}: {
  card: KanbanCard;
  columns: KanbanColumn[];
  onChange: (change: Partial<KanbanCard>) => void;
  showToast: (text: string) => void;
}) {
  const n = cardNumber(card);
  const column = columns.find((c) => c.id === card.column) ?? columns[0];
  const assignee = card.assignee ?? PEOPLE[n % PEOPLE.length];
  const labels = card.labels ?? [LABELS[n % LABELS.length]];
  const project = card.project ?? PROJECTS[n % PROJECTS.length];
  const [subs, setSubs] = useState<SubIssue[]>(() =>
    card.description
      ? [
          { id: 1, title: "Reproduce it on staging", done: true },
          { id: 2, title: "Write a fix and a test", done: false },
        ]
      : [],
  );
  const [addingSub, setAddingSub] = useState(false);
  const [reply, setReply] = useState("");
  const [subscribed, setSubscribed] = useState(true);
  const [log, setLog] = useState<LogEntry[]>(() => [
    { id: 1, who: assignee, text: "created the issue", when: "3 days ago" },
    { id: 2, who: "Tom Fischer", text: `set the priority to ${column.label.toLowerCase()}`, when: "2 days ago" },
    ...(card.comments ? [{ id: 3, who: "Lea Braun", text: "I can reproduce it on staging – the logs are attached.", when: "Yesterday", comment: true }] : []),
  ]);
  /** Ids for added sub-issues and log entries (upstream uses Date.now()) */
  const nextId = useRef(100);
  const logEvent = (text: string) => setLog((list) => [...list, { id: nextId.current++, who: "Alex Morgan", text, when: "Just now" }]);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const titleRef = useRef<HTMLTextAreaElement>(null);
  // Both textareas grow with their text
  useLayoutEffect(() => {
    for (const el of [textRef.current, titleRef.current]) {
      if (!el) continue;
      el.style.height = "0px";
      el.style.height = `${el.scrollHeight}px`;
    }
  }, [card.description, card.title]);
  const send = () => {
    const text = reply.trim();
    if (!text) return;
    setLog((list) => [...list, { id: nextId.current++, who: "Alex Morgan", text, when: "Just now", comment: true }]);
    setReply("");
  };
  const done = subs.filter((s) => s.done).length;

  return (
    <div className="ui-kbn-issue" tabIndex={-1} aria-label={`Issue ${issueId(card)}`}>
      <div className="ui-kbn-issue__main ui-as-rise">
        <textarea
          ref={titleRef}
          className="ui-kbn-issue__title"
          value={card.title}
          aria-label="Title"
          rows={1}
          onChange={(event) => onChange({ title: event.target.value.replace(/\n/g, " ") })}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              event.currentTarget.blur();
            }
          }}
        />
        <textarea
          ref={textRef}
          className="ui-kbn-issue__text"
          value={card.description ?? ""}
          placeholder="Add a description…"
          aria-label="Description"
          rows={1}
          onChange={(event) => onChange({ description: event.target.value })}
        />
        <span className="ui-kbn-issue__actions">
          <button type="button" className="ui-kbn__tool" onClick={() => showToast("Attach a file – open your picker here")}>
            <Icon icon={Attachment01Icon} size={15} />
            Attach
          </button>
          <button
            type="button"
            className="ui-kbn__tool"
            onClick={() => {
              // Upstream says "Link copied" even when the write fails; only claim it once the clipboard took it
              const failed = () => showToast("Link not copied – clipboard unavailable");
              const write = navigator.clipboard?.writeText(`${location.origin}/issues/${issueId(card).slice(1)}`);
              if (!write) return failed();
              write.then(() => showToast("Link copied"), failed);
            }}
          >
            <Icon icon={Link01Icon} size={15} />
            Copy link
          </button>
        </span>
        <section className="ui-kbn-issue__section" aria-label="Sub-issues">
          <header className="ui-kbn-issue__head">
            Sub-issues
            {subs.length > 0 && (
              <span className="ui-kbn-col__count">
                {done}/{subs.length}
              </span>
            )}
          </header>
          {subs.map((sub) => (
            <label key={sub.id} className="ui-kbn-sub" data-done={sub.done || undefined}>
              <input type="checkbox" checked={sub.done} onChange={() => setSubs((list) => list.map((s) => (s.id === sub.id ? { ...s, done: !s.done } : s)))} />
              <span className="ui-kbn-sub__ring" aria-hidden="true">
                <Icon icon={CheckmarkCircle02Icon} size={16} />
              </span>
              {sub.title}
            </label>
          ))}
          {addingSub ? (
            <input
              className="ui-kbn-sub__new"
              autoFocus
              placeholder="Name the sub-issue and press Enter"
              aria-label="New sub-issue"
              onBlur={() => setAddingSub(false)}
              onKeyDown={(event) => {
                const text = event.currentTarget.value.trim();
                if (event.key === "Enter" && text) {
                  setSubs((list) => [...list, { id: nextId.current++, title: text, done: false }]);
                  event.currentTarget.value = "";
                }
                if (event.key === "Escape") {
                  event.preventDefault();
                  setAddingSub(false);
                }
              }}
            />
          ) : (
            <button type="button" className="ui-kbn-issue__add" onClick={() => setAddingSub(true)}>
              <Icon icon={PlusSignIcon} size={14} />
              Add sub-issue
            </button>
          )}
        </section>
        <section className="ui-kbn-issue__section" aria-label="Activity">
          <header className="ui-kbn-issue__head">
            Activity
            <button type="button" className="ui-kbn-issue__sub" aria-pressed={subscribed} onClick={() => setSubscribed((on) => !on)}>
              {subscribed ? "Unsubscribe" : "Subscribe"}
            </button>
          </header>
          <ol className="ui-kbn-log">
            {log.map((entry) =>
              entry.comment ? (
                <li key={entry.id} className="ui-kbn-log__comment">
                  <span className="ui-kbn-log__who">
                    <Avatar name={entry.who} />
                    <b>{entry.who}</b>
                    <span>{entry.when}</span>
                  </span>
                  <p>{entry.text}</p>
                </li>
              ) : (
                <li key={entry.id} className="ui-kbn-log__event">
                  <Avatar name={entry.who} />
                  <span>
                    <b>{entry.who}</b> {entry.text} · {entry.when}
                  </span>
                </li>
              ),
            )}
          </ol>
          <div className="ui-kbn-reply">
            <textarea
              value={reply}
              placeholder="Leave a comment…"
              aria-label="Comment"
              rows={2}
              onChange={(event) => setReply(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                  event.preventDefault();
                  send();
                }
              }}
            />
            <span className="ui-kbn-reply__bar">
              <button type="button" className="ui-as-icon-btn" aria-label="Attach a file" onClick={() => showToast("Attach a file – open your picker here")}>
                <Icon icon={Attachment01Icon} size={15} />
              </button>
              <button type="button" className="ui-kbn-reply__send" aria-label="Send comment" disabled={!reply.trim()} onClick={send}>
                <Icon icon={ArrowUp02Icon} size={15} />
              </button>
            </span>
          </div>
        </section>
      </div>
      <aside className="ui-kbn-props ui-as-rise" style={cardStyle(1)} aria-label="Details">
        <span className="ui-kbn-props__title">Details</span>
        <dl>
          <div>
            <dt>Status</dt>
            <dd>
              <ShellMenu
                align="end"
                items={STATUSES.map((s) => ({
                  label: STATUS_LABEL[s],
                  logo: <StatusMark status={s} />,
                  checked: s === card.status,
                  onSelect: () => {
                    onChange({ status: s });
                    logEvent(`changed the status to ${STATUS_LABEL[s].toLowerCase()}`);
                  },
                }))}
                trigger={({ open, toggle }) => (
                  <button type="button" className="ui-kbn-props__value" aria-expanded={open} onClick={toggle}>
                    {card.status ? <StatusMark status={card.status} /> : null}
                    {card.status ? STATUS_LABEL[card.status] : "Set status"}
                  </button>
                )}
              />
            </dd>
          </div>
          <div>
            <dt>Priority</dt>
            <dd>
              <ShellMenu
                align="end"
                items={columns.map((c) => ({
                  label: c.label,
                  logo: <PriorityMark tone={c.tone} />,
                  checked: c.id === card.column,
                  onSelect: () => {
                    onChange({ column: c.id });
                    logEvent(`moved it to ${c.label.toLowerCase()}`);
                  },
                }))}
                trigger={({ open, toggle }) => (
                  <button type="button" className="ui-kbn-props__value" aria-expanded={open} title={column.label} onClick={toggle}>
                    <PriorityMark tone={column.tone} />
                    <span className="ui-kbn-create__clip">{column.label}</span>
                  </button>
                )}
              />
            </dd>
          </div>
          <div>
            <dt>Assignee</dt>
            <dd>
              <ShellMenu
                align="end"
                items={PEOPLE.map((name) => ({
                  label: name,
                  logo: <Avatar name={name} />,
                  checked: name === assignee,
                  onSelect: () => {
                    onChange({ assignee: name });
                    logEvent(`assigned it to ${name}`);
                  },
                }))}
                trigger={({ open, toggle }) => (
                  <button type="button" className="ui-kbn-props__value" aria-expanded={open} title={assignee} onClick={toggle}>
                    <Avatar name={assignee} />
                    <span className="ui-kbn-create__clip">{assignee}</span>
                  </button>
                )}
              />
            </dd>
          </div>
          <div>
            <dt>Labels</dt>
            <dd className="ui-kbn-props__labels">
              {labels.map((label) => (
                <span key={label} className="ui-kbn-label" title={label}>
                  {label}
                </span>
              ))}
              <ShellMenu
                align="end"
                title="Labels"
                items={LABELS.map((label) => ({
                  label,
                  icon: Tag01Icon,
                  checked: labels.includes(label),
                  onSelect: () => onChange({ labels: labels.includes(label) ? labels.filter((l) => l !== label) : [...labels, label] }),
                }))}
                trigger={({ open, toggle }) => (
                  <button type="button" className="ui-as-icon-btn ui-kbn-props__plus" aria-label="Edit labels" aria-expanded={open} onClick={toggle}>
                    <Icon icon={PlusSignIcon} size={13} />
                  </button>
                )}
              />
            </dd>
          </div>
          <div>
            <dt>Project</dt>
            <dd>
              <ShellMenu
                align="end"
                items={PROJECTS.map((name) => ({ label: name, icon: ProjectIcon, checked: name === project, onSelect: () => onChange({ project: name }) }))}
                trigger={({ open, toggle }) => (
                  <button type="button" className="ui-kbn-props__value" aria-expanded={open} title={project} onClick={toggle}>
                    <Icon icon={ProjectIcon} size={14} />
                    <span className="ui-kbn-create__clip">{project}</span>
                  </button>
                )}
              />
            </dd>
          </div>
        </dl>
        <span className="ui-kbn-props__meta">{issueId(card)} · created 3 days ago</span>
      </aside>
    </div>
  );
}
