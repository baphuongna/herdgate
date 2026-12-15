"use client";

/*
 * Request detail (jobs 4, 5, 9) of one subagent: phase, outcome, parent's verdict, the controls, and two folds —
 * evidence (EvidencePanel) and handoffs (HandoffsPanel). The words are the protocol's own (`agents5.*`): `phaseWord`,
 * `outcomeWord`, `verdictLine` of `lib/client/request-words.ts`, presented and never reinterpreted.
 * Built from T2: base button, text-field, segmented-control; kit ConfirmGate for close. Controls obey
 * `subagentAbilities` and the scope: a read-only device sees the facts and no buttons.
 */
import { Badge } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { SegmentedControl } from "@tavrix/components/segmented-control";
import { TextField } from "@tavrix/components/text-field";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { ConfirmGate, toast } from "@/components/kit";
import { outcomeOf } from "@/lib/client/request-outcome";
import { outcomeWord, phaseWord, verdictLine } from "@/lib/client/request-words";
import { subagentAbilities, treeStatus } from "@/lib/client/subagents";
import { useT, type MessageKey } from "@/lib/i18n";
import { useHost } from "@/lib/client/hosts";
import type { Subagent, SubagentMethod } from "@/lib/protocol/subagents";
import { EvidencePanel } from "./EvidencePanel.tsx";
import { HandoffsPanel } from "./HandoffsPanel.tsx";
import { RunTimelinePanel } from "./RunTimelinePanel.tsx";
import { RequestLine } from "@/ui/agents/RequestLine";
import { UsageFold } from "@/ui/agents/usage/UsageFold.tsx";
import { useWorkerReport } from "./useWorkerDetail.ts";
import { WorkerResults } from "./WorkerResults.tsx";

type Fold = "evidence" | "timeline" | "handoffs" | "results" | "usage";
type Act = (method: SubagentMethod, params: Record<string, unknown>) => Promise<unknown>;
const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

interface DetailProps {
  worker: Subagent;
  workerIds: readonly string[];
  canAct: boolean;
  act: Act;
  onClose: () => void;
}

type Run = (method: SubagentMethod, params: Record<string, unknown>) => Promise<void>;
type Outcome = ReturnType<typeof outcomeOf>;

/** Runs a protocol call for this worker; a failure becomes a toast, never an unhandled rejection. */
function useWorkerRun(worker: Subagent, act: Act): Run {
  return async (method, params) => {
    try { await act(method, { id: worker.id, ...params }); }
    catch (failure) { toast({ tone: "danger", message: messageOf(failure) }); }
  };
}

function DetailHeader({ worker, onClose }: { worker: Subagent; onClose: () => void }) {
  const { t } = useT();
  const status = treeStatus(worker);
  const tone = status === "failed" ? "danger" : status === "waiting" ? "warning" : "neutral";
  return (
    <header className="flex flex-wrap items-center gap-2">
      <h3 className="m-0 text-sm font-semibold">{t(`agents5.role.${worker.role}` as MessageKey)} · <span className="font-mono">{worker.id.slice(0, 8)}</span></h3>
      <Badge tone={tone} dot>{t(`agents5.status.${status}` as MessageKey)}</Badge>
      <Button size="sm" variant="ghost" onClick={onClose}>{t("agents5.detail.close")}</Button>
    </header>
  );
}

function DetailFacts({ worker, outcome }: { worker: Subagent; outcome: Outcome }) {
  const { t } = useT();
  const phase = phaseWord(t, worker);
  const branch = worker.worktree?.branch ?? worker.branch;
  return (
    <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
      <dt className="text-(--aui-muted)">{t("agents5.detail.outcome")}</dt>
      <dd className="m-0" data-testid={TESTID.agents.subOutcome} data-lane={outcome.lane}>{outcomeWord(t, outcome, worker)}</dd>
      {worker.request?.errorClass && (
        <>
          <dt className="text-(--aui-muted)">{t("agents5.detail.request")}</dt>
          <dd className="m-0" data-testid={TESTID.agents.subRequest}>
            <RequestLine errorClass={worker.request.errorClass} resetAt={worker.request.resetAt} />
          </dd>
        </>
      )}
      {phase !== undefined && (
        <>
          <dt className="text-(--aui-muted)">{t("agents5.detail.outcomeOfRequest")}</dt>
          <dd className="m-0" data-testid={TESTID.agents.subPhase}>{phase}</dd>
        </>
      )}
      {outcome.verdict !== null && (
        <>
          <dt className="text-(--aui-muted)">{t("agents5.detail.verdict")}</dt>
          <dd className="m-0" data-testid={TESTID.agents.subVerdict}>{verdictLine(t, outcome.verdict)}</dd>
        </>
      )}
      {worker.model && (
        <>
          <dt className="text-(--aui-muted)">{t("agents5.detail.model")}</dt>
          <dd className="m-0">{worker.model}</dd>
        </>
      )}
      {branch && (
        <>
          <dt className="text-(--aui-muted)">{t("agents5.detail.branch")}</dt>
          <dd className="m-0 font-mono">{branch}</dd>
        </>
      )}
      {worker.attention && (
        <>
          <dt className="text-(--aui-muted)" />
          <dd className="m-0 text-(--aui-warning)">{t(`agents5.attention.${worker.attention}` as MessageKey)}</dd>
        </>
      )}
    </dl>
  );
}

