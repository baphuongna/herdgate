/* Adapted from Affect UI (components/voice-session-clean.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import "./index.css";

export type VoiceTurn = {
  id: string;
  speaker: "person" | "agent";
  text: string;
  spoken?: boolean;
  interrupted?: boolean;
  responseMs?: number;
  latency?: { endpoint?: number; transcribe?: number; model?: number; voice?: number; network?: number };
};
export type VoiceSettingsItem = { id: string; label: string; icon?: ReactNode; checked?: boolean; onSelect?: () => void };
export type VoiceSettingsSection = { title?: string; items: VoiceSettingsItem[] };
export type VoiceSessionProps = {
  agent?: { id: string; name: string; color?: string };
  title?: string;
  subtitle?: string;
  personName?: string;
  personAvatar?: string;
  status?: "connecting" | "listening" | "thinking" | "speaking" | "ended";
  turns?: VoiceTurn[];
  levels?: { person?: number; agent?: number };
  initialLevels?: { person?: number; agent?: number }[];
  startedAt?: number;
  budgetMs?: number;
  paused?: boolean;
  onPauseChange?: (paused: boolean) => void;
  onBargeIn?: () => void;
  settings?: VoiceSettingsSection[];
  showTranscript?: boolean;
  className?: string;
};

const DEFAULT_TURNS: VoiceTurn[] = [
  { id: "t1", speaker: "person", text: "Hi, I was charged twice for the same order.", spoken: true },
  { id: "t2", speaker: "agent", text: "I'm sorry about that. Let me check the payment log.", spoken: true, responseMs: 612, latency: { endpoint: 180, transcribe: 75, model: 210, voice: 110, network: 37 } },
  { id: "t3", speaker: "person", text: "Thanks. I think April was the month.", spoken: true },
  { id: "t4", speaker: "agent", text: "The renewal ran before the switch was applied. I'll fix that.", spoken: true, responseMs: 625, latency: { endpoint: 175, transcribe: 70, model: 220, voice: 115, network: 45 } },
  { id: "t5", speaker: "person", text: "Thanks.", spoken: true },
];
const DEFAULT_SETTINGS: VoiceSettingsSection[] = [
  { title: "Call", items: [{ id: "noise", label: "Noise reduction", checked: true }, { id: "record", label: "Record call", checked: false }] },
];
const COLORS = ["--ui-vsnc-p1", "--ui-vsnc-p2", "--ui-vsnc-p3", "--ui-vsnc-p4", "--ui-vsnc-p5"];
const formatTime = (ms: number) => `${String(Math.floor(ms / 60000)).padStart(2, "0")}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;
const titleCase = (s: string) => s[0].toUpperCase() + s.slice(1);

function Mark({ busy = false }: { busy?: boolean }) {
  return <span className="ui-vsnc__mark" aria-hidden="true" data-busy={busy || undefined}>{Array.from({ length: 9 }, (_, i) => <i key={i} data-on="" style={{ animationDelay: `${(Math.floor(i / 3) + i % 3) * 120}ms` }} />)}</span>;
}

export function VoiceSession({
  agent = { id: "atlas", name: "Atlas" }, title = "Voice call", subtitle = "Billing support",
  personName = "Maya", personAvatar, status = "listening", turns = DEFAULT_TURNS,
  levels = { person: 0.42, agent: 0 }, startedAt = 97000, budgetMs = 800,
  paused, onPauseChange, onBargeIn, settings = DEFAULT_SETTINGS, showTranscript = true, className,
}: VoiceSessionProps) {
  const [menu, setMenu] = useState(false);
  const [ownPaused, setOwnPaused] = useState(false);
  const [hot, setHot] = useState<string | null>(null);
  const isPaused = paused ?? ownPaused;
  const response = [...turns].reverse().find((turn) => turn.speaker === "agent" && turn.responseMs != null);
  const parts = Object.entries(response?.latency ?? { endpoint: 175, transcribe: 70, model: 220, voice: 115, network: 45 }).filter(([, ms]) => ms != null) as [string, number][];
  const total = response?.responseMs ?? parts.reduce((sum, [, ms]) => sum + ms, 0);
  const responses = turns.flatMap((turn) => turn.speaker === "agent" && turn.responseMs != null ? [turn.responseMs] : []).sort((a, b) => a - b);
  const p50 = responses.length ? Math.round((responses[Math.floor((responses.length - 1) / 2)] + responses[Math.floor(responses.length / 2)]) / 2) : 0;
  const last = turns[turns.length - 1];
  const onMenuKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") { setMenu(false); return; }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const buttons = Array.from(event.currentTarget.querySelectorAll("button"));
      const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
      buttons[(index + (event.key === "ArrowDown" ? 1 : buttons.length - 1)) % buttons.length]?.focus();
    }
  };
  const avatar = personAvatar ? <img className="ui-vsnc__avatar" src={personAvatar} alt="" /> : <span className="ui-vsnc__avatar ui-vsnc__initial" aria-hidden="true">{personName.slice(0, 1)}</span>;
  const wave = (level: number, seed: number) => <div className="ui-vsnc__wave-row" data-agent={seed === 3 || undefined}>{Array.from({ length: 64 }, (_, i) => <i key={i} style={{ height: `${(seed === 1 ? i < 13 || i > 57 : i > 18 && i < 55) ? Math.max(3, ((i * 7 + seed * 11) % 9) / 9 * level * 100) : 3}%`, opacity: (seed === 1 ? i < 13 || i > 57 : i > 18 && i < 55) ? .8 : .16 }} />)}</div>;

  return <section className={["ui-vsnc", className].filter(Boolean).join(" ")} data-status={status} data-paused={isPaused || undefined} aria-label={`${title} with ${agent.name}`}>
    <div className="ui-vsnc__body">
      <header className="ui-vsnc__head">
        <Mark busy={status === "thinking" || status === "speaking"} /><h3 className="ui-vsnc__title">{agent.name}</h3><span className="ui-vsnc__sub">{subtitle}</span>
        <span className="ui-vsnc__settings"><button type="button" className="ui-vsnc__icon" aria-label="Call settings" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(!menu)}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /><circle cx="8" cy="7" r="2" fill="var(--ui-vsnc-card)" /><circle cx="16" cy="12" r="2" fill="var(--ui-vsnc-card)" /><circle cx="9" cy="17" r="2" fill="var(--ui-vsnc-card)" /></svg></button>
          {menu && <div className="ui-vsnc__menu" role="menu" aria-label="Call settings" onKeyDown={onMenuKey}>{settings.map((section, i) => <div className="ui-vsnc__menu-section" role="group" aria-label={section.title} key={i}>{section.title && <div className="ui-vsnc__menu-title">{section.title}</div>}{section.items.map((item) => <button key={item.id} type="button" className="ui-vsnc__menu-item" data-item="" role={item.checked === undefined ? "menuitem" : "menuitemcheckbox"} aria-checked={item.checked} onClick={() => { item.onSelect?.(); setMenu(false); }}>{item.icon}{item.label}{item.checked && <span>✓</span>}</button>)}</div>)}</div>}
        </span>
      </header>
      <div className="ui-vsnc__panel">
        <div className="ui-vsnc__row"><b className="ui-vsnc__turn">Turn {turns.length}</b><span className="ui-vsnc__badge" data-tone={status === "speaking" ? "blue" : "green"}>{titleCase(status)}</span></div>
        {showTranscript && <div className="ui-vsnc__words" aria-label="Transcript">{turns.slice(-2).map((turn) => <p className="ui-vsnc__line" data-speaker={turn.speaker} key={turn.id}><span className="ui-vsnc__speaker">{turn.speaker === "agent" ? <Mark /> : avatar}<span>{turn.speaker === "agent" ? agent.name : personName}</span></span><span className="ui-vsnc__text"><span className="ui-vsnc__w" data-said={turn.spoken || undefined}>{turn.text}{turn.interrupted && " …"}</span></span></p>)}</div>}
        <div className="ui-vsnc__lanes"><span className="ui-vsnc__lane-name" style={{ top: 8 }}>{avatar}<span>{personName}</span></span><span className="ui-vsnc__lane-name" style={{ top: 60 }}><Mark /><span>{agent.name}</span></span><div className="ui-vsnc__track" style={{ height: 84 }}><div aria-hidden="true">{wave(levels.person ?? 0, 1)}{wave(levels.agent ?? 0, 3)}</div><span className="ui-vsnc__pause" style={{ top: 32, left: "55%" }}><button type="button" className="ui-vsnc__pause-label" aria-label={`Answered in ${total} ms – ${parts.map(([name, ms]) => `${titleCase(name)} ${Math.round(ms / Math.max(total, 1) * 100)}%`).join(", ")}`}><b>{total} ms</b><span className="ui-vsnc__tag" aria-hidden="true"><span className="ui-vsnc__tag-head"><b>{total} ms</b><span>voice to voice</span></span><span className="ui-vsnc__parts">{parts.map(([name, ms], i) => <span className="ui-vsnc__part" key={name}><i style={{ background: `var(${COLORS[i]})` }} /><span className="ui-vsnc__part-label">{titleCase(name)}</span><span className="ui-vsnc__part-pct">{Math.round(ms / Math.max(total, 1) * 100)}%</span></span>)}</span></span></button></span></div></div>
      </div>
      <div className="ui-vsnc__panel"><div className="ui-vsnc__big-row"><span className="ui-vsnc__big"><b>{total}</b><span>ms</span><span className="ui-vsnc__big-label">voice to voice</span></span><span className="ui-vsnc__badge" data-tone={total > budgetMs ? "red" : "green"}>{Math.abs(budgetMs - total)} ms {total > budgetMs ? "over" : "under"}</span></div>
        <div className="ui-vsnc__bar" role="img" aria-label={`Voice to voice ${total} milliseconds, budget ${budgetMs} milliseconds`}>{parts.map(([name, ms], i) => <span key={name} className="ui-vsnc__seg" data-dim={hot && hot !== name || undefined} style={{ width: `${ms / Math.max(1000, total, budgetMs) * 100}%`, background: `var(${COLORS[i]})` }} />)}<i className="ui-vsnc__budget" style={{ left: `${budgetMs / Math.max(1000, total, budgetMs) * 100}%` }} /></div>
        <dl className="ui-vsnc__legend">{parts.map(([name, ms], i) => <div key={name} className="ui-vsnc__legend-item" tabIndex={0} aria-label={`${titleCase(name)}: ${ms} ms, ${Math.round(ms / Math.max(total, 1) * 100)}% of the wait`} data-hot={hot === name || undefined} data-dim={hot && hot !== name || undefined} style={{ "--ui-vsnc-c": `var(${COLORS[i]})` } as CSSProperties} onMouseEnter={() => setHot(name)} onMouseLeave={() => setHot(null)} onFocus={() => setHot(name)} onBlur={() => setHot(null)}><dt><span className="ui-vsnc__legend-icon" aria-hidden="true">●</span><span className="ui-vsnc__legend-label">{titleCase(name)}</span></dt><dd>{ms} ms</dd></div>)}</dl>
      </div>
      <p className="ui-vsnc__sr" role="status" aria-live="polite">{status}{last ? `. ${last.speaker === "agent" ? agent.name : personName}: ${last.text}` : ""}</p>
      <footer className="ui-vsnc__foot"><span className="ui-vsnc__stats"><span className="ui-vsnc__stat">◷ {formatTime(startedAt)}</span><span className="ui-vsnc__stat">◯ {turns.length} turns</span><span className="ui-vsnc__stat">P50 {p50} ms</span></span><span className="ui-vsnc__actions"><button type="button" className="ui-vsnc__btn" aria-pressed={isPaused} onClick={() => { if (paused === undefined) setOwnPaused(!isPaused); onPauseChange?.(!isPaused); }}>{isPaused ? "Resume" : "Pause"}</button><button type="button" className="ui-vsnc__btn ui-vsnc__btn--main" onClick={onBargeIn}>Barge in</button></span></footer>
    </div>
  </section>;
}
