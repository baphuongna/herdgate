"use client";

// Ported from affectUI's public preview bundle: https://www.affectui.com/components/agent-sequence
import {
  Fragment,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import "./index.css";

export type SeqParticipantKind = "person" | "agent" | "tool";

export type SeqParticipant = {
  id: string;
  name: string;
  kind?: SeqParticipantKind;
  color?: string;
  logo?: ReactNode;
  model?: string;
  description?: string;
};

export type SeqMessage = {
  id: string;
  from: string;
  to: string;
  label?: string;
  kind?: "call" | "reply";
  replyTo?: string;
  status?: "failed" | "waiting";
  at?: number;
  frame?: string;
  detail?: string;
};

export type AgentSequenceProps = {
  participants: SeqParticipant[];
  messages: SeqMessage[];
  title?: string;
  running?: boolean;
  onSelect?: (message: SeqMessage | null) => void;
  times?: boolean;
  formatTime?: (ms: number) => string;
  className?: string;
};

type Placement = "right" | "left" | "below";

type Row = {
  m: SeqMessage;
  top: number;
  a: number;
  b: number;
  color?: string;
  index: number;
};

type Bar = {
  key: string;
  end?: string;
  c: number;
  top: number;
  bottom: number | null;
  depth: number;
  color?: string;
};

type Frame = {
  key: string;
  label: string;
  top: number;
  bottom: number;
  lo: number;
  hi: number;
  selfAtHi: boolean;
};

type Selection = { kind: "agent" | "msg"; id: string } | null;

const formatTime = (ms: number) => {
  const seconds = Math.max(0, Math.floor((Number.isFinite(ms) ? ms : 0) / 1000));
  const minutes = Math.floor(seconds / 60);
  return minutes < 60
    ? `${minutes}:${String(seconds % 60).padStart(2, "0")}`
    : `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
};

const formatDuration = (ms: number) => {
  const seconds = Math.max(0, Math.round(ms / 1000));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  return minutes < 60
    ? `${minutes}m ${String(seconds % 60).padStart(2, "0")}s`
    : `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
};

const isNum = (value: number | undefined): value is number =>
  value !== undefined && Number.isFinite(value);

const reducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const DELAYS = [0, 120, 240, 120, 240, 360, 240, 360, 480];

/** A deterministic 3×3 pixel mark for an agent id. */
const pixels = (id: string): number[] => {
  let seed = 0;
  for (const char of id) seed = (seed * 31 + char.charCodeAt(0)) >>> 0;
  for (let i = 0; i < 64; i++) {
    const bits = (seed >> (i % 26)) & 63;
    const cells = [0, 1, 2].flatMap((row) => {
      const bit = (bits >> (row * 2)) & 1;
      return [bit, (bits >> (row * 2 + 1)) & 1, bit];
    });
    if (cells.filter(Boolean).length >= 5) return cells;
    seed = (seed * 1103515245 + 12345) >>> 0;
  }
  return [1, 0, 1, 0, 1, 0, 1, 0, 1];
};

const PALETTE = [
  "rgba(166, 81, 240, 0.85)",
  "rgba(20, 179, 240, 0.85)",
  "rgba(95, 200, 138, 0.9)",
  "rgba(238, 62, 158, 0.8)",
  "rgba(94, 106, 210, 0.85)",
  "rgba(20, 160, 150, 0.85)",
];

const ROW = 36;
const SELF_ROW = 44;
const TIP = 25;
const FRAME_PAD = 22;
const FRAME_END = 8;
const DRAW = 460;

function Mark({
  participant,
  busy,
  color,
}: {
  participant: SeqParticipant;
  busy?: boolean;
  color?: string;
}) {
  if (participant.logo) {
    return <span className="ui-asqc__logo">{participant.logo}</span>;
  }
  const cells =
    participant.kind === "person"
      ? Array(9).fill(1)
      : pixels(participant.id);
  return (
    <span
      className="ui-asqc__mark"
      data-busy={busy && participant.kind !== "person" ? "" : undefined}
      data-person={participant.kind === "person" ? "" : undefined}
      style={color ? ({ "--ui-asqc-c": color } as CSSProperties) : undefined}
    >
      {cells.map((on, index) => (
        <i
          key={index}
          data-on={on ? "" : undefined}
          style={{ animationDelay: `${DELAYS[index]}ms` }}
        />
      ))}
    </span>
  );
}

/** Position of a participant's lifeline along the diagram, in %. */
const col = (fraction: number) =>
  `calc(var(--ui-asqc-g) + (100% - var(--ui-asqc-g)) * ${fraction})`;
/** Width of `fraction` of the space after the time gutter. */
const span = (fraction: number) =>
  `calc((100% - var(--ui-asqc-g)) * ${fraction})`;

function MessageRow({
  row,
  count,
  fresh,
  timed,
  formatTime: time,
  current,
  dim,
  name,
  onPick,
  onKey,
  setRef,
  tagRef,
  open,
}: {
  row: Row;
  count: number;
  fresh: boolean;
  timed: boolean;
  formatTime: (ms: number) => string;
  current: boolean;
  dim: boolean;
  name: (id: string) => string;
  onPick: () => void;
  onKey: (event: KeyboardEvent<HTMLLIElement>) => void;
  setRef: (node: HTMLLIElement | null) => void;
  tagRef: (node: HTMLSpanElement | null) => void;
  open: boolean;
}) {
  const { m, a, b } = row;
  const self = a === b;
  const right = b > a;
  const low = Math.min(a, b);
  const selfAtLast = self && count > 1 && a === count - 1;
  const reply = m.kind === "reply";
  const arrow = useRef<HTMLSpanElement>(null);
  const tip = useRef<HTMLSpanElement>(null);
  const ripple = useRef<HTMLSpanElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const loop = useRef<SVGPathElement>(null);
  const gradient = `ui-asqc-loop${useId().replace(/[^a-zA-Z0-9]/g, "")}`;

  useLayoutEffect(() => {
    if (!fresh || reducedMotion()) return;
    const ease = "cubic-bezier(0.32, 0.72, 0.24, 1)";
    const animations: Animation[] = [];
    if (self) {
      if (loop.current) {
        animations.push(
          loop.current.animate(
            [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }],
            { duration: DRAW, easing: ease, fill: "backwards" },
          ),
        );
      }
    } else {
      if (arrow.current) {
        animations.push(
          arrow.current.animate(
            [
              {
                clipPath: right
                  ? "inset(-6px 100% -6px 0)"
                  : "inset(-6px 0 -6px 100%)",
              },
              { clipPath: "inset(-6px 0 -6px 0)" },
            ],
            { duration: DRAW, easing: ease },
          ),
        );
      }
      if (tip.current) {
        animations.push(
          tip.current.animate(
            [
              { left: right ? "0%" : "100%", opacity: 0 },
              { opacity: 1, offset: 0.25 },
              { left: right ? "100%" : "0%", opacity: 1, offset: 0.85 },
              { left: right ? "100%" : "0%", opacity: 0 },
            ],
            { duration: 580, easing: ease, fill: "both" },
          ),
        );
      }
    }
    if (ripple.current) {
      animations.push(
        ripple.current.animate(
          [
            { transform: "translate(-50%, -50%) scale(0.4)", opacity: 0.7 },
            { transform: "translate(-50%, -50%) scale(2.6)", opacity: 0 },
          ],
          {
            duration: 620,
            delay: 400,
            easing: "cubic-bezier(0.2, 0.7, 0.3, 1)",
            fill: "both",
          },
        ),
      );
    }
    if (label.current) {
      animations.push(
        label.current.animate(
          [
            { opacity: 0, transform: "translateY(4px)" },
            { opacity: 1, transform: "none" },
          ],
          { duration: 320, delay: 120, easing: ease, fill: "backwards" },
        ),
      );
    }
    return () => animations.forEach((animation) => animation.cancel());
    // A row animates once, when the message first arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const accessible = `${name(m.from)}${self ? "" : ` to ${name(m.to)}`}: ${m.label ?? ""}${
    m.status === "failed"
      ? ", failed"
      : m.status === "waiting"
        ? ", waiting for you"
        : ""
  }${timed && isNum(m.at) ? `, ${time(m.at)}` : ""}`;

  return (
    <li
      ref={setRef}
      className="ui-asqc__msg"
      data-reply={reply ? "" : undefined}
      data-state={m.status}
      data-dim={dim ? "" : undefined}
      data-self={self ? "" : undefined}
      data-open={open ? "" : undefined}
      aria-haspopup="dialog"
      aria-expanded={open}
      style={{ top: row.top, "--ui-asqc-c": row.color } as CSSProperties}
      tabIndex={current ? 0 : -1}
      aria-label={accessible}
      onClick={onPick}
      onKeyDown={onKey}
    >
      {timed && isNum(m.at) ? (
        <span className="ui-asqc__time">{time(m.at)}</span>
      ) : null}
      {self ? (
        <Fragment>
          <svg
            className="ui-asqc__loop"
            style={{ left: `calc(${col((a + 0.5) / count)} + 4px)` }}
            width="18"
            height="26"
            viewBox="0 0 18 26"
            fill="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient
                id={gradient}
                gradientUnits="userSpaceOnUse"
                x1="0"
                y1="1"
                x2="0"
                y2="25"
              >
                <stop
                  offset="0"
                  style={{ stopColor: "var(--ui-asqc-c)", stopOpacity: 0.15 }}
                />
                <stop
                  offset="1"
                  style={{ stopColor: "var(--ui-asqc-c)", stopOpacity: 0.85 }}
                />
              </linearGradient>
            </defs>
            <path
              ref={loop}
              pathLength={1}
              d="M0 1H10a6 6 0 0 1 6 6V19a6 6 0 0 1-6 6H1"
              strokeDasharray="1"
              stroke={`url(#${gradient})`}
            />
          </svg>
          <span
            ref={label}
            className="ui-asqc__label ui-asqc__label--self"
            data-left={selfAtLast ? "" : undefined}
            dir="auto"
            title={m.label}
            style={
              selfAtLast
                ? ({
                    right: `calc(100% - ${col((a + 0.5) / count)} + 10px)`,
                    maxWidth: `calc(${col((a + 0.5) / count)} - var(--ui-asqc-g) - 14px)`,
                  } as CSSProperties)
                : ({
                    left: `calc(${col((a + 0.5) / count)} + 30px)`,
                    maxWidth: `calc(${span(1 - (a + 0.5) / count)} - 36px)`,
                  } as CSSProperties)
            }
          >
            {m.label ? (
              <span ref={tagRef} className="ui-asqc__tag">
                {m.label}
              </span>
            ) : null}
          </span>
          <span
            ref={ripple}
            className="ui-asqc__ripple"
            style={
              { left: `calc(${col((a + 0.5) / count)} + 5px)`, top: 30 } as CSSProperties
            }
            aria-hidden="true"
          />
        </Fragment>
      ) : (
        <Fragment>
          <span
            ref={label}
            className="ui-asqc__label"
            dir="auto"
            title={m.label}
            style={
              {
                left: col(low / count),
                width: span((Math.abs(b - a) + 1) / count),
              } as CSSProperties
            }
          >
            {m.label ? (
              <span ref={tagRef} className="ui-asqc__tag">
                {m.label}
              </span>
            ) : null}
          </span>
          <span
            ref={arrow}
            className="ui-asqc__arrow"
            data-left={right ? undefined : ""}
            style={
              {
                left: `calc(${col((low + 0.5) / count)} + 4px)`,
                width: `calc(${span(Math.abs(b - a) / count)} - 8px)`,
              } as CSSProperties
            }
            aria-hidden="true"
          >
            <i className="ui-asqc__line" />
            {m.status === "failed" ? (
              <svg
                className="ui-asqc__head"
                data-cross=""
                width="7"
                height="7"
                viewBox="0 0 7 7"
                fill="none"
              >
                <path d="M1 1l5 5M6 1 1 6" />
              </svg>
            ) : null}
            <span ref={tip} className="ui-asqc__tip" />
          </span>
          <span
            ref={ripple}
            className="ui-asqc__ripple"
            style={
              {
                left: `calc(${col((b + 0.5) / count)} + ${right ? -4 : 4}px)`,
                top: TIP,
              } as CSSProperties
            }
            aria-hidden="true"
          />
        </Fragment>
      )}
    </li>
  );
}

