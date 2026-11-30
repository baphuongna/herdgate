import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Bot,
  ChevronsDownUp,
  ChevronsUpDown,
  Columns2,
  Cpu,
  Edit3,
  Folder,
  FolderOpen,
  FolderTree,
  Layers,
  Plus,
  RefreshCw,
  Rows2,
  Search,
  Terminal as TerminalIcon,
  Trash2,
} from "lucide-react";
import { Badge, type BadgeTone } from "@confluence/components/badge/index";
import "@confluence/components/badge/index.css";
import { Button } from "@confluence/components/button/index";
import "@confluence/components/button/index.css";
import { ContextMenu, type ContextMenuItem } from "@confluence/components/context-menu/index";
import "@confluence/components/context-menu/index.css";
import { AlertDialog, Dialog } from "@confluence/components/dialog/index";
import "@confluence/components/dialog/index.css";
import { DropdownMenu } from "@confluence/components/dropdown-menu/index";
import "@confluence/components/dropdown-menu/index.css";
import { EmptyState } from "@confluence/components/empty-state/index";
import "@confluence/components/empty-state/index.css";
import { IconButton } from "@confluence/components/icon-button/index";
import "@confluence/components/icon-button/index.css";
import { ScrollArea } from "@confluence/components/scroll-area/index";
import "@confluence/components/scroll-area/index.css";
import { SegmentedControl, type SegmentOption } from "@confluence/components/segmented-control/index";
import "@confluence/components/segmented-control/index.css";
import { Skeleton } from "@confluence/components/skeleton/index";
import "@confluence/components/skeleton/index.css";
import { TextField } from "@confluence/components/text-field/index";
import "@confluence/components/text-field/index.css";
import { ToggleGroup, type ToggleGroupItem } from "@confluence/components/toggle-group/index";
import "@confluence/components/toggle-group/index.css";
import { Tooltip } from "@confluence/components/tooltip/index";
import "@confluence/components/tooltip/index.css";
import { TreeView, type TreeNode as CatalogTreeNode } from "@confluence/components/tree-view/index";
import "@confluence/components/tree-view/index.css";
import { displayTitle, type Status, type Terminal, type TerminalMeta, type TreeNode } from "@/lib/model";
import { normalizeText } from "@/lib/text";
import { session, useSession } from "@/lib/client/session";
import { backendOnline } from "@/components/workbench/availability";

type TreeFilter = "all" | "working" | "blocked" | "hc" | "tui";
type TreeMode = "sessions" | "layout";

