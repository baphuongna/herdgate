// @ts-nocheck
"use client";
// Reconstructed from the public affectUI demo bundle for handoff-swimlanes.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

var n = React,
  r = JSXRuntime,
  i = [0, 120, 240, 120, 240, 360, 240, 360, 480],
  a = (e) => {
    let t = 0;
    for (let n of e) t = (t * 31 + n.charCodeAt(0)) >>> 0;
    for (let e = 0; e < 64; e++) {
      let n = (t >> (e % 26)) & 63,
        r = [0, 1, 2].flatMap((e) => {
          let t = (n >> (e * 2)) & 1;
          return [t, (n >> (e * 2 + 1)) & 1, t];
        });
      if (r.filter(Boolean).length >= 5) return r;
      t = (t * 1103515245 + 12345) >>> 0;
    }
    return [1, 0, 1, 0, 1, 0, 1, 0, 1];
  },
  o = [
    `rgba(166, 81, 240, 0.85)`,
    `rgba(20, 179, 240, 0.85)`,
    `rgba(95, 200, 138, 0.9)`,
    `rgba(238, 62, 158, 0.8)`,
    `rgba(94, 106, 210, 0.85)`,
    `rgba(20, 160, 150, 0.85)`,
  ],
  s = {
    queued: `Queued`,
    active: `Running`,
    waiting: `Waiting`,
    done: `Done`,
    failed: `Failed`,
    skipped: `Skipped`,
  },
  c = { person: `Person`, agent: `Agent`, tool: `Tool` },
  l = 60,
  u = 104,
  d = 136,
  f = 64,
  p = 30,
  m = 64,
  h = 26,
  g = 18;
function _({ lane: e, busy: t, color: n }) {
  if (e.logo)
    return (0, r.jsx)(`span`, { className: `ui-hsc__logo`, children: e.logo });
  let o = e.kind === `person` ? Array(9).fill(1) : a(e.id);
  return (0, r.jsx)(`span`, {
    className: `ui-hsc__mark`,
    "data-busy": t && e.kind !== `person` ? `` : void 0,
    style: { "--ui-hsc-c": n },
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
var v = ({ status: e }) =>
    e === `done`
      ? (0, r.jsx)(`svg`, {
          className: `ui-hsc__glyph`,
          width: `12`,
          height: `12`,
          viewBox: `0 0 24 24`,
          fill: `none`,
          "aria-hidden": `true`,
          children: (0, r.jsx)(`path`, {
            d: `M5 12.5 9.5 17 19 7`,
            stroke: `currentColor`,
            strokeWidth: `2.2`,
            strokeLinecap: `round`,
            strokeLinejoin: `round`,
          }),
        })
      : e === `failed`
        ? (0, r.jsx)(`svg`, {
            className: `ui-hsc__glyph`,
            width: `12`,
            height: `12`,
            viewBox: `0 0 24 24`,
            fill: `none`,
            "aria-hidden": `true`,
            children: (0, r.jsx)(`path`, {
              d: `M17 7 7 17M7 7l10 10`,
              stroke: `currentColor`,
              strokeWidth: `2.2`,
              strokeLinecap: `round`,
            }),
          })
        : e === `waiting`
          ? (0, r.jsxs)(`svg`, {
              className: `ui-hsc__glyph`,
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
                  strokeWidth: `2`,
                }),
                (0, r.jsx)(`path`, {
                  d: `M12 7.5V12l3 2`,
                  stroke: `currentColor`,
                  strokeWidth: `2`,
                  strokeLinecap: `round`,
                  strokeLinejoin: `round`,
                }),
              ],
            })
          : e === `skipped`
            ? (0, r.jsx)(`svg`, {
                className: `ui-hsc__glyph`,
                width: `12`,
                height: `12`,
                viewBox: `0 0 24 24`,
                fill: `none`,
                "aria-hidden": `true`,
                children: (0, r.jsx)(`path`, {
                  d: `M6 12h12`,
                  stroke: `currentColor`,
                  strokeWidth: `2.2`,
                  strokeLinecap: `round`,
                }),
              })
            : null,
  y = () =>
    (0, r.jsx)(`svg`, {
      width: `12`,
      height: `12`,
      viewBox: `0 0 24 24`,
      fill: `none`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `M18 6 6 18M6 6l12 12`,
        stroke: `currentColor`,
        strokeWidth: `2`,
        strokeLinecap: `round`,
      }),
    }),
  b = () =>
    (0, r.jsx)(`svg`, {
      width: `12`,
      height: `12`,
      viewBox: `0 0 24 24`,
      fill: `none`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `M5 12h14m-5-5 5 5-5 5`,
        stroke: `currentColor`,
        strokeWidth: `1.8`,
        strokeLinecap: `round`,
        strokeLinejoin: `round`,
      }),
    }),
  x = 56,
  S = 8;
