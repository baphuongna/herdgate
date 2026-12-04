/* Adapted from Affect UI (illustrations/agent-mode.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

export type AgentModeProps = {
  /** Placeholder while agent mode is off */
  placeholder?: string;
  /** Placeholder once agent mode is on */
  agentPlaceholder?: string;
  /** The pill's label */
  label?: string;
  /** The agent's id – its 3×3 pixel pattern comes from it */
  agent?: string;
  /** `true` holds it on, `false` holds it off; leave it out to follow the pointer */
  active?: boolean;
  /** Extra class on the root */
  className?: string;
};

const DELAYS = [0, 120, 240, 120, 240, 360, 240, 360, 480];

/** Deterministic 3×3 pixel mark, mirrored left-to-right, with at least five lit pixels */
function pixels(id: string): number[] {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  for (let round = 0; round < 64; round++) {
    const bits = (hash >> (round % 26)) & 63;
    const pattern = [0, 1, 2].flatMap((row) => {
      const bit = (bits >> (row * 2)) & 1;
      return [bit, (bits >> (row * 2 + 1)) & 1, bit];
    });
    if (pattern.filter(Boolean).length >= 5) return pattern;
    hash = (hash * 1103515245 + 12345) >>> 0;
  }
  return [1, 0, 1, 0, 1, 0, 1, 0, 1];
}

function PixelMark({ id }: { id: string }) {
  return (
    <span className="ui-agmd__mark">
      {pixels(id).map((on, i) => (
        <i key={i} data-on={on ? "" : undefined} style={{ animationDelay: `${DELAYS[i]}ms` }} />
      ))}
    </span>
  );
}

const PlusIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
    <path d="M12 5v14M5 12h14" />
  </svg>
);

const PaperclipIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M8 11.5v4.5a4 4 0 0 0 8 0V6.5a2.5 2.5 0 0 0-5 0V16a1 1 0 0 0 2 0V7.5" />
  </svg>
);

const MicIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="8.5" y="3" width="7" height="12" rx="3.5" />
    <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
  </svg>
);

const CursorIcon = () => (
  <svg viewBox="-2.186 -0.256 18.514 22.277" aria-hidden="true">
    <path
      transform="rotate(21.37)"
      d="M13.92 4.07c1.69.66 3.03 1.18 3.94 1.68.46.25.87.53 1.16.86.31.35.51.79.48 1.29-.03.51-.27.92-.62 1.23-.33.3-.77.53-1.25.74-.96.4-2.36.78-4.12 1.26-.56.15-.98.27-1.26.37-.26.1-.38.18-.47.27-.09.09-.17.21-.27.47-.1.28-.22.7-.37 1.26-.48 1.76-.86 3.16-1.26 4.12-.2.49-.44.93-.74 1.25-.32.35-.72.6-1.23.62-.51.03-.94-.17-1.29-.48-.33-.29-.61-.7-.86-1.16-.5-.91-1.02-2.25-1.68-3.94L1.66 7.76C.96 5.99.41 4.59.16 3.51-.09 2.44-.12 1.39.63.63 1.39-.12 2.44-.09 3.51.16c1.08.25 2.48.8 4.25 1.5l6.16 2.41Z"
    />
  </svg>
);

export function AgentMode({
  placeholder = "Ask anything",
  agentPlaceholder = "Give the agent a task",
  label = "Agent",
  agent = "agent",
  active,
  className,
}: AgentModeProps) {
  return (
    <div className={["ui-agmd", className].filter(Boolean).join(" ")} data-active={active === undefined ? undefined : String(active)} aria-hidden="true">
      <span className="ui-agmd__bg">
        <i />
      </span>
      <div className="ui-agmd__composer">
        <div className="ui-agmd__text">
          <span className="ui-agmd__caret" />
          <span className="ui-agmd__ph">
            <span className="ui-agmd__ph-off">{placeholder}</span>
            <span className="ui-agmd__ph-on">{agentPlaceholder}</span>
          </span>
        </div>
        <div className="ui-agmd__bar">
          <span className="ui-agmd__icon"><PlusIcon /></span>
          <span className="ui-agmd__icon"><PaperclipIcon /></span>
          <span className="ui-agmd__pill">
            <PixelMark id={agent} />
            {label}
            <span className="ui-agmd__cursor"><CursorIcon /></span>
          </span>
          <span className="ui-agmd__icon"><MicIcon /></span>
        </div>
      </div>
    </div>
  );
}
