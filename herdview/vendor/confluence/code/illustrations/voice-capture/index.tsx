/* Adapted from Affect UI (illustrations/voice-capture.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useEffect, useRef, useState, type RefObject } from "react";

/*
 * Voice Capture – a dictation panel while someone speaks: the voice in a quiet well as thin bars
 * rising and falling with the loudness, the time ticking, a soft color glow beneath it.
 * Self-contained: the stylesheet is hoisted by React from the <style> tag below (one file, no deps).
 */

export type VoiceCaptureProps = {
  /** Runs the voice, the glow and the time – false holds a still frame */
  playing?: boolean;
  /** The time it starts from, in seconds */
  start?: number;
  /** Extra class on the root */
  className?: string;
};

/** Bar heights: low values stay dots, the rest rise and fall with the loudness. */
const VOICE = [3, 6, 2, 10, 5, 13, 2, 2, 2, 5, 8, 11, 6, 16, 10, 5, 2, 2, 3, 2, 8, 14, 19, 13, 8, 18, 11, 5, 2, 2, 2, 6, 10, 6, 13, 8, 3, 2, 2, 2, 2, 5, 11, 16, 21, 14, 10, 6, 11, 8, 3, 2, 2, 5, 8, 5, 2, 2, 6, 13, 10, 16, 11, 6, 3, 2, 2, 2];
const BAR = 2;
const STEP = 5;
const OFFSET = 20;

/** How loud a bar is at a moment – neighbours are a little out of step. */
function level(time: number, i: number) {
  const period = 640 + ((i * 53) % 5) * 110;
  const n = ((time + i * 70) % period) / period;
  return Math.min(1.1, Math.max(0.3, 0.66 + 0.36 * Math.sin(2 * Math.PI * n) + 0.12 * Math.sin(4 * Math.PI * n + 1)));
}

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

function useDark(ref: RefObject<HTMLDivElement | null>) {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const check = () => setDark(Boolean(ref.current?.closest('.dark, [data-theme="dark"]')));
    check();
    const observer = new MutationObserver(check);
    observer.observe(document.documentElement, { attributes: true, subtree: true, attributeFilter: ["class", "data-theme"] });
    return () => observer.disconnect();
  }, [ref]);
  return dark;
}

function Voice({ moving, dark }: { moving: boolean; dark: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    let frame = 0;
    const draw = (time: number) => {
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const width = Math.round(rect.width * dpr);
      const height = Math.round(rect.height * dpr);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }

      // A zoom or transform makes device pixels per CSS pixel differ from the DPR.
      const scale = canvas.clientWidth ? width / canvas.clientWidth : dpr;
      const barWidth = Math.max(1, Math.round(BAR * scale));
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = getComputedStyle(canvas).color;
      VOICE.forEach((value, i) => {
        const loud = value > 3 ? Math.round(value * 1.6 * level(time, i) * scale) : barWidth;
        const barHeight = Math.max(barWidth, loud + ((loud - barWidth) % 2));
        const x = Math.round((OFFSET + i * STEP) * scale);
        const y = Math.round((height - barHeight) / 2);
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barHeight, barWidth / 2);
        ctx.fill();
      });
      if (moving) frame = requestAnimationFrame(draw);
    };

    frame = requestAnimationFrame(draw);
    const observer = new ResizeObserver(() => {
      if (!moving) requestAnimationFrame(() => draw(0));
    });
    observer.observe(canvas);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [moving, dark]);

  return <canvas ref={canvasRef} className="ui-vcp__voice" />;
}

