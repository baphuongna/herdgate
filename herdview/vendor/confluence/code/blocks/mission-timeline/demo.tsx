// @ts-nocheck
/* Adapted from Affect UI (blocks/mission-timeline-clean.tsx demo), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */

import "./demo.css";
import { startTransition, useEffect, useLayoutEffect, useRef, useState } from "react";
import MissionTimeline from "./index";

const MINUTE = 60_000;
const FRAME = 1100;
const NARROW = 640;
const WINDOW = 45 * MINUTE;
const TICK = 2 * MINUTE;

function Logo({ color = "#888", letter = "?" }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect width="24" height="24" rx="6" fill={color} />
      <text x="12" y="16" textAnchor="middle" fontSize="12" fill="#fff" fontFamily="sans-serif">{letter}</text>
    </svg>
  );
}

function build(now) {
  const t = (n) => now - n * MINUTE;
  const agents = [
    {
      id: "launch", name: "Launch lead", model: "Opus 5.5", avatar: <Logo color="#D97757" letter="L" />,
      tools: [<Logo key="a" color="#000" letter="N" />, <Logo key="b" color="#181717" letter="G" />],
      status: "running", task: "Launch the new pricing page by Friday", cost: 1.42, started: t(26),
      tasks: [
        { id: "plan", title: "Plan the launch", status: "done", start: t(26), end: t(19), tools: [<Logo key="a" color="#000" letter="N" />] },
        { id: "steer", title: "Coordinate the team", status: "running", start: t(18), tools: [<Logo key="b" color="#181717" letter="G" />] },
      ],
      children: [
        { id: "research", name: "Researcher", model: "Sonnet 5.5", avatar: <Logo color="#D97757" letter="R" />, tools: [<Logo key="a" color="#000" letter="N" />], status: "done", task: "Compare the pricing of five competitors", cost: 0.18, started: t(24), ended: t(9),
          tasks: [{ id: "compare", title: "Competitor pricing", status: "done", start: t(24), end: t(9), tools: [<Logo key="a" color="#000" letter="N" />] }] },
        { id: "writer", name: "Writer", model: "Sonnet 5.5", avatar: <Logo color="#D97757" letter="W" />, tools: [<Logo key="f" color="#F24E1E" letter="F" />], status: "running", task: "Write the copy for the three plans", cost: 0.21, started: t(18),
          tasks: [{ id: "copy", title: "Draft plan copy", status: "running", start: t(18), tools: [<Logo key="f" color="#F24E1E" letter="F" />, <Logo key="a" color="#000" letter="N" />] }] },
        { id: "release", name: "Release", model: "GPT-6 Sol", avatar: <Logo color="#1C7DFF" letter="R" />, tools: [<Logo key="g" color="#181717" letter="G" />], status: "waiting", task: "Merge the checkout fix", ask: "All 212 tests are green – merge to main?", cost: 0.34, started: t(14),
          tasks: [{ id: "merge", title: "Merge the checkout fix", status: "waiting", start: t(14), tools: [<Logo key="g" color="#181717" letter="G" />] }] },
      ],
    },
    {
      id: "support", name: "Support lead", model: "Sonnet 5.5", avatar: <Logo color="#D97757" letter="S" />, tools: [<Logo key="s" color="#635BFF" letter="S" />, <Logo key="n" color="#000" letter="N" />],
      status: "running", task: "Answer the open tickets in the queue", cost: 0.96, started: t(29),
      tasks: [{ id: "queue", title: "Answer 38 tickets", status: "running", start: t(29), tools: [<Logo key="s" color="#635BFF" letter="S" />] }],
      children: [
        { id: "billing", name: "Billing", model: "Sonnet 5.5", avatar: <Logo color="#D97757" letter="B" />, tools: [<Logo key="s" color="#635BFF" letter="S" />], status: "failed", task: "Refund $240 to Acme Corp", error: "Stripe declined the refund – the card on file expired", cost: 0.06, started: t(21), ended: t(17),
          tasks: [{ id: "refund", title: "Refund Acme Corp", status: "failed", start: t(21), end: t(17), tools: [<Logo key="s" color="#635BFF" letter="S" />] }] },
      ],
    },
    {
      id: "ops", name: "Ops", model: "Gemini 3.8 Flash", avatar: <Logo color="#10b981" letter="O" />, tools: [<Logo key="s" color="#635BFF" letter="S" />, <Logo key="g" color="#181717" letter="G" />],
      status: "waiting", task: "Rotate the API keys", ask: "Rotate the Stripe keys in production now?", cost: 0.05, started: t(11),
      tasks: [{ id: "rotate", title: "Rotate API keys", status: "waiting", start: t(11), tools: [<Logo key="s" color="#635BFF" letter="S" />] }],
    },
  ];
  const events = [
    { id: "e1", agent: "support", at: t(40), kind: "done", title: "Answered support tickets", detail: "first reply in 2 min", count: 38, logo: <Logo color="#000" letter="N" /> },
    { id: "e2", agent: "research", at: t(9), kind: "done", title: "Compared competitor pricing", detail: "5 companies", logo: <Logo color="#000" letter="N" /> },
    { id: "e3", agent: "ops", at: t(23), kind: "done", title: "Synced the CRM", count: 1312, logo: <Logo color="#000" letter="N" /> },
    { id: "e4", agent: "billing", at: t(17), kind: "failed", title: "Refund to Acme Corp", detail: "card on file expired", logo: <Logo color="#635BFF" letter="S" /> },
    { id: "e5", agent: "release", at: t(14), kind: "needs", title: "Merge the checkout fix", detail: "all 212 tests green", logo: <Logo color="#181717" letter="G" /> },
    { id: "e6", agent: "writer", at: t(36), kind: "done", title: "Drafted the plan names", count: 3, logo: <Logo color="#F24E1E" letter="F" /> },
    { id: "e7", agent: "ops", at: t(11), kind: "needs", title: "Rotate the API keys", detail: "production", logo: <Logo color="#635BFF" letter="S" /> },
  ];
  return { agents, events };
}

