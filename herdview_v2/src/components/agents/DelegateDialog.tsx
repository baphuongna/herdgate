"use client";

/*
 * Delegate from a pane (ticket 21, Batch 3): start an advisor / committee / handoff workflow whose parent is the pane
 * the person is looking at. The 4 Herdr ids of that pane travel with the call (`agents.delegate`); the plugin places
 * the workers from it exactly as its own keybinding does — the device never picks a directory.
 * Options mirror the plugin's `start`: a worktree of its own (branch, base, setup), own space, keep, model, thinking.
 * Ticket 12 moved the form's state into `lib/client/delegate-model.ts`: the pane is captured when the dialog opens
 * (not re-read from the fleet on every render) and the form is rebuilt per open, so a reopen no longer shows the
 * previous mode, model, thinking, branch, space and keep.
 * Base: dialog, text-field, text-area, checkbox, segmented-control, button. Words: i18n only.
 */
import { Button } from "@tavrix/components/button";
import { Checkbox } from "@tavrix/components/checkbox";
import { Dialog } from "@tavrix/components/dialog";
import { SegmentedControl } from "@tavrix/components/segmented-control";
import { TextArea } from "@tavrix/components/text-area";
import { TextField } from "@tavrix/components/text-field";
import { useEffect, useState, useSyncExternalStore, type FormEvent } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { toast } from "@/components/kit";
import {
  applyParent, baseProblem, branchProblem, canSubmit, close as closeForm, failed as failedForm, holdUp, openDelegateForm,
  setBase, setBranch, setBrief, setMode, setModel, setThinking, settle as settleForm,
  submit as submitForm, thinkingOptionsOf, toggleKeep, toggleSpace, toggleWorktree,
  type DelegateForm, type DelegateState,
} from "@/lib/client/delegate-model";
import { useHost } from "@/lib/client/hosts";
import { useT, type MessageKey } from "@/lib/i18n";
import { DELEGATE_MODES, readSubagentDelegated, type DelegateMode } from "@/lib/protocol/subagents";
import type { Terminal } from "@/lib/model";

/** The one line that says why submit waits, by `holdUp`'s word. */
const HOLD_UP_COPY = {
  "no-parent": "agents7.delegate.noParent",
  "core-host": "agents7.delegate.coreHost",
  pending: "agents7.delegate.pending",
} as const satisfies Record<NonNullable<ReturnType<typeof holdUp>>, MessageKey>;

const messageOf = (failure: unknown): string => (failure instanceof Error ? failure.message : String(failure));

/** The plugin's own words for a refusal, when it sent any. */
const errorTextOf = (raw: unknown): string | null => {
  if (typeof raw !== "object" || raw === null) return null;
  for (const key of ["error", "message", "reason"] as const) {
    const value = (raw as Record<string, unknown>)[key];
    if (typeof value === "string" && value.trim() !== "") return value;
  }
  return null;
};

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
  // Built once per open from the pane this open is for (`paseo/docs/forms.md:33-40`), replaced on the open edge: a
  // state reset during render, so the children of the discarded render never reach the screen and no open can paint the
  // previous one's mode, model, thinking, branch, space or keep. No `key` on the pane: it cannot change within an open
  // — it is captured here, and `applyParent` only fills in the terminal id the host inventory answers with later.
  const [form, setForm] = useState(() => openDelegateForm({ parent }));
  const [lastOpen, setLastOpen] = useState(open);
  if (open !== lastOpen) {
    setLastOpen(open);
    if (open) setForm(openDelegateForm({ parent }));
  }
  const snapshot = useSyncExternalStore(form.subscribe, form.getState, form.getState);

  // A closed dialog ends the form: every command is a no-op afterwards, so the brief typed into a dialog on its way out
  // is not left in a live object between two opens.
  useEffect(() => {
    if (!open) closeForm(form);
  }, [open, form]);

  // The opened pane's Herdr terminal id, which the host inventory answers with after the dialog is on screen: the one
  // late input this form has, fed in as an input and never as a reconstruction.
  const capturedKey = snapshot.parent?.key ?? null;
  const terminalId = capturedKey === null ? null : host.meta(capturedKey)?.terminalId ?? null;
  useEffect(() => {
    applyParent(form, terminalId);
  }, [form, terminalId]);

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    const request = submitForm(form);
    if (!request) return;
    try {
      const raw = await host.rpc("tui", "agents.delegate", { ...request });
      const started = readSubagentDelegated(raw);
      // The plugin's refusal (`ok: false`) is a failure, not a workflow with zero workers: the brief stays.
      if (!started.ok) throw new Error(errorTextOf(raw) ?? t("agents7.delegate.refused"));
      toast({ tone: "ok", message: t("agents7.delegate.started", { n: started.workers.length }) });
      settleForm(form);
      onOpenChange(false);
      onStarted?.();
    } catch (failure) {
      failedForm(form);
      toast({ tone: "danger", message: messageOf(failure) });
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
      <DelegateBody
        form={form}
        state={snapshot}
        onSubmit={(event) => { void submit(event); }}
        onCancel={() => onOpenChange(false)}
      />
    </Dialog>
  );
}

