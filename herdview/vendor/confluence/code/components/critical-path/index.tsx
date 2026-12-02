// @ts-nocheck
"use client";
// Reconstructed from the public affectUI demo bundle for critical-path.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

const n = React,
  r = JSXRuntime,
  i = 36,
  a = 28,
  o = 36,
  s = 22,
  c = 6,
  l = 560,
  u = 46,
  d = 170,
  f = 45,
  p = 100,
  m = { llm: `LLM call`, tool: `Tool call`, agent: `Agent step` },
  h = [
    `rgba(166, 81, 240, 0.85)`,
    `rgba(20, 160, 150, 0.85)`,
    `rgba(238, 62, 158, 0.8)`,
    `rgba(222, 135, 20, 0.88)`,
    `rgba(94, 106, 210, 0.85)`,
    `rgba(95, 190, 120, 0.9)`,
  ],
  g = [
    0.5, 1, 2, 5, 10, 15, 20, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200,
    10800, 21600, 43200, 86400,
  ],
  _ = (e, t = 0) =>
    typeof e == `number` && Number.isFinite(e) ? Math.max(t, e) : t,
  v = (e) => e.toFixed(1).replace(/\.0$/, ``),
  ee = (e) => {
    let t = Math.max(0, e) / 1e3;
    if (t < 59.95) return `${v(t)} s`;
    let n = Math.round(t),
      r = Math.floor(n / 60);
    if (r < 60) return `${r}m ${String(n % 60).padStart(2, `0`)}s`;
    let i = Math.floor(r / 60);
    if (i < 24) return `${i}h ${String(r % 60).padStart(2, `0`)}m`;
    let a = Math.floor(i / 24);
    return a < 1e3 ? `${a}d ${i % 24}h` : `${a.toLocaleString(`en-US`)}d`;
  },
  te = (e) => {
    let t = Math.round(e / 100) / 10;
    if (t < 60) return `${v(t)}s`;
    let n = Math.round(t);
    return n < 3600
      ? n % 60
        ? `${Math.floor(n / 60)}m ${n % 60}s`
        : `${n / 60}m`
      : n < 86400
        ? n % 3600
          ? `${Math.floor(n / 3600)}h ${Math.floor((n % 3600) / 60)}m`
          : `${n / 3600}h`
        : `${Math.round(n / 86400)}d`;
  },
  ne = () =>
    typeof window < `u` &&
    window.matchMedia(`(prefers-reduced-motion: reduce)`).matches,
  re = (e) => 1 - (1 - e) ** 3,
  ie = (e) => 1 - (1 - e) ** 4,
  ae = (e) => {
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
function oe({ id: e, color: t, person: n }) {
  let i = n ? Array(9).fill(1) : ae(e);
  return (0, r.jsx)(`span`, {
    className: `ui-crpc__mark`,
    style: { "--c": n ? `var(--ui-crpc-ink)` : t },
    "aria-hidden": `true`,
    children: i.map((e, t) =>
      (0, r.jsx)(`i`, { "data-on": e ? `` : void 0 }, t),
    ),
  });
}
var se = () =>
  (0, r.jsxs)(`svg`, {
    width: `14`,
    height: `14`,
    viewBox: `0 0 24 24`,
    fill: `none`,
    "aria-hidden": `true`,
    children: [
      (0, r.jsx)(`path`, {
        d: `M4.5 12a7.5 7.5 0 1 0 2.2-5.3`,
        stroke: `currentColor`,
        strokeWidth: `1.8`,
        strokeLinecap: `round`,
        strokeLinejoin: `round`,
      }),
      (0, r.jsx)(`path`, {
        d: `M4.5 4.5v4h4`,
        stroke: `currentColor`,
        strokeWidth: `1.8`,
        strokeLinecap: `round`,
        strokeLinejoin: `round`,
      }),
    ],
  });
function ce(e, t, n, r) {
  let i = new Map(e.map((e) => [e.id, e])),
    a = new Map();
  for (let n of [...e].sort((e, t) => e.key - t.key || e.index - t.index)) {
    let e = t(n);
    (a.has(e) || a.set(e, []), a.get(e).push(n.id));
  }
  let o = new Map();
  for (let e of a.values()) e.forEach((t, n) => n > 0 && o.set(t, e[n - 1]));
  let s = (e) => {
      let t = (e.deps ?? []).filter(
          (t, n, r) => t !== e.id && i.has(t) && r.indexOf(t) === n,
        ),
        n = o.get(e.id);
      return (n && !t.includes(n) && t.push(n), t);
    },
    c = new Map(),
    l = new Map(),
    u = [],
    d = (e) => {
      let t = [{ s: e, ps: s(e), i: 0, kept: [] }];
      for (c.set(e.id, 1); t.length; ) {
        let e = t[t.length - 1];
        if (e.i < e.ps.length) {
          let n = e.ps[e.i++],
            r = c.get(n);
          if (r === 1) continue;
          if ((e.kept.push(n), !r)) {
            let e = i.get(n);
            (c.set(n, 1), t.push({ s: e, ps: s(e), i: 0, kept: [] }));
          }
          continue;
        }
        (c.set(e.s.id, 2), l.set(e.s.id, e.kept), u.push(e.s.id), t.pop());
      }
    };
  for (let t of e) c.has(t.id) || d(t);
  let f = new Map(),
    p = new Map(),
    m = new Map();
  for (let e of u) {
    let t = i.get(e),
      a = Math.max(0, ...l.get(e).map((e) => p.get(e))),
      o = r ? (r.get(e) ?? 0) : Math.max(0, (t.start ?? a) - a);
    (m.set(e, o), f.set(e, a + o), p.set(e, a + o + n(t)));
  }
  let h = Math.max(0, ...p.values()),
    g = new Map(u.map((e) => [e, []]));
  for (let e of u) for (let t of l.get(e)) g.get(t).push(e);
  let _ = [],
    v = u.reduce(
      (e, t) => (e === void 0 || p.get(t) > p.get(e) + 1e-6 ? t : e),
      void 0,
    );
  for (; v !== void 0; ) {
    _.unshift(v);
    let e = l.get(v);
    v = e.length
      ? e.reduce((e, t) => (p.get(t) > p.get(e) + 1e-6 ? t : e))
      : void 0;
  }
  let ee = new Map();
  for (let e = u.length - 1; e >= 0; e--) {
    let t = u[e],
      r = h;
    for (let e of g.get(t)) r = Math.min(r, ee.get(e) - n(i.get(e)) - m.get(e));
    ee.set(t, r);
  }
  return {
    start: f,
    end: p,
    preds: l,
    succs: g,
    delay: m,
    slack: new Map(u.map((e) => [e, Math.max(0, ee.get(e) - p.get(e))])),
    rows: a,
    chain: _,
    end_: h,
  };
}
var le = (e, t) => {
    let n = e.filter(
        (t, n) =>
          n === 0 ||
          Math.abs(t[0] - e[n - 1][0]) + Math.abs(t[1] - e[n - 1][1]) > 0.01,
      ),
      r = (e) => Math.round(e * 100) / 100,
      i = `M${r(n[0][0])} ${r(n[0][1])}`;
    for (let e = 1; e < n.length - 1; e++) {
      let [a, o] = n[e - 1],
        [s, c] = n[e],
        [l, u] = n[e + 1],
        d = Math.hypot(s - a, c - o),
        f = Math.hypot(l - s, u - c),
        p = Math.max(
          0,
          Math.min(t, e === 1 ? d : d / 2, e === n.length - 2 ? f : f / 2),
        );
      i += `L${r(s - ((s - a) / d) * p)} ${r(c - ((c - o) / d) * p)}Q${r(s)} ${r(c)} ${r(s + ((l - s) / f) * p)} ${r(c + ((u - c) / f) * p)}`;
    }
    let a = n[n.length - 1];
    return `${i}L${r(a[0])} ${r(a[1])}`;
  },
  ue = (e, t) => {
    if (e.ms <= 0 || t >= e.t0 + e.ms) return e.to;
    if (t <= e.t0) return e.from;
    let n = e.ease((t - e.t0) / e.ms);
    return {
      s: e.from.s + (e.to.s - e.from.s) * n,
      d: e.from.d + (e.to.d - e.from.d) * n,
      y: e.from.y + (e.to.y - e.from.y) * n,
    };
  },
  de = (e, t) =>
    Math.abs(e.s - t.s) < 0.001 &&
    Math.abs(e.d - t.d) < 0.001 &&
    Math.abs(e.y - t.y) < 1e-4;
function fe({
  lanes: e,
  spans: t,
  title: v = `Agent run`,
  step: ae = 500,
  hint: fe = `Drag the end of a span to try a what-if`,
  onChange: y,
  formatDuration: me = ee,
  className: he,
}) {
  let b = me,
    x = (0, n.useRef)(null),
    ge = (0, n.useRef)(null),
    _e = (0, n.useRef)(null),
    ve = (0, n.useRef)(null),
    S = (0, n.useRef)(new Map()),
    { spans: C, lanes: w } = (0, n.useMemo)(() => {
      let n = new Set(),
        r = 0,
        i = (Array.isArray(t) ? t : []).map((e, t) => {
          let i = String(e.id ?? t);
          for (let t = 2; n.has(i); t++) i = `${e.id}~${t}`;
          n.add(i);
          let a = e.start === void 0 ? void 0 : _(e.start);
          return (
            (r = a ?? r),
            {
              ...e,
              id: i,
              index: t,
              name: String(e.name ?? ``),
              lane: String(e.lane ?? ``),
              duration: _(e.duration),
              start: a,
              key: r,
            }
          );
        }),
        a = (Array.isArray(e) ? e : []).filter(
          (e, t, n) => n.findIndex((t) => t.id === e.id) === t,
        );
      for (let e of i)
        a.some((t) => t.id === e.lane) ||
          a.push({ id: e.lane, name: e.lane || `Unknown` });
      return { spans: i, lanes: a };
    }, [t, e]),
    T = (0, n.useMemo)(() => new Map(C.map((e) => [e.id, e])), [C]),
    E = (0, n.useMemo)(() => new Map(w.map((e, t) => [e.id, t])), [w]),
    ye = (e) =>
      w[e]?.color ?? (e === 0 ? `var(--ui-crpc-agent)` : h[(e - 1) % h.length]),
    [D, be] = (0, n.useState)({}),
    [O, xe] = (0, n.useState)({}),
    Se = (0, n.useRef)(C);
  (0, n.useEffect)(() => {
    Se.current !== C && ((Se.current = C), be({}), xe({}));
  }, [C]);
  let k = (0, n.useMemo)(
      () =>
        ce(
          C,
          (e) => e.lane,
          (e) => e.duration,
        ),
      [C],
    ),
    A = (e) => D[e.id] ?? e.duration,
    j = (e) => O[e.id] ?? e.lane,
    M = (0, n.useMemo)(
      () =>
        ce(
          C,
          (e) => O[e.id] ?? e.lane,
          (e) => D[e.id] ?? e.duration,
          k.delay,
        ),
      [C, D, O, k],
    ),
    Ce = new Set(M.chain),
    we = (e) =>
      (D[e] !== void 0 && Math.abs(D[e] - T.get(e).duration) > 0.5) ||
      (O[e] !== void 0 && O[e] !== T.get(e).lane),
    Te = C.some((e) => we(e.id)),
    N = M.end_ - k.end_,
    Ee = M.chain.reduce((e, t) => e + A(T.get(t)), 0),
    [P, De] = (0, n.useState)(0);
  (0, n.useLayoutEffect)(() => {
    let e = ge.current;
    if (!e) return;
    let t = new ResizeObserver(() => De(e.offsetWidth));
    return (t.observe(e), De(e.offsetWidth), () => t.disconnect());
  }, []);
  let [F, Oe] = (0, n.useState)(null),
    I = (0, n.useRef)(null);
  I.current = F;
  let ke = Math.max(1e3, k.end_ * 1.18),
    Ae = Math.max(ke, M.end_ * 1.06),
    je = (0, n.useRef)(Ae);
  F || (je.current = Ae);
  let L = F ? je.current : Ae,
    R = (0, n.useRef)(new Map()),
    Me = (0, n.useRef)(null),
    [, Ne] = (0, n.useState)(0),
    z = (0, n.useRef)(0),
    B = (0, n.useRef)(null),
    V = (0, n.useRef)(new Map()),
    Pe = typeof performance < `u` ? performance.now() : 0;
  if (C.some((e) => !V.current.has(e.id))) {
    let e = 0;
    for (let t of [...C].sort(
      (e, t) => (k.start.get(e.id) ?? 0) - (k.start.get(t.id) ?? 0),
    ))
      V.current.has(t.id) ||
        V.current.set(
          t.id,
          V.current.size && !e ? 0 : Math.min(700, 80 + e++ * 32),
        );
  }
  let Fe = (e) => ({ s: M.start.get(e.id) ?? 0, d: A(e), y: E.get(j(e)) ?? 0 }),
    Ie = (e) => {
      let t = R.current.get(e.id),
        n = t ? ue(t, Pe) : Fe(e);
      return F?.id === e.id
        ? F.mode === `edge`
          ? { ...n, d: A(e) }
          : { ...n, y: F.y }
        : n;
    },
    H = Me.current,
    U =
      !H || H.ms <= 0 || Pe >= H.t0 + H.ms
        ? L
        : H.from + (H.to - H.from) * ie(Math.max(0, (Pe - H.t0) / H.ms));
  ((0, n.useLayoutEffect)(() => {
    let e = performance.now(),
      t = ne(),
      n = B.current;
    B.current = null;
    let r = new Map();
    if (n?.id) {
      let e = [n.id];
      for (r.set(n.id, 0); e.length; ) {
        let t = e.shift();
        for (let n of M.succs.get(t) ?? [])
          r.has(n) || (r.set(n, r.get(t) + 1), e.push(n));
      }
    }
    let i = [];
    for (let t of C) {
      let n = Fe(t),
        r = R.current.get(t.id);
      if (!r) {
        R.current.set(t.id, { from: n, to: n, t0: e, ms: 0, ease: re });
        continue;
      }
      if (de(r.to, n)) continue;
      let a = { ...ue(r, e) };
      (F?.id === t.id && F.mode === `edge` && (a.d = n.d),
        i.push({ s: t, from: a, to: n }));
    }
    (i.sort((e, t) => e.to.s - t.to.s),
      i.forEach(({ s: i, from: a, to: o }, s) => {
        let c = n?.kind === `drag`,
          p = r.get(i.id) ?? 1;
        R.current.set(i.id, {
          from: a,
          to: o,
          t0: e + (t || c || i.id === n?.id ? 0 : Math.min(500, s * u)),
          ms: t ? 0 : c ? d + p * f : l,
          ease: c ? re : ie,
        });
      }));
    for (let e of [...R.current.keys()]) T.has(e) || R.current.delete(e);
    let a = Me.current;
    (!a || Math.abs(a.to - L) > 1e-6) &&
      (Me.current = { from: a ? U : L, to: L, t0: e, ms: !a || t ? 0 : l });
    let o = () => {
      let e = performance.now();
      for (let t of R.current.values()) if (e < t.t0 + t.ms) return !0;
      let t = Me.current;
      return !!t && e < t.t0 + t.ms;
    };
    if (o() && !z.current) {
      let e = () => {
        ((z.current = 0),
          Ne((e) => e + 1),
          o() ? (z.current = requestAnimationFrame(e)) : Ne((e) => e + 1));
      };
      z.current = requestAnimationFrame(e);
    }
  }),
    (0, n.useEffect)(() => () => cancelAnimationFrame(z.current), []));
  let [Le, Re] = (0, n.useState)(``),
    [ze, Be] = (0, n.useState)(!1),
    [W, G] = (0, n.useState)(null),
    [Ve, He] = (0, n.useState)(null),
    Ue = (e, t, n) => {
      let r = T.get(e);
      r &&
        ((B.current = { id: e, kind: n }),
        Be(!0),
        be((n) => {
          let i = { ...n };
          return (Math.abs(t - r.duration) < 0.5 ? delete i[e] : (i[e] = t), i);
        }));
    },
    We = (e, t) => {
      let n = T.get(e);
      n &&
        ((B.current = { id: e, kind: `step` }),
        Be(!0),
        xe((r) => {
          let i = { ...r };
          return (t === n.lane ? delete i[e] : (i[e] = t), i);
        }));
    },
    Ge = () => {
      ((B.current = { kind: `step` }), be({}), xe({}));
    },
    Ke = (0, n.useRef)({ durs: D, moved: O });
  (0, n.useEffect)(() => {
    if (F || (Ke.current.durs === D && Ke.current.moved === O)) return;
    Ke.current = { durs: D, moved: O };
    let e = {};
    for (let [t, n] of Object.entries(D)) e[t] = n;
    y?.({
      durations: e,
      lanes: { ...O },
      end: M.end_,
      baseEnd: k.end_,
      critical: M.chain,
    });
    let t = M.chain.map((e) => T.get(e)?.name).join(`, `);
    Re(
      `${Math.abs(N) < 50 ? `Run ends at the same time` : `Run ends ${b(Math.abs(N))} ${N < 0 ? `earlier` : `later`}`}. Critical path: ${t}.`,
    );
  }, [D, O, F === null]);
  let qe = (0, n.useRef)(``),
    Je = (0, n.useRef)(!1),
    Ye = (e) => {
      (He(e),
        S.current.get(e)?.focus({ preventScroll: !0, focusVisible: !1 }),
        G((t) => (t === e ? null : e)));
    },
    Xe = () => {
      let e = ge.current;
      return e && e.offsetWidth
        ? e.getBoundingClientRect().width / e.offsetWidth
        : 1;
    },
    Ze = (e, t, n) => {
      if (
        ((qe.current = e.pointerType),
        e.button !== 0 || (n === `lane` && e.pointerType === `touch`))
      )
        return;
      (e.preventDefault(), e.stopPropagation());
      let r = P / L,
        a =
          n === `edge`
            ? {
                mode: n,
                id: t.id,
                x0: e.clientX,
                d0: A(t),
                perMs: r,
                max: A(t) + Math.max(0, L * 0.995 - M.end_),
                ms: A(t),
                moved: !1,
              }
            : {
                mode: n,
                id: t.id,
                x0: e.clientX,
                y0: e.clientY,
                lane0: E.get(j(t)) ?? 0,
                y: E.get(j(t)) ?? 0,
                moved: !1,
              };
      ((I.current = a), Oe(a));
      let o = Xe(),
        s = (e) => {
          let t = I.current;
          if (t) {
            if (t.mode === `edge`) {
              let n = (e.clientX - t.x0) / o;
              if (!t.moved && Math.abs(n) < 3) return;
              let r = Math.min(
                t.max,
                Math.max(0, Math.round((t.d0 + n / (t.perMs || 1)) / p) * p),
              );
              if (t.moved && r === t.ms) return;
              t.moved || G(null);
              let i = { ...t, ms: r, moved: !0 };
              ((I.current = i), Oe(i), Ue(t.id, r, `drag`));
            } else {
              let n = (e.clientY - t.y0) / o;
              if (!t.moved && Math.abs(n) < 6) return;
              let r = Math.max(0, Math.min(w.length - 1, t.lane0 + n / i));
              t.moved || G(null);
              let a = { ...t, y: r, moved: !0 };
              ((I.current = a), Oe(a));
            }
          }
        },
        c = (e) => {
          (window.removeEventListener(`pointermove`, s),
            window.removeEventListener(`pointerup`, c),
            window.removeEventListener(`pointercancel`, c));
          let t = I.current;
          if (((I.current = null), Oe(null), t)) {
            if (!t.moved) {
              e.type === `pointerup` && e.pointerType !== `touch` && Ye(t.id);
              return;
            }
            if (
              ((Je.current = !0),
              window.setTimeout(() => (Je.current = !1), 0),
              t.mode === `lane`)
            ) {
              let n = R.current.get(t.id),
                r = T.get(t.id),
                i = { ...(n ? ue(n, performance.now()) : Fe(r)), y: t.y };
              R.current.set(t.id, {
                from: i,
                to: i,
                t0: performance.now(),
                ms: 0,
                ease: re,
              });
              let a = w[Math.round(t.y)];
              a && e.type === `pointerup` ? We(t.id, a.id) : Ne((e) => e + 1);
            }
          }
        };
      (window.addEventListener(`pointermove`, s),
        window.addEventListener(`pointerup`, c),
        window.addEventListener(`pointercancel`, c));
    },
    Qe = (e) => M.rows.get(j(T.get(e))) ?? [],
    $e = Ve && T.has(Ve) ? Ve : (M.chain[0] ?? C[0]?.id ?? null),
    K = (e) => {
      e && (He(e), S.current.get(e)?.focus());
    },
    et = (e, t) => {
      let n = T.get(e),
        r = (M.start.get(e) + M.end.get(e)) / 2;
      for (let e = (E.get(j(n)) ?? 0) + t; e >= 0 && e < w.length; e += t) {
        let t = M.rows.get(w[e].id);
        if (t?.length)
          return t.reduce((e, t) =>
            Math.abs((M.start.get(t) + M.end.get(t)) / 2 - r) <
            Math.abs((M.start.get(e) + M.end.get(e)) / 2 - r)
              ? t
              : e,
          );
      }
    },
    tt = (e, t) => {
      let n = Qe(t.id),
        r = n.indexOf(t.id),
        i = E.get(j(t)) ?? 0,
        a = !0;
      if (e.shiftKey && (e.key === `ArrowLeft` || e.key === `ArrowRight`))
        Ue(
          t.id,
          Math.max(0, A(t) + (e.key === `ArrowLeft` ? -ae : ae)),
          `step`,
        );
      else if (e.altKey && (e.key === `ArrowUp` || e.key === `ArrowDown`)) {
        let n = w[i + (e.key === `ArrowUp` ? -1 : 1)];
        n && We(t.id, n.id);
      } else
        e.key === `ArrowLeft`
          ? K(n[r - 1])
          : e.key === `ArrowRight`
            ? K(n[r + 1])
            : e.key === `Home`
              ? K(n[0])
              : e.key === `End`
                ? K(n[n.length - 1])
                : e.key === `ArrowUp`
                  ? K(et(t.id, -1))
                  : e.key === `ArrowDown`
                    ? K(et(t.id, 1))
                    : e.key === `Enter` || e.key === ` `
                      ? G((e) => (e === t.id ? null : t.id))
                      : e.key === `Escape`
                        ? ((a = !!W), G(null))
                        : (e.key === `r` || e.key === `R`) &&
                            !e.metaKey &&
                            !e.ctrlKey &&
                            !e.altKey
                          ? Ge()
                          : (a = !1);
      a && e.preventDefault();
    },
    nt = F?.moved || !W || !T.has(W) ? null : W;
  (0, n.useEffect)(() => {
    if (!W) return;
    let e = (e) => {
        x.current?.contains(e.target) || G(null);
      },
      t = (e) => {
        e.key === `Escape` && !x.current?.contains(e.target) && G(null);
      };
    return (
      document.addEventListener(`pointerdown`, e, !0),
      document.addEventListener(`keydown`, t),
      () => {
        (document.removeEventListener(`pointerdown`, e, !0),
          document.removeEventListener(`keydown`, t));
      }
    );
  }, [W]);
  let q = nt ? T.get(nt) : void 0;
  ((0, n.useEffect)(() => {
    if (!nt) return;
    let e = () => Ne((e) => e + 1);
    return (
      window.addEventListener(`scroll`, e, !0),
      window.addEventListener(`resize`, e),
      () => {
        (window.removeEventListener(`scroll`, e, !0),
          window.removeEventListener(`resize`, e));
      }
    );
  }, [nt]),
    (0, n.useLayoutEffect)(() => {
      let e = _e.current;
      if (!e) return;
      let t = q ? S.current.get(q.id) : void 0;
      if (!t) {
        e.matches?.(`:popover-open`) && e.hidePopover();
        return;
      }
      `showPopover` in e && !e.matches(`:popover-open`) && e.showPopover();
      let n = t.getBoundingClientRect(),
        r = document.documentElement.clientWidth || window.innerWidth,
        i = window.innerHeight,
        a = e.offsetWidth,
        o = e.offsetHeight,
        s = x.current?.getBoundingClientRect(),
        c = Math.max(8, (s?.top ?? 0) + 8),
        l = Math.min(i - 8, (s?.bottom ?? i) - 8),
        u = n.bottom + 8,
        d = `below`;
      if (u + o > l) {
        let e = n.top - o - 8;
        (e >= c || n.top - c > l - n.bottom) && ((u = e), (d = `above`));
      }
      u = Math.max(c, Math.min(u, l - o));
      let f = Math.max(
        Math.max(8, (s?.left ?? 0) + 8),
        Math.min(n.left, Math.min(r, s?.right ?? r) - a - 8),
      );
      ((e.style.left = `${Math.round(f)}px`),
        (e.style.top = `${Math.round(u)}px`),
        (e.dataset.side = d));
    }));
  let J = (e) => (P ? (e / U) * P : 0),
    Y = new Map(C.map((e) => [e.id, Ie(e)])),
    rt = Math.max(0, ...[...Y.values()].map((e) => e.s + e.d)),
    it = (e) => a + e * i + i / 2,
    X = W && T.has(W) ? W : null,
    Z = new Set();
  if (X) {
    Z.add(X);
    for (let e of T.get(X).deps ?? []) Z.add(e);
    for (let e of C) e.deps?.includes(X) && Z.add(e.id);
  }
  let at = F?.mode === `lane` && F.moved ? Math.round(F.y) : -1,
    ot = Math.max(2, Math.floor((P || 600) / 84)),
    st =
      g.find((e) => U / 1e3 / e <= ot) ??
      Math.ceil(U / 1e3 / ot / 86400) * 86400,
    ct = [];
  for (let e = 0; e <= U && ct.length < 200; e += st * 1e3) ct.push(e);
  let Q = new Map();
  for (let e of C) {
    let t = Y.get(e.id),
      n = Math.round(t.y);
    (Q.has(n) || Q.set(n, []),
      Q.get(n).push({ id: e.id, l: J(t.s), r: J(t.s + t.d) }));
  }
  let lt = [],
    ut = new Set(M.chain.slice(1).map((e, t) => `${M.chain[t]}>${e}`));
  for (let e of C)
    for (let t of new Set(e.deps ?? [])) {
      if (t === e.id || !T.has(t)) continue;
      let n = Y.get(t),
        r = Y.get(e.id),
        i = Math.round(J(n.s + n.d)) + 0.5,
        a = Math.round(J(r.s)) - 0.5,
        o = it(n.y),
        l = it(r.y),
        u = a - 6,
        d = Math.abs(o - l) < 0.5,
        f,
        p = `M${a - 7} ${l - 4}L${a} ${l}L${a - 7} ${l + 4}Z`;
      if (d)
        f = [
          [i, o],
          [u, l],
        ];
      else if (u - 1 - (i + 3) >= 4) {
        let s = Math.min(c, (u - 1 - (i + 3)) / 2),
          d = Math.min(
            1 / 0,
            ...(Q.get(Math.round(n.y)) ?? [])
              .filter((e) => e.id !== t && e.l >= i - 1)
              .map((e) => e.l),
          ),
          p = Math.max(
            -1 / 0,
            ...(Q.get(Math.round(r.y)) ?? [])
              .filter((t) => t.id !== e.id && t.r <= a + 1)
              .map((e) => e.r),
          ),
          m = i + 3 + s,
          h = u - 1 - s,
          g = Math.max(m, p + 2),
          _ = Math.round(g <= Math.min(h, d - 2) ? g : m) + 0.5;
        f = [
          [i, o],
          [_, o],
          [_, l],
          [u, l],
        ];
      } else {
        let e = l > o ? 1 : -1,
          t = J(r.s + r.d) - J(r.s),
          n = Math.round(Math.max(i + 3 + c, Math.min(a + 8, a + t / 2))) + 0.5,
          u = l - (e * s) / 2 - e * 0.5;
        ((f = [
          [i, o],
          [n, o],
          [n, u - e * 6],
        ]),
          (p = `M${n - 4} ${u - e * 7}L${n} ${u}L${n + 4} ${u - e * 7}Z`));
      }
      let m = le(f, c),
        h = !(M.preds.get(e.id) ?? []).includes(t) || (d && a - i < 14);
      lt.push({
        key: `${t}>${e.id}`,
        from: t,
        to: e.id,
        d: m,
        head: p,
        critical: ut.has(`${t}>${e.id}`),
        hidden: h,
        dim: !!X && t !== X && e.id !== X,
      });
    }
  let dt =
      Math.abs(N) < 50
        ? `Run ends at the same time`
        : `Run ends ${b(Math.abs(N))} ${N < 0 ? `earlier` : `later`}`,
    ft = Te
      ? Math.abs(N) < 50
        ? `same`
        : N < 0
          ? `earlier`
          : `later`
      : `none`;
  (0, n.useLayoutEffect)(() => {
    let e = ve.current;
    if (!e) return;
    let t = e.offsetWidth;
    e.style.left = `${Math.round(Math.max(0, Math.min(J(rt) - t / 2, P - t)))}px`;
  });
  let pt = a + w.length * i + o,
    $ = q ? mt(q) : null;
  function mt(e) {
    let t = w[E.get(j(e)) ?? 0],
      n = O[e.id] && O[e.id] !== e.lane ? w[E.get(e.lane) ?? 0] : void 0,
      r = (e.deps ?? [])
        .filter((t, n, r) => t !== e.id && T.has(t) && r.indexOf(t) === n)
        .map((e) => T.get(e).name),
      i = C.filter((t) => t.id !== e.id && t.deps?.includes(e.id)).map(
        (e) => e.name,
      ),
      a = M.slack.get(e.id) ?? 0;
    return {
      l: t,
      li: E.get(t.id) ?? 0,
      was: n,
      deps: r,
      unblocks: i,
      slack: a,
      critical: Ce.has(e.id),
      d0: e.duration,
      d1: A(e),
    };
  }
  return (0, r.jsxs)(`div`, {
    ref: x,
    className: [`ui-crpc`, he].filter(Boolean).join(` `),
    "data-selecting": X ? `` : void 0,
    "data-dragging": F?.moved ? F.mode : void 0,
    onPointerDown: (e) => {
      X && !e.target.closest?.(`.ui-crpc__span, .ui-crpc__reset`) && G(null);
    },
    children: [
      (0, r.jsxs)(`header`, {
        className: `ui-crpc__head`,
        children: [
          (0, r.jsxs)(`div`, {
            className: `ui-crpc__titles`,
            children: [
              (0, r.jsx)(`span`, {
                className: `ui-crpc__title`,
                dir: `auto`,
                title: v,
                children: v,
              }),
              (0, r.jsxs)(`span`, {
                className: `ui-crpc__sum`,
                children: [
                  (0, r.jsx)(`span`, {
                    className: `ui-crpc__sum-key`,
                    children: `Critical path`,
                  }),
                  ` · ${M.chain.length.toLocaleString(`en-US`)} ${M.chain.length === 1 ? `span` : `spans`} · ${b(Ee)} of ${b(M.end_)}`,
                ],
              }),
            ],
          }),
          (0, r.jsxs)(`button`, {
            type: `button`,
            className: `ui-crpc__reset`,
            disabled: !Te,
            onClick: (e) => {
              Ge();
              let t = $e;
              t &&
                S.current
                  .get(t)
                  ?.focus({ preventScroll: !0, focusVisible: e.detail === 0 });
            },
            children: [(0, r.jsx)(se, {}), `Reset`],
          }),
        ],
      }),
      (0, r.jsxs)(`div`, {
        className: `ui-crpc__body`,
        role: `group`,
        "aria-label": `${v} – timeline`,
        style: { height: pt },
        children: [
          (0, r.jsx)(`div`, {
            className: `ui-crpc__axis-l`,
            "aria-hidden": `true`,
            children: `Agent`,
          }),
          w.map((e, t) =>
            (0, r.jsx)(
              `div`,
              {
                className: `ui-crpc__lane`,
                "data-last": t === w.length - 1 ? `` : void 0,
                "data-drop":
                  at === t && F?.mode === `lane` && Math.round(F.y) !== F.lane0
                    ? ``
                    : void 0,
                style: { top: a + t * i },
                children: (0, r.jsxs)(`div`, {
                  className: `ui-crpc__lab`,
                  title: e.model ? `${e.name} · ${e.model}` : e.name,
                  children: [
                    (0, r.jsx)(oe, {
                      id: e.id,
                      color: ye(t),
                      person: e.person,
                    }),
                    (0, r.jsx)(`span`, {
                      className: `ui-crpc__lane-name`,
                      dir: `auto`,
                      children: e.name,
                    }),
                    e.logo &&
                      (0, r.jsx)(`span`, {
                        className: `ui-crpc__logo`,
                        children: e.logo,
                      }),
                  ],
                }),
              },
              e.id,
            ),
          ),
          (0, r.jsxs)(`div`, {
            ref: ge,
            className: `ui-crpc__plot`,
            style: { height: pt },
            children: [
              (0, r.jsx)(`div`, {
                className: `ui-crpc__ticks`,
                "aria-hidden": `true`,
                children: ct.map((e) =>
                  (0, r.jsx)(
                    `span`,
                    {
                      className: `ui-crpc__tick`,
                      "data-zero": e === 0 ? `` : void 0,
                      style: {
                        transform: `translateX(${Math.round(J(e))}px)`,
                        height: w.length * i,
                      },
                      children:
                        J(e) < P - 34 &&
                        (0, r.jsx)(`span`, { children: te(e) }),
                    },
                    e,
                  ),
                ),
              }),
              (0, r.jsx)(`span`, {
                className: `ui-crpc__ghost`,
                "data-show": Te && Math.abs(N) >= 50 ? `` : void 0,
                style: {
                  transform: `translateX(${Math.round(J(k.end_))}px)`,
                  height: w.length * i + 10,
                },
                "aria-hidden": `true`,
              }),
              C.length > 0 &&
                (0, r.jsx)(`span`, {
                  className: `ui-crpc__end`,
                  style: {
                    transform: `translateX(${Math.round(J(rt))}px)`,
                    height: w.length * i + 10,
                  },
                  "aria-hidden": `true`,
                }),
              (0, r.jsx)(`svg`, {
                className: `ui-crpc__lines`,
                width: P,
                height: pt,
                "aria-hidden": `true`,
                children: lt.map((e) =>
                  (0, r.jsxs)(
                    `g`,
                    {
                      className: `ui-crpc__edge`,
                      "data-critical": e.critical ? `` : void 0,
                      "data-hidden": e.hidden ? `` : void 0,
                      "data-dim": e.dim ? `` : void 0,
                      children: [
                        (0, r.jsx)(`path`, { d: e.d }),
                        (0, r.jsx)(`path`, {
                          className: `ui-crpc__head-tip`,
                          d: e.head,
                        }),
                      ],
                    },
                    e.key,
                  ),
                ),
              }),
              C.map((e) => {
                let t = Y.get(e.id),
                  n = Math.round(J(t.s)),
                  i = Math.max(3, Math.round(J(t.s + t.d)) - n),
                  a = Ce.has(e.id),
                  o = we(e.id),
                  c = M.slack.get(e.id) ?? 0,
                  l = w[E.get(j(e)) ?? 0];
                return (0, r.jsxs)(
                  `div`,
                  {
                    ref: (t) => {
                      t ? S.current.set(e.id, t) : S.current.delete(e.id);
                    },
                    className: `ui-crpc__span`,
                    role: `button`,
                    tabIndex: $e === e.id ? 0 : -1,
                    "aria-pressed": X === e.id,
                    "aria-label": `${e.name}, ${l?.name ?? ``}, ${b(A(e))}${o && Math.abs(A(e) - e.duration) > 0.5 ? `, was ${b(e.duration)}` : ``}, ${a ? `on the critical path` : `${b(c)} slack`}`,
                    "data-kind": e.kind,
                    "data-failed": e.failed ? `` : void 0,
                    "data-critical": a ? `` : void 0,
                    "data-selected": X === e.id ? `` : void 0,
                    "data-dim": X && !Z.has(e.id) ? `` : void 0,
                    "data-drag": F?.id === e.id && F.moved ? F.mode : void 0,
                    "data-label":
                      i < 18
                        ? `none`
                        : e.logo && i < 60
                          ? `logo`
                          : i < 42
                            ? `none`
                            : void 0,
                    style: {
                      transform: `translate(${n}px, ${Math.round(it(t.y) - s / 2)}px)`,
                      width: i,
                      "--i": a ? M.chain.indexOf(e.id) : 0,
                      "--in": `${V.current.get(e.id) ?? 0}ms`,
                    },
                    onKeyDown: (t) => tt(t, e),
                    onFocus: () => He(e.id),
                    onPointerDown: (t) => Ze(t, e, `lane`),
                    onClick: () => {
                      Je.current || (qe.current === `touch` && Ye(e.id));
                    },
                    children: [
                      (0, r.jsx)(`span`, { className: `ui-crpc__fill` }),
                      (0, r.jsxs)(`span`, {
                        className: `ui-crpc__label`,
                        dir: `auto`,
                        children: [
                          e.logo &&
                            (0, r.jsx)(`span`, {
                              className: `ui-crpc__logo`,
                              children: e.logo,
                            }),
                          (0, r.jsx)(`span`, {
                            className: `ui-crpc__name`,
                            children: e.name,
                          }),
                        ],
                      }),
                      o &&
                        (0, r.jsx)(`span`, {
                          className: `ui-crpc__edited`,
                          "aria-hidden": `true`,
                        }),
                      (0, r.jsx)(`span`, {
                        className: `ui-crpc__grip`,
                        "aria-hidden": `true`,
                        onPointerDown: (t) => Ze(t, e, `edge`),
                      }),
                    ],
                  },
                  e.id,
                );
              }),
              (0, r.jsx)(`svg`, {
                className: `ui-crpc__lines ui-crpc__dots`,
                width: P,
                height: pt,
                "aria-hidden": `true`,
                children: [
                  ...new Map(
                    lt.filter((e) => !e.hidden).map((e) => [e.from, e]),
                  ).values(),
                ].map((e) => {
                  let t = Y.get(e.from);
                  return (0, r.jsx)(
                    `circle`,
                    {
                      cx: Math.round(J(t.s + t.d)) + 0.5,
                      cy: it(t.y),
                      r: 3.25,
                      "data-critical": lt.some(
                        (t) => t.from === e.from && t.critical,
                      )
                        ? ``
                        : void 0,
                      "data-dim": X && !Z.has(e.from) ? `` : void 0,
                    },
                    e.from,
                  );
                }),
              }),
              !C.length &&
                (0, r.jsx)(`p`, {
                  className: `ui-crpc__empty`,
                  children: `No spans in this run yet`,
                }),
              (0, r.jsxs)(`div`, {
                className: `ui-crpc__foot`,
                style: { top: a + w.length * i },
                children: [
                  fe !== !1 &&
                    C.length > 0 &&
                    (0, r.jsx)(`span`, {
                      className: `ui-crpc__hint`,
                      "data-gone": ze ? `` : void 0,
                      children: fe,
                    }),
                  (0, r.jsx)(`span`, {
                    ref: ve,
                    className: `ui-crpc__pill`,
                    "data-result": ft,
                    "aria-hidden": `true`,
                    children: dt,
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
      (0, r.jsx)(`p`, {
        className: `ui-crpc__sr`,
        "aria-live": `polite`,
        children: Le,
      }),
      (0, r.jsx)(`div`, {
        ref: _e,
        popover: `manual`,
        className: `ui-crpc__card`,
        "aria-hidden": `true`,
        children:
          q &&
          $ &&
          (0, r.jsxs)(r.Fragment, {
            children: [
              (0, r.jsxs)(`div`, {
                className: `ui-crpc__card-top`,
                children: [
                  (0, r.jsx)(`span`, {
                    className: `ui-crpc__card-name`,
                    dir: `auto`,
                    children: q.name,
                  }),
                  (0, r.jsx)(`span`, {
                    className: `ui-crpc__card-kind`,
                    children: m[q.kind] ?? ``,
                  }),
                ],
              }),
              (0, r.jsxs)(`div`, {
                className: `ui-crpc__card-who`,
                children: [
                  (0, r.jsx)(oe, {
                    id: $.l.id,
                    color: ye($.li),
                    person: $.l.person,
                  }),
                  (0, r.jsx)(`span`, { dir: `auto`, children: $.l.name }),
                  $.l.model &&
                    (0, r.jsxs)(r.Fragment, {
                      children: [
                        (0, r.jsx)(`span`, {
                          className: `ui-crpc__card-sep`,
                          children: `·`,
                        }),
                        $.l.logo &&
                          (0, r.jsx)(`span`, {
                            className: `ui-crpc__logo`,
                            children: $.l.logo,
                          }),
                        (0, r.jsx)(`span`, {
                          dir: `auto`,
                          children: $.l.model,
                        }),
                      ],
                    }),
                  $.was &&
                    (0, r.jsxs)(`span`, {
                      className: `ui-crpc__card-was`,
                      children: [`was `, $.was.name],
                    }),
                ],
              }),
              q.detail &&
                (0, r.jsx)(`p`, {
                  className: `ui-crpc__card-detail`,
                  dir: `auto`,
                  children: q.detail,
                }),
              (0, r.jsxs)(`dl`, {
                className: `ui-crpc__card-rows`,
                children: [
                  (0, r.jsxs)(`div`, {
                    children: [
                      (0, r.jsx)(`dt`, { children: `Duration` }),
                      (0, r.jsx)(`dd`, {
                        children:
                          Math.abs($.d1 - $.d0) > 0.5
                            ? (0, r.jsxs)(r.Fragment, {
                                children: [
                                  (0, r.jsx)(`s`, { children: b($.d0) }),
                                  ` → `,
                                  b($.d1),
                                ],
                              })
                            : b($.d1),
                      }),
                    ],
                  }),
                  (0, r.jsxs)(`div`, {
                    children: [
                      (0, r.jsx)(`dt`, { children: `Slack` }),
                      (0, r.jsx)(`dd`, {
                        "data-critical": $.critical ? `` : void 0,
                        children: $.critical
                          ? `None – it is on the critical path`
                          : $.slack < 50
                            ? `None – as long as the critical path`
                            : `Could take ${b($.slack)} longer without delaying the run`,
                      }),
                    ],
                  }),
                  $.deps.length > 0 &&
                    (0, r.jsxs)(`div`, {
                      children: [
                        (0, r.jsx)(`dt`, { children: `After` }),
                        (0, r.jsx)(`dd`, {
                          dir: `auto`,
                          children: $.deps.join(`, `),
                        }),
                      ],
                    }),
                  $.unblocks.length > 0 &&
                    (0, r.jsxs)(`div`, {
                      children: [
                        (0, r.jsx)(`dt`, { children: `Unblocks` }),
                        (0, r.jsx)(`dd`, {
                          dir: `auto`,
                          children: $.unblocks.join(`, `),
                        }),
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
var pe = "",
  y = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 1200 1200`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        fill: `#D97757`,
        d: `M 233.959793 800.214905 L 468.644287 668.536987 L 472.590637 657.100647 L 468.644287 650.738403 L 457.208069 650.738403 L 417.986633 648.322144 L 283.892639 644.69812 L 167.597321 639.865845 L 54.926208 633.825623 L 26.577238 627.785339 L 3.3e-05 592.751709 L 2.73832 575.27533 L 26.577238 559.248352 L 60.724873 562.228149 L 136.187973 567.382629 L 249.422867 575.194763 L 331.570496 580.026978 L 453.261841 592.671082 L 472.590637 592.671082 L 475.328857 584.859009 L 468.724915 580.026978 L 463.570557 575.194763 L 346.389313 495.785217 L 219.543671 411.865906 L 153.100723 363.543762 L 117.181267 339.060425 L 99.060455 316.107361 L 91.248367 266.01355 L 123.865784 230.093994 L 167.677887 233.073853 L 178.872513 236.053772 L 223.248367 270.201477 L 318.040283 343.570496 L 441.825592 434.738342 L 459.946411 449.798706 L 467.194672 444.64447 L 468.080597 441.020203 L 459.946411 427.409485 L 392.617493 305.718323 L 320.778564 181.932983 L 288.80542 130.630859 L 280.348999 99.865845 C 277.369171 87.221436 275.194641 76.590698 275.194641 63.624268 L 312.322174 13.20813 L 332.8591 6.604126 L 382.389313 13.20813 L 403.248352 31.328979 L 434.013519 101.71814 L 483.865753 212.537048 L 561.181274 363.221497 L 583.812134 407.919434 L 595.892639 449.315491 L 600.40271 461.959839 L 608.214783 461.959839 L 608.214783 454.711609 L 614.577271 369.825623 L 626.335632 265.61084 L 637.771851 131.516846 L 641.718201 93.745117 L 660.402832 48.483276 L 697.530334 24.000122 L 726.52356 37.852417 L 750.362549 72 L 747.060486 94.067139 L 732.886047 186.201416 L 705.100708 330.52356 L 686.979919 427.167847 L 697.530334 427.167847 L 709.61084 415.087341 L 758.496704 350.174561 L 840.644348 247.490051 L 876.885925 206.738342 L 919.167847 161.71814 L 946.308838 140.29541 L 997.61084 140.29541 L 1035.38269 196.429626 L 1018.469849 254.416199 L 965.637634 321.422852 L 921.825562 378.201538 L 859.006714 462.765259 L 819.785278 530.41626 L 823.409424 535.812073 L 832.75177 534.92627 L 974.657776 504.724915 L 1051.328979 490.872559 L 1142.818848 475.167786 L 1184.214844 494.496582 L 1188.724854 514.147644 L 1172.456421 554.335693 L 1074.604126 578.496765 L 959.838989 601.449829 L 788.939636 641.879272 L 786.845764 643.409485 L 789.261841 646.389343 L 866.255127 653.637634 L 899.194702 655.409424 L 979.812134 655.409424 L 1129.932861 666.604187 L 1169.154419 692.537109 L 1192.671265 724.268677 L 1188.724854 748.429688 L 1128.322144 779.194641 L 1046.818848 759.865845 L 856.590759 714.604126 L 791.355774 698.335754 L 782.335693 698.335754 L 782.335693 703.731567 L 836.69812 756.885986 L 936.322205 846.845581 L 1061.073975 962.81897 L 1067.436279 991.490112 L 1051.409424 1014.120911 L 1034.496704 1011.704712 L 924.885986 929.234924 L 882.604126 892.107544 L 786.845764 811.48999 L 780.483276 811.48999 L 780.483276 819.946289 L 802.550415 852.241699 L 919.087341 1027.409424 L 925.127625 1081.127686 L 916.671204 1098.604126 L 886.469849 1109.154419 L 853.288696 1103.114136 L 785.073914 1007.355835 L 714.684631 899.516785 L 657.906067 802.872498 L 650.979858 806.81897 L 617.476624 1167.704834 L 601.771851 1186.147705 L 565.530212 1200 L 535.328857 1177.046997 L 519.302124 1139.919556 L 535.328857 1066.550537 L 554.657776 970.792053 L 570.362488 894.68457 L 584.536926 800.134277 L 592.993347 768.724976 L 592.429626 766.630859 L 585.503479 767.516968 L 514.22821 865.369263 L 405.825531 1011.865906 L 320.053711 1103.677979 L 299.516815 1111.812256 L 263.919525 1093.369263 L 267.221497 1060.429688 L 287.114136 1031.114136 L 405.825531 880.107361 L 477.422913 786.52356 L 523.651062 732.483276 L 523.328918 724.671265 L 520.590698 724.671265 L 205.288605 929.395935 L 149.154434 936.644409 L 124.993355 914.01355 L 127.973183 876.885986 L 139.409409 864.80542 L 234.201385 799.570435 L 233.879227 799.8927 Z`,
      }),
    }),
  me = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `currentColor`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z`,
      }),
    }),
  he = () => {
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
  b = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `currentColor`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z`,
      }),
    }),
  x = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `currentColor`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12`,
      }),
    }),
  ge = () =>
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
  _e = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `#5E6AD2`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `M2.886 4.18A11.982 11.982 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556c-.524.33-1.075.62-1.65.866L.951 7.277c.247-.575.537-1.126.866-1.65ZM.322 9.163l14.515 14.515c-.71.172-1.443.282-2.195.322L0 11.358a12 12 0 0 1 .322-2.195Zm-.17 4.862 9.823 9.824a12.02 12.02 0 0 1-9.824-9.824Z`,
      }),
    }),
  ve = () =>
    (0, r.jsxs)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `none`,
      "aria-hidden": `true`,
      children: [
        (0, r.jsx)(`circle`, {
          cx: `12`,
          cy: `12`,
          r: `9`,
          stroke: `#0a84ff`,
          strokeWidth: `1.8`,
        }),
        (0, r.jsx)(`path`, {
          d: `M3.5 12h17M12 3c-2.4 2.6-3.5 5.6-3.5 9s1.1 6.4 3.5 9c2.4-2.6 3.5-5.6 3.5-9S14.4 5.6 12 3Z`,
          stroke: `#0a84ff`,
          strokeWidth: `1.8`,
          strokeLinejoin: `round`,
        }),
      ],
    }),
  S = () =>
    (0, r.jsxs)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `none`,
      "aria-hidden": `true`,
      children: [
        (0, r.jsx)(`rect`, {
          x: `2.5`,
          y: `4`,
          width: `19`,
          height: `16`,
          rx: `3.5`,
          fill: `#1d1d1f`,
        }),
        (0, r.jsx)(`path`, {
          d: `M7 9.5l3 2.5-3 2.5M12.5 15h4.5`,
          stroke: `#ffffff`,
          strokeWidth: `1.8`,
          strokeLinecap: `round`,
          strokeLinejoin: `round`,
        }),
      ],
    }),
  C = [
    {
      id: `planner`,
      name: `Planner`,
      model: `Opus 5.5`,
      logo: (0, r.jsx)(y, {}),
    },
    {
      id: `researcher`,
      name: `Researcher`,
      model: `Gemini 3 Pro`,
      logo: (0, r.jsx)(he, {}),
    },
    { id: `coder`, name: `Coder`, model: `Sonnet 5`, logo: (0, r.jsx)(y, {}) },
    {
      id: `linter`,
      name: `Linter`,
      model: `GPT-5 nano`,
      logo: (0, r.jsx)(me, {}),
    },
    {
      id: `tests`,
      name: `Test Runner`,
      model: `GPT-5 mini`,
      logo: (0, r.jsx)(me, {}),
    },
    { id: `writer`, name: `Writer`, model: `GPT-5`, logo: (0, r.jsx)(me, {}) },
    {
      id: `translator`,
      name: `Translator`,
      model: `Gemini 3 Flash`,
      logo: (0, r.jsx)(he, {}),
    },
    {
      id: `shots`,
      name: `Screenshot Bot`,
      model: `Haiku 5`,
      logo: (0, r.jsx)(y, {}),
    },
    {
      id: `reviewer`,
      name: `Reviewer`,
      model: `Opus 5.5`,
      logo: (0, r.jsx)(y, {}),
    },
  ],
  w = (e) => Math.round(e * 1e3),
  T = [
    {
      id: `plan`,
      name: `plan`,
      lane: `planner`,
      kind: `llm`,
      start: 0,
      duration: w(9.2),
      detail: `Split “Ship v2.4” into a code and a docs track`,
    },
    {
      id: `issue`,
      name: `read issue`,
      lane: `planner`,
      kind: `tool`,
      logo: (0, r.jsx)(_e, {}),
      start: w(10),
      duration: w(4.6),
      deps: [`plan`],
      detail: `ENG-2481 · Retries ignore the budget`,
    },
    {
      id: `search`,
      name: `search_code`,
      lane: `researcher`,
      kind: `tool`,
      logo: (0, r.jsx)(x, {}),
      start: w(12.4),
      duration: w(11.4),
      deps: [`plan`],
      detail: `“retryBudget” in packages/router`,
    },
    {
      id: `docs`,
      name: `read docs`,
      lane: `researcher`,
      kind: `tool`,
      logo: (0, r.jsx)(b, {}),
      start: w(24.4),
      duration: w(5.6),
      deps: [`plan`],
      detail: `Router docs · Retries`,
    },
    {
      id: `fix`,
      name: `write fix`,
      lane: `coder`,
      kind: `llm`,
      start: w(27),
      duration: w(34.5),
      deps: [`search`, `issue`],
      detail: `router/retry.ts, router/budget.ts`,
    },
    {
      id: `types`,
      name: `update types`,
      lane: `coder`,
      kind: `llm`,
      start: w(62.1),
      duration: w(6),
      deps: [`fix`],
      detail: `RetryBudget in the public types`,
    },
    {
      id: `lint`,
      name: `lint`,
      lane: `linter`,
      kind: `tool`,
      logo: (0, r.jsx)(S, {}),
      start: w(64.7),
      duration: w(4.2),
      deps: [`fix`],
      detail: `pnpm lint`,
    },
    {
      id: `format`,
      name: `format`,
      lane: `linter`,
      kind: `tool`,
      logo: (0, r.jsx)(S, {}),
      start: w(69.4),
      duration: w(2.8),
      deps: [`lint`],
      detail: `pnpm format --check`,
    },
    {
      id: `typecheck`,
      name: `type check`,
      lane: `tests`,
      kind: `tool`,
      logo: (0, r.jsx)(S, {}),
      start: w(64.9),
      duration: w(6.4),
      deps: [`fix`],
      detail: `pnpm tsc --noEmit`,
    },
    {
      id: `tests`,
      name: `run tests`,
      lane: `tests`,
      kind: `tool`,
      logo: (0, r.jsx)(S, {}),
      start: w(71.7),
      duration: w(24.8),
      deps: [`fix`],
      detail: `pnpm test router – 412 tests`,
    },
    {
      id: `spec`,
      name: `fetch spec`,
      lane: `writer`,
      kind: `tool`,
      logo: (0, r.jsx)(b, {}),
      start: w(12.2),
      duration: w(6.8),
      deps: [`plan`],
      detail: `Release spec v2.4`,
    },
    {
      id: `changelog`,
      name: `draft changelog`,
      lane: `writer`,
      kind: `llm`,
      start: w(20),
      duration: w(28.5),
      deps: [`spec`, `issue`],
      detail: `What changed in 2.4, for people who skim`,
    },
    {
      id: `notes`,
      name: `release notes`,
      lane: `writer`,
      kind: `llm`,
      start: w(49.3),
      duration: w(9.4),
      deps: [`changelog`],
      detail: `The short version for the blog`,
    },
    {
      id: `translate`,
      name: `translate`,
      lane: `translator`,
      kind: `llm`,
      start: w(51.7),
      duration: w(22),
      deps: [`changelog`],
      detail: `German, French and Japanese`,
    },
    {
      id: `shots`,
      name: `screenshots`,
      lane: `shots`,
      kind: `tool`,
      logo: (0, r.jsx)(ve, {}),
      start: w(76.9),
      duration: w(21.2),
      deps: [`translate`, `fix`],
      detail: `6 screens of the new retry settings, in every language`,
    },
    {
      id: `review`,
      name: `review`,
      lane: `reviewer`,
      kind: `llm`,
      start: w(101.3),
      duration: w(18.6),
      deps: [`tests`, `format`, `shots`],
      detail: `Diff, test report and the changelog`,
    },
    {
      id: `merge`,
      name: `merge PR`,
      lane: `reviewer`,
      kind: `tool`,
      logo: (0, r.jsx)(x, {}),
      start: w(120.4),
      duration: w(3.2),
      deps: [`review`],
      detail: `#1842 into main`,
    },
    {
      id: `announce`,
      name: `post release`,
      lane: `reviewer`,
      kind: `tool`,
      logo: (0, r.jsx)(ge, {}),
      start: w(124.1),
      duration: w(2.1),
      deps: [`merge`],
      detail: `#releases`,
    },
  ];
function E() {
  return (0, r.jsx)(`div`, {
    className: `crp-demo`,
    children: (0, r.jsx)(fe, {
      title: `Ship v2.4`,
      lanes: C,
      spans: T,
      hint: `Try it: drag the end of translate to the left`,
    }),
  });
}
export const CriticalPathDemo = E;
export default CriticalPathDemo;
