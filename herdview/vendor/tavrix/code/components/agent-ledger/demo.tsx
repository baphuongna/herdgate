"use client";

import { useSyncExternalStore } from "react";
import AgentLedger, { type LedgerEntry } from "./index";

/* The live demo from upstream: a launch agent changes prices across a handful of real
 * systems, the changes stack up in the ledger, then Undo is pointed at the price change
 * and its dependents are undone. The whole run takes 24 seconds, then starts over. */

const demoCss = `.al-demo{grid-template-columns:minmax(0,640px);justify-content:center;width:100%;display:grid}`;

function GitHubIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ color: "var(--ui-ldgc-strong, var(--ui-ldg-ink, #181717))" }}>
      <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
    </svg>
  );
}

function VercelIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ color: "var(--ui-ldgc-strong, var(--ui-ldg-ink, #000))" }}>
      <path d="M24 22.525H0l12-21.05 12 21.05z" />
    </svg>
  );
}

function StripeIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect width="24" height="24" rx="6" fill="#635BFF" />
      <path
        fill="#fff"
        transform="translate(5 5) scale(0.5833)"
        d="M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.594-7.305h.003z"
      />
    </svg>
  );
}

function NotionIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ color: "var(--ui-ldgc-strong, var(--ui-ldg-ink, #000))" }}>
      <path d="M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z" />
    </svg>
  );
}

function HubSpotIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="#FF7A59" aria-hidden="true">
      <path d="M18.164 7.93V5.084a2.198 2.198 0 001.267-1.978v-.067A2.2 2.2 0 0017.238.845h-.067a2.2 2.2 0 00-2.193 2.193v.067a2.196 2.196 0 001.252 1.973l.013.006v2.852a6.22 6.22 0 00-2.969 1.31l.012-.01-7.828-6.095A2.497 2.497 0 104.3 4.656l-.012.006 7.697 5.991a6.176 6.176 0 00-1.038 3.446c0 1.343.425 2.588 1.147 3.607l-.013-.02-2.342 2.343a1.968 1.968 0 00-.58-.095h-.002a2.033 2.033 0 102.033 2.033 1.978 1.978 0 00-.1-.595l.005.014 2.317-2.317a6.247 6.247 0 104.782-11.134l-.036-.005zm-.964 9.378a3.206 3.206 0 113.215-3.207v.002a3.206 3.206 0 01-3.207 3.207z" />
    </svg>
  );
}

