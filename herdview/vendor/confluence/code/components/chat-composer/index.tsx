/* Adapted from Affect UI (components/chat-composer-clean.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";
import "./index.css";

/*
 * Chat Composer – a prompt field with a model picker, voice input, app connections and an approval
 * request. Menus open from the corner of their button and stay inside the card.
 */

export type ChatModel = { id: string; name: string; icon?: ReactNode };
export type ChatApp = { id: string; name: string; logo?: ReactNode };

export type ChatComposerProps = {
  placeholder?: string;
  models?: ChatModel[];
  /** Duration of the "Request approval" loading state in ms */
  loadMs?: number;
  /** Demo transcript that appears word by word while recording */
  dictation?: string;
  onSend?: (message: string, details: { model: string }) => void;
  onModelChange?: (model: ChatModel) => void;
  onAttach?: () => void;
  onRequestApproval?: () => void;
  folders?: string[];
  folder?: string;
  onFolderChange?: (folder: string | null) => void;
  apps?: ChatApp[];
  connectedApps?: string[];
  onAppsChange?: (connected: string[]) => void;
  className?: string;
};

function PlusIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M8 2.5c.28 0 .5.22.5.5v4.5H13a.5.5 0 0 1 0 1H8.5V13a.5.5 0 0 1-1 0V8.5H3a.5.5 0 0 1 0-1h4.5V3c0-.28.22-.5.5-.5Z" />
    </svg>
  );
}

function HandIcon() {
  return (
    <svg viewBox="0 0 68.155 68.155" fill="none" aria-hidden="true">
      <path
        d="M52.5305 32.6557V24.8463C52.5305 22.1016 54.7555 19.8766 57.5001 19.8766C60.2448 19.8766 62.4698 22.1016 62.4698 24.8463V42.027C62.4698 53.3194 53.3154 62.4735 42.0233 62.4735H34.2388M22.7127 39.7552L15.94 31.8537C14.8314 30.5602 13.2129 29.8159 11.5094 29.8159H11.1235C8.11379 29.8159 5.67395 32.2558 5.67395 35.2655C5.67395 36.3412 5.99241 37.393 6.58919 38.2881L16.4118 53.0221C20.3482 58.9269 26.9753 62.4735 34.0719 62.4735"
        stroke="currentColor" strokeWidth="4.7" strokeLinecap="round" strokeLinejoin="round"
      />
      <path
        d="M52.534 24.1378V16.3284C52.534 13.5837 50.3091 11.3588 47.5644 11.3588C44.8197 11.3588 42.5948 13.5837 42.5948 16.3284V29.8174"
        stroke="currentColor" strokeWidth="4.7" strokeLinecap="round" strokeLinejoin="round"
      />
      <path
        d="M42.5958 29.8198V10.6513C42.5958 7.90661 40.3708 5.68163 37.6262 5.68163C34.8815 5.68163 32.6565 7.90661 32.6565 10.6513V28.4"
        stroke="currentColor" strokeWidth="4.7" strokeLinecap="round" strokeLinejoin="round"
      />
      <path
        d="M32.6576 28.3975V16.3284C32.6576 13.5837 30.4326 11.3588 27.6879 11.3588C24.9433 11.3588 22.7183 13.5837 22.7183 16.3284V39.7567"
        stroke="currentColor" strokeWidth="4.7" strokeLinecap="round" strokeLinejoin="round"
      />
    </svg>
  );
}

function ChevronIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9"
        stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"
      />
    </svg>
  );
}

function MicIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M7 6.5C7 4.01472 9.01472 2 11.5 2C13.9853 2 16 4.01472 16 6.5V11.5C16 13.9853 13.9853 16 11.5 16C9.01472 16 7 13.9853 7 11.5V6.5Z"
        stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"
      />
      <path
        d="M11.5 19H11.0828C7.57267 19 4.57706 16.4623 4 13M11.5 19H11.9172C15.4273 19 18.4229 16.4623 19 13M11.5 19V22"
        stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"
      />
    </svg>
  );
}

function SendIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 5.5V19" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <path
        d="M18 11C18 11 13.5811 5.00001 12 5C10.4188 4.99999 6 11 6 11"
        stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"
      />
    </svg>
  );
}

function DiscardIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M18 6L6.00081 17.9992M17.9992 18L6 6.00085" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 14L8.5 17.5L19 6.5" />
    </svg>
  );
}

function FolderIcon() {
  return (
    <svg viewBox="0 0 67 67" fill="none" aria-hidden="true">
      <path d="M11.17 15.35v15.36h44.67v-6.98c0-3.86-3.13-6.98-6.98-6.98H33.5l-3.93-5.89a5.58 5.58 0 0 0-4.64-2.49h-6.78c-3.86 0-6.98 3.13-6.98 6.98Z" fill="#00A1FF" />
      <path
        d="M33.5 16.75l-3.93-5.89a5.58 5.58 0 0 0-4.64-2.49h-6.78c-3.86 0-6.98 3.13-6.98 6.98v15.36h44.67v-6.98c0-3.86-3.13-6.98-6.98-6.98H33.5Zm0 0h-9.77"
        stroke="#00A1FF" strokeWidth="4.19" strokeLinecap="round" strokeLinejoin="round"
      />
      <path
        d="M6.59 42.38c-1.05-5.26-1.57-7.89-.08-9.67l.31-.34c1.66-1.66 4.59-1.66 10.45-1.66h32.46c5.86 0 8.79 0 10.45 1.66l.31.34c1.49 1.78.97 4.41-.08 9.67-1.51 7.56-2.26 11.34-5.1 13.66l-.6.46c-3.01 2.13-7.23 2.13-15.66 2.13h-11.1c-8.43 0-12.64 0-15.66-2.13l-.6-.46c-2.84-2.32-3.6-6.1-5.1-13.66Z"
        fill="#3CC7FF" stroke="#3CC7FF" strokeWidth="4.19"
      />
    </svg>
  );
}

