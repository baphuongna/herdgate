"use client";

/*
 * Delegate from a pane (ticket 21, Batch 3): start an advisor / committee / handoff workflow whose parent is the pane
 * the person is looking at. The 4 Herdr ids of that pane travel with the call (`agents.delegate`); the plugin places
 * the workers from it exactly as its own keybinding does — the device never picks a directory.
 * Options mirror the plugin's `start`: a worktree of its own (branch, base, setup), own space, keep, model, thinking.
 * Base: dialog, text-field, text-area, checkbox, segmented-control, button. Words: i18n only.
 */
import { Button } from "@tavrix/components/button";
import { Checkbox } from "@tavrix/components/checkbox";
import { Dialog } from "@tavrix/components/dialog";
import { SegmentedControl } from "@tavrix/components/segmented-control";
import { TextArea } from "@tavrix/components/text-area";
import { TextField } from "@tavrix/components/text-field";
import { useState, type FormEvent } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { toast } from "@/components/kit";
import { useHost } from "@/lib/client/hosts";
import { useT, type MessageKey } from "@/lib/i18n";
import { DELEGATE_MODES, readSubagentDelegated, type DelegateMode } from "@/lib/protocol/subagents";
import type { Terminal } from "@/lib/model";

const BRANCH = /^[a-zA-Z0-9][a-zA-Z0-9_./-]{0,119}$/;
const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

interface Props {
  /** The pane workflows are delegated from; null disables the form. */
  parent: Terminal | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called after a workflow started so the caller re-reads the board. */
  onStarted?: () => void;
}

export function DelegateDialog({ parent, open, onOpenChange, onStarted }: Props) {
  const { t } = useT();
  const host = useHost();
  const [mode, setMode] = useState<DelegateMode>("advisor");
  const [brief, setBrief] = useState("");
  const [worktree, setWorktree] = useState(false);
  const [branch, setBranch] = useState("");
  const [base, setBase] = useState("");
  const [space, setSpace] = useState(false);
  const [keep, setKeep] = useState(false);
  const [model, setModel] = useState("");
  const [thinking, setThinking] = useState("");
  const [busy, setBusy] = useState(false);

  const meta = parent ? host.meta(parent.key) : undefined;
  const ready = parent !== null && parent.workspaceId !== undefined && parent.tabId !== undefined && meta?.terminalId !== undefined;
  const branchProblem = !worktree || branch === "" ? null : BRANCH.test(branch) ? null : "invalid";
  const baseProblem = !worktree || base === "" ? null : BRANCH.test(base) ? null : "invalid";

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (!ready || busy || brief.trim() === "" || branchProblem || baseProblem) return;
    setBusy(true);
    try {
      const raw = await host.rpc("tui", "agents.delegate", {
        parent: { pane: parent!.id, workspace: parent!.workspaceId!, terminal: meta!.terminalId!, tab: parent!.tabId! },
        mode,
        text: brief,
        ...(worktree && branch ? { branch } : {}),
        ...(worktree && base ? { base } : {}),
        ...(space ? { space: true } : {}),
        ...(keep ? { keep: true } : {}),
        ...(model.trim() ? { model: model.trim() } : {}),
        ...(thinking ? { thinking } : {}),
      });
      const started = readSubagentDelegated(raw);
      toast({ tone: "ok", message: t("agents7.delegate.started", { n: started.workers.length }) });
      setBrief("");
      onOpenChange(false);
      onStarted?.();
    } catch (failure) {
      toast({ tone: "danger", message: messageOf(failure) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("agents7.delegate.title")}
      size="md"
      closeButton
      closeLabel={t("common.close")}
      data-testid={TESTID.agents.delegateDialog}
    >
      <form className="flex flex-col gap-3" onSubmit={(event) => { void submit(event); }}>
        <p className="m-0 text-xs text-(--aui-muted)">
          {parent ? `${t("agents7.delegate.parent")}: ${parent.label}` : t("agents7.delegate.noParent")}
        </p>
        <SegmentedControl<DelegateMode>
          aria-label={t("agents7.delegate.mode")}
          size="sm"
          value={mode}
          onChange={setMode}
          options={DELEGATE_MODES.map((id) => ({ value: id, label: t(`agents5.mode.${id}` as MessageKey) }))}
        />
        <TextArea
          label={t("agents7.delegate.brief")}
          placeholder={t("agents7.delegate.briefPlaceholder")}
          minRows={4}
          value={brief}
          onChange={(event) => setBrief(event.target.value)}
          required
        />
        <Checkbox label={t("agents7.delegate.worktree")} checked={worktree} onChange={(event) => setWorktree(event.target.checked)} />
        {worktree ? (
          <div className="flex flex-col gap-2 pl-6">
            <TextField label={t("agents7.delegate.branch")} value={branch} onChange={(event) => setBranch(event.target.value)}
              error={branchProblem ? t("git.branches.problem.invalid") : undefined} />
            <TextField label={t("agents7.delegate.base")} value={base} onChange={(event) => setBase(event.target.value)}
              error={baseProblem ? t("git.branches.problem.invalid") : undefined} />
          </div>
        ) : null}
        <Checkbox label={t("agents7.delegate.space")} checked={space} onChange={(event) => setSpace(event.target.checked)} />
        <Checkbox label={t("agents7.delegate.keep")} checked={keep} onChange={(event) => setKeep(event.target.checked)} />
        <TextField label={t("agents7.delegate.model")} value={model} onChange={(event) => setModel(event.target.value)} placeholder="provider/model-id" />
        <div className="flex flex-col gap-1">
          <span className="text-xs font-medium text-(--aui-muted)">{t("agents7.delegate.thinking")}</span>
          <div className="max-w-full overflow-x-auto">
            <SegmentedControl
              aria-label={t("agents7.delegate.thinking")}
              size="sm"
              value={thinking || "default"}
              onChange={(value) => setThinking(value === "default" ? "" : value)}
              options={[{ value: "default", label: t("agents7.delegate.thinkingDefault") }, ...["off", "minimal", "low", "medium", "high", "xhigh", "max"].map((level) => ({ value: level, label: level }))]}
            />
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" size="sm" variant="ghost" onClick={() => onOpenChange(false)}>{t("kit.confirm.cancel")}</Button>
          <Button type="submit" size="sm" variant="primary" loading={busy} disabled={!ready || brief.trim() === "" || branchProblem !== null || baseProblem !== null} data-testid={TESTID.agents.delegateSubmit}>
            {t("agents7.delegate.submit")}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
