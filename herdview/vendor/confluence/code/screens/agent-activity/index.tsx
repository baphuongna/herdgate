"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import "./index.css";

export type ActivityApp = { id: string; name: string; account?: string; logo?: ReactNode; tile?: string; icon?: ReactNode };
export type ActivityItem = { id: string; at: number; app: string; text: string; task?: string; by: "auto" | "approved"; rule?: string; approvedAt?: number; details?: { label: string; value: string }[]; preview?: string; undo?: { until: number; how: string }; final?: string; undone?: boolean; cost?: number };
export type AgentActivityProps = { apps?: ActivityApp[]; items?: ActivityItem[]; defaultSelected?: string | null; onUndo?: (item: ActivityItem) => void; onOpenTask?: (task: string) => void; onSelect?: (id: string) => void; onNavigate?: (label: string) => void; loading?: boolean; empty?: boolean; className?: string };

const apps: ActivityApp[] = [
  { id: "gmail", name: "Gmail", account: "alex@fieldwork.co", logo: <span className="aa-gmail">M</span> },
  { id: "stripe", name: "Stripe", account: "Fieldwork", tile: "#635bff", logo: <b>S</b> },
  { id: "slack", name: "Slack", account: "Fieldwork", logo: <span className="aa-slack">✣</span> },
  { id: "github", name: "GitHub", account: "fieldwork", tile: "#202124", logo: <b>◉</b> },
  { id: "calendar", name: "Google Calendar", account: "alex@fieldwork.co", logo: <span className="aa-calendar">31</span> },
  { id: "drive", name: "Google Drive", account: "alex@fieldwork.co", logo: <span className="aa-drive">▲</span> },
];
const now = Date.now();
const minute = 60_000;
const sample: ActivityItem[] = [
  { id: "a1", at: now - 12 * minute, app: "gmail", text: "Sent the weekly update to Priya Shah", task: "Weekly update", by: "approved", rule: "Send email to clients", approvedAt: now - 14 * minute, details: [{ label: "To", value: "priya.shah@northwind.com" }, { label: "Subject", value: "Northwind – week 46" }], preview: "Hi Priya – three things shipped this week, and one needs your answer: the v1 end date. Details below.", undo: { until: now + 18 * minute, how: "Recalls the email – it's still unread" }, cost: .04 },
  { id: "a2", at: now - 38 * minute, app: "stripe", text: "Refunded 38 € to Hannah Kim", task: "Billing webhooks", by: "auto", rule: "Issue refunds · up to 50 €", details: [{ label: "Customer", value: "Hannah Kim" }, { label: "Amount", value: "38,00 €" }, { label: "Reason", value: "Charged twice on Nov 18" }], final: "Refunds can't be taken back – the money is on its way.", cost: .02 },
  { id: "a3", at: now - 64 * minute, app: "slack", text: "Posted the staging link in #platform", task: "Billing webhooks", by: "auto", rule: "Post to Slack", details: [{ label: "Channel", value: "#platform" }], preview: "Staging is ready for review.", undo: { until: now + 40 * minute, how: "Deletes the message" }, cost: .01 },
  { id: "a4", at: now - 95 * minute, app: "github", text: "Opened pull request #482 – Retry failed billing webhooks", task: "Billing webhooks", by: "auto", rule: "Open pull requests", undo: { until: now + 60 * minute, how: "Closes the pull request" }, cost: .08 },
  { id: "a5", at: now - 180 * minute, app: "calendar", text: "Booked a review call with Tom Becker for Thursday 10:30", task: "Onboarding emails", by: "approved", rule: "Create calendar events", undo: { until: now + 60 * minute, how: "Cancels the event" }, cost: .03 },
  { id: "a6", at: now - 240 * minute, app: "drive", text: "Created “Northwind – ingest design” in Clients", task: "Ingest pipeline", by: "auto", rule: "Create documents", undo: { until: now + 60 * minute, how: "Moves the document to trash" }, cost: .05 },
  { id: "a7", at: now - 26 * 60 * minute, app: "github", text: "Merged #479 – Move our apps to API v2", task: "API migration", by: "approved", final: "This pull request has already been merged.", cost: .06 },
  { id: "a8", at: now - 29 * 60 * minute, app: "gmail", text: "Sent an invoice reminder to Lumen Studio", task: "Billing webhooks", by: "approved", undone: true, cost: .02 },
  { id: "a9", at: now - 31 * 60 * minute, app: "slack", text: "Asked Tom Becker for the staging keys", task: "Billing webhooks", by: "approved", final: "This message can no longer be taken back.", cost: .01 },
];
const time = (at: number) => new Intl.DateTimeFormat("en", { hour: "2-digit", minute: "2-digit", hour12: false }).format(at);
const relative = (at: number) => { const m = Math.max(1, Math.round((Date.now() - at) / minute)); return m < 60 ? `${m} minutes ago` : m < 1440 ? `${Math.round(m / 60)} hours ago` : `${Math.round(m / 1440)} days ago`; };
const day = (at: number) => { const date = new Date(at); const today = new Date(); if (date.toDateString() === today.toDateString()) return "Today"; const yesterday = new Date(today); yesterday.setDate(today.getDate() - 1); return date.toDateString() === yesterday.toDateString() ? "Yesterday" : new Intl.DateTimeFormat("en", { month: "long", day: "numeric" }).format(date); };
const nav = [["◉", "Thread"], ["▱", "Inbox"], ["☷", "Tasks"], ["✺", "Memory"], ["▦", "Schedules"], ["▣", "Activity"], ["▥", "Usage"], ["⬡", "Permissions"], ["⚙", "Settings"]];

