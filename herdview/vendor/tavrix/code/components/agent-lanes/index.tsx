// @ts-nocheck
"use client";
// Reconstructed from the public upstream demo bundle for agent-lanes.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

const n = React,
  r = JSXRuntime,
  i = (e) => (typeof e == `number` ? e : e.getTime()),
  a = 6e4,
  o = (e) => {
    let t = Math.max(0, Math.round(e / a));
    if (t < 60) return `${t}m`;
    let n = Math.floor(t / 60);
    return n < 24
      ? t % 60
        ? `${n}h ${t % 60}m`
        : `${n}h`
      : n % 24
        ? `${Math.floor(n / 24)}d ${n % 24}h`
        : `${Math.floor(n / 24)}d`;
  },
  s = (e) =>
    e
      .split(/\s+/)
      .map((e) => Array.from(e).find((e) => /[\p{L}\p{N}]/u.test(e)))
      .filter(Boolean)
      .join(``)
      .slice(0, 2)
      .toUpperCase(),
  c = [1, 5, 10, 15, 30, 60, 120, 180, 360, 720, 1440],
  l = {
    done: `Done`,
    running: `Running`,
    waiting: `Needs you`,
    failed: `Failed`,
  },
  u = 48,
  d = 420,
  f = () =>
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
  p = () =>
    (0, r.jsx)(`svg`, {
      width: `12`,
      height: `12`,
      viewBox: `0 0 12 12`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `M6 1.8 10.8 10H1.2L6 1.8Z`,
        fill: `currentColor`,
      }),
    });
