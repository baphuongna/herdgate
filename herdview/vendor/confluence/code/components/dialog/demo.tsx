/* Adapted from Affect UI (components/dialog-clean demo), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useState, type ReactNode } from "react";
import { AlertDialog, Dialog } from "./index";
import { Button } from "../button";
import "./demo.css";

/* The two tool icons, exactly as extracted from the upstream preview. */
const pencil = (
  <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" color="currentColor" className="" strokeWidth="1.6" stroke="currentColor">
    <path d="M16.4249 4.60509L17.4149 3.6151C18.2351 2.79497 19.5648 2.79497 20.3849 3.6151C21.205 4.43524 21.205 5.76493 20.3849 6.58507L19.3949 7.57506M16.4249 4.60509L9.76558 11.2644C9.25807 11.772 8.89804 12.4078 8.72397 13.1041L8 16L10.8959 15.276C11.5922 15.102 12.228 14.7419 12.7356 14.2344L19.3949 7.57506M16.4249 4.60509L19.3949 7.57506" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.6" />
    <path d="M18.9999 13.5C18.9999 16.7875 18.9999 18.4312 18.092 19.5376C17.9258 19.7401 17.7401 19.9258 17.5375 20.092C16.4312 21 14.7874 21 11.4999 21H11C7.22876 21 5.34316 21 4.17159 19.8284C3.00003 18.6569 3 16.7712 3 13V12.5C3 9.21252 3 7.56879 3.90794 6.46244C4.07417 6.2599 4.2599 6.07417 4.46244 5.90794C5.56879 5 7.21252 5 10.5 5" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6" />
  </svg>
);

const trash = (
  <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" color="currentColor" className="" strokeWidth="1.6" stroke="currentColor">
    <path d="M19.5 5.5L18.8803 15.5251C18.7219 18.0864 18.6428 19.3671 18.0008 20.2879C17.6833 20.7431 17.2747 21.1273 16.8007 21.416C15.8421 22 14.559 22 11.9927 22C9.42312 22 8.1383 22 7.17905 21.4149C6.7048 21.1257 6.296 20.7408 5.97868 20.2848C5.33688 19.3626 5.25945 18.0801 5.10461 15.5152L4.5 5.5" stroke="currentColor" strokeLinecap="round" strokeWidth="1.6" />
    <path d="M3 5.5H21M16.0557 5.5L15.3731 4.09173C14.9196 3.15626 14.6928 2.68852 14.3017 2.39681C14.215 2.3321 14.1231 2.27454 14.027 2.2247C13.5939 2 13.0741 2 12.0345 2C10.9688 2 10.436 2 9.99568 2.23412C9.8981 2.28601 9.80498 2.3459 9.71729 2.41317C9.32164 2.7167 9.10063 3.20155 8.65861 4.17126L8.05292 5.5" stroke="currentColor" strokeLinecap="round" strokeWidth="1.6" />
    <path d="M9.5 16.5L9.5 10.5" stroke="currentColor" strokeLinecap="round" strokeWidth="1.6" />
    <path d="M14.5 16.5L14.5 10.5" stroke="currentColor" strokeLinecap="round" strokeWidth="1.6" />
  </svg>
);

const BLUE_ON = [0, 1, 2, 4, 6, 7, 8];
const PURPLE_ON = [0, 1, 2, 4, 6, 8];
const Mark = ({ tone }: { tone: string }) => {
  const on = tone === "purple" ? PURPLE_ON : BLUE_ON;
  return (
    <span className="dlg-demo__mark" data-tone={tone} aria-hidden="true">
      {Array.from({ length: 9 }, (_, i) => <i key={i} data-on={on.includes(i) ? "" : undefined} />)}
    </span>
  );
};

type Agent = {
  id: string;
  name: string;
  meta: string;
  tone: string;
  runs: number;
  instructions: string;
};

