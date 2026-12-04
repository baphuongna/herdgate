/* Adapted from Affect UI (blocks/live-session-clean.tsx demo), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import "./demo.css";

import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { LiveSession, type LiveSessionAgent, type LiveSessionAttachment, type LiveSessionMessage, type LiveSessionStep } from "./index";

/*
 * The demo runs a team of four agents on a pricing page: the conversation plays through, the plan
 * ticks off beside it and the context window fills up. Writing in the composer pauses the run.
 */

function NotionLogo() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ color: "var(--ui-crsc-ink, var(--ui-crs-ink, #000))" }}>
      <path d="M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z" />
    </svg>
  );
}

function FigmaLogo() {
  return (
    <svg viewBox="0 0 38 57" aria-hidden="true">
      <path d="M19 28.5a9.5 9.5 0 1 1 19 0 9.5 9.5 0 0 1-19 0Z" fill="#1ABCFE" />
      <path d="M0 47.5A9.5 9.5 0 0 1 9.5 38H19v9.5a9.5 9.5 0 1 1-19 0Z" fill="#0ACF83" />
      <path d="M19 0v19h9.5a9.5 9.5 0 1 0 0-19H19Z" fill="#FF7262" />
      <path d="M0 9.5A9.5 9.5 0 0 0 9.5 19H19V0H9.5A9.5 9.5 0 0 0 0 9.5Z" fill="#F24E1E" />
      <path d="M0 28.5A9.5 9.5 0 0 0 9.5 38H19V19H9.5A9.5 9.5 0 0 0 0 28.5Z" fill="#A259FF" />
    </svg>
  );
}

function StripeLogo() {
  return (
    <svg viewBox="0 0 24 24" fill="#635BFF" aria-hidden="true">
      <rect width="24" height="24" rx="6" fill="#635BFF" />
      <path fill="#fff" transform="translate(5 5) scale(0.5833)" d="M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.594-7.305h.003z" />
    </svg>
  );
}

function HubSpotLogo() {
  return (
    <svg viewBox="0 0 24 24" fill="#FF7A59" aria-hidden="true">
      <path d="M18.164 7.93V5.084a2.198 2.198 0 001.267-1.978v-.067A2.2 2.2 0 0017.238.845h-.067a2.2 2.2 0 00-2.193 2.193v.067a2.196 2.196 0 001.252 1.973l.013.006v2.852a6.22 6.22 0 00-2.969 1.31l.012-.01-7.828-6.095A2.497 2.497 0 104.3 4.656l-.012.006 7.697 5.991a6.176 6.176 0 00-1.038 3.446c0 1.343.425 2.588 1.147 3.607l-.013-.02-2.342 2.343a1.968 1.968 0 00-.58-.095h-.002a2.033 2.033 0 102.033 2.033 1.978 1.978 0 00-.1-.595l.005.014 2.317-2.317a6.247 6.247 0 104.782-11.134l-.036-.005zm-.964 9.378a3.206 3.206 0 113.215-3.207v.002a3.206 3.206 0 01-3.207 3.207z" />
    </svg>
  );
}

function GitHubLogo() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ color: "var(--ui-crsc-ink, var(--ui-crs-ink, #181717))" }}>
      <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
    </svg>
  );
}

