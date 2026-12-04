/* Adapted from Affect UI (components/permission-request-clean), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

// Icons drawn below are Hugeicons Free (MIT, © Hugeicons, hugeicons.com).
import { useEffect, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import "./index.css";

export type PermissionScope = "once" | "timed" | "always";
export type PermissionRisk = "safe" | "risky" | "destructive";
export type PermissionDecision = { allow: boolean; scope: PermissionScope; at: number; until?: number };
export type PreviewRow = { id: string; label: string; meta?: ReactNode; icon?: ReactNode };

export type PermissionRequestProps = {
  agent?: { name: string; model?: string; avatar?: ReactNode };
  action?: string;
  target?: string;
  toolIcon?: ReactNode;
  risk?: PermissionRisk;
  reason?: string;
  preview?: PreviewRow[];
  previewTitle?: string;
  previewLimit?: number;
  scopes?: PermissionScope[];
  scope?: PermissionScope;
  defaultScope?: PermissionScope;
  onScopeChange?: (scope: PermissionScope) => void;
  duration?: number;
  decision?: PermissionDecision | null;
  defaultDecision?: PermissionDecision | null;
  onDecisionChange?: (decision: PermissionDecision | null) => void;
  now?: number;
  className?: string;
};

const clockNow = () => Date.now();
const SCOPE_LABEL: Record<PermissionScope, string> = { once: "Just once", timed: "1 hour", always: "Always" };
const ALLOW_LABEL: Record<PermissionScope, string> = { once: "Allow once", timed: "Allow for 1 hour", always: "Allow always" };

const GitHubMark = ({ color = "var(--ui-prc-strong, var(--ui-pr-ink, #181717))" }: { color?: string }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ color }}><path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" /></svg>
);
const AgentMark = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ color: "var(--ui-prc-strong, var(--ui-pr-ink, #000))" }}><path d="M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z" /></svg>
);
const RiskIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M13.9248 21H10.0752C5.44476 21 3.12955 21 2.27636 19.4939C1.42317 17.9879 2.60736 15.9914 4.97574 11.9985L6.90057 8.75333C9.17559 4.91778 10.3131 3 12 3C13.6869 3 14.8244 4.91777 17.0994 8.75332L19.0243 11.9985C21.3926 15.9914 22.5768 17.9879 21.7236 19.4939C20.8704 21 18.5552 21 13.9248 21Z" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" /><path d="M12 9V13" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" /><path d="M12.125 16.75H12M12.25 16.75C12.25 16.8881 12.1381 17 12 17C11.8619 17 11.75 16.8881 11.75 16.75C11.75 16.6119 11.8619 16.5 12 16.5C12.1381 16.5 12.25 16.6119 12.25 16.75Z" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" /></svg>
);
const DocIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 12.0001V8.00008C4 5.17166 4 3.75744 4.87868 2.87876C5.75736 2.00008 7.17157 2.00008 10 2.00008H14C16.8284 2.00008 18.2426 2.00008 19.1213 2.87876C20 3.75744 20 5.17166 20 8.00008V16.0001C20 18.8285 20 20.2427 19.1213 21.1214C18.2426 22.0001 16.8284 22.0001 14 22.0001H10C7.17157 22.0001 5.75736 22.0001 4.87868 21.1214C4 20.2427 4 18.8285 4 16.0001V12.0001Z" stroke="currentColor" strokeWidth="1.5" /><path d="M8 7H16M8 12H16M8 17H12" stroke="currentColor" strokeLinecap="round" strokeWidth="1.5" /></svg>
);
const RocketIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12.9998 17L11.9998 21L9.99977 19L6.99977 17L4.99977 15L2.99977 12L6.99977 11M14.9998 6.50009C16.9998 4.50009 18.9998 3.00009 20.9998 3.00009C20.9998 5.00009 19.4998 7.00009 17.4998 9.00009C16.4998 10.0001 14.5998 12.4001 12.9998 13.0001L11.4998 13.5001L10.4998 12.5001L10.9998 11.0001C11.5998 9.40009 13.9998 7.50009 14.9998 6.50009Z" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" /></svg>
);
const CheckIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.5" /><path d="M8 12.5L10.5 15L16 9" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" /></svg>
);
const CrossIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.5" /><path d="M14.9994 15L9 9M9.00064 15L15 9" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" /></svg>
);

const Delta = ({ value }: { value: string }) => (
  <span style={{ color: value.startsWith("+") ? "var(--ui-prc-ok-fg, var(--ui-pr-ok-fg))" : "var(--ui-prc-danger-fg, var(--ui-pr-danger-fg))" }}>{value}</span>
);

export function PermissionRequest({
  agent = { name: "Coder", model: "GPT-6 Sol", avatar: <AgentMark /> },
  action = "push to main",
  target = "acme/web",
  toolIcon = <GitHubMark />,
  risk = "risky",
  reason = "The fix for the flaky checkout test passed review and all 214 checks.",
  preview = [
    { id: "a", label: "src/checkout/cart.ts", meta: <><Delta value="+12" /> <Delta value="−4" /></>, icon: <DocIcon /> },
    { id: "b", label: "tests/checkout.spec.ts", meta: <><Delta value="+31" /> <Delta value="−2" /></>, icon: <DocIcon /> },
    { id: "c", label: "Deploys to production after the merge", icon: <RocketIcon /> },
  ],
  previewTitle = "What will happen",
  previewLimit = 3,
  scopes = ["once", "timed", "always"],
  scope,
  defaultScope = "once",
  onScopeChange,
  duration = 60,
  decision,
  defaultDecision = null,
  onDecisionChange,
  now,
  className,
}: PermissionRequestProps) {
  const [ownScope, setOwnScope] = useState<PermissionScope>(defaultScope);
  const [ownDecision, setOwnDecision] = useState<PermissionDecision | null>(defaultDecision);
  const [remaining, setRemaining] = useState(1);
  const activeScope = scope ?? ownScope;
  const answer = decision !== undefined ? decision : ownDecision;
  const choices = scopes.filter((s) => !(risk === "destructive" && s === "always"));
  const chosen = choices.includes(activeScope) ? activeScope : (choices[0] ?? "once");

  const decide = (allow: boolean) => {
    const at = typeof now === "number" ? now : clockNow();
    const next: PermissionDecision = { allow, scope: chosen, at, until: chosen === "timed" && allow ? at + duration * 60_000 : undefined };
    if (decision === undefined) setOwnDecision(next);
    onDecisionChange?.(next);
  };
  const reset = () => {
    if (decision === undefined) setOwnDecision(null);
    onDecisionChange?.(null);
  };
  const choose = (next: PermissionScope) => {
    if (scope === undefined) setOwnScope(next);
    onScopeChange?.(next);
  };

  useEffect(() => {
    if (!answer?.allow || answer.scope !== "timed" || !answer.until) {
      const frame = requestAnimationFrame(() => setRemaining(1));
      return () => cancelAnimationFrame(frame);
    }
    const tick = () => {
      const clock = typeof now === "number" ? now : clockNow();
      setRemaining(Math.min(Math.max((answer.until! - clock) / (duration * 60_000), 0), 1));
    };
    const frame = requestAnimationFrame(tick);
    const id = window.setInterval(tick, 1000);
    return () => { cancelAnimationFrame(frame); window.clearInterval(id); };
  }, [answer, duration, now]);

  const keys = (event: KeyboardEvent<HTMLDivElement>) => {
    if (answer) return;
    if (event.key === "Enter") { event.preventDefault(); decide(true); }
    else if (event.key === "Escape") { event.preventDefault(); decide(false); }
    else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      const i = choices.indexOf(chosen);
      choose(choices[(i + (event.key === "ArrowRight" ? 1 : choices.length - 1)) % choices.length]);
    }
  };

  if (answer) {
    const expired = answer.allow && answer.scope === "timed" && remaining <= 0;
    const kind = expired ? "expired" : answer.allow ? "allowed" : "denied";
    const head = expired ? "Expired" : !answer.allow ? "Denied" : answer.scope === "timed" ? `Allowed for ${Math.round(duration / 60)} hour` : answer.scope === "always" ? "Allowed always" : "Allowed";
    const note = expired
      ? `The ${duration} minute access has run out`
      : answer.allow
        ? answer.scope === "timed" && answer.until
          ? `${Math.max(1, Math.ceil(((answer.until - (typeof now === "number" ? now : clockNow())) / 60_000)))} min left · until ${new Date(answer.until).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true })}`
          : "The agent can carry on"
        : `${agent.name} was told and won't do it`;
    return (
      <div className={["ui-prc", className].filter(Boolean).join(" ")} data-risk={risk} data-state={kind}>
        <div className="ui-prc__card">
          <div className="ui-prc__result" data-kind={kind} role="status">
            <span className="ui-prc__result-icon" aria-hidden="true">{kind === "denied" ? <CrossIcon /> : <CheckIcon />}</span>
            <span className="ui-prc__result-text">
              <span className="ui-prc__result-head" title={`${head} · ${action}`}>{head}<span className="ui-prc__result-action"> · <span dir="auto">{action}</span></span></span>
              <span className="ui-prc__result-note" title={note}>{note}</span>
            </span>
            <button type="button" className="ui-prc__ghost" onClick={reset}>{answer.allow ? "Revoke" : "Change"}</button>
            {answer.allow && answer.scope === "timed" && <span className="ui-prc__drain" aria-hidden="true"><span style={{ transform: `scaleX(${remaining})` }} /></span>}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={["ui-prc", className].filter(Boolean).join(" ")} data-risk={risk} data-state="pending" onKeyDown={keys}>
      <div className="ui-prc__card" role="dialog" aria-labelledby="ui-prc-title" aria-describedby="ui-prc-why">
        <div className="ui-prc__ask">
          <div className="ui-prc__body">
            <header className="ui-prc__head">
              <span className="ui-prc__avatar" data-logo="" aria-hidden="true">{agent.avatar ?? <span>{agent.name.slice(0, 2).toUpperCase()}</span>}</span>
              <span className="ui-prc__heading">
                <span className="ui-prc__title" id="ui-prc-title"><b dir="auto">{agent.name}</b> wants to <b dir="auto">{action}</b></span>
                {target && <span className="ui-prc__sub" title={target}>{toolIcon && <span className="ui-prc__tool">{toolIcon}</span>}<span className="ui-prc__sub-text" dir="auto">{target}{agent.model ? ` · ${agent.model}` : ""}</span></span>}
              </span>
              {risk !== "safe" && <span className="ui-prc__risk" data-risk={risk}><RiskIcon />{risk === "destructive" ? "Destructive" : "Risky"}</span>}
            </header>
            {reason && <p className="ui-prc__why" id="ui-prc-why" dir="auto">{reason}</p>}
            {preview.length > 0 && (
              <section className="ui-prc__preview" aria-labelledby="ui-prc-what">
                <h4 className="ui-prc__label" id="ui-prc-what"><span className="ui-prc__label-text" dir="auto">{previewTitle}</span><span className="ui-prc__count">{preview.length}</span></h4>
                <ul className="ui-prc__list">
                  {preview.slice(0, previewLimit).map((row, i) => (
                    <li key={row.id} className="ui-prc__item" style={{ animationDelay: `${i * 40}ms` } as CSSProperties}>
                      <span className="ui-prc__item-icon" aria-hidden="true">{row.icon ?? <DocIcon />}</span>
                      <span className="ui-prc__item-label" dir="auto" title={row.label}>{row.label}</span>
                      {row.meta != null && <span className="ui-prc__item-meta">{row.meta}</span>}
                    </li>
                  ))}
                  {preview.length > previewLimit && <li className="ui-prc__more">+{preview.length - previewLimit} more</li>}
                </ul>
              </section>
            )}
          </div>
        </div>
        <div className="ui-prc__answer">
          {choices.length > 1 && (
            <div className="ui-prc__scopes" role="radiogroup" aria-label="How long">
              {choices.map((s, i) => (
                <button key={s} type="button" role="radio" aria-checked={chosen === s} className="ui-prc__scope" data-scope={s} tabIndex={chosen === s ? 0 : -1} onClick={() => choose(s)}>{SCOPE_LABEL[s]}</button>
              ))}
            </div>
          )}
          {risk === "destructive" && scopes.includes("always") && <p className="ui-prc__hint">Destructive actions cannot be allowed for always</p>}
          <div className="ui-prc__buttons">
            <button type="button" className="ui-prc__btn" onClick={() => decide(false)}>Deny<kbd className="ui-prc__kbd">Esc</kbd></button>
            <button type="button" className="ui-prc__btn ui-prc__btn--primary" onClick={() => decide(true)}><span className="ui-prc__btn-label">{ALLOW_LABEL[chosen]}</span><kbd className="ui-prc__kbd">↵</kbd></button>
          </div>
        </div>
      </div>
    </div>
  );
}
