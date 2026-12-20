// @ts-nocheck
"use client";
// Reconstructed from the public upstream demo bundle for agent-trail.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

 const n = React,
  r = JSXRuntime,
  i = {
    title: `Progress`,
    running: `Working`,
    approval: `Approval`,
    waiting: `Needs you`,
    failed: `Failed`,
    declined: `Declined`,
    done: `Done`,
    pending: `Up next`,
    empty: `No steps yet`,
    untitled: `Untitled step`,
    earlier: `earlier`,
    more: `more`,
    fewer: `Show fewer`,
    approve: `Approve`,
    decline: `Decline`,
  };
function a(e) {
  if (typeof e == `string`) return e;
  if (typeof e != `number` || !Number.isFinite(e) || e < 0) return ``;
  let t = Math.round(e / 1e3);
  if (t < 1) return `<1s`;
  if (t < 60) return `${t}s`;
  let n = Math.floor(t / 60);
  if (n < 60) return t % 60 ? `${n}m ${t % 60}s` : `${n}m`;
  let r = Math.floor(n / 60);
  if (r < 24) return n % 60 ? `${r}h ${n % 60}m` : `${r}h`;
  let i = Math.floor(r / 24);
  return r % 24 ? `${i}d ${r % 24}h` : `${i}d`;
}
function o(e, t = 22) {
  let n = [...e];
  if (n.length <= t) return e;
  let r = Math.ceil(t * 0.62);
  return `${n.slice(0, t - r - 1).join(``)}…${n.slice(-r).join(``)}`;
}
var s = [`done`, `running`, `pending`, `waiting`, `failed`, `declined`],
  c = (e) =>
    (Array.isArray(e) ? e : [])
      .filter((e) => !!e && typeof e == `object` && !!e.id)
      .map((e) => ({
        ...e,
        title: String(e.title ?? ``),
        state: s.includes(e.state) ? e.state : `pending`,
      })),
  l = (e) =>
    Array.isArray(e.substeps)
      ? e.substeps.filter((e) => !!e && typeof e == `object`)
      : [];
function u(e) {
  let [t, r] = (0, n.useState)(() => Date.now());
  return (
    (0, n.useEffect)(() => {
      if (!e) return;
      r(Date.now());
      let t = setInterval(() => r(Date.now()), 1e3);
      return () => clearInterval(t);
    }, [e]),
    t
  );
}
var d = `(hover: none) and (pointer: coarse)`;
function f() {
  let [e, t] = (0, n.useState)(!1);
  return (
    (0, n.useEffect)(() => {
      if (typeof window > `u` || !window.matchMedia) return;
      let e = window.matchMedia(d),
        n = () => t(e.matches);
      return (
        n(),
        e.addEventListener?.(`change`, n),
        () => e.removeEventListener?.(`change`, n)
      );
    }, []),
    e
  );
}
var p = 32,
  m = 24,
  h = 40,
  g = 28,
  _ = 2,
  v = 5,
  y = 9,
  b = 21,
  x = 14,
  S = 2;
