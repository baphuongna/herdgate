/* Adapted from Affect UI (components/scheduled-runs-clean.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import "./index.css";

/*
 * Scheduled Runs – a week of sessions with a usage limit each. Small tasks fill the gaps, big ones
 * are split across sessions, and any card can be dragged or moved with the keyboard between them.
 * `planWeek` is exported so the same plan can be made on the server.
 */

export type ScheduledTask = {
  id: string;
  title: string;
  /** Share of one session's limit, in percent */
  usage: number;
  agent?: string;
  detail?: string;
  logo?: ReactNode;
  /** Booked cards keep their place */
  at?: { day: number; session: number };
};
export type WeekSlot = { day: number; session: number };
export type ScheduledPart = {
  task: ScheduledTask;
  day: number;
  session: number;
  usage: number;
  part: number;
  parts: number;
};
export type ScheduledAgent = { name: string; logo?: ReactNode };

export type ScheduledRunsProps = {
  tasks?: ScheduledTask[];
  /** Column heads */
  days?: (string | { name: string; date?: string })[];
  /** Row heads – when a session starts */
  sessions?: string[];
  /** The session running now */
  now?: WeekSlot;
  /** What one session can take */
  limit?: number;
  /** A split task never leaves a smaller piece */
  minPiece?: number;
  agents?: ScheduledAgent[];
  defaultMode?: "auto" | "manual";
  /** Sort the stack in on its own */
  autoRun?: boolean | number;
  /** Clear the week and sort in again, for demos */
  loop?: boolean;
  title?: string;
  note?: string;
  onScheduled?: (parts: ScheduledPart[]) => void;
  onPlace?: (task: ScheduledTask, parts: ScheduledPart[]) => void;
  onMove?: (part: ScheduledPart, to: WeekSlot) => void;
  className?: string;
};

const DEFAULT_DAYS = [
  { name: "TUE", date: "27" },
  { name: "WED", date: "28" },
  { name: "THU", date: "29" },
];
const DEFAULT_SESSIONS = ["07:00", "12:00", "17:00"];
const DEFAULT_AGENTS = [
  { name: "Claude Code" },
  { name: "Codex" },
  { name: "Gemini CLI" },
];
const DEFAULT_TASKS: ScheduledTask[] = [
  { id: "upgrade", title: "Upgrade to React 19", usage: 30, agent: "Claude Code", detail: "Bump every package and fix the new types", at: { day: 0, session: 0 } },
  { id: "triage", title: "Triage 120 open issues", usage: 25, agent: "Codex", detail: "Label, size and close the stale ones", at: { day: 1, session: 0 } },
  { id: "release", title: "Ship the v3.0 release", usage: 60, agent: "Claude Code", detail: "Changelog, docs and the publish step", at: { day: 2, session: 0 } },
  { id: "metrics", title: "Q4 metrics report", usage: 40, agent: "Claude Code", detail: "Signups, activation and churn with a one-page summary for the board", at: { day: 0, session: 1 } },
  { id: "search", title: "Rebuild help center search", usage: 20, agent: "Gemini CLI", detail: "Index 340 articles and tune ranking on the top 50 queries", at: { day: 1, session: 2 } },
  { id: "oauth", title: "Migrate auth to OAuth 2.1", usage: 140, agent: "Claude Code", detail: "Move every login to PKCE and keep the old tokens working" },
  { id: "flaky", title: "Fix the flaky checkout suite", usage: 35, agent: "Claude Code", detail: "Find why 12 tests fail one run in twenty and fix them" },
  { id: "themes", title: "Support themes for October", usage: 25, agent: "Gemini CLI", detail: "Cluster 480 tickets into themes, with quotes for each" },
  { id: "billing", title: "Split billing into a service", usage: 90, agent: "Claude Code", detail: "Move invoices, usage and webhooks out of the monolith" },
  { id: "changelog", title: "November changelog", usage: 20, agent: "Gemini CLI", detail: "Everything merged since November 1, grouped for skimmers" },
  { id: "api", title: "Public API reference", usage: 45, agent: "Codex", detail: "Every endpoint with a curl and an SDK example" },
];

