/* Adapted from Affect UI (illustrations/glow-keyboard.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useEffect, useId, useRef, type CSSProperties } from "react";

/*
 * Glow Keyboard – an AI chat input that types itself over a glass keyboard; every key press
 * sends a wave up the gradient floor. A real input with a label; the keyboard and floor are
 * decorative. The styles live in ./index.css.
 */

type KeyDef = [code: string, label: string, x: number, y: number, w: number, h: number, classes: string];
const KEYS: KeyDef[] = [["Escape","esc",24,24,149,56,"mod sm"],["F1","F1",183,24,96,56,"fkey"],["F2","F2",289,24,96,56,"fkey"],["F3","F3",395,24,96,56,"fkey"],["F4","F4",501,24,96,56,"fkey"],["F5","F5",607,24,96,56,"fkey"],["F6","F6",713,24,96,56,"fkey"],["F7","F7",819,24,96,56,"fkey"],["F8","F8",925,24,96,56,"fkey"],["F9","F9",1031,24,96,56,"fkey"],["F10","F10",1137,24,96,56,"fkey"],["F11","F11",1243,24,96,56,"fkey"],["F12","F12",1349,24,96,56,"fkey"],["","",1455,24,96,56,"touchid"],["^","^",24,90,96,96,""],["1","1",130,90,96,96,""],["2","2",236,90,96,96,""],["3","3",342,90,96,96,""],["4","4",448,90,96,96,""],["5","5",554,90,96,96,""],["6","6",660,90,96,96,""],["7","7",766,90,96,96,""],["8","8",872,90,96,96,""],["9","9",978,90,96,96,""],["0","0",1084,90,96,96,""],["ß","ß",1190,90,96,96,""],["´","´",1296,90,96,96,""],["Backspace","⌫",1402,90,149,96,"mod"],["Tab","⇥",24,196,149,96,"mod"],["q","q",183,196,96,96,""],["w","w",289,196,96,96,""],["e","e",395,196,96,96,""],["r","r",501,196,96,96,""],["t","t",607,196,96,96,""],["z","z",713,196,96,96,""],["u","u",819,196,96,96,""],["i","i",925,196,96,96,""],["o","o",1031,196,96,96,""],["p","p",1137,196,96,96,""],["ü","ü",1243,196,96,96,""],["+","+",1349,196,96,96,""],["Enter","↩",1455,196,96,202,"mod enter"],["CapsLock","⇪",24,302,149,96,"mod"],["a","a",183,302,96,96,""],["s","s",289,302,96,96,""],["d","d",395,302,96,96,""],["f","f",501,302,96,96,""],["g","g",607,302,96,96,""],["h","h",713,302,96,96,""],["j","j",819,302,96,96,""],["k","k",925,302,96,96,""],["l","l",1031,302,96,96,""],["ö","ö",1137,302,96,96,""],["ä","ä",1243,302,96,96,""],["#","#",1349,302,96,96,""],["ShiftLeft","⇧",24,408,122.5,96,"mod"],["","<",156.5,408,96,96,""],["y","y",262.5,408,96,96,""],["x","x",368.5,408,96,96,""],["c","c",474.5,408,96,96,""],["v","v",580.5,408,96,96,""],["b","b",686.5,408,96,96,""],["n","n",792.5,408,96,96,""],["m","m",898.5,408,96,96,""],[",",",",1004.5,408,96,96,""],[".",".",1110.5,408,96,96,""],["-","-",1216.5,408,96,96,""],["ShiftRight","⇧",1322.5,408,228.5,96,"mod"],["Fn","fn",24,514,96,96,"mod sm"],["ControlLeft","⌃",130,514,96,96,"mod"],["AltLeft","⌥",236,514,96,96,"mod"],["MetaLeft","⌘",342,514,122.5,96,"mod"],["Space","",474.5,514,520,96,"space"],["MetaRight","⌘",1004.5,514,122.5,96,"mod"],["AltRight","⌥",1137,514,96,96,"mod"],["ArrowLeft","←",1243,514,96,96,"mod arrow"],["ArrowUp","↑",1349,514,96,45.5,"mod arrow half"],["ArrowDown","↓",1349,564.5,96,45.5,"mod arrow half"],["ArrowRight","→",1455,514,96,96,"mod arrow"]];

type Ridge = {
  k: number;
  v1: [number, number];
  c: [number, number];
  l: [number, number];
  bottom: number;
  r: [number, number];
  v4: [number, number];
  v3: [number, number];
  m2: [number, number];
  m1: [number, number];
  v2: [number, number];
};

