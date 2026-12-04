// @ts-nocheck
/* Adapted from Affect UI (blocks/mission-control-clean.tsx demo), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";


import "./demo.css";

import { startTransition, useEffect, useLayoutEffect, useRef, useState } from "react";
import MissionControl from "./index";

const MINUTE = 60_000;
const FRAME = 1100;
const NARROW = 640;
const WINDOW = 45 * MINUTE;
const TICK = 2 * MINUTE;

// reuse the full logo from live-session by importing? Keep simple inline markers.
function SparkLogo({ color = "#1C7DFF" }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path fill={color} d="M12 0 L14 10 L24 12 L14 14 L12 24 L10 14 L0 12 L10 10 Z" />
    </svg>
  );
}
function NotionLogo() {
  return <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M4 4h16v16H4z" /></svg>;
}
function FigmaLogo() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#F24E1E" /></svg>;
}
function StripeLogo() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" rx="6" fill="#635BFF" /></svg>;
}
function GitHubLogo() {
  return <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 100 20 10 10 0 000-20z" /></svg>;
}

function build(now) {
  const t = (n) => now - n * MINUTE;
  const agents = [
    {
      id: "launch", name: "Launch lead", model: "Opus 5.5", avatar: <SparkLogo color="#D97757" />, tools: [<NotionLogo key="n" />, <GitHubLogo key="g" />],
      status: "running", task: "Launch the new pricing page by Friday", cost: 1.42, started: t(26),
      children: [
        { id: "research", name: "Researcher", model: "Sonnet 5.5", avatar: <SparkLogo color="#D97757" />, tools: [<GitHubLogo key="g" />], status: "done", task: "Compare the pricing of five competitors", cost: 0.18, started: t(24), ended: t(9) },
        { id: "writer", name: "Writer", model: "Sonnet 5.5", avatar: <SparkLogo color="#D97757" />, tools: [<FigmaLogo key="f" />], status: "running", task: "Write the copy for the three plans", cost: 0.21, started: t(18) },
        { id: "release", name: "Release", model: "GPT-6 Sol", avatar: <SparkLogo color="#1C7DFF" />, tools: [<GitHubLogo key="g" />], status: "waiting", task: "Merge the checkout fix", ask: "All 212 tests are green – merge to main?", cost: 0.34, started: t(14) },
      ],
    },
    {
      id: "support", name: "Support lead", model: "Sonnet 5.5", avatar: <SparkLogo color="#D97757" />, tools: [<StripeLogo key="s" />, <NotionLogo key="n" />],
      status: "running", task: "Answer the open tickets in the queue", cost: 0.96, started: t(29),
      children: [
        { id: "billing", name: "Billing", model: "Sonnet 5.5", avatar: <SparkLogo color="#D97757" />, tools: [<StripeLogo key="s" />], status: "failed", task: "Refund $240 to Acme Corp", error: "Stripe declined the refund – the card on file expired", cost: 0.06, started: t(21), ended: t(17) },
      ],
    },
    {
      id: "ops", name: "Ops", model: "Gemini 3.8 Flash", avatar: <SparkLogo color="#10b981" />, tools: [<StripeLogo key="s" />, <GitHubLogo key="g" />],
      status: "waiting", task: "Rotate the API keys", ask: "Rotate the Stripe keys in production now?", cost: 0.05, started: t(11),
    },
  ];
  const events = [
    { id: "e1", agent: "support", at: t(40), kind: "done", title: "Answered support tickets", detail: "first reply in 2 min", count: 38, logo: <NotionLogo /> },
    { id: "e2", agent: "research", at: t(9), kind: "done", title: "Compared competitor pricing", detail: "5 companies", logo: <GitHubLogo /> },
    { id: "e3", agent: "ops", at: t(23), kind: "done", title: "Synced the CRM", count: 1312, logo: <NotionLogo /> },
    { id: "e4", agent: "billing", at: t(17), kind: "failed", title: "Refund to Acme Corp", detail: "card on file expired", logo: <StripeLogo /> },
    { id: "e5", agent: "release", at: t(14), kind: "needs", title: "Merge the checkout fix", detail: "all 212 tests green", logo: <GitHubLogo /> },
    { id: "e6", agent: "writer", at: t(36), kind: "done", title: "Drafted the plan names", count: 3, logo: <FigmaLogo /> },
    { id: "e7", agent: "ops", at: t(11), kind: "needs", title: "Rotate the API keys", detail: "production", logo: <StripeLogo /> },
  ];
  return { agents, events };
}

const EXTRA = [
  { agent: "support", title: "Answered support tickets", count: 6, logo: <NotionLogo />, next: "Answer the next tickets", tools: [<StripeLogo key="s" />] },
  { agent: "writer", title: "Drafted the plan copy", detail: "three plans", logo: <FigmaLogo />, next: "Tighten the FAQ", tools: [<FigmaLogo key="f" />, <GitHubLogo key="g" />] },
  { agent: "launch", title: "Shared the launch plan", detail: "in #launch", logo: <NotionLogo />, next: "Coordinate the team", tools: [<NotionLogo key="n" />] },
];

function tickAgents(prev, n, now) {
  const apply = (a) => {
    if (a.id !== EXTRA[n % EXTRA.length].agent || a.status !== "running") return a;
    return { ...a, cost: (a.cost ?? 0) + 0.04 };
  };
  const walk = (agents) => agents.map((a) => (a.children ? { ...a, children: walk(a.children.map(apply)) } : apply(a)));
  // apply to top-level too
  let changed = false;
  const top = prev.agents.map((a) => {
    const next = apply(a);
    if (next !== a) changed = true;
    return next.children ? { ...next, children: walk(next.children) } : next;
  });
  if (!changed) return prev;
  const extra = EXTRA[n % EXTRA.length];
  const { next: _next, tools: _tools, ...rest } = extra;
  const event = { ...rest, id: `live-${n}`, at: now, kind: "done" };
  return { agents: top, events: [...prev.events.filter((e) => +new Date(e.at) > now - WINDOW - MINUTE), event] };
}

export default function MissionControlDemo() {
  const [start] = useState(() => Date.now());
  const [now, setNow] = useState(start);
  const [data, setData] = useState(() => build(start));
  const counter = useRef(0);

  useEffect(() => {
    const interval = window.setInterval(() => {
      const t = start + (Date.now() - start);
      const r = Math.floor((t - start) / TICK);
      const prev = counter.current;
      counter.current = Math.max(prev, r);
      // update
      startTransition(() => {
        if (r > prev) {
          setData((d) => {
            let next = d;
            for (let i = prev; i < r; i++) next = tickAgents(next, i, start + (i + 1) * TICK);
            return next;
          });
        }
        setNow(t);
      });
    }, window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 1000 : 125);
    return () => window.clearInterval(interval);
  }, [start]);

  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ scale: 0, h: 0, w: 0 });

  useLayoutEffect(() => {
    const f = frame.current;
    const c = canvas.current;
    if (!f || !c) return;
    const n = !!f.closest(".card__preview");
    const measure = () => {
      const r = n ? Math.max(f.clientWidth, NARROW) : f.clientWidth;
      setFit({ scale: r < NARROW ? 1 : Math.min(1.25, f.clientWidth / FRAME), h: c.offsetHeight, w: r });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(f);
    ro.observe(c);
    return () => ro.disconnect();
  }, []);

  const narrow = fit.w > 0 && fit.w < NARROW;
  const since = now - WINDOW;
  const visibleEvents = data.events.filter((e) => +new Date(e.at) >= since);

  return (
    <div className="mc-demo">
      <div ref={frame} className="mc-demo__frame" style={{ height: fit.h * fit.scale || undefined }}>
        <div
          ref={canvas}
          className="mc-demo__canvas"
          style={{ width: narrow ? fit.w : FRAME, transform: `scale(${fit.scale || 1})`, visibility: fit.scale ? undefined : "hidden" }}
        >
          <MissionControl agents={data.agents} events={visibleEvents} since={since} now={now} />
        </div>
      </div>
    </div>
  );
}
