/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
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

const SAMPLE_MS = 90;
const PITCH = 4; // px of track per sampled column
const PART_ORDER = ["endpoint", "transcribe", "model", "voice", "network"] as const;
type PartName = (typeof PART_ORDER)[number];
const PART_COLORS: Record<PartName, string> = { endpoint: "--ui-vsnc-p1", transcribe: "--ui-vsnc-p2", model: "--ui-vsnc-p3", voice: "--ui-vsnc-p4", network: "--ui-vsnc-p5" };

const PATHS: Record<string, ReactNode> = {
  sliders: <><path d="M3 7h3m0 0a2 2 0 1 0 4 0 2 2 0 0 0-4 0m4 0h11" /><path d="M3 17h11m0 0a2 2 0 1 0 4 0 2 2 0 0 0-4 0m4 0h3" /></>,
  transcript: <><path d="M4 6h16" /><path d="M4 12h11" /><path d="M4 18h7" /></>,
  wave: <><path d="M3 12h2" /><path d="M7 8v8" /><path d="M11 5v14" /><path d="M15 9v6" /><path d="M19 11v2" /><path d="M21 12h.01" /></>,
  record: <><path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z" /><path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z" /></>,
  gauge: <><path d="M3.5 15a8.5 8.5 0 1 1 17 0" /><path d="M12 15l3.5-4.5" /><path d="M12 16a1 1 0 1 0 0-2 1 1 0 0 0 0 2z" /></>,
  copy: <><path d="M9 9h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2z" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></>,
  download: <><path d="M12 3v12" /><path d="M7 10l5 5 5-5" /><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" /></>,
  clock: <><path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z" /><path d="M12 7.5V12l3 2" /></>,
  chat: <><path d="M8 9h8M8 13h5" /><path d="M12 20.5c4.7 0 8.5-3.6 8.5-8s-3.8-8-8.5-8-8.5 3.6-8.5 8c0 1.6.5 3.1 1.3 4.3L4 20l3.9-.9a8.9 8.9 0 0 0 4.1 1.4z" /></>,
  pause: <><path d="M6 5.5A1.5 1.5 0 0 1 7.5 4h1A1.5 1.5 0 0 1 10 5.5v13a1.5 1.5 0 0 1-1.5 1.5h-1A1.5 1.5 0 0 1 6 18.5z" /><path d="M14 5.5A1.5 1.5 0 0 1 15.5 4h1A1.5 1.5 0 0 1 18 5.5v13a1.5 1.5 0 0 1-1.5 1.5h-1a1.5 1.5 0 0 1-1.5-1.5z" /></>,
  play: <path d="M8 5.5v13l10-6.5z" />,
  mic: <><path d="M7 6.5a4.5 4.5 0 0 1 9 0v5a4.5 4.5 0 0 1-9 0z" /><path d="M11.5 19h-.42C7.57 19 4.58 16.46 4 13m7.5 6h.42c3.51 0 6.5-2.54 7.08-6m-7.5 6v3" /></>,
  server: <><rect x="3" y="4.5" width="18" height="6.5" rx="2" /><rect x="3" y="13" width="18" height="6.5" rx="2" /><path d="M7 7.75h.01M7 16.25h.01" /></>,
  chip: <><rect x="6.5" y="6.5" width="11" height="11" rx="2" /><rect x="10" y="10" width="4" height="4" /><path d="M12 2.5V6M12 18v3.5M2.5 12H6M18 12h3.5M6 2.5V6M18 2.5V6M6 18v3.5M18 18v3.5" /></>,
  sound: <><path d="M12.5 10.5a1.5 1.5 0 0 1 0 3" /><path d="M15.5 9a4 4 0 0 1 0 6" /><path d="M18 6.5a7.5 7.5 0 0 1 0 11" /></>,
  globe: <><path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z" /><path d="M3 12h18" /><path d="M12 3c2.4 2.6 3.6 5.6 3.6 9s-1.2 6.4-3.6 9c-2.4-2.6-3.6-5.6-3.6-9S9.6 5.6 12 3z" /></>,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
};
const PART_ICONS: Record<PartName, string> = { endpoint: "server", transcribe: "wave", model: "chip", voice: "sound", network: "globe" };

