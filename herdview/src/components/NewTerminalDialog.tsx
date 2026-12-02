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
import { useT, type MessageKey } from "@/lib/i18n";
import { session, useSession } from "@/lib/client/session";
import { notifyError } from "@/lib/client/notify";
import "@/styles/s5.css";

type CreateKind = CreationTarget | "tui-pane";
const LABEL: Record<CreateKind, MessageKey> = {
  "tui-pane": "create.target.tuiPane",
  hc: "create.target.hc",
  "tui-tab": "create.target.tuiTab",
  "tui-ws": "create.target.tuiWs",
  "tui-worktree": "create.target.tuiWorktree",
};
/**
 * E13: the runtime the New terminal dialog starts on. `s6.defaultBackend` only *orders* the choices,
 * it never invents one: a backend the host is not reporting online is still not offered.
 */
function defaultFor(targets: CreateKind[], preferred: DefaultBackend | null): CreateKind | undefined {
  if (!preferred) return targets[0];
  const wanted: CreateKind[] = preferred === "hc" ? ["hc"] : ["tui-pane", "tui-tab", "tui-ws"];
  return wanted.find((target) => targets.includes(target)) ?? targets[0];
}
const selectClass = "mt-1 block min-h-10 w-full rounded-(--aui-radius-sm) border border-(--aui-border-strong) bg-(--aui-surface) px-2 text-sm focus-visible:outline-2 focus-visible:outline-(--aui-focus)";
const blank = { kind: null as CreateKind | null, name: "", cwd: "", command: "", machine: "", workspaceId: "", branch: "", base: "", path: "", direction: "right" as "right" | "down" };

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
  const [anchor, setAnchor] = useState<{ key: string; hello: typeof openedWith } | null>(null);
  const { hello, status, machines, workspaces, terminals, metaByKey, selected } = state;
  const [draft, setDraft] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [wizard, setWizard] = useState(false);
  const inFlight = useRef(false);
  const nameInput = useRef<HTMLInputElement>(null);
  const typeSelect = useRef<HTMLSelectElement>(null);
  const [error, setError] = useState<string | null>(null);
  // After the form opens, a selection or host change cannot retarget the split.
  const paneKey = draft.kind ? anchor?.key : selected;
  const pane = terminals.find((item) => item.key === paneKey && item.backend === "tui");
  const canSplit = !parent && !!pane && (!anchor || anchor.hello === hello) && state.inventory.tui === "current"
    && opAvailable(state, "pane.split", session.canAct, "tui") === "ok";
  const targets: CreateKind[] = creationTargets(state, workspaces.length);
  if (canSplit) targets.push("tui-pane");
  if (opAvailable(state, "worktree.create", session.canAct, "tui") === "ok") targets.push("tui-worktree");
  // §8.9: prefer a new pane in the selected Herdr tab. Otherwise honour the saved runtime.
  const preferred = readDefaultBackend(getPref<string>(DEFAULT_BACKEND_KEY, ""));
  const defaultTarget = canSplit ? "tui-pane" : defaultFor(targets, preferred);
  const kind = parent?.kind ?? draft.kind ?? defaultTarget;
  const canAct = session.canAct;
  const defaultWorkspace = (workspaces.find((ws) => ws.focused) ?? workspaces[0])?.id ?? "";
  const workspaceId = parent?.kind === "tui-tab" ? parent.workspaceId : draft.workspaceId || defaultWorkspace;
  const workspaceLabel = workspaces.find((ws) => ws.id === workspaceId)?.label ?? workspaceId;
  const machine = draft.machine;
  const missingWorkspace = (kind === "tui-tab" || kind === "tui-worktree") && !workspaces.some((ws) => ws.id === workspaceId);
  const missingMachine = kind === "hc" && !!machine && !machines.some((m) => m.id === machine);
  const unavailable = status !== "online" ? t("create.offline")
    : hello?.scope === "read" ? t("create.readOnly")
    : !kind ? t("create.noBackend")
    : kind === "tui-pane" && !canSplit ? t("create.paneGone")
    : missingWorkspace ? t("create.workspaceGone")
    : missingMachine ? t("create.machineGone")
    : !targets.includes(kind) ? t("create.targetGone")
    : !canAct ? t("create.needsCurrent")
    : parent && (state.inventory.tui !== "current" || hello !== openedWith) ? t("explorer.creationStale")
    : null;
  const shownTargets = kind && !targets.includes(kind) ? [kind, ...targets] : targets;
  // C05: the folders this device opened before, then the working directories already open here.
  const folders = useMemo(() => folderChoices(readList(PREFS.recentFolders), terminals, metaByKey), [terminals, metaByKey, open]);

  useEffect(() => {
    if (!open) {
      setDraft(blank);
      setError(null);
      setAnchor(null);
    } else if (!draft.kind && defaultTarget) {
      setAnchor(!parent && canSplit && pane ? { key: pane.key, hello } : null);
      setDraft({ ...blank, kind: defaultTarget, workspaceId: defaultWorkspace });
    }
  }, [open, draft.kind, defaultTarget, defaultWorkspace, parent, canSplit, pane, hello]);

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
      setError(t("create.backendGone"));
      return;
    }
    if ((kind === "tui-tab" || kind === "tui-worktree") && (!workspaceId || !live.workspaces.some((ws) => ws.id === workspaceId))) {
      setError(t("create.workspaceGoneShort"));
      return;
    }
    const splitPane = anchor && anchor.hello === live.hello && live.inventory.tui === "current" ? session.terminal(anchor.key) : null;
    if (kind === "tui-pane" && (!splitPane || splitPane.backend !== "tui")) {
      setError(t("create.paneGone"));
      return;
    }
    if (kind === "hc" && machine && !live.machines.some((m) => m.id === machine)) {
      setError(t("create.machineGone"));
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      if (kind === "hc") {
        await session.createHcTerminal({ name: draft.name, cwd: draft.cwd, line: draft.command, on: machine || undefined });
      } else if (kind === "tui-pane" && splitPane) {
        await session.splitTuiPane(splitPane, draft.direction);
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
      setError(t("create.errorTpl", { error: err instanceof Error ? err.message : String(err) }));
      notifyError(err); // S3c: the dialog keeps its inline detail; the toast is the sentence.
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
      title={parent?.kind === "tui-ws" ? t("explorer.newSpace") : parent ? t("explorer.tabIn", { space: workspaceLabel }) : t("create.title")}
      size="sm"
      initialFocus={!parent && shownTargets.length > 1 ? typeSelect : withFolder ? nameInput : undefined}
      closeLabel={t("common.close")}
      className={parent ? "hv-workbench-dialog hv-explorer-create" : "hv-workbench-dialog"}
      description={t("create.desc")}
      aria-busy={busy || undefined}
      closeButton={!busy}
      closeOnBackdrop={!busy}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" size="sm" disabled={busy} onClick={dismiss}>{t("common.cancel")}</Button>
          {/* S7b (F26): the agent wizard, beside the plain shell creation it builds on. */}
          {!parent && <Button variant="secondary" size="sm" disabled={busy} onClick={() => { dismiss(); setWizard(true); }}>{t("create.agent")}</Button>}
          <Button variant="primary" size="sm" loading={busy} disabled={busy || unavailable !== null} icon={<Plus size={14} />} onClick={() => void submit()}>
            {busy ? t("common.creating") : t("common.create")}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3 text-sm">
        {!parent && shownTargets.length > 1 && (
          <label className="font-medium">
            {t("create.createA")}
            <select ref={typeSelect} className={selectClass} value={kind} disabled={busy || !canAct} onChange={(event) => {
              const value = targets.find((item) => item === event.target.value);
              if (value) setDraft({ ...blank, kind: value, workspaceId: defaultWorkspace });
              setError(null);
            }}>
              {shownTargets.map((item) => <option key={item} value={item} disabled={!targets.includes(item)}>{t(LABEL[item])}</option>)}
            </select>
          </label>
        )}
        {!parent && shownTargets.length === 1 && kind && <p className="font-medium">{t(LABEL[kind])}</p>}
        {kind === "tui-ws" && <p className="text-xs text-(--aui-muted)">{t("explorer.spaceStartsShell")}</p>}
        {kind === "tui-pane" && (
          <label className="font-medium">
            {t("create.splitDirection")}
            <select className={selectClass} value={draft.direction} disabled={busy || !canAct}
              onChange={(event) => setDraft({ ...draft, direction: event.target.value === "down" ? "down" : "right" })}>
              <option value="right">{t("explorer.splitRight")}</option>
              <option value="down">{t("explorer.splitDown")}</option>
            </select>
          </label>
        )}
        {!parent && (kind === "tui-tab" || kind === "tui-worktree") && (
          <label className="font-medium">
            {t("create.workspace")}
            <select className={selectClass} disabled={busy || !canAct} value={workspaceId} onChange={(event) => setDraft({ ...draft, workspaceId: event.target.value })}>
              {missingWorkspace && <option value={workspaceId} disabled>{t("create.workspaceMissing")}</option>}
              {workspaces.map((ws) => <option key={ws.id} value={ws.id}>{ws.label}</option>)}
            </select>
          </label>
        )}
        {kind === "tui-worktree" && (
          <>
            <TextField label={t("create.branch")} optional placeholder={t("create.branchHint")} value={draft.branch} disabled={busy || !canAct} onChange={(event) => setDraft({ ...draft, branch: event.target.value })} />
            <TextField label={t("create.base")} optional placeholder="HEAD" value={draft.base} disabled={busy || !canAct} onChange={(event) => setDraft({ ...draft, base: event.target.value })} />
            <TextField label={t("create.checkoutPath")} optional placeholder={t("create.checkoutHint")} value={draft.path} disabled={busy || !canAct} onChange={(event) => setDraft({ ...draft, path: event.target.value })} />
            <p className="text-xs text-(--aui-muted)">{t("create.worktreeHint")}</p>
          </>
        )}
        {withFolder && (
          <>
            <TextField ref={nameInput} label={kind === "hc" ? t("create.label") : kind === "tui-ws" ? t("explorer.spaceName") : t("create.tabLabel")} optional value={draft.name} disabled={busy || !canAct} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
            {kind === "hc" && (machines.length > 0 || missingMachine) && (
              <label className="font-medium">
                {t("create.machine")}
                <select className={selectClass} disabled={busy || !canAct} value={draft.machine} onChange={(event) => setDraft({ ...draft, machine: event.target.value })}>
                  {missingMachine && <option value={draft.machine} disabled>{t("create.machineMissing")}</option>}
                  <option value="">{t("create.localhostDefault")}</option>
                  {machines.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
              </label>
            )}
            <TextField label={t("create.workingDir")} optional value={draft.cwd} disabled={busy || !canAct} onChange={(event) => setDraft({ ...draft, cwd: event.target.value })} />
            {kind === "hc" && (
              <TextField label={t("create.initialCommand")} optional placeholder={t("create.initialCommandHint")} value={draft.command} disabled={busy || !canAct} onChange={(event) => setDraft({ ...draft, command: event.target.value })} />
            )}
          </>
        )}
        {withFolder && folders.length > 0 && (
          <div className="flex flex-col gap-1" data-testid="s5-recent-folders">
            <span className="text-xs font-medium text-(--aui-muted)">{t("create.recentFolders")}</span>
            <div className="hv-s5-chips flex flex-wrap gap-1">
              {folders.map((path: string) => (
                <button
                  key={path}
                  type="button"
                  className="inline-flex max-w-full items-center gap-1 rounded-(--aui-radius-sm) border border-(--aui-border) px-1.5 py-0.5 text-[11px] hover:border-(--aui-primary)"
                  disabled={busy || !canAct}
                  title={path}
                  aria-label={t("create.useFolderAria", { folder: path.split(/[\\/]/).filter(Boolean).at(-1) ?? path })}
                  onClick={() => useFolder(path)}
                >
                  <FolderOpen className="size-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">{path.split(/[\\/]/).filter(Boolean).at(-1) ?? path}</span>
                </button>
              ))}
            </div>
            <p className="m-0 text-[11px] text-(--aui-muted)">
              <Folder className="mr-1 inline size-3" aria-hidden="true" />
              {t("create.foldersNote")}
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
