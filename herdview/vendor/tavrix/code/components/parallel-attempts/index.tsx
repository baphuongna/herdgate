"use client";
/* Rebuilt from the upstream Parallel Attempts preview DOM, CSS and motion code. */

import { useId, useState, type CSSProperties, type ReactNode } from "react";
import "./index.css";

// The check icon is Hugeicons Free (MIT, © Hugeicons, hugeicons.com).

export type AttemptStatus = "running" | "done" | "failed";

export type Attempt = {
  id: string;
  name: string;
  approach?: string;
  model?: string;
  icon?: ReactNode;
  status: AttemptStatus;
  /** 0 to 1 */
  progress?: number;
  step?: string;
  /** 0–100 once done */
  score?: number;
  note?: string;
  took?: number;
  cost?: number;
};

export type ParallelAttemptsProps = {
  attempts: Attempt[];
  task?: string;
  /** Controlled pick – leave it out and the best finished attempt wins */
  picked?: string | null;
  onPick?: (attempt: Attempt) => void;
  formatCost?: (amount: number) => string;
  title?: string;
  className?: string;
};

const SECOND = 1000;
const STATUS: Record<AttemptStatus, string> = {
  running: "Running",
  done: "Done",
  failed: "Failed",
};

const formatCost = (amount: number): string =>
  amount < 0
    ? `-${formatCost(-amount)}`
    : amount === 0
      ? `$0`
      : amount < 0.001
        ? `<$0.001`
        : amount < 0.01
          ? `$${amount.toFixed(3)}`
          : amount < 100
            ? `$${amount.toFixed(2)}`
            : `$${Math.round(amount).toLocaleString("en-US")}`;

const pad = (n: number) => String(n).padStart(2, "0");

