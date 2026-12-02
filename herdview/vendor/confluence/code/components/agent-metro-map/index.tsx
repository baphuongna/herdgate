// @ts-nocheck
"use client";
// Ported verbatim from the affectUI public preview bundle (https://www.affectui.com).
import "./index.css";
import * as React from "react";
import * as JSX from "react/jsx-runtime";
const e: any = () => React;
const t: any = () => JSX;
var n = e(),
  r = t(),
  i = [`var(--ui-amm-blue)`, `#a651f0`, `#14b3a0`, `#f28a2e`, `#ee3e9e`, `#5e6ad2`],
  a = [0, 120, 240, 120, 240, 360, 240, 360, 480],
  o = (e) => {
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
  };
function s({ id: e, color: t, busy: n }) {
  return (0, r.jsx)(`span`, {
    className: `ui-amm__mark`,
    "data-busy": n ? `` : void 0,
    style: { "--ui-amm-c": t },
    "aria-hidden": `true`,
    children: o(e).map((e, t) => (0, r.jsx)(`i`, { "data-on": e ? `` : void 0, style: { animationDelay: `${a[t]}ms` } }, t)),
  });
}
var c = (e, t, n = 10) => {
    let r = e.filter((t, n) => n === 0 || t[0] !== e[n - 1][0] || t[1] !== e[n - 1][1]);
    if (r.length < 2) return r.length ? `M${r[0][0]} ${r[0][1]}` : ``;
    let i = `M${r[0][0]} ${r[0][1]}`;
    for (let e = 1; e < r.length - 1; e++) {
      let [a, o] = r[e - 1],
        [s, c] = r[e],
        [l, u] = r[e + 1],
        d = Math.hypot(s - a, c - o),
        f = Math.hypot(l - s, u - c),
        p = (s - a) * (u - c) - (c - o) * (l - s);
      if (Math.abs(p) < 0.01 || !d || !f || t?.has(`${s},${c}`)) {
        i += `L${s} ${c}`;
        continue;
      }
      let m = Math.min(n, d / 2, f / 2);
      i += `L${s - ((s - a) / d) * m} ${c - ((c - o) / d) * m}Q${s} ${c} ${s + ((l - s) / f) * m} ${c + ((u - c) / f) * m}`;
    }
    let a = r[r.length - 1];
    return `${i}L${a[0]} ${a[1]}`;
  },
  l = (e, t, n = `middle`) => {
    let r = t[0] - e[0],
      i = t[1] - e[1];
    if (Math.abs(i) < 0.5 || Math.abs(r) < 0.5) return [e, t];
    let a = Math.min(Math.abs(i), Math.abs(r));
    if (Math.abs(Math.abs(r) - Math.abs(i)) < 24) return [e, t];
    let o = Math.sign(r);
    if (Math.abs(r) >= Math.abs(i) && n === `first`) return [e, [e[0] + o * a, t[1]], t];
    if (Math.abs(r) >= Math.abs(i) && n === `last`) return [e, [t[0] - o * a, e[1]], t];
    if (Math.abs(r) >= Math.abs(i)) {
      let n = (e[0] + t[0]) / 2;
      return [e, [n - (o * a) / 2, e[1]], [n + (o * a) / 2, t[1]], t];
    }
    let s = Math.sign(i),
      c = (e[1] + t[1]) / 2;
    return [e, [e[0], c - (s * a) / 2], [t[0], c + (s * a) / 2], t];
  },
  u = (e, t) => {
    if (!t || e.length < 2) return e;
    let n = (e, t) => {
      let n = Math.hypot(t[0] - e[0], t[1] - e[1]) || 1;
      return [-(t[1] - e[1]) / n, (t[0] - e[0]) / n];
    };
    return e.map((r, i) => {
      let a = i > 0 ? n(e[i - 1], r) : null,
        o = i < e.length - 1 ? n(r, e[i + 1]) : null;
      if (!a || !o) {
        let e = a ?? o;
        return [r[0] + e[0] * t, r[1] + e[1] * t];
      }
      let s = [a[0] + o[0], a[1] + o[1]],
        c = Math.hypot(s[0], s[1]) || 1,
        l = t / ((s[0] / c) * a[0] + (s[1] / c) * a[1] || 1);
      return [r[0] + (s[0] / c) * l, r[1] + (s[1] / c) * l];
    });
  },
  d = 3.5,
  f = () =>
    (0, r.jsx)(`svg`, {
      width: `12`,
      height: `12`,
      viewBox: `0 0 24 24`,
      fill: `none`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, { d: `M18 6 6 18M6 6l12 12`, stroke: `currentColor`, strokeWidth: `2`, strokeLinecap: `round` }),
    }),
  p = 64,
  m = 8;
