// @ts-nocheck
"use client";
// Reconstructed from the public affectUI demo bundle for thinking-state.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

var n = React,
  r = JSXRuntime,
  i = 160;
function a({
  steps: e,
  doneLabel: t = `Finished thinking`,
  stepMs: a = 1300,
  loop: d = !1,
  collapseOnDone: m = !1,
  onDone: h,
  className: g,
}) {
  let _ = (0, n.useMemo)(() => f(e), [e]),
    v = Number.isFinite(a) && a >= 0 ? a : 1300,
    [y, b] = (0, n.useState)(0),
    [x, S] = (0, n.useState)(Math.min(1, _.length)),
    [C, w] = (0, n.useState)(!1),
    [T, E] = (0, n.useState)(0),
    [D, O] = (0, n.useState)(() => Date.now()),
    [k, A] = (0, n.useState)(!0),
    [j, M] = (0, n.useState)(() => new Set()),
    N = (0, n.useRef)(0),
    P = (0, n.useRef)(!1);
  (0, n.useEffect)(() => {
    ((N.current = Date.now()),
      O(N.current),
      S(Math.min(1, _.length)),
      w(!1),
      E(0),
      A(!0),
      M(new Set()));
    let e = [],
      t = 0;
    return (
      _.forEach((n, r) => {
        (r > 0 && e.push(window.setTimeout(() => S(r + 1), t)),
          (t +=
            v +
            (n.kind === `search`
              ? (Math.min(n.sources.length, u) + 1) * i
              : 0)));
      }),
      e.push(
        window.setTimeout(() => {
          let e = Math.max(1, Math.round((Date.now() - N.current) / 1e3));
          (E(e), w(!0), m && A(!1), h?.(e));
        }, t),
      ),
      d &&
        e.push(window.setTimeout(() => !P.current && b((e) => e + 1), t + 4e3)),
      () => e.forEach(clearTimeout)
    );
  }, [y, _, v, d]);
  let F = C ? -1 : x - 1;
  return (0, r.jsxs)(
    `div`,
    {
      className: [`ui-thinkc`, g].filter(Boolean).join(` `),
      "data-done": C || void 0,
      children: [
        (0, r.jsxs)(`button`, {
          type: `button`,
          className: `ui-thinkc__head`,
          "aria-expanded": k,
          onClick: () => A((e) => !e),
          children: [
            (0, r.jsx)(`span`, {
              className: `ui-thinkc__mark`,
              "aria-hidden": `true`,
              children: Array.from({ length: 9 }, (e, t) =>
                (0, r.jsx)(`i`, { style: { animationDelay: `${s[t]}ms` } }, t),
              ),
            }),
            (0, r.jsx)(
              `span`,
              {
                className: `ui-thinkc__title`,
                children: C
                  ? `Worked for ${c(T)}`
                  : (0, r.jsxs)(r.Fragment, {
                      children: [
                        (0, r.jsx)(`span`, {
                          className: `ui-thinkc__shimmer`,
                          "data-text": `Thinking`,
                          children: `Thinking`,
                        }),
                        (0, r.jsx)(`span`, {
                          className: `ui-thinkc__time`,
                          children: (0, r.jsx)(l, { since: D }),
                        }),
                      ],
                    }),
              },
              C ? `done` : `busy`,
            ),
            (0, r.jsx)(`span`, {
              className: `ui-thinkc__chevron`,
              "aria-hidden": `true`,
              children: (0, r.jsx)(`svg`, {
                viewBox: `0 0 16 16`,
                children: (0, r.jsx)(`path`, { d: `M4.5 6.25 8 9.75l3.5-3.5` }),
              }),
            }),
          ],
        }),
        (0, r.jsx)(`div`, {
          className: `ui-thinkc__body`,
          "data-open": k,
          children: (0, r.jsx)(`div`, {
            className: `ui-thinkc__clip`,
            children: (0, r.jsxs)(`ol`, {
              className: `ui-thinkc__list`,
              "aria-live": `polite`,
              children: [
                _.slice(0, x).map((e, t) => {
                  let n = t === F,
                    a =
                      e.kind === `search` && n
                        ? (e.activeLabel ?? `Searching`)
                        : e.label;
                  return (0, r.jsxs)(
                    `li`,
                    {
                      className: `ui-thinkc__item`,
                      "data-kind": e.kind,
                      "data-active": n || void 0,
                      children: [
                        (0, r.jsx)(`span`, {
                          className: `ui-thinkc__node`,
                          "aria-hidden": `true`,
                          children:
                            e.kind === `search`
                              ? (0, r.jsxs)(`svg`, {
                                  viewBox: `0 0 24 24`,
                                  className: `ui-thinkc__globe`,
                                  children: [
                                    (0, r.jsx)(`path`, {
                                      d: `M22 12A10 10 0 1 0 12 22`,
                                    }),
                                    (0, r.jsx)(`path`, {
                                      d: `M20 5.7c-.93.07-2.13.43-2.96 1.5-1.5 1.94-3 2.1-4 1.46-1.5-.97-.24-2.54-2-3.4-1.15-.56-1.31-2.07-.67-3.26`,
                                    }),
                                    (0, r.jsx)(`path`, {
                                      d: `M2 11c.76.66 1.83 1.27 3.09 1.27 2.6 0 3.12.5 3.12 2.48s0 1.99.52 3.48c.34.97.46 1.94-.22 2.77`,
                                    }),
                                    (0, r.jsx)(`path`, {
                                      d: `m19.9 19.93 2.1 2.07m-.89-4.95a4.05 4.05 0 1 1-8.11 0 4.05 4.05 0 0 1 8.11 0Z`,
                                    }),
                                  ],
                                })
                              : (0, r.jsx)(`span`, {
                                  className: `ui-thinkc__dot`,
                                }),
                        }),
                        (0, r.jsxs)(`div`, {
                          className: `ui-thinkc__content`,
                          children: [
                            (0, r.jsx)(`span`, {
                              className: n
                                ? `ui-thinkc__label ui-thinkc__shimmer`
                                : `ui-thinkc__label`,
                              "data-text": a,
                              dir: `auto`,
                              children: a,
                            }),
                            e.kind === `search` &&
                              (0, r.jsxs)(`div`, {
                                className: `ui-thinkc__sources`,
                                children: [
                                  [
                                    ...e.sources,
                                    ...(j.has(t) ? (e.moreSources ?? []) : []),
                                  ].map((t, n) =>
                                    (0, r.jsx)(
                                      o,
                                      {
                                        source: t,
                                        delay:
                                          n < e.sources.length
                                            ? 120 + Math.min(n, u) * i
                                            : Math.min(
                                                n - e.sources.length,
                                                u,
                                              ) * 70,
                                      },
                                      t.label + n,
                                    ),
                                  ),
                                  e.moreSources?.length
                                    ? (0, r.jsx)(`button`, {
                                        type: `button`,
                                        className: `ui-thinkc__source ui-thinkc__more`,
                                        "aria-expanded": j.has(t),
                                        style: {
                                          animationDelay: `${120 + Math.min(e.sources.length, u) * i}ms`,
                                        },
                                        onClick: () => {
                                          ((P.current = !0),
                                            M((e) => {
                                              let n = new Set(e);
                                              return (
                                                n.has(t)
                                                  ? n.delete(t)
                                                  : n.add(t),
                                                n
                                              );
                                            }));
                                        },
                                        children: j.has(t)
                                          ? `Show less`
                                          : `+${e.moreSources.length.toLocaleString(`en-US`)} more`,
                                      })
                                    : null,
                                ],
                              }),
                          ],
                        }),
                      ],
                    },
                    t,
                  );
                }),
                C &&
                  (0, r.jsxs)(`li`, {
                    className: `ui-thinkc__item`,
                    "data-kind": `done`,
                    children: [
                      (0, r.jsx)(`span`, {
                        className: `ui-thinkc__node`,
                        "aria-hidden": `true`,
                        children: (0, r.jsxs)(`svg`, {
                          viewBox: `0 0 16 16`,
                          className: `ui-thinkc__check`,
                          children: [
                            (0, r.jsx)(`circle`, {
                              cx: `8`,
                              cy: `8`,
                              r: `6.5`,
                            }),
                            (0, r.jsx)(`path`, {
                              d: `M5.4 8.3l1.75 1.75L10.7 6.4`,
                            }),
                          ],
                        }),
                      }),
                      (0, r.jsx)(`div`, {
                        className: `ui-thinkc__content`,
                        children: (0, r.jsx)(`span`, {
                          className: `ui-thinkc__label`,
                          dir: `auto`,
                          children: t,
                        }),
                      }),
                    ],
                  }),
              ],
            }),
          }),
        }),
      ],
    },
    y,
  );
}
function o({ source: e, delay: t }) {
  let n = e.tooltip ?? e.href?.replace(/^https?:\/\//, ``),
    i = (0, r.jsxs)(r.Fragment, {
      children: [
        e.icon &&
          (0, r.jsx)(`span`, {
            className: `ui-thinkc__favicon`,
            onErrorCapture: (e) => (e.currentTarget.style.display = `none`),
            children: e.icon,
          }),
        (0, r.jsx)(`span`, {
          className: `ui-thinkc__source-label`,
          dir: `auto`,
          title: n ? void 0 : e.label,
          children: e.label,
        }),
        n &&
          (0, r.jsx)(`span`, {
            className: `ui-thinkc__tip`,
            "aria-hidden": `true`,
            children: n,
          }),
      ],
    }),
    a = {
      className: `ui-thinkc__source`,
      "data-count": !e.icon || void 0,
      style: { animationDelay: `${t}ms` },
    };
  return e.href
    ? (0, r.jsx)(`a`, {
        ...a,
        href: e.href,
        target: `_blank`,
        rel: `noreferrer`,
        children: i,
      })
    : (0, r.jsx)(`span`, { ...a, children: i });
}
var s = [0, 120, 240, 120, 240, 360, 240, 360, 480],
  c = (e) => {
    let t = Number.isFinite(e) ? Math.max(0, Math.floor(e)) : 0;
    if (t < 60) return `${t}s`;
    let n = Math.floor(t / 60);
    if (n < 60) return `${n}m ${String(t % 60).padStart(2, `0`)}s`;
    let r = Math.floor(n / 60);
    return r < 24
      ? `${r}h ${String(n % 60).padStart(2, `0`)}m`
      : `${Math.floor(r / 24)}d ${r % 24}h`;
  };
function l({ since: e }) {
  let [t, i] = (0, n.useState)(() => Date.now());
  return (
    (0, n.useEffect)(() => {
      let e = window.setInterval(() => i(Date.now()), 250);
      return () => clearInterval(e);
    }, []),
    (0, r.jsx)(r.Fragment, { children: c((t - e) / 1e3) })
  );
}
var u = 12,
  d = (e) =>
    Array.isArray(e)
      ? e
          .filter((e) => e && typeof e == `object`)
          .map((e) => ({ ...e, label: String(e.label ?? ``) }))
      : [],
  f = (e) =>
    Array.isArray(e)
      ? e
          .filter((e) => e && typeof e == `object`)
          .map((e) =>
            e.kind === `search`
              ? {
                  ...e,
                  label: String(e.label ?? ``),
                  sources: d(e.sources),
                  moreSources: d(e.moreSources),
                }
              : { kind: `step`, label: String(e.label ?? ``) },
          )
      : [],
  p = "";
export { a as t };
export default a;
