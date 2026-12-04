/* Adapted from Affect UI (illustrations/inspect-composer.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import "./index.css";

/*
 * Inspect Composer – a chat composer seen like a design-tool selection. The blue frame,
 * tag, numbers and red guide are measured from the real rows and walk over them in turn.
 */

type Row = { name: string; x: number; top: number; height: number; width: number; card: { x: number; y: number; w: number; h: number } };
type Box = { x: number; y: number; w: number; h: number; rows: Row[] };
const HOLD = 180;
const GAP = 120;
const useInspectId = () => "ui-icp" + useId().replace(/[^a-zA-Z0-9_-]/g, "");

function PlusIcon() {
  return (<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2.5c.28 0 .5.22.5.5v4.5H13a.5.5 0 0 1 0 1H8.5V13a.5.5 0 0 1-1 0V8.5H3a.5.5 0 0 1 0-1h4.5V3c0-.28.22-.5.5-.5Z" /></svg>);
}

function ApprovalIcon() {
  return (<svg viewBox="0 0 68.155 68.155" fill="none" aria-hidden="true"><path d="M52.5305 32.6557V24.8463C52.5305 22.1016 54.7555 19.8766 57.5001 19.8766C60.2448 19.8766 62.4698 22.1016 62.4698 24.8463V42.027C62.4698 53.3194 53.3154 62.4735 42.0233 62.4735H34.2388M22.7127 39.7552L15.94 31.8537C14.8314 30.5602 13.2129 29.8159 11.5094 29.8159H11.1235C8.11379 29.8159 5.67395 32.2558 5.67395 35.2655C5.67395 36.3412 5.99241 37.393 6.58919 38.2881L16.4118 53.0221C20.3482 58.9269 26.9753 62.4735 34.0719 62.4735" stroke="currentColor" strokeWidth="4.7" strokeLinecap="round" strokeLinejoin="round" /><path d="M52.534 24.1378V16.3284C52.534 13.5837 50.3091 11.3588 47.5644 11.3588C44.8197 11.3588 42.5948 13.5837 42.5948 16.3284V29.8174" stroke="currentColor" strokeWidth="4.7" strokeLinecap="round" strokeLinejoin="round" /><path d="M42.5958 29.8198V10.6513C42.5958 7.90661 40.3708 5.68163 37.6262 5.68163C34.8815 5.68163 32.6565 7.90661 32.6565 10.6513V28.4" stroke="currentColor" strokeWidth="4.7" strokeLinecap="round" strokeLinejoin="round" /><path d="M32.6576 28.3975V16.3284C32.6576 13.5837 30.4326 11.3588 27.6879 11.3588C24.9433 11.3588 22.7183 13.5837 22.7183 16.3284V39.7567" stroke="currentColor" strokeWidth="4.7" strokeLinecap="round" strokeLinejoin="round" /></svg>);
}

function ChevronIcon() {
  return (<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>);
}

function MicIcon() {
  return (<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M7 6.5C7 4.01472 9.01472 2 11.5 2C13.9853 2 16 4.01472 16 6.5V11.5C16 13.9853 13.9853 16 11.5 16C9.01472 16 7 13.9853 7 11.5V6.5Z" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /><path d="M11.5 19H11.0828C7.57267 19 4.57706 16.4623 4 13M11.5 19H11.9172C15.4273 19 18.4229 16.4623 19 13M11.5 19V22" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>);
}

function SendIcon() {
  return (<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 5.5V19" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /><path d="M18 11C18 11 13.5811 5.00001 12 5C10.4188 4.99999 6 11 6 11" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>);
}

function FolderIcon() {
  return (<svg viewBox="0 0 67 67" fill="none" aria-hidden="true"><path d="M11.17 15.35v15.36h44.67v-6.98c0-3.86-3.13-6.98-6.98-6.98H33.5l-3.93-5.89a5.58 5.58 0 0 0-4.64-2.49h-6.78c-3.86 0-6.98 3.13-6.98 6.98Z" fill="#00A1FF" /><path d="M33.5 16.75l-3.93-5.89a5.58 5.58 0 0 0-4.64-2.49h-6.78c-3.86 0-6.98 3.13-6.98 6.98v15.36h44.67v-6.98c0-3.86-3.13-6.98-6.98-6.98H33.5Zm0 0h-9.77" stroke="#00A1FF" strokeWidth="4.19" strokeLinecap="round" strokeLinejoin="round" /><path d="M6.59 42.38c-1.05-5.26-1.57-7.89-.08-9.67l.31-.34c1.66-1.66 4.59-1.66 10.45-1.66h32.46c5.86 0 8.79 0 10.45 1.66l.31.34c1.49 1.78.97 4.41-.08 9.67-1.51 7.56-2.26 11.34-5.1 13.66l-.6.46c-3.01 2.13-7.23 2.13-15.66 2.13h-11.1c-8.43 0-12.64 0-15.66-2.13l-.6-.46c-2.84-2.32-3.6-6.1-5.1-13.66Z" fill="#3CC7FF" stroke="#3CC7FF" strokeWidth="4.19" /></svg>);
}

function GoogleIcon({ id }: { id: string }) {
  return (<svg viewBox="0 0 56.4108 44.8722" fill="none" aria-hidden="true"><path d="M44.2255 5.76727H56.4051V41.0239C56.4051 43.148 54.683 44.8701 52.5589 44.8701H46.1486C45.8961 44.8701 45.646 44.8204 45.4127 44.7237C45.1794 44.6271 44.9674 44.4854 44.7888 44.3069C44.6102 44.1283 44.4686 43.9163 44.3719 43.683C44.2753 43.4497 44.2255 43.1996 44.2255 42.947V5.76727Z" fill={"url(#" + id + "-google-0)"} /><path d="M12.1796 5.76727H0V41.0239C0 43.148 1.72213 44.8701 3.84618 44.8701H10.2565C10.509 44.8701 10.7591 44.8204 10.9924 44.7237C11.2257 44.6271 11.4377 44.4854 11.6163 44.3069C11.7949 44.1283 11.9365 43.9163 12.0332 43.683C12.1298 43.4497 12.1796 43.1996 12.1796 42.947V5.76727Z" fill="#FC413D" /><path d="M10.0085 1.42778C7.43377 -0.736342 3.5924 -0.403647 1.42828 2.17105C-0.735843 4.74543 -0.403148 8.58681 2.17155 10.7512L26.5557 31.2479C27.0178 31.6362 27.602 31.8492 28.2056 31.8492C28.8091 31.8492 29.3934 31.6362 29.8554 31.2479L54.2396 10.7509C56.814 8.58681 57.1467 4.74543 54.9825 2.17073C52.8184 -0.403648 48.977 -0.736342 46.4027 1.42778L28.2054 16.724L10.0085 1.42778Z" fill={"url(#" + id + "-google-1)"} /><defs><linearGradient id={id + "-google-0"} x1="50.3153" y1="5.76727" x2="50.3153" y2="44.8701" gradientUnits="userSpaceOnUse"><stop stopColor="#60D673" /><stop offset="0.17" stopColor="#42C868" /><stop offset="0.39" stopColor="#0EBC5F" /><stop offset="0.62" stopColor="#00A9BB" /><stop offset="0.86" stopColor="#3C90FF" /><stop offset="1" stopColor="#3186FF" /></linearGradient><linearGradient id={id + "-google-1"} x1="6.04194e-05" y1="6.45153" x2="56.4107" y2="6.45153" gradientUnits="userSpaceOnUse"><stop offset="0.08" stopColor="#FF63A0" /><stop offset="0.3" stopColor="#FC413D" /><stop offset="0.5" stopColor="#FC413D" /><stop offset="0.65" stopColor="#FC413D" /><stop offset="0.72" stopColor="#FC5C30" /><stop offset="0.86" stopColor="#FEB10C" /><stop offset="0.91" stopColor="#FEC700" /><stop offset="0.96" stopColor="#FFDB0F" /></linearGradient></defs></svg>);
}

function SlackIcon() {
  return (<svg viewBox="0 0 49.883 49.877" fill="none" aria-hidden="true"><g transform="translate(0 0)"><path d="M18.3549 10.4784C15.4713 10.4784 13.1157 8.12279 13.1157 5.2392C13.1157 2.35561 15.4713 0 18.3549 0C21.2385 0 23.5941 2.35561 23.5941 5.2392V10.4784H18.3549Z" fill="#36C5F0" /><path d="M18.3575 13.12C21.2411 13.12 23.5967 15.4756 23.5967 18.3592C23.5967 21.2428 21.2411 23.5984 18.3575 23.5984H5.2392C2.35561 23.5984 0 21.2428 0 18.3592C0 15.4756 2.35561 13.12 5.2392 13.12H18.3575Z" fill="#36C5F0" /></g><g transform="translate(26.28 0)"><path d="M13.1244 18.3592C13.1244 15.4756 15.48 13.12 18.3636 13.12C21.2472 13.12 23.6028 15.4756 23.6028 18.3592C23.6028 21.2428 21.2472 23.5984 18.3636 23.5984H13.1244V18.3592Z" fill="#2EB67D" /><path d="M10.4785 18.3575C10.4785 21.2411 8.12286 23.5967 5.23927 23.5967C2.35568 23.5967 7.4362e-05 21.2411 7.4362e-05 18.3575V5.2392C7.4362e-05 2.35561 2.35568 0 5.23927 0C8.12286 0 10.4785 2.35561 10.4785 5.2392V18.3575Z" fill="#2EB67D" /></g><g transform="translate(0 26.28)"><path d="M10.4784 5.2392C10.4784 8.12279 8.12279 10.4784 5.2392 10.4784C2.35561 10.4784 0 8.12279 0 5.2392C0 2.35561 2.35561 0 5.2392 0H10.4784V5.2392Z" fill="#E01E5A" /><path d="M13.1157 5.2392C13.1157 2.35561 15.4713 0 18.3549 0C21.2385 0 23.5941 2.35561 23.5941 5.2392V18.3575C23.5941 21.2411 21.2385 23.5967 18.3549 23.5967C15.4713 23.5967 13.1157 21.2411 13.1157 18.3575V5.2392Z" fill="#E01E5A" /></g><g transform="translate(26.28 26.28)"><path d="M5.23927 13.1157C8.12286 13.1157 10.4785 15.4713 10.4785 18.3549C10.4785 21.2385 8.12286 23.5941 5.23927 23.5941C2.35568 23.5941 7.4362e-05 21.2385 7.4362e-05 18.3549V13.1157H5.23927Z" fill="#ECB22E" /><path d="M5.23927 10.4784C2.35568 10.4784 7.4362e-05 8.12279 7.4362e-05 5.2392C7.4362e-05 2.35561 2.35568 0 5.23927 0H18.3576C21.2412 0 23.5968 2.35561 23.5968 5.2392C23.5968 8.12279 21.2412 10.4784 18.3576 10.4784H5.23927Z" fill="#ECB22E" /></g></svg>);
}

function ClickUpIcon({ id }: { id: string }) {
  return (<svg viewBox="0 0 49.7096 59.6884" fill="none" aria-hidden="true"><path fillRule="evenodd" clipRule="evenodd" d="M0 45.9002L9.1618 38.8247C14.0602 45.1745 19.2307 48.1679 24.9455 48.1679C30.6603 48.1679 35.7401 45.2652 40.3663 38.9154L49.7096 45.8094C42.997 54.8805 34.6516 59.6882 24.9455 59.6882C15.3301 59.6882 6.89403 54.8805 0 45.9002Z" fill={"url(#" + id + "-cu-0)"} /><path fillRule="evenodd" clipRule="evenodd" d="M24.9535 15.3301L8.62558 29.3903L1.09657 20.5914L25.0442 0L48.8105 20.5914L41.1908 29.2996L24.9535 15.3301Z" fill={"url(#" + id + "-cu-1)"} /><defs><linearGradient id={id + "-cu-0"} x1="0" y1="49.2666" x2="49.75" y2="49.2666" gradientUnits="userSpaceOnUse"><stop stopColor="#8930FD" /><stop offset="1" stopColor="#49CCF9" /></linearGradient><linearGradient id={id + "-cu-1"} x1="1.09231" y1="14.6901" x2="48.7603" y2="14.6901" gradientUnits="userSpaceOnUse"><stop stopColor="#FF02F0" /><stop offset="1" stopColor="#FFC800" /></linearGradient></defs></svg>);
}

function TagIcon() {
  return (<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.2"><rect x="1.5" y="2" width="9" height="3" rx="1" /><rect x="1.5" y="7" width="6" height="3" rx="1" /></svg>);
}

function CursorIcon() {
  return (<svg className="ui-icp__cursor" viewBox="0 0 24 24"><path d="M9 11V4.5a1.5 1.5 0 0 1 3 0V10m0-1.5a1.5 1.5 0 0 1 3 0V11m0-1a1.5 1.5 0 0 1 3 0v1.5m0 0a1.5 1.5 0 0 1 3 0V15a7 7 0 0 1-7 7h-1.2a6 6 0 0 1-4.6-2.2L4.6 16.4a1.6 1.6 0 0 1 2.4-2.1L9 16V11" fill="#fff" stroke="#111" strokeWidth="1.3" strokeLinejoin="round" /></svg>);
}

function offset(element: HTMLElement, stop: HTMLElement) {
  let x = 0;
  let y = 0;
  for (let node: HTMLElement | null = element; node && node !== stop; node = node.offsetParent as HTMLElement | null) {
    x += node.offsetLeft;
    y += node.offsetTop;
  }
  return { x, y };
}

function useSelection(ref: RefObject<HTMLDivElement | null>, playing: boolean, hold: number, delay: number) {
  const [box, setBox] = useState<Box | null>(null);
  const [index, setIndex] = useState(0);
  const [shown, setShown] = useState(false);

  useLayoutEffect(() => {
    const root = ref.current;
    const main = root?.querySelector<HTMLElement>("[data-main]");
    if (!root || !main) return;
    const measure = () => {
      const origin = offset(main, root);
      const rows: Row[] = [...root.querySelectorAll<HTMLElement>("[data-row]")]
        .sort((a, b) => Number(a.dataset.order) - Number(b.dataset.order))
        .map((row) => {
          const card = row.closest<HTMLElement>("[data-card]") ?? main;
          const cardOffset = offset(card, root);
          const rect = { x: cardOffset.x - origin.x, y: cardOffset.y - origin.y, w: card.offsetWidth, h: card.offsetHeight };
          const pos = offset(row, card);
          const style = getComputedStyle(row);
          const padL = parseFloat(style.paddingLeft) || 0;
          const padR = parseFloat(style.paddingRight) || 0;
          return { name: row.dataset.row ?? "", x: rect.x + pos.x + padL, top: rect.y + pos.y, height: row.offsetHeight, width: row.offsetWidth - padL - padR, card: rect };
        });
      setBox({ x: origin.x, y: origin.y, w: main.offsetWidth, h: main.offsetHeight, rows });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(main);
    return () => observer.disconnect();
  }, [ref]);

  const count = box?.rows.length ?? 0;
  useEffect(() => {
    if (!count) return;
    if (!playing || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setIndex(0);
      setShown(true);
      return;
    }
    const timers: number[] = [];
    const later = (fn: () => void, ms: number) => timers.push(window.setTimeout(fn, ms));
    let current = 0;
    const step = () => {
      setIndex(current);
      later(() => setShown(true), 30);
      later(() => setShown(false), 590 + hold);
      later(() => { current = (current + 1) % count; step(); }, 590 + hold + HOLD + GAP);
    };
    setShown(false);
    later(step, delay);
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [count, playing, hold, delay]);

  const row = box?.rows[index % (count || 1)];
  const style: CSSProperties | undefined = box && row ? {
    "--x": box.x + "px", "--y": box.y + "px", "--w": box.w + "px", "--h": box.h + "px",
    "--cx": row.card.x + "px", "--cy": row.card.y + "px", "--cw": row.card.w + "px", "--ch": row.card.h + "px",
    "--ft": row.top - 10 + "px", "--fh": row.height + 20 + "px", "--rx": row.x + "px", "--rw": row.width + "px",
  } as CSSProperties : undefined;
  return { row, style, shown, last: !!box && row === box.rows[count - 1] };
}

function ComposerBody({ message, mode, main, footRow, id }: { message: string; mode: string; main?: boolean; footRow?: boolean; id: string }) {
  return (
    <div className="ui-icp__body" data-card="" data-main={main ? "" : undefined}>
      <div className="ui-icp__write">
        <div className="ui-icp__field" {...(main ? { "data-row": "Message", "data-order": 0 } : {})}>
          <span className="ui-icp__message">{message}</span>
        </div>
        <div className="ui-icp__tools" {...(main ? { "data-row": "Toolbar", "data-order": 1 } : {})}>
          <span className="ui-icp__group">
            <span className="ui-icp__icon"><PlusIcon /></span>
            <span className="ui-icp__approval"><span className="ui-icp__approval-icon"><ApprovalIcon /></span>{mode}<span className="ui-icp__chevron"><ChevronIcon /></span></span>
          </span>
          <span className="ui-icp__group">
            <span className="ui-icp__icon"><MicIcon /></span>
            <span className="ui-icp__send"><SendIcon /></span>
          </span>
        </div>
      </div>
      <div className="ui-icp__foot" {...(footRow ? { "data-row": "Footer", "data-order": 2 } : {})}>
        <span className="ui-icp__row"><span className="ui-icp__folder"><FolderIcon /></span>Work in a folder</span>
        <span className="ui-icp__row ui-icp__row--apps">Connect apps<span className="ui-icp__logos"><GoogleIcon id={id} /><SlackIcon /><ClickUpIcon id={id} /></span></span>
      </div>
    </div>
  );
}

export type InspectComposerProps = {
  message?: string;
  above?: string | null;
  mode?: string;
  playing?: boolean;
  hold?: number;
  delay?: number;
  mirror?: boolean;
  flat?: boolean;
  className?: string;
};

export function InspectComposer({
  message = "Ask the agents to ship the new pricing page",
  above = "Summarize the pricing research for the team",
  mode = "Auto",
  playing = true,
  hold = 1600,
  delay = 600,
  mirror = true,
  flat = false,
  className,
}: InspectComposerProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const id = useInspectId();
  const { row, style, shown, last } = useSelection(stageRef, playing, hold, delay);
  return (
    <div className={["ui-icp", className].filter(Boolean).join(" ")} data-mirror={mirror ? "" : undefined} data-flat={flat ? "" : undefined} aria-hidden="true">
      <div ref={stageRef} className="ui-icp__stage">
        <div className="ui-icp__main">
          {above !== null && <div className="ui-icp__above"><ComposerBody message={above} mode={mode} footRow id={id} /></div>}
          <ComposerBody message={message} mode={mode} main footRow={above === null} id={id} />
        </div>
        {row && <div className="ui-icp__marks" style={style}>
          <div className="ui-icp__select" data-shown={shown ? "" : undefined} data-last={last ? "" : undefined} data-other={row.card.y === 0 ? undefined : ""}>
            <span className="ui-icp__frame">
              <span className="ui-icp__box" />
              <span className="ui-icp__tag"><TagIcon />{row.name}</span>
              <span className="ui-icp__handle ui-icp__handle--tl" />
              <span className="ui-icp__handle ui-icp__handle--tr" />
              <span className="ui-icp__handle ui-icp__handle--br" />
              <span className="ui-icp__handle ui-icp__handle--bl" />
              <span className="ui-icp__badge ui-icp__badge--blue ui-icp__badge--pad-top">10</span>
              <span className="ui-icp__badge ui-icp__badge--blue ui-icp__badge--pad-side">10</span>
            </span>
            <span className="ui-icp__guide" />
            <span className="ui-icp__badge ui-icp__badge--red ui-icp__badge--edge">0</span>
            <CursorIcon />
            <span className="ui-icp__size">W Fill <b>{Math.round(row.width)}px</b></span>
          </div>
        </div>}
      </div>
    </div>
  );
}
