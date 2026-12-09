import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  BellOff,
  Bot,
  ChevronsDownUp,
  ChevronsUpDown,
  Columns2,
  Edit3,
  Ellipsis,
  FolderTree,
  GitBranch,
  Layers,
  LocateFixed,
  Lock,
  Maximize2,
  Pin,
  Plus,
  RefreshCw,
  Rows2,
  Search,
  Terminal as TerminalIcon,
  Trash2,
  Unlock,
  X as XIcon,
} from "lucide-react";
import { Badge } from "@tavrix/components/badge/index";
import "@tavrix/components/badge/index.css";
import { Button } from "@tavrix/components/button/index";
import "@tavrix/components/button/index.css";
import { ContextMenu, type ContextMenuItem } from "@tavrix/components/context-menu/index";
import "@tavrix/components/context-menu/index.css";
import { AlertDialog, Dialog } from "@tavrix/components/dialog/index";
import "@tavrix/components/dialog/index.css";
import { DropdownMenu, type DropdownMenuItem } from "@tavrix/components/dropdown-menu/index";
import "@tavrix/components/dropdown-menu/index.css";
import { EmptyState } from "@tavrix/components/empty-state/index";
import "@tavrix/components/empty-state/index.css";
import { IconButton } from "@tavrix/components/icon-button/index";
import "@tavrix/components/icon-button/index.css";
import { ScrollArea } from "@tavrix/components/scroll-area/index";
import "@tavrix/components/scroll-area/index.css";
import { Skeleton } from "@tavrix/components/skeleton/index";
import "@tavrix/components/skeleton/index.css";
import { TextField } from "@tavrix/components/text-field/index";
import "@tavrix/components/text-field/index.css";
import { TreeView, type TreeNode as CatalogTreeNode } from "@tavrix/components/tree-view/index";
import "@tavrix/components/tree-view/index.css";
import { SectionHeader } from "@/components/kit";
import { displayTitle, type TabSummary, type Terminal, type TerminalMeta, type TreeNode, type WorkspaceSummary } from "@/lib/model";
import { normalizeText } from "@/lib/text";
import { paneLabel } from "@/lib/client/pane-label";
import { paneName } from "@/components/explorer/labels";
import { MoreSpaces } from "@/components/explorer/MoreSpaces";
import {
  closeCascadeOf,
  isOnlyTabOfSpace,
  limitSpaces,
  orderSpaces,
  paneToSelectAfterClose,
  paneToSelectAfterClosingTab,
  paneToSelectAfterClosingSpace,
  type ClosablePane,
  type CloseCascade,
  type TabRef,
} from "@/lib/client/explorer-model";
import { useT, type MessageKey, type Translator } from "@/lib/i18n";
import { NewTerminalDialog } from "@/components/NewTerminalDialog";
import type { NewKind } from "@/lib/client/new-defaults";
import { samePane, useHost, useSecondary, useSession } from "@/lib/client/hosts";
import { type SessionState, type PaneMoveOutcome } from "@/lib/client/session";
import { paneText } from "@/lib/client/workbench-reads";
import { backendOnline, opAvailable } from "@/components/workbench/availability";
import { branchOf, moveKey } from "@/components/workbench/s5";
import { PREFS, branchesOn, followFocusOn, windowNameOf } from "@/components/workbench/s5Prefs";
import { forgetWorktrees, subscribeWorktrees, worktreesFor, worktreesSnapshot } from "@/components/workbench/worktreeCache";
import { setPref } from "@/lib/client/prefs";
import { LANE_WORD_KEY } from "@/lib/client/pane-lane";
import { groupByRepository, splitBackground } from "@/components/workbench/treeMarks";
import "@/styles/s5.css";

type TreeFilter = "all" | "working" | "blocked" | "hc" | "tui";
type TreeMode = "sessions" | "layout";

/**
 * Herdr's own sidebar grammar (herdr `ui/status.rs`): the state leads the row as one glyph – ◉ a wait,
 * ● working or done, ○ idle, · a shell – and the parent's glyph is the loudest state under it. The word
 * is the glyph's name for assistive tech and its hover title.
 */
type PaneState = "blocked" | "stale" | "working" | "done" | "idle" | "unknown";
const STATE_GLYPH: Record<PaneState, { glyph: string; tone: string }> = {
  blocked: { glyph: "◉", tone: "warning" },
  stale: { glyph: "○", tone: "muted" },
  working: { glyph: "●", tone: "info" },
  done: { glyph: "●", tone: "success" },
  idle: { glyph: "○", tone: "neutral" },
  unknown: { glyph: "·", tone: "faint" },
};
const STATE_RANK: Record<PaneState, number> = { blocked: 0, working: 1, done: 2, idle: 3, stale: 4, unknown: 5 };

function paneState(terminal: Terminal, waiting: ReadonlySet<string>): PaneState {
  const state = terminal.status?.state;
  if (state === "blocked") return waiting.has(terminal.key) ? "blocked" : "stale";
  if (state === "working" || state === "done" || state === "idle") return state;
  return "unknown";
}

/** The state words are labels (glyph name for AT and hover), so they are the lane table's words (§9.1, D05):
 *  "xong việc" and "rảnh" read apart; a pane with no reported state is named below, never called "rảnh". */
const STATE_TEXT: Partial<Record<PaneState, MessageKey>> = {
  blocked: LANE_WORD_KEY.waiting,
  working: LANE_WORD_KEY.running,
  done: LANE_WORD_KEY.done,
  idle: LANE_WORD_KEY.idle,
};

function stateText(state: PaneState, t: Translator["t"], terminal?: Terminal, inventory?: SessionState["inventory"]): string {
  if (state === "stale" && inventory && terminal) {
    return inventory[terminal.backend] === "revalidating" ? t("pane.state.rechecking") : inventory[terminal.backend] === "pending" ? t("pane.state.syncing") : t("pane.state.unavailable");
  }
  const key = STATE_TEXT[state];
  return key ? t(key) : state;
}

function StateGlyph({ state, text, agent = false }: { state: PaneState; text: string; agent?: boolean }) {
  const { glyph, tone } = STATE_GLYPH[state];
  // Một shell không báo trạng thái: icon terminal (hoặc robot nếu là agent) thay cho dấu "·" vô nghĩa.
  if (state === "unknown") {
    const Icon = agent ? Bot : TerminalIcon;
    return (
      <span className="hv-x-glyph" data-state={state} data-tone={tone} role="img" aria-label={text} title={text}>
        <Icon className="size-3.5" aria-hidden="true" />
      </span>
    );
  }
  return (
    <span className="hv-x-glyph" data-state={state} data-tone={tone} role="img" aria-label={text} title={text}>
      {glyph}
    </span>
  );
}

/**
 * Herdr đánh số Space (1, 2, 3…) ở đầu dòng; ở đây con số mang luôn màu của trạng thái to nhất bên
 * trong — một ô vàng là có pane đang chờ bạn, ô xanh "thở" là đang chạy.
 */
function SpaceBadge({ n, label, state, text }: { n: number | null; label: string; state: PaneState; text: string }) {
  const { tone } = STATE_GLYPH[state];
  const mark = n !== null ? String(n) : (Array.from(label.trim())[0] ?? "·").toLocaleUpperCase();
  return (
    <span className="hv-x-space" data-state={state} data-tone={tone} role="img" aria-label={text} title={text}>
      {mark}
    </span>
  );
}

/** The loudest state under a branch (a Space or a backend): any wait beats any work beats the rest. */
function aggregateOf(states: readonly PaneState[]): PaneState {
  let best: PaneState = "unknown";
  for (const state of states) if (STATE_RANK[state] < STATE_RANK[best]) best = state;
  return best;
}

/** A row's ⋯: the same menu a right-click opens, for a pointer with no right button. */
function RowMenu({ label, buildItems }: { label: string; buildItems: (opener: HTMLElement) => ContextMenuItem[] }) {
  const [items, setItems] = useState<DropdownMenuItem[]>([]);
  const { t } = useT();
  const actionsFor = t("explorer.actionsFor", { label });
  return (
    <DropdownMenu
      align="end"
      aria-label={actionsFor}
      items={items}
      menuClassName="hv-menu"
      trigger={({ triggerProps }) => (
        <button
          {...triggerProps}
          type="button"
          className="hv-x-more"
          aria-label={actionsFor}
          // Keyboard users reach the same menu from the focused row with ⇧F10 / the Menu key, so the
          // button is not a second stop per row.
          tabIndex={-1}
          onClick={(event) => {
            event.stopPropagation();
            setItems(buildItems(event.currentTarget) as DropdownMenuItem[]);
            triggerProps.onClick(event);
          }}
        >
          <Ellipsis className="size-3.5" aria-hidden="true" />
        </button>
      )}
    />
  );
}

