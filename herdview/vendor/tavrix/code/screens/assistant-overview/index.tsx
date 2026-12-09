/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "./index.css";

import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { Button } from "../../components/button";
import { ChatsIcon, EmptyState, Icon, Loading, Skeleton, fileGlyph, type AppShellProps } from "../app-shell";
import { Activity01Icon, Calendar03Icon, Clock01Icon, File01Icon } from "../app-shell/icons";
import { ChatEdit01Icon } from "./icons";
import { sampleChats } from "../agent-chat/chat";
import { AssistantHomeScreen } from "../assistant-home";

/*
 * AI Chat / Overview – the AI workspace start page with your numbers under the composer: a 40-week activity heatmap
 * (hover, tap or arrow keys show the day), recent chats, credits used this month, the files made for you and this
 * month against the last. It is the Start page (screens/assistant-home: App Shell, composer, tray) with an overview heading and these cards
 * in place of the suggestion chips. `loading` shows skeletons, `empty` an empty state that focuses the composer.
 */

const WEEKS = 40;
/** Chats per day over the last 40 weeks – more lately, fewer on weekends */
const DAYS = Array.from({ length: WEEKS * 7 }, (_, i) => {
  const week = Math.floor(i / 7);
  const weekday = i % 7;
  const noise = ((Math.sin(i * 12.9898) * 43758.5453) % 1);
  const trend = (week / WEEKS) * 5 + (weekday >= 5 ? -2.5 : 1);
  return Math.max(0, Math.round(trend + Math.abs(noise) * 4 - 1.5));
});
const LAST_DAY = new Date(2026, 10, 7);
const dayDate = (i: number) => new Date(LAST_DAY.getFullYear(), LAST_DAY.getMonth(), LAST_DAY.getDate() - (DAYS.length - 1 - i));
const dayFormat = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric" });
const chatsLabel = (n: number) => (n === 0 ? "No chats" : n === 1 ? "1 chat" : `${n} chats`);
const level = (n: number) => (n <= 0 ? 0 : n <= 2 ? 1 : n <= 4 ? 2 : n <= 6 ? 3 : 4);

const RECENT = [
  { title: sampleChats[0]?.title ?? "Q3 launch messaging", at: "2 hours ago" },
  { title: sampleChats[1]?.title ?? "Ad hooks for the linen overshirt", at: "Yesterday" },
  { title: sampleChats[3]?.title ?? "Logo usage on partner sites", at: "3 days ago" },
];
const FILES = [
  { name: "q3-launch-plan.md", at: "1 hour ago", where: "Q3 Campaign" },
  { name: "budget-by-channel.csv", at: "Yesterday", where: "Q3 Campaign" },
  { name: "competitor-pricing.csv", at: "Tue", where: "Research" },
];
const USAGE = { used: 1284, limit: 2000, resets: "Dec 1" };
const MONTH = [
  { label: "Chats", value: 36, delta: 12 },
  { label: "Files made", value: 14, delta: -3 },
];

