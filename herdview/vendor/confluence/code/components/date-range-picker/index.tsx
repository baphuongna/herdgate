// @ts-nocheck
"use client";
// Reconstructed from the public affectUI demo bundle for date-range-picker.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

const n = React,
  r = JSXRuntime,
  i = (e) => new Date(e.getFullYear(), e.getMonth(), e.getDate()),
  a = (e, t) => new Date(e.getFullYear(), e.getMonth(), e.getDate() + t),
  o = (e, t) => new Date(e.getFullYear(), e.getMonth() + t, 1),
  s = (e) => new Date(e.getFullYear(), e.getMonth(), 1),
  c = (e) => new Date(e.getFullYear(), e.getMonth() + 1, 0),
  l = (e, t) => !!e && !!t && e.getTime() === t.getTime(),
  u = (e) => Date.UTC(e.getFullYear(), e.getMonth(), e.getDate()),
  ee = (e, t) => Math.round((u(t) - u(e)) / 864e5) + 1,
  d = (e, t, n) => (t && e < t ? t : n && e > n ? n : e),
  f = (e, t) => (e <= t ? { start: e, end: t } : { start: t, end: e }),
  p = (e) => e instanceof Date && !Number.isNaN(e.getTime()),
  te = (e, t) => (e && p(e.start) && p(e.end) ? f(i(e.start), i(e.end)) : t),
  ne = new Intl.NumberFormat(`en-US`),
  m = new Intl.DateTimeFormat(`en-US`, { month: `short`, day: `numeric` }),
  h = new Intl.DateTimeFormat(`en-US`, {
    month: `short`,
    day: `numeric`,
    year: `numeric`,
  }),
  re = new Intl.DateTimeFormat(`en-US`, { month: `long`, year: `numeric` }),
  ie = new Intl.DateTimeFormat(`en-US`, {
    weekday: `long`,
    month: `long`,
    day: `numeric`,
    year: `numeric`,
  });
function g({ start: e, end: t }) {
  return !p(e) || !p(t)
    ? `–`
    : l(e, t)
      ? h.format(e)
      : `${(e.getFullYear() === t.getFullYear() ? m : h).format(e)} – ${h.format(t)}`;
}
function _(e, t) {
  if (t === `previous`) {
    let t = ee(e.start, e.end);
    return { start: a(e.start, -t), end: a(e.start, -1) };
  }
  if (t === `year`) {
    let t = (e) =>
      new Date(
        e.getFullYear() - 1,
        e.getMonth(),
        Math.min(
          e.getDate(),
          c(new Date(e.getFullYear() - 1, e.getMonth(), 1)).getDate(),
        ),
      );
    return { start: t(e.start), end: t(e.end) };
  }
  return null;
}
var v = (e) => new Date(e.getFullYear(), Math.floor(e.getMonth() / 3) * 3, 1),
  ae = [
    { id: `today`, label: `Today`, range: (e) => ({ start: e, end: e }) },
    {
      id: `yesterday`,
      label: `Yesterday`,
      range: (e) => ({ start: a(e, -1), end: a(e, -1) }),
    },
    {
      id: `7d`,
      label: `Last 7 days`,
      range: (e) => ({ start: a(e, -6), end: e }),
    },
    {
      id: `30d`,
      label: `Last 30 days`,
      range: (e) => ({ start: a(e, -29), end: e }),
    },
    {
      id: `90d`,
      label: `Last 90 days`,
      range: (e) => ({ start: a(e, -89), end: e }),
    },
    {
      id: `month`,
      label: `This month`,
      range: (e) => ({ start: s(e), end: e }),
    },
    {
      id: `last-month`,
      label: `Last month`,
      range: (e) => ({ start: o(e, -1), end: c(o(e, -1)) }),
    },
    {
      id: `quarter`,
      label: `This quarter`,
      range: (e) => ({ start: v(e), end: e }),
    },
    {
      id: `ytd`,
      label: `Year to date`,
      range: (e) => ({ start: new Date(e.getFullYear(), 0, 1), end: e }),
    },
  ],
  oe = [
    { id: `off`, label: `Off` },
    { id: `previous`, label: `Previous period` },
    { id: `year`, label: `Previous year` },
  ],
  y = ({ d: e, className: t }) =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      className: [`ui-drpc__glyph`, t].filter(Boolean).join(` `),
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, { d: e }),
    }),
  b = {
    calendar: `M7 3v3M17 3v3M4.5 9.5h15M6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z`,
    chevron: `M8 10l4 4 4-4`,
    left: `M14.5 6l-6 6 6 6`,
    right: `M9.5 6l6 6-6 6`,
    arrow: `M5 12h14M13 6l6 6-6 6`,
  };
