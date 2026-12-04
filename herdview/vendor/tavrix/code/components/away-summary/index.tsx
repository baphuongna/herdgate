// @ts-nocheck
"use client";
// Reconstructed from the public affectUI demo bundle for away-summary.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

const n = React,
  r = JSXRuntime,
  i = {
    title: `While you were away`,
    since: (e) => `since ${e}`,
    done: (e) => `${e} done`,
    needsYou: (e) => `${e} need${e === 1 ? `s` : ``} you`,
    failed: (e) => `${e} failed`,
    action: { "needs-you": `Decide`, done: `Open`, failed: `Retry` },
    showMore: (e) => `Show ${e} more`,
    showLess: `Show less`,
    gotIt: `Got it`,
    collapsed: (e, t) =>
      `You were away ${e} · ${t} update${t === 1 ? `` : `s`}`,
    empty: `Nothing happened while you were away`,
  },
  a = { "needs-you": 0, failed: 1, done: 2 },
  o = { "needs-you": `needs you`, failed: `failed`, done: `done` },
  s = (e) => {
    let t =
      e instanceof Date
        ? e.getTime()
        : typeof e == `number`
          ? e
          : new Date(e).getTime();
    return Number.isFinite(t) ? t : Date.now();
  },
  c = (e) => {
    let t = Math.max(0, Math.floor(e / 6e4));
    if (t < 1) return `a moment`;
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
  l = () =>
    typeof window < `u` &&
    window.matchMedia(`(prefers-reduced-motion: reduce)`).matches;
function u({ kind: e }) {
  return e === `done`
    ? (0, r.jsxs)(`svg`, {
        width: `14`,
        height: `14`,
        viewBox: `0 0 14 14`,
        "aria-hidden": `true`,
        children: [
          (0, r.jsx)(`circle`, {
            cx: `7`,
            cy: `7`,
            r: `6`,
            fill: `var(--ui-awc-done)`,
          }),
          (0, r.jsx)(`path`, {
            className: `ui-awc__tick`,
            d: `M4.3 7.2 6.1 9 9.7 5.2`,
            fill: `none`,
            stroke: `#fff`,
            strokeWidth: `1.5`,
            strokeLinecap: `round`,
            strokeLinejoin: `round`,
            pathLength: 1,
          }),
        ],
      })
    : e === `failed`
      ? (0, r.jsxs)(`svg`, {
          width: `14`,
          height: `14`,
          viewBox: `0 0 14 14`,
          "aria-hidden": `true`,
          children: [
            (0, r.jsx)(`circle`, {
              cx: `7`,
              cy: `7`,
              r: `6`,
              fill: `var(--ui-awc-failed)`,
            }),
            (0, r.jsx)(`path`, {
              d: `M7 4v3.4`,
              stroke: `#fff`,
              strokeWidth: `1.5`,
              strokeLinecap: `round`,
            }),
            (0, r.jsx)(`circle`, {
              cx: `7`,
              cy: `9.8`,
              r: `0.85`,
              fill: `#fff`,
            }),
          ],
        })
      : (0, r.jsxs)(`svg`, {
          width: `14`,
          height: `14`,
          viewBox: `0 0 14 14`,
          "aria-hidden": `true`,
          children: [
            (0, r.jsx)(`circle`, {
              className: `ui-awc__halo`,
              cx: `7`,
              cy: `7`,
              r: `5.25`,
              fill: `var(--ui-awc-needs)`,
            }),
            (0, r.jsx)(`circle`, {
              cx: `7`,
              cy: `7`,
              r: `5.25`,
              fill: `none`,
              stroke: `var(--ui-awc-needs)`,
              strokeWidth: `1.5`,
            }),
            (0, r.jsx)(`circle`, {
              cx: `7`,
              cy: `7`,
              r: `2.25`,
              fill: `var(--ui-awc-needs)`,
            }),
          ],
        });
}
var d = ({ up: e }) =>
    (0, r.jsx)(`svg`, {
      width: `12`,
      height: `12`,
      viewBox: `0 0 24 24`,
      fill: `none`,
      "aria-hidden": `true`,
      style: e ? { transform: `rotate(180deg)` } : void 0,
      children: (0, r.jsx)(`path`, {
        d: `M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9`,
        stroke: `currentColor`,
        strokeLinecap: `round`,
        strokeLinejoin: `round`,
        strokeWidth: `1.8`,
      }),
    }),
  f = () =>
    (0, r.jsx)(`svg`, {
      width: `14`,
      height: `14`,
      viewBox: `0 0 24 24`,
      fill: `none`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `M5 14L8.5 17.5L19 6.5`,
        stroke: `currentColor`,
        strokeLinecap: `round`,
        strokeLinejoin: `round`,
        strokeWidth: `1.8`,
      }),
    });
