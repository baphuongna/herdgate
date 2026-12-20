/* Petri Net – rebuilt from the upstream Clean preview's DOM, CSS and motion. */
"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";

export type PetriPlace = {
  id: string;
  label: string;
  col: number;
  row: number;
  tokens?: number;
  kind?: "end";
};
export type PetriAgent = { id?: string; name?: string; color?: string };
export type PetriPerson = { name?: string; photo?: string };
export type PetriTransition = {
  id: string;
  label: string;
  col: number;
  row: number;
  inputs: string[];
  outputs: string[];
  agent?: PetriAgent;
  person?: PetriPerson;
};
export type PetriProps = {
  name?: string;
  places?: PetriPlace[];
  transitions?: PetriTransition[];
  /** Transition ids to fire by themselves, in order */
  run?: (string | string[])[];
  loop?: boolean;
  /** Milliseconds a step takes */
  pace?: number;
  onFire?: (transitionId: string) => void;
  className?: string;
};
type StepState = "ready" | "wait" | "work" | "moving" | "done" | "idle";

const WAVE = [0, 120, 240, 120, 240, 360, 240, 360, 480];
const GRID = { col: 132, row: 118, padX: 48, padY: 64, place: 28, step: [172, 94] };
const CURVE = [0.45, 0, 0.25, 1];
const BEND = 8;
const ARROW = 6;

function pattern(id: string) {
  let h = 0;
  for (const character of id) h = (h * 31 + character.charCodeAt(0)) >>> 0;
  for (let k = 0; k < 64; k++) {
    const bits = (h >> (k % 26)) & 63;
    const cells = [0, 1, 2].flatMap((row) => [(bits >> (row * 2)) & 1, (bits >> (row * 2 + 1)) & 1, (bits >> (row * 2)) & 1]);
    if (cells.filter(Boolean).length >= 5) return cells;
    h = (h * 1103515245 + 12345) >>> 0;
  }
  return [1, 0, 1, 0, 1, 0, 1, 0, 1];
}

function Mark({ id, busy, color }: { id?: string; busy?: boolean; color?: string }) {
  return (
    <span className="ui-pnc__mark" data-busy={busy ? "" : undefined} style={color ? ({ "--ui-pnc-mark": color } as CSSProperties) : undefined} aria-hidden="true">
      {pattern(id || "agent").map((on, index) => <i key={index} data-on={on ? "" : undefined} style={{ animationDelay: `${WAVE[index]}ms` }} />)}
    </span>
  );
}

function Face({ name, photo }: { name?: string; photo?: string }) {
  const [failed, setFailed] = useState(false);
  const letter = Array.from(String(name || "?").trim())[0]?.toUpperCase() || "?";
  return (
    <span className="ui-pnc__face" aria-hidden="true">
      {photo && !failed ? <img src={photo} alt="" onError={() => setFailed(true)} /> : letter}
    </span>
  );
}