function h({ d: e, ms: t }) {
  let i = (0, n.useRef)([]);
  return (
    (0, n.useLayoutEffect)(() => {
      let e = i.current.filter(Boolean);
      if (!e.length || typeof e[0].animate != `function` || window.matchMedia(`(prefers-reduced-motion: reduce)`).matches) return;
      let n = e[0].getTotalLength(),
        r = e.map((e, r) => {
          let i = (p * (r + 1)) / m;
          return (
            (e.style.strokeDasharray = `${i} ${n + 128}`),
            e.animate([{ strokeDashoffset: i }, { strokeDashoffset: -(n + p) + i }], {
              duration: t,
              easing: `cubic-bezier(0.45, 0, 0.3, 1)`,
              fill: `both`,
            })
          );
        });
      return () => r.forEach((e) => e.cancel());
    }, [e, t]),
    (0, r.jsx)(`g`, {
      className: `ui-amm__light`,
      children: Array.from({ length: m }, (t, n) => (0, r.jsx)(`path`, { ref: (e) => void (i.current[n] = e), d: e }, n)),
    })
  );
}
function g({ anchor: e, bounds: t, label: i, focusIn: a, onClose: o, children: s }) {
  let c = (0, n.useRef)(null);
  return (
    (0, n.useEffect)(() => {
      a && (c.current?.querySelector(`.ui-amm__btn--primary`) ?? c.current?.querySelector(`.ui-amm__card-close`))?.focus();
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
          l = Math.min(Math.max(r.left + r.width / 2 - a / 2, s), Math.max(s, c - a)),
          u = r.bottom + 10,
          d = `below`;
        (u + o > window.innerHeight - 8 && r.top - 10 - o > 8 && ((u = r.top - 10 - o), (d = `above`)),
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
          (i.disconnect(), window.removeEventListener(`scroll`, r, !0), window.removeEventListener(`resize`, r));
          try {
            n.hidePopover?.();
          } catch {}
        }
      );
    }, [e, t]),
    (0, n.useEffect)(() => {
      let t = (t) => {
          let n = t.target;
          c.current?.contains(n) || e.contains(n) || n.closest?.(`.ui-amm__station, .ui-amm__legend-item`) || o();
        },
        n = (e) => {
          e.key === `Escape` && o(!0);
        };
      return (
        document.addEventListener(`pointerdown`, t),
        document.addEventListener(`keydown`, n),
        () => {
          (document.removeEventListener(`pointerdown`, t), document.removeEventListener(`keydown`, n));
        }
      );
    }, [e, o]),
    (0, r.jsx)(`div`, { ref: c, popover: `manual`, role: `dialog`, "aria-label": i, className: `ui-amm__card`, children: s })
  );
}
var _ = 76,
  v = 128,
  y = 88,
  b = 34,
  x = 22,
  S = 22,
  C = 1100;
