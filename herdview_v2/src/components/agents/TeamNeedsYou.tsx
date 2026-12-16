"use client";

/*
 * Needs you, herdgate teams part (ticket 07, sketch B): the owner's decisions from every connected host's teams.
 *   - Approvals: a privileged change, the exact command pinned by its sha256, Confirm / Reject. The click confirms
 *     the pinned action only (the server refuses another hash). The 6-character code is asked for when this card is
 *     on screen (team.code, a pending approval only) and shown for confirming from the owner's own shell instead
 *     (`/herd confirm CODE`). A Supervisor's request says so: "requested by <supervisor>".
 *   - Questions a member escalated to the owner: answered in place (as the owner, through herdgate).
 *   - Lessons waiting for approval: Approve → P1 pins this exact text; Reject retires it.
 *   - What came of a confirmation (ticket 08): one still running (a workstream gate runs the tests for minutes), or
 *     one that ran and failed, with the plugin's own words — for a day. One that ran fine needs nothing more.
 * Every member-written string (question body, lesson text, evidence) is drawn as plain text.
 */
import { Badge } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { TextField } from "@tavrix/components/text-field";
import { useEffect, useState, type ReactNode } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { toast } from "@/components/kit";
import { LabelChip } from "@/components/shell/TeamChips";
import { hostLabelOf, type HostSession } from "@/lib/client/hosts";
import { ageOf, shortHash, timeLeft } from "@/lib/client/teams-model";
import type { TeamActResult, TeamApproval, TeamApprovalOutcome, TeamBoardView, TeamInbox, TeamLesson, TeamQuestion, TurnLabel } from "@/lib/protocol/teams";
import { useT } from "@/lib/i18n";
import { teamAct, teamCode } from "@/ui/teams/useTeams";

export type TeamFilter = "all" | "approvals" | "questions" | "lessons";
export interface TeamInboxEntry { readonly host: HostSession; readonly inbox: TeamInbox; readonly board?: TeamBoardView | null }

/** herdgate's own words, not copy: the command the owner types, and the turn label. */
const CONFIRM_COMMAND = "/herd confirm";
const QUESTION: TurnLabel = "QUESTION";
const LESSON_KIND = { W: "warning", B: "bug", O: "opinion" } as const;

