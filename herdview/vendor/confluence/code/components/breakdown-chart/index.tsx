// @ts-nocheck
"use client";
// Reconstructed from the public affectUI demo bundle for breakdown-chart.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

const n = React,
  r = JSXRuntime,
  i = [
    `#0190fe`,
    `#a651f0`,
    `#4fb0fe`,
    `#1e8a4f`,
    `#e8b000`,
    `#f04438`,
    `#b3d8f6`,
  ];
function a(e) {
  if (e <= 0) return 5;
  let t = e / 5,
    n = 10 ** Math.floor(Math.log10(t));
  return [1, 2, 2.5, 5, 10].find((e) => e * n >= t) * n * 5;
}
var o = new Intl.NumberFormat(`en-US`, { maximumFractionDigits: 1 }),
  s = new Intl.NumberFormat(`en-US`, {
    notation: `compact`,
    maximumFractionDigits: 1,
  }),
  c = (e) => (e > 0 && e < 0.05 ? `<0.1` : o.format(e)),
  l = (e) => s.format(e),
  u = (e) => {
    let t = Number(e);
    return Number.isFinite(t) ? t : 0;
  };
function d({
  records: e,
  dimensions: t,
  measures: o,
  title: s = `Workload`,
  defaultMeasure: d,
  defaultSlice: p,
  defaultSegment: m,
  className: h,
}) {
  let [v, y] = (0, n.useState)(d ?? o[0]?.key ?? ``),
    [b, x] = (0, n.useState)(p ?? t[0]?.key ?? ``),
    [S, C] = (0, n.useState)(m ?? t[1]?.key ?? `none`),
    [w, T] = (0, n.useState)(new Set()),
    [E, D] = (0, n.useState)(null),
    O = (0, n.useRef)(null),
    k = g(O),
    A = (0, n.useRef)(null),
    j = (0, n.useRef)(null),
    M = o.find((e) => e.key === v) ?? o[0],
    N = t.find((e) => e.key === b) ?? t[0],
    P =
      S === `none`
        ? null
        : (t.find((e) => e.key === S && e.key !== N?.key) ?? null),
    F = P ? P.values : [`All`],
    I = (e, t) => P?.colors?.[e] ?? (P ? i[t % i.length] : i[0]);
  (0, n.useEffect)(() => T(new Set()), [S]);
  let L = (0, n.useMemo)(
      () =>
        !N || !M
          ? []
          : N.values.map((t) => {
              let n = {};
              for (let e of F) n[e] = 0;
              for (let r of e) {
                if (String(r[N.key]) !== t) continue;
                let e = P ? String(r[P.key]) : `All`;
                e in n && (n[e] += M.field ? u(r[M.field]) : 1);
              }
              return {
                value: t,
                cells: n,
                total: F.reduce((e, t) => e + (w.has(t) ? 0 : n[t]), 0),
              };
            }),
      [e, N, P, F, M, w],
    ),
    R = L.reduce((e, t) => e + t.total, 0),
    z = a(Math.max(0, ...L.map((e) => e.total))),
    B = [5, 4, 3, 2, 1, 0].map((e) => (z / 5) * e),
    V = L.find((e) => e.value === E) ?? null,
    H = V ? L.indexOf(V) : -1;
  (0, n.useLayoutEffect)(() => {
    let e = A.current,
      t = j.current;
    if (!e || H < 0) return;
    let n = e.closest(`section`).getBoundingClientRect(),
      r = e.getBoundingClientRect(),
      i = ((H + 0.5) / L.length) * r.width;
    if (t) {
      let e = t.offsetWidth,
        a = (H + 0.5) / L.length > 0.5 ? i - 18 - e : i + 18;
      t.style.left = `${Math.max(n.left - r.left + 4, Math.min(a, n.right - r.left - 4 - e))}px`;
    }
    let a = e.parentElement?.querySelector(
      `.ui-bcc__xlabel[data-active] .ui-bcc__pill`,
    );
    if (a) {
      let e = a.offsetWidth / 2,
        t = r.left + i,
        o = Math.max(n.left + 4 + e - t, Math.min(0, n.right - 4 - e - t));
      a.style.marginLeft = `${o}px`;
    }
  });
  let U = (e) =>
      T((t) => {
        let n = new Set(t);
        return (n.has(e) ? n.delete(e) : n.size < F.length - 1 && n.add(e), n);
      }),
    W = t.map((e) => ({ value: e.key, label: e.label }));
  return !M || !N
    ? null
    : (0, r.jsxs)(r.Fragment, {
        children: [
          (0, r.jsxs)(`section`, {
            className: [`ui-bcc`, h].filter(Boolean).join(` `),
            "aria-label": s,
            children: [
              (0, r.jsxs)(`header`, {
                className: `ui-bcc__head`,
                children: [
                  (0, r.jsx)(`span`, {
                    className: `ui-bcc__title`,
                    dir: `auto`,
                    title: s,
                    children: s,
                  }),
                  (0, r.jsxs)(`span`, {
                    className: `ui-bcc__total`,
                    children: [
                      (0, r.jsx)(`strong`, { children: c(R) }),
                      ` `,
                      M.unit,
                    ],
                  }),
                ],
              }),
              (0, r.jsxs)(`div`, {
                className: `ui-bcc__controls`,
                children: [
                  (0, r.jsx)(f, {
                    label: `Measure`,
                    value: M.key,
                    onChange: y,
                    options: o.map((e) => ({ value: e.key, label: e.label })),
                  }),
                  (0, r.jsx)(f, {
                    label: `Slice`,
                    value: N.key,
                    onChange: (e) => {
                      (x(e), e === S && C(`none`));
                    },
                    options: W,
                  }),
                  (0, r.jsx)(f, {
                    label: `Segment`,
                    value: P?.key ?? `none`,
                    onChange: C,
                    options: [
                      { value: `none`, label: `None` },
                      ...W.filter((e) => e.value !== b),
                    ],
                  }),
                ],
              }),
              (0, r.jsxs)(`div`, {
                className: `ui-bcc__chart`,
                onPointerLeave: () => D(null),
                children: [
                  (0, r.jsxs)(`div`, {
                    className: `ui-bcc__plot`,
                    ref: A,
                    children: [
                      B.map((e) =>
                        (0, r.jsx)(
                          `span`,
                          {
                            className: `ui-bcc__grid`,
                            style: { bottom: `${(e / z) * 100}%` },
                            "data-zero": e === 0 || void 0,
                            children: (0, r.jsx)(`span`, {
                              className: `ui-bcc__tick`,
                              children: l(e),
                            }),
                          },
                          e,
                        ),
                      ),
                      (0, r.jsx)(`div`, {
                        className: `ui-bcc__bars`,
                        style: {
                          gridTemplateColumns: `repeat(${L.length}, minmax(0, 1fr))`,
                        },
                        children: L.map((e, t) =>
                          (0, r.jsxs)(
                            `button`,
                            {
                              type: `button`,
                              className: `ui-bcc__col`,
                              "data-dim": (E && E !== e.value) || void 0,
                              "data-active": E === e.value || void 0,
                              "aria-label": `${e.value}: ${c(e.total)} ${M.unit}`,
                              onPointerEnter: () => D(e.value),
                              onFocus: () => D(e.value),
                              onBlur: () => D(null),
                              children: [
                                (0, r.jsx)(`span`, {
                                  className: `ui-bcc__rest`,
                                  style: {
                                    bottom: `${(Math.max(0, e.total) / z) * 100}%`,
                                  },
                                }),
                                (0, r.jsx)(`span`, {
                                  className: `ui-bcc__bar`,
                                  style: {
                                    height: `${(Math.max(0, e.total) / z) * 100}%`,
                                  },
                                  children: F.map((t, n) =>
                                    w.has(t) || !(e.cells[t] > 0)
                                      ? null
                                      : (0, r.jsx)(
                                          `span`,
                                          {
                                            className: `ui-bcc__seg`,
                                            style: {
                                              flexGrow: e.cells[t],
                                              background: I(t, n),
                                            },
                                          },
                                          n,
                                        ),
                                  ),
                                }),
                              ],
                            },
                            t,
                          ),
                        ),
                      }),
                      V &&
                        (0, r.jsxs)(`div`, {
                          ref: j,
                          className: `ui-bcc__tooltip`,
                          role: `status`,
                          "data-side":
                            (H + 0.5) / L.length > 0.5 ? `left` : `right`,
                          children: [
                            (0, r.jsxs)(`p`, {
                              className: `ui-bcc__tip-head`,
                              children: [
                                (0, r.jsxs)(`span`, {
                                  className: `ui-bcc__tip-label`,
                                  children: [
                                    N.icons?.[V.value],
                                    (0, r.jsx)(`span`, {
                                      dir: `auto`,
                                      children: V.value,
                                    }),
                                  ],
                                }),
                                (0, r.jsx)(`strong`, { children: c(V.total) }),
                              ],
                            }),
                            P &&
                              (0, r.jsx)(`ul`, {
                                children: F.map((e, t) => ({
                                  seg: e,
                                  i: t,
                                  v: V.cells[e],
                                }))
                                  .filter((e) => e.v && !w.has(e.seg))
                                  .sort((e, t) => t.v - e.v)
                                  .map((e) =>
                                    (0, r.jsxs)(
                                      `li`,
                                      {
                                        children: [
                                          (0, r.jsx)(`span`, {
                                            className: `ui-bcc__swatch`,
                                            style: {
                                              background: I(e.seg, e.i),
                                            },
                                          }),
                                          (0, r.jsx)(`span`, {
                                            className: `ui-bcc__tip-seg`,
                                            dir: `auto`,
                                            children: e.seg,
                                          }),
                                          (0, r.jsx)(`span`, {
                                            className: `ui-bcc__tip-num`,
                                            children: c(e.v),
                                          }),
                                        ],
                                      },
                                      e.i,
                                    ),
                                  ),
                              }),
                          ],
                        }),
                    ],
                  }),
                  (0, r.jsx)(`div`, {
                    className: `ui-bcc__xaxis`,
                    style: {
                      gridTemplateColumns: `repeat(${L.length}, minmax(0, 1fr))`,
                    },
                    children: L.map((e, t) =>
                      (0, r.jsx)(
                        `span`,
                        {
                          className: `ui-bcc__xlabel`,
                          "data-active": E === e.value || void 0,
                          title: e.value,
                          children:
                            E === e.value
                              ? (0, r.jsxs)(`span`, {
                                  className: `ui-bcc__pill`,
                                  children: [
                                    N.icons?.[e.value],
                                    (0, r.jsx)(`span`, {
                                      dir: `auto`,
                                      children: e.value,
                                    }),
                                  ],
                                })
                              : (N.icons?.[e.value] ??
                                (0, r.jsx)(`span`, {
                                  className: `ui-bcc__xtext`,
                                  dir: `auto`,
                                  children: e.value,
                                })),
                        },
                        t,
                      ),
                    ),
                  }),
                ],
              }),
              (0, r.jsx)(`div`, {
                className: `ui-bcc__morph`,
                ref: k,
                children: (0, r.jsx)(`div`, {
                  className: `ui-bcc__table-wrap`,
                  ref: O,
                  children: (0, r.jsxs)(`table`, {
                    className: `ui-bcc__table`,
                    children: [
                      (0, r.jsx)(`thead`, {
                        children: (0, r.jsxs)(`tr`, {
                          children: [
                            (0, r.jsx)(`th`, {
                              scope: `col`,
                              children: N.label,
                            }),
                            (0, r.jsx)(`th`, {
                              scope: `col`,
                              "data-num": !0,
                              children: M.label,
                            }),
                            P &&
                              F.map((e, t) =>
                                (0, r.jsx)(
                                  `th`,
                                  {
                                    scope: `col`,
                                    "data-num": !0,
                                    "data-hidden": w.has(e) || void 0,
                                    children: (0, r.jsxs)(`span`, {
                                      className: `ui-bcc__th-seg`,
                                      title: e,
                                      children: [
                                        (0, r.jsx)(`span`, {
                                          className: `ui-bcc__swatch`,
                                          style: { background: I(e, t) },
                                        }),
                                        (0, r.jsx)(`span`, {
                                          dir: `auto`,
                                          children: e,
                                        }),
                                      ],
                                    }),
                                  },
                                  t,
                                ),
                              ),
                          ],
                        }),
                      }),
                      (0, r.jsx)(`tbody`, {
                        children: L.map((e, t) =>
                          (0, r.jsxs)(
                            `tr`,
                            {
                              "data-active": E === e.value || void 0,
                              onPointerEnter: () => D(e.value),
                              onPointerLeave: () => D(null),
                              children: [
                                (0, r.jsx)(`th`, {
                                  scope: `row`,
                                  children: (0, r.jsxs)(`span`, {
                                    className: `ui-bcc__row-label`,
                                    title: e.value,
                                    children: [
                                      N.icons?.[e.value],
                                      (0, r.jsx)(`span`, {
                                        dir: `auto`,
                                        children: e.value,
                                      }),
                                    ],
                                  }),
                                }),
                                (0, r.jsx)(`td`, {
                                  "data-num": !0,
                                  "data-total": !0,
                                  children: c(e.total),
                                }),
                                P &&
                                  F.map((t, n) =>
                                    (0, r.jsx)(
                                      `td`,
                                      {
                                        "data-num": !0,
                                        "data-hidden": w.has(t) || void 0,
                                        children: c(e.cells[t]),
                                      },
                                      n,
                                    ),
                                  ),
                              ],
                            },
                            t,
                          ),
                        ),
                      }),
                    ],
                  }),
                }),
              }),
              (0, r.jsxs)(`footer`, {
                className: `ui-bcc__foot`,
                children: [
                  P
                    ? (0, r.jsx)(`div`, {
                        className: `ui-bcc__legend`,
                        role: `group`,
                        "aria-label": `${P.label} – click to show or hide`,
                        children: F.map((e, t) =>
                          (0, r.jsxs)(
                            `button`,
                            {
                              type: `button`,
                              className: `ui-bcc__chip`,
                              "aria-pressed": !w.has(e),
                              title: e,
                              onClick: () => U(e),
                              children: [
                                (0, r.jsx)(`span`, {
                                  className: `ui-bcc__swatch`,
                                  style: { background: I(e, t) },
                                }),
                                (0, r.jsx)(`span`, {
                                  dir: `auto`,
                                  children: e,
                                }),
                              ],
                            },
                            t,
                          ),
                        ),
                      })
                    : (0, r.jsx)(`span`, {
                        className: `ui-bcc__hint`,
                        children: `Pick a segment to split the bars`,
                      }),
                  w.size > 0 &&
                    (0, r.jsx)(`button`, {
                      type: `button`,
                      className: `ui-bcc__reset`,
                      onClick: () => T(new Set()),
                      children: `Show all`,
                    }),
                ],
              }),
            ],
          }),
        ],
      });
}
function f({ label: e, value: t, options: i, onChange: a }) {
  let [o, s] = (0, n.useState)(!1),
    c = (0, n.useRef)(null),
    l = (0, n.useId)();
  (0, n.useEffect)(() => {
    if (!o) return;
    let e = (e) => !c.current?.contains(e.target) && s(!1),
      t = (e) => e.key === `Escape` && s(!1);
    return (
      window.addEventListener(`pointerdown`, e),
      window.addEventListener(`keydown`, t),
      () => {
        (window.removeEventListener(`pointerdown`, e),
          window.removeEventListener(`keydown`, t));
      }
    );
  }, [o]);
  let u = i.find((e) => e.value === t)?.label ?? t;
  return (0, r.jsxs)(`div`, {
    className: `ui-bcc__select`,
    ref: c,
    children: [
      (0, r.jsx)(`span`, {
        className: `ui-bcc__select-label`,
        id: l,
        children: e,
      }),
      (0, r.jsxs)(`button`, {
        type: `button`,
        className: `ui-bcc__select-btn`,
        "aria-haspopup": `listbox`,
        "aria-expanded": o,
        "aria-labelledby": l,
        title: u,
        onClick: () => s((e) => !e),
        children: [
          (0, r.jsx)(`span`, { dir: `auto`, children: u }),
          (0, r.jsx)(p, {}),
        ],
      }),
      o &&
        (0, r.jsx)(`div`, {
          className: `ui-bcc__menu`,
          role: `listbox`,
          "aria-labelledby": l,
          children: i.map((e) =>
            (0, r.jsxs)(
              `button`,
              {
                type: `button`,
                role: `option`,
                "aria-selected": e.value === t,
                className: `ui-bcc__option`,
                autoFocus: e.value === t,
                onClick: () => {
                  (a(e.value), s(!1));
                },
                onKeyDown: (e) => {
                  let t = [
                      ...(e.currentTarget.parentElement?.querySelectorAll(
                        `button`,
                      ) ?? []),
                    ],
                    n = t.indexOf(e.currentTarget);
                  (e.key === `ArrowDown` &&
                    t[Math.min(t.length - 1, n + 1)]?.focus(),
                    e.key === `ArrowUp` && t[Math.max(0, n - 1)]?.focus(),
                    e.key.startsWith(`Arrow`) && e.preventDefault());
                },
                children: [
                  (0, r.jsx)(`span`, {
                    dir: `auto`,
                    title: e.label,
                    children: e.label,
                  }),
                  e.value === t && (0, r.jsx)(m, {}),
                ],
              },
              e.value,
            ),
          ),
        }),
    ],
  });
}
var p = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 16 16`,
      width: `16`,
      height: `16`,
      fill: `none`,
      stroke: `currentColor`,
      strokeWidth: `1.1`,
      strokeLinecap: `round`,
      strokeLinejoin: `round`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, { d: `m4.5 6.25 3.5 3.5 3.5-3.5` }),
    }),
  m = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 16 16`,
      width: `16`,
      height: `16`,
      fill: `none`,
      stroke: `currentColor`,
      strokeWidth: `1.3`,
      strokeLinecap: `round`,
      strokeLinejoin: `round`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, { d: `m3.5 8.5 3 3 6-7` }),
    }),
  h = ({ kind: e, color: t = `currentColor` }) =>
    (0, r.jsxs)(`svg`, {
      viewBox: `0 0 16 16`,
      width: `16`,
      height: `16`,
      fill: `none`,
      stroke: t,
      strokeWidth: `1.1`,
      strokeLinecap: `round`,
      strokeLinejoin: `round`,
      "aria-hidden": `true`,
      children: [
        e === `backlog` &&
          (0, r.jsx)(`path`, {
            d: `M2.5 9.5 4 3.5h8l1.5 6M2.5 9.5v3h11v-3M2.5 9.5H6l.8 1.5h2.4l.8-1.5h3.5`,
          }),
        e === `todo` &&
          (0, r.jsx)(`rect`, {
            x: `3`,
            y: `3`,
            width: `10`,
            height: `10`,
            rx: `2.5`,
          }),
        e === `progress` &&
          (0, r.jsxs)(r.Fragment, {
            children: [
              (0, r.jsx)(`circle`, { cx: `8`, cy: `8`, r: `5.5` }),
              (0, r.jsx)(`path`, { d: `M8 5v3l2 1.5` }),
            ],
          }),
        e === `review` &&
          (0, r.jsxs)(r.Fragment, {
            children: [
              (0, r.jsx)(`path`, {
                d: `M1.8 8S4 3.8 8 3.8 14.2 8 14.2 8 12 12.2 8 12.2 1.8 8 1.8 8Z`,
              }),
              (0, r.jsx)(`circle`, { cx: `8`, cy: `8`, r: `1.8` }),
            ],
          }),
        e === `done` &&
          (0, r.jsxs)(r.Fragment, {
            children: [
              (0, r.jsx)(`rect`, {
                x: `2.5`,
                y: `2.5`,
                width: `11`,
                height: `11`,
                rx: `3`,
                fill: t,
                stroke: `none`,
              }),
              (0, r.jsx)(`path`, {
                d: `m5.5 8.2 1.8 1.8 3.3-3.6`,
                stroke: `#fff`,
                strokeWidth: `1.3`,
              }),
            ],
          }),
        e === `canceled` &&
          (0, r.jsxs)(r.Fragment, {
            children: [
              (0, r.jsx)(`circle`, { cx: `8`, cy: `8`, r: `5.5` }),
              (0, r.jsx)(`path`, { d: `m4.2 11.8 7.6-7.6` }),
            ],
          }),
      ],
    });
function g(e) {
  let t = (0, n.useRef)(null);
  return (
    (0, n.useLayoutEffect)(() => {
      let n = t.current,
        r = e.current;
      if (!n || !r) return;
      let i = () => {
        n.style.height = `${r.offsetHeight}px`;
      };
      i();
      let a = new ResizeObserver(i);
      a.observe(r);
      let o = requestAnimationFrame(() => n.setAttribute(`data-smooth`, ``));
      return () => {
        (a.disconnect(), cancelAnimationFrame(o));
      };
    }, [e]),
    t
  );
}
var _ = "";
export { h as n, d as t };
export default d;