function GmailLogo() {
  return (
    <svg viewBox="0 0 56.4108 44.8722" fill="none" aria-hidden="true">
      <path
        d="M44.2255 5.76727H56.4051V41.0239C56.4051 43.148 54.683 44.8701 52.5589 44.8701H46.1486C45.8961 44.8701 45.646 44.8204 45.4127 44.7237C45.1794 44.6271 44.9674 44.4854 44.7888 44.3069C44.6102 44.1283 44.4686 43.9163 44.3719 43.683C44.2753 43.4497 44.2255 43.1996 44.2255 42.947V5.76727Z"
        fill="url(#ui-ccc_r_3_-0)"
      />
      <path
        d="M12.1796 5.76727H0V41.0239C0 43.148 1.72213 44.8701 3.84618 44.8701H10.2565C10.509 44.8701 10.7591 44.8204 10.9924 44.7237C11.2257 44.6271 11.4377 44.4854 11.6163 44.3069C11.7949 44.1283 11.9365 43.9163 12.0332 43.683C12.1298 43.4497 12.1796 43.1996 12.1796 42.947V5.76727Z"
        fill="#FC413D"
      />
      <path
        d="M10.0085 1.42778C7.43377 -0.736342 3.5924 -0.403647 1.42828 2.17105C-0.735843 4.74543 -0.403148 8.58681 2.17155 10.7512L26.5557 31.2479C27.0178 31.6362 27.602 31.8492 28.2056 31.8492C28.8091 31.8492 29.3934 31.6362 29.8554 31.2479L54.2396 10.7509C56.814 8.58681 57.1467 4.74543 54.9825 2.17073C52.8184 -0.403648 48.977 -0.736342 46.4027 1.42778L28.2054 16.724L10.0085 1.42778Z"
        fill="url(#ui-ccc_r_3_-1)"
      />
      <defs>
        <linearGradient id="ui-ccc_r_3_-0" x1="50.3153" y1="5.76727" x2="50.3153" y2="44.8701" gradientUnits="userSpaceOnUse">
          <stop stopColor="#60D673" />
          <stop offset="0.17" stopColor="#42C868" />
          <stop offset="0.39" stopColor="#0EBC5F" />
          <stop offset="0.62" stopColor="#00A9BB" />
          <stop offset="0.86" stopColor="#3C90FF" />
          <stop offset="1" stopColor="#3186FF" />
        </linearGradient>
        <linearGradient id="ui-ccc_r_3_-1" x1="6.04194e-05" y1="6.45153" x2="56.4107" y2="6.45153" gradientUnits="userSpaceOnUse">
          <stop offset="0.08" stopColor="#FF63A0" />
          <stop offset="0.3" stopColor="#FC413D" />
          <stop offset="0.5" stopColor="#FC413D" />
          <stop offset="0.65" stopColor="#FC413D" />
          <stop offset="0.72" stopColor="#FC5C30" />
          <stop offset="0.86" stopColor="#FEB10C" />
          <stop offset="0.91" stopColor="#FEC700" />
          <stop offset="0.96" stopColor="#FFDB0F" />
        </linearGradient>
      </defs>
    </svg>
  );
}

function SlackLogo() {
  return (
    <svg viewBox="0 0 49.883 49.877" fill="none" aria-hidden="true">
      <g transform="translate(0 0)">
        <path d="M18.3549 10.4784C15.4713 10.4784 13.1157 8.12279 13.1157 5.2392C13.1157 2.35561 15.4713 0 18.3549 0C21.2385 0 23.5941 2.35561 23.5941 5.2392V10.4784H18.3549Z" fill="#36C5F0" />
        <path d="M18.3575 13.12C21.2411 13.12 23.5967 15.4756 23.5967 18.3592C23.5967 21.2428 21.2411 23.5984 18.3575 23.5984H5.2392C2.35561 23.5984 0 21.2428 0 18.3592C0 15.4756 2.35561 13.12 5.2392 13.12H18.3575Z" fill="#36C5F0" />
      </g>
      <g transform="translate(26.28 0)">
        <path d="M13.1244 18.3592C13.1244 15.4756 15.48 13.12 18.3636 13.12C21.2472 13.12 23.6028 15.4756 23.6028 18.3592C23.6028 21.2428 21.2472 23.5984 18.3636 23.5984H13.1244V18.3592Z" fill="#2EB67D" />
        <path d="M10.4785 18.3575C10.4785 21.2411 8.12286 23.5967 5.23927 23.5967C2.35568 23.5967 7.4362e-05 21.2411 7.4362e-05 18.3575V5.2392C7.4362e-05 2.35561 2.35568 0 5.23927 0C8.12286 0 10.4785 2.35561 10.4785 5.2392V18.3575Z" fill="#2EB67D" />
      </g>
      <g transform="translate(0 26.28)">
        <path d="M10.4784 5.2392C10.4784 8.12279 8.12279 10.4784 5.2392 10.4784C2.35561 10.4784 0 8.12279 0 5.2392C0 2.35561 2.35561 0 5.2392 0H10.4784V5.2392Z" fill="#E01E5A" />
        <path d="M13.1157 5.2392C13.1157 2.35561 15.4713 0 18.3549 0C21.2385 0 23.5941 2.35561 23.5941 5.2392V18.3575C23.5941 21.2411 21.2385 23.5967 18.3549 23.5967C15.4713 23.5967 13.1157 21.2411 13.1157 18.3575V5.2392Z" fill="#E01E5A" />
      </g>
      <g transform="translate(26.28 26.28)">
        <path d="M5.23927 13.1157C8.12286 13.1157 10.4785 15.4713 10.4785 18.3549C10.4785 21.2385 8.12286 23.5941 5.23927 23.5941C2.35568 23.5941 7.4362e-05 21.2385 7.4362e-05 18.3549V13.1157H5.23927Z" fill="#ECB22E" />
        <path d="M5.23927 10.4784C2.35568 10.4784 7.4362e-05 8.12279 7.4362e-05 5.2392C7.4362e-05 2.35561 2.35568 0 5.23927 0H18.3576C21.2412 0 23.5968 2.35561 23.5968 5.2392C23.5968 8.12279 21.2412 10.4784 18.3576 10.4784H5.23927Z" fill="#ECB22E" />
      </g>
    </svg>
  );
}

