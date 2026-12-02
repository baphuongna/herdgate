// @ts-nocheck
"use client";
// Reconstructed from the public affectUI demo bundle for fallback-chain.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

const n = React,
  r = JSXRuntime,
  i = 60,
  a = 10,
  o = 48,
  s = (e) => (typeof e == `number` ? e : e instanceof Date ? e.getTime() : NaN),
  c = (e) => {
    let t = Number.isFinite(e) ? Math.max(0, e) : 0;
    if (t < 1e3) return `${Math.round(t / 10) * 10}ms`;
    if (t < 6e4) return `${(t / 1e3).toFixed(1)}s`;
    let n = Math.round(t / 1e3);
    if (n < 3600)
      return `${Math.floor(n / 60)}m ${String(n % 60).padStart(2, `0`)}s`;
    let r = Math.round(n / 60);
    return `${Math.floor(r / 60).toLocaleString(`en-US`)}h ${String(r % 60).padStart(2, `0`)}m`;
  },
  l = (e) => {
    let t = Math.max(0, Number.isFinite(e) ? e : 0);
    return t === 0
      ? `$0`
      : t < 1e-4
        ? `<$0.0001`
        : t < 0.01
          ? `$${t.toFixed(4)}`
          : t < 1
            ? `$${t.toFixed(3)}`
            : `$${t.toLocaleString(`en-US`, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  },
  u = (e) =>
    typeof Intl < `u` && `Segmenter` in Intl
      ? Array.from(new Intl.Segmenter().segment(e), (e) => e.segment)
      : Array.from(e),
  d = (e) => {
    let t = String(e ?? ``)
        .trim()
        .split(/\s+/)
        .filter(Boolean),
      n = t.filter((e) => /^\p{L}/u.test(e));
    return (n.length ? n : t)
      .slice(0, 2)
      .map((e) => u(e)[0])
      .join(``)
      .toUpperCase();
  },
  f = [`waiting`, `trying`, `failed`, `answered`, `skipped`],
  p = (e) =>
    typeof e.timeout == `number` && Number.isFinite(e.timeout) && e.timeout > 0
      ? e.timeout
      : 1e4,
  m = (e) => (e.currentTarget.style.display = `none`);
function h({ logo: e, model: t }) {
  let [i, a] = (0, n.useState)(!1),
    o = e && !i;
  return (0, r.jsx)(`span`, {
    className: `ui-fbkc__mark`,
    "data-logo": o ? `` : void 0,
    onErrorCapture: () => a(!0),
    children: o ? e : d(t),
  });
}
var g = 5,
  _ = 2,
  v = (e, t, n) => `M0 ${e}C${n * 0.55} ${e} ${n * 0.45} ${t} ${n} ${t}`,
  y = (e, t) =>
    `M${t} 0V${Math.max(0, e - 10)}Q${t} ${e} ${t + 10} ${e}H${t + 22}`,
  b = () =>
    (0, r.jsxs)(`svg`, {
      width: `16`,
      height: `16`,
      viewBox: `0 0 16 16`,
      fill: `none`,
      "aria-hidden": `true`,
      children: [
        (0, r.jsx)(`circle`, {
          cx: `3.5`,
          cy: `3.5`,
          r: `1.75`,
          fill: `currentColor`,
          opacity: `0.45`,
        }),
        (0, r.jsx)(`circle`, {
          cx: `12.5`,
          cy: `8`,
          r: `1.75`,
          fill: `currentColor`,
          opacity: `0.45`,
        }),
        (0, r.jsx)(`circle`, {
          cx: `3.5`,
          cy: `12.5`,
          r: `2.25`,
          fill: `currentColor`,
        }),
        (0, r.jsx)(`path`, {
          d: `M5.2 3.5h4.3a3 3 0 0 1 0 6H6.3a1.5 1.5 0 0 0 0 3`,
          stroke: `currentColor`,
          strokeWidth: `1.3`,
          strokeLinecap: `round`,
          opacity: `0.7`,
        }),
      ],
    }),
  x = ({ filled: e }) =>
    (0, r.jsxs)(`svg`, {
      width: `16`,
      height: `16`,
      viewBox: `0 0 16 16`,
      fill: `none`,
      "aria-hidden": `true`,
      children: [
        (0, r.jsx)(`path`, {
          d: `M3 4.5A1.5 1.5 0 0 1 4.5 3h7A1.5 1.5 0 0 1 13 4.5v5a1.5 1.5 0 0 1-1.5 1.5H8l-3 2.5V11h-.5A1.5 1.5 0 0 1 3 9.5v-5Z`,
          fill: e ? `currentColor` : `none`,
          stroke: `currentColor`,
          strokeWidth: `1.3`,
          strokeLinejoin: `round`,
        }),
        (0, r.jsx)(`path`, {
          d: `M5.75 6.25h4.5M5.75 8.25h2.75`,
          stroke: e ? `var(--ui-fbkc-card)` : `currentColor`,
          strokeWidth: `1.3`,
          strokeLinecap: `round`,
        }),
      ],
    }),
  S = {
    waiting: `Waiting`,
    trying: `Trying`,
    failed: `Failed`,
    answered: `Answered`,
    skipped: `Not needed`,
  };
function C({
  id: e,
  logo: t,
  title: n,
  sub: i,
  badge: a,
  tone: o,
  quote: s,
  rows: c,
  place: l,
}) {
  return (0, r.jsxs)(`span`, {
    className: `ui-fbkc__pop`,
    id: e,
    role: `tooltip`,
    "data-place": l,
    children: [
      (0, r.jsxs)(`span`, {
        className: `ui-fbkc__pop-head`,
        children: [
          t &&
            (0, r.jsx)(`span`, {
              className: `ui-fbkc__pop-logo`,
              onErrorCapture: m,
              children: t,
            }),
          (0, r.jsxs)(`span`, {
            className: `ui-fbkc__pop-who`,
            children: [
              (0, r.jsx)(`span`, {
                className: `ui-fbkc__pop-title`,
                children: n,
              }),
              i &&
                (0, r.jsx)(`span`, {
                  className: `ui-fbkc__pop-sub`,
                  children: i,
                }),
            ],
          }),
          a &&
            (0, r.jsx)(`span`, {
              className: `ui-fbkc__pop-badge`,
              "data-tone": o,
              children: a,
            }),
        ],
      }),
      s &&
        (0, r.jsx)(`span`, {
          className: `ui-fbkc__pop-quote`,
          children: (0, r.jsx)(`span`, { children: s }),
        }),
      c.length > 0 &&
        (0, r.jsx)(`span`, {
          className: `ui-fbkc__pop-rows`,
          children: c.map((e, t) =>
            (0, r.jsxs)(
              `span`,
              {
                className: `ui-fbkc__pop-row`,
                children: [
                  (0, r.jsx)(`span`, {
                    className: `ui-fbkc__pop-label`,
                    children: e.label,
                  }),
                  (0, r.jsx)(`span`, {
                    className: `ui-fbkc__pop-value`,
                    children: e.value,
                  }),
                ],
              },
              `${e.label}-${t}`,
            ),
          ),
        }),
    ],
  });
}
function w({ id: e, d: t, size: n, vertical: i }) {
  let a = Math.min(n * 0.7, 120),
    o = i ? { x1: 0, y1: 0, x2: 0, y2: a } : { x1: 0, y1: 0, x2: a, y2: 0 },
    s = i ? [`0 ${-a}`, `0 ${n}`] : [`${-a} 0`, `${n} 0`];
  return (0, r.jsxs)(r.Fragment, {
    children: [
      (0, r.jsx)(`defs`, {
        children: (0, r.jsxs)(`linearGradient`, {
          id: e,
          gradientUnits: `userSpaceOnUse`,
          ...o,
          children: [
            (0, r.jsx)(`stop`, {
              offset: `0`,
              style: { stopColor: `var(--ui-fbkc-accent)`, stopOpacity: 0 },
            }),
            (0, r.jsx)(`stop`, {
              offset: `0.5`,
              style: { stopColor: `var(--ui-fbkc-accent)`, stopOpacity: 1 },
            }),
            (0, r.jsx)(`stop`, {
              offset: `1`,
              style: { stopColor: `var(--ui-fbkc-accent)`, stopOpacity: 0 },
            }),
            (0, r.jsx)(`animateTransform`, {
              attributeName: `gradientTransform`,
              type: `translate`,
              from: s[0],
              to: s[1],
              dur: `1.4s`,
              repeatCount: `indefinite`,
              calcMode: `spline`,
              keyTimes: `0;1`,
              keySplines: `0.45 0 0.55 1`,
            }),
          ],
        }),
      }),
      (0, r.jsx)(`path`, {
        className: `ui-fbkc__light`,
        d: t,
        stroke: `url(#${e})`,
      }),
    ],
  });
}
function T({
  attempts: e,
  title: t = `Request`,
  route: u,
  request: d,
  response: m,
  now: g,
  onRetry: T,
  className: D,
}) {
  let O = `fcc` + (0, n.useId)().replace(/[^a-zA-Z0-9_-]/g, ``);
  e = (Array.isArray(e) ? e : []).filter(Boolean);
  let k = (e) => (f.includes(e.status) ? e.status : `waiting`),
    A = e.some((e) => k(e) === `trying` && Number.isFinite(s(e.startedAt))),
    j = (0, n.useRef)(null),
    [M, N] = (0, n.useState)(30);
  (0, n.useLayoutEffect)(() => {
    let e = j.current?.querySelector(`.ui-fbkc__blocks`);
    if (!e) return;
    let t = () => N(Math.max(8, Math.floor((e.clientWidth + _) / 7)));
    if ((t(), typeof ResizeObserver > `u`)) return;
    let n = new ResizeObserver(t);
    return (n.observe(e), () => n.disconnect());
  }, [e.length]);
  let [P, F] = (0, n.useState)(() => Date.now());
  (0, n.useEffect)(() => {
    if (g !== void 0 || !A) return;
    let e = window.setInterval(() => F(Date.now()), 100);
    return () => window.clearInterval(e);
  }, [g, A]);
  let I = g ?? P,
    L = (e) => [`trying`, `failed`, `answered`].includes(k(e)),
    R = (e) => {
      let t = k(e),
        n =
          t === `trying`
            ? I - s(e.startedAt)
            : t === `failed` || t === `answered`
              ? Number(e.duration)
              : 0;
      return Number.isFinite(n) ? Math.max(0, n) : 0;
    },
    z = e.findIndex((e) => k(e) === `trying`),
    B = e.findIndex((e) => k(e) === `answered`),
    V = e.filter(L),
    H =
      e.length > 0 &&
      e.every((e) => [`failed`, `skipped`].includes(k(e))) &&
      e.some((e) => k(e) === `failed`),
    U = V.reduce((e, t) => e + R(t), 0),
    W = (e) =>
      typeof e.cost == `number` && Number.isFinite(e.cost)
        ? Math.max(0, e.cost)
        : 0,
    G = V.reduce((e, t) => e + W(t), 0),
    K = B >= 0 ? e[B] : void 0,
    q = K ? `answered` : H ? `failed` : z >= 0 ? `trying` : `waiting`,
    J = Math.max(1, e.length),
    Y = J * i + (J - 1) * a,
    X = Y / 2,
    Z = (e) => e * 70 + i / 2,
    Q = (e, t) => {
      let n = k(e);
      return n === `trying`
        ? `Trying…`
        : n === `failed`
          ? e.reason || `Failed`
          : n === `answered`
            ? e.note
              ? `Answered · ${e.note}`
              : `Answered`
            : n === `skipped`
              ? `Not needed`
              : t === V.length && q === `trying`
                ? `Up next`
                : `Waiting`;
    },
    $ = (t, n, i) =>
      e.map((e, a) => {
        let o = k(e),
          s = t(Z(a));
        return (0, r.jsxs)(
          `g`,
          {
            children: [
              (0, r.jsx)(
                `path`,
                {
                  className: `ui-fbkc__link`,
                  "data-status": o,
                  d: s,
                  pathLength: 1,
                },
                o,
              ),
              o === `trying` &&
                (0, r.jsx)(w, {
                  id: `${O}-${i ? `t` : `w`}${a}`,
                  d: s,
                  size: n,
                  vertical: i,
                }),
            ],
          },
          a,
        );
      });
  return (0, r.jsxs)(`div`, {
    className: [`ui-fbkc`, D].filter(Boolean).join(` `),
    children: [
      (0, r.jsxs)(`header`, {
        className: `ui-fbkc__bar`,
        children: [
          (0, r.jsx)(`span`, {
            className: `ui-fbkc__title`,
            title: t,
            children: t,
          }),
          (0, r.jsxs)(`span`, {
            className: `ui-fbkc__summary`,
            "data-state": q,
            role: `status`,
            children: [
              (0, r.jsx)(
                `span`,
                {
                  className: `ui-fbkc__state`,
                  children:
                    q === `answered`
                      ? `Answered`
                      : q === `failed`
                        ? `No model answered`
                        : q === `trying`
                          ? (0, r.jsxs)(r.Fragment, {
                              children: [
                                `Attempt `,
                                (0, r.jsx)(`b`, { children: z + 1 }, z),
                                ` of `,
                                e.length,
                              ],
                            })
                          : `Waiting`,
                },
                q,
              ),
              (0, r.jsxs)(`span`, {
                className: `ui-fbkc__total`,
                "aria-label": `Time so far`,
                children: [
                  (0, r.jsxs)(`svg`, {
                    width: `12`,
                    height: `12`,
                    viewBox: `0 0 12 12`,
                    fill: `none`,
                    "aria-hidden": `true`,
                    children: [
                      (0, r.jsx)(`circle`, {
                        cx: `6`,
                        cy: `6`,
                        r: `4.6`,
                        stroke: `currentColor`,
                        strokeWidth: `1.2`,
                      }),
                      (0, r.jsx)(`path`, {
                        d: `M6 3.6V6l1.6 1`,
                        stroke: `currentColor`,
                        strokeWidth: `1.2`,
                        strokeLinecap: `round`,
                      }),
                    ],
                  }),
                  c(U),
                ],
              }),
              (0, r.jsx)(`span`, {
                className: `ui-fbkc__total`,
                "aria-label": `Cost so far`,
                children: l(G),
              }),
            ],
          }),
          q === `failed` &&
            T &&
            (0, r.jsx)(`button`, {
              type: `button`,
              className: `ui-fbkc__btn`,
              onClick: T,
              children: `Retry`,
            }),
        ],
      }),
      (0, r.jsx)(`div`, {
        className: `ui-fbkc__card`,
        children: (0, r.jsxs)(`div`, {
          className: `ui-fbkc__flow`,
          children: [
            (0, r.jsxs)(`div`, {
              className: `ui-fbkc__node ui-fbkc__node--from ui-fbkc__hov`,
              tabIndex: 0,
              "aria-describedby": `${O}-req`,
              children: [
                (0, r.jsx)(`span`, {
                  className: `ui-fbkc__node-icon`,
                  children: (0, r.jsx)(b, {}),
                }),
                (0, r.jsxs)(`span`, {
                  className: `ui-fbkc__node-text`,
                  children: [
                    (0, r.jsx)(`span`, {
                      className: `ui-fbkc__node-title`,
                      children: `Request`,
                    }),
                    u &&
                      (0, r.jsx)(`span`, {
                        className: `ui-fbkc__node-sub`,
                        title: u,
                        children: u,
                      }),
                  ],
                }),
                (0, r.jsx)(C, {
                  id: `${O}-req`,
                  place: `start`,
                  logo: d?.logo ?? (0, r.jsx)(b, {}),
                  title: d?.name ?? `Request`,
                  sub: u,
                  quote: d?.text,
                  rows: [
                    ...(d?.details ?? []),
                    {
                      label: `Tried so far`,
                      value: `${V.length.toLocaleString(`en-US`)} of ${e.length.toLocaleString(`en-US`)}`,
                    },
                  ],
                }),
              ],
            }),
            (0, r.jsx)(`svg`, {
              className: `ui-fbkc__links ui-fbkc__links--wide`,
              width: o,
              height: Y,
              viewBox: `0 0 ${o} ${Y}`,
              "aria-hidden": `true`,
              children: $((e) => v(X, e, o), o),
            }),
            (0, r.jsx)(`svg`, {
              className: `ui-fbkc__links ui-fbkc__links--tree`,
              width: `44`,
              height: Y,
              viewBox: `0 0 44 ${Y}`,
              "aria-hidden": `true`,
              children: $((e) => y(e, 20), Y, !0),
            }),
            (0, r.jsxs)(`ol`, {
              ref: j,
              className: `ui-fbkc__models`,
              "aria-label": `Models, in the order they're tried`,
              children: [
                e.length === 0 &&
                  (0, r.jsx)(`li`, {
                    className: `ui-fbkc__empty`,
                    children: `No models in this chain`,
                  }),
                e.map((e, t) => {
                  let n = k(e),
                    i = Math.min(1, R(e) / p(e));
                  return (0, r.jsxs)(
                    `li`,
                    {
                      className: `ui-fbkc__model ui-fbkc__hov`,
                      "data-status": n,
                      tabIndex: 0,
                      "aria-describedby": `${O}-m${t}`,
                      children: [
                        (0, r.jsxs)(`span`, {
                          className: `ui-fbkc__logo`,
                          children: [
                            (0, r.jsx)(h, { logo: e.logo, model: e.model }),
                            (0, r.jsx)(`span`, {
                              className: `ui-fbkc__n`,
                              children: t + 1,
                            }),
                          ],
                        }),
                        (0, r.jsxs)(`span`, {
                          className: `ui-fbkc__who`,
                          children: [
                            (0, r.jsxs)(`span`, {
                              className: `ui-fbkc__top`,
                              children: [
                                (0, r.jsx)(`span`, {
                                  className: `ui-fbkc__name`,
                                  title: e.model,
                                  children: e.model,
                                }),
                                e.provider &&
                                  (0, r.jsx)(`span`, {
                                    className: `ui-fbkc__provider`,
                                    children: e.provider,
                                  }),
                              ],
                            }),
                            (0, r.jsx)(
                              `span`,
                              {
                                className: `ui-fbkc__status`,
                                title: Q(e, t),
                                children: Q(e, t),
                              },
                              n,
                            ),
                          ],
                        }),
                        (0, r.jsxs)(`span`, {
                          className: `ui-fbkc__meta`,
                          children: [
                            (0, r.jsx)(`span`, {
                              children: L(e) ? c(R(e)) : `–`,
                            }),
                            (0, r.jsx)(`span`, {
                              children: L(e) ? l(W(e)) : ``,
                            }),
                          ],
                        }),
                        (0, r.jsx)(`span`, {
                          className: `ui-fbkc__blocks`,
                          "aria-hidden": `true`,
                          children: Array.from({ length: M }, (e, t) => {
                            let a = Math.round(i * M);
                            return (0, r.jsx)(
                              `i`,
                              {
                                "data-on": t < a || void 0,
                                "data-head":
                                  (n === `trying` && t === a - 1) || void 0,
                              },
                              t,
                            );
                          }),
                        }),
                        (0, r.jsx)(C, {
                          id: `${O}-m${t}`,
                          place: t < J / 2 ? `below` : `above`,
                          logo: e.providerLogo ?? e.logo,
                          title: e.provider ?? e.model,
                          sub: e.region,
                          badge: S[n],
                          tone: n,
                          rows: [
                            { label: `Model`, value: e.model },
                            {
                              label: `Time`,
                              value: L(e)
                                ? `${c(R(e))} of ${c(p(e))}`
                                : `up to ${c(p(e))}`,
                            },
                            ...(L(e)
                              ? [{ label: `Cost`, value: l(W(e)) }]
                              : []),
                            ...(Array.isArray(e.details)
                              ? e.details.filter(Boolean)
                              : []),
                            ...(n === `failed`
                              ? [
                                  {
                                    label: `Why`,
                                    value: (0, r.jsx)(`span`, {
                                      className: `ui-fbkc__pop-err`,
                                      children: e.reason || `Failed`,
                                    }),
                                  },
                                ]
                              : []),
                          ],
                        }),
                      ],
                    },
                    t,
                  );
                }),
              ],
            }),
            (0, r.jsx)(`svg`, {
              className: `ui-fbkc__links ui-fbkc__links--wide`,
              width: o,
              height: Y,
              viewBox: `0 0 ${o} ${Y}`,
              "aria-hidden": `true`,
              children: e.map((e, t) =>
                (0, r.jsx)(
                  `path`,
                  {
                    className: `ui-fbkc__link ui-fbkc__link--out`,
                    "data-status": t === B ? `answered` : `idle`,
                    d: v(Z(t), X, o),
                    pathLength: 1,
                  },
                  `${t}-${t === B}`,
                ),
              ),
            }),
            (0, r.jsxs)(`div`, {
              className: `ui-fbkc__node ui-fbkc__node--to ui-fbkc__hov`,
              "data-state": q,
              tabIndex: 0,
              "aria-describedby": `${O}-res`,
              children: [
                (0, r.jsx)(`span`, {
                  className: `ui-fbkc__node-icon`,
                  children: (0, r.jsx)(x, { filled: q === `answered` }),
                }),
                (0, r.jsxs)(`span`, {
                  className: `ui-fbkc__node-text`,
                  children: [
                    (0, r.jsx)(`span`, {
                      className: `ui-fbkc__node-title`,
                      children: q === `failed` ? `No answer` : `Response`,
                    }),
                    (() => {
                      let t =
                        q === `answered`
                          ? K?.note || K?.model
                          : q === `failed`
                            ? `${e.filter((e) => k(e) === `failed`).length.toLocaleString(`en-US`)} failed`
                            : `Waiting…`;
                      return (0, r.jsx)(
                        `span`,
                        {
                          className: `ui-fbkc__node-sub`,
                          title: t,
                          children: t,
                        },
                        q,
                      );
                    })(),
                  ],
                }),
                (0, r.jsx)(C, {
                  id: `${O}-res`,
                  place: `end`,
                  logo: m?.logo ?? (0, r.jsx)(x, { filled: q === `answered` }),
                  title: m?.name ?? `Response`,
                  sub:
                    q === `answered`
                      ? `from ${K?.model}`
                      : q === `failed`
                        ? `No model answered`
                        : `Waiting for an answer`,
                  badge:
                    q === `answered`
                      ? `Delivered`
                      : q === `failed`
                        ? `Failed`
                        : `Pending`,
                  tone:
                    q === `answered`
                      ? `answered`
                      : q === `failed`
                        ? `failed`
                        : `waiting`,
                  quote: q === `answered` ? m?.text : void 0,
                  rows: [
                    { label: `Total time`, value: c(U) },
                    { label: `Total cost`, value: l(G) },
                    {
                      label: `Attempts`,
                      value: `${V.length.toLocaleString(`en-US`)} of ${e.length.toLocaleString(`en-US`)}`,
                    },
                    ...(q === `answered` ? (m?.details ?? []) : []),
                  ],
                }),
              ],
            }),
          ],
        }),
      }),
    ],
  });
}
var E = "",
  D = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 1200 1200`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        fill: `#D97757`,
        d: `M 233.959793 800.214905 L 468.644287 668.536987 L 472.590637 657.100647 L 468.644287 650.738403 L 457.208069 650.738403 L 417.986633 648.322144 L 283.892639 644.69812 L 167.597321 639.865845 L 54.926208 633.825623 L 26.577238 627.785339 L 3.3e-05 592.751709 L 2.73832 575.27533 L 26.577238 559.248352 L 60.724873 562.228149 L 136.187973 567.382629 L 249.422867 575.194763 L 331.570496 580.026978 L 453.261841 592.671082 L 472.590637 592.671082 L 475.328857 584.859009 L 468.724915 580.026978 L 463.570557 575.194763 L 346.389313 495.785217 L 219.543671 411.865906 L 153.100723 363.543762 L 117.181267 339.060425 L 99.060455 316.107361 L 91.248367 266.01355 L 123.865784 230.093994 L 167.677887 233.073853 L 178.872513 236.053772 L 223.248367 270.201477 L 318.040283 343.570496 L 441.825592 434.738342 L 459.946411 449.798706 L 467.194672 444.64447 L 468.080597 441.020203 L 459.946411 427.409485 L 392.617493 305.718323 L 320.778564 181.932983 L 288.80542 130.630859 L 280.348999 99.865845 C 277.369171 87.221436 275.194641 76.590698 275.194641 63.624268 L 312.322174 13.20813 L 332.8591 6.604126 L 382.389313 13.20813 L 403.248352 31.328979 L 434.013519 101.71814 L 483.865753 212.537048 L 561.181274 363.221497 L 583.812134 407.919434 L 595.892639 449.315491 L 600.40271 461.959839 L 608.214783 461.959839 L 608.214783 454.711609 L 614.577271 369.825623 L 626.335632 265.61084 L 637.771851 131.516846 L 641.718201 93.745117 L 660.402832 48.483276 L 697.530334 24.000122 L 726.52356 37.852417 L 750.362549 72 L 747.060486 94.067139 L 732.886047 186.201416 L 705.100708 330.52356 L 686.979919 427.167847 L 697.530334 427.167847 L 709.61084 415.087341 L 758.496704 350.174561 L 840.644348 247.490051 L 876.885925 206.738342 L 919.167847 161.71814 L 946.308838 140.29541 L 997.61084 140.29541 L 1035.38269 196.429626 L 1018.469849 254.416199 L 965.637634 321.422852 L 921.825562 378.201538 L 859.006714 462.765259 L 819.785278 530.41626 L 823.409424 535.812073 L 832.75177 534.92627 L 974.657776 504.724915 L 1051.328979 490.872559 L 1142.818848 475.167786 L 1184.214844 494.496582 L 1188.724854 514.147644 L 1172.456421 554.335693 L 1074.604126 578.496765 L 959.838989 601.449829 L 788.939636 641.879272 L 786.845764 643.409485 L 789.261841 646.389343 L 866.255127 653.637634 L 899.194702 655.409424 L 979.812134 655.409424 L 1129.932861 666.604187 L 1169.154419 692.537109 L 1192.671265 724.268677 L 1188.724854 748.429688 L 1128.322144 779.194641 L 1046.818848 759.865845 L 856.590759 714.604126 L 791.355774 698.335754 L 782.335693 698.335754 L 782.335693 703.731567 L 836.69812 756.885986 L 936.322205 846.845581 L 1061.073975 962.81897 L 1067.436279 991.490112 L 1051.409424 1014.120911 L 1034.496704 1011.704712 L 924.885986 929.234924 L 882.604126 892.107544 L 786.845764 811.48999 L 780.483276 811.48999 L 780.483276 819.946289 L 802.550415 852.241699 L 919.087341 1027.409424 L 925.127625 1081.127686 L 916.671204 1098.604126 L 886.469849 1109.154419 L 853.288696 1103.114136 L 785.073914 1007.355835 L 714.684631 899.516785 L 657.906067 802.872498 L 650.979858 806.81897 L 617.476624 1167.704834 L 601.771851 1186.147705 L 565.530212 1200 L 535.328857 1177.046997 L 519.302124 1139.919556 L 535.328857 1066.550537 L 554.657776 970.792053 L 570.362488 894.68457 L 584.536926 800.134277 L 592.993347 768.724976 L 592.429626 766.630859 L 585.503479 767.516968 L 514.22821 865.369263 L 405.825531 1011.865906 L 320.053711 1103.677979 L 299.516815 1111.812256 L 263.919525 1093.369263 L 267.221497 1060.429688 L 287.114136 1031.114136 L 405.825531 880.107361 L 477.422913 786.52356 L 523.651062 732.483276 L 523.328918 724.671265 L 520.590698 724.671265 L 205.288605 929.395935 L 149.154434 936.644409 L 124.993355 914.01355 L 127.973183 876.885986 L 139.409409 864.80542 L 234.201385 799.570435 L 233.879227 799.8927 Z`,
      }),
    }),
  O = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `currentColor`,
      "aria-hidden": `true`,
      style: { color: `var(--ui-fbkc-strong, #000)` },
      children: (0, r.jsx)(`path`, {
        d: `M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z`,
      }),
    }),
  k = () => {
    let e = `gm` + (0, n.useId)().replace(/[^a-zA-Z0-9_-]/g, ``);
    return (0, r.jsxs)(`svg`, {
      viewBox: `0 0 24 24`,
      "aria-hidden": `true`,
      children: [
        (0, r.jsx)(`defs`, {
          children: (0, r.jsxs)(`linearGradient`, {
            id: e,
            x1: `0`,
            y1: `24`,
            x2: `24`,
            y2: `0`,
            gradientUnits: `userSpaceOnUse`,
            children: [
              (0, r.jsx)(`stop`, { stopColor: `#1C7DFF` }),
              (0, r.jsx)(`stop`, { offset: `0.52`, stopColor: `#1C69FF` }),
              (0, r.jsx)(`stop`, { offset: `1`, stopColor: `#B04DFF` }),
            ],
          }),
        }),
        (0, r.jsx)(`path`, {
          fill: `url(#${e})`,
          d: `M11.04 19.32Q12 21.51 12 24q0-2.49.93-4.68.96-2.19 2.58-3.81t3.81-2.55Q21.51 12 24 12q-2.49 0-4.68-.93a12.3 12.3 0 0 1-3.81-2.58 12.3 12.3 0 0 1-2.58-3.81Q12 2.49 12 0q0 2.49-.96 4.68-.93 2.19-2.55 3.81a12.3 12.3 0 0 1-3.81 2.58Q2.49 12 0 12q2.49 0 4.68.96 2.19.93 3.81 2.55t2.55 3.81`,
        }),
      ],
    });
  },
  A = () =>
    (0, r.jsxs)(`svg`, {
      viewBox: `0 0 33.4 32`,
      fill: `currentColor`,
      "aria-hidden": `true`,
      style: { color: `var(--ui-fbkc-strong, #000)` },
      children: [
        (0, r.jsx)(`path`, {
          d: `M12.8734 20.5407L23.9549 12.3506C24.4982 11.9491 25.2747 12.1057 25.5336 12.7294C26.896 16.0185 26.2873 19.9712 23.5766 22.6851C20.866 25.3989 17.0944 25.9941 13.6471 24.6386L9.88123 26.3843C15.2826 30.0806 21.8416 29.1665 25.9403 25.0601C29.1914 21.8051 30.1983 17.3683 29.2568 13.3673L29.2653 13.3758C27.9 7.49809 29.601 5.14871 33.0853 0.344576C33.1677 0.230667 33.2502 0.116757 33.3327 0L28.7476 4.59055V4.57631L12.8706 20.5436`,
        }),
        (0, r.jsx)(`path`, {
          d: `M10.5867 22.5312C6.70979 18.8234 7.37821 13.0852 10.6862 9.77618C13.1323 7.3271 17.14 6.32755 20.6385 7.79698L24.3959 6.05986C23.719 5.57005 22.8514 5.04322 21.8559 4.67301C17.3562 2.81914 11.969 3.7418 8.31115 7.40114C4.79271 10.9238 3.68626 16.3402 5.58628 20.9621C7.0056 24.4164 4.67893 26.8597 2.3352 29.3259C1.50465 30.2001 0.67126 31.0744 0 31.9999L10.5838 22.534`,
        }),
      ],
    }),
  j = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `currentColor`,
      "aria-hidden": `true`,
      style: { color: `var(--ui-fbkc-strong, #000)` },
      children: (0, r.jsx)(`path`, {
        d: `M6.763 10.036c0 .296.032.535.088.71.064.176.144.368.256.576.04.063.056.127.056.183 0 .08-.048.16-.152.24l-.503.335a.383.383 0 0 1-.208.072c-.08 0-.16-.04-.239-.112a2.47 2.47 0 0 1-.287-.375 6.18 6.18 0 0 1-.248-.471c-.622.734-1.405 1.101-2.347 1.101-.67 0-1.205-.191-1.596-.574-.391-.384-.59-.894-.59-1.533 0-.678.239-1.23.726-1.644.487-.415 1.133-.623 1.955-.623.272 0 .551.024.846.064.296.04.6.104.918.176v-.583c0-.607-.127-1.03-.375-1.277-.255-.248-.686-.367-1.3-.367-.28 0-.568.031-.863.103-.295.072-.583.16-.862.272a2.287 2.287 0 0 1-.28.104.488.488 0 0 1-.127.023c-.112 0-.168-.08-.168-.247v-.391c0-.128.016-.224.056-.28a.597.597 0 0 1 .224-.167c.279-.144.614-.264 1.005-.36a4.84 4.84 0 0 1 1.246-.151c.95 0 1.644.216 2.091.647.439.43.662 1.085.662 1.963v2.586zm-3.24 1.214c.263 0 .534-.048.822-.144.287-.096.543-.271.758-.51.128-.152.224-.32.272-.512.047-.191.08-.423.08-.694v-.335a6.66 6.66 0 0 0-.735-.136 6.02 6.02 0 0 0-.75-.048c-.535 0-.926.104-1.19.32-.263.215-.39.518-.39.917 0 .375.095.655.295.846.191.2.47.296.838.296zm6.41.862c-.144 0-.24-.024-.304-.08-.064-.048-.12-.16-.168-.311L7.586 5.55a1.398 1.398 0 0 1-.072-.32c0-.128.064-.2.191-.2h.783c.151 0 .255.025.31.08.065.048.113.16.16.312l1.342 5.284 1.245-5.284c.04-.16.088-.264.151-.312a.549.549 0 0 1 .32-.08h.638c.152 0 .256.025.32.08.063.048.12.16.151.312l1.261 5.348 1.381-5.348c.048-.16.104-.264.16-.312a.52.52 0 0 1 .311-.08h.743c.127 0 .2.065.2.2 0 .04-.009.08-.017.128a1.137 1.137 0 0 1-.056.2l-1.923 6.17c-.048.16-.104.263-.168.311a.51.51 0 0 1-.303.08h-.687c-.151 0-.255-.024-.32-.08-.063-.056-.119-.16-.15-.32l-1.238-5.148-1.23 5.14c-.04.16-.087.264-.15.32-.065.056-.177.08-.32.08zm10.256.215c-.415 0-.83-.048-1.229-.143-.399-.096-.71-.2-.918-.32-.128-.071-.215-.151-.247-.223a.563.563 0 0 1-.048-.224v-.407c0-.167.064-.247.183-.247.048 0 .096.008.144.024.048.016.12.048.2.08.271.12.566.215.878.279.319.064.63.096.95.096.502 0 .894-.088 1.165-.264a.86.86 0 0 0 .415-.758.777.777 0 0 0-.215-.559c-.144-.151-.416-.287-.807-.415l-1.157-.36c-.583-.183-1.014-.454-1.277-.813a1.902 1.902 0 0 1-.4-1.158c0-.335.073-.63.216-.886.144-.255.335-.479.575-.654.24-.184.51-.32.83-.415.32-.096.655-.136 1.006-.136.175 0 .359.008.535.032.183.024.35.056.518.088.16.04.312.08.455.127.144.048.256.096.336.144a.69.69 0 0 1 .24.2.43.43 0 0 1 .071.263v.375c0 .168-.064.256-.184.256a.83.83 0 0 1-.303-.096 3.652 3.652 0 0 0-1.532-.311c-.455 0-.815.071-1.062.223-.248.152-.375.383-.375.71 0 .224.08.416.24.567.159.152.454.304.877.44l1.134.358c.574.184.99.44 1.237.767.247.327.367.702.367 1.117 0 .343-.072.655-.207.926-.144.272-.336.511-.583.703-.248.2-.543.343-.886.447-.36.111-.734.167-1.142.167zM21.698 16.207c-2.626 1.94-6.442 2.969-9.722 2.969-4.598 0-8.74-1.7-11.87-4.526-.247-.223-.024-.527.272-.351 3.384 1.963 7.559 3.153 11.877 3.153 2.914 0 6.114-.607 9.06-1.852.439-.2.814.287.383.607zM22.792 14.961c-.336-.43-2.22-.207-3.074-.103-.255.032-.295-.192-.063-.36 1.5-1.053 3.967-.75 4.254-.399.287.36-.08 2.826-1.485 4.007-.215.184-.423.088-.327-.151.32-.79 1.03-2.57.695-2.994z`,
      }),
    }),
  M = () =>
    (0, r.jsxs)(`svg`, {
      viewBox: `0 0 24 24`,
      "aria-hidden": `true`,
      children: [
        (0, r.jsx)(`path`, { fill: `#F25022`, d: `M1 1h10.5v10.5H1z` }),
        (0, r.jsx)(`path`, { fill: `#7FBA00`, d: `M12.5 1H23v10.5H12.5z` }),
        (0, r.jsx)(`path`, { fill: `#00A4EF`, d: `M1 12.5h10.5V23H1z` }),
        (0, r.jsx)(`path`, { fill: `#FFB900`, d: `M12.5 12.5H23V23H12.5z` }),
      ],
    }),
  N = () =>
    (0, r.jsxs)(`svg`, {
      viewBox: `0 0 24 24`,
      "aria-hidden": `true`,
      children: [
        (0, r.jsx)(`path`, {
          fill: `#4285F4`,
          d: `M23.5 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.57-5.15 3.57-8.81Z`,
        }),
        (0, r.jsx)(`path`, {
          fill: `#34A853`,
          d: `M12 24c3.24 0 5.96-1.07 7.94-2.9l-3.87-3c-1.08.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.95H1.27v3.1A12 12 0 0 0 12 24Z`,
        }),
        (0, r.jsx)(`path`, {
          fill: `#FBBC05`,
          d: `M5.27 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8l4-3.1Z`,
        }),
        (0, r.jsx)(`path`, {
          fill: `#EA4335`,
          d: `M12 4.75c1.76 0 3.34.6 4.59 1.8l3.43-3.43A11.5 11.5 0 0 0 12 0 12 12 0 0 0 1.27 6.6l4 3.1C6.22 6.86 8.87 4.75 12 4.75Z`,
        }),
      ],
    }),
  P = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `#FF7A59`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `M18.164 7.93V5.084a2.198 2.198 0 001.267-1.978v-.067A2.2 2.2 0 0017.238.845h-.067a2.2 2.2 0 00-2.193 2.193v.067a2.196 2.196 0 001.252 1.973l.013.006v2.852a6.22 6.22 0 00-2.969 1.31l.012-.01-7.828-6.095A2.497 2.497 0 104.3 4.656l-.012.006 7.697 5.991a6.176 6.176 0 00-1.038 3.446c0 1.343.425 2.588 1.147 3.607l-.013-.02-2.342 2.343a1.968 1.968 0 00-.58-.095h-.002a2.033 2.033 0 102.033 2.033 1.978 1.978 0 00-.1-.595l.005.014 2.317-2.317a6.247 6.247 0 104.782-11.134l-.036-.005zm-.964 9.378a3.206 3.206 0 113.215-3.207v.002a3.206 3.206 0 01-3.207 3.207z`,
      }),
    }),
  F = () =>
    (0, r.jsxs)(`svg`, {
      viewBox: `0 0 49.883 49.877`,
      fill: `none`,
      "aria-hidden": `true`,
      children: [
        (0, r.jsxs)(`g`, {
          transform: `translate(0 0)`,
          children: [
            (0, r.jsx)(`path`, {
              d: `M18.3549 10.4784C15.4713 10.4784 13.1157 8.12279 13.1157 5.2392C13.1157 2.35561 15.4713 0 18.3549 0C21.2385 0 23.5941 2.35561 23.5941 5.2392V10.4784H18.3549Z`,
              fill: `#36C5F0`,
            }),
            (0, r.jsx)(`path`, {
              d: `M18.3575 13.12C21.2411 13.12 23.5967 15.4756 23.5967 18.3592C23.5967 21.2428 21.2411 23.5984 18.3575 23.5984H5.2392C2.35561 23.5984 0 21.2428 0 18.3592C0 15.4756 2.35561 13.12 5.2392 13.12H18.3575Z`,
              fill: `#36C5F0`,
            }),
          ],
        }),
        (0, r.jsxs)(`g`, {
          transform: `translate(26.28 0)`,
          children: [
            (0, r.jsx)(`path`, {
              d: `M13.1244 18.3592C13.1244 15.4756 15.48 13.12 18.3636 13.12C21.2472 13.12 23.6028 15.4756 23.6028 18.3592C23.6028 21.2428 21.2472 23.5984 18.3636 23.5984H13.1244V18.3592Z`,
              fill: `#2EB67D`,
            }),
            (0, r.jsx)(`path`, {
              d: `M10.4785 18.3575C10.4785 21.2411 8.12286 23.5967 5.23927 23.5967C2.35568 23.5967 7.4362e-05 21.2411 7.4362e-05 18.3575V5.2392C7.4362e-05 2.35561 2.35568 0 5.23927 0C8.12286 0 10.4785 2.35561 10.4785 5.2392V18.3575Z`,
              fill: `#2EB67D`,
            }),
          ],
        }),
        (0, r.jsxs)(`g`, {
          transform: `translate(0 26.28)`,
          children: [
            (0, r.jsx)(`path`, {
              d: `M10.4784 5.2392C10.4784 8.12279 8.12279 10.4784 5.2392 10.4784C2.35561 10.4784 0 8.12279 0 5.2392C0 2.35561 2.35561 0 5.2392 0H10.4784V5.2392Z`,
              fill: `#E01E5A`,
            }),
            (0, r.jsx)(`path`, {
              d: `M13.1157 5.2392C13.1157 2.35561 15.4713 0 18.3549 0C21.2385 0 23.5941 2.35561 23.5941 5.2392V18.3575C23.5941 21.2411 21.2385 23.5967 18.3549 23.5967C15.4713 23.5967 13.1157 21.2411 13.1157 18.3575V5.2392Z`,
              fill: `#E01E5A`,
            }),
          ],
        }),
        (0, r.jsxs)(`g`, {
          transform: `translate(26.28 26.28)`,
          children: [
            (0, r.jsx)(`path`, {
              d: `M5.23927 13.1157C8.12286 13.1157 10.4785 15.4713 10.4785 18.3549C10.4785 21.2385 8.12286 23.5941 5.23927 23.5941C2.35568 23.5941 7.4362e-05 21.2385 7.4362e-05 18.3549V13.1157H5.23927Z`,
              fill: `#ECB22E`,
            }),
            (0, r.jsx)(`path`, {
              d: `M5.23927 10.4784C2.35568 10.4784 7.4362e-05 8.12279 7.4362e-05 5.2392C7.4362e-05 2.35561 2.35568 0 5.23927 0H18.3576C21.2412 0 23.5968 2.35561 23.5968 5.2392C23.5968 8.12279 21.2412 10.4784 18.3576 10.4784H5.23927Z`,
              fill: `#ECB22E`,
            }),
          ],
        }),
      ],
    }),
  I = 13,
  L = 5e3,
  R = [
    {
      id: `opus`,
      model: `Claude Opus 5.5`,
      provider: `AWS Bedrock`,
      providerLogo: (0, r.jsx)(j, {}),
      region: `us-east-1`,
      price: `$5 / $25 per 1M`,
      after: [{ label: `Code`, value: `429 · Too many requests` }],
      logo: (0, r.jsx)(D, {}),
      end: 1.6,
      ends: `failed`,
      spend: 0,
      reason: `Rate limited · 429`,
    },
    {
      id: `gpt`,
      model: `GPT-6`,
      provider: `Azure OpenAI`,
      providerLogo: (0, r.jsx)(M, {}),
      region: `Sweden Central`,
      price: `$1.25 / $10 per 1M`,
      after: [{ label: `Tokens`, value: `1,284 in · 0 out` }],
      logo: (0, r.jsx)(O, {}),
      end: 6.6,
      ends: `failed`,
      spend: 6e-4,
      reason: `Timed out`,
    },
    {
      id: `gemini`,
      model: `Gemini 3.8 Pro`,
      provider: `Google Vertex`,
      providerLogo: (0, r.jsx)(N, {}),
      region: `europe-west4`,
      price: `$1.25 / $5 per 1M`,
      after: [{ label: `Tokens`, value: `1,284 in · 412 out` }],
      logo: (0, r.jsx)(k, {}),
      end: 8.5,
      ends: `answered`,
      spend: 0.0021,
      note: `412 tokens`,
    },
    {
      id: `grok`,
      model: `Grok 4`,
      provider: `xAI`,
      providerLogo: (0, r.jsx)(A, {}),
      region: `us-west`,
      price: `$3 / $15 per 1M`,
      after: [],
      logo: (0, r.jsx)(A, {}),
      ends: `answered`,
      spend: 0,
    },
  ],
  z = 0.8;