/** The typed brief lives in `SubagentDetail`: this form unmounts whenever `send` is not allowed (the worker is busy, or
 *  the device loses act scope for a moment), and a brief held here was lost when it came back. */
function SendForm({ run, brief, setBrief }: { run: Run; brief: string; setBrief: (text: string) => void }) {
  const { t } = useT();
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    const text = brief.trim();
    if (text) void run("agents.send", { text, replace: false }).then(() => setBrief(""));
  };
  return (
    <form className="flex items-center gap-2" onSubmit={submit}>
      <TextField
        aria-label={t("agents5.action.send")} placeholder={t("agents5.action.sendPlaceholder")}
        value={brief} onChange={(event) => setBrief(event.target.value)} className="min-w-0 flex-1"
      />
      <Button type="submit" size="sm" disabled={brief.trim() === ""} data-testid={TESTID.agents.subAction} data-action="send">{t("agents5.action.sendGo")}</Button>
    </form>
  );
}

interface ControlsProps { worker: Subagent; run: Run; onAskClose: () => void; brief: string; setBrief: (text: string) => void }

function DetailControls({ worker, run, onAskClose, brief, setBrief }: ControlsProps) {
  const { t } = useT();
  const router = useRouter();
  const abilities = subagentAbilities(worker);
  const openPane = (): void => { if (worker.paneId) router.push(`/w#pane=${encodeURIComponent(`tui:${worker.paneId}`)}`); };
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" disabled={!worker.paneId} data-testid={TESTID.agents.subAction} data-action="open" onClick={openPane}>{t("agents5.action.open")}</Button>
        <Button
          size="sm" variant="secondary" disabled={!abilities.interrupt}
          data-testid={TESTID.agents.subAction} data-action="interrupt"
          onClick={() => void run("agents.interrupt", {})}
        >{t("agents5.action.interrupt")}</Button>
        <Button
          size="sm" variant="secondary" disabled={!abilities.hold}
          data-testid={TESTID.agents.subAction} data-action="hold"
          onClick={() => void run("agents.hold", { mode: "manual" })}
        >{t("agents5.action.hold")}</Button>
        <Button
          size="sm" variant="secondary" disabled={!abilities.unhold}
          data-testid={TESTID.agents.subAction} data-action="unhold"
          onClick={() => void run("agents.unhold", {})}
        >{t("agents5.action.unhold")}</Button>
        <Button
          size="sm" variant="destructive" disabled={!abilities.close}
          data-testid={TESTID.agents.subAction} data-action="close"
          onClick={onAskClose}
        >{t("agents5.action.close")}</Button>
      </div>
      {abilities.send && <SendForm run={run} brief={brief} setBrief={setBrief} />}
    </div>
  );
}

interface FoldsProps { worker: Subagent; workerIds: readonly string[]; requestId: string; fold: Fold; setFold: (fold: Fold) => void; canAct: boolean; onChanged: () => void }

/** The open fold lives in `SubagentDetail`: these folds unmount while the worker has no request (between two requests),
 *  and a fold held here went back to evidence when the next request arrived. */