function ClickUpLogo() {
  return (
    <svg viewBox="0 0 49.7096 59.6884" fill="none" aria-hidden="true">
      <path
        fillRule="evenodd" clipRule="evenodd"
        d="M0 45.9002L9.1618 38.8247C14.0602 45.1745 19.2307 48.1679 24.9455 48.1679C30.6603 48.1679 35.7401 45.2652 40.3663 38.9154L49.7096 45.8094C42.997 54.8805 34.6516 59.6882 24.9455 59.6882C15.3301 59.6882 6.89403 54.8805 0 45.9002Z"
        fill="url(#ui-ccc_r_4_-0)"
      />
      <path
        fillRule="evenodd" clipRule="evenodd"
        d="M24.9535 15.3301L8.62558 29.3903L1.09657 20.5914L25.0442 0L48.8105 20.5914L41.1908 29.2996L24.9535 15.3301Z"
        fill="url(#ui-ccc_r_4_-1)"
      />
      <defs>
        <linearGradient id="ui-ccc_r_4_-0" x1="0" y1="49.2666" x2="49.75" y2="49.2666" gradientUnits="userSpaceOnUse">
          <stop stopColor="#8930FD" />
          <stop offset="1" stopColor="#49CCF9" />
        </linearGradient>
        <linearGradient id="ui-ccc_r_4_-1" x1="1.09231" y1="14.6901" x2="48.7603" y2="14.6901" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FF02F0" />
          <stop offset="1" stopColor="#FFC800" />
        </linearGradient>
      </defs>
    </svg>
  );
}

function NotionLogo() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M5 3.5H19V20.5L16.5 19L14 20.5L11.5 19L9 20.5L5 19V3.5Z" fill="#111111" />
      <path d="M9 8V16M15 8V16M9 8L15 16M15 8L9 16" stroke="#ffffff" strokeWidth="1.4" />
    </svg>
  );
}

