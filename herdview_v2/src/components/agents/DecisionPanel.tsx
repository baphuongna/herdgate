"use client";

/*
 * Decision card (job 11): the questions of the panes that wait for you, one card at a time, with previous/next.
 * Hand-built, and why: the base `decision-card` module exports only its demo (`DecisionCardDemo`; the real card is a
 * private function of the vendored file), and `decision-inbox` hard-codes English ("needs your input"). The card's
 * layout follows the base one (T3): task line, question, options (recommended first), "something else" text, later.
 * Built from T2: base badge, button, text-field. Every word is `t()`. The chosen answer goes to that pane as a shell
 * line, through the same send path as the row's reply bar (`deliverReply`).
 * Data: `decisionOf` (agents-model.ts) turns a waiting pane's own status line into the card's question.
 */
import { Badge } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { TextField } from "@tavrix/components/text-field";
import { useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { toast } from "@/components/kit";
import { readQuickReplies } from "@/lib/client/s7-prefs";
import { useT } from "@/lib/i18n";
import { decisionOf, planReply } from "./agents-model.ts";
import { deliverReply } from "./ReplyBar.tsx";
import type { BoardEntry } from "./useBoardRows.ts";

export function DecisionPanel({ entries }: { entries: readonly BoardEntry[] }) {
  const { t } = useT();
  const [index, setIndex] = useState(0);
  const [own, setOwn] = useState("");
  const [later, setLater] = useState<readonly string[]>([]);
  const waiting = entries.filter((entry) => entry.waiting && entry.openable && entry.host.getState().hello?.scope === "act" && !later.includes(entry.row.key));
  if (waiting.length === 0) return null;
  const at = Math.min(index, waiting.length - 1);
  const entry = waiting[at];
  const decision = decisionOf(entry.row, readQuickReplies(), t("agents6.noQuestion"));

  const decide = async (text: string): Promise<void> => {
    const plan = planReply("shell", text);
    if (plan === null) return;
    try {
      await deliverReply(entry, plan);
      toast({ tone: "ok", message: t("agents6.replyDone") });
      setOwn("");
    } catch (failure) {
      toast({ tone: "danger", message: `${t("agents.replyFailed")}: ${failure instanceof Error ? failure.message : String(failure)}` });
    }
  };

  return (
    <section aria-label={t("agents6.decisions")} data-testid={TESTID.agents.decision} data-key={decision.id} className="flex flex-col gap-2 rounded-lg border border-(--aui-border) bg-(--aui-surface) p-3">
      <header className="flex flex-wrap items-center gap-2 text-xs">
        <Badge tone="warning" dot>{t("pane.lane.waiting")}</Badge>
        <span className="text-(--aui-muted)">{waiting.length === 1 ? t("agents6.waitingOne") : t("agents6.waiting", { n: waiting.length })}</span>
        <span className="ml-auto flex items-center gap-1">
          <Button size="sm" variant="ghost" disabled={at === 0} aria-label={t("agents6.previous")} onClick={() => setIndex(at - 1)}>{"<"}</Button>
          <span className="tabular-nums text-(--aui-muted)">{t("agents6.of", { a: at + 1, b: waiting.length })}</span>
          <Button size="sm" variant="ghost" disabled={at >= waiting.length - 1} aria-label={t("agents6.next")} onClick={() => setIndex(at + 1)}>{">"}</Button>
        </span>
      </header>
      <p className="m-0 text-xs text-(--aui-muted)">{decision.task}</p>
      <p className="m-0 text-sm font-medium text-(--aui-ink)">{decision.question}</p>
      <div className="flex flex-wrap gap-2">
        {decision.options.map((option) => (
          <Button key={option.id} size="sm" variant="secondary" onClick={() => void decide(option.title)}>
            {option.title}
          </Button>
        ))}
      </div>
      <form className="flex items-center gap-2" onSubmit={(event) => { event.preventDefault(); void decide(own); }}>
        <TextField aria-label={t("agents6.own")} placeholder={t("agents6.own")} value={own} onChange={(event) => setOwn(event.target.value)} className="min-w-0 flex-1" />
        <Button type="submit" size="sm" disabled={own.trim() === ""}>{t("composer.send")}</Button>
        <Button size="sm" variant="ghost" onClick={() => setLater((list) => [...list, entry.row.key])}>{t("agents6.later")}</Button>
      </form>
    </section>
  );
}
