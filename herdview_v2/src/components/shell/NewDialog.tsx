"use client";

/*
 * The one "New…" dialog (ticket 11, matrix `new-dialog`): a Space, a Tab, a Pane (a split of the focused one) or a
 * herdr-core Terminal. Which kind it opens on is `defaultKind` (new-defaults.ts, S2e); the target is the host that
 * was on screen when it opened and `createTargetAllowed` refuses a submit that would land on another host or on a host
 * that cannot be written to. Base: dialog, segmented-control, text-field, button. A refused or failed create is
 * shown in the dialog, not swallowed.
 */
import { Button } from "@tavrix/components/button";
import { Dialog } from "@tavrix/components/dialog";
import { SegmentedControl } from "@tavrix/components/segmented-control";
import { TextField } from "@tavrix/components/text-field";
import { useEffect, useRef, useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { currentWorkspace } from "@/lib/client/back-layers";
import { useHosts, type HostSession } from "@/lib/client/hosts";
import { createTargetAllowed } from "@/lib/client/create-target";
import { defaultKind, type NewKind } from "@/lib/client/new-defaults";
import { useT, type MessageKey } from "@/lib/i18n";

type DialogKind = NewKind | "worktree";

const KIND_LABEL: Readonly<Record<DialogKind, MessageKey>> = {
  space: "shell.new.space",
  tab: "shell.new.tab",
  pane: "shell.new.pane",
  worktree: "shell.new.worktree",
  terminal: "shell.new.terminal",
};

const message = (error: unknown): string => (error instanceof Error ? error.message : String(error));

type NewView = "workbench" | "agents" | "machines" | "insights" | "catalog";
const NEW_KINDS = ["space", "tab", "pane", "worktree", "terminal"] as const;

interface CreateInput {
  readonly kind: DialogKind;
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

/** Trạng thái form, các loại được phép chọn và hàm submit của hộp thoại New…. */
function useNewDialogForm(open: boolean, view: NewView, onClose: () => void) {
  const { t } = useT();
  const host = useHosts().active;
  const state = host.state;
  // Máy đang hiện lúc hộp thoại mở: submit chỉ được tới đúng máy này.
  const openedHost = useRef(host.id);
  const [kind, setKind] = useState<DialogKind>("tab");
  const [label, setLabel] = useState("");
  const [cwd, setCwd] = useState("");
  const [branch, setBranch] = useState("");
  const [base, setBase] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const focused = state.selected ? host.terminal(state.selected) : null;
  const tuiOnline = state.hello?.backends.some((backend) => backend.backend === "tui" && backend.online) === true;
  const hcOnline = state.hello?.backends.some((backend) => backend.backend === "hc" && backend.online) === true;
  const canSplit = focused?.backend === "tui" && host.canAct;

  useEffect(() => {
    if (!open) return;
    openedHost.current = host.id;
    setKind(defaultKind({ view, spaces: state.workspaces.length, canSplit, hcOnline }));
    setLabel(""); setCwd(""); setBranch(""); setBase(""); setError(null); setBusy(false);
    // Chỉ tính lại khi hộp thoại mở: các giá trị khác đổi theo thời gian không được làm đổi loại đang chọn.
  }, [open]);

  const kinds = NEW_KINDS.filter((item) => (item !== "pane" || canSplit) && (item !== "worktree" || (tuiOnline && host.canAct)) && (item !== "terminal" || hcOnline));

  const submit = async (): Promise<void> => {
    if (!createTargetAllowed(openedHost.current, host.id, state.status, host.canAct)) { setError(t("explorer.creationStale")); return; }
    setBusy(true);
    setError(null);
    try {
      await createOnHost(host, { kind, name: label.trim(), dir: cwd.trim(), branch: branch.trim(), base: base.trim() }, t);
      onClose();
    } catch (failure) {
      setError(message(failure));
      setBusy(false);
    }
  };
  return { kind, setKind, label, setLabel, cwd, setCwd, branch, setBranch, base, setBase, busy, error, kinds, submit };
}

export function NewDialog({ open, view, onClose }: { open: boolean; view: NewView; onClose: () => void }) {
  const { t } = useT();
  const form = useNewDialogForm(open, view, onClose);
  const { kind, busy } = form;
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => { if (!next && !busy) onClose(); }}
      title={t("palette.new")}
      size="sm"
      closeLabel={t("common.close")}
      aria-busy={busy || undefined}
      data-testid={TESTID.shell.newDialog}
      data-kind={kind}
      footer={(
        <>
          <Button variant="ghost" size="sm" disabled={busy} onClick={onClose}>{t("common.cancel")}</Button>
          <Button variant="primary" size="sm" loading={busy} data-testid={TESTID.shell.newSubmit} onClick={() => void form.submit()}>{busy ? t("common.creating") : t("common.create")}</Button>
        </>
      )}
    >
      <div className="flex flex-col gap-3 text-sm">
        <SegmentedControl<DialogKind> aria-label={t("palette.new")} size="sm" options={form.kinds.map((value) => ({ value, label: t(KIND_LABEL[value]) }))} value={kind} onChange={form.setKind} />
        {kind === "worktree" ? (
          <>
            <TextField label={t("shell.new.branch")} value={form.branch} disabled={busy} onChange={(event: { target: { value: string } }) => form.setBranch(event.target.value)} />
            <TextField label={t("shell.new.baseBranch")} optional value={form.base} disabled={busy} onChange={(event: { target: { value: string } }) => form.setBase(event.target.value)} />
            <TextField label={t("shell.new.name")} optional value={form.label} disabled={busy} onChange={(event: { target: { value: string } }) => form.setLabel(event.target.value)} />
            <TextField label={t("shell.new.cwd")} optional value={form.cwd} disabled={busy} onChange={(event: { target: { value: string } }) => form.setCwd(event.target.value)} />
          </>
        ) : kind !== "pane" ? (
          <>
            <TextField label={t("shell.new.name")} optional value={form.label} disabled={busy} onChange={(event: { target: { value: string } }) => form.setLabel(event.target.value)} />
            <TextField label={t("shell.new.cwd")} optional value={form.cwd} disabled={busy} onChange={(event: { target: { value: string } }) => form.setCwd(event.target.value)} />
          </>
        ) : null}
        {form.error ? <p role="alert" className="text-(--aui-danger)">{form.error}</p> : null}
      </div>
    </Dialog>
  );
}
