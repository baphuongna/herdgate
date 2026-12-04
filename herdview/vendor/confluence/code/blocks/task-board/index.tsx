"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import "./index.css";
import "./dialog.css";

export type TaskStatus = { id: string; label: string };
export type TaskLabel = { id: string; label: string; color: string };
export type TaskPerson = { id: string; name: string; avatar?: string };
export type Task = { key: string; title: string; status: string; priority: number; labels: string[]; assignee?: string; estimate?: string; created?: string; dueIn?: string; subtasks?: string; pullRequest?: string };
export type TaskBoardProps = { tasks: Task[]; statuses: TaskStatus[]; labels: TaskLabel[]; people: TaskPerson[]; path: string[]; onChange: (tasks: Task[]) => void };

function Priority({ value }: { value: number }) {
  return <svg className="ui-tbc__prio" data-level={Math.min(value, 3)} viewBox="0 0 15 15" aria-label={`Priority ${value}`} role="img">{[0, 1, 2].map((i) => <rect key={i} x={1 + i * 4.5} y={10 - i * 3} width="3" height={4 + i * 3} rx="1" data-on={value > i ? "" : undefined} />)}</svg>;
}
function Status({ index }: { index: number }) {
  return <span className="ui-tbc__status" aria-hidden="true"><svg viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="1.5" strokeDasharray={index === 0 ? "2 2" : undefined} />{index === 2 && <path d="M8 2a6 6 0 0 1 0 12Z" fill="currentColor" />}{index === 3 && <path d="m4.5 8 2.3 2.3 4.7-5" stroke="currentColor" strokeWidth="1.5" />}</svg></span>;
}

