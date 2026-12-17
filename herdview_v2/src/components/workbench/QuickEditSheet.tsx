"use client";

/*
 * learn-orca-paseo-4 ticket 05 (S5): the sheet that edits this machine's saved commands: add, rename, delete,
 * reorder. It writes the pref the Quick row reads and sends nothing to a pane. Form law (learn-orca-paseo ticket 12):
 * mounted once per open by the composer; the draft is made at the tap from the row as it is then, is never rebuilt
 * from the live list, and the list changing under it only meets it at Save.
 */
import { useMemo, useState, type FormEvent, useEffect, useRef } from "react";
import { Button } from "@tavrix/components/button";
import { Checkbox } from "@tavrix/components/checkbox";
import { Dialog } from "@tavrix/components/dialog";
import { SegmentedControl } from "@tavrix/components/segmented-control";
import { Select } from "@tavrix/components/select";
import { TextArea } from "@tavrix/components/text-area";
import { TextField } from "@tavrix/components/text-field";
import { useBackLayer } from "@/lib/client/back-layers";
import { realHost } from "../../lib/client/host-identity.ts";
import { useT, type MessageKey } from "@/lib/i18n";
import type { HostSession } from "../../lib/client/hosts.ts";
import {
  QUICK_COMMAND_LIMIT,
  QUICK_LABEL_LIMIT,
  QUICK_TEXT_LIMIT,
  remove,
  reorder,
  upsert,
  type QuickCommand,
} from "../../lib/protocol/quick-commands.ts";
import {
  blankQuickDraft,
  quickDraftProblem,
  quickDraftToCommand,
  type QuickDraftProblem,
} from "../../ui/quick/quick-edit.ts";
import { quickCommandsFromRaw, quickListPrefKey, writeQuickCommands } from "../../ui/quick/quick-prefs.ts";
import { QUICK_AGENTS } from "../../ui/quick/quick-run.ts";
import { usePrefState } from "@/ui/settings/shared";
import { TESTID } from "../../../scripts/testids.ts";

const QUICK_KINDS = ["terminal-command", "agent-prompt"] as const;
const PROBLEM_KEY: Record<QuickDraftProblem, MessageKey> = {
  "blank-text": "quick.form.blank-text",
  "text-too-long": "quick.form.text-too-long",
  "unknown-agent": "quick.form.unknown-agent",
  "list-full": "quick.form.list-full",
};

export interface QuickEditSheetProps {
  host: HostSession;
  onClose: () => void;
}

export function QuickEditSheet({ host, onClose }: QuickEditSheetProps) {
  const { t } = useT();
  useBackLayer(true, onClose, "quick-edit");
  // The machine this sheet opened for, as its id (the handle itself is a facade that follows the machine on
  // screen): held for the sheet's whole life, so no row of this sheet is ever read from or written to another
  // machine's list, where it would be dropped as a stranger's row.
  const [openedForId] = useState(() => realHost(host).id);
  // The sheet belongs to the composer it opened over. The Workbench does not remount when the machine on screen
  // changes, so the sheet closes itself then: left open, it would show one machine's rows over another's panes.
  const machineId = realHost(host).id;
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (machineId !== openedForId) close.current();
  }, [machineId, openedForId]);
  const [raw] = usePrefState<string>(quickListPrefKey(openedForId), "");
  const saved = useMemo(() => quickCommandsFromRaw(raw, openedForId), [raw, openedForId]);
  // The row being added or changed; null while only the list shows.
  const [draft, setDraft] = useState<QuickCommand | null>(null);
  const write = (next: QuickCommand[]): void => writeQuickCommands(openedForId, next);

  return (
    <Dialog
      open
      onOpenChange={(next) => { if (!next) onClose(); }}
      title={t("quick.edit")}
      description={t("quick.sheetDesc")}
      size="sm"
      closeButton
      closeLabel={t("common.close")}
      data-testid={TESTID.keybar.quickSheet}
    >
      <div className="flex flex-col gap-3">
        {draft ? (
          <QuickDraftForm
            key={draft.id}
            draft={draft}
            saved={saved}
            onChange={setDraft}
            onCancel={() => setDraft(null)}
            onSave={(command) => {
              write(upsert(saved, quickDraftToCommand(command)));
              setDraft(null);
            }}
          />
        ) : (
          <>
            <ul className="flex list-none flex-col gap-1 p-0 m-0">
              {saved.length === 0 && <li className="text-(length:--aui-text-13) text-(--aui-muted)">{t("quick.empty")}</li>}
              {saved.map((command, index) => {
                // Each row's controls are named after the row, so no two buttons in the sheet share a name.
                const name = command.label.trim() || command.text.trim().slice(0, 24) || "…";
                return (
                  <li key={command.id} className="flex items-center gap-1 min-w-0">
                    <Button size="sm" variant="ghost" className="px-1.5" data-testid={TESTID.keybar.quickUp} aria-label={t("quick.upOf", { label: name })} disabled={index === 0} onClick={() => write(reorder(saved, index, index - 1))}>
                      ↑
                    </Button>
                    <Button size="sm" variant="ghost" className="px-1.5" data-testid={TESTID.keybar.quickDown} aria-label={t("quick.downOf", { label: name })} disabled={index === saved.length - 1} onClick={() => write(reorder(saved, index, index + 1))}>
                      ↓
                    </Button>
                    <Button size="sm" variant="secondary" className="min-w-0 flex-1 justify-start" data-testid={TESTID.keybar.quickOpen} title={command.text} onClick={() => setDraft({ ...command })}>
                      <span className="truncate">{name}</span>
                    </Button>
                    <Button size="sm" variant="ghost" className="px-1.5" data-testid={TESTID.keybar.quickDelete} aria-label={t("quick.deleteOf", { label: name })} onClick={() => write(remove(saved, command.id))}>
                      ×
                    </Button>
                  </li>
                );
              })}
            </ul>
            <div className="justify-end flex">
              <Button size="sm" variant="primary" data-testid={TESTID.keybar.quickAdd} disabled={saved.length >= QUICK_COMMAND_LIMIT} onClick={() => setDraft(blankQuickDraft(openedForId, saved))}>
                {t("quick.add")}
              </Button>
            </div>
          </>
        )}
      </div>
    </Dialog>
  );
}

