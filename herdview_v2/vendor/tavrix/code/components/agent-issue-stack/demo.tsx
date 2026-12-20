"use client";

import { useState } from "react";
import AgentIssueStack, { type AgentIssue, type AgentIssueStackVariant } from "./index";

/* The live demo from upstream: six issues found by agents, shown one at a time. The switch
 * flips between the stack and the cycle; each card then goes on by itself every 3.2 seconds. */

function KeyIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="#EE3E9E" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="8" cy="15" r="4" />
      <path d="M11 12l8.5-8.5M16.5 6.5l2.5 2.5M14.5 8.5l2 2" />
    </svg>
  );
}

function CardIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="2" y="4.5" width="20" height="15" rx="3" fill="#F28A2E" />
      <path d="M2 9.5h20" stroke="#ffffff" strokeWidth="2" />
      <path d="M6 15h4" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function ReactIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="#0190FE" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 19V6M6.5 11.5L12 6l5.5 5.5" />
      <path d="M5 21h14" />
    </svg>
  );
}

function DocsIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 2.5h8l5 5v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-17a1 1 0 0 1 1-1Z" fill="#22A55B" />
      <path d="M8.5 12h7M8.5 15.5h7M8.5 8.5h3" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function LoopIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="#A651F0" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" />
      <path d="M19.5 4.5v4h-4" />
    </svg>
  );
}

function InvoiceIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 3.5h14v17l-2.3-1.5-2.4 1.5-2.3-1.5-2.3 1.5-2.4-1.5L5 20.5v-17Z" fill="#13B3A0" />
      <path d="M8.5 8.5h7M8.5 12h7M8.5 15.5h4" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

const ISSUES: AgentIssue[] = [
  {
    id: "auth",
    ref: { kind: "pr", label: "#412" },
    color: "#EE3E9E",
    time: "4 min ago",
    title: "Fix sign-up after the auth key rotation",
    text: "New accounts failed to create sessions once the signing key rotated. Triage found the cause and is testing the fix.",
    icon: <KeyIcon />,
    priority: "high",
    users: 78,
    owner: { kind: "agent", id: "triage", name: "Triage", working: true },
  },
  {
    id: "csv",
    ref: { kind: "branch", label: "feat/csv-export" },
    color: "#F28A2E",
    time: "18 min ago",
    title: "Add CSV export to the billing page",
    text: "Customers asked to download their invoices in bulk. Coder is adding an export with date range and currency.",
    icon: <CardIcon />,
    priority: "medium",
    diff: { add: 214, del: 12 },
    owner: { kind: "agent", id: "coder", name: "Coder", color: "rgba(166, 81, 240, 0.85)", working: true },
  },
  {
    id: "react",
    ref: { kind: "pr", label: "#415" },
    color: "#0190FE",
    time: "32 min ago",
    title: "Upgrade the app to React 19.2",
    text: "Moves the forms to actions and drops two polyfills. Waiting on a review before it goes to staging.",
    icon: <ReactIcon />,
    priority: "medium",
    diff: { add: 96, del: 131 },
    owner: { kind: "agent", id: "upkeep", name: "Upkeep", color: "rgba(242, 138, 46, 0.9)" },
  },
  {
    id: "docs",
    ref: { kind: "merged", label: "#405" },
    color: "#22A55B",
    time: "1 h ago",
    title: "API docs updated for v2.4",
    text: "Every new endpoint has an example now, and the old pagination guide points to the cursor version.",
    icon: <DocsIcon />,
    priority: "low",
    diff: { add: 540, del: 310 },
    owner: { kind: "agent", id: "docs", name: "Docs", color: "rgba(34, 165, 91, 0.9)" },
  },
  {
    id: "loop",
    ref: { kind: "branch", label: "fix/tool-backoff" },
    color: "#A651F0",
    time: "Just now",
    title: "Researcher loops on a rate-limited tool",
    text: "github.search_code returns 429 and the Researcher retries without backing off – 2,400 calls in ten minutes.",
    icon: <LoopIcon />,
    priority: "urgent",
    owner: { kind: "agent", id: "watchdog", name: "Watchdog", color: "rgba(232, 72, 85, 0.85)", working: true },
  },
  {
    id: "invoice",
    ref: { kind: "pr", label: "#409" },
    color: "#13B3A0",
    time: "2 h ago",
    title: "Round invoice totals once, not per line",
    text: "Some totals were a cent off from the PDF. The fix rounds the sum and adds tests for 14 currencies.",
    icon: <InvoiceIcon />,
    priority: "medium",
    users: 207,
    owner: { kind: "agent", id: "ledger", name: "Ledger", color: "rgba(19, 179, 160, 0.9)", working: true },
  },
];

const MODES: { id: AgentIssueStackVariant; label: string }[] = [
  { id: "stack", label: "Stack" },
  { id: "cycle", label: "Cycle" },
];

export default function AgentIssueStackDemo() {
  const [variant, setVariant] = useState<AgentIssueStackVariant>("stack");

  return (
    <div className="ais-demo">
      <style href="ui-agent-issue-stack-demo" precedence="default">{demoCss}</style>
      <div className="ais-demo__switch" role="group" aria-label="Layout">
        {MODES.map((mode) => (
          <button
            key={mode.id}
            type="button"
            className="ais-demo__opt"
            aria-pressed={variant === mode.id}
            onClick={() => setVariant(mode.id)}
          >
            {mode.label}
          </button>
        ))}
      </div>
      <AgentIssueStack key={variant} variant={variant} issues={ISSUES} label="Issues the agents found" />
    </div>
  );
}

/* The demo's own styles, inlined alongside the component's stylesheet. */
const demoCss = `.ais-demo{--ais-focus:#0060e2b3;grid-template-columns:minmax(0,360px);place-content:center;justify-items:center;gap:24px;width:100%;padding-inline:16px;display:grid}.ais-demo__switch{background:#0000000a;border-radius:8px;gap:2px;padding:2px;display:flex}.ais-demo__opt{height:24px;font:inherit;color:#00000080;cursor:pointer;-webkit-tap-highlight-color:transparent;background:0 0;border:0;border-radius:6px;padding:0 12px;font-size:12px;font-weight:500;line-height:16px}.ais-demo__opt:hover{color:#000000e0}.ais-demo__opt[aria-pressed=true]{color:#000000e0;background:#fff;box-shadow:0 0 0 .5px #0000000f,0 1px 2px #00000014}.ais-demo__opt:focus-visible{outline:2px solid var(--ais-focus);outline-offset:2px}:where(.dark,[data-theme=dark]) .ais-demo{--ais-focus:#4d8dffcc}:where(.dark,[data-theme=dark]) .ais-demo__switch{background:#ffffff0f}:where(.dark,[data-theme=dark]) .ais-demo__opt{color:#ffffff80}:where(.dark,[data-theme=dark]) .ais-demo__opt:is(:hover,[aria-pressed=true]){color:#ffffffe6}:where(.dark,[data-theme=dark]) .ais-demo__opt[aria-pressed=true]{box-shadow:none;background:#ffffff1f}.card__preview .ais-demo{grid-template-columns:auto;padding-top:30px;position:absolute;inset:0}.card__preview .ais-demo :is(.ui-ais,.ui-aisc){zoom:.62;width:360px}.card__preview .ais-demo :is(.ui-ais__nav,.ui-aisc__nav,.ais-demo__switch){display:none}
`;
