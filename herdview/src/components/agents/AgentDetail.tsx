import { useEffect, useState } from "react";
import { ArrowUpRight, X } from "lucide-react";
import { useT } from "@/lib/i18n";
import { DecisionCard, Sheet, StatusPill, type DecisionOption } from "@/components/kit";

/** Below this width the detail opens as a bottom sheet instead of a side panel. */
const NARROW_QUERY = "(max-width: 767px)";

export type ReplyDelivery = "idle" | "sending" | "sent" | "failed";

/** Everything the panel shows about one agent, resolved by the view. */
export interface AgentDetailModel {
  key: string;
  title: string;
  machine: string;
  space: string;
  /** The row's own state word (the lane's word, D05: "Needs you", "Running", "Finished", "Idle", "Unknown") and how long it has held it. */
  stateWord: string;
  stateTone: "waiting" | "running" | "done" | "idle" | "unknown";
  held: string | null;
  waiting: boolean;
  rechecking: boolean;
  /** The pane's own message (its question when it waits). */
  message?: string;
  /** Oldest first: what this page saw happen to the pane. */
  history: { label: string; time: string }[];
  unread: boolean;
  /** Seen / Unread apply (herdr-core rows on an `act` connection). */
  canMarkSeen: boolean;
  retryable: boolean;
}

export interface AgentDetailActions {
  canAct: boolean;
  replies: readonly string[];
  delivery: ReplyDelivery;
  onReply: (text: string) => void;
  onOpen?: () => void;
  onRetry?: () => void;
  onHandled?: () => void;
  seenBusy: boolean;
  onMarkSeen: () => void;
  onMarkUnread: () => void;
}