function C({ d: e, delay: t }) {
  let i = (0, n.useRef)([]);
  return (
    (0, n.useLayoutEffect)(() => {
      let e = i.current.filter(Boolean);
      if (
        !e.length ||
        typeof e[0].animate != `function` ||
        window.matchMedia(`(prefers-reduced-motion: reduce)`).matches
      )
        return;
      let n = e[0].getTotalLength(),
        r = Math.max(700, Math.min(1600, n * 6)),
        a = e.map((e, i) => {
          let a = (x * (i + 1)) / S;
          return (
            (e.style.strokeDasharray = `${a} ${n + 112}`),
            e.animate(
              [{ strokeDashoffset: a }, { strokeDashoffset: -(n + x) + a }],
              {
                duration: r,
                delay: t,
                endDelay: 700,
                iterations: 1 / 0,
                easing: `cubic-bezier(0.45, 0, 0.3, 1)`,
                fill: `both`,
              },
            )
          );
        });
      return () => a.forEach((e) => e.cancel());
    }, [e, t]),
    (0, r.jsx)(`g`, {
      className: `ui-hsc__light`,
      children: Array.from({ length: S }, (t, n) =>
        (0, r.jsx)(`path`, { ref: (e) => void (i.current[n] = e), d: e }, n),
      ),
    })
  );
}
function w({
  anchor: e,
  bounds: t,
  clip: i,
  label: a,
  focusIn: o,
  onClose: s,
  children: c,
}) {
  let l = (0, n.useRef)(null);
  return (
    (0, n.useEffect)(() => {
      o &&
        (
          l.current?.querySelector(`.ui-hsc__btn--primary`) ??
          l.current?.querySelector(`.ui-hsc__btn`)
        )?.focus();
    }, [o]),
    (0, n.useLayoutEffect)(() => {
      let n = l.current;
      if (!n) return;
      try {
        n.showPopover?.();
      } catch {}
      let r = () => {
        let r = e.getBoundingClientRect(),
          a = i.current?.getBoundingClientRect();
        if (a && (r.right < a.left + 8 || r.left > a.right - 8)) {
          s();
          return;
        }
        let o = (t.current ?? document.body).getBoundingClientRect(),
          c = n.offsetWidth,
          l = n.offsetHeight,
          u = Math.max(8, o.left),
          d = Math.min(window.innerWidth - 8, o.right),
          f = Math.min(
            Math.max(r.left + r.width / 2 - c / 2, u),
            Math.max(u, d - c),
          ),
          p = r.bottom + 8,
          m = `below`;
        (p + l > window.innerHeight - 8 &&
          r.top - 8 - l > 8 &&
          ((p = r.top - 8 - l), (m = `above`)),
          (f = Math.round(f)),
          (n.style.left = `${f}px`),
          (n.style.top = `${Math.round(p)}px`),
          (n.dataset.side = m));
      };
      r();
      let a = new ResizeObserver(r);
      return (
        a.observe(n),
        window.addEventListener(`scroll`, r, !0),
        window.addEventListener(`resize`, r),
        () => {
          (a.disconnect(),
            window.removeEventListener(`scroll`, r, !0),
            window.removeEventListener(`resize`, r));
          try {
            n.hidePopover?.();
          } catch {}
        }
      );
    }, [e, t, i, s]),
    (0, n.useEffect)(() => {
      let t = (t) => {
          let n = t.target;
          l.current?.contains(n) ||
            e.contains(n) ||
            n.closest?.(`.ui-hsc__node, .ui-hsc__lane-btn`) ||
            s();
        },
        n = (e) => {
          e.key === `Escape` && s(!0);
        };
      return (
        document.addEventListener(`pointerdown`, t),
        document.addEventListener(`keydown`, n),
        () => {
          (document.removeEventListener(`pointerdown`, t),
            document.removeEventListener(`keydown`, n));
        }
      );
    }, [e, s]),
    (0, r.jsx)(`div`, {
      ref: l,
      popover: `manual`,
      role: `dialog`,
      "aria-label": a,
      className: `ui-hsc__card`,
      onKeyDown: (e) => {
        e.key === `Escape` && (e.stopPropagation(), s(!0));
      },
      children: c,
    })
  );
}
function T({
  lanes: e,
  tasks: t,
  title: i = `Handoffs`,
  onSelect: a,
  onApprove: x,
  onReject: S,
  laneHeight: T,
  fitHeight: D,
  className: O,
}) {
  let k = Math.max(48, T ?? l),
    A = (0, n.useRef)(null),
    j = (0, n.useRef)(null),
    [M, N] = (0, n.useState)(0);
  (0, n.useLayoutEffect)(() => {
    let e = j.current;
    if (!e) return;
    let t = new ResizeObserver(() => N(e.clientWidth));
    return (t.observe(e), N(e.clientWidth), () => t.disconnect());
  }, []);
  let P = M > 0 && M < 520,
    F = P ? 44 : 112,
    I = (0, n.useMemo)(() => {
      let t = 0;
      return new Map(
        e.map((e) => {
          let n = e.kind ?? `agent`,
            r =
              e.color ??
              (n === `person`
                ? `var(--ui-hsc-person)`
                : n === `tool`
                  ? `var(--ui-hsc-tool)`
                  : t++ === 0
                    ? `var(--ui-hsc-blue)`
                    : o[(t - 2) % o.length]);
          return [e.id, r];
        }),
      );
    }, [e]),
    L = (0, n.useMemo)(() => {
      let n = new Map(e.map((e, t) => [e.id, t])),
        r = t.filter(
          (e, t, r) => n.has(e.lane) && r.findIndex((t) => t.id === e.id) === t,
        ),
        i = new Set(r.map((e) => e.id)),
        a = new Map(
          r.map((e, t) => [
            e.id,
            (e.after ?? (t > 0 ? [r[t - 1].id] : [])).filter(
              (t) => i.has(t) && t !== e.id,
            ),
          ]),
        ),
        o = new Map(),
        s = new Set(),
        c = (e) => {
          if (o.has(e)) return o.get(e);
          if (s.has(e)) return 0;
          s.add(e);
          let t = Math.max(-1, ...a.get(e).map(c)) + 1;
          return (o.set(e, t), t);
        };
      r.forEach((e) => c(e.id));
      let l = Math.max(0, ...o.values()) + +!!r.length,
        _ = Array.from({ length: l }, (e, t) =>
          Math.max(
            p,
            ...r
              .filter((e) => o.get(e.id) === t)
              .map((e) =>
                e.kind === `gate`
                  ? f
                  : e.kind === `start`
                    ? p
                    : e.kind === `end`
                      ? m
                      : d,
              ),
          ),
        ),
        v = F + 8 + _.reduce((e, t) => e + t, 0) + 4,
        y = M - 36,
        b = l && y - 2 > v ? Math.min(y - 2 - v, l * 72) / l : 0;
      _.forEach((e, t) => (_[t] += b));
      let x = _.filter((e) => e >= d).length,
        S = M && y < v && x ? Math.min(12, (v - y + 2) / x) : 0;
      _.forEach((e, t) => e >= d && (_[t] = e - S));
      let C = u - S * 0.75,
        w = _.map((e, t) => F + 8 + _.slice(0, t).reduce((e, t) => e + t, 0)),
        T = new Map(
          r.map((e) => {
            let t = o.get(e.id),
              r = e.kind ?? `task`,
              i = r === `task` ? C : r === `gate` ? h : g;
            return [
              e.id,
              {
                t: e,
                status: e.status ?? (r === `start` ? `done` : `queued`),
                kind: r,
                col: t,
                lane: n.get(e.lane),
                x:
                  r === `start`
                    ? w[t]
                    : r === `end`
                      ? w[t] + _[t] - i - 2
                      : w[t] + (_[t] - i) / 2,
                y: n.get(e.lane) * k + k / 2,
                w: i,
              },
            ];
          }),
        ),
        E = [];
      r.forEach((e) => {
        let t = T.get(e.id);
        a.get(e.id).forEach((e) => {
          let n = T.get(e);
          if (n.col >= t.col) return;
          let r = n.x + n.w,
            i = t.x - 1,
            a = n.y,
            o = t.y,
            s;
          if (Math.abs(a - o) < 1) s = `M${r} ${a}H${i - 6}`;
          else {
            let e = o > a ? 1 : -1,
              c = Math.min(i - r, Math.max(28, (i - r) / (t.col - n.col))),
              l = Math.max(r + 4 + 1, i - Math.max(24, c / 2));
            s = `M${r} ${a}H${l - 4}Q${l} ${a} ${l} ${a + e * 4}V${o - e * 4}Q${l} ${o} ${l + 4} ${o}H${i - 6}`;
          }
          let c = `M${i - 7} ${o - 4}L${i} ${o}L${i - 7} ${o + 4}Z`,
            l = n.status === `done` || n.status === `skipped`,
            u =
              l && (t.status === `active` || t.status === `waiting`)
                ? `live`
                : l && t.status !== `queued`
                  ? `done`
                  : `next`;
          E.push({ from: n, to: t, d: s, head: c, state: u });
        });
      });
      let O = l ? (w[l - 1] ?? F) + (_[l - 1] ?? 0) + 4 : Math.max(F + 160, y),
        A = [...T.values()].sort((e, t) => e.col - t.col || e.lane - t.lane),
        j = M && O > y ? Math.max(0.25, y / O) : 1,
        N = D && e.length ? Math.min(1, D / (e.length * k)) : 0,
        P = Math.max(j, N);
      return {
        nodes: T,
        edges: E,
        order: A,
        width: O,
        height: e.length * k,
        boxW: C,
        fit: P,
        pan: P > j + 0.001,
      };
    }, [e, t, F, M, k, D]),
    [R, z] = (0, n.useState)(null),
    B = (0, n.useCallback)(
      (e) => {
        z(
          (t) => (
            e && t && requestAnimationFrame(() => t.el.focus()),
            t?.kind === `task` && a?.(null),
            null
          ),
        );
      },
      [a],
    ),
    V = [...L.nodes.values()].filter(
      (e) => e.kind === `task` || e.kind === `gate`,
    ),
    H = new Set(
      L.edges.filter((e) => e.to.status !== `queued`).map((e) => e.from.t.id),
    ),
    U = V.filter(
      (e) =>
        e.status === `done` ||
        e.status === `skipped` ||
        (e.status === `failed` && H.has(e.t.id)),
    ).length,
    W = V.some((e) => e.status === `failed` && !H.has(e.t.id))
      ? `failed`
      : V.some((e) => e.status === `waiting`)
        ? `waiting`
        : V.some((e) => e.status === `active`)
          ? `active`
          : V.length && U === V.length
            ? `done`
            : `queued`,
    G = {
      failed: `Failed`,
      waiting: `Waiting for you`,
      active: `Running`,
      done: `Done`,
      queued: `Not started`,
    }[W],
    K = new Set(V.filter((e) => e.status === `active`).map((e) => e.t.lane)),
    q = R?.kind === `task` ? L.nodes.get(R.id) : void 0,
    J = R?.kind === `lane` ? e.find((e) => e.id === R.id) : void 0;
  return (0, r.jsxs)(`section`, {
    ref: A,
    className: [`ui-hsc`, O].filter(Boolean).join(` `),
    "aria-label": i,
    children: [
      (0, r.jsxs)(`div`, {
        className: `ui-hsc__head`,
        children: [
          (0, r.jsx)(`b`, {
            className: `ui-hsc__title`,
            dir: `auto`,
            children: i,
          }),
          V.length
            ? (0, r.jsxs)(`span`, {
                className: `ui-hsc__sum`,
                children: [
                  (0, r.jsxs)(`span`, {
                    className: `ui-hsc__count`,
                    children: [U, ` of `, V.length],
                  }),
                  (0, r.jsxs)(`span`, {
                    className: `ui-hsc__state`,
                    "data-state": W,
                    role: `status`,
                    children: [
                      W === `active`
                        ? (0, r.jsx)(`span`, {
                            className: `ui-hsc__pulse`,
                            "aria-hidden": `true`,
                          })
                        : null,
                      G,
                    ],
                  }),
                ],
              })
            : null,
        ],
      }),
      (0, r.jsx)(`div`, {
        ref: j,
        className: `ui-hsc__scroll`,
        "data-narrow": P ? `` : void 0,
        "data-pan": L.pan ? `` : void 0,
        children: e.length
          ? (0, r.jsxs)(`div`, {
              className: `ui-hsc__canvas`,
              style: {
                width: L.width,
                height: L.height,
                zoom: L.fit < 1 ? L.fit : void 0,
                "--ui-hsc-label": `${F}px`,
              },
              children: [
                e.map((e) => {
                  let t = I.get(e.id),
                    n = V.filter((t) => t.t.lane === e.id);
                  return (0, r.jsx)(
                    `div`,
                    {
                      className: `ui-hsc__lane`,
                      style: { height: k },
                      children: (0, r.jsxs)(`button`, {
                        type: `button`,
                        className: `ui-hsc__lane-btn`,
                        "aria-label": `${e.name}${e.role ? `, ${e.role}` : ``} – ${n.length} ${n.length === 1 ? `task` : `tasks`}`,
                        "aria-expanded": R?.kind === `lane` && R.id === e.id,
                        onClick: (t) => {
                          let n = t.currentTarget;
                          z((t) =>
                            t?.kind === `lane` && t.id === e.id
                              ? null
                              : { kind: `lane`, id: e.id, el: n },
                          );
                        },
                        children: [
                          (0, r.jsx)(_, {
                            lane: e,
                            busy: K.has(e.id),
                            color: t,
                          }),
                          P
                            ? null
                            : (0, r.jsxs)(`span`, {
                                className: `ui-hsc__lane-text`,
                                children: [
                                  (0, r.jsx)(`span`, {
                                    className: `ui-hsc__lane-name`,
                                    dir: `auto`,
                                    children: e.name,
                                  }),
                                  e.role
                                    ? (0, r.jsx)(`span`, {
                                        className: `ui-hsc__lane-role`,
                                        dir: `auto`,
                                        children: e.role,
                                      })
                                    : null,
                                ],
                              }),
                        ],
                      }),
                    },
                    e.id,
                  );
                }),
                L.nodes.size
                  ? null
                  : (0, r.jsx)(`p`, {
                      className: `ui-hsc__empty ui-hsc__empty--over`,
                      children: `Nothing to hand over yet`,
                    }),
                (0, r.jsxs)(`svg`, {
                  className: `ui-hsc__edges`,
                  width: L.width,
                  height: L.height,
                  viewBox: `0 0 ${L.width} ${L.height}`,
                  "aria-hidden": `true`,
                  children: [
                    L.edges.map((e, t) =>
                      (0, r.jsxs)(
                        `g`,
                        {
                          className: `ui-hsc__edge`,
                          "data-state": e.state,
                          style: {
                            "--ui-hsc-c":
                              e.to.status === `waiting`
                                ? `var(--ui-hsc-warn)`
                                : I.get(e.to.t.lane),
                            "--ui-hsc-i": e.from.col,
                          },
                          children: [
                            (0, r.jsx)(`path`, { d: e.d, pathLength: 1 }),
                            e.state === `live`
                              ? (0, r.jsx)(C, { d: e.d, delay: (t % 3) * 300 })
                              : null,
                          ],
                        },
                        `${e.from.t.id}-${e.to.t.id}`,
                      ),
                    ),
                    L.edges.map((e) =>
                      (0, r.jsxs)(
                        `g`,
                        {
                          className: `ui-hsc__edge ui-hsc__edge--head`,
                          "data-state": e.state,
                          style: {
                            "--ui-hsc-c":
                              e.to.status === `waiting`
                                ? `var(--ui-hsc-warn)`
                                : I.get(e.to.t.lane),
                            "--ui-hsc-i": e.from.col,
                          },
                          children: [
                            (0, r.jsx)(`path`, {
                              className: `ui-hsc__knock`,
                              d: e.head,
                            }),
                            (0, r.jsx)(`path`, {
                              className: `ui-hsc__head`,
                              d: e.head,
                            }),
                          ],
                        },
                        `h-${e.from.t.id}-${e.to.t.id}`,
                      ),
                    ),
                  ],
                }),
                (0, r.jsx)(`svg`, {
                  className: `ui-hsc__edges ui-hsc__dots`,
                  width: L.width,
                  height: L.height,
                  viewBox: `0 0 ${L.width} ${L.height}`,
                  "aria-hidden": `true`,
                  children: [
                    ...new Map(
                      L.edges
                        .filter(
                          (e) =>
                            e.from.kind !== `start` && e.from.kind !== `gate`,
                        )
                        .map((e) => [e.from.t.id, e]),
                    ).values(),
                  ].map((e) =>
                    (0, r.jsx)(
                      `circle`,
                      {
                        className: `ui-hsc__dot`,
                        cx: e.from.x + e.from.w,
                        cy: e.from.y,
                        r: 3.25,
                        "data-state": L.edges.some(
                          (t) => t.from === e.from && t.state === `live`,
                        )
                          ? `live`
                          : e.from.status === `done` ||
                              e.from.status === `skipped`
                            ? `done`
                            : `next`,
                        style: {
                          "--ui-hsc-i": e.from.col,
                          "--ui-hsc-c": ((e) =>
                            e
                              ? e.to.status === `waiting`
                                ? `var(--ui-hsc-warn)`
                                : I.get(e.to.t.lane)
                              : void 0)(
                            L.edges.find(
                              (t) => t.from === e.from && t.state === `live`,
                            ),
                          ),
                        },
                      },
                      e.from.t.id,
                    ),
                  ),
                }),
                L.order.map((t) => {
                  let n = e[t.lane],
                    i = I.get(n.id),
                    o = R?.kind === `task` && R.id === t.t.id,
                    c =
                      t.kind === `start`
                        ? `Start – ${t.t.title}`
                        : t.kind === `end`
                          ? `End – ${t.t.title}`
                          : t.t.title,
                    l = {
                      left: t.x,
                      top: t.y,
                      width: t.kind === `task` ? L.boxW : void 0,
                      "--ui-hsc-c": i,
                      "--ui-hsc-i": t.col,
                    };
                  return (0, r.jsx)(
                    `button`,
                    {
                      type: `button`,
                      className: `ui-hsc__node`,
                      "data-kind": t.kind,
                      "data-status": t.status,
                      "data-open": o ? `` : void 0,
                      style: l,
                      "aria-expanded": o,
                      "aria-label": `${c} – ${n.name}, ${s[t.status]}`,
                      onClick: (e) => {
                        let n = e.currentTarget,
                          r = o
                            ? null
                            : {
                                kind: `task`,
                                id: t.t.id,
                                el: n,
                                kb: e.detail === 0,
                              };
                        (z(r), a?.(r ? t.t : null));
                      },
                      children:
                        t.kind === `task`
                          ? (0, r.jsxs)(`span`, {
                              className: `ui-hsc__box-text`,
                              dir: `auto`,
                              children: [
                                t.status === `active`
                                  ? (0, r.jsx)(_, {
                                      lane: n,
                                      busy: !0,
                                      color: i,
                                    })
                                  : (0, r.jsx)(v, { status: t.status }),
                                t.t.title,
                              ],
                            })
                          : t.kind === `gate`
                            ? (0, r.jsxs)(r.Fragment, {
                                children: [
                                  (0, r.jsx)(`span`, {
                                    className: `ui-hsc__diamond`,
                                    children: (0, r.jsx)(v, {
                                      status: t.status,
                                    }),
                                  }),
                                  (0, r.jsx)(`span`, {
                                    className: `ui-hsc__gate-text`,
                                    dir: `auto`,
                                    children: t.t.title,
                                  }),
                                ],
                              })
                            : (0, r.jsx)(`span`, {
                                className: `ui-hsc__event`,
                              }),
                    },
                    t.t.id,
                  );
                }),
              ],
            })
          : (0, r.jsx)(`p`, {
              className: `ui-hsc__empty`,
              children: `Nothing to hand over yet`,
            }),
      }),
      q && R
        ? (0, r.jsx)(w, {
            anchor: R.el,
            bounds: A,
            clip: j,
            label: q.t.title,
            focusIn: R.kb,
            onClose: B,
            children: (() => {
              let t = e[q.lane],
                n = I.get(t.id),
                i = L.edges.filter((e) => e.to === q).map((e) => e.from),
                a = L.edges.filter((e) => e.from === q).map((e) => e.to),
                o = (t) =>
                  [...new Set(t.map((e) => e.t.lane))].map((t) => {
                    let n = e.find((e) => e.id === t);
                    return (0, r.jsxs)(
                      `span`,
                      {
                        className: `ui-hsc__card-who`,
                        children: [
                          (0, r.jsx)(_, { lane: n, color: I.get(t) }),
                          (0, r.jsx)(`span`, { dir: `auto`, children: n.name }),
                        ],
                      },
                      t,
                    );
                  }),
                c =
                  q.kind === `gate`
                    ? `Approval`
                    : q.kind === `start`
                      ? `Start`
                      : q.kind === `end`
                        ? `End`
                        : `Task`,
                l = q.kind === `gate` && q.status === `waiting`;
              return (0, r.jsxs)(r.Fragment, {
                children: [
                  (0, r.jsxs)(`div`, {
                    className: `ui-hsc__card-top`,
                    children: [
                      (0, r.jsx)(`span`, {
                        className: `ui-hsc__chip`,
                        children: c,
                      }),
                      q.kind === `task` || q.kind === `gate`
                        ? (0, r.jsx)(`span`, {
                            className: `ui-hsc__chip`,
                            "data-status": q.status,
                            children: s[q.status],
                          })
                        : null,
                      q.t.duration
                        ? (0, r.jsx)(`span`, {
                            className: `ui-hsc__card-time`,
                            children: q.t.duration,
                          })
                        : null,
                      (0, r.jsx)(`button`, {
                        type: `button`,
                        className: `ui-hsc__card-close`,
                        "aria-label": `Close`,
                        onClick: () => B(!0),
                        children: (0, r.jsx)(y, {}),
                      }),
                    ],
                  }),
                  (0, r.jsx)(`p`, {
                    className: `ui-hsc__card-title`,
                    dir: `auto`,
                    children: q.t.title,
                  }),
                  (0, r.jsxs)(`p`, {
                    className: `ui-hsc__card-row`,
                    children: [
                      (0, r.jsxs)(`span`, {
                        className: `ui-hsc__card-who`,
                        children: [
                          (0, r.jsx)(_, {
                            lane: t,
                            busy: q.status === `active`,
                            color: n,
                          }),
                          (0, r.jsx)(`span`, { dir: `auto`, children: t.name }),
                        ],
                      }),
                      t.role
                        ? (0, r.jsx)(`span`, {
                            className: `ui-hsc__card-muted`,
                            children: t.role,
                          })
                        : null,
                    ],
                  }),
                  q.t.detail
                    ? (0, r.jsx)(`p`, {
                        className: `ui-hsc__card-text`,
                        dir: `auto`,
                        children: q.t.detail,
                      })
                    : null,
                  i.length || a.length
                    ? (0, r.jsxs)(`dl`, {
                        className: `ui-hsc__card-flow`,
                        children: [
                          i.length
                            ? (0, r.jsxs)(`div`, {
                                children: [
                                  (0, r.jsx)(`dt`, { children: `From` }),
                                  (0, r.jsx)(`dd`, { children: o(i) }),
                                ],
                              })
                            : null,
                          a.length
                            ? (0, r.jsxs)(`div`, {
                                children: [
                                  (0, r.jsxs)(`dt`, {
                                    children: [`To `, (0, r.jsx)(b, {})],
                                  }),
                                  (0, r.jsx)(`dd`, { children: o(a) }),
                                ],
                              })
                            : null,
                        ],
                      })
                    : null,
                  l && (x || S)
                    ? (0, r.jsxs)(`div`, {
                        className: `ui-hsc__card-actions`,
                        children: [
                          S
                            ? (0, r.jsx)(`button`, {
                                type: `button`,
                                className: `ui-hsc__btn`,
                                onClick: () => {
                                  (S(q.t), B(!0));
                                },
                                children: `Reject`,
                              })
                            : null,
                          x
                            ? (0, r.jsx)(`button`, {
                                type: `button`,
                                className: `ui-hsc__btn ui-hsc__btn--primary`,
                                onClick: () => {
                                  (x(q.t), B(!0));
                                },
                                children: `Approve`,
                              })
                            : null,
                        ],
                      })
                    : null,
                ],
              });
            })(),
          })
        : null,
      J && R
        ? (0, r.jsx)(w, {
            anchor: R.el,
            bounds: A,
            clip: j,
            label: J.name,
            onClose: B,
            children: (() => {
              let e = V.filter((e) => e.t.lane === J.id),
                t = L.edges.filter(
                  (e) => e.to.t.lane === J.id && e.from.t.lane !== J.id,
                ).length,
                n = L.edges.filter(
                  (e) => e.from.t.lane === J.id && e.to.t.lane !== J.id,
                ).length,
                i = J.kind ?? `agent`;
              return (0, r.jsxs)(r.Fragment, {
                children: [
                  (0, r.jsxs)(`div`, {
                    className: `ui-hsc__card-top`,
                    children: [
                      (0, r.jsx)(_, {
                        lane: J,
                        busy: K.has(J.id),
                        color: I.get(J.id),
                      }),
                      (0, r.jsx)(`p`, {
                        className: `ui-hsc__card-name`,
                        dir: `auto`,
                        children: J.name,
                      }),
                      (0, r.jsx)(`button`, {
                        type: `button`,
                        className: `ui-hsc__card-close`,
                        "aria-label": `Close`,
                        onClick: () => B(!0),
                        children: (0, r.jsx)(y, {}),
                      }),
                    ],
                  }),
                  (0, r.jsxs)(`p`, {
                    className: `ui-hsc__card-tags`,
                    children: [
                      (0, r.jsx)(`span`, {
                        className: `ui-hsc__chip`,
                        children: c[i],
                      }),
                      J.role
                        ? (0, r.jsx)(`span`, {
                            className: `ui-hsc__chip`,
                            children: J.role,
                          })
                        : null,
                      i === `person`
                        ? null
                        : (0, r.jsx)(`span`, {
                            className: `ui-hsc__chip`,
                            "data-status": K.has(J.id) ? `active` : void 0,
                            children: K.has(J.id) ? `Working` : `Idle`,
                          }),
                    ],
                  }),
                  J.description
                    ? (0, r.jsx)(`p`, {
                        className: `ui-hsc__card-text`,
                        dir: `auto`,
                        children: J.description,
                      })
                    : null,
                  (0, r.jsxs)(`dl`, {
                    className: `ui-hsc__card-stats`,
                    children: [
                      (0, r.jsxs)(`div`, {
                        children: [
                          (0, r.jsx)(`dt`, { children: `Tasks` }),
                          (0, r.jsx)(`dd`, { children: e.length }),
                        ],
                      }),
                      (0, r.jsxs)(`div`, {
                        children: [
                          (0, r.jsx)(`dt`, { children: `Done` }),
                          (0, r.jsx)(`dd`, {
                            children: e.filter((e) => e.status === `done`)
                              .length,
                          }),
                        ],
                      }),
                      (0, r.jsxs)(`div`, {
                        children: [
                          (0, r.jsx)(`dt`, { children: `Handed to it` }),
                          (0, r.jsx)(`dd`, { children: t }),
                        ],
                      }),
                      (0, r.jsxs)(`div`, {
                        children: [
                          (0, r.jsx)(`dt`, { children: `Handed on` }),
                          (0, r.jsx)(`dd`, { children: n }),
                        ],
                      }),
                    ],
                  }),
                ],
              });
            })(),
          })
        : null,
    ],
  });
}
var E = "";
export { T as t };
export default T;