function DelegateBody({ form, state, onSubmit, onCancel }: {
  readonly form: DelegateForm;
  readonly state: DelegateState;
  readonly onSubmit: (event: FormEvent) => void;
  readonly onCancel: () => void;
}) {
  const { t } = useT();
  const problem = branchProblem(state) ? t("git.branches.problem.invalid") : undefined;
  const baseInvalid = baseProblem(state) ? t("git.branches.problem.invalid") : undefined;
  // The thinking levels the model holds, with the "unset" option the control needs first.
  const thinkingOptions = [
    { value: "default", label: t("agents7.delegate.thinkingDefault") },
    ...thinkingOptionsOf(state).map((entry) => ({ value: entry.value, label: entry.label })),
  ];
  return (
    <form className="flex flex-col gap-3" onSubmit={onSubmit}>
      {state.parent ? (
        <p className="m-0 text-xs text-(--aui-muted)">
          {t("agents7.delegate.parent")}: {state.parent.label}
        </p>
      ) : null}
      {holdUp(state) !== null ? (
        <p role="status" className="m-0 text-xs text-(--aui-muted)">
          {t(HOLD_UP_COPY[holdUp(state)!])}
        </p>
      ) : null}
      <SegmentedControl<DelegateMode>
        aria-label={t("agents7.delegate.mode")}
        size="sm"
        value={state.mode}
        onChange={(value) => setMode(form, value)}
        options={DELEGATE_MODES.map((id) => ({ value: id, label: t(`agents5.mode.${id}` as MessageKey) }))}
      />
      <TextArea
        label={t("agents7.delegate.brief")}
        placeholder={t("agents7.delegate.briefPlaceholder")}
        minRows={4}
        value={state.brief}
        onChange={(event) => setBrief(form, event.target.value)}
        required
      />
      <Checkbox label={t("agents7.delegate.worktree")} checked={state.worktree} onChange={(event) => toggleWorktree(form, event.target.checked)} />
      {state.worktree ? (
        <div className="flex flex-col gap-2 pl-6">
          <TextField label={t("agents7.delegate.branch")} value={state.branch} onChange={(event) => setBranch(form, event.target.value)}
            error={problem} />
          <TextField label={t("agents7.delegate.base")} value={state.base} onChange={(event) => setBase(form, event.target.value)}
            error={baseInvalid} />
        </div>
      ) : null}
      <Checkbox label={t("agents7.delegate.space")} checked={state.space} onChange={(event) => toggleSpace(form, event.target.checked)} />
      <Checkbox label={t("agents7.delegate.keep")} checked={state.keep} onChange={(event) => toggleKeep(form, event.target.checked)} />
      <TextField
        label={t("agents7.delegate.model")} value={state.model} placeholder="provider/model-id"
        onChange={(event) => setModel(form, event.target.value)}
      />
      <div className="flex flex-col gap-1">
        <span className="text-xs font-medium text-(--aui-muted)">{t("agents7.delegate.thinking")}</span>
        <div className="max-w-full overflow-x-auto">
          <SegmentedControl
            aria-label={t("agents7.delegate.thinking")}
            size="sm"
            value={state.thinking || "default"}
            onChange={(value) => {
              const picked = thinkingOptions.find((option) => option.value === value);
              setThinking(form, value === "default" ? "" : value, picked?.label ?? value);
            }}
            options={thinkingOptions}
          />
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>{t("kit.confirm.cancel")}</Button>
        <Button type="submit" size="sm" variant="primary" loading={state.busy} disabled={!canSubmit(state)} data-testid={TESTID.agents.delegateSubmit}>
          {t("agents7.delegate.submit")}
        </Button>
      </div>
    </form>
  );
}
