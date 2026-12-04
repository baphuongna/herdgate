// @ts-nocheck
"use client";
// Reconstructed verbatim from the public affectUI Clean demo bundle for rate-limit-planner.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import { h, RateLimitPlanner as _ } from "./index";
import "./demo.css";

const n = React,
  r = JSXRuntime,
  v = (e, t = 0) => e * 60 + t,
  y = [
    { id: `triage`, name: `Inbox triage`, at: v(8), peak: 46e3, rise: 45, halfLife: 70 },
    { id: `research`, name: `Lead research`, at: v(11), peak: 82e3, rise: 60, halfLife: 90 },
    { id: `report`, name: `Report writer`, at: v(15, 30), peak: 74e3, rise: 55, halfLife: 100 },
    { id: `review`, name: `Code review`, at: v(18, 30), peak: 36e3, rise: 30, halfLife: 60 },
    { id: `digest`, name: `Weekly digest`, at: v(19, 30), peak: 4e4, rise: 40, halfLife: 80, days: `weekend` },
  ],
  de = v(10, 30),
  fe = 6,
  pe = () => {
    let e = h(y, { startHour: fe }),
      t = de - 360;
    return Array.from({ length: t }, (t, n) => e[n] * (1.12 + 0.05 * Math.sin(n / 7) + 0.03 * Math.sin(n / 2.3)));
  };
function me() {
  let [e, t] = (0, n.useState)(y),
    [i, a] = (0, n.useState)(`research`),
    o = (0, n.useRef)(!0),
    s = (0, n.useMemo)(() => pe(), []);
  (0, n.useEffect)(() => {
    if (window.matchMedia(`(prefers-reduced-motion: reduce)`).matches) return;
    let e = v(11),
      n = v(14, 50),
      r = e,
      i = 1,
      a = 6,
      s = window.setInterval(() => {
        if (!o.current) return window.clearInterval(s);
        if (a > 0) return void a--;
        ((r += i * 5),
          (r >= n || r <= e) && ((r = Math.min(n, Math.max(e, r))), (i = -i), (a = 14)),
          t((e) => e.map((e) => (e.id === `research` ? { ...e, at: r } : e))));
      }, 110);
    return () => window.clearInterval(s);
  }, []);
  let c = (e) => {
    e && (o.current = !1);
  };
  return (0, r.jsx)(`div`, {
    className: `rlp-demo`,
    onPointerDownCapture: (e) => c(e.nativeEvent.isTrusted),
    onKeyDownCapture: (e) => c(e.nativeEvent.isTrusted),
    children: (0, r.jsx)(_, {
      runs: e,
      onRunsChange: t,
      selected: i,
      onSelectedChange: a,
      limit: 12e4,
      now: de,
      actual: s,
      checkpoint: { at: v(23), label: `Nightly batch` },
    }),
  });
}

export const RateLimitPlannerDemo = me;
export default RateLimitPlannerDemo;