function C({
  steps: e,
  title: t,
  agent: a,
  expanded: o,
  onExpandedChange: s,
  onApprove: d,
  onDecline: _,
  labels: v,
  className: y,
}) {
  let b = { ...i, ...v },
    x = c(e),
    S = (0, n.useId)(),
    C = u(
      x.some((e) => e.state === `running` && typeof e.startedAt == `number`),
    ),
    T = f(),
    E = { row: T ? h : p, sub: T ? g : m },
    [D, k] = (0, n.useState)({}),
    A = (e) =>
      l(e).length
        ? o
          ? o.includes(e.id)
          : (D[e.id] ?? e.state === `running`)
        : !1,
    j = (e) => {
      let t = !A(e);
      (o || k((n) => ({ ...n, [e.id]: t })),
        s?.(x.filter((n) => (n.id === e.id ? t : A(n))).map((e) => e.id)));
    },
    M = (0, n.useRef)(null),
    [N, P] = (0, n.useState)(``);
  (0, n.useEffect)(() => {
    let e = M.current;
    if (((M.current = new Map(x.map((e) => [e.id, e.state]))), !e)) return;
    let t = [],
      n = [];
    for (let r of x) {
      let i = e.get(r.id);
      i !== void 0 &&
        i !== r.state &&
        ((r.state === `running` || i === `running`) && n.push(r.id),
        r.state === `done` && t.push(`${r.title}: ${b.done.toLowerCase()}`),
        r.state === `waiting` &&
          t.push(`${r.title}: ${b.waiting.toLowerCase()}`),
        r.state === `failed` && t.push(`${r.title}: ${b.failed.toLowerCase()}`),
        r.state === `declined` &&
          t.push(`${r.title}: ${b.declined.toLowerCase()}`));
    }
    (n.some((e) => D[e] !== void 0) &&
      k((e) =>
        Object.fromEntries(Object.entries(e).filter(([e]) => !n.includes(e))),
      ),
      t.length && P(t.join(`. `)));
  });
  let F = (e) => !!e && e.state !== `pending`,
    I = x.filter((e) => e.state === `done`).length;
  return (0, r.jsxs)(r.Fragment, {
    children: [
      (0, r.jsxs)(`div`, {
        className: [`ui-atrc`, y].filter(Boolean).join(` `),
        children: [
          t
            ? (0, r.jsxs)(`div`, {
                className: `ui-atrc__head`,
                children: [
                  (0, r.jsx)(`span`, {
                    className: `ui-atrc__task`,
                    dir: `auto`,
                    title: t,
                    children: t,
                  }),
                  a
                    ? (0, r.jsxs)(`span`, {
                        className: `ui-atrc__agent`,
                        title: a.name,
                        children: [
                          a.logo
                            ? (0, r.jsx)(`span`, {
                                className: `ui-atrc__logo`,
                                "aria-hidden": `true`,
                                children: a.logo,
                              })
                            : null,
                          (0, r.jsx)(`span`, {
                            className: `ui-atrc__agent-name`,
                            dir: `auto`,
                            children: a.name,
                          }),
                        ],
                      })
                    : null,
                  (0, r.jsxs)(`span`, {
                    className: `ui-atrc__count`,
                    "aria-label": `${I} of ${x.length} steps done`,
                    children: [I, `/`, x.length],
                  }),
                ],
              })
            : null,
          x.length
            ? null
            : (0, r.jsx)(`p`, {
                className: `ui-atrc__empty`,
                children: b.empty,
              }),
          (0, r.jsx)(`ol`, {
            className: `ui-atrc__list`,
            "aria-label": t || b.title,
            hidden: !x.length,
            children: x.map((e, t) => {
              let n = x[t - 1],
                i = x[t + 1],
                a = n ? (n.state === `done` && F(e) ? `on` : `off`) : void 0,
                o = i ? (e.state === `done` && F(i) ? `on` : `off`) : void 0;
              return (0, r.jsx)(
                w,
                {
                  step: e,
                  subs: l(e),
                  open: A(e),
                  linkIn: a,
                  linkOut: o,
                  afterBranch: !!n && A(n),
                  labels: b,
                  now: C,
                  geo: E,
                  panelId: `${S}-${t}`,
                  onToggle: () => j(e),
                  onApprove: d ? () => d(e) : void 0,
                  onDecline: _ ? () => _(e) : void 0,
                },
                e.id,
              );
            }),
          }),
          (0, r.jsx)(`span`, {
            className: `ui-atrc__sr`,
            role: `status`,
            "aria-live": `polite`,
            children: N,
          }),
        ],
      }),
    ],
  });
}
function w({
  step: e,
  subs: t,
  open: i,
  linkIn: s,
  linkOut: c,
  afterBranch: l,
  labels: u,
  now: d,
  geo: f,
  panelId: p,
  onToggle: m,
  onApprove: h,
  onDecline: g,
}) {
  let _ = a(e.duration),
    x = !!e.gate && (e.state === `pending` || e.state === `waiting`),
    S = e.status || u.running,
    C =
      e.state === `running` &&
      typeof e.startedAt == `number` &&
      Number.isFinite(e.startedAt)
        ? a(Math.max(0, d - e.startedAt))
        : ``,
    w =
      e.state === `running`
        ? S
        : e.state === `waiting`
          ? u.waiting
          : e.state === `failed`
            ? u.failed
            : e.state === `declined`
              ? u.declined
              : e.state === `done`
                ? u.done
                : x
                  ? u.approval
                  : u.pending,
    O = e.state === `running` ? t.findIndex((e) => e.state === `running`) : -1,
    [k, A] = (0, n.useState)(!1),
    j = t.length > 6,
    M = O >= 0 ? O : t.length - 1,
    N = j && !k ? Math.max(Math.min(t.length, M + 2), v) : t.length,
    P = j && !k ? N - v : 0,
    F = t.slice(P, N),
    I = t.length - N,
    L = O >= P && O < N ? O - P + +!!j : -1,
    R = e.title.trim() || u.untitled,
    z = (0, n.useRef)(null),
    B = (0, n.useRef)(!1),
    V = t.length > 0;
  (0, n.useLayoutEffect)(() => {
    B.current &&
      (document.activeElement === document.body || !document.activeElement) &&
      z.current?.focus();
  }, [V]);
  let H = { onFocus: () => (B.current = !0), onBlur: () => (B.current = !1) },
    U = e.state === `waiting` && !!(h || g) && !t.length,
    [W, G] = (0, n.useState)(!1),
    K = (0, n.useRef)(null),
    q = (0, n.useRef)(null);
  ((0, n.useEffect)(() => {
    U || G(!1);
  }, [U]),
    (0, n.useEffect)(() => {
      W &&
        K.current
          ?.querySelector(`[data-approve]`)
          ?.focus({ preventScroll: !0 });
    }, [W]));
  let J = (e) => {
      (G(!1), e?.());
    },
    Y =
      e.state === `running`
        ? (0, r.jsxs)(`span`, {
            className: `ui-atrc__live`,
            children: [
              (0, r.jsx)(`span`, {
                className: `ui-atrc__status`,
                dir: `auto`,
                title: S,
                children: S,
              }),
              C
                ? (0, r.jsx)(`span`, {
                    className: `ui-atrc__clock`,
                    dir: `auto`,
                    children: C,
                  })
                : null,
            ],
          })
        : e.state === `waiting` && U
          ? (0, r.jsxs)(`button`, {
              ref: q,
              type: `button`,
              className: `ui-atrc__badge ui-atrc__needs`,
              "aria-expanded": W,
              "aria-controls": `${p}-ask`,
              onClick: () => G((e) => !e),
              children: [
                u.waiting,
                (0, r.jsx)(`svg`, {
                  viewBox: `0 0 24 24`,
                  width: `10`,
                  height: `10`,
                  fill: `none`,
                  stroke: `currentColor`,
                  strokeWidth: `2.2`,
                  strokeLinecap: `round`,
                  strokeLinejoin: `round`,
                  "aria-hidden": `true`,
                  children: (0, r.jsx)(`path`, { d: `m6 9 6 6 6-6` }),
                }),
              ],
            })
          : e.state === `waiting`
            ? (0, r.jsx)(`span`, {
                className: `ui-atrc__badge`,
                dir: `auto`,
                title: u.waiting,
                children: u.waiting,
              })
            : x
              ? (0, r.jsx)(`span`, {
                  className: `ui-atrc__badge`,
                  dir: `auto`,
                  title: u.approval,
                  children: u.approval,
                })
              : e.state === `failed`
                ? (0, r.jsx)(`span`, {
                    className: `ui-atrc__fail`,
                    dir: `auto`,
                    children: u.failed,
                  })
                : e.state === `declined`
                  ? (0, r.jsx)(`span`, {
                      className: `ui-atrc__declined`,
                      dir: `auto`,
                      children: u.declined,
                    })
                  : e.state === `done` && _
                    ? (0, r.jsx)(`span`, {
                        className: `ui-atrc__time`,
                        dir: `auto`,
                        children: _,
                      })
                    : null,
    X = (0, r.jsxs)(r.Fragment, {
      children: [
        (0, r.jsx)(E, { state: e.state, gated: x }),
        e.tool
          ? (0, r.jsx)(`span`, {
              className: `ui-atrc__tool ui-atrc__logo`,
              title: e.tool.name,
              "aria-hidden": `true`,
              children: e.tool.logo,
            })
          : null,
        (0, r.jsx)(`span`, {
          className: `ui-atrc__title`,
          dir: `auto`,
          title: R,
          "data-untitled": e.title.trim() ? void 0 : ``,
          children: R,
        }),
        t.length ? (0, r.jsx)(D, {}) : null,
        (0, r.jsx)(
          `span`,
          { className: `ui-atrc__meta`, children: Y },
          `${e.state}-${x}`,
        ),
      ],
    }),
    Z = `${R}${e.tool ? ` (${e.tool.name})` : ``} – ${w}${e.state === `done` && _ ? `, ${_}` : ``}`;
  return (0, r.jsxs)(`li`, {
    className: `ui-atrc__step`,
    "data-state": e.state,
    "data-gate": x || void 0,
    "data-open": i || void 0,
    "data-in": s,
    "data-out": c,
    "data-after-branch": l || void 0,
    "aria-current": e.state === `running` ? `step` : void 0,
    children: [
      t.length
        ? (0, r.jsx)(`button`, {
            ref: (e) => void (z.current = e),
            type: `button`,
            className: `ui-atrc__row`,
            "aria-expanded": i,
            "aria-controls": p,
            "aria-label": Z,
            onClick: m,
            ...H,
            children: X,
          })
        : (0, r.jsx)(`div`, {
            ref: (e) => void (z.current = e),
            className: `ui-atrc__row`,
            role: `group`,
            "aria-label": Z,
            tabIndex: -1,
            ...H,
            children: X,
          }),
      U
        ? (0, r.jsx)(`div`, {
            ref: K,
            id: `${p}-ask`,
            className: `ui-atrc__ask`,
            "data-open": W || void 0,
            inert: !W || void 0,
            onKeyDown: (e) => {
              e.key === `Escape` &&
                (e.stopPropagation(), G(!1), q.current?.focus());
            },
            children: (0, r.jsxs)(`div`, {
              className: `ui-atrc__ask-in`,
              children: [
                e.ask
                  ? (0, r.jsx)(`p`, {
                      className: `ui-atrc__ask-text`,
                      dir: `auto`,
                      children: e.ask,
                    })
                  : null,
                (0, r.jsxs)(`div`, {
                  className: `ui-atrc__ask-actions`,
                  children: [
                    g
                      ? (0, r.jsx)(`button`, {
                          type: `button`,
                          className: `ui-atrc__ask-btn`,
                          onClick: () => J(g),
                          children: u.decline,
                        })
                      : null,
                    h
                      ? (0, r.jsx)(`button`, {
                          type: `button`,
                          className: `ui-atrc__ask-btn`,
                          "data-approve": ``,
                          onClick: () => J(h),
                          children: u.approve,
                        })
                      : null,
                  ],
                }),
              ],
            }),
          })
        : null,
      t.length
        ? (0, r.jsxs)(r.Fragment, {
            children: [
              (0, r.jsxs)(`span`, {
                className: `ui-atrc__wire`,
                "aria-hidden": `true`,
                children: [
                  (0, r.jsx)(`svg`, {
                    className: `ui-atrc__bend`,
                    viewBox: `0 0 28 14`,
                    width: `28`,
                    height: `14`,
                    children: (0, r.jsx)(`path`, {
                      d: `M${y} 0 C${y} 8 ${b} 6 ${b} 14`,
                    }),
                  }),
                  (0, r.jsx)(`span`, { className: `ui-atrc__spine` }),
                  (0, r.jsx)(`svg`, {
                    className: `ui-atrc__bend ui-atrc__bend--out`,
                    viewBox: `0 0 28 14`,
                    width: `28`,
                    height: `14`,
                    children: (0, r.jsx)(`path`, {
                      d: `M${b} 0 C${b} 8 ${y} 6 ${y} 14`,
                    }),
                  }),
                ],
              }),
              i && L >= 0 ? (0, r.jsx)(T, { index: L, geo: f }) : null,
              (0, r.jsx)(`div`, {
                className: `ui-atrc__subs`,
                id: p,
                "data-open": i || void 0,
                inert: !i || void 0,
                children: (0, r.jsxs)(`ul`, {
                  className: `ui-atrc__sublist`,
                  children: [
                    j
                      ? (0, r.jsx)(`li`, {
                          className: `ui-atrc__sub ui-atrc__sub--fold`,
                          children: (0, r.jsxs)(`button`, {
                            type: `button`,
                            className: `ui-atrc__fold`,
                            "aria-expanded": k,
                            onClick: () => A((e) => !e),
                            children: [
                              (0, r.jsx)(`span`, {
                                className: `ui-atrc__dot`,
                                "aria-hidden": `true`,
                              }),
                              k ? u.fewer : `+${P} ${u.earlier}`,
                            ],
                          }),
                        })
                      : null,
                    F.map((e, t) => {
                      let n = P + t,
                        i = e.state ?? `done`,
                        a = String(e.title ?? ``)
                          .replace(/\s+/g, ` `)
                          .trim();
                      return (0, r.jsxs)(
                        `li`,
                        {
                          className: `ui-atrc__sub`,
                          "data-state": i,
                          "aria-current": i === `running` ? `step` : void 0,
                          children: [
                            (0, r.jsx)(`span`, {
                              className: `ui-atrc__dot`,
                              "aria-hidden": `true`,
                            }),
                            (0, r.jsx)(`span`, {
                              className: `ui-atrc__subtitle`,
                              dir: `auto`,
                              title: a || u.untitled,
                              "data-untitled": a ? void 0 : ``,
                              children: a || u.untitled,
                            }),
                            e.detail
                              ? (0, r.jsx)(`span`, {
                                  className: `ui-atrc__detail`,
                                  dir: `auto`,
                                  title: e.detail,
                                  children: o(String(e.detail)),
                                })
                              : null,
                          ],
                        },
                        e.id ?? `${n}-${e.title}`,
                      );
                    }),
                    j && I > 0 && !k
                      ? (0, r.jsx)(`li`, {
                          className: `ui-atrc__sub ui-atrc__sub--fold`,
                          children: (0, r.jsxs)(`button`, {
                            type: `button`,
                            className: `ui-atrc__fold`,
                            "aria-expanded": !1,
                            onClick: () => A(!0),
                            children: [
                              (0, r.jsx)(`span`, {
                                className: `ui-atrc__dot`,
                                "aria-hidden": `true`,
                              }),
                              `+${I} ${u.more}`,
                            ],
                          }),
                        })
                      : null,
                  ],
                }),
              }),
            ],
          })
        : null,
    ],
  });
}
function T({ index: e, geo: t }) {
  let i = t.row / 2 - 8 + _ + t.sub / 2 + t.sub * e,
    a = `M${y} 0 C${y} 8 ${b} 6 ${b} 14 L${b} ${i}`,
    o = (0, n.useRef)(null),
    [s, c] = (0, n.useState)(() => Math.round(19 + (i - 14)));
  return (
    (0, n.useLayoutEffect)(() => {
      let e = o.current?.getTotalLength?.();
      e && Number.isFinite(e) && c(Math.ceil(e));
    }, [a]),
    (0, r.jsxs)(`svg`, {
      className: `ui-atrc__spark`,
      viewBox: `0 0 28 ${i + 2}`,
      width: `28`,
      height: i + 2,
      "aria-hidden": `true`,
      style: { "--len": s, "--tail": 28 },
      children: [
        (0, r.jsx)(`path`, { ref: o, d: a, className: `ui-atrc__probe` }),
        Array.from({ length: x }, (e, t) =>
          (0, r.jsx)(
            `path`,
            {
              d: a,
              className: `ui-atrc__slice`,
              style: {
                "--k": (x - t) * S,
                opacity: (t + 1) / x,
                strokeDasharray: `${S} 9999`,
              },
            },
            t,
          ),
        ),
      ],
    })
  );
}
function E({ state: e, gated: t }) {
  return e === `done`
    ? (0, r.jsx)(`span`, {
        className: `ui-atrc__mark`,
        "data-kind": `done`,
        "aria-hidden": `true`,
        children: (0, r.jsx)(`svg`, {
          viewBox: `0 0 16 16`,
          width: `16`,
          height: `16`,
          children: (0, r.jsx)(`path`, {
            d: `M5 8.3L7 10.2L11 6`,
            pathLength: 1,
          }),
        }),
      })
    : e === `declined`
      ? (0, r.jsx)(`span`, {
          className: `ui-atrc__mark`,
          "data-kind": `declined`,
          "aria-hidden": `true`,
          children: (0, r.jsx)(`svg`, {
            viewBox: `0 0 16 16`,
            width: `16`,
            height: `16`,
            children: (0, r.jsx)(`path`, { d: `M5.5 8h5` }),
          }),
        })
      : e === `failed`
        ? (0, r.jsx)(`span`, {
            className: `ui-atrc__mark`,
            "data-kind": `failed`,
            "aria-hidden": `true`,
            children: (0, r.jsx)(`svg`, {
              viewBox: `0 0 16 16`,
              width: `16`,
              height: `16`,
              children: (0, r.jsx)(`path`, { d: `M6 6L10 10M10 6L6 10` }),
            }),
          })
        : e === `running`
          ? (0, r.jsx)(`span`, {
              className: `ui-atrc__mark`,
              "data-kind": `running`,
              "aria-hidden": `true`,
              children: (0, r.jsxs)(`svg`, {
                viewBox: `0 0 16 16`,
                width: `16`,
                height: `16`,
                children: [
                  (0, r.jsx)(`circle`, {
                    className: `ui-atrc__track`,
                    cx: `8`,
                    cy: `8`,
                    r: `6.25`,
                  }),
                  (0, r.jsx)(`circle`, {
                    className: `ui-atrc__arc`,
                    cx: `8`,
                    cy: `8`,
                    r: `6.25`,
                    pathLength: 40,
                  }),
                ],
              }),
            })
          : t && e === `waiting`
            ? (0, r.jsx)(`span`, {
                className: `ui-atrc__mark`,
                "data-kind": `waiting`,
                "aria-hidden": `true`,
                children: (0, r.jsx)(`svg`, {
                  viewBox: `0 0 16 16`,
                  width: `16`,
                  height: `16`,
                  children: (0, r.jsx)(`path`, {
                    d: `M6.4 5.6v4.8M9.6 5.6v4.8`,
                  }),
                }),
              })
            : t
              ? (0, r.jsx)(`span`, {
                  className: `ui-atrc__mark`,
                  "data-kind": `gate`,
                  "aria-hidden": `true`,
                  children: (0, r.jsx)(`svg`, {
                    viewBox: `0 0 16 16`,
                    width: `16`,
                    height: `16`,
                    children: (0, r.jsx)(`circle`, {
                      cx: `8`,
                      cy: `8`,
                      r: `6.25`,
                    }),
                  }),
                })
              : (0, r.jsx)(`span`, {
                  className: `ui-atrc__mark`,
                  "data-kind": e,
                  "aria-hidden": `true`,
                });
}
var D = () =>
    (0, r.jsx)(`svg`, {
      className: `ui-atrc__chev`,
      viewBox: `0 0 24 24`,
      width: `12`,
      height: `12`,
      fill: `none`,
      stroke: `currentColor`,
      strokeWidth: `1.8`,
      strokeLinecap: `round`,
      strokeLinejoin: `round`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `M18 9C18 9 13.58 15 12 15C10.42 15 6 9 6 9`,
      }),
    }),
  O = "",
  k = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 1200 1200`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        fill: `#D97757`,
        d: `M 233.959793 800.214905 L 468.644287 668.536987 L 472.590637 657.100647 L 468.644287 650.738403 L 457.208069 650.738403 L 417.986633 648.322144 L 283.892639 644.69812 L 167.597321 639.865845 L 54.926208 633.825623 L 26.577238 627.785339 L 3.3e-05 592.751709 L 2.73832 575.27533 L 26.577238 559.248352 L 60.724873 562.228149 L 136.187973 567.382629 L 249.422867 575.194763 L 331.570496 580.026978 L 453.261841 592.671082 L 472.590637 592.671082 L 475.328857 584.859009 L 468.724915 580.026978 L 463.570557 575.194763 L 346.389313 495.785217 L 219.543671 411.865906 L 153.100723 363.543762 L 117.181267 339.060425 L 99.060455 316.107361 L 91.248367 266.01355 L 123.865784 230.093994 L 167.677887 233.073853 L 178.872513 236.053772 L 223.248367 270.201477 L 318.040283 343.570496 L 441.825592 434.738342 L 459.946411 449.798706 L 467.194672 444.64447 L 468.080597 441.020203 L 459.946411 427.409485 L 392.617493 305.718323 L 320.778564 181.932983 L 288.80542 130.630859 L 280.348999 99.865845 C 277.369171 87.221436 275.194641 76.590698 275.194641 63.624268 L 312.322174 13.20813 L 332.8591 6.604126 L 382.389313 13.20813 L 403.248352 31.328979 L 434.013519 101.71814 L 483.865753 212.537048 L 561.181274 363.221497 L 583.812134 407.919434 L 595.892639 449.315491 L 600.40271 461.959839 L 608.214783 461.959839 L 608.214783 454.711609 L 614.577271 369.825623 L 626.335632 265.61084 L 637.771851 131.516846 L 641.718201 93.745117 L 660.402832 48.483276 L 697.530334 24.000122 L 726.52356 37.852417 L 750.362549 72 L 747.060486 94.067139 L 732.886047 186.201416 L 705.100708 330.52356 L 686.979919 427.167847 L 697.530334 427.167847 L 709.61084 415.087341 L 758.496704 350.174561 L 840.644348 247.490051 L 876.885925 206.738342 L 919.167847 161.71814 L 946.308838 140.29541 L 997.61084 140.29541 L 1035.38269 196.429626 L 1018.469849 254.416199 L 965.637634 321.422852 L 921.825562 378.201538 L 859.006714 462.765259 L 819.785278 530.41626 L 823.409424 535.812073 L 832.75177 534.92627 L 974.657776 504.724915 L 1051.328979 490.872559 L 1142.818848 475.167786 L 1184.214844 494.496582 L 1188.724854 514.147644 L 1172.456421 554.335693 L 1074.604126 578.496765 L 959.838989 601.449829 L 788.939636 641.879272 L 786.845764 643.409485 L 789.261841 646.389343 L 866.255127 653.637634 L 899.194702 655.409424 L 979.812134 655.409424 L 1129.932861 666.604187 L 1169.154419 692.537109 L 1192.671265 724.268677 L 1188.724854 748.429688 L 1128.322144 779.194641 L 1046.818848 759.865845 L 856.590759 714.604126 L 791.355774 698.335754 L 782.335693 698.335754 L 782.335693 703.731567 L 836.69812 756.885986 L 936.322205 846.845581 L 1061.073975 962.81897 L 1067.436279 991.490112 L 1051.409424 1014.120911 L 1034.496704 1011.704712 L 924.885986 929.234924 L 882.604126 892.107544 L 786.845764 811.48999 L 780.483276 811.48999 L 780.483276 819.946289 L 802.550415 852.241699 L 919.087341 1027.409424 L 925.127625 1081.127686 L 916.671204 1098.604126 L 886.469849 1109.154419 L 853.288696 1103.114136 L 785.073914 1007.355835 L 714.684631 899.516785 L 657.906067 802.872498 L 650.979858 806.81897 L 617.476624 1167.704834 L 601.771851 1186.147705 L 565.530212 1200 L 535.328857 1177.046997 L 519.302124 1139.919556 L 535.328857 1066.550537 L 554.657776 970.792053 L 570.362488 894.68457 L 584.536926 800.134277 L 592.993347 768.724976 L 592.429626 766.630859 L 585.503479 767.516968 L 514.22821 865.369263 L 405.825531 1011.865906 L 320.053711 1103.677979 L 299.516815 1111.812256 L 263.919525 1093.369263 L 267.221497 1060.429688 L 287.114136 1031.114136 L 405.825531 880.107361 L 477.422913 786.52356 L 523.651062 732.483276 L 523.328918 724.671265 L 520.590698 724.671265 L 205.288605 929.395935 L 149.154434 936.644409 L 124.993355 914.01355 L 127.973183 876.885986 L 139.409409 864.80542 L 234.201385 799.570435 L 233.879227 799.8927 Z`,
      }),
    }),
  A = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `currentColor`,
      "aria-hidden": `true`,
      style: { color: `var(--ui-atrc-strong, #000)` },
      children: (0, r.jsx)(`path`, {
        d: `M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12`,
      }),
    }),
  j = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `currentColor`,
      "aria-hidden": `true`,
      style: { color: `var(--ui-atrc-strong, #000)` },
      children: (0, r.jsx)(`path`, {
        d: `M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z`,
      }),
    }),
  M = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `currentColor`,
      "aria-hidden": `true`,
      style: { color: `var(--ui-atrc-strong, #000)` },
      children: (0, r.jsx)(`path`, { d: `M24 22.525H0l12-21.05 12 21.05z` }),
    }),
  N = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `#5E6AD2`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `M2.886 4.18A11.982 11.982 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556c-.524.33-1.075.62-1.65.866L.951 7.277c.247-.575.537-1.126.866-1.65ZM.322 9.163l14.515 14.515c-.71.172-1.443.282-2.195.322L0 11.358a12 12 0 0 1 .322-2.195Zm-.17 4.862 9.823 9.824a12.02 12.02 0 0 1-9.824-9.824Z`,
      }),
    }),
  P = (e, t, n = {}) => ({ id: e, title: t, state: `pending`, ...n }),
  F = P(`read`, `Read the bug report`, {
    state: `done`,
    duration: 8e3,
    tool: { logo: (0, r.jsx)(N, {}), name: `Linear` },
  }),
  I = P(`repro`, `Reproduce the crash`, {
    state: `done`,
    duration: 34e3,
    tool: { logo: (0, r.jsx)(M, {}), name: `Vercel` },
  }),
  L = [
    [`Found the empty-cart case`, `cart.ts:142`],
    [`Added a guard and 2 tests`, `+18 −3`],
    [`Running the test suite`, `182/214`],
    [`All tests pass`, `214/214`],
  ],
  R = (e, t = !1) =>
    P(`patch`, `Patch the checkout form`, {
      tool: { logo: (0, r.jsx)(A, {}), name: `GitHub` },
      state: t ? `done` : `running`,
      status: e === 3 ? `Testing` : `Editing`,
      duration: t ? 52e3 : void 0,
      substeps: L.slice(0, e).map(([n, r], i) => ({
        id: `p${i}`,
        title: n,
        detail: r,
        state: t || i < e - 1 ? `done` : `running`,
      })),
    }),
  z = [
    [`Added a 2.4.1 entry`, `CHANGELOG.md`],
    [`Linked issue #318`, ``],
  ],
  B = (e, t = !1) =>
    e === 0
      ? P(`notes`, `Write the release note`, {
          tool: { logo: (0, r.jsx)(j, {}), name: `Notion` },
        })
      : P(`notes`, `Write the release note`, {
          tool: { logo: (0, r.jsx)(j, {}), name: `Notion` },
          state: t ? `done` : `running`,
          status: `Writing`,
          duration: t ? 11e3 : void 0,
          substeps: z
            .slice(0, e)
            .map(([n, r], i) => ({
              id: `n${i}`,
              title: n,
              detail: r || void 0,
              state: t || i < e - 1 ? `done` : `running`,
            })),
        }),
  V = `Open PR #482 “Fix crash on empty cart” against main – 3 files, 214 tests passing`,
  H = (e = !1) =>
    P(`pr`, `Open a pull request`, {
      gate: !0,
      state: e ? `waiting` : `pending`,
      ask: V,
      tool: { logo: (0, r.jsx)(A, {}), name: `GitHub` },
    }),
  U = P(`pr`, `Open a pull request`, {
    state: `running`,
    status: `Opening`,
    tool: { logo: (0, r.jsx)(A, {}), name: `GitHub` },
  }),
  W = P(`pr`, `Open a pull request`, {
    state: `done`,
    duration: 6e3,
    tool: { logo: (0, r.jsx)(A, {}), name: `GitHub` },
  }),
  G = P(`pr`, `Open a pull request`, {
    state: `declined`,
    tool: { logo: (0, r.jsx)(A, {}), name: `GitHub` },
  }),
  K = [F, I, R(4, !0), B(2, !0)],
  q = [
    [[F, I, R(2), B(0), H()], 5200],
    [[F, I, R(3), B(0), H()], 7400],
    [[F, I, R(4), B(0), H()], 2600],
    [[F, I, R(4, !0), B(1), H()], 5e3],
    [[F, I, R(4, !0), B(2), H()], 5e3],
    [[F, I, R(4, !0), B(2, !0), H(!0)], 14e3],
  ];
