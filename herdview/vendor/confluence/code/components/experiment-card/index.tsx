// @ts-nocheck
"use client";
// Reconstructed from the public affectUI demo bundle for experiment-card.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

const n = React,
  r = JSXRuntime,
  i = [
    `var(--ui-xcc-c1)`,
    `var(--ui-xcc-c2)`,
    `var(--ui-xcc-c3)`,
    `var(--ui-xcc-c4)`,
  ],
  a = (e) =>
    new Intl.NumberFormat(`en-US`, { maximumFractionDigits: 1 }).format(e),
  o = (e) =>
    new Intl.NumberFormat(`en-US`, { maximumFractionDigits: 0 }).format(e),
  s = new Intl.NumberFormat(`en-US`, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }),
  c = (e) => typeof e == `number` && Number.isFinite(e),
  l = (e) => 1 - (1 - e) ** 4,
  u = () =>
    typeof window < `u` &&
    window.matchMedia(`(prefers-reduced-motion: reduce)`).matches;
function d(e, t) {
  let [r, i] = (0, n.useState)(e),
    a = (0, n.useRef)(e),
    o = JSON.stringify(e);
  return (
    (0, n.useEffect)(() => {
      let e = JSON.parse(o),
        n = { ...a.current };
      if (u() || Object.keys(e).every((t) => n[t] === e[t])) {
        ((a.current = e), i(e));
        return;
      }
      let r = performance.now(),
        s = 0,
        c = (o) => {
          let u = Math.min(1, (o - r) / t),
            d = l(u),
            f = {};
          for (let t in e) f[t] = (n[t] ?? e[t]) + (e[t] - (n[t] ?? e[t])) * d;
          ((a.current = f), i(f), u < 1 && (s = requestAnimationFrame(c)));
        };
      return ((s = requestAnimationFrame(c)), () => cancelAnimationFrame(s));
    }, [o, t]),
    r
  );
}
var f = {
    stroke: `currentColor`,
    strokeWidth: 1.1,
    strokeLinecap: `round`,
    strokeLinejoin: `round`,
  },
  ee = () =>
    (0, r.jsx)(`svg`, {
      width: `12`,
      height: `12`,
      viewBox: `0 0 12 12`,
      fill: `none`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `m3 6.2 2 2 4-4.4`,
        ...f,
        strokeWidth: 1.5,
      }),
    }),
  te = () =>
    (0, r.jsx)(`svg`, {
      width: `16`,
      height: `16`,
      viewBox: `0 0 16 16`,
      fill: `none`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `M3.5 8h9M9 4.5 12.5 8 9 11.5`,
        ...f,
        strokeWidth: 1.2,
      }),
    }),
  ne = ({ down: e }) =>
    (0, r.jsx)(`svg`, {
      width: `12`,
      height: `12`,
      viewBox: `0 0 12 12`,
      fill: `none`,
      "aria-hidden": `true`,
      style: e ? { transform: `scaleY(-1)` } : void 0,
      children: (0, r.jsx)(`path`, {
        d: `M1.5 8.5 4.5 5.5l2 2 4-4M8 3.5h2.5V6`,
        ...f,
        strokeWidth: 1.2,
      }),
    }),
  re = () =>
    (0, r.jsxs)(`svg`, {
      width: `10`,
      height: `10`,
      viewBox: `0 0 10 10`,
      fill: `none`,
      "aria-hidden": `true`,
      children: [
        (0, r.jsx)(`circle`, {
          cx: `5`,
          cy: `5`,
          r: `4.5`,
          fill: `currentColor`,
          opacity: `0.22`,
        }),
        (0, r.jsx)(`circle`, {
          cx: `5`,
          cy: `5`,
          r: `2.25`,
          fill: `currentColor`,
        }),
      ],
    });