const css = `.ui-vcp{--ui-vcp-panel: #ffffff;--ui-vcp-well: rgba(0, 0, 0, 0.03);--ui-vcp-ink: rgba(0, 0, 0, 0.82);--ui-vcp-muted: rgba(0, 0, 0, 0.4);--ui-vcp-bar: rgba(0, 0, 0, 0.72);--ui-vcp-key: rgba(0, 0, 0, 0.045);--ui-vcp-line: rgba(0, 0, 0, 0.08);--ui-vcp-rec: #e5484d;--ui-vcp-blue: #0190fe;--ui-vcp-purple: #a651f0;--ui-vcp-pink: #ee3e9e;--ui-vcp-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 1px 2px rgba(0, 0, 0, 0.04), 0 12px 32px -14px rgba(0, 0, 0, 0.12);position: relative;box-sizing: border-box;display: inline-block;width: 420px;overflow: hidden;padding: 32px 0 76px 32px;font-family: "Inter", "InterVariable", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;font-size: 12px;line-height: 16px;text-align: left;color: var(--ui-vcp-ink);-webkit-font-smoothing: antialiased;-webkit-mask-image: linear-gradient(90deg, #000 calc(100% - 110px), transparent 100%);mask-image: linear-gradient(90deg, #000 calc(100% - 110px), transparent 100%)}.ui-vcp *, .ui-vcp *::before, .ui-vcp *::after{box-sizing: border-box}.ui-vcp__stack{position: relative;width: fit-content}.ui-vcp__under{position: absolute;z-index: 0;top: 55%;right: -24px;bottom: -68px;left: -24px;pointer-events: none;-webkit-mask-image: linear-gradient(180deg, transparent, #000 35%);mask-image: linear-gradient(180deg, transparent, #000 35%)}.ui-vcp__glow{position: absolute;inset: 16px 36px 44px;border-radius: 40px;filter: blur(28px);opacity: 0.5;background: radial-gradient(40% 70% at 18% 50%, var(--ui-vcp-blue), transparent 70%), radial-gradient(40% 70% at 52% 45%, var(--ui-vcp-purple), transparent 70%), radial-gradient(40% 70% at 86% 40%, var(--ui-vcp-pink), transparent 70%);animation: ui-vcp-drift 9s ease-in-out infinite alternate}.ui-vcp__panel{position: relative;z-index: 1;display: grid;gap: 2px;width: 480px;padding: 6px 6px 2px;border-radius: 20px;background: var(--ui-vcp-panel);box-shadow: var(--ui-vcp-shadow)}.ui-vcp__well{position: relative;height: 80px;overflow: hidden;border-radius: 14px;background: var(--ui-vcp-well)}.ui-vcp__voice{position: absolute;inset: 0;display: block;width: 100%;height: 100%;color: var(--ui-vcp-bar)}.ui-vcp__foot{display: flex;align-items: center;gap: 12px;height: 36px;padding: 0 10px;white-space: nowrap}.ui-vcp__rec{display: inline-flex;align-items: center;gap: 6px;min-width: 40px;font-weight: 500;color: var(--ui-vcp-ink);font-variant-numeric: tabular-nums}.ui-vcp__dot{width: 6px;height: 6px;border-radius: 50%;background: var(--ui-vcp-rec);animation: ui-vcp-blink 1.6s ease-in-out infinite}.ui-vcp__sep{width: 1px;height: 12px;background: var(--ui-vcp-line)}.ui-vcp__act{display: inline-flex;align-items: center;gap: 4px;font-weight: 450;color: var(--ui-vcp-ink)}.ui-vcp__act--quiet{color: var(--ui-vcp-muted)}.ui-vcp__act kbd{display: inline-grid;place-items: center;min-width: 16px;height: 16px;padding: 0 4px;border-radius: 4px;background: var(--ui-vcp-key);font: inherit;font-size: 10.5px;color: var(--ui-vcp-muted)}.ui-vcp__act kbd:first-of-type{margin-left: 2px}.ui-vcp[data-still] .ui-vcp__dot, .ui-vcp[data-still] .ui-vcp__glow{animation: none}@keyframes ui-vcp-blink{50%{opacity: 0.35}}@keyframes ui-vcp-drift{to{transform: translateX(12px) scale(1.04)}}@media (prefers-reduced-motion: reduce){.ui-vcp *, .ui-vcp *::before, .ui-vcp *::after{animation: none !important;transition: none !important}}:where(.dark, [data-theme="dark"]) .ui-vcp__glow{opacity: 0.36}:where(.dark, [data-theme="dark"]) .ui-vcp{--ui-vcp-panel: #161618;--ui-vcp-well: rgba(255, 255, 255, 0.035);--ui-vcp-ink: rgba(255, 255, 255, 0.86);--ui-vcp-muted: rgba(255, 255, 255, 0.4);--ui-vcp-bar: rgba(255, 255, 255, 0.8);--ui-vcp-key: rgba(255, 255, 255, 0.06);--ui-vcp-line: rgba(255, 255, 255, 0.1);--ui-vcp-blue: #4fb0fe;--ui-vcp-purple: #b98af0;--ui-vcp-pink: #f06db5;--ui-vcp-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4), 0 12px 32px -14px rgba(0, 0, 0, 0.5)}`;

export function VoiceCapture({ playing = true, start = 7, className }: VoiceCaptureProps) {
  const root = useRef<HTMLDivElement>(null);
  const dark = useDark(root);
  const [seconds, setSeconds] = useState(start);
  const [still, setStill] = useState(!playing);

  useEffect(() => {
    // Reset the clock and freeze the frame when the props change, as the original does.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSeconds(start);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setStill(!playing || reduced);
    if (!playing || reduced) return;
    const timer = window.setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [playing, start]);

  return (
    <div ref={root} className={["ui-vcp", className].filter(Boolean).join(" ")} data-still={still ? "" : undefined} aria-hidden="true">
      <style href="ui-voice-capture" precedence="default">{css}</style>
      <div className="ui-vcp__stack">
        <span className="ui-vcp__under"><span className="ui-vcp__glow" /></span>
        <div className="ui-vcp__panel">
          <div className="ui-vcp__well"><Voice moving={!still} dark={dark} /></div>
          <div className="ui-vcp__foot">
            <span className="ui-vcp__rec"><span className="ui-vcp__dot" />{clock(seconds)}</span>
            <span className="ui-vcp__sep" />
            <span className="ui-vcp__act">Done <kbd>⌥</kbd><kbd>Space</kbd></span>
            <span className="ui-vcp__act ui-vcp__act--quiet">Cancel <kbd>Esc</kbd></span>
          </div>
        </div>
      </div>
    </div>
  );
}