function useAct(host: HostSession): { busy: boolean; run: (params: Record<string, unknown>, done: string) => Promise<boolean> } {
  const { t } = useT();
  const [busy, setBusy] = useState(false);
  const run = async (params: Record<string, unknown>, done: string): Promise<boolean> => {
    setBusy(true);
    try {
      const result: TeamActResult = await teamAct(host, params);
      toast(result.ok ? { tone: "ok", message: done } : { tone: "danger", message: result.output || t("teams.refused") });
      return result.ok;
    } catch (failure) {
      toast({ tone: "danger", message: failure instanceof Error ? failure.message : String(failure) });
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}

function Card({ testid, head, children }: { readonly testid: string; readonly head: ReactNode; readonly children: ReactNode }) {
  return (
    <article data-testid={testid} className="flex flex-col gap-2 rounded-(--aui-radius) border border-(--aui-border) bg-(--aui-surface) p-3 shadow-(--aui-shadow-card)">
      <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-(length:--aui-text-12)">{head}</div>
      {children}
    </article>
  );
}

const Mono = ({ children }: { readonly children: ReactNode }) => (
  <pre className="m-0 overflow-x-auto whitespace-pre-wrap break-words rounded-(--aui-radius-sm) bg-(--aui-subtle) px-2.5 py-2 font-mono text-(length:--aui-text-12) text-(--aui-text)">{children}</pre>
);

function ApprovalCard({ host, item, where, now, supervised }: { readonly host: HostSession; readonly item: TeamApproval; readonly where: string; readonly now: number; readonly supervised: boolean }) {
  const { t } = useT();
  const { busy, run } = useAct(host);
  const left = timeLeft(item.expiresAt, now);
  const [code, setCode] = useState<string | null>(item.code);
  // Asked once, when the card appears (a pending approval only; the plugin refuses the rest, and the fallback stays).
  // Keyed by the host and the approval, not the host object, so a re-rendered list never issues a second code.
  useEffect(() => {
    if (!host.canAct || item.code) return;
    let live = true;
    teamCode(host, item.id).then((result) => { if (live) setCode(result.code); }, () => undefined);
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [host.id, host.canAct, item.id]);
  return (
    <Card testid={TESTID.teams.approval} head={<>
      <span className="font-mono font-semibold text-(--aui-ink)">#{item.id.slice(0, 6)}</span>
      {item.privileged && <Badge tone="danger" size="sm">{t("teams.privileged")}</Badge>}
      {supervised && <span data-testid={TESTID.teams.requestedBy} className="min-w-0 truncate text-(length:--aui-text-11) text-(--aui-warning)">{t("teams.requestedBy", { who: item.requestedBy })}</span>}
      <span className="min-w-0 truncate text-(--aui-muted)">{where}</span>
      {left && <span className="ml-auto text-(length:--aui-text-11) text-(--aui-muted)">{t("teams.expiresIn", { left })}</span>}
    </>}>
      <Mono>{[item.command, ...item.args].join(" ")}</Mono>
      <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-(length:--aui-text-11)">
        <dt className="text-(--aui-muted)">{t("teams.askedBy")}</dt><dd className="m-0 font-mono">{item.requestedBy}{item.team ? ` · ${item.team}` : ""}</dd>
        <dt className="text-(--aui-muted)">{t("teams.pinned")}</dt><dd className="m-0 font-mono" title={item.actionHash}>sha256 {shortHash(item.actionHash)}</dd>
      </dl>
      <p className="m-0 text-(length:--aui-text-11) text-(--aui-warning)">{t("teams.approvalWarning")}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="md" variant="primary" disabled={busy || !host.canAct} data-testid={TESTID.teams.approvalConfirm} className="pointer-coarse:min-h-11 pointer-coarse:flex-1"
          onClick={() => void run({ action: "approve", id: item.id, hash: item.actionHash }, t("teams.confirmed"))}>
          {t("teams.confirm")}
        </Button>
        <Button size="md" variant="secondary" disabled={busy || !host.canAct} data-testid={TESTID.teams.approvalReject} className="pointer-coarse:min-h-11 pointer-coarse:flex-1"
          onClick={() => void run({ action: "reject", id: item.id, hash: item.actionHash }, t("teams.rejected"))}>
          {t("teams.reject")}
        </Button>
        <span data-testid={TESTID.teams.approvalCode} className="w-full text-(length:--aui-text-11) text-(--aui-muted) sm:ml-auto sm:w-auto">
          {code ? <>{t("teams.orType")} <code className="rounded-(--aui-radius-sm) border border-(--aui-border) px-1.5 py-0.5 font-mono text-(--aui-ink)">{CONFIRM_COMMAND} {code}</code></> : t("teams.codeInShell")}
        </span>
      </div>
    </Card>
  );
}

function QuestionCard({ host, item, where, now }: { readonly host: HostSession; readonly item: TeamQuestion; readonly where: string; readonly now: number }) {
  const { t } = useT();
  const { busy, run } = useAct(host);
  const [draft, setDraft] = useState("");
  const age = ageOf(item.createdAt, now);
  return (
    <Card testid={TESTID.teams.question} head={<>
      <span className="font-mono font-semibold text-(--aui-ink)">{item.from}</span>
      <LabelChip label={QUESTION} />
      {item.escalated && <Badge tone="warning" size="sm">{t("teams.escalated")}</Badge>}
      <span className="min-w-0 truncate text-(--aui-muted)">{where}</span>
      {age && <span className="ml-auto text-(length:--aui-text-11) text-(--aui-muted)">{age}</span>}
    </>}>
      <Mono>{item.body}</Mono>
      <form className="flex items-center gap-2" onSubmit={(event) => {
        event.preventDefault();
        if (draft.trim()) void run({ action: "answer", id: item.msgId, text: draft.trim() }, t("teams.answered")).then((ok) => { if (ok) setDraft(""); });
      }}>
        <TextField size="sm" aria-label={t("teams.answerAs")} placeholder={t("teams.answerAs")} value={draft} onChange={(event) => setDraft(event.target.value)} className="flex-[1_1_0] min-w-0" />
        <Button type="submit" size="sm" variant="secondary" disabled={busy || !host.canAct || draft.trim() === ""} data-testid={TESTID.teams.questionAnswer} className="pointer-coarse:min-h-11">
          {t("teams.answer")}
        </Button>
      </form>
    </Card>
  );
}

function LessonCard({ host, item, where }: { readonly host: HostSession; readonly item: TeamLesson; readonly where: string }) {
  const { t } = useT();
  const { busy, run } = useAct(host);
  return (
    <Card testid={TESTID.teams.lesson} head={<>
      <span className="font-mono font-semibold text-(--aui-ink)">{item.id.slice(0, 8)}</span>
      <Badge tone="info" size="sm">{item.kind} · {LESSON_KIND[item.kind]}</Badge>
      <span className="min-w-0 truncate text-(--aui-muted)">{[item.scope, item.source, where].filter(Boolean).join(" · ")}</span>
    </>}>
      <Mono>{item.text}</Mono>
      <p className="m-0 break-all font-mono text-(length:--aui-text-11) text-(--aui-muted)">{t("teams.evidence")}: {item.evidence}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="md" variant="primary" disabled={busy || !host.canAct} data-testid={TESTID.teams.lessonApprove} className="pointer-coarse:min-h-11 pointer-coarse:flex-1"
          onClick={() => void run({ action: "lesson-approve", id: item.id, hash: item.hash }, t("teams.lessonApproved"))}>
          {t("teams.approveP1")}
        </Button>
        <Button size="md" variant="secondary" disabled={busy || !host.canAct} data-testid={TESTID.teams.lessonReject} className="pointer-coarse:min-h-11 pointer-coarse:flex-1"
          onClick={() => void run({ action: "lesson-reject", id: item.id }, t("teams.lessonRejected"))}>
          {t("teams.reject")}
        </Button>
        <span className="w-full font-mono text-(length:--aui-text-11) text-(--aui-muted) sm:ml-auto sm:w-auto" title={item.hash}>{t("teams.pinsText", { hash: shortHash(item.hash) })}</span>
      </div>
    </Card>
  );
}

function OutcomeCard({ item, where, now }: { readonly item: TeamApprovalOutcome; readonly where: string; readonly now: number }) {
  const { t } = useT();
  return (
    <Card testid={TESTID.teams.outcome} head={<>
      <span className="font-mono font-semibold text-(--aui-ink)">#{item.id.slice(0, 6)}</span>
      <Badge tone={item.state === "failed" ? "danger" : "warning"} size="sm">{t(item.state === "failed" ? "teams.outcome.failed" : "teams.outcome.running")}</Badge>
      <span className="min-w-0 truncate text-(--aui-muted)">{where}</span>
      {item.at !== null && <span className="ml-auto text-(length:--aui-text-11) text-(--aui-muted)">{ageOf(item.at, now)}</span>}
    </>}>
      <Mono>{[item.command, ...item.args].join(" ")}</Mono>
      {item.output && <Mono>{item.output}</Mono>}
    </Card>
  );
}

/** The owner's team decisions, newest host first; nothing at all when no host has any. */
export function TeamNeedsYou({ entries, filter, now }: { readonly entries: readonly TeamInboxEntry[]; readonly filter: TeamFilter; readonly now: number }) {
  const { t } = useT();
  const local = t("explorer4.localHost");
  const show = (what: TeamFilter) => filter === "all" || filter === what;
  // The Supervisors this screen can see: an approval they request is "requested by <supervisor>".
  const supervisors = new Set(entries.flatMap((entry) => entry.board?.supervisors.map((sup) => sup.name) ?? []));
  const cards = entries.flatMap(({ host, inbox }) => {
    const label = hostLabelOf(host, local);
    const where = (team: string | null) => (entries.length > 1 ? [label, team].filter(Boolean).join(" › ") : team ?? "");
    return [
      ...(show("approvals") ? inbox.recent.filter((item) => item.state !== "done").map((item) => <OutcomeCard key={`o:${host.id}:${item.id}`} item={item} where={where(item.team)} now={now} />) : []),
      ...(show("approvals") ? inbox.approvals.map((item) => <ApprovalCard key={`a:${host.id}:${item.id}`} host={host} item={item} where={where(item.team)} now={now} supervised={supervisors.has(item.requestedBy)} />) : []),
      ...(show("questions") ? inbox.questions.map((item) => <QuestionCard key={`q:${host.id}:${item.msgId}`} host={host} item={item} where={where(item.team)} now={now} />) : []),
      ...(show("lessons") ? inbox.lessons.map((item) => <LessonCard key={`l:${host.id}:${item.id}`} host={host} item={item} where={where(item.team)} />) : []),
    ];
  });
  if (cards.length === 0) return null;
  return <section data-testid={TESTID.teams.needs} aria-label={t("teams.needsTitle")} className="flex flex-col gap-2.5">{cards}</section>;
}