/** A top-layer popover that stays beside its anchor and inside the diagram. */
function CardPopover({
  anchor,
  place,
  bounds,
  clip,
  label,
  onClose,
  children,
}: {
  anchor: HTMLElement;
  place: Placement;
  bounds: React.RefObject<HTMLElement | null>;
  clip: React.RefObject<HTMLElement | null>;
  label: string;
  onClose: (escape?: boolean) => void;
  children: ReactNode;
}) {
  const card = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const node = card.current;
    if (!node) return;
    try {
      node.showPopover?.();
    } catch {
      /* already open */
    }
    const position = () => {
      const a = anchor.getBoundingClientRect();
      const clipping = clip.current?.getBoundingClientRect();
      if (clipping && (a.right < clipping.left + 8 || a.left > clipping.right - 8)) {
        onClose();
        return;
      }
      const area = (bounds.current ?? document.body).getBoundingClientRect();
      const width = node.offsetWidth;
      const height = node.offsetHeight;
      const min = Math.max(8, area.left);
      const max = Math.min(window.innerWidth - 8, area.right);
      let side: Placement = place === "below" ? "below" : "right";
      let x = 0;
      let y = 0;
      if (
        place === "right" &&
        a.right + 10 + width > max &&
        a.left - 10 - width >= min
      ) {
        side = "left";
      }
      if (side === "below") {
        x = a.left + a.width / 2 - width / 2;
        y = a.bottom + 8;
      } else {
        x = side === "right" ? a.right + 10 : a.left - 10 - width;
        y = a.top + a.height / 2 - 20;
      }
      x = Math.min(Math.max(x, min), Math.max(min, max - width));
      if (a.bottom > 0 && a.top < window.innerHeight) {
        y = Math.min(Math.max(y, 8), window.innerHeight - height - 8);
      }
      node.style.left = `${Math.round(x)}px`;
      node.style.top = `${Math.round(y)}px`;
      node.dataset.side = side;
    };
    position();
    const observer = new ResizeObserver(position);
    observer.observe(node);
    window.addEventListener("scroll", position, true);
    window.addEventListener("resize", position);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", position, true);
      window.removeEventListener("resize", position);
      try {
        node.hidePopover?.();
      } catch {
        /* already closed */
      }
    };
  }, [anchor, place, bounds, clip, onClose]);

  useEffect(() => {
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        card.current?.contains(target) ||
        anchor.contains(target) ||
        (target as Element).closest?.(".ui-asqc__head-chip, .ui-asqc__msg")
      ) {
        return;
      }
      onClose();
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [anchor, onClose]);

  return (
    <div
      ref={card}
      popover="manual"
      role="dialog"
      aria-label={label}
      className="ui-asqc__card"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          onClose(true);
        }
      }}
    >
      {children}
    </div>
  );
}

function CloseIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M18 6 6 18M6 6l12 12"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

const kindNames: Record<SeqParticipantKind, string> = {
  person: "Person",
  agent: "Agent",
  tool: "Tool",
};

function ParticipantCard({
  participant,
  color,
  busy,
  sent,
  received,
  calls,
  work,
  onClose,
}: {
  participant: SeqParticipant;
  color?: string;
  busy: boolean;
  sent: number;
  received: number;
  calls: number;
  work?: number;
  onClose: () => void;
}) {
  const kind = participant.kind ?? "agent";
  return (
    <Fragment>
      <div className="ui-asqc__card-top">
        <Mark participant={participant} busy={busy} color={color} />
        <p className="ui-asqc__card-name" dir="auto" title={participant.name}>
          {participant.name}
        </p>
        <button
          type="button"
          className="ui-asqc__card-close"
          aria-label="Close"
          onClick={onClose}
        >
          <CloseIcon />
        </button>
      </div>
      <p className="ui-asqc__card-tags">
        <span className="ui-asqc__chip">{kindNames[kind]}</span>
        {kind === "person" ? null : (
          <span
            className="ui-asqc__chip"
            data-tone={busy ? "run" : undefined}
          >
            {busy ? "Working" : "Idle"}
          </span>
        )}
        {participant.model ? (
          <span className="ui-asqc__chip" title={participant.model}>
            {participant.model}
          </span>
        ) : null}
      </p>
      {participant.description ? (
        <p className="ui-asqc__card-text" dir="auto">
          {participant.description}
        </p>
      ) : null}
      <dl className="ui-asqc__card-stats">
        <div>
          <dt>Sent</dt>
          <dd>{sent}</dd>
        </div>
        <div>
          <dt>Received</dt>
          <dd>{received}</dd>
        </div>
        {kind === "person" ? null : (
          <div>
            <dt>{kind === "tool" ? "Calls" : "Tasks"}</dt>
            <dd>{calls}</dd>
          </div>
        )}
        {work !== undefined && kind !== "person" ? (
          <div>
            <dt>Busy</dt>
            <dd>{formatDuration(work)}</dd>
          </div>
        ) : null}
      </dl>
    </Fragment>
  );
}

