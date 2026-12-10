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
import { useHosts } from "@/lib/client/hosts";
import { createTargetAllowed } from "@/lib/client/create-target";
import { defaultKind, type NewKind } from "@/lib/client/new-defaults";
import { useT, type MessageKey } from "@/lib/i18n";

const KIND_LABEL: Readonly<Record<NewKind, MessageKey>> = {
  space: "shell.new.space",
  tab: "shell.new.tab",
  pane: "shell.new.pane",
  terminal: "shell.new.terminal",
};

const message = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export function NewDialog({ open, view, onClose }: { open: boolean; view: "workbench" | "agents" | "machines" | "insights" | "catalog"; onClose: () => void }) {
  const { t } = useT();
  const fleet = useHosts();
  const host = fleet.active;
  const state = host.state;
  // Máy đang hiện lúc hộp thoại mở: submit chỉ được tới đúng máy này.
  const openedHost = useRef(host.id);
  const [kind, setKind] = useState<NewKind>("tab");
  const [label, setLabel] = useState("");
  const [cwd, setCwd] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const focused = state.selected ? host.terminal(state.selected) : null;
  const hcOnline = state.hello?.backends.some((backend) => backend.backend === "hc" && backend.online) === true;
  const canSplit = focused?.backend === "tui" && host.canAct;

  useEffect(() => {
    if (!open) return;
    openedHost.current = host.id;
    setKind(defaultKind({ view, spaces: state.workspaces.length, canSplit, hcOnline }));
    setLabel(""); setCwd(""); setError(null); setBusy(false);
    // Chỉ tính lại khi hộp thoại mở: các giá trị khác đổi theo thời gian không được làm đổi loại đang chọn.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const kinds = (["space", "tab", "pane", "terminal"] as const).filter((item) => (item !== "pane" || canSplit) && (item !== "terminal" || hcOnline));

  const submit = async (): Promise<void> => {
    if (!createTargetAllowed(openedHost.current, host.id, state.status, host.canAct)) { setError(t("explorer.creationStale")); return; }
    setBusy(true);
    setError(null);
    try {
      const name = label.trim();
      const dir = cwd.trim();
      if (kind === "space") await host.createTuiWorkspace({ ...(name ? { label: name } : {}), ...(dir ? { cwd: dir } : {}) });
      else if (kind === "tab") {
        const workspace = currentWorkspace(state.workspaces, focused?.workspaceId ?? null);
        if (!workspace) throw new Error(t("explorer.emptyNothingBody"));
        await host.createTuiTab(workspace.id, name, dir || undefined);
      } else if (kind === "pane") {
        if (!focused) throw new Error(t("status.noPane"));
        await host.splitTuiPane(focused, "right");
      } else await host.createHcTerminal({ ...(name ? { name } : {}), ...(dir ? { cwd: dir } : {}) });
      onClose();
    } catch (failure) {
      setError(message(failure));
      setBusy(false);
    }
  };

  const needsName = kind !== "pane";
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
          <Button variant="primary" size="sm" loading={busy} data-testid={TESTID.shell.newSubmit} onClick={() => void submit()}>{busy ? t("common.creating") : t("common.create")}</Button>
        </>
      )}
    >
      <div className="flex flex-col gap-3 text-sm">
        <SegmentedControl<NewKind> aria-label={t("palette.new")} size="sm" options={kinds.map((value) => ({ value, label: t(KIND_LABEL[value]) }))} value={kind} onChange={setKind} />
        {needsName ? (
          <>
            <TextField label={t("shell.new.name")} optional value={label} disabled={busy} onChange={(event: { target: { value: string } }) => setLabel(event.target.value)} />
            <TextField label={t("shell.new.cwd")} optional value={cwd} disabled={busy} onChange={(event: { target: { value: string } }) => setCwd(event.target.value)} />
          </>
        ) : null}
        {error ? <p role="alert" className="text-(--aui-danger,#f87171)">{error}</p> : null}
      </div>
    </Dialog>
  );
}
