/*
 * Chi tiết một subagent (blueprint §13.9 đợt 5): trả lời đã xác minh (hoặc lời cuối khi Pi dừng),
 * thông tin worker, lịch sử, màn pane lúc này, và các thao tác điều khiển — mỗi thao tác là một
 * lệnh của plugin (`agents.*`), plugin tự kiểm an toàn; panel chỉ ẩn nút vô nghĩa với trạng thái.
 */
import { useEffect, useState, type ReactNode } from "react";
import { ArrowUpRight, X } from "lucide-react";
import { useT } from "@/lib/i18n";
import { Checkbox, Composer, ConfirmDialog, Menu, Sheet, StatusPill, toast, type MenuGroup } from "@/components/kit";
import { subagentAbilities, treeStatus, type TreeStatus } from "@/lib/client/subagents";
import {
  readSubagentHistory, readSubagentReport, type Subagent, type SubagentEvent, type SubagentMethod, type SubagentReport,
} from "@/lib/protocol/subagents";
import { useHost } from "@/lib/client/hosts";
import { outcomeOf } from "@/lib/client/request-outcome";
import { outcomeWord, verdictLine } from "@/lib/client/request-words";
import { messageOf } from "./useSubagents";
import { useNarrow } from "./AgentDetail";

const PILL: Record<TreeStatus, "neutral" | "info" | "success" | "warning" | "danger"> = {
  queued: "neutral", running: "info", waiting: "warning", done: "success", failed: "danger", stopped: "neutral",
};
const HISTORY_SHOWN = 12;
const clock = (ms: number | null): string => (ms == null ? "—" : new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));

export interface SubagentDetailProps {
  worker: Subagent | null;
  title: string;
  task: string | undefined;
  canAct: boolean;
  /** Mở pane worker trong Workbench; undefined khi pane không mở được ở đây. */
  onOpen?: () => void;
  act: (method: SubagentMethod, params: Record<string, unknown>) => Promise<unknown>;
  onClose: () => void;
}

/** Trả lời + lịch sử của request hiện tại; đọc lại khi request hoặc phase đổi. */
function useReport(worker: Subagent | null): {
 report: SubagentReport | null; events: SubagentEvent[] } {
  const session = useHost();
  const [report, setReport] = useState<SubagentReport | null>(null);
  const [events, setEvents] = useState<SubagentEvent[]>([]);
  const id = worker?.id;
  const key = `${worker?.request?.id ?? ""}:${worker?.request?.phase ?? ""}:${worker?.status ?? ""}`;
  useEffect(() => {
    if (id == null) return;
    let live = true;
    setReport(null);
    void Promise.allSettled([session.rpc("tui", "agents.report", { id }), session.rpc("tui", "agents.history", { id })]).then(([rep, hist]) => {
      if (!live) return;
      if (rep.status === "fulfilled") setReport(readSubagentReport(rep.value));
      // Adapter trả `{ events }` đã lọc; lọc lại ở đây vì dữ liệu đi qua mạng.
      setEvents(hist.status === "fulfilled" ? readSubagentHistory(hist.value) : []);
    });
    return () => { live = false; };
  }, [id, key]);
  return { report, events };
}

function Section({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section className="hv-a4-section" aria-label={label}>
      <h3 className="hv-a4-label">{label}</h3>
      {children}
    </section>
  );
}

function Answer({ report }: { report: SubagentReport | null }) {
  const { t } = useT();
  if (report?.reply) {
    return (
      <Section label={t("agents5.detail.reply")}>
        <p className="hv-a4-message hv-sa-reply">{report.reply}</p>
        {report.truncated && <p className="hv-a4-muted">{t("agents5.detail.truncated")}</p>}
      </Section>
    );
  }
  if (report?.progress) {
    return (
      <Section label={t("agents5.detail.progress")}>
        <p className="hv-a4-message hv-sa-reply">{report.progress}</p>
      </Section>
    );
  }
  return <Section label={t("agents5.detail.reply")}><p className="hv-a4-muted">{t("agents5.detail.noReply")}</p></Section>;
}

