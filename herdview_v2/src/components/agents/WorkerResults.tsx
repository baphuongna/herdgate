"use client";

/*
 * What the parent Pi does with a worker's answer, from the web (ticket 21, Batch 3): read the waiting answer
 * (`agents.results` / `agents.reply`), record a verdict (`agents.verdict`), forget an answer that will never be
 * handled (`agents.forget`), retire an idle worker (`agents.retire`), run the project's verification in the
 * worker's checkout (`agents.verify`), and read what it touched (`agents.recall`, `agents.view` diff/log).
 * Same laws as the plugin CLI: every write is a ConfirmGate or an explicit submit; `forget` keeps result, verdict,
 * report and transcript; `retire` closes an idle worker only. Words are i18n; the record is read back through the
 * protocol's whitelist readers (no host paths travel).
 * Base: badge, button, text-field, text-area, segmented-control, dialog; kit ConfirmGate.
 */
import { Badge } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { SegmentedControl } from "@tavrix/components/segmented-control";
import { TextArea } from "@tavrix/components/text-area";
import { TextField } from "@tavrix/components/text-field";
import { useCallback, useEffect, useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { ConfirmGate, toast } from "@/components/kit";
import { useHost } from "@/lib/client/hosts";
import { useT, type MessageKey } from "@/lib/i18n";
import {
  readSubagentDone, readSubagentRecall, readSubagentReply, readSubagentResults, readSubagentView,
  type RecallMode, type Subagent, type SubagentAnswer, type SubagentRecall, type SubagentReply, type SubagentView,
} from "@/lib/protocol/subagents";

const DECISIONS = ["accept", "reject", "need evidence", "defer"] as const;
const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

type View = "results" | "recall" | "diff" | "log";

interface Props {
  worker: Subagent;
  canAct: boolean;
  /** Re-read the worker list after a write. */
  onChanged: () => void;
}

export function WorkerResults({ worker, canAct, onChanged }: Props) {
  const { t } = useT();
  const host = useHost();
  const [view, setView] = useState<View>("results");
  const [answers, setAnswers] = useState<SubagentAnswer[] | null>(null);
  const [reply, setReply] = useState<SubagentReply | null>(null);
  const [recall, setRecall] = useState<SubagentRecall | null>(null);
  const [text, setText] = useState<SubagentView | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    setError(null);
    try {
      if (view === "results") {
        const res = readSubagentResults(await host.rpc("tui", "agents.results", { id: worker.id, all: true }));
        setAnswers(res.answers);
        const current = res.answers[0];
        setReply(current?.requestId ? readSubagentReply(await host.rpc("tui", "agents.reply", { id: worker.id, requestId: current.requestId, full: true })) : null);
      } else if (view === "recall") {
        setRecall(readSubagentRecall(await host.rpc("tui", "agents.recall", { id: worker.id, mode: "touched" })));
      } else if (view === "diff") {
        setText(readSubagentView(await host.rpc("tui", "agents.view", { id: worker.id, view: "diff", stat: true }), "diff"));
      } else {
        setText(readSubagentView(await host.rpc("tui", "agents.view", { id: worker.id, view: "log", n: 50 }), "log"));
      }
    } catch (failure) {
      setError(messageOf(failure));
    }
  }, [host, view, worker.id]);

  useEffect(() => { void load(); }, [load]);

  const run = async (what: string, call: () => Promise<unknown>, done: MessageKey): Promise<void> => {
    if (busy) return;
    setBusy(true);
    try {
      const result = readSubagentDone(await call());
      if (!result.ok) throw new Error(result.reason ?? "refused");
      toast({ tone: "ok", message: t(done) });
      onChanged();
      await load();
    } catch (failure) {
      toast({ tone: "danger", message: `${what}: ${messageOf(failure)}` });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-w-0 flex-col gap-3" data-testid={TESTID.agents.subResults}>
      <div className="min-w-0 max-w-full overflow-x-auto">
        <SegmentedControl<View>
          size="sm"
          aria-label={t("agents7.results.title")}
          value={view}
          onChange={setView}
          options={[
            { value: "results", label: t("agents7.results.title") },
            { value: "recall", label: t("agents7.results.touched") },
            { value: "diff", label: t("agents7.results.diff") },
            { value: "log", label: t("agents7.results.log") },
          ]}
        />
      </div>
      {error && <p role="alert" className="m-0 text-xs text-(--aui-danger)">{error}</p>}

      {view === "results" && (
        <div className="flex flex-col gap-3">
          {answers === null ? <p className="m-0 text-xs text-(--aui-muted)">{t("files.loading")}</p> : answers.length === 0 ? <p className="m-0 text-xs text-(--aui-muted)">{t("agents7.results.empty")}</p> : null}
          {answers?.map((answer) => (
            <div key={answer.requestId ?? answer.workerId ?? "a"} className="flex flex-col gap-2 rounded-(--aui-radius-sm) border border-(--aui-border) bg-(--aui-page) p-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-mono">{(answer.requestId ?? "").slice(0, 8)}</span>
                {answer.outcome ? <Badge tone={answer.outcome === "reply" ? "success" : "neutral"}>{t(`agents5.outcome.${answer.outcome === "reply" ? "verified" : "unknown"}` as MessageKey)}</Badge> : null}
                {answer.retired ? <Badge tone="neutral">{t("agents7.results.done")}</Badge> : null}
                {answer.verdict ? <span className="text-(--aui-muted)">{t("agents5.outcomeLine.verdict", { decision: t(`agents5.verdict.${answer.verdict.decision.replace(" ", "_")}` as MessageKey) })}</span> : null}
                {answer.delivery?.waiting ? <span className="text-(--aui-warning)">{t(`agents5.outcome.awaiting.${answer.delivery.waiting}` as MessageKey)}</span> : null}
              </div>
              <pre className="m-0 max-h-64 overflow-auto whitespace-pre-wrap rounded-(--aui-radius-sm) bg-(--aui-subtle) p-2 font-mono text-xs text-(--aui-ink)">{reply?.reply ?? answer.reply ?? answer.progress ?? t("agents5.detail.noReply")}</pre>
              {canAct && (
                <>
                  <VerdictForm worker={worker} requestId={answer.requestId} disabled={busy} onRun={run} />
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="secondary" loading={busy} disabled={!worker.worktree} data-testid={TESTID.agents.subVerify}
                      onClick={() => void run(t("agents7.results.verify"), () => host.rpc("tui", "agents.verify", { id: worker.id }), "agents7.results.verify")}>
                      {t("agents7.results.verify")}
                    </Button>
                    <Button size="sm" variant="secondary" loading={busy} disabled={!worker.worktree} data-testid={TESTID.agents.subRecall} onClick={() => setView("recall")}>{t("agents7.results.touched")}</Button>
                  </div>
                  {!worker.worktree ? <p className="m-0 text-xs text-(--aui-muted)">{t("agents7.results.noCheckout")}</p> : <p className="m-0 text-xs text-(--aui-muted)">{t("agents7.results.verifyHint")}</p>}
                  <ForgetGate worker={worker} requestId={answer.requestId} disabled={busy} onRun={run} />
                </>
              )}
            </div>
          ))}
          {canAct && <RetireGate worker={worker} disabled={busy} onRun={run} />}
        </div>
      )}

      {view === "recall" && (
        recall?.mode === "touched" ? (
          <div className="flex flex-col gap-2 text-xs">
            <RecallList label={t("agents7.results.recalled")} files={recall.read} />
            <RecallList label={t("agents7.results.modified")} files={recall.modified} />
            <RecallList label={t("agents7.results.created")} files={recall.created} />
            {recall.commits.length > 0 ? (
              <ul className="m-0 list-none p-0">
                {recall.commits.map((c) => <li key={c.n} className="font-mono"><span className="text-(--aui-muted)">#{c.n}</span> {c.sha?.slice(0, 8) ?? "—"} {c.subject}</li>)}
              </ul>
            ) : null}
          </div>
        ) : <p className="m-0 text-xs text-(--aui-muted)">{t("files.loading")}</p>
      )}

      {(view === "diff" || view === "log") && (
        text ? (
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-(--aui-muted)">
              {text.branch ? <Badge>{text.branch}</Badge> : null}
              {text.base ? <span>{t("ux.review.range", { base: text.base, candidate: "…" })}</span> : null}
              {text.truncated ? <span className="text-(--aui-warning)">{t("ux.review.truncated")}</span> : null}
            </div>
            <pre data-testid={view === "diff" ? TESTID.agents.subDiff : TESTID.agents.subLog} className="m-0 max-h-80 overflow-auto rounded-(--aui-radius-sm) bg-(--aui-subtle) p-2 font-mono text-xs leading-5 text-(--aui-ink)">{text.text || t("git.changes.noDiff")}</pre>
          </div>
        ) : <p className="m-0 text-xs text-(--aui-muted)">{t("files.loading")}</p>
      )}
    </div>
  );
}

function RecallList({ label, files }: { label: string; files: readonly { n: number; path: string; tool: string | null }[] }) {
  if (files.length === 0) return null;
  return (
    <div>
      <p className="m-0 mb-1 font-medium text-(--aui-muted)">{label} · {files.length}</p>
      <ul className="m-0 list-none p-0">
        {files.map((f) => <li key={`${f.n}:${f.path}`} className="font-mono"><span className="text-(--aui-muted)">#{f.n}</span> {f.path}{f.tool ? <span className="text-(--aui-muted)"> ({f.tool})</span> : null}</li>)}
      </ul>
    </div>
  );
}

type Run = (what: string, call: () => Promise<unknown>, done: MessageKey) => Promise<void>;

function VerdictForm({ worker, requestId, disabled, onRun }: { worker: Subagent; requestId: string | null; disabled: boolean; onRun: Run }) {
  const { t } = useT();
  const host = useHost();
  const [decision, setDecision] = useState<(typeof DECISIONS)[number]>("accept");
  const [note, setNote] = useState("");
  return (
    <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); void onRun(t("agents7.results.verdict"), () => host.rpc("tui", "agents.verdict", { id: worker.id, decision, note, ...(requestId ? { requestId } : {}) }), "agents7.results.verdictDone"); }}>
      <SegmentedControl<(typeof DECISIONS)[number]>
        size="sm" aria-label={t("agents7.results.verdict")} value={decision} onChange={setDecision}
        options={DECISIONS.map((d) => ({ value: d, label: t(`agents5.verdict.${d.replace(" ", "_")}` as MessageKey) }))}
      />
      <TextField aria-label={t("agents7.results.verdictNote")} placeholder={t("agents7.results.verdictNote")} value={note} onChange={(e) => setNote(e.target.value)} data-testid={TESTID.agents.subVerdict} />
      <div><Button type="submit" size="sm" variant="primary" disabled={disabled}>{t("agents7.results.verdictSubmit")}</Button></div>
    </form>
  );
}

function ForgetGate({ worker, requestId, disabled, onRun }: { worker: Subagent; requestId: string | null; disabled: boolean; onRun: Run }) {
  const { t } = useT();
  const host = useHost();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  return (
    <>
      <div><Button size="sm" variant="ghost" disabled={disabled} data-testid={TESTID.agents.subForget} onClick={() => setOpen(true)}>{t("agents7.results.forget")}</Button></div>
      <ConfirmGate
        open={open}
        onOpenChange={(next) => { if (!next) setOpen(false); }}
        title={t("agents7.results.forgetTitle")}
        description={t("agents7.results.forgetBody")}
        confirmLabel={t("agents7.results.forget")}
        danger
        onConfirm={async () => { setOpen(false); await onRun(t("agents7.results.forget"), () => host.rpc("tui", "agents.forget", { id: worker.id, ...(requestId ? { requestId } : {}), ...(note.trim() ? { note: note.trim() } : {}) }), "agents7.results.forgetDone"); }}
      >
        <TextField aria-label={t("agents7.results.forgetNote")} placeholder={t("agents7.results.forgetNote")} value={note} onChange={(e) => setNote(e.target.value)} />
      </ConfirmGate>
    </>
  );
}

function RetireGate({ worker, disabled, onRun }: { worker: Subagent; disabled: boolean; onRun: Run }) {
  const { t } = useT();
  const host = useHost();
  const [open, setOpen] = useState(false);
  const idle = worker.status === "idle" || worker.status === "done";
  return (
    <>
      <div><Button size="sm" variant="ghost" disabled={disabled || !idle} data-testid={TESTID.agents.subRetire} onClick={() => setOpen(true)}>{t("agents7.results.retire")}</Button></div>
      <ConfirmGate
        open={open}
        onOpenChange={(next) => { if (!next) setOpen(false); }}
        title={t("agents7.results.retireTitle")}
        description={t("agents7.results.retireBody")}
        confirmLabel={t("agents7.results.retire")}
        danger
        onConfirm={async () => { setOpen(false); await onRun(t("agents7.results.retire"), () => host.rpc("tui", "agents.retire", { id: worker.id }), "agents7.results.retireDone"); }}
      />
    </>
  );
}

export type { RecallMode };
