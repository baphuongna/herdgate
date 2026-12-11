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

type Decision = ReturnType<typeof decisionOf>;

const errorText = (failure: unknown): string => (failure instanceof Error ? failure.message : String(failure));

/** Sends the chosen answer to the pane as a shell line; `onSent` clears the own-answer field. */
function useDecide(entry: BoardEntry, onSent: () => void): (text: string) => Promise<void> {
  const { t } = useT();
  return async (text) => {
    const plan = planReply("shell", text);
    if (plan === null) return;
    try {
      await deliverReply(entry, plan);
      toast({ tone: "ok", message: t("agents6.replyDone") });
      onSent();
    } catch (failure) {
      toast({ tone: "danger", message: `${t("agents.replyFailed")}: ${errorText(failure)}` });
    }
  };
}

interface HeaderProps { at: number; total: number; onMove: (index: number) => void }

function DecisionHeader({ at, total, onMove }: HeaderProps) {
  const { t } = useT();
  return (
    <header className="flex flex-wrap items-center gap-2 text-xs">
      <Badge tone="warning" dot>{t("pane.lane.waiting")}</Badge>
      <span className="text-(--aui-muted)">{total === 1 ? t("agents6.waitingOne") : t("agents6.waiting", { n: total })}</span>
      <span className="ml-auto flex items-center gap-1">
        <Button size="sm" variant="ghost" disabled={at === 0} aria-label={t("agents6.previous")} onClick={() => onMove(at - 1)}>{"<"}</Button>
        <span className="tabular-nums text-(--aui-muted)">{t("agents6.of", { a: at + 1, b: total })}</span>
        <Button size="sm" variant="ghost" disabled={at >= total - 1} aria-label={t("agents6.next")} onClick={() => onMove(at + 1)}>{">"}</Button>
      </span>
    </header>
  );
}

interface OwnAnswerProps { own: string; onOwn: (text: string) => void; onSubmit: () => void; onLater: () => void }

function OwnAnswerForm({ own, onOwn, onSubmit, onLater }: OwnAnswerProps) {
  const { t } = useT();
  return (
    <form className="flex items-center gap-2" onSubmit={(event) => { event.preventDefault(); onSubmit(); }}>
      <TextField aria-label={t("agents6.own")} placeholder={t("agents6.own")} value={own} onChange={(event) => onOwn(event.target.value)} className="min-w-0 flex-1" />
      <Button type="submit" size="sm" disabled={own.trim() === ""}>{t("composer.send")}</Button>
      <Button size="sm" variant="ghost" onClick={onLater}>{t("agents6.later")}</Button>
    </form>
  );
}

function DecisionOptions({ decision, onDecide }: { decision: Decision; onDecide: (text: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {decision.options.map((option) => (
        <Button key={option.id} size="sm" variant="secondary" onClick={() => onDecide(option.title)}>
          {option.title}
        </Button>
      ))}
    </div>
  );
}

interface CardProps { entry: BoardEntry; at: number; total: number; onMove: (index: number) => void; onLater: () => void; own: string; setOwn: (text: string) => void }

/** One card for the entry at `at`; split from the panel so the hooks run only when there is a card. */
function DecisionCard({ entry, at, total, onMove, onLater, own, setOwn }: CardProps) {
  const { t } = useT();
  const decide = useDecide(entry, () => setOwn(""));
  const decision = decisionOf(entry.row, readQuickReplies(), t("agents6.noQuestion"));
  return (
    <section aria-label={t("agents6.decisions")} data-testid={TESTID.agents.decision} data-key={decision.id} className="flex flex-col gap-2 rounded-lg border border-(--aui-border) bg-(--aui-surface) p-3">
      <DecisionHeader at={at} total={total} onMove={onMove} />
      <p className="m-0 text-xs text-(--aui-muted)">{decision.task}</p>
      <p className="m-0 text-sm font-medium text-(--aui-ink)">{decision.question}</p>
      <DecisionOptions decision={decision} onDecide={(text) => void decide(text)} />
      <OwnAnswerForm own={own} onOwn={setOwn} onSubmit={() => void decide(own)} onLater={onLater} />
    </section>
  );
}

/**
 * The own-answer text is the screen's (`AgentsScreen`), not the card's or the panel's: the card unmounts while no pane
 * waits, and the whole panel unmounts while the inbox shows an empty state, which a resync of the hc stream
 * (`events_lost`) does for a moment. A text held in either was lost when the question came back.
 */
export function DecisionPanel({ entries, own, setOwn }: { entries: readonly BoardEntry[]; own: string; setOwn: (text: string) => void }) {
  const [index, setIndex] = useState(0);
  const [later, setLater] = useState<readonly string[]>([]);
  const waiting = entries.filter((entry) => entry.waiting && entry.openable && entry.host.getState().hello?.scope === "act" && !later.includes(entry.row.key));
  if (waiting.length === 0) return null;
  const at = Math.min(index, waiting.length - 1);
  const entry = waiting[at];
  return <DecisionCard entry={entry} at={at} total={waiting.length} onMove={setIndex} onLater={() => setLater((list) => [...list, entry.row.key])} own={own} setOwn={setOwn} />;
}