function Icon({ name }: { name: string }) {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{PATHS[name]}</svg>;
}

const ALL_SAID = 1e9;
const formatTime = (ms: number) => `${String(Math.floor(ms / 60000)).padStart(2, "0")}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;
const titleCase = (s: string) => s[0].toUpperCase() + s.slice(1);

function Mark({ busy = false }: { busy?: boolean }) {
  return <span className="ui-vsnc__mark" aria-hidden="true" data-busy={busy || undefined}>{Array.from({ length: 9 }, (_, i) => <i key={i} data-on="" style={{ animationDelay: `${(Math.floor(i / 3) + i % 3) * 120}ms` }} />)}</span>;
}

export function VoiceSession({
  agent = { id: "atlas", name: "Atlas" }, title, subtitle = "", personName = "You", personAvatar,
  status = "listening", turns = [], levels = { person: 0.42, agent: 0 }, initialLevels,
  startedAt = 0, budgetMs = 800, paused = false, onPauseChange, onBargeIn, settings, showTranscript = true, className,
}: VoiceSessionProps) {
  const [menu, setMenu] = useState(false);
  const [ownPaused, setOwnPaused] = useState(false);
  const [hot, setHot] = useState<string | null>(null);
  const isPaused = paused || ownPaused;
  const [transcript, setTranscript] = useState(showTranscript);
  const [budget, setBudget] = useState(budgetMs);
  const [noise, setNoise] = useState(true);
  const [record, setRecord] = useState(false);
  const iconRef = useRef<HTMLButtonElement>(null);
  const settingsRef = useRef<HTMLSpanElement>(null);

  const response = [...turns].reverse().find((turn) => turn.speaker === "agent" && turn.responseMs != null);
  const latency = response?.latency;
  const parts = PART_ORDER.filter((k) => latency?.[k] != null).map((k) => [k, latency![k]!] as const);
  const total = response?.responseMs ?? parts.reduce((sum, [, ms]) => sum + ms, 0);
  const scale = Math.max(1000, total, budget);
  const sorted = [...parts].sort((a, b) => b[1] - a[1]);
  const pct = (ms: number) => Math.round(ms / Math.max(total, 1) * 100);
  const responses = turns.flatMap((turn) => turn.speaker === "agent" && turn.responseMs != null ? [turn.responseMs] : []).sort((a, b) => a - b);
  const p50 = responses.length ? Math.round((responses[Math.floor((responses.length - 1) / 2)] + responses[Math.floor(responses.length / 2)]) / 2) : 0;
  const last = turns[turns.length - 1];

  // ---- per-word transcript: the newest line types out as it is spoken ----
  const [said, setSaid] = useState(ALL_SAID);
  const lastText = last?.text ?? "";
  useEffect(() => { setSaid(last && (last.spoken === true || isPaused || status === "ended") ? ALL_SAID : 0); }, [last?.id, last?.spoken, isPaused, status]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!last || last.spoken === true || isPaused || status === "ended") return;
    const count = lastText.split(/\s+/).length;
    if (said >= count) return;
    const t = setTimeout(() => setSaid((s) => s + 1), 130);
    return () => clearTimeout(t);
  }, [said, last?.id, last?.spoken, isPaused, status, lastText]);

  // ---- lanes: a scrolling waveform canvas sampled every 90 ms ----
  const sectionRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bufRef = useRef<{ person: number; agent: number }[]>([]);
  const levelsRef = useRef(levels);
  levelsRef.current = levels;
  const draw = () => {
    const canvas = canvasRef.current, track = trackRef.current, section = sectionRef.current;
    if (!canvas || !track || !section) return;
    const w = track.clientWidth, h = track.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const cs = getComputedStyle(section);
    const tone = { person: cs.getPropertyValue("--ui-vsnc-person").trim(), agent: cs.getPropertyValue("--ui-vsnc-agent").trim(), dot: cs.getPropertyValue("--ui-vsnc-dot").trim() };
    const buf = bufRef.current;
    const laneH = h / 2;
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    buf.forEach((sample, i) => {
      const x = w - (buf.length - 1 - i) * PITCH - PITCH / 2;
      for (const [key, cy] of [["person", laneH / 2], ["agent", h - laneH / 2]] as const) {
        const amp = Math.max(0, Math.min(1, sample[key])) * (laneH - 8);
        const half = Math.max(amp, 1.5) / 2;
        ctx.beginPath();
        ctx.strokeStyle = amp < 2 ? tone.dot : tone[key];
        ctx.moveTo(x, cy - half);
        ctx.lineTo(x, cy + half);
        ctx.stroke();
      }
    });
  };
  useEffect(() => { bufRef.current = (initialLevels ?? []).map((l) => ({ person: l.person ?? 0, agent: l.agent ?? 0 })); draw(); }, [initialLevels]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (isPaused || status === "ended") { draw(); return; }
    const iv = setInterval(() => {
      const buf = bufRef.current;
      buf.push({ person: levelsRef.current.person ?? 0, agent: levelsRef.current.agent ?? 0 });
      const cap = Math.ceil((trackRef.current?.clientWidth ?? 400) / PITCH) + 2;
      if (buf.length > cap) buf.splice(0, buf.length - cap);
      draw();
    }, SAMPLE_MS);
    return () => clearInterval(iv);
  }, [isPaused, status]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const track = trackRef.current;
    if (!track || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => draw());
    ro.observe(track);
    return () => ro.disconnect();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- the pause between the person's words and the agent's answer ----
  const [pause, setPause] = useState<{ ms: number; at: number } | null>(null);
  const [waitStart, setWaitStart] = useState<number | null>(null);
  const pauseRef = useRef<HTMLSpanElement>(null);
  const labelRef = useRef<HTMLButtonElement>(null);
  const lastSpeaker = last?.speaker;
  useEffect(() => {
    const turn = turns[turns.length - 1];
    if (!turn) { setPause(null); setWaitStart(null); return; }
    if (turn.speaker === "person") { setPause(null); setWaitStart(performance.now()); }
    else if (turn.responseMs != null) { setWaitStart(null); setPause({ ms: turn.responseMs, at: performance.now() }); }
    else setWaitStart(null);
  }, [turns.length, lastSpeaker, last?.responseMs]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let raf = 0;
    const step = () => {
      const el = pauseRef.current, track = trackRef.current, label = labelRef.current;
      if (el && track && label) {
        if (isPaused) { raf = requestAnimationFrame(step); return; }
        const w = track.clientWidth;
        const pxPerMs = PITCH / SAMPLE_MS;
        let from = -1, width = 0, text = "", live = false, slow = false;
        if (pause) {
          width = pause.ms * pxPerMs;
          from = w - (performance.now() - pause.at) * pxPerMs - width;
          text = `${pause.ms} ms`;
          slow = pause.ms > budget;
        } else if (waitStart != null && !isPaused && status !== "ended" && lastSpeaker === "person") {
          const wait = performance.now() - waitStart;
          width = Math.min(wait * pxPerMs, w);
          from = w - width;
          text = `${Math.round(wait / 10) * 10} ms`;
          live = true;
          slow = wait > budget;
        }
        const visible = from + width > 0;
        el.style.opacity = visible ? String(Math.max(0, Math.min(1, (from + width) / 24, (w - from) / 24))) : "0";
        if (visible) {
          el.style.transform = `translateX(${from}px)`;
          el.style.width = `${width}px`;
          label.querySelector("b")!.textContent = text;
          label.setAttribute("aria-label", live ? `Waiting, ${text}` : `Answered in ${text} – ${sorted.map(([name, ms]) => `${titleCase(name)} ${pct(ms)}%`).join(", ")}`);
        }
        el.toggleAttribute("data-live", live);
        el.toggleAttribute("data-slow", slow);
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [pause, waitStart, isPaused, status, lastSpeaker, budget, sorted]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- the card keeps its height ----
  const bodyRef = useRef<HTMLDivElement>(null);
  const [lockedH, setLockedH] = useState<number | null>(null);
  useLayoutEffect(() => {
    const body = bodyRef.current;
    if (!body) return;
    const measure = () => setLockedH((h) => Math.max(h ?? 0, body.offsetHeight));
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(body);
    return () => ro.disconnect();
  }, []);

  // ---- call time ----
  const epoch = startedAt > 1e12;
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    if (!epoch || isPaused) return;
    const iv = setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(iv);
  }, [epoch, isPaused]);
  const elapsed = epoch ? nowMs - startedAt : startedAt;

  // ---- settings menu ----
  const defaultSettings: VoiceSettingsSection[] = [
    { title: "Call", items: [
      { id: "transcript", label: "Show transcript", icon: <Icon name="transcript" />, checked: transcript, onSelect: () => setTranscript((v) => !v) },
      { id: "noise", label: "Noise reduction", icon: <Icon name="wave" />, checked: noise, onSelect: () => setNoise((v) => !v) },
      { id: "record", label: "Record call", icon: <Icon name="record" />, checked: record, onSelect: () => setRecord((v) => !v) },
    ] },
    { title: "Latency budget", items: [600, 800, 1000].map((ms) => ({ id: `b${ms}`, label: `${ms.toLocaleString()} ms`, icon: <Icon name="gauge" />, checked: budget === ms, onSelect: () => setBudget(ms) })) },
    { items: [
      { id: "copy", label: "Copy transcript", icon: <Icon name="copy" />, onSelect: () => { void navigator.clipboard?.writeText(turns.map((t) => `${t.speaker === "agent" ? agent.name : personName}: ${t.text}`).join("\n")); } },
      { id: "download", label: "Download recording", icon: <Icon name="download" />, onSelect: () => { const blob = new Blob([turns.map((t) => `${t.speaker === "agent" ? agent.name : personName}: ${t.text}`).join("\n")], { type: "text/plain" }); const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = "transcript.txt"; a.click(); URL.revokeObjectURL(url); } },
    ] },
  ];
  const sections = settings ?? defaultSettings;
  useEffect(() => {
    if (!menu) return;
    const close = (e: PointerEvent) => { if (!settingsRef.current?.contains(e.target as Node)) setMenu(false); };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [menu]);
  const onMenuKey = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button"));
    if (event.key === "Escape") { setMenu(false); iconRef.current?.focus(); return; }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const next = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 : (index + (event.key === "ArrowDown" ? 1 : buttons.length - 1)) % buttons.length;
    buttons[next]?.focus();
  };

  const avatar = personAvatar ? <img className="ui-vsnc__avatar" src={personAvatar} alt="" /> : <span className="ui-vsnc__avatar ui-vsnc__initial" aria-hidden="true">{personName.slice(0, 1)}</span>;
  const speakerMark = <Mark busy={status === "thinking" || status === "speaking"} />;
  const words = (turn: VoiceTurn, isLast: boolean) => {
    const all = isLast ? turn.spoken === true : turn.spoken !== false;
    return turn.text.split(/\s+/).map((word, i) => (
      <span key={i} className="ui-vsnc__w" data-said={all || (isLast && i < said) ? "" : undefined}>{i > 0 ? " " : null}{word}</span>
    ));
  };
  const pauseAria = `Answered in ${total} ms – ${sorted.map(([name, ms]) => `${titleCase(name)} ${pct(ms)}%`).join(", ")}`;

  return <section ref={sectionRef} className={["ui-vsnc", className].filter(Boolean).join(" ")} data-status={status} data-paused={isPaused || undefined} aria-label={`Voice call with ${agent.name}`} style={{ height: lockedH ?? undefined }}>
    <div className="ui-vsnc__body" ref={bodyRef}>
      <header className="ui-vsnc__head">
        {speakerMark}
        <h3 className="ui-vsnc__title">{title ?? agent.name}</h3>
        {subtitle && <span className="ui-vsnc__sub">{subtitle}</span>}
        <span className="ui-vsnc__settings" ref={settingsRef}>
          <button type="button" ref={iconRef} className="ui-vsnc__icon" aria-label="Call settings" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((m) => !m)}><Icon name="sliders" /></button>
          <div className="ui-vsnc__menu" role="menu" aria-label="Call settings" hidden={!menu} onKeyDown={onMenuKey}>
            {sections.map((section, i) => <div className="ui-vsnc__menu-section" role="group" aria-label={section.title} key={i}>
              {section.title && <div className="ui-vsnc__menu-title" aria-hidden="true">{section.title}</div>}
              {section.items.map((item) => <button key={item.id} type="button" className="ui-vsnc__menu-item" data-item="" role={item.checked === undefined ? "menuitem" : "menuitemcheckbox"} aria-checked={item.checked} tabIndex={menu ? undefined : -1}
                onClick={() => { item.onSelect?.(); if (item.checked === undefined) setMenu(false); }}>
                <span className="ui-vsnc__menu-icon" aria-hidden="true">{item.icon}</span>
                <span className="ui-vsnc__menu-label">{item.label}</span>
                {item.checked !== undefined && <span className="ui-vsnc__menu-check" data-on={item.checked ? "" : undefined} aria-hidden="true"><Icon name="check" /></span>}
              </button>)}
            </div>)}
          </div>
        </span>
      </header>

      <div className="ui-vsnc__panel">
        <div className="ui-vsnc__row">
          <b className="ui-vsnc__turn">Turn {turns.length}</b>
          <span className="ui-vsnc__badge" role="status" data-tone={status === "speaking" ? "blue" : status === "listening" || status === "thinking" ? "green" : undefined}>{titleCase(status)}</span>
        </div>
        {transcript && <div className="ui-vsnc__words" aria-label="Transcript">
          {turns.slice(-2).map((turn) => {
            const isLast = turn === last;
            return <p className="ui-vsnc__line" data-speaker={turn.speaker} key={turn.id}>
              <span className="ui-vsnc__speaker" dir="auto">{turn.speaker === "agent" ? speakerMark : avatar}<span>{turn.speaker === "agent" ? agent.name : personName}</span></span>
              <span className="ui-vsnc__text" dir="auto"><span>{words(turn, isLast)}{turn.interrupted && <span className="ui-vsnc__cut">Interrupted</span>}</span></span>
            </p>;
          })}
          {turns.length === 0 && <p className="ui-vsnc__hint">The words appear here as they are spoken.</p>}
        </div>}
        <div className="ui-vsnc__lanes">
          <span className="ui-vsnc__lane-name" style={{ top: 8 }}>{avatar}<span>{personName}</span></span>
          <span className="ui-vsnc__lane-name" style={{ top: 60 }}>{speakerMark}<span>{agent.name}</span></span>
          <div className="ui-vsnc__track" ref={trackRef}>
            <canvas ref={canvasRef} className="ui-vsnc__canvas" aria-hidden="true" />
            <span className="ui-vsnc__pause" ref={pauseRef} style={{ top: 32, opacity: 0 }}>
              <button type="button" ref={labelRef} className="ui-vsnc__pause-label" aria-label={pauseAria}>
                <b>{total} ms</b>
                <span className="ui-vsnc__tag" aria-hidden="true">
                  <span className="ui-vsnc__tag-head"><b>{total} ms</b><span>voice to voice</span></span>
                  <span className="ui-vsnc__parts">{sorted.map(([name, ms]) => <span className="ui-vsnc__part" key={name}><i style={{ background: `var(${PART_COLORS[name]})` }} /><span className="ui-vsnc__part-label">{titleCase(name)}</span><span className="ui-vsnc__part-pct">{pct(ms)}%</span></span>)}</span>
                </span>
              </button>
            </span>
          </div>
        </div>
      </div>

      <div className="ui-vsnc__panel">
        <div className="ui-vsnc__big-row">
          <span className="ui-vsnc__big"><b>{total}</b><span>ms</span><span className="ui-vsnc__big-label">voice to voice</span></span>
          <span className="ui-vsnc__badge" data-tone={total > budget ? "red" : "green"}>{Math.abs(budget - total)} ms / {total > budget ? "over" : "under"}</span>
        </div>
        <div className="ui-vsnc__bar" role="img" aria-label={`${total} ms of a ${budget} ms budget: ${parts.map(([name, ms]) => `${titleCase(name)} ${ms} ms`).join(", ")}`}>
          {parts.map(([name, ms], i) => <span key={name} className="ui-vsnc__seg" data-dim={hot && hot !== name || undefined} style={{ width: `calc(${ms / scale * 100}% - 1.6px)`, background: `var(${PART_COLORS[PART_ORDER[i]]})` }} />)}
          <i className="ui-vsnc__budget" style={{ left: `${budget / scale * 100}%` }} />
        </div>
        {response ? <dl className="ui-vsnc__legend">{parts.map(([name, ms]) => <div key={name} className="ui-vsnc__legend-item" tabIndex={0} aria-label={`${titleCase(name)}: ${ms} ms, ${pct(ms)}% of the wait`} data-hot={hot === name || undefined} data-dim={hot && hot !== name || undefined} style={{ "--ui-vsnc-c": `var(${PART_COLORS[name]})` } as CSSProperties} onMouseEnter={() => setHot(name)} onMouseLeave={() => setHot(null)} onFocus={() => setHot(name)} onBlur={() => setHot(null)}>
          <dt dir="auto"><span className="ui-vsnc__legend-icon" aria-hidden="true"><Icon name={PART_ICONS[name]} /></span><span className="ui-vsnc__legend-label">{titleCase(name)}</span></dt>
          <dd>{ms} ms</dd>
        </div>)}</dl>
        : <p className="ui-vsnc__legend-wait">The first answer is being measured…</p>}
      </div>

      <p className="ui-vsnc__sr" role="status" aria-live="polite">{titleCase(status)}{last ? `. ${last.speaker === "agent" ? agent.name : personName}: ${last.text}` : ""}</p>

      <footer className="ui-vsnc__foot">
        <span className="ui-vsnc__stats">
          <span className="ui-vsnc__stat" title="Call time"><Icon name="clock" />{formatTime(elapsed)}</span>
          <span className="ui-vsnc__stat"><Icon name="chat" />{turns.length} turns</span>
          <span className="ui-vsnc__stat" title="Median voice to voice"><Icon name="gauge" />P50 {p50} ms</span>
        </span>
        <span className="ui-vsnc__actions">
          <button type="button" className="ui-vsnc__btn" aria-pressed={isPaused} onClick={() => { setOwnPaused(!isPaused); onPauseChange?.(!isPaused); }}><Icon name={isPaused ? "play" : "pause"} />{isPaused ? "Resume" : "Pause"}</button>
          <button type="button" className="ui-vsnc__btn ui-vsnc__btn--main" onClick={onBargeIn}><Icon name="mic" />Barge in</button>
        </span>
      </footer>
    </div>
  </section>;
}