export function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(() => typeof window !== "undefined" && window.matchMedia(NARROW_QUERY).matches);
  useEffect(() => {
    const media = window.matchMedia(NARROW_QUERY);
    const sync = (): void => setNarrow(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  return narrow;
}

const PILL_TONE = { waiting: "warning", running: "info", done: "success", idle: "neutral", unknown: "neutral" } as const;

/** The answer block: the kit DecisionCard when there is a real reply path, else why there is none. */
function Answer({ model, actions }: { model: AgentDetailModel; actions: AgentDetailActions }) {
  const { t } = useT();
  const question = model.message ?? t("agents4.detail.waitingFallback");
  if (model.rechecking) return <p className="hv-a4-note">{t("agents4.detail.rechecking")}</p>;
  const options: DecisionOption[] = actions.onOpen
    ? actions.replies.slice(0, 3).map((text) => ({ id: text, label: text, onSelect: () => actions.onReply(text) }))
    : [];
  return (
    <div className="hv-a4-answer" aria-busy={actions.delivery === "sending" || undefined}>
      <DecisionCard who={model.title} ago={model.held ?? undefined} question={question} options={options} testId="agents4-decision" />
      {!actions.canAct && <p className="hv-a4-note">{t("agents4.detail.readOnly")}</p>}
      {options.length === 0 && <p className="hv-a4-note">{t("agents4.detail.noReplies")}</p>}
      {options.length > 0 && <p className="hv-a4-note">{t("agents4.detail.draftReply")}</p>}
      <p className="hv-a4-delivery" role="status">
        {actions.delivery === "sent" ? t("agents4.detail.sent") : actions.delivery === "failed" ? t("agents.replyFailed") : null}
      </p>
    </div>
  );
}

function History({ model }: { model: AgentDetailModel }) {
  const { t } = useT();
  return (
    <section className="hv-a4-section" aria-label={t("agents4.detail.history")}>
      <h3 className="hv-a4-label">{t("agents4.detail.history")}</h3>
      {model.history.length === 0 ? (
        <p className="hv-a4-muted">{t("agents4.detail.historyEmpty")}</p>
      ) : (
        <ol className="hv-a4-history">
          {model.history.map((entry, index) => (
            <li key={`${entry.label}-${index}`}><span>{entry.label}</span><time>{entry.time}</time></li>
          ))}
        </ol>
      )}
      {/* UI-only (core later): the log above is what this page saw since it opened; a per-pane trail
          (agent-trail) needs the host to keep state changes. */}
      <p className="hv-a4-muted hv-a4-later">{t("agents4.detail.historyLater")}</p>
    </section>
  );
}

function Actions({ model, actions }: { model: AgentDetailModel; actions: AgentDetailActions }) {
  const { t } = useT();
  return (
    <div className="hv-a4-actions">
      {actions.onOpen != null && (
        <button type="button" className="hv-a4-btn hv-a4-btn--primary" data-testid="s4-open-detail" onClick={actions.onOpen}
          aria-label={t("agents.open", { pane: model.title })}>
          <ArrowUpRight size={13} aria-hidden="true" />{t("agents4.detail.openPane")}
        </button>
      )}
      {model.retryable && actions.onRetry != null && (
        <button type="button" className="hv-a4-btn" data-testid="s4-retry" onClick={actions.onRetry}>{t("agents.retry")}</button>
      )}
      {actions.onHandled != null && (
        <button type="button" className="hv-a4-btn" onClick={actions.onHandled}>{t("agents.handled")}</button>
      )}
      {model.canMarkSeen && (
        <>
          <button type="button" className="hv-a4-btn" disabled={actions.seenBusy} onClick={actions.onMarkSeen}>{t("agents4.detail.seen")}</button>
          <button type="button" className="hv-a4-btn" disabled={actions.seenBusy} onClick={actions.onMarkUnread}>{t("agents4.detail.unread")}</button>
        </>
      )}
    </div>
  );
}

/** The panel's body: state, question + answers, where, history, actions. */
export function AgentDetailBody({ model, actions }: { model: AgentDetailModel; actions: AgentDetailActions }) {
  const { t } = useT();
  return (
    <div className="hv-a4-detail" data-testid="s4-detail" data-unread={model.unread || undefined}>
      <div className="hv-a4-state">
        <StatusPill tone={PILL_TONE[model.stateTone]} label={model.stateWord} live={model.stateTone === "running"} />
        {model.held != null && <span className="hv-a4-muted">{t("agents4.detail.held", { state: model.stateWord, time: model.held })}</span>}
      </div>
      {model.waiting ? (
        <Answer model={model} actions={actions} />
      ) : (
        <section className="hv-a4-section">
          <h3 className="hv-a4-label">{t("agents4.detail.doing")}</h3>
          <p className={model.message ? "hv-a4-message" : "hv-a4-muted"}>{model.message ?? t("agents4.detail.nothingReported")}</p>
        </section>
      )}
      <dl className="hv-a4-where">
        <dt>{t("agents4.detail.machine")}</dt><dd>{model.machine || "—"}</dd>
        <dt>{t("agents4.detail.space")}</dt><dd>{model.space || "—"}</dd>
      </dl>
      <History model={model} />
      <Actions model={model} actions={actions} />
    </div>
  );
}

/** Side panel on wide frames, kit Sheet below 768 px; `null` model closes it. */
export function AgentDetailPanel({ model, actions, onClose }: {
  model: AgentDetailModel | null;
  actions: AgentDetailActions | null;
  onClose: () => void;
}) {
  const { t } = useT();
  const narrow = useNarrow();
  if (narrow) {
    return (
      <Sheet open={model !== null} onOpenChange={(open) => { if (!open) onClose(); }} title={model?.title ?? t("agents4.detail.title")}
        description={model != null ? [model.machine, model.space].filter(Boolean).join(" › ") : undefined} testId="agents4-detail-sheet">
        {model != null && actions != null && <AgentDetailBody model={model} actions={actions} />}
      </Sheet>
    );
  }
  if (model === null || actions === null) return null;
  return (
    <aside className="hv-a4-panel" aria-label={t("agents4.detail.title")} data-testid="agents4-detail">
      <header className="hv-a4-panel__head">
        <h2 className="hv-a4-panel__title" title={model.title}>{model.title}</h2>
        <button type="button" className="hv-a4-icon" aria-label={t("agents4.detail.close")} onClick={onClose}>
          <X size={14} aria-hidden="true" />
        </button>
      </header>
      <AgentDetailBody model={model} actions={actions} />
    </aside>
  );
}