function w({ lines: e, stations: t, title: a = `Metro map`, onApprove: o, onReject: p, onSelect: m, className: w }) {
  let D = (0, n.useRef)(null),
    O = (0, n.useRef)(null),
    [k, A] = (0, n.useState)(0);
  (0, n.useLayoutEffect)(() => {
    let e = O.current;
    if (!e) return;
    let t = new ResizeObserver(() => A(e.clientWidth));
    return (t.observe(e), A(e.clientWidth), () => t.disconnect());
  }, []);
  let j = (0, n.useMemo)(() => new Map(e.map((e, t) => [e.id, e.color ?? i[t % i.length]])), [e]),
    M = (0, n.useMemo)(() => {
      let n = new Map();
      t.forEach((e) => !n.has(e.id) && Number.isFinite(e.col) && Number.isFinite(e.row) && n.set(e.id, e));
      let r = [...n.values()],
        i = r.length ? Math.max(...r.map((e) => e.col)) - Math.min(...r.map((e) => e.col)) : 0,
        a = r.length ? Math.max(...r.map((e) => e.row)) - Math.min(...r.map((e) => e.row)) : 0,
        o = r.length ? Math.min(...r.map((e) => e.col)) : 0,
        s = r.length ? Math.min(...r.map((e) => e.row)) : 0,
        c = i ? Math.max(_, Math.min(v, ((k || 800) - 68) / i)) : v,
        f = 68 + i * c,
        p = x + (r.some((e) => e.row === s && e.labelSide === `above`) ? 30 : 0),
        m = S + (r.some((e) => e.row === s + a && (e.labelSide ?? `below`) === `below`) ? 30 : 0),
        h = p + a * y + m,
        g = (e) => [Math.round(b + (e.col - o) * c), Math.round(p + (e.row - s) * y)],
        C = e.map((e) => ({ l: e, ids: e.stations.filter((e, t, r) => n.has(e) && r.indexOf(e) === t) })).filter((e) => e.ids.length > 0),
        w = new Map();
      C.forEach(({ ids: e }) => e.forEach((e) => w.set(e, (w.get(e) ?? 0) + 1)));
      let T = (e) => (w.get(e) ?? 0) > 1,
        E = (e, t) => (e < t ? `${e}\u0000${t}` : `${t}\u0000${e}`),
        D = new Map();
      C.forEach(({ l: e, ids: t }) =>
        t.slice(1).forEach((n, r) => {
          let i = E(t[r], n);
          D.get(i)?.includes(e.id) || D.set(i, [...(D.get(i) ?? []), e.id]);
        }),
      );
      let O = new Map(
          C.map(({ l: e, ids: t }) => {
            let r = [g(n.get(t[0]))],
              i = [0];
            t.slice(1).forEach((a, o) => {
              let s = t[o],
                [c, f] = s < a ? [s, a] : [a, s],
                p = l(g(n.get(c)), g(n.get(f)), T(f) ? `last` : T(c) ? `first` : `middle`),
                m = D.get(E(c, f)) ?? [e.id];
              ((p = u(p, (m.indexOf(e.id) - (m.length - 1) / 2) * d)),
                s !== c && (p = [...p].reverse()),
                (p[0][0] !== r[r.length - 1][0] || p[0][1] !== r[r.length - 1][1]) && r.push(p[0]),
                r.push(...p.slice(1)),
                i.push(r.length - 1));
            });
            let a = Math.max(0, t.indexOf(e.at ?? t[0]));
            return [e.id, { l: e, ids: t, pts: r, idx: i, pos: a }];
          }),
        ),
        A = new Map();
      C.forEach(({ l: e, ids: t }) => t.forEach((t) => A.set(t, [...(A.get(t) ?? []), e.id])));
      let j = k && f > k ? k / f : 1,
        M = new Set(r.map((e) => g(e).join(`,`))),
        N = new Map();
      O.forEach((e) =>
        e.ids.forEach((t, n) => {
          let r = e.pts[e.idx[n]],
            i = N.get(t) ?? new Set();
          for (let t of [-1, 1]) {
            let a = e.idx[n] + t;
            for (; e.pts[a] && Math.hypot(e.pts[a][0] - r[0], e.pts[a][1] - r[1]) < 14;) a += t;
            let o = e.pts[a];
            o && i.add(((Math.round(Math.atan2(o[1] - r[1], o[0] - r[0]) / (Math.PI / 4)) % 8) + 8) % 8);
          }
          N.set(t, i);
        }),
      );
      let P = [
          [`below`, [1, 2, 3]],
          [`above`, [5, 6, 7]],
          [`right`, [0]],
          [`left`, [4]],
          [`below-right`, [1]],
          [`below-left`, [3]],
          [`above-right`, [7]],
          [`above-left`, [5]],
        ],
        F = (e, t) => {
          let [n, r] = g(e),
            i = Math.min(126, Array.from(e.label).length * 6.6 + 6),
            [a, o] = {
              below: [n - i / 2, r + 12],
              above: [n - i / 2, r - 12 - 16],
              right: [n + 14, r - 8],
              left: [n - 14 - i, r - 8],
              "below-right": [n + 6, r + 8],
              "below-left": [n - 6 - i, r + 8],
              "above-right": [n + 6, r - 8 - 16],
              "above-left": [n - 6 - i, r - 8 - 16],
            }[t];
          return [a, o, i, 16];
        },
        I = (e, t) => e[0] < t[0] + t[2] + 4 && t[0] < e[0] + e[2] + 4 && e[1] < t[1] + t[3] + 2 && t[1] < e[1] + e[3] + 2,
        L = [],
        R = r.map((e) => {
          let [t, n] = g(e);
          return [t - 6, n - 6, 12, 12];
        }),
        z = new Map();
      return (
        r.forEach((e, t) => {
          let n = N.get(e.id) ?? new Set(),
            r = e.labelSide ?? `below`,
            i = [r, ...P.map(([e]) => e).filter((e) => e !== r)],
            a = (e) => !P.find(([t]) => t === e)[1].some((e) => n.has(e)),
            o = (n) => {
              let r = F(e, n),
                i = (e) => r[0] < e[0] + e[2] && e[0] < r[0] + r[2] && r[1] < e[1] + e[3] && e[1] < r[1] + r[3];
              return !L.some((e) => I(e, r)) && !R.some((e, n) => n !== t && i(e));
            },
            s = i.find((e) => a(e) && o(e)) ?? i.find(a) ?? r;
          (z.set(e.id, s), L.push(F(e, s)));
        }),
        { byId: n, list: r, routes: O, through: A, width: f, height: h, fit: j, at: g, keep: M, side: z }
      );
    }, [e, t, k]),
    N = (0, n.useRef)(new Map()),
    [P, F] = (0, n.useState)(new Map());
  (0, n.useEffect)(() => {
    let e = new Map(P),
      t = !1;
    (M.routes.forEach((n, r) => {
      let i = N.current.get(r);
      (i !== void 0 && n.pos > i
        ? (e.set(r, { from: i, to: n.pos, n: (P.get(r)?.n ?? 0) + 1 }), (t = !0))
        : i !== void 0 && n.pos < i && (e.delete(r), (t = !0)),
        N.current.set(r, n.pos));
    }),
      t && F(e));
  }, [M]);
  let I = (0, n.useCallback)((e, t) => {
      F((n) => {
        if (n.get(e)?.n !== t) return n;
        let r = new Map(n);
        return (r.delete(e), r);
      });
    }, []),
    [L, R] = (0, n.useState)(null),
    [z, B] = (0, n.useState)(null),
    V = (0, n.useCallback)(
      (e) => {
        B((t) => (e && t && requestAnimationFrame(() => t.el.focus()), t && m?.(null), null));
      },
      [m],
    ),
    H = L?.line ?? (z?.kind === `line` ? z.id : void 0),
    U = L?.station ?? (z?.kind === `station` ? z.id : void 0),
    W = (e) => (H ? H === e : U ? !!M.through.get(U)?.includes(e) : !1),
    G = !!H || !!U,
    K = (e) => {
      if (e.status) return e.status;
      let t = !1,
        n = !1;
      for (let r of M.routes.values()) {
        let i = r.ids.indexOf(e.id);
        i < 0 ||
          (i === r.pos && r.l.status !== `done` && r.l.status !== `idle`
            ? (t = !0)
            : (i < r.pos || (i === r.pos && r.l.status === `done`)) && (n = !0));
      }
      return t ? `now` : n ? `done` : `ahead`;
    },
    q = (e) => (e.l.status === `done` ? e.ids.length : e.pos),
    J = z?.kind === `station` ? M.byId.get(z.id) : void 0,
    Y = z?.kind === `line` ? M.routes.get(z.id) : void 0;
  return (0, r.jsxs)(`section`, {
    ref: D,
    className: [`ui-amm`, w].filter(Boolean).join(` `),
    "aria-label": a,
    children: [
      (0, r.jsxs)(`div`, {
        className: `ui-amm__head`,
        children: [
          (0, r.jsx)(`b`, { className: `ui-amm__title`, dir: `auto`, children: a }),
          (0, r.jsx)(`ul`, {
            className: `ui-amm__legend`,
            "aria-label": `Lines`,
            children: [...M.routes.values()].map((e) => {
              let t = j.get(e.l.id),
                n = M.byId.get(e.ids[e.pos]),
                i = z?.kind === `line` && z.id === e.l.id;
              return (0, r.jsx)(
                `li`,
                {
                  children: (0, r.jsxs)(`button`, {
                    type: `button`,
                    className: `ui-amm__legend-item`,
                    style: { "--ui-amm-c": t },
                    "data-dim": G && !W(e.l.id) ? `` : void 0,
                    "aria-expanded": i,
                    "aria-label": `${e.l.name} line${e.l.model ? `, ${e.l.model}` : ``} – ${e.l.status === `done` ? `arrived` : `at ${n?.label ?? `the start`}`}, ${q(e)} of ${e.ids.length} stations`,
                    onPointerEnter: () => R({ line: e.l.id }),
                    onPointerLeave: () => R(null),
                    onFocus: () => R({ line: e.l.id }),
                    onBlur: () => R(null),
                    onClick: (t) => {
                      let n = t.currentTarget,
                        r = i ? null : { kind: `line`, id: e.l.id, el: n, kb: t.detail === 0 };
                      (B(r), m?.(r ? { line: e.l } : null));
                    },
                    children: [
                      (0, r.jsx)(`span`, { className: `ui-amm__swatch`, "aria-hidden": `true` }),
                      (0, r.jsx)(`span`, { className: `ui-amm__legend-name`, dir: `auto`, children: e.l.name }),
                      e.l.logo ? (0, r.jsx)(`span`, { className: `ui-amm__tile`, "aria-hidden": `true`, children: e.l.logo }) : null,
                    ],
                  }),
                },
                e.l.id,
              );
            }),
          }),
        ],
      }),
      (0, r.jsx)(`div`, {
        ref: O,
        className: `ui-amm__track`,
        children: M.list.length
          ? (0, r.jsxs)(`div`, {
              className: `ui-amm__canvas`,
              style: { width: M.width, height: M.height, zoom: M.fit < 1 ? M.fit : void 0 },
              "data-focus": G ? `` : void 0,
              children: [
                (0, r.jsxs)(`svg`, {
                  className: `ui-amm__lines`,
                  width: M.width,
                  height: M.height,
                  viewBox: `0 0 ${M.width} ${M.height}`,
                  "aria-hidden": `true`,
                  children: [
                    [...M.routes.values()].map((e, t) => {
                      let n = j.get(e.l.id),
                        i = P.get(e.l.id),
                        a = i ? i.from : q(e) >= e.ids.length ? e.ids.length - 1 : e.pos,
                        o = e.pts.slice(0, e.idx[a] + 1),
                        s = i ? e.pts.slice(e.idx[i.from], e.idx[i.to] + 1) : null;
                      return (0, r.jsxs)(
                        `g`,
                        {
                          className: `ui-amm__line`,
                          "data-lit": W(e.l.id) ? `` : void 0,
                          style: { "--ui-amm-c": n, "--ui-amm-i": t },
                          children: [
                            (0, r.jsx)(`path`, { className: `ui-amm__rail ui-amm__rail--ahead`, d: c(e.pts, M.keep) }),
                            o.length > 1 ? (0, r.jsx)(`path`, { className: `ui-amm__rail`, d: c(o, M.keep) }) : null,
                            s && s.length > 1
                              ? (0, r.jsxs)(r.Fragment, {
                                  children: [
                                    (0, r.jsx)(
                                      `path`,
                                      {
                                        className: `ui-amm__rail ui-amm__rail--grow`,
                                        d: c(s, M.keep),
                                        pathLength: 1,
                                        style: { animationDuration: `${C}ms` },
                                      },
                                      `g${i.n}`,
                                    ),
                                    (0, r.jsx)(h, { d: c(s, M.keep), ms: 1300 }, `l${i.n}`),
                                  ],
                                })
                              : null,
                          ],
                        },
                        e.l.id,
                      );
                    }),
                    M.list.map((e) => {
                      let [t, n] = M.at(e),
                        i = M.through.get(e.id) ?? [],
                        a = U === e.id || (H ? i.includes(H) : !1);
                      return (0, r.jsx)(
                        `circle`,
                        {
                          className: `ui-amm__ring`,
                          cx: t,
                          cy: n,
                          r: 5,
                          "data-big": i.length > 1 ? `` : void 0,
                          "data-state": K(e),
                          "data-lit": a ? `` : void 0,
                          "data-open": z?.kind === `station` && z.id === e.id ? `` : void 0,
                          "data-dim": G && !a ? `` : void 0,
                          style: { "--ui-amm-c": i.length === 1 ? j.get(i[0]) : `var(--ui-amm-hub)` },
                        },
                        e.id,
                      );
                    }),
                  ],
                }),
                M.list.map((e) => {
                  let [t, n] = M.at(e),
                    i = M.through.get(e.id) ?? [],
                    a = i.length > 1,
                    o = K(e),
                    s = z?.kind === `station` && z.id === e.id,
                    c = U === e.id || (H ? i.includes(H) : !1),
                    l = i.length === 1 ? j.get(i[0]) : `var(--ui-amm-hub)`,
                    u = i.map((e) => M.routes.get(e)?.l.name).filter(Boolean);
                  return (0, r.jsxs)(
                    `button`,
                    {
                      type: `button`,
                      className: `ui-amm__station`,
                      "data-big": a ? `` : void 0,
                      "data-state": o,
                      "data-side": M.side.get(e.id),
                      "data-lit": c ? `` : void 0,
                      "data-dim": G && !c ? `` : void 0,
                      style: { left: t, top: n, "--ui-amm-c": l },
                      "aria-expanded": s,
                      "aria-label": `${e.label}${a ? ` – interchange` : ``}, ${u.join(` and `)} line${u.length > 1 ? `s` : ``}, ${o === `now` ? `a train is here` : o === `done` ? `passed` : o === `waiting` ? `waiting for you` : o === `failed` ? `failed` : `not reached yet`}`,
                      onPointerEnter: () => R({ station: e.id }),
                      onPointerLeave: () => R(null),
                      onFocus: () => R({ station: e.id }),
                      onBlur: () => R(null),
                      onClick: (t) => {
                        let n = t.currentTarget,
                          r = s ? null : { kind: `station`, id: e.id, el: n, kb: t.detail === 0 };
                        (B(r), m?.(r ? { station: e } : null));
                      },
                      children: [
                        (0, r.jsx)(`span`, { className: `ui-amm__dot` }),
                        (0, r.jsx)(`span`, { className: `ui-amm__name`, dir: `auto`, children: e.label }),
                      ],
                    },
                    e.id,
                  );
                }),
                [...M.routes.values()].map((e) => {
                  let t = j.get(e.l.id),
                    n = P.get(e.l.id);
                  return !n && (e.l.status === `idle` || e.l.status === `done`)
                    ? null
                    : (0, r.jsx)(
                        T,
                        {
                          id: e.l.id,
                          color: t,
                          busy: e.l.status !== `done` && e.l.status !== `idle`,
                          at: e.pts[e.idx[e.pos]],
                          path: n ? c(e.pts.slice(e.idx[n.from], e.idx[n.to] + 1), M.keep) : void 0,
                          n: n?.n ?? 0,
                          dim: G && !W(e.l.id),
                          onArrive: () => n && I(e.l.id, n.n),
                        },
                        e.l.id,
                      );
                }),
              ],
            })
          : (0, r.jsx)(`p`, { className: `ui-amm__empty`, children: `No lines yet` }),
      }),
      J && z
        ? (0, r.jsx)(g, {
            anchor: z.el,
            bounds: D,
            label: J.label,
            focusIn: z.kb,
            onClose: V,
            children: (() => {
              let e = M.through.get(J.id) ?? [],
                t = K(J),
                n = { now: `Train here`, done: `Passed`, ahead: `Not reached`, waiting: `Waiting for you`, failed: `Failed` }[t];
              return (0, r.jsxs)(r.Fragment, {
                children: [
                  (0, r.jsxs)(`div`, {
                    className: `ui-amm__card-top`,
                    children: [
                      (0, r.jsx)(`span`, { className: `ui-amm__chip`, children: e.length > 1 ? `Interchange` : `Station` }),
                      (0, r.jsx)(`span`, { className: `ui-amm__chip`, "data-state": t, children: n }),
                      J.duration ? (0, r.jsx)(`span`, { className: `ui-amm__card-time`, children: J.duration }) : null,
                      (0, r.jsx)(`button`, {
                        type: `button`,
                        className: `ui-amm__card-close`,
                        "aria-label": `Close`,
                        onClick: () => V(!0),
                        children: (0, r.jsx)(f, {}),
                      }),
                    ],
                  }),
                  (0, r.jsx)(`p`, { className: `ui-amm__card-title`, dir: `auto`, children: J.label }),
                  J.detail ? (0, r.jsx)(`p`, { className: `ui-amm__card-text`, dir: `auto`, children: J.detail }) : null,
                  (0, r.jsx)(`ul`, {
                    className: `ui-amm__card-list`,
                    "aria-label": `Lines`,
                    children: e.map((e) => {
                      let t = M.routes.get(e),
                        n = t.ids.indexOf(J.id);
                      return (0, r.jsxs)(
                        `li`,
                        {
                          style: { "--ui-amm-c": j.get(e) },
                          children: [
                            (0, r.jsx)(`span`, { className: `ui-amm__swatch`, "aria-hidden": `true` }),
                            (0, r.jsx)(`span`, { className: `ui-amm__card-who`, dir: `auto`, children: t.l.name }),
                            (0, r.jsxs)(`span`, { className: `ui-amm__card-muted`, children: [`stop `, n + 1, ` of `, t.ids.length] }),
                          ],
                        },
                        e,
                      );
                    }),
                  }),
                  J.tools?.length
                    ? (0, r.jsx)(`ul`, {
                        className: `ui-amm__card-tools`,
                        "aria-label": `Tools`,
                        children: J.tools.map((e, t) =>
                          (0, r.jsxs)(
                            `li`,
                            {
                              children: [
                                (0, r.jsx)(`span`, {
                                  className: `ui-amm__tile`,
                                  "aria-hidden": `true`,
                                  children: e.logo ?? (0, r.jsx)(`b`, { children: Array.from(e.name)[0]?.toUpperCase() }),
                                }),
                                (0, r.jsx)(`span`, { dir: `auto`, children: e.name }),
                              ],
                            },
                            t,
                          ),
                        ),
                      })
                    : null,
                  t === `waiting` && (o || p)
                    ? (0, r.jsxs)(`div`, {
                        className: `ui-amm__card-actions`,
                        children: [
                          p
                            ? (0, r.jsx)(`button`, {
                                type: `button`,
                                className: `ui-amm__btn`,
                                onClick: () => {
                                  (p(J), V(!0));
                                },
                                children: `Reject`,
                              })
                            : null,
                          o
                            ? (0, r.jsx)(`button`, {
                                type: `button`,
                                className: `ui-amm__btn ui-amm__btn--primary`,
                                onClick: () => {
                                  (o(J), V(!0));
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
      Y && z
        ? (0, r.jsxs)(g, {
            anchor: z.el,
            bounds: D,
            label: `${Y.l.name} line`,
            focusIn: z.kb,
            onClose: V,
            children: [
              (0, r.jsxs)(`div`, {
                className: `ui-amm__card-top`,
                children: [
                  (0, r.jsx)(s, { id: Y.l.id, color: j.get(Y.l.id), busy: Y.l.status !== `done` && Y.l.status !== `idle` }),
                  (0, r.jsx)(`p`, { className: `ui-amm__card-name`, dir: `auto`, children: Y.l.name }),
                  (0, r.jsx)(`button`, {
                    type: `button`,
                    className: `ui-amm__card-close`,
                    "aria-label": `Close`,
                    onClick: () => V(!0),
                    children: (0, r.jsx)(f, {}),
                  }),
                ],
              }),
              Y.l.model
                ? (0, r.jsxs)(`p`, {
                    className: `ui-amm__card-model`,
                    children: [
                      Y.l.logo ? (0, r.jsx)(`span`, { className: `ui-amm__tile`, "aria-hidden": `true`, children: Y.l.logo }) : null,
                      (0, r.jsx)(`span`, { dir: `auto`, children: Y.l.model }),
                    ],
                  })
                : null,
              (0, r.jsx)(`ol`, {
                className: `ui-amm__card-stops`,
                style: { "--ui-amm-c": j.get(Y.l.id) },
                children: Y.ids.map((e, t) => {
                  let n = M.byId.get(e),
                    i = t < q(Y),
                    a = t === Y.pos && Y.l.status !== `done`;
                  return (0, r.jsxs)(
                    `li`,
                    {
                      "data-passed": i ? `` : void 0,
                      "data-here": a ? `` : void 0,
                      children: [
                        (0, r.jsx)(`span`, { className: `ui-amm__stop-dot`, "aria-hidden": `true` }),
                        (0, r.jsx)(`span`, { dir: `auto`, children: n.label }),
                        a ? (0, r.jsx)(`span`, { className: `ui-amm__chip`, "data-state": `now`, children: `Now` }) : null,
                      ],
                    },
                    e,
                  );
                }),
              }),
            ],
          })
        : null,
    ],
  });
}
function T({ id: e, color: t, busy: i, at: a, path: o, n: c, dim: l, onArrive: u }) {
  let d = (0, n.useRef)(null),
    f = (0, n.useRef)(null),
    p = (0, n.useRef)(u);
  return (
    (p.current = u),
    (0, n.useLayoutEffect)(() => {
      let e = d.current,
        t = f.current;
      if (!e) return;
      if (!o || !t || window.matchMedia(`(prefers-reduced-motion: reduce)`).matches) {
        ((e.style.transform = `translate(${a[0]}px, ${a[1]}px) translate(-50%, -50%)`), o && p.current());
        return;
      }
      let n = t.getTotalLength(),
        r = performance.now(),
        i = 0,
        s = (e) => (e < 0.5 ? 4 * e * e * e : 1 - (-2 * e + 2) ** 3 / 2),
        c = (a) => {
          let o = Math.min(1, (a - r) / C),
            l = t.getPointAtLength(n * s(o));
          ((e.style.transform = `translate(${l.x}px, ${l.y}px) translate(-50%, -50%)`),
            o < 1 ? (i = requestAnimationFrame(c)) : p.current());
        };
      return ((i = requestAnimationFrame(c)), () => cancelAnimationFrame(i));
    }, [o, c, a[0], a[1]]),
    (0, r.jsxs)(r.Fragment, {
      children: [
        o ? (0, r.jsx)(`svg`, { className: `ui-amm__probe`, "aria-hidden": `true`, children: (0, r.jsx)(`path`, { ref: f, d: o }) }) : null,
        (0, r.jsx)(`span`, {
          ref: d,
          className: `ui-amm__train`,
          "data-dim": l ? `` : void 0,
          style: { "--ui-amm-c": t },
          "aria-hidden": `true`,
          children: (0, r.jsx)(s, { id: e, color: t, busy: i }),
        }),
      ],
    })
  );
}

var D = () =>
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
      style: { color: `var(--ui-amm-strong, #000)` },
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
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `currentColor`,
      "aria-hidden": `true`,
      style: { color: `var(--ui-amm-strong, #000)` },
      children: (0, r.jsx)(`path`, {
        d: `M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z`,
      }),
    }),
  j = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `currentColor`,
      "aria-hidden": `true`,
      style: { color: `var(--ui-amm-strong, #181717)` },
      children: (0, r.jsx)(`path`, {
        d: `M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12`,
      }),
    }),
  M = () =>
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
  N = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `#5E6AD2`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `M2.886 4.18A11.982 11.982 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556c-.524.33-1.075.62-1.65.866L.951 7.277c.247-.575.537-1.126.866-1.65ZM.322 9.163l14.515 14.515c-.71.172-1.443.282-2.195.322L0 11.358a12 12 0 0 1 .322-2.195Zm-.17 4.862 9.823 9.824a12.02 12.02 0 0 1-9.824-9.824Z`,
      }),
    }),
  P = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `currentColor`,
      "aria-hidden": `true`,
      style: { color: `var(--ui-amm-strong, #000)` },
      children: (0, r.jsx)(`path`, { d: `M12 3.5 22 20.5H2z` }),
    }),
  F = [
    {
      id: `question`,
      label: `Question`,
      col: 0,
      row: 0,
      labelSide: `above`,
      detail: `Why do invoice totals sometimes differ by a cent?`,
      tools: [{ name: `Linear – BIL-482`, logo: (0, r.jsx)(N, {}) }],
    },
    {
      id: `search`,
      label: `Search`,
      col: 1,
      row: 0,
      labelSide: `above`,
      tools: [
        { name: `GitHub – search_code`, logo: (0, r.jsx)(j, {}) },
        { name: `Slack – #billing`, logo: (0, r.jsx)(M, {}) },
      ],
    },
    {
      id: `docs`,
      label: `Read docs`,
      col: 2,
      row: 0,
      labelSide: `above`,
      tools: [{ name: `Notion – billing rules`, logo: (0, r.jsx)(A, {}) }],
    },
    {
      id: `brief`,
      label: `Brief`,
      col: 0,
      row: 2,
      detail: `Ship v2.4 – the invoice rounding fix and its changelog.`,
      tools: [{ name: `Linear – BIL-482`, logo: (0, r.jsx)(N, {}) }],
    },
    {
      id: `split`,
      label: `Split work`,
      col: 1,
      row: 2,
      detail: `Planner hands the fix to Coder and the notes to Writer.`,
      tools: [{ name: `Linear – two sub-issues`, logo: (0, r.jsx)(N, {}) }],
    },
    {
      id: `branch`,
      label: `Branch`,
      col: 2,
      row: 1,
      labelSide: `above`,
      tools: [{ name: `GitHub – fix/invoice-rounding`, logo: (0, r.jsx)(j, {}) }],
    },
    {
      id: `code`,
      label: `Write fix`,
      col: 3,
      row: 1,
      labelSide: `above`,
      detail: `Researcher's findings come in here – rounds once per invoice instead of per line.`,
      tools: [{ name: `GitHub – 3 files`, logo: (0, r.jsx)(j, {}) }],
    },
    {
      id: `tests`,
      label: `Tests`,
      col: 4,
      row: 1,
      labelSide: `above`,
      tools: [{ name: `GitHub Actions – 214 passed`, logo: (0, r.jsx)(j, {}) }],
    },
    {
      id: `track`,
      label: `Track`,
      col: 3,
      row: 2,
      detail: `Planner watches every line and keeps Linear up to date.`,
      tools: [
        { name: `Linear`, logo: (0, r.jsx)(N, {}) },
        { name: `Slack – #release`, logo: (0, r.jsx)(M, {}) },
      ],
    },
    { id: `notes`, label: `Draft notes`, col: 2, row: 3, tools: [{ name: `Notion – changelog draft`, logo: (0, r.jsx)(A, {}) }] },
    { id: `shots`, label: `Screenshots`, col: 3, row: 3, tools: [{ name: `Notion – 2 images`, logo: (0, r.jsx)(A, {}) }] },
    { id: `proof`, label: `Proofread`, col: 4, row: 3, detail: `Writer hands the help article over to Support here.` },
    { id: `help`, label: `Help article`, col: 5, row: 4, tools: [{ name: `Notion – help center`, logo: (0, r.jsx)(A, {}) }] },
    { id: `translate`, label: `Translate`, col: 6, row: 4, tools: [{ name: `Notion – DE, FR, JA`, logo: (0, r.jsx)(A, {}) }] },
    { id: `publish`, label: `Publish docs`, col: 7, row: 4, tools: [{ name: `Notion – published`, logo: (0, r.jsx)(A, {}) }] },
    {
      id: `review`,
      label: `Review`,
      col: 5,
      row: 2,
      detail: `Code and notes come together – one pull request, one changelog entry.`,
      tools: [
        { name: `GitHub – PR #482`, logo: (0, r.jsx)(j, {}) },
        { name: `Notion`, logo: (0, r.jsx)(A, {}) },
      ],
    },
    { id: `e2e`, label: `E2E tests`, col: 7, row: 3, tools: [{ name: `GitHub Actions – checkout flow`, logo: (0, r.jsx)(j, {}) }] },
    { id: `load`, label: `Load test`, col: 8, row: 3, tools: [{ name: `Vercel – preview`, logo: (0, r.jsx)(P, {}) }] },
    { id: `staging`, label: `Staging`, col: 6, row: 2, tools: [{ name: `Vercel – preview`, logo: (0, r.jsx)(P, {}) }] },
    {
      id: `signoff`,
      label: `Sign-off`,
      col: 8,
      row: 2,
      detail: `QA's results and your OK before it goes to production.`,
      tools: [{ name: `Slack – asks you in a DM`, logo: (0, r.jsx)(M, {}) }],
    },
    {
      id: `prod`,
      label: `Production`,
      col: 9,
      row: 1,
      labelSide: `above`,
      tools: [{ name: `Vercel – production`, logo: (0, r.jsx)(P, {}) }],
    },
  ],
  I = [
    {
      id: `planner`,
      name: `Planner`,
      model: `Claude Opus 5.5`,
      logo: (0, r.jsx)(D, {}),
      stations: [`brief`, `split`, `track`, `review`, `staging`, `signoff`, `prod`],
    },
    {
      id: `coder`,
      name: `Coder`,
      model: `GPT-5.5 Codex`,
      logo: (0, r.jsx)(O, {}),
      stations: [`split`, `branch`, `code`, `tests`, `review`],
    },
    {
      id: `writer`,
      name: `Writer`,
      model: `Gemini 3 Pro`,
      logo: (0, r.jsx)(k, {}),
      stations: [`split`, `notes`, `shots`, `proof`, `review`],
    },
    {
      id: `research`,
      name: `Researcher`,
      model: `Claude Sonnet 5.5`,
      logo: (0, r.jsx)(D, {}),
      stations: [`question`, `search`, `docs`, `code`],
    },
    { id: `qa`, name: `QA`, model: `GPT-5.5`, logo: (0, r.jsx)(O, {}), stations: [`review`, `e2e`, `load`, `signoff`] },
    {
      id: `support`,
      name: `Support`,
      model: `Gemini 3 Flash`,
      logo: (0, r.jsx)(k, {}),
      stations: [`proof`, `help`, `translate`, `publish`],
    },
  ],
  L = [
    [`brief`, ``, ``, `question`, ``, ``],
    [`split`, ``, ``, `search`, ``, ``],
    [`track`, `branch`, `notes`, `docs`, ``, ``],
    [`track`, `code`, `shots`, `code!`, ``, ``],
    [`track`, `tests`, `proof`, `code!`, ``, ``],
    [`track`, `review!`, `proof`, `code!`, ``, `help`],
    [`track`, `review!`, `review!`, `code!`, ``, `translate`],
    [`review`, `review!`, `review!`, `code!`, `e2e`, `publish!`],
    [`staging`, `review!`, `review!`, `code!`, `load`, `publish!`],
    [`signoff`, `review!`, `review!`, `code!`, `signoff!`, `publish!`],
    [`prod!`, `review!`, `review!`, `code!`, `signoff!`, `publish!`],
  ],
  R = [1800, 1700, 2e3, 1800, 1800, 1800, 1800, 1900, 1900, 4200, 4200],
  z = {
    question: `2s`,
    search: `18s`,
    docs: `34s`,
    brief: `4s`,
    split: `12s`,
    branch: `2s`,
    code: `2m 40s`,
    tests: `1m 12s`,
    track: `6m 10s`,
    notes: `38s`,
    shots: `21s`,
    proof: `9s`,
    help: `1m 30s`,
    translate: `52s`,
    publish: `6s`,
    review: `1m 05s`,
    e2e: `2m 18s`,
    load: `1m 40s`,
    staging: `48s`,
    signoff: `6s`,
    prod: `1m 02s`,
  };
function B() {
  let [e, t] = (0, n.useState)(0),
    [i, a] = (0, n.useState)(!1);
  (0, n.useEffect)(() => {
    let n = window.setTimeout(() => {
      e < L.length - 1
        ? t(e + 1)
        : (a(!0),
          window.setTimeout(() => {
            (t(0), a(!1));
          }, 420));
    }, R[e]);
    return () => window.clearTimeout(n);
  }, [e]);
  let o = I.map((t, n) => {
      let r = L[e][n],
        i = r.replace(`!`, ``) || t.stations[0];
      return { ...t, at: i, status: r === `` ? `idle` : r.endsWith(`!`) ? `done` : `running` };
    }),
    s = new Set(o.flatMap((e) => e.stations.slice(0, e.status === `done` ? e.stations.length : e.stations.indexOf(e.at)))),
    c = F.map((e) => ({
      ...e,
      status: e.id === `signoff` && o[0].at === `signoff` && o[0].status === `running` ? `waiting` : void 0,
      duration: s.has(e.id) ? z[e.id] : void 0,
    }));
  return (0, r.jsx)(`div`, {
    className: `amm-demo`,
    "data-fading": i ? `` : void 0,
    children: (0, r.jsx)(w, {
      title: `Ship v2.4`,
      lines: o,
      stations: c,
      onApprove: () => t((e) => (L[e][0] === `signoff` ? e + 1 : e)),
      onReject: () => t(0),
    }),
  });
}
export { w as AgentMetroMap, B as default };