function DetailFolds({ worker, workerIds, requestId, fold, setFold, canAct, onChanged }: FoldsProps) {
  const { t } = useT();
  return (
    <>
      <div className="min-w-0 max-w-full overflow-x-auto">
        <SegmentedControl<Fold>
          size="sm"
          aria-label={t("ux.evidence.tabs.label")}
          value={fold}
          onChange={setFold}
          options={[
            { value: "evidence", label: t("ux.evidence.tabs.evidence") },
            { value: "timeline", label: t("ux.evidence.tabs.timeline") },
            // Short tab words of the fold's own: five tabs share one narrow column, and the long titles of the
            // Handoffs screen and the Results fold ("Handoffs by current holder", "Answers waiting for you") made
            // the strip scroll with its first tabs off-screen.
            { value: "handoffs", label: t("ux.evidence.tabs.handoffs") },
            { value: "results", label: t("ux.evidence.tabs.results") },
            { value: "usage", label: t("ux.usage.title") },
          ]}
        />
      </div>
      {fold === "evidence"
        ? <EvidencePanel worker={worker} requestId={requestId} current />
        : fold === "timeline"
          ? <RunTimelinePanel workerId={worker.id} requestId={requestId} />
          : fold === "results"
            ? <WorkerResults worker={worker} canAct={canAct} onChanged={onChanged} />
            : fold === "usage"
              ? <UsageFold workerId={worker.id} />
              : <HandoffsPanel worker={worker} workerIds={workerIds} requestId={requestId} />}
    </>
  );
}

export function SubagentDetail({ worker, workerIds, canAct, act, onClose }: DetailProps) {
  const { t } = useT();
  const host = useHost();
  const [confirmClose, setConfirmClose] = useState(false);
  const [brief, setBrief] = useState("");
  const [fold, setFold] = useState<Fold>("evidence");
  const [screenText, setScreenText] = useState<string | null>(null);
  const [readingScreen, setReadingScreen] = useState(false);
  const request = worker.request;
  const report = useWorkerReport(worker.id, request?.id ?? null);
  const outcome = outcomeOf(worker, report.phase === "ready" ? report.data : null);
  const run = useWorkerRun(worker, act);

  const readScreen = async (): Promise<void> => {
    setReadingScreen(true);
    try {
      const raw = await host.rpc("tui", "agents.read", { id: worker.id }) as { text?: unknown } | null;
      setScreenText(typeof raw?.text === "string" ? raw.text : "");
    } catch (failure) {
      toast({ tone: "danger", message: messageOf(failure) });
    } finally {
      setReadingScreen(false);
    }
  };

  return (
    <section className="flex min-w-0 flex-col gap-3 rounded-lg border border-(--aui-border) bg-(--aui-surface) p-3" data-testid={TESTID.agents.subDetail} data-worker={worker.id}>
      <DetailHeader worker={worker} onClose={onClose} />
      <DetailFacts worker={worker} outcome={outcome} />
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" loading={readingScreen} data-testid={TESTID.agents.subRead} onClick={() => void readScreen()}>
          {t("agents5.action.readScreen")}
        </Button>
      </div>
      {screenText !== null && (
        <div className="flex flex-col gap-1 rounded-(--aui-radius-sm) border border-(--aui-border) bg-(--aui-page) p-2">
          <div className="flex items-center justify-between gap-2 text-xs text-(--aui-muted)">
            <span>{t("agents5.readScreenTitle")}</span>
            <Button size="sm" variant="ghost" onClick={() => setScreenText(null)}>{t("common.close")}</Button>
          </div>
          <pre className="m-0 max-h-48 overflow-auto whitespace-pre-wrap font-mono text-xs text-(--aui-ink)">
            {screenText || t("agents5.readScreenEmpty")}
          </pre>
        </div>
      )}
      {canAct ? <DetailControls worker={worker} run={run} onAskClose={() => setConfirmClose(true)} brief={brief} setBrief={setBrief} /> : <p className="m-0 text-xs text-(--aui-muted)">{t("agents5.readOnly")}</p>}
      <ConfirmGate
        open={confirmClose}
        onOpenChange={setConfirmClose}
        title={t("agents5.confirm.closeTitle")}
        description={t("agents5.confirm.closeText")}
        confirmLabel={t("agents5.action.close")}
        danger
        onConfirm={() => run("agents.close", { yes: false })}
      />
      {request === null ? (
        <>
          <p className="m-0 text-xs text-(--aui-muted)">{t("agents5.detail.noRequest")}</p>
          {canAct ? <WorkerResults worker={worker} canAct={canAct} onChanged={() => void act("agents.list", {})} /> : null}
        </>
      ) : <DetailFolds worker={worker} workerIds={workerIds} requestId={request.id} fold={fold} setFold={setFold} canAct={canAct} onChanged={() => void act("agents.list", {})} />}
    </section>
  );
}