export function TaskBoard({ tasks, statuses, labels, people, path, onChange }: TaskBoardProps) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<string[]>([]);
  const [filterOpen, setFilterOpen] = useState(false);
  const [compact, setCompact] = useState(false);
  const [favorite, setFavorite] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const filterButton = useRef<HTMLButtonElement>(null);
  const selectedTask = tasks.find((task) => task.key === selected);
  const shown = tasks.filter((task) => `${task.key} ${task.title}`.toLowerCase().includes(query.toLowerCase()) && (!filter.length || filter.some((label) => task.labels.includes(label))));
  const update = (key: string, patch: Partial<Task>) => onChange(tasks.map((task) => task.key === key ? { ...task, ...patch } : task));
  const open = (key: string) => { setSelected(key); dialog.current?.showModal(); };
  const close = () => dialog.current?.close();
  const drop = (status: string, before?: string) => {
    if (!dragging || dragging === before) return;
    const item = tasks.find((task) => task.key === dragging);
    if (!item) return;
    const next = tasks.filter((task) => task.key !== dragging);
    const index = before ? next.findIndex((task) => task.key === before) : -1;
    next.splice(index < 0 ? next.length : index, 0, { ...item, status });
    onChange(next); setDragging(null); setOver(null);
  };
  const add = (status: string) => {
    const title = newTitle.trim();
    if (!title) return;
    let number = 1;
    while (tasks.some((task) => task.key === `TASK-${number}`)) number++;
    const key = `TASK-${number}`;
    onChange([...tasks, { key, title, status, priority: 0, labels: [] }]);
    setAdding(null); setNewTitle("");
    requestAnimationFrame(() => document.getElementById(`task-${key}`)?.focus());
  };
  useEffect(() => {
    if (!filterOpen) return;
    const handle = (event: globalThis.KeyboardEvent) => { if (event.key === "Escape") { setFilterOpen(false); filterButton.current?.focus(); } };
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, [filterOpen]);
  const onNewKey = (event: KeyboardEvent<HTMLInputElement>) => { if (event.key === "Escape") { setAdding(null); setNewTitle(""); } };
  return <div className="ui-tbc" data-compact={compact ? "" : undefined}>
    <header className="ui-tbc__bar"><nav className="ui-tbc__path" aria-label="Breadcrumb">{path.map((part, i) => <span key={`${part}-${i}`} className="ui-tbc__crumb" aria-current={i === path.length - 1 ? "page" : undefined}><span className="ui-tbc__clip">{part}</span>{i < path.length - 1 && <i>/</i>}</span>)}<button type="button" className="ui-tbc__icon ui-tbc__star" aria-label={favorite ? "Remove from favorites" : "Add to favorites"} aria-pressed={favorite} onClick={() => setFavorite(!favorite)}>☆</button></nav>
      <div className="ui-tbc__tools"><span className="ui-tbc__count">{shown.length} tasks</span><label className="ui-tbc__search"><span aria-hidden="true">⌕</span><input type="search" placeholder="Search" aria-label="Search tasks" value={query} onChange={(e) => setQuery(e.target.value)} /></label><div className="ui-tbc__menu-wrap"><button ref={filterButton} type="button" className="ui-tbc__tool" aria-label="Filter by label" aria-expanded={filterOpen} onClick={() => setFilterOpen(!filterOpen)}>⚑ <span className="ui-tbc__tool-text--fold">Labels</span>{filter.length > 0 && <span className="ui-tbc__badge">{filter.length}</span>}</button>{filterOpen && <div className="ui-tbc__menu" role="group" aria-label="Filter by label"><span className="ui-tbc__menu-title">Filter by label</span>{labels.map((label) => <button type="button" key={label.id} className="ui-tbc__menu-item" aria-pressed={filter.includes(label.id)} onClick={() => setFilter(filter.includes(label.id) ? filter.filter((id) => id !== label.id) : [...filter, label.id])}><span className="ui-tbc__swatch" style={{ background: label.color }} />{label.label}{filter.includes(label.id) && <span className="ui-tbc__check">✓</span>}</button>)}{filter.length > 0 && <button type="button" className="ui-tbc__menu-item ui-tbc__menu-clear" onClick={() => setFilter([])}>Clear filters</button>}</div>}</div><button type="button" className="ui-tbc__tool" aria-label="Compact cards" aria-pressed={compact} onClick={() => setCompact(!compact)}>▤</button></div>
    </header>
    <div className="ui-tbc__columns">{statuses.map((status, index) => { const items = shown.filter((task) => task.status === status.id); return <section className="ui-tbc__column" key={status.id} aria-label={status.label} data-over={over === status.id ? "" : undefined} onDragOver={(e) => { e.preventDefault(); setOver(status.id); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null); }} onDrop={(e) => { e.preventDefault(); drop(status.id); }}><div className="ui-tbc__col-head"><Status index={index} /><span className="ui-tbc__col-title">{status.label}</span><span className="ui-tbc__col-count">{items.length}</span></div><div className="ui-tbc__cards">{items.map((task) => { const person = people.find((p) => p.id === task.assignee); const taskLabels = labels.filter((label) => task.labels.includes(label.id)); return <button type="button" id={`task-${task.key}`} key={task.key} className="ui-tbc__card" aria-label={`${task.key} ${task.title}`} draggable onDragStart={() => setDragging(task.key)} onDragEnd={() => { setDragging(null); setOver(null); }} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); e.stopPropagation(); drop(status.id, task.key); }} onClick={() => open(task.key)}><span className="ui-tbc__card-title"><span className="ui-tbc__prio-slot"><Priority value={task.priority} /></span><span className="ui-tbc__title-text">{task.title}</span></span><span className="ui-tbc__card-text"><span className="ui-tbc__line"><span className="ui-tbc__key">{task.key}</span>{task.estimate && ` · Estimate ${task.estimate}`}{task.created && ` · Created ${task.created}`}</span><span className="ui-tbc__tags" data-empty={!taskLabels.length ? "" : undefined}>{taskLabels.length ? taskLabels.slice(0, 3).map((label) => <span className="ui-tbc__tag" key={label.id}><span className="ui-tbc__swatch" style={{ background: label.color }} />{label.label}</span>) : "No labels"}</span></span><span className="ui-tbc__foot"><span className="ui-tbc__state"><Status index={index} />{status.label}</span><span className="ui-tbc__counts">{task.dueIn || task.subtasks || task.pullRequest}</span>{person && <span className="ui-tbc__avatar ui-tbc__avatar--initials" role="img" aria-label={person.name} style={{ width: 24, height: 24 }}>{person.name.split(" ").map((part) => part[0]).join("")}</span>}</span></button>; })}{adding === status.id ? <form className="ui-tbc__new" onSubmit={(e) => { e.preventDefault(); add(status.id); }}><input autoFocus aria-label={`New task in ${status.label}`} placeholder="Task title" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} onKeyDown={onNewKey} /></form> : <button type="button" className="ui-tbc__add" aria-label={`Add task to ${status.label}`} onClick={() => { setAdding(status.id); setNewTitle(""); }}>＋</button>}</div></section>; })}</div>
    <dialog ref={dialog} className="ui-tbc__panel task-board-dialog" aria-label="Task details" onClose={() => setSelected(null)}>{selectedTask && <><div className="ui-tbc__panel-head"><span className="ui-tbc__panel-key">{selectedTask.key}</span><button type="button" className="ui-tbc__icon" aria-label="Close task details" onClick={close}>×</button></div><textarea className="ui-tbc__title-input" aria-label="Task title" value={selectedTask.title} onChange={(e) => update(selectedTask.key, { title: e.target.value })} /><span className="ui-tbc__panel-title">Properties</span><dl className="ui-tbc__fields"><div><dt>Status</dt><dd className="ui-tbc__choices">{statuses.map((status) => <label className="ui-tbc__choice" key={status.id}><input type="radio" name="task-status" checked={selectedTask.status === status.id} onChange={() => update(selectedTask.key, { status: status.id })} />{status.label}</label>)}</dd></div><div><dt>Priority</dt><dd className="ui-tbc__choices">{["None", "Low", "Medium", "High", "Urgent"].map((name, i) => <label className="ui-tbc__choice" key={name}><input type="radio" name="task-priority" checked={selectedTask.priority === i} onChange={() => update(selectedTask.key, { priority: i })} />{name}</label>)}</dd></div><div><dt>Labels</dt><dd className="ui-tbc__choices">{labels.map((label) => <button type="button" className="ui-tbc__choice" key={label.id} aria-pressed={selectedTask.labels.includes(label.id)} onClick={() => update(selectedTask.key, { labels: selectedTask.labels.includes(label.id) ? selectedTask.labels.filter((id) => id !== label.id) : [...selectedTask.labels, label.id] })}><span className="ui-tbc__swatch" style={{ background: label.color }} />{label.label}</button>)}</dd></div><div><dt>Assignee</dt><dd className="ui-tbc__choices">{people.map((person) => <button type="button" className="ui-tbc__choice" key={person.id} aria-pressed={selectedTask.assignee === person.id} onClick={() => update(selectedTask.key, { assignee: selectedTask.assignee === person.id ? undefined : person.id })}>{person.name}</button>)}</dd></div></dl><footer className="ui-tbc__panel-foot"><span>{selectedTask.created && `Created ${selectedTask.created}`}</span><button type="button" className="ui-tbc__delete" onClick={() => { onChange(tasks.filter((task) => task.key !== selectedTask.key)); close(); }}>Delete task</button></footer></>}</dialog>
  </div>;
}