function MessageCard({
  message,
  color,
  colors,
  from,
  to,
  sent,
  timing,
  onClose,
}: {
  message: SeqMessage;
  color?: string;
  colors: Map<string, string>;
  from: SeqParticipant;
  to: SeqParticipant;
  sent?: string;
  timing?: string;
  onClose: () => void;
}) {
  const self = from.id === to.id;
  const type = self
    ? "Note"
    : message.kind === "reply"
      ? "Reply"
      : "Call";
  return (
    <div
      className="ui-asqc__card-msg"
      style={{ "--ui-asqc-c": color } as CSSProperties}
    >
      <div className="ui-asqc__card-top">
        <span className="ui-asqc__card-route">
          <Mark participant={from} busy={false} color={colors.get(from.id)} />
          <span className="ui-asqc__card-who" dir="auto" title={from.name}>
            {from.name}
          </span>
          {self ? null : (
            <Fragment>
              <svg
                className="ui-asqc__card-to"
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                aria-label="to"
              >
                <path
                  d="M5 12h14m-5-5 5 5-5 5"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <Mark participant={to} busy={false} color={colors.get(to.id)} />
              <span className="ui-asqc__card-who" dir="auto" title={to.name}>
                {to.name}
              </span>
            </Fragment>
          )}
        </span>
        <button
          type="button"
          className="ui-asqc__card-close"
          aria-label="Close"
          onClick={onClose}
        >
          <CloseIcon />
        </button>
      </div>
      <p className="ui-asqc__card-label" dir="auto">
        {message.label}
      </p>
      <p className="ui-asqc__card-tags">
        <span className="ui-asqc__chip" data-tone="msg">
          {type}
        </span>
        {message.status === "failed" ? (
          <span className="ui-asqc__chip" data-tone="fail">
            Failed
          </span>
        ) : message.status === "waiting" ? (
          <span className="ui-asqc__chip" data-tone="wait">
            Needs you
          </span>
        ) : null}
        {message.frame ? (
          <span className="ui-asqc__chip" data-tone="frame">
            {message.frame}
          </span>
        ) : null}
      </p>
      {message.detail ? (
        <pre className="ui-asqc__card-detail" dir="auto">
          {message.detail}
        </pre>
      ) : null}
      {sent || timing ? (
        <p className="ui-asqc__card-meta">
          {sent ? <span>Sent {sent}</span> : null}
          {timing ? <span>{timing}</span> : null}
        </p>
      ) : null}
    </div>
  );
}