function statusBadge(status: Status | null | undefined, focused?: boolean): ReactNode {
  if (!status || status.state === "unknown") {
    return focused ? <Badge size="sm" tone="info" dot>active</Badge> : null;
  }
  const map: Record<Exclude<Status["state"], "unknown">, { tone: BadgeTone; text: string; live?: boolean }> = {
    working: { tone: "info", text: "working", live: true },
    blocked: { tone: "warning", text: "needs you" },
    done: { tone: "success", text: "done" },
    idle: { tone: "neutral", text: "idle" },
  };
  const cfg = map[status.state];
  return (
    <Badge size="sm" tone={cfg.tone} dot live={cfg.live}>
      {cfg.text}
    </Badge>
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

export function WorkspaceTree({ onPicked, compact = false, visible = true, waitingKeys }: { onPicked?: () => void; compact?: boolean; visible?: boolean; waitingKeys: ReadonlySet<string> }) {
  const state = useSession();
  const { tree, hcDocTree, selected, splitKey, status, snapshotAt, terminals, metaByKey, inventory } = state;
  const canAct = session.canAct;

  const [query, setQuery] = useState("");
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
  const actionsButton = useRef<HTMLButtonElement>(null);
  const renameInput = useRef<HTMLInputElement>(null);

  // AlertDialog keeps the confirmation open on rejection. Other callers receive a handled failure.
  const mutate = async (verb: string, run: () => Promise<unknown>, inDialog = false): Promise<void> => {
    if (inFlight.current) throw new Error("An Explorer operation is already in progress.");
    const report = inDialog ? setDialogError : setError;
    inFlight.current = true;
    setBusy(true);
    report(null);
    try {
      if (!session.canAct) throw new Error("A current snapshot and an interactive host connection are required.");
      await run();
    } catch (err) {
      report(`Could not ${verb}: ${err instanceof Error ? err.message : String(err)}`);
      throw err;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const withLiveTerminal = (target: Terminal, run: (terminal: Terminal) => Promise<unknown>) => {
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

  const richItems = useMemo((): CatalogTreeNode[] => {
    if (mode === "layout") {
      const decorateDoc = (nodes: readonly TreeNode[]): CatalogTreeNode[] =>
        nodes.map((node) => ({
          id: node.id,
          label: node.label,
          icon: <Layers className="size-3.5 text-(--aui-muted)" aria-hidden="true" />,
          ...(node.meta ? { meta: <Badge size="sm">{node.meta}</Badge> } : {}),
          ...(node.children ? { children: decorateDoc(node.children) } : {}),
        }));
      return decorateDoc(hcDocTree);
    }

    const needle = normalizeText(query.trim());
    const decorate = (nodes: readonly TreeNode[]): CatalogTreeNode[] => {
      const result: CatalogTreeNode[] = [];
      for (const node of nodes) {
        const term = terminalByKey.get(node.id);
        if (term) {
          const meta = metaByKey[term.key];
          if (!matchesTerminal(term, meta, needle)) continue;
          const hasAgent = Boolean(meta?.agentName || (term.status && term.status.state !== "unknown"));
          const title = displayTitle(term, meta);
          const isSplit = !compact && splitKey === term.key;
          result.push({
            id: term.key,
            label: title,
            icon: (
              <span className="inline-flex items-center">
                {hasAgent ? (
                  <Bot
                    className={
                      term.status?.state === "working"
                        ? "size-3.5 text-(--aui-info)"
                        : term.status?.state === "blocked"
                          ? waitingKeys.has(term.key) ? "size-3.5 text-(--aui-warning)" : "size-3.5 text-(--aui-muted)"
                          : "size-3.5 text-(--aui-primary)"
                    }
                    aria-hidden="true"
                  />
                ) : (
                  <TerminalIcon className="size-3.5 text-(--aui-muted)" aria-hidden="true" />
                )}
              </span>
            ),
            meta: (
              <span className="inline-flex items-center gap-1">
                {isSplit && <Badge size="sm" tone="purple">split</Badge>}
                {term.status?.state === "blocked" && !waitingKeys.has(term.key)
                  ? <Badge size="sm">{inventory[term.backend] === "revalidating" ? "Re-checking" : inventory[term.backend] === "pending" ? "Syncing" : "Unavailable"}</Badge> : statusBadge(term.status, term.focused)}
              </span>
            ),
          });
          continue;
        }

        const kids = node.children ? decorate(node.children) : [];
        if ((needle !== "" || filter !== "all") && kids.length === 0) continue;

        const isHcRoot = node.id === "hc";
        const isWorkspace = node.id.startsWith("ws:");
        result.push({
          id: node.id,
          label: node.label,
          icon: (
            <span className="inline-flex items-center">
              {isHcRoot ? (
                <Cpu className="size-3.5 text-(--aui-info)" aria-hidden="true" />
              ) : isWorkspace ? (
                <Folder className="size-3.5 text-(--aui-primary)" aria-hidden="true" />
              ) : (
                <Layers className="size-3.5 text-(--aui-muted)" aria-hidden="true" />
              )}
            </span>
          ),
          ...(isWorkspace
            ? {
                openIcon: (
                  <span className="inline-flex items-center">
                    <FolderOpen className="size-3.5 text-(--aui-primary)" aria-hidden="true" />
                  </span>
                ),
              }
            : {}),
          meta: (
            <span className="inline-flex items-center gap-1 text-[11px] text-(--aui-muted)">
              {kids.length > 0 ? kids.length : "0"}
            </span>
          ),
          children: kids,
        });
      }
      return result;
    };

    return decorate(tree);
  }, [tree, hcDocTree, mode, query, filter, terminalByKey, metaByKey, splitKey, compact, waitingKeys, inventory]);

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
    const nextCollapsed = new Set<string>();
    for (const id of allBranchIds) {
      if (!openSet.has(id)) nextCollapsed.add(id);
    }
    setCollapsedIds(nextCollapsed);
  };

  useEffect(() => {
    if (!visible) return;
    surface.current?.querySelector('[role="treeitem"][aria-selected="true"] > .ui-tvc__row')
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [selected, visible, mode]);

  const rememberOpener = (opener?: HTMLElement) => {
    (opener ?? actionsButton.current)?.focus({ preventScroll: true });
    setDialogError(null);
  };

  const nodeActions = (nodeId: string, opener?: HTMLElement): ContextMenuItem[] => {
    if (nodeId.startsWith("ws:") && canAct && backendOnline(state, "tui")) {
      const wsId = nodeId.slice(3);
      return [
        {
          label: "New tab in workspace",
          icon: <Plus className="size-3.5" aria-hidden="true" />,
          disabled: busy,
          onSelect: () => {
            void mutate("create tab", () => {
              if (!backendOnline(session.state, "tui") || !session.state.workspaces.some((ws) => ws.id === wsId)) throw new Error("This workspace is no longer available.");
              return session.createTuiTab(wsId, "shell");
            }).catch(() => {});
          },
        },
        {
          label: "Refresh snapshot",
          icon: <RefreshCw className="size-3.5" aria-hidden="true" />,
          onSelect: () => void session.refresh(),
        },
      ];
    }

    const term = terminalByKey.get(nodeId);
    if (!term) return [];
    const meta = metaByKey[term.key];
    const items: ContextMenuItem[] = [
      {
        label: "Open in primary pane",
        icon: <TerminalIcon className="size-3.5" aria-hidden="true" />,
        onSelect: () => {
          if (!session.terminal(term.key)) return;
          session.select(term.key);
          onPicked?.();
        },
      },
      ...(!compact ? [{
        label: splitKey === term.key ? "Close side-by-side split" : "Open side-by-side",
        icon: <Columns2 className="size-3.5" aria-hidden="true" />,
        disabled: selected === term.key && splitKey !== term.key,
        onSelect: () => {
          if (session.terminal(term.key)) session.setSplit(splitKey === term.key ? null : term.key);
        },
      }] : []),
    ];

    if (canAct && backendOnline(state, term.backend)) {
      items.push({
        label: "Rename…",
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
            label: "Split pane right",
            icon: <Columns2 className="size-3.5" aria-hidden="true" />,
            disabled: busy,
            onSelect: () => {
              void mutate("split pane", () => withLiveTerminal(term, (terminal) => session.splitTuiPane(terminal, "right"))).catch(() => {});
            },
          },
          {
            label: "Split pane down",
            icon: <Rows2 className="size-3.5" aria-hidden="true" />,
            disabled: busy,
            onSelect: () => {
              void mutate("split pane", () => withLiveTerminal(term, (terminal) => session.splitTuiPane(terminal, "down"))).catch(() => {});
            },
          },
        );
      }
      items.push({
        label: term.backend === "hc" ? "Kill terminal…" : "Close pane…",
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
    return items;
  };

  const buildContextMenu = (target: HTMLElement): ContextMenuItem[] => {
    const row = target.closest<HTMLElement>('[role="treeitem"]');
    return mode === "sessions" && row?.dataset.id ? nodeActions(row.dataset.id, row) : [];
  };

  const filterItems: ToggleGroupItem<TreeFilter>[] = [
    { value: "all", label: "All" },
    { value: "working", label: "Working" },
    { value: "blocked", label: "Needs you" },
    { value: "hc", label: "hc" },
    { value: "tui", label: "tui" },
  ];

  const modeOptions: SegmentOption<TreeMode>[] = [
    { value: "sessions", label: "Sessions" },
    { value: "layout", label: "Layout Doc" },
  ];

  return (
    <section ref={surface} data-compact={compact || undefined} className="hv-explorer-surface flex h-full min-h-0 flex-1 flex-col bg-(--hv-rail)" aria-label="Workspaces">
      <header className="flex flex-col gap-2 border-b border-(--aui-border) p-2.5">
        <div className="flex items-center gap-1.5">
          <FolderTree className="size-4 text-(--aui-primary)" aria-hidden="true" />
          <span className="mr-auto text-[13px] font-medium">{compact ? "Browse" : "Explorer"}</span>
          {snapshotAt && !compact && (
            <span className="font-(--aui-font-mono) text-[11px] text-(--aui-muted)">
              {new Date(snapshotAt).toISOString().slice(11, 19)}
            </span>
          )}
          <Tooltip content="Expand all">
            <IconButton
              size="sm"
              label="Expand all"
              icon={<ChevronsUpDown className="size-3.5" aria-hidden="true" />}
              onClick={() => setCollapsedIds(new Set())}
            />
          </Tooltip>
          <Tooltip content="Collapse all">
            <IconButton
              size="sm"
              label="Collapse all"
              icon={<ChevronsDownUp className="size-3.5" aria-hidden="true" />}
              onClick={() => setCollapsedIds(new Set(allBranchIds))}
            />
          </Tooltip>
          <Tooltip content="Refresh backends">
            <IconButton
              size="sm"
              label="Refresh backends"
              icon={<RefreshCw className="size-3.5" aria-hidden="true" />}
              onClick={() => void session.refresh()}
              disabled={status !== "online"}
            />
          </Tooltip>
        </div>
        {error && (
          <div className="flex items-start gap-2">
            <p role="alert" className="min-w-0 flex-1 wrap-anywhere text-xs text-(--aui-danger)">{error}</p>
            <button type="button" onClick={() => setError(null)} className="rounded px-1 text-xs">Dismiss</button>
          </div>
        )}

        {hcDocTree.length > 0 && (
          <SegmentedControl
            aria-label="Explorer tree source"
            size="sm"
            variant="tray"
            fullWidth
            options={modeOptions}
            value={mode}
            onChange={setMode}
          />
        )}

        {mode === "sessions" && (
          <>
            <TextField
              size="sm"
              aria-label="Filter terminals"
              placeholder="Filter workspaces & panes…"
              prefix={<Search className="size-3.5" aria-hidden="true" />}
              clearable
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onClear={() => setQuery("")}
            />
            <ToggleGroup
              type="single"
              size="sm"
              className="hv-explorer-filters"
              aria-label="Filter by state or backend"
              items={filterItems}
              value={filter}
              onChange={(val) => setFilter((val as TreeFilter | "") || "all")}
            />
          </>
        )}
        {mode === "sessions" && status === "online" && selected && terminalByKey.has(selected) && (
          <DropdownMenu
            align="end"
            aria-label="Current pane actions"
            items={nodeActions(selected).filter((item) => item.label !== "Open in primary pane")}
            trigger={({ triggerProps }) => (
              <Button {...triggerProps} ref={actionsButton} variant="ghost" size="sm" className="max-w-full justify-start" disabled={compact && !canAct}>
                <span className="truncate">Current pane actions</span>
              </Button>
            )}
          />
        )}
      </header>

      <ScrollArea className="min-h-0 flex-1">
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
              title={terminals.length === 0 ? "Nothing behind this host" : "No matching panes"}
              text={
                terminals.length === 0
                  ? "No Herdr session and no herdr-core answered with terminals yet."
                  : "Clear the search or status filter to see all terminals."
              }
            />
          ) : (
            <ContextMenu items={buildContextMenu} aria-label="Workspace actions">
              <div onKeyDownCapture={(event) => {
                if (event.nativeEvent.isComposing || event.keyCode === 229) event.stopPropagation();
              }}>
                <TreeView
                  items={richItems}
                  selected={selected}
                  expanded={expanded}
                  onExpandedChange={onExpandedChange}
                  onSelect={(id) => {
                    if (terminalByKey.has(id)) {
                      session.select(id);
                      onPicked?.();
                    }
                  }}
                  aria-label="Workspaces and terminals"
                />
              </div>
            </ContextMenu>
          )}
        </div>
      </ScrollArea>

      <Dialog
        open={renameTarget !== null}
        initialFocus={renameInput}
        onOpenChange={(open) => { if (!open && !inFlight.current) setRenameTarget(null); }}
        title="Rename pane"
        description={renameTarget?.id}
        size="sm"
        className="hv-workbench-dialog"
        closeButton={!busy}
        closeOnBackdrop={!busy}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => { if (!inFlight.current) setRenameTarget(null); }}>Cancel</Button>
            <Button variant="primary" size="sm" loading={busy} disabled={busy || !canAct || !renameValue.trim()} onClick={saveRename}>Save</Button>
          </div>
        }
      >
        <TextField
          ref={renameInput}
          label="New label"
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
        onOpenChange={(open) => { if (!open) setCloseTarget(null); }}
        className="hv-workbench-dialog"
        title={closeTarget?.backend === "hc" ? "Kill terminal?" : "Close Herdr pane?"}
        description={
          closeTarget
            ? `This will terminate ${displayTitle(closeTarget, metaByKey[closeTarget.key])} (${closeTarget.id}). Running processes inside it will stop.`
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
        confirmLabel={closeTarget?.backend === "hc" ? "Kill terminal" : "Close pane"}
        onConfirm={async () => {
          if (!closeTarget) return;
          await mutate("close pane", () => withLiveTerminal(closeTarget, (terminal) => session.closeTerminal(terminal)), true);
        }}
      >
        {dialogError && <p role="alert" className="wrap-anywhere text-xs text-(--aui-danger)">{dialogError}</p>}
      </AlertDialog>
    </section>
  );
}