function ClaudeLogo() {
  return (
    <svg viewBox="0 0 1200 1200" aria-hidden="true">
      <path fill="#D97757" d="M 233.959793 800.214905 L 468.644287 668.536987 L 472.590637 657.100647 L 468.644287 650.738403 L 457.208069 650.738403 L 417.986633 648.322144 L 283.892639 644.69812 L 167.597321 639.865845 L 54.926208 633.825623 L 26.577238 627.785339 L 3.3e-05 592.751709 L 2.73832 575.27533 L 26.577238 559.248352 L 60.724873 562.228149 L 136.187973 567.382629 L 249.422867 575.194763 L 331.570496 580.026978 L 453.261841 592.671082 L 472.590637 592.671082 L 475.328857 584.859009 L 468.724915 580.026978 L 463.570557 575.194763 L 346.389313 495.785217 L 219.543671 411.865906 L 153.100723 363.543762 L 117.181267 339.060425 L 99.060455 316.107361 L 91.248367 266.01355 L 123.865784 230.093994 L 167.677887 233.073853 L 178.872513 236.053772 L 223.248367 270.201477 L 318.040283 343.570496 L 441.825592 434.738342 L 459.946411 449.798706 L 467.194672 444.64447 L 468.080597 441.020203 L 459.946411 427.409485 L 392.617493 305.718323 L 320.778564 181.932983 L 288.80542 130.630859 L 280.348999 99.865845 C 277.369171 87.221436 275.194641 76.590698 275.194641 63.624268 L 312.322174 13.20813 L 332.8591 6.604126 L 382.389313 13.20813 L 403.248352 31.328979 L 434.013519 101.71814 L 483.865753 212.537048 L 561.181274 363.221497 L 583.812134 407.919434 L 595.892639 449.315491 L 600.40271 461.959839 L 608.214783 461.959839 L 608.214783 454.711609 L 614.577271 369.825623 L 626.335632 265.61084 L 637.771851 131.516846 L 641.718201 93.745117 L 660.402832 48.483276 L 697.530334 24.000122 L 726.52356 37.852417 L 750.362549 72 L 747.060486 94.067139 L 732.886047 186.201416 L 705.100708 330.52356 L 686.979919 427.167847 L 697.530334 427.167847 L 709.61084 415.087341 L 758.496704 350.174561 L 840.644348 247.490051 L 876.885925 206.738342 L 919.167847 161.71814 L 946.308838 140.29541 L 997.61084 140.29541 L 1035.38269 196.429626 L 1018.469849 254.416199 L 965.637634 321.422852 L 921.825562 378.201538 L 859.006714 462.765259 L 819.785278 530.41626 L 823.409424 535.812073 L 832.75177 534.92627 L 974.657776 504.724915 L 1051.328979 490.872559 L 1142.818848 475.167786 L 1184.214844 494.496582 L 1188.724854 514.147644 L 1172.456421 554.335693 L 1074.604126 578.496765 L 959.838989 601.449829 L 788.939636 641.879272 L 786.845764 643.409485 L 789.261841 646.389343 L 866.255127 653.637634 L 899.194702 655.409424 L 979.812134 655.409424 L 1129.932861 666.604187 L 1169.154419 692.537109 L 1192.671265 724.268677 L 1188.724854 748.429688 L 1128.322144 779.194641 L 1046.818848 759.865845 L 856.590759 714.604126 L 791.355774 698.335754 L 782.335693 698.335754 L 782.335693 703.731567 L 836.69812 756.885986 L 936.322205 846.845581 L 1061.073975 962.81897 L 1067.436279 991.490112 L 1051.409424 1014.120911 L 1034.496704 1011.704712 L 924.885986 929.234924 L 882.604126 892.107544 L 786.845764 811.48999 L 780.483276 811.48999 L 780.483276 819.946289 L 802.550415 852.241699 L 919.087341 1027.409424 L 925.127625 1081.127686 L 916.671204 1098.604126 L 886.469849 1109.154419 L 853.288696 1103.114136 L 785.073914 1007.355835 L 714.684631 899.516785 L 657.906067 802.872498 L 650.979858 806.81897 L 617.476624 1167.704834 L 601.771851 1186.147705 L 565.530212 1200 L 535.328857 1177.046997 L 519.302124 1139.919556 L 535.328857 1066.550537 L 554.657776 970.792053 L 570.362488 894.68457 L 584.536926 800.134277 L 592.993347 768.724976 L 592.429626 766.630859 L 585.503479 767.516968 L 514.22821 865.369263 L 405.825531 1011.865906 L 320.053711 1103.677979 L 299.516815 1111.812256 L 263.919525 1093.369263 L 267.221497 1060.429688 L 287.114136 1031.114136 L 405.825531 880.107361 L 477.422913 786.52356 L 523.651062 732.483276 L 523.328918 724.671265 L 520.590698 724.671265 L 205.288605 929.395935 L 149.154434 936.644409 L 124.993355 914.01355 L 127.973183 876.885986 L 139.409409 864.80542 L 234.201385 799.570435 L 233.879227 799.8927 Z" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" style={{ color: "#13b3a0" }}>
      <circle cx="11" cy="11" r="6.5" stroke="currentColor" strokeWidth="2.2" />
      <path d="M16 16L20 20" stroke="currentColor" strokeLinecap="round" strokeWidth="2.2" />
    </svg>
  );
}

function GlobeIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" style={{ color: "#4fb0fe" }}>
      <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="2" />
      <path d="M3.5 12H20.5M12 3.5C14.2 6 15.3 8.9 15.3 12C15.3 15.1 14.2 18 12 20.5C9.8 18 8.7 15.1 8.7 12C8.7 8.9 9.8 6 12 3.5Z" stroke="currentColor" strokeLinejoin="round" strokeWidth="2" />
    </svg>
  );
}

