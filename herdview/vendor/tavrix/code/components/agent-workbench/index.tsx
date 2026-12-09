// @ts-nocheck
"use client";
// Reconstructed from the public upstream demo bundle for agent-workbench.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

 const n = React,
  r = JSXRuntime,
  i = [0, 120, 240, 120, 240, 360, 240, 360, 480],
  a = (e) => {
    let t = 0;
    for (let n of e) t = (t * 31 + n.charCodeAt(0)) >>> 0;
    for (let e = 0; e < 64; e++) {
      let n = (t >> e % 26) & 63,
        r = [0, 1, 2].flatMap((e) => {
          let t = (n >> (e * 2)) & 1;
          return [t, (n >> (e * 2 + 1)) & 1, t];
        });
      if (r.filter(Boolean).length >= 5) return r;
      t = (t * 1103515245 + 12345) >>> 0;
    }
    return [1, 0, 1, 0, 1, 0, 1, 0, 1];
  };
function o({ id: e, busy: t, person: n }) {
  let o = n ? [1, 1, 1, 1, 1, 1, 1, 1, 1] : a(e);
  return (0, r.jsx)(`span`, {
    className: `ui-awbc__mark`,
    "data-busy": t ? `` : void 0,
    "data-person": n ? `` : void 0,
    "aria-hidden": `true`,
    children: o.map((e, t) =>
      (0, r.jsx)(
        `i`,
        { "data-on": e ? `` : void 0, style: { animationDelay: `${i[t]}ms` } },
        t,
      ),
    ),
  });
}
function s() {
  let e = `ui-awbc-folder` + (0, n.useId)().replace(/[^a-zA-Z0-9_-]/g, ``);
  return (0, r.jsxs)(`svg`, {
    viewBox: `0 0 32 26`,
    "aria-hidden": `true`,
    children: [
      (0, r.jsxs)(`defs`, {
        children: [
          (0, r.jsxs)(`linearGradient`, {
            id: `${e}b`,
            x1: `0`,
            y1: `0`,
            x2: `0`,
            y2: `1`,
            children: [
              (0, r.jsx)(`stop`, { offset: `0`, stopColor: `#3E9FDF` }),
              (0, r.jsx)(`stop`, { offset: `1`, stopColor: `#2B88D2` }),
            ],
          }),
          (0, r.jsxs)(`linearGradient`, {
            id: `${e}f`,
            x1: `0`,
            y1: `0`,
            x2: `0`,
            y2: `1`,
            children: [
              (0, r.jsx)(`stop`, { offset: `0`, stopColor: `#74C9F9` }),
              (0, r.jsx)(`stop`, { offset: `1`, stopColor: `#5BB6EE` }),
            ],
          }),
        ],
      }),
      (0, r.jsx)(`path`, {
        d: `M3.2 0h7.6c1.1 0 1.8.3 2.6 1l1.5 1.3c.6.5 1.2.7 2 .7h11.9A3.2 3.2 0 0 1 32 6.2v16.6a3.2 3.2 0 0 1-3.2 3.2H3.2A3.2 3.2 0 0 1 0 22.8V3.2A3.2 3.2 0 0 1 3.2 0Z`,
        fill: `url(#${e}b)`,
      }),
      (0, r.jsx)(`rect`, {
        y: `5`,
        width: `32`,
        height: `21`,
        rx: `3.2`,
        fill: `url(#${e}f)`,
      }),
      (0, r.jsx)(`rect`, {
        x: `0.6`,
        y: `5.3`,
        width: `30.8`,
        height: `0.8`,
        rx: `0.4`,
        fill: `#fff`,
        opacity: `0.28`,
      }),
      (0, r.jsx)(`rect`, {
        y: `21.2`,
        width: `32`,
        height: `0.7`,
        fill: `#fff`,
        opacity: `0.22`,
      }),
      (0, r.jsx)(`rect`, {
        y: `22.8`,
        width: `32`,
        height: `0.7`,
        fill: `#fff`,
        opacity: `0.16`,
      }),
    ],
  });
}
var c = () =>
    (0, r.jsxs)(`svg`, {
      width: `15`,
      height: `15`,
      viewBox: `0 0 24 24`,
      fill: `none`,
      stroke: `currentColor`,
      strokeWidth: `1.6`,
      strokeLinejoin: `round`,
      "aria-hidden": `true`,
      className: `ui-awbc__file-icon`,
      children: [
        (0, r.jsx)(`path`, {
          d: `M14 2.5H7A2.5 2.5 0 0 0 4.5 5v14A2.5 2.5 0 0 0 7 21.5h10a2.5 2.5 0 0 0 2.5-2.5V8Z`,
        }),
        (0, r.jsx)(`path`, { d: `M14 2.5V8h5.5` }),
      ],
    }),
  l = () =>
    (0, r.jsx)(`svg`, {
      width: `12`,
      height: `12`,
      viewBox: `0 0 24 24`,
      fill: `none`,
      stroke: `currentColor`,
      strokeWidth: `2.4`,
      strokeLinecap: `round`,
      strokeLinejoin: `round`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, { d: `M5 13l4 4L19 7` }),
    }),
  u = () =>
    (0, r.jsxs)(`svg`, {
      className: `ui-awbc__spinner`,
      width: `12`,
      height: `12`,
      viewBox: `0 0 24 24`,
      fill: `none`,
      "aria-hidden": `true`,
      children: [
        (0, r.jsx)(`circle`, {
          cx: `12`,
          cy: `12`,
          r: `8.5`,
          stroke: `currentColor`,
          strokeOpacity: `0.25`,
          strokeWidth: `2.5`,
        }),
        (0, r.jsx)(`path`, {
          d: `M12 3.5A8.5 8.5 0 0 1 20.5 12`,
          stroke: `currentColor`,
          strokeLinecap: `round`,
          strokeWidth: `2.5`,
        }),
      ],
    }),
  d = () =>
    typeof window < `u` &&
    window.matchMedia(`(prefers-reduced-motion: reduce)`).matches,
  f = 4,
  p = 4,
  m = 10;
