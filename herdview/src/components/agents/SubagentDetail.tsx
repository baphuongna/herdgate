/*
 * Chi tiết một subagent (blueprint §13.9 đợt 5): trả lời đã xác minh (hoặc lời cuối khi Pi dừng),
 * thông tin worker, lịch sử, màn pane lúc này, và các thao tác điều khiển — mỗi thao tác là một
 * lệnh của plugin (`agents.*`), plugin tự kiểm an toàn; panel chỉ ẩn nút vô nghĩa với trạng thái.
 *
 * O7-4a (02-design-evidence.md §3.1, §3.3): mọi thứ thuộc về MỘT request — report, bằng chứng kiểm
 * chuẩn và chỉ số đều đọc cho đúng request đang chọn (`agents.report {id, requestId}`). Đổi request là
 * xoá ngay report cũ; report trả về không đúng ref không bao giờ được vẽ. `agents.history` đọc một lần
 * cho worker để biết các request trước (mốc `request`) và các cạnh bàn giao.
 *
 * O7-4b (02-design-evidence.md §3.2, 02-design-delegate.md §5): sau chỉ số là dòng thời gian của request
 * (`agents.timeline`, đọc lười, chỉ tới) rồi lanes bàn giao (từ `handoffs` của history). Máy đọc: ba tab
 * Báo cáo | Kiểm chứng | Dòng thời gian; lanes cuối tab Dòng thời gian vì đọc liền sau mốc của cùng request
 * (tab Báo cáo đã mang câu trả lời, sự kiện, màn pane, điều khiển).
 */
import { useEffect, useState, type ReactNode } from "react";
import { ArrowUpRight, X } from "lucide-react";
import { useT } from "@/lib/i18n";
import { Checkbox, Composer, ConfirmDialog, Menu, Segmented, Sheet, StatusPill, toast, type MenuGroup } from "@/components/kit";
import { subagentAbilities, treeStatus, type TreeStatus } from "@/lib/client/subagents";
import {
  readSubagentHandoffs, readSubagentHistory, readSubagentReport, type Subagent, type SubagentEvent, type SubagentHandoff, type SubagentMethod, type SubagentReport,
} from "@/lib/protocol/subagents";
import { useHost } from "@/lib/client/hosts";
import { realHost } from "@/lib/client/host-identity";
import { outcomeOf, verdictOf } from "@/lib/client/request-outcome";
import { outcomeWord, verdictLine } from "@/lib/client/request-words";
import { messageOf } from "./useSubagents";
import { useNarrow } from "./AgentDetail";
import { EvidencePanel } from "./evidence/EvidencePanel";
import { RunMetrics } from "./evidence/RunMetrics";
import { RunTimeline } from "./evidence/RunTimeline";
import { useDiffProofTarget } from "./evidence/use-diff-proof";
import { evidenceOf, requestFacts } from "./evidence/evidence-model";
import { HandoffLanes } from "./handoffs/HandoffLanes";
import { lanesOf } from "./handoffs/handoffs-model";
import "@/styles/evidence.css";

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
  /** Id các worker còn tồn tại theo `agents.list` — chỉ để đối chiếu takeover trong lanes bàn giao. */
  workerIds: readonly string[];
}

/** Danh sách request của worker: mốc `request` của history (mới nhất trước) + request hiện tại, không bao giờ trùng id. */
export interface RequestOption { id: string; at: number | null; current: boolean }
export function requestsOf(worker: Subagent, events: readonly SubagentEvent[]): RequestOption[] {
  const seen = new Map<string, RequestOption>();
  for (const event of events) {
    if (event.kind !== "request" || event.requestId == null || seen.has(event.requestId)) continue;
    seen.set(event.requestId, { id: event.requestId, at: event.at, current: event.current === true });
  }
  const current = worker.request;
  if (current != null) {
    const before = seen.get(current.id);
    seen.set(current.id, { id: current.id, at: before?.at ?? current.startedAt ?? worker.createdAt ?? null, current: true });
  }
  return [...seen.values()].sort((a, b) => (b.at ?? 0) - (a.at ?? 0) || a.id.localeCompare(b.id));
}