const Play = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M18.89 12.85c-.35 1.34-2.02 2.29-5.36 4.19-3.23 1.83-4.84 2.75-6.14 2.38a3.2 3.2 0 0 1-1.42-.83C5 17.6 5 15.73 5 12s0-5.6.97-6.59c.4-.4.89-.69 1.42-.84 1.3-.36 2.91.56 6.14 2.39 3.34 1.9 5.01 2.85 5.36 4.19.15.55.15 1.14 0 1.7Z" />
  </svg>
);
const Pause = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <rect x="5" y="4" width="5" height="16" rx="1.8" />
    <rect x="14" y="4" width="5" height="16" rx="1.8" />
  </svg>
);
const Reset = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M20 12a8 8 0 1 1-2.34-5.66L20 8.5" />
    <path d="M20 4v4.5h-4.5" />
  </svg>
);
const TokensIcon = () => (
  <svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
    <rect x="2.5" y="8.5" width="4.5" height="4.5" rx="1.1" />
    <rect x="9" y="8.5" width="4.5" height="4.5" rx="1.1" />
    <rect x="5.75" y="2.75" width="4.5" height="4.5" rx="1.1" />
  </svg>
);
const StepsIcon = () => (
  <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="8" cy="8" r="6.25" />
    <path d="M5.4 8.2l1.8 1.8 3.4-3.6" />
  </svg>
);
const Tick = ({ size = 10 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 13l4 4L19 7" />
  </svg>
);

function Progress({ value }: { value: number }) {
  const amount = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  const circumference = 2 * Math.PI * 4.5;
  return (
    <svg className="ui-pnc__progress" width="11" height="11" viewBox="0 0 11 11" aria-hidden="true">
      <circle cx="5.5" cy="5.5" r="4.5" className="ui-pnc__progress-track" />
      {amount > 0 && <circle cx="5.5" cy="5.5" r="4.5" className="ui-pnc__progress-arc" style={{ strokeDasharray: `${amount * circumference} ${circumference}` }} />}
    </svg>
  );
}

const bezier = (t: number, a: number, b: number) => 3 * t * a * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
function curveProgress(y: number) {
  let found = 0;
  for (let i = 0; i <= 200; i++) {
    const t = i / 200;
    if (bezier(t, CURVE[1], CURVE[3]) >= y) {
      found = bezier(t, CURVE[0], CURVE[2]);
      break;
    }
  }
  return found;
}

function FlowRun({ d, ms, tip }: { d: string; ms: number; tip: [number, number] }) {
  const group = useRef<SVGGElement>(null);
  useEffect(() => {
    const node = group.current;
    if (!node || reducedMotion()) return;
    const duration = Math.max(500, ms);
    const animations = Array.from(node.querySelectorAll<SVGPathElement>("path[data-dash]")).map((path, index, paths) => {
      const dash = 0.22 * (paths.length - index) / paths.length;
      path.style.strokeDasharray = `${dash} 3`;
      return path.animate(
        [{ strokeDashoffset: dash }, { strokeDashoffset: dash - 1.15 }],
        { duration, easing: `cubic-bezier(${CURVE.join(", ")})`, iterations: Infinity },
      );
    });
    const arrow = node.querySelector<SVGPathElement>("path[data-tip]");
    const at = curveProgress(1 / 1.15);
    if (arrow) {
      animations.push(arrow.animate([
        { opacity: 0, offset: 0 },
        { opacity: 0, offset: Math.max(0, at - 0.05) },
        { opacity: 1, offset: at },
        { opacity: 1, offset: Math.min(0.97, at + 0.08) },
        { opacity: 0, offset: Math.min(0.99, at + 0.26) },
        { opacity: 0, offset: 1 },
      ], { duration, iterations: Infinity }));
    }
    return () => animations.forEach((animation) => animation.cancel());
  }, [d, ms]);
  const [x, y] = tip;
  return (
    <g ref={group} className="ui-pnc__run">
      {[0, 1, 2, 3].map((index) => <path key={index} data-dash="" d={d} pathLength={1} style={{ strokeDasharray: "0 3" }} />)}
      <path data-tip="" d={`M${x} ${y - 2.4}L${x + 4.9} ${y}L${x} ${y + 2.4}Z`} className="ui-pnc__run-tip" style={{ opacity: 0 }} />
    </g>
  );
}

const usableColor = (color?: string) => !!color && typeof CSS !== "undefined" && typeof CSS.supports === "function" && CSS.supports("color", color);
const reducedMotion = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const number = (value: unknown, fallback = 0) => typeof value === "number" && Number.isFinite(value) ? value : fallback;

function elbow(x1: number, y1: number, x2: number, y2: number) {
  const difference = y2 - y1;
  if (Math.abs(difference) < 1) return `M${x1} ${y1}H${x2}`;
  const middle = Math.round((x1 + x2) / 2);
  const bend = Math.max(0, Math.min(BEND, Math.abs(difference) / 2, Math.abs(middle - x1), Math.abs(x2 - middle)));
  const vertical = Math.sign(difference);
  const horizontal = x2 >= x1 ? 1 : -1;
  return `M${x1} ${y1}H${middle - horizontal * bend}Q${middle} ${y1} ${middle} ${y1 + vertical * bend}V${y2 - vertical * bend}Q${middle} ${y2} ${middle + horizontal * bend} ${y2}H${x2}`;
}

function unique<T extends { id: string }>(items: T[] | undefined): T[] {
  const seen = new Set<string>();
  return (Array.isArray(items) ? items : []).filter((item) => item && typeof item.id === "string" && !seen.has(item.id) && !!seen.add(item.id));
}

export function PetriNet({ name, places, transitions, run, loop = true, pace = 650, onFire, className }: PetriProps) {
  const cleanPlaces = unique(places);
  const ids = new Set(cleanPlaces.map((place) => place.id));
  const steps = unique(transitions).map((step) => ({
    ...step,
    inputs: (Array.isArray(step.inputs) ? step.inputs : []).filter((id) => ids.has(id)),
    outputs: (Array.isArray(step.outputs) ? step.outputs : []).filter((id) => ids.has(id)),
  }));
  const delay = Number.isFinite(pace) ? Math.min(3000, Math.max(200, pace)) : 650;
  const px = (col: number) => GRID.padX + Math.max(0, number(col)) * GRID.col;
  const py = (row: number) => GRID.padY + Math.max(0, number(row)) * GRID.row;
  const stepWidth = () => GRID.step[0];
  const placeById = new Map(cleanPlaces.map((place) => [place.id, place]));
  const arcs = steps.flatMap((step) => [
    ...step.inputs.map((id) => {
      const place = placeById.get(id)!;
      return {
        key: `${id}>${step.id}`, step: step.id, place: id, direction: "in" as const,
        d: elbow(px(place.col) + GRID.place / 2 + 5, py(place.row), px(step.col) - stepWidth() / 2 - 5 - ARROW, py(step.row)),
        end: [px(step.col) - stepWidth() / 2 - 5 - ARROW, py(step.row)] as [number, number],
      };
    }),
    ...step.outputs.map((id) => {
      const place = placeById.get(id)!;
      return {
        key: `${step.id}>${id}`, step: step.id, place: id, direction: "out" as const,
        d: elbow(px(step.col) + stepWidth() / 2 + 5, py(step.row), px(place.col) - GRID.place / 2 - 5 - ARROW, py(place.row)),
        end: [px(place.col) - GRID.place / 2 - 5 - ARROW, py(place.row)] as [number, number],
      };
    }),
  ]);

  const seedTokens = useCallback(() => Object.fromEntries(cleanPlaces.map((place) => [place.id, Math.max(0, Math.floor(number(place.tokens)))])), [cleanPlaces.map((place) => `${place.id}:${place.tokens}`).join("|")]);
  const [tokens, setTokens] = useState<Record<string, number>>(seedTokens);
  const tokensRef = useRef(tokens);
  tokensRef.current = tokens;
  const [firing, setFiring] = useState<Record<string, "in" | "work" | "out">>({});
  const [pulses, setPulses] = useState<Record<string, number>>({});
  const [done, setDone] = useState<Record<string, number>>({});
  const [announcement, setAnnouncement] = useState("");
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach((timer) => window.clearTimeout(timer)), []);

  const frameRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const maxCol = Math.max(1, ...cleanPlaces.map((place) => Math.max(0, number(place.col))), ...steps.map((step) => Math.max(0, number(step.col))));
  const maxRow = Math.max(0, ...cleanPlaces.map((place) => Math.max(0, number(place.row))), ...steps.map((step) => Math.max(0, number(step.row))));
  const width = GRID.padX * 2 + maxCol * GRID.col;
  const height = GRID.padY * 2 + maxRow * GRID.row;
  const [zoom, setZoom] = useState(1);
  useLayoutEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const measure = () => setZoom(Math.max(0.62, Math.min(1, (frame.clientWidth - 2) / width)));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    return () => observer.disconnect();
  }, [width]);

  const canFire = (step: PetriTransition, snapshot = tokensRef.current) =>
    !firing[step.id] && step.inputs.length > 0 && step.inputs.every((id) => (snapshot[id] ?? 0) > 0);
  const fire = useCallback((id: string) => {
    const step = steps.find((item) => item.id === id);
    if (!step || !step.inputs.every((input) => (tokensRef.current[input] ?? 0) > 0)) return false;
    const consumed = { ...tokensRef.current };
    step.inputs.forEach((input) => { consumed[input] = (consumed[input] ?? 0) - 1; });
    tokensRef.current = consumed;
    setTokens(consumed);
    setFiring((state) => ({ ...state, [id]: "in" }));
    const instant = reducedMotion();
    const later = (callback: () => void, at: number) => timers.current.push(window.setTimeout(callback, instant ? 0 : at));
    later(() => setFiring((state) => ({ ...state, [id]: "work" })), delay);
    later(() => setFiring((state) => ({ ...state, [id]: "out" })), delay * 3);
    later(() => {
      const produced = { ...tokensRef.current };
      step.outputs.forEach((output) => { produced[output] = (produced[output] ?? 0) + 1; });
      tokensRef.current = produced;
      setTokens(produced);
      setPulses((state) => ({ ...state, ...Object.fromEntries(step.outputs.map((output) => [output, (state[output] ?? 0) + 1])) }));
      setFiring((state) => { const { [id]: _gone, ...rest } = state; return rest; });
      setDone((state) => ({ ...state, [id]: (state[id] ?? 0) + 1 }));
      setAnnouncement(`${step.label} fired${step.outputs.length ? ` – ${step.outputs.map((output) => placeById.get(output)?.label).join(", ")}` : ""}`);
      onFire?.(id);
    }, delay * 4);
    return true;
  }, [steps.length, cleanPlaces.length, delay, onFire]);

  const reset = useCallback(() => {
    timers.current.forEach((timer) => window.clearTimeout(timer));
    timers.current = [];
    const seed = seedTokens();
    tokensRef.current = seed;
    setTokens(seed);
    setFiring({});
    setPulses({});
    setAnnouncement("");
    cursor.current = 0;
  }, [seedTokens]);

  const [playing, setPlaying] = useState(!!run?.length);
  const [waitingPerson, setWaitingPerson] = useState<string | null>(null);
  const anyFiring = Object.keys(firing).length > 0;
  const cursor = useRef(0);
  useEffect(() => {
    if (!playing || !run?.length) return;
    const sequence = run.map((item) => Array.isArray(item) ? item : [item]);
    if (cursor.current >= sequence.length) {
      if (anyFiring) return;
      const timer = window.setTimeout(() => { if (loop) reset(); else setPlaying(false); }, 2600);
      return () => window.clearTimeout(timer);
    }
    const batch = sequence[cursor.current].filter((id) => steps.some((step) => step.id === id));
    if (!batch.length) {
      cursor.current += 1;
      setAnnouncement((text) => `${text} `);
      return;
    }
    if (!batch.every((id) => canFire(steps.find((step) => step.id === id)!))) return;
    const person = batch.find((id) => steps.find((step) => step.id === id)?.person);
    if (person) setWaitingPerson(person);
    const timer = window.setTimeout(() => {
      setWaitingPerson(null);
      batch.forEach((id) => fire(id));
      cursor.current += 1;
    }, person ? delay * 3.2 : delay * 0.9);
    return () => window.clearTimeout(timer);
  }, [playing, tokens, firing, run?.length]);

  const [openStep, setOpenStep] = useState<string | null>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const popId = `ui-pnc-pop${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const [popPosition, setPopPosition] = useState({ top: 0, left: 0 });
  useLayoutEffect(() => {
    if (!openStep) return;
    const section = sectionRef.current;
    const trigger = stageRef.current?.querySelector<HTMLElement>(`[data-step="${CSS.escape(openStep)}"]`);
    if (!section || !trigger) return;
    const bounds = section.getBoundingClientRect();
    const scale = section.offsetWidth ? bounds.width / section.offsetWidth : 1;
    const target = trigger.getBoundingClientRect();
    const maxWidth = Math.min(280, section.offsetWidth - 16);
    const center = (target.left + target.width / 2 - bounds.left) / scale;
    const popHeight = popRef.current?.offsetHeight ?? 0;
    const below = (target.bottom - bounds.top) / scale + 10;
    const above = (target.top - bounds.top) / scale - 10 - popHeight;
    const top = popHeight && below + popHeight > section.offsetHeight - 6 && above >= 6 ? above : below;
    setPopPosition({ top, left: Math.max(8, Math.min(section.offsetWidth - maxWidth - 8, center - maxWidth / 2)) });
  }, [openStep, zoom]);
  useEffect(() => {
    if (!openStep) return;
    const onDown = (event: PointerEvent) => {
      if (!(event.target as HTMLElement)?.closest?.(".ui-pnc__t, .ui-pnc__pop")) setOpenStep(null);
    };
    const onKey = (event: globalThis.KeyboardEvent) => { if (event.key === "Escape") setOpenStep(null); };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onDown); document.removeEventListener("keydown", onKey); };
  }, [openStep]);

  const totalTokens = Object.values(tokens).reduce((sum, count) => sum + count, 0) + Object.values(firing).filter(Boolean).length;
  const firedCount = steps.filter((step) => done[step.id]).length;
  const working = Object.entries(firing).filter(([, state]) => state === "work").map(([id]) => id);
  const opened = openStep ? steps.find((step) => step.id === openStep) : undefined;
  const stateOf = (step: PetriTransition): StepState => {
    if (firing[step.id] === "work") return "work";
    if (firing[step.id]) return "moving";
    if (waitingPerson === step.id) return "wait";
    if (canFire(step, tokens)) return step.person ? "wait" : "ready";
    if (done[step.id]) return "done";
    return "idle";
  };
  const stateText: Record<StepState, string> = { ready: "Can fire", wait: "Waiting for you", work: "Working", moving: "Firing", done: "Fired", idle: "Needs inputs" };
  const pillText: Record<StepState, string> = { ready: "Ready", wait: "Waiting", work: "Working", moving: "Starting", done: "Done", idle: "" };
  const isArcLive = (arc: { step: string; direction: "in" | "out" }) => {
    const state = firing[arc.step];
    return arc.direction === "in" ? !!state : state === "out";
  };
  const onPopKey = (event: KeyboardEvent) => { if (event.key === "Escape") setOpenStep(null); };

  return (
    <section ref={sectionRef} className={["ui-pnc", className].filter(Boolean).join(" ")} aria-label={`Petri net: ${name}`}>
      <style href="ui-petri-net-clean" precedence="default">{STYLE}</style>
      <header className="ui-pnc__head">
        <Mark id={name || "net"} busy={anyFiring} />
        <span className="ui-pnc__name" dir="auto">{name?.trim() || "Untitled run"}</span>
        <span className="ui-pnc__stat" title={`${totalTokens} ${totalTokens === 1 ? "token" : "tokens"} in play`}>
          <TokensIcon /><b>{totalTokens}</b> {totalTokens === 1 ? "token" : "tokens"}
        </span>
        <span className="ui-pnc__stat" title={`${firedCount} of ${steps.length} steps fired`}>
          <StepsIcon /><b>{firedCount}/{steps.length}</b> fired
        </span>
        {run?.length ? (
          <span className="ui-pnc__ctrl">
            <button type="button" className="ui-pnc__icon" aria-label={playing ? "Pause" : "Play"} title={playing ? "Pause" : "Play"} onClick={() => setPlaying((value) => !value)}>
              {playing ? <Pause /> : <Play />}
            </button>
            <button type="button" className="ui-pnc__icon" aria-label="Reset" title="Reset" onClick={reset}><Reset /></button>
          </span>
        ) : null}
      </header>
      <div ref={frameRef} className="ui-pnc__frame">
        {cleanPlaces.length || steps.length ? (
          <div ref={stageRef} className="ui-pnc__stage" style={{ width, height, zoom }} role="group" aria-label={name}>
            <svg className="ui-pnc__arcs" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
              <defs>
                <marker id={`${popId}-a`} viewBox="0 0 8 8" refX="0.5" refY="4" markerWidth={ARROW} markerHeight={ARROW} markerUnits="userSpaceOnUse" orient="auto-start-reverse">
                  <path d="M0.5 0.8L7 4L0.5 7.2Z" className="ui-pnc__tip" />
                </marker>
              </defs>
              {arcs.map((arc) => <path key={arc.key} d={arc.d} className="ui-pnc__arc" markerEnd={`url(#${popId}-a)`} />)}
              {arcs.filter(isArcLive).map((arc) => <FlowRun key={`f${arc.key}`} d={arc.d} ms={delay * 1.25} tip={arc.end} />)}
            </svg>
            {cleanPlaces.map((place) => {
              const count = tokens[place.id] ?? 0;
              const end = place.kind === "end";
              return (
                <div key={place.id} className="ui-pnc__p" style={{ left: px(place.col), top: py(place.row), width: GRID.place, height: GRID.place }} data-full={count ? "" : undefined} data-end={end ? "" : undefined} title={`${place.label} – ${count} ${count === 1 ? "token" : "tokens"}`}>
                  <span className="ui-pnc__shape">
                    {end && count ? (
                      <span className="ui-pnc__check" key={`c${pulses[place.id] ?? 0}`}><Tick size={12} /></span>
                    ) : count > 0 && count <= 3 ? (
                      <span className="ui-pnc__dots" data-n={count} key={`d${count}-${pulses[place.id] ?? 0}`}>{Array.from({ length: count }, (_, index) => <i key={index} />)}</span>
                    ) : count > 0 ? (
                      <span className="ui-pnc__count" key={`n${count}-${pulses[place.id] ?? 0}`}>{count > 99 ? "99+" : count}</span>
                    ) : null}
                  </span>
                  <span className="ui-pnc__label" dir="auto">{place.label}</span>
                </div>
              );
            })}
            {steps.map((step) => {
              const state = stateOf(step);
              const avatar = step.person ? <Face name={step.person.name} photo={step.person.photo} />
                : step.agent ? <Mark id={step.agent.id || step.id} busy={state === "work"} color={usableColor(step.agent.color) ? step.agent.color : undefined} />
                : <span className="ui-pnc__dot" />;
              const held = firing[step.id] ? step.inputs.length : step.inputs.filter((id) => (tokens[id] ?? 0) > 0).length;
              return (
                <button
                  key={step.id}
                  type="button"
                  data-step={step.id}
                  className="ui-pnc__t"
                  data-state={state}
                  data-open={openStep === step.id ? "" : undefined}
                  style={{ left: px(step.col), top: py(step.row), width: GRID.step[0] || undefined, height: GRID.step[1] }}
                  aria-label={`${step.label}${step.person ? `, ${step.person.name}` : step.agent ? `, ${step.agent.name}` : ""} – ${stateText[state].toLowerCase()}`}
                  aria-expanded={openStep === step.id}
                  aria-controls={openStep === step.id ? popId : undefined}
                  onClick={() => setOpenStep((current) => current === step.id ? null : step.id)}
                  onKeyDown={onPopKey}
                >
                  <span className="ui-pnc__head-row">
                    <span className="ui-pnc__tile" data-person={step.person ? "" : undefined} style={usableColor(step.agent?.color) ? ({ "--ui-pnc-tint": step.agent?.color } as CSSProperties) : undefined}>{avatar}</span>
                    <span className="ui-pnc__by" dir="auto">{(step.person ? step.person.name?.trim() || "Person" : step.agent?.name?.trim()) || "Step"}</span>
                  </span>
                  <span className="ui-pnc__title" dir="auto" data-shine={state === "work" ? "" : undefined}>{step.label?.trim() || "Untitled step"}</span>
                  <span className="ui-pnc__foot-row">
                    <span className="ui-pnc__ins" title={`${held} of ${step.inputs.length} inputs hold a token`}>
                      <Progress value={step.inputs.length ? held / step.inputs.length : 0} />{held}/{step.inputs.length} {step.inputs.length === 1 ? "input" : "inputs"}
                    </span>
                    {pillText[state] ? <span className="ui-pnc__state" data-state={state}>{state === "done" ? <Tick size={9} /> : null}{pillText[state]}</span> : null}
                  </span>
                </button>
              );
            })}
          </div>
        ) : <p className="ui-pnc__empty">No places or transitions yet</p>}
      </div>
      {opened ? (
        <div ref={popRef} id={popId} className="ui-pnc__pop" role="dialog" aria-label={opened.label} style={{ top: popPosition.top, left: popPosition.left }}>
          <div className="ui-pnc__pop-head">
            <span className="ui-pnc__avatar" data-person={opened.person ? "" : undefined}>
              {opened.person ? <Face name={opened.person.name} photo={opened.person.photo} />
                : opened.agent ? <Mark id={opened.agent.id || opened.id} busy={firing[opened.id] === "work"} color={usableColor(opened.agent.color) ? opened.agent.color : undefined} />
                : null}
            </span>
            <span className="ui-pnc__pop-who">
              <b dir="auto">{opened.label}</b>
              <span dir="auto">{opened.person?.name ?? opened.agent?.name ?? "Step"}</span>
            </span>
            <span className="ui-pnc__tag" data-state={stateOf(opened)}>{stateText[stateOf(opened)]}</span>
          </div>
          <dl className="ui-pnc__io">
            <div>
              <dt>Needs</dt>
              <dd>
                {opened.inputs.length ? opened.inputs.map((id) => (
                  <span key={id} className="ui-pnc__need" data-ok={(tokens[id] ?? 0) > 0 ? "" : undefined}>
                    {(tokens[id] ?? 0) > 0 ? <Tick /> : <i />}
                    <span dir="auto">{placeById.get(id)?.label}</span>
                  </span>
                )) : <span className="ui-pnc__quiet">Nothing – it can&apos;t fire</span>}
              </dd>
            </div>
            <div>
              <dt>Gives</dt>
              <dd>
                {opened.outputs.length ? opened.outputs.map((id) => <span key={id} className="ui-pnc__give" dir="auto">{placeById.get(id)?.label}</span>)
                  : <span className="ui-pnc__quiet">Nothing</span>}
              </dd>
            </div>
          </dl>
          {canFire(opened, tokens) ? (
            <button type="button" className="ui-pnc__btn" onClick={() => {
              if (waitingPerson === opened.id) setWaitingPerson(null);
              if (fire(opened.id) && run?.length) {
                const sequence = run.map((item) => Array.isArray(item) ? item : [item]);
                if (sequence[cursor.current]?.includes(opened.id)) cursor.current += 1;
              }
              setOpenStep(null);
            }}>{opened.person ? "Approve" : "Fire"}</button>
          ) : null}
        </div>
      ) : null}
      <span className="ui-pnc__sr" aria-live="polite">
        {working.length ? `${working.map((id) => steps.find((step) => step.id === id)?.label).join(", ")} working`
          : waitingPerson ? `Waiting for ${steps.find((step) => step.id === waitingPerson)?.person?.name ?? "approval"}`
          : announcement.trim()}
      </span>
    </section>
  );
}

