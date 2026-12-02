// @ts-nocheck
"use client";
// Reconstructed from the public affectUI demo bundle for agent-time-split.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

const n = React,
  r = JSXRuntime,
  i = [0, 1, 2, 3, 4].map((e) => `var(--ui-atsc-c${e})`),
  a = (e) => (Number.isFinite(e) && e > 0 ? e : 0),
  o = (e) => {
    let t = Math.round(a(e) / 1e3);
    if (t < 60) return `${t}s`;
    let n = Math.floor(t / 60);
    if (n < 60) return `${n}m ${String(t % 60).padStart(2, `0`)}s`;
    let r = Math.floor(n / 60);
    return r < 100
      ? `${r}h ${String(n % 60).padStart(2, `0`)}m`
      : `${Math.floor(r / 24).toLocaleString(`en-US`)}d ${String(r % 24).padStart(2, `0`)}h`;
  },
  s = (e, t, n) => {
    if (!t) return e.map(() => 0);
    let r = e.map((e) => (e / t) * n),
      i = r.map((t, n) => (e[n] > 0 ? Math.max(1, Math.floor(t)) : 0)),
      a = n - i.reduce((e, t) => e + t, 0),
      o = r.map((e, t) => [e - Math.floor(e), t]).sort((e, t) => t[0] - e[0]);
    for (let t = 0; a > 0 && t < o.length * 2; t++) {
      let n = o[t % o.length][1];
      e[n] > 0 && (i[n]++, a--);
    }
    for (; a < 0; ) {
      let e = i.indexOf(Math.max(...i));
      (i[e]--, a++);
    }
    return i;
  },
  c = () =>
    (0, r.jsxs)(`svg`, {
      width: `16`,
      height: `16`,
      viewBox: `0 0 16 16`,
      fill: `none`,
      "aria-hidden": `true`,
      children: [
        (0, r.jsx)(`circle`, {
          cx: `8`,
          cy: `9`,
          r: `5.25`,
          stroke: `currentColor`,
          strokeWidth: `1.5`,
        }),
        (0, r.jsx)(`path`, {
          d: `M8 6.5V9l1.6 1.2M6.5 1.75h3M12.2 4.3l.9-.9`,
          stroke: `currentColor`,
          strokeWidth: `1.5`,
          strokeLinecap: `round`,
          strokeLinejoin: `round`,
        }),
      ],
    }),
  l = () =>
    (0, r.jsx)(`svg`, {
      width: `14`,
      height: `14`,
      viewBox: `0 0 24 24`,
      fill: `none`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `M20 12L4 12M20 12L15 17M20 12L15 7`,
        stroke: `currentColor`,
        strokeWidth: `1.8`,
        strokeLinecap: `round`,
        strokeLinejoin: `round`,
      }),
    });
function u({
  slices: e,
  live: t,
  ticks: u = 60,
  title: f = `Agent Time Split`,
  icon: p,
  actionLabel: m = `Open`,
  onAction: h,
  formatDuration: g = o,
  className: _,
}) {
  let [v, y] = (0, n.useState)(null),
    b = Math.max(12, Math.min(160, Math.round(Number.isFinite(u) ? u : 60))),
    x =
      e.length > 4
        ? [
            ...e.slice(0, 3),
            {
              id: `__other`,
              label: `Other (${e.length - 3})`,
              ms: e.slice(3).reduce((e, t) => e + a(t.ms), 0),
              color: `var(--ui-atsc-c4)`,
            },
          ]
        : e,
    S = x.reduce((e, t) => e + t.label.length, 0) > 44,
    C = x.map((e) => a(e.ms)),
    w = C.reduce((e, t) => e + t, 0),
    T = s(C, w, b),
    E = (e) => x[e]?.color ?? i[Math.min(e, i.length - 1)],
    D = [];
  T.forEach((e, t) => {
    for (let n = 0; n < e; n++) D.push(t);
  });
  let O = t && T[0] ? T[0] - 1 : -1,
    k = (e) =>
      w
        ? C[e] > 0 && C[e] / w < 0.01
          ? `<1`
          : String(Math.round((C[e] / w) * 100))
        : `0`;
  return (0, r.jsxs)(`div`, {
    className: [`ui-atsc`, _].filter(Boolean).join(` `),
    "data-crowded": S ? `` : void 0,
    style: { "--n": b },
    children: [
      (0, r.jsxs)(`header`, {
        className: `ui-atsc__head`,
        children: [
          (0, r.jsx)(`span`, {
            className: `ui-atsc__icon`,
            children: p ?? (0, r.jsx)(c, {}),
          }),
          (0, r.jsx)(`span`, {
            className: `ui-atsc__title`,
            title: f,
            children: f,
          }),
          h &&
            (0, r.jsxs)(`button`, {
              type: `button`,
              className: `ui-atsc__btn`,
              onClick: h,
              children: [m, (0, r.jsx)(l, {})],
            }),
        ],
      }),
      (0, r.jsxs)(`div`, {
        className: `ui-atsc__panel`,
        "data-picking": v === null ? void 0 : ``,
        children: [
          (0, r.jsxs)(`div`, {
            className: `ui-atsc__top`,
            children: [
              (0, r.jsx)(`span`, {
                className: `ui-atsc__value`,
                children: w ? g(w) : `No time yet`,
              }),
              (0, r.jsx)(`span`, {
                className: `ui-atsc__legend`,
                "aria-hidden": `true`,
                children: x.map((e, t) =>
                  (0, r.jsxs)(
                    `span`,
                    {
                      "data-on": v === t ? `` : void 0,
                      style: { "--c": E(t) },
                      children: [(0, r.jsx)(`i`, {}), e.label],
                    },
                    e.id,
                  ),
                ),
              }),
            ],
          }),
          (0, r.jsx)(`div`, {
            className: `ui-atsc__strip`,
            "aria-hidden": `true`,
            children: (D.length ? D : Array(b).fill(-1)).map((e, t) =>
              (0, r.jsx)(
                `span`,
                {
                  className: `ui-atsc__tick`,
                  "data-off": e < 0 ? `` : void 0,
                  "data-on": v === e ? `` : void 0,
                  "data-live": t === O ? `` : void 0,
                  style: { "--c": e >= 0 ? E(e) : void 0, "--d": `${t * 9}ms` },
                },
                t,
              ),
            ),
          }),
          (0, r.jsx)(`ul`, {
            className: `ui-atsc__parts`,
            "aria-label": `${f}: ${w ? g(w) : `no time yet`}`,
            children: x.map((e, t) =>
              (0, r.jsxs)(
                `li`,
                {
                  tabIndex: 0,
                  style: { "--c": E(t) },
                  "data-on": v === t ? `` : void 0,
                  onMouseEnter: () => y(t),
                  onMouseLeave: () => y(null),
                  onFocus: () => y(t),
                  onBlur: () => y(null),
                  "aria-label": `${e.label}: ${g(C[t])}, ${k(t)}%`,
                  children: [
                    (0, r.jsx)(`span`, {
                      className: `ui-atsc__time`,
                      children: g(C[t]),
                    }),
                    (0, r.jsxs)(`span`, {
                      className: `ui-atsc__pct`,
                      children: [
                        k(t),
                        `%`,
                        (0, r.jsxs)(`span`, {
                          className: `ui-atsc__name`,
                          dir: `auto`,
                          children: [` · `, e.label],
                        }),
                      ],
                    }),
                  ],
                },
                e.id,
              ),
            ),
          }),
        ],
      }),
    ],
  });
}
var d = "";
export const AgentTimeSplit = u;
export default AgentTimeSplit;