const AGENTS: LiveSessionAgent[] = [
  { id: "orch", name: "Orchestrator", model: "Gemini 3.8" },
  { id: "research", name: "Researcher", model: "Gemini 3.8 Flash" },
  { id: "writer", name: "Writer", model: "Sonnet 5.5" },
  { id: "coder", name: "Coder", model: "Opus 5.5" },
];

const LOGOS: Record<string, ReactNode> = {
  Notion: <NotionLogo />,
  Figma: <FigmaLogo />,
  Stripe: <StripeLogo />,
  HubSpot: <HubSpotLogo />,
  GitHub: <GitHubLogo />,
};

const PRICING_TABLE: LiveSessionAttachment = {
  label: "pricing-table.csv",
  meta: "4 rows",
  preview: "Product,Free tier,Per seat,Annual\nLinear,250 issues,$10,$8\nNotion,10 guests,$12,$10\nFigma,3 files,$15,$12\nOurs,No seat limit,$12,$10",
};

const PLANS_COPY: LiveSessionAttachment = {
  label: "plans-copy.md",
  meta: "1 KB",
  preview: "# Plans\n\nFree – Everything you need to start. No seat limit.\nPro – For people who ship every day. $12 per seat.\nTeam – Everything, together – for teams of 3 and more.\n\nFootnote: prices per seat and month, billed yearly.",
};

const MESSAGES: LiveSessionMessage[] = [
  {
    id: "m1",
    from: "you",
    to: "orch",
    kind: "ask",
    text: "Launch the new pricing page by Friday – per-seat plans, keep a free tier.",
    at: "14:02",
  },
  {
    id: "m2",
    from: "orch",
    to: "research",
    kind: "spawn",
    text: "Find out what Linear, Notion and Figma charge per seat, and what their free tiers allow.",
    at: "14:02",
    replyTo: "m1",
  },
  {
    id: "m3",
    from: "orch",
    to: "writer",
    kind: "spawn",
    text: "Draft the copy for Free, Pro and Team – short, one line per plan.",
    at: "14:02",
    replyTo: "m1",
  },
  {
    id: "m4",
    from: "research",
    to: "orch",
    kind: "share",
    text: "Linear $10, Notion $12, Figma $15 per seat. All three keep a free tier.",
    at: "14:04",
    replyTo: "m2",
    attachments: [
      {
        label: "web_search ×6",
        kind: "tool",
        meta: "6 calls",
        preview: '"linear pricing per seat 2026"\n"notion plus plan price per member"\n"figma professional seat price"\n"linear free plan limits"\n"notion free plan guest limit"\n"figma starter plan files limit"',
      },
      PRICING_TABLE,
    ],
    details: {
      facts: [
        { label: "Model", value: "Gemini 3.8 Flash" },
        { label: "Tokens", value: "41.2k" },
        { label: "Cost", value: "$0.02" },
        { label: "Took", value: "1m 48s" },
      ],
      items: [
        { label: "web_search", detail: "6 searches – per-seat pricing 2026", icon: <SearchIcon /> },
        { label: "notion.com/pricing", detail: "Plus $12 · Business $18 per seat", icon: <NotionLogo /> },
        { label: "figma.com/pricing", detail: "Professional $15 per editor", icon: <FigmaLogo /> },
        { label: "linear.app/pricing", detail: "Basic $10 per user", icon: <GlobeIcon /> },
      ],
    },
  },
  {
    id: "m5",
    from: "writer",
    to: "research",
    kind: "ask",
    text: "Do any of them cap seats on the free tier? I'd like to say ours doesn't.",
    at: "14:04",
    replyTo: "m3",
  },
  {
    id: "m6",
    from: "research",
    to: "writer",
    kind: "reply",
    text: "None cap seats – Notion limits guests to 10, Linear caps issues at 250.",
    at: "14:05",
    replyTo: "m5",
  },
  {
    id: "m7",
    from: "writer",
    to: "orch",
    kind: "share",
    text: "Copy for the three plans is ready in Notion – Free says “no seat limit”.",
    at: "14:06",
    replyTo: "m3",
    attachments: [PLANS_COPY],
  },
  {
    id: "m8",
    from: "orch",
    to: "coder",
    kind: "spawn",
    text: "Build /pricing from the copy and the competitor table.",
    at: "14:06",
    replyTo: "m1",
  },
  {
    id: "m9",
    from: "orch",
    to: "coder",
    kind: "handoff",
    text: "Here's everything you need – copy, prices and the Figma frames.",
    at: "14:06",
    replyTo: "m8",
    attachments: [
      { label: "src/billing/", meta: "6 items", preview: "plans/\ncheckout/\nprices.ts\nseats.ts\nstripe.ts\nREADME.md" },
      PLANS_COPY,
      PRICING_TABLE,
      { label: "Pricing / Desktop", kind: "link", meta: "Figma", preview: "Pricing / Desktop – 1440 × 2200\nThree plan cards, the comparison table and the FAQ.\nLast edited by Writer at 14:05." },
    ],
    details: {
      facts: [
        { label: "From", value: "Orchestrator" },
        { label: "To", value: "Coder" },
        { label: "Context", value: "18.4k tokens" },
      ],
      items: [
        { label: "Pricing / Desktop", detail: "Figma – 3 frames", icon: <FigmaLogo /> },
        { label: "plans-copy.md", detail: "Notion – Launch / Pricing copy", icon: <NotionLogo /> },
        { label: "feat/pricing-page", detail: "GitHub – branch to build on", icon: <GitHubLogo /> },
      ],
    },
  },
  {
    id: "m10",
    from: "coder",
    to: "writer",
    kind: "ask",
    text: "The Team line is two lines too long for its card – can you cut it?",
    at: "14:09",
    replyTo: "m9",
  },
  {
    id: "m11",
    from: "writer",
    to: "coder",
    kind: "reply",
    text: "“Everything, together – for teams of 3 and more.”",
    at: "14:09",
    replyTo: "m10",
  },
  {
    id: "m12",
    from: "coder",
    to: "you",
    kind: "question",
    text: "The brief says Team is $12, the table suggests $15. Which one do I ship? Both prices are ready in Stripe.",
    at: "14:11",
    replyTo: "m1",
    details: {
      facts: [
        { label: "Model", value: "Opus 5.5" },
        { label: "Waiting", value: "2m" },
        { label: "Holds", value: "Deploy" },
      ],
      items: [
        { label: "price_team_12", detail: "Stripe – $12 per seat, test mode", icon: <StripeLogo /> },
        { label: "price_team_15", detail: "Stripe – $15 per seat, test mode", icon: <StripeLogo /> },
      ],
    },
  },
  {
    id: "m13",
    from: "orch",
    to: "all",
    kind: "share",
    text: "The pricing page is up for review on the preview deploy.",
    at: "14:12",
    attachments: [
      {
        label: "PR #482",
        kind: "link",
        meta: "+214 −38",
        preview: "Pricing page with per-seat plans\n\n– Plans, prices and copy from plans-copy.md\n– Seat picker in checkout, priced through Stripe\n– Free tier without a seat limit\nPreview deploy ready for review.",
      },
    ],
  },
];

