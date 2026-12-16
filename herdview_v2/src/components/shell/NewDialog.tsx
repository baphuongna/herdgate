"use client";

/*
 * The one "New…" dialog (ticket 11, matrix `new-dialog`): a Space, a Tab, a Pane (a split of the focused one), a
 * Worktree or a herdr-core Terminal. Which kind it opens on is `defaultKind` (new-defaults.ts, S2e); the target is the
 * host that was on screen when it opened and `createTargetAllowed` refuses a submit that would land on another host or on
 * a host that cannot be written to. Base: dialog, segmented-control, text-field, button. A refused or failed create is
 * shown in the dialog, not swallowed.
 *
 * Ticket 12: the state is `lib/client/new-dialog-model.ts`, built once per open. This component is mounted only while the
 * dialog is open (`ShellFrame`) and keyed by host + view, so `kind/label/cwd/branch/base/busy/error` of one open can never
 * meet the next; the host's answer, which arrives after the open, is fed in by `applyHostState` and never rebuilds the
 * model. Nothing here resets form state.
 */
import { Button } from "@tavrix/components/button";
import { Dialog } from "@tavrix/components/dialog";
import { SegmentedControl } from "@tavrix/components/segmented-control";
import { TextField } from "@tavrix/components/text-field";
import { useEffect, useState, useSyncExternalStore } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { currentWorkspace } from "@/lib/client/back-layers";
import { useHost, useSession, type HostSession } from "@/lib/client/hosts";
import {
  applyHostState, openNewForm, resolutionOf,
  type NewDialogKind, type NewFormModel, type NewHostOutlook, type NewView,
} from "@/lib/client/new-dialog-model";
import type { SessionState } from "@/lib/client/session";
import { useT, type MessageKey } from "@/lib/i18n";

const message = (error: unknown): string => (error instanceof Error ? error.message : String(error));

interface CreateInput {
  readonly kind: NewDialogKind;
  readonly name: string;
  readonly dir: string;
  readonly branch: string;
  readonly base: string;
}

/** Gọi đúng lệnh tạo của máy theo loại đã chọn; ném lỗi có chữ khi thiếu tab/pane để tạo trên đó. */
async function createOnHost(host: HostSession, input: CreateInput, t: (key: MessageKey) => string): Promise<void> {
  const { kind, name, dir, branch, base } = input;
  const state = host.state;
  const focused = state.selected ? host.terminal(state.selected) : null;
  if (kind === "space") return void (await host.createTuiWorkspace({ ...(name ? { label: name } : {}), ...(dir ? { cwd: dir } : {}) }));
  if (kind === "tab") {
    const workspace = currentWorkspace(state.workspaces, focused?.workspaceId ?? null);
    if (!workspace) throw new Error(t("explorer.emptyNothingBody"));
    return void (await host.createTuiTab(workspace.id, name, dir || undefined));
  }
  if (kind === "pane") {
    if (!focused) throw new Error(t("status.noPane"));
    return void (await host.splitTuiPane(focused, "right"));
  }
  if (kind === "worktree") {
    await host.createTuiWorktree({
      ...(name ? { label: name } : {}),
      ...(branch ? { branch } : {}),
      ...(base ? { base } : {}),
      ...(dir ? { cwd: dir } : focused?.workspaceId ? { workspaceId: focused.workspaceId } : {}),
    });
    return;
  }
  await host.createHcTerminal({ ...(name ? { name } : {}), ...(dir ? { cwd: dir } : {}) });
}

/** Everything the form reads from the host right now — the snapshot of one open, and the data `applyHostState` carries. */
function outlookOf(session: HostSession, state: SessionState): NewHostOutlook {
  const focused = state.selected ? session.terminal(state.selected) : null;
  return {
    hostId: session.id,
    status: state.status,
    canAct: session.canAct,
    spaces: state.workspaces.length,
    canSplit: focused?.backend === "tui" && session.canAct,
    tuiOnline: state.hello?.backends.some((backend) => backend.backend === "tui" && backend.online) === true,
    hcOnline: state.hello?.backends.some((backend) => backend.backend === "hc" && backend.online) === true,
    resolution: resolutionOf(state.status, state.hello !== null),
  };
}

export function NewDialog({ view, onClose }: { view: NewView; onClose(): void }) {
  const { t } = useT();
  const session = useHost();
  const hostState = useSession();
  // Constructed once per open: the snapshot decides the kind, and nothing below rebuilds it.
  const [model] = useState<NewFormModel>(() => openNewForm({ ...outlookOf(session, hostState), view }));
  const form = useSyncExternalStore(model.subscribe, model.getState, model.getState);

  // The host answers after the dialog opens: one input, applied as a value. It touches neither the typed text nor a pick.
  useEffect(() => {
    applyHostState(model, outlookOf(session, hostState));
  }, [model, session, hostState]);

  const busy = form.busy;
  const submit = async (): Promise<void> => {
    if (!form.canSubmit) return;
    model.beginSubmit();
    try {
      await createOnHost(session, { kind: form.kind, name: form.label.trim(), dir: form.cwd.trim(), branch: form.branch.trim(), base: form.base.trim() }, t);
      model.close();
      onClose();
    } catch (failure) {
      model.failSubmit(message(failure));
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(next) => { if (!next && !busy) onClose(); }}
      title={t("palette.new")}
      size="sm"
      closeLabel={t("common.close")}
      aria-busy={busy || undefined}
      data-testid={TESTID.shell.newDialog}
      data-kind={form.kind}
      footer={(
        <>
          <Button variant="ghost" size="sm" disabled={busy} onClick={onClose}>{t("common.cancel")}</Button>
          <Button variant="primary" size="sm" loading={busy} disabled={!form.canSubmit} data-testid={TESTID.shell.newSubmit} onClick={() => void submit()}>{busy ? t("common.creating") : t("common.create")}</Button>
        </>
      )}
    >
      <div className="flex flex-col gap-3 text-sm">
        <SegmentedControl<NewDialogKind> aria-label={t("palette.new")} size="sm" options={form.options.map((option) => ({ value: option.value, label: t(option.label) }))} value={form.kind} onChange={(kind) => model.setKind(kind)} />
        {form.kind === "worktree" ? (
          <>
            <TextField label={t("shell.new.branch")} value={form.branch} disabled={busy} onChange={(event: { target: { value: string } }) => model.setBranch(event.target.value)} />
            <TextField label={t("shell.new.baseBranch")} optional value={form.base} disabled={busy} onChange={(event: { target: { value: string } }) => model.setBase(event.target.value)} />
            <TextField label={t("shell.new.name")} optional value={form.label} disabled={busy} onChange={(event: { target: { value: string } }) => model.setLabel(event.target.value)} />
            <TextField label={t("shell.new.cwd")} optional value={form.cwd} disabled={busy} onChange={(event: { target: { value: string } }) => model.setCwd(event.target.value)} />
          </>
        ) : form.kind !== "pane" ? (
          <>
            <TextField label={t("shell.new.name")} optional value={form.label} disabled={busy} onChange={(event: { target: { value: string } }) => model.setLabel(event.target.value)} />
            <TextField label={t("shell.new.cwd")} optional value={form.cwd} disabled={busy} onChange={(event: { target: { value: string } }) => model.setCwd(event.target.value)} />
          </>
        ) : null}
        {form.refusal && !busy ? <p data-testid={TESTID.shell.newRefusal} className="text-xs opacity-70">{t(form.refusal)}</p> : null}
        {form.error ? <p role="alert" className="text-(--aui-danger)">{form.error}</p> : null}
      </div>
    </Dialog>
  );
}
