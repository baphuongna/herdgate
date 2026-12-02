// @ts-nocheck
"use client";
// Ported verbatim from the affectUI public preview bundle (https://www.affectui.com).
import "./index.css";
import * as React from "react";
import * as JSX from "react/jsx-runtime";
const e: any = () => React;
const t: any = () => JSX;
import { n, t as r } from "./demo-state";
var i = e(),
  a = t(),
  o = (e) => {
    let t = Math.max(0, Math.round(e / 1e3));
    if (t < 60) return `${t}s`;
    let n = Math.floor(t / 60);
    return n < 60 ? `${n}m ${String(t % 60).padStart(2, `0`)}s` : `${Math.floor(n / 60)}h ${String(n % 60).padStart(2, `0`)}m`;
  },
  s = (e) => typeof e == `number` && Number.isFinite(e),
  c = (e) => new Intl.NumberFormat(`en`).format(Math.max(0, Math.round(e))),
  l = (e) =>
    e >= 1e3 ? new Intl.NumberFormat(`en`, { notation: `compact`, maximumFractionDigits: e >= 1e4 ? 0 : 1 }).format(Math.max(0, e)) : c(e),
  u = (e) => e.id ?? `${e.from}->${e.to}`,
  d = { queued: `Queued`, running: `Running`, done: `Done`, failed: `Failed` },
  f = (e) => (/^\s*(✗|×|fail|err)/i.test(e) ? `bad` : /^\s*(✓|pass|ok\b)/i.test(e) ? `ok` : void 0),
  p = [0, 120, 240, 120, 240, 360, 240, 360, 480],
  m = (e) => {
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
  h = [`#a651f0`, `#3fb873`, `#f28a2e`, `#0190fe`, `#ee3e9e`, `#13b3a0`, `#e8b000`, `#14b3f0`];
function g({ id: e, busy: t, color: n }) {
  return (0, a.jsx)(`span`, {
    className: `ui-alp__mark`,
    "data-busy": t ? `` : void 0,
    "aria-hidden": `true`,
    style: n ? { "--ui-alp-mark": n } : void 0,
    children: m(e).map((e, t) => (0, a.jsx)(`i`, { "data-on": e ? `` : void 0, style: { animationDelay: `${p[t]}ms` } }, t)),
  });
}
var _ = () =>
    (0, a.jsx)(`svg`, {
      width: `12`,
      height: `12`,
      viewBox: `0 0 24 24`,
      fill: `none`,
      "aria-hidden": `true`,
      children: (0, a.jsx)(`path`, { d: `M18 6 6 18M6 6l12 12`, stroke: `currentColor`, strokeWidth: `2`, strokeLinecap: `round` }),
    }),
  v = () =>
    (0, a.jsx)(`svg`, {
      width: `12`,
      height: `12`,
      viewBox: `0 0 24 24`,
      fill: `none`,
      "aria-hidden": `true`,
      children: (0, a.jsx)(`path`, {
        d: `M5 12h14m-5-5 5 5-5 5`,
        stroke: `currentColor`,
        strokeWidth: `1.8`,
        strokeLinecap: `round`,
        strokeLinejoin: `round`,
      }),
    }),
  ee = ({ status: e }) =>
    e === `running`
      ? null
      : (0, a.jsx)(`svg`, {
          className: `ui-alp__icon`,
          "data-status": e,
          width: `12`,
          height: `12`,
          viewBox: `0 0 24 24`,
          fill: `none`,
          "aria-hidden": `true`,
          children:
            e === `queued`
              ? (0, a.jsx)(`circle`, { cx: `12`, cy: `12`, r: `9`, stroke: `currentColor`, strokeWidth: `2`, strokeDasharray: `3.5 3.2` })
              : (0, a.jsxs)(a.Fragment, {
                  children: [
                    (0, a.jsx)(`circle`, { cx: `12`, cy: `12`, r: `10`, fill: `currentColor` }),
                    (0, a.jsx)(`path`, {
                      d: e === `done` ? `M7.5 12.5l3 3 6-6.5` : `M9 9l6 6M15 9l-6 6`,
                      stroke: `var(--ui-alp-box)`,
                      strokeWidth: `2.4`,
                      strokeLinecap: `round`,
                      strokeLinejoin: `round`,
                    }),
                  ],
                }),
        }),
  y = 4,
  b = 46;
function te({ svg: e, lines: t, burst: n }) {
  let r = `ui-alp-sp` + (0, i.useId)().replace(/[^a-zA-Z0-9_-]/g, ``),
    o = (0, i.useRef)([]),
    s = (0, i.useRef)([]),
    c = (0, i.useRef)(t);
  c.current = t;
  let l = (0, i.useRef)(Array.from({ length: 5 }, () => ({ id: ``, start: 1 / 0, dur: 1e3 }))).current;
  return (
    (0, i.useEffect)(() => {
      n && (l[y] = { id: n.id, start: performance.now(), dur: 0 });
    }, [n, l]),
    (0, i.useEffect)(() => {
      if (window.matchMedia?.(`(prefers-reduced-motion: reduce)`).matches) return;
      let t = () => {
          let e = c.current,
            t = e.reduce((e, t) => e + t.w, 0),
            n = Math.random() * t;
          return e.find((e) => (n -= e.w) < 0)?.id ?? ``;
        },
        n = performance.now();
      l.forEach((e, t) => t < y && Object.assign(e, { id: ``, start: n + 400 + Math.random() * 2400 }));
      let r = 0,
        i = (n) => {
          (l.forEach((r, i) => {
            let a = o.current[i],
              c = s.current[i];
            if (!a || !c) return;
            if (n < r.start) return void (a.style.opacity = `0`);
            !r.id && i < y && (r.id = t());
            let l = r.id ? e.current?.querySelector(`[data-spark="${CSS.escape(r.id)}"]`) : null,
              u = l?.getTotalLength() ?? 0;
            if (!l || u < 4) {
              ((a.style.opacity = `0`), i < y ? Object.assign(r, { id: ``, start: n + 600 + Math.random() * 1200 }) : (r.start = 1 / 0));
              return;
            }
            r.dur ||= Math.max(700, Math.min(1500, u * 4));
            let d = (n - r.start) / r.dur;
            if (d >= 1) {
              ((a.style.opacity = `0`),
                i < y ? Object.assign(r, { id: ``, start: n + 500 + Math.random() * 2e3, dur: 0 }) : (r.start = 1 / 0));
              return;
            }
            let f = Math.min(b, u * 0.6),
              p = d * (u + f),
              m = Math.min(u, p),
              h = Math.max(0, Math.min(u, p - f));
            if (m - h < 0.5) return void (a.style.opacity = `0`);
            let g = Array.from({ length: 10 }, (e, t) => l.getPointAtLength(h + ((m - h) * t) / 9));
            a.setAttribute(`d`, `M` + g.map((e) => `${e.x.toFixed(1)} ${e.y.toFixed(1)}`).join(` L`));
            let _ = g[0],
              v = g[g.length - 1];
            (c.setAttribute(`x1`, _.x.toFixed(1)),
              c.setAttribute(`y1`, _.y.toFixed(1)),
              c.setAttribute(`x2`, v.x.toFixed(1)),
              c.setAttribute(`y2`, v.y.toFixed(1)),
              (a.style.opacity = String(Math.max(0, Math.min(1, d / 0.08, (1 - d) / 0.1)))));
          }),
            (r = requestAnimationFrame(i)));
        };
      return ((r = requestAnimationFrame(i)), () => cancelAnimationFrame(r));
    }, [e, l]),
    (0, a.jsxs)(`g`, {
      className: `ui-alp__sparks`,
      children: [
        (0, a.jsx)(`defs`, {
          children: l.map((e, t) =>
            (0, a.jsxs)(
              `linearGradient`,
              {
                id: `${r}-${t}`,
                gradientUnits: `userSpaceOnUse`,
                ref: (e) => void (s.current[t] = e),
                children: [
                  (0, a.jsx)(`stop`, { offset: `0`, style: { stopColor: `var(--ui-alp-spark)`, stopOpacity: 0 } }),
                  (0, a.jsx)(`stop`, { offset: `1`, style: { stopColor: `var(--ui-alp-spark)`, stopOpacity: 1 } }),
                ],
              },
              t,
            ),
          ),
        }),
        l.map((e, t) =>
          (0, a.jsx)(
            `path`,
            { className: `ui-alp__spark`, stroke: `url(#${r}-${t})`, ref: (e) => void (o.current[t] = e), style: { opacity: 0 } },
            t,
          ),
        ),
      ],
    })
  );
}
function x({ anchor: e, bounds: t, label: n, focusIn: r, wide: o, onClose: s, children: c }) {
  let l = (0, i.useRef)(null);
  return (
    (0, i.useEffect)(() => {
      r && l.current?.querySelector(`.ui-alp__card-close`)?.focus();
    }, [r]),
    (0, i.useLayoutEffect)(() => {
      let n = l.current;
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
          u = r.bottom + 8,
          d = `below`;
        (u + o > window.innerHeight - 8 && r.top - 8 - o > 8 && ((u = r.top - 8 - o), (d = `above`)),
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
    (0, i.useEffect)(() => {
      let t = (t) => {
          let n = t.target;
          l.current?.contains(n) || e.contains(n) || n.closest?.(`.ui-alp__step, .ui-alp__count, .ui-alp__art`) || s();
        },
        n = (e) => {
          e.key === `Escape` && s(!0);
        };
      return (
        document.addEventListener(`pointerdown`, t),
        document.addEventListener(`keydown`, n),
        () => {
          (document.removeEventListener(`pointerdown`, t), document.removeEventListener(`keydown`, n));
        }
      );
    }, [e, s]),
    (0, a.jsx)(`div`, {
      ref: l,
      popover: `manual`,
      role: `dialog`,
      "aria-label": n,
      className: `ui-alp__card`,
      "data-wide": o ? `` : void 0,
      children: c,
    })
  );
}
function S({ a: e, lines: t = 6 }) {
  return e.status === `pending`
    ? (0, a.jsx)(`span`, { className: `ui-alp__thumb`, "data-pending": ``, "aria-hidden": `true` })
    : e.kind === `log`
      ? (0, a.jsx)(`span`, {
          className: `ui-alp__thumb ui-alp__thumb--log`,
          "aria-hidden": `true`,
          children: (0, a.jsx)(`span`, {
            className: `ui-alp__log`,
            children: (e.lines ?? [])
              .slice(-t)
              .map((e, t) => (0, a.jsx)(`span`, { "data-tone": f(e), dir: `auto`, children: e || ` ` }, t)),
          }),
        })
      : (0, a.jsx)(`span`, {
          className: `ui-alp__thumb`,
          "aria-hidden": `true`,
          children: e.src ? (0, a.jsx)(`img`, { src: e.src, alt: ``, loading: `lazy` }) : e.preview,
        });
}
var C = 92,
  w = 18,
  T = 124,
  ne = 260,
  E = 26,
  re = 6,
  ie = 560;
function D({
  steps: e,
  loops: t = [],
  artifacts: n = [],
  title: r = `Agent loop`,
  subtitle: f,
  logo: p,
  iteration: m,
  onSelect: y,
  children: b,
  formatTime: D = o,
  className: oe,
}) {
  let O = (0, i.useRef)(null),
    k = (0, i.useRef)(null),
    [A, j] = (0, i.useState)(0);
  (0, i.useLayoutEffect)(() => {
    let e = k.current;
    if (!e) return;
    let t = new ResizeObserver(() => j(e.clientWidth - 12));
    return (t.observe(e), j(e.clientWidth - 12), () => t.disconnect());
  }, []);
  let M = (0, i.useMemo)(() => {
      let n = new Set(),
        r = e.filter((e) => !n.has(e.id) && n.add(e.id)),
        i = new Map(r.map((e, t) => [e.id, t])),
        a = new Set(),
        o = t
          .filter((e) => i.has(e.from) && i.has(e.to) && i.get(e.to) <= i.get(e.from) && !a.has(u(e)) && a.add(u(e)))
          .sort((e, t) => i.get(e.from) - i.get(e.to) - (i.get(t.from) - i.get(t.to)) || i.get(e.to) - i.get(t.to)),
        s = r.length,
        c = o.length,
        l = A || 900,
        d = l < ie,
        f,
        p,
        m,
        h,
        g;
      if (d) {
        let e = c ? 32 + (c - 1) * 22 + 22 : 0,
          t = Math.max(160, l - e);
        ((f = r.map((e, n) => ({ s: e, i: n, x: 0, y: n * 114, w: t }))),
          (p = t + e),
          (g = f.slice(1).map((e, t) => {
            let n = (f[t].y + C + e.y) / 2;
            return { i: t, head: `M24 ${n - 2.5}L28 ${n + 3}L32 ${n - 2.5}Z` };
          })),
          (h = o.map((e, n) => {
            let r = f[i.get(e.from)],
              a = f[i.get(e.to)],
              s = o.filter((t) => t.from === e.from),
              c = o.filter((t) => t.to === e.to),
              l = r.y + C / 2 + 12 + s.indexOf(e) * 9,
              d = a.y + C / 2 - 12 - c.indexOf(e) * 9,
              p = t + re,
              m = t + 26 + n * 22;
            return {
              l: e,
              id: u(e),
              from: r,
              to: a,
              d: `M${p} ${l}H${m - 5}Q${m} ${l} ${m} ${l - 5}V${d + 5}Q${m} ${d} ${m - 5} ${d}H${p + 6}`,
              head: `M${p + 6} ${d - 3.5}L${p} ${d}L${p + 6} ${d + 3.5}Z`,
              chip: [m, (l + d) / 2],
              room: 0,
            };
          })),
          (m = s ? s * C + (s - 1) * 22 : 0));
      } else {
        let e = s > 1 ? Math.max(14, Math.min(w, (l - s * T) / (s - 1))) : w,
          t = s ? Math.max(T, Math.min(ne, (l - (s - 1) * e) / s)) : 0;
        ((f = r.map((n, r) => ({ s: n, i: r, x: r * (t + e), y: 0, w: t }))),
          (p = s ? s * t + (s - 1) * e : 0),
          (g = f.slice(1).map((e, n) => {
            let r = (f[n].x + t + e.x) / 2,
              i = C / 2;
            return { i: n, head: `M${r - 2.5} 42L${r + 3} ${i}L${r - 2.5} 50Z` };
          })),
          (h = o.map((e, n) => {
            let r = f[i.get(e.from)],
              a = f[i.get(e.to)],
              s = o.filter((t) => t.from === e.from),
              c = o.filter((t) => t.to === e.to),
              l = r.x + t / 2 + 14 + s.indexOf(e) * 10,
              d = a.x + t / 2 - 14 - c.indexOf(e) * 10,
              p = 122 + n * E;
            return {
              l: e,
              id: u(e),
              from: r,
              to: a,
              d: `M${l} 98V${p - 5}Q${l} ${p} ${l - 5} ${p}H${d + 5}Q${d} ${p} ${d} ${p - 5}V104`,
              head: `M${d - 3.5} 104L${d} 98L${d + 3.5} 104Z`,
              chip: [(l + d) / 2, p],
              room: Math.max(0, l - d - 16),
            };
          })),
          (m = C + (c ? 30 + (c - 1) * E + 14 : 2)));
      }
      let _ = !d && A && p > A ? A / p : 1;
      return { boxes: f, arcs: h, links: g, width: p, height: m, fit: _, stacked: d };
    }, [e, t, A]),
    N = (0, i.useMemo)(() => {
      let e = new Map();
      return (
        M.boxes.forEach((t) => {
          let n = M.arcs.reduce((e, n) => e + (n.to.i <= t.i && t.i <= n.from.i ? Math.max(0, n.l.count) : 0), 0);
          e.set(t.s.id, t.s.status === `queued` ? n : 1 + n);
        }),
        e
      );
    }, [M]),
    P = (0, i.useRef)(null),
    F = M.boxes.find((e) => e.s.status === `running`),
    se = (0, i.useMemo)(() => [...M.arcs.filter((e) => e.l.count > 0).map((e) => ({ id: e.id, w: 1 }))], [M]),
    ce = (0, i.useRef)(F?.i),
    I = (0, i.useRef)(new Map(M.arcs.map((e) => [e.id, e.l.count]))),
    [le, ue] = (0, i.useState)(null);
  (0, i.useEffect)(() => {
    let e = I.current,
      t = M.arcs.find((t) => (e.get(t.id) ?? t.l.count) < t.l.count);
    (t && ue((e) => ({ id: t.id, n: (e?.n ?? 0) + 1 })), (ce.current = F?.i), (I.current = new Map(M.arcs.map((e) => [e.id, e.l.count]))));
  }, [M.arcs, F]);
  let [L, R] = (0, i.useState)(null),
    [z, B] = (0, i.useState)(null),
    V = (0, i.useCallback)(
      (e) => {
        B((t) => (e && t && requestAnimationFrame(() => t.el.focus()), t && y?.(null), null));
      },
      [y],
    ),
    H = z?.kind === `step` ? z.id : L?.step,
    U = z?.kind === `loop` ? M.arcs.find((e) => e.id === z.id) : L?.loop ? M.arcs.find((e) => e.id === L.loop) : void 0,
    W = (e) => (H ? e.l.from === H || e.l.to === H : U ? e === U : !1),
    de = (e) => (U ? e.s.id !== U.l.from && e.s.id !== U.l.to : !1),
    fe = !!(H || U),
    G = M.boxes.find((e) => e.s.status === `failed`),
    K = M.boxes.length,
    pe = K > 0 && M.boxes.every((e) => e.s.status === `done`),
    q = G ? `failed` : F ? `active` : pe ? `done` : M.boxes.some((e) => e.s.status === `done`) ? `paused` : `idle`,
    me = { failed: `Failed · ${G?.s.label}`, active: `Running · ${F?.s.label}`, done: `Done`, paused: `Paused`, idle: `Not started` }[q],
    he = M.arcs.reduce((e, t) => e + Math.max(0, t.l.count), 0),
    ge = s(m) ? Math.max(1, Math.round(m)) : 1 + he,
    J = M.boxes.reduce((e, t) => e + (s(t.s.time) ? Math.max(0, t.s.time) : 0), 0),
    _e = M.boxes.reduce((e, t) => e + (s(t.s.tokens) ? Math.max(0, t.s.tokens) : 0), 0),
    Y = (e) => M.boxes.find((t) => t.s.id === e)?.s.label,
    ve = (0, i.useRef)([]),
    ye = (e, t) => {
      let n = { ArrowRight: t + 1, ArrowDown: t + 1, ArrowLeft: t - 1, ArrowUp: t - 1, Home: 0, End: K - 1 }[e.key];
      n !== void 0 && (e.preventDefault(), ve.current[Math.max(0, Math.min(K - 1, n))]?.focus());
    },
    X = z?.kind === `step` ? M.boxes.find((e) => e.s.id === z.id) : void 0,
    Z = z?.kind === `loop` ? M.arcs.find((e) => e.id === z.id) : void 0,
    Q = z?.kind === `art` ? n.find((e) => e.id === z.id) : void 0,
    $ = (e, t, n, r, i) => {
      let a = z?.kind === e && z.id === t;
      (B(a ? null : { kind: e, id: t, el: n, kb: r }), y?.(a ? null : i));
    };
  return (0, a.jsxs)(`section`, {
    ref: O,
    className: [`ui-alp`, oe].filter(Boolean).join(` `),
    "aria-label": r,
    children: [
      (0, a.jsxs)(`div`, {
        className: `ui-alp__head`,
        children: [
          (0, a.jsxs)(`span`, {
            className: `ui-alp__title`,
            children: [
              (0, a.jsx)(`b`, { dir: `auto`, children: r }),
              f
                ? (0, a.jsxs)(`span`, {
                    className: `ui-alp__sub`,
                    dir: `auto`,
                    children: [
                      p ? (0, a.jsx)(`span`, { className: `ui-alp__tile`, "aria-hidden": `true`, children: p }) : null,
                      (0, a.jsx)(`span`, { children: f }),
                    ],
                  })
                : null,
            ],
          }),
          K
            ? (0, a.jsxs)(`span`, {
                className: `ui-alp__sum`,
                children: [
                  (0, a.jsxs)(`span`, {
                    className: `ui-alp__nums`,
                    children: [
                      (0, a.jsxs)(`span`, { children: [`Iteration `, c(ge)] }),
                      J ? (0, a.jsx)(`span`, { children: D(J) }) : null,
                      _e ? (0, a.jsxs)(`span`, { children: [l(_e), ` tokens`] }) : null,
                    ],
                  }),
                  (0, a.jsxs)(`span`, {
                    className: `ui-alp__badge`,
                    "data-state": q,
                    role: `status`,
                    children: [q === `active` ? (0, a.jsx)(`span`, { className: `ui-alp__pulse`, "aria-hidden": `true` }) : null, me],
                  }),
                ],
              })
            : null,
        ],
      }),
      (0, a.jsx)(`div`, {
        ref: k,
        className: `ui-alp__track`,
        children: K
          ? (0, a.jsxs)(`div`, {
              className: `ui-alp__canvas`,
              "data-stacked": M.stacked ? `` : void 0,
              "data-focus": fe ? `` : void 0,
              style: { width: M.width, height: M.height, zoom: M.fit < 1 ? M.fit : void 0 },
              children: [
                (0, a.jsxs)(`svg`, {
                  ref: P,
                  className: `ui-alp__lines`,
                  width: M.width,
                  height: M.height,
                  viewBox: `0 0 ${M.width} ${M.height}`,
                  "aria-hidden": `true`,
                  children: [
                    M.links.map((e) => {
                      let t = M.boxes[e.i + 1].s.status !== `queued`;
                      return (0, a.jsx)(
                        `g`,
                        {
                          className: `ui-alp__link`,
                          "data-state": t ? `done` : `never`,
                          style: { "--ui-alp-i": e.i },
                          children: (0, a.jsx)(`path`, { className: `ui-alp__head`, d: e.head }),
                        },
                        `l${e.i}`,
                      );
                    }),
                    M.arcs.map((e, t) =>
                      (0, a.jsxs)(
                        `g`,
                        {
                          className: `ui-alp__arc`,
                          "data-state": e.l.count > 0 ? `done` : `never`,
                          "data-lit": W(e) ? `` : void 0,
                          style: { "--ui-alp-i": t + M.links.length },
                          children: [
                            (0, a.jsx)(`path`, { d: e.d, pathLength: 1, "data-spark": e.id }),
                            (0, a.jsx)(`path`, { className: `ui-alp__head`, d: e.head }),
                          ],
                        },
                        e.id,
                      ),
                    ),
                    (0, a.jsx)(te, { svg: P, lines: se, burst: le }),
                  ],
                }),
                M.boxes.map((e) => {
                  let t = e.s,
                    n = N.get(t.id) ?? 0,
                    r = z?.kind === `step` && z.id === t.id,
                    i = s(t.tokens) ? `${l(t.tokens)} tokens` : ``,
                    o = s(t.progress) ? Math.max(0, Math.min(1, t.progress)) : void 0;
                  return (0, a.jsxs)(
                    `button`,
                    {
                      ref: (t) => void (ve.current[e.i] = t),
                      type: `button`,
                      className: `ui-alp__step`,
                      "data-status": t.status,
                      "data-dim": de(e) ? `` : void 0,
                      style: { left: e.x, top: e.y, width: e.w, "--ui-alp-i": e.i },
                      "aria-expanded": r,
                      "aria-label": `${t.label}, step ${e.i + 1} of ${K}: ${d[t.status]}${t.model ? `, ${t.model}` : ``}${t.summary ? `. ${t.summary}` : ``}${s(t.time) ? `. ${D(t.time)}` : ``}${i ? `, ${i}` : ``}${n > 1 ? `, ran ${c(n)} times` : ``}${t.tools?.length ? `. Tools: ${t.tools.map((e) => e.name).join(`, `)}` : ``}`,
                      onPointerEnter: () => R({ step: t.id }),
                      onPointerLeave: () => R(null),
                      onFocus: () => R({ step: t.id }),
                      onBlur: () => R(null),
                      onKeyDown: (t) => ye(t, e.i),
                      onClick: (e) => $(`step`, t.id, e.currentTarget, e.detail === 0, { step: t }),
                      children: [
                        (0, a.jsxs)(`span`, {
                          className: `ui-alp__step-top`,
                          children: [
                            (0, a.jsx)(g, {
                              id: t.agent?.id ?? t.id,
                              busy: t.status === `running`,
                              color: t.agent?.color ?? (K > 1 ? h[e.i % h.length] : void 0),
                            }),
                            (0, a.jsx)(`span`, { className: `ui-alp__step-name`, dir: `auto`, children: t.label }),
                            t.model || t.logo
                              ? (0, a.jsxs)(`span`, {
                                  className: `ui-alp__step-model`,
                                  dir: `auto`,
                                  title: t.model,
                                  children: [
                                    t.logo
                                      ? (0, a.jsx)(`span`, { className: `ui-alp__tile`, "aria-hidden": `true`, children: t.logo })
                                      : null,
                                    t.model ? (0, a.jsx)(`span`, { children: t.model }) : null,
                                  ],
                                })
                              : null,
                            (0, a.jsx)(ee, { status: t.status }),
                          ],
                        }),
                        (0, a.jsx)(`span`, {
                          className: `ui-alp__step-sum`,
                          dir: `auto`,
                          children: t.summary ?? (t.status === `queued` ? `Waiting for its turn` : `\xA0`),
                        }),
                        (0, a.jsxs)(`span`, {
                          className: `ui-alp__step-meta`,
                          children: [
                            (0, a.jsx)(`span`, { children: i || `–` }),
                            t.tools?.length
                              ? (0, a.jsxs)(`span`, {
                                  className: `ui-alp__tiles`,
                                  "aria-hidden": `true`,
                                  children: [
                                    t.tools
                                      .slice(0, t.tools.length > 3 ? 2 : 3)
                                      .map((e, t) =>
                                        (0, a.jsx)(
                                          `span`,
                                          {
                                            className: `ui-alp__tile`,
                                            title: e.name,
                                            children: e.logo ?? (0, a.jsx)(`b`, { children: Array.from(e.name)[0]?.toUpperCase() }),
                                          },
                                          t,
                                        ),
                                      ),
                                    t.tools.length > 3
                                      ? (0, a.jsxs)(`span`, {
                                          className: `ui-alp__tile ui-alp__tile--more`,
                                          children: [`+`, t.tools.length - 2],
                                        })
                                      : null,
                                  ],
                                })
                              : null,
                          ],
                        }),
                        t.status === `running`
                          ? (0, a.jsx)(`span`, {
                              className: `ui-alp__bar`,
                              "data-sweep": o === void 0 ? `` : void 0,
                              "aria-hidden": `true`,
                              children: (0, a.jsx)(`i`, { style: { width: o === void 0 ? void 0 : `${Math.max(4, o * 100)}%` } }),
                            })
                          : null,
                      ],
                    },
                    t.id,
                  );
                }),
                M.arcs.map((e) => {
                  let t = Math.max(0, e.l.count),
                    n = z?.kind === `loop` && z.id === e.id,
                    r = e.l.label && !M.stacked && e.room > 70;
                  return (0, a.jsxs)(
                    `button`,
                    {
                      type: `button`,
                      className: `ui-alp__count`,
                      "data-never": t ? void 0 : ``,
                      "data-lit": W(e) ? `` : void 0,
                      style: { left: e.chip[0], top: e.chip[1], maxWidth: r ? e.room : void 0 },
                      "aria-expanded": n,
                      "aria-label": `${e.l.label ? `${e.l.label}: ` : ``}${e.from.s.label} back to ${e.to.s.label}, ${t ? `${c(t)} ${t === 1 ? `time` : `times`}` : `never`}`,
                      onPointerEnter: () => R({ loop: e.id }),
                      onPointerLeave: () => R(null),
                      onFocus: () => R({ loop: e.id }),
                      onBlur: () => R(null),
                      onClick: (t) => $(`loop`, e.id, t.currentTarget, t.detail === 0, { loop: e.l }),
                      children: [
                        r ? (0, a.jsx)(`span`, { className: `ui-alp__count-label`, dir: `auto`, children: e.l.label }) : null,
                        (0, a.jsxs)(`span`, { className: `ui-alp__count-n`, children: [c(t), `×`] }, t),
                      ],
                    },
                    e.id,
                  );
                }),
              ],
            })
          : (0, a.jsx)(`p`, { className: `ui-alp__empty`, children: `No steps yet` }),
      }),
      n.length
        ? (0, a.jsxs)(`div`, {
            className: `ui-alp__arts`,
            children: [
              (0, a.jsxs)(`p`, {
                className: `ui-alp__arts-head`,
                children: [(0, a.jsx)(`span`, { children: `Artifacts` }), (0, a.jsx)(`span`, { children: c(n.length) })],
              }),
              (0, a.jsx)(`ul`, {
                className: `ui-alp__arts-grid`,
                children: n.map((e, t) => {
                  let n = Y(e.step),
                    r = H ? e.step !== H : U ? e.step !== U.l.from && e.step !== U.l.to : !1,
                    i = z?.kind === `art` && z.id === e.id;
                  return (0, a.jsx)(
                    `li`,
                    {
                      style: { "--ui-alp-i": t },
                      children: (0, a.jsxs)(`button`, {
                        type: `button`,
                        className: `ui-alp__art`,
                        "data-dim": r ? `` : void 0,
                        "data-status": e.status,
                        "aria-expanded": i,
                        "aria-label": `${e.title}${n ? `, from ${n}` : ``}${e.status === `pending` ? `, pending` : e.status ? `, ${e.status === `pass` ? `passed` : `failed`}` : ``}`,
                        onClick: (t) => $(`art`, e.id, t.currentTarget, t.detail === 0, { artifact: e }),
                        children: [
                          (0, a.jsxs)(`span`, {
                            className: `ui-alp__art-pic`,
                            children: [
                              (0, a.jsx)(S, { a: e, lines: 4 }),
                              e.status && e.status !== `pending`
                                ? (0, a.jsx)(`span`, {
                                    className: `ui-alp__status ui-alp__art-badge`,
                                    "data-status": e.status === `pass` ? `done` : `failed`,
                                    children: e.status === `pass` ? `Pass` : `Fail`,
                                  })
                                : null,
                            ],
                          }),
                          (0, a.jsxs)(`span`, {
                            className: `ui-alp__art-foot`,
                            children: [
                              e.logo ? (0, a.jsx)(`span`, { className: `ui-alp__tile`, "aria-hidden": `true`, children: e.logo }) : null,
                              (0, a.jsx)(`span`, { className: `ui-alp__art-title`, dir: `auto`, children: e.title }),
                            ],
                          }),
                          (0, a.jsxs)(`span`, {
                            className: `ui-alp__art-step`,
                            dir: `auto`,
                            children: [e.status === `pending` ? `Pending` : e.kind === `log` ? `Log` : `Screenshot`, n ? ` · ${n}` : ``],
                          }),
                        ],
                      }),
                    },
                    e.id,
                  );
                }),
              }),
            ],
          })
        : null,
      b ? (0, a.jsx)(`div`, { className: `ui-alp__slot`, children: b }) : null,
      X && z
        ? (0, a.jsxs)(x, {
            anchor: z.el,
            bounds: O,
            label: X.s.label,
            focusIn: z.kb,
            onClose: V,
            children: [
              (0, a.jsxs)(`div`, {
                className: `ui-alp__card-top`,
                children: [
                  (0, a.jsx)(`span`, { className: `ui-alp__status`, "data-status": X.s.status, children: d[X.s.status] }),
                  (0, a.jsxs)(`span`, { className: `ui-alp__card-muted`, children: [`Step `, X.i + 1, ` of `, K] }),
                  (0, a.jsx)(`button`, {
                    type: `button`,
                    className: `ui-alp__card-close`,
                    "aria-label": `Close`,
                    onClick: () => V(!0),
                    children: (0, a.jsx)(_, {}),
                  }),
                ],
              }),
              (0, a.jsx)(`p`, { className: `ui-alp__card-title`, dir: `auto`, children: X.s.label }),
              X.s.model || X.s.agent?.name
                ? (0, a.jsxs)(`p`, {
                    className: `ui-alp__card-who`,
                    dir: `auto`,
                    children: [
                      (0, a.jsx)(g, {
                        id: X.s.agent?.id ?? X.s.id,
                        busy: X.s.status === `running`,
                        color: X.s.agent?.color ?? (K > 1 ? h[X.i % h.length] : void 0),
                      }),
                      X.s.agent?.name && X.s.agent.name !== X.s.label ? (0, a.jsx)(`span`, { children: X.s.agent.name }) : null,
                      X.s.logo ? (0, a.jsx)(`span`, { className: `ui-alp__tile`, "aria-hidden": `true`, children: X.s.logo }) : null,
                      X.s.model ? (0, a.jsx)(`span`, { className: `ui-alp__card-muted`, children: X.s.model }) : null,
                    ],
                  })
                : null,
              X.s.summary ? (0, a.jsx)(`p`, { className: `ui-alp__card-text`, dir: `auto`, children: X.s.summary }) : null,
              X.s.tools?.length
                ? (0, a.jsx)(`ul`, {
                    className: `ui-alp__card-tools`,
                    "aria-label": `Tools`,
                    children: X.s.tools.map((e, t) =>
                      (0, a.jsxs)(
                        `li`,
                        {
                          children: [
                            (0, a.jsx)(`span`, {
                              className: `ui-alp__tile`,
                              "aria-hidden": `true`,
                              children: e.logo ?? (0, a.jsx)(`b`, { children: Array.from(e.name)[0]?.toUpperCase() }),
                            }),
                            (0, a.jsx)(`span`, { dir: `auto`, children: e.name }),
                          ],
                        },
                        t,
                      ),
                    ),
                  })
                : null,
              (0, a.jsxs)(`dl`, {
                className: `ui-alp__card-stats`,
                children: [
                  (0, a.jsxs)(`div`, {
                    children: [(0, a.jsx)(`dt`, { children: `Time` }), (0, a.jsx)(`dd`, { children: s(X.s.time) ? D(X.s.time) : `–` })],
                  }),
                  (0, a.jsxs)(`div`, {
                    children: [
                      (0, a.jsx)(`dt`, { children: `Tokens` }),
                      (0, a.jsx)(`dd`, { children: s(X.s.tokens) ? c(X.s.tokens) : `–` }),
                    ],
                  }),
                  (0, a.jsxs)(`div`, {
                    children: [
                      (0, a.jsx)(`dt`, { children: `Ran` }),
                      (0, a.jsx)(`dd`, { children: (N.get(X.s.id) ?? 0) ? `${c(N.get(X.s.id))}×` : `Not yet` }),
                    ],
                  }),
                ],
              }),
              M.arcs.some((e) => e.l.from === X.s.id || e.l.to === X.s.id)
                ? (0, a.jsx)(`ul`, {
                    className: `ui-alp__card-list`,
                    "aria-label": `Loops`,
                    children: M.arcs
                      .filter((e) => e.l.from === X.s.id || e.l.to === X.s.id)
                      .map((e) =>
                        (0, a.jsxs)(
                          `li`,
                          {
                            children: [
                              (0, a.jsx)(`span`, { dir: `auto`, children: e.from.s.label }),
                              (0, a.jsx)(v, {}),
                              (0, a.jsx)(`span`, { dir: `auto`, children: e.to.s.label }),
                              (0, a.jsxs)(`span`, { className: `ui-alp__card-n`, children: [c(e.l.count), `×`] }),
                            ],
                          },
                          e.id,
                        ),
                      ),
                  })
                : null,
            ],
          })
        : null,
      Z && z
        ? (0, a.jsxs)(x, {
            anchor: z.el,
            bounds: O,
            label: Z.l.label ?? `${Z.from.s.label} back to ${Z.to.s.label}`,
            focusIn: z.kb,
            onClose: V,
            children: [
              (0, a.jsxs)(`div`, {
                className: `ui-alp__card-top`,
                children: [
                  (0, a.jsx)(`span`, { className: `ui-alp__chip`, children: Z.from === Z.to ? `Retry` : `Went back` }),
                  (0, a.jsx)(`span`, { className: `ui-alp__card-muted`, children: Z.l.count > 0 ? `${c(Z.l.count)}×` : `Never` }),
                  (0, a.jsx)(`button`, {
                    type: `button`,
                    className: `ui-alp__card-close`,
                    "aria-label": `Close`,
                    onClick: () => V(!0),
                    children: (0, a.jsx)(_, {}),
                  }),
                ],
              }),
              Z.l.label ? (0, a.jsx)(`p`, { className: `ui-alp__card-title`, dir: `auto`, children: Z.l.label }) : null,
              (0, a.jsxs)(`p`, {
                className: `ui-alp__card-route`,
                children: [
                  (0, a.jsx)(`span`, { dir: `auto`, children: Z.from.s.label }),
                  (0, a.jsx)(v, {}),
                  (0, a.jsx)(`span`, { dir: `auto`, children: Z.to.s.label }),
                ],
              }),
              Z.l.reasons?.length
                ? (0, a.jsx)(`ol`, {
                    className: `ui-alp__card-reasons`,
                    children: Z.l.reasons.map((e, t) =>
                      (0, a.jsxs)(
                        `li`,
                        {
                          children: [
                            (0, a.jsxs)(`span`, { className: `ui-alp__card-n`, children: [`#`, t + 1] }),
                            (0, a.jsx)(`span`, { dir: `auto`, children: e }),
                          ],
                        },
                        t,
                      ),
                    ),
                  })
                : null,
            ],
          })
        : null,
      Q && z
        ? (0, a.jsxs)(x, {
            anchor: z.el,
            bounds: O,
            label: Q.title,
            focusIn: z.kb,
            onClose: V,
            wide: !0,
            children: [
              (0, a.jsxs)(`div`, {
                className: `ui-alp__card-top`,
                children: [
                  (0, a.jsx)(`span`, { className: `ui-alp__chip`, children: Q.kind === `log` ? `Log` : `Screenshot` }),
                  Q.status && Q.status !== `pending`
                    ? (0, a.jsx)(`span`, {
                        className: `ui-alp__status`,
                        "data-status": Q.status === `pass` ? `done` : `failed`,
                        children: Q.status === `pass` ? `Pass` : `Fail`,
                      })
                    : null,
                  (0, a.jsx)(`button`, {
                    type: `button`,
                    className: `ui-alp__card-close`,
                    "aria-label": `Close`,
                    onClick: () => V(!0),
                    children: (0, a.jsx)(_, {}),
                  }),
                ],
              }),
              (0, a.jsx)(`p`, { className: `ui-alp__card-title`, dir: `auto`, children: Q.title }),
              Q.meta || Y(Q.step)
                ? (0, a.jsx)(`p`, {
                    className: `ui-alp__card-muted`,
                    dir: `auto`,
                    children: [Y(Q.step), Q.meta].filter(Boolean).join(` · `),
                  })
                : null,
              (0, a.jsx)(S, { a: Q, lines: 14 }),
            ],
          })
        : null,
    ],
  });
}

function oe() {
  let { steps: e, loops: t, artifacts: i, fading: o } = r();
  return (0, a.jsx)(`div`, {
    className: `alp-demo`,
    "data-fading": o ? `` : void 0,
    children: (0, a.jsx)(D, {
      title: `Dev loop`,
      subtitle: `shop · feat/coupons`,
      logo: (0, a.jsx)(n, {}),
      steps: e,
      loops: t,
      artifacts: i,
    }),
  });
}
export { D as AgentLoop, oe as default };