/** Lịch sử của worker, đọc MỘT lần cho mỗi worker: các mốc sự kiện (qua đó các request trước) và các cạnh bàn giao. */
function useWorkerHistory(worker: Subagent): { events: SubagentEvent[]; handoffs: SubagentHandoff[] } {
  const session = useHost();
  const host = realHost(session);
  const [events, setEvents] = useState<SubagentEvent[]>([]);
  const [handoffs, setHandoffs] = useState<SubagentHandoff[]>([]);
  const id = worker.id;
  useEffect(() => {
    let live = true;
    setEvents([]);
    setHandoffs([]);
    // Adapter trả `{ events, handoffs }` đã lọc; lọc lại ở đây vì dữ liệu đi qua mạng.
    void session.rpc("tui", "agents.history", { id }).then(
      (raw) => { if (!live) return; setEvents(readSubagentHistory(raw)); setHandoffs(readSubagentHandoffs(raw)); },
      () => { if (live) { setEvents([]); setHandoffs([]); } },
    );
    return () => { live = false; };
    // Cùng một id worker trên host khác là worker khác: đổi host (không phải đổi handle) là đọc lại.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, host]);
  return { events, handoffs };
}

type ReportLoad = { key: string; report: SubagentReport | null; error: string | null };

/** Report của ĐÚNG `requestId` đang chọn: đổi ref là xoá ngay bản cũ; chỉ nhận bản trả về đúng ref; không fallback "mới nhất". */
function useReport(worker: Subagent, requestId: string | null): { report: SubagentReport | null; error: string | null; loading: boolean; reload: () => void } {
  const session = useHost();
  const host = realHost(session);
  const [load, setLoad] = useState<ReportLoad>({ key: "", report: null, error: null });
  // Request hiện tại đọc lại khi phase đổi (đang làm → đã trả lời); request cũ là bản bất biến.
  const key = `${worker.id}:${requestId ?? ""}:${requestId != null && requestId === worker.request?.id ? worker.request.phase : ""}`;
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    let live = true;
    setLoad({ key, report: null, error: null });
    if (requestId == null) return () => { live = false; };
    void session.rpc("tui", "agents.report", { id: worker.id, requestId }).then(
      (raw) => {
        if (!live) return;
        const report = readSubagentReport(raw);
        // Report của request khác về muộn vẫn vào state (để nói "không khớp"), nhưng không bao giờ được vẽ như của request này.
        setLoad({ key, report, error: null });
      },
      (error: unknown) => { if (live) setLoad({ key, report: null, error: messageOf(error) }); },
    );
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, nonce, host]);
  // "Đọc lại" chỉ đọc lại đúng request này (không retry gì của worker).
  const reload = (): void => { setLoad({ key, report: null, error: null }); setNonce((n) => n + 1); };
  return { report: load.key === key ? load.report : null, error: load.key === key ? load.error : null, loading: load.key !== key || (load.report === null && load.error === null), reload };
}

function Section({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section className="hv-a4-section" aria-label={label}>
      <h3 className="hv-a4-label">{label}</h3>
      {children}
    </section>
  );
}