/** Booked tasks keep their slot; the rest fill the first session with room, splitting only when needed. */
export function planWeek(
  tasks: ScheduledTask[],
  days: number,
  sessions: number,
  limit: number,
  minPiece: number,
  now: WeekSlot = { day: 0, session: 0 },
): { parts: ScheduledPart[]; stack: ScheduledTask[] } {
  const parts: ScheduledPart[] = [];
  const used: number[] = Array(days * sessions).fill(0);
  const stack: ScheduledTask[] = [];
  const valid = (t: ScheduledTask) => t && Number.isFinite(t.usage);
  const size = (t: ScheduledTask) => Math.max(1, t.usage);
  const first = now.day * sessions + now.session;
  const slots = Array.from({ length: days * sessions }, (_, i) => ({ day: Math.floor(i / sessions), session: i % sessions })).filter((slot) => slot.day * sessions + slot.session >= first);

  tasks.filter(valid).forEach((task) => {
    if (task.at && task.at.day >= 0 && task.at.day < days && task.at.session >= 0 && task.at.session < sessions) {
      const key = task.at.day * sessions + task.at.session;
      const whole = Math.min(limit, size(task));
      parts.push({ task, ...task.at, usage: whole, part: 1, parts: 1 });
      used[key] += whole;
      return;
    }
    stack.push(task);
  });

  // A task that fits one session waits for one with room; only a task bigger than the limit is split.
  const rest: ScheduledTask[] = [];
  stack.sort((a, b) => size(b) - size(a)).forEach((task) => {
    const need = size(task);
    if (need <= limit) {
      const free = slots.find((s) => used[s.day * sessions + s.session] + need <= limit);
      if (free) {
        parts.push({ task, ...free, usage: need, part: 1, parts: 1 });
        used[free.day * sessions + free.session] += need;
        return;
      }
      rest.push(task);
      return;
    }
    let left = need;
    const pieces: ScheduledPart[] = [];
    for (const slot of slots) {
      if (left <= 0) break;
      const room = limit - used[slot.day * sessions + slot.session];
      if (room < minPiece) continue;
      let take = Math.min(room, left);
      if (left > take && left - take < minPiece) take -= minPiece - (left - take);
      if (take < minPiece && left >= minPiece) continue;
      pieces.push({ task, ...slot, usage: take, part: pieces.length + 1, parts: 0 });
      used[slot.day * sessions + slot.session] += take;
      left -= take;
    }
    if (left > 0) {
      pieces.forEach((p) => { used[p.day * sessions + p.session] -= p.usage; });
      rest.push(task);
    } else {
      pieces.forEach((p) => { p.parts = pieces.length; parts.push(p); });
    }
  });

  return { parts, stack: rest };
}