function p({
  since: e,
  items: t,
  onAction: p,
  onDismiss: h,
  defaultCollapsed: g = !1,
  collapsed: _,
  onCollapsedChange: v,
  limit: y = 5,
  timeStyle: b = `duration`,
  now: x,
  locale: S,
  labels: C,
  className: ee,
}) {
  let w = { ...i, ...C, action: { ...i.action, ...C?.action } },
    T = `${(0, n.useId)()}-card`,
    [te, E] = (0, n.useState)(g),
    D = _ ?? te,
    [O, k] = (0, n.useState)(!0),
    A = (0, n.useRef)(D);
  (A.current !== D && ((A.current = D), O && k(!1)),
    (0, n.useEffect)(() => {
      !O && l() && k(!0);
    }, [O]));
  let j = (0, n.useRef)(null),
    M = (e) => {
      (_ === void 0 && E(e), v?.(e), e && h?.());
    },
    [ne, re] = (0, n.useState)(() => Date.now());
  (0, n.useEffect)(() => {
    if (x !== void 0) return;
    let e = window.setInterval(() => re(Date.now()), 3e4);
    return () => window.clearInterval(e);
  }, [x]);
  let ie = x === void 0 ? ne : s(x),
    N = s(e),
    P =
      b === `clock`
        ? w.since(
            new Intl.DateTimeFormat(S, {
              hour: `numeric`,
              minute: `2-digit`,
            }).format(N),
          )
        : c(ie - N),
    F = (0, n.useRef)(new Map()),
    I = (0, n.useRef)(0);
  for (let e of t)
    F.current.has(e.id) || F.current.set(e.id, a[e.kind] * 1e6 + I.current++);
  let L = [...t].sort((e, t) => F.current.get(e.id) - F.current.get(t.id)),
    [R, ae] = (0, n.useState)(!1),
    oe = L.slice(0, y),
    z = L.slice(y),
    B = R ? 0 : z.length,
    V = { "needs-you": 0, failed: 0, done: 0 };
  for (let e of t) V[e.kind]++;
  let H = [
      [`needs-you`, w.needsYou],
      [`failed`, w.failed],
      [`done`, w.done],
    ].filter(([e]) => V[e] > 0),
    [U, W] = (0, n.useState)(() => new Set()),
    G = (e) => {
      if (U.has(e.id)) return;
      let t = p?.(e.id, e);
      if (!t || typeof t.then != `function`) return;
      W((t) => new Set(t).add(e.id));
      let n = () =>
        W((t) => {
          let n = new Set(t);
          return (n.delete(e.id), n);
        });
      t.then(n, n);
    },
    [K, se] = (0, n.useState)(``),
    q = (0, n.useRef)(null);
  (0, n.useEffect)(() => {
    let e = q.current;
    if (((q.current = new Map(t.map((e) => [e.id, e.kind]))), !e)) return;
    let n = t.filter((t) => e.has(t.id) && e.get(t.id) !== t.kind),
      r = t.filter((t) => !e.has(t.id));
    if (!n.length && !r.length) return;
    let i = [...n, ...r].map((e) => `${e.title}: ${o[e.kind]}`).join(`. `);
    se(
      `${i}. ${V[`needs-you`] ? w.needsYou(V[`needs-you`]) : `Nothing needs you`}`,
    );
  }, [t]);
  let J = (0, n.useRef)(null),
    Y = (0, n.useRef)(null),
    X = (e) =>
      e instanceof HTMLElement && e.isConnected && !e.closest(`[inert]`),
    ce = (e) => {
      let t = j.current;
      if (!t) return null;
      let n = (e) => t.querySelector(e);
      if (D)
        return (
          (Y.current = e.el.classList.contains(`ui-awc__act`) ? e.row : null),
          n(`.ui-awc__divider-btn`)
        );
      let r = [...t.querySelectorAll(`.ui-awc__act`)].filter(X),
        i = e.el.classList.contains(`ui-awc__divider-btn`) ? Y.current : e.row;
      if (i !== null) {
        let e = [...t.querySelectorAll(`[data-row]`)].find(
          (e) => e.dataset.row === i,
        );
        if (X(e ?? null)) {
          let t = r.find(
              (t) =>
                e.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING,
            ),
            n = r
              .filter(
                (t) =>
                  e.compareDocumentPosition(t) &
                  Node.DOCUMENT_POSITION_PRECEDING,
              )
              .pop();
          if (t || n) return t ?? n;
        } else if (X(n(`.ui-awc__more`))) return n(`.ui-awc__more`);
      }
      return r[0] ?? n(`.ui-awc__done-btn`);
    },
    Z = () => {
      let e = J.current,
        t = j.current;
      if (!e || !t || X(e.el)) return;
      let n = document.activeElement;
      if (n && n !== document.body && n !== e.el) {
        t.contains(n) || (J.current = null);
        return;
      }
      ce(e)?.focus({ preventScroll: !0 });
    };
  (0, n.useLayoutEffect)(() => {
    Z();
    let e = requestAnimationFrame(Z);
    return () => cancelAnimationFrame(e);
  });
  let [Q, le] = (0, n.useState)(!1);
  (0, n.useEffect)(() => le(!l()), []);
  let $ = (e) => {
      let t = e.action === !1 ? null : (e.action ?? w.action[e.kind]),
        n = U.has(e.id);
      return (0, r.jsxs)(
        `li`,
        {
          className: `ui-awc__row`,
          "data-kind": e.kind,
          "data-row": e.id,
          "data-detail": e.detail ? `` : void 0,
          children: [
            (0, r.jsxs)(
              `span`,
              {
                className: `ui-awc__mark`,
                "data-pop": Q ? `` : void 0,
                children: [
                  (0, r.jsx)(u, { kind: e.kind }),
                  (0, r.jsxs)(`span`, {
                    className: `ui-awc__sr`,
                    children: [o[e.kind], `: `],
                  }),
                ],
              },
              e.kind,
            ),
            (0, r.jsxs)(`span`, {
              className: `ui-awc__text`,
              children: [
                (0, r.jsx)(`span`, {
                  className: `ui-awc__name`,
                  dir: `auto`,
                  title: e.title,
                  children: e.title,
                }),
                e.detail &&
                  (0, r.jsx)(
                    `span`,
                    {
                      className: `ui-awc__detail`,
                      dir: `auto`,
                      title: e.detail,
                      "data-pop": Q ? `` : void 0,
                      children: e.detail,
                    },
                    e.detail,
                  ),
              ],
            }),
            t &&
              (0, r.jsxs)(`button`, {
                type: `button`,
                className: `ui-awc__act`,
                "data-kind": e.kind,
                "aria-label": `${t}: ${e.title}`,
                title: typeof e.action == `string` ? t : void 0,
                "aria-busy": n || void 0,
                "aria-disabled": n || void 0,
                onClick: () => G(e),
                children: [
                  (0, r.jsx)(`span`, {
                    className: `ui-awc__act-label`,
                    children: t,
                  }),
                  n &&
                    (0, r.jsx)(`span`, {
                      className: `ui-awc__spin`,
                      "aria-hidden": `true`,
                    }),
                ],
              }),
          ],
        },
        e.id,
      );
    },
    ue = H.map(([e, t]) => t(V[e])).join(`, `);
  return (0, r.jsxs)(`section`, {
    ref: j,
    className: [`ui-awc`, ee].filter(Boolean).join(` `),
    "aria-label": w.title,
    "data-collapsed": D ? `` : void 0,
    onFocus: (e) => {
      let t = e.target;
      J.current = { el: t, row: t.closest(`[data-row]`)?.dataset.row ?? null };
    },
    onBlur: (e) => {
      let t = J.current;
      e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)
        ? (J.current = null)
        : !e.relatedTarget &&
          t &&
          X(t.el) &&
          requestAnimationFrame(() => {
            J.current === t &&
              document.activeElement === document.body &&
              (J.current = null);
          });
    },
    children: [
      (0, r.jsx)(`span`, {
        className: `ui-awc__sr`,
        role: `status`,
        "aria-live": `polite`,
        children: K,
      }),
      (0, r.jsx)(`div`, {
        className: `ui-awc__fold`,
        "data-open": D ? `` : void 0,
        children: (0, r.jsx)(`div`, {
          className: `ui-awc__fold-in`,
          inert: !D,
          children: (0, r.jsxs)(`div`, {
            className: `ui-awc__divider`,
            children: [
              (0, r.jsx)(`span`, {
                className: `ui-awc__rule`,
                "aria-hidden": `true`,
              }),
              (0, r.jsxs)(`button`, {
                type: `button`,
                className: `ui-awc__divider-btn`,
                "aria-expanded": !1,
                "aria-controls": T,
                onClick: () => M(!1),
                children: [
                  V[`needs-you`] > 0 &&
                    (0, r.jsx)(`span`, {
                      className: `ui-awc__dot`,
                      "data-kind": `needs-you`,
                      "aria-hidden": `true`,
                    }),
                  (0, r.jsx)(`span`, {
                    className: `ui-awc__divider-text`,
                    title: w.collapsed(P, t.length),
                    children: w.collapsed(P, t.length),
                  }),
                  V[`needs-you`] > 0 &&
                    (0, r.jsxs)(`span`, {
                      className: `ui-awc__sr`,
                      children: [`, `, w.needsYou(V[`needs-you`])],
                    }),
                  (0, r.jsx)(d, {}),
                ],
              }),
              (0, r.jsx)(`span`, {
                className: `ui-awc__rule`,
                "aria-hidden": `true`,
              }),
            ],
          }),
        }),
      }),
      (0, r.jsx)(`div`, {
        className: `ui-awc__fold`,
        "data-open": D ? void 0 : ``,
        "data-settled": O && !D ? `` : void 0,
        onTransitionEnd: (e) => {
          e.target === e.currentTarget &&
            e.propertyName === `grid-template-rows` &&
            k(!0);
        },
        children: (0, r.jsx)(`div`, {
          className: `ui-awc__fold-in`,
          inert: D,
          children: (0, r.jsxs)(`div`, {
            id: T,
            className: `ui-awc__card`,
            onKeyDown: (e) => {
              e.key === `Escape` && (e.preventDefault(), M(!0));
            },
            children: [
              (0, r.jsxs)(`header`, {
                className: `ui-awc__head`,
                children: [
                  (0, r.jsxs)(`h3`, {
                    className: `ui-awc__title`,
                    children: [
                      w.title,
                      (0, r.jsxs)(`span`, {
                        className: `ui-awc__when`,
                        children: [
                          (0, r.jsx)(`span`, {
                            "aria-hidden": `true`,
                            children: ` · `,
                          }),
                          (0, r.jsx)(`span`, {
                            className: `ui-awc__sr`,
                            children: `, `,
                          }),
                          P,
                        ],
                      }),
                    ],
                  }),
                  H.length > 0 &&
                    (0, r.jsx)(`p`, {
                      className: `ui-awc__counts`,
                      "aria-label": ue,
                      children: H.map(([e, t], n) =>
                        (0, r.jsxs)(
                          `span`,
                          {
                            className: `ui-awc__count`,
                            "aria-hidden": `true`,
                            children: [
                              n > 0 &&
                                (0, r.jsx)(`span`, {
                                  className: `ui-awc__sep`,
                                  children: `·`,
                                }),
                              (0, r.jsx)(`span`, {
                                className: `ui-awc__dot`,
                                "data-kind": e,
                              }),
                              (0, r.jsx)(
                                `span`,
                                { className: `ui-awc__n`, children: t(V[e]) },
                                V[e],
                              ),
                            ],
                          },
                          e,
                        ),
                      ),
                    }),
                ],
              }),
              t.length === 0
                ? (0, r.jsx)(`p`, {
                    className: `ui-awc__empty`,
                    children: w.empty,
                  })
                : (0, r.jsxs)(`div`, {
                    className: `ui-awc__rows`,
                    children: [
                      (0, r.jsx)(`ul`, {
                        className: `ui-awc__list`,
                        children: oe.map($),
                      }),
                      z.length > 0 &&
                        (0, r.jsx)(`div`, {
                          className: `ui-awc__extra`,
                          "data-open": R ? `` : void 0,
                          children: (0, r.jsx)(`div`, {
                            className: `ui-awc__extra-in`,
                            inert: !R,
                            children: (0, r.jsx)(`ul`, {
                              className: `ui-awc__list`,
                              children: z.map($),
                            }),
                          }),
                        }),
                    ],
                  }),
              (0, r.jsxs)(`footer`, {
                className: `ui-awc__foot`,
                children: [
                  (B > 0 || R) &&
                    L.length > y &&
                    (0, r.jsxs)(`button`, {
                      type: `button`,
                      className: `ui-awc__more`,
                      "aria-expanded": R,
                      onClick: () => {
                        (ae(!R),
                          R ||
                            requestAnimationFrame(() =>
                              j.current
                                ?.querySelector(`.ui-awc__extra .ui-awc__act`)
                                ?.focus(),
                            ));
                      },
                      children: [
                        R ? w.showLess : w.showMore(B),
                        (0, r.jsx)(d, { up: R }),
                      ],
                    }),
                  (0, r.jsxs)(`button`, {
                    type: `button`,
                    className: `ui-awc__done-btn`,
                    "aria-expanded": !0,
                    "aria-controls": T,
                    onClick: () => M(!0),
                    children: [(0, r.jsx)(f, {}), w.gotIt],
                  }),
                ],
              }),
            ],
          }),
        }),
      }),
    ],
  });
}
var m = "",
  h = Date.now() - 804e4,
  g = [
    {
      id: `ingest`,
      title: `Ingest pipeline`,
      kind: `needs-you`,
      detail: `Waiting on: Which queue – Kafka or SQS?`,
    },
    {
      id: `weekly`,
      title: `Weekly report`,
      kind: `needs-you`,
      detail: `Waiting on: Send it to Dana or the whole team?`,
    },
    {
      id: `billing`,
      title: `Billing sync`,
      kind: `failed`,
      detail: `Failed: rate limit on Stripe after 1,284 invoices`,
    },
    {
      id: `auth`,
      title: `Auth refactor`,
      kind: `done`,
      detail: `Opened PR #482 · on staging`,
    },
    {
      id: `usage`,
      title: `Usage page`,
      kind: `done`,
      detail: `Shipped to Northwind`,
    },
    {
      id: `docs`,
      title: `Evalkit docs`,
      kind: `done`,
      detail: `Published 14 pages`,
    },
    {
      id: `load`,
      title: `Load test`,
      kind: `done`,
      detail: `Passed at 20k events a minute`,
    },
    {
      id: `flaky`,
      title: `Flaky tests`,
      kind: `done`,
      detail: `Quarantined 3 tests in checkout`,
    },
  ],
  _ = {
    ingest: { kind: `done`, detail: `Answered: Kafka · deploying to staging` },
    weekly: { kind: `done`, detail: `Answered: the whole team · sent` },
    billing: { kind: `done`, detail: `Retried · synced all 3,900 invoices` },
  },
  v = { ingest: 3, billing: 6, weekly: 9 },
  y = 11.5,
  b = 13.8,
  x = 17,
  S = () =>
    (0, r.jsx)(`span`, {
      className: `aw-avatar`,
      "aria-hidden": `true`,
      children: [1, 0, 1, 0, 1, 0, 1, 0, 1].map((e, t) =>
        (0, r.jsx)(`i`, { style: e ? void 0 : { opacity: 0.25 } }, t),
      ),
    });