const initialAgents: Agent[] = [
  {
    id: "release-notes-writer",
    name: "Release notes writer",
    meta: "Every Monday · posts to #eng-updates",
    tone: "blue",
    runs: 14,
    instructions: "Sum up last week's merged pull requests in plain words. Group them by area, leave out chores and dependency bumps.",
  },
  {
    id: "inbox-triage",
    name: "Inbox triage",
    meta: "On every new email · labels and drafts replies",
    tone: "purple",
    runs: 212,
    instructions: "Label each email by team and urgency. Draft a reply when the answer is in our docs, never send it.",
  },
];

/** The preview from the upstream page: an agents list with the edit dialog open over it. */
export function DialogDemo() {
  const [agents, setAgents] = useState(initialAgents);
  const [deleted, setDeleted] = useState<Record<string, boolean>>({});
  const [editing, setEditing] = useState<Agent | null>(initialAgents[0]);
  const [name, setName] = useState(initialAgents[0].name);
  const [instructions, setInstructions] = useState(initialAgents[0].instructions);

  const edit = (agent: Agent) => {
    setEditing(agent);
    setName(agent.name);
    setInstructions(agent.instructions);
  };

  const save = () => {
    if (editing) setAgents((current) => current.map((a) => (a.id === editing.id ? { ...a, name, instructions } : a)));
    setEditing(null);
  };

  const remove = (id: string) => setDeleted((current) => ({ ...current, [id]: true }));
  const undo = (id: string) => setDeleted((current) => ({ ...current, [id]: false }));

  const tools = (agent: Agent): ReactNode => (
    <span className="dlg-demo__tools">
      <Button variant="secondary" size="sm" icon={pencil} onClick={() => edit(agent)}>Edit</Button>
      <AlertDialog
        trigger={<Button variant="ghost" size="sm" icon={trash} aria-label={`Delete ${agent.name}`} title="Delete" />}
        title={`Delete ${agent.name}?`}
        description={`It stops running, and its ${agent.runs} past runs are deleted with it. This can't be undone.`}
        confirmLabel="Delete agent"
        cancelLabel="Keep it"
        danger
        onConfirm={() => remove(agent.id)}
      />
    </span>
  );

  return (
    <div className="dlg-demo">
      <section className="dlg-demo__frame" aria-label="Agents">
        <header className="dlg-demo__top">
          <span className="dlg-demo__heading">Agents</span>
          <span className="dlg-demo__count">{agents.filter((a) => !deleted[a.id]).length}</span>
        </header>
        <ul className="dlg-demo__list">
          {agents.map((agent) => (
            <li key={agent.id} className="dlg-demo__row" data-deleted={deleted[agent.id] || undefined}>
              {deleted[agent.id] ? (
                <>
                  <span className="dlg-demo__gone">{agent.name} was deleted</span>
                  <span className="dlg-demo__tools">
                    <Button variant="ghost" size="sm" data-undo={agent.id} onClick={() => undo(agent.id)}>Undo</Button>
                  </span>
                </>
              ) : (
                <>
                  <Mark tone={agent.tone} />
                  <span className="dlg-demo__text">
                    <span className="dlg-demo__name">{agent.name}</span>
                    <span className="dlg-demo__meta">{agent.meta}</span>
                  </span>
                  {tools(agent)}
                </>
              )}
            </li>
          ))}
        </ul>
        <Dialog
          open={!!editing}
          onOpenChange={(open) => { if (!open) setEditing(null); }}
          contained
          title="Edit agent"
          description="Changes apply from its next run."
          footer={<><Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button><Button variant="primary" onClick={save}>Save</Button></>}
        >
          <form className="dlg-demo__form">
            <label className="dlg-demo__field">
              <span>Name</span>
              <input className="dlg-demo__input" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label className="dlg-demo__field">
              <span>Instructions</span>
              <textarea className="dlg-demo__input" rows={4} value={instructions} onChange={(e) => setInstructions(e.target.value)} />
            </label>
          </form>
        </Dialog>
      </section>
    </div>
  );
}

export default DialogDemo;