const formatDuration = (ms: number) => {
  if (ms < SECOND) return `${Math.max(0, Math.round(ms))}ms`;
  if (ms < 10 * SECOND) return `${(ms / SECOND).toFixed(1)}s`;
  const seconds = Math.round(ms / SECOND);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${pad(seconds % 60)}s`;
  const hours = Math.floor(minutes / 60);
  return hours < 24
    ? `${hours}h ${pad(minutes % 60)}m`
    : `${Math.floor(hours / 24)}d ${hours % 24}h`;
};

const finite = (value: number | undefined) =>
  value !== undefined && Number.isFinite(value) ? value : undefined;
const numberFormat = new Intl.NumberFormat("en");
const initial = (name: string) => (name.match(/[\p{L}\p{N}]/u)?.[0] ?? "").toUpperCase();

function AttemptsIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="1.5" y="2.5" width="9" height="2.4" rx="1.2" fill="currentColor" />
      <rect x="1.5" y="6.8" width="12" height="2.4" rx="1.2" fill="currentColor" opacity="0.55" />
      <rect x="1.5" y="11.1" width="6" height="2.4" rx="1.2" fill="currentColor" opacity="0.3" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M5 14L8.5 17.5L19 6.5"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2.4"
      />
    </svg>
  );
}

export function ParallelAttempts({
  attempts,
  task,
  picked,
  onPick,
  formatCost: costFormat = formatCost,
  title,
  className,
}: ParallelAttemptsProps) {
  const [ownPick, setOwnPick] = useState<string | null>(null);
  const titleId = useId();
  const settled = attempts.filter((a) => a.status !== "running");
  const best = attempts
    .filter((a) => a.status === "done")
    .reduce<Attempt | undefined>(
      (top, a) =>
        top === undefined || (finite(a.score) ?? 0) > (finite(top.score) ?? 0) ? a : top,
      undefined,
    );
  const complete = settled.length === attempts.length && attempts.length > 0;
  const chosen = picked !== undefined ? picked : (ownPick ?? (complete ? (best?.id ?? null) : null));
  const total = attempts.reduce((sum, a) => sum + (finite(a.cost) ?? 0), 0);

  const use = (attempt: Attempt) => {
    setOwnPick(attempt.id);
    onPick?.(attempt);
  };

  return (
    <div className={["ui-pac", className].filter(Boolean).join(" ")}>
      <header className="ui-pac__bar">
        <span className="ui-pac__mark"><AttemptsIcon /></span>
        <span className="ui-pac__title" id={titleId} dir="auto" title={title}>
          {title ?? `Best of ${numberFormat.format(attempts.length)}`}
        </span>
        {task ? <span className="ui-pac__task" dir="auto" title={task}>{task}</span> : null}
        <span className="ui-pac__sum">
          <span>
            <b>{numberFormat.format(settled.length)}</b> of {numberFormat.format(attempts.length)} done
          </span>
          <span><b>{costFormat(total)}</b></span>
        </span>
      </header>

      <div className="ui-pac__panel" role="radiogroup" aria-labelledby={titleId}>
        {attempts.map((attempt, i) => {
          const isBest = complete && attempt.id === best?.id;
          const isPicked = attempt.id === chosen;
          const line =
            attempt.status === "running"
              ? (attempt.step ?? "Working…")
              : (attempt.note ?? STATUS[attempt.status]);
          const progress =
            attempt.status === "done"
              ? 1
              : Math.max(0.03, Math.min(1, finite(attempt.progress) ?? 0));
          const score = finite(attempt.score);
          const took = finite(attempt.took);
          const cost = finite(attempt.cost);
          const meta = [
            took !== undefined ? formatDuration(took) : "",
            cost !== undefined ? costFormat(cost) : "",
          ]
            .filter(Boolean)
            .join(" · ");

          return (
            <div
              key={attempt.id}
              className="ui-pac__row"
              data-status={attempt.status}
              data-best={isBest ? "" : undefined}
              data-picked={isPicked ? "" : undefined}
              data-quiet={complete && chosen && !isPicked ? "" : undefined}
              style={{ "--i": i, "--p": progress } as CSSProperties}
            >
              <span className="ui-pac__icon" aria-hidden="true">
                {attempt.icon ?? initial(attempt.name)}
              </span>
              <div className="ui-pac__who">
                <span
                  className="ui-pac__name"
                  title={[attempt.name, attempt.model, attempt.approach].filter(Boolean).join(" · ")}
                >
                  <span className="ui-pac__name-text" dir="auto">{attempt.name}</span>
                  {attempt.model ? <span className="ui-pac__model">{attempt.model}</span> : null}
                  {attempt.approach ? (
                    <span className="ui-pac__approach" dir="auto">{attempt.approach}</span>
                  ) : null}
                </span>
                <span className="ui-pac__line" key={attempt.status} dir="auto" title={line}>
                  {line}
                </span>
              </div>
              <div className="ui-pac__lane" aria-hidden="true">
                <span className="ui-pac__fill" />
              </div>
              <div className="ui-pac__end">
                <span className="ui-pac__score" key={attempt.status}>
                  {attempt.status === "running" ? (
                    <span className="ui-pac__pct">{Math.round(progress * 100)}%</span>
                  ) : attempt.status === "failed" ? (
                    <span className="ui-pac__failed">Failed</span>
                  ) : (
                    <>
                      {isBest ? <span className="ui-pac__best">Best</span> : null}
                      {score === undefined ? STATUS.done : Math.round(score)}
                    </>
                  )}
                </span>
                <span className="ui-pac__meta-slot">
                  <span
                    className="ui-pac__meta"
                    data-hide={attempt.status === "done" && (isPicked || complete) ? "" : undefined}
                  >
                    {meta}
                  </span>
                  {attempt.status === "done" && complete ? (
                    <button
                      type="button"
                      role="radio"
                      aria-checked={isPicked}
                      className="ui-pac__use"
                      data-on={isPicked ? "" : undefined}
                      onClick={() => use(attempt)}
                      aria-label={`${isPicked ? "Using" : "Use"} ${attempt.name}${score === undefined ? "" : `, score ${Math.round(score)}`}`}
                    >
                      {isPicked ? <><CheckIcon />In use</> : "Use this one"}
                    </button>
                  ) : null}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default ParallelAttempts;
