// @ts-nocheck
"use client";
// Reconstructed from the public affectUI demo bundle for context-window.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

const n = React,
  r = JSXRuntime,
  i = [
    `var(--ui-cwc-c1)`,
    `var(--ui-cwc-c2)`,
    `var(--ui-cwc-c3)`,
    `var(--ui-cwc-c4)`,
    `var(--ui-cwc-c5)`,
    `var(--ui-cwc-c6)`,
  ],
  a = (e) => (typeof e == `number` && Number.isFinite(e) ? Math.max(0, e) : 0),
  o = (e) => {
    let t = a(e);
    return t >= 99995e4
      ? `${(t / 1e9).toFixed(1)}B`
      : t >= 999950
        ? `${(t / 1e6).toFixed(1)}M`
        : t >= 1e3
          ? `${(t / 1e3).toFixed(1)}K`
          : `${Math.round(t)}`;
  },
  s = (e) => o(e).replace(/\.0(?=[KMB]$)/, ``),
  c = (e) => Math.round(a(e)).toLocaleString(`en-US`),
  l = (e) => 1 - (1 - e) ** 4,
  u = () =>
    typeof window < `u` &&
    window.matchMedia(`(prefers-reduced-motion: reduce)`).matches,
  d = (e) => new Promise((t) => window.setTimeout(t, e));
function f(e, t) {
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
function p({ id: e, tone: t, children: i }) {
  let a = (0, n.useRef)({ id: e, tone: t, node: i }),
    [o, s] = (0, n.useState)(e),
    [c, l] = (0, n.useState)(null);
  return (
    o !== e && (s(e), l(a.current)),
    (a.current = { id: e, tone: t, node: i }),
    (0, n.useEffect)(() => {
      if (!c) return;
      let e = window.setTimeout(() => l(null), 260);
      return () => window.clearTimeout(e);
    }, [c]),
    (0, r.jsxs)(`span`, {
      className: `ui-cwc__swap`,
      children: [
        c &&
          (0, r.jsx)(
            `span`,
            {
              className: `ui-cwc__swap-item`,
              "data-out": ``,
              "data-tone": c.tone,
              "aria-hidden": `true`,
              children: c.node,
            },
            `out-${c.id}`,
          ),
        (0, r.jsx)(
          `span`,
          { className: `ui-cwc__swap-item`, "data-tone": t, children: i },
          e,
        ),
      ],
    })
  );
}
var m = {
    stroke: `currentColor`,
    strokeWidth: 1.1,
    strokeLinecap: `round`,
    strokeLinejoin: `round`,
  },
  ee = () =>
    (0, r.jsx)(`svg`, {
      className: `ui-cwc__chevron`,
      width: `16`,
      height: `16`,
      viewBox: `0 0 16 16`,
      fill: `none`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, { d: `m5 6.75 3 3 3-3`, ...m }),
    }),
  h = () =>
    (0, r.jsx)(`svg`, {
      width: `16`,
      height: `16`,
      viewBox: `0 0 16 16`,
      fill: `none`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, { d: `m5 5 6 6m0-6-6 6`, ...m }),
    }),
  te = () =>
    (0, r.jsx)(`svg`, {
      width: `12`,
      height: `12`,
      viewBox: `0 0 12 12`,
      fill: `none`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `m2.6 6.3 2.2 2.2 4.6-5`,
        ...m,
        strokeWidth: 1.3,
      }),
    }),
  ne = () =>
    (0, r.jsx)(`svg`, {
      width: `12`,
      height: `12`,
      viewBox: `0 0 12 12`,
      fill: `none`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `M6 1.5v3m0 0L4.6 3.1M6 4.5l1.4-1.4M6 10.5v-3m0 0L4.6 8.9M6 7.5l1.4 1.4M2 6h8`,
        ...m,
      }),
    }),
  re = () =>
    (0, r.jsx)(`svg`, {
      width: `16`,
      height: `16`,
      viewBox: `0 0 16 16`,
      fill: `none`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, { d: `M3.5 8h9M9 4.5 12.5 8 9 11.5`, ...m }),
    }),
  ie = (0, n.memo)(function ({ partId: e, items: t, leaving: n, onRemove: i }) {
    return (0, r.jsxs)(`ul`, {
      className: `ui-cwc__items`,
      children: [
        t.length === 0 &&
          (0, r.jsx)(`li`, {
            className: `ui-cwc__empty`,
            children: `Nothing attached`,
          }),
        t.map((t) =>
          (0, r.jsx)(
            `li`,
            {
              className: `ui-cwc__fold ui-cwc__fold--item`,
              "data-open": n[`${e}/${t.id}`] ? void 0 : ``,
              children: (0, r.jsx)(`div`, {
                className: `ui-cwc__clip`,
                children: (0, r.jsxs)(`div`, {
                  className: `ui-cwc__item`,
                  children: [
                    (0, r.jsx)(`span`, {
                      className: `ui-cwc__item-label`,
                      title: t.label,
                      dir: `auto`,
                      children: t.label,
                    }),
                    (0, r.jsx)(`span`, {
                      className: `ui-cwc__item-value`,
                      title: `${c(t.tokens)} tokens`,
                      children: o(t.tokens),
                    }),
                    (0, r.jsx)(`button`, {
                      type: `button`,
                      className: `ui-cwc__remove`,
                      "aria-label": `Remove ${t.label}`,
                      onClick: () => i(e, t.id),
                      children: (0, r.jsx)(h, {}),
                    }),
                  ],
                }),
              }),
            },
            t.id,
          ),
        ),
      ],
    });
  });
