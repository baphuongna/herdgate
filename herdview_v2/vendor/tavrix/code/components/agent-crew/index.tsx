"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { crewAt, crewRoute, projects, type CrewAgent, type Tool } from "./agent-crew-data";
import "./index.css";

const colors = ["var(--crew-blue)", "#a651f0d9", "#14b3f0d9", "#5fc88ae6"];
const labels = { idle: "Idle", active: "Working", done: "Done", waiting: "Needs you", paused: "Paused" };
const toolLabels: Record<Tool, string> = { linear: "Linear", github: "GitHub", search: "Web search", code: "Code", check: "Checks", docs: "Docs", database: "Database" };
const paths = {
  folder: "M3 6.5A1.5 1.5 0 0 1 4.5 5h5l2 2H19.5A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z",
  chevron: "m7 10 5 5 5-5", close: "m6 6 12 12M18 6 6 18", arrow: "M4 12h15m-5-5 5 5-5 5", done: "m5 12 4 4 10-10",
  idle: "M6 12h12", waiting: "M12 5v9m0 4v.2", paused: "M9 5v14m6-14v14", play: "M8 5v14l11-7Z", search: "M15.8 15.8 21 21M10.5 3a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15Z",
  code: "m8 6-6 6 6 6m8-12 6 6-6 6m-3-14-2 16", docs: "M7 3h7l4 4v14H7zM14 3v5h4M10 13h5m-5 4h5", check: "M5 4h14v16H5zm3 8 3 3 5-5",
  database: "M4 6c0-4 16-4 16 0s-16 4-16 0Zm0 0v12c0 4 16 4 16 0V6M4 12c0 4 16 4 16 0", linear: "m4 11 9 9m-9-4 4 4M6 5l13 13A9 9 0 0 0 6 5Z",
  github: "M9 19c-4 1-4-2-6-2m12 4v-3a3 3 0 0 0-1-2c3-.3 5-1.5 5-5 0-1.2-.4-2.1-1-2.8.2-.8.2-2-.2-2.7-1-.1-2.4.7-3.1 1.3a11 11 0 0 0-5.4 0c-.7-.6-2.1-1.4-3.1-1.3-.4.7-.4 1.9-.2 2.7A4 4 0 0 0 5 11c0 3.5 2 4.7 5 5a3 3 0 0 0-1 2v3",
};