function J(e) {
  let t = (0, n.useRef)(new Map()),
    r = e.filter((e) => e.state === `running`).map((e) => e.id);
  for (let e of r)
    t.current.has(e) ||
      t.current.set(e, Date.now() - (e === `patch` ? 21e3 : 0));
  return e.map((e) =>
    e.state === `running` ? { ...e, startedAt: t.current.get(e.id) } : e,
  );
}
function Y() {
  let [e, t] = (0, n.useState)(0),
    [i, a] = (0, n.useState)(0),
    [o, s] = (0, n.useState)(null),
    c = () =>
      (0, n.startTransition)(() => {
        (s(null), t(0), a((e) => e + 1));
      });
  ((0, n.useEffect)(() => {
    if (o) return;
    let r = setTimeout(
      () =>
        (0, n.startTransition)(() => {
          (t((e) => (e + 1) % q.length), e === q.length - 1 && a((e) => e + 1));
        }),
      q[e][1],
    );
    return () => clearTimeout(r);
  }, [e, o]),
    (0, n.useEffect)(() => {
      if (!o) return;
      let e = setTimeout(
        () => (o === `approved` ? s(`opened`) : c()),
        o === `approved` ? 2600 : 4200,
      );
      return () => clearTimeout(e);
    }, [o]));
  let l =
    o === `approved`
      ? [...K, U]
      : o === `opened`
        ? [...K, W]
        : o === `declined`
          ? [...K, G]
          : q[e][0];
  return (0, r.jsx)(`div`, {
    className: `atr-demo`,
    children: (0, r.jsx)(
      X,
      {
        steps: l,
        onApprove: () => s(`approved`),
        onDecline: () => s(`declined`),
      },
      i,
    ),
  });
}
function X({ steps: e, onApprove: t, onDecline: n }) {
  return (0, r.jsx)(C, {
    title: `Fix the checkout crash`,
    agent: { name: `Claude Code`, logo: (0, r.jsx)(k, {}) },
    steps: J(e),
    onApprove: t,
    onDecline: n,
  });
}
export const AgentTrailDemo = Y;
export default AgentTrailDemo;