export default function AgentActivity({ apps: appList = apps, items = sample, defaultSelected = "a1", onUndo, onOpenTask, onSelect, onNavigate, loading = false, empty = false, className = "" }: AgentActivityProps) {
  const [clock, setClock] = useState(now);
  useEffect(() => { const timer = setInterval(() => setClock(Date.now()), 30_000); return () => clearInterval(timer); }, []);
  const [filter, setFilter] = useState("All");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string | null>(defaultSelected);
  const [undone, setUndone] = useState<string[]>([]);
  const [announcement, setAnnouncement] = useState("");
  const search = useRef<HTMLInputElement>(null);
  const all = useMemo(() => (empty ? [] : items).map(item => ({ ...item, undone: item.undone || undone.includes(item.id) })).sort((a, b) => b.at - a.at), [items, empty, undone]);
  const filters = ["All", "On its own", "You approved", "Undone"];
  const counts = [all.length, all.filter(item => item.by === "auto").length, all.filter(item => item.by === "approved").length, all.filter(item => item.undone).length];
  const visible = all.filter(item => (filter === "All" || (filter === "On its own" && item.by === "auto") || (filter === "You approved" && item.by === "approved") || (filter === "Undone" && item.undone)) && `${item.text} ${item.task ?? ""} ${appList.find(app => app.id === item.app)?.name ?? ""}`.toLowerCase().includes(query.toLowerCase()));
  const groups = [...new Set(visible.map(item => day(item.at)))];
  const current = all.find(item => item.id === selected);
  const getApp = (id: string) => appList.find(app => app.id === id);
  const canUndo = (item: ActivityItem) => !item.undone && !!item.undo && item.undo.until > clock;
  const choose = (id: string) => { setSelected(id); onSelect?.(id); };
  const undo = (item: ActivityItem) => { if (!canUndo(item)) return; setUndone(ids => [...ids, item.id]); setAnnouncement(`Undone: ${item.text}`); onUndo?.(item); };
  const onKeys = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    const rows = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>(".aa-row"));
    if (target instanceof HTMLInputElement) { if (event.key === "Escape") { setQuery(""); target.blur(); } else if (event.key === "ArrowDown") { event.preventDefault(); rows[0]?.focus(); } return; }
    if (event.key === "/") { event.preventDefault(); search.current?.focus(); return; }
    const index = rows.indexOf(document.activeElement as HTMLButtonElement);
    if (["j", "k", "ArrowDown", "ArrowUp"].includes(event.key)) { event.preventDefault(); const next = event.key === "j" || event.key === "ArrowDown" ? index + 1 : index < 0 ? 0 : index - 1; rows[Math.max(0, Math.min(rows.length - 1, next))]?.focus(); }
    if (event.key.toLowerCase() === "u") { const item = visible[index] ?? current; if (item) undo(item); }
  };
  const logo = (app?: ActivityApp) => <span className="aa-logo" style={{ background: app?.tile }}>{app?.logo ?? app?.icon ?? app?.name?.[0] ?? "•"}</span>;
  return <div className={`aa-screen ${className}`} onKeyDown={onKeys}>
    <aside className="aa-sidebar"><div className="aa-workspace"><span className="aa-workspace-logo">F</span><strong>Fieldwork</strong><span>⌄</span><span className="aa-collapse">◧</span></div><button className="aa-side-search" onClick={() => search.current?.focus()}>⌕ <span>Search...</span><kbd>⌘ K</kbd></button><nav aria-label="Main menu">{nav.map(([icon, label], i) => <div key={label}>{i === 4 && <div className="aa-nav-heading">Workspace</div>}<button className={label === "Activity" ? "active" : ""} aria-current={label === "Activity" ? "page" : undefined} onClick={() => onNavigate?.(label)}><span>{icon}</span>{label}{label === "Inbox" && <small>5</small>}</button></div>)}</nav><button className="aa-profile"><span>AM</span>Alex Morgan <b>⌃</b></button></aside>
    <main className="aa-main"><header className="aa-toolbar"><h1>Activity</h1><div role="tablist" aria-label="Show" className="aa-tabs">{filters.map((name, i) => <button role="tab" aria-selected={filter === name} key={name} onClick={() => setFilter(name)} onKeyDown={e => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); const next = (i + (e.key === "ArrowRight" ? 1 : 3)) % 4; setFilter(filters[next]); (e.currentTarget.parentElement?.children[next] as HTMLElement)?.focus(); } }}>{name} <span>{counts[i]}</span></button>)}</div><label className="aa-search">⌕ <input ref={search} type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search activity" aria-label="Search activity" /></label></header>
      <div className="aa-feed">{loading ? <div className="aa-loading" aria-label="Loading activity">{Array.from({ length: 7 }, (_, i) => <span key={i} />)}</div> : visible.length ? groups.map(group => <section key={group}><h2>{group} <span>{visible.filter(item => day(item.at) === group).length}</span></h2><ul>{visible.filter(item => day(item.at) === group).map(item => { const app = getApp(item.app); return <li key={item.id} className={selected === item.id ? "selected" : ""}><button className="aa-row" onClick={() => choose(item.id)} aria-current={selected === item.id ? "true" : undefined} aria-label={`${time(item.at)}, ${item.text}, in ${app?.name ?? item.app}${item.task ? `, for ${item.task}` : ""}, ${item.by === "auto" ? "On its own" : "You approved"}${item.undone ? ", Undone" : ""}`}><time>{time(item.at)}</time>{logo(app)}<span className="aa-row-copy"><span>{item.text}</span><small><i className={item.by} /> {item.by === "auto" ? "On its own" : "You approved"}{item.task && <> · {item.task}</>}</small></span></button>{item.undone ? <span className="aa-row-status">Undone</span> : canUndo(item) ? <button className="aa-undo" onClick={() => undo(item)} aria-label={`Undo: ${item.text}`}>↶ &nbsp;Undo</button> : <span className="aa-row-status">⊙ Final</span>}</li>; })}</ul></section>) : <div className="aa-empty"><strong>{all.length ? "No activity found" : "Nothing yet"}</strong><p>{all.length ? "Try a different search or filter." : "What your agent does will show up here."}</p>{!all.length && <button onClick={() => onNavigate?.("Permissions")}>Set permissions</button>}</div>}</div></main>
    <aside className="aa-detail" aria-label="Step">{current ? <><header><span>▣ &nbsp;{current.text}</span><button onClick={() => setSelected(null)} aria-label="Close step">×</button></header><div className="aa-detail-body" key={current.id}><div className="aa-detail-title">{logo(getApp(current.app))}<div><strong>{current.text}</strong><small>{getApp(current.app)?.name} · {getApp(current.app)?.account}</small></div></div><dl className="aa-facts"><dt>When</dt><dd>{day(current.at)} {time(current.at)} <span>· {relative(current.at)}</span></dd>{current.task && <><dt>Task</dt><dd><button onClick={() => onOpenTask ? onOpenTask(current.task!) : onNavigate?.("Tasks")}>{current.task} &nbsp;›</button></dd></>}{current.cost !== undefined && <><dt>Cost</dt><dd>€{current.cost.toFixed(2)}</dd></>}</dl><h3>What happened</h3><div className="aa-detail-card">{current.details?.map(detail => <div className="aa-detail-line" key={detail.label}><span>{detail.label}</span><span>{detail.value}</span></div>)}{current.preview && <blockquote>{current.preview}</blockquote>}{!current.details?.length && !current.preview && <p>{current.text}</p>}</div><h3>Why it could</h3><div className="aa-detail-card"><strong><i className={current.by} /> {current.by === "auto" ? "On its own" : "You approved"}</strong><p>{current.by === "auto" ? "Allowed by your permissions" : `You approved it ${current.approvedAt ? relative(current.approvedAt) : "before it ran"}`}</p>{current.rule && <p>{current.rule} <button onClick={() => onNavigate?.("Permissions")}>Permissions ↗</button></p>}</div><h3>Taking it back</h3><div className="aa-detail-card">{current.undone ? "Undone" : canUndo(current) ? <><p>{current.undo?.how}</p><p>Possible for {Math.max(1, Math.ceil(((current.undo?.until ?? 0) - clock) / minute))} more minutes</p><button className="aa-undo aa-detail-undo" onClick={() => undo(current)}>↶ &nbsp;Undo</button></> : <p>{current.final ?? "This step can no longer be taken back."}</p>}</div></div></> : <div className="aa-detail-empty">Select a step to see what happened</div>}</aside><span className="aa-sr" aria-live="polite">{announcement}</span>
  </div>;
}
