/* Adapted from Affect UI (components/tool-activity-clean.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useId, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import "./index.css";

export type ActivityTool = { id: string; name: string; color?: string };
export type ActivityDay = { label: string; counts: Record<string, number> };
export type ToolActivityProps = {
  tools?: ActivityTool[];
  days?: ActivityDay[];
  unit?: string;
  title?: string;
  icon?: ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
};

const PALETTE = ["#0190fe", "#ee3e9e", "#a651f0", "#14b3f0", "#f28a2e", "#5fc88a", "#13b3a0", "#e8b000"];
const format = (n: number) => n < 100000 ? n.toLocaleString("en-US") : n < 1000000 ? `${Math.round(n / 1000)}k` : `${(n / 1000000).toFixed(n < 10000000 ? 2 : 1)}M`;
const count = (n: number | undefined) => n !== undefined && Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
const DEFAULT_TOOLS: ActivityTool[] = [
  { id: "search", name: "Web search" }, { id: "code", name: "Code runner" },
  { id: "db", name: "Database" }, { id: "files", name: "Files" }, { id: "web", name: "Browser" },
];
const DEFAULT_DAYS: ActivityDay[] = Array.from({ length: 14 }, (_, i) => ({
  label: String(12 + i),
  counts: Object.fromEntries(DEFAULT_TOOLS.map((tool, row) => [tool.id, Math.round((Math.sin((i + row * 2) * 0.7) + 1) * (row + 2) * 2 + ((i * (row + 3)) % 7))])),
}));

export function ToolActivity({ tools = DEFAULT_TOOLS, days = DEFAULT_DAYS, unit = "calls", title = "Tool Activity", icon, actionLabel = "Open", onAction, className }: ToolActivityProps) {
  const [cursor, setCursor] = useState<{ day: number; tool: number } | null>(null);
  const tipId = useId();
  const list = Array.isArray(tools) ? tools : [];
  const dates = Array.isArray(days) ? days : [];
  const selected = cursor && dates[cursor.day] && list[cursor.tool] ? cursor : null;
  const total = dates.reduce((sum, day) => sum + Object.values(day.counts ?? {}).reduce((a, b) => a + count(b), 0), 0);
  const today = dates.length ? Object.values(dates[dates.length - 1].counts ?? {}).reduce((sum, n) => sum + count(n), 0) : 0;
  const maxima = list.map((tool) => Math.max(1, ...dates.map((day) => count(day.counts?.[tool.id]))));
  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") { setCursor(null); return; }
    if (!dates.length || !list.length) return;
    const current = selected ?? { day: dates.length - 1, tool: 0 };
    let { day, tool } = current;
    if (event.key === "ArrowLeft") day = Math.max(0, day - 1);
    else if (event.key === "ArrowRight") day = Math.min(dates.length - 1, day + 1);
    else if (event.key === "ArrowUp") tool = Math.max(0, tool - 1);
    else if (event.key === "ArrowDown") tool = Math.min(list.length - 1, tool + 1);
    else if (event.key === "Home") day = 0;
    else if (event.key === "End") day = dates.length - 1;
    else return;
    event.preventDefault();
    setCursor({ day, tool });
  };
  const every = dates.length > 10 ? 4 : 2;
  const style = { "--D": Math.max(dates.length, 1), "--T": Math.max(list.length, 1) } as CSSProperties;
  const selectedTool = selected ? list[selected.tool] : null;
  const selectedDay = selected ? dates[selected.day] : null;

  return <section className={["ui-aact", className].filter(Boolean).join(" ")} aria-label={title} style={style}>
    <header className="ui-aact__head">
      <span className="ui-aact__icon" aria-hidden="true">{icon ?? <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M9.2 1.6 3.4 9h4.1l-.9 5.4L12.6 7H8.4l.8-5.4Z" fill="currentColor" /></svg>}</span>
      <h3 className="ui-aact__title" title={title}>{title}</h3>
      {onAction && <button type="button" className="ui-aact__btn" onClick={onAction}>{actionLabel}<svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20 12H4m16 0-5 5m5-5-5-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></button>}
    </header>
    <div className="ui-aact__panel">
      <div className="ui-aact__now"><span className="ui-aact__pill">Today<span className="ui-aact__sep">·</span><b>{format(today)}</b></span><span className="ui-aact__value">{format(total)} <span className="ui-aact__unit">{unit}</span></span><span className="ui-aact__state">{dates.length} days · {list.length} tools</span></div>
      <div className="ui-aact__chart" role="group" tabIndex={0} aria-label={`${title}: ${format(total)} ${unit} over ${dates.length} days – arrow keys show each day and tool`} aria-describedby={selected ? tipId : undefined} data-picking={selected ? "" : undefined} onKeyDown={onKey} onBlur={() => setCursor(null)} onPointerLeave={() => setCursor(null)}>
        <div className="ui-aact__plot"><div className="ui-aact__grid">
          {dates.flatMap((day, column) => list.map((tool, row) => {
            const value = count(day.counts?.[tool.id]);
            const picked = selected?.day === column && selected.tool === row;
            return <span key={`${column}-${tool.id}`} className="ui-aact__dot" data-used={value ? "" : undefined} data-on={picked ? "" : undefined} data-lit={selected && (selected.day === column || selected.tool === row) ? "" : undefined} onPointerEnter={() => setCursor({ day: column, tool: row })} style={{ gridArea: `${row + 1} / ${column + 1}`, "--c": tool.color ?? PALETTE[row % PALETTE.length], "--a": value ? 0.25 + (value / maxima[row]) * 0.75 : 1, "--w": `${(row + column) * 14}ms` } as CSSProperties} />;
          }))}
        </div>
        {(!dates.length || !list.length) && <span className="ui-aact__empty">No activity yet</span>}
        {selected && selectedTool && selectedDay && <span id={tipId} role="tooltip" className="ui-aact__tip" data-side={selected.day >= dates.length / 2 ? "left" : "right"} style={{ "--x": `${((selected.day + 0.5) / dates.length) * 100}%`, "--y": `${((selected.tool + 0.5) / list.length) * 100}%`, "--c": selectedTool.color ?? PALETTE[selected.tool % PALETTE.length] } as CSSProperties}><span className="ui-aact__tip-head"><i aria-hidden="true" /><span dir="auto">{selectedTool.name}</span></span><span className="ui-aact__tip-row"><span>Day {selectedDay.label}</span><b>{format(count(selectedDay.counts?.[selectedTool.id]))} {unit}</b></span></span>}
        </div>
        <div className="ui-aact__labels" aria-hidden="true">{dates.map((day, i) => <span key={i} style={{ gridColumn: i + 1 }} data-show={(dates.length - 1 - i) % every === 0 ? "" : undefined} data-on={selected?.day === i ? "" : undefined}>{day.label}</span>)}</div>
      </div>
    </div>
  </section>;
}