const PinIcon = Pin;

/** Embedded under a Machine row, the rail's own scroll area scrolls; standalone, the tree does. */
function ScrollBody({ embedded, children }: { embedded: boolean; children: ReactNode }) {
  return embedded ? <>{children}</> : <ScrollArea className="min-h-0 flex-1">{children}</ScrollArea>;
}

/** How many panes under a tab carry a device mute (C15); 0 draws nothing. */
function mutedPanes(kids: readonly CatalogTreeNode[], muted: readonly string[]): number {
  const marks = new Set(muted);
  return kids.filter((kid) => marks.has(kid.id)).length;
}

/** The branch line a Herdr workspace row carries in S5 (D13). */
function branchLine(branch: string | null, t: Translator["t"]): ReactNode {
  return branch ? (
    <span className="hv-s5-row-badge" data-testid="s5-branch" title={t("explorer.gitBranch", { branch })}>
      {branch}
    </span>
  ) : null;
}

/** A pane Herdr did not restore after a restart: shown with Herdr's own reason, never opened. */
function notRestored(reason: string, t: Translator["t"]): ReactNode {
  return (
    <span className="hv-s5-row-badge" data-testid="s5-not-restored" title={reason} style={{ color: "var(--aui-danger)" }}>
      {t("explorer.notRestored", { reason })}
    </span>
  );
}

function collectBranchIds(nodes: readonly CatalogTreeNode[]): string[] {
  const out: string[] = [];
  const walk = (list: readonly CatalogTreeNode[]): void => {
    for (const n of list) {
      if (n.children) {
        out.push(n.id);
        walk(n.children);
      }
    }
  };
  walk(nodes);
  return out;
}

/**
 * `embedded` (round 4, §13.3): the tree sits under its Machine row in `explorer/MachineExplorer` —
 * the outer rail scrolls, and herdr-core's terminals are drawn under their own machines there.
 */