interface QuickDraftFormProps {
  draft: QuickCommand;
  saved: QuickCommand[];
  onChange: (draft: QuickCommand) => void;
  onCancel: () => void;
  onSave: (command: QuickCommand) => void;
}

function QuickDraftForm({ draft, saved, onChange, onCancel, onSave }: QuickDraftFormProps) {
  const { t } = useT();
  // Set by a Save that did not go through, so the reason shows under the field that keeps it back.
  const [attempted, setAttempted] = useState(false);
  const problem = quickDraftProblem(draft, saved);
  const reason = attempted && problem ? t(PROBLEM_KEY[problem]) : undefined;
  // Each reason is said once, beside what holds the row back: under the text, under the agent, or alone for a full list.
  const textReason = problem === "blank-text" || problem === "text-too-long" ? reason : undefined;
  const agentReason = problem === "unknown-agent" ? reason : undefined;
  const listReason = problem === "list-full" ? reason : undefined;
  const patch = (change: Partial<QuickCommand>): void => onChange({ ...draft, ...change });
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (problem) {
      setAttempted(true);
      return;
    }
    onSave(draft);
  };
  return (
    <form className="gap-3 flex flex-col" onSubmit={submit} noValidate>
      <div data-testid={TESTID.keybar.quickKind}>
        <SegmentedControl
          aria-label={t("quick.kind")}
          size="sm"
          value={draft.kind}
          onChange={(kind) => patch({ kind })}
          options={QUICK_KINDS.map((kind) => ({ value: kind, label: t(`quick.kind.${kind}` as MessageKey) }))}
        />
      </div>
      <TextField label={t("quick.label")} size="sm" value={draft.label} maxLength={QUICK_LABEL_LIMIT} data-testid={TESTID.keybar.quickLabel} onChange={(event) => patch({ label: event.target.value })} />
      <TextArea label={t("quick.text")} hint={t("quick.hint")} minRows={2} value={draft.text} maxLength={QUICK_TEXT_LIMIT} data-testid={TESTID.keybar.quickText} error={textReason} onChange={(event) => patch({ text: event.target.value })} />
      {draft.kind === "agent-prompt" ? (
        <div data-testid={TESTID.keybar.quickAgent}>
          <Select
            label={t("quick.agent")}
            size="sm"
            options={QUICK_AGENTS.map((agent) => ({ value: agent, label: agent }))}
            value={draft.agent ?? null}
            error={agentReason}
            onChange={(agent) => patch({ agent })}
          />
        </div>
      ) : (
        <Checkbox label={t("quick.enter")} checked={draft.appendEnter} data-testid={TESTID.keybar.quickEnter} onChange={(event) => patch({ appendEnter: event.target.checked })} />
      )}
      {listReason && (
        <p role="alert" className="m-0 text-(length:--aui-text-12) text-(--aui-danger)">
          {listReason}
        </p>
      )}
      <div className="justify-end flex gap-2">
        <Button size="sm" type="button" variant="ghost" onClick={onCancel}>
          {t("common.cancel")}
        </Button>
        <Button size="sm" type="submit" variant="primary" data-testid={TESTID.keybar.quickSave}>
          {t("quick.save")}
        </Button>
      </div>
    </form>
  );
}