function x(e, t) {
  let n = (s(e).getDay() - t + 7) % 7,
    r = c(e).getDate(),
    i = [];
  for (let e = 0; e < n; e++) i.push(null);
  for (let t = 1; t <= r; t++)
    i.push(new Date(e.getFullYear(), e.getMonth(), t));
  for (; i.length % 7;) i.push(null);
  let a = [];
  for (let e = 0; e < i.length; e += 7) a.push(i.slice(e, e + 7));
  return a;
}
function se({
  value: e,
  defaultValue: t,
  onChange: s,
  presets: u = ae,
  compare: m = !0,
  defaultCompare: v = `previous`,
  weekStartsOn: se = 1,
  max: S,
  min: C,
  defaultOpen: le = !1,
  today: w,
  className: ue,
}) {
  let T = se === 0 ? 0 : 1,
    E = (0, n.useMemo)(() => i(p(w) ? w : new Date()), [w?.getTime()]),
    D = p(S) ? i(S) : E,
    O = p(C) && i(C) <= D ? i(C) : void 0,
    [de, fe] = (0, n.useState)(() => {
      let e = d(E, O, D);
      return te(t, { start: d(a(e, -29), O, D), end: e });
    }),
    k = e ? te(e, de) : de,
    [A, pe] = (0, n.useState)(m && oe.some((e) => e.id === v) ? v : `off`),
    me = m && A !== `off` ? _(k, A) : null,
    [j, M] = (0, n.useState)(le),
    [N, P] = (0, n.useState)(k),
    [F, I] = (0, n.useState)(null),
    [L, he] = (0, n.useState)(A),
    [R, z] = (0, n.useState)(() => o(k.end, -1)),
    [ge, _e] = (0, n.useState)(1),
    [B, V] = (0, n.useState)(() => d(k.end, O, D)),
    H = (0, n.useRef)(null),
    ve = (0, n.useRef)(null),
    ye = (0, n.useRef)(null),
    U = (0, n.useRef)(null),
    W = (0, n.useRef)(!1),
    be = (0, n.useId)(),
    xe = (0, n.useRef)(null),
    Se = (0, n.useRef)(null),
    Ce = (0, n.useRef)(null),
    G = (0, n.useRef)(null),
    we = () => {
      (P(k), he(A), z(o(k.end, -1)), V(d(k.end, O, D)), I(null), M(!0));
    },
    K = (e = !0) => {
      (M(!1), e && U.current?.focus());
    };
  ((0, n.useEffect)(() => {
    if (!j) return;
    let e = (e) => {
      H.current && !H.current.contains(e.target) && M(!1);
    };
    return (
      document.addEventListener(`pointerdown`, e),
      () => document.removeEventListener(`pointerdown`, e)
    );
  }, [j]),
    (0, n.useLayoutEffect)(() => {
      j &&
        W.current &&
        ye.current?.querySelector(`[data-day="${B.getTime()}"]`)?.focus();
    }, [B, R, j]));
  let q = N.end ? f(N.start, N.end) : F ? f(N.start, F) : null,
    J = q ?? { start: N.start, end: N.start },
    Y = m && q ? _(q, L) : null,
    X = N.end
      ? u.findIndex((e) => {
          let t = e.range(E);
          return (
            p(t?.start) &&
            p(t?.end) &&
            l(i(t.start), J.start) &&
            l(i(t.end), J.end)
          );
        })
      : -1,
    Te = u[X],
    Ee = (e) => {
      if (N.end) P({ start: e, end: null });
      else {
        let t = f(N.start, e);
        P(t);
      }
      (I(null), V(e));
    },
    De = (e) => {
      let t = e.range(E);
      if (!p(t?.start) || !p(t?.end)) return;
      let n = { start: d(i(t.start), O, D), end: d(i(t.end), O, D) };
      (P(n), I(null), V(n.end));
      let r = o(n.end, -1);
      r.getTime() !== R.getTime() && (_e(r > R ? 1 : -1), z(r));
    },
    Z = (e) => {
      (_e(e > 0 ? 1 : -1), z((t) => o(t, e)));
    },
    Oe = () => {
      let t = N.end ? f(N.start, N.end) : { start: N.start, end: N.start };
      (e || fe(t), pe(L), s?.(t, m ? _(t, L) : null, L), K());
    },
    ke = (e) => e > D || (!!O && e < O),
    Ae = (e) => {
      let t = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 },
        n = null;
      if (
        (e.key in t
          ? (n = a(B, t[e.key]))
          : e.key === `PageUp`
            ? (n = new Date(
                B.getFullYear(),
                B.getMonth() - 1,
                Math.min(B.getDate(), 28),
              ))
            : e.key === `PageDown`
              ? (n = new Date(
                  B.getFullYear(),
                  B.getMonth() + 1,
                  Math.min(B.getDate(), 28),
                ))
              : e.key === `Home`
                ? (n = a(B, -((B.getDay() - T + 7) % 7)))
                : e.key === `End` && (n = a(B, 6 - ((B.getDay() - T + 7) % 7))),
        !n)
      )
        return;
      (e.preventDefault(),
        (W.current = !0),
        (n = d(n, O, D)),
        V(n),
        N.end || I(n));
      let r = c(o(R, 1));
      n < R ? Z(-1) : n > r && Z(1);
    },
    je = Array.from({ length: 7 }, (e, t) =>
      new Intl.DateTimeFormat(`en-US`, { weekday: `short` })
        .format(new Date(2026, 0, 4 + T + t))
        .slice(0, 2),
    ),
    Me = [R, o(R, 1)],
    Ne = Math.max(...Me.map((e) => x(e, T).length)),
    Q = ee(J.start, J.end),
    Pe = (e, t) => !!t && e >= t.start && e <= t.end;
  Y && (G.current = Y);
  let $ = (0, n.useRef)(!1);
  return (
    (0, n.useEffect)(() => {
      if (!j) {
        $.current = !1;
        return;
      }
      let e = Ce.current,
        t = e?.querySelector(`[aria-selected="true"]`);
      if (!e || !t || e.scrollWidth <= e.clientWidth) return;
      let n = Math.max(0, t.offsetLeft - (e.clientWidth - t.offsetWidth) / 2);
      (e.scrollTo({ left: n, behavior: $.current ? `smooth` : `auto` }),
        ($.current = !0));
    }, [j, X]),
    (0, n.useLayoutEffect)(() => {
      let e = H.current?.querySelector(`[role="dialog"]`);
      if (!j || !e) return;
      e.style.left = ``;
      let t = e.getBoundingClientRect(),
        n = t.right - (document.documentElement.clientWidth - 8);
      n > 0 && (e.style.left = `${-Math.max(0, Math.min(n, t.left - 8))}px`);
    }, [j]),
    (0, n.useLayoutEffect)(() => {
      let e = ve.current,
        t = xe.current;
      if (!j || !e || !t) return;
      let n = () => (e.style.height = `${t.offsetHeight}px`);
      n();
      let r = new ResizeObserver(n);
      return (r.observe(t), () => r.disconnect());
    }, [j]),
    (0, n.useLayoutEffect)(() => {
      let e = U.current,
        t = Se.current;
      if (!e || !t) return;
      let n = () => (e.style.width = `${t.offsetWidth + 16}px`);
      n();
      let r = new ResizeObserver(n);
      return (r.observe(t), () => r.disconnect());
    }, []),
    (0, r.jsxs)(`div`, {
      ref: H,
      className: [`ui-drpc`, ue].filter(Boolean).join(` `),
      "data-open": j || void 0,
      children: [
        (0, r.jsx)(`button`, {
          ref: U,
          type: `button`,
          className: `ui-drpc__trigger`,
          "aria-haspopup": `dialog`,
          "aria-expanded": j,
          "aria-controls": `${be}-panel`,
          onClick: () => (j ? K() : we()),
          children: (0, r.jsxs)(`span`, {
            ref: Se,
            className: `ui-drpc__trigger-inner`,
            children: [
              (0, r.jsx)(y, { d: b.calendar }),
              (0, r.jsxs)(
                `span`,
                {
                  className: `ui-drpc__trigger-text`,
                  children: [
                    (0, r.jsx)(`span`, {
                      className: `ui-drpc__trigger-range`,
                      children: g(k),
                    }),
                    me &&
                      (0, r.jsxs)(`span`, {
                        className: `ui-drpc__trigger-compare`,
                        children: [`vs. `, g(me)],
                      }),
                  ],
                },
                `${g(k)}-${A}`,
              ),
              (0, r.jsx)(y, { d: b.chevron, className: `ui-drpc__chevron` }),
            ],
          }),
        }),
        j &&
          (0, r.jsxs)(`div`, {
            id: `${be}-panel`,
            role: `dialog`,
            "aria-label": `Choose a date range`,
            className: `ui-drpc__panel`,
            onKeyDown: (e) => {
              e.key === `Escape` && (e.stopPropagation(), K());
            },
            children: [
              (0, r.jsx)(`div`, {
                ref: ve,
                className: `ui-drpc__clip`,
                children: (0, r.jsxs)(`div`, {
                  ref: xe,
                  className: `ui-drpc__body`,
                  children: [
                    (0, r.jsxs)(`div`, {
                      ref: Ce,
                      className: `ui-drpc__presets`,
                      role: `listbox`,
                      "aria-label": `Presets`,
                      children: [
                        u.map((e, t) =>
                          (0, r.jsx)(
                            `button`,
                            {
                              type: `button`,
                              role: `option`,
                              title: e.label,
                              dir: `auto`,
                              "aria-selected": X === t,
                              className: `ui-drpc__preset`,
                              onClick: () => De(e),
                              children: (0, r.jsx)(`span`, {
                                className: `ui-drpc__preset-label`,
                                children: e.label,
                              }),
                            },
                            `${e.id}-${t}`,
                          ),
                        ),
                        (0, r.jsx)(`span`, {
                          className: `ui-drpc__preset ui-drpc__preset-custom`,
                          "aria-hidden": !!Te,
                          "data-active": !Te || void 0,
                          children: `Custom`,
                        }),
                      ],
                    }),
                    (0, r.jsxs)(`div`, {
                      className: `ui-drpc__cal`,
                      children: [
                        (0, r.jsxs)(`div`, {
                          className: `ui-drpc__nav`,
                          children: [
                            (0, r.jsx)(`button`, {
                              type: `button`,
                              className: `ui-drpc__icon-btn`,
                              "aria-label": `Previous month`,
                              onClick: () => Z(-1),
                              children: (0, r.jsx)(y, { d: b.left }),
                            }),
                            (0, r.jsx)(`button`, {
                              type: `button`,
                              className: `ui-drpc__icon-btn`,
                              "aria-label": `Next month`,
                              onClick: () => Z(1),
                              children: (0, r.jsx)(y, { d: b.right }),
                            }),
                          ],
                        }),
                        (0, r.jsx)(
                          `div`,
                          {
                            ref: ye,
                            className: `ui-drpc__months`,
                            "data-dir": ge,
                            onKeyDown: Ae,
                            onPointerLeave: () => !N.end && I(null),
                            onPointerDown: () => (W.current = !1),
                            children: Me.map((e, t) =>
                              (0, r.jsxs)(
                                `div`,
                                {
                                  className: `ui-drpc__month`,
                                  "data-second": t === 1 || void 0,
                                  children: [
                                    (0, r.jsx)(`div`, {
                                      className: `ui-drpc__month-name`,
                                      "aria-live": t === 0 ? `polite` : void 0,
                                      children: re.format(e),
                                    }),
                                    (0, r.jsxs)(`div`, {
                                      role: `grid`,
                                      "aria-label": re.format(e),
                                      className: `ui-drpc__grid`,
                                      children: [
                                        (0, r.jsx)(`div`, {
                                          role: `row`,
                                          className: `ui-drpc__weekdays`,
                                          children: je.map((e) =>
                                            (0, r.jsx)(
                                              `span`,
                                              {
                                                role: `columnheader`,
                                                className: `ui-drpc__weekday`,
                                                children: e,
                                              },
                                              e,
                                            ),
                                          ),
                                        }),
                                        Array.from(
                                          { length: Ne },
                                          (t, n) =>
                                            x(e, T)[n] ?? Array(7).fill(null),
                                        ).map((e, t) =>
                                          (0, r.jsx)(
                                            `div`,
                                            {
                                              role: `row`,
                                              className: `ui-drpc__week`,
                                              children: e.map((e, t) => {
                                                if (!e)
                                                  return (0, r.jsx)(
                                                    `span`,
                                                    {
                                                      className: `ui-drpc__day ui-drpc__day-empty`,
                                                      role: `gridcell`,
                                                    },
                                                    t,
                                                  );
                                                let n = l(e, J.start),
                                                  i = l(e, J.end),
                                                  a = Pe(e, q),
                                                  o = !a && Pe(e, Y),
                                                  s = ke(e);
                                                return (0, r.jsx)(
                                                  `span`,
                                                  {
                                                    role: `gridcell`,
                                                    "aria-selected":
                                                      a || n || void 0,
                                                    className: `ui-drpc__day`,
                                                    "data-range": a || void 0,
                                                    "data-start": n || void 0,
                                                    "data-end": i || void 0,
                                                    "data-preview":
                                                      (!N.end && a) || void 0,
                                                    "data-compare": o || void 0,
                                                    "data-compare-start":
                                                      (Y && l(e, Y.start)) ||
                                                      void 0,
                                                    "data-compare-end":
                                                      (Y && l(e, Y.end)) ||
                                                      void 0,
                                                    "data-row-start":
                                                      t === 0 ||
                                                      e.getDate() === 1 ||
                                                      void 0,
                                                    "data-row-end":
                                                      t === 6 ||
                                                      l(e, c(e)) ||
                                                      void 0,
                                                    children: (0, r.jsx)(
                                                      `button`,
                                                      {
                                                        type: `button`,
                                                        "data-day": e.getTime(),
                                                        tabIndex: l(e, B)
                                                          ? 0
                                                          : -1,
                                                        disabled: s,
                                                        "aria-label":
                                                          ie.format(e),
                                                        "aria-current": l(e, E)
                                                          ? `date`
                                                          : void 0,
                                                        onClick: () => Ee(e),
                                                        onPointerEnter: () =>
                                                          !N.end && I(e),
                                                        onFocus: () => V(e),
                                                        children: e.getDate(),
                                                      },
                                                    ),
                                                  },
                                                  t,
                                                );
                                              }),
                                            },
                                            t,
                                          ),
                                        ),
                                      ],
                                    }),
                                  ],
                                },
                                e.getTime(),
                              ),
                            ),
                          },
                          R.getTime(),
                        ),
                      ],
                    }),
                  ],
                }),
              }),
              (0, r.jsxs)(`div`, {
                className: `ui-drpc__foot`,
                children: [
                  (0, r.jsxs)(`div`, {
                    className: `ui-drpc__summary`,
                    children: [
                      (0, r.jsxs)(`div`, {
                        className: `ui-drpc__summary-range`,
                        children: [
                          (0, r.jsx)(
                            `span`,
                            {
                              children:
                                N.end || F
                                  ? g(J)
                                  : `${h.format(N.start)} – pick an end`,
                            },
                            `${J.start.getTime()}-${J.end.getTime()}`,
                          ),
                          (0, r.jsxs)(
                            `span`,
                            {
                              className: `ui-drpc__count`,
                              children: [
                                ne.format(Q),
                                ` `,
                                Q === 1 ? `day` : `days`,
                              ],
                            },
                            Q,
                          ),
                        ],
                      }),
                      m &&
                        (0, r.jsxs)(`div`, {
                          className: `ui-drpc__compare`,
                          children: [
                            (0, r.jsx)(`span`, {
                              className: `ui-drpc__compare-label`,
                              children: `Compare`,
                            }),
                            (0, r.jsx)(`div`, {
                              className: `ui-drpc__segments`,
                              role: `radiogroup`,
                              "aria-label": `Compare to`,
                              children: oe.map((e) =>
                                (0, r.jsx)(
                                  `button`,
                                  {
                                    type: `button`,
                                    role: `radio`,
                                    "aria-checked": L === e.id,
                                    className: `ui-drpc__segment`,
                                    onClick: () => he(e.id),
                                    children: e.label,
                                  },
                                  e.id,
                                ),
                              ),
                            }),
                          ],
                        }),
                      m &&
                        (0, r.jsx)(`div`, {
                          className: `ui-drpc__fold`,
                          "data-open": !!Y || void 0,
                          children: (0, r.jsx)(`div`, {
                            children:
                              G.current &&
                              (0, r.jsxs)(
                                `div`,
                                {
                                  className: `ui-drpc__compare-range`,
                                  children: [`vs. `, g(G.current)],
                                },
                                `${G.current.start.getTime()}-${G.current.end.getTime()}`,
                              ),
                          }),
                        }),
                    ],
                  }),
                  (0, r.jsxs)(`div`, {
                    className: `ui-drpc__buttons`,
                    children: [
                      (0, r.jsx)(`button`, {
                        type: `button`,
                        className: `ui-drpc__btn`,
                        onClick: () => K(),
                        children: `Cancel`,
                      }),
                      (0, r.jsx)(`button`, {
                        type: `button`,
                        className: `ui-drpc__btn ui-drpc__btn-primary`,
                        disabled: !N.end,
                        onClick: Oe,
                        children: `Apply`,
                      }),
                    ],
                  }),
                ],
              }),
            ],
          }),
      ],
    })
  );
}
var ce = "";
function S() {
  return (0, r.jsx)(`div`, {
    className: `drp-demo`,
    children: (0, r.jsx)(se, { defaultOpen: !0, defaultCompare: `off` }),
  });
}
export const DateRangePickerDemo = S;
export default DateRangePickerDemo;
