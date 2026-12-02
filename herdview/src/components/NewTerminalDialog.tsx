import { useEffect, useMemo, useRef, useState } from "react";
import { Folder, FolderOpen, Plus } from "lucide-react";
import { Button } from "@confluence/components/button/index";
import "@confluence/components/button/index.css";
import { Dialog } from "@confluence/components/dialog/index";
import "@confluence/components/dialog/index.css";
import { TextField } from "@confluence/components/text-field/index";
import "@confluence/components/text-field/index.css";
import { creationTargets, opAvailable, type CreationTarget } from "@/components/workbench/availability";
import { NewSessionDialog } from "@/components/chat/NewSession";
import { folderChoices, PREFS, pushRecent, readList, writeList } from "@/components/workbench/s5Prefs";
import { DEFAULT_BACKEND_KEY, readDefaultBackend, type DefaultBackend } from "@/lib/client/machines";
import { getPref } from "@/lib/client/prefs";
import { useT } from "@/lib/i18n";
import { session, useSession } from "@/lib/client/session";
import "@/styles/s5.css";

const LABEL: Record<CreationTarget, string> = {
  hc: "herdr-core terminal",
  "tui-tab": "Herdr TUI tab",
  "tui-ws": "Herdr TUI workspace",
  "tui-worktree": "Herdr worktree",
};
/**
 * E13: the runtime the New terminal dialog starts on. `s6.defaultBackend` only *orders* the choices,
 * it never invents one: a backend the host is not reporting online is still not offered.
 */
function defaultFor(targets: CreationTarget[], preferred: DefaultBackend | null): CreationTarget | undefined {
  if (!preferred) return targets[0];
  const wanted: CreationTarget[] = preferred === "hc" ? ["hc"] : ["tui-tab", "tui-ws"];
  return wanted.find((target) => targets.includes(target)) ?? targets[0];
}
const selectClass = "mt-1 block min-h-10 w-full rounded-(--aui-radius-sm) border border-(--aui-border-strong) bg-(--aui-surface) px-2 text-sm focus-visible:outline-2 focus-visible:outline-(--aui-focus)";
const blank = { kind: null as CreationTarget | null, name: "", cwd: "", command: "", machine: "", workspaceId: "", branch: "", base: "", path: "" };

export type ExplorerCreation = { kind: "tui-ws" } | { kind: "tui-tab"; workspaceId: string };