function C() {
  let [e, t] = (0, n.useState)(0),
    i = (0, n.useRef)(!1),
    [a, o] = (0, n.useState)({}),
    [s, c] = (0, n.useState)(null);
  (0, n.useEffect)(() => {
    let e = performance.now(),
      n = window.setInterval(() => {
        if (i.current) return;
        let n = (performance.now() - e) / 1e3;
        (n >= x && ((e = performance.now()), (n = 0)), t(n));
      }, 125);
    return () => window.clearInterval(n);
  }, []);
  let l = g.map((t) => {
      if (a[t.id]) return { ...t, ...a[t.id] };
      let n = v[t.id];
      return n !== void 0 && e >= n && e < b ? { ...t, ..._[t.id] } : t;
    }),
    u = s ?? (e >= y && e < b),
    d = () => {
      i.current ||
        ((i.current = !0),
        o(
          Object.fromEntries(
            l
              .filter((e) => _[e.id] && e.kind === `done`)
              .map((e) => [e.id, _[e.id]]),
          ),
        ));
    };
  return (0, r.jsxs)(`div`, {
    className: `aw-demo`,
    children: [
      (0, r.jsxs)(`div`, {
        className: `aw-thread`,
        children: [
          (0, r.jsx)(`p`, {
            className: `aw-user`,
            children: `Get ingest onto staging today – ping me if you need anything.`,
          }),
          (0, r.jsxs)(`div`, {
            className: `aw-agent`,
            children: [
              (0, r.jsx)(S, {}),
              (0, r.jsx)(`p`, {
                children: `On it. I’ll split it into tasks and keep going while you’re out.`,
              }),
            ],
          }),
          (0, r.jsx)(p, {
            since: h,
            items: l,
            collapsed: u,
            onCollapsedChange: (e) => {
              (d(), c(e));
            },
            onAction: (e) => {
              d();
              let t = l.find((t) => t.id === e);
              if (t && t.kind !== `done` && _[e]) {
                if (t.kind === `failed`)
                  return new Promise((t) =>
                    setTimeout(() => {
                      (o((t) => ({ ...t, [e]: _[e] })), t());
                    }, 1200),
                  );
                o((t) => ({ ...t, [e]: _[e] }));
              }
            },
          }),
        ],
      }),
      (0, r.jsxs)(`div`, {
        className: `aw-composer`,
        "aria-hidden": `true`,
        children: [
          (0, r.jsx)(`span`, { children: `Reply to the agent…` }),
          (0, r.jsx)(`span`, {
            className: `aw-send`,
            children: (0, r.jsx)(`svg`, {
              width: `14`,
              height: `14`,
              viewBox: `0 0 24 24`,
              fill: `none`,
              children: (0, r.jsx)(`path`, {
                d: `M12 19V5M12 5L6 11M12 5L18 11`,
                stroke: `currentColor`,
                strokeWidth: `2`,
                strokeLinecap: `round`,
                strokeLinejoin: `round`,
              }),
            }),
          }),
        ],
      }),
    ],
  });
}
export const AwaySummaryDemo = C;
export default AwaySummaryDemo;