export function WorkspaceTree({ onPicked, compact = false, visible = true, waitingKeys, embedded = false }: { onPicked?: () => void; compact?: boolean; visible?: boolean; waitingKeys: ReadonlySet<string>; embedded?: boolean }) {
  const { t } = useT();
  const session = useHost();
  const state = useSession();
  const fleet = useSecondary();
  // Đợt 5 (nhiều host): the pane beside the primary one is the fleet's, and may belong to another host.
  const isSplit = (key: string): boolean => samePane(fleet, { host: session.id, key });
  const splitKey = fleet && fleet.host === session.id ? fleet.key : null;
  const { tree, hcDocTree, selected, status, terminals, metaByKey, inventory, restoreErrors, spaceActivity } = state;
  const [moreSpacesOpen, setMoreSpacesOpen] = useState(false);
  const [creation, setCreation] = useState<{ kind: NewKind; spaceId?: string } | null>(null);
  const canAct = session.canAct;

  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const searchField = useRef<HTMLInputElement>(null);
  useEffect(() => { if (searchOpen) searchField.current?.focus(); }, [searchOpen]);
  const [filter, setFilter] = useState<TreeFilter>("all");
  const [mode, setMode] = useState<TreeMode>("sessions");
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());
  const [renameTarget, setRenameTarget] = useState<Terminal | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [closeTarget, setCloseTarget] = useState<Terminal | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const inFlight = useRef(false);
  const surface = useRef<HTMLElement>(null);
  const renameInput = useRef<HTMLInputElement>(null);

  // ---- S5: this device's own marks (order, pins, background, mutes) and Herdr's worktree rows ----
  const pinned = session.prefs.readList(PREFS.pinned);
  const background = session.prefs.readList(PREFS.background);
  const muted = session.prefs.readList(PREFS.muted);
  const locked = session.prefs.readList(PREFS.locked);
  const savedOrder = session.prefs.readList(PREFS.workspaceOrder);
  const [levelRename, setLevelRename] = useState<{ kind: "workspace" | "tab"; id: string; label: string } | null>(null);
  const [levelValue, setLevelValue] = useState("");
  const [closeLevel, setCloseLevel] = useState<{ kind: "tab" | "workspace"; id: string; label: string; panes: number; tabs: number; agents: number } | null>(null);
  const [marksVersion, setMarksVersion] = useState(0);
  const [moveSource, setMoveSource] = useState<Terminal | null>(null);
  // E4: Herdr may refuse a move (the target tab is zoomed) and answers `changed: false` with a reason;
  // that reason is said in the dialog instead of a fabricated success.
  const [movedRefusal, setMovedRefusal] = useState<string | null>(null);
  // Reopening the move dialog inside the vendor's 200 ms exit animation would land on the instance
  // that is still closing — its show effect is keyed on `shown`, which never left true, so it never
  // calls `showModal()` again and the dialog stays shut (measured 09/12). A counter gives every open
  // a fresh instance, so the animation of the previous one cannot swallow the next.
  const [moveOpen, setMoveOpen] = useState(0);
  // A row's ⋯ menu is a React child of the row, so a menu item's click also reaches the vendor row's
  // own click handler, which selects the row: that opened the pane and, on a phone, closed the
  // Explorer sheet from under the dialog the same pick had just opened (measured 09/12). A pick inside
  // a menu is not a selection of the row.
  const menuPick = useRef(false);
  const onMenuClickCapture = (event: React.MouseEvent) => {
    if (!(event.target instanceof Element) || !event.target.closest('[role="menu"]')) return;
    menuPick.current = true;
    queueMicrotask(() => { menuPick.current = false; });
  };
  // D03: a hover peek is an *overlay*, never a row of the Explorer: the row it describes and its
  // rectangle travel together, so the card is positioned but the sidebar never changes size.
  const [peek, setPeek] = useState<{ key: string; anchor: DOMRect } | null>(null);
  const peekTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pending = useRef<string | null>(null);
  const levelInput = useRef<HTMLInputElement>(null);
  const tuiOnline = backendOnline(state, "tui");
  const mark = (): void => setMarksVersion((version) => version + 1);
  void marksVersion;

  // D13: `worktree.list` is a read, but it is only issued when the operator asks for branch
  // lines, so a read-only connection is not polled for them on every load.
  const [branchLines, setBranchLines] = useState(branchesOn);
  // The fetch itself lives in `workbench/worktreeCache`, shared with the status bar.
  const worktrees = useSyncExternalStore((listener) => subscribeWorktrees(session, listener), () => worktreesSnapshot(session));
  useEffect(() => {
    if (!branchLines || !tuiOnline || state.status !== "online") { forgetWorktrees(session); return; }
    worktreesFor(session, state.snapshotAt);
  }, [branchLines, tuiOnline, state.status, state.snapshotAt, worktrees]);

  // C22: remember the pane this window shows; `workbench-ops/LastPane` restores it on reload.
  useEffect(() => {
    if (!selected) return;
    const terminal = state.terminals.find((item) => item.key === selected);
    if (!terminal || state.inventory[terminal.backend] !== "current") return;
    session.prefs.rememberPane(windowNameOf(), selected);
  }, [selected, state.terminals, state.inventory]);

  // D15 "Follow its focus": when the Herdr session moves its focused pane and the device opted in,
  // open the same pane here. Only a confirmed inventory is followed (not `revalidating`).
  useEffect(() => {
    if (!followFocusOn() || !state.focusedKey || state.inventory.tui !== "current") return;
    if (state.focusedKey !== state.selected) session.select(state.focusedKey);
  }, [state.focusedKey, state.selected, state.inventory.tui, state.snapshotAt]);

  // AlertDialog keeps the confirmation open on rejection. Other callers receive a handled failure.
  const mutate = async <T,>(verb: string, run: () => Promise<T>, inDialog = false): Promise<T> => {
    if (inFlight.current) throw new Error("An Explorer operation is already in progress.");
    const report = inDialog ? setDialogError : setError;
    inFlight.current = true;
    setBusy(true);
    report(null);
    try {
      if (!session.canAct) throw new Error("A current snapshot and an interactive host connection are required.");
      return await run();
    } catch (err) {
      report(`Could not ${verb}: ${err instanceof Error ? err.message : String(err)}`);
      throw err;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const withLiveTerminal = <T,>(target: Terminal, run: (terminal: Terminal) => Promise<T>): Promise<T> => {
    const terminal = session.terminal(target.key);
    if (!terminal || !backendOnline(session.state, terminal.backend)) throw new Error("This pane is no longer available.");
    return run(terminal);
  };

  const saveRename = () => {
    if (!renameTarget || !renameValue.trim() || inFlight.current) return;
    void mutate("rename pane", () => withLiveTerminal(renameTarget, (terminal) => session.renameTerminal(terminal, renameValue)), true)
      .then(() => setRenameTarget(null), () => {});
  };

  const terminalByKey = useMemo(() => {
    const map = new Map<string, Terminal>();
    for (const t of terminals) map.set(t.key, t);
    return map;
  }, [terminals]);

  const matchesTerminal = (t: Terminal, meta: TerminalMeta | undefined, needle: string): boolean => {
    if (filter === "working" && t.status?.state !== "working") return false;
    if (filter === "blocked" && !waitingKeys.has(t.key)) return false;
    if (filter === "hc" && t.backend !== "hc") return false;
    if (filter === "tui" && t.backend !== "tui") return false;
    if (needle !== "") {
      const hay = normalizeText(
        [t.label, t.id, t.cwd, t.machine, meta?.name, meta?.terminalTitle, meta?.agentName, meta?.workspaceLabel]
          .filter(Boolean)
          .join(" "),
      );
      if (!hay.includes(needle)) return false;
    }
    return true;
  };

  const lastOpener = useRef<HTMLElement | null>(null);
  const rememberOpener = (opener?: HTMLElement) => {
    const target = opener ?? surface.current?.querySelector<HTMLElement>('[role="treeitem"][aria-selected="true"]');
    lastOpener.current = target ?? null;
    target?.focus({ preventScroll: true });
    setDialogError(null);
  };

  /**
   * E3b: the vendor Layer gives the focus back to the control that opened it, but only while that
   * control is still in the document (`vendor/.../dialog/index.tsx:340` `back?.isConnected`). When the
   * opener was a row's ⋯ and its pane or tab left the session, the row went with it and the focus falls
   * to <body>. This puts it back on a row the folder still shows — the selected one, else the first
   * pane — but only from that detached-opener case: a live control, a deliberate focus elsewhere, or a
   * tree that is no longer on screen (a phone's drawer closing) are all left alone.
   */
  const restoreFocusAfterLayer = () => {
    requestAnimationFrame(() => {
      const tree = surface.current?.querySelector<HTMLElement>('[data-testid="s5-tree"]');
      if (!tree || tree.getClientRects().length === 0) return;
      const active = document.activeElement as HTMLElement | null;
      if (active && active !== document.body && tree.contains(active)) return;
      if (lastOpener.current?.isConnected) return;
      const target = tree.querySelector<HTMLElement>('[role="treeitem"][aria-selected="true"]')
        ?? tree.querySelector<HTMLElement>('[role="treeitem"][data-id^="tui:"]');
      target?.focus({ preventScroll: true });
    });
  };

  /** Workspace and tab rows: rename/close at their own level, pins, and the device's own order. */
  const levelActions = (nodeId: string, opener?: HTMLElement): ContextMenuItem[] => {
    const isWorkspace = nodeId.startsWith("ws:");
    const isTab = nodeId.startsWith("tab:");
    if (!isWorkspace && !isTab) return [];
    const id = nodeId.slice(isWorkspace ? 3 : 4);
    const row = isWorkspace
      ? state.workspaces.find((item) => item.id === id)
      : state.tabs.find((item) => item.id === id);
    if (!row) return [];
    const label = row.label;
    const writeOk = canAct && tuiOnline;
    const items: ContextMenuItem[] = [];
    if (writeOk) {
      items.push({
        label: t("explorer.rename"),
        icon: <Edit3 className="size-3.5" aria-hidden="true" />,
        disabled: busy,
        onSelect: () => {
          rememberOpener(opener);
          setLevelRename({ kind: isWorkspace ? "workspace" : "tab", id, label });
          setLevelValue(label);
        },
      });
      if (isWorkspace) {
        items.push({
          label: t("explorer.newTab"),
          icon: <Plus className="size-3.5" aria-hidden="true" />,
          disabled: busy || inventory.tui !== "current",
          onSelect: () => {
            rememberOpener(opener);
            setCreation({ kind: "tab", spaceId: id });
          },
        });
      }
      items.push({
        label: isWorkspace ? t("explorer.closeWorkspaceMenu") : t("explorer.closeTabMenu"),
        divider: true,
        danger: true,
        icon: <Trash2 className="size-3.5" aria-hidden="true" />,
        disabled: busy,
        onSelect: () => {
          rememberOpener(opener);
          const panes = isWorkspace
            ? state.terminals.filter((term) => term.backend === "tui" && term.workspaceId === id)
            : state.terminals.filter((term) => term.backend === "tui" && term.tabId === id);
          setCloseLevel({
            kind: isWorkspace ? "workspace" : "tab",
            id,
            label,
            panes: panes.length,
            tabs: isWorkspace ? state.tabs.filter((tab) => tab.workspaceId === id).length : 1,
            agents: panes.filter((term) => term.status?.state === "working" || term.status?.state === "blocked").length,
          });
        },
      });
    }
    // Device-local: a pin is this browser's mark, so it is offered without scope `act`.
    const markId = isWorkspace ? nodeId : nodeId;
    items.push({
      label: pinned.includes(markId) ? t("explorer.unpinDevice") : t("explorer.pinDevice"),
      divider: items.length > 0,
      icon: <PinIcon className="size-3.5" aria-hidden="true" />,
      onSelect: () => { session.prefs.toggleIn(PREFS.pinned, markId); mark(); },
    });
    // A device-local order is this browser's own memory, like a pin; it is not a Herdr write.
    if (isWorkspace) {
      items.push(
        {
          label: background.includes(markId) ? t("explorer.showInList") : t("explorer.moveToBackground"),
          icon: <Layers className="size-3.5" aria-hidden="true" />,
          onSelect: () => { session.prefs.toggleIn(PREFS.background, markId); mark(); },
        },
        {
          label: t("explorer.moveWsUp"),
          icon: <ArrowUp className="size-3.5" aria-hidden="true" />,
          onSelect: () => {
            const ids = state.workspaces.map((ws) => `ws:${ws.id}`);
            session.prefs.writeList(PREFS.workspaceOrder, moveKey(ids, savedOrder, markId, -1));
            mark();
          },
        },
        {
          label: t("explorer.moveWsDown"),
          icon: <ArrowDown className="size-3.5" aria-hidden="true" />,
          onSelect: () => {
            const ids = state.workspaces.map((ws) => `ws:${ws.id}`);
            session.prefs.writeList(PREFS.workspaceOrder, moveKey(ids, savedOrder, markId, 1));
            mark();
          },
        },
      );
    }
    return [...items.filter((item) => !item.danger), ...items.filter((item) => item.danger)];
  };

  const nodeActions = (nodeId: string, opener?: HTMLElement): ContextMenuItem[] => {
    const level = levelActions(nodeId, opener);
    if (level.length > 0) return level;

    const term = terminalByKey.get(nodeId);
    if (!term) return [];
    const meta = metaByKey[term.key];
    const items: ContextMenuItem[] = [
      {
        label: t("explorer.openInPrimary"),
        icon: <TerminalIcon className="size-3.5" aria-hidden="true" />,
        onSelect: () => {
          if (!session.terminal(term.key)) return;
          session.show(term.key);
          onPicked?.();
        },
      },
      ...(!compact ? [{
        label: isSplit(term.key) ? t("explorer.splitMenuClose") : t("explorer.splitBadge"),
        icon: <Columns2 className="size-3.5" aria-hidden="true" />,
        disabled: session.active && selected === term.key && !isSplit(term.key),
        onSelect: () => {
          if (session.terminal(term.key)) session.sideBySide(isSplit(term.key) ? null : term.key);
        },
      }] : []),
    ];

    if (canAct && backendOnline(state, term.backend)) {
      // The tab is folded into this row (Herdr's grammar), so its own rename/close live here too.
      if (term.backend === "tui" && term.tabId) {
        // Match by the same key the items were built from, so a non-English language still folds
        // the tab's rename/close into this row.
        const tab = levelActions(`tab:${term.tabId}`, opener).filter((item) => item.label === t("explorer.rename") || item.label === t("explorer.closeTabMenu"));
        if (tab.length > 0) {
          items.push({ ...tab[0]!, label: t("explorer.renameTab"), divider: true });
          items.push(...tab.slice(1));
        }
      }
      items.push({
        label: t("explorer.rename"),
        divider: true,
        icon: <Edit3 className="size-3.5" aria-hidden="true" />,
        disabled: busy,
        onSelect: () => {
          rememberOpener(opener);
          setRenameTarget(term);
          setRenameValue(displayTitle(term, meta));
        },
      });
      if (!compact && term.backend === "tui") {
        items.push(
          {
            label: t("explorer.splitRight"),
            icon: <Columns2 className="size-3.5" aria-hidden="true" />,
            disabled: busy,
            onSelect: () => {
              void mutate("split pane", () => withLiveTerminal(term, (terminal) => session.splitTuiPane(terminal, "right"))).catch(() => {});
            },
          },
          {
            label: t("explorer.splitDown"),
            icon: <Rows2 className="size-3.5" aria-hidden="true" />,
            disabled: busy,
            onSelect: () => {
              void mutate("split pane", () => withLiveTerminal(term, (terminal) => session.splitTuiPane(terminal, "down"))).catch(() => {});
            },
          },
        );
      }
      items.push({
        label: t("explorer.closePane"),
        divider: true,
        danger: true,
        icon: <Trash2 className="size-3.5" aria-hidden="true" />,
        disabled: busy,
        onSelect: () => {
          rememberOpener(opener);
          setCloseTarget(term);
        },
      });
    }

    // C13/C14: moving, swapping and zooming a pane beyond another of its own tab (Herdr only).
    // E4: the dialog it opens also carries "into another tab" and "into a new tab", so it is offered
    // even when this tab holds no sibling — a new tab is a destination for any pane.
    if (term.backend === "tui" && term.tabId && opAvailable(state, "pane.move", canAct, "tui") === "ok") {
      const siblings = terminals.filter((other) => other.backend === "tui" && other.tabId === term.tabId && other.id !== term.id);
      // "A new tab" is always reachable, so the entry is always offered: a pane alone in the only
      // tab of its space can still be lifted into a tab of its own.
      items.push(
        {
          label: siblings.length > 0 ? t("explorer.moveBeside") : t("explorer.movePaneMenu"),
          divider: true,
          icon: <ArrowLeftRight className="size-3.5" aria-hidden="true" />,
          // The refusal belongs to the pick that was just tried, not to the pane: it is cleared here,
          // where the dialog is asked for. (A clear on the dialog's own `open` transition would never
          // run — the fresh instance below mounts already open.)
          onSelect: () => { rememberOpener(opener); setMovedRefusal(null); setMoveOpen((n) => n + 1); setMoveSource(term); },
        },
        ...siblings.slice(0, 6).map((other): ContextMenuItem => ({
          label: t("explorer.swapWith", { pane: displayTitle(other, metaByKey[other.key]) }),
          icon: <ArrowLeftRight className="size-3.5" aria-hidden="true" />,
          disabled: busy,
          onSelect: () => {
            void mutate("swap panes", () => withLiveTerminal(term, () => session.swapTuiPanes(term.id, other.id))).catch(() => {});
          },
        })),
      );
    }
    if (term.backend === "tui" && opAvailable(state, "pane.zoom", canAct, "tui") === "ok") {
      const zoomed = state.layouts.find((layout) => layout.tabId === term.tabId)?.zoomed === true;
      items.push({
        label: zoomed ? t("explorer.unzoomPane") : t("explorer.zoomPane"),
        icon: <Maximize2 className="size-3.5" aria-hidden="true" />,
        disabled: busy,
        onSelect: () => {
          void mutate(zoomed ? "restore pane sizes" : "zoom pane", () => withLiveTerminal(term, () => session.zoomTuiPane(term.id, zoomed ? "off" : "on"))).catch(() => {});
        },
      });
    }

    // C15/D02: a lock or a mute is this device's own mark; neither reaches the backend.
    items.push(
      {
        label: muted.includes(term.key) ? t("explorer.unmutePane") : t("explorer.mutePane"),
        divider: !canAct,
        icon: <BellOff className="size-3.5" aria-hidden="true" />,
        onSelect: () => { session.prefs.toggleIn(PREFS.muted, term.key); mark(); },
      },
      {
        label: locked.includes(term.key) ? t("explorer.unlockPane") : t("explorer.lockPane"),
        icon: locked.includes(term.key) ? <Unlock className="size-3.5" aria-hidden="true" /> : <Lock className="size-3.5" aria-hidden="true" />,
        onSelect: () => { session.prefs.toggleIn(PREFS.locked, term.key); mark(); },
      },
      {
        label: pinned.includes(term.key) ? t("explorer.unpinDevice") : t("explorer.pinDevice"),
        icon: <PinIcon className="size-3.5" aria-hidden="true" />,
        onSelect: () => { session.prefs.toggleIn(PREFS.pinned, term.key); mark(); },
      },
    );
    return [...items.filter((item) => !item.danger), ...items.filter((item) => item.danger)];
  };

  const buildContextMenu = (target: HTMLElement): ContextMenuItem[] => {
    const row = target.closest<HTMLElement>('[role="treeitem"]');
    return mode === "sessions" && row?.dataset.id ? nodeActions(row.dataset.id, row) : [];
  };

  const { rows: richItems, more } = useMemo((): { rows: CatalogTreeNode[]; more: number } => {
    if (mode === "layout") {
      const decorateDoc = (nodes: readonly TreeNode[]): CatalogTreeNode[] =>
        nodes.map((node) => ({
          id: node.id,
          label: node.label,
          icon: <Layers className="size-3.5 text-(--aui-muted)" aria-hidden="true" />,
          ...(node.meta ? { meta: <Badge size="sm">{node.meta}</Badge> } : {}),
          ...(node.children ? { children: decorateDoc(node.children) } : {}),
        }));
      return { rows: decorateDoc(hcDocTree), more: 0 };
    }

    const needle = normalizeText(query.trim());
    // Herdr's rule for a tab (workspace/aggregate.rs): it is named in a pane's row only when its Space
    // has more than one tab, or the tab was given a name of its own. Otherwise the tab is a level the
    // reader does not need – the pane sits right under its Space.
    const tabShown = (tabId: string): { label: string | null; count: number } => {
      const tab = state.tabs.find((item) => item.id === tabId);
      if (!tab) return { label: null, count: 0 };
      const siblings = state.tabs.filter((item) => item.workspaceId === tab.workspaceId);
      const named = tab.label !== String(tab.number ?? "");
      return { label: siblings.length > 1 || named ? tab.label : null, count: siblings.length };
    };
    const stateByKey = new Map<string, PaneState>();
    // Số của Space: Herdr tự báo; thiếu thì lấy thứ tự trong danh sách, như herdr đánh số.
    const spaceNumber = new Map(state.workspaces.map((item, index) => [item.id, item.number ?? index + 1] as const));
    const paneNode = (term: Terminal): CatalogTreeNode | null => {
      const meta = metaByKey[term.key];
      if (!matchesTerminal(term, meta, needle)) return null;
      const state = paneState(term, waitingKeys);
      stateByKey.set(term.key, state);
      const title = displayTitle(term, meta);
      const named = paneLabel(term, meta);
      const hasAgent = Boolean(meta?.agentName || (term.status && term.status.state !== "unknown"));
      const isSplitPane = !compact && isSplit(term.key);
      const tab = term.backend === "tui" && term.tabId ? tabShown(term.tabId).label : null;
      // Dòng phụ mờ: tab (khi Space có nhiều tab) và thư mục đang đứng; tiêu đề thô nằm ở hover.
      const sub = [tab, named.secondary].filter(Boolean).join(" · ");
      return {
        id: term.key,
        label: paneName(named, t),
        icon: <StateGlyph state={state} agent={hasAgent} text={state === "unknown" ? (hasAgent ? t(LANE_WORD_KEY.unknown) : t("pane.state.shell")) : stateText(state, t, term, inventory)} />,
        meta: (
          <span className="hv-x-meta">
            {sub && <span className="hv-x-sub" title={title}>{sub}</span>}
            {state === "blocked" && <span className="hv-x-needs">{t(LANE_WORD_KEY.waiting)}</span>}
            {/* UX2 (G67): the marks are glyphs already used in this tree, named for AT and hover. */}
            {isSplitPane && (
              <span className="hv-s5-row-badge" data-testid="s5-split" role="img" aria-label={t("explorer.splitBadge")} title={t("explorer.splitBadge")}>
                <Columns2 className="size-3" aria-hidden="true" />
              </span>
            )}
            {restoreErrors[term.id] ? notRestored(restoreErrors[term.id]!, t) : null}
            {pinned.includes(term.key) && (
              <span className="hv-s5-row-badge" data-testid="s5-pinned" role="img" aria-label={t("explorer.pinnedBadge")} title={t("explorer.pinnedBadge")}>
                <PinIcon className="size-3" aria-hidden="true" />
              </span>
            )}
            {locked.includes(term.key) && (
              <span className="hv-s5-row-badge" data-testid="s5-locked" role="img" aria-label={t("explorer.lockedBadge")} title={t("explorer.lockedBadge")}>
                <Lock className="size-3" aria-hidden="true" />
              </span>
            )}
            {muted.includes(term.key) && (
              <span className="hv-s5-row-badge" data-testid="s5-muted" role="img" aria-label={t("explorer.mutedBadge")} title={t("explorer.mutedBadge")}>
                <BellOff className="size-3" aria-hidden="true" />
              </span>
            )}
            <RowMenu label={title} buildItems={(opener) => nodeActions(term.key, opener)} />
          </span>
        ),
      };
    };
    const decorate = (nodes: readonly TreeNode[]): CatalogTreeNode[] => {
      const result: CatalogTreeNode[] = [];
      for (const node of nodes) {
        const term = terminalByKey.get(node.id);
        if (term) {
          const pane = paneNode(term);
          if (pane) result.push(pane);
          continue;
        }

        const kids = node.children ? decorate(node.children) : [];
        if ((needle !== "" || filter !== "all") && kids.length === 0) continue;
        // A tab row is not drawn: its panes sit under the Space, named with the tab where that says
        // something (tabShown). A backend with nothing to show is not a row either.
        if (node.id.startsWith("tab:")) {
          result.push(...kids);
          continue;
        }
        const isHcRoot = node.id === "hc";
        if (isHcRoot && kids.length === 0) continue;

        const isWorkspace = node.id.startsWith("ws:");
        const branch = isWorkspace ? branchOf(node.id.slice(3), worktrees) : null;
        const states = kids.flatMap((kid) => (kid.children ? [] : stateByKey.get(kid.id) ?? []));
        const state = aggregateOf(states);
        const open = !collapsedIds.has(node.id);
        const waitingHere = states.filter((item) => item === "blocked").length;
        result.push({
          id: node.id,
          label: node.label,
          icon: isWorkspace
            ? <SpaceBadge n={spaceNumber.get(node.id.slice(3)) ?? null} label={node.label} state={state} text={stateText(state, t)} />
            : <StateGlyph state={state} text={stateText(state, t)} />,
          meta: (
            <span className="hv-x-meta">
              {branch && open && branchLine(branch, t)}
              {pinned.includes(node.id) && (
                <span className="hv-s5-row-badge" data-testid="s5-pinned" role="img" aria-label={t("explorer.pinnedBadge")} title={t("explorer.pinnedBadge")}>
                  <PinIcon className="size-3" aria-hidden="true" />
                </span>
              )}
              {branch && !open ? branchLine(branch, t) : null}
              {waitingHere > 0 && (
                <span className="hv-x-wait" role="status" title={t("explorer4.waiting", { n: waitingHere })} aria-label={t("explorer4.waiting", { n: waitingHere })}>{waitingHere}</span>
              )}
              {/* Số pane luôn hiện, như herdr: đọc lướt được Space nào nặng mà không phải mở. */}
              {kids.length > 0 && <span className="hv-x-count" title={t("explorer.paneCount", { n: kids.length })}>{kids.length}</span>}
              {isWorkspace ? <RowMenu label={node.label} buildItems={(opener) => levelActions(node.id, opener)} /> : null}
            </span>
          ),
          children: kids,
        });
      }
      return result;
    };

    // D02 pins, then O10 activity with C11 as a tie-break; take the window before C16/D16.
    const ordered = orderSpaces(decorate(embedded ? tree.filter((node) => node.id !== "hc") : tree), {
      pinned, activity: spaceActivity, savedOrder, number: spaceNumber,
    });
    const window = limitSpaces(ordered, moreSpacesOpen);
    const grouped = groupByRepository(window.rows, worktrees, background);
    return { rows: splitBackground(grouped, background) as CatalogTreeNode[], more: window.more };
  }, [tree, hcDocTree, mode, query, filter, state.tabs, state.workspaces, terminalByKey, metaByKey, splitKey, compact, waitingKeys, inventory, pinned, background, savedOrder, worktrees, muted, restoreErrors, collapsedIds, embedded, t, spaceActivity, moreSpacesOpen]);

  const allBranchIds = useMemo(() => collectBranchIds(richItems), [richItems]);
  const expanded = useMemo(
    () => allBranchIds.filter((id) => !collapsedIds.has(id)),
    [allBranchIds, collapsedIds],
  );

  // Reset manual collapses if filter/search is active so matches are always visible
  useEffect(() => {
    if (query.trim() !== "" || filter !== "all") setCollapsedIds(new Set());
  }, [query, filter]);

  const onExpandedChange = (nextExpanded: string[]): void => {
    const openSet = new Set(nextExpanded);
    // Updating a visible branch must not forget folds in Spaces behind More.
    const nextCollapsed = new Set(collapsedIds);
    for (const id of allBranchIds) {
      if (openSet.has(id)) nextCollapsed.delete(id);
      else nextCollapsed.add(id);
    }
    setCollapsedIds(nextCollapsed);
  };

  useEffect(() => {
    if (!visible) return;
    surface.current?.querySelector('[role="treeitem"][aria-selected="true"] > .ui-tvc__row')
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [selected, visible, mode]);


  const saveLevelRename = () => {
    if (!levelRename || !levelValue.trim() || inFlight.current) return;
    // E3: the target is an id, re-checked against the live lists at the confirmation — a tab or space
    // that left the snapshot between opening this dialog and saving it is refused here, no RPC sent.
    const live = levelRename.kind === "workspace"
      ? state.workspaces.some((item) => item.id === levelRename.id)
      : state.tabs.some((item) => item.id === levelRename.id);
    if (!live) {
      setDialogError(t(levelRename.kind === "workspace" ? "explorer.renameSpaceGone" : "explorer.renameTabGone", { name: levelRename.label }));
      return;
    }
    void mutate(`rename ${levelRename.kind}`, () => session.renameLevel(levelRename.kind === "workspace" ? { kind: "workspace", id: levelRename.id } : { kind: "tab", id: levelRename.id }, levelValue), true)
      .then(() => setLevelRename(null), () => {});
  };

  const movers = moveSource && moveSource.tabId
    ? terminals.filter((other) => other.backend === "tui" && other.tabId === moveSource.tabId && other.id !== moveSource.id)
    : [];

  // E4: the pane's own space and its *other* tabs, read by id so a tab that moved or closed between
  // this render and the confirmation is caught at the confirmation, not acted on.
  const moveTabs = moveSource && moveSource.workspaceId
    ? state.tabs.filter((tab) => tab.workspaceId === moveSource.workspaceId && tab.id !== moveSource.tabId)
    : [];
  // The count beside a tab is the panes this folder would draw under it, not a number Herdr
  // reported earlier: the two disagree only when a pane closed since the last snapshot.
  const panesIn = (tabId: string): number => terminals.filter((other) => other.backend === "tui" && other.tabId === tabId).length;

  // E3: what a close leaves behind. The panes and tabs are read from one snapshot, in the order the
  // session reported them, so "the nearest sibling" means the one that takes the closed pane's slot.
  const closablePanes: ClosablePane[] = terminals
    .filter((term) => term.backend === "tui")
    .map((term) => ({ key: term.key, id: term.id, ...(term.workspaceId ? { workspaceId: term.workspaceId } : {}), ...(term.tabId ? { tabId: term.tabId } : {}) }));
  const tabRefs: TabRef[] = state.tabs.map((tab) => ({ id: tab.id, workspaceId: tab.workspaceId }));

  /** E3: how many panes of `tabId` the snapshot still holds — the count the close question may say. */
  const panesInTab = (tabId: string | undefined): number => (tabId ? closablePanes.filter((item) => item.tabId === tabId).length : 0);
  const tabLabelOf = (tabId: string | undefined): string => (tabId ? (state.tabs.find((tab) => tab.id === tabId)?.label ?? tabId) : "");
  /** E3: closing this pane closes its tab with it — it is the tab's last one. */
  const lastOfItsTab = (term: Terminal): boolean => panesInTab(term.tabId) === 1;
  /** E3b: what this close takes with it, on Herdr's own three rungs. */
  const cascadeOf = (term: Terminal): CloseCascade => closeCascadeOf(
    { key: term.key, id: term.id, ...(term.workspaceId ? { workspaceId: term.workspaceId } : {}), ...(term.tabId ? { tabId: term.tabId } : {}) },
    closablePanes,
    tabRefs,
  );

  /** E3: select the pane a close leaves, never a `tab:`/`ws:` row the store would drop next refresh. */
  const selectSurvivor = (key: string | null): void => {
    if (key) session.select(key);
  };

  const peekTerminal = peek ? terminalByKey.get(peek.key) ?? null : null;

  /**
   * E4: what Herdr answered to a move. `changed: true` closes the dialog (the refresh already
   * rebuilt the tree); a refusal keeps it open with Herdr's own reason in words, never a success.
   */
  const settled = (outcome: PaneMoveOutcome): void => {
    if (outcome.changed) {
      setMovedRefusal(null);
      setMoveSource(null);
      return;
    }
    const key = outcome.reason === "same_tab" ? "explorer.moveRefusedSameTab"
      : outcome.reason === "zoomed_tab" ? "explorer.moveRefusedZoomed"
        : "explorer.moveRefusedOther";
    setMovedRefusal(t(key, { reason: outcome.reason ?? "–" }));
  };

  // D03: 400 ms of a mouse resting on a *Herdr* row that is neither the open pane nor on its way to
  // being opened. Leaving the row, Escape, a scroll, a pointer that is not a mouse (touch, pen) or a
  // click all drop it; the peek itself never takes pointer events, so it cannot cause the flicker a
  // card under the pointer would.
  const clearPeek = useCallback(() => {
    clearTimeout(peekTimer.current);
    peekTimer.current = undefined;
    pending.current = null;
    setPeek(null);
  }, []);
  const hoverPeek = useCallback((event: React.PointerEvent<HTMLElement>) => {
    if (event.pointerType !== "mouse") return;
    const row = (event.target as HTMLElement).closest<HTMLElement>('[role="treeitem"]');
    const id = row?.dataset.id;
    if (!row || !id || !id.startsWith("tui:") || id === selected) return clearPeek();
    // The same row under the same pointer: an open card stays, a pending timer keeps waiting.
    if (pending.current === id) return;
    clearTimeout(peekTimer.current);
    pending.current = id;
    // The row may move (a scroll, a re-render) during the delay, so the box is re-read when the card
    // opens — from *this* tree: the compact Explorer mounts a second one inside its dialog, and a
    // document-wide query would find whichever copy comes first, sometimes the hidden one.
    const tree = row.closest<HTMLElement>('[data-testid="s5-tree"]');
    peekTimer.current = setTimeout(() => {
      const live = [...(tree?.querySelectorAll<HTMLElement>('[role="treeitem"]') ?? [])].find((item) => item.dataset.id === id);
      const box = live?.getBoundingClientRect();
      setPeek(box && box.height > 0 ? { key: id, anchor: box } : null);
    }, PEEK_DELAY_MS);
  }, [clearPeek, selected]);

  useEffect(() => clearPeek, [clearPeek]);
  useEffect(() => {
    if (!peek) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") clearPeek(); };
    const onScroll = () => clearPeek();
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
    };
  }, [peek, clearPeek]);

  const followOn = followFocusOn();
  const filterLabel: Record<TreeFilter, MessageKey> = { all: "explorer.filterAll", working: LANE_WORD_KEY.running, blocked: LANE_WORD_KEY.waiting, hc: "explorer.filterHc", tui: "explorer.filterHerdr" };

  // Everything the header once laid out as rows of its own – the state/backend filter, the tree
  // switches, expand/collapse and refresh – is one menu. A filter in force shows as one chip, so the
  // header stays one line: name, filter field, create, options.
  const options: DropdownMenuItem[] = [
    ...(mode === "sessions"
      ? (Object.keys(filterLabel) as TreeFilter[]).map((value): DropdownMenuItem => ({
          label: t(filterLabel[value]),
          type: "radio",
          checked: filter === value,
          onSelect: () => setFilter(value),
        }))
      : []),
    {
      label: t("explorer.followFocus"),
      type: "checkbox",
      checked: followOn,
      disabled: !tuiOnline,
      icon: <LocateFixed className="size-3.5" aria-hidden="true" />,
      onSelect: () => { setPref(PREFS.followFocus, !followOn); mark(); },
    },
    {
      label: t("explorer.branchLines"),
      type: "checkbox",
      checked: branchLines,
      disabled: !tuiOnline,
      description: branchLines ? t("explorer.branchLinesOff") : t("explorer.branchLinesOn"),
      icon: <GitBranch className="size-3.5" aria-hidden="true" />,
      onSelect: () => { setPref(PREFS.branches, !branchLines); setBranchLines(!branchLines); },
    },
    { label: t("explorer.expandAll"), divider: true, icon: <ChevronsUpDown className="size-3.5" aria-hidden="true" />, onSelect: () => setCollapsedIds(new Set()) },
    { label: t("explorer.collapseAll"), icon: <ChevronsDownUp className="size-3.5" aria-hidden="true" />, onSelect: () => setCollapsedIds(new Set(allBranchIds)) },
    ...(hcDocTree.length > 0
      ? [
          { label: t("explorer.modePanes"), divider: true, type: "radio" as const, checked: mode === "sessions", onSelect: () => setMode("sessions") },
          { label: t("explorer.modeLayout"), type: "radio" as const, checked: mode === "layout", onSelect: () => setMode("layout") },
        ]
      : []),
    { label: t("explorer.refreshBackends"), divider: true, disabled: status !== "online", icon: <RefreshCw className="size-3.5" aria-hidden="true" />, onSelect: () => void session.refresh() },
  ];

  return (
    <section ref={surface} onClickCapture={onMenuClickCapture} data-compact={compact || undefined} data-embedded={embedded || undefined} className={embedded ? "hv-explorer-surface flex flex-col" : "hv-explorer-surface flex h-full min-h-0 flex-1 flex-col bg-(--hv-rail)"} aria-label={t("explorer.spacesAria")}>
      <header className="hv-x-bar">
        {mode === "sessions" && searchOpen ? (
          <TextField
            ref={searchField}
            size="sm"
            className="hv-x-search"
            aria-label={t("explorer.filterPanes")}
            placeholder={t("explorer.filterPlaceholder")}
            clearable
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onClear={() => { setQuery(""); searchField.current?.focus(); }}
          />
        ) : (
          // Herdr's section header (" spaces") is the sidebar's whole title.
          <span className="hv-x-title">{mode === "layout" ? t("explorer.titleLayout") : t("explorer.titleSpaces")}</span>
        )}
        {filter !== "all" && (
          <button type="button" className="hv-x-chip" title={t("explorer.filterChip", { what: t(filterLabel[filter]) })} onClick={() => setFilter("all")}>
            {t(filterLabel[filter])}
            <XIcon className="size-3" aria-hidden="true" />
          </button>
        )}
        {!(mode === "sessions" && searchOpen) && <span className="flex-1" />}
        {mode === "sessions" && (
          <IconButton
            size="sm"
            pressed={searchOpen}
            label={t("explorer.filterPanes")}
            icon={<Search className="size-3.5" aria-hidden="true" />}
            onClick={() => { setSearchOpen(!searchOpen); if (searchOpen) setQuery(""); }}
          />
        )}
        {mode === "sessions" && tuiOnline && (
          <IconButton
            size="sm"
            className={compact ? "hv-explorer-create-touch" : undefined}
            label={t("explorer.newSpace")}
            icon={<Plus className="size-3.5" aria-hidden="true" />}
            disabled={busy || !canAct || inventory.tui !== "current"}
            onClick={() => setCreation({ kind: "space" })}
          />
        )}
        <DropdownMenu
          align="end"
          aria-label={t("explorer.options")}
          items={options}
          menuClassName="hv-menu"
          trigger={({ triggerProps }) => (
            <IconButton size="sm" label={t("explorer.options")} icon={<Ellipsis className="size-3.5" aria-hidden="true" />} {...triggerProps} />
          )}
        />
      </header>
      {error && (
        <p role="alert" className="hv-x-error">
          <span className="min-w-0 flex-1 wrap-anywhere">{error}</span>
          <button type="button" onClick={() => setError(null)}>{t("explorer.dismiss")}</button>
        </p>
      )}

      <ScrollBody embedded={embedded}>
        <div className="p-1.5">
          {status !== "online" ? (
            <div className="space-y-2 p-2">
              <Skeleton line />
              <Skeleton line width="72%" />
              <Skeleton line width="86%" />
              <Skeleton line width="64%" />
            </div>
          ) : richItems.length === 0 ? (
            <EmptyState
              bare
              title={terminals.length === 0 ? t("explorer.emptyNothingTitle") : t("explorer.emptyNoMatchTitle")}
              text={terminals.length === 0 ? (tuiOnline ? t("explorer.emptyNothingBody") : undefined) : t("explorer.emptyNoMatchBody")}
              action={terminals.length === 0 && mode === "sessions" && tuiOnline && (
                <Button size="sm" variant="secondary" disabled={busy || !canAct || inventory.tui !== "current"}
                  onClick={() => setCreation({ kind: "space" })}>{t("explorer.newSpace")}</Button>
              )}
            />
          ) : (
            <ContextMenu items={buildContextMenu} aria-label={t("explorer.workspaceActions")}>
              <div data-testid="s5-tree" onPointerOver={hoverPeek} onPointerLeave={clearPeek} onPointerDown={clearPeek} onKeyDownCapture={(event) => {
                if (event.nativeEvent.isComposing || event.keyCode === 229) event.stopPropagation();
              }}>
                <TreeView
                  items={richItems}
                  selected={selected}
                  expanded={expanded}
                  onExpandedChange={onExpandedChange}
                  onSelect={(id) => {
                    if (menuPick.current) return;
                    if (terminalByKey.has(id)) {
                      session.show(id);
                      onPicked?.();
                    }
                  }}
                  guides
                  aria-label={t("explorer.spacesAndPanesAria")}
                />
                {more > 0 && <MoreSpaces count={more} expanded={moreSpacesOpen} onToggle={() => setMoreSpacesOpen((open) => !open)} />}
              </div>
            </ContextMenu>
          )}
        </div>
      </ScrollBody>

      {peekTerminal && peek && (
        <PeekPopover
          terminal={peekTerminal}
          title={displayTitle(peekTerminal, metaByKey[peekTerminal.key])}
          anchor={peek.anchor}
          onClose={clearPeek}
        />
      )}

      {creation && (
        <NewTerminalDialog open kind={creation.kind} spaceId={creation.spaceId} onOpenChange={(open) => { if (!open) setCreation(null); }} onCreated={onPicked} />
      )}

      <Dialog
        open={renameTarget !== null}
        initialFocus={renameInput}
        onOpenChange={(open) => { if (!open && !inFlight.current) { setRenameTarget(null); restoreFocusAfterLayer(); } }}
        title={t("explorer.renamePaneTitle")}
        description={renameTarget ? displayTitle(renameTarget, metaByKey[renameTarget.key]) : undefined}
        size="sm"
        className="hv-workbench-dialog"
        closeLabel={t("common.close")}
        closeButton={!busy}
        closeOnBackdrop={!busy}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => { if (!inFlight.current) setRenameTarget(null); }}>{t("common.cancel")}</Button>
            <Button variant="primary" size="sm" loading={busy} disabled={busy || !canAct || !renameValue.trim()} onClick={saveRename}>{t("common.save")}</Button>
          </div>
        }
      >
        <TextField
          ref={renameInput}
          label={t("explorer.newLabel")}
          value={renameValue}
          disabled={busy || !canAct}
          onChange={(e) => setRenameValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.nativeEvent.isComposing || e.keyCode === 229) return;
            e.preventDefault();
            if (!e.repeat && canAct) saveRename();
          }}
        />
        {dialogError && <p role="alert" className="mt-2 wrap-anywhere text-xs text-(--aui-danger)">{dialogError}</p>}
      </Dialog>

      <AlertDialog
        open={closeTarget !== null}
        onOpenChange={(open) => { if (!open) { setCloseTarget(null); restoreFocusAfterLayer(); } }}
        className="hv-workbench-dialog"
        title={t("explorer.closePaneQuestion")}
        description={
          closeTarget
            ? [
                t("explorer.closeDesc", { pane: displayTitle(closeTarget, metaByKey[closeTarget.key]) }),
                // E3/E3b: name what goes with the pane on Herdr's own rung — the tab, or the space when
                // that tab is the space's last (Herdr then closes the workspace: `workspace.rs` + `panes.rs`).
                cascadeOf(closeTarget) === "space"
                  ? t("explorer.closeDescSpace", { tab: tabLabelOf(closeTarget.tabId) })
                  : lastOfItsTab(closeTarget) ? t("explorer.closeDescTab", { tab: tabLabelOf(closeTarget.tabId) }) : null,
              ].filter(Boolean).join(" ")
            : undefined
        }
        // Ignore held Enter/Space from the actions menu; a fresh activation is required.
        onKeyDownCapture={(event) => {
          if (event.repeat || event.nativeEvent.isComposing || event.keyCode === 229) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
        danger
        confirmLabel={t("explorer.closePaneConfirm")}
        cancelLabel={t("common.cancel")}
        onConfirm={async () => {
          if (!closeTarget) return;
          // E3: a pane that left the snapshot between the menu and this confirmation is refused here,
          // with the dialog's own alert; `withLiveTerminal` then refuses one that left after it.
          if (!session.terminal(closeTarget.key)) {
            // An AlertDialog stays open only when its confirm rejects (vendor `confirm`), so the
            // refusal is said AND thrown: returning here would close the question with no word.
            const said = t("explorer.paneGone", { pane: displayTitle(closeTarget, metaByKey[closeTarget.key]) });
            setDialogError(said);
            throw new Error(said);
          }
          // E3: read the survivor from the snapshot the operator saw, before the write, then select it
          // once the close has landed. Only the folder moves — Herdr keeps its own focus in the TUI.
          const survivor = paneToSelectAfterClose(closeTarget, closablePanes, tabRefs);
          await mutate("close pane", () => withLiveTerminal(closeTarget, (terminal) => session.closeTerminal(terminal)), true);
          selectSurvivor(survivor);
        }}
      >
        {dialogError && <p role="alert" className="wrap-anywhere text-xs text-(--aui-danger)">{dialogError}</p>}
      </AlertDialog>

      {/* C08: the same rename dialog, one level up for a workspace or a tab. */}
      <Dialog
        open={levelRename !== null}
        initialFocus={levelInput}
        onOpenChange={(open) => { if (!open && !inFlight.current) { setLevelRename(null); restoreFocusAfterLayer(); } }}
        title={levelRename?.kind === "workspace" ? t("explorer.renameWsTitle") : t("explorer.renameTabTitle")}
        description={levelRename?.label}
        size="sm"
        className="hv-workbench-dialog"
        closeLabel={t("common.close")}
        closeButton={!busy}
        closeOnBackdrop={!busy}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => { if (!inFlight.current) setLevelRename(null); }}>{t("common.cancel")}</Button>
            <Button variant="primary" size="sm" loading={busy} disabled={busy || !canAct || !levelValue.trim()} onClick={saveLevelRename}>{t("common.save")}</Button>
          </div>
        }
      >
        <TextField
          ref={levelInput}
          label={t("explorer.newLabel")}
          value={levelValue}
          disabled={busy || !canAct}
          onChange={(event) => setLevelValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.nativeEvent.isComposing || event.keyCode === 229) return;
            event.preventDefault();
            if (!event.repeat && canAct) saveLevelRename();
          }}
        />
        {dialogError && <p role="alert" className="mt-2 wrap-anywhere text-xs text-(--aui-danger)">{dialogError}</p>}
      </Dialog>

      {/* C09: closing a tab or a workspace asks with the count and any live agent it would stop. */}
      <AlertDialog
        open={closeLevel !== null}
        onOpenChange={(open) => { if (!open) { setCloseLevel(null); restoreFocusAfterLayer(); } }}
        className="hv-workbench-dialog"
        title={closeLevel && t(closeLevel.kind === "workspace" ? "explorer.closeSpaceQuestion" : "explorer.closeTabQuestion")}
        description={closeLevel && [
          t(closeLevel.kind === "workspace" ? "explorer.closeSpaceDescription" : "explorer.closeTabDescription", {
            name: closeLevel.label,
            tabs: t(closeLevel.tabs === 1 ? "explorer.tabCountOne" : "explorer.tabCount", { n: closeLevel.tabs }),
            panes: t(closeLevel.panes === 1 ? "explorer.paneCountOne" : "explorer.paneCount", { n: closeLevel.panes }),
          }),
          closeLevel.agents > 0 ? t(closeLevel.agents === 1 ? "explorer.closingAgentOne" : "explorer.closingAgents", { n: closeLevel.agents }) : null,
        ].filter(Boolean).join(" ")}
        cancelLabel={t("common.cancel")}
        onKeyDownCapture={(event) => {
          if (event.repeat || event.nativeEvent.isComposing || event.keyCode === 229) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
        danger
        confirmLabel={closeLevel?.kind === "workspace" ? t("explorer.closeWsConfirm") : t("explorer.closeTabConfirm")}
        onConfirm={async () => {
          if (!closeLevel) return;
          const live = closeLevel.kind === "workspace"
            ? state.workspaces.some((item) => item.id === closeLevel.id)
            : state.tabs.some((item) => item.id === closeLevel.id);
          if (!live) {
            const said = t(closeLevel.kind === "workspace" ? "explorer.closeSpaceGone" : "explorer.closeTabGone", { name: closeLevel.label });
            setDialogError(said);
            throw new Error(said);
          }
          // E3b: Herdr refuses the last tab of a space (`app/api/tabs.rs:245-251`, `tab_close_failed`), so
          // the question says so instead of sending a write that is known to fail.
          if (closeLevel.kind === "tab" && isOnlyTabOfSpace(closeLevel.id, tabRefs)) {
            const said = t("explorer.closeTabLast");
            setDialogError(said);
            throw new Error(said);
          }
          // E3: the tab or the whole space goes, so the survivor is read from what is left of it.
          const survivor = closeLevel.kind === "workspace"
            ? paneToSelectAfterClosingSpace(closeLevel.id, closablePanes, tabRefs)
            : paneToSelectAfterClosingTab(closeLevel.id, closablePanes, tabRefs);
          await mutate(closeLevel.kind === "workspace" ? "close workspace" : "close tab", () => (
            closeLevel.kind === "workspace" ? session.closeTuiWorkspace(closeLevel.id, true) : session.closeTuiTab(closeLevel.id)
          ), true);
          selectSurvivor(survivor);
          setCloseLevel(null);
        }}
      >
        {dialogError && <p role="alert" className="wrap-anywhere text-xs text-(--aui-danger)">{dialogError}</p>}
      </AlertDialog>

      {/* C13/E4: moving a pane beside a sibling of its tab, or into another tab of its space. */}
      <Dialog
        key={moveOpen}
        open={moveSource !== null}
        onOpenChange={(open) => { if (!open && !inFlight.current) setMoveSource(null); }}
        title={t("explorer.moveBesideTitle")}
        description={moveSource ? displayTitle(moveSource, metaByKey[moveSource.key]) : undefined}
        closeLabel={t("common.close")}
        size="sm"
        className="hv-workbench-dialog"
      >
        {movers.length > 0 ? (
          <SectionHeader label={t("explorer.moveBesideGroup")} count={movers.length} />
        ) : (
          <p className="text-sm text-(--aui-muted)">{t("explorer.moveBesideEmpty")}</p>
        )}
        {movers.length > 0 && (
          <ul className="flex flex-col gap-2">
            {movers.map((other) => (
              <li key={other.key} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-sm">{displayTitle(other, metaByKey[other.key])}</span>
                {(["right", "down"] as const).map((split) => (
                  <Button
                    key={split}
                    size="sm"
                    variant="secondary"
                    disabled={busy || !canAct}
                    onClick={() => {
                      if (!moveSource) return;
                      void mutate("move pane", () => session.moveTuiPane(moveSource.id, other.id, split))
                        .then(() => setMoveSource(null), () => {});
                    }}
                  >
                    {split === "right" ? t("explorer.besideRight") : t("explorer.belowDown")}
                  </Button>
                ))}
              </li>
            ))}
          </ul>
        )}
        {moveSource?.workspaceId && (
          <>
            <SectionHeader label={t("explorer.moveToTabGroup")} count={moveTabs.length + 1} />
            <ul className="flex flex-col gap-2">
              {moveTabs.map((tab) => (
                <li key={tab.id} className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-sm">
                    {tab.label}
                    <span className="ml-2 text-xs text-(--aui-muted)">
                      {t(panesIn(tab.id) === 1 ? "explorer.paneCountOne" : "explorer.paneCount", { n: panesIn(tab.id) })}
                    </span>
                  </span>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={busy || !canAct}
                    onClick={() => {
                      const source = moveSource;
                      if (!source) return;
                      // Law 3: the destination is an id — a tab that left the snapshot between opening
                      // this dialog and confirming is refused here, and no RPC is sent for it.
                      if (!state.tabs.some((item) => item.id === tab.id)) {
                        setDialogError(t("explorer.moveTabGone", { tab: tab.label }));
                        return;
                      }
                      void mutate("move pane", () => withLiveTerminal(source, (terminal) => session.moveTuiPaneToTab(terminal.id, { tabId: tab.id })), true)
                        .then(settled, () => {});
                    }}
                  >
                    {t("explorer.moveInto")}
                  </Button>
                </li>
              ))}
              <li className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-sm">{t("explorer.moveNewTab")}</span>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy || !canAct}
                  onClick={() => {
                    const source = moveSource;
                    if (!source) return;
                    void mutate("move pane", () => withLiveTerminal(source, (terminal) => session.moveTuiPaneToTab(terminal.id, { newTab: true }, source.workspaceId ?? null)), true)
                      .then(settled, () => {});
                  }}
                >
                  {t("explorer.moveInto")}
                </Button>
              </li>
            </ul>
          </>
        )}
        {movedRefusal && <p role="status" className="mt-2 wrap-anywhere text-xs text-(--aui-muted)">{movedRefusal}</p>}
        {dialogError && <p role="alert" className="mt-2 wrap-anywhere text-xs text-(--aui-danger)">{dialogError}</p>}
      </Dialog>
    </section>
  );
}

