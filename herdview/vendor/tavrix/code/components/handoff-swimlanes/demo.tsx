// @ts-nocheck
"use client";
// Reconstructed from the public affectUI demo bundle for handoff-swimlanes.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

import { t as n } from "./index";
var r = React,
  i = JSXRuntime,
  a = [
    { id: `you`, name: `You`, kind: `person`, role: `Owner` },
    {
      id: `planner`,
      name: `Planner`,
      role: `Splits the work`,
      description: `Turns a request into tasks and hands each to the agent that fits it best.`,
    },
    {
      id: `coder`,
      name: `Coder`,
      role: `Writes code`,
      description: `Claude Code on the billing repo – opens a pull request per task.`,
    },
    {
      id: `writer`,
      name: `Writer`,
      role: `Docs & changelog`,
      description: `Keeps the changelog and the help center in step with what ships.`,
    },
    {
      id: `reviewer`,
      name: `Reviewer`,
      role: `Reviews PRs`,
      description: `Reads every pull request against the team's checklist before a person looks at it.`,
    },
    {
      id: `vercel`,
      name: `Vercel`,
      kind: `tool`,
      role: `Deploys`,
      logo: (0, i.jsx)(
        () =>
          (0, i.jsx)(`svg`, {
            viewBox: `0 0 24 24`,
            fill: `currentColor`,
            "aria-hidden": `true`,
            style: { color: `var(--ui-hsc-strong, #000)` },
            children: (0, i.jsx)(`path`, { d: `M12 3.5 22 20.5H2z` }),
          }),
        {},
      ),
    },
  ],
  o = [
    {
      id: `start`,
      lane: `you`,
      title: `Ship the billing fix`,
      kind: `start`,
      after: [],
    },
    {
      id: `plan`,
      lane: `planner`,
      title: `Split into tasks`,
      detail: `Two tasks: fix the rounding in invoice totals, and a changelog entry for it.`,
    },
    {
      id: `fix`,
      lane: `coder`,
      title: `Fix invoice rounding`,
      detail: `Rounds once per invoice instead of per line – PR #482, 3 files, tests added.`,
    },
    {
      id: `notes`,
      lane: `writer`,
      title: `Draft the changelog`,
      after: [`plan`],
      detail: `“Invoice totals now match your line items to the cent.”`,
    },
    {
      id: `review`,
      lane: `reviewer`,
      title: `Review PR #482`,
      after: [`fix`],
      detail: `Checklist passed – one suggestion on a test name, applied.`,
    },
    {
      id: `approve`,
      lane: `you`,
      title: `Approve deploy`,
      kind: `gate`,
      after: [`notes`, `review`],
      detail: `PR #482 and the changelog are ready to go out together.`,
    },
    {
      id: `deploy`,
      lane: `vercel`,
      title: `Deploy to production`,
      detail: `billing-web · production · build 1m 12s`,
    },
    { id: `end`, lane: `you`, title: `Shipped`, kind: `end` },
  ],
  s = [
    { done: [`start`], active: [`plan`] },
    { done: [`start`, `plan`], active: [`fix`, `notes`] },
    { done: [`start`, `plan`, `notes`], active: [`fix`] },
    { done: [`start`, `plan`, `notes`, `fix`], active: [`review`] },
    {
      done: [`start`, `plan`, `notes`, `fix`, `review`],
      active: [],
      waiting: [`approve`],
    },
    {
      done: [`start`, `plan`, `notes`, `fix`, `review`, `approve`],
      active: [`deploy`],
    },
    {
      done: [
        `start`,
        `plan`,
        `notes`,
        `fix`,
        `review`,
        `approve`,
        `deploy`,
        `end`,
      ],
      active: [],
    },
  ],
  c = {
    plan: `14s`,
    fix: `2m 40s`,
    notes: `38s`,
    review: `1m 05s`,
    approve: `4s`,
    deploy: `1m 12s`,
  },
  l = [2200, 2e3, 2400, 2600, 4200, 2600, 3600];
function u() {
  let [e, t] = (0, r.useState)(0),
    [u, d] = (0, r.useState)(!1);
  (0, r.useEffect)(() => {
    let n = window.setTimeout(() => {
      e < s.length - 1
        ? t(e + 1)
        : (d(!0),
          window.setTimeout(() => {
            (t(0), d(!1));
          }, 420));
    }, l[e]);
    return () => window.clearTimeout(n);
  }, [e]);
  let f = s[e],
    p = o.map((e) => {
      let t = f.done.includes(e.id)
        ? `done`
        : f.active.includes(e.id)
          ? `active`
          : f.waiting?.includes(e.id)
            ? `waiting`
            : `queued`;
      return { ...e, status: t, duration: t === `done` ? c[e.id] : void 0 };
    });
  return (0, i.jsx)(`div`, {
    className: `hs-demo`,
    "data-fading": u ? `` : void 0,
    children: (0, i.jsx)(n, {
      title: `Ship the billing fix`,
      lanes: a,
      tasks: p,
      onApprove: () => t(5),
      onReject: () => t(0),
    }),
  });
}
export const HandoffSwimlanesDemo = u;
export default HandoffSwimlanesDemo;