function p({
  title: e,
  variants: t,
  metrics: l,
  metric: u,
  defaultMetric: f,
  onMetricChange: p,
  winner: m,
  defaultWinner: h = null,
  onWinnerChange: g,
  status: _,
  note: v,
  action: y,
  hint: ae,
  trigger: oe = `hover`,
  open: se,
  defaultOpen: ce = !1,
  onOpenChange: le,
  className: ue,
}) {
  let b = (0, n.useId)(),
    [de, fe] = (0, n.useState)(ce),
    x = se ?? de,
    [pe, me] = (0, n.useState)(f ?? l[0]?.id),
    S = l.find((e) => e.id === (u ?? pe)) ?? l[0],
    [he, ge] = (0, n.useState)(h),
    C = m === void 0 ? he : m,
    [w, T] = (0, n.useState)(null),
    E = (0, n.useRef)(null),
    D = S?.format ?? a,
    _e = !!S?.lowerIsBetter,
    O = (e) => c(e.values[S?.id ?? ``]),
    k = (e) => (O(e) ? e.values[S?.id ?? ``] : 0),
    A = t.find((e) => e.control) ?? t[0],
    j = A && O(A) ? k(A) : 0,
    M = (e) => (O(e) && j ? ((k(e) - j) / Math.abs(j)) * 100 : null),
    N = (e) => {
      let t = M(e);
      return t === null ? null : t * (_e ? -1 : 1);
    },
    P = (e) => {
      let t = Math.round(e * 10) / 10;
      return `${t >= 0 ? `+` : `−`}${s.format(Math.abs(t))}%`;
    },
    F = t.reduce(
      (e, t) => (!e || (N(t) ?? -1 / 0) > (N(e) ?? -1 / 0) ? t : e),
      void 0,
    ),
    I = t.filter(O).map(k),
    L = Math.max(...I, 1e-4),
    R = I.length ? Math.min(...I) : 0,
    ve = (e) =>
      O(e) ? (L > R ? 0.38 + 0.62 * ((k(e) - R) / (L - R)) : 0.7) : 0.1,
    z = (e) =>
      e.color ??
      (e === A
        ? `var(--ui-xcc-c0)`
        : i[t.filter((e) => e !== A).indexOf(e) % i.length]),
    ye = d(Object.fromEntries(t.map((e) => [e.id, k(e)])), 620),
    B = (0, n.useRef)(0),
    V = (e) => {
      (window.clearTimeout(B.current),
        e !== x && (e || T(null), fe(e), le?.(e)));
    },
    H = (e, t) => {
      (window.clearTimeout(B.current),
        (B.current = window.setTimeout(() => V(e), t)));
    };
  (0, n.useEffect)(() => () => window.clearTimeout(B.current), []);
  let U = oe === `hover`,
    be = (e) => {
      U && e.pointerType === `mouse` && H(!0, 90);
    },
    xe = (e) => {
      U && e.pointerType === `mouse` && H(!1, 220);
    };
  (0, n.useEffect)(() => {
    if (!x) return;
    let e = (e) => {
      E.current?.contains(e.target) || V(!1);
    };
    return (
      document.addEventListener(`pointerdown`, e),
      () => document.removeEventListener(`pointerdown`, e)
    );
  });
  let Se = (e) => {
      e.key === `Escape` &&
        x &&
        (e.stopPropagation(),
        V(!1),
        E.current
          ?.querySelector(`.ui-xcc__toggle`)
          ?.focus({ preventScroll: !0 }));
    },
    W = (0, n.useRef)(null),
    [G, Ce] = (0, n.useState)(null);
  (0, n.useLayoutEffect)(() => {
    let e = W.current?.querySelector(`[aria-checked="true"]`);
    if (!e) return;
    Ce({ left: e.offsetLeft, width: e.offsetWidth });
    let t = W.current;
    e.offsetLeft < t.scrollLeft
      ? (t.scrollLeft = e.offsetLeft)
      : e.offsetLeft + e.offsetWidth > t.scrollLeft + t.clientWidth &&
        (t.scrollLeft = e.offsetLeft + e.offsetWidth - t.clientWidth);
  }, [S?.id, l.length, x]);
  let K = (e) => {
      (me(e), p?.(e));
    },
    we = (e) => {
      let t = l.findIndex((e) => e.id === S?.id),
        n =
          e.key === `ArrowRight`
            ? t + 1
            : e.key === `ArrowLeft`
              ? t - 1
              : e.key === `Home`
                ? 0
                : e.key === `End`
                  ? l.length - 1
                  : null;
      if (n === null) return;
      e.preventDefault();
      let r = l[(n + l.length) % l.length];
      (K(r.id),
        requestAnimationFrame(() =>
          W.current?.querySelector(`[aria-checked="true"]`)?.focus(),
        ));
    },
    q = (e) => {
      let t = C === e ? null : e;
      (ge(t), g?.(t));
    },
    J = F && F !== A && (N(F) ?? 0) > 0 ? F : null,
    Y = J ? (M(J) ?? 0) : 0,
    X = t.find((e) => e.id === C) ?? null,
    Z = t.find((e) => e.id === w) ?? null ?? null,
    Q = ae ?? (X ? null : `Pick a winner`),
    $ = `rest`;
  if (Z) {
    let e = Z.confidence?.[S?.id ?? ``];
    ((Q = (0, r.jsxs)(r.Fragment, {
      children: [
        (0, r.jsx)(`b`, { children: Z.key }),
        c(Z.visitors) &&
          (0, r.jsxs)(r.Fragment, {
            children: [
              ` `,
              `· `,
              o(Z.visitors),
              ` `,
              Z.visitors === 1 ? `visitor` : `visitors`,
            ],
          }),
        Z === A
          ? (0, r.jsx)(r.Fragment, { children: ` · baseline` })
          : c(e) &&
            (0, r.jsxs)(r.Fragment, {
              children: [` · `, o(e), `% confidence`],
            }),
      ],
    })),
      ($ = `hot-${Z.id}-${S?.id}`));
  } else
    X &&
      ((Q = (0, r.jsxs)(r.Fragment, {
        children: [(0, r.jsx)(`b`, { children: X.name }), ` picked`],
      })),
      ($ = `picked-${X.id}`));
  let Te =
    X && y ? (typeof y.label == `function` ? y.label(X) : y.label) : null;
  return (0, r.jsxs)(`div`, {
    ref: E,
    className: [`ui-xcc`, ue].filter(Boolean).join(` `),
    "data-open": x ? `` : void 0,
    onPointerEnter: be,
    onPointerLeave: xe,
    onKeyDown: Se,
    children: [
      (0, r.jsxs)(`div`, {
        className: `ui-xcc__card`,
        children: [
          (0, r.jsxs)(`div`, {
            className: `ui-xcc__head`,
            children: [
              (0, r.jsx)(`button`, {
                type: `button`,
                className: `ui-xcc__toggle`,
                "aria-expanded": x,
                "aria-controls": `${b}-body`,
                "aria-label": `${e}${_ ? `, ${_.label}` : ``}${J ? `, ${J.name} is ahead by ${s.format(Math.abs(Y))} percent` : ``}`,
                onClick: () => V(!x),
              }),
              (0, r.jsx)(`span`, {
                className: `ui-xcc__chart`,
                "aria-hidden": `true`,
                "data-many": t.length > 5 ? `` : void 0,
                onPointerLeave: () => T(null),
                children: t.map((e) =>
                  (0, r.jsx)(
                    `span`,
                    {
                      className: `ui-xcc__col`,
                      "data-hot": w === e.id ? `` : void 0,
                      "data-dim": w && w !== e.id ? `` : void 0,
                      "data-picked": C === e.id ? `` : void 0,
                      "data-passed": C && C !== e.id ? `` : void 0,
                      style: { "--ui-xcc-color": z(e), "--ui-xcc-size": ve(e) },
                      onPointerEnter: (t) =>
                        t.pointerType === `mouse` && T(e.id),
                      onClick: () => q(e.id),
                    },
                    e.id,
                  ),
                ),
              }),
              (0, r.jsxs)(`span`, {
                className: `ui-xcc__titles`,
                children: [
                  (0, r.jsx)(`span`, {
                    className: `ui-xcc__name`,
                    dir: `auto`,
                    title: e,
                    children: e,
                  }),
                  (0, r.jsxs)(`span`, {
                    className: `ui-xcc__sub`,
                    children: [
                      _ &&
                        (0, r.jsxs)(`span`, {
                          className: `ui-xcc__tag`,
                          "data-tone": _.tone ?? `gray`,
                          title: _.label,
                          children: [
                            (0, r.jsx)(re, {}),
                            (0, r.jsx)(`span`, {
                              className: `ui-xcc__tag-text`,
                              children: _.label,
                            }),
                          ],
                        }),
                      v &&
                        (0, r.jsx)(`span`, {
                          className: `ui-xcc__note`,
                          dir: `auto`,
                          title: v,
                          children: v,
                        }),
                    ],
                  }),
                ],
              }),
              J
                ? (0, r.jsxs)(
                    `span`,
                    {
                      className: `ui-xcc__lead`,
                      "data-tone": `green`,
                      children: [
                        (0, r.jsx)(`b`, { children: J.key }),
                        (0, r.jsx)(ne, { down: Y < 0 }),
                        P(Y),
                      ],
                    },
                    `${J.id}-${S?.id}`,
                  )
                : (0, r.jsx)(
                    `span`,
                    {
                      className: `ui-xcc__lead`,
                      "data-tone": `gray`,
                      children: `No lift yet`,
                    },
                    `none-${S?.id}`,
                  ),
            ],
          }),
          (0, r.jsx)(`div`, {
            id: `${b}-body`,
            className: `ui-xcc__fold`,
            inert: !x,
            children: (0, r.jsx)(`div`, {
              className: `ui-xcc__clip`,
              children: (0, r.jsxs)(`div`, {
                className: `ui-xcc__body`,
                children: [
                  l.length > 1 &&
                    (0, r.jsxs)(`div`, {
                      ref: W,
                      className: `ui-xcc__switch`,
                      role: `radiogroup`,
                      "aria-label": `Metric`,
                      onKeyDown: we,
                      children: [
                        G &&
                          (0, r.jsx)(`span`, {
                            className: `ui-xcc__thumb`,
                            style: {
                              transform: `translateX(${G.left}px)`,
                              width: G.width,
                            },
                          }),
                        l.map((e) =>
                          (0, r.jsx)(
                            `button`,
                            {
                              type: `button`,
                              role: `radio`,
                              "aria-checked": e.id === S?.id,
                              tabIndex: e.id === S?.id ? 0 : -1,
                              className: `ui-xcc__metric`,
                              onClick: () => K(e.id),
                              children: e.label,
                            },
                            e.id,
                          ),
                        ),
                      ],
                    }),
                  (0, r.jsx)(`div`, {
                    className: `ui-xcc__rows`,
                    role: `radiogroup`,
                    "aria-label": `Winner`,
                    onPointerLeave: () => T(null),
                    children: t.map((e) => {
                      let t = N(e),
                        n = M(e),
                        i = e === A;
                      return (0, r.jsxs)(
                        `button`,
                        {
                          type: `button`,
                          role: `radio`,
                          "aria-checked": C === e.id,
                          "aria-label": `${e.name}: ${O(e) ? D(k(e)) : `no value`}${i ? `, baseline` : n === null ? `` : `, ${n >= 0 ? `up` : `down`} ${s.format(Math.abs(n))} percent`}`,
                          className: `ui-xcc__row`,
                          "data-hot": w === e.id ? `` : void 0,
                          "data-dim": w && w !== e.id ? `` : void 0,
                          style: { "--ui-xcc-color": z(e) },
                          onPointerEnter: (t) =>
                            t.pointerType === `mouse` && T(e.id),
                          onFocus: () => T(e.id),
                          onBlur: () => T(null),
                          onClick: () => q(e.id),
                          children: [
                            (0, r.jsxs)(`span`, {
                              className: `ui-xcc__badge`,
                              children: [
                                (0, r.jsx)(`span`, {
                                  title: e.key,
                                  children: e.key,
                                }),
                                (0, r.jsx)(ee, {}),
                              ],
                            }),
                            (0, r.jsx)(`span`, {
                              className: `ui-xcc__label`,
                              dir: `auto`,
                              title: e.name,
                              children: e.name,
                            }),
                            (0, r.jsx)(`span`, {
                              className: `ui-xcc__value`,
                              children: O(e) ? D(ye[e.id] ?? k(e)) : `—`,
                            }),
                            i
                              ? (0, r.jsx)(`span`, {
                                  className: `ui-xcc__lift`,
                                  "data-tone": `gray`,
                                  children: `Base`,
                                })
                              : (0, r.jsx)(`span`, {
                                  className: `ui-xcc__lift`,
                                  "data-tone":
                                    t === null
                                      ? `gray`
                                      : t > 0.05
                                        ? `green`
                                        : t < -0.05
                                          ? `red`
                                          : `gray`,
                                  children: n === null ? `—` : P(n),
                                }),
                            (0, r.jsx)(`span`, {
                              className: `ui-xcc__track`,
                              children: (0, r.jsx)(`span`, {
                                className: `ui-xcc__bar`,
                                style: {
                                  transform: `scaleX(${O(e) ? Math.max(0.02, k(e) / L) : 0.02})`,
                                },
                              }),
                            }),
                          ],
                        },
                        e.id,
                      );
                    }),
                  }),
                ],
              }),
            }),
          }),
          (0, r.jsx)(`div`, {
            className: `ui-xcc__fold`,
            inert: !x,
            children: (0, r.jsx)(`div`, {
              className: `ui-xcc__clip`,
              children: (0, r.jsxs)(`div`, {
                className: `ui-xcc__foot`,
                children: [
                  (0, r.jsx)(`span`, {
                    className: `ui-xcc__caption`,
                    "aria-live": `polite`,
                    children: (0, r.jsx)(`span`, { children: Q }, $),
                  }),
                  X &&
                    y &&
                    (0, r.jsxs)(
                      `button`,
                      {
                        type: `button`,
                        className: `ui-xcc__action`,
                        title: Te ?? void 0,
                        onClick: () => y.onClick(X),
                        children: [
                          (0, r.jsx)(`span`, {
                            className: `ui-xcc__action-text`,
                            children: Te,
                          }),
                          (0, r.jsx)(te, {}),
                        ],
                      },
                      X.id,
                    ),
                ],
              }),
            }),
          }),
        ],
      }),
    ],
  });
}
var ie = "",
  m = [
    {
      id: `conversion`,
      label: `Conversion`,
      format: (e) => `${e.toFixed(1)}%`,
    },
    { id: `revenue`, label: `Revenue`, format: (e) => `$${e.toFixed(2)}` },
    {
      id: `bounce`,
      label: `Bounce`,
      format: (e) => `${e.toFixed(1)}%`,
      lowerIsBetter: !0,
    },
  ],
  h = [
    {
      id: `a`,
      key: `A`,
      name: `Start free trial`,
      control: !0,
      visitors: 4790,
      values: { conversion: 4.2, revenue: 18.4, bounce: 41.3 },
    },
    {
      id: `b`,
      key: `B`,
      name: `Try it free`,
      visitors: 4812,
      values: { conversion: 4.7, revenue: 19.1, bounce: 38.2 },
      confidence: { conversion: 96, revenue: 81, bounce: 93 },
    },
    {
      id: `c`,
      key: `C`,
      name: `Get started – $0`,
      visitors: 4755,
      values: { conversion: 4, revenue: 21.6, bounce: 43.9 },
      confidence: { conversion: 62, revenue: 97, bounce: 71 },
    },
  ];