function m({
  agents: e,
  tasks: t,
  span: m = 30 * a,
  now: g,
  onApprove: _,
  onReject: v,
  onOpen: y,
  title: b = `Agents`,
  highlight: x,
  className: S,
}) {
  let C = (0, n.useId)(),
    [w, T] = (0, n.useState)(() => Date.now()),
    [E, D] = (0, n.useState)(null),
    [O, k] = (0, n.useState)({}),
    A = (0, n.useRef)(null);
  (0, n.useEffect)(() => {
    if (g !== void 0) return;
    let e = window.setInterval(() => T(Date.now()), 250);
    return () => window.clearInterval(e);
  }, [g]);
  let j = g ?? w,
    M = j - m,
    N = (0, n.useRef)(null),
    P = (0, n.useRef)(new Map()),
    F = (e) => (t) => {
      if (!t) return;
      let n = P.current.get(e) ?? new Set();
      (n.add(t), P.current.set(e, n));
    },
    I = (0, n.useRef)(null),
    L = e.map((e) => e.id).join(`
`);
  (0, n.useLayoutEffect)(() => {
    let t = N.current;
    if (!t) return;
    for (let [e, t] of P.current)
      for (let n of t)
        n.isConnected || (t.delete(n), t.size || P.current.delete(e));
    let n = new Map(e.map((e, t) => [e.id, t * u])),
      r = t.offsetHeight,
      i = I.current;
    if (
      ((I.current = { h: r, rows: n }),
      !i || window.matchMedia(`(prefers-reduced-motion: reduce)`).matches)
    )
      return;
    let a = { duration: d, easing: `cubic-bezier(0.32, 0.72, 0.24, 1)` };
    i.h !== r &&
      ((t.style.overflow = `hidden`),
      t
        .animate([{ height: `${i.h}px` }, { height: `${r}px` }], a)
        .finished.then(
          () => (t.style.overflow = ``),
          () => void 0,
        ));
    for (let [e, t] of n) {
      let n = i.rows.get(e);
      for (let r of P.current.get(e) ?? [])
        n === void 0
          ? r.animate([{ opacity: 0 }, { opacity: 1 }], { ...a, delay: d / 3 })
          : n !== t &&
            r.animate(
              [{ transform: `translateY(${n - t}px)` }, { transform: `none` }],
              a,
            );
    }
  }, [L]);
  let R = t.map((e) => (O[e.id] ? { ...e, ...O[e.id] } : e)),
    z = (e, t) => {
      D(null);
      let n = t ? _ : v;
      if (n) return n(e);
      k((n) => ({
        ...n,
        [e.id]: t ? { status: `running` } : { status: `failed`, end: j },
      }));
    },
    B = (e) => Math.min(100, ((e - M) / m) * 100),
    V = (0, n.useRef)(j).current,
    H = (e) => ((e - V) / m) * 100 + 100,
    U = ((j - V) / m) * 100,
    W = R.filter((e) => (e.end === void 0 ? j : i(e.end)) > M),
    G = (0, n.useMemo)(() => {
      let e =
          (c.find((e) => m / (e * a) <= 6) ??
            Math.ceil(m / (8640 * a)) * 1440) * a,
        t = [];
      for (let n = m - e; n > 0; n -= e) t.push(n);
      return { step: e, ago: t };
    }, [m]),
    K = (t) => e.findIndex((e) => e.id === t),
    q = W.flatMap((e) => {
      let t = e.handoffTo ? R.find((t) => t.id === e.handoffTo) : void 0;
      if (!t) return [];
      let n = H(e.end === void 0 ? j : i(e.end)) * 10,
        r = H(i(t.start)) * 10,
        a = K(e.agentId) * u + u / 2,
        o = K(t.agentId) * u + u / 2;
      if (a < 0 || o < 0) return [];
      let s = Math.max(24, Math.abs(r - n) / 2);
      return [
        {
          id: `${e.id}>${t.id}`,
          d: `M ${n} ${a} C ${n + s} ${a}, ${r - s} ${o}, ${r} ${o}`,
          live: t.status === `running`,
        },
      ];
    });
  (0, n.useEffect)(() => {
    if (!E) return;
    let e = (e) => {
      e.target.closest?.(`[data-task="${E}"], .ui-alc__pop`) || D(null);
    };
    return (
      document.addEventListener(`pointerdown`, e),
      () => document.removeEventListener(`pointerdown`, e)
    );
  }, [E]);
  let J = W.find((e) => e.id === E),
    Y = (0, n.useRef)({});
  for (let t of e) {
    let e = R.find(
      (e) =>
        e.agentId === t.id &&
        (e.status === `running` || e.status === `waiting`),
    );
    e?.status === `waiting`
      ? (Y.current[t.id] = `Needs you`)
      : e || (Y.current[t.id] = `Idle`);
  }
  let X = R.filter((e) => e.status === `waiting`).length,
    Z = R.filter((e) => e.status === `running`).length;
  return (0, r.jsxs)(`div`, {
    ref: A,
    className: [`ui-alc`, S].filter(Boolean).join(` `),
    onKeyDown: (e) => {
      e.key === `Escape` &&
        E &&
        (e.stopPropagation(),
        A.current?.querySelector(`[data-task="${E}"]`)?.focus(),
        D(null));
    },
    children: [
      (0, r.jsxs)(`div`, {
        className: `ui-alc__card`,
        children: [
          (0, r.jsxs)(`header`, {
            className: `ui-alc__bar`,
            children: [
              (0, r.jsx)(`span`, {
                className: `ui-alc__spark`,
                children: (0, r.jsx)(f, {}),
              }),
              (0, r.jsx)(`span`, {
                className: `ui-alc__title`,
                title: b,
                children: b,
              }),
              (0, r.jsxs)(`span`, {
                className: `ui-alc__summary`,
                children: [
                  (0, r.jsxs)(`span`, {
                    "data-kind": `running`,
                    children: [Z, ` running`],
                  }),
                  X > 0 &&
                    (0, r.jsxs)(`span`, {
                      "data-kind": `needs`,
                      children: [X, ` `, X === 1 ? `needs` : `need`, ` you`],
                    }),
                ],
              }),
              (0, r.jsxs)(`span`, {
                className: `ui-alc__window`,
                children: [`Last `, o(m)],
              }),
            ],
          }),
          (0, r.jsxs)(`div`, {
            ref: N,
            className: `ui-alc__body`,
            style: { "--rows": e.length },
            children: [
              (0, r.jsx)(`ul`, {
                className: `ui-alc__agents`,
                children: e.map((e) => {
                  let t = R.find(
                    (t) =>
                      t.agentId === e.id &&
                      (t.status === `running` || t.status === `waiting`),
                  );
                  return (0, r.jsxs)(
                    `li`,
                    {
                      ref: F(e.id),
                      className: `ui-alc__agent`,
                      "data-faded": x && e.id !== x ? `` : void 0,
                      children: [
                        (0, r.jsx)(`span`, {
                          className: `ui-alc__avatar`,
                          "data-logo": e.avatar ? `` : void 0,
                          children: e.avatar ?? s(e.name),
                        }),
                        (0, r.jsxs)(`span`, {
                          className: `ui-alc__who`,
                          "data-state": t?.status ?? `idle`,
                          children: [
                            (0, r.jsxs)(`span`, {
                              className: `ui-alc__name-line`,
                              children: [
                                (0, r.jsx)(`span`, {
                                  className: `ui-alc__name`,
                                  dir: `auto`,
                                  title: e.name,
                                  children: e.name,
                                }),
                                (0, r.jsx)(`span`, {
                                  className: `ui-alc__state`,
                                  "data-show":
                                    t?.status === `running` ? void 0 : ``,
                                  "aria-hidden": t?.status === `running`,
                                  children: (0, r.jsx)(`span`, {
                                    children:
                                      t?.status === `waiting`
                                        ? `Needs you`
                                        : t
                                          ? (Y.current[e.id] ?? `Idle`)
                                          : `Idle`,
                                  }),
                                }),
                              ],
                            }),
                            (0, r.jsx)(`span`, {
                              className: `ui-alc__model`,
                              children:
                                e.model &&
                                (0, r.jsx)(`span`, {
                                  className: `ui-alc__model-name`,
                                  title: e.model,
                                  children: e.model,
                                }),
                            }),
                          ],
                        }),
                      ],
                    },
                    e.id,
                  );
                }),
              }),
              (0, r.jsxs)(`div`, {
                className: `ui-alc__track`,
                children: [
                  (0, r.jsx)(`div`, {
                    className: `ui-alc__grid`,
                    "aria-hidden": `true`,
                    children: G.ago.map((e) =>
                      (0, r.jsx)(
                        `span`,
                        {
                          className: `ui-alc__tick`,
                          style: { left: `${100 - (e / m) * 100}%` },
                          children: (0, r.jsxs)(`span`, {
                            children: [`−`, o(e)],
                          }),
                        },
                        e,
                      ),
                    ),
                  }),
                  (0, r.jsx)(`div`, {
                    className: `ui-alc__clip`,
                    children: (0, r.jsxs)(`div`, {
                      className: `ui-alc__layer`,
                      style: { transform: `translateX(${-U}%)` },
                      children: [
                        (0, r.jsx)(`svg`, {
                          className: `ui-alc__curves`,
                          viewBox: `0 0 1000 ${e.length * u}`,
                          preserveAspectRatio: `none`,
                          "aria-hidden": `true`,
                          children: q.map((e) =>
                            (0, r.jsx)(
                              `path`,
                              {
                                d: e.d,
                                "data-live": e.live ? `` : void 0,
                                vectorEffect: `non-scaling-stroke`,
                              },
                              e.id,
                            ),
                          ),
                        }),
                        e.map((e, t) =>
                          (0, r.jsx)(
                            `ul`,
                            {
                              ref: F(e.id),
                              className: `ui-alc__lane`,
                              "data-faded": x && e.id !== x ? `` : void 0,
                              style: { top: t * u },
                              "aria-label": `${e.name}'s tasks`,
                              children: W.filter((t) => t.agentId === e.id).map(
                                (t) => {
                                  let n = t.end === void 0 ? j : i(t.end),
                                    a = ((n - i(t.start)) / m) * 100,
                                    s = o(n - i(t.start)),
                                    c = E === t.id,
                                    u =
                                      t.end === void 0 && i(t.start) < M
                                        ? (M - i(t.start)) / (n - i(t.start))
                                        : 0;
                                  return (0, r.jsxs)(
                                    `li`,
                                    {
                                      className: `ui-alc__slot`,
                                      "data-status": t.status,
                                      style: {
                                        left: `${H(i(t.start))}%`,
                                        width: `${a}%`,
                                      },
                                      children: [
                                        (0, r.jsxs)(`button`, {
                                          type: `button`,
                                          "data-task": t.id,
                                          className: `ui-alc__block`,
                                          "data-status": t.status,
                                          title: t.title,
                                          style: u
                                            ? {
                                                paddingLeft: `calc(${u * 100}% + 40px)`,
                                              }
                                            : void 0,
                                          "data-open": c ? `` : void 0,
                                          "aria-expanded": c,
                                          "aria-controls": `${C}-${t.id}`,
                                          "aria-label": `${e.name}: ${t.title} – ${l[t.status]}${t.status === `done` ? `, took ${s}` : `, ${s}`}`,
                                          onClick: () => D(c ? null : t.id),
                                          children: [
                                            t.tools &&
                                              t.tools.length > 0 &&
                                              (0, r.jsx)(`span`, {
                                                className: `ui-alc__tools`,
                                                "aria-hidden": `true`,
                                                children: t.tools
                                                  .slice(0, 3)
                                                  .map((e, t) =>
                                                    (0, r.jsx)(
                                                      `span`,
                                                      {
                                                        className: `ui-alc__tool`,
                                                        children: e,
                                                      },
                                                      t,
                                                    ),
                                                  ),
                                              }),
                                            (0, r.jsx)(`span`, {
                                              className: `ui-alc__label`,
                                              dir: `auto`,
                                              children: t.title,
                                            }),
                                          ],
                                        }),
                                        t.status === `waiting` &&
                                          (0, r.jsxs)(`span`, {
                                            className: `ui-alc__flag`,
                                            "aria-hidden": `true`,
                                            children: [
                                              (0, r.jsx)(p, {}),
                                              `Needs you`,
                                            ],
                                          }),
                                      ],
                                    },
                                    t.id,
                                  );
                                },
                              ),
                            },
                            e.id,
                          ),
                        ),
                      ],
                    }),
                  }),
                  J &&
                    (() => {
                      let t = K(J.agentId),
                        n = t >= e.length / 2,
                        a = J.end === void 0 ? j : i(J.end),
                        s = e[t];
                      if (J.status === `waiting`)
                        return (0, r.jsxs)(`div`, {
                          className: `ui-alc__pop ui-alc__ask`,
                          id: `${C}-${J.id}`,
                          role: `dialog`,
                          "aria-label": `Decide: ${J.title}`,
                          "data-up": n ? `` : void 0,
                          style: {
                            top: n ? t * u + 6 : (t + 1) * u - 6,
                            right: `${100 - B(a)}%`,
                          },
                          children: [
                            (0, r.jsx)(`span`, {
                              className: `ui-alc__ask-title`,
                              dir: `auto`,
                              children: J.title,
                            }),
                            J.ask &&
                              (0, r.jsx)(`span`, {
                                className: `ui-alc__ask-text`,
                                dir: `auto`,
                                children: J.ask,
                              }),
                            (0, r.jsxs)(`span`, {
                              className: `ui-alc__ask-actions`,
                              children: [
                                (0, r.jsx)(`button`, {
                                  type: `button`,
                                  className: `ui-alc__btn`,
                                  onClick: () => z(J, !1),
                                  children: `Reject`,
                                }),
                                (0, r.jsx)(`button`, {
                                  type: `button`,
                                  className: `ui-alc__btn ui-alc__btn--primary`,
                                  autoFocus: !0,
                                  onClick: () => z(J, !0),
                                  children: `Approve`,
                                }),
                              ],
                            }),
                          ],
                        });
                      let c = (Math.max(0, B(i(J.start))) + B(a)) / 2;
                      return (0, r.jsxs)(`div`, {
                        className: `ui-alc__pop ui-alc__tip`,
                        id: `${C}-${J.id}`,
                        role: `tooltip`,
                        "data-up": n ? `` : void 0,
                        style: {
                          top: n ? t * u + 6 : (t + 1) * u - 6,
                          left: `${Math.max(14, Math.min(86, c))}%`,
                        },
                        children: [
                          (0, r.jsxs)(`span`, {
                            className: `ui-alc__tip-head`,
                            children: [
                              (0, r.jsx)(`span`, {
                                className: `ui-alc__tip-name`,
                                dir: `auto`,
                                children: s?.name,
                              }),
                              (0, r.jsxs)(`span`, {
                                children: [
                                  `· `,
                                  l[J.status],
                                  ` · `,
                                  o(a - i(J.start)),
                                ],
                              }),
                            ],
                          }),
                          J.summary?.length
                            ? (0, r.jsx)(`ul`, {
                                className: `ui-alc__tip-list`,
                                children: J.summary.map((e) =>
                                  (0, r.jsx)(
                                    `li`,
                                    { dir: `auto`, children: e },
                                    e,
                                  ),
                                ),
                              })
                            : (0, r.jsx)(`span`, {
                                className: `ui-alc__tip-title`,
                                dir: `auto`,
                                children: J.title,
                              }),
                          y &&
                            (0, r.jsx)(`button`, {
                              type: `button`,
                              className: `ui-alc__tip-open`,
                              onClick: () => y(J),
                              children: `Open`,
                            }),
                        ],
                      });
                    })(),
                  (0, r.jsx)(`span`, {
                    className: `ui-alc__now`,
                    "aria-hidden": `true`,
                    children: (0, r.jsx)(`span`, { children: `now` }),
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
      (0, r.jsx)(`span`, {
        className: `ui-alc__sr`,
        "aria-live": `polite`,
        children:
          X > 0 ? `${X} task${X === 1 ? `` : `s`} need you` : `${Z} running`,
      }),
    ],
  });
}

export const AgentLanes = m;
export default AgentLanes;