const colorRidge: Ridge = {
  k: 1,
  v1: [926.8, 565.8],
  c: [302.1, 297.3],
  l: [291.3, 291.3],
  bottom: 1222.8,
  r: [3155.8, 361.3],
  v4: [2493.8, 565.8],
  v3: [2189.3, 565.8],
  m2: [1898.8, 428.8],
  m1: [1510.8, 428.8],
  v2: [1230.8, 565.8],
};
const lightRidge: Ridge = {
  k: 0.8427,
  v1: [781.039, 476.815],
  c: [254.588, 250.543],
  l: [245.486, 245.486],
  bottom: 1030.49,
  r: [2659.48, 304.477],
  v4: [2101.59, 476.815],
  v3: [1844.98, 476.815],
  m2: [1600.17, 361.361],
  m1: [1273.19, 361.361],
  v2: [1037.23, 476.815],
};

const SWAP = 6000;
const waveLeft = 60;
const waveRight = 45;
const crest = { x: 581.3, y: 461.7 };
const glowCrest = { x: 310.5, y: 676.5 };
const board = { left: 312.5, width: 1575 };

function path(ridge: Ridge, t: number) {
  const wave = {
    l: waveLeft * Math.sin(t),
    m: -60 * Math.sin(t + 0.5),
    r: waveLeft * Math.sin(t + 1),
    vL: waveRight * Math.sin(t + Math.PI / 2 + 0.25),
    vR: waveRight * Math.sin(t - Math.PI / 2 + 0.75),
  };
  const y = (point: [number, number], offset: number) => (point[1] + offset * ridge.k).toFixed(1);
  return `M${ridge.v1[0]} ${y(ridge.v1, wave.vL)}C${ridge.v1[0]} ${y(ridge.v1, wave.vL)} ${ridge.c[0]} ${y(ridge.c, wave.l)} ${ridge.l[0]} ${y(ridge.l, wave.l)}V${ridge.bottom}H${ridge.r[0]}V${y(ridge.r, wave.r)}L${ridge.v4[0]} ${y(ridge.v4, wave.vR)}H${ridge.v3[0]}V${y(ridge.v3, wave.vR)}L${ridge.m2[0]} ${y(ridge.m2, wave.m)}H${ridge.m1[0]}V${y(ridge.m1, wave.m)}L${ridge.v2[0]} ${y(ridge.v2, wave.vL)}H${ridge.v1[0]}V${y(ridge.v1, wave.vL)}Z`;
}

/** Rise and fall of one key-press wave over its 1360ms life. */
function envelope(ms: number) {
  if (ms < 160) return Math.sin((Math.PI / 2) * (ms / 160));
  if (ms < 1360) return 0.5 * (1 + Math.cos((Math.PI * (ms - 160)) / 1200));
  return -1;
}

const modifierCodes: Record<string, string> = {
  ShiftLeft: "ShiftLeft", ShiftRight: "ShiftRight",
  ControlLeft: "ControlLeft", ControlRight: "ControlLeft",
  AltLeft: "AltLeft", AltRight: "AltRight",
  MetaLeft: "MetaLeft", MetaRight: "MetaRight",
  OSLeft: "MetaLeft", OSRight: "MetaRight",
  Space: "Space", Backspace: "Backspace", Delete: "Backspace",
  Tab: "Tab", Enter: "Enter", NumpadEnter: "Enter", CapsLock: "CapsLock",
  Escape: "Escape",
  ArrowLeft: "ArrowLeft", ArrowRight: "ArrowRight", ArrowUp: "ArrowUp", ArrowDown: "ArrowDown",
};
const layoutCodes: Record<string, string> = {
  Minus: "ß", Equal: "´", BracketLeft: "ü", BracketRight: "+",
  Semicolon: "ö", Quote: "ä", Backslash: "#", Comma: ",", Period: ".", Slash: "-",
  Backquote: "^", IntlBackslash: "^", KeyY: "z", KeyZ: "y",
};
const drawn = new Set(KEYS.map((key) => key[0]).filter(Boolean));

function mapKey(event: KeyboardEvent) {
  if (modifierCodes[event.code]) return modifierCodes[event.code];
  if (/^F([1-9]|1[0-2])$/.test(event.code)) return event.code;
  if (event.key.length === 1 && drawn.has(event.key.toLowerCase())) return event.key.toLowerCase();
  if (/^Digit\d$/.test(event.code)) return event.code.slice(5);
  if (layoutCodes[event.code]) return layoutCodes[event.code];
  if (/^Key[A-Z]$/.test(event.code)) return event.code.slice(3).toLowerCase();
  return null;
}

