// @ts-nocheck
"use client";
// Reconstructed from the public affectUI demo bundle for agent-state-machine.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

const n = React,
  r = JSXRuntime,
  i = (e) => {
    let t = Math.max(0, Math.round((Number.isFinite(e) ? e : 0) / 1e3));
    if (t < 60) return `${t}s`;
    let n = Math.floor(t / 60);
    return n < 60
      ? `${n}m ${String(t % 60).padStart(2, `0`)}s`
      : `${Math.floor(n / 60)}h ${String(n % 60).padStart(2, `0`)}m`;
  },
  a = (e) => new Intl.NumberFormat(`en`).format(Math.max(0, Math.round(e))),
  o = (e) =>
    e >= 1e4
      ? new Intl.NumberFormat(`en`, {
          notation: `compact`,
          maximumFractionDigits: 1,
        }).format(e)
      : a(e),
  s = (e) => e.id ?? `${e.from}->${e.to}`,
  c = {
    normal: `State`,
    waiting: `Waits for a person`,
    error: `Error`,
    final: `Final state`,
  },
  l = [0, 120, 240, 120, 240, 360, 240, 360, 480],
  u = (e) => {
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
function d({ id: e, busy: t }) {
  return (0, r.jsx)(`span`, {
    className: `ui-asmc__mark`,
    "data-busy": t ? `` : void 0,
    "aria-hidden": `true`,
    children: u(e).map((e, t) =>
      (0, r.jsx)(
        `i`,
        { "data-on": e ? `` : void 0, style: { animationDelay: `${l[t]}ms` } },
        t,
      ),
    ),
  });
}
var f = ({ kind: e, final: t }) =>
    e === `final`
      ? (0, r.jsxs)(`svg`, {
          className: `ui-asmc__glyph`,
          width: `12`,
          height: `12`,
          viewBox: `0 0 24 24`,
          fill: `none`,
          "aria-hidden": `true`,
          children: [
            (0, r.jsx)(`circle`, {
              cx: `12`,
              cy: `12`,
              r: `9`,
              stroke: `currentColor`,
              strokeWidth: `2`,
            }),
            (0, r.jsx)(`circle`, {
              cx: `12`,
              cy: `12`,
              r: t ? 5 : 4,
              fill: `currentColor`,
            }),
          ],
        })
      : e === `waiting`
        ? (0, r.jsxs)(`svg`, {
            className: `ui-asmc__glyph`,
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
        : e === `error`
          ? (0, r.jsxs)(`svg`, {
              className: `ui-asmc__glyph`,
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
                  d: `M14.5 9.5l-5 5M9.5 9.5l5 5`,
                  stroke: `currentColor`,
                  strokeWidth: `2`,
                  strokeLinecap: `round`,
                }),
              ],
            })
          : (0, r.jsx)(`svg`, {
              className: `ui-asmc__glyph`,
              width: `12`,
              height: `12`,
              viewBox: `0 0 24 24`,
              fill: `none`,
              "aria-hidden": `true`,
              children: (0, r.jsx)(`circle`, {
                cx: `12`,
                cy: `12`,
                r: `6`,
                stroke: `currentColor`,
                strokeWidth: `2.2`,
              }),
            }),
  p = () =>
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
  m = () =>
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
  h = 56,
  g = 8;
function _({ d: e }) {
  let t = (0, n.useRef)([]);
  return (
    (0, n.useLayoutEffect)(() => {
      let e = t.current.filter(Boolean);
      if (
        !e.length ||
        typeof e[0].animate != `function` ||
        window.matchMedia(`(prefers-reduced-motion: reduce)`).matches
      )
        return;
      let n = e[0].getTotalLength(),
        r = Math.max(520, Math.min(1300, n * 4.5)),
        i = e.map((e, t) => {
          let i = (h * (t + 1)) / g;
          return (
            (e.style.strokeDasharray = `${i} ${n + 112}`),
            e.animate(
              [{ strokeDashoffset: i }, { strokeDashoffset: -(n + h) + i }],
              {
                duration: r,
                easing: `cubic-bezier(0.45, 0, 0.3, 1)`,
                fill: `both`,
              },
            )
          );
        });
      return () => i.forEach((e) => e.cancel());
    }, [e]),
    (0, r.jsx)(`g`, {
      className: `ui-asmc__light`,
      children: Array.from({ length: g }, (n, i) =>
        (0, r.jsx)(`path`, { ref: (e) => void (t.current[i] = e), d: e }, i),
      ),
    })
  );
}
function v({
  anchor: e,
  bounds: t,
  label: i,
  focusIn: a,
  onClose: o,
  children: s,
}) {
  let c = (0, n.useRef)(null);
  return (
    (0, n.useEffect)(() => {
      a &&
        (
          c.current?.querySelector(`.ui-asmc__btn--primary`) ??
          c.current?.querySelector(`.ui-asmc__card-close`)
        )?.focus();
    }, [a]),
    (0, n.useLayoutEffect)(() => {
      let n = c.current;
      if (!n) return;
      try {
        n.showPopover?.();
      } catch {}
      let r = () => {
        let r = e.getBoundingClientRect(),
          i = (t.current ?? document.body).getBoundingClientRect(),
          a = n.offsetWidth,
          o = n.offsetHeight,
          s = Math.max(8, i.left),
          c = Math.min(window.innerWidth - 8, i.right),
          l = Math.min(
            Math.max(r.left + r.width / 2 - a / 2, s),
            Math.max(s, c - a),
          ),
          u = r.bottom + 8,
          d = `below`;
        (u + o > window.innerHeight - 8 &&
          r.top - 8 - o > 8 &&
          ((u = r.top - 8 - o), (d = `above`)),
          (n.style.left = `${Math.round(l)}px`),
          (n.style.top = `${Math.round(u)}px`),
          (n.dataset.side = d));
      };
      r();
      let i = new ResizeObserver(r);
      return (
        i.observe(n),
        window.addEventListener(`scroll`, r, !0),
        window.addEventListener(`resize`, r),
        () => {
          (i.disconnect(),
            window.removeEventListener(`scroll`, r, !0),
            window.removeEventListener(`resize`, r));
          try {
            n.hidePopover?.();
          } catch {}
        }
      );
    }, [e, t]),
    (0, n.useEffect)(() => {
      let t = (t) => {
          let n = t.target;
          c.current?.contains(n) ||
            e.contains(n) ||
            n.closest?.(`.ui-asmc__state, .ui-asmc__count`) ||
            o();
        },
        n = (e) => {
          e.key === `Escape` && o(!0);
        };
      return (
        document.addEventListener(`pointerdown`, t),
        document.addEventListener(`keydown`, n),
        () => {
          (document.removeEventListener(`pointerdown`, t),
            document.removeEventListener(`keydown`, n));
        }
      );
    }, [e, o]),
    (0, r.jsx)(`div`, {
      ref: c,
      popover: `manual`,
      role: `dialog`,
      "aria-label": i,
      className: `ui-asmc__card`,
      children: s,
    })
  );
}
var y = 150,
  b = 58,
  x = 196,
  S = 116,
  C = 44,
  w = 44,
  T = 14;