const REPLIES: Record<string, string> = {
  orch: "Got it – I'll pass that on and keep everyone on it.",
  research: "On it – I'll check that against the competitor pages.",
  writer: "Sure – I'll rework the copy and send it to Coder.",
  coder: "Done – switching it over and rebuilding the preview.",
};

const PLAN: { id: string; title: string; agent: string; from: number; to: number }[] = [
  { id: "prices", title: "Compare per-seat prices", agent: "research", from: 1, to: 3 },
  { id: "copy", title: "Draft the copy for the three plans", agent: "writer", from: 2, to: 6 },
  { id: "build", title: "Build /pricing with the seat picker", agent: "coder", from: 7, to: 12 },
  { id: "price", title: "Pick the Team price", agent: "you", from: 11, to: 12 },
  { id: "review", title: "Review the preview deploy", agent: "orch", from: 12, to: 99 },
];

/** Messages that are on screen when the run starts. */
const FIRST = 4;
/** Seconds a message needs before the next one comes. */
const EVERY = 1.5;
/** Seconds a message shows as being typed. */
const TYPING = 0.7;
/** Seconds one run of the whole conversation takes. */
const RUN = (MESSAGES.length - FIRST) * EVERY + 4.5;
const MINUTE = 60_000;
/** The width the session is drawn at before it is scaled down. */
const FRAME = 1016;
/** Below this width the session is drawn in one column. */
const NARROW = 640;

