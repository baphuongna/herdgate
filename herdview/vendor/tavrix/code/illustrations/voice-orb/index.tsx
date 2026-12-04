/* Adapted from Affect UI (illustrations/voice-orb.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import "./index.css";

/*
 * Voice Orb – a sphere of dots drawn on a canvas. Idle turns and breathes,
 * listening pushes dots outward with the level, thinking collapses into a
 * tilted spinning ring and speaking sends waves from pole to pole. States are
 * blended, never switched; all motion stops off screen and in reduced motion.
 */

export type VoiceOrbState = "idle" | "listening" | "thinking" | "speaking";
export type VoiceOrbProps = {
  state?: VoiceOrbState;
  /** Loudness from 0 to 1; without it the orb invents a natural-looking level */
  level?: number;
  /** Edge length in px */
  size?: number;
  dots?: number;
  accent?: string;
  label?: boolean | Partial<Record<VoiceOrbState, string>>;
  /** Let the dots give way to the mouse pointer */
  interactive?: boolean;
  /** Makes the orb a button */
  onPress?: () => void;
  className?: string;
  style?: CSSProperties;
};

type RGB = [number, number, number];

const STATES: VoiceOrbState[] = ["idle", "listening", "thinking", "speaking"];
const LABELS: Record<VoiceOrbState, string> = {
  idle: "Tap to speak",
  listening: "Listening",
  thinking: "Thinking",
  speaking: "Speaking",
};
const SPEED: Record<VoiceOrbState, number> = { idle: 0.16, listening: 0.3, thinking: 1.9, speaking: 0.42 };
const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));

function readColor(value: string, probe: HTMLSpanElement): RGB {
  probe.style.color = value;
  const parts = getComputedStyle(probe).color.match(/[\d.]+/g);
  return parts ? [Number(parts[0]), Number(parts[1]), Number(parts[2])] : [23, 23, 23];
}

