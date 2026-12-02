// @ts-nocheck
"use client";
// Reconstructed from the public affectUI demo bundle for billing-schedule.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

const n = React,
  r = JSXRuntime,
  i = [
    { id: `milestone`, label: `Milestone`, months: 0 },
    { id: `1m`, label: `1 month`, months: 1 },
    { id: `3m`, label: `3 months`, months: 3 },
    { id: `6m`, label: `6 months`, months: 6 },
    { id: `12m`, label: `12 months`, months: 12 },
  ],
  a = [
    { id: `once`, label: `Once`, perYear: 0 },
    { id: `monthly`, label: `Monthly`, perYear: 12 },
    { id: `quarterly`, label: `Quarterly`, perYear: 4 },
    { id: `yearly`, label: `Yearly`, perYear: 1 },
  ],
  o = [
    { name: `Set-up fee`, repeat: `once`, price: 4999 },
    { name: `Platform licence`, repeat: `monthly`, price: 1200 },
    { name: `Premium support`, repeat: `monthly`, price: 350 },
    { name: `Extra seats (10)`, repeat: `monthly`, price: 240 },
    { name: `Onboarding workshop`, repeat: `once`, price: 1500 },
  ],
  s = (e) => a.find((t) => t.id === e) ?? a[0],
  c = (e) => (Number.isFinite(e) ? e : 0),
  l = 0,
  u = () => `l${++l}`;
