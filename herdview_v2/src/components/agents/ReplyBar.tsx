"use client";

/*
 * Reply from the row (job 3): one reply in one of three kinds, sent straight to the pane of the row's own host.
 *   shell = a line plus Enter, text = pasted as typed (no Enter), key = named keys (`Enter y`, `Ctrl+C`...).
 * Layout borrowed from the base `agent-inbox` card footer (T3, read not imported): quick-reply chips, then one input.
 * Built from T2: base segmented-control, text-field, button. Hand-built part: the send path, which is the lib's own
 * (`session.sendPromptOrText` / `sendPaste` / `sendKeys`) — the base inbox only fires an onApprove callback.
 */
import { Button } from "@tavrix/components/button";
import { SegmentedControl } from "@tavrix/components/segmented-control";
import { TextField } from "@tavrix/components/text-field";
import { useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { toast } from "@/components/kit";
import { readQuickReplies } from "@/lib/client/s7-prefs";
import { useT, type MessageKey } from "@/lib/i18n";
import type { BoardEntry } from "./useBoardRows.ts";
import { planReply, REPLY_KINDS, type ReplyKind, type ReplyPlan } from "./agents-model.ts";

const KIND_WORD: Record<ReplyKind, MessageKey> = { shell: "composer.shellText", text: "composer.pasteOnly", key: "composer.keyboard" };

/** Deliver a plan through the row's own host session. */
export async function deliverReply(entry: BoardEntry, plan: ReplyPlan): Promise<void> {
  const { host, terminal } = entry;
  if (plan.via === "keys") return host.sendKeys(terminal, plan.keys);
  if (plan.via === "paste") return host.sendPaste(terminal, plan.text);
  return host.sendPromptOrText(terminal, plan.text, { asAgentPrompt: false, submit: true });
}

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

const KEY_PLACEHOLDER = "Enter y Ctrl+C";

interface ReplySender { busy: boolean; error: string | null; send: (plan: ReplyPlan | null) => Promise<void> }

/** Sends one plan at a time; `onSent` runs only after the pane accepted it. */
function useReplySender(entry: BoardEntry, onSent: () => void): ReplySender {
  const { t } = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const send = async (plan: ReplyPlan | null): Promise<void> => {
    if (plan === null || busy) return;
    setBusy(true);
    setError(null);
    try {
      await deliverReply(entry, plan);
      onSent();
      toast({ tone: "ok", message: t("agents6.replyDone") });
    } catch (failure) {
      setError(`${t("agents.replyFailed")}: ${messageOf(failure)}`);
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, send };
}

function QuickReplies({ sender }: { sender: ReplySender }) {
  const { t } = useT();
  return (
    <div className="flex flex-wrap gap-1.5" aria-label={t("agents4.detail.answer")}>
      {readQuickReplies().map((reply) => (
        <Button key={reply} size="sm" variant="secondary" disabled={sender.busy} data-testid={TESTID.agents.replyChip} onClick={() => void sender.send(planReply("shell", reply))}>
          {reply}
        </Button>
      ))}
    </div>
  );
}

interface FormProps { kind: ReplyKind; draft: string; onDraft: (text: string) => void; sender: ReplySender }

function ReplyForm({ kind, draft, onDraft, sender }: FormProps) {
  const { t } = useT();
  return (
    <form className="flex min-w-0 items-center gap-2" onSubmit={(event) => { event.preventDefault(); void sender.send(planReply(kind, draft)); }}>
      <TextField
        aria-label={t("composer.terminalInput")}
        placeholder={kind === "key" ? KEY_PLACEHOLDER : t("composer.replyPlaceholder")}
        value={draft}
        onChange={(event) => onDraft(event.target.value)}
        data-testid={TESTID.agents.replyInput}
        // The kit's `.ui-tfc { min-width: 0 }` beats `min-w-0`; a flex basis keeps the field from pushing Send out of a
        // narrow work area (the kit board's 360 px task panel).
        className="flex-[1_1_0]"
      />
      <Button type="submit" size="sm" loading={sender.busy} disabled={sender.busy || draft.trim() === ""} data-testid={TESTID.agents.replySend}>
        {t("composer.send")}
      </Button>
    </form>
  );
}

export function ReplyBar({ entry, canAct }: { entry: BoardEntry; canAct: boolean }) {
  const { t } = useT();
  const [kind, setKind] = useState<ReplyKind>("shell");
  const [draft, setDraft] = useState("");
  const sender = useReplySender(entry, () => setDraft(""));

  if (!canAct) return <p className="text-xs text-(--aui-muted)">{t("agents4.detail.readOnly")}</p>;
  return (
    <div className="flex flex-col gap-2" data-reply-for={entry.row.key}>
      <QuickReplies sender={sender} />
      <div data-testid={TESTID.agents.replyKinds} className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-(--aui-muted)">{t("agents6.replyAs")}</span>
        <SegmentedControl<ReplyKind>
          size="sm"
          aria-label={t("agents6.replyAs")}
          value={kind}
          onChange={setKind}
          options={REPLY_KINDS.map((value) => ({ value, label: t(KIND_WORD[value]) }))}
        />
      </div>
      <ReplyForm kind={kind} draft={draft} onDraft={setDraft} sender={sender} />
      {sender.error !== null && <p role="alert" className="text-xs text-(--aui-danger)" data-testid={TESTID.agents.replyError}>{sender.error}</p>}
    </div>
  );
}