function E({
  states: e,
  transitions: t,
  current: l,
  agent: u,
  title: h,
  onApprove: g,
  onReject: E,
  onSelect: O,
  formatTime: k = i,
  className: A,
}) {
  let j = (0, n.useRef)(null),
    M = (0, n.useRef)(null),
    [N, P] = (0, n.useState)(0);
  (0, n.useLayoutEffect)(() => {
    let e = M.current;
    if (!e) return;
    let t = new ResizeObserver(() => P(e.clientWidth));
    return (t.observe(e), P(e.clientWidth), () => t.disconnect());
  }, []);
  let F = (0, n.useMemo)(() => {
      let n = new Map();
      e.forEach((e) => !n.has(e.id) && n.set(e.id, e));
      let r = [...n.values()],
        i = t.filter(
          (e, t, r) =>
            n.has(e.from) &&
            n.has(e.to) &&
            r.findIndex((t) => s(t) === s(e)) === t,
        ),
        a = new Map();
      if (r.length) {
        let e = r[0].id;
        a.set(e, 0);
        let t = [e];
        for (; t.length; ) {
          let e = t.shift();
          i.filter((t) => t.from === e && !a.has(t.to)).forEach((n) => {
            (a.set(n.to, a.get(e) + 1), t.push(n.to));
          });
        }
      }
      let o = Math.max(-1, ...a.values()) + 1;
      (r.forEach((e) => !a.has(e.id) && a.set(e.id, o++)),
        r.forEach(
          (e) =>
            e.col !== void 0 &&
            Number.isFinite(e.col) &&
            a.set(e.id, Math.max(0, Math.round(e.col))),
        ));
      let c = new Map(),
        l = new Map();
      (r.forEach((e) => {
        if (e.row === void 0 || !Number.isFinite(e.row)) return;
        let t = Math.max(0, Math.round(e.row));
        (c.set(e.id, t),
          (
            l.get(a.get(e.id)) ?? l.set(a.get(e.id), new Set()).get(a.get(e.id))
          ).add(t));
      }),
        r.forEach((e) => {
          if (c.has(e.id)) return;
          let t = a.get(e.id),
            n = l.get(t) ?? l.set(t, new Set()).get(t),
            r = 0;
          for (; n.has(r); ) r++;
          (n.add(r), c.set(e.id, r));
        }));
      let u = Math.max(0, ...a.values()) + +!!r.length,
        d = Math.max(0, ...c.values()) + +!!r.length,
        f = i.some((e) => e.from === e.to),
        p = (e) => ({ c: a.get(e), r: c.get(e) }),
        m = (e) =>
          !r.some((t) => a.get(t.id) === p(e).c && c.get(t.id) < p(e).r),
        h = (e) => p(e.from).c - p(e.to).c,
        g = i
          .filter((e) => p(e.to).c < p(e.from).c)
          .sort((e, t) => h(e) - h(t)),
        _ = g.filter((e) => m(e.from) && m(e.to)),
        v = g.filter((e) => !_.includes(e)),
        E = _.length,
        D = f ? 48 : 18,
        O = Math.max(f ? w : 22, E ? D + (E - 1) * 12 + 16 : 0),
        k = N || 800,
        A = C + u * x - 46 + 4,
        j = u > 1 ? Math.max(178, Math.min(236, x + (k - A) / (u - 1))) : x,
        M = new Map(
          r.map((e) => {
            let t = a.get(e.id),
              n = c.get(e.id);
            return [e.id, { s: e, col: t, row: n, x: C + t * j, y: O + n * S }];
          }),
        ),
        P = O + (d - 1) * S + b,
        F = v.length,
        I = i.map((e) => {
          let t = M.get(e.from),
            n = M.get(e.to);
          if (t === n) {
            let r = t.x + y * 0.68,
              i = t.x + y * 0.32,
              a = t.y,
              o = a - 20;
            return {
              t: e,
              id: s(e),
              from: t,
              to: n,
              kind: `self`,
              d: `M${r} ${a}V${o + 4}Q${r} ${o} ${r - 4} ${o}H${i + 4}Q${i} ${o} ${i} ${o + 4}V${a - 7}`,
              head: `M${i - 4} ${a - 7}L${i} ${a - 0.5}L${i + 4} ${a - 7}Z`,
              dot: [r, a],
              chip: [(r + i) / 2, o],
            };
          }
          if (n.col > t.col) {
            let r = t.x + y,
              i = t.y + b / 2,
              a = n.x - 1,
              o = n.y + b / 2;
            if (Math.abs(i - o) < 1)
              return {
                t: e,
                id: s(e),
                from: t,
                to: n,
                kind: `forward`,
                d: `M${r} ${i}H${a - 6}`,
                head: `M${a - 7} ${o - 4}L${a} ${o}L${a - 7} ${o + 4}Z`,
                dot: [r, i],
                chip: [(r + a) / 2, i],
              };
            let c = o > i ? 1 : -1,
              l = j - y,
              u = n.col - t.col > 1 ? a - l / 2 : r + l / 2;
            return {
              t: e,
              id: s(e),
              from: t,
              to: n,
              kind: `forward`,
              d: `M${r} ${i}H${u - 4}Q${u} ${i} ${u} ${i + c * 4}V${o - c * 4}Q${u} ${o} ${u + 4} ${o}H${a - 6}`,
              head: `M${a - 7} ${o - 4}L${a} ${o}L${a - 7} ${o + 4}Z`,
              dot: [r, i],
              chip: [u, (i + o) / 2],
            };
          }
          if (n.col === t.col) {
            let r = t.x + y / 2 + (n.row > t.row ? 18 : -18),
              i = n.row > t.row,
              a = i ? t.y + b : t.y,
              o = i ? n.y - 1 : n.y + b + 1;
            return {
              t: e,
              id: s(e),
              from: t,
              to: n,
              kind: i ? `down` : `up`,
              d: `M${r} ${a}V${i ? o - 6 : o + 6}`,
              head: i
                ? `M${r - 4} ${o - 7}L${r} ${o}L${r + 4} ${o - 7}Z`
                : `M${r - 4} ${o + 7}L${r} ${o}L${r + 4} ${o + 7}Z`,
              dot: [r, a],
              chip: [r, (a + o) / 2],
            };
          }
          if (_.includes(e)) {
            let r = _.indexOf(e),
              i = _.filter((t) => t.to === e.to),
              a = t.x + y / 2 - 14,
              o = n.x + y / 2 + 14 + i.indexOf(e) * 12,
              c = t.y,
              l = n.y - 1,
              u = O - D - r * 12;
            return {
              t: e,
              id: s(e),
              from: t,
              to: n,
              kind: `back`,
              d: `M${a} ${c}V${u + 4}Q${a} ${u} ${a - 4} ${u}H${o + 4}Q${o} ${u} ${o} ${u + 4}V${l - 6}`,
              head: `M${o - 4} ${l - 7}L${o} ${l}L${o + 4} ${l - 7}Z`,
              dot: [a, c],
              chip: [(a + o) / 2, u],
            };
          }
          let r = v.indexOf(e),
            i = v.filter((t) => t.to === e.to),
            a = t.x + y / 2 + 14,
            o = n.x + y / 2 - 14 - i.indexOf(e) * 12,
            c = t.y + b,
            l = n.y + b + 1,
            u = P + T + r * 12;
          return {
            t: e,
            id: s(e),
            from: t,
            to: n,
            kind: `back`,
            d: `M${a} ${c}V${u - 4}Q${a} ${u} ${a - 4} ${u}H${o + 4}Q${o} ${u} ${o} ${u - 4}V${l + 6}`,
            head: `M${o - 4} ${l + 7}L${o} ${l}L${o + 4} ${l + 7}Z`,
            dot: [a, c],
            chip: [(a + o) / 2, u],
          };
        }),
        L = C + (u - 1) * j + y + 4,
        R = P + (F ? T + (F - 1) * 12 + 26 : 22),
        z = N && L > N ? N / L : 1,
        B = r[0] ? M.get(r[0].id) : void 0;
      return {
        nodes: M,
        edges: I,
        width: r.length ? L : 0,
        height: R,
        top: O,
        fit: z,
        first: B,
      };
    }, [e, t, N]),
    I = (0, n.useRef)(l),
    [L, R] = (0, n.useState)(null);
  (0, n.useEffect)(() => {
    if (I.current !== l && I.current !== void 0 && l !== void 0) {
      let e = F.edges.find((e) => e.t.from === I.current && e.t.to === l);
      e && R((t) => ({ id: e.id, n: (t?.n ?? 0) + 1 }));
    }
    I.current = l;
  }, [l, F.edges]);
  let [z, B] = (0, n.useState)(null),
    [V, H] = (0, n.useState)(null),
    U = (0, n.useCallback)(
      (e) => {
        H(
          (t) => (
            e && t && requestAnimationFrame(() => t.el.focus()),
            t && O?.(null),
            null
          ),
        );
      },
      [O],
    ),
    W = V?.kind === `state` ? V.id : z,
    G = l ? F.nodes.get(l) : void 0,
    K = G
      ? G.s.kind === `final`
        ? `done`
        : G.s.kind === `waiting`
          ? `waiting`
          : G.s.kind === `error`
            ? `failed`
            : `active`
      : `idle`,
    q = {
      idle: `Not started`,
      done: `Done`,
      waiting: `Waiting for you`,
      failed: `Failed`,
      active: `Running`,
    }[K],
    J = F.edges.reduce((e, t) => e + Math.max(0, t.t.count ?? 0), 0),
    Y = u?.id ?? u?.name ?? `agent`,
    X = V?.kind === `state` ? F.nodes.get(V.id) : void 0,
    Z = V?.kind === `edge` ? F.edges.find((e) => e.id === V.id) : void 0;
  return (0, r.jsxs)(`section`, {
    ref: j,
    className: [`ui-asmc`, A].filter(Boolean).join(` `),
    "aria-label": h ?? `${u?.name ?? `Agent`} – states`,
    children: [
      (0, r.jsxs)(`div`, {
        className: `ui-asmc__head`,
        children: [
          (0, r.jsxs)(`span`, {
            className: `ui-asmc__who`,
            children: [
              (0, r.jsx)(d, { id: Y, busy: K === `active` }),
              (0, r.jsx)(`b`, {
                dir: `auto`,
                children: h ?? u?.name ?? `Agent`,
              }),
              u?.model
                ? (0, r.jsxs)(`span`, {
                    className: `ui-asmc__model`,
                    dir: `auto`,
                    children: [
                      u.logo
                        ? (0, r.jsx)(`span`, {
                            className: `ui-asmc__tile`,
                            "aria-hidden": `true`,
                            children: u.logo,
                          })
                        : null,
                      (0, r.jsx)(`span`, { children: u.model }),
                    ],
                  })
                : null,
            ],
          }),
          F.nodes.size
            ? (0, r.jsxs)(`span`, {
                className: `ui-asmc__sum`,
                children: [
                  (0, r.jsxs)(`span`, {
                    className: `ui-asmc__moves`,
                    children: [
                      a(J),
                      ` `,
                      J === 1 ? `transition` : `transitions`,
                    ],
                  }),
                  (0, r.jsxs)(`span`, {
                    className: `ui-asmc__state-badge`,
                    "data-state": K,
                    role: `status`,
                    children: [
                      K === `active`
                        ? (0, r.jsx)(`span`, {
                            className: `ui-asmc__pulse`,
                            "aria-hidden": `true`,
                          })
                        : null,
                      G && K === `active` && G.s.label !== q
                        ? `${q} · ${G.s.label}`
                        : q,
                    ],
                  }),
                ],
              })
            : null,
        ],
      }),
      (0, r.jsx)(`div`, {
        ref: M,
        className: `ui-asmc__track`,
        children: F.nodes.size
          ? (0, r.jsxs)(`div`, {
              className: `ui-asmc__canvas`,
              style: {
                width: F.width,
                height: F.height,
                zoom: F.fit < 1 ? F.fit : void 0,
              },
              "data-focus": W ? `` : void 0,
              children: [
                (0, r.jsxs)(`svg`, {
                  className: `ui-asmc__edges`,
                  width: F.width,
                  height: F.height,
                  viewBox: `0 0 ${F.width} ${F.height}`,
                  "aria-hidden": `true`,
                  children: [
                    F.first
                      ? (0, r.jsxs)(`g`, {
                          className: `ui-asmc__edge`,
                          "data-state": `done`,
                          children: [
                            (0, r.jsx)(`circle`, {
                              className: `ui-asmc__start`,
                              cx: 8,
                              cy: F.first.y + b / 2,
                              r: 6,
                            }),
                            (0, r.jsx)(`path`, {
                              d: `M14 ${F.first.y + b / 2}H${F.first.x - 7}`,
                            }),
                            (0, r.jsx)(`path`, {
                              className: `ui-asmc__head`,
                              d: `M${F.first.x - 8} ${F.first.y + b / 2 - 4}L${F.first.x - 1} ${F.first.y + b / 2}L${F.first.x - 8} ${F.first.y + b / 2 + 4}Z`,
                            }),
                          ],
                        })
                      : null,
                    F.edges.map((e, t) => {
                      let n = e.t.count ?? 0,
                        i = W ? e.t.from === W || e.t.to === W : !1;
                      return (0, r.jsxs)(
                        `g`,
                        {
                          className: `ui-asmc__edge`,
                          "data-state": n > 0 ? `done` : `never`,
                          "data-lit": i ? `` : void 0,
                          "data-now":
                            L?.id === e.id && l === e.t.to ? `` : void 0,
                          style: { "--ui-asmc-i": t },
                          children: [
                            (0, r.jsx)(`path`, { d: e.d, pathLength: 1 }),
                            (0, r.jsx)(`path`, {
                              className: `ui-asmc__head`,
                              d: e.head,
                            }),
                            L?.id === e.id
                              ? (0, r.jsx)(_, { d: e.d }, L.n)
                              : null,
                          ],
                        },
                        e.id,
                      );
                    }),
                  ],
                }),
                (0, r.jsx)(`svg`, {
                  className: `ui-asmc__edges ui-asmc__dots`,
                  width: F.width,
                  height: F.height,
                  viewBox: `0 0 ${F.width} ${F.height}`,
                  "aria-hidden": `true`,
                  children: F.edges.map((e) =>
                    (0, r.jsx)(
                      `circle`,
                      {
                        className: `ui-asmc__dot`,
                        cx: e.dot[0],
                        cy: e.dot[1],
                        r: 3.25,
                        "data-state": (e.t.count ?? 0) > 0 ? `done` : `never`,
                        "data-lit":
                          W && (e.t.from === W || e.t.to === W) ? `` : void 0,
                      },
                      e.id,
                    ),
                  ),
                }),
                [...F.nodes.values()].map((e, t) => {
                  let n = e.s.kind ?? `normal`,
                    i = l === e.s.id,
                    s = V?.kind === `state` && V.id === e.s.id,
                    c = Math.max(0, e.s.visits ?? 0),
                    u = [
                      e.s.time !== void 0 && Number.isFinite(e.s.time)
                        ? k(e.s.time)
                        : null,
                      c ? `${o(c)}×` : null,
                    ]
                      .filter(Boolean)
                      .join(` · `);
                  return (0, r.jsxs)(
                    `button`,
                    {
                      type: `button`,
                      className: `ui-asmc__state`,
                      "data-kind": n,
                      "data-now": i ? `` : void 0,
                      "data-seen": c > 0 || i ? `` : void 0,
                      "data-dim":
                        W &&
                        W !== e.s.id &&
                        !F.edges.some(
                          (t) =>
                            (t.t.from === W && t.t.to === e.s.id) ||
                            (t.t.to === W && t.t.from === e.s.id),
                        )
                          ? ``
                          : void 0,
                      style: {
                        left: e.x,
                        top: e.y,
                        "--ui-asmc-i": t,
                        "--ui-asmc-sc": e.s.color,
                      },
                      "aria-expanded": s,
                      "aria-label": `${e.s.label}${i ? ` – current state` : ``}${c ? `, entered ${a(c)} ${c === 1 ? `time` : `times`}` : `, not reached yet`}${e.s.time !== void 0 && Number.isFinite(e.s.time) ? `, ${k(e.s.time)}` : ``}`,
                      onPointerEnter: () => B(e.s.id),
                      onPointerLeave: () => B(null),
                      onFocus: () => B(e.s.id),
                      onBlur: () => B(null),
                      onClick: (t) => {
                        let n = t.currentTarget,
                          r = s
                            ? null
                            : {
                                kind: `state`,
                                id: e.s.id,
                                el: n,
                                kb: t.detail === 0,
                              };
                        (H(r), O?.(r ? { state: e.s } : null));
                      },
                      children: [
                        (0, r.jsxs)(`span`, {
                          className: `ui-asmc__state-top`,
                          children: [
                            i && n === `normal`
                              ? (0, r.jsx)(d, { id: Y, busy: !0 })
                              : (0, r.jsx)(f, { kind: n, final: i }),
                            (0, r.jsx)(`span`, {
                              className: `ui-asmc__state-name`,
                              dir: `auto`,
                              children: e.s.label,
                            }),
                          ],
                        }),
                        (0, r.jsxs)(`span`, {
                          className: `ui-asmc__state-bottom`,
                          children: [
                            (0, r.jsx)(`span`, {
                              className: `ui-asmc__state-meta`,
                              children: u || (i ? `Now` : `Not reached`),
                            }),
                            e.s.tools?.length
                              ? (0, r.jsxs)(`span`, {
                                  className: `ui-asmc__tiles`,
                                  "aria-hidden": `true`,
                                  children: [
                                    e.s.tools
                                      .slice(0, e.s.tools.length > 3 ? 2 : 3)
                                      .map((e, t) =>
                                        (0, r.jsx)(
                                          `span`,
                                          {
                                            className: `ui-asmc__tile`,
                                            title: e.name,
                                            children:
                                              e.logo ??
                                              (0, r.jsx)(`b`, {
                                                children: Array.from(
                                                  e.name,
                                                )[0]?.toUpperCase(),
                                              }),
                                          },
                                          t,
                                        ),
                                      ),
                                    e.s.tools.length > 3
                                      ? (0, r.jsxs)(`span`, {
                                          className: `ui-asmc__tile ui-asmc__tile--more`,
                                          children: [`+`, e.s.tools.length - 2],
                                        })
                                      : null,
                                  ],
                                })
                              : null,
                          ],
                        }),
                      ],
                    },
                    e.s.id,
                  );
                }),
                F.edges.map((e) => {
                  let t = Math.max(0, e.t.count ?? 0),
                    n = V?.kind === `edge` && V.id === e.id,
                    i = e.from.s.label,
                    s = e.to.s.label;
                  return (0, r.jsx)(
                    `button`,
                    {
                      type: `button`,
                      className: `ui-asmc__count`,
                      "data-never": t ? void 0 : ``,
                      "data-lit":
                        W && (e.t.from === W || e.t.to === W) ? `` : void 0,
                      style: { left: e.chip[0], top: e.chip[1] },
                      "aria-expanded": n,
                      "aria-label": `${e.t.label}: ${i} to ${s}, ${t ? `${a(t)} ${t === 1 ? `time` : `times`}` : `never`}`,
                      onClick: (t) => {
                        let r = t.currentTarget,
                          i = n
                            ? null
                            : {
                                kind: `edge`,
                                id: e.id,
                                el: r,
                                kb: t.detail === 0,
                              };
                        (H(i), O?.(i ? { transition: e.t } : null));
                      },
                      children: (0, r.jsxs)(
                        `span`,
                        {
                          className: `ui-asmc__count-n`,
                          children: [o(t), `×`],
                        },
                        t,
                      ),
                    },
                    e.id,
                  );
                }),
              ],
            })
          : (0, r.jsx)(`p`, {
              className: `ui-asmc__empty`,
              children: `No states yet`,
            }),
      }),
      X && V
        ? (0, r.jsx)(v, {
            anchor: V.el,
            bounds: j,
            label: X.s.label,
            focusIn: V.kb,
            onClose: U,
            children: (() => {
              let e = X.s.kind ?? `normal`,
                t = F.edges.filter((e) => e.t.from === X.s.id),
                n = Math.max(0, X.s.visits ?? 0);
              return (0, r.jsxs)(r.Fragment, {
                children: [
                  (0, r.jsxs)(`div`, {
                    className: `ui-asmc__card-top`,
                    children: [
                      (0, r.jsx)(`span`, {
                        className: `ui-asmc__chip`,
                        "data-kind": e,
                        children: c[e],
                      }),
                      l === X.s.id
                        ? (0, r.jsx)(`span`, {
                            className: `ui-asmc__chip`,
                            "data-kind": `now`,
                            children: `Now`,
                          })
                        : null,
                      (0, r.jsx)(`button`, {
                        type: `button`,
                        className: `ui-asmc__card-close`,
                        "aria-label": `Close`,
                        onClick: () => U(!0),
                        children: (0, r.jsx)(p, {}),
                      }),
                    ],
                  }),
                  (0, r.jsx)(`p`, {
                    className: `ui-asmc__card-title`,
                    dir: `auto`,
                    children: X.s.label,
                  }),
                  X.s.description
                    ? (0, r.jsx)(`p`, {
                        className: `ui-asmc__card-text`,
                        dir: `auto`,
                        children: X.s.description,
                      })
                    : null,
                  X.s.tools?.length
                    ? (0, r.jsx)(`ul`, {
                        className: `ui-asmc__card-tools`,
                        "aria-label": `Tools`,
                        children: X.s.tools.map((e, t) =>
                          (0, r.jsxs)(
                            `li`,
                            {
                              children: [
                                (0, r.jsx)(`span`, {
                                  className: `ui-asmc__tile`,
                                  "aria-hidden": `true`,
                                  children:
                                    e.logo ??
                                    (0, r.jsx)(`b`, {
                                      children: Array.from(
                                        e.name,
                                      )[0]?.toUpperCase(),
                                    }),
                                }),
                                (0, r.jsx)(`span`, {
                                  dir: `auto`,
                                  children: e.name,
                                }),
                              ],
                            },
                            t,
                          ),
                        ),
                      })
                    : null,
                  (0, r.jsxs)(`dl`, {
                    className: `ui-asmc__card-stats`,
                    children: [
                      (0, r.jsxs)(`div`, {
                        children: [
                          (0, r.jsx)(`dt`, { children: `Time here` }),
                          (0, r.jsx)(`dd`, {
                            children:
                              X.s.time !== void 0 && Number.isFinite(X.s.time)
                                ? k(X.s.time)
                                : `–`,
                          }),
                        ],
                      }),
                      (0, r.jsxs)(`div`, {
                        children: [
                          (0, r.jsx)(`dt`, { children: `Entered` }),
                          (0, r.jsx)(`dd`, {
                            children: n ? `${a(n)}×` : `Not yet`,
                          }),
                        ],
                      }),
                    ],
                  }),
                  t.length
                    ? (0, r.jsx)(`ul`, {
                        className: `ui-asmc__card-list`,
                        "aria-label": `Leaves to`,
                        children: t.map((e) =>
                          (0, r.jsxs)(
                            `li`,
                            {
                              children: [
                                (0, r.jsx)(`span`, {
                                  className: `ui-asmc__card-trigger`,
                                  dir: `auto`,
                                  children: e.t.label,
                                }),
                                (0, r.jsx)(m, {}),
                                (0, r.jsx)(`span`, {
                                  className: `ui-asmc__card-to`,
                                  dir: `auto`,
                                  children: e.to.s.label,
                                }),
                                (0, r.jsxs)(`span`, {
                                  className: `ui-asmc__card-n`,
                                  children: [a(e.t.count ?? 0), `×`],
                                }),
                              ],
                            },
                            e.id,
                          ),
                        ),
                      })
                    : e === `final`
                      ? (0, r.jsx)(`p`, {
                          className: `ui-asmc__card-muted`,
                          children: `The run ends here`,
                        })
                      : null,
                  e === `waiting` && l === X.s.id && (g || E)
                    ? (0, r.jsxs)(`div`, {
                        className: `ui-asmc__card-actions`,
                        children: [
                          E
                            ? (0, r.jsx)(`button`, {
                                type: `button`,
                                className: `ui-asmc__btn`,
                                onClick: () => {
                                  (E(X.s), U(!0));
                                },
                                children: `Reject`,
                              })
                            : null,
                          g
                            ? (0, r.jsx)(`button`, {
                                type: `button`,
                                className: `ui-asmc__btn ui-asmc__btn--primary`,
                                onClick: () => {
                                  (g(X.s), U(!0));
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
      Z && V
        ? (0, r.jsxs)(v, {
            anchor: V.el,
            bounds: j,
            label: Z.t.label,
            focusIn: V.kb,
            onClose: U,
            children: [
              (0, r.jsxs)(`div`, {
                className: `ui-asmc__card-top`,
                children: [
                  (0, r.jsx)(`span`, {
                    className: `ui-asmc__chip`,
                    children:
                      Z.kind === `self`
                        ? `Retry`
                        : Z.kind === `back`
                          ? `Back`
                          : `Transition`,
                  }),
                  (0, r.jsx)(`button`, {
                    type: `button`,
                    className: `ui-asmc__card-close`,
                    "aria-label": `Close`,
                    onClick: () => U(!0),
                    children: (0, r.jsx)(p, {}),
                  }),
                ],
              }),
              (0, r.jsx)(`p`, {
                className: `ui-asmc__card-title`,
                dir: `auto`,
                children: Z.t.label,
              }),
              (0, r.jsxs)(`p`, {
                className: `ui-asmc__card-route`,
                children: [
                  (0, r.jsx)(`span`, { dir: `auto`, children: Z.from.s.label }),
                  (0, r.jsx)(m, {}),
                  (0, r.jsx)(`span`, { dir: `auto`, children: Z.to.s.label }),
                ],
              }),
              Z.t.detail
                ? (0, r.jsx)(`p`, {
                    className: `ui-asmc__card-text`,
                    dir: `auto`,
                    children: Z.t.detail,
                  })
                : null,
              (0, r.jsxs)(`dl`, {
                className: `ui-asmc__card-stats`,
                children: [
                  (0, r.jsxs)(`div`, {
                    children: [
                      (0, r.jsx)(`dt`, { children: `Taken` }),
                      (0, r.jsx)(`dd`, {
                        children:
                          (Z.t.count ?? 0) > 0
                            ? `${a(Z.t.count ?? 0)}×`
                            : `Never`,
                      }),
                    ],
                  }),
                  (0, r.jsxs)(`div`, {
                    children: [
                      (0, r.jsx)(`dt`, { children: `Share of exits` }),
                      (0, r.jsx)(`dd`, {
                        children: (() => {
                          let e = F.edges
                            .filter((e) => e.t.from === Z.t.from)
                            .reduce(
                              (e, t) => e + Math.max(0, t.t.count ?? 0),
                              0,
                            );
                          return e
                            ? `${Math.round((Math.max(0, Z.t.count ?? 0) / e) * 100)}%`
                            : `–`;
                        })(),
                      }),
                    ],
                  }),
                ],
              }),
            ],
          })
        : null,
    ],
  });
}
var O = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 1200 1200`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        fill: `#D97757`,
        d: `M 233.959793 800.214905 L 468.644287 668.536987 L 472.590637 657.100647 L 468.644287 650.738403 L 457.208069 650.738403 L 417.986633 648.322144 L 283.892639 644.69812 L 167.597321 639.865845 L 54.926208 633.825623 L 26.577238 627.785339 L 3.3e-05 592.751709 L 2.73832 575.27533 L 26.577238 559.248352 L 60.724873 562.228149 L 136.187973 567.382629 L 249.422867 575.194763 L 331.570496 580.026978 L 453.261841 592.671082 L 472.590637 592.671082 L 475.328857 584.859009 L 468.724915 580.026978 L 463.570557 575.194763 L 346.389313 495.785217 L 219.543671 411.865906 L 153.100723 363.543762 L 117.181267 339.060425 L 99.060455 316.107361 L 91.248367 266.01355 L 123.865784 230.093994 L 167.677887 233.073853 L 178.872513 236.053772 L 223.248367 270.201477 L 318.040283 343.570496 L 441.825592 434.738342 L 459.946411 449.798706 L 467.194672 444.64447 L 468.080597 441.020203 L 459.946411 427.409485 L 392.617493 305.718323 L 320.778564 181.932983 L 288.80542 130.630859 L 280.348999 99.865845 C 277.369171 87.221436 275.194641 76.590698 275.194641 63.624268 L 312.322174 13.20813 L 332.8591 6.604126 L 382.389313 13.20813 L 403.248352 31.328979 L 434.013519 101.71814 L 483.865753 212.537048 L 561.181274 363.221497 L 583.812134 407.919434 L 595.892639 449.315491 L 600.40271 461.959839 L 608.214783 461.959839 L 608.214783 454.711609 L 614.577271 369.825623 L 626.335632 265.61084 L 637.771851 131.516846 L 641.718201 93.745117 L 660.402832 48.483276 L 697.530334 24.000122 L 726.52356 37.852417 L 750.362549 72 L 747.060486 94.067139 L 732.886047 186.201416 L 705.100708 330.52356 L 686.979919 427.167847 L 697.530334 427.167847 L 709.61084 415.087341 L 758.496704 350.174561 L 840.644348 247.490051 L 876.885925 206.738342 L 919.167847 161.71814 L 946.308838 140.29541 L 997.61084 140.29541 L 1035.38269 196.429626 L 1018.469849 254.416199 L 965.637634 321.422852 L 921.825562 378.201538 L 859.006714 462.765259 L 819.785278 530.41626 L 823.409424 535.812073 L 832.75177 534.92627 L 974.657776 504.724915 L 1051.328979 490.872559 L 1142.818848 475.167786 L 1184.214844 494.496582 L 1188.724854 514.147644 L 1172.456421 554.335693 L 1074.604126 578.496765 L 959.838989 601.449829 L 788.939636 641.879272 L 786.845764 643.409485 L 789.261841 646.389343 L 866.255127 653.637634 L 899.194702 655.409424 L 979.812134 655.409424 L 1129.932861 666.604187 L 1169.154419 692.537109 L 1192.671265 724.268677 L 1188.724854 748.429688 L 1128.322144 779.194641 L 1046.818848 759.865845 L 856.590759 714.604126 L 791.355774 698.335754 L 782.335693 698.335754 L 782.335693 703.731567 L 836.69812 756.885986 L 936.322205 846.845581 L 1061.073975 962.81897 L 1067.436279 991.490112 L 1051.409424 1014.120911 L 1034.496704 1011.704712 L 924.885986 929.234924 L 882.604126 892.107544 L 786.845764 811.48999 L 780.483276 811.48999 L 780.483276 819.946289 L 802.550415 852.241699 L 919.087341 1027.409424 L 925.127625 1081.127686 L 916.671204 1098.604126 L 886.469849 1109.154419 L 853.288696 1103.114136 L 785.073914 1007.355835 L 714.684631 899.516785 L 657.906067 802.872498 L 650.979858 806.81897 L 617.476624 1167.704834 L 601.771851 1186.147705 L 565.530212 1200 L 535.328857 1177.046997 L 519.302124 1139.919556 L 535.328857 1066.550537 L 554.657776 970.792053 L 570.362488 894.68457 L 584.536926 800.134277 L 592.993347 768.724976 L 592.429626 766.630859 L 585.503479 767.516968 L 514.22821 865.369263 L 405.825531 1011.865906 L 320.053711 1103.677979 L 299.516815 1111.812256 L 263.919525 1093.369263 L 267.221497 1060.429688 L 287.114136 1031.114136 L 405.825531 880.107361 L 477.422913 786.52356 L 523.651062 732.483276 L 523.328918 724.671265 L 520.590698 724.671265 L 205.288605 929.395935 L 149.154434 936.644409 L 124.993355 914.01355 L 127.973183 876.885986 L 139.409409 864.80542 L 234.201385 799.570435 L 233.879227 799.8927 Z`,
      }),
    }),
  k = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `currentColor`,
      "aria-hidden": `true`,
      style: { color: `var(--ui-asmc-strong, #000)` },
      children: (0, r.jsx)(`path`, {
        d: `M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z`,
      }),
    }),
  A = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `currentColor`,
      "aria-hidden": `true`,
      style: { color: `var(--ui-asmc-strong, #181717)` },
      children: (0, r.jsx)(`path`, {
        d: `M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12`,
      }),
    }),
  j = () =>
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
  M = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `#5E6AD2`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `M2.886 4.18A11.982 11.982 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556c-.524.33-1.075.62-1.65.866L.951 7.277c.247-.575.537-1.126.866-1.65ZM.322 9.163l14.515 14.515c-.71.172-1.443.282-2.195.322L0 11.358a12 12 0 0 1 .322-2.195Zm-.17 4.862 9.823 9.824a12.02 12.02 0 0 1-9.824-9.824Z`,
      }),
    }),
  N = [
    {
      id: `plan`,
      label: `Planning`,
      color: `#8b5cf6`,
      tools: [
        { name: `Linear – the task`, logo: (0, r.jsx)(M, {}) },
        { name: `Notion – the runbook`, logo: (0, r.jsx)(k, {}) },
      ],
      description: `Works out the next step from the task and what it has found so far.`,
    },
    {
      id: `mem`,
      label: `Recalling memory`,
      col: 0,
      row: 1,
      color: `#6366f1`,
      tools: [
        { name: `Notion – notes from past runs`, logo: (0, r.jsx)(k, {}) },
      ],
      description: `Looks up what it learned the last time it touched billing.`,
    },
    {
      id: `tool`,
      label: `Calling tool`,
      col: 1,
      row: 0,
      color: `#0ea5e9`,
      tools: [
        { name: `GitHub – search_code, read_file`, logo: (0, r.jsx)(A, {}) },
        { name: `Linear – related issues`, logo: (0, r.jsx)(M, {}) },
        { name: `Slack – #billing`, logo: (0, r.jsx)(j, {}) },
      ],
      description: `Runs search_code, read_file or the test suite – retries once on a timeout.`,
    },
    {
      id: `ask`,
      label: `Waiting for you`,
      kind: `waiting`,
      col: 1,
      row: 1,
      color: `#e8a200`,
      tools: [{ name: `Slack – asks you in a DM`, logo: (0, r.jsx)(j, {}) }],
      description: `Needs your OK before it changes billing code.`,
    },
    {
      id: `delegate`,
      label: `Delegating`,
      col: 1,
      row: 2,
      color: `#f97316`,
      tools: [
        {
          name: `Scout – a sub-agent on Claude Sonnet`,
          logo: (0, r.jsx)(O, {}),
        },
        { name: `GitHub – the repo it may read`, logo: (0, r.jsx)(A, {}) },
      ],
      description: `Hands the search through old invoices to Scout and waits for its findings.`,
    },
    {
      id: `read`,
      label: `Reading results`,
      col: 2,
      row: 0,
      color: `#14b8a6`,
      tools: [
        { name: `GitHub – the matches`, logo: (0, r.jsx)(A, {}) },
        { name: `Notion – billing rules`, logo: (0, r.jsx)(k, {}) },
      ],
      description: `Decides whether what came back is enough to go on.`,
    },
    {
      id: `tests`,
      label: `Running tests`,
      col: 2,
      row: 1,
      color: `#84cc16`,
      tools: [
        { name: `GitHub Actions – the test suite`, logo: (0, r.jsx)(A, {}) },
      ],
      description: `Runs the billing tests against the change.`,
    },
    {
      id: `fix`,
      label: `Fixing error`,
      kind: `error`,
      col: 2,
      row: 2,
      color: `#e5484d`,
      tools: [
        { name: `GitHub – the failing test`, logo: (0, r.jsx)(A, {}) },
        { name: `Linear – files a note`, logo: (0, r.jsx)(M, {}) },
      ],
      description: `A test failed – reads the error and patches the change.`,
    },
    {
      id: `write`,
      label: `Writing answer`,
      col: 3,
      row: 0,
      color: `#ec4899`,
      tools: [
        { name: `GitHub – opens the pull request`, logo: (0, r.jsx)(A, {}) },
        { name: `Slack – posts the summary`, logo: (0, r.jsx)(j, {}) },
      ],
      description: `Drafts the fix and the summary for the pull request.`,
    },
    {
      id: `done`,
      label: `Done`,
      kind: `final`,
      col: 3,
      row: 1,
      color: `#1fa855`,
    },
  ],
  P = [
    { from: `plan`, to: `mem`, label: `recall` },
    { from: `mem`, to: `plan`, label: `found notes` },
    { from: `plan`, to: `tool`, label: `needs data` },
    {
      from: `tool`,
      to: `tool`,
      label: `timeout, retry`,
      detail: `The test runner timed out after 30s – tried once more.`,
    },
    { from: `tool`, to: `read`, label: `tool result` },
    {
      from: `read`,
      to: `plan`,
      label: `not enough`,
      detail: `The first search found the caller, not the rounding itself.`,
    },
    { from: `plan`, to: `ask`, label: `needs approval` },
    { from: `ask`, to: `tool`, label: `approved` },
    { from: `plan`, to: `delegate`, label: `too big alone` },
    { from: `delegate`, to: `read`, label: `Scout reported` },
    { from: `read`, to: `tests`, label: `code changed` },
    {
      from: `tests`,
      to: `fix`,
      label: `failing`,
      detail: `test_invoice_totals: expected 104.99, got 105.00`,
    },
    { from: `fix`, to: `tests`, label: `patched` },
    { from: `tests`, to: `write`, label: `all green` },
    { from: `read`, to: `write`, label: `has the answer` },
    { from: `write`, to: `done`, label: `sent` },
  ],
  F = [
    [`plan`, 2e3],
    [`mem`, 1600],
    [`plan`, 1400],
    [`tool`, 1600],
    [`read`, 1600],
    [`plan`, 1400],
    [`delegate`, 2e3],
    [`read`, 1600],
    [`plan`, 1400],
    [`ask`, 3400],
    [`tool`, 1400],
    [`tool`, 1600],
    [`read`, 1600],
    [`tests`, 1800],
    [`fix`, 1800],
    [`tests`, 1600],
    [`write`, 2200],
    [`done`, 3800],
  ],
  I = {
    plan: 6e3,
    mem: 3e3,
    tool: 12e3,
    read: 7e3,
    ask: 41e3,
    delegate: 38e3,
    tests: 26e3,
    fix: 9e3,
    write: 12e3,
    done: 0,
  };
function L() {
  let [e, t] = (0, n.useState)(0),
    [i, a] = (0, n.useState)(!1);
  (0, n.useEffect)(() => {
    let n = window.setTimeout(() => {
      e < F.length - 1
        ? t(e + 1)
        : (a(!0),
          window.setTimeout(() => {
            (t(0), a(!1));
          }, 420));
    }, F[e][1]);
    return () => window.clearTimeout(n);
  }, [e]);
  let o = F.slice(0, e + 1).map(([e]) => e),
    s = N.map((e) => {
      let t = o.filter((t) => t === e.id).length;
      return {
        ...e,
        visits: t,
        time: t
          ? (t * (I[e.id] ?? 0)) /
            Math.max(1, F.filter(([t]) => t === e.id).length)
          : void 0,
      };
    }),
    c = P.map((e) => ({
      ...e,
      count: o.slice(1).filter((t, n) => o[n] === e.from && t === e.to).length,
    }));
  return (0, r.jsx)(`div`, {
    className: `asm-demo`,
    "data-fading": i ? `` : void 0,
    children: (0, r.jsx)(E, {
      agent: {
        id: `atlas`,
        name: `Atlas`,
        model: `Claude Opus 5.5`,
        logo: (0, r.jsx)(O, {}),
      },
      states: s,
      transitions: c,
      current: o[o.length - 1],
      onApprove: () => t((e) => (F[e][0] === `ask` ? e + 1 : e)),
      onReject: () => t(0),
    }),
  });
}
export const AgentStateMachineDemo = L;
export default AgentStateMachineDemo;