function Glyph({ name, size = 12 }: { name: keyof typeof paths; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}

function Badge({ agent }: { agent: CrewAgent }) {
  const { status, model } = agent;
  return <span className="crew-status" data-status={status} data-icon={!model || undefined} title={labels[status]}>
    {status === "active" ? <svg className="crew-spin" aria-hidden="true" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><circle cx="12" cy="12" r="8.5" opacity=".25" /><path d="M12 3.5a8.5 8.5 0 0 1 8.5 8.5" strokeLinecap="round" /></svg> : <Glyph name={status} size={11} />}
    {model && labels[status]}
  </span>;
}

function Mark({ agent }: { agent: CrewAgent }) {
  return <span className="crew-avatar" aria-hidden="true"><span className="crew-mark" data-busy={agent.status === "active" || undefined}>{[...agent.mark].map((pixel, i) => <i key={i} data-on={pixel === "1" || undefined} style={{ animationDelay: `${i * 75}ms` }} />)}</span></span>;
}

function Tools({ tools, expanded = false }: { tools?: Tool[]; expanded?: boolean }) {
  return tools && <span className="crew-tools">{tools.map((tool) => <span key={tool} className="crew-tool" data-tool={tool} title={toolLabels[tool]}><Glyph name={tool} />{expanded && toolLabels[tool]}</span>)}</span>;
}

const tokens = (n: number) => n >= 1 ? `${n}k` : `${Math.round(n * 1000)}`;
const accent = (color: string) => ({ "--crew-accent": color } as CSSProperties);

type Entry = "top" | "left" | "bottom";
type Arrival = { entry: Entry; delay: number };

function CrewCard({ agent, id, color, arrival, opened, step, panelId, onOpen }: { agent: CrewAgent; id: number; color: string; arrival?: Arrival; opened: boolean; step: number; panelId: string; onOpen: (anchor: HTMLButtonElement) => void }) {
  const context = agent.used / agent.capacity;
  return <button type="button" className="crew-card" data-agent={id} style={accent(color)} aria-label={`${agent.name}: ${labels[agent.status]}, ${agent.activity}, ${Math.round(context * 100)}% context`} aria-haspopup="dialog" aria-expanded={opened} aria-controls={panelId} onClick={(e) => onOpen(e.currentTarget)}>
    <span className="crew-face">
      {arrival && <span className="crew-received" key={step} data-entry={arrival.entry} style={{ animationDelay: `${arrival.delay}ms` }} aria-hidden="true" />}
      <span className="crew-top"><Mark agent={agent} /><span className="crew-who"><span className="crew-name">{agent.name}</span>{agent.model && <span className="crew-model">{agent.model}</span>}</span><Badge agent={agent} /></span>
      <span className="crew-activity" data-status={agent.status}>{agent.activity}</span>
      <span className="crew-context" data-tone={context >= .9 ? "red" : context >= .8 ? "orange" : undefined}>
        <span className="crew-meter"><span style={{ width: `${context * 100}%` }} /></span><span>{tokens(agent.used)} / {tokens(agent.capacity)}</span>
      </span>
    </span>
    {agent.model && <span className="crew-foot"><Tools tools={agent.tools} />{agent.handoff && <span className="crew-handoff" title={`${agent.handoff.sender}: ${agent.handoff.text}`}><Glyph name="arrow" /><b>{agent.handoff.sender}</b><span>{agent.handoff.text}</span></span>}</span>}
  </button>;
}

type Point = { x: number; y: number; right: number; bottom: number };
type Link = { from: number; to: number; d: string; x: number; y: number; entry: Exclude<Entry, "bottom"> };
function makeLink(from: number, to: number, a: Point, b: Point, wide: boolean): Link {
  if (wide && from === 0) {
    const x = (a.x + a.right) / 2, end = (b.x + b.right) / 2, mid = (a.bottom + b.y) / 2;
    const r = Math.min(8, Math.abs(x - end) / 2);
    const direction = Math.sign(end - x);
    const d = r ? `M${x} ${a.bottom} V${mid - r} Q${x} ${mid} ${x + r * direction} ${mid} H${end - r * direction} Q${end} ${mid} ${end} ${mid + r} V${b.y}` : `M${x} ${a.bottom} V${b.y}`;
    return { from, to, d, x, y: a.bottom, entry: "top" };
  }
  const x = a.x + (wide ? 21 : 5), endY = b.y + 22;
  const r = Math.min(8, (b.x - x) / 2);
  return { from, to, d: `M${x} ${a.bottom} V${endY - r} Q${x} ${endY} ${x + r} ${endY} H${b.x}`, x, y: a.bottom, entry: "left" };
}

function useLinks(agents: CrewAgent[], project: number) {
  const tree = useRef<HTMLDivElement>(null);
  const [geometry, setGeometry] = useState<{ project: number; links: Link[] }>({ project: -1, links: [] });
  useLayoutEffect(() => {
    const node = tree.current;
    if (!node) return;
    const cards = [...node.querySelectorAll<HTMLElement>("[data-agent]")];
    function measure() {
      if (!node?.clientWidth) return;
      const root = node.getBoundingClientRect();
      const scale = root.width / node.clientWidth;
      const points = cards.map((card) => {
        const r = card.getBoundingClientRect();
        return { x: (r.x - root.x) / scale, y: (r.y - root.y) / scale, right: (r.right - root.x) / scale, bottom: (r.bottom - root.y) / scale };
      });
      const byId = new Map(cards.map((card, i) => [Number(card.dataset.agent), points[i]]));
      const wide = getComputedStyle(node).getPropertyValue("--crew-wide").trim() === "1";
      const links = projects[project].agents.flatMap(({ branch }, to) => branch < 0 ? [] : [makeLink(branch, to, byId.get(branch)!, byId.get(to)!, wide)]);
      setGeometry({ project, links });
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    cards.forEach((card) => observer.observe(card));
    return () => observer.disconnect();
  }, [project]);
  return { tree, links: geometry.project === project && geometry.links.length === agents.length - 1 ? geometry.links : [] };
}

function handoffFlow(links: Link[], agents: CrewAgent[], handoff?: [number, number]) {
  if (!handoff) return [];
  const route = crewRoute(agents, handoff);
  const travel = Math.min(480, 660 / (route.length - 1));
  return route.slice(1).flatMap((end, i) => {
    const start = route[i];
    const child = agents[end].branch === start ? end : start;
    const link = links.find(({ to }) => to === child);
    return link ? [{ link, reverse: child === start, delay: travel * i, travel }] : [];
  });
}

function Lines({ links, agents, colors, flow, step }: { links: Link[]; agents: CrewAgent[]; colors: string[]; flow: ReturnType<typeof handoffFlow>; step: number }) {
  const dots = [...new Map(links.map((link) => [link.from, link])).values()];
  return <>
    <svg className="crew-links" aria-hidden="true">{links.map(({ from, to, d }) => <path key={to} style={accent(colors[from])} className="crew-line" d={d} data-rest={agents[to].status === "idle" || agents[to].status === "done" || undefined} />)}
      {/* The next leg starts at the leading edge; the last .22 lets the tail clear the path. */}
      {flow.map(({ link, reverse, delay, travel }) => <path key={`${step}:${link.to}`} className="crew-pulse" data-reverse={reverse || undefined} style={{ ...accent(colors[link.from]), animationDelay: `${delay}ms`, animationDuration: `${travel * 1.22}ms` }} pathLength="1" d={link.d} />)}
    </svg>
    <svg className="crew-links crew-dots" aria-hidden="true">{dots.map(({ from, x, y }) => <circle className="crew-dot" key={from} cx={x} cy={y} r="3" style={accent(colors[from])} />)}</svg>
  </>;
}

function placePopup(popup: HTMLElement, anchor: HTMLElement) {
  const { left, top, bottom, width } = anchor.getBoundingClientRect();
  const viewport = document.documentElement;
  popup.style.width = `${Math.min(Math.max(width, 228), viewport.clientWidth - 16)}px`;
  const height = popup.offsetHeight;
  const up = bottom + height + 8 > viewport.clientHeight && top >= height + 8;
  popup.style.left = `${Math.max(8, Math.min(left, viewport.clientWidth - popup.offsetWidth - 8))}px`;
  popup.style.top = `${Math.max(8, Math.min(up ? top - height - 8 : bottom + 8, viewport.clientHeight - height - 8))}px`;
  popup.toggleAttribute("data-up", up);
}

export function AgentCrew({ thumbnail = false }: { thumbnail?: boolean }) {
  const [project, setProject] = useState(0);
  const [step, setStep] = useState(0);
  const [paused, setPaused] = useState(false);
  const [decision, setDecision] = useState<"approve" | "decline">();
  const [detail, setDetail] = useState<{ id: number; anchor: HTMLButtonElement }>();
  const [menuOpen, setMenuOpen] = useState(false);
  const [writing, setWriting] = useState(false);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const menu = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const projectButton = useRef<HTMLButtonElement>(null);
  const menuId = useId(), panelId = useId(), headingId = useId();
  const current = projects[project];
  const agents = crewAt(current, step, decision);
  const branches = agents.flatMap((agent, id) => agent.branch === 0 ? [id] : []);
  const agentColors = agents.map((agent, id) => colors[id === 0 ? 0 : 1 + branches.indexOf(agent.branch === 0 ? id : agent.branch)]);
  const { tree, links } = useLinks(agents, project);
  const handoff = current.beats[step]?.send;
  const flow = handoffFlow(links, agents, handoff);
  const lastLeg = flow.at(-1);
  const arrival: Arrival | undefined = lastLeg && { entry: lastLeg.reverse ? "bottom" : lastLeg.link.entry, delay: lastLeg.delay + lastLeg.travel };
  const selected = detail ? agents[detail.id] : undefined;
  const working = agents.filter((agent) => agent.status === "active").length;
  const waiting = agents.filter((agent) => agent.status === "waiting").length;

  useEffect(() => {
    if (thumbnail || paused || menuOpen || detail) return;
    const finished = step === current.beats.length - 1;
    const timer = window.setTimeout(() => {
      if (finished) setDecision(undefined);
      setStep(finished ? 0 : step + 1);
    }, finished ? 3500 : 1450);
    return () => window.clearTimeout(timer);
  }, [current, detail, menuOpen, paused, step, thumbnail]);

  useLayoutEffect(() => {
    const popup = detail ? panel.current : menuOpen ? menu.current : null;
    const anchor = detail?.anchor ?? projectButton.current;
    if (!popup || !anchor) return;
    const opening = !popup.matches(":popover-open");
    if (opening) {
      anchor.focus({ preventScroll: true });
      popup.showPopover();
    }
    const reposition = () => placePopup(popup, anchor);
    reposition();
    if (opening) popup.querySelector("button")?.focus({ preventScroll: true });
    const observer = new ResizeObserver(reposition);
    observer.observe(popup);
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
    };
  }, [detail, menuOpen]);

  function switchProject(index: number) {
    menu.current?.hidePopover();
    setMenuOpen(false);
    setProject(index);
    setStep(0);
    setDecision(undefined);
    setNotes({});
    projectButton.current?.focus();
  }

  function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!detail) return;
    const message = new FormData(event.currentTarget).get("message");
    if (typeof message !== "string" || !message.trim()) return;
    setNotes({ ...notes, [detail.id]: message.trim() });
    setWriting(false);
    panel.current?.querySelector("button")?.focus();
  }

  function card(id: number) {
    return <CrewCard agent={agents[id]} id={id} color={agentColors[id]} step={step} arrival={handoff?.[1] === id ? arrival : undefined} opened={detail?.id === id} panelId={panelId} onOpen={(anchor) => {
      if (detail?.id === id) { panel.current?.hidePopover(); return; }
      setWriting(false);
      setDetail({ id, anchor });
    }} />;
  }

  const playbackLabel = paused ? "Resume autoplay" : "Pause autoplay";
  return <section className="crew" aria-label="Agent Crew" data-thumbnail={thumbnail || undefined} data-paused={paused || undefined}>
    <header className="crew-bar">
      <button type="button" className="crew-project" ref={projectButton} aria-haspopup="dialog" aria-controls={menuId} aria-expanded={menuOpen} onClick={() => menuOpen ? menu.current?.hidePopover() : setMenuOpen(true)}><Glyph name="folder" size={14} /><span>{current.name}</span><Glyph name="chevron" /></button>
      <div className="crew-summary">{working > 0 && <span data-working>{working} working</span>}{waiting > 0 && <span data-waiting>{waiting} needs you</span>}<span>{agents.length} agents</span></div>
      {!thumbnail && <button type="button" className="crew-playback" aria-label={playbackLabel} title={playbackLabel} onClick={() => setPaused((value) => !value)}><Glyph name={paused ? "play" : "paused"} size={14} /></button>}
    </header>
    <div className="crew-tree" ref={tree} role="group" aria-label={current.name}>
      <Lines links={links} agents={agents} colors={agentColors} flow={flow} step={step} />
      <div className="crew-root">{card(0)}</div>
      <div className="crew-level">{branches.map((id) => <div className="crew-branch" key={id}>{card(id)}{agents.some((agent) => agent.branch === id) && <div className="crew-children">{agents.map((agent, child) => agent.branch === id && <div key={child}>{card(child)}</div>)}</div>}</div>)}</div>
    </div>
    <div className="crew-popup crew-menu" ref={menu} id={menuId} popover="auto" role="dialog" aria-label="Choose a project" onToggle={(e) => { if (e.newState === "closed") setMenuOpen(false); }}>
      {projects.map(({ name }, i) => <button type="button" key={name} aria-current={project === i} onClick={() => switchProject(i)}><Glyph name="folder" size={14} /><span>{name}</span>{project === i ? <Glyph name="done" /> : <small>{i === 2 ? "2 working" : "1 working"}</small>}</button>)}
    </div>
    <div className="crew-popup crew-detail" ref={panel} id={panelId} popover="auto" role="dialog" aria-labelledby={headingId} style={selected && detail ? accent(agentColors[detail.id]) : undefined} onToggle={(e) => { if (e.newState === "closed") setDetail(undefined); }}>
      {selected && detail && <>
        <div className="crew-detail-head"><Mark agent={selected} /><strong id={headingId}>{selected.name}</strong><button type="button" aria-label="Close agent details" onClick={() => { panel.current?.hidePopover(); detail.anchor.focus(); }}><Glyph name="close" /></button></div>
        <p>{selected.task}</p>
        <dl className="crew-usage"><div><dt>{selected.model ?? "Status"}</dt><dd>{labels[selected.status]}</dd></div><div><dt>Cost</dt><dd>${(selected.used * .015).toFixed(2)}</dd></div><div><dt>Tokens</dt><dd>{tokens(selected.used)}</dd></div></dl>
        <Tools tools={selected.tools} expanded />
        {selected.handoff && <p className="crew-last-note"><Glyph name="arrow" /> <span><b>{selected.handoff.sender}</b> {selected.handoff.text}</span></p>}
        {notes[detail.id] && <p className="crew-last-note"><span><b>You</b> {notes[detail.id]}</span></p>}
        {writing ? <form className="crew-message" onSubmit={sendMessage}><input name="message" aria-label="Message to agent" placeholder="Message to agent…" required maxLength={250} autoFocus /><button type="submit">Send</button></form>
          : <div className="crew-detail-actions"><button type="button" onClick={() => setWriting(true)}>Message</button>{selected.status === "waiting" && <>{(["decline", "approve"] as const).map((choice) => <button type="button" key={choice} onClick={() => { setDecision(choice); panel.current?.querySelector("button")?.focus(); }} data-primary={choice === "approve" || undefined}>{choice === "approve" ? "Approve" : "Decline"}</button>)}</>}</div>}
      </>}
    </div>
  </section>;
}