const number = new Intl.NumberFormat("en-US");
/** "q3-launch-plan.md" → ["q3-launch-plan", ".md"], so a long name is cut before its extension */
const splitExt = (name: string): [string, string] => {
  const dot = name.lastIndexOf(".");
  return dot > 0 && name.length - dot <= 6 ? [name.slice(0, dot), name.slice(dot)] : [name, ""];
};
const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : "±"}${number.format(Math.abs(n))}`;

/** A skeleton bar one line high */
const SkelLine = ({ width, height = 10, className }: { width: number; height?: number; className?: string }) => (
  <span className={className ? `ui-ov-skel-line ${className}` : "ui-ov-skel-line"}>
    <Skeleton width={width} height={height} />
  </span>
);

const SkelList = ({ label, widths }: { label: string; widths: number[] }) => (
  <Loading label={label} className="ui-ov-list">
    {widths.map((width, i) => (
      <div key={i} className="ui-ov-row" data-skel="">
        <Skeleton width={18} height={18} radius={6} />
        <SkelLine className="ui-ov-row__title" width={width} />
        <SkelLine className="ui-ov-row__meta" width={[40, 48, 36][i % 3]} height={8} />
      </div>
    ))}
  </Loading>
);

export type AssistantOverviewScreenProps = Omit<AppShellProps, "children"> & {
  /** Skeletons in place of the numbers */
  loading?: boolean;
  /** No activity yet: an empty state in place of the cards */
  empty?: boolean;
};

export function AssistantOverviewScreen({ loading, empty, ...props }: AssistantOverviewScreenProps) {
  const isEmpty = !!empty && !loading;
  const total = DAYS.reduce((n, d) => n + d, 0);
  const share = USAGE.limit > 0 ? Math.min(1, USAGE.used / USAGE.limit) : 1;
  const over = USAGE.used > USAGE.limit;
  const go = (label: string) => props.onNavigate?.(label);

  // The day under the pointer or keyboard cursor, with the tip's place inside the card
  const cardRef = useRef<HTMLElement>(null);
  const [tip, setTip] = useState<{ i: number; x: number; y: number } | null>(null);
  const showDay = (cell: HTMLElement | null) => {
    const card = cardRef.current;
    if (!cell || !card) return setTip(null);
    const c = cell.getBoundingClientRect();
    const r = card.getBoundingClientRect();
    const scale = r.width / card.offsetWidth || 1;
    setTip({ i: Number(cell.dataset.i), x: (c.left + c.width / 2 - r.left) / scale, y: (c.top - r.top) / scale });
  };
  const onPointer = (event: PointerEvent<HTMLDivElement>) => showDay((event.target as Element).closest<HTMLElement>("i[data-i]"));
  const cellAt = (i: number) => cardRef.current?.querySelector<HTMLElement>(`i[data-i="${i}"]`) ?? null;
  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const from = tip?.i ?? DAYS.length - 1;
    const step = ({ ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 } as Record<string, number>)[event.key];
    const next =
      event.key === "Home" ? 0 : event.key === "End" ? DAYS.length - 1 : event.key === "Escape" ? -1 : step === undefined ? null : from + step;
    if (next === null) return;
    event.preventDefault();
    if (next < 0) return setTip(null);
    showDay(cellAt(Math.max(0, Math.min(DAYS.length - 1, next))));
  };

  return (
    <AssistantHomeScreen
      {...props}
      title="Overview"
      below={
        <div className="ui-ov">
          {isEmpty ? (
            <EmptyState
              icon={Activity01Icon}
              title="Nothing here yet"
              text="Your activity, recent chats, usage and the files made for you show up here after your first chat."
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Icon icon={ChatEdit01Icon} size={15} />}
                  onClick={(e) => e.currentTarget.closest(".ui-as-start")?.querySelector("textarea")?.focus()}
                >
                  Start a chat
                </Button>
              }
            />
          ) : (
            <>
              <section ref={cardRef} className="ui-ov-card ui-ov-card--activity" aria-labelledby="ui-ov-activity">
                <h2 className="ui-ov-head" id="ui-ov-activity">
                  <Icon icon={Calendar03Icon} size={14} />
                  Activity
                </h2>
                {loading ? (
                  <Loading label="Loading activity" className="ui-ov-heat ui-ov-skel-heat">
                    {Array.from({ length: WEEKS }, (_, w) => (
                      <span key={w} className="ui-ov-heat__week" aria-hidden="true">
                        {Array.from({ length: 7 }, (_, d) => (
                          <i key={d} />
                        ))}
                      </span>
                    ))}
                    <Skeleton width="100%" height="100%" radius={4} />
                  </Loading>
                ) : (
                  <div
                    className="ui-ov-heat"
                    role="img"
                    tabIndex={0}
                    aria-label={`${number.format(total)} chats over the last ${WEEKS} weeks, more of them lately – arrow keys go through the days`}
                    data-hovering={tip ? "" : undefined}
                    onPointerMove={onPointer}
                    onPointerDown={onPointer}
                    onPointerLeave={(e) => e.currentTarget !== document.activeElement && setTip(null)}
                    onFocus={() => tip === null && showDay(cellAt(DAYS.length - 1))}
                    onBlur={() => setTip(null)}
                    onKeyDown={onKey}
                  >
                    {Array.from({ length: WEEKS }, (_, w) => (
                      <span key={w} className="ui-ov-heat__week">
                        {DAYS.slice(w * 7, w * 7 + 7).map((n, d) => (
                          <i key={d} data-i={w * 7 + d} data-level={level(n)} data-on={tip?.i === w * 7 + d ? "" : undefined} />
                        ))}
                      </span>
                    ))}
                  </div>
                )}
                <span className="ui-ov-sr" aria-live="polite">
                  {tip ? `${chatsLabel(DAYS[tip.i])}, ${dayFormat.format(dayDate(tip.i))}` : ""}
                </span>
                {tip && (
                  <span className="ui-ov-tip" aria-hidden="true" style={{ "--tip-x": `${tip.x}px`, "--tip-y": `${tip.y}px` } as CSSProperties}>
                    <b>{chatsLabel(DAYS[tip.i])}</b> · {dayFormat.format(dayDate(tip.i))}
                  </span>
                )}
                {loading ? (
                  <p className="ui-ov-foot" data-skel="">
                    <SkelLine width={180} height={8} />
                    <SkelLine width={56} height={8} />
                  </p>
                ) : (
                  <p className="ui-ov-foot">
                    <span>{number.format(total)} chats · 214 files · 38 automations</span>
                    <span className="ui-ov-muted">Feb – Nov</span>
                  </p>
                )}
              </section>

              <section className="ui-ov-card ui-ov-card--recent" aria-labelledby="ui-ov-recent">
                <div className="ui-ov-top">
                  <h2 className="ui-ov-head" id="ui-ov-recent">
                    <Icon icon={Clock01Icon} size={14} />
                    Recent chats
                  </h2>
                  {!loading && sampleChats.length > RECENT.length && (
                    <button type="button" className="ui-ov-more" onClick={() => go("Chat")}>
                      {sampleChats.length - RECENT.length} more
                    </button>
                  )}
                </div>
                {loading ? (
                  <SkelList label="Loading recent chats" widths={[180, 212, 156]} />
                ) : (
                  <ul className="ui-ov-list">
                    {RECENT.map((chat) => (
                      <li key={chat.title}>
                        <button type="button" className="ui-ov-row" onClick={() => go("Chat")}>
                          <span className="ui-ov-row__mark" aria-hidden="true">
                            <Icon icon={ChatsIcon} size={12} />
                          </span>
                          <span className="ui-ov-row__title" title={chat.title}>
                            {chat.title}
                          </span>
                          <span className="ui-ov-row__meta">{chat.at}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="ui-ov-card ui-ov-card--usage" aria-labelledby="ui-ov-usage">
                <h2 className="ui-ov-head" id="ui-ov-usage">
                  <Icon icon={Activity01Icon} size={14} />
                  Usage
                </h2>
                {loading ? (
                  <Loading label="Loading usage" className="ui-ov-skel-usage">
                    <p className="ui-ov-big" data-skel="">
                      <SkelLine width={136} height={14} />
                    </p>
                    <Skeleton width="100%" height={4} radius={2} />
                    <p className="ui-ov-small" data-skel="">
                      <SkelLine width={72} height={8} />
                    </p>
                  </Loading>
                ) : (
                  <>
                    <p className="ui-ov-big">
                      {number.format(USAGE.used)} <span className="ui-ov-muted">/ {number.format(USAGE.limit)} credits</span>
                    </p>
                    <span
                      className="ui-ov-meter"
                      role="meter"
                      aria-label="Credits used this month"
                      aria-valuemin={0}
                      aria-valuemax={USAGE.limit}
                      aria-valuenow={Math.min(USAGE.used, USAGE.limit)}
                      aria-valuetext={`${number.format(USAGE.used)} of ${number.format(USAGE.limit)} credits${over ? " – over the limit" : ""}`}
                      data-over={over ? "" : undefined}
                    >
                      <i style={{ "--ov-share": share } as CSSProperties} />
                    </span>
                    <p className="ui-ov-muted ui-ov-small">
                      {over ? "Over the limit · " : ""}Resets {USAGE.resets}
                    </p>
                  </>
                )}
              </section>

              <section className="ui-ov-card ui-ov-card--files" aria-labelledby="ui-ov-files">
                <div className="ui-ov-top">
                  <h2 className="ui-ov-head" id="ui-ov-files">
                    <Icon icon={File01Icon} size={14} />
                    Files made for you
                  </h2>
                  {!loading && (
                    <button type="button" className="ui-ov-more" onClick={() => go("Folders")}>
                      11 more
                    </button>
                  )}
                </div>
                {loading ? (
                  <SkelList label="Loading files" widths={[136, 164, 148]} />
                ) : (
                  <ul className="ui-ov-list">
                    {FILES.map((file) => {
                      const [base, ext] = splitExt(file.name);
                      return (
                        <li key={file.name}>
                          <button type="button" className="ui-ov-row" onClick={() => go("Folders")}>
                            <span className="ui-ov-row__mark ui-ov-row__mark--file" aria-hidden="true">
                              {fileGlyph(file.name)}
                            </span>
                            <span className="ui-ov-row__title ui-ov-row__title--file" title={`${file.name} · ${file.where}`}>
                              <span>{base}</span>
                              {ext}
                            </span>
                            <span className="ui-ov-row__meta">{file.at}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              <section className="ui-ov-card ui-ov-card--month" aria-labelledby="ui-ov-month">
                <h2 className="ui-ov-head" id="ui-ov-month">
                  <Icon icon={Calendar03Icon} size={14} />
                  This month
                </h2>
                <dl className="ui-ov-stats">
                  {MONTH.map((stat, i) => (
                    <div key={stat.label}>
                      <dt title={stat.label}>{stat.label}</dt>
                      {loading ? (
                        <dd data-skel="">
                          <SkelLine className="ui-ov-stat" width={[36, 28][i % 2]} height={14} />
                        </dd>
                      ) : (
                        <dd>
                          <span className="ui-ov-stat">{number.format(stat.value)}</span>
                          <span
                            className="ui-ov-delta"
                            data-dir={stat.delta > 0 ? "up" : stat.delta < 0 ? "down" : undefined}
                            aria-label={`${signed(stat.delta)} on last month`}
                          >
                            {signed(stat.delta)}
                          </span>
                        </dd>
                      )}
                    </div>
                  ))}
                </dl>
              </section>
            </>
          )}
        </div>
      }
    />
  );
}