function d({
  title: e = `Create a billing schedule`,
  phase: t = `Build-out phase`,
  currency: l = `$`,
  catalog: d = o,
  defaultLines: v = [
    {
      id: `seed-1`,
      kind: `product`,
      name: `Set-up fee`,
      repeat: `once`,
      price: 4999,
      timing: `advance`,
    },
  ],
  defaultStart: y = `2026-01-01`,
  onChange: b,
  className: x,
}) {
  let [S, C] = (0, n.useState)(t),
    [w, T] = (0, n.useState)(y),
    [E, D] = (0, n.useState)(`milestone`),
    [j, M] = (0, n.useState)(v),
    [N, P] = (0, n.useState)(null),
    F = (0, n.useRef)(null),
    I = k(F);
  (0, n.useEffect)(() => {
    b?.({ phase: S, start: w, duration: E, lines: j });
  }, [S, w, E, j, b]);
  let L = (e) => {
      let t = c(e);
      return t !== 0 && Math.abs(t) < 0.005
        ? `${t < 0 ? `-` : ``}<${l}0.01`
        : `${t < 0 ? `-` : ``}${l}${Math.abs(t).toLocaleString(`en-US`, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    },
    R = (e) =>
      isNaN(e.getTime())
        ? `–`
        : e.toLocaleDateString(`en-GB`, {
            day: `numeric`,
            month: `short`,
            year: `numeric`,
          }),
    z = (e) => R(new Date(`${e}T12:00:00`)),
    B = i.find((e) => e.id === E),
    V = (() => {
      if (!B.months) return `Milestone`;
      let e = new Date(`${w}T12:00:00`);
      return isNaN(e.getTime())
        ? `–`
        : (e.setMonth(e.getMonth() + B.months),
          e.setDate(e.getDate() - 1),
          R(e));
    })(),
    H = (e, t) => M((n) => n.map((n) => (n.id === e ? { ...n, ...t } : n))),
    U = (e) => M((t) => t.filter((t) => t.id !== e)),
    W = (e) => {
      (M((t) => [
        ...t.filter((e) => e.kind === `product`),
        { id: u(), kind: `product`, ...e, timing: `advance` },
        ...t.filter((e) => e.kind !== `product`),
      ]),
        P(null));
    },
    G = j.some((e) => e.kind === `discount`),
    K = j.some((e) => e.kind === `minimum`),
    q = j.filter((e) => e.kind === `product`),
    J = j.find((e) => e.kind === `discount`),
    Y = j.find((e) => e.kind === `minimum`),
    X = 1 - Math.min(100, Math.max(0, c(J?.percent ?? 0))) / 100,
    ee =
      q
        .filter((e) => e.timing === `advance`)
        .reduce((e, t) => e + c(t.price), 0) * X,
    te = B.months || 1,
    Z =
      q.reduce((e, t) => {
        let n = s(t.repeat).perYear;
        return (
          e +
          (n ? c(t.price) * Math.max(1, Math.round((n * te) / 12)) : c(t.price))
        );
      }, 0) * X,
    Q = c(Y?.amount ?? 0),
    $ = Math.max(Z, Q);
  return (0, r.jsxs)(`div`, {
    className: [`ui-bsc`, x].filter(Boolean).join(` `),
    children: [
      (0, r.jsxs)(`div`, {
        className: `ui-bsc__head`,
        children: [
          (0, r.jsx)(`p`, {
            className: `ui-bsc__title`,
            dir: `auto`,
            children: e,
          }),
          (0, r.jsxs)(`div`, {
            className: `ui-bsc__summary`,
            children: [
              (0, r.jsx)(`input`, {
                className: `ui-bsc__phase`,
                value: S,
                onChange: (e) => C(e.target.value),
                "aria-label": `Phase name`,
                title: S,
                dir: `auto`,
                size: Math.max(6, Math.min(40, S.length)),
              }),
              (0, r.jsx)(`span`, {
                className: `ui-bsc__dot`,
                "aria-hidden": `true`,
                children: `·`,
              }),
              (0, r.jsx)(`span`, { className: `ui-bsc__date`, children: z(w) }),
              (0, r.jsx)(`svg`, {
                viewBox: `0 0 24 24`,
                "aria-hidden": `true`,
                children: (0, r.jsx)(`path`, { d: `M5 12h14m0 0-5-5m5 5-5 5` }),
              }),
              (0, r.jsx)(`span`, { className: `ui-bsc__end`, children: V }, V),
            ],
          }),
        ],
      }),
      (0, r.jsxs)(`div`, {
        className: `ui-bsc__fields`,
        children: [
          (0, r.jsxs)(`div`, {
            className: `ui-bsc__field`,
            children: [
              (0, r.jsx)(`span`, {
                className: `ui-bsc__label`,
                id: `ui-bsc-start`,
                children: `Start date`,
              }),
              (0, r.jsx)(O, {
                value: w,
                onChange: T,
                open: N === `date`,
                onOpenChange: (e) => P(e ? `date` : null),
                labelledBy: `ui-bsc-start`,
              }),
            ],
          }),
          (0, r.jsxs)(`div`, {
            className: `ui-bsc__field`,
            children: [
              (0, r.jsx)(`span`, {
                className: `ui-bsc__label`,
                id: `ui-bsc-duration`,
                children: `Duration`,
              }),
              (0, r.jsx)(_, {
                open: N === `duration`,
                onOpenChange: (e) => P(e ? `duration` : null),
                label: B.label,
                labelledBy: `ui-bsc-duration`,
                children: i.map((e) =>
                  (0, r.jsxs)(
                    `button`,
                    {
                      type: `button`,
                      role: `option`,
                      "aria-selected": e.id === E,
                      onClick: () => (D(e.id), P(null)),
                      children: [
                        e.label,
                        e.id === E && (0, r.jsx)(h, { d: `m6 12.5 4 4 8-9` }),
                      ],
                    },
                    e.id,
                  ),
                ),
              }),
            ],
          }),
        ],
      }),
      (0, r.jsxs)(`div`, {
        className: `ui-bsc__table`,
        role: `table`,
        "aria-label": `Billing lines`,
        children: [
          (0, r.jsxs)(`div`, {
            className: `ui-bsc__row ui-bsc__row--head`,
            role: `row`,
            children: [
              (0, r.jsx)(`span`, { role: `columnheader`, children: `Name` }),
              (0, r.jsx)(`span`, { role: `columnheader`, children: `Repeats` }),
              (0, r.jsx)(`span`, {
                role: `columnheader`,
                className: `ui-bsc__right`,
                children: `Price`,
              }),
            ],
          }),
          (0, r.jsx)(`div`, {
            className: `ui-bsc__rows-outer`,
            ref: I,
            children: (0, r.jsxs)(`div`, {
              ref: F,
              children: [
                j.length === 0 &&
                  (0, r.jsx)(`p`, {
                    className: `ui-bsc__empty`,
                    children: `No products yet – add one below.`,
                  }),
                j.map((e) =>
                  (0, r.jsxs)(
                    `div`,
                    {
                      className: `ui-bsc__row`,
                      role: `row`,
                      "data-kind": e.kind,
                      children: [
                        (0, r.jsxs)(`span`, {
                          role: `cell`,
                          className: `ui-bsc__name`,
                          children: [
                            e.kind !== `product` &&
                              (0, r.jsx)(`span`, {
                                className: `ui-bsc__tag`,
                                "aria-hidden": `true`,
                                children: (0, r.jsx)(h, {
                                  d: e.kind === `discount` ? p : m,
                                }),
                              }),
                            (0, r.jsx)(`span`, {
                              className: `ui-bsc__name-text`,
                              dir: `auto`,
                              title: e.name,
                              children: e.name,
                            }),
                          ],
                        }),
                        (0, r.jsx)(`span`, {
                          role: `cell`,
                          children:
                            e.kind === `product`
                              ? (0, r.jsx)(_, {
                                  inline: !0,
                                  open: N === `repeat:${e.id}`,
                                  onOpenChange: (t) =>
                                    P(t ? `repeat:${e.id}` : null),
                                  ariaLabel: `${e.name} repeats: ${s(e.repeat).label}`,
                                  label: (0, r.jsxs)(r.Fragment, {
                                    children: [
                                      (0, r.jsx)(h, { d: f }),
                                      s(e.repeat).label,
                                    ],
                                  }),
                                  children: a.map((t) =>
                                    (0, r.jsxs)(
                                      `button`,
                                      {
                                        type: `button`,
                                        role: `option`,
                                        "aria-selected":
                                          t.id === s(e.repeat).id,
                                        onClick: () => (
                                          H(e.id, { repeat: t.id }),
                                          P(null)
                                        ),
                                        children: [
                                          t.label,
                                          t.id === s(e.repeat).id &&
                                            (0, r.jsx)(h, {
                                              d: `m6 12.5 4 4 8-9`,
                                            }),
                                        ],
                                      },
                                      t.id,
                                    ),
                                  ),
                                })
                              : (0, r.jsx)(`span`, {
                                  className: `ui-bsc__muted`,
                                  children:
                                    e.kind === `discount`
                                      ? `Whole phase`
                                      : `Per phase`,
                                }),
                        }),
                        (0, r.jsxs)(`span`, {
                          role: `cell`,
                          className: `ui-bsc__price`,
                          children: [
                            (0, r.jsxs)(`span`, {
                              className: `ui-bsc__price-main`,
                              children: [
                                e.kind === `product` &&
                                  (0, r.jsxs)(r.Fragment, {
                                    children: [
                                      (0, r.jsx)(g, {
                                        value: e.price,
                                        prefix: l,
                                        onChange: (t) => H(e.id, { price: t }),
                                        label: `${e.name} price`,
                                      }),
                                      (0, r.jsxs)(`span`, {
                                        className: `ui-bsc__muted`,
                                        children: [
                                          `/ `,
                                          s(e.repeat).id === `once`
                                            ? `once`
                                            : s(e.repeat)
                                                .label.toLowerCase()
                                                .replace(`ly`, ``),
                                        ],
                                      }),
                                    ],
                                  }),
                                e.kind === `discount` &&
                                  (0, r.jsxs)(r.Fragment, {
                                    children: [
                                      (0, r.jsx)(g, {
                                        value: e.percent,
                                        suffix: `%`,
                                        max: 100,
                                        onChange: (t) =>
                                          H(e.id, { percent: t }),
                                        label: `Discount percent`,
                                      }),
                                      (0, r.jsx)(`span`, {
                                        className: `ui-bsc__muted`,
                                        children: `off`,
                                      }),
                                    ],
                                  }),
                                e.kind === `minimum` &&
                                  (0, r.jsxs)(r.Fragment, {
                                    children: [
                                      (0, r.jsx)(g, {
                                        value: e.amount,
                                        prefix: l,
                                        onChange: (t) => H(e.id, { amount: t }),
                                        label: `Minimum commitment`,
                                      }),
                                      (0, r.jsx)(`span`, {
                                        className: `ui-bsc__muted`,
                                        children: `minimum`,
                                      }),
                                    ],
                                  }),
                                (0, r.jsx)(`button`, {
                                  type: `button`,
                                  className: `ui-bsc__remove`,
                                  "aria-label": `Remove ${e.name}`,
                                  onClick: () => U(e.id),
                                  children: (0, r.jsx)(h, {
                                    d: `M7 7l10 10M17 7 7 17`,
                                  }),
                                }),
                              ],
                            }),
                            e.kind === `product` &&
                              (0, r.jsx)(_, {
                                inline: !0,
                                align: `end`,
                                wrapClass: `ui-bsc__timing`,
                                open: N === `timing:${e.id}`,
                                onOpenChange: (t) =>
                                  P(t ? `timing:${e.id}` : null),
                                ariaLabel: `${e.name} billed: ${e.timing === `arrears` ? `in arrears` : `in advance`}`,
                                label:
                                  e.timing === `arrears`
                                    ? `Billed in arrears`
                                    : `Billed in advance`,
                                children: [`advance`, `arrears`].map((t) =>
                                  (0, r.jsxs)(
                                    `button`,
                                    {
                                      type: `button`,
                                      role: `option`,
                                      "aria-selected": t === e.timing,
                                      onClick: () => (
                                        H(e.id, { timing: t }),
                                        P(null)
                                      ),
                                      children: [
                                        t === `advance`
                                          ? `Billed in advance`
                                          : `Billed in arrears`,
                                        t === e.timing &&
                                          (0, r.jsx)(h, {
                                            d: `m6 12.5 4 4 8-9`,
                                          }),
                                      ],
                                    },
                                    t,
                                  ),
                                ),
                              }),
                          ],
                        }),
                      ],
                    },
                    e.id,
                  ),
                ),
              ],
            }),
          }),
        ],
      }),
      (0, r.jsxs)(`div`, {
        className: `ui-bsc__actions`,
        children: [
          (0, r.jsxs)(_, {
            open: N === `product`,
            onOpenChange: (e) => P(e ? `product` : null),
            label: (0, r.jsxs)(r.Fragment, {
              children: [
                (0, r.jsx)(h, { d: `M12 5.5v13M5.5 12h13` }),
                `Add product`,
              ],
            }),
            button: !0,
            up: !0,
            children: [
              d.length === 0 &&
                (0, r.jsx)(`p`, {
                  className: `ui-bsc__menu-empty`,
                  children: `No products to add`,
                }),
              d.map((e, t) =>
                (0, r.jsx)(
                  `button`,
                  {
                    type: `button`,
                    role: `option`,
                    "aria-selected": !1,
                    onClick: () => W(e),
                    children: (0, r.jsxs)(`span`, {
                      children: [
                        e.name,
                        (0, r.jsxs)(`small`, {
                          children: [
                            L(e.price),
                            ` · `,
                            s(e.repeat).label.toLowerCase(),
                          ],
                        }),
                      ],
                    }),
                  },
                  `${e.name}-${t}`,
                ),
              ),
            ],
          }),
          (0, r.jsx)(`span`, { className: `ui-bsc__spacer` }),
          (0, r.jsxs)(`button`, {
            type: `button`,
            className: `ui-bsc__btn`,
            disabled: G,
            onClick: () =>
              M((e) => [
                ...e,
                { id: u(), kind: `discount`, name: `Discount`, percent: 10 },
              ]),
            children: [(0, r.jsx)(h, { d: p }), `Add discount`],
          }),
          (0, r.jsxs)(`button`, {
            type: `button`,
            className: `ui-bsc__btn`,
            disabled: K,
            onClick: () =>
              M((e) => [
                ...e,
                {
                  id: u(),
                  kind: `minimum`,
                  name: `Minimum commitment`,
                  amount: 1e4,
                },
              ]),
            children: [(0, r.jsx)(h, { d: m }), `Add minimum`],
          }),
        ],
      }),
      (0, r.jsxs)(`div`, {
        className: `ui-bsc__totals`,
        "aria-live": `polite`,
        children: [
          (0, r.jsxs)(`span`, {
            className: `ui-bsc__total`,
            children: [
              (0, r.jsx)(`span`, {
                className: `ui-bsc__total-label`,
                children: `First invoice`,
              }),
              (0, r.jsx)(`b`, { children: L(ee) }),
            ],
          }),
          (0, r.jsxs)(`span`, {
            className: `ui-bsc__total ui-bsc__total--phase`,
            children: [
              Y &&
                $ === Q &&
                Z < Q &&
                (0, r.jsx)(`em`, { children: `Minimum applies` }),
              (0, r.jsx)(`span`, {
                className: `ui-bsc__total-label`,
                children: B.months ? `Phase total (${B.label})` : `Phase total`,
              }),
              (0, r.jsx)(`b`, { children: L($) }),
            ],
          }),
        ],
      }),
    ],
  });
}
var f = `M17 3.5 19.5 6 17 8.5M19.5 6H9a5 5 0 0 0-5 5M7 20.5 4.5 18 7 15.5M4.5 18H15a5 5 0 0 0 5-5`,
  p = `M9 15 15 9M9.5 9.5h.01M14.5 14.5h.01M12 3l2.1 1.6 2.6-.2.9 2.5 2.3 1.2-.4 2.6L21 12.6l-1.5 2.1.4 2.6-2.3 1.2-.9 2.5-2.6-.2L12 21.4l-2.1-1.6-2.6.2-.9-2.5L4.1 16.3l.4-2.6L3 12l1.5-2.1-.4-2.6 2.3-1.2.9-2.5 2.6.2Z`,
  m = `M5 19.5h14M7 15.5h10M9 11.5h6M10 7.5h4M12 4v1`,
  h = ({ d: e }) =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, { d: e }),
    });
function g({ value: e, onChange: t, prefix: i, suffix: a, max: o, label: s }) {
  let [c, l] = (0, n.useState)(null),
    u = Math.min(o ?? 1 / 0, Number.isFinite(e) ? e : 0),
    d = c === null && u < 0,
    f =
      c ??
      Math.abs(u).toLocaleString(`en-US`, {
        minimumFractionDigits: a ? 0 : 2,
        maximumFractionDigits: 2,
      });
  return (0, r.jsxs)(`span`, {
    className: `ui-bsc__num`,
    children: [
      d && `-`,
      i,
      (0, r.jsx)(`input`, {
        value: f,
        inputMode: `decimal`,
        "aria-label": s,
        size: Math.max(2, f.length),
        onFocus: () => l(String(u)),
        onChange: (e) => l(e.target.value.replace(/[^\d.]/g, ``)),
        onBlur: () => {
          (t(Math.max(0, Math.min(o ?? 1 / 0, parseFloat(c ?? ``) || 0))),
            l(null));
        },
        onKeyDown: (e) => e.key === `Enter` && e.target.blur(),
      }),
      a,
    ],
  });
}
function _({
  open: e,
  onOpenChange: t,
  label: i,
  labelledBy: a,
  ariaLabel: o,
  accent: s,
  button: c,
  inline: l,
  align: u,
  wrapClass: d,
  up: f,
  children: p,
}) {
  let m = (0, n.useRef)(null),
    g = (0, n.useRef)(null),
    _ = (0, n.useRef)(!1);
  return (
    (0, n.useEffect)(() => {
      if (!e) return;
      let n = (e) => !m.current?.contains(e.target) && t(!1),
        r = (e) => {
          e.key === `Escape` && (t(!1), g.current?.focus());
        };
      return (
        document.addEventListener(`pointerdown`, n),
        document.addEventListener(`keydown`, r),
        () => {
          (document.removeEventListener(`pointerdown`, n),
            document.removeEventListener(`keydown`, r));
        }
      );
    }, [e, t]),
    (0, n.useEffect)(() => {
      if (e) {
        let e = m.current?.querySelector(`[role="listbox"]`);
        (
          e?.querySelector(`[aria-selected="true"]`) ??
          e?.querySelector(`button`)
        )?.focus({ preventScroll: !0 });
      } else
        _.current &&
          (document.activeElement === document.body ||
            m.current?.contains(document.activeElement)) &&
          g.current?.focus();
      _.current = e;
    }, [e]),
    (0, r.jsxs)(`div`, {
      className: d ? `ui-bsc__dd ${d}` : `ui-bsc__dd`,
      ref: m,
      "data-align": u,
      children: [
        (0, r.jsxs)(`button`, {
          ref: g,
          type: `button`,
          className: c
            ? `ui-bsc__btn`
            : l
              ? `ui-bsc__inline`
              : s
                ? `ui-bsc__select ui-bsc__select--accent`
                : `ui-bsc__select`,
          "aria-haspopup": `listbox`,
          "aria-expanded": e,
          "aria-labelledby": a,
          "aria-label": o,
          onClick: () => t(!e),
          children: [
            (0, r.jsx)(`span`, {
              className: `ui-bsc__select-label`,
              children: i,
            }),
            !c && (0, r.jsx)(h, { d: `m7 10 5 5 5-5` }),
          ],
        }),
        e &&
          (0, r.jsx)(`div`, {
            className: `ui-bsc__menu`,
            role: `listbox`,
            "data-up": f ? `` : void 0,
            onKeyDown: (e) => {
              let t = [
                  ...e.currentTarget.querySelectorAll(`button:not(:disabled)`),
                ],
                n = t.indexOf(document.activeElement),
                r = {
                  ArrowDown: (n + 1) % t.length,
                  ArrowUp: (n - 1 + t.length) % t.length,
                  Home: 0,
                  End: t.length - 1,
                }[e.key];
              r !== void 0 && t.length && (e.preventDefault(), t[r].focus());
            },
            children: p,
          }),
      ],
    })
  );
}
var v = (e) => new Date(e.getFullYear(), e.getMonth(), e.getDate(), 12),
  y = (e) =>
    `${e.getFullYear()}-${String(e.getMonth() + 1).padStart(2, `0`)}-${String(e.getDate()).padStart(2, `0`)}`,
  b = (e, t) => y(e) === y(t),
  x = (e, t) => new Date(e.getFullYear(), e.getMonth(), e.getDate() + t, 12),
  S = (e, t) => {
    let n = new Date(e.getFullYear(), e.getMonth() + t + 1, 0).getDate();
    return new Date(
      e.getFullYear(),
      e.getMonth() + t,
      Math.min(e.getDate(), n),
      12,
    );
  },
  C = [`Mo`, `Tu`, `We`, `Th`, `Fr`, `Sa`, `Su`],
  w = [
    `Monday`,
    `Tuesday`,
    `Wednesday`,
    `Thursday`,
    `Friday`,
    `Saturday`,
    `Sunday`,
  ],
  T = new Intl.DateTimeFormat(`en-GB`, {
    day: `numeric`,
    month: `short`,
    year: `numeric`,
  }),
  E = new Intl.DateTimeFormat(`en-GB`, {
    weekday: `long`,
    day: `numeric`,
    month: `long`,
    year: `numeric`,
  }),
  D = new Intl.DateTimeFormat(`en-GB`, { month: `long`, year: `numeric` });
function O({ value: e, onChange: t, open: i, onOpenChange: a, labelledBy: o }) {
  let s = (0, n.useRef)(null),
    c = (0, n.useRef)(null),
    l = (0, n.useRef)(null),
    u = (0, n.useRef)(!1),
    d = new Date(`${e}T12:00:00`),
    f = isNaN(d.getTime()) ? null : d,
    [p, m] = (0, n.useState)(() => f ?? v(new Date())),
    g = `${o}-value`;
  ((0, n.useEffect)(() => {
    i && (m(f ?? v(new Date())), (u.current = !0));
  }, [i]),
    (0, n.useEffect)(() => {
      i &&
        u.current &&
        ((u.current = !1),
        l.current
          ?.querySelector(`[tabindex="0"]`)
          ?.focus({ preventScroll: !0 }));
    }, [i, p]),
    (0, n.useEffect)(() => {
      if (!i) return;
      let e = (e) => !s.current?.contains(e.target) && a(!1),
        t = (e) => {
          e.key === `Escape` && (a(!1), c.current?.focus());
        };
      return (
        document.addEventListener(`pointerdown`, e),
        document.addEventListener(`keydown`, t),
        () => {
          (document.removeEventListener(`pointerdown`, e),
            document.removeEventListener(`keydown`, t));
        }
      );
    }, [i, a]));
  let _ = (e) => {
      (t(y(e)), a(!1), c.current?.focus());
    },
    O = (e) => {
      let t = (p.getDay() + 6) % 7,
        n =
          e.key === `ArrowLeft`
            ? x(p, -1)
            : e.key === `ArrowRight`
              ? x(p, 1)
              : e.key === `ArrowUp`
                ? x(p, -7)
                : e.key === `ArrowDown`
                  ? x(p, 7)
                  : e.key === `Home`
                    ? x(p, -t)
                    : e.key === `End`
                      ? x(p, 6 - t)
                      : e.key === `PageUp`
                        ? S(p, e.shiftKey ? -12 : -1)
                        : e.key === `PageDown`
                          ? S(p, e.shiftKey ? 12 : 1)
                          : null;
      n && (e.preventDefault(), (u.current = !0), m(n));
    },
    k = new Date(p.getFullYear(), p.getMonth(), 1, 12),
    A = x(k, -((k.getDay() + 6) % 7)),
    j = Array.from({ length: 42 }, (e, t) => x(A, t)),
    M = v(new Date());
  return (0, r.jsxs)(`div`, {
    className: `ui-bsc__dd`,
    ref: s,
    children: [
      (0, r.jsxs)(`button`, {
        ref: c,
        type: `button`,
        className: `ui-bsc__input`,
        "aria-haspopup": `dialog`,
        "aria-expanded": i,
        "aria-labelledby": `${o} ${g}`,
        onClick: () => a(!i),
        children: [
          (0, r.jsx)(`span`, {
            id: g,
            className: `ui-bsc__input-value`,
            children: f ? T.format(f) : `Pick a date`,
          }),
          (0, r.jsx)(h, {
            d: `M7 4v3M17 4v3M4.5 9.5h15M6 6h12a1.5 1.5 0 0 1 1.5 1.5v11A1.5 1.5 0 0 1 18 20H6a1.5 1.5 0 0 1-1.5-1.5v-11A1.5 1.5 0 0 1 6 6Z`,
          }),
        ],
      }),
      i &&
        (0, r.jsxs)(`div`, {
          className: `ui-bsc__menu ui-bsc__cal`,
          role: `dialog`,
          "aria-label": `Choose a start date`,
          children: [
            (0, r.jsxs)(`div`, {
              className: `ui-bsc__cal-head`,
              children: [
                (0, r.jsx)(`span`, {
                  "aria-live": `polite`,
                  children: D.format(p),
                }),
                (0, r.jsxs)(`span`, {
                  className: `ui-bsc__cal-nav`,
                  children: [
                    (0, r.jsx)(`button`, {
                      type: `button`,
                      "aria-label": `Previous month`,
                      onClick: () => m(S(p, -1)),
                      children: (0, r.jsx)(h, { d: `m14.5 6-6 6 6 6` }),
                    }),
                    (0, r.jsx)(`button`, {
                      type: `button`,
                      "aria-label": `Next month`,
                      onClick: () => m(S(p, 1)),
                      children: (0, r.jsx)(h, { d: `m9.5 6 6 6-6 6` }),
                    }),
                  ],
                }),
              ],
            }),
            (0, r.jsxs)(`div`, {
              ref: l,
              className: `ui-bsc__cal-grid`,
              role: `grid`,
              "aria-label": D.format(p),
              onKeyDown: O,
              children: [
                (0, r.jsx)(`div`, {
                  role: `row`,
                  className: `ui-bsc__cal-row`,
                  children: C.map((e, t) =>
                    (0, r.jsx)(
                      `span`,
                      {
                        role: `columnheader`,
                        className: `ui-bsc__cal-dow`,
                        "aria-label": w[t],
                        children: e,
                      },
                      e,
                    ),
                  ),
                }),
                Array.from({ length: 6 }, (e, t) =>
                  (0, r.jsx)(
                    `div`,
                    {
                      role: `row`,
                      className: `ui-bsc__cal-row`,
                      children: j.slice(t * 7, t * 7 + 7).map((e) => {
                        let t = !!f && b(e, f);
                        return (0, r.jsx)(
                          `span`,
                          {
                            role: `gridcell`,
                            "aria-selected": t,
                            children: (0, r.jsx)(`button`, {
                              type: `button`,
                              className: `ui-bsc__cal-day`,
                              tabIndex: b(e, p) ? 0 : -1,
                              "aria-label": E.format(e),
                              "aria-current": b(e, M) ? `date` : void 0,
                              "data-picked": t || void 0,
                              "data-out":
                                e.getMonth() !== p.getMonth() || void 0,
                              onClick: () => _(e),
                              children: e.getDate(),
                            }),
                          },
                          y(e),
                        );
                      }),
                    },
                    t,
                  ),
                ),
              ],
            }),
          ],
        }),
    ],
  });
}
function k(e) {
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
var A = "";
function j() {
  return (0, r.jsx)(`div`, {
    className: `billing-schedule-demo`,
    children: (0, r.jsx)(d, {}),
  });
}
export const BillingScheduleDemo = j;
export default BillingScheduleDemo;