function B() {
  let [e, t] = (0, n.useState)(() => Date.now()),
    [i, a] = (0, n.useState)(e);
  (0, n.useEffect)(() => {
    let n = window.setInterval(() => {
      let n = Date.now();
      ((n - e) / 1e3 > I && t(n), a(n));
    }, 100);
    return () => window.clearInterval(n);
  }, [e]);
  let o = (i - e) / 1e3 - z,
    s = 0,
    c = o < 0 ? `wait` : `go`,
    l = R.map(({ end: t, ends: n, spend: r, price: i, after: a, ...l }) => {
      let u = { ...l, timeout: L, details: [{ label: `Price`, value: i }] };
      if (c === `skip`) return { ...u, status: `skipped` };
      if (c === `wait`) return { ...u, status: `waiting` };
      let d = s;
      if (t === void 0 || o < t) {
        c = `wait`;
        let n = t === void 0 ? 0 : Math.max(0, (o - d) / (t - d));
        return {
          ...u,
          status: `trying`,
          startedAt: e + (z + d) * 1e3,
          cost: r * n,
        };
      }
      return (
        (s = t),
        n === `answered` && (c = `skip`),
        {
          ...u,
          status: n,
          duration: (t - d) * 1e3,
          cost: r,
          details: [...a, ...u.details],
        }
      );
    });
  return (0, r.jsx)(`div`, {
    className: `fcc-demo`,
    children: (0, r.jsx)(T, {
      title: `Summarize support ticket`,
      route: `openrouter/auto`,
      attempts: l,
      now: i,
      request: {
        name: `HubSpot · Ticket #4821`,
        logo: (0, r.jsx)(P, {}),
        text: `Summarize this ticket for the on-call engineer: what broke, who's affected and what the customer already tried.`,
        details: [
          { label: `Input`, value: `1,284 tokens` },
          { label: `Order`, value: `Cheapest first, 5s each` },
        ],
      },
      response: {
        name: `Slack · #support-escalations`,
        logo: (0, r.jsx)(F, {}),
        text: `Checkout fails for EU cards since 14:02 – about 40 merchants affected. The customer cleared caches and retried; the logs point to the new 3-D Secure step.`,
        details: [{ label: `Output`, value: `412 tokens` }],
      },
    }),
  });
}
export const FallbackChainDemo = B;
export default FallbackChainDemo;
