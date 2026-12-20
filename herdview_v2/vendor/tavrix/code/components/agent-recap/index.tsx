// @ts-nocheck
"use client";
// Reconstructed from the public upstream demo bundle for agent-recap.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

const n = React,
  r = JSXRuntime,
  i = (e) =>
    e instanceof Date
      ? e.getTime()
      : typeof e == `number`
        ? e
        : new Date(e).getTime(),
  a = (e, t) => {
    let n = Math.max(0, Math.round((t - e) / 6e4)),
      r = Math.floor(n / 60);
    return r ? `${r}h ${n % 60 ? `${n % 60}m` : ``}`.trim() : `${n}m`;
  },
  o = {
    needs: `Nothing needs you`,
    failed: `Nothing failed`,
    done: `Nothing done yet`,
  },
  s = [
    { kind: `needs`, label: `Needs you` },
    { kind: `failed`, label: `Failed` },
    { kind: `done`, label: `Done` },
  ],
  c = 1e3,
  l = 100,
  u = 120,
  d = 0.022,
  f = (e) =>
    e.kind === `done` ? 0.7 + Math.log10((e.count ?? 1) + 1) * 0.45 : 1.05;
function p(e) {
  let t = (t) =>
      e.reduce(
        (e, n) => e + n.w * Math.exp(-((t - n.t) ** 2) / (2 * d * d)),
        0,
      ) + 0.04,
    n = Array.from({ length: 121 }, (e, n) => t(n / u)),
    r = Math.max(...n, 0.2),
    i = (e) => 98 - (e / r) * 84,
    a = n.map((e, t) => [(t / u) * c, i(e)]),
    o = `M ${a[0][0]} ${a[0][1]}`;
  for (let e = 0; e < a.length - 1; e++) {
    let t = a[Math.max(0, e - 1)],
      [n, r] = a[e],
      [i, s] = a[e + 1],
      c = a[Math.min(a.length - 1, e + 2)];
    o += ` C ${n + (i - t[0]) / 6} ${r + (s - t[1]) / 6}, ${i - (c[0] - n) / 6} ${s - (c[1] - r) / 6}, ${i} ${s}`;
  }
  return {
    line: o,
    area: `${o} L ${c} ${l} L 0 ${l} Z`,
    yAt: (e) => i(t(e)) / l,
  };
}
function m({
  events: e,
  since: t,
  until: u,
  title: d = `While you were away`,
  onAction: m,
  onUndo: te,
  onRedo: ne,
  limit: _ = 3,
  board: v = !0,
  replay: y = 1800,
  locale: b,
  onHover: x,
  className: S,
}) {
  let C = `ui-rcp` + (0, n.useId)().replace(/[^a-zA-Z0-9_-]/g, ``),
    w = i(t),
    [re] = (0, n.useState)(() => Date.now()),
    T = u === void 0 ? re : i(u),
    E = Math.max(1, T - w),
    D = (0, n.useMemo)(
      () => new Intl.DateTimeFormat(b, { hour: `numeric`, minute: `2-digit` }),
      [b],
    ),
    O = (0, n.useMemo)(
      () =>
        e
          .filter((e) => Number.isFinite(i(e.at)))
          .map((e) => ({ e, t: Math.min(1, Math.max(0, (i(e.at) - w) / E)) }))
          .sort((e, t) => e.t - t.t),
      [e, w, E],
    ),
    k = (0, n.useMemo)(() => p(O.map(({ e, t }) => ({ t, w: f(e) }))), [O]),
    [A, j] = (0, n.useState)(y > 0 ? 0 : 1);
  (0, n.useEffect)(() => {
    if (y <= 0 || window.matchMedia(`(prefers-reduced-motion: reduce)`).matches)
      return j(1);
    let e = 0,
      t = performance.now(),
      n = (r) => {
        let i = Math.min(1, (r - t) / y);
        (j(1 - (1 - i) ** 3), i < 1 && (e = requestAnimationFrame(n)));
      };
    e = requestAnimationFrame(n);
    let r = window.setTimeout(() => j(1), y + 150);
    return () => {
      (cancelAnimationFrame(e), window.clearTimeout(r));
    };
  }, [y]);
  let [M, N] = (0, n.useState)({}),
    [P, F] = (0, n.useState)(null),
    I = (0, n.useRef)(x);
  ((I.current = x),
    (0, n.useEffect)(() => {
      I.current?.(P ? (e.find((e) => e.id === P) ?? null) : null);
    }, [P]));
  let [L, R] = (0, n.useState)(null),
    z = (e) => M[e] ?? `open`,
    B = (e, t) => N((n) => ({ ...n, [e]: t })),
    V = (0, n.useRef)(null),
    H = (0, n.useRef)(!1),
    U = (0, n.useRef)(null),
    [ie, W] = (0, n.useState)(``),
    G = (e, t, n, r) => {
      ((U.current = H.current ? { id: e.id, to: n } : null), B(e.id, t), W(r));
    };
  (0, n.useEffect)(() => {
    let e = U.current,
      t = V.current;
    if (!e || !t) return;
    let n = t.querySelector(
      `[data-card-id="${CSS.escape(e.id)}"] [data-focus="${e.to}"]`,
    );
    if (!n) return;
    U.current = null;
    let r = document.activeElement;
    (!r || r === document.body || t.contains(r)) && n.focus();
  });
  let K = (e) => (e.kind === `failed` ? `Retry` : (e.action ?? `Approve`)),
    q = (e) => (e.kind === `failed` ? `Fixed` : (e.doneLabel ?? `Done`)),
    J = (e, t) => {
      if (t === `review`) return void m?.(e, `review`);
      let n = m?.(e, `primary`);
      n && typeof n.then == `function`
        ? ((U.current = null),
          B(e.id, `working`),
          W(`${e.kind === `failed` ? `Retrying` : `Working on`}: ${e.title}`),
          n.then(
            () => G(e, `resolved`, `undo`, `${q(e)}: ${e.title}`),
            () => G(e, `open`, `main`, `Didn't work: ${e.title}`),
          ))
        : G(e, `resolved`, `undo`, `${q(e)}: ${e.title}`);
    },
    Y = (e) => {
      (G(
        e,
        e.kind === `done` ? `undone` : `open`,
        e.kind === `done` ? `redo` : `main`,
        `Undone: ${e.title}`,
      ),
        te?.(e));
    },
    ae = (e) => {
      (G(e, `open`, `undo`, `Redone: ${e.title}`), ne?.(e));
    },
    X = (e) => e <= A + 1e-4,
    Z = O.filter((e) => X(e.t)),
    Q = (e) =>
      Z.filter((t) => t.e.kind === e && z(t.e.id) !== `resolved`).length,
    oe = {
      done: Z.filter(
        (e) =>
          (e.e.kind === `done` && z(e.e.id) !== `undone`) ||
          z(e.e.id) === `resolved`,
      ).length,
      needs: Q(`needs`),
      failed: Q(`failed`),
    },
    $ = P ? O.find((e) => e.e.id === P) : void 0,
    se = (0, n.useMemo)(() => {
      let e = [],
        t = new Date(w);
      for (
        t.setMinutes(0, 0, 0), t.setHours(t.getHours() + 1);
        t.getTime() < T;
        t.setHours(t.getHours() + 1)
      )
        e.push((t.getTime() - w) / E);
      return e;
    }, [w, T, E]);
  return (0, r.jsxs)(`section`, {
    ref: V,
    onKeyDownCapture: () => (H.current = !0),
    onPointerDownCapture: () => (H.current = !1),
    className: [`ui-rcp`, S].filter(Boolean).join(` `),
    style: { "--ui-rcp-limit": _ },
    "aria-label": d,
    children: [
      (0, r.jsx)(`p`, {
        className: `ui-rcp__sr`,
        "aria-live": `polite`,
        children: ie,
      }),
      (0, r.jsxs)(`header`, {
        className: `ui-rcp__head`,
        children: [
          (0, r.jsxs)(`div`, {
            children: [
              (0, r.jsx)(`h2`, { className: `ui-rcp__title`, children: d }),
              (0, r.jsxs)(`p`, {
                className: `ui-rcp__since`,
                children: [
                  `Since `,
                  D.format(w),
                  (0, r.jsx)(`span`, {
                    className: `ui-rcp__pill`,
                    children: a(w, T),
                  }),
                ],
              }),
            ],
          }),
          (0, r.jsx)(`ul`, {
            className: `ui-rcp__counts`,
            "aria-label": `Summary`,
            children: [`done`, `needs`, `failed`].map((e) =>
              (0, r.jsxs)(
                `li`,
                {
                  "data-kind": e,
                  children: [
                    (0, r.jsx)(h, { kind: e }),
                    (0, r.jsx)(`b`, { children: oe[e] }),
                    ` `,
                    e === `needs` ? `need you` : e,
                  ],
                },
                e,
              ),
            ),
          }),
        ],
      }),
      (0, r.jsxs)(`div`, {
        className: `ui-rcp__chart`,
        "aria-hidden": `true`,
        onPointerMove: (e) => {
          let t = e.currentTarget.getBoundingClientRect(),
            n = Math.min(1, Math.max(0, (e.clientX - t.left) / t.width)),
            r = O.reduce(
              (e, { e: t, t: r }) =>
                Math.abs(r - n) < 0.025 &&
                (!e || Math.abs(r - n) < Math.abs(e.t - n))
                  ? { id: t.id, t: r }
                  : e,
              null,
            );
          (R(r ? r.t : n), F(r ? r.id : null));
        },
        onPointerLeave: () => {
          (R(null), F(null));
        },
        children: [
          (0, r.jsxs)(`svg`, {
            viewBox: `0 0 ${c} ${l}`,
            preserveAspectRatio: `none`,
            children: [
              (0, r.jsxs)(`defs`, {
                children: [
                  (0, r.jsxs)(`linearGradient`, {
                    id: `${C}-fade`,
                    x1: `0`,
                    y1: `0`,
                    x2: `0`,
                    y2: `1`,
                    children: [
                      (0, r.jsx)(`stop`, {
                        offset: `0`,
                        stopColor: `var(--ui-rcp-area)`,
                        stopOpacity: `1`,
                      }),
                      (0, r.jsx)(`stop`, {
                        offset: `1`,
                        stopColor: `var(--ui-rcp-area)`,
                        stopOpacity: `0`,
                      }),
                    ],
                  }),
                  (0, r.jsx)(`clipPath`, {
                    id: `${C}-clip`,
                    children: (0, r.jsx)(`rect`, {
                      x: `0`,
                      y: `0`,
                      width: A * c,
                      height: l,
                    }),
                  }),
                ],
              }),
              (0, r.jsxs)(`g`, {
                className: `ui-rcp__grid`,
                children: [
                  [0.25, 0.5, 0.75].map((e) =>
                    (0, r.jsx)(
                      `line`,
                      {
                        x1: `0`,
                        x2: c,
                        y1: e * l,
                        y2: e * l,
                        vectorEffect: `non-scaling-stroke`,
                      },
                      e,
                    ),
                  ),
                  se.map((e) =>
                    (0, r.jsx)(
                      `line`,
                      {
                        x1: e * c,
                        x2: e * c,
                        y1: `0`,
                        y2: l,
                        vectorEffect: `non-scaling-stroke`,
                      },
                      e,
                    ),
                  ),
                ],
              }),
              (0, r.jsxs)(`g`, {
                clipPath: `url(#${C}-clip)`,
                children: [
                  (0, r.jsx)(`path`, {
                    className: `ui-rcp__area`,
                    d: k.area,
                    fill: `url(#${C}-fade)`,
                  }),
                  (0, r.jsx)(`path`, {
                    className: `ui-rcp__line`,
                    d: k.line,
                    vectorEffect: `non-scaling-stroke`,
                  }),
                ],
              }),
            ],
          }),
          (0, r.jsx)(`span`, { className: `ui-rcp__frame` }),
          L !== null &&
            (0, r.jsx)(`span`, {
              className: `ui-rcp__cursor`,
              style: { left: `${L * 100}%` },
            }),
          O.map(({ e, t }, n) =>
            (0, r.jsx)(
              `span`,
              {
                className: `ui-rcp__dot`,
                "data-kind": z(e.id) === `resolved` ? `done` : e.kind,
                "data-on": X(t) || void 0,
                "data-hot": P === e.id || void 0,
                style: { left: `${t * 100}%`, top: `${k.yAt(t) * 100}%` },
                onPointerEnter: () => F(e.id),
                onPointerLeave: () => F(null),
              },
              `${e.id}:${n}`,
            ),
          ),
          $ &&
            (0, r.jsxs)(`span`, {
              className: `ui-rcp__tip`,
              style: { left: `${$.t * 100}%`, top: `${k.yAt($.t) * 100}%` },
              "data-edge": $.t < 0.15 ? `start` : $.t > 0.85 ? `end` : void 0,
              children: [D.format(i($.e.at)), ` · `, $.e.title],
            }),
        ],
      }),
      (0, r.jsxs)(`div`, {
        className: `ui-rcp__ends`,
        "aria-hidden": `true`,
        children: [
          (0, r.jsx)(`span`, { children: D.format(w) }),
          (0, r.jsx)(`span`, { children: D.format(T) }),
        ],
      }),
      v &&
        (0, r.jsx)(`div`, {
          className: `ui-rcp__board`,
          children: s.map(({ kind: e, label: t }) => {
            let n = O.filter((t) => t.e.kind === e),
              a = n.slice(0, _),
              s = n.filter(
                (e) => ![`resolved`, `undone`].includes(z(e.e.id)),
              ).length;
            return (0, r.jsxs)(
              `div`,
              {
                className: `ui-rcp__lane`,
                "data-kind": e,
                children: [
                  (0, r.jsxs)(`h3`, {
                    className: `ui-rcp__lane-head`,
                    children: [
                      (0, r.jsxs)(`span`, {
                        children: [(0, r.jsx)(h, { kind: e }), t],
                      }),
                      (0, r.jsx)(`span`, {
                        className: `ui-rcp__lane-n`,
                        title:
                          n.length > a.length
                            ? `Showing ${a.length} of ${n.length}`
                            : void 0,
                        children: s,
                      }),
                    ],
                  }),
                  (0, r.jsxs)(`ul`, {
                    className: `ui-rcp__cards`,
                    children: [
                      a.length === 0 &&
                        (0, r.jsx)(`li`, {
                          className: `ui-rcp__empty`,
                          children: o[e],
                        }),
                      a.map(({ e: t, t: n }, a) => {
                        let o = z(t.id);
                        return (0, r.jsxs)(
                          `li`,
                          {
                            className: `ui-rcp__card`,
                            "data-card-id": t.id,
                            onFocus: () => F(t.id),
                            onBlur: (e) =>
                              !e.currentTarget.contains(e.relatedTarget) &&
                              F(null),
                            "data-kind": e,
                            "data-state": o,
                            "data-seen": X(n) || void 0,
                            "data-hot": P === t.id || void 0,
                            onPointerEnter: () => F(t.id),
                            onPointerLeave: () => F(null),
                            children: [
                              (0, r.jsxs)(`span`, {
                                className: `ui-rcp__card-top`,
                                children: [
                                  (0, r.jsx)(`span`, {
                                    className: `ui-rcp__mark`,
                                    "aria-hidden": `true`,
                                    children:
                                      o === `resolved`
                                        ? (0, r.jsx)(g, {})
                                        : (t.logo ??
                                          Array.from(
                                            t.title.trim(),
                                          )[0]?.toUpperCase()),
                                  }),
                                  (0, r.jsx)(`span`, {
                                    className: `ui-rcp__card-title`,
                                    title: t.title,
                                    children: t.title,
                                  }),
                                ],
                              }),
                              (0, r.jsxs)(`span`, {
                                className: `ui-rcp__card-meta`,
                                children: [
                                  (0, r.jsx)(`span`, {
                                    className: `ui-rcp__detail`,
                                    title: t.detail,
                                    children: t.detail,
                                  }),
                                  e === `done` &&
                                    t.count !== void 0 &&
                                    (0, r.jsx)(`span`, {
                                      className: `ui-rcp__tag`,
                                      title:
                                        t.count >= 1e4
                                          ? t.count.toLocaleString(b)
                                          : void 0,
                                      children: new Intl.NumberFormat(
                                        b,
                                        t.count >= 1e4
                                          ? {
                                              notation: `compact`,
                                              maximumFractionDigits: 1,
                                            }
                                          : {},
                                      ).format(t.count),
                                    }),
                                  (0, r.jsx)(`time`, {
                                    className: `ui-rcp__time`,
                                    dateTime: new Date(i(t.at)).toISOString(),
                                    children: D.format(i(t.at)),
                                  }),
                                ],
                              }),
                              e === `done`
                                ? (0, r.jsxs)(`span`, {
                                    className: `ui-rcp__card-foot`,
                                    children: [
                                      (0, r.jsx)(`span`, {
                                        className: `ui-rcp__status`,
                                        children: (0, r.jsx)(`span`, {
                                          className: `ui-rcp__state`,
                                          "data-off": o === `undone` || void 0,
                                          children:
                                            o === `undone` ? `Undone` : `Done`,
                                        }),
                                      }),
                                      (0, r.jsx)(`button`, {
                                        type: `button`,
                                        className: `ui-rcp__btn`,
                                        "data-focus":
                                          o === `undone` ? `redo` : `undo`,
                                        "aria-label": `${o === `undone` ? `Redo` : `Undo`}: ${t.title}`,
                                        onClick: () =>
                                          o === `undone` ? ae(t) : Y(t),
                                        children:
                                          o === `undone` ? `Redo` : `Undo`,
                                      }),
                                    ],
                                  })
                                : (0, r.jsx)(`span`, {
                                    className: `ui-rcp__card-foot`,
                                    children:
                                      o === `resolved`
                                        ? (0, r.jsxs)(r.Fragment, {
                                            children: [
                                              (0, r.jsx)(`span`, {
                                                className: `ui-rcp__status`,
                                                children: (0, r.jsx)(`span`, {
                                                  className: `ui-rcp__state`,
                                                  children: q(t),
                                                }),
                                              }),
                                              (0, r.jsx)(`button`, {
                                                type: `button`,
                                                className: `ui-rcp__btn`,
                                                "data-focus": `undo`,
                                                "aria-label": `Undo: ${t.title}`,
                                                onClick: () => Y(t),
                                                children: `Undo`,
                                              }),
                                            ],
                                          })
                                        : (0, r.jsxs)(r.Fragment, {
                                            children: [
                                              (0, r.jsx)(`span`, {
                                                className: `ui-rcp__status`,
                                                "data-working":
                                                  o === `working` || void 0,
                                                children:
                                                  o === `working`
                                                    ? e === `failed`
                                                      ? `Retrying…`
                                                      : `Working…`
                                                    : ``,
                                              }),
                                              e === `needs` &&
                                                (0, r.jsx)(`button`, {
                                                  type: `button`,
                                                  className: `ui-rcp__btn`,
                                                  disabled: o === `working`,
                                                  "aria-label": `Review: ${t.title}`,
                                                  onClick: () => J(t, `review`),
                                                  children: `Review`,
                                                }),
                                              (0, r.jsxs)(`button`, {
                                                type: `button`,
                                                className: `ui-rcp__btn ui-rcp__btn--main`,
                                                "data-focus": `main`,
                                                disabled: o === `working`,
                                                "aria-label": `${K(t)}: ${t.title}`,
                                                onClick: () => J(t, `primary`),
                                                children: [
                                                  o === `working` &&
                                                    (0, r.jsx)(`span`, {
                                                      className: `ui-rcp__spin`,
                                                      "aria-hidden": `true`,
                                                    }),
                                                  (0, r.jsx)(`span`, {
                                                    className: `ui-rcp__btn-label`,
                                                    children: K(t),
                                                  }),
                                                ],
                                              }),
                                            ],
                                          }),
                                  }),
                            ],
                          },
                          `${t.id}:${a}`,
                        );
                      }),
                    ],
                  }),
                ],
              },
              e,
            );
          }),
        }),
    ],
  });
}
function h({ kind: e }) {
  return (0, r.jsxs)(`svg`, {
    className: `ui-rcp__kind`,
    "data-kind": e,
    viewBox: `0 0 16 16`,
    fill: `none`,
    stroke: `currentColor`,
    strokeWidth: `1.4`,
    strokeLinecap: `round`,
    strokeLinejoin: `round`,
    "aria-hidden": `true`,
    children: [
      e === `needs` &&
        (0, r.jsxs)(r.Fragment, {
          children: [
            (0, r.jsx)(`circle`, { cx: `8`, cy: `5.25`, r: `2.5` }),
            (0, r.jsx)(`path`, {
              d: `M3.25 13.25c.6-2.35 2.45-3.75 4.75-3.75s4.15 1.4 4.75 3.75`,
            }),
          ],
        }),
      e === `failed` &&
        (0, r.jsxs)(r.Fragment, {
          children: [
            (0, r.jsx)(`path`, {
              d: `M7.13 2.75a1 1 0 0 1 1.74 0l5.2 9.25a1 1 0 0 1-.87 1.5H2.8a1 1 0 0 1-.87-1.5z`,
            }),
            (0, r.jsx)(`path`, { d: `M8 6.5v2.75M8 11.25v.01` }),
          ],
        }),
      e === `done` &&
        (0, r.jsxs)(r.Fragment, {
          children: [
            (0, r.jsx)(`circle`, { cx: `8`, cy: `8`, r: `5.75` }),
            (0, r.jsx)(`path`, { d: `m5.6 8.2 1.6 1.6 3.2-3.4` }),
          ],
        }),
    ],
  });
}
function g() {
  return (0, r.jsx)(`svg`, {
    viewBox: `0 0 16 16`,
    fill: `none`,
    stroke: `currentColor`,
    strokeWidth: `1.8`,
    strokeLinecap: `round`,
    strokeLinejoin: `round`,
    "aria-hidden": `true`,
    children: (0, r.jsx)(`path`, { d: `m4 8.25 2.75 2.75L12 5.5` }),
  });
}
export const AgentRecap = m;
export default AgentRecap;
