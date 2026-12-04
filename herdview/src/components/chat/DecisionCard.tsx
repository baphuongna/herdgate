import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n";
import { buildRoster } from "@/lib/client/roster";
import { useHost, useSession } from "@/lib/client/hosts";
import { displayTitle, type Terminal, type TerminalMeta } from "@/lib/model";
import { useQuickReplies } from "./QuickReplies";
import "@/styles/decision.css";

export const OPEN_SESSION_EVENT = "herdview:open-pane-session";
export type OpenPaneSession = { key: string; opener: HTMLButtonElement };

export type DecisionInput = {
  key: string;
  mode: "viewport" | "history";
  ready: boolean;
  send(text: string): Promise<void>;
};

export const DecisionInputContext = createContext<{
  pane: string;
  setInput(input: DecisionInput | null): void;
} | null>(null);

/** Share the active view's mode, readiness and input route with the single card in the frame. */
export function useDecisionInput(key: string, mode: DecisionInput["mode"], ready: boolean, send: DecisionInput["send"]): void {
  const context = useContext(DecisionInputContext);
  const latest = useRef(send);
  useLayoutEffect(() => { latest.current = send; }, [send]);
  useLayoutEffect(() => {
    if (context?.pane !== key) return;
    context.setInput({ key, mode, ready, send: (text) => latest.current(text) });
    return () => context.setInput(null);
  }, [context, key, mode, ready]);
}

export function DecisionCard({ terminal, meta, canAct, blockedAt, send }: {
  terminal: Terminal;
  meta?: TerminalMeta;
  canAct: boolean;
  blockedAt?: number;
  send(text: string): Promise<void>;
}) {
  const session = useHost();
  const { lang, t } = useT();
  const [replies] = useQuickReplies();
  const [delivery, setDelivery] = useState<"idle" | "sending" | "sent" | "failed">("idle");
  const sending = useRef(false);
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    if (blockedAt === undefined) return;
    const timer = window.setInterval(() => { if (!document.hidden) setNow(Date.now()); }, 1_000);
    return () => window.clearInterval(timer);
  }, [blockedAt]);
  useEffect(() => {
    if (delivery !== "sent") return;
    const timer = window.setTimeout(() => setDelivery("idle"), 2_000);
    return () => window.clearTimeout(timer);
  }, [delivery]);

  const reply = async (text: string) => {
    const current = session.state;
    if (!canAct || !session.canAct || current.selected !== terminal.key ||
        !buildRoster(current).waitingKeys.has(terminal.key) || sending.current || delivery === "sent") return;
    sending.current = true;
    setDelivery("sending");
    try {
      // Only an explicit chip press sends pane text; never infer approval or use agent.prompt.
      await send(text);
      setDelivery("sent");
    } catch {
      setDelivery("failed");
    } finally {
      sending.current = false;
    }
  };

  const title = displayTitle(terminal, meta);
  const pane = title === terminal.id ? meta?.agentName ?? t("composer.pane") : title;
  const waiting = t("decision.waiting", { pane });
  const seconds = blockedAt === undefined ? null : Math.floor(Math.max(0, now - blockedAt) / 1_000);
  const age = seconds === null ? null : new Intl.NumberFormat(lang, {
    style: "unit", unit: seconds < 60 ? "second" : seconds < 3_600 ? "minute" : "hour", unitDisplay: "long",
  }).format(seconds < 60 ? seconds : Math.floor(seconds / (seconds < 3_600 ? 60 : 3_600)));
  const note = terminal.status?.msg?.trim() || t("decision.fallback");
  return (
    <section className="hv-decision" role="region" aria-label={waiting} data-testid="decision-card">
      <div className="hv-decision__status" role="status" aria-label={waiting}>
        <span className="hv-decision__dot" aria-hidden="true" />
        <strong>{waiting}</strong>
        {age && <span className="hv-decision__age" aria-hidden="true">{age}</span>}
      </div>
      <div className="hv-decision__detail">
        <p className="hv-decision__note" title={note}>{note}</p>
        <span className="hv-decision__feedback" role="status">
          {delivery === "idle" ? null : t(`decision.${delivery}`)}
        </span>
      </div>
      <div className="hv-decision__actions" style={{ gridTemplateColumns: replies.length ? `repeat(${Math.min(3, replies.length)}, minmax(0, 1fr)) auto` : "minmax(0, 1fr)" }}>
        {replies.slice(0, 3).map((text) => (
          <button key={text} type="button" title={text} data-testid="decision-reply" aria-busy={delivery === "sending"}
            disabled={!canAct || delivery === "sending" || delivery === "sent"} onClick={() => void reply(text)}>{text}</button>
        ))}
        <button type="button" aria-haspopup="dialog" onClick={(event) => {
          event.currentTarget.dispatchEvent(new CustomEvent<OpenPaneSession>(OPEN_SESSION_EVENT, {
            bubbles: true, detail: { key: terminal.key, opener: event.currentTarget },
          }));
        }}>{t("session.open")}</button>
      </div>
    </section>
  );
}

/** The viewport owns visibility; roster freshness and focused pane determine whether it can reply. */
export function ViewportDecisionCard(props: Omit<Parameters<typeof DecisionCard>[0], "blockedAt">) {
  const state = useSession();
  const { terminal } = props;
  if (state.status !== "online" || state.selected !== terminal.key || terminal.status?.state !== "blocked" ||
      !buildRoster(state).waitingKeys.has(terminal.key)) return null;
  const at = state.notices.find((notice) => notice.id === `blocked:${terminal.key}`)?.at;
  return <DecisionCard key={`${terminal.key}:${state.url}:${at ?? ""}`} {...props} blockedAt={at} />;
}