export function AgentSequence({
  participants,
  messages,
  title,
  running = true,
  onSelect,
  times,
  formatTime: time = formatTime,
  className,
}: AgentSequenceProps) {
  const count = Math.max(1, participants.length);
  const index = useMemo(
    () => new Map(participants.map((p, i) => [p.id, i])),
    [participants],
  );
  const colors = useMemo(() => {
    const result = new Map<string, string>();
    let agent = 0;
    for (const participant of participants) {
      if (participant.kind === "person") {
        result.set(participant.id, "var(--ui-asqc-person)");
      } else if (participant.kind === "tool") {
        result.set(participant.id, participant.color ?? "var(--ui-asqc-tool)");
      } else {
        result.set(
          participant.id,
          participant.color ??
            (agent++ === 0
              ? "var(--ui-asqc-blue)"
              : PALETTE[(agent - 2) % PALETTE.length]),
        );
      }
    }
    return result;
  }, [participants]);
  const name = (id: string) => participants[index.get(id) ?? -1]?.name ?? id;

  // Messages that refer to someone who isn't a participant are left out.
  const shown = useMemo(
    () => messages.filter((m) => index.has(m.from) && index.has(m.to)),
    [messages, index],
  );
  const showTimes = times ?? (shown.length === 0 || shown.some((m) => isNum(m.at)));
  const lastAt = shown.reduce(
    (max, m) => (isNum(m.at) ? Math.max(max, m.at) : max),
    0,
  );

  // Fixed rows, frames and lifelines — a new message never moves the ones above it.
  const { rows, frames, height } = useMemo(() => {
    const list: Row[] = [];
    const boxes: Frame[] = [];
    let y = 0;
    shown.forEach((m, i) => {
      const prev = shown[i - 1];
      const next = shown[i + 1];
      const start = !!m.frame && prev?.frame !== m.frame;
      const end = !!m.frame && next?.frame !== m.frame;
      if (start) {
        y += FRAME_PAD;
        boxes.push({
          key: m.id,
          label: m.frame!,
          top: y - FRAME_PAD + 4,
          bottom: 0,
          lo: Infinity,
          hi: -Infinity,
          selfAtHi: false,
        });
      }
      const a = index.get(m.from)!;
      const b = index.get(m.to)!;
      list.push({
        m,
        top: y,
        a,
        b,
        color:
          m.status === "failed"
            ? "var(--ui-asqc-red)"
            : m.status === "waiting"
              ? "var(--ui-asqc-amber)"
              : colors.get(m.from),
        index: i,
      });
      if (m.frame) {
        const box = boxes[boxes.length - 1];
        box.lo = Math.min(box.lo, a, b);
        if (Math.max(a, b) >= box.hi) {
          box.selfAtHi =
            Math.max(a, b) > box.hi ? a === b : box.selfAtHi || a === b;
          box.hi = Math.max(a, b);
        }
      }
      y += a === b ? SELF_ROW : ROW;
      if (end) {
        boxes[boxes.length - 1].bottom = y + 2;
        y += FRAME_END;
      }
    });
    return { rows: list, frames: boxes, height: y };
  }, [shown, index, colors]);

  // Open-call bars on the receiving lifeline, with a depth for parallel calls.
  const bars = useMemo(() => {
    const result: Bar[] = [];
    for (const row of rows) {
      if (row.m.kind === "reply" || row.a === row.b) continue;
      const answer = rows.find(
        (other) => other.index > row.index && other.m.replyTo === row.m.id,
      );
      const top = row.top + TIP;
      const bottom = answer ? answer.top + TIP : null;
      const depth = Math.min(
        3,
        result.filter(
          (bar) =>
            bar.c === row.b &&
            bar.top < top &&
            (bar.bottom === null || bar.bottom > top),
        ).length,
      );
      result.push({
        key: row.m.id,
        end: answer?.m.id,
        c: row.b,
        top,
        bottom,
        depth,
        color: colors.get(participants[row.b].id),
      });
    }
    return result;
  }, [rows, participants, colors]);

  const endOf = (bar: Bar) => bar.bottom ?? Math.max(height, bar.top + 20) + 4;
  const total = Math.max(height, 56) + 12;
  const gaps = (column: number): [number, number][] => {
    const intervals = bars
      .filter((bar) => bar.c === column)
      .map((bar) => [bar.top, endOf(bar)] as [number, number])
      .sort((a, b) => a[0] - b[0]);
    const result: [number, number][] = [];
    let cursor = -8;
    for (const [start, end] of intervals) {
      if (start > cursor) result.push([cursor, start]);
      cursor = Math.max(cursor, end);
    }
    if (cursor < total) result.push([cursor, total]);
    return result;
  };
  const working = new Set(
    bars.filter((bar) => bar.bottom === null).map((bar) => participants[bar.c].id),
  );
  const failed = shown.some((m) => m.status === "failed");

  // A message draws itself in once per id.
  const seen = useRef<Set<string> | null>(null);
  if (seen.current === null) seen.current = new Set(messages.map((m) => m.id));
  const fresh = (id: string) => !seen.current!.has(id);
  useEffect(() => {
    const timer = window.setTimeout(
      () => shown.forEach((m) => seen.current?.add(m.id)),
      1160,
    );
    return () => window.clearTimeout(timer);
  }, [shown]);

  const [selected, setSelected] = useState<Selection>(null);
  const selectedMessage = selected?.kind === "msg" ? selected.id : null;
  const [focused, setFocused] = useState(0);
  const messageRefs = useRef<(HTMLLIElement | null)[]>([]);
  const tagRefs = useRef(new Map<string, HTMLSpanElement>());
  const chipRefs = useRef(new Map<string, HTMLButtonElement>());
  const root = useRef<HTMLElement>(null);
  const scroll = useRef<HTMLDivElement>(null);

  const updateEdges = useCallback(() => {
    const node = scroll.current;
    if (!node) return;
    const overflow = node.scrollWidth - node.clientWidth;
    node.toggleAttribute("data-more-start", node.scrollLeft > 2);
    node.toggleAttribute("data-more-end", node.scrollLeft < overflow - 2);
  }, []);
  useLayoutEffect(() => {
    const node = scroll.current;
    if (!node) return;
    updateEdges();
    const observer = new ResizeObserver(updateEdges);
    observer.observe(node);
    if (node.firstElementChild) observer.observe(node.firstElementChild);
    return () => observer.disconnect();
  }, [updateEdges]);

  const select = (message: SeqMessage | null) => {
    const id = message && message.id !== selectedMessage ? message.id : null;
    setSelected(id ? { kind: "msg", id } : null);
    onSelect?.(id ? message : null);
  };
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;
  const close = useCallback((escape?: boolean) => {
    setSelected((current) => {
      if (current?.kind === "msg") {
        window.setTimeout(() => selectRef.current?.(null));
      }
      if (escape && current) {
        const anchor =
          current.kind === "agent"
            ? chipRefs.current.get(current.id)
            : tagRefs.current.get(current.id);
        window.requestAnimationFrame(() => anchor?.focus());
      }
      return null;
    });
  }, []);

  const related = useMemo(() => {
    if (!selectedMessage) return null;
    const current = shown.find((m) => m.id === selectedMessage);
    if (!current) return null;
    return new Set([
      current.id,
      ...(current.replyTo ? [current.replyTo] : []),
      ...shown.filter((m) => m.replyTo === current.id).map((m) => m.id),
    ]);
  }, [selectedMessage, shown]);

  useEffect(() => {
    if (
      selected &&
      !(selected.kind === "msg"
        ? shown.some((m) => m.id === selected.id)
        : index.has(selected.id))
    ) {
      setSelected(null);
    }
  }, [shown, selected, index]);

  const last = rows.length - 1;
  const currentRow = Math.min(focused, Math.max(0, last));
  const move = (position: number) => {
    const next = Math.max(0, Math.min(last, position));
    setFocused(next);
    messageRefs.current[next]?.focus();
  };
  const keyHandler = (position: number) => (event: KeyboardEvent<HTMLLIElement>) => {
    const action: Record<string, () => void> = {
      ArrowDown: () => move(position + 1),
      ArrowUp: () => move(position - 1),
      Home: () => move(0),
      End: () => move(last),
      Enter: () => select(rows[position].m),
      " ": () => select(rows[position].m),
      Escape: () => selected && close(true),
    };
    const run = action[event.key];
    if (run) {
      event.preventDefault();
      run();
    }
  };

  const timesByMessage = new Map(shown.map((m) => [m.id, m.at]));
  const busyFor = (id: string) => {
    const column = index.get(id);
    let totalMs = 0;
    let found = false;
    for (const bar of bars) {
      if (bar.c !== column) continue;
      const start = timesByMessage.get(bar.key);
      const end = bar.end ? timesByMessage.get(bar.end) : lastAt;
      if (isNum(start) && isNum(end)) {
        totalMs += Math.max(0, end - start);
        found = true;
      }
    }
    return found ? totalMs : undefined;
  };

  const [announcement, setAnnouncement] = useState("");
  const latest = shown[shown.length - 1]?.id;
  useEffect(() => {
    const m = shown[shown.length - 1];
    if (m && fresh(m.id)) {
      setAnnouncement(
        `${name(m.from)}${m.from === m.to ? "" : ` to ${name(m.to)}`}: ${m.label ?? ""}`,
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latest]);

  const plural = (count: number, word: string) =>
    `${count} ${word}${count === 1 ? "" : "s"}`;

  return (
    <section
      ref={root}
      className={["ui-asqc", className].filter(Boolean).join(" ")}
      aria-label={title || "Agent sequence"}
      data-hours={showTimes && lastAt >= 3600000 ? "" : undefined}
      style={
        {
          "--ui-asqc-n": count,
          "--ui-asqc-gw": +!!showTimes,
        } as CSSProperties
      }
    >
      <div className="ui-asqc__bar">
        {title ? (
          <p className="ui-asqc__title" dir="auto" title={title}>
            {title}
          </p>
        ) : null}
        <p className="ui-asqc__sum">
          {working.size > 0 && running ? (
            <span className="ui-asqc__sum-run">
              {working.size} working
            </span>
          ) : failed ? (
            <span className="ui-asqc__sum-fail">
              {plural(shown.filter((m) => m.status === "failed").length, "failure")}
            </span>
          ) : null}
          <span>{plural(shown.length, "message")}</span>
          {showTimes && shown.length ? <span>{time(lastAt)}</span> : null}
        </p>
      </div>
      <div className="ui-asqc__scroll" ref={scroll} onScroll={updateEdges}>
        <div className="ui-asqc__canvas">
          <div className="ui-asqc__heads">
            {participants.map((participant, i) => (
              <button
                key={participant.id}
                ref={(node) => {
                  if (node) chipRefs.current.set(participant.id, node);
                }}
                type="button"
                className="ui-asqc__head-chip"
                data-kind={participant.kind ?? "agent"}
                data-busy={working.has(participant.id) && running ? "" : undefined}
                data-open={
                  selected?.kind === "agent" && selected.id === participant.id
                    ? ""
                    : undefined
                }
                aria-haspopup="dialog"
                aria-expanded={
                  selected?.kind === "agent" && selected.id === participant.id
                }
                style={
                  {
                    left: col((i + 0.5) / count),
                    maxWidth: `calc(${span(1 / count)} - 6px)`,
                    "--ui-asqc-c": colors.get(participant.id),
                  } as CSSProperties
                }
                title={participant.name}
                onClick={() => {
                  if (selected?.kind === "msg") onSelect?.(null);
                  setSelected((current) =>
                    current?.kind === "agent" && current.id === participant.id
                      ? null
                      : { kind: "agent", id: participant.id },
                  );
                }}
              >
                <Mark
                  participant={participant}
                  busy={working.has(participant.id) && running}
                />
                <span className="ui-asqc__name" dir="auto">
                  {participant.name}
                </span>
              </button>
            ))}
          </div>
          <div className="ui-asqc__body" style={{ height: total }}>
            {frames.map((frame) => (
              <span
                key={frame.key}
                className="ui-asqc__frame"
                style={
                  {
                    top: frame.top,
                    height: frame.bottom - frame.top,
                    left: `calc(${col((frame.lo + 0.5) / count)} - 22px)`,
                    width: `min(calc(${span((frame.hi - frame.lo) / count)} + ${
                      frame.selfAtHi
                        ? `${span(0.5 / count)} + 30px`
                        : "44px"
                    }), calc(100% - ${col((frame.lo + 0.5) / count)} + 20px))`,
                  } as CSSProperties
                }
                aria-hidden="true"
              >
                <b dir="auto">{frame.label}</b>
              </span>
            ))}
            {participants.map((participant, column) =>
              gaps(column).map(([start, end]) => (
                <i
                  key={`${participant.id}-${start}`}
                  className="ui-asqc__life"
                  style={
                    {
                      left: col((column + 0.5) / count),
                      top: start,
                      height: end - start,
                    } as CSSProperties
                  }
                  aria-hidden="true"
                />
              )),
            )}
            {bars.map((bar) => (
              <span
                key={bar.key}
                className="ui-asqc__busy"
                data-open={bar.bottom === null && running ? "" : undefined}
                data-fresh={fresh(bar.key) ? "" : undefined}
                style={
                  {
                    left: `calc(${col((bar.c + 0.5) / count)} - 3px + ${bar.depth * 4}px)`,
                    top: bar.top,
                    height: endOf(bar) - bar.top,
                    "--ui-asqc-c": bar.color,
                  } as CSSProperties
                }
                aria-hidden="true"
              />
            ))}
            {rows.length ? (
              <ol className="ui-asqc__list" aria-label="Messages">
                {rows.map((row, i) => (
                  <MessageRow
                    key={row.m.id}
                    row={row}
                    count={count}
                    fresh={fresh(row.m.id)}
                    timed={showTimes}
                    formatTime={time}
                    current={i === currentRow}
                    dim={!!related && !related.has(row.m.id)}
                    name={name}
                    onPick={() => {
                      setFocused(i);
                      select(row.m);
                    }}
                    onKey={keyHandler(i)}
                    setRef={(node) => {
                      messageRefs.current[i] = node;
                    }}
                    tagRef={(node) => {
                      if (node) tagRefs.current.set(row.m.id, node);
                    }}
                    open={selectedMessage === row.m.id}
                  />
                ))}
              </ol>
            ) : (
              <p className="ui-asqc__empty">No messages yet</p>
            )}
          </div>
        </div>
      </div>
      {selected?.kind === "agent" && chipRefs.current.get(selected.id) ? (
        <CardPopover
          key={`a-${selected.id}`}
          anchor={chipRefs.current.get(selected.id)!}
          place="below"
          bounds={root}
          clip={scroll}
          label={name(selected.id)}
          onClose={close}
        >
          <ParticipantCard
            participant={participants[index.get(selected.id)!]}
            color={colors.get(selected.id)}
            busy={working.has(selected.id) && running}
            sent={shown.filter((m) => m.from === selected.id && m.to !== selected.id).length}
            received={shown.filter((m) => m.to === selected.id && m.from !== selected.id).length}
            calls={bars.filter((bar) => bar.c === index.get(selected.id)).length}
            work={busyFor(selected.id)}
            onClose={() => close(true)}
          />
        </CardPopover>
      ) : null}
      {selected?.kind === "msg" && tagRefs.current.get(selected.id) ? (
        (() => {
          const message = shown.find((m) => m.id === selected.id)!;
          const original = message.replyTo
            ? shown.find((m) => m.id === message.replyTo)
            : undefined;
          const answer = shown.find((m) => m.replyTo === message.id);
          const row = rows.find((r) => r.m.id === message.id);
          const timing =
            message.kind === "reply" &&
            original &&
            isNum(original.at) &&
            isNum(message.at)
              ? `Took ${formatDuration(message.at - original.at)}`
              : answer && isNum(answer.at) && isNum(message.at)
                ? `Answered in ${formatDuration(answer.at - message.at)}`
                : message.kind !== "reply" &&
                    message.from !== message.to &&
                    !answer &&
                    running
                  ? "Waiting for the reply"
                  : undefined;
          return (
            <CardPopover
              key={`m-${message.id}`}
              anchor={tagRefs.current.get(message.id)!}
              place="right"
              bounds={root}
              clip={scroll}
              label={message.label ?? ""}
              onClose={close}
            >
              <MessageCard
                message={message}
                color={row?.color}
                colors={colors}
                from={participants[index.get(message.from)!]}
                to={participants[index.get(message.to)!]}
                sent={isNum(message.at) ? time(message.at) : undefined}
                timing={timing}
                onClose={() => close(true)}
              />
            </CardPopover>
          );
        })()
      ) : null}
      <span className="ui-asqc__sr" aria-live="polite">
        {announcement}
      </span>
    </section>
  );
}

export default AgentSequence;