export function ScheduledRuns({
  tasks = DEFAULT_TASKS,
  days = DEFAULT_DAYS,
  sessions = DEFAULT_SESSIONS,
  now = { day: 0, session: 1 },
  limit = 100,
  minPiece = 15,
  agents = DEFAULT_AGENTS,
  defaultMode = "auto",
  autoRun = false,
  loop = false,
  title = "This week",
  note = "5-hour sessions",
  onScheduled,
  onPlace,
  onMove,
  className,
}: ScheduledRunsProps) {
  const [mode, setMode] = useState<"auto" | "manual">(defaultMode);
  const [parts, setParts] = useState<ScheduledPart[]>(() =>
    tasks.filter((t) => t.at).map((t) => ({ task: t, ...t.at!, usage: Math.min(limit, Math.max(1, t.usage)), part: 1, parts: 1 })),
  );
  const [stack, setStack] = useState<ScheduledTask[]>(() => tasks.filter((t) => !t.at && Number.isFinite(t.usage)));
  const [details, setDetails] = useState<string | null>(null);
  const [held, setHeld] = useState<{ key: string; day: number; session: number } | null>(null);
  const [filter, setFilter] = useState<string | null>(null);
  const [live, setLive] = useState("");
  const board = useRef<HTMLDivElement>(null);
  const pointer = useRef<{ x: number; y: number; key: string; day: number; session: number; moved: boolean } | null>(null);
  const reset = () => {
    setParts(tasks.filter((t) => t.at).map((t) => ({ task: t, ...t.at!, usage: Math.min(limit, Math.max(1, t.usage)), part: 1, parts: 1 })));
    setStack(tasks.filter((t) => !t.at && Number.isFinite(t.usage)));
    setHeld(null);
    setDetails(null);
  };

  useEffect(() => {
    if (mode !== "auto" || !autoRun) return;
    const delay = typeof autoRun === "number" ? autoRun : 800;
    const id = window.setTimeout(() => {
      const plan = planWeek(tasks, days.length, sessions.length, limit, minPiece, { day: now.day, session: now.session });
      setParts(plan.parts);
      setStack(plan.stack);
      onScheduled?.(plan.parts);
      setLive("Auto-schedule is done");
      if (loop) setMode("manual");
    }, delay);
    return () => window.clearTimeout(id);
  }, [mode, autoRun, tasks, days.length, sessions.length, limit, minPiece, now.day, now.session, onScheduled, loop]);

  const allocate = (task: ScheduledTask, usage: number, slot: WeekSlot, existing: ScheduledPart[]) => {
    const total = days.length * sessions.length;
    const start = slot.day * sessions.length + slot.session;
    const first = now.day * sessions.length + now.session;
    if (start < first) return null;
    const made: ScheduledPart[] = [];
    let left = usage;
    for (let n = 0; n < total - first && left > 0; n++) {
      const index = first + (start - first + n) % (total - first);
      const day = Math.floor(index / sessions.length), session = index % sessions.length;
      const used = existing.filter((p) => p.day === day && p.session === session).reduce((sum, p) => sum + p.usage, 0);
      const amount = Math.min(left, Math.max(0, limit - used));
      if (!amount) continue;
      made.push({ task, day, session, usage: amount, part: 1, parts: 1 });
      left -= amount;
    }
    if (left > 0) return null;
    made.forEach((p, i) => { p.part = i + 1; p.parts = made.length; });
    return made;
  };

  const place = (task: ScheduledTask, slot: WeekSlot) => {
    const made = allocate(task, Math.max(1, task.usage), slot, parts);
    if (!made) { setLive(`No room for ${task.title} in this week`); return; }
    setParts([...parts, ...made]);
    setStack((all) => all.filter((t) => t.id !== task.id));
    setLive(`${task.title} placed in ${typeof days[slot.day] === "string" ? days[slot.day] : (days[slot.day] as { name: string }).name} ${sessions[slot.session]}`);
    onPlace?.(task, made);
  };

  const move = (part: ScheduledPart, to: WeekSlot) => {
    const remaining = parts.filter((p) => p.task.id !== part.task.id);
    const usage = parts.filter((p) => p.task.id === part.task.id).reduce((sum, p) => sum + p.usage, 0);
    const made = allocate(part.task, usage, to, remaining);
    if (!made) { setLive(`No room for ${part.task.title} in this week`); return; }
    setParts([...remaining, ...made]);
    setLive(`${part.task.title} moved to ${typeof days[to.day] === "string" ? days[to.day] : (days[to.day] as { name: string }).name} ${sessions[to.session]}`);
    onMove?.(part, to);
  };

  const drop = (slot: WeekSlot, key = held?.key) => {
    if (!key) return;
    setHeld(null);
    if (key.startsWith("stack:")) {
      const task = stack.find((t) => t.id === key.slice(6));
      if (task) place(task, slot);
    } else {
      const part = parts.find((p) => `${p.task.id}-${p.part}` === key);
      if (part) move(part, slot);
    }
  };

  const startPointer = (event: PointerEvent<HTMLElement>, key: string, day: number, session: number) => {
    if (event.button !== 0) return;
    pointer.current = { x: event.clientX, y: event.clientY, key, day, session, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const movePointer = (event: PointerEvent<HTMLElement>) => {
    const drag = pointer.current;
    if (!drag || drag.moved || Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 6) return;
    drag.moved = true;
    setMode("manual");
    setHeld({ key: drag.key, day: drag.day, session: drag.session });
  };
  const endPointer = (event: PointerEvent<HTMLElement>) => {
    const drag = pointer.current;
    if (!drag?.moved) return;
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-srn-slot]");
    if (target && board.current?.contains(target)) drop({ day: Number(target.dataset.day), session: Number(target.dataset.session) }, drag.key);
    else setHeld(null);
  };

  const changeMode = (next: "auto" | "manual") => {
    if (next === mode) return;
    if (next === "manual") reset();
    else if (!autoRun) {
      const plan = planWeek(tasks, days.length, sessions.length, limit, minPiece, now);
      setParts(plan.parts);
      setStack(plan.stack);
      setLive("Auto-schedule is done");
      onScheduled?.(plan.parts);
    }
    setMode(next);
  };

  const usedBy = (day: number, session: number) => parts.filter((p) => p.day === day && p.session === session);
  const filtered = (t: ScheduledTask) => !filter || t.agent === filter;
  const agentList: ScheduledAgent[] = agents.length ? agents : Array.from(new Set(tasks.map((t) => t.agent).filter(Boolean) as string[])).map((name) => ({ name }));

  return (
    <section className={["ui-srn", className].filter(Boolean).join(" ")} aria-label="Scheduled runs">
      <header className="ui-srn__heading">
        <div><h3 className="ui-srn__title">{title}</h3><span className="ui-srn__note">{note}</span></div>
        <div className="ui-srn__tools">
          <div className="ui-srn__agents" aria-label="Agents">
            {agentList.map((agent) => (
              <button key={agent.name} type="button" aria-pressed={filter === agent.name} aria-label={agent.name} title={agent.name} onClick={() => setFilter((f) => (f === agent.name ? null : agent.name))} className="ui-srn__agent" data-on={filter === agent.name || undefined}>
                {agent.logo ?? <span>{agent.name.slice(0, 2).toUpperCase()}</span>}
              </button>
            ))}
          </div>
          <span className="ui-srn__count">{tasks.length} tasks</span>
          <div className="ui-srn__modes" role="radiogroup" aria-label="Scheduling" onKeyDown={(e) => {
            if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); changeMode(mode === "auto" ? "manual" : "auto"); }
          }}>
            {(["auto", "manual"] as const).map((m) => (
              <button key={m} type="button" role="radio" aria-checked={mode === m} className="ui-srn__mode" data-on={mode === m || undefined} onClick={() => changeMode(m)}>{m === "auto" ? "↻ Auto" : "Manual"}</button>
            ))}
          </div>
        </div>
      </header>

      <div className="ui-srn__week" ref={board} style={{ "--ui-srn-cols": String(days.length) } as CSSProperties}>
        <div className="ui-srn__stack-col">
          <div className="ui-srn__col-head">To schedule <span className="ui-srn__count">{stack.length}</span></div>
          <div className="ui-srn__stack">
            {stack.map((task) => (
              <button
                key={task.id}
                type="button"
                className="ui-srn__card ui-srn__card--stack"
                data-held={held?.key === `stack:${task.id}` || undefined}
                data-dim={!filtered(task) || undefined}
                aria-label={`${task.title}. ${task.agent ?? "No agent"} · ${Math.max(1, task.usage)}%. Press Enter for details, Space to pick up.`}
                onPointerDown={(e) => startPointer(e, `stack:${task.id}`, -1, -1)}
                onPointerMove={movePointer}
                onPointerUp={endPointer}
                onPointerCancel={() => { pointer.current = null; setHeld(null); }}
                onClick={() => { if (pointer.current?.moved) { pointer.current = null; return; } setDetails((d) => (d === task.id ? null : task.id)); }}
                onKeyDown={(e) => { if (e.key === " ") { e.preventDefault(); setMode("manual"); setHeld({ key: `stack:${task.id}`, day: -1, session: -1 }); } if (e.key === "Escape") setHeld(null); }}
              >
                <span className="ui-srn__card-title">{task.title}</span>
                {task.detail && <span className="ui-srn__card-detail">{task.agent} · {task.detail}</span>}
                <span className="ui-srn__card-foot"><i>◷</i> {Math.max(1, task.usage)}<i>◔</i> {Math.round(task.usage / 2)}<b>{Math.max(1, task.usage)}%</b></span>
                {details === task.id && <span className="ui-srn__details">{task.detail ?? "No details"}</span>}
              </button>
            ))}
            {stack.length === 0 && <span className="ui-srn__done">Everything is scheduled</span>}
          </div>
        </div>

        {days.map((day, di) => {
          const name = typeof day === "string" ? day : day.name;
          const date = typeof day === "string" ? "" : day.date ?? "";
          return (
            <div className="ui-srn__day" key={di}>
              <div className="ui-srn__col-head"><b>{name}</b> <span>{date}</span></div>
              {sessions.map((session, si) => {
                const slot = { day: di, session: si };
                const cards = usedBy(di, si);
                const used = cards.reduce((n, p) => n + p.usage, 0);
                const isNow = now.day === di && now.session === si;
                const isPast = di * sessions.length + si < now.day * sessions.length + now.session;
                return (
                  <div key={si} className="ui-srn__session" data-srn-slot data-day={di} data-session={si} data-past={isPast || undefined} data-now={isNow || undefined} data-aim={held && held.day === di && held.session === si || undefined} tabIndex={held && !isPast ? 0 : undefined} role={held && !isPast ? "button" : undefined} aria-label={held && !isPast ? `Place in ${name} ${session}` : undefined} onKeyDown={(e) => { if (held && (e.key === " " || e.key === "Enter")) { e.preventDefault(); drop(slot); } else if (e.key === "Escape") setHeld(null); }} onClick={() => held && drop(slot)}>
                    <span className="ui-srn__session-label">{session}</span>
                    <div className="ui-srn__slot">
                      {cards.map((part) => (
                        <button
                          key={`${part.task.id}-${part.part}`}
                          type="button"
                          className="ui-srn__card"
                          data-dim={filter && part.task.agent !== filter || undefined}
                          data-held={held?.key === `${part.task.id}-${part.part}` || undefined}
                          aria-label={`${part.task.title}, ${part.task.agent ?? "no agent"}${part.parts > 1 ? `, part ${part.part} of ${part.parts}` : ""}, ${part.usage}%. ${isPast ? "This session is over. Press Enter for details." : "Press Enter for details, Space to move."}`}
                          onPointerDown={(e) => { if (!isPast) startPointer(e, `${part.task.id}-${part.part}`, di, si); }}
                          onPointerMove={movePointer}
                          onPointerUp={endPointer}
                          onPointerCancel={() => { pointer.current = null; setHeld(null); }}
                          onKeyDown={(e) => { if (e.key === " " && !isPast) { e.preventDefault(); e.stopPropagation(); setMode("manual"); setHeld({ key: `${part.task.id}-${part.part}`, day: di, session: si }); } else if (e.key === "Escape") setHeld(null); }}
                          onClick={(e) => { e.stopPropagation(); if (pointer.current?.moved) { pointer.current = null; return; } if (!held) setDetails((d) => (d === `${part.task.id}-${part.part}` ? null : `${part.task.id}-${part.part}`)); }}
                        >
                          <span className="ui-srn__card-title">{part.task.title}{part.parts > 1 && ` · ${part.part}/${part.parts}`}</span>
                          {part.task.detail && <span className="ui-srn__card-detail">{part.task.agent} · {part.task.detail}</span>}
                          <span className="ui-srn__card-foot"><i>◷</i> {Math.round(part.usage / 2)}<i>◔</i> {Math.round(part.usage / 10)}<b>{part.usage}%</b></span>
                          {details === `${part.task.id}-${part.part}` && <span className="ui-srn__details">{part.task.detail}</span>}
                        </button>
                      ))}
                      <span className="ui-srn__meter"><i style={{ width: `${Math.min((used / limit) * 100, 100)}%` }} /></span>
                    </div>
                    {isNow && <span className="ui-srn__now" aria-hidden="true"><i /></span>}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
      <p className="ui-srn__sr" role="status" aria-live="polite">{live}</p>
    </section>
  );
}