function Answer({ report, loading }: { report: SubagentReport | null; loading: boolean }) {
  const { t } = useT();
  if (report == null && loading) return <Section label={t("agents5.detail.reply")}><p className="hv-a4-muted" aria-busy="true">{t("ux.evidence.loading")}</p></Section>;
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

function Facts({ worker, report, event, current }: { worker: Subagent; report: SubagentReport | null; event: SubagentEvent | null; current: boolean }) {
  const { t } = useT();
  const hold = worker.hold == null ? null
    : worker.hold.mode === "next-result" ? t("agents5.detail.holdNext")
      : worker.hold.until != null ? t("agents5.detail.holdUntil", { time: clock(worker.hold.until) }) : t("agents5.detail.holdManual");
  // D05: kết quả request bằng từ của bộ kết quả ("Đã giao tin" ≠ "đã duyệt"); một delivery `accepted`
  // từng hiện nguyên chuỗi "accepted" ở đây và đọc như một lời duyệt.
  // Hàng "Kiểm chứng" của worker (evidence cấp worker) đã đi: bằng chứng là của request, ở EvidencePanel.
  const outcome = outcomeOf(worker, current ? report : null);
  // Một request cũ: kết quả và phán quyết là của chính nó (report), không phải của request hiện tại.
  const own = report?.verdict ? verdictOf(report.verdict.decision, report.verdict.note) : null;
  // Model và nhánh cũng là của chính request đang xem; một request cũ không biết thì nói "không biết".
  const facts = requestFacts({ report, event, worker, current });
  const model = [facts.model, facts.thinking].filter(Boolean).join(" · ") || (report == null || current ? "" : t("ux.evidence.unknown"));
  const branch = facts.branch ?? (report == null || current ? "" : t("ux.evidence.unknown"));
  const rows: [string, string][] = [
    [t("agents5.detail.model"), model],
    [t("agents5.detail.branch"), branch],
    [t("agents5.detail.worktree"), worker.worktree?.state ?? ""],
    [t("agents5.detail.hold"), hold ?? ""],
    current ? [t("agents5.detail.outcome"), outcomeWord(t, outcome, worker)] : [t("agents5.detail.outcomeOfRequest"), report?.outcome ?? (report == null ? "" : "—")],
    // Phán quyết là lời của cha; chỉ hiện khi cha đã viết.
    [t("agents5.detail.verdict"), current ? (outcome.verdict ? verdictLine(t, outcome.verdict) : "") : (own ? verdictLine(t, own) : "")],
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

/** Bộ chọn request: request hiện tại + các request trước, mới nhất trước; hiện tại là mặc định. */
function RequestPicker({ options, selected, onSelect }: { options: RequestOption[]; selected: string | null; onSelect: (id: string) => void }) {
  const { t } = useT();
  const id = `hv-ev-picker-${options[0]?.id.slice(0, 8) ?? "none"}`;
  return (
    <div className="hv-ev-picker">
      <label className="hv-a4-label" htmlFor={id}>{t("ux.evidence.picker")}</label>
      <select id={id} className="hv-ev-select" data-testid="evidence-request" value={selected ?? ""} onChange={(event) => onSelect(event.target.value)}>
        {selected == null && <option value="">—</option>}
        {options.map((option) => (
          <option key={option.id} value={option.id} data-current={option.current ? "" : undefined}>
            {t(option.current ? "ux.evidence.requestCurrent" : "ux.evidence.requestEarlier", { id: option.id.slice(0, 8), time: option.at == null ? "—" : new Date(option.at).toLocaleString([], { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }) })}
          </option>
        ))}
      </select>
    </div>
  );
}

function Body({ worker, task, canAct, onOpen, act, workerIds }: Omit<SubagentDetailProps, "worker" | "title" | "onClose"> & { worker: Subagent }) {
  const { t } = useT();
  const narrow = useNarrow();
  const { events, handoffs } = useWorkerHistory(worker);
  const options = requestsOf(worker, events);
  const currentId = worker.request?.id ?? null;
  // Chưa chọn gì thì theo request hiện tại; chọn rồi thì giữ lựa chọn khi còn trong danh sách.
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => setPicked(null), [worker.id]);
  const selected = picked != null && options.some((option) => option.id === picked) ? picked : currentId;
  const current = selected != null && selected === currentId;
  const { report, error, loading, reload } = useReport(worker, selected);
  // Chỉ vẽ report đúng ref: trả về muộn của request khác, hoặc không id, không bao giờ thành báo cáo của request này.
  const shown = selected != null && report?.requestId === selected ? report : null;
  // O9-1: worktree ghim theo nhánh của CHÍNH request này (cây + bằng chứng từ report đúng ref; inventory qua useDiffProofTarget).
  const diffTarget = useDiffProofTarget({ requestId: selected, workerId: worker.id, tree: shown?.tree ?? null, verification: shown?.verification ?? null, active: !loading });
  const requestEvent = events.find((event) => event.kind === "request" && event.requestId === selected);
  const evidence = selected == null ? null : evidenceOf({ report, requestId: selected, request: current ? worker.request : null, current: current ? true : (requestEvent?.current ?? null), workerId: worker.id });
  const [tab, setTab] = useState<"report" | "evidence" | "timeline">("report");
  // Tab Dòng thời gian một lần đã mở thì giữ mounted (ẩn khi rời đi) để không đọc lại các trang đã có; chỉ đọc khi đang hiện.
  const [timelineSeen, setTimelineSeen] = useState(false);
  const status = treeStatus(worker);
  const reportPart = (
    <>
      <Answer report={shown} loading={selected != null && loading} />
      <Facts worker={worker} report={shown} event={requestEvent ?? null} current={current} />
    </>
  );
  const evidencePart = evidence == null ? null : (
    <>
      <EvidencePanel requestId={selected!} state={evidence} tree={shown?.tree ?? null} diffTarget={diffTarget} error={error} onReload={reload} />
      <RunMetrics requestId={selected!} usage={shown?.usage ?? null} loading={loading} />
    </>
  );
  // Lanes bàn giao: cạnh của request đang chọn + cạnh cấp worker; request cũ đã kết thúc mà thiếu `replied` là chưa đối chiếu.
  const lanes = lanesOf({
    handoffs, requestId: selected, workerId: worker.id, workerIds,
    settledWithoutReply: selected != null && !current && (requestEvent?.endedAt != null || report?.outcome != null) && !handoffs.some((edge) => edge.requestId === selected && edge.phase === "replied"),
  });
  const timelinePart = selected == null ? null : (
    <>
      <RunTimeline workerId={worker.id} requestId={selected} tree={shown?.tree ?? null} active={!narrow || tab === "timeline"} />
      <HandoffLanes state={lanes} requestId={selected} workerId={worker.id} />
    </>
  );
  const onTab = (value: "report" | "evidence" | "timeline"): void => { setTab(value); if (value === "timeline") setTimelineSeen(true); };
  return (
    <div className="hv-a4-detail" data-testid="subagents-detail" data-request={selected ?? undefined}>
      <div className="hv-a4-state">
        <StatusPill tone={PILL[status]} label={t(`agents5.status.${status}`)} live={status === "running"} />
        {task && <span className="hv-a4-muted">{task}</span>}
      </div>
      {options.length > 1 && <RequestPicker options={options} selected={selected} onSelect={setPicked} />}
      {evidence == null && <p className="hv-a4-muted">{t("agents5.detail.noRequest")}</p>}
      {narrow && evidence != null ? (
        <>
          <Segmented label={t("ux.evidence.tabs.label")} kind="tabs" value={tab} onChange={onTab} testId="evidence-tabs"
            options={[
              { value: "report", label: t("ux.evidence.tabs.report") }, { value: "evidence", label: t("ux.evidence.tabs.evidence") }, { value: "timeline", label: t("ux.evidence.tabs.timeline") },
            ]} />
          <div data-testid={tab === "report" ? "detail-tab-report" : tab === "evidence" ? "detail-tab-evidence" : "detail-tab-none"}>{tab === "report" ? reportPart : tab === "evidence" ? evidencePart : null}</div>
          {timelineSeen && <div data-testid="detail-tab-timeline" hidden={tab !== "timeline"}>{timelinePart}</div>}
        </>
      ) : (
        <>
          {reportPart}
          {evidencePart}
          {timelinePart}
        </>
      )}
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