export default function LiveSessionDemo() {
  const [tick, setTick] = useState(0);
  const [cycle, setCycle] = useState(0);
  const uid = useId();
  const [startedAt] = useState(() => Date.now() - 9 * MINUTE);
  const [sent, setSent] = useState<LiveSessionMessage[]>([]);
  const counter = useRef(0);
  const [typing, setTyping] = useState(false);
  const paused = sent.length > 0 || typing;

  useEffect(() => {
    if (paused) return;
    let start = performance.now();
    const timer = window.setInterval(() => {
      let seconds = (performance.now() - start) / 1000;
      if (seconds >= RUN) {
        start = performance.now();
        seconds = 0;
        setCycle((count) => count + 1);
      }
      setTick(seconds);
    }, 100);
    return () => window.clearInterval(timer);
  }, [paused]);

  const shown = FIRST + Math.floor(tick / EVERY);
  const visible = MESSAGES.slice(0, shown + 1);
  const cursor = Math.min(shown, MESSAGES.length - 1);
  const messages = [
    ...visible.map((message, index) => (!paused && index === shown && index >= FIRST && tick % EVERY < TYPING ? { ...message, typing: true } : message)),
    ...sent,
  ];
  const stepStart = (from: number) => startedAt + from * 0.7 * MINUTE;
  const steps: LiveSessionStep[] = PLAN.map((step) => ({
    id: step.id,
    title: step.title,
    agent: step.agent,
    status: cursor >= step.to ? "done" : cursor >= step.from ? "active" : "pending",
    startedAt: stepStart(step.from),
    duration: cursor >= step.to ? (step.to - step.from) * 0.7 * MINUTE : undefined,
  }));
  const attachments = visible.flatMap((message) => message.attachments ?? []).length;
  const context = {
    limit: 200_000,
    model: "Opus 5.5",
    modelIcon: <ClaudeLogo />,
    parts: [
      { id: "system", label: "System prompt", tokens: 4200, locked: true },
      { id: "tools", label: "Tools", tokens: 12_800 },
      { id: "files", label: "Files", tokens: 6400 * attachments },
      { id: "talk", label: "Conversation", tokens: 3600 * messages.length },
      { id: "memory", label: "Memory", tokens: 3900, color: "var(--ls-demo-memory)" },
    ],
  };

  const onSend = ({ text, to, replyTo }: { text: string; to: string[]; replyTo?: string }) => {
    const id = ++counter.current;
    const at = new Date().toTimeString().slice(0, 5);
    const mine: LiveSessionMessage = { id: `you-${id}`, from: "you", to: to.length === 1 ? to[0] : to, kind: "reply", text, at, replyTo };
    const target = to[0] === "all" ? "orch" : to[0];
    const answer: LiveSessionMessage = { id: `re-${id}`, from: target, to: "you", kind: "reply", text: REPLIES[target] ?? "On it.", at, replyTo: `you-${id}` };
    setSent((list) => [...list, mine, { ...answer, typing: true }]);
    window.setTimeout(() => setSent((list) => list.map((message) => (message.id === answer.id ? answer : message))), 1400);
  };

  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ scale: 0, height: 0, width: 0 });

  useLayoutEffect(() => {
    const frameElement = frame.current;
    const canvasElement = canvas.current;
    if (!frameElement || !canvasElement) return;
    const measure = () => {
      const width = Math.max(frameElement.clientWidth, NARROW);
      setFit({
        scale: width < NARROW ? 1 : Math.min(1.25, frameElement.clientWidth / FRAME),
        height: canvasElement.offsetHeight,
        width,
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(frameElement);
    observer.observe(canvasElement);
    return () => observer.disconnect();
  }, []);

  const narrow = fit.width > 0 && fit.width < NARROW;

  return (
    <div
      className="lss-demo"
      onFocus={(event) => event.target instanceof HTMLTextAreaElement && setTyping(true)}
      onBlur={(event) => event.target instanceof HTMLTextAreaElement && !event.target.value && setTyping(false)}
    >
      <div ref={frame} className="lss-demo__frame" style={{ height: fit.height * fit.scale || undefined }}>
        <div
          ref={canvas}
          className="lss-demo__canvas"
          style={{
            width: narrow ? fit.width : FRAME,
            transform: `scale(${fit.scale || 1})`,
            visibility: fit.scale ? undefined : "hidden",
          }}
        >
          <LiveSession
            key={`${uid}-${cycle}`}
            agents={AGENTS}
            messages={messages}
            task="Launch the new pricing page"
            steps={steps}
            startedAt={startedAt}
            context={context}
            live={sent.length > 0 || shown < MESSAGES.length}
            logos={LOGOS}
            onSend={onSend}
          />
        </div>
      </div>
    </div>
  );
}
