"use client";

/*
 * Decision card (job 11): the questions of the panes that wait for you, one card at a time.
 * Carried by the base `decision-card` (T2) — it is the one base item here whose words are a prop (`labels`), so every
 * word is `t()`. Its `onDecide` sends the chosen answer to that pane as a shell line, through the same path as the row.
 * Data: `decisionOf` (agents-model.ts) turns a waiting pane's own status line into the card's question.
 */
import { DecisionCard } from "@tavrix/components/decision-card";
import { TESTID } from "../../../scripts/testids.ts";
import { toast } from "@/components/kit";
import { readQuickReplies } from "@/lib/client/s7-prefs";
import { useT } from "@/lib/i18n";
import { decisionOf, planReply } from "./agents-model.ts";
import { deliverReply } from "./ReplyBar.tsx";
import type { BoardEntry } from "./useBoardRows.ts";

interface Answer { option?: string; text?: string }

export function DecisionPanel({ entries }: { entries: readonly BoardEntry[] }) {
  const { t } = useT();
  const waiting = entries.filter((entry) => entry.waiting && entry.openable && entry.host.getState().hello?.scope === "act");
  if (waiting.length === 0) return null;
  const replies = readQuickReplies();
  const decisions = waiting.map((entry) => decisionOf(entry.row, replies, t("agents6.noQuestion")));

  const decide = async (decision: { id: string }, answer: Answer | string): Promise<void> => {
    const entry = waiting.find((candidate) => candidate.row.key === decision.id);
    const text = typeof answer === "string" ? answer : answer.option ?? answer.text ?? "";
    const plan = planReply("shell", text);
    if (!entry || plan === null) return;
    try {
      await deliverReply(entry, plan);
      toast({ tone: "success", message: t("agents6.replyDone") });
    } catch (failure) {
      toast({ tone: "danger", message: `${t("agents.replyFailed")}: ${failure instanceof Error ? failure.message : String(failure)}` });
    }
  };

  return (
    <section aria-label={t("agents6.decisions")} data-testid={TESTID.agents.decision}>
      <DecisionCard
        decisions={decisions}
        onDecide={(decision: { id: string }, answer: Answer | string) => void decide(decision, answer)}
        labels={{
          needsYou: t("pane.lane.waiting"),
          later: t("agents6.later"),
          show: t("agents6.show"),
          recommended: t("agents6.recommended"),
          approve: t("composer.allow"),
          decline: t("composer.deny"),
          own: t("agents6.own"),
          send: t("composer.send"),
          answered: t("agents4.detail.sent"),
          previous: t("agents6.previous"),
          next: t("agents6.next"),
          allDone: t("agents6.allDone"),
          waiting: (n: number) => (n === 1 ? t("agents6.waitingOne") : t("agents6.waiting", { n })),
          of: (a: number, b: number) => t("agents6.of", { a, b }),
        }}
      />
    </section>
  );
}