function h({
  user: e,
  agent: t,
  tools: i,
  files: a = [],
  steps: h,
  reading: _,
  done: b = !1,
  title: x = `Agent workbench`,
  className: S,
}) {
  let C = b ? void 0 : h.find((e) => e.running),
    w = i.length > f ? i.slice(0, 3) : i,
    T = i.slice(w.length),
    [E, D] = (0, n.useState)(!1),
    O = C?.at,
    k = h.slice(-3).reverse(),
    A = (0, n.useId)(),
    [j, M] = (0, n.useState)(null),
    N = `ui-awbc-pop` + (0, n.useId)().replace(/[^a-zA-Z0-9_-]/g, ``),
    P = (0, n.useRef)(null),
    F = (0, n.useRef)(0),
    I = (e) => {
      (window.clearTimeout(F.current),
        M((e) => e && { ...e, leaving: !0 }),
        (F.current = window.setTimeout(
          () => M((e) => (e?.leaving ? null : e)),
          d() ? 0 : 130,
        )),
        e && P.current?.focus());
    },
    L = (e, t, n) => {
      if (j && !j.leaving && j.kind === e && j.id === t) return I();
      (window.clearTimeout(F.current), (P.current = n), M({ kind: e, id: t }));
    },
    R = (e, t) => j?.kind === e && j.id === t;
  ((0, n.useEffect)(() => {
    if (!j || j.leaving) return;
    let e = (e) => {
        let t = e.target;
        (t &&
          H.current?.contains(t) &&
          t.closest(`.ui-awbc__pop, [data-awbc-trigger]`)) ||
          I();
      },
      t = (e) => {
        e.key === `Escape` && I(!0);
      };
    return (
      document.addEventListener(`pointerdown`, e),
      document.addEventListener(`keydown`, t),
      () => {
        (document.removeEventListener(`pointerdown`, e),
          document.removeEventListener(`keydown`, t));
      }
    );
  }, [j]),
    (0, n.useEffect)(() => () => window.clearTimeout(F.current), []));
  let z = (e, t, n) => ({
      "data-awbc-trigger": ``,
      "aria-label": n,
      "aria-expanded": R(e, t) && !j?.leaving,
      "aria-controls": R(e, t) ? N : void 0,
      onClick: (n) => L(e, t, n.currentTarget),
    }),
    B = h.filter((e) => !e.running || b).length,
    V = i.filter((e) => h.some((t) => t.at === e.id)).length,
    H = (0, n.useRef)(null),
    U = (0, n.useRef)(null),
    W = (0, n.useRef)(null),
    G = (0, n.useRef)(null),
    K = (0, n.useRef)(new Map()),
    [q, J] = (0, n.useState)([]),
    [Y, X] = (0, n.useState)({ w: 0, h: 0 });
  (0, n.useLayoutEffect)(() => {
    let e = H.current;
    if (!e) return;
    let t = () => {
      let t = e.getBoundingClientRect(),
        n = e.offsetWidth ? t.width / e.offsetWidth : 1,
        r = (e) => {
          if (!e) return null;
          let r = e.getBoundingClientRect();
          return {
            l: (r.left - t.left) / n,
            t: (r.top - t.top) / n,
            r: (r.right - t.left) / n,
            b: (r.bottom - t.top) / n,
          };
        },
        i = r(U.current);
      if (!i) return;
      let a =
          getComputedStyle(e).getPropertyValue(`--ui-awbc-stacked`).trim() ===
          `1`,
        o = [];
      if (!a) {
        let e = r(W.current),
          t = r(G.current),
          n = (i.t + i.b) / 2;
        if (e) {
          let t = (e.t + e.b) / 2;
          o.push({
            id: `user`,
            d: `M${e.r} ${t}H${i.l}`,
            from: [e.r, t],
            to: [i.l, t],
          });
        }
        t &&
          o.push({
            id: `files`,
            d: `M${i.r} ${n}H${t.l}`,
            from: [i.r, n],
            to: [t.l, n],
          });
        let a = w.map((e) => r(K.current.get(e.id) ?? null)),
          s = a.filter(Boolean),
          c = s.length ? Math.min(...s.map((e) => e.t)) : i.b + 60,
          l = (i.b + c) / 2;
        w.forEach((e, t) => {
          let n = a[t];
          if (!n) return;
          let r = i.l + ((i.r - i.l) * (t + 1)) / (w.length + 1),
            s = (n.l + n.r) / 2;
          if (Math.abs(r - s) < 16 && s > i.l + 12 && s < i.r - 12) {
            o.push({
              id: e.id,
              d: `M${s} ${i.b}V${n.t}`,
              from: [s, i.b],
              to: [s, n.t],
            });
            return;
          }
          let c = s > r ? 1 : -1,
            u = Math.min(m, Math.abs(s - r) / 2, (l - i.b) / 2);
          o.push({
            id: e.id,
            d: `M${r} ${i.b}V${l - u}Q${r} ${l} ${r + c * u} ${l}H${s - c * u}Q${s} ${l} ${s} ${l + u}V${n.t}`,
            from: [r, i.b],
            to: [s, n.t],
          });
        });
      }
      (J(o), X({ w: e.offsetWidth, h: e.offsetHeight }));
    };
    t();
    let n = new ResizeObserver(t);
    return (n.observe(e), () => n.disconnect());
  }, [i.length, a.length]);
  let Z = (e) =>
    O === e ? `on` : h.some((t) => t.at === e && !t.running) ? `used` : void 0;
  return (0, r.jsxs)(`section`, {
    className: [`ui-awbc`, S].filter(Boolean).join(` `),
    "aria-label": x,
    children: [
      (0, r.jsxs)(`div`, {
        ref: H,
        className: `ui-awbc__stage`,
        children: [
          (0, r.jsxs)(`svg`, {
            className: `ui-awbc__wires`,
            width: Y.w,
            height: Y.h,
            viewBox: `0 0 ${Y.w || 1} ${Y.h || 1}`,
            "aria-hidden": `true`,
            children: [
              q.map((e) =>
                (0, r.jsx)(
                  `path`,
                  {
                    d: e.d,
                    className: `ui-awbc__wire`,
                    "data-on": O === e.id ? `` : void 0,
                  },
                  e.id,
                ),
              ),
              q
                .filter((e) => e.id === O)
                .map((e) => (0, r.jsx)(v, { d: e.d }, `${e.id}-${C?.id}`)),
            ],
          }),
          (0, r.jsx)(`svg`, {
            className: `ui-awbc__wires ui-awbc__ports`,
            width: Y.w,
            height: Y.h,
            viewBox: `0 0 ${Y.w || 1} ${Y.h || 1}`,
            "aria-hidden": `true`,
            children: q.flatMap((e) =>
              [e.from, e.to].map((t, n) =>
                (0, r.jsx)(
                  `circle`,
                  {
                    cx: t[0],
                    cy: t[1],
                    r: 3.25,
                    className: `ui-awbc__port`,
                    "data-on": O === e.id ? `` : void 0,
                  },
                  `${e.id}${n}`,
                ),
              ),
            ),
          }),
          (0, r.jsxs)(`div`, {
            ref: W,
            className: `ui-awbc__card ui-awbc__user`,
            "data-on": O === `user` ? `` : void 0,
            children: [
              (0, r.jsxs)(`div`, {
                className: `ui-awbc__who`,
                children: [
                  (0, r.jsx)(`span`, {
                    className: `ui-awbc__avatar`,
                    "data-photo": e.avatar || (e.photo && !E) ? `` : void 0,
                    children:
                      e.avatar ??
                      (e.photo && !E
                        ? (0, r.jsx)(`img`, {
                            src: e.photo,
                            alt: ``,
                            onError: () => D(!0),
                          })
                        : (0, r.jsx)(o, { id: `person`, person: !0 })),
                  }),
                  (0, r.jsx)(`span`, {
                    className: `ui-awbc__name`,
                    dir: `auto`,
                    children: e.name,
                  }),
                ],
              }),
              e.message
                ? (0, r.jsx)(`p`, {
                    className: `ui-awbc__message`,
                    dir: `auto`,
                    children: (0, r.jsx)(`span`, { children: e.message }),
                  })
                : null,
            ],
          }),
          (0, r.jsxs)(`div`, {
            ref: U,
            className: `ui-awbc__card ui-awbc__agent`,
            "data-done": b ? `` : void 0,
            "data-open": R(`agent`, t.id) ? `` : void 0,
            children: [
              (0, r.jsx)(`button`, {
                type: `button`,
                className: `ui-awbc__hit`,
                ...z(`agent`, t.id, `${t.name} – details`),
              }),
              (0, r.jsxs)(`div`, {
                className: `ui-awbc__agent-head`,
                children: [
                  (0, r.jsx)(`span`, {
                    className: `ui-awbc__avatar`,
                    children: (0, r.jsx)(o, { id: t.id, busy: !b && !!C }),
                  }),
                  (0, r.jsxs)(`span`, {
                    className: `ui-awbc__agent-who`,
                    children: [
                      (0, r.jsx)(`b`, { dir: `auto`, children: t.name }),
                      t.subtitle
                        ? (0, r.jsx)(`span`, {
                            dir: `auto`,
                            children: t.subtitle,
                          })
                        : null,
                    ],
                  }),
                  (0, r.jsx)(`span`, {
                    className: `ui-awbc__state`,
                    "data-done": b ? `` : void 0,
                    children: b
                      ? (0, r.jsxs)(r.Fragment, {
                          children: [(0, r.jsx)(l, {}), `Done`],
                        })
                      : C
                        ? (0, r.jsxs)(r.Fragment, {
                            children: [(0, r.jsx)(u, {}), `Working`],
                          })
                        : `Idle`,
                  }),
                ],
              }),
              (0, r.jsx)(`ol`, {
                className: `ui-awbc__work`,
                "aria-label": `What it does`,
                "aria-live": `polite`,
                id: A,
                children: [0, 1, 2].map((e) => {
                  let t = k[e];
                  if (!t)
                    return e === 0 && !k.length
                      ? (0, r.jsx)(
                          `li`,
                          {
                            className: `ui-awbc__step ui-awbc__waiting`,
                            children: `Waiting for a request`,
                          },
                          `wait`,
                        )
                      : (0, r.jsx)(
                          `li`,
                          {
                            className: `ui-awbc__step`,
                            "data-empty": ``,
                            "aria-hidden": `true`,
                          },
                          `e${e}`,
                        );
                  let n = t.running && !b,
                    a = i.find((e) => e.id === t.at);
                  return (0, r.jsxs)(
                    `li`,
                    {
                      className: `ui-awbc__step`,
                      "data-live": n ? `` : void 0,
                      children: [
                        (0, r.jsx)(`span`, {
                          className: `ui-awbc__step-icon`,
                          "aria-hidden": `true`,
                          children: n
                            ? (0, r.jsx)(`i`, { className: `ui-awbc__spin` })
                            : (0, r.jsx)(l, {}),
                        }),
                        (0, r.jsx)(`span`, {
                          className: `ui-awbc__step-text`,
                          dir: `auto`,
                          children: (0, r.jsx)(`span`, {
                            className: n ? `ui-awbc__shine` : void 0,
                            children: t.text || (n ? `Working…` : `Done`),
                          }),
                        }),
                        t.at === `files`
                          ? (0, r.jsx)(`span`, {
                              className: `ui-awbc__step-logo`,
                              children: (0, r.jsx)(s, {}),
                            })
                          : a?.logo
                            ? (0, r.jsx)(`span`, {
                                className: `ui-awbc__step-logo`,
                                children: a.logo,
                              })
                            : null,
                      ],
                    },
                    t.id,
                  );
                }),
              }),
              R(`agent`, t.id)
                ? (0, r.jsx)(g, {
                    id: N,
                    side: `below`,
                    leaving: j?.leaving,
                    label: `${t.name} – details`,
                    head: (0, r.jsxs)(r.Fragment, {
                      children: [
                        (0, r.jsx)(`span`, {
                          className: `ui-awbc__tool-logo`,
                          children: (0, r.jsx)(o, {
                            id: t.id,
                            busy: !b && !!C,
                          }),
                        }),
                        (0, r.jsxs)(`span`, {
                          className: `ui-awbc__pop-who`,
                          children: [
                            (0, r.jsx)(`b`, { dir: `auto`, children: t.name }),
                            t.subtitle
                              ? (0, r.jsx)(`span`, {
                                  dir: `auto`,
                                  children: t.subtitle,
                                })
                              : null,
                          ],
                        }),
                      ],
                    }),
                    facts: [
                      ...(t.details ?? []),
                      {
                        label: `Now`,
                        value: b
                          ? `Finished`
                          : C
                            ? C.text || `Working…`
                            : `Idle`,
                      },
                      { label: `Steps`, value: `${B} done` },
                      { label: `Tools used`, value: `${V} of ${i.length}` },
                    ],
                  })
                : null,
            ],
          }),
          a.length
            ? (0, r.jsxs)(`div`, {
                ref: G,
                className: `ui-awbc__card ui-awbc__files`,
                "data-on": O === `files` ? `` : void 0,
                "data-open": j?.kind === `file` ? `` : void 0,
                children: [
                  (0, r.jsxs)(`div`, {
                    className: `ui-awbc__files-head`,
                    children: [
                      (0, r.jsx)(`span`, {
                        className: `ui-awbc__folder`,
                        children: (0, r.jsx)(s, {}),
                      }),
                      (0, r.jsxs)(`span`, {
                        className: `ui-awbc__files-title`,
                        children: [
                          (0, r.jsx)(`b`, { children: `Uploaded files` }),
                          (0, r.jsxs)(`span`, {
                            children: [
                              a.length,
                              ` `,
                              a.length === 1 ? `file` : `files`,
                            ],
                          }),
                        ],
                      }),
                    ],
                  }),
                  (0, r.jsxs)(`ul`, {
                    className: `ui-awbc__file-list`,
                    children: [
                      a
                        .slice(0, a.length > p ? 3 : p)
                        .map((e) =>
                          (0, r.jsxs)(
                            `li`,
                            {
                              className: `ui-awbc__file-item`,
                              children: [
                                (0, r.jsxs)(`button`, {
                                  type: `button`,
                                  className: `ui-awbc__file`,
                                  "data-on":
                                    _ === e.id && O === `files` ? `` : void 0,
                                  ...z(`file`, e.id, `${e.name} – details`),
                                  children: [
                                    (0, r.jsx)(`span`, {
                                      className: `ui-awbc__file-logo`,
                                      children: e.logo ?? (0, r.jsx)(c, {}),
                                    }),
                                    (0, r.jsx)(`span`, {
                                      className: `ui-awbc__file-name`,
                                      dir: `auto`,
                                      title: e.name,
                                      children: e.name,
                                    }),
                                    e.meta
                                      ? (0, r.jsx)(`span`, {
                                          className: `ui-awbc__file-meta`,
                                          children: e.meta,
                                        })
                                      : null,
                                  ],
                                }),
                                R(`file`, e.id)
                                  ? (0, r.jsx)(g, {
                                      id: N,
                                      side: `below`,
                                      leaving: j?.leaving,
                                      label: `${e.name} – details`,
                                      head: (0, r.jsxs)(r.Fragment, {
                                        children: [
                                          (0, r.jsx)(`span`, {
                                            className: `ui-awbc__tool-logo`,
                                            children:
                                              e.logo ?? (0, r.jsx)(c, {}),
                                          }),
                                          (0, r.jsxs)(`span`, {
                                            className: `ui-awbc__pop-who`,
                                            children: [
                                              (0, r.jsx)(`b`, {
                                                dir: `auto`,
                                                children: e.name,
                                              }),
                                              e.meta
                                                ? (0, r.jsx)(`span`, {
                                                    children: e.meta,
                                                  })
                                                : null,
                                            ],
                                          }),
                                          _ === e.id && O === `files`
                                            ? (0, r.jsx)(`span`, {
                                                className: `ui-awbc__tag`,
                                                "data-state": `on`,
                                                children: `Reading`,
                                              })
                                            : null,
                                        ],
                                      }),
                                      facts: e.details ?? [],
                                    })
                                  : null,
                              ],
                            },
                            e.id,
                          ),
                        ),
                      a.length > p
                        ? (0, r.jsxs)(`li`, {
                            className: `ui-awbc__file ui-awbc__file-more`,
                            title: a
                              .slice(3)
                              .map((e) => e.name)
                              .join(`, `),
                            children: [`+`, a.length - p + 1, ` more`],
                          })
                        : null,
                    ],
                  }),
                ],
              })
            : null,
          (0, r.jsxs)(`ul`, {
            className: `ui-awbc__tools`,
            style: {
              gridTemplateColumns: `repeat(${Math.max(1, w.length + +!!T.length)}, minmax(0, ${w.length + +!!T.length < 3 ? `calc((100% - 32px) / 3)` : `1fr`}))`,
            },
            children: [
              w.map((e) => {
                let t = Z(e.id),
                  n = t === `on` ? C?.text : void 0,
                  i = h
                    .filter((t) => t.at === e.id)
                    .slice(-3)
                    .reverse();
                return (0, r.jsx)(
                  `li`,
                  {
                    children: (0, r.jsxs)(`div`, {
                      ref: (t) => {
                        t ? K.current.set(e.id, t) : K.current.delete(e.id);
                      },
                      className: `ui-awbc__card ui-awbc__tool`,
                      "data-on": t === `on` ? `` : void 0,
                      "data-open": R(`tool`, e.id) ? `` : void 0,
                      children: [
                        (0, r.jsx)(`button`, {
                          type: `button`,
                          className: `ui-awbc__hit`,
                          ...z(`tool`, e.id, `${e.name} – details`),
                        }),
                        (0, r.jsxs)(`div`, {
                          className: `ui-awbc__tool-head`,
                          children: [
                            (0, r.jsx)(`span`, {
                              className: `ui-awbc__tool-logo`,
                              children:
                                e.logo ??
                                (0, r.jsx)(`b`, {
                                  children: Array.from(
                                    e.name,
                                  )[0]?.toUpperCase(),
                                }),
                            }),
                            (0, r.jsxs)(`span`, {
                              className: `ui-awbc__tool-who`,
                              children: [
                                (0, r.jsx)(`b`, {
                                  dir: `auto`,
                                  children: e.name,
                                }),
                                e.scope
                                  ? (0, r.jsx)(`span`, {
                                      dir: `auto`,
                                      title: e.scope,
                                      children: e.scope,
                                    })
                                  : null,
                              ],
                            }),
                            (0, r.jsx)(`span`, {
                              className: `ui-awbc__tag`,
                              "data-state": t,
                              children:
                                t === `on`
                                  ? `Calling`
                                  : t === `used`
                                    ? `Used`
                                    : `Ready`,
                            }),
                          ],
                        }),
                        (0, r.jsx)(`p`, {
                          className: `ui-awbc__tool-last`,
                          dir: `auto`,
                          children: n
                            ? (0, r.jsx)(`span`, {
                                className: `ui-awbc__shine`,
                                children: n,
                              })
                            : (0, r.jsxs)(r.Fragment, {
                                children: [
                                  (0, r.jsx)(`span`, {
                                    className: `ui-awbc__tool-what`,
                                    children: e.last || `Nothing yet`,
                                  }),
                                  e.when
                                    ? (0, r.jsx)(`span`, {
                                        className: `ui-awbc__tool-when`,
                                        children: e.when,
                                      })
                                    : null,
                                ],
                              }),
                        }),
                        R(`tool`, e.id)
                          ? (0, r.jsx)(g, {
                              id: N,
                              side: `below`,
                              leaving: j?.leaving,
                              label: `${e.name} – details`,
                              head: (0, r.jsxs)(r.Fragment, {
                                children: [
                                  (0, r.jsx)(`span`, {
                                    className: `ui-awbc__tool-logo`,
                                    children:
                                      e.logo ??
                                      (0, r.jsx)(`b`, {
                                        children: Array.from(
                                          e.name,
                                        )[0]?.toUpperCase(),
                                      }),
                                  }),
                                  (0, r.jsxs)(`span`, {
                                    className: `ui-awbc__pop-who`,
                                    children: [
                                      (0, r.jsx)(`b`, {
                                        dir: `auto`,
                                        children: e.name,
                                      }),
                                      e.scope
                                        ? (0, r.jsx)(`span`, {
                                            dir: `auto`,
                                            children: e.scope,
                                          })
                                        : null,
                                    ],
                                  }),
                                  (0, r.jsx)(`span`, {
                                    className: `ui-awbc__tag`,
                                    "data-state": t,
                                    children:
                                      t === `on`
                                        ? `Calling`
                                        : t === `used`
                                          ? `Used`
                                          : `Ready`,
                                  }),
                                ],
                              }),
                              facts: e.details ?? [],
                              children: (0, r.jsxs)(`div`, {
                                className: `ui-awbc__pop-run`,
                                children: [
                                  (0, r.jsx)(`p`, {
                                    className: `ui-awbc__pop-label`,
                                    children: `This request`,
                                  }),
                                  i.length
                                    ? (0, r.jsx)(`ol`, {
                                        className: `ui-awbc__pop-steps`,
                                        children: i.map((e) => {
                                          let t = e.running && !b;
                                          return (0, r.jsxs)(
                                            `li`,
                                            {
                                              "data-live": t ? `` : void 0,
                                              children: [
                                                (0, r.jsx)(`span`, {
                                                  className: `ui-awbc__step-icon`,
                                                  "aria-hidden": `true`,
                                                  children: t
                                                    ? (0, r.jsx)(`i`, {
                                                        className: `ui-awbc__spin`,
                                                      })
                                                    : (0, r.jsx)(l, {}),
                                                }),
                                                (0, r.jsx)(`span`, {
                                                  className: `ui-awbc__step-text`,
                                                  dir: `auto`,
                                                  children: (0, r.jsx)(`span`, {
                                                    className: t
                                                      ? `ui-awbc__shine`
                                                      : void 0,
                                                    children:
                                                      e.text ||
                                                      (t ? `Working…` : `Done`),
                                                  }),
                                                }),
                                              ],
                                            },
                                            e.id,
                                          );
                                        }),
                                      })
                                    : (0, r.jsx)(`p`, {
                                        className: `ui-awbc__pop-none`,
                                        children: `Not called yet`,
                                      }),
                                ],
                              }),
                            })
                          : null,
                      ],
                    }),
                  },
                  e.id,
                );
              }),
              T.length
                ? (0, r.jsx)(`li`, {
                    children: (0, r.jsxs)(`div`, {
                      className: `ui-awbc__card ui-awbc__tool ui-awbc__more`,
                      "data-on": T.some((e) => e.id === O) ? `` : void 0,
                      children: [
                        (0, r.jsx)(`div`, {
                          className: `ui-awbc__more-logos`,
                          "aria-hidden": `true`,
                          children: T.slice(0, 4).map((e) =>
                            (0, r.jsx)(
                              `span`,
                              {
                                className: `ui-awbc__tool-logo`,
                                children:
                                  e.logo ??
                                  (0, r.jsx)(`b`, {
                                    children: Array.from(
                                      e.name,
                                    )[0]?.toUpperCase(),
                                  }),
                              },
                              e.id,
                            ),
                          ),
                        }),
                        (0, r.jsx)(`p`, {
                          className: `ui-awbc__tool-last`,
                          children: (0, r.jsxs)(`span`, {
                            className: `ui-awbc__tool-what`,
                            title: T.map((e) => e.name).join(`, `),
                            children: [
                              `+`,
                              T.length,
                              ` more `,
                              T.length === 1 ? `tool` : `tools`,
                            ],
                          }),
                        }),
                      ],
                    }),
                  })
                : null,
            ],
          }),
        ],
      }),
    ],
  });
}
function g({
  id: e,
  side: t,
  align: n,
  leaving: i,
  label: a,
  head: o,
  facts: s,
  children: c,
}) {
  let l = s.filter(
    (e) => e.value !== void 0 && e.value !== null && e.value !== ``,
  );
  return (0, r.jsxs)(`div`, {
    id: e,
    className: `ui-awbc__pop`,
    role: `dialog`,
    "aria-label": a,
    "data-side": t,
    "data-align": n,
    "data-leaving": i ? `` : void 0,
    children: [
      (0, r.jsx)(`div`, { className: `ui-awbc__pop-head`, children: o }),
      l.length
        ? (0, r.jsx)(`dl`, {
            className: `ui-awbc__facts`,
            children: l.map((e, t) =>
              (0, r.jsxs)(
                `div`,
                {
                  children: [
                    (0, r.jsx)(`dt`, { dir: `auto`, children: e.label }),
                    (0, r.jsx)(`dd`, {
                      dir: `auto`,
                      title: typeof e.value == `string` ? e.value : void 0,
                      children: e.value,
                    }),
                  ],
                },
                `${e.label}${t}`,
              ),
            ),
          })
        : null,
      c,
    ],
  });
}
var _ = 8;
function v({ d: e }) {
  let t = (0, n.useRef)(null);
  return (
    (0, n.useEffect)(() => {
      let e = t.current;
      if (!e || d()) return;
      let n = [...e.querySelectorAll(`path`)],
        r = n[0]?.getTotalLength() ?? 0;
      if (!r) return;
      let i = Math.min(72, r * 0.7),
        a = n.map((e, t) => {
          let n = (i * (t + 1)) / _;
          return (
            (e.style.strokeDasharray = `${n} ${r + i * 2}`),
            e.animate(
              [{ strokeDashoffset: n }, { strokeDashoffset: -(r + i) + n }],
              {
                duration: Math.max(700, r * 4),
                easing: `cubic-bezier(0.45, 0, 0.25, 1)`,
                iterations: 1 / 0,
              },
            )
          );
        });
      return () => a.forEach((e) => e.cancel());
    }, [e]),
    (0, r.jsx)(`g`, {
      ref: t,
      className: `ui-awbc__light`,
      children: Array.from({ length: _ }, (t, n) =>
        (0, r.jsx)(
          `path`,
          { d: e, style: { strokeDasharray: `0 1000000` } },
          n,
        ),
      ),
    })
  );
}
var y = "",
  b = () =>
    (0, r.jsxs)(`svg`, {
      "aria-hidden": `true`,
      viewBox: `52 42 88 66`,
      children: [
        (0, r.jsx)(`path`, {
          fill: `#4285F4`,
          d: `M58 108h14V74L52 59v43c0 3.32 2.69 6 6 6`,
        }),
        (0, r.jsx)(`path`, {
          fill: `#34A853`,
          d: `M120 108h14c3.32 0 6-2.69 6-6V59l-20 15`,
        }),
        (0, r.jsx)(`path`, {
          fill: `#FBBC04`,
          d: `M120 48v26l20-15v-8c0-7.42-8.47-11.65-14.4-7.2`,
        }),
        (0, r.jsx)(`path`, {
          fill: `#EA4335`,
          d: `M72 74V48l24 18 24-18v26L96 92`,
        }),
        (0, r.jsx)(`path`, {
          fill: `#C5221F`,
          d: `M52 51v8l20 15V48l-5.6-4.2c-5.94-4.45-14.4-.22-14.4 7.2`,
        }),
      ],
    }),
  x = () =>
    (0, r.jsx)(`svg`, {
      "aria-hidden": `true`,
      viewBox: `0 0 200 200`,
      children: (0, r.jsxs)(`g`, {
        transform: `translate(3.75 3.75)`,
        children: [
          (0, r.jsx)(`path`, {
            fill: `#FFFFFF`,
            d: `M148.882 43.618l-47.368-5.263-57.895 5.263-5.264 52.632 5.263 52.632 52.632 6.579 52.632-6.579 5.263-53.947z`,
          }),
          (0, r.jsx)(`path`, {
            fill: `#1A73E8`,
            d: `M65.211 125.276c-3.934-2.658-6.658-6.539-8.145-11.671l9.132-3.763c.829 3.158 2.276 5.605 4.342 7.342 2.053 1.737 4.553 2.592 7.474 2.592 2.987 0 5.553-.908 7.697-2.724s3.224-4.132 3.224-6.934c0-2.868-1.132-5.211-3.395-7.026s-5.105-2.724-8.5-2.724h-5.276v-9.039H76.5c2.921 0 5.382-.789 7.382-2.368 2-1.579 3-3.737 3-6.487 0-2.447-.895-4.395-2.684-5.855s-4.053-2.197-6.803-2.197c-2.684 0-4.816.711-6.395 2.145s-2.724 3.197-3.447 5.276l-9.039-3.763c1.197-3.395 3.395-6.395 6.618-8.987 3.224-2.592 7.342-3.895 12.342-3.895 3.697 0 7.026.711 9.974 2.145 2.947 1.434 5.263 3.421 6.934 5.947 1.671 2.539 2.5 5.382 2.5 8.539 0 3.224-.776 5.947-2.329 8.184-1.553 2.237-3.461 3.947-5.724 5.145v.539c2.987 1.25 5.421 3.158 7.342 5.724 1.908 2.566 2.868 5.632 2.868 9.211s-.908 6.776-2.724 9.579c-1.816 2.803-4.329 5.013-7.513 6.618-3.197 1.605-6.789 2.421-10.776 2.421-4.618.013-8.881-1.316-12.815-3.974z`,
          }),
          (0, r.jsx)(`path`, {
            fill: `#1A73E8`,
            d: `M121.25 79.961l-9.974 7.25-5.013-7.605 17.987-12.974h6.895v61.197h-9.895z`,
          }),
          (0, r.jsx)(`path`, {
            fill: `#EA4335`,
            d: `M148.882 196.25l47.368-47.368-23.684-10.526-23.684 10.526-10.526 23.684z`,
          }),
          (0, r.jsx)(`path`, {
            fill: `#34A853`,
            d: `M33.092 172.566l10.526 23.684h105.263v-47.368H43.618z`,
          }),
          (0, r.jsx)(`path`, {
            fill: `#4285F4`,
            d: `M11.974-3.75C3.25-3.75-3.75 3.25-3.75 11.974v136.908l23.684 10.526 23.684-10.526V43.618h105.263l10.526-23.684L148.882-3.75z`,
          }),
          (0, r.jsx)(`path`, {
            fill: `#188038`,
            d: `M-3.75 148.882v31.579c0 8.724 7.066 15.789 15.789 15.789h31.579v-47.368z`,
          }),
          (0, r.jsx)(`path`, {
            fill: `#FBBC04`,
            d: `M148.882 43.618v105.263h47.368V43.618l-23.684-10.526z`,
          }),
          (0, r.jsx)(`path`, {
            fill: `#1967D2`,
            d: `M196.25 43.618V11.974c0-8.724-7.066-15.789-15.789-15.789h-31.579v47.368z`,
          }),
        ],
      }),
    }),
  S = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `#1FA463`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `M12.01 1.485c-2.082 0-3.754.02-3.743.047.01.02 1.708 3.001 3.774 6.62l3.76 6.574h3.76c2.081 0 3.753-.02 3.742-.047-.005-.02-1.708-3.001-3.775-6.62l-3.76-6.574zm-4.76 1.73a789.828 789.861 0 0 0-3.63 6.319L0 15.868l1.89 3.298 1.885 3.297 3.62-6.335 3.618-6.33-1.88-3.287C8.1 4.704 7.255 3.22 7.25 3.214zm2.259 12.653-.203.348c-.114.198-.96 1.672-1.88 3.287a423.93 423.948 0 0 1-1.698 2.97c-.01.026 3.24.042 7.222.042h7.244l1.796-3.157c.992-1.734 1.85-3.23 1.906-3.323l.104-.167h-7.249z`,
      }),
    }),
  C = () =>
    (0, r.jsxs)(`svg`, {
      "aria-hidden": `true`,
      viewBox: `0 0 32 32`,
      children: [
        (0, r.jsx)(`path`, {
          d: `M19.581 15.35 8.512 13.4v14.409A1.192 1.192 0 0 0 9.705 29h19.1A1.192 1.192 0 0 0 30 27.809V22.5Z`,
          fill: `#185C37`,
        }),
        (0, r.jsx)(`path`, {
          d: `M19.581 3H9.705A1.192 1.192 0 0 0 8.512 4.191V9.5L19.581 16l5.861 1.95L30 16V9.5Z`,
          fill: `#21A366`,
        }),
        (0, r.jsx)(`path`, {
          d: `M8.512 9.5h11.069V16H8.512Z`,
          fill: `#107C41`,
        }),
        (0, r.jsx)(`path`, {
          d: `M28.806 3h-9.225v6.5H30V4.191A1.192 1.192 0 0 0 28.806 3Z`,
          fill: `#33C481`,
        }),
        (0, r.jsx)(`path`, { d: `M19.581 16H30v6.5H19.581Z`, fill: `#107C41` }),
        (0, r.jsx)(`rect`, {
          x: `2`,
          y: `8`,
          width: `16`,
          height: `16`,
          rx: `1.19`,
          fill: `#107C41`,
        }),
        (0, r.jsx)(`path`, {
          d: `m5.9 20.4 3.27-5.07-3-5.04h2.4l1.64 3.2c.15.3.25.53.3.68h.02c.1-.24.22-.46.34-.7l1.75-3.18h2.21l-3.07 5.01 3.15 5.1h-2.36l-1.89-3.54a2.86 2.86 0 0 1-.22-.47h-.03a2.2 2.2 0 0 1-.22.46l-1.95 3.55Z`,
          fill: `#fff`,
        }),
      ],
    }),
  w = () =>
    (0, r.jsxs)(`svg`, {
      "aria-hidden": `true`,
      viewBox: `0 0 32 32`,
      children: [
        (0, r.jsx)(`path`, {
          d: `M28.806 3H9.705A1.192 1.192 0 0 0 8.512 4.191V9.5L19.581 12.75 30 9.5V4.191A1.192 1.192 0 0 0 28.806 3Z`,
          fill: `#41A5EE`,
        }),
        (0, r.jsx)(`path`, {
          d: `M30 9.5H8.512V16l11.069 1.95L30 16Z`,
          fill: `#2B7CD3`,
        }),
        (0, r.jsx)(`path`, {
          d: `M8.512 16v6.5l10.418 1.3L30 22.5V16Z`,
          fill: `#185ABD`,
        }),
        (0, r.jsx)(`path`, {
          d: `M9.705 29h19.1A1.192 1.192 0 0 0 30 27.809V22.5H8.512v5.309A1.192 1.192 0 0 0 9.705 29Z`,
          fill: `#103F91`,
        }),
        (0, r.jsx)(`rect`, {
          x: `2`,
          y: `8`,
          width: `16`,
          height: `16`,
          rx: `1.19`,
          fill: `#185ABD`,
        }),
        (0, r.jsx)(`path`, {
          d: `M7.05 19.1c.04.27.06.5.07.7h.03c.02-.19.05-.42.1-.69l.11-.6 1.24-5.33h1.6l1.29 5.25c.07.31.13.62.16.94h.03c.03-.31.07-.61.12-.91l1.03-5.28h1.46l-1.8 7.64h-1.71l-1.23-5.07a7.6 7.6 0 0 1-.12-.62 5.6 5.6 0 0 1-.06-.4h-.02l-.08.44c-.03.17-.07.36-.11.56l-1.15 5.09H6.39l-1.84-7.64h1.5l1.13 5.35c.03.11.05.25.07.42Z`,
          fill: `#fff`,
        }),
      ],
    }),
  T = () =>
    (0, r.jsxs)(`svg`, {
      "aria-hidden": `true`,
      viewBox: `0 0 24 24`,
      children: [
        (0, r.jsx)(`rect`, {
          x: `2`,
          y: `2`,
          width: `20`,
          height: `20`,
          rx: `5`,
          fill: `#B30B00`,
        }),
        (0, r.jsx)(`path`, {
          d: `M17.6 14.05c-.62-.63-2.3-.37-2.7-.32-.6-.57-1-1.27-1.15-1.52.21-.62.36-1.24.37-1.9 0-.57-.23-1.19-.87-1.19-.23 0-.45.14-.57.33-.28.48-.17 1.45.27 2.45a15.7 15.7 0 0 1-1.03 2.58c-.95.37-2.95 1.29-3.14 2.3-.06.3.04.6.27.79.23.18.5.25.78.25 1.13 0 2.26-1.55 3.03-2.89.65-.21 1.67-.52 2.69-.7 1.2 1.06 2.25 1.23 2.79 1.23.73 0 1-.32 1.08-.53.15-.37.03-.78-.1-.88Zm-.75.52c-.04.22-.26.37-.6.37-.08 0-.17-.01-.26-.04-.61-.15-1.18-.45-1.67-.85.41-.06 1.34-.15 2.01 0 .26.07.53.23.52.52Zm-4.22-5.13c.04-.07.12-.11.2-.11.21 0 .25.25.25.46-.02.48-.11.95-.27 1.41-.35-.92-.28-1.56-.18-1.76Zm-.04 4.39c.25-.48.6-1.37.73-1.74.28.47.75 1.02 1 1.27 0 .02-.98.21-1.73.47Zm-1.84 1.24c-.72 1.18-1.46 1.93-1.86 1.93a.38.38 0 0 1-.21-.06.32.32 0 0 1-.12-.28c.05-.43.88-1.05 2.19-1.59Z`,
          fill: `#fff`,
        }),
      ],
    }),
  E = [
    {
      id: `gmail`,
      name: `Gmail`,
      logo: (0, r.jsx)(b, {}),
      scope: `Read & send · ryan@lumen.co`,
      last: `Sent the weekly digest`,
      when: `2h ago`,
      details: [
        { label: `May`, value: `Read, draft, send` },
        { label: `Account`, value: `ryan@lumen.co` },
        { label: `Connected`, value: `Mar 4` },
      ],
    },
    {
      id: `calendar`,
      name: `Google Calendar`,
      logo: (0, r.jsx)(x, {}),
      scope: `Read & book · Work`,
      last: `Moved the design review`,
      when: `Yesterday`,
      details: [
        { label: `May`, value: `Read, book, move` },
        { label: `Calendar`, value: `Work` },
        { label: `Connected`, value: `Feb 12` },
      ],
    },
    {
      id: `drive`,
      name: `Google Drive`,
      logo: (0, r.jsx)(S, {}),
      scope: `Read & share · Finance`,
      last: `Found the Q3 report`,
      when: `Mon`,
      details: [
        { label: `May`, value: `Read, share` },
        { label: `Folder`, value: `Finance` },
        { label: `Connected`, value: `Jan 30` },
      ],
    },
  ],
  D = [
    {
      id: `budget`,
      name: `budget-q4.xlsx`,
      logo: (0, r.jsx)(C, {}),
      meta: `48 KB`,
      details: [
        { label: `Type`, value: `Excel spreadsheet` },
        { label: `Sheets`, value: `3` },
        { label: `Added by`, value: `Ryan Brooks` },
        { label: `Added`, value: `Today, 9:40` },
      ],
    },
    {
      id: `brief`,
      name: `kickoff-brief.docx`,
      logo: (0, r.jsx)(w, {}),
      meta: `6 pages`,
      details: [
        { label: `Type`, value: `Word document` },
        { label: `Size`, value: `214 KB` },
        { label: `Added by`, value: `Ryan Brooks` },
        { label: `Added`, value: `Yesterday` },
      ],
    },
    {
      id: `contract`,
      name: `vendor-contract.pdf`,
      logo: (0, r.jsx)(T, {}),
      meta: `12 pages`,
      details: [
        { label: `Type`, value: `PDF` },
        { label: `Size`, value: `1.2 MB` },
        { label: `Added by`, value: `Ryan Brooks` },
        { label: `Added`, value: `Mon` },
      ],
    },
  ],
  O = [
    { id: `s1`, text: `Reading Ryan's request`, at: `user`, ms: 1600 },
    {
      id: `s2`,
      text: `Reading budget-q4.xlsx`,
      at: `files`,
      reading: `budget`,
      ms: 2e3,
    },
    {
      id: `s3`,
      text: `Checking Marc's calendar next week`,
      at: `calendar`,
      ms: 2200,
    },
    { id: `s4`, text: `Booking Tue 10:30 – 11:00`, at: `calendar`, ms: 1600 },
    {
      id: `s5`,
      text: `Sharing budget-q4.xlsx with Marc`,
      at: `drive`,
      ms: 1800,
    },
    { id: `s6`, text: `Sending the invite to Marc`, at: `gmail`, ms: 2e3 },
  ],
  k = 3600;
