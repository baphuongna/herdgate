/*
 * Kit recipe 1 — Row: the one 26 px (fine) / 40 px (coarse) list row (blueprint §6.1 #1, §7.2–7.3).
 * Free base: `button` — the whole row is one button (or a `role="option"` row inside a listbox).
 * Screens compose this row in Explorer, Agents, Machines, the palette and Settings (later waves);
 * they never re-assemble primitives into their own row.
 *
 * Glyph: one 10 px dot for waiting / running / done / idle / unknown / off — colour is never the only signal, the
 * state word is also read out in the row's accessible name. D05: `done` and `idle` are two states, and `unknown`
 * is a pane that reported nothing (a hollow, fainter ring — never filed with either). Meta is 11 px muted and path-shaped
 * values are truncated in the middle (§9.2: machine paths only on the second reading). Actions
 * surface on hover/focus/selected. A context menu gives touch users a second way to reach them.
 */
import type { ComponentPropsWithRef, ReactNode } from "react";
import { Button } from "@tavrix/components/button/index";
import "@tavrix/components/button/index.css";
import { Pin } from "lucide-react";
import { useT, type MessageKey } from "@/lib/i18n";
import { LANE_WORD_KEY } from "@/lib/client/pane-lane";
import { Spinner } from "./Feedback";

/** The glyph's state: the five pane lanes of D05 (one word each, `pane-lane.ts`) plus `off`. */
export type RowState = "waiting" | "running" | "done" | "idle" | "unknown" | "off";

const STATE_KEY: Record<RowState, MessageKey> = {
  waiting: LANE_WORD_KEY.waiting,
  running: LANE_WORD_KEY.running,
  done: LANE_WORD_KEY.done,
  idle: LANE_WORD_KEY.idle,
  unknown: LANE_WORD_KEY.unknown,
  off: "kit.off",
};

/** True for values that read as a machine path — the only meta shape truncated in the middle. */
export function isPathLike(value: string): boolean {
  return value.startsWith("/") || value.startsWith("~") || /^[A-Za-z]:[/\\]/.test(value);
}

/** One-line middle truncation: keeps both ends of the value, marks the cut with one ellipsis. */
export function truncateMiddle(value: string, max = 42): string {
  const chars = Array.from(value);
  if (chars.length <= max) return value;
  if (max < 2) return max < 1 ? "" : "…";
  const head = Math.ceil((max - 1) / 2);
  const tail = Math.floor((max - 1) / 2);
  return `${chars.slice(0, head).join("")}…${chars.slice(chars.length - tail).join("")}`;
}

export type RowProps = Omit<ComponentPropsWithRef<"div">, "children" | "onClick"> & {
  /** 10 px state glyph; the word is appended to the row's accessible name */
  state?: RowState;
  label: string;
  /** 11 px muted second reading; a path is middle-truncated and kept as the title */
  meta?: string;
  /** Sibling actions for button rows, visible on hover/focus/selected. Listboxes use a context menu. */
  actions?: ReactNode;
  /** S3c: a 12 px spinner at the row's start while it is running (the word stays in the name). */
  activity?: "running";
  selected?: boolean;
  pinned?: boolean;
  /** "button" (default) or a listbox option row (the list owns the roving tabindex) */
  as?: "button" | "option";
  optionTabIndex?: number;
  onPick?: () => void;
  testId?: string;
};

export function Row({ state, label, meta, actions, activity, selected, pinned, as = "button", optionTabIndex, onPick, testId, className, ...anchorProps }: RowProps) {
  const { t } = useT();
  const path = meta != null && isPathLike(meta);
  const word = activity === "running" ? t("agents.runningAria") : state != null ? t(STATE_KEY[state]) : null;
  const name = [
    label,
    meta ?? null,
    word,
    pinned ? t("kit.pinned") : null,
    selected ? t("kit.selected") : null,
  ].filter((part): part is string => typeof part === "string" && part !== "").join(", ");
  const body = (
    <>
      {/* The spinner takes the glyph's slot: a running row moves instead of carrying a dot. */}
      {activity === "running" ? (
        <span className="hv-row__activity">
          <Spinner size={12} label={t("agents.runningAria")} />
        </span>
      ) : state != null && <span className="hv-row__glyph" data-state={state} title={t(STATE_KEY[state])} aria-hidden="true" />}
      <span className="hv-row__label">{label}</span>
      {pinned && <Pin className="hv-row__pin" size={10} aria-hidden="true" />}
      {meta != null && (
        <span className="hv-row__meta" title={meta}>
          {path ? truncateMiddle(meta) : meta}
        </span>
      )}
    </>
  );
  return (
    <div {...anchorProps} className={className ? `hv-row ${className}` : "hv-row"} data-selected={selected || undefined} data-testid={testId}>
      {as === "option" ? (
        <div
          className="hv-row__pick"
          role="option"
          aria-selected={Boolean(selected)}
          aria-label={name}
          tabIndex={optionTabIndex}
          onClick={onPick}
          onKeyDown={(event) => {
            if (event.defaultPrevented || !onPick || !["Enter", " "].includes(event.key)) return;
            event.preventDefault();
            onPick();
          }}
        >
          {body}
        </div>
      ) : (
        <Button variant="ghost" size="sm" className="hv-row__pick" aria-label={name} aria-pressed={selected} onClick={onPick}>
          {body}
        </Button>
      )}
      {as === "button" && actions != null && <span className="hv-row__actions">{actions}</span>}
    </div>
  );
}

export type RowActionProps = {
  /** Required: an icon-only action must name itself (blueprint §10) */
  label: string;
  icon: ReactNode;
  onSelect: () => void;
  danger?: boolean;
  /** A hover title when the action works on a value worth reading in full (a command, a path) */
  title?: string;
  testId?: string;
};

/** An icon-only sibling of the row button, never nested inside it. */
export function RowAction({ label, icon, onSelect, danger, title, testId }: RowActionProps) {
  return (
    <button
      type="button"
      className="hv-row__action"
      aria-label={label}
      title={title ?? label}
      data-danger={danger ? "true" : undefined}
      data-testid={testId}
      onClick={(event) => {
        event.stopPropagation();
        onSelect();
      }}
    >
      {icon}
    </button>
  );
}
