// @ts-nocheck
"use client";
// Reconstructed from the public affectUI demo bundle for compact-breakdown.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

const n = React,
  r = JSXRuntime,
  i = (e) =>
    new Intl.NumberFormat(`en-US`, { maximumFractionDigits: 0 }).format(e),
  a = [
    `var(--ui-cbc-c1)`,
    `var(--ui-cbc-c2)`,
    `var(--ui-cbc-c3)`,
    `var(--ui-cbc-c4)`,
    `var(--ui-cbc-c5)`,
  ],
  o = `cubic-bezier(0.22, 1, 0.36, 1)`,
  s = (e) => 1 - (1 - e) ** 4,
  c = () =>
    typeof window < `u` &&
    window.matchMedia(`(prefers-reduced-motion: reduce)`).matches,
  l = (e) => e.id ?? e.label,
  u = (e) => (Number.isFinite(e) ? Math.max(0, e) : 0),
  d = (e) =>
    e > 0 && e < 1 ? `<1%` : e > 99 && e < 100 ? `>99%` : `${Math.round(e)}%`;
function f(e, t, r) {
  let [i, a] = (0, n.useState)(() =>
      Object.fromEntries(Object.keys(e).map((e) => [e, 0])),
    ),
    o = (0, n.useRef)(i),
    l = (0, n.useRef)(!1),
    u = JSON.stringify(e);
  return (
    (0, n.useEffect)(() => {
      let e = JSON.parse(u),
        n = { ...o.current };
      if (c()) {
        ((o.current = e), a(e));
        return;
      }
      let i = l.current ? r : t;
      l.current = !0;
      let d = performance.now(),
        f = 0,
        p = (t) => {
          let r = Math.min(1, (t - d) / i),
            c = s(r),
            l = {};
          for (let t in e) l[t] = (n[t] ?? 0) + (e[t] - (n[t] ?? 0)) * c;
          ((o.current = l), a(l), r < 1 && (f = requestAnimationFrame(p)));
        };
      return ((f = requestAnimationFrame(p)), () => cancelAnimationFrame(f));
    }, [u]),
    i
  );
}
function p({
  title: e = `Breakdown`,
  items: t,
  periods: s,
  period: p,
  defaultPeriod: h,
  onPeriodChange: g,
  delta: _,
  format: v = i,
  totalLabel: y = `Total`,
  footer: b,
  className: x,
}) {
  let S = (0, n.useId)(),
    [C, w] = (0, n.useState)(h ?? s?.[0]?.id),
    T = p ?? C,
    [E, D] = (0, n.useState)(null),
    O = (0, n.useRef)([]),
    k = new Map(),
    A = t.map((e) => {
      let t = l(e),
        n = k.get(t) ?? 0;
      return (k.set(t, n + 1), { item: e, key: n ? `${t}#${n}` : t });
    });
  for (let { item: e, key: t } of A) {
    let n = O.current.find((e) => e.key === t);
    n
      ? ((n.label = e.label), e.color && (n.color = e.color))
      : O.current.push({
          key: t,
          label: e.label,
          color: e.color ?? a[O.current.length] ?? `var(--ui-cbc-c5)`,
        });
  }
  let j = new Map(A.map(({ item: e, key: t }) => [t, u(e.value)])),
    M = [...j.values()].reduce((e, t) => e + t, 0),
    N = E !== null && j.has(E) ? E : null,
    P = { "#total": M, "#figure": N ? (j.get(N) ?? 0) : M };
  for (let e of O.current) P[e.key] = j.get(e.key) ?? 0;
  let F = f(P, 900, 620),
    I = Math.max(F[`#total`] ?? 0, 1e-4),
    L = O.current
      .map((e) => ({ ...e, value: j.get(e.key) ?? 0, leaving: !j.has(e.key) }))
      .filter((e) => !e.leaving || (F[e.key] ?? 0) > 0.5)
      .sort(
        (e, t) => Number(e.leaving) - Number(t.leaving) || t.value - e.value,
      ),
    R = L.map((e) => e.key).join(`|`),
    z = L.find((e) => !e.leaving && e.value > 0),
    B = (0, n.useRef)(new Map()),
    V = (0, n.useRef)(new Map());
  (0, n.useLayoutEffect)(() => {
    let e = new Map();
    (B.current.forEach((t, n) => e.set(n, t.offsetTop)),
      c() ||
        e.forEach((e, t) => {
          let n = V.current.get(t),
            r = B.current.get(t);
          r &&
            n !== void 0 &&
            n !== e &&
            r.animate(
              [{ transform: `translateY(${n - e}px)` }, { transform: `none` }],
              { duration: 560, easing: o },
            );
        }),
      (V.current = e));
  }, [R]);
  let H = (0, n.useRef)(null),
    U = (0, n.useRef)(null),
    W = (0, n.useRef)(!1);
  (0, n.useLayoutEffect)(() => {
    let e = H.current,
      t = U.current,
      n = e?.querySelector(`[aria-checked="true"]`);
    if (!e || !t || !n) return;
    let r = () => {
      (W.current || (t.style.transition = `none`),
        (t.style.width = `${n.offsetWidth}px`),
        (t.style.height = `${n.offsetHeight}px`),
        (t.style.transform = `translate(${n.offsetLeft}px, ${n.offsetTop}px)`),
        (t.style.opacity = `1`),
        (W.current ||= (t.offsetWidth, (t.style.transition = ``), !0)));
    };
    r();
    let i = new ResizeObserver(r);
    return (i.observe(e), () => i.disconnect());
  }, [T, s?.length]);
  let G = (e) => {
      (p === void 0 && w(e), g?.(e));
    },
    K = (e) => {
      if (!s?.length) return;
      let t = s.findIndex((e) => e.id === T),
        n =
          e.key === `ArrowRight` || e.key === `ArrowDown`
            ? t + 1
            : e.key === `ArrowLeft` || e.key === `ArrowUp`
              ? t - 1
              : e.key === `Home`
                ? 0
                : e.key === `End`
                  ? s.length - 1
                  : null;
      if (n === null) return;
      e.preventDefault();
      let r = s[(n + s.length) % s.length];
      (G(r.id),
        requestAnimationFrame(() =>
          H.current?.querySelector(`[aria-checked="true"]`)?.focus(),
        ));
    },
    q = N ? L.find((e) => e.key === N) : void 0,
    J = (e) => ((F[e] ?? 0) / I) * 100,
    Y = _ !== void 0 && Number.isFinite(_),
    X = (_ ?? 0) >= 0;
  return (0, r.jsxs)(`div`, {
    className: [`ui-cbc`, x].filter(Boolean).join(` `),
    role: `group`,
    "aria-labelledby": `${S}-title`,
    children: [
      (0, r.jsxs)(`div`, {
        className: `ui-cbc__body`,
        children: [
          (0, r.jsxs)(`header`, {
            className: `ui-cbc__head`,
            children: [
              (0, r.jsx)(`h3`, {
                id: `${S}-title`,
                className: `ui-cbc__title`,
                title: e,
                dir: `auto`,
                children: e,
              }),
              s &&
                s.length > 1 &&
                (0, r.jsxs)(`div`, {
                  ref: H,
                  className: `ui-cbc__switch`,
                  role: `radiogroup`,
                  "aria-label": `Period`,
                  onKeyDown: K,
                  children: [
                    (0, r.jsx)(`span`, {
                      ref: U,
                      className: `ui-cbc__pill`,
                      "aria-hidden": `true`,
                    }),
                    s.map((e) =>
                      (0, r.jsx)(
                        `button`,
                        {
                          type: `button`,
                          role: `radio`,
                          "aria-checked": e.id === T,
                          tabIndex: e.id === T ? 0 : -1,
                          className: `ui-cbc__option`,
                          title: e.label,
                          onClick: () => G(e.id),
                          children: e.label,
                        },
                        e.id,
                      ),
                    ),
                  ],
                }),
            ],
          }),
          (0, r.jsxs)(`div`, {
            className: `ui-cbc__figure`,
            children: [
              (0, r.jsx)(`p`, {
                className: `ui-cbc__big`,
                "aria-hidden": `true`,
                children: v(F[`#figure`] ?? 0),
              }),
              Y &&
                !q &&
                (0, r.jsxs)(
                  `span`,
                  {
                    className: `ui-cbc__delta`,
                    "data-up": X || void 0,
                    children: [
                      (0, r.jsx)(`svg`, {
                        viewBox: `0 0 12 12`,
                        "aria-hidden": `true`,
                        children: (0, r.jsx)(`path`, {
                          d: X
                            ? `M6 9.5v-7M2.8 5.6 6 2.4l3.2 3.2`
                            : `M6 2.5v7M2.8 6.4 6 9.6l3.2-3.2`,
                        }),
                      }),
                      Math.abs(_ ?? 0).toLocaleString(`en-US`, {
                        maximumFractionDigits: 1,
                      }),
                      `%`,
                    ],
                  },
                  `${T}-${_}`,
                ),
            ],
          }),
          (0, r.jsx)(`p`, {
            className: `ui-cbc__caption`,
            "aria-hidden": `true`,
            children: (0, r.jsx)(
              `span`,
              {
                className: `ui-cbc__caption-in`,
                children: q
                  ? (0, r.jsxs)(r.Fragment, {
                      children: [
                        (0, r.jsx)(`i`, {
                          className: `ui-cbc__swatch`,
                          style: { background: q.color },
                        }),
                        (0, r.jsx)(`span`, {
                          className: `ui-cbc__caption-label`,
                          dir: `auto`,
                          children: q.label,
                        }),
                        (0, r.jsxs)(`span`, {
                          className: `ui-cbc__caption-share`,
                          children: [`· `, d(J(q.key))],
                        }),
                      ],
                    })
                  : y,
              },
              q?.key ?? `#total`,
            ),
          }),
          (0, r.jsxs)(`p`, {
            className: `ui-cbc__sr`,
            children: [
              y,
              `: `,
              v(M),
              Y
                ? `, ${X ? `up` : `down`} ${Math.abs(_ ?? 0).toLocaleString(`en-US`, { maximumFractionDigits: 1 })}% against the previous period`
                : ``,
            ],
          }),
          (0, r.jsx)(`div`, {
            className: `ui-cbc__bar`,
            "data-active": N ? `` : void 0,
            "aria-hidden": `true`,
            onPointerLeave: () => D(null),
            children: O.current.map((e) => {
              let t = J(e.key);
              return t > 0.05
                ? (0, r.jsx)(
                    `span`,
                    {
                      className: `ui-cbc__seg`,
                      "data-active": e.key === N || void 0,
                      style: { flexGrow: t, background: e.color },
                      onPointerEnter: () => j.has(e.key) && D(e.key),
                    },
                    e.key,
                  )
                : null;
            }),
          }),
          (0, r.jsx)(`ul`, {
            className: `ui-cbc__list`,
            "data-active": N ? `` : void 0,
            onPointerLeave: () => D(null),
            children: L.map((e) =>
              (0, r.jsx)(
                `li`,
                {
                  ref: (t) => {
                    t ? B.current.set(e.key, t) : B.current.delete(e.key);
                  },
                  className: `ui-cbc__row`,
                  "data-leaving": e.leaving || void 0,
                  children: (0, r.jsxs)(`div`, {
                    className: `ui-cbc__item`,
                    tabIndex: e.leaving ? -1 : 0,
                    "data-active": e.key === N || void 0,
                    onPointerEnter: () => !e.leaving && D(e.key),
                    onFocus: () => !e.leaving && D(e.key),
                    onBlur: () => D(null),
                    children: [
                      (0, r.jsx)(`i`, {
                        className: `ui-cbc__swatch`,
                        style: { background: e.color },
                      }),
                      (0, r.jsx)(`span`, {
                        className: `ui-cbc__label`,
                        title: e.label,
                        dir: `auto`,
                        children: e.label,
                      }),
                      (0, r.jsx)(`span`, {
                        className: `ui-cbc__value`,
                        children: v(F[e.key] ?? 0),
                      }),
                      (0, r.jsx)(`span`, {
                        className: `ui-cbc__share`,
                        children: d(J(e.key)),
                      }),
                    ],
                  }),
                },
                e.key,
              ),
            ),
          }),
        ],
      }),
      b !== null &&
        (0, r.jsx)(`div`, {
          className: `ui-cbc__foot`,
          children:
            b ??
            (z &&
              (0, r.jsxs)(
                `span`,
                {
                  className: `ui-cbc__foot-in`,
                  children: [
                    `Largest: `,
                    (0, r.jsx)(`b`, {
                      title: z.label,
                      dir: `auto`,
                      children: z.label,
                    }),
                  ],
                },
                z.key,
              )),
        }),
    ],
  });
}
var m = "",
  h = [
    { id: `7d`, label: `7d` },
    { id: `30d`, label: `30d` },
    { id: `90d`, label: `90d` },
  ],
  g = {
    "7d": {
      delta: 12.4,
      items: [
        { label: `Direct`, value: 4820 },
        { label: `Organic search`, value: 3910 },
        { label: `Referrals`, value: 2240 },
        { label: `Social`, value: 1680 },
        { label: `Email`, value: 940 },
      ],
    },
    "30d": {
      delta: 8.1,
      items: [
        { label: `Organic search`, value: 18400 },
        { label: `Direct`, value: 16900 },
        { label: `Social`, value: 9800 },
        { label: `Referrals`, value: 7300 },
        { label: `Email`, value: 5200 },
      ],
    },
    "90d": {
      delta: -3.2,
      items: [
        { label: `Organic search`, value: 51200 },
        { label: `Social`, value: 38600 },
        { label: `Direct`, value: 36100 },
        { label: `Email`, value: 21400 },
        { label: `Referrals`, value: 16900 },
      ],
    },
  },
  _ = (e) => `$${Math.round(e).toLocaleString(`en-US`)}`;
function v() {
  let [e, t] = (0, n.useState)(`7d`),
    i = (0, n.useRef)(!1);
  (0, n.useEffect)(() => {
    let e = window.setInterval(() => {
      i.current ||
        t((e) => h[(h.findIndex((t) => t.id === e) + 1) % h.length].id);
    }, 2800);
    return () => window.clearInterval(e);
  }, []);
  let a = () => (i.current = !0);
  return (0, r.jsx)(`div`, {
    className: `cb-demo`,
    onPointerEnter: a,
    onPointerDownCapture: a,
    onKeyDownCapture: a,
    onFocusCapture: a,
    children: (0, r.jsx)(p, {
      title: `Revenue by channel`,
      periods: h,
      period: e,
      onPeriodChange: t,
      items: g[e].items,
      delta: g[e].delta,
      format: _,
      totalLabel: `Total revenue`,
    }),
  });
}
export const CompactBreakdownDemo = v;
export default CompactBreakdownDemo;
