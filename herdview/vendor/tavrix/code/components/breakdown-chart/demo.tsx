// @ts-nocheck
"use client";
// Reconstructed from the public upstream demo bundle for breakdown-chart.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

import { n as t, t as n } from "./index";
const r = JSXRuntime;
var
    i = {
    Backlog: `#bdbdbd`,
    Todo: `#8c8c8c`,
    "In progress": `#4fb0fe`,
    "In review": `#a651f0`,
    Done: `#0190fe`,
    Canceled: `#d4d4d4`,
  },
  a = [
    {
      key: `status`,
      label: `Status`,
      values: [
        `Backlog`,
        `Todo`,
        `In progress`,
        `In review`,
        `Done`,
        `Canceled`,
      ],
      icons: {
        Backlog: (0, r.jsx)(t, { kind: `backlog`, color: i.Backlog }),
        Todo: (0, r.jsx)(t, { kind: `todo`, color: i.Todo }),
        "In progress": (0, r.jsx)(t, {
          kind: `progress`,
          color: i[`In progress`],
        }),
        "In review": (0, r.jsx)(t, { kind: `review`, color: i[`In review`] }),
        Done: (0, r.jsx)(t, { kind: `done`, color: i.Done }),
        Canceled: (0, r.jsx)(t, { kind: `canceled`, color: i.Canceled }),
      },
    },
    {
      key: `priority`,
      label: `Priority`,
      values: [`Urgent`, `High`, `Medium`, `Low`, `None`],
      colors: {
        Urgent: `#f04438`,
        High: `#e8b000`,
        Medium: `#0190fe`,
        Low: `#b3d8f6`,
        None: `#dcdcdc`,
      },
    },
    {
      key: `team`,
      label: `Team`,
      values: [`Design`, `Web`, `Mobile`, `Platform`],
      colors: {
        Design: `#a651f0`,
        Web: `#0190fe`,
        Mobile: `#4fb0fe`,
        Platform: `#b3d8f6`,
      },
    },
    {
      key: `type`,
      label: `Type`,
      values: [`Feature`, `Bug`, `Chore`],
      colors: { Feature: `#0190fe`, Bug: `#f04438`, Chore: `#d4d4d4` },
    },
  ],
  o = [
    { key: `count`, label: `Task count`, unit: `tasks` },
    { key: `points`, label: `Story points`, unit: `points`, field: `points` },
  ],
  s = (() => {
    let e = 7,
      t = () => ((e = (e * 16807) % 2147483647) - 1) / 2147483646,
      n = (e, n) => {
        let r = t() * n.reduce((e, t) => e + t, 0);
        for (let t = 0; t < e.length; t++) if ((r -= n[t]) < 0) return e[t];
        return e[e.length - 1];
      };
    return Array.from({ length: 212 }, () => ({
      status: n(a[0].values, [16, 30, 22, 12, 48, 6]),
      priority: n(a[1].values, [6, 18, 34, 22, 20]),
      team: n(a[2].values, [18, 34, 22, 26]),
      type: n(a[3].values, [52, 30, 18]),
      points: n([1, 2, 3, 5, 8], [18, 30, 26, 18, 8]),
    }));
  })();
function c() {
  return (0, r.jsx)(`div`, {
    className: `breakdown-demo`,
    children: (0, r.jsx)(n, {
      title: `Sprint 24`,
      records: s,
      dimensions: a,
      measures: o,
    }),
  });
}
export const BreakdownChartDemo = c;
export default BreakdownChartDemo;