export function VoiceOrb({
  state = "idle",
  level,
  size = 220,
  dots = 520,
  accent,
  label = true,
  interactive = true,
  onPress,
  className,
  style,
}: VoiceOrbProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const current = useRef({ state, level, interactive });
  current.current = { state, level, interactive };
  const redrawRef = useRef<() => void>(() => {});

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const count = Math.max(60, Math.round(dots));
    // Fibonacci sphere: even coverage without a seam at the poles.
    const sphere = new Float32Array(count * 3);
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < count; i++) {
      const y = 1 - (i / (count - 1)) * 2;
      const ring = Math.sqrt(1 - y * y);
      sphere[i * 3] = Math.cos(golden * i) * ring;
      sphere[i * 3 + 1] = y;
      sphere[i * 3 + 2] = Math.sin(golden * i) * ring;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);

    // An invisible span resolves computed CSS colors into RGB for canvas.
    const probe = document.createElement("span");
    probe.style.display = "none";
    canvas.parentElement?.appendChild(probe);
    let ink: RGB = [23, 23, 23];
    let accentRGB: RGB = [47, 107, 255];
    const readColors = () => {
      const computed = getComputedStyle(canvas);
      ink = readColor(computed.color, probe);
      accentRGB = readColor(computed.getPropertyValue("--ui-vo-accent").trim() || "#2f6bff", probe);
    };
    readColors();

    const blend: Record<VoiceOrbState, number> = { idle: 0, listening: 0, thinking: 0, speaking: 0 };
    blend[current.current.state] = 1;
    let phase = 0;
    let loudness = 0;
    const pointer = { x: 0, y: 0, on: false, strength: 0 };
    let last = performance.now();
    let frame = 0;
    let ticks = 0;
    let visible = true;
    const reduce = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = now / 1000;
      const live = current.current;
      if (++ticks % 30 === 0) readColors();

      let speed = 0;
      for (const s of STATES) {
        blend[s] += (Number(s === live.state) - blend[s]) * Math.min(1, dt * 5);
        speed += blend[s] * SPEED[s];
      }
      phase += speed * dt;

      const invented = live.state === "listening"
        ? clamp(0.35 + 0.35 * Math.sin(t * 2.1) * Math.sin(t * 5.3) + 0.3 * Math.sin(t * 9.7 + 1) * Math.sin(t * 0.9))
        : clamp(0.3 + 0.7 * Math.abs(Math.sin(t * 4.1)) * (0.5 + 0.5 * Math.sin(t * 1.3 + 2)));
      const target = live.level !== undefined && Number.isFinite(live.level) ? clamp(live.level) : invented;
      loudness += (target - loudness) * Math.min(1, dt * 12);
      pointer.strength += ((pointer.on && live.interactive ? 1 : 0) - pointer.strength) * Math.min(1, dt * 8);

      const center = size / 2;
      const radius = size * 0.32;
      const tilt = 0.32 + blend.thinking * 0.55;
      const sinTilt = Math.sin(tilt);
      const cosTilt = Math.cos(tilt);
      const sinPhase = Math.sin(phase);
      const cosPhase = Math.cos(phase);
      const reach = size * 0.2;
      const dotRadius = Math.max(0.9, size / 190);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);

      const glow = (blend.listening + blend.speaking) * loudness * 0.16 + blend.thinking * 0.05;
      if (glow > 0.004) {
        const gradient = ctx.createRadialGradient(center, center, radius * 0.2, center, center, radius * 1.55);
        gradient.addColorStop(0, `rgba(${accentRGB[0]}, ${accentRGB[1]}, ${accentRGB[2]}, ${glow})`);
        gradient.addColorStop(1, `rgba(${accentRGB[0]}, ${accentRGB[1]}, ${accentRGB[2]}, 0)`);
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, size, size);
      }

      for (let i = 0; i < count; i++) {
        const x = sphere[i * 3];
        const y = sphere[i * 3 + 1];
        const z = sphere[i * 3 + 2];
        const noise = (Math.sin(x * 3.1 + t * 2.3) + Math.sin(y * 4.3 - t * 1.7) + Math.sin(z * 5.2 + t * 2.9)) / 3;
        const breathe = blend.idle * 0.022 * Math.sin(t * 1.3 + y * 2);
        const push = blend.listening * loudness * 0.3 * Math.max(0, noise) ** 1.4;
        const wave = blend.speaking * loudness * 0.13 * Math.sin(y * 7.5 - t * 7);
        const shift = breathe + push + wave;
        let px = x * (1 + shift);
        let py = y * (1 + shift);
        let pz = z * (1 + shift);
        let shine = 0;
        let opacity = 1;

        if (blend.thinking > 0.001) {
          const planar = Math.hypot(x, z) || 1;
          const ringRadius = 1 + 0.035 * Math.sin(t * 3 + i * 0.7);
          const w = blend.thinking;
          px += ((x / planar) * ringRadius - px) * w;
          py += (y * 0.2 - py) * w;
          opacity = 1 - w * (1 - clamp((Math.hypot(x, z) - 0.25) * 2.2));
          pz += ((z / planar) * ringRadius - pz) * w;
          const angle = Math.atan2(z, x) + phase;
          shine = w * Math.max(0, Math.cos(angle - t * 2.2)) ** 6;
        }

        const turnedX = px * cosPhase + pz * sinPhase;
        const turnedZ = -px * sinPhase + pz * cosPhase;
        const tiltedY = py * cosTilt - turnedZ * sinTilt;
        const tiltedZ = py * sinTilt + turnedZ * cosTilt;
        const perspective = 3.4 / (3.4 - tiltedZ);
        let sx = center + turnedX * radius * perspective;
        let sy = center + tiltedY * radius * perspective;

        if (pointer.strength > 0.01) {
          const dx = sx - pointer.x;
          const dy = sy - pointer.y;
          const distance = Math.hypot(dx, dy) || 1;
          if (distance < reach) {
            const away = (1 - distance / reach) ** 2 * size * 0.07 * pointer.strength;
            sx += (dx / distance) * away;
            sy += (dy / distance) * away;
          }
        }

        const depth = (tiltedZ + 1.3) / 2.6;
        const accentMix = clamp(Math.abs(push + wave) * 9 + shine);
        const r = dotRadius * (0.55 + 0.75 * depth) * perspective * (1 + accentMix * 0.5);
        const alpha = clamp(0.12 + 0.88 * depth ** 1.6 + accentMix * 0.3) * opacity;
        if (alpha < 0.01) continue;

        const red = Math.round(ink[0] + (accentRGB[0] - ink[0]) * accentMix);
        const green = Math.round(ink[1] + (accentRGB[1] - ink[1]) * accentMix);
        const blue = Math.round(ink[2] + (accentRGB[2] - ink[2]) * accentMix);
        ctx.fillStyle = `rgba(${red}, ${green}, ${blue}, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!reduce && visible) frame = requestAnimationFrame(draw);
    };

    // Reduced motion gets one still frame per state, redrawn on prop changes.
    redrawRef.current = () => {
      if (!reduce) return;
      for (const s of STATES) blend[s] = Number(s === current.current.state);
      loudness = current.current.level ?? 0.6;
      last = performance.now();
      draw(last);
    };

    const resume = () => {
      cancelAnimationFrame(frame);
      last = performance.now();
      frame = requestAnimationFrame(draw);
    };
    const observer = "IntersectionObserver" in window
      ? new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting && !document.hidden;
        if (visible) resume();
      })
      : null;
    observer?.observe(canvas);

    const onVisibility = () => {
      visible = !document.hidden;
      if (visible) resume();
    };
    document.addEventListener("visibilitychange", onVisibility);
    resume();

    const onPointer = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const ratio = size / (rect.width || size);
      pointer.x = (event.clientX - rect.left) * ratio;
      pointer.y = (event.clientY - rect.top) * ratio;
      pointer.on = event.pointerType === "mouse";
    };
    const onPointerLeave = () => { pointer.on = false; };
    canvas.addEventListener("pointermove", onPointer);
    canvas.addEventListener("pointerleave", onPointerLeave);

    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      canvas.removeEventListener("pointermove", onPointer);
      canvas.removeEventListener("pointerleave", onPointerLeave);
      probe.remove();
    };
  }, [size, dots]);

  useEffect(() => { redrawRef.current(); }, [state, level]);

  const labelText = label === false
    ? null
    : { ...LABELS, ...(typeof label === "object" ? label : {}) }[state];
  const rootClass = ["ui-vo", className].filter(Boolean).join(" ");
  const rootStyle = {
    ...style,
    "--ui-vo-size": `${size}px`,
    ...(accent ? { "--ui-vo-accent": accent } : {}),
  } as CSSProperties;
  const content = (
    <>
      <canvas ref={canvasRef} className="ui-vo__canvas" aria-hidden="true" />
      {labelText !== null && (
        <span className="ui-vo__label" aria-live="polite">
          <span>
            {labelText}
            {state !== "idle" && (
              <span className="ui-vo__dots" aria-hidden="true"><i /><i /><i /></span>
            )}
          </span>
        </span>
      )}
    </>
  );

  return onPress ? (
    <button
      type="button"
      className={rootClass}
      data-state={state}
      style={rootStyle}
      aria-label={labelText ? undefined : `Voice assistant: ${LABELS[state]}`}
      onClick={onPress}
    >
      {content}
    </button>
  ) : (
    <div className={rootClass} data-state={state} style={rootStyle} role="img" aria-label={`Voice assistant: ${labelText ?? LABELS[state]}`}>
      {content}
    </div>
  );
}