const GLYPHS: Record<string, ReactNode> = {
  spark: (
    <>
      <path d="M15 2L15.5387 4.39157C15.9957 6.42015 17.5798 8.00431 19.6084 8.46127L22 9L19.6084 9.53873C17.5798 9.99569 15.9957 11.5798 15.5387 13.6084L15 16L14.4613 13.6084C14.0043 11.5798 12.4202 9.99569 10.3916 9.53873L8 9L10.3916 8.46127C12.4201 8.00431 14.0043 6.42015 14.4613 4.39158L15 2Z" />
      <path d="M7 12L7.38481 13.7083C7.71121 15.1572 8.84275 16.2888 10.2917 16.6152L12 17L10.2917 17.3848C8.84275 17.7112 7.71121 18.8427 7.38481 20.2917L7 22L6.61519 20.2917C6.28879 18.8427 5.15725 17.7112 3.70827 17.3848L2 17L3.70827 16.6152C5.15725 16.2888 6.28879 15.1573 6.61519 13.7083L7 12Z" />
    </>
  ),
  clip: <path d="M19.5 12.5L12.6 19.4C10.6 21.4 7.4 21.4 5.4 19.4C3.4 17.4 3.4 14.2 5.4 12.2L12.8 4.8C14.1 3.5 16.2 3.5 17.6 4.8C18.9 6.2 18.9 8.3 17.6 9.6L10.4 16.8C9.7 17.5 8.6 17.5 7.9 16.8C7.2 16.1 7.2 15 7.9 14.3L14.5 7.7" />,
  folder: (
    <>
      <path d="M3 7.5C3 6.1 4.1 5 5.5 5H9.2C9.9 5 10.5 5.3 11 5.8L12.2 7H18.5C19.9 7 21 8.1 21 9.5V16.5C21 17.9 19.9 19 18.5 19H5.5C4.1 19 3 17.9 3 16.5V7.5Z" />
      <path d="M3 10H21" />
    </>
  ),
  target: (
    <>
      <path d="M21 12A9 9 0 1 1 12 3" />
      <path d="M17 12A5 5 0 1 1 12 7" />
      <path d="M12 12L19 5M16 4.5V8H19.5" />
    </>
  ),
  bulb: <path d="M9 18H15M10 21H14M12 3C8.7 3 6 5.6 6 8.9C6 11.1 7.2 12.6 8.4 13.8C9 14.4 9.4 15.2 9.4 16V16.5H14.6V16C14.6 15.2 15 14.4 15.6 13.8C16.8 12.6 18 11.1 18 8.9C18 5.6 15.3 3 12 3Z" />,
  record: (
    <>
      <circle cx="12" cy="12" r="8.2" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="12" cy="12" r="4.6" fill="currentColor" />
    </>
  ),
  verify: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M8.5 12.5L10.8 14.8L15.5 9.8" />
    </>
  ),
  alert: (
    <>
      <path d="M33.2482 22.1795V33.27" transform="translate(-21.2482 -10.1795) scale(0.3535)" />
      <path d="M8.29475 31.0087V22.9595C8.29475 18.4124 8.29475 16.1389 9.4152 14.6555C10.5356 13.1722 13.069 12.452 18.1357 11.0118C21.5973 10.0278 24.6487 8.84228 27.0868 7.76002C30.4109 6.28445 32.0728 5.54666 33.2484 5.54666C34.4237 5.54666 36.0859 6.28445 39.41 7.76002C41.848 8.84228 44.8995 10.0278 48.3612 11.0118C53.4278 12.452 55.9612 13.1722 57.0816 14.6555C58.202 16.1389 58.202 18.4124 58.202 22.9595V31.0087C58.202 46.605 44.1648 55.9626 37.1467 59.6666C35.4635 60.5549 34.622 60.9991 33.2484 60.9991C31.8748 60.9991 31.0331 60.5549 29.3498 59.6666C22.3319 55.9626 8.29475 46.605 8.29475 31.0087Z" transform="translate(-21.2482 -10.1795) scale(0.3535)" />
    </>
  ),
};

function Glyph({ name }: { name: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {GLYPHS[name] ?? GLYPHS.spark}
    </svg>
  );
}

const DEFAULT_MODELS: ChatModel[] = [
  { id: "auto", name: "Auto", icon: "✦" },
  { id: "claude", name: "Claude", icon: "✦" },
  { id: "chatgpt", name: "ChatGPT", icon: "◎" },
];
const DEFAULT_FOLDERS = ["Website redesign", "Q3 planning", "Customer research"];
const DEFAULT_APPS: ChatApp[] = [
  { id: "gmail", name: "Gmail", logo: <GmailLogo /> },
  { id: "slack", name: "Slack", logo: <SlackLogo /> },
  { id: "clickup", name: "ClickUp", logo: <ClickUpLogo /> },
  { id: "notion", name: "Notion", logo: <NotionLogo /> },
];

type MenuName = "add" | "approval" | "model" | "folder" | "apps";

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));

function viewportRect(el: HTMLElement) {
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const { overflowX, overflowY } = getComputedStyle(p);
    if (overflowX !== "visible" || overflowY !== "visible") {
      const r = p.getBoundingClientRect();
      return { top: Math.max(r.top, 0), left: Math.max(r.left, 0), right: Math.min(r.right, window.innerWidth), bottom: Math.min(r.bottom, window.innerHeight) };
    }
  }
  return { top: 0, left: 0, right: window.innerWidth, bottom: window.innerHeight };
}

type MenuOption = {
  id: string;
  name: string;
  desc?: string;
  logo?: ReactNode;
  role?: "option" | "menuitem" | "menuitemcheckbox";
  checked?: boolean;
  selected?: boolean;
  alert?: boolean;
  onPick: () => void;
};

type ComposerMenuProps = {
  open: boolean;
  label: string;
  role?: "menu" | "listbox";
  title?: string;
  head?: ReactNode;
  options: MenuOption[];
  anchor: () => HTMLElement | null;
  container: { current: HTMLElement | null };
  align?: "start" | "end";
  width?: number;
  wide?: boolean;
  inline?: boolean;
  onClose: () => void;
};

type Placement = { top: number; left: number; width: number; up: boolean; fromTop: number; fromLeft: number; fromRadius: number };