function Facts({ worker, report }: { worker: Subagent; report: SubagentReport | null }) {
  const { t } = useT();
  const hold = worker.hold == null ? null
    : worker.hold.mode === "next-result" ? t("agents5.detail.holdNext")
      : worker.hold.until != null ? t("agents5.detail.holdUntil", { time: clock(worker.hold.until) }) : t("agents5.detail.holdManual");
  // D05: kết quả request bằng từ của bộ kết quả ("Đã giao tin" ≠ "đã duyệt"); một delivery `accepted`
  // từng hiện nguyên chuỗi "accepted" ở đây và đọc như một lời duyệt.
  const outcome = outcomeOf(worker, report);
  const rows: [string, string][] = [
    [t("agents5.detail.model"), [worker.request?.model ?? worker.model ?? worker.profileModel, worker.thinking].filter(Boolean).join(" · ")],
    [t("agents5.detail.branch"), worker.worktree?.branch ?? worker.branch ?? ""],
    [t("agents5.detail.worktree"), worker.worktree?.state ?? ""],
    [t("agents5.detail.hold"), hold ?? ""],
    [t("agents5.detail.outcome"), outcomeWord(t, outcome, worker)],
    // Phán quyết là lời của cha; chỉ hiện khi cha đã viết.
    [t("agents5.detail.verdict"), outcome.verdict ? verdictLine(t, outcome.verdict) : ""],
    [t("agents5.detail.evidence"), worker.evidence?.exit != null ? t("agents5.detail.evidenceExit", { code: worker.evidence.exit, head: (worker.evidence.head ?? "").slice(0, 8) }) : ""],
  ];
  const shown = rows.filter(([, value]) => value !== "");
  return (
    <Section label={t("agents5.detail.facts")}>
      <dl className="hv-a4-where">
        {shown.map(([label, value]) => <FactRow key={label} label={label} value={value} />)}
      </dl>
      {worker.request?.autoRetireAt != null && worker.status !== "closed" && (
        <p className="hv-a4-muted">{t("agents5.detail.autoRetire", { time: clock(worker.request.autoRetireAt) })}</p>
      )}
    </Section>
  );
}
const FactRow = ({ label, value }: { label: string; value: string }) => <><dt>{label}</dt><dd>{value}</dd></>;

function History({ events }: { events: SubagentEvent[] }) {
  const { t } = useT();
  if (events.length === 0) return null;
  return (
    <Section label={t("agents5.detail.history")}>
      <ol className="hv-a4-history hv-sa-history">
        {events.slice(-HISTORY_SHOWN).reverse().map((event) => (
          <li key={`${event.at}-${event.kind}`}>
            <code>{[event.kind, event.phase, event.outcome ?? event.verdict ?? event.errorClass].filter(Boolean).join(" · ")}</code>
            <time className="hv-a4-muted">{clock(event.at)}</time>
          </li>
        ))}
      </ol>
    </Section>
  );
}

