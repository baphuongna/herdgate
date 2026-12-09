// @ts-nocheck
"use client";
// Reconstructed from the public upstream demo bundle for agent-time-split.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import { AgentTimeSplit as n } from "./index";
import "./index.css";

 const r = React,
  i = JSXRuntime,
  a = 6e4;
function o() {
  let [e, t] = (0, r.useState)(0);
  (0, r.useEffect)(() => {
    let e = setInterval(() => t((e) => (e + 1) % 60), 1400);
    return () => clearInterval(e);
  }, []);
  let o = e % 10 >= 7,
    s = 8808e4 + e * 7 * a - (o ? ((e % 10) - 6) * 7 * a : 0),
    c = 3846e4 + Math.floor(e / 10) * 18 * a + (o ? ((e % 10) - 6) * 6 * a : 0),
    l = 2232e4 + e * 3 * a;
  return (0, i.jsx)(`div`, {
    className: `atsc-demo`,
    children: (0, i.jsx)(n, {
      title: `Support agent this week`,
      live: !o,
      slices: [
        { id: `work`, label: `Working`, ms: s },
        { id: `tools`, label: `Tool calls`, ms: l },
        { id: `wait`, label: `Waiting on you`, ms: c },
        { id: `idle`, label: `Idle`, ms: 1314e4 },
      ],
      onAction: () => {},
    }),
  });
}
export const AgentTimeSplitDemo = o;
export default AgentTimeSplitDemo;