function ComposerMenu({ open, label, role = "listbox", title, head, options, anchor, container, align = "end", width = 260, wide, inline, onClose }: ComposerMenuProps) {
  const id = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [active, setActive] = useState(0);
  const [fill, setFill] = useState({ y: 0, h: 0, glide: false });
  const [highlight, setHighlight] = useState(false);
  const [placed, setPlaced] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [reset, setReset] = useState(true);
  const [more, setMore] = useState(false);
  const [pos, setPos] = useState<Placement>({ top: 0, left: 0, width, up: true, fromTop: 0, fromLeft: 0, fromRadius: 0 });
  const hadHighlight = useRef(false);
  const openRef = useRef(open);
  const placedRef = useRef(placed);
  openRef.current = open;
  placedRef.current = placed;

  useLayoutEffect(() => {
    if (!open) {
      setPlaced(false);
      const timer = window.setTimeout(() => setReset(true), 320);
      return () => window.clearTimeout(timer);
    }
    if (reset) {
      setReset(false);
      return;
    }
    const trigger = anchor();
    const box = container.current;
    const panel = panelRef.current;
    if (!trigger || !box || !panel) return;
    const a = trigger.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    const clip = viewportRect(box);
    const scale = b.width / (box.offsetWidth || b.width) || 1;
    const w = Math.min(wide ? box.offsetWidth : width, (clip.right - clip.left) / scale - 16);
    panel.style.width = `${w}px`;
    panel.style.maxHeight = "";
    const scaledW = w * scale;
    const h = panel.offsetHeight * scale;
    const pad = 8 * scale;
    const offset = wide ? -6 * scale : 0;
    const gap = 8 * scale;
    const from = wide ? b : a;
    const above = from.top + offset - (clip.top + gap);
    const below = clip.bottom - gap - (from.bottom + pad);
    const up = wide ? above >= Math.min(h, 160 * scale) || above >= below : above >= h || above >= below;
    const maxH = Math.min(h, Math.max(0, up ? above : below));
    const topPx = clamp(up ? from.top + offset - maxH : from.bottom + pad, clip.top + gap, clip.bottom - gap - maxH);
    const leftPx = clamp(wide ? b.left : align === "start" ? a.left : a.right - scaledW, clip.left + gap, clip.right - gap - scaledW);
    const fromLeft = clamp(a.left - leftPx, 0, scaledW - 1) / scale;
    const fromTop = (up ? clamp(maxH - a.height, 0, maxH - 1) : 0) / scale;
    panel.style.maxHeight = `${maxH / scale}px`;
    setPos({ top: (topPx - b.top) / scale, left: (leftPx - b.left) / scale, width: w, up, fromTop, fromLeft, fromRadius: 6 });
    setActive(Math.max(0, options.findIndex((option) => option.checked || option.selected)));
    setHighlight(false);
    setPlacing(true);
  }, [open, reset]);

  useLayoutEffect(() => {
    if (!openRef.current || placedRef.current || !panelRef.current) return;
    void getComputedStyle(panelRef.current).clipPath;
    setPlacing(false);
    setPlaced(true);
  }, [pos]);

  useEffect(() => {
    if (!placed) return;
    panelRef.current?.focus({ preventScroll: true });
    if (panelRef.current?.matches(":focus-visible")) setHighlight(true);
    const panel = panelRef.current;
    if (panel) setMore(panel.scrollTop + panel.clientHeight < panel.scrollHeight - 2);
  }, [placed]);

  useLayoutEffect(() => {
    const option = optionRefs.current[active];
    setFill(option ? { y: option.offsetTop, h: option.offsetHeight, glide: hadHighlight.current && highlight } : { y: 0, h: 0, glide: false });
    const panel = panelRef.current;
    if (option && panel && open) {
      if (option.offsetTop < panel.scrollTop) panel.scrollTop = option.offsetTop - 4;
      else if (option.offsetTop + option.offsetHeight > panel.scrollTop + panel.clientHeight) panel.scrollTop = option.offsetTop + option.offsetHeight - panel.clientHeight + 4;
    }
    hadHighlight.current = highlight;
  }, [active, highlight, open]);

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!panelRef.current?.contains(target) && !anchor()?.contains(target)) onClose();
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const last = options.length - 1;
    const next: Record<string, number> = { ArrowDown: Math.min(last, active + 1), ArrowUp: Math.max(0, active - 1), Home: 0, End: last };
    if (event.key in next) {
      event.preventDefault();
      setActive(next[event.key]);
      setHighlight(true);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      options[active]?.onPick();
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onClose();
    } else if (event.key === "Tab") {
      anchor()?.focus({ preventScroll: true });
      onClose();
    }
  };

  return (
    <div
      className="ui-ccc__menu"
      data-open={placed}
      data-placing={placing}
      data-up={pos.up}
      data-inline={inline || undefined}
      data-above={wide && pos.up || undefined}
      inert={!placed}
      style={{
        display: reset ? "none" : undefined,
        top: pos.top,
        left: pos.left,
        width: pos.width,
        "--from-top": `${pos.fromTop}px`,
        "--from-left": `${pos.fromLeft}px`,
        "--from-bottom": pos.up ? "0px" : `calc(100% - ${pos.fromRadius * 2}px)`,
        "--from-radius": `${pos.fromRadius}px`,
      } as CSSProperties}
    >
      <div
        ref={panelRef}
        className="ui-ccc__menu-panel"
        role={role}
        tabIndex={-1}
        aria-label={label}
        aria-activedescendant={placed ? `${id}-${active}` : undefined}
        onKeyDown={onKeyDown}
        onPointerLeave={() => setHighlight(false)}
        onScroll={() => {
          const panel = panelRef.current;
          if (panel) setMore(panel.scrollTop + panel.clientHeight < panel.scrollHeight - 2);
        }}
        data-more={more || undefined}
      >
        <span
          className="ui-ccc__menu-fill"
          aria-hidden="true"
          data-glide={fill.glide}
          style={{ transform: `translateY(${fill.y}px)`, height: fill.h, opacity: +highlight }}
        />
        {head && <div className="ui-ccc__menu-head">{head}</div>}
        <div className="ui-ccc__menu-section" role="group" aria-label={title ?? label}>
          {title && <div className="ui-ccc__menu-title" aria-hidden="true">{title}</div>}
          {options.map((option, i) => (
            <div
              key={option.id}
              ref={(el) => { optionRefs.current[i] = el; }}
              id={`${id}-${i}`}
              role={option.role ?? (role === "menu" ? (option.checked === undefined ? "menuitem" : "menuitemcheckbox") : "option")}
              aria-selected={role === "listbox" && option.role !== "menuitemcheckbox" ? option.selected ?? false : undefined}
              aria-checked={option.role === "menuitemcheckbox" ? !!option.checked : undefined}
              data-checked={option.checked || option.selected ? true : undefined}
              data-tone={option.alert ? "alert" : undefined}
              className="ui-ccc__option"
              onPointerEnter={() => { setActive(i); setHighlight(true); }}
              onClick={() => option.onPick()}
            >
              <span className="ui-ccc__option-logo" aria-hidden="true">{option.logo ?? <Glyph name="spark" />}</span>
              <span className="ui-ccc__option-text">
                <span className="ui-ccc__option-name" title={option.name} dir="auto">{option.name}</span>
                {option.desc && <span className="ui-ccc__option-desc" dir="auto">{option.desc}</span>}
              </span>
              <span className="ui-ccc__option-check" aria-hidden="true"><CheckIcon /></span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ChatComposer({
  placeholder = "Start by typing...",
  models = DEFAULT_MODELS,
  loadMs = 1300,
  dictation = "Draft a short update for the team about the launch.",
  onSend,
  onModelChange,
  onAttach,
  onRequestApproval,
  folders = DEFAULT_FOLDERS,
  folder,
  onFolderChange,
  apps = DEFAULT_APPS,
  connectedApps = ["gmail"],
  onAppsChange,
  className,
}: ChatComposerProps) {
  const [message, setMessage] = useState("");
  const [model, setModel] = useState(models[0]);
  const [menu, setMenu] = useState<MenuName | null>(null);
  const [busy, setBusy] = useState(false);
  const [approval, setApproval] = useState("request");
  const [approvalMorph, setApprovalMorph] = useState(false);
  const [recording, setRecording] = useState(false);
  const [words, setWords] = useState(0);
  const [bars, setBars] = useState<number[]>(() => Array(16).fill(0));
  const [activeFolder, setActiveFolder] = useState<string | null>(folder ?? null);
  const [connected, setConnected] = useState<string[]>(connectedApps);
  const [notice, setNotice] = useState("");

  const rootRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLElement>(null);
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const triggers = useRef<Partial<Record<MenuName, HTMLButtonElement | null>>>({});
  const modelWidth = useRef(0);

  const lines = Math.min(10, Math.max(2, message.split("\n").length));
  const heard = recording ? dictation.split(/\s+/).filter(Boolean).slice(0, words).join(" ") : "";
  const approvalLabel = busy
    ? "Requesting approval…"
    : approval === "unrestricted"
      ? "Unrestricted access"
      : approval === "approve"
        ? "Approve for me"
        : approval === "full"
          ? "Full access"
          : "Request approval";

  useEffect(() => {
    if (!recording) return;
    const tokens = dictation.split(/\s+/).filter(Boolean);
    let count = 0;
    const wordTimer = window.setInterval(() => {
      count = Math.min(tokens.length, count + 1);
      setWords(count);
    }, 320);
    const barTimer = window.setInterval(() => {
      setBars((prev) => prev.map(() => count < tokens.length && Math.random() > 0.3 ? 0.3 + Math.random() * 0.7 : 0));
    }, 120);
    return () => {
      window.clearInterval(wordTimer);
      window.clearInterval(barTimer);
    };
  }, [recording, dictation]);

  useEffect(() => {
    if (!busy) return;
    const id = window.setTimeout(() => {
      setBusy(false);
      setApproval("unrestricted");
      setApprovalMorph(true);
      onRequestApproval?.();
      setNotice("Unrestricted access");
    }, loadMs);
    return () => window.clearTimeout(id);
  }, [busy, loadMs, onRequestApproval]);

  useLayoutEffect(() => {
    const el = triggers.current.model;
    if (!el) return;
    const next = el.offsetWidth;
    const prev = modelWidth.current;
    modelWidth.current = next;
    if (!prev || Math.abs(next - prev) < 0.5 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.animate([{ width: `${prev}px` }, { width: `${next}px` }], { duration: 460, easing: "cubic-bezier(0.25, 1, 0.5, 1)" });
  }, [model.id]);

  const submit = () => {
    const text = message.trim();
    if (!text) return;
    onSend?.(text, { model: model.id });
    setMessage("");
    setNotice("Message sent");
  };

  const pickApproval = (value: string) => {
    setMenu(null);
    setApprovalMorph(true);
    setNotice(value === "request" ? "Requesting approval" : value === "approve" ? "Approve for me" : "Full access");
    if (value === "request") {
      setBusy(true);
      return;
    }
    setBusy(false);
    setApproval(value);
  };

  const toggleRecording = () => {
    if (recording) {
      discardRecording();
      return;
    }
    setRecording(true);
    setWords(0);
    setNotice("Recording");
  };

  const discardRecording = () => {
    setRecording(false);
    setWords(0);
    setNotice("Recording discarded");
  };

  const useRecording = () => {
    const text = dictation.trim();
    setMessage((m) => (m ? `${m}${m.endsWith(" ") ? "" : " "}${text}` : text));
    setRecording(false);
    setWords(0);
    setNotice("Dictation added");
    fieldRef.current?.focus();
  };

  const pickFolder = (name: string | null) => {
    const next = activeFolder === name ? null : name;
    setActiveFolder(next);
    onFolderChange?.(next);
    setMenu(null);
    setNotice(next ? `Working in ${next}` : "Working everywhere");
  };

  const toggleApp = (id: string) => {
    const next = connected.includes(id) ? connected.filter((a) => a !== id) : [...connected, id];
    setConnected(next);
    onAppsChange?.(next);
    setNotice(`${apps.find((a) => a.id === id)?.name ?? id} ${next.includes(id) ? "connected" : "disconnected"}`);
  };

  const openMenu = (name: MenuName, event: ReactMouseEvent<HTMLButtonElement>) => {
    if (menu === name) {
      setMenu(null);
      return;
    }
    setMenu(name);
  };

  const closeMenu = () => {
    if (menu) triggers.current[menu]?.focus();
    setMenu(null);
  };

  const onKeys = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Enter" && !event.shiftKey && event.target instanceof HTMLTextAreaElement) {
      event.preventDefault();
      submit();
    } else if (event.key === "Escape") {
      if (recording) discardRecording();
      if (menu) closeMenu();
    }
  };

  const addOptions: MenuOption[] = [
    { id: "files", name: "Files and folders", logo: <Glyph name="clip" />, onPick: () => { setMenu(null); onAttach?.(); setNotice("Attach files"); } },
    { id: "folder", name: "Work in a folder", desc: "Choose a folder for this chat", logo: <Glyph name="folder" />, onPick: () => { setMenu("folder"); setNotice("Choose a folder"); } },
    { id: "goal", name: "Goal", desc: "Set a goal to keep working toward", logo: <Glyph name="target" />, onPick: () => { setMenu(null); setNotice("Goal set"); } },
    { id: "plan", name: "Plan mode", desc: "Turn on plan mode", logo: <Glyph name="bulb" />, role: "menuitemcheckbox", onPick: () => { setMenu(null); setNotice("Plan mode on"); } },
  ];
  const approvalOptions: MenuOption[] = [
    { id: "request", name: "Request approval", desc: "Always ask before editing outside files or using the internet", logo: <HandIcon />, selected: approval === "request" || approval === "unrestricted", onPick: () => pickApproval("request") },
    { id: "approve", name: "Approve for me", desc: "Only ask for potentially unsafe actions", logo: <Glyph name="verify" />, selected: approval === "approve", onPick: () => pickApproval("approve") },
    { id: "full", name: "Full access", desc: "Unrestricted access to the internet and all files on your computer", logo: <Glyph name="alert" />, selected: approval === "full", alert: true, onPick: () => pickApproval("full") },
  ];
  const modelOptions: MenuOption[] = models.map((m) => ({
    id: m.id,
    name: m.name,
    logo: m.icon ?? <Glyph name="spark" />,
    selected: m.id === model.id,
    onPick: () => { setModel(m); onModelChange?.(m); setMenu(null); setNotice(`${m.name} selected`); },
  }));
  const folderOptions: MenuOption[] = folders.map((name) => ({
    id: name,
    name,
    logo: <Glyph name="folder" />,
    selected: activeFolder === name,
    onPick: () => pickFolder(name),
  }));
  if (activeFolder) {
    folderOptions.push({ id: "leave", name: "Work everywhere", logo: <Glyph name="folder" />, onPick: () => pickFolder(null) });
  }
  const appOptions: MenuOption[] = apps.map((app) => ({
    id: app.id,
    name: app.name,
    logo: app.logo ?? <Glyph name="spark" />,
    role: "menuitemcheckbox",
    checked: connected.includes(app.id),
    onPick: () => toggleApp(app.id),
  }));

  return (
    <div className={["ui-ccc", className].filter(Boolean).join(" ")} ref={rootRef} onKeyDown={onKeys}>
      <section
        className="ui-ccc__body"
        data-recording={recording}
        aria-label="Message composer"
        style={{ "--ui-ccc-lines": lines } as CSSProperties}
        ref={bodyRef}
      >
        <div
          className="ui-ccc__write"
          onClick={(event) => {
            if (!(event.target as HTMLElement).closest("button, input, textarea")) fieldRef.current?.focus();
          }}
        >
          <div className="ui-ccc__field">
            <textarea
              className="ui-ccc__message"
              readOnly
              tabIndex={-1}
              aria-hidden="true"
              inert
              dir="auto"
              value={message}
              style={{
                position: "absolute", visibility: "hidden", height: 0, minHeight: 0,
                transition: "none", pointerEvents: "none", overflow: "hidden", width: "532px",
              }}
            />
            <textarea
              className="ui-ccc__message"
              placeholder={placeholder}
              aria-label="Message"
              spellCheck={false}
              dir="auto"
              value={message}
              ref={fieldRef}
              onChange={(event) => setMessage(event.target.value)}
            />
            <div className="ui-ccc__draft" aria-hidden="true" dir="auto">
              <span className="ui-ccc__heard">{heard}</span>
            </div>
          </div>
          <div className="ui-ccc__tools">
            <div className="ui-ccc__group">
              <button
                type="button"
                className="ui-ccc__icon-btn"
                aria-label="Add"
                aria-haspopup="menu"
                aria-expanded={menu === "add"}
                ref={(el) => { triggers.current.add = el; }}
                onClick={(event) => openMenu("add", event)}
              >
                <PlusIcon />
              </button>
              <button
                type="button"
                className="ui-ccc__approval"
                aria-haspopup="listbox"
                aria-expanded={menu === "approval"}
                aria-busy={busy || undefined}
                data-tone={approval === "full" ? "alert" : undefined}
                ref={(el) => { triggers.current.approval = el; }}
                onClick={(event) => openMenu("approval", event)}
              >
                <span className="ui-ccc__approval-face" data-morph={approvalMorph || undefined}>
                  <span className="ui-ccc__approval-icon" aria-hidden="true"><HandIcon /></span>
                  <span className="ui-ccc__approval-text">{approvalLabel}</span>
                </span>
              </button>
            </div>
            <div className="ui-ccc__swap">
              <div className="ui-ccc__group ui-ccc__group--end">
                <button
                  type="button"
                  className="ui-ccc__model"
                  aria-haspopup="listbox"
                  aria-expanded={menu === "model"}
                  ref={(el) => { triggers.current.model = el; }}
                  onClick={(event) => openMenu("model", event)}
                >
                  <span className="ui-ccc__model-face" data-morph={model.id !== models[0]?.id ? true : undefined}>
                    {model.icon && model.id !== "auto" && <span className="ui-ccc__model-logo">{model.icon}</span>}
                    <span className="ui-ccc__model-name" title={model.name} dir="auto">{model.name}</span>
                  </span>
                  <span className="ui-ccc__chevron" aria-hidden="true"><ChevronIcon /></span>
                </button>
                <button
                  type="button"
                  className="ui-ccc__icon-btn"
                  aria-label="Voice input"
                  onClick={toggleRecording}
                >
                  <MicIcon />
                </button>
                <button type="button" className="ui-ccc__send" aria-label="Send message" disabled={!message.trim()} onClick={submit}>
                  <SendIcon />
                </button>
              </div>
              <div className="ui-ccc__group ui-ccc__group--end ui-ccc__group--voice" inert={!recording}>
                <span className="ui-ccc__trace" aria-hidden="true">
                  {bars.map((bar, i) => (
                    <span key={i} style={{ height: `${recording ? Math.max(2, Math.round(bar * 16)) : 2}px` }} />
                  ))}
                </span>
                <button type="button" className="ui-ccc__button" aria-label="Discard recording" onClick={discardRecording}>
                  <DiscardIcon />
                </button>
                <button type="button" className="ui-ccc__send" aria-label="Use recording" onClick={useRecording}>
                  <CheckIcon />
                </button>
              </div>
            </div>
          </div>
        </div>
        <div className="ui-ccc__foot">
          <button
            type="button"
            className="ui-ccc__row ui-ccc__row--folder"
            aria-haspopup="listbox"
            aria-expanded={menu === "folder"}
            title={activeFolder ?? undefined}
            ref={(el) => { triggers.current.folder = el; }}
            onClick={(event) => openMenu("folder", event)}
          >
            <span className="ui-ccc__folder" aria-hidden="true"><FolderIcon /></span>
            <span className="ui-ccc__row-label" dir="auto">{activeFolder ?? "Work in a folder"}</span>
          </button>
          <button
            type="button"
            className="ui-ccc__row ui-ccc__row--apps"
            aria-haspopup="menu"
            aria-expanded={menu === "apps"}
            ref={(el) => { triggers.current.apps = el; }}
            onClick={(event) => openMenu("apps", event)}
          >
            Connect apps
            <span className="ui-ccc__logos" aria-hidden="true">
              {apps.slice(0, 3).map((app) => <span className="ui-ccc__logo" key={app.id}>{app.logo ?? app.name.slice(0, 1)}</span>)}
            </span>
          </button>
        </div>
        <ComposerMenu open={menu === "add"} label="Add to the chat" role="menu" title="Add" inline wide options={addOptions} anchor={() => triggers.current.add ?? null} container={bodyRef} onClose={closeMenu} />
        <ComposerMenu open={menu === "approval"} label="How should actions be approved?" width={468} align="start" options={approvalOptions} anchor={() => triggers.current.approval ?? null} container={bodyRef} onClose={closeMenu} head={<><span>How should actions be approved?</span><button type="button" className="ui-ccc__menu-link" onClick={() => setNotice("Learn more about approvals")}>Learn more</button></>} />
        <ComposerMenu open={menu === "model"} label="Select a model" options={modelOptions} anchor={() => triggers.current.model ?? null} container={bodyRef} onClose={closeMenu} />
        <ComposerMenu open={menu === "folder"} label="Work in a folder" title="Work in a folder" align="start" options={folderOptions} anchor={() => triggers.current.folder ?? null} container={bodyRef} onClose={closeMenu} />
        <ComposerMenu open={menu === "apps"} label="Apps" role="menu" title="Apps" align="start" options={appOptions} anchor={() => triggers.current.apps ?? null} container={bodyRef} onClose={closeMenu} />
      </section>
      <p className="ui-ccc__sr-only" aria-live="polite">{notice}</p>
    </div>
  );
}

/** Alias kept for the catalog, which imports this preview by its demo name. */
export const ChatComposerDemo = ChatComposer;
export default ChatComposer;