function Screen({ worker }: { worker: Subagent }) {
  const session = useHost();
  const { t } = useT();
  const [text, setText] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => setText(null), [worker.id]);
  const read = async (): Promise<void> => {
    setBusy(true);
    try {
      setText(((await session.rpc("tui", "agents.read", { id: worker.id })) as { text?: string })?.text ?? "");
    } catch (error) {
      toast({ tone: "danger", message: messageOf(error) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Section label={t("agents5.detail.screen")}>
      {text != null && <pre className="hv-sa-screen">{text}</pre>}
      <button type="button" className="hv-a4-btn" disabled={busy || worker.paneId == null} onClick={() => void read()}>{t("agents5.detail.readScreen")}</button>
    </Section>
  );
}

function Controls({ worker, onOpen, act }: Pick<SubagentDetailProps, "onOpen" | "act"> & { worker: Subagent }) {
  const { t } = useT();
  const can = subagentAbilities(worker);
  const [brief, setBrief] = useState("");
  const [replace, setReplace] = useState(false);
  const [busy, setBusy] = useState(false);
  const [closing, setClosing] = useState(false);
  const [force, setForce] = useState(false);
  useEffect(() => { setBrief(""); setReplace(false); }, [worker.id]);

  const run = async (method: SubagentMethod, params: Record<string, unknown> = {}): Promise<boolean> => {
    setBusy(true);
    try {
      await act(method, { id: worker.id, ...params });
      toast({ tone: "ok", message: t("agents5.done") });
      return true;
    } catch (error) {
      toast({ tone: "danger", message: messageOf(error) });
      return false;
    } finally {
      setBusy(false);
    }
  };
  const holdMenu: MenuGroup[] = [{ entries: [
    { label: t("agents5.action.holdManual"), onSelect: () => void run("agents.hold", { mode: "manual" }) },
    { label: t("agents5.action.holdNext"), onSelect: () => void run("agents.hold", { mode: "next-result" }) },
    { label: t("agents5.action.holdUntil"), onSelect: () => void run("agents.hold", { mode: "until", until: "+60m" }) },
  ] }];

  return (
    <>
      {can.send && (
        <Section label={t("agents5.action.send")}>
          <Composer pane={worker.id.slice(0, 4)} placeholder={t("agents5.action.sendPlaceholder")} value={brief} onChange={setBrief} sending={busy}
            onSubmit={(text) => void run("agents.send", { text, replace }).then((ok) => { if (ok) setBrief(""); })} testId="subagents-send" />
          <Checkbox label={t("agents5.action.replace")} checked={replace} disabled={busy} onChange={(event) => setReplace(event.target.checked)} />
        </Section>
      )}
      <div className="hv-a4-actions">
        {onOpen && (
          <button type="button" className="hv-a4-btn hv-a4-btn--primary" onClick={onOpen}>
            {t("agents5.action.open")} <ArrowUpRight size={13} aria-hidden="true" />
          </button>
        )}
        {can.interrupt && <button type="button" className="hv-a4-btn" disabled={busy} onClick={() => void run("agents.interrupt")}>{t("agents5.action.interrupt")}</button>}
        {can.hold && (
          <Menu label={t("agents5.action.hold")} groups={holdMenu}
            trigger={({ triggerProps }) => <button type="button" className="hv-a4-btn" disabled={busy} {...triggerProps}>{t("agents5.action.hold")}</button>} />
        )}
        {can.unhold && <button type="button" className="hv-a4-btn" disabled={busy} onClick={() => void run("agents.unhold")}>{t("agents5.action.unhold")}</button>}
        {can.close && <button type="button" className="hv-a4-btn hv-a4-btn--danger" disabled={busy} onClick={() => { setForce(false); setClosing(true); }}>{t("agents5.action.close")}</button>}
      </div>
      <ConfirmDialog open={closing} onOpenChange={setClosing} title={t("agents5.confirm.closeTitle")} description={t("agents5.confirm.closeText")}
        confirmLabel={t("agents5.action.close")} danger onConfirm={() => void run("agents.close", { yes: force })} testId="subagents-close">
        <Checkbox label={t("agents5.confirm.force")} checked={force} onChange={(event) => setForce(event.target.checked)} />
      </ConfirmDialog>
    </>
  );
}

function Body({ worker, task, canAct, onOpen, act }: Omit<SubagentDetailProps, "worker" | "title" | "onClose"> & { worker: Subagent }) {
  const { t } = useT();
  const { report, events } = useReport(worker);
  const status = treeStatus(worker);
  return (
    <div className="hv-a4-detail" data-testid="subagents-detail">
      <div className="hv-a4-state">
        <StatusPill tone={PILL[status]} label={t(`agents5.status.${status}`)} live={status === "running"} />
        {task && <span className="hv-a4-muted">{task}</span>}
      </div>
      <Answer report={report} />
      <Facts worker={worker} report={report} />
      {canAct ? <Controls worker={worker} onOpen={onOpen} act={act} /> : <p className="hv-a4-note">{t("agents5.readOnly")}</p>}
      <Screen worker={worker} />
      <History events={events} />
    </div>
  );
}

/** Panel bên cạnh trên khung rộng, Sheet của kit dưới 768 px — giống chi tiết của bảng Agents. */
export function SubagentDetailPanel(props: SubagentDetailProps) {
  const { t } = useT();
  const narrow = useNarrow();
  const { worker, title, onClose } = props;
  if (narrow) {
    return (
      <Sheet open={worker !== null} onOpenChange={(open) => { if (!open) onClose(); }} title={title} testId="subagents-detail-sheet">
        {worker !== null && <Body {...props} worker={worker} />}
      </Sheet>
    );
  }
  if (worker === null) return null;
  return (
    <aside className="hv-a4-panel" aria-label={title} data-testid="subagents-panel">
      <header className="hv-a4-panel__head">
        <h2 className="hv-a4-panel__title" title={title}>{title}</h2>
        <button type="button" className="hv-a4-icon" aria-label={t("agents5.detail.close")} onClick={onClose}>
          <X size={14} aria-hidden="true" />
        </button>
      </header>
      <Body {...props} worker={worker} />
    </aside>
  );
}