export default PetriNet;

const STYLE = `.ui-pnc{--ui-pnc-card: var(--aui-surface, #ffffff);--ui-pnc-strong: var(--aui-ink, #000000);--ui-pnc-ink: var(--aui-ink, rgba(0, 0, 0, 0.88));--ui-pnc-text: var(--aui-muted, rgba(0, 0, 0, 0.61));--ui-pnc-muted: var(--aui-muted, rgba(0, 0, 0, 0.45));--ui-pnc-faint: rgba(0, 0, 0, 0.2);--ui-pnc-line: var(--aui-border, rgba(0, 0, 0, 0.07));--ui-pnc-arc: rgba(0, 0, 0, 0.14);--ui-pnc-fill: rgba(0, 0, 0, 0.03);--ui-pnc-tag: rgba(0, 0, 0, 0.05);--ui-pnc-blue: rgba(0, 96, 226, 0.78);--ui-pnc-blue-fg: #0060e2;--ui-pnc-blue-bg: rgba(0, 96, 226, 0.06);--ui-pnc-token: rgba(0, 0, 0, 0.72);--ui-pnc-ok: color-mix(in srgb, var(--aui-green, #5fc88a) 58%, #000);--ui-pnc-ok-bg: color-mix(in srgb, var(--aui-green, #5fc88a) 16%, transparent);--ui-pnc-amber: var(--aui-amber, #e8b000);--ui-pnc-warn: color-mix(in srgb, var(--aui-amber, #e8b000) 62%, #000);--ui-pnc-warn-bg: color-mix(in srgb, var(--aui-amber, #e8b000) 12%, transparent);--ui-pnc-focus: rgba(0, 96, 226, 0.7);--ui-pnc-mark: rgba(0, 96, 226, 0.78);--ui-pnc-shadow: 0 0 0 0.5px var(--aui-border, rgba(0, 0, 0, 0.06)), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);--ui-pnc-shadow-hover: 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.08), 0 2px 6px -2px rgba(0, 0, 0, 0.08);--ui-pnc-card-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 2px -1px rgba(0, 0, 0, 0.06), 0 6px 20px -6px rgba(0, 0, 0, 0.08);--ui-pnc-pop-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 2px 6px -1px rgba(0, 0, 0, 0.06), 0 14px 32px -8px rgba(0, 0, 0, 0.18);--ui-pnc-ease: cubic-bezier(0.32, 0.72, 0.24, 1);position: relative;box-sizing: border-box;display: grid;grid-template-columns: minmax(0, 1fr);width: 100%;border-radius: calc(var(--aui-radius-lg, 12px) + 4px);background: var(--ui-pnc-card);box-shadow: var(--ui-pnc-shadow);font-family: var(--aui-font, "Inter", "InterVariable", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif);font-size: 13px;line-height: 20px;color: var(--ui-pnc-text);text-align: left;-webkit-font-smoothing: antialiased;font-variant-numeric: tabular-nums;container-type: inline-size}.ui-pnc *, .ui-pnc *::before, .ui-pnc *::after{box-sizing: border-box}.ui-pnc :where(p, dl, dd){margin: 0;padding: 0}.ui-pnc svg{display: block;flex: none}.ui-pnc b{font-weight: 500;color: var(--ui-pnc-strong)}.ui-pnc button{margin: 0;padding: 0;border: 0;background: none;font: inherit;color: inherit;cursor: pointer;-webkit-tap-highlight-color: transparent}.ui-pnc button:focus-visible{outline: 2px solid var(--ui-pnc-focus);outline-offset: 2px}.ui-pnc__mark{display: grid;flex: none;grid-template-columns: repeat(3, 3px);grid-auto-rows: 3px;gap: 1.5px;place-content: center;width: 16px;height: 16px}.ui-pnc__mark i{border-radius: 0.75px;background: var(--ui-pnc-mark);opacity: 0}.ui-pnc__mark i[data-on]{opacity: 1}.ui-pnc__mark[data-busy] i{animation: ui-pnc-pixel 1.2s ease-in-out infinite both}.ui-pnc__mark[data-busy] i:not([data-on]){opacity: 0.16}.ui-pnc__face{display: grid;flex: none;place-items: center;width: 18px;height: 18px;overflow: hidden;border-radius: 50%;background: var(--ui-pnc-tag);font-size: 10px;font-weight: 600;color: var(--ui-pnc-text)}.ui-pnc__face > img{display: block;width: 100%;height: 100%;object-fit: cover}.ui-pnc__dot{width: 6px;height: 6px;border-radius: 50%;background: var(--ui-pnc-faint)}.ui-pnc__head{display: flex;align-items: center;gap: 8px;min-width: 0;padding: 14px 14px 0 18px}.ui-pnc__name{flex: 0 1 auto;min-width: 0;margin-right: auto;overflow: hidden;font-weight: 500;color: var(--ui-pnc-strong);white-space: nowrap;text-overflow: ellipsis}.ui-pnc__stat{display: inline-flex;flex: none;align-items: center;gap: 5px;font-size: 12px;line-height: 16px;color: var(--ui-pnc-muted);white-space: nowrap}.ui-pnc__stat > svg{flex: none;color: var(--ui-pnc-muted)}.ui-pnc__stat + .ui-pnc__stat{margin-left: 6px}.ui-pnc__ctrl{display: flex;flex: none;gap: 2px;margin-left: 2px}.ui-pnc__icon{display: grid;place-items: center;width: 28px;height: 28px;border-radius: 7px;color: var(--ui-pnc-text);transition: background-color 160ms ease, color 160ms ease}.ui-pnc__icon:hover{background: var(--ui-pnc-fill);color: var(--ui-pnc-ink)}.ui-pnc__frame{margin: 8px 0 4px;overflow-x: auto;overscroll-behavior-x: contain;scrollbar-width: thin}.ui-pnc__stage{position: relative;margin: 0 auto}.ui-pnc__arcs{position: absolute;inset: 0;overflow: visible;pointer-events: none}.ui-pnc__empty{padding: 28px 16px;font-size: 12.5px;color: var(--ui-pnc-muted);text-align: center}.ui-pnc__arc{fill: none;stroke: var(--ui-pnc-arc);stroke-width: 1.25;stroke-linecap: round}.ui-pnc__tip{fill: var(--ui-pnc-arc)}.ui-pnc__run-tip{fill: var(--ui-pnc-blue);stroke: none !important}.ui-pnc__run > path[data-dash]{fill: none;stroke: var(--ui-pnc-blue);stroke-width: 2;stroke-linecap: round;stroke-opacity: 0.26}.ui-pnc__run{filter: drop-shadow(0 0 2px color-mix(in srgb, var(--ui-pnc-blue) 55%, transparent))}.ui-pnc__p{position: absolute;z-index: 1;transform: translate(-50%, -50%)}.ui-pnc__shape{position: relative;display: grid;place-items: center;width: 100%;height: 100%;border-radius: 50%;background: var(--ui-pnc-card);box-shadow: var(--ui-pnc-shadow);transition: box-shadow 260ms ease, background-color 260ms ease}.ui-pnc__p[data-end] .ui-pnc__shape::after{content: "";position: absolute;inset: 4px;border-radius: inherit;box-shadow: inset 0 0 0 0.5px var(--ui-pnc-faint)}.ui-pnc__p[data-end][data-full] .ui-pnc__shape{background: var(--ui-pnc-ok-bg);box-shadow: 0 0 0 0.5px color-mix(in srgb, var(--ui-pnc-ok) 50%, transparent)}.ui-pnc__p[data-end][data-full] .ui-pnc__shape::after{box-shadow: none}.ui-pnc__dots{display: flex;flex-wrap: wrap;justify-content: center;gap: 2.5px;width: 16px}.ui-pnc__dots i{width: 5px;height: 5px;border-radius: 1.25px;background: var(--ui-pnc-token);animation: ui-pnc-pop 320ms var(--ui-pnc-ease) both}.ui-pnc__count{font-size: 11.5px;font-weight: 600;color: var(--ui-pnc-token);animation: ui-pnc-pop 320ms var(--ui-pnc-ease) both}.ui-pnc__check{display: grid;color: var(--ui-pnc-ok);animation: ui-pnc-pop 360ms var(--ui-pnc-ease) both}.ui-pnc__p > .ui-pnc__label{position: absolute;top: calc(100% + 7px);left: 50%;width: max-content;max-width: 92px;overflow: hidden;transform: translateX(-50%);font-size: 12px;line-height: 16px;color: var(--ui-pnc-text);text-align: center;white-space: nowrap;text-overflow: ellipsis}.ui-pnc .ui-pnc__t{position: absolute;z-index: 2;display: flex;align-items: center;gap: 8px;transform: translate(-50%, -50%);background: var(--ui-pnc-card);box-shadow: var(--ui-pnc-shadow);color: var(--ui-pnc-ink);white-space: nowrap;transition: box-shadow 220ms ease, background-color 260ms ease}.ui-pnc .ui-pnc__t:hover, .ui-pnc .ui-pnc__t[data-open]{box-shadow: var(--ui-pnc-shadow-hover)}.ui-pnc [data-shine]{background: linear-gradient(90deg, var(--ui-pnc-text) 0 35%, var(--ui-pnc-strong) 50%, var(--ui-pnc-text) 65% 100%) 100% 0 / 260% 100%;-webkit-background-clip: text;background-clip: text;-webkit-text-fill-color: transparent;animation: ui-pnc-shine 1.8s linear infinite}.ui-pnc .ui-pnc__t{flex-direction: column;align-items: stretch;justify-content: center;gap: 6px;overflow: hidden;padding: 11px 13px 12px;border-radius: 14px;text-align: left}.ui-pnc .ui-pnc__t::after{content: "";position: absolute;inset: 0;border-radius: inherit;background: linear-gradient(105deg, transparent 30%, color-mix(in srgb, var(--ui-pnc-blue) 11%, transparent) 46%, color-mix(in srgb, var(--ui-pnc-blue) 16%, transparent) 50%, color-mix(in srgb, var(--ui-pnc-blue) 11%, transparent) 54%, transparent 70%) 160% 0 / 250% 100% no-repeat;opacity: 0;pointer-events: none;transition: opacity 300ms ease}.ui-pnc .ui-pnc__t:is([data-state="work"], [data-state="moving"])::after{opacity: 1;animation: ui-pnc-sweep 1.6s cubic-bezier(0.45, 0, 0.25, 1) infinite}.ui-pnc .ui-pnc__t[data-state="wait"]::after{opacity: 1;background-image: linear-gradient(105deg, transparent 30%, color-mix(in srgb, var(--ui-pnc-amber) 14%, transparent) 46%, color-mix(in srgb, var(--ui-pnc-amber) 20%, transparent) 50%, color-mix(in srgb, var(--ui-pnc-amber) 14%, transparent) 54%, transparent 70%);animation: ui-pnc-sweep 2.6s cubic-bezier(0.45, 0, 0.25, 1) infinite}.ui-pnc__head-row{display: flex;align-items: center;gap: 8px;min-width: 0;height: 22px}.ui-pnc__tile{--ui-pnc-tint: rgba(0, 96, 226, 0.78);display: grid;flex: none;place-items: center;width: 22px;height: 22px;overflow: hidden;border-radius: 7px;background: color-mix(in srgb, var(--ui-pnc-tint) 12%, transparent)}.ui-pnc__tile .ui-pnc__mark{--ui-pnc-mark: var(--ui-pnc-tint)}.ui-pnc__tile[data-person]{background: none;border-radius: 50%}.ui-pnc__tile .ui-pnc__face{width: 22px;height: 22px}.ui-pnc__by{flex: 1 1 auto;min-width: 0;overflow: hidden;font-size: 12px;font-weight: 500;line-height: 16px;color: var(--ui-pnc-muted);text-overflow: ellipsis}.ui-pnc__state{display: inline-flex;flex: none;align-items: center;gap: 4px;margin-left: auto;font-size: 12px;line-height: 16px;color: var(--ui-pnc-muted)}.ui-pnc__state[data-state="ready"], .ui-pnc__state[data-state="moving"], .ui-pnc__state[data-state="work"]{color: var(--ui-pnc-blue-fg)}.ui-pnc__state[data-state="wait"]{color: var(--ui-pnc-warn)}.ui-pnc__state[data-state="done"]{color: var(--ui-pnc-ok)}.ui-pnc__title{min-width: 0;overflow: hidden;font-size: 14px;font-weight: 500;line-height: 20px;color: var(--ui-pnc-strong);text-overflow: ellipsis}.ui-pnc__foot-row{display: flex;align-items: center;gap: 6px;min-width: 0;height: 16px;font-size: 12px;line-height: 16px;color: var(--ui-pnc-muted)}.ui-pnc__ins{display: inline-flex;flex: none;align-items: center;gap: 6px}.ui-pnc__progress-track{fill: none;stroke: var(--ui-pnc-faint);stroke-width: 1.2}.ui-pnc__progress-arc{fill: none;stroke: var(--ui-pnc-text);stroke-width: 1.2;stroke-linecap: round;transform: rotate(-90deg);transform-origin: 5.5px 5.5px;transition: stroke-dasharray 400ms var(--ui-pnc-ease)}.ui-pnc__t[data-state="wait"] .ui-pnc__tile .ui-pnc__face{animation: ui-pnc-wait 1.4s ease-in-out infinite}.ui-pnc__pop{position: absolute;z-index: 6;display: grid;gap: 10px;width: min(280px, calc(100% - 16px));padding: 12px;border-radius: 12px;background: var(--ui-pnc-card);box-shadow: var(--ui-pnc-pop-shadow);animation: ui-pnc-in 180ms var(--ui-pnc-ease) both}.ui-pnc__pop-head{display: flex;align-items: center;gap: 10px;min-width: 0}.ui-pnc__avatar{display: grid;flex: none;place-items: center;width: 28px;height: 28px;overflow: hidden;border-radius: 8px;background: var(--ui-pnc-card);box-shadow: var(--ui-pnc-shadow)}.ui-pnc__avatar[data-person]{border-radius: 50%}.ui-pnc__avatar .ui-pnc__face{width: 28px;height: 28px}.ui-pnc__pop-who{display: grid;flex: 1;min-width: 0;line-height: 16px}.ui-pnc__pop-who > *{overflow: hidden;white-space: nowrap;text-overflow: ellipsis}.ui-pnc__pop-who > span{font-size: 12px;color: var(--ui-pnc-muted)}.ui-pnc__tag{flex: none;height: 20px;padding: 0 7px;border-radius: 5px;background: var(--ui-pnc-tag);font-size: 11.5px;font-weight: 500;line-height: 20px;color: var(--ui-pnc-text);white-space: nowrap}.ui-pnc__tag[data-state="ready"], .ui-pnc__tag[data-state="work"], .ui-pnc__tag[data-state="moving"]{background: var(--ui-pnc-blue-bg);color: var(--ui-pnc-blue-fg)}.ui-pnc__tag[data-state="wait"]{background: var(--ui-pnc-warn-bg);color: var(--ui-pnc-warn)}.ui-pnc__tag[data-state="done"]{background: var(--ui-pnc-ok-bg);color: var(--ui-pnc-ok)}.ui-pnc__io{display: grid;gap: 6px;padding: 8px 10px;border-radius: 8px;background: var(--ui-pnc-fill);box-shadow: inset 0 0 0 0.5px var(--ui-pnc-line);font-size: 12px}.ui-pnc__io > div{display: flex;gap: 12px;min-width: 0}.ui-pnc__io dt{flex: none;width: 44px;color: var(--ui-pnc-muted)}.ui-pnc__io dd{display: flex;flex: 1;flex-wrap: wrap;gap: 4px 10px;min-width: 0;color: var(--ui-pnc-ink)}.ui-pnc__need{display: inline-flex;align-items: center;gap: 5px;max-width: 100%;color: var(--ui-pnc-muted)}.ui-pnc__need > span{overflow: hidden;white-space: nowrap;text-overflow: ellipsis}.ui-pnc__need[data-ok]{color: var(--ui-pnc-ink)}.ui-pnc__need > svg{color: var(--ui-pnc-ok)}.ui-pnc__need > i{width: 8px;height: 8px;border: 1.25px dashed var(--ui-pnc-faint);border-radius: 50%}.ui-pnc__give{max-width: 100%;overflow: hidden;white-space: nowrap;text-overflow: ellipsis}.ui-pnc__quiet{color: var(--ui-pnc-muted)}.ui-pnc .ui-pnc__btn{justify-self: end;height: 28px;padding: 0 12px;border-radius: 8px;background: var(--ui-pnc-strong);font-size: 13px;font-weight: 500;color: var(--ui-pnc-card);transition: opacity 160ms ease}.ui-pnc .ui-pnc__btn:hover{opacity: 0.88}.ui-pnc__sr{position: absolute;width: 1px;height: 1px;overflow: hidden;clip-path: inset(50%);white-space: nowrap}@container (max-width: 520px){.ui-pnc__head{flex-wrap: wrap;padding-left: 14px}.ui-pnc__name{flex-basis: 100%;order: -1;margin-right: 0}}@keyframes ui-pnc-pixel{0%, 100%{opacity: 1}50%{opacity: 0.2}}@keyframes ui-pnc-pop{from{opacity: 0;transform: scale(0.4)}}@keyframes ui-pnc-in{from{opacity: 0;transform: translateY(-4px) scale(0.97)}}@keyframes ui-pnc-wait{0%, 100%{box-shadow: 0 0 0 1.5px var(--ui-pnc-card), 0 0 0 3px var(--ui-pnc-amber)}50%{box-shadow: 0 0 0 1.5px var(--ui-pnc-card), 0 0 0 3px color-mix(in srgb, var(--ui-pnc-amber) 35%, transparent)}}@keyframes ui-pnc-sweep{from{background-position: 160% 0}to{background-position: -60% 0}}@keyframes ui-pnc-shine{from{background-position: 100% 0}to{background-position: 0 0}}@media (prefers-reduced-motion: reduce){.ui-pnc *, .ui-pnc *::before, .ui-pnc *::after{animation: none !important;transition: none !important}.ui-pnc__run{display: none}.ui-pnc [data-shine]{background: none;-webkit-text-fill-color: currentColor}}:where(.dark, [data-theme="dark"]) .ui-pnc{--ui-pnc-card: var(--aui-surface, #1c1c1e);--ui-pnc-strong: var(--aui-ink, #ffffff);--ui-pnc-ink: var(--aui-ink, rgba(255, 255, 255, 0.9));--ui-pnc-text: var(--aui-muted, rgba(255, 255, 255, 0.62));--ui-pnc-muted: var(--aui-muted, rgba(255, 255, 255, 0.46));--ui-pnc-faint: rgba(255, 255, 255, 0.24);--ui-pnc-line: var(--aui-border, rgba(255, 255, 255, 0.08));--ui-pnc-arc: rgba(255, 255, 255, 0.2);--ui-pnc-fill: rgba(255, 255, 255, 0.025);--ui-pnc-tag: rgba(255, 255, 255, 0.07);--ui-pnc-blue: rgba(77, 141, 255, 0.85);--ui-pnc-blue-fg: #8ab4ff;--ui-pnc-blue-bg: rgba(77, 141, 255, 0.13);--ui-pnc-token: rgba(255, 255, 255, 0.82);--ui-pnc-ok: color-mix(in srgb, var(--aui-green, #5fc88a) 88%, #fff);--ui-pnc-ok-bg: color-mix(in srgb, var(--aui-green, #5fc88a) 18%, transparent);--ui-pnc-warn: color-mix(in srgb, var(--aui-amber, #e8b000) 88%, #fff);--ui-pnc-warn-bg: color-mix(in srgb, var(--aui-amber, #e8b000) 18%, transparent);--ui-pnc-focus: rgba(77, 141, 255, 0.8);--ui-pnc-mark: rgba(77, 141, 255, 0.85);--ui-pnc-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4);--ui-pnc-shadow-hover: 0 0 0 0.5px rgba(255, 255, 255, 0.16), 0 2px 8px rgba(0, 0, 0, 0.5);--ui-pnc-card-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.08), 0 8px 24px -8px rgba(0, 0, 0, 0.6);--ui-pnc-pop-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 16px 40px -8px rgba(0, 0, 0, 0.7)}`;