export function NewTerminalDialog({ open, onOpenChange, onCreated, parent }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: () => void;
  /** A row action is locked to that row, not to the backend's current focus. */
  parent?: ExplorerCreation;
}) {
  const { t } = useT();
  const state = useSession();
  const [openedWith] = useState(() => session.state.hello);
  const { hello, status, machines, workspaces, terminals, metaByKey } = state;
  const [draft, setDraft] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [wizard, setWizard] = useState(false);
  const inFlight = useRef(false);
  const nameInput = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const baseTargets = creationTargets(state, workspaces.length);
  // C17: creating a worktree needs `worktree.create`; the tab list only offers it when it is answerable.
  const targets = useMemo<CreationTarget[]>(
    () => (opAvailable(state, "worktree.create", session.canAct, "tui") === "ok" ? [...baseTargets, "tui-worktree"] : baseTargets),
    [baseTargets, state],
  );
  // E13: the preferred backend only orders the choices above; it never adds one.
  const preferred = readDefaultBackend(getPref<string>(DEFAULT_BACKEND_KEY, ""));
  const defaultTarget = defaultFor(targets, preferred);
  const kind = parent?.kind ?? draft.kind ?? defaultTarget;
  const canAct = session.canAct;
  const defaultWorkspace = (workspaces.find((ws) => ws.focused) ?? workspaces[0])?.id ?? "";
  const workspaceId = parent?.kind === "tui-tab" ? parent.workspaceId : draft.workspaceId || defaultWorkspace;
  const workspaceLabel = workspaces.find((ws) => ws.id === workspaceId)?.label ?? workspaceId;
  const machine = draft.machine;
  const missingWorkspace = (kind === "tui-tab" || kind === "tui-worktree") && !workspaces.some((ws) => ws.id === workspaceId);
  const missingMachine = kind === "hc" && !!machine && !machines.some((m) => m.id === machine);
  const unavailable = status !== "online" ? "Connect to a host before creating a terminal."
    : hello?.scope === "read" ? "This host connection is read only. Interactive access is required to create a terminal."
    : !kind ? "No backend on this host is available for creation."
    : missingWorkspace ? "The selected workspace is no longer available. Choose another workspace or creation target."
    : missingMachine ? "The selected machine is no longer available. Choose another machine."
    : !targets.includes(kind) ? "The selected creation target is no longer available."
    : !canAct ? "Creation is unavailable until the backend snapshot is current."
    : parent && (state.inventory.tui !== "current" || hello !== openedWith) ? t("explorer.creationStale")
    : null;
  const shownTargets = kind && !targets.includes(kind) ? [kind, ...targets] : targets;
  // C05: the folders this device opened before, then the working directories already open here.
  const folders = useMemo(() => folderChoices(readList(PREFS.recentFolders), terminals, metaByKey), [terminals, metaByKey, open]);

  useEffect(() => {
    if (!open) {
      setDraft(blank);
      setError(null);
    } else if (defaultTarget) {
      setDraft((previous) => previous.kind ? previous : { ...blank, kind: defaultTarget, workspaceId: defaultWorkspace });
    }
  }, [open, defaultTarget, defaultWorkspace]);

  const dismiss = () => { if (!inFlight.current) onOpenChange(false); };
  const useFolder = (path: string) => {
    setDraft((previous) => ({ ...previous, cwd: path }));
    writeList(PREFS.recentFolders, pushRecent(readList(PREFS.recentFolders), path));
  };
  const submit = async () => {
    if (!open || inFlight.current || unavailable || !kind) return;
    const live = session.state;
    if (parent && (live.inventory.tui !== "current" || live.hello !== openedWith)) {
      setError(t("explorer.creationStale"));
      return;
    }
    if (!session.canAct || !targets.includes(kind)) {
      setError("The selected backend is no longer available for creation.");
      return;
    }
    if ((kind === "tui-tab" || kind === "tui-worktree") && (!workspaceId || !live.workspaces.some((ws) => ws.id === workspaceId))) {
      setError("The selected workspace is no longer available.");
      return;
    }
    if (kind === "hc" && machine && !live.machines.some((m) => m.id === machine)) {
      setError("The selected machine is no longer available.");
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      if (kind === "hc") {
        await session.createHcTerminal({ name: draft.name, cwd: draft.cwd, line: draft.command, on: machine || undefined });
      } else if (kind === "tui-tab" && workspaceId) {
        await session.createTuiTab(workspaceId, draft.name || "shell", draft.cwd || undefined);
      } else if (kind === "tui-ws") {
        await session.createTuiWorkspace({ label: draft.name, cwd: draft.cwd });
      } else if (kind === "tui-worktree") {
        await session.createTuiWorktree({ label: draft.name, branch: draft.branch, base: draft.base, path: draft.path, workspaceId });
      }
      if (draft.cwd) writeList(PREFS.recentFolders, pushRecent(readList(PREFS.recentFolders), draft.cwd));
      onCreated?.();
      onOpenChange(false);
    } catch (err) {
      setError(`Could not create: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const withFolder = kind === "tui-tab" || kind === "tui-ws" || kind === "hc";

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => { if (!next) dismiss(); }}
      title={parent?.kind === "tui-ws" ? t("explorer.newSpace") : parent ? t("explorer.tabIn", { space: workspaceLabel }) : "New terminal or workspace"}
      size="sm"
      initialFocus={parent ? nameInput : undefined}
      className={parent ? "hv-workbench-dialog hv-explorer-create" : "hv-workbench-dialog"}
      aria-busy={busy || undefined}
      closeButton={!busy}
      closeOnBackdrop={!busy}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" size="sm" disabled={busy} onClick={dismiss}>Cancel</Button>
          {/* S7b (F26): the agent wizard, beside the plain shell creation it builds on. */}
          {!parent && <Button variant="secondary" size="sm" disabled={busy} onClick={() => { dismiss(); setWizard(true); }}>Agent…</Button>}
          <Button variant="primary" size="sm" loading={busy} disabled={busy || unavailable !== null} icon={<Plus size={14} />} onClick={() => void submit()}>
            {busy ? "Creating…" : "Create"}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3 text-sm">
        {!parent && shownTargets.length > 1 && (
          <label className="font-medium">
            Create a
            <select className={selectClass} value={kind} disabled={busy || !canAct} onChange={(event) => {
              const value = targets.find((item) => item === event.target.value);
              if (value) setDraft({ ...blank, kind: value, workspaceId: defaultWorkspace });
              setError(null);
            }}>
              {shownTargets.map((item) => <option key={item} value={item} disabled={!targets.includes(item)}>{LABEL[item]}</option>)}
            </select>
          </label>
        )}
        {!parent && shownTargets.length === 1 && kind && <p className="font-medium">{LABEL[kind]}</p>}
        {kind === "tui-ws" && <p className="text-xs text-(--aui-muted)">{t("explorer.spaceStartsShell")}</p>}
        {!parent && (kind === "tui-tab" || kind === "tui-worktree") && (
          <label className="font-medium">
            Workspace
            <select className={selectClass} disabled={busy || !canAct} value={workspaceId} onChange={(event) => setDraft({ ...draft, workspaceId: event.target.value })}>
              {missingWorkspace && <option value={workspaceId} disabled>Unavailable workspace</option>}
              {workspaces.map((ws) => <option key={ws.id} value={ws.id}>{ws.label}</option>)}
            </select>
          </label>
        )}
        {kind === "tui-worktree" && (
          <>
            <TextField label="Branch" optional placeholder="Leave empty to reuse the current branch" value={draft.branch} disabled={busy || !canAct} onChange={(event) => setDraft({ ...draft, branch: event.target.value })} />
            <TextField label="Base revision" optional placeholder="HEAD" value={draft.base} disabled={busy || !canAct} onChange={(event) => setDraft({ ...draft, base: event.target.value })} />
            <TextField label="Checkout path" optional placeholder="Herdr suggests a path under its worktree root" value={draft.path} disabled={busy || !canAct} onChange={(event) => setDraft({ ...draft, path: event.target.value })} />
            <p className="text-xs text-(--aui-muted)">Runs <code>git worktree add</code> on the Herdr host. The operator endpoint does not allow this.</p>
          </>
        )}
        {withFolder && (
          <>
            <TextField ref={nameInput} label={kind === "hc" ? "Label" : kind === "tui-ws" ? t("explorer.spaceName") : "Tab label"} optional value={draft.name} disabled={busy || !canAct} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
            {kind === "hc" && (machines.length > 0 || missingMachine) && (
              <label className="font-medium">
                Machine
                <select className={selectClass} disabled={busy || !canAct} value={draft.machine} onChange={(event) => setDraft({ ...draft, machine: event.target.value })}>
                  {missingMachine && <option value={draft.machine} disabled>Unavailable machine</option>}
                  <option value="">Local host (default)</option>
                  {machines.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
              </label>
            )}
            <TextField label="Working directory" optional value={draft.cwd} disabled={busy || !canAct} onChange={(event) => setDraft({ ...draft, cwd: event.target.value })} />
            {kind === "hc" && (
              <TextField label="Initial command" optional placeholder="Leave empty for an interactive shell" value={draft.command} disabled={busy || !canAct} onChange={(event) => setDraft({ ...draft, command: event.target.value })} />
            )}
          </>
        )}
        {withFolder && folders.length > 0 && (
          <div className="flex flex-col gap-1" data-testid="s5-recent-folders">
            <span className="text-xs font-medium text-(--aui-muted)">Recent folders</span>
            <div className="hv-s5-chips flex flex-wrap gap-1">
              {folders.map((path: string) => (
                <button
                  key={path}
                  type="button"
                  className="inline-flex max-w-full items-center gap-1 rounded-(--aui-radius-sm) border border-(--aui-border) px-1.5 py-0.5 text-[11px] hover:border-(--aui-primary)"
                  disabled={busy || !canAct}
                  title={path}
                  aria-label={`Use folder ${path}`}
                  onClick={() => useFolder(path)}
                >
                  <FolderOpen className="size-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">{path.split(/[\\/]/).filter(Boolean).at(-1) ?? path}</span>
                </button>
              ))}
            </div>
            <p className="m-0 text-[11px] text-(--aui-muted)">
              <Folder className="mr-1 inline size-3" aria-hidden="true" />
              Only folders already open here or used before are listed: Herdr 0.9.5 and herdr-core expose no folder listing or creation method, so browsing is not offered.
            </p>
          </div>
        )}
        {unavailable && <p role="status" className="text-xs text-(--aui-muted)">{unavailable}</p>}
        {error && <p role="alert" className="wrap-anywhere text-xs text-(--aui-danger)">{error}</p>}
      </div>
      <NewSessionDialog open={wizard} onOpenChange={setWizard} onCreated={onCreated} />
    </Dialog>
  );
}