function SlackIcon() {
  return (
    <svg viewBox="0 0 49.883 49.877" fill="none" aria-hidden="true">
      <g transform="translate(0 0)">
        <path d="M18.3549 10.4784C15.4713 10.4784 13.1157 8.12279 13.1157 5.2392C13.1157 2.35561 15.4713 0 18.3549 0C21.2385 0 23.5941 2.35561 23.5941 5.2392V10.4784H18.3549Z" fill="#36C5F0" />
        <path d="M18.3575 13.12C21.2411 13.12 23.5967 15.4756 23.5967 18.3592C23.5967 21.2428 21.2411 23.5984 18.3575 23.5984H5.2392C2.35561 23.5984 0 21.2428 0 18.3592C0 15.4756 2.35561 13.12 5.2392 13.12H18.3575Z" fill="#36C5F0" />
      </g>
      <g transform="translate(26.28 0)">
        <path d="M13.1244 18.3592C13.1244 15.4756 15.48 13.12 18.3636 13.12C21.2472 13.12 23.6028 15.4756 23.6028 18.3592C23.6028 21.2385 21.2472 23.5984 18.3636 23.5984H13.1244V18.3592Z" fill="#2EB67D" />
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

type EntrySpec = Omit<LedgerEntry, "at"> & { t: number };

const ENTRIES: EntrySpec[] = [
  {
    t: 0, id: "pr", action: "Merged PR #482", target: "Pricing page v2", system: "GitHub",
    icon: <GitHubIcon />, change: ["pricing-v2", "main"],
  },
  {
    t: 1.5, id: "deploy", action: "Deployed", target: "workspace.example", system: "Vercel",
    icon: <VercelIcon />, change: ["#481", "#483 in production"], dependsOn: ["pr"],
  },
  {
    t: 2.6, id: "price", action: "Changed price", target: "Pro plan", system: "Stripe",
    icon: <StripeIcon />, change: ["$29 / month", "$34 / month"],
  },
  {
    t: 3.7, id: "coupon", action: "Created coupon", target: "LAUNCH20", system: "Stripe",
    icon: <StripeIcon />, detail: "20% off the first year · ends in 7 days",
  },
  {
    t: 4.8, id: "faq", action: "Updated page", target: "Pricing FAQ", system: "Notion",
    icon: <NotionIcon />, change: ["3 answers", "3 answers rewritten"],
  },
  {
    t: 5.9, id: "deals", action: "Updated 212 deals", target: "Renewals in Q4", system: "HubSpot",
    icon: <HubSpotIcon />, change: ["$29 per seat", "$34 per seat"], dependsOn: ["price"],
  },
  {
    t: 7, id: "post", action: "Posted in #launch", target: "New pricing is live", system: "Slack",
    icon: <SlackIcon />, detail: "With a link to the pricing page", dependsOn: ["deploy"],
  },
  {
    t: 8.1, id: "email", action: "Sent email", target: "3,812 customers", system: "HubSpot",
    icon: <HubSpotIcon />, detail: "New price and the code LAUNCH20", dependsOn: ["price", "coupon"],
    reversible: false,
  },
];

const POINT_FROM = 10;
const AUTO_UNDO_AT = 12.2;
const LOOP = 24;
const SCALE = 22;
const TICK_MS = 100;

/* A quarter-tenth-of-a-second clock. Server and first client render agree on version 0,
 * then the subscription starts the run. Hovering pauses it; once the walkthrough points
 * at Undo the price change and its dependent deal are undone automatically, unless the
 * viewer has acted first. Every 24 seconds it starts over. */
const clock = {
  version: 0,
  base: 0,
  now: 0,
  elapsed: 0,
  last: 0,
  hovered: false,
  acted: false,
  undone: [] as string[],
  generation: 0,
  emit: null as (() => void) | null,
};

function subscribe(onChange: () => void) {
  const first = Date.now();
  clock.base = first;
  clock.now = first;
  clock.elapsed = 0;
  clock.last = performance.now();
  clock.hovered = false;
  clock.acted = false;
  clock.undone = [];
  clock.generation = 0;
  clock.emit = onChange;

  const id = window.setInterval(() => {
    const perf = performance.now();
    if (!clock.hovered) {
      clock.elapsed += (perf - clock.last) / 1000;
      if (clock.elapsed > LOOP) {
        clock.elapsed = 0;
        clock.acted = false;
        clock.undone = [];
        clock.generation += 1;
      } else if (!clock.acted && clock.elapsed >= AUTO_UNDO_AT) {
        clock.undone = clock.undone.length ? clock.undone : ["price", "deals"];
      }
    }
    clock.last = perf;
    clock.now = clock.base + clock.elapsed * SCALE * 1000;
    clock.version += 1;
    onChange();
  }, TICK_MS);

  onChange();
  return () => {
    window.clearInterval(id);
    clock.emit = null;
  };
}

const readClock = () => clock.version;
const serverClock = () => 0;

function changed() {
  clock.version += 1;
  clock.emit?.();
}

export default function AgentLedgerDemo() {
  useSyncExternalStore(subscribe, readClock, serverClock);

  const elapsed = clock.elapsed;
  const entries: LedgerEntry[] = ENTRIES.filter((spec) => elapsed >= spec.t).map(({ t, ...entry }) => ({
    ...entry,
    at: clock.base + t * SCALE * 1000,
  }));

  return (
    <div
      className="al-demo"
      onPointerEnter={(event) => { if (event.pointerType === "mouse") clock.hovered = true; }}
      onPointerLeave={() => { clock.hovered = false; }}
    >
      <style href="ui-agent-ledger-demo" precedence="default">{demoCss}</style>
      <AgentLedger
        key={clock.generation}
        entries={entries}
        agent="Launch agent"
        now={clock.now}
        pointAt={!clock.acted && elapsed >= POINT_FROM && elapsed < AUTO_UNDO_AT ? "price" : null}
        undone={clock.undone}
        onUndo={(ids) => {
          clock.acted = true;
          clock.undone = [...clock.undone, ...ids.filter((id) => !clock.undone.includes(id))];
          changed();
        }}
        onRedo={(ids) => {
          clock.acted = true;
          clock.undone = clock.undone.filter((id) => !ids.includes(id));
          changed();
        }}
      />
    </div>
  );
}