const DEFAULT_PROMPTS = [
  "Find a quiet hike near Zermatt",
  "Plan a sunrise climb for Saturday",
  "What should I pack for two days?",
];

export type GlowKeyboardProps = {
  /** Prompts the demo types one after another; each one is sent with Enter */
  prompts?: string[];
  /** Placeholder of the chat input */
  placeholder?: string;
  /** Called when a prompt is sent with Enter – by the demo or the user */
  onSubmit?: (text: string) => void;
  /** Accessible name of the scene */
  label?: string;
  /** Extra class on the root, e.g. for width or margins */
  className?: string;
};

export function GlowKeyboard({
  prompts = DEFAULT_PROMPTS,
  placeholder = "Ask AI anything...",
  onSubmit,
  label = "AI chat input above a glass keyboard and a moving colour gradient",
  className,
}: GlowKeyboardProps) {
  const id = `ui-gk${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const colorPath = useRef<SVGPathElement>(null);
  const lightPath = useRef<SVGPathElement>(null);
  const config = useRef({ prompts, onSubmit });
  config.current = { prompts, onSubmit };

  useEffect(() => {
    const box = root.current;
    const field = input.current;
    const color = colorPath.current;
    const light = lightPath.current;
    if (!box || !field || !color || !light) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const colorSvg = color.ownerSVGElement;
    const lightSvg = light.ownerSVGElement;
    const composer = box.querySelector<HTMLElement>(".ui-gk-composer");
    const hardGlow = box.querySelector<HTMLElement>(".ui-gk-glow--hard");
    if (!colorSvg || !lightSvg || !composer || !hardGlow) return;

    const keyEls = new Map<string, HTMLElement>();
    box.querySelectorAll<HTMLElement>("[data-k]").forEach((el) => {
      if (el.dataset.k) keyEls.set(el.dataset.k, el);
    });
    const scale = () => box.clientWidth / 2200;
    const NS = "http://www.w3.org/2000/svg";
    const waves: Array<{ c: SVGElement; l: SVGElement; t0: number }> = [];

    const wave = (x: number) => {
      if (reduce) return;
      const c = document.createElementNS(NS, "ellipse");
      c.setAttribute("fill", `url(#${id}-floor)`);
      c.setAttribute("rx", "230");
      c.setAttribute("ry", "320");
      c.setAttribute("cx", String(x + crest.x));
      c.setAttribute("cy", String(1361.7 - crest.y));
      const l = document.createElementNS(NS, "ellipse");
      l.setAttribute("fill", "#fff");
      l.setAttribute("fill-opacity", "0.8");
      l.setAttribute("rx", "200");
      l.setAttribute("ry", "260");
      l.setAttribute("cx", String(x + glowCrest.x));
      l.setAttribute("cy", String(1401.7 - glowCrest.y));
      colorSvg.appendChild(c);
      lightSvg.appendChild(l);
      waves.push({ c, l, t0: performance.now() });
      if (waves.length > 14) {
        const old = waves.shift()!;
        old.c.remove();
        old.l.remove();
      }
    };

    let raf = 0;
    let last = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last < 32) return;
      last = now;
      const t = (now / SWAP) * Math.PI * 2;
      color.setAttribute("d", path(colorRidge, t));
      light.setAttribute("d", path(lightRidge, t));
      for (let i = waves.length - 1; i >= 0; i--) {
        const item = waves[i];
        const rise = envelope(now - item.t0);
        if (rise < 0) {
          item.c.remove();
          item.l.remove();
          waves.splice(i, 1);
          continue;
        }
        item.c.setAttribute("cy", (1361.7 - rise * 470 - crest.y).toFixed(1));
        item.l.setAttribute("cy", (1401.7 - rise * 330 - glowCrest.y).toFixed(1));
      }
    };

    const phase = () => {
      const animation = hardGlow.getAnimations({ subtree: true }).find(
        (a) => (a as CSSAnimation).animationName === "ui-gk-swap",
      );
      const time = Number(animation?.currentTime ?? 0);
      return (1 - Math.cos((2 * Math.PI * (time % SWAP)) / SWAP)) / 2;
    };
    const hit = (n: number) => {
      if (reduce) return;
      const t = phase();
      const k = n * (1 - t) + (1 - n) * t;
      const red = Math.round(119 * (1 - k));
      const green = Math.round(85 * k);
      const o = scale();
      const el = document.createElement("div");
      el.className = "ui-gk-hit";
      el.style.left = `${(578.36 + n * 1037.79 - 170) * o}px`;
      el.style.background = `radial-gradient(closest-side, rgba(255, ${red}, ${green}, .95), rgba(255, ${red}, ${green}, 0))`;
      composer.insertBefore(el, hardGlow);
      el.animate(
        [
          { opacity: 0, transform: "scale(.8, 1)", filter: `blur(${14 * o}px)` },
          { opacity: 0.6, transform: `translateY(${-2 * o}px) scale(1.1, 1.35)`, filter: `blur(${22 * o}px)`, offset: 0.15 },
          { opacity: 0, transform: "scale(1.2, 1.15)", filter: `blur(${30 * o}px)` },
        ],
        { duration: 1100, easing: "ease-out" },
      ).onfinish = () => el.remove();
    };

    const held = new Map<string, number>();
    const down = (code: string) => {
      const el = keyEls.get(code);
      if (el) {
        el.setAttribute("data-down", "");
        held.set(code, performance.now());
      }
    };
    const up = (code: string) => {
      const el = keyEls.get(code);
      if (!el) return;
      const wait = Math.max(0, 150 - (performance.now() - (held.get(code) ?? 0)));
      held.delete(code);
      window.setTimeout(() => { if (!held.has(code)) el.removeAttribute("data-down"); }, wait);
    };
    const releaseAll = () => [...held.keys()].forEach(up);

    let visible = false;
    const visual = (code: string) => {
      const el = keyEls.get(code);
      if (!el || !visible) return;
      const n = Math.min(1, Math.max(0, (el.offsetLeft + el.offsetWidth / 2) / (board.width * scale())));
      wave(120 + n * 1960);
      hit(n);
    };
    const submit = () => {
      const text = field.value.trim();
      if (text) config.current.onSubmit?.(text);
      field.value = "";
      field.dispatchEvent(new Event("input", { bubbles: true }));
    };

    let touched = false;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isTrusted) touched = true;
      const code = mapKey(event);
      if (code) down(code);
      if (code && !event.repeat) visual(code);
      if (event.key === "Enter") {
        event.preventDefault();
        submit();
      }
    };
    const onKeyUp = (event: KeyboardEvent) => {
      const code = mapKey(event);
      if (code) up(code);
      if (code === "MetaLeft" || code === "MetaRight") releaseAll();
    };
    const onFocus = () => { touched = true; };
    field.addEventListener("keydown", onKeyDown);
    field.addEventListener("keyup", onKeyUp);
    field.addEventListener("blur", releaseAll);
    field.addEventListener("focus", onFocus);

    let alive = true;
    let started = false;
    const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));
    const rand = (a: number, b: number) => a + Math.random() * (b - a);
    const stopped = () => !alive || touched;
    const setValue = (text: string) => {
      field.value = text;
      field.scrollLeft = field.scrollWidth;
      field.dispatchEvent(new Event("input", { bubbles: true }));
    };
    const tap = async (code: string, ms = rand(130, 180)) => {
      down(code);
      visual(code);
      await wait(ms);
      up(code);
    };
    const typeChar = async (ch: string) => {
      if (ch === " ") {
        await tap("Space");
        setValue(`${field.value} `);
        return;
      }
      const lower = ch.toLowerCase();
      if (!drawn.has(lower)) {
        setValue(field.value + ch);
        return;
      }
      if (ch !== lower) {
        down("ShiftLeft");
        await wait(rand(60, 90));
        down(lower);
        visual(lower);
        setValue(field.value + ch);
        await wait(rand(130, 170));
        up(lower);
        await wait(60);
        up("ShiftLeft");
        return;
      }
      down(lower);
      visual(lower);
      setValue(field.value + ch);
      await wait(rand(130, 180));
      up(lower);
    };
    const demo = async () => {
      await wait(1700);
      for (let i = 0; !stopped(); i++) {
        const list = config.current.prompts;
        if (!list.length) return;
        const text = list[i % list.length];
        const typo = i === 0 ? Math.min(text.length - 1, text.indexOf(" ") + 4 || 4) : -1;
        for (let j = 0; j < text.length; j++) {
          if (stopped()) return;
          if (j === typo) {
            await typeChar("w");
            await wait(rand(320, 420));
            await tap("Backspace");
            setValue(field.value.slice(0, -1));
            await wait(rand(160, 220));
          }
          await typeChar(text[j]);
          await wait(text[j] === " " ? rand(220, 380) : rand(110, 260));
        }
        await wait(1600);
        if (stopped()) return;
        await tap("Enter");
        submit();
        await wait(1100);
      }
    };
    const start = () => {
      box.setAttribute("data-in", "");
      if (!reduce) void demo();
    };
    const observer = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      cancelAnimationFrame(raf);
      box.toggleAttribute("data-paused", !visible);
      if (visible) {
        if (!started) {
          started = true;
          start();
        }
        if (!reduce) raf = requestAnimationFrame(tick);
      }
    });
    if (observer) observer.observe(box);
    else {
      visible = true;
      started = true;
      start();
      if (!reduce) raf = requestAnimationFrame(tick);
    }
    return () => {
      alive = false;
      observer?.disconnect();
      cancelAnimationFrame(raf);
      field.removeEventListener("keydown", onKeyDown);
      field.removeEventListener("keyup", onKeyUp);
      field.removeEventListener("blur", releaseAll);
      field.removeEventListener("focus", onFocus);
      waves.forEach((item) => { item.c.remove(); item.l.remove(); });
    };
  }, [id]);

  const u = (n: number) => `calc(${n} * var(--ui-gk-u))`;
  return (
    <div
      ref={root}
      className={["ui-gk", className].filter(Boolean).join(" ")}
      role="group"
      aria-label={label}
      onPointerDown={(event) => {
        if (event.target !== input.current) {
          event.preventDefault();
          input.current?.focus();
        }
      }}
    >
      <div className="ui-gk-frame">
        <div className="ui-gk-floor ui-gk-floor--color" aria-hidden="true">
          <div className="ui-gk-bleed">
            <svg viewBox="0 0 3447.1 1514.1" preserveAspectRatio="none">
              <defs>
                <linearGradient id={`${id}-floor`} x1="1723.8" y1="423.3" x2="1723.8" y2="894.3" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#FF7700" />
                  <stop offset="0.302885" stopColor="#FF0055" />
                  <stop offset="0.673077" stopColor="#0073FF" />
                </linearGradient>
              </defs>
              <path ref={colorPath} d={path(colorRidge, 0)} fill={`url(#${id}-floor)`} />
            </svg>
          </div>
        </div>
        <div className="ui-gk-floor ui-gk-floor--light" aria-hidden="true">
          <div className="ui-gk-bleed">
            <svg viewBox="0 0 2904.96 1275.97" preserveAspectRatio="none">
              <path ref={lightPath} d={path(lightRidge, 0)} fill="#fff" fillOpacity="0.8" />
            </svg>
          </div>
        </div>
        <div className="ui-gk-composer">
          <div className="ui-gk-glow ui-gk-glow--soft" aria-hidden="true" />
          <div className="ui-gk-glow-mid" aria-hidden="true" />
          <div className="ui-gk-glow ui-gk-glow--hard" aria-hidden="true" />
          <div className="ui-gk-ring" aria-hidden="true" />
          <div className="ui-gk-input">
            <div className="ui-gk-glass" aria-hidden="true" />
            <svg className="ui-gk-orb" viewBox="0 0 95.5862 95.5862" aria-hidden="true">
              <defs>
                <radialGradient id={`${id}-orb`} cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(47.7931 9.55862) rotate(90) scale(86.0276)">
                  <stop offset="0.221154" stopColor="#FF7700" />
                  <stop offset="1" stopColor="#FF2A91" />
                </radialGradient>
                <filter id={`${id}-orb-glow`} x="0" y="0" width="95.5862" height="95.5862" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
                  <feColorMatrix in="SourceAlpha" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0" result="alpha" />
                  <feGaussianBlur stdDeviation="21.3703" />
                  <feComposite in2="alpha" operator="arithmetic" k2="-1" k3="1" />
                  <feColorMatrix type="matrix" values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 1 0" />
                  <feBlend mode="normal" in2="SourceGraphic" />
                </filter>
              </defs>
              <circle cx="47.7931" cy="47.7931" r="47.7931" fill={`url(#${id}-orb)`} filter={`url(#${id}-orb-glow)`} />
            </svg>
            <span className="ui-gk-field">
              <span className="ui-gk-caret" aria-hidden="true" />
              <input ref={input} className="ui-gk-prompt" type="text" placeholder={placeholder} aria-label={placeholder} autoComplete="off" spellCheck={false} />
            </span>
            <div className="ui-gk-glass ui-gk-glass--inner" aria-hidden="true" />
          </div>
        </div>
        <div className="ui-gk-keyboard" aria-hidden="true">
          {KEYS.map(([code, label, x, y, w, h, classes], i) => (
            <span
              key={code || `key-${i}`}
              className={["ui-gk-key", ...classes.split(" ").filter(Boolean).map((c) => `ui-gk-key--${c}`)].join(" ")}
              data-k={code || undefined}
              style={{ left: u(x), top: u(y), width: u(w), height: u(h) } as CSSProperties}
            >
              {label}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