const EXTRA = [
  { agent: "support", title: "Answered support tickets", count: 6, logo: <Logo color="#000" letter="N" />, next: "Answer the next tickets", tools: [<Logo key="s" color="#635BFF" letter="S" />] },
  { agent: "writer", title: "Drafted the plan copy", detail: "three plans", logo: <Logo color="#F24E1E" letter="F" />, next: "Tighten the FAQ", tools: [<Logo key="f" color="#F24E1E" letter="F" />, <Logo key="n" color="#000" letter="N" />] },
  { agent: "launch", title: "Shared the launch plan", detail: "in #launch", logo: <Logo color="#000" letter="N" />, next: "Coordinate the team", tools: [<Logo key="n" color="#000" letter="N" />] },
];

function tickAgents(prev, n, now) {
  const apply = (a) => {
    if (a.id !== EXTRA[n % EXTRA.length].agent || a.status !== "running") return a;
    return { ...a, cost: (a.cost ?? 0) + 0.04 };
  };
  const walk = (agents) => agents.map((a) => (a.children ? { ...a, children: walk(a.children.map(apply)) } : apply(a)));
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

export default function MissionTimelineDemo() {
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
    <div className="mt-demo">
      <div ref={frame} className="mt-demo__frame" style={{ height: fit.h * fit.scale || undefined }}>
        <div
          ref={canvas}
          className="mt-demo__canvas"
          style={{ width: narrow ? fit.w : FRAME, transform: `scale(${fit.scale || 1})`, visibility: fit.scale ? undefined : "hidden" }}
        >
          <MissionTimeline agents={data.agents} events={visibleEvents} since={since} now={now} />
        </div>
      </div>
    </div>
  );
}