function g({
  parts: e,
  limit: t,
  title: l = `Context window`,
  model: m,
  modelIcon: h,
  onRemoveItem: g,
  onCompact: _,
  action: v,
  warnAt: oe = 0.8,
  cells: y = 216,
  columns: b = 36,
  className: se,
}) {
  let x = (0, n.useId)(),
    [S, ce] = (0, n.useState)({}),
    [C, le] = (0, n.useState)({}),
    [ue, w] = (0, n.useState)({}),
    [T, de] = (0, n.useState)(null),
    [fe, pe] = (0, n.useState)(null),
    [E, D] = (0, n.useState)(null),
    [O, k] = (0, n.useState)(null),
    A = (0, n.useRef)(!0);
  (0, n.useEffect)(
    () => (
      (A.current = !0),
      () => {
        A.current = !1;
      }
    ),
    [],
  );
  let me = (0, n.useMemo)(
      () =>
        Object.fromEntries(
          e.map((e) => [
            e.id,
            e.items?.filter((t) => g || !S[`${e.id}/${t.id}`]),
          ]),
        ),
      [e, S, g],
    ),
    j = e.map((e, t) => {
      let n = me[e.id],
        r = n ? n.reduce((e, t) => e + a(t.tokens), 0) : a(e.tokens);
      return {
        ...e,
        items: n,
        tokens: C[e.id] !== void 0 && !_ ? Math.min(r, C[e.id]) : r,
        color: e.color ?? i[t % i.length],
      };
    }),
    M = j.reduce((e, t) => e + t.tokens, 0),
    N = a(t),
    P = N > 0 ? M / N : 0,
    F = P >= 0.95 ? `full` : P >= oe ? `warn` : `ok`,
    I = j.find((e) => e.id === E) ?? null,
    L = { "#used": M, "#figure": I ? I.tokens : M };
  for (let e of j) L[e.id] = e.tokens;
  let R = f(L, 640),
    he = N / y,
    z = Array(y).fill(null),
    B = 0,
    V = 0;
  N > 0 &&
    j.forEach((e, t) => {
      B += e.tokens;
      let n = Math.min(
        y,
        Math.max(e.tokens > 0 ? V + 1 : V, Math.round(B / he)),
      );
      for (let e = V; e < n; e++) z[e] = t;
      V = n;
    });
  let H = async (e, t) => {
      let n = `${e}/${t}`;
      (w((e) => ({ ...e, [n]: !0 })),
        u() || (await d(240)),
        A.current &&
          (w(({ [n]: e, ...t }) => t),
          g ? g(e, t) : ce((e) => ({ ...e, [n]: !0 }))));
    },
    U = (0, n.useRef)(H);
  U.current = H;
  let ge = (0, n.useCallback)((e, t) => U.current(e, t), []),
    _e = async (e) => {
      if (T) return;
      de(e.id);
      let t = e.tokens;
      if (
        (await Promise.all([
          Promise.resolve(_?.(e.id)).catch(() => {}),
          d(u() ? 0 : 1300),
        ]),
        A.current)
      ) {
        if (
          (de(null),
          X((n) => ({ ...n, [e.id]: t })),
          $({ id: e.id, leaving: !1 }),
          _)
        )
          W.current = { id: e.id, before: t };
        else {
          let n = typeof e.compact == `number` ? e.compact : 0.3,
            r = Math.round(t * n);
          (le((t) => ({ ...t, [e.id]: r })),
            X((t) => ({ ...t, [e.id]: r })),
            k({ id: Date.now(), amount: t - r }));
        }
      }
    },
    W = (0, n.useRef)(null),
    G = W.current ? (j.find((e) => e.id === W.current?.id)?.tokens ?? 0) : 0;
  ((0, n.useEffect)(() => {
    let e = W.current;
    !e ||
      G >= e.before ||
      ((W.current = null),
      X((t) => ({ ...t, [e.id]: G })),
      k({ id: Date.now(), amount: e.before - G }));
  }, [G]),
    (0, n.useEffect)(() => {
      if (!O) return;
      let e = window.setTimeout(() => k(null), 3200);
      return () => window.clearTimeout(e);
    }, [O]));
  let K = Math.max(0, N - M),
    q = (0, r.jsxs)(r.Fragment, { children: [s(K), ` free`] }),
    J = `rest`,
    Y;
  T
    ? ((q = (0, r.jsx)(`span`, {
        className: `ui-cwc__shimmer`,
        "data-text": `Compacting…`,
        children: `Compacting…`,
      })),
      (J = `busy`))
    : I
      ? ((q = (0, r.jsxs)(`span`, {
          className: `ui-cwc__hot`,
          children: [
            (0, r.jsx)(`b`, { dir: `auto`, children: I.label }),
            (0, r.jsxs)(`span`, {
              children: [
                ` `,
                `·`,
                ` `,
                N > 0
                  ? ((I.tokens / N) * 100).toFixed(+(I.tokens / N < 0.1))
                  : 0,
                `% of the window`,
              ],
            }),
          ],
        })),
        (J = `hot-${I.id}`))
      : O
        ? ((q = (0, r.jsxs)(r.Fragment, {
            children: [
              `Saved `,
              (0, r.jsx)(`b`, { children: s(O.amount) }),
              ` tokens`,
            ],
          })),
          (J = `saved-${O.id}`),
          (Y = `ok`))
        : F !== `ok` &&
          ((q =
            F === `full`
              ? M > N
                ? `${s(M - N)} over the limit`
                : `Window is full`
              : `${s(K)} left`),
          (J = F),
          (Y = F));
  let [ve, X] = (0, n.useState)({}),
    Z = (e) => ve[e.id] !== void 0 && e.tokens <= ve[e.id],
    [Q, $] = (0, n.useState)(null);
  (0, n.useEffect)(() => {
    if (!Q) return;
    let e = window.setTimeout(
      () => $(Q.leaving ? null : { ...Q, leaving: !0 }),
      Q.leaving ? 420 : 1500,
    );
    return () => window.clearTimeout(e);
  }, [Q]);
  let ye = (e) =>
    (0, r.jsxs)(`button`, {
      type: `button`,
      className: `ui-cwc__compact`,
      "aria-label": Z(e) ? `${e.label} is compacted` : `Compact ${e.label}`,
      disabled: !!T || e.tokens === 0 || Z(e),
      "data-busy": T === e.id ? `` : void 0,
      "data-done": Z(e) ? `` : void 0,
      "data-leaving": Q?.id === e.id && Q.leaving ? `` : void 0,
      onClick: () => _e(e),
      onFocus: () => D(e.id),
      onBlur: () => D(null),
      children: [
        (0, r.jsx)(
          `span`,
          {
            className: `ui-cwc__compact-icon`,
            children:
              T === e.id
                ? (0, r.jsx)(`span`, { className: `ui-cwc__spinner` })
                : Z(e)
                  ? (0, r.jsx)(te, {})
                  : (0, r.jsx)(ne, {}),
          },
          T === e.id ? `icon-busy` : Z(e) ? `icon-done` : `icon-idle`,
        ),
        (0, r.jsx)(
          `span`,
          {
            className: `ui-cwc__compact-text`,
            children: Z(e) ? `Compacted` : `Compact`,
          },
          Z(e) ? `text-done` : `text-idle`,
        ),
      ],
    });
  return (0, r.jsxs)(`div`, {
    className: [`ui-cwc`, se].filter(Boolean).join(` `),
    role: `group`,
    "aria-labelledby": `${x}-title`,
    "data-level": F,
    onPointerLeave: () => D(null),
    children: [
      (0, r.jsxs)(`div`, {
        className: `ui-cwc__card`,
        children: [
          (0, r.jsxs)(`div`, {
            className: `ui-cwc__head`,
            children: [
              (0, r.jsx)(`span`, {
                id: `${x}-title`,
                className: `ui-cwc__title`,
                title: l,
                dir: `auto`,
                children: l,
              }),
              m &&
                (0, r.jsxs)(`span`, {
                  className: `ui-cwc__model`,
                  title: m,
                  children: [
                    h &&
                      (0, r.jsx)(`span`, {
                        className: `ui-cwc__model-icon`,
                        children: h,
                      }),
                    (0, r.jsx)(`span`, { children: m }),
                  ],
                }),
            ],
          }),
          (0, r.jsxs)(`div`, {
            className: `ui-cwc__figure`,
            children: [
              (0, r.jsx)(`span`, {
                className: `ui-cwc__big`,
                "aria-hidden": `true`,
                children: o(R[`#figure`] ?? M),
              }),
              (0, r.jsx)(`span`, {
                className: `ui-cwc__of`,
                "aria-hidden": `true`,
                children: (0, r.jsx)(p, {
                  id: I ? I.id : `total`,
                  children: I ? I.label : `of ${s(N)} tokens`,
                }),
              }),
              (0, r.jsxs)(`span`, {
                className: `ui-cwc__pill`,
                "aria-hidden": `true`,
                children: [
                  N > 0 ? Math.round(((R[`#used`] ?? M) / N) * 100) : 0,
                  `%`,
                ],
              }),
              (0, r.jsxs)(`span`, {
                className: `ui-cwc__sr`,
                children: [
                  s(M),
                  ` of `,
                  s(N),
                  ` tokens used,`,
                  ` `,
                  Math.round(P * 100),
                  ` percent`,
                ],
              }),
            ],
          }),
          (0, r.jsx)(`div`, {
            className: `ui-cwc__field`,
            "aria-hidden": `true`,
            "data-hot": I ? `` : void 0,
            style: {
              "--ui-cwc-cols": b,
              "--ui-cwc-cols-narrow": Math.max(8, Math.round((b * 2) / 3)),
            },
            children: z.map((e, t) => {
              let n = e === null ? null : j[e];
              return (0, r.jsx)(
                `span`,
                {
                  className: `ui-cwc__cell`,
                  "data-on": n && E === n.id ? `` : void 0,
                  "data-busy": n && T === n.id ? `` : void 0,
                  "data-free": n ? void 0 : ``,
                  style: {
                    "--i": t,
                    ...(n ? { "--ui-cwc-color": n.color } : {}),
                  },
                  onPointerEnter: (e) =>
                    e.pointerType === `mouse` && D(n ? n.id : null),
                },
                t,
              );
            }),
          }),
          (0, r.jsx)(`ul`, {
            className: `ui-cwc__parts`,
            children: j.map((e) => {
              let t = !!e.items,
                n = fe === e.id,
                i = (0, r.jsxs)(r.Fragment, {
                  children: [
                    (0, r.jsx)(`span`, {
                      className: `ui-cwc__swatch`,
                      style: { background: e.color },
                    }),
                    (0, r.jsxs)(`span`, {
                      className: `ui-cwc__label`,
                      title: e.label,
                      children: [
                        (0, r.jsx)(`span`, {
                          className: `ui-cwc__label-text`,
                          dir: `auto`,
                          children: e.label,
                        }),
                        t &&
                          (0, r.jsx)(`span`, {
                            className: `ui-cwc__open`,
                            "data-open": n ? `` : void 0,
                            children: (0, r.jsx)(ee, {}),
                          }),
                      ],
                    }),
                    e.compact &&
                      !e.locked &&
                      (!Z(e) || Q?.id === e.id) &&
                      ye(e),
                    (0, r.jsx)(`span`, {
                      className: `ui-cwc__value`,
                      title: `${c(e.tokens)} tokens`,
                      children: o(R[e.id] ?? e.tokens),
                    }),
                  ],
                });
              return (0, r.jsxs)(
                `li`,
                {
                  className: `ui-cwc__part`,
                  "data-hot": E === e.id ? `` : void 0,
                  "data-dim": E && E !== e.id ? `` : void 0,
                  onPointerEnter: (t) => t.pointerType === `mouse` && D(e.id),
                  children: [
                    (0, r.jsx)(`div`, {
                      className: `ui-cwc__row`,
                      children: t
                        ? (0, r.jsx)(`button`, {
                            type: `button`,
                            className: `ui-cwc__main`,
                            "aria-expanded": n,
                            "aria-controls": `${x}-${e.id}`,
                            onClick: () => pe(n ? null : e.id),
                            onFocus: () => D(e.id),
                            onBlur: () => D(null),
                            children: i,
                          })
                        : (0, r.jsx)(`div`, {
                            className: `ui-cwc__main`,
                            children: i,
                          }),
                    }),
                    e.items &&
                      (0, r.jsx)(`div`, {
                        id: `${x}-${e.id}`,
                        className: `ui-cwc__fold`,
                        "data-open": n ? `` : void 0,
                        inert: !n,
                        children: (0, r.jsx)(`div`, {
                          className: `ui-cwc__clip`,
                          children: (0, r.jsx)(ie, {
                            partId: e.id,
                            items: e.items,
                            leaving: ue,
                            onRemove: ge,
                          }),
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
      (0, r.jsxs)(`div`, {
        className: `ui-cwc__foot`,
        children: [
          (0, r.jsx)(`span`, {
            className: `ui-cwc__caption`,
            "aria-live": `polite`,
            children: (0, r.jsx)(p, { id: J, tone: Y, children: q }),
          }),
          v &&
            (0, r.jsxs)(`button`, {
              type: `button`,
              className: `ui-cwc__action`,
              onClick: v.onClick,
              title: v.label,
              children: [
                (0, r.jsx)(`span`, {
                  className: `ui-cwc__action-label`,
                  children: v.label,
                }),
                (0, r.jsx)(re, {}),
              ],
            }),
        ],
      }),
    ],
  });
}
var ae = "";
export const ContextWindow = g;
export default ContextWindow;
