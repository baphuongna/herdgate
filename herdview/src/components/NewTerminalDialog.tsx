import { useEffect, useMemo, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@tavrix/components/button/index";
import "@tavrix/components/button/index.css";
import { DialogSurface, Segmented, Field, TextField, Select, Checkbox, type SelectOption } from "@/components/kit";
import "@/styles/kit.css"; // the kit recipes' own rules (§6): sheet 70dvh, grab handle, header 44, footer 52
import { backendOnline, opAvailable } from "@/components/workbench/availability";
import { NewSessionDialog } from "@/components/chat/NewSession";
import { folderChoices, PREFS, pushRecent } from "@/components/workbench/s5Prefs";
import { defaultKind, type NewKind } from "@/lib/client/new-defaults";
import { shouldEnterCreate } from "@/lib/client/enter-create";
import { useT, type MessageKey } from "@/lib/i18n";
import { hostLabelOf, hosts, useHost, useHosts, useSession } from "@/lib/client/hosts";
import { createTargetAllowed } from "@/lib/client/create-target";
import { notifyError } from "@/lib/client/notify";
import "@/styles/s5.css";

/**
 * S2e: the one "New…" dialog (blueprint §8.9) — one kit Dialog on the 560 rung for all four kinds
 * (Space · Tab · Pane · Terminal, a Segmented under the title; a worktree is a Tab option, not a
 * fifth kind), the fields each kind needs, a one-line preview of where the result lands in the
 * Explorer, and the footer's single primary "Create {kind}". On ≤ 560 px frames the same surface
 * is a Sheet (70dvh, grab handle, Esc). Every door opens this one component with `kind` (the
 * context default comes from `defaultKind`); the `spaceId` a Space row passes only targets the
 * new Tab, it never locks the Segmented. The glossary's "New terminal" stays the name of the
 * herdr-core pane kind (§9.1).
 */
const KIND_LABEL: Record<NewKind, MessageKey> = {
  space: "create.kind.space",
  tab: "create.kind.tab",
  pane: "create.kind.pane",
  terminal: "create.kind.terminal",
};
const KINDS: readonly NewKind[] = ["space", "tab", "pane", "terminal"];

const blank = {
  kind: null as NewKind | null,
  name: "",
  cwd: "",
  command: "",
  machine: "",
  workspaceId: "",
  direction: "right" as "right" | "down",
  worktree: false,
  branch: "",
  base: "",
  path: "",
};

/** The frames the ladder turns into a Sheet (§5.4: every dialog ≤ 560 px). */
const SHEET_QUERY = "(max-width: 560px)";

export function NewTerminalDialog({ open, onOpenChange, onCreated, kind, spaceId }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: () => void;
  /** The kind this door opens on; omitted falls back to the Workbench context default. */
  kind?: NewKind;
  /** A Space row action: the new Tab targets that Space, not the backend's current focus (E1). */
  spaceId?: string;
}) {
  const session = useHost();
  const { t } = useT();
  const state = useSession();
  const fleet = useHosts();
  const openedHost = useRef<{ id: string; label: string; invalid: boolean } | null>(null);
  if (open && !openedHost.current) openedHost.current = { id: session.id, label: hostLabelOf(session, t("explorer4.localHost")), invalid: false };
  if (open && openedHost.current && fleet.active.id !== openedHost.current.id) openedHost.current.invalid = true;
  if (!open) openedHost.current = null;
  const [creationFailed, setCreationFailed] = useState(false);
  const [openedWith] = useState(() => session.state.hello);
  const [anchor, setAnchor] = useState<{ key: string; hello: typeof openedWith } | null>(null);
  const { hello, status, machines, workspaces, terminals, metaByKey, selected } = state;
  const [draft, setDraft] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [wizard, setWizard] = useState(false);
  const [sheet, setSheet] = useState(() => window.matchMedia(SHEET_QUERY).matches);
  const inFlight = useRef(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const media = window.matchMedia(SHEET_QUERY);
    const onChange = () => setSheet(media.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  // After the form opens, a selection or host change cannot retarget the split. A passed
  // `spaceId` only targets the Tab kind's workspace — it never locks the Segmented, so Pane stays
  // offered from the tab strip's "+" too.
  const paneKey = draft.kind ? anchor?.key : selected;
  const pane = terminals.find((item) => item.key === paneKey && item.backend === "tui");
  const canSplit = !!pane && (!anchor || anchor.hello === hello) && state.inventory.tui === "current"
    && opAvailable(state, "pane.split", session.canAct, "tui") === "ok";
  const canAct = session.canAct;
  const defaultWorkspace = (workspaces.find((ws) => ws.focused) ?? workspaces[0])?.id ?? "";
  const hcOnline = backendOnline(state, "hc");
  const tuiOnline = backendOnline(state, "tui");
  const offline = status !== "online" ? t("create.offline") : hello?.scope === "read" ? t("create.readOnly") : null;
  const backendReason = (backend: "hc" | "tui") => offline ?? t(backend === "hc" ? "create.backendOffline.hc" : "create.backendOffline.tui");
  const splitOp = opAvailable(state, "pane.split", session.canAct, "tui");
  const splitReason = splitOp === "ok" ? null : splitOp.reason;
  /** One honest reason per unavailable kind — never invented (§8.9 A). */
  const kindReason: Record<NewKind, string | null> = {
    space: !tuiOnline ? backendReason("tui") : !canAct ? offline ?? t("create.needsCurrent") : null,
    tab: !tuiOnline ? backendReason("tui") : workspaces.length === 0 ? t("create.tabNeedsSpace") : !canAct ? offline ?? t("create.needsCurrent") : null,
    pane: splitReason ?? (!pane ? t("create.paneGone") : null),
    terminal: !hcOnline ? backendReason("hc") : !canAct ? offline ?? t("create.needsCurrent") : null,
  };
  const activeKind: NewKind = draft.kind ?? kind ?? defaultKind({ view: "workbench", spaces: workspaces.length, canSplit, hcOnline });
  const workspaceId = spaceId ?? (draft.workspaceId || defaultWorkspace);
  const workspaceLabel = workspaces.find((ws) => ws.id === workspaceId)?.label ?? workspaceId;
  const machine = draft.machine;
  const missingWorkspace = activeKind === "tab" && !workspaces.some((ws) => ws.id === workspaceId);
  const missingMachine = activeKind === "terminal" && !!machine && !machines.some((m) => m.id === machine);
  const staleParent = !!spaceId && (state.inventory.tui !== "current" || hello !== openedWith);
  const unavailable = offline
    ?? kindReason[activeKind]
    ?? (missingWorkspace ? t("create.workspaceGone") : null)
    ?? (missingMachine ? t("create.machineGone") : null)
    ?? (staleParent ? t("explorer.creationStale") : null)
    ?? (!canAct ? t("create.needsCurrent") : null);
  // C05: the folders this device opened before, then the working directories already open here.
  const folders = useMemo(() => folderChoices(session.prefs.readList(PREFS.recentFolders), terminals, metaByKey), [terminals, metaByKey, open]);

  useEffect(() => {
    if (!open) {
      setDraft(blank);
      setError(null);
      setCreationFailed(false);
      setAnchor(null);
    } else if (openedHost.current?.invalid) {
      setDraft(blank);
      setAnchor(null);
      setError(t("create.targetChanged"));
    } else if (!draft.kind) {
      setAnchor(canSplit && pane ? { key: pane.key, hello } : null);
      setDraft({ ...blank, kind: kind ?? activeKind, workspaceId: spaceId ?? defaultWorkspace });
    }
  }, [open, draft.kind, kind, activeKind, defaultWorkspace, spaceId, canSplit, pane, hello, fleet.active.id, t]);

  const dismiss = () => { if (!inFlight.current) onOpenChange(false); };
  const useFolder = (path: string) => {
    setDraft((previous) => ({ ...previous, cwd: path }));
    session.prefs.writeList(PREFS.recentFolders, pushRecent(session.prefs.readList(PREFS.recentFolders), path));
  };
  const submit = async () => {
    if (!open || inFlight.current || creationFailed) return;
    const target = openedHost.current;
    if (!target || target.invalid || !createTargetAllowed(target.id, hosts.active.id, session.state.status, session.canAct)) {
      if (target && target.id !== hosts.active.id) target.invalid = true;
      setDraft(blank);
      setError(t("create.targetChanged"));
      return;
    }
    if (unavailable || !draft.kind) return;
    const live = session.state;
    if (staleParent || (spaceId && (live.inventory.tui !== "current" || live.hello !== openedWith))) {
      setError(t("explorer.creationStale"));
      return;
    }
    if (!session.canAct) {
      setError(t("create.backendGone"));
      return;
    }
    if (draft.kind === "tab" && (!workspaceId || !live.workspaces.some((ws) => ws.id === workspaceId))) {
      setError(t("create.workspaceGoneShort"));
      return;
    }
    const splitPane = anchor && anchor.hello === live.hello && live.inventory.tui === "current" ? session.terminal(anchor.key) : null;
    if (draft.kind === "pane" && (!splitPane || splitPane.backend !== "tui")) {
      setError(t("create.paneGone"));
      return;
    }
    if (draft.kind === "terminal" && machine && !live.machines.some((m) => m.id === machine)) {
      setError(t("create.machineGone"));
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      if (draft.kind === "terminal") {
        await session.createHcTerminal({ name: draft.name, line: draft.command, on: machine || undefined });
      } else if (draft.kind === "pane" && splitPane) {
        await session.splitTuiPane(splitPane, draft.direction);
      } else if (draft.kind === "tab" && draft.worktree) {
        await session.createTuiWorktree({ label: draft.name, branch: draft.branch, base: draft.base, path: draft.path, workspaceId });
      } else if (draft.kind === "tab" && workspaceId) {
        await session.createTuiTab(workspaceId, draft.name || "shell", draft.cwd || undefined);
      } else if (draft.kind === "space") {
        await session.createTuiWorkspace({ label: draft.name, cwd: draft.cwd });
      }
      if (draft.cwd) session.prefs.writeList(PREFS.recentFolders, pushRecent(session.prefs.readList(PREFS.recentFolders), draft.cwd));
      onCreated?.();
      onOpenChange(false);
    } catch (err) {
      setCreationFailed(true);
      setError(t("create.errorTpl", { error: err instanceof Error ? err.message : String(err) }));
      notifyError(err); // S3c: the dialog keeps its inline detail; the toast is the sentence.
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };
  /** Enter in a field creates — one form, one primary action (§8.9 C). */
  const enterCreates = {
    onKeyDown: (event: React.KeyboardEvent<HTMLInputElement>) => {
      if (shouldEnterCreate({ key: event.key, defaultPrevented: event.defaultPrevented, isComposing: event.nativeEvent.isComposing, keyCode: event.nativeEvent.keyCode })) {
        event.preventDefault();
        void submit();
      }
    },
  };

  // The one-line destination preview (§8.9 D): what the Explorer will show once it lands.
  const preview = useMemo(() => {
    const name = draft.name.trim();
    const spaceLabel = activeKind === "space" ? name || t("create.preview.newSpace") : workspaceLabel || t("create.preview.newSpace");
    if (activeKind === "terminal") {
      return [t("create.preview.hcRoot"), name || t("create.preview.newTerminal")];
    }
    if (activeKind === "space") {
      return [spaceLabel, t("create.preview.newTab"), t("create.preview.pane", { n: 1 })];
    }
    const tab = activeKind === "pane" ? (pane && pane.tabId ? state.tabs.find((item) => item.id === pane.tabId) : undefined) : undefined;
    const tabLabel = activeKind === "pane"
      ? (tab?.label ?? (pane ? metaByKey[pane.key]?.tabLabel : undefined) ?? t("create.preview.newTab"))
      : (name || t("create.preview.newTab"));
    const inTab = activeKind === "pane" && pane?.tabId ? terminals.filter((item) => item.backend === "tui" && item.tabId === pane.tabId).length : 0;
    return [spaceLabel, tabLabel, t("create.preview.pane", { n: activeKind === "pane" ? inTab + 1 : 1 })];
  }, [activeKind, draft.name, workspaceLabel, pane, state.tabs, terminals, metaByKey, t]);

  const recentFolderOptions: SelectOption[] = useMemo(() => folders.map((path: string) => {
    const parts = path.split(/[\\/]/).filter(Boolean);
    return { value: path, label: parts.at(-1) ?? path, description: path };
  }), [folders]);

  const directionOptions = [
    { value: "right", label: t("explorer.splitRight") },
    { value: "down", label: t("explorer.splitDown") },
  ] as const;
  const disabledReasons = offline ? [] : [...new Set(KINDS.filter((item) => item !== activeKind && kindReason[item] != null).map((item) => kindReason[item]!))];

  return (
    <DialogSurface
      open={open}
      onOpenChange={(next) => { if (!next) dismiss(); }}
      title={t("create.title")}
      description={t("create.desc")}
      size="md"
      sheet={sheet}
      className="hv-workbench-dialog"
      testId="hv-new-dialog"
      closeOnBackdrop={!busy}
      hints={[
        { keys: "enter", label: t("kit.dialog.hint.create") },
        { keys: "esc", label: t("kit.dialog.hint.cancel") },
      ]}
      footerSecondary={
        <>
          <Button variant="ghost" size="sm" disabled={busy} onClick={dismiss}>{t("common.cancel")}</Button>
          {/* S7b (F26): the agent wizard, beside the plain shell creation it builds on. */}
          {!spaceId && <Button variant="secondary" size="sm" disabled={busy} onClick={() => setWizard(true)}>{t("create.agent")}</Button>}
        </>
      }
      footerPrimary={
        <Button variant="primary" size="sm" loading={busy} disabled={busy || creationFailed || unavailable !== null || openedHost.current?.invalid === true} icon={<Plus size={14} />} onClick={() => void submit()}>
          {busy ? t("common.creating") : t("create.submit", { kind: t(KIND_LABEL[activeKind]) })}
        </Button>
      }
    >
      <div className="flex flex-col gap-3 text-sm">
        {!openedHost.current?.invalid && <>
        <Segmented<NewKind>
          label={t("create.createA")}
          testId="hv-new-kind"
          options={KINDS.map((item) => ({ value: item, label: t(KIND_LABEL[item]), disabled: busy || creationFailed || kindReason[item] != null }))}
          value={activeKind}
          onChange={(next) => { setDraft((previous) => ({ ...previous, kind: next })); setError(null); }}
        />
        {disabledReasons.map((reason) => (
          <p key={reason} role="status" className="m-0 text-xs text-(--aui-muted)">{reason}</p>
        ))}
        {activeKind === "space" && <p className="m-0 text-xs text-(--aui-muted)">{t("explorer.spaceStartsShell")}</p>}
        {activeKind === "pane" && (
          <Field label={t("create.splitDirection")} hint={t("create.paneTarget")} error={error ?? undefined}>
            <Segmented<"right" | "down">
              label={t("create.splitDirection")}
              options={[...directionOptions]}
              value={draft.direction}
              onChange={(direction) => setDraft((previous) => ({ ...previous, direction }))}
            />
          </Field>
        )}
        {activeKind === "space" && (
          <>
            <TextField data-autofocus label={t("explorer.spaceName")} optional value={draft.name} disabled={busy || !canAct}
              error={error ?? undefined} onChange={(event) => setDraft((previous) => ({ ...previous, name: event.target.value }))} {...enterCreates} />
            {recentFolderOptions.length > 0 && (
              <Select label={t("create.recentFolders")} optional options={recentFolderOptions}
                value={recentFolderOptions.some((option) => option.value === draft.cwd) ? draft.cwd : null}
                onChange={(value) => useFolder(value)} disabled={busy || !canAct} />
            )}
            <TextField label={t("create.workingDir")} optional value={draft.cwd} disabled={busy || !canAct}
              onChange={(event) => setDraft((previous) => ({ ...previous, cwd: event.target.value }))} {...enterCreates} />
          </>
        )}
        {activeKind === "tab" && (
          <>
            <Select label={t("create.workspace")} disabled={busy || !canAct} value={workspaceId}
              onChange={(value) => setDraft((previous) => ({ ...previous, workspaceId: value }))}
              options={[
                ...(missingWorkspace ? [{ value: workspaceId, label: t("create.workspaceMissing"), disabled: true }] : []),
                ...workspaces.map((ws) => ({ value: ws.id, label: ws.label })),
              ]} />
            <TextField data-autofocus label={t("create.tabLabel")} optional value={draft.name} disabled={busy || !canAct}
              error={error ?? undefined} onChange={(event) => setDraft((previous) => ({ ...previous, name: event.target.value }))} {...enterCreates} />
            {recentFolderOptions.length > 0 && (
              <Select label={t("create.recentFolders")} optional options={recentFolderOptions}
                value={recentFolderOptions.some((option) => option.value === draft.cwd) ? draft.cwd : null}
                onChange={(value) => useFolder(value)} disabled={busy || !canAct} />
            )}
            <TextField label={t("create.workingDir")} optional value={draft.cwd} disabled={busy || !canAct}
              onChange={(event) => setDraft((previous) => ({ ...previous, cwd: event.target.value }))} {...enterCreates} />
            {opAvailable(state, "worktree.create", session.canAct, "tui") === "ok" ? (
              <Checkbox label={t("create.worktree.option")} checked={draft.worktree} disabled={busy || !canAct}
                onChange={(event) => setDraft((previous) => ({ ...previous, worktree: event.target.checked }))} />
            ) : null}
            {draft.worktree && (
              <>
                <TextField label={t("create.branch")} optional placeholder={t("create.branchHint")} value={draft.branch} disabled={busy || !canAct}
                  onChange={(event) => setDraft((previous) => ({ ...previous, branch: event.target.value }))} {...enterCreates} />
                <TextField label={t("create.base")} optional placeholder="HEAD" value={draft.base} disabled={busy || !canAct}
                  onChange={(event) => setDraft((previous) => ({ ...previous, base: event.target.value }))} {...enterCreates} />
                <TextField label={t("create.checkoutPath")} optional placeholder={t("create.checkoutHint")} value={draft.path} disabled={busy || !canAct}
                  onChange={(event) => setDraft((previous) => ({ ...previous, path: event.target.value }))} {...enterCreates} />
                <p className="m-0 text-xs text-(--aui-muted)">{t("create.worktreeHint")}</p>
              </>
            )}
          </>
        )}
        {activeKind === "terminal" && (
          <>
            <TextField data-autofocus label={t("create.label")} optional value={draft.name} disabled={busy || !canAct}
              error={error ?? undefined} onChange={(event) => setDraft((previous) => ({ ...previous, name: event.target.value }))} {...enterCreates} />
            {(machines.length > 0 || missingMachine) && (
              <Select label={t("create.machine")} disabled={busy || !canAct} value={machine}
                onChange={(value) => setDraft((previous) => ({ ...previous, machine: value }))}
                options={[
                  ...(missingMachine ? [{ value: machine, label: t("create.machineMissing"), disabled: true }] : []),
                  { value: "", label: t("create.localhostDefault") },
                  ...machines.map((m) => ({ value: m.id, label: m.name })),
                ]} />
            )}
            <TextField label={t("create.initialCommand")} optional placeholder={t("create.initialCommandHint")} value={draft.command} disabled={busy || !canAct}
              onChange={(event) => setDraft((previous) => ({ ...previous, command: event.target.value }))} {...enterCreates} />
          </>
        )}
        <p data-testid="hv-new-preview" aria-label={t("create.preview.aria")} className="m-0 text-[11px] text-(--aui-muted)">
          {openedHost.current?.label}<br />{preview.join(" › ")}
        </p>
        </>}
        {error && <p role="alert" className="m-0 text-xs text-(--aui-danger)">{error}</p>}
        {creationFailed && openedHost.current && <Button variant="secondary" size="sm" onClick={() => {
          window.dispatchEvent(new CustomEvent("herdview:open-explorer", { detail: openedHost.current?.id }));
          onOpenChange(false);
        }}>{t("create.openExplorer")}</Button>}
        {!openedHost.current?.invalid && unavailable && <p role="status" className="m-0 text-xs text-(--aui-muted)">{unavailable}</p>}
      </div>
      <NewSessionDialog open={wizard} onOpenChange={setWizard} onCreated={onCreated} />
    </DialogSurface>
  );
}