function g() {
  let [e, t] = (0, n.useState)(!1),
    [i, a] = (0, n.useState)(`conversion`),
    o = (0, n.useRef)(!1);
  (0, n.useEffect)(() => {
    let e = 0,
      n = () => {
        o.current ||
          ((e = (e + 1) % 5),
          e === 1
            ? t(!0)
            : e === 2
              ? a(`revenue`)
              : e === 3
                ? a(`bounce`)
                : e === 4
                  ? a(`conversion`)
                  : t(!1));
      },
      r = 0,
      i = window.setTimeout(() => {
        (n(), (r = window.setInterval(n, 2200)));
      }, 700);
    return () => {
      (window.clearTimeout(i), window.clearInterval(r));
    };
  }, []);
  let s = () => (o.current = !0);
  return (0, r.jsx)(`div`, {
    className: `xc-demo`,
    onPointerEnter: s,
    onPointerDownCapture: s,
    onKeyDownCapture: s,
    onFocusCapture: s,
    children: (0, r.jsx)(p, {
      title: `Signup button copy`,
      status: { label: `Running`, tone: `green` },
      note: `Day 9 of 14`,
      metrics: m,
      metric: i,
      onMetricChange: a,
      variants: h,
      action: { label: (e) => `Ship ${e.key}`, onClick: () => {} },
      open: e,
      onOpenChange: t,
    }),
  });
}
export const ExperimentCardDemo = g;
export default ExperimentCardDemo;
