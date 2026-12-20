// @ts-nocheck
"use client";
// Reconstructed from the public upstream demo bundle for agent-steering.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import { AgentSteering as n } from "./index";
import "./index.css";

const r = React,
  i = JSXRuntime,
  a = [
    { id: `read`, title: `Read schema and 14 migrations` },
    { id: `draft`, title: `Plan the split into accounts and profiles` },
    { id: `write`, title: `Write migration 0042_split_users` },
    { id: `dry`, title: `Dry run on staging` },
    { id: `pr`, title: `Open a pull request for review` },
  ],
  o = { read: 1400, draft: 4600, write: 5200, dry: 2600, pr: 1800 },
  s = { write: `Write migration 0042 for Postgres 16` },
  c = `Use Postgres 16 syntax – prod isn't on 17 yet`,
  l = `Keep the old users view for a week`;
function u() {
  let [e, t] = (0, r.useState)(a),
    [u, d] = (0, r.useState)([]),
    [f, p] = (0, r.useState)(`running`),
    [m, h] = (0, r.useState)(``),
    [g, _] = (0, r.useState)(() => Date.now() - 12e4 - 6e3),
    v = (0, r.useRef)(null),
    y = (0, r.useRef)(!0),
    b = (0, r.useRef)([]),
    x = (0, r.useRef)([]),
    S = (0, r.useRef)(u);
  S.current = u;
  let C = (0, r.useRef)(e);
  C.current = e;
  let w = (0, r.useRef)(0),
    T = (e, t, n) => {
      e.current.push(window.setTimeout(t, n));
    },
    E = (e) => {
      (e.current.forEach((e) => window.clearTimeout(e)), (e.current = []));
    },
    D = (e) => v.current?.querySelector(e)?.click(),
    O = (e) => {
      let n = C.current;
      if (e >= n.length) {
        (p(`done`), T(y.current ? b : x, I, y.current ? 3800 : 4200));
        return;
      }
      let r = n[e].id;
      (t((t) =>
        t.map((t, n) =>
          n === e ? { ...t, status: `active`, startedAt: Date.now() } : t,
        ),
      ),
        T(
          x,
          () => {
            let n = S.current;
            (t((t) =>
              t.map((t, r) =>
                r === e
                  ? {
                      ...t,
                      status: `done`,
                      duration: Date.now() - k(t.startedAt),
                    }
                  : r === e + 1 && n.length
                    ? {
                        ...t,
                        title: s[t.id] ?? t.title,
                        notes: [
                          ...(t.notes ?? []),
                          ...n.map((e) => ({ ...e, picked: `next` })),
                        ],
                      }
                    : t,
              ),
            ),
              n.length && d([]),
              O(e + 1));
          },
          o[r] ?? 2e3,
        ));
    },
    k = (e) =>
      e === void 0 ? Date.now() : typeof e == `number` ? e : e.getTime(),
    A = (e) => d((t) => [...t, { id: `n${++w.current}`, text: e }]),
    j = (e, n) => {
      let r = C.current.findIndex((e) => e.status === `active`);
      if (r < 0) return A(e);
      let i = { id: n ?? `n${++w.current}`, text: e, picked: `now` };
      (n && d((e) => e.filter((e) => e.id !== n)),
        E(x),
        t((e) =>
          e.map((e, t) =>
            t === r ? { ...e, notes: [...(e.notes ?? []), i] } : e,
          ),
        ),
        T(x, () => O(r), 120));
    },
    M = (e) => d((t) => t.filter((t) => t.id !== e)),
    N = () => {
      (E(x), p(`paused`));
    },
    P = () => {
      p(`running`);
      let e = C.current.findIndex((e) => e.status === `active`);
      T(x, () => O(Math.max(0, e)), 200);
    },
    F = (e, t, n) => {
      ([...e].forEach((n, r) => T(b, () => h(e.slice(0, r + 1)), t + r * 38)),
        n && T(b, n, t + e.length * 38 + 420));
    },
    I = () => {
      if (
        (E(x),
        E(b),
        t(
          a.map((e, t) =>
            t === 0 ? { ...e, status: `done`, duration: 1400 } : e,
          ),
        ),
        d([]),
        h(``),
        p(`running`),
        _(Date.now() - 12e4 - 6e3),
        T(x, () => O(1), 200),
        !y.current)
      )
        return;
      F(c, 900, () => D(`.ui-stc__send`));
      let e = 200 + o.draft;
      (F(l, e + 900, () => D(`.ui-stc__send`)),
        T(b, () => D(`.ui-stc__chip-btn`), e + 900 + 1292 + 1400));
    };
  (0, r.useEffect)(
    () => (
      I(),
      () => {
        (E(b), E(x));
      }
    ),
    [],
  );
  let L = (e) => {
    e && y.current && ((y.current = !1), E(b), h(``));
  };
  return (0, i.jsx)(`div`, {
    ref: v,
    className: `steer-demo`,
    onPointerDownCapture: (e) => L(e.nativeEvent.isTrusted),
    onKeyDownCapture: (e) => L(e.nativeEvent.isTrusted),
    children: (0, i.jsx)(n, {
      title: `Migrate users table`,
      agent: `Opus 5.5`,
      steps: e,
      queue: u,
      status: f,
      startedAt: g,
      draft: m,
      onDraftChange: h,
      onQueue: A,
      onInterrupt: j,
      onRemove: M,
      onPause: N,
      onResume: P,
    }),
  });
}
export const AgentSteeringDemo = u;
export default AgentSteeringDemo;