function A() {
  let [e, t] = (0, n.useState)(0),
    [i, a] = (0, n.useState)(0),
    [o, s] = (0, n.useState)(!1),
    c = (0, n.useRef)(!1),
    l = (0, n.useRef)(null);
  (0, n.useEffect)(() => {
    let e = [],
      n = 600;
    (O.forEach((r, i) => {
      (e.push(window.setTimeout(() => t(i + 1), n)), (n += r.ms));
    }),
      e.push(window.setTimeout(() => t(O.length + 1), n)));
    let r = () => {
      if (c.current || l.current?.contains(document.activeElement)) {
        e.push(window.setTimeout(r, 500));
        return;
      }
      (s(!0),
        e.push(
          window.setTimeout(() => {
            (t(0), s(!1), a((e) => e + 1));
          }, 400),
        ));
    };
    return (
      e.push(window.setTimeout(r, n + k)),
      () => e.forEach((e) => window.clearTimeout(e))
    );
  }, [i]);
  let u = O.slice(0, e).map(({ ms: t, reading: n, ...r }, i) => ({
      ...r,
      running: i === e - 1 && e <= O.length,
    })),
    d = e > O.length,
    f = E.map((e) => {
      let t = [...u].reverse().find((t) => t.at === e.id && !t.running);
      return t
        ? {
            ...e,
            last: t.text
              .replace(/^Checking/, `Checked`)
              .replace(/^Booking/, `Booked`)
              .replace(/^Sharing/, `Shared`)
              .replace(/^Sending/, `Sent`),
            when: `Just now`,
          }
        : e;
    });
  return (0, r.jsx)(`div`, {
    ref: l,
    className: `awb-demo`,
    "data-fading": o ? `` : void 0,
    onPointerEnter: () => (c.current = !0),
    onPointerLeave: () => (c.current = !1),
    children: (0, r.jsx)(
      h,
      {
        user: {
          name: `Ryan Brooks`,
          photo: `/avatars/jonas.jpg`,
          message: `Find 30 minutes with Marc next week and send him the Q4 budget before we meet.`,
        },
        agent: {
          id: `assistant`,
          name: `Assistant`,
          subtitle: `Works in your Google account`,
          details: [
            { label: `Model`, value: `Claude Sonnet 4.5` },
            { label: `Asks first`, value: `Before it sends mail` },
            { label: `Started`, value: `9:41 AM` },
          ],
        },
        tools: f,
        files: D,
        steps: u,
        reading: O[e - 1]?.reading,
        done: d,
      },
      i,
    ),
  });
}
export const AgentWorkbenchDemo = A;
export default AgentWorkbenchDemo;
