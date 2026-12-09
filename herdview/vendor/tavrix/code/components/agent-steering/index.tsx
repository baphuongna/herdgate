// @ts-nocheck
"use client";
// Reconstructed from the public upstream demo bundle for agent-steering.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

const n = React,
  r = JSXRuntime,
  i = (e) => (typeof e == `number` ? e : e.getTime()),
  a = (e) => String(e).padStart(2, `0`),
  o = (e) => {
    let t = Number.isFinite(e) ? Math.max(0, Math.floor(e / 1e3)) : 0;
    if (t < 60) return `${t}s`;
    let n = Math.floor(t / 60);
    if (n < 60) return `${n}m ${a(t % 60)}s`;
    let r = Math.floor(n / 60);
    return r < 24 ? `${r}h ${a(n % 60)}m` : `${Math.floor(r / 24)}d ${r % 24}h`;
  },
  s = (e) =>
    Number.isFinite(e)
      ? e < 6e4
        ? `${(Math.max(0, e) / 1e3).toFixed(1)}s`
        : o(e)
      : ``,
  c = new Intl.NumberFormat(`en`),
  l = { subs: new Set(), id: 0 },
  u = (e) => {
    let [t, r] = (0, n.useState)(() => Date.now());
    return (
      (0, n.useEffect)(() => {
        if (!e) return;
        let t = () => r(Date.now());
        return (
          t(),
          l.subs.add(t),
          (l.id ||= window.setInterval(() => l.subs.forEach((e) => e()), 100)),
          () => {
            (l.subs.delete(t),
              l.subs.size || (window.clearInterval(l.id), (l.id = 0)));
          }
        );
      }, [e]),
      t
    );
  },
  d = ({ from: e, live: t, format: n }) => {
    let i = u(t);
    return (0, r.jsx)(r.Fragment, { children: n(i - e) });
  },
  f = () =>
    typeof window < `u` &&
    window.matchMedia(`(prefers-reduced-motion: reduce)`).matches,
  p = () =>
    typeof navigator < `u` &&
    /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent),
  m = `cubic-bezier(0.32, 0.72, 0.24, 1)`,
  h = {
    fill: `none`,
    stroke: `currentColor`,
    strokeWidth: 1.4,
    strokeLinecap: `round`,
    strokeLinejoin: `round`,
  },
  ee = () =>
    (0, r.jsxs)(`svg`, {
      width: `14`,
      height: `14`,
      viewBox: `0 0 14 14`,
      "aria-hidden": `true`,
      children: [
        (0, r.jsx)(`path`, {
          d: `M7 1.2c.4 2.9 1.9 4.4 4.8 4.8-2.9.4-4.4 1.9-4.8 4.8C6.6 7.9 5.1 6.4 2.2 6 5.1 5.6 6.6 4.1 7 1.2Z`,
          fill: `currentColor`,
        }),
        (0, r.jsx)(`circle`, {
          cx: `11.6`,
          cy: `11.4`,
          r: `1.1`,
          fill: `currentColor`,
          opacity: `0.55`,
        }),
      ],
    }),
  te = ({ status: e }) =>
    (0, r.jsxs)(`span`, {
      className: `ui-stc__step-icon`,
      "data-status": e,
      "aria-hidden": `true`,
      children: [
        e === `done` &&
          (0, r.jsxs)(`svg`, {
            width: `16`,
            height: `16`,
            viewBox: `0 0 16 16`,
            children: [
              (0, r.jsx)(`circle`, {
                cx: `8`,
                cy: `8`,
                r: `6.5`,
                fill: `currentColor`,
              }),
              (0, r.jsx)(`path`, {
                d: `m5.4 8.2 1.8 1.8 3.4-3.7`,
                fill: `none`,
                stroke: `#fff`,
                strokeWidth: `1.5`,
                strokeLinecap: `round`,
                strokeLinejoin: `round`,
              }),
            ],
          }),
        e === `active` &&
          (0, r.jsxs)(`svg`, {
            width: `16`,
            height: `16`,
            viewBox: `0 0 16 16`,
            children: [
              (0, r.jsx)(`circle`, {
                cx: `8`,
                cy: `8`,
                r: `5.8`,
                fill: `none`,
                stroke: `currentColor`,
                strokeOpacity: `0.2`,
                strokeWidth: `1.6`,
              }),
              (0, r.jsx)(`path`, {
                d: `M8 2.2a5.8 5.8 0 0 1 5.8 5.8`,
                fill: `none`,
                stroke: `currentColor`,
                strokeWidth: `1.6`,
                strokeLinecap: `round`,
              }),
            ],
          }),
        e === `pending` &&
          (0, r.jsx)(`svg`, {
            width: `16`,
            height: `16`,
            viewBox: `0 0 16 16`,
            children: (0, r.jsx)(`circle`, {
              cx: `8`,
              cy: `8`,
              r: `5.8`,
              fill: `none`,
              stroke: `currentColor`,
              strokeWidth: `1.2`,
              strokeDasharray: `2 2.2`,
            }),
          }),
      ],
    }),
  ne = () =>
    (0, r.jsxs)(`svg`, {
      width: `16`,
      height: `16`,
      viewBox: `0 0 16 16`,
      "aria-hidden": `true`,
      children: [
        (0, r.jsx)(`rect`, {
          x: `4.2`,
          y: `3.4`,
          width: `2.6`,
          height: `9.2`,
          rx: `0.9`,
          fill: `currentColor`,
        }),
        (0, r.jsx)(`rect`, {
          x: `9.2`,
          y: `3.4`,
          width: `2.6`,
          height: `9.2`,
          rx: `0.9`,
          fill: `currentColor`,
        }),
      ],
    }),
  re = () =>
    (0, r.jsx)(`svg`, {
      width: `16`,
      height: `16`,
      viewBox: `0 0 16 16`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `M5 3.6v8.8c0 .6.6.9 1.1.6l6.6-4.4a.7.7 0 0 0 0-1.2L6.1 3c-.5-.3-1.1 0-1.1.6Z`,
        fill: `currentColor`,
      }),
    }),
  ie = () =>
    (0, r.jsx)(`svg`, {
      width: `12`,
      height: `12`,
      viewBox: `0 0 12 12`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `M6.9 1 2.6 6.6h3l-.5 4.4 4.3-5.6h-3L6.9 1Z`,
        fill: `currentColor`,
      }),
    }),
  ae = () =>
    (0, r.jsx)(`svg`, {
      width: `12`,
      height: `12`,
      viewBox: `0 0 12 12`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `m3.4 3.4 5.2 5.2M8.6 3.4 3.4 8.6`,
        ...h,
      }),
    }),
  g = () =>
    (0, r.jsx)(`svg`, {
      width: `16`,
      height: `16`,
      viewBox: `0 0 16 16`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `M8 12.6V3.6M4.2 7.2 8 3.4l3.8 3.8`,
        ...h,
        strokeWidth: 1.6,
      }),
    }),
  oe = () =>
    (0, r.jsx)(`svg`, {
      width: `12`,
      height: `12`,
      viewBox: `0 0 12 12`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `m2.8 6.2 2 2 4.4-4.6`,
        ...h,
        strokeWidth: 1.5,
      }),
    }),
  se = () =>
    (0, r.jsx)(`svg`, {
      width: `12`,
      height: `12`,
      viewBox: `0 0 12 12`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `M3 2.4v3.4c0 .9.7 1.6 1.6 1.6h4.6M7.6 5.6l1.8 1.8-1.8 1.8`,
        ...h,
        strokeWidth: 1.2,
      }),
    });