/** How long a mouse must rest on a row before the read-only peek opens (D03). */
const PEEK_DELAY_MS = 400;

/**
 * D03: a read-only peek at a Herdr pane's recent output, drawn as an overlay **beside** the hovered
 * row — never a row of the Explorer, so the sidebar keeps its size and does not jump.
 *
 * One `pane.read` is issued when the card opens (`session.rpc`, once — not the `workbench-reads`
 * watcher, whose loop belongs to the visible terminal); the card holds that answer while it is open.
 * The body ignores pointer events: the card cannot be hovered, so moving toward it simply leaves the
 * row and closes it, with no flicker.
 */
function PeekPopover({ terminal, title, anchor, onClose }: {
  terminal: Terminal;
  title: string;
  anchor: DOMRect;
  onClose: () => void;
}): ReactNode {
  const { t } = useT();
  const session = useHost();
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (terminal.backend !== "tui") return;
    setText(null);
    setError(null);
    // One `pane.read` when the card opens — no watcher, no poll: a hover must not start a read loop
    // that races the visible terminal's own (the terminal slice owns that mirror).
    let live = true;
    void session.rpc("tui", "pane.read", { pane_id: terminal.id, source: "visible", lines: 200 }).then(
      (result) => { if (live) setText(paneText(result)); },
      (reason: unknown) => { if (live) setError(reason instanceof Error ? reason.message : String(reason)); },
    );
    return () => { live = false; };
  }, [terminal.id, terminal.backend]);

  // Beside the row, flipping to the row's left half when the card would cross the right edge.
  const width = Math.min(340, Math.max(220, anchor.width));
  const gap = 6;
  const space = typeof window === "undefined" ? 1440 : window.innerWidth;
  const left = anchor.right + gap + width <= space - 8 ? anchor.right + gap : Math.max(8, anchor.left - width - gap);
  const top = typeof window === "undefined" ? anchor.top : Math.min(Math.max(8, anchor.top), Math.max(8, window.innerHeight - 200));
  const lines = (text ?? "").replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "").split("\n").slice(-12).join("\n");
  // A modal `<dialog>` lives in the browser's top layer, above every `z-index`: when the Explorer is
  // itself inside a dialog (the compact picker), the card is portalled into that dialog instead of
  // `<body>`, where it would be painted under the dialog's backdrop.
  const host = typeof document === "undefined" ? null : document.querySelector<HTMLElement>("dialog[open]") ?? document.body;
  if (!host) return null;

  return createPortal(
    // FIX-U2 (C): the portal node is a plain wrapper — no background, no border, no shadow, no
    // size of its own — and the card it wraps carries every pixel. The wrapper used to paint the
    // card's own look AND a popover shadow sized for a 900 px dialog (`--aui-shadow-popover`, a
    // 52 px blur), which read as a translucent rectangle far larger than the card itself.
    <div
      className="hv-s5-peek"
      data-testid="s5-peek"
      role="tooltip"
      aria-label={t("explorer.peekAt", { id: title })}
      style={{ left, top, width }}
    >
      <div className="hv-s5-peek-card">
        <div className="hv-s5-peek-head">
          <span className="hv-s5-peek-title">{title}</span>
          <button type="button" className="hv-s5-peek-close" aria-label={t("explorer.peekClose")} onClick={onClose}>
            <XIcon className="size-3" aria-hidden="true" />
          </button>
        </div>
        {terminal.backend !== "tui" ? (
          <p className="hv-s5-peek-note">{t("explorer.peekHcNote")}</p>
        ) : (
          <>
            {error ? <p role="status" className="hv-s5-peek-note">{t("explorer.peekUnavailable", { error })}</p> : null}
            <pre className="hv-s5-peek-body" aria-label={t("explorer.peekOutput", { id: title })}>{lines || (error ? "" : t("explorer.peekReading"))}</pre>
            <p className="hv-s5-peek-note">{t("explorer.peekReadOnly")}</p>
          </>
        )}
      </div>
    </div>,
    host,
  );
}
