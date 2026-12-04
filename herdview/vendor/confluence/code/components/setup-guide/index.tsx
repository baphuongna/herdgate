/* Adapted from Affect UI (components/setup-guide-clean.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useId, useState } from "react";
import "./index.css";

export type SetupTask = { id: string; label: string; done?: boolean };
export type SetupGroup = { id: string; title: string; tasks: SetupTask[] };
export type SetupGuideProps = {
  groups?: SetupGroup[];
  title?: string;
  onEdit?: () => void;
  onClose?: () => void;
  onChange?: (done: string[]) => void;
  className?: string;
};

const DEFAULT_GROUPS: SetupGroup[] = [
  { id: "workspace", title: "Set up your workspace", tasks: [
    { id: "name", label: "Choose a workspace name" },
    { id: "invite", label: "Invite your teammates to collaborate" },
    { id: "calendar", label: "Connect your calendar" },
  ] },
  { id: "billing", title: "Set up billing", tasks: [
    { id: "payment", label: "Add a payment method" },
    { id: "plan", label: "Choose a plan" },
  ] },
  { id: "verify", title: "Verify your account", tasks: [
    { id: "email", label: "Confirm your email address", done: true },
  ] },
];

export function SetupGuide({ groups = DEFAULT_GROUPS, title = "Setup guide", onEdit, onClose, onChange, className }: SetupGuideProps) {
  const list = Array.isArray(groups) ? groups : [];
  const tasks = list.flatMap((group) => group.tasks ?? []);
  const [done, setDone] = useState(() => tasks.filter((task) => task.done).map((task) => task.id));
  const [open, setOpen] = useState<string | null>(() => list[0]?.id ?? null);
  const [minimized, setMinimized] = useState(false);
  const id = useId();
  const count = tasks.filter((task) => done.includes(task.id)).length;

  function toggleTask(task: SetupTask, group: SetupGroup) {
    const next = done.includes(task.id) ? done.filter((value) => value !== task.id) : [...done, task.id];
    setDone(next);
    onChange?.(next);
    if (group.tasks.every((item) => next.includes(item.id))) {
      setOpen(list[list.indexOf(group) + 1]?.id ?? null);
    }
  }

  return (
    <section className={["ui-sgdc", className].filter(Boolean).join(" ")} aria-label={title}>
      <header className="ui-sgdc__head">
        <h3 className="ui-sgdc__title" title={title} dir="auto">{title}</h3>
        <div className="ui-sgdc__actions">
          {onEdit && <button type="button" className="ui-sgdc__edit" onClick={onEdit}>Edit</button>}
          <button type="button" className="ui-sgdc__icon-btn" aria-label={minimized ? "Expand setup guide" : "Minimize setup guide"} aria-expanded={!minimized} onClick={() => setMinimized(!minimized)}>
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={minimized ? "M9.5 2h4v4M13.5 2 9 6.5M6.5 14h-4v-4M2.5 14 7 9.5" : "M9.5 2.5v4h4M9.5 6.5l4.5-4.5M6.5 13.5v-4h-4M6.5 9.5 2 14"} /></svg>
          </button>
          {onClose && <button type="button" className="ui-sgdc__icon-btn" aria-label="Close setup guide" onClick={onClose}><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8" /></svg></button>}
        </div>
      </header>
      <div className="ui-sgdc__progress">
        <span className="ui-sgdc__track" role="progressbar" aria-label={`${title} progress`} aria-valuemin={0} aria-valuemax={tasks.length} aria-valuenow={count}><span className="ui-sgdc__fill" style={{ transform: `scaleX(${tasks.length ? count / tasks.length : 0})` }} /></span>
        <span className="ui-sgdc__count" aria-hidden="true">{count}/{tasks.length}</span>
      </div>
      <div className="ui-sgdc__body" data-hidden={minimized || undefined}>
        <div className="ui-sgdc__groups" inert={minimized || undefined}>
          {list.map((group, groupIndex) => {
            const isOpen = open === group.id;
            const completed = group.tasks.every((task) => done.includes(task.id));
            const current = group.tasks.findIndex((task) => !done.includes(task.id));
            const panelId = `${id}-${groupIndex}`;
            return <div className="ui-sgdc__group" key={group.id} data-open={isOpen || undefined}>
              <button type="button" className="ui-sgdc__group-head" aria-expanded={isOpen} aria-controls={panelId} onClick={() => setOpen(isOpen ? null : group.id)}>
                <span className="ui-sgdc__group-title" data-done={completed || undefined} dir="auto">{group.title}</span>
                <svg className="ui-sgdc__chevron" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m4.5 6.25 3.5 3.5 3.5-3.5" /></svg>
              </button>
              <div className="ui-sgdc__panel" id={panelId} inert={!isOpen || undefined}>
                <ul className="ui-sgdc__tasks">{group.tasks.map((task, index) => {
                  const checked = done.includes(task.id);
                  const state = checked ? "done" : index === current ? "current" : "locked";
                  return <li key={task.id}><button type="button" className="ui-sgdc__task" data-state={state} aria-pressed={checked} disabled={state === "locked"} onClick={() => toggleTask(task, group)}>
                    <span className="ui-sgdc__mark" aria-hidden="true">{state === "locked" ? <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.1"><circle cx="8" cy="8" r="6.5" strokeDasharray="2 2" /></svg> : checked ? <svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="7" fill="currentColor" /><path d="m4.5 8 2.3 2.3 4.7-4.7" fill="none" stroke="var(--ui-sgdc-on-accent)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg> : null}</span>
                    <span className="ui-sgdc__task-label" dir="auto">{task.label}</span>
                  </button></li>;
                })}</ul>
              </div>
            </div>;
          })}
        </div>
      </div>
    </section>
  );
}