function _({
  title: e,
  agent: t,
  steps: a,
  queue: l,
  status: u = `running`,
  startedAt: h,
  onQueue: _,
  onInterrupt: y,
  onRemove: b,
  draft: ce,
  onDraftChange: le,
  onPause: x,
  onResume: S,
  placeholder: C = `Steer the agent…`,
  highlight: w,
  compose: T = !0,
  className: ue,
}) {
  let E = (0, n.useId)(),
    D = (0, n.useRef)(null),
    O = (0, n.useRef)(null),
    k = (0, n.useRef)(null),
    [A, j] = (0, n.useState)(``),
    M = ce ?? A,
    N = (e) => {
      (j(e), le?.(e));
    },
    [P, F] = (0, n.useState)(``),
    I = p() ? `⌘` : `Ctrl`,
    L = u === `running`,
    R = (0, n.useRef)(Date.now()),
    z = h === void 0 ? R.current : i(h),
    B = (0, n.useRef)(new Map()),
    V = (e) => {
      if (e.startedAt !== void 0) return i(e.startedAt);
      let t = B.current.get(e.id);
      return (t === void 0 && B.current.set(e.id, (t = Date.now())), t);
    },
    H = a.filter((e) => e.status === `done`).length,
    U = u !== `done`,
    W = (0, n.useRef)(new Map()),
    G = (e) => (t) => {
      t ? W.current.set(e, t) : W.current.delete(e);
    },
    K = (0, n.useRef)(new Map()),
    q = (0, n.useRef)(0),
    J = JSON.stringify([
      a.map((e) => [e.id, e.status, e.title, (e.notes ?? []).map((e) => e.id)]),
      l.map((e) => e.id),
    ]),
    Y = (0, n.useRef)(J);
  (D.current &&
    J !== Y.current &&
    ((K.current = new Map(
      [...W.current].map(([e, t]) => [e, t.getBoundingClientRect()]),
    )),
    (q.current = O.current?.offsetHeight ?? 0)),
    (0, n.useLayoutEffect)(() => {
      if (Y.current === J || ((Y.current = J), f())) return;
      let e = O.current;
      e &&
        q.current &&
        Math.abs(e.offsetHeight - q.current) > 1 &&
        e.animate(
          [{ height: `${q.current}px` }, { height: `${e.offsetHeight}px` }],
          { duration: 480, easing: m },
        );
      for (let [e, t] of W.current) {
        let n = e.slice(e.indexOf(`:`) + 1),
          r =
            K.current.get(e) ??
            (e.startsWith(`note:`) ? K.current.get(`queued:${n}`) : void 0),
          i = t.getBoundingClientRect();
        if (!r) {
          t.animate(
            [
              { opacity: 0, transform: `translateY(6px)` },
              { opacity: 1, transform: `none` },
            ],
            { duration: 360, easing: m },
          );
          continue;
        }
        let a = r.left - i.left,
          o = r.top - i.top;
        if (Math.abs(a) < 1 && Math.abs(o) < 1) continue;
        let s = !K.current.has(e);
        (t.animate(
          [
            { transform: `translate(${a}px, ${o}px)`, zIndex: 2 },
            { transform: `none`, zIndex: 2 },
          ],
          { duration: s ? 620 : 480, easing: m },
        ),
          s && t.setAttribute(`data-landed`, ``));
      }
    }, [J]));
  let X = a
      .flatMap((e) => (e.notes ?? []).filter((e) => e.picked).map((e) => e.id))
      .join(`|`),
    Z = (0, n.useRef)(new Set(X.split(`|`).filter(Boolean)));
  (0, n.useEffect)(() => {
    for (let e of a)
      for (let n of e.notes ?? [])
        n.picked &&
          !Z.current.has(n.id) &&
          (Z.current.add(n.id), F(`${t ?? `The agent`} picked up: ${n.text}`));
  }, [X]);
  let Q = (e) => {
      let t = M.trim();
      t &&
        U &&
        (e ? y?.(t) : _?.(t),
        F(e ? `Interrupting: ${t}` : `Queued for the next step: ${t}`),
        N(``));
    },
    de = (e) => {
      e.key === `Enter` && !e.shiftKey && !e.nativeEvent.isComposing
        ? (e.preventDefault(), Q(e.metaKey || e.ctrlKey))
        : e.key === `Escape` && M && (e.stopPropagation(), N(``));
    };
  (0, n.useLayoutEffect)(() => {
    let e = k.current;
    e &&
      ((e.style.height = `0px`),
      (e.style.height = `${Math.min(e.scrollHeight, 60)}px`));
  }, [M]);
  let $ = (0, r.jsx)(d, { from: z, live: L, format: o }),
    fe =
      u === `done`
        ? (0, r.jsxs)(r.Fragment, { children: [`Done in `, $] })
        : u === `paused`
          ? `Paused`
          : (0, r.jsxs)(r.Fragment, { children: [`Running · `, $] });
  return (0, r.jsxs)(`div`, {
    ref: D,
    className: [`ui-stc`, ue].filter(Boolean).join(` `),
    "data-status": u,
    children: [
      (0, r.jsxs)(`div`, {
        ref: O,
        className: `ui-stc__card`,
        children: [
          (0, r.jsxs)(`header`, {
            className: `ui-stc__head`,
            children: [
              (0, r.jsx)(`span`, {
                className: `ui-stc__spark`,
                children: (0, r.jsx)(ee, {}),
              }),
              (0, r.jsxs)(`div`, {
                className: `ui-stc__heading`,
                children: [
                  (0, r.jsx)(`span`, {
                    className: `ui-stc__title`,
                    dir: `auto`,
                    title: e,
                    children: e,
                  }),
                  (0, r.jsxs)(`span`, {
                    className: `ui-stc__sub`,
                    children: [
                      t &&
                        (0, r.jsxs)(r.Fragment, {
                          children: [
                            (0, r.jsx)(`span`, {
                              className: `ui-stc__agent`,
                              title: t,
                              children: t,
                            }),
                            a.length > 0 &&
                              (0, r.jsx)(`span`, {
                                className: `ui-stc__dot`,
                                "aria-hidden": `true`,
                                children: `·`,
                              }),
                          ],
                        }),
                      a.length > 0 &&
                        (0, r.jsx)(`span`, {
                          className: `ui-stc__count`,
                          children:
                            u === `done`
                              ? `${c.format(a.length)} ${a.length === 1 ? `step` : `steps`}`
                              : `Step ${c.format(Math.min(H + 1, a.length))} of ${c.format(a.length)}`,
                        }),
                    ],
                  }),
                ],
              }),
              (0, r.jsxs)(`span`, {
                className: `ui-stc__state`,
                "data-status": u,
                children: [
                  (0, r.jsx)(`span`, {
                    className: `ui-stc__pulse`,
                    "aria-hidden": `true`,
                  }),
                  fe,
                ],
              }),
              u === `running` &&
                x &&
                (0, r.jsx)(`button`, {
                  type: `button`,
                  className: `ui-stc__icon-btn`,
                  "aria-label": `Pause the run`,
                  title: `Pause`,
                  onClick: x,
                  children: (0, r.jsx)(ne, {}),
                }),
              u === `paused` &&
                S &&
                (0, r.jsx)(`button`, {
                  type: `button`,
                  className: `ui-stc__icon-btn`,
                  "aria-label": `Resume the run`,
                  title: `Resume`,
                  onClick: S,
                  children: (0, r.jsx)(re, {}),
                }),
            ],
          }),
          a.length > 0 &&
            (0, r.jsx)(`ol`, {
              className: `ui-stc__plan`,
              "aria-label": `Plan`,
              children: a.map((e) => {
                let t = e.status ?? `pending`;
                return (0, r.jsxs)(
                  `li`,
                  {
                    ref: G(`step:${e.id}`),
                    className: `ui-stc__step`,
                    "data-status": t,
                    "data-faded": w && !w.includes(e.id) ? `` : void 0,
                    "aria-current": t === `active` ? `step` : void 0,
                    children: [
                      (0, r.jsxs)(`div`, {
                        className: `ui-stc__step-row`,
                        children: [
                          (0, r.jsx)(te, { status: t }),
                          (0, r.jsx)(`span`, {
                            className: `ui-stc__step-title`,
                            dir: `auto`,
                            title: e.title,
                            children: e.title,
                          }),
                          (0, r.jsx)(`span`, {
                            className: `ui-stc__step-time`,
                            children:
                              t === `done` && e.duration !== void 0
                                ? s(e.duration)
                                : t === `active` && u === `running`
                                  ? (0, r.jsx)(d, {
                                      from: V(e),
                                      live: !0,
                                      format: s,
                                    })
                                  : ``,
                          }),
                        ],
                      }),
                      (e.notes ?? []).map((e) =>
                        (0, r.jsxs)(
                          `div`,
                          {
                            ref: G(`note:${e.id}`),
                            className: `ui-stc__note`,
                            "data-picked": e.picked ?? void 0,
                            children: [
                              (0, r.jsx)(se, {}),
                              (0, r.jsx)(`span`, {
                                className: `ui-stc__note-text`,
                                dir: `auto`,
                                children: e.text,
                              }),
                              e.picked &&
                                (0, r.jsxs)(`span`, {
                                  className: `ui-stc__note-tag`,
                                  children: [
                                    (0, r.jsx)(oe, {}),
                                    e.picked === `now`
                                      ? `Interrupted`
                                      : `Picked up`,
                                  ],
                                }),
                            ],
                          },
                          e.id,
                        ),
                      ),
                    ],
                  },
                  e.id,
                );
              }),
            }),
          l.length > 0 &&
            (0, r.jsxs)(`div`, {
              className: `ui-stc__queue`,
              ref: G(`queue:box`),
              children: [
                (0, r.jsxs)(`div`, {
                  className: `ui-stc__label`,
                  children: [
                    `Queued for the next step `,
                    (0, r.jsx)(`span`, { children: c.format(l.length) }),
                  ],
                }),
                (0, r.jsx)(`ul`, {
                  className: `ui-stc__queued`,
                  children: l.map((e) =>
                    (0, r.jsxs)(
                      `li`,
                      {
                        ref: G(`queued:${e.id}`),
                        className: `ui-stc__chip`,
                        children: [
                          (0, r.jsx)(`span`, {
                            className: `ui-stc__chip-text`,
                            dir: `auto`,
                            children: e.text,
                          }),
                          y &&
                            U &&
                            (0, r.jsxs)(`button`, {
                              type: `button`,
                              className: `ui-stc__chip-btn`,
                              title: `Apply now (${I}↵)`,
                              onClick: () => y(e.text, e.id),
                              children: [(0, r.jsx)(ie, {}), `Now`],
                            }),
                          b &&
                            (0, r.jsx)(`button`, {
                              type: `button`,
                              className: `ui-stc__chip-x`,
                              "aria-label": `Remove “${e.text}”`,
                              onClick: () => b(e.id),
                              children: (0, r.jsx)(ae, {}),
                            }),
                        ],
                      },
                      e.id,
                    ),
                  ),
                }),
              ],
            }),
          T &&
            (0, r.jsxs)(`div`, {
              className: `ui-stc__compose`,
              ref: G(`compose:box`),
              "data-disabled": U ? void 0 : ``,
              children: [
                (0, r.jsxs)(`div`, {
                  className: `ui-stc__field`,
                  onClick: (e) =>
                    !e.target.closest(`button`) &&
                    k.current?.focus({ preventScroll: !0 }),
                  children: [
                    (0, r.jsx)(`textarea`, {
                      ref: k,
                      id: `${E}-field`,
                      rows: 1,
                      value: M,
                      disabled: !U,
                      placeholder: U ? C : `The run has finished`,
                      "aria-label": `Steer the agent`,
                      dir: `auto`,
                      "aria-describedby": `${E}-hint`,
                      onChange: (e) => N(e.target.value),
                      onKeyDown: de,
                    }),
                    (0, r.jsx)(`button`, {
                      type: `button`,
                      className: `ui-stc__send`,
                      "aria-label": `Queue for the next step`,
                      disabled: !M.trim() || !U,
                      onClick: () => Q(!1),
                      children: (0, r.jsx)(g, {}),
                    }),
                  ],
                }),
                (0, r.jsx)(`div`, {
                  className: `ui-stc__hint`,
                  id: `${E}-hint`,
                  children: U
                    ? (0, r.jsxs)(r.Fragment, {
                        children: [
                          (0, r.jsxs)(`span`, {
                            children: [
                              (0, r.jsx)(`kbd`, { children: `↵` }),
                              ` next step`,
                            ],
                          }),
                          y &&
                            (0, r.jsxs)(`span`, {
                              children: [
                                (0, r.jsx)(`kbd`, { children: I }),
                                (0, r.jsx)(`kbd`, { children: `↵` }),
                                ` interrupt now`,
                              ],
                            }),
                        ],
                      })
                    : (0, r.jsx)(`span`, {
                        children: `Notes still in the queue were not used`,
                      }),
                }),
              ],
            }),
        ],
      }),
      (0, r.jsx)(`span`, {
        className: `ui-stc__sr`,
        "aria-live": `polite`,
        children: P,
      }),
    ],
  });
}
export const AgentSteering = _;
export default AgentSteering;
