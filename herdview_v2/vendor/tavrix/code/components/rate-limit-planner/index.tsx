// @ts-nocheck
"use client";
// Reconstructed verbatim from the public upstream Clean demo bundle for rate-limit-planner.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

const n = React,
  r = JSXRuntime,
  i = 1440,
  a = 5,
  o = 1.3,
  s = 28,
  c = 0.12,
  l = (e, t, n) => Math.min(n, Math.max(t, e)),
  u = (e) => {
    let t = ((Math.round(e) % i) + i) % i;
    return `${String(Math.floor(t / 60)).padStart(2, `0`)}:${String(t % 60).padStart(2, `0`)}`;
  },
  d = (e) => (e >= 1e6 ? `${(e / 1e6).toFixed(e >= 1e7 ? 0 : 1)}M` : e >= 1e3 ? `${Math.round(e / 1e3)}k` : `${Math.round(e)}`),
  f = (e, t) => (typeof e == `number` && Number.isFinite(e) ? e : t),
  ee = (e) => ({
    ...e,
    at: ((Math.round(f(e.at, 0)) % 1440) + 1440) % 1440,
    peak: Math.max(0, f(e.peak, 0)),
    rise: e.rise === void 0 ? void 0 : Math.max(1, f(e.rise, 30)),
    halfLife: e.halfLife === void 0 ? void 0 : Math.max(1, f(e.halfLife, 45)),
  }),
  te = [
    `var(--aui-blue, #0190fe)`,
    `var(--aui-purple, #a651f0)`,
    `var(--aui-teal, #13b3a0)`,
    `var(--aui-pink, #ee3e9e)`,
    `var(--aui-cyan, #14b3f0)`,
    `var(--aui-green, #5fc88a)`,
    `var(--aui-amber, #e8b000)`,
  ],
  ne = (e, t) => !e.days || e.days === `daily` || e.days === t,
  p = (e, t, n) => {
    if (t < 0) return 0;
    let r = Math.max(1, e.rise ?? 30);
    if (t < r) {
      let e = t / r;
      return n * e * e * (3 - 2 * e);
    }
    let i = t - r;
    return n * 0.5 ** ((Math.sqrt(i * i + 784) - s) / Math.max(1, e.halfLife ?? 45));
  },
  re = (e) => {
    let t = Math.max(1, e.rise ?? 30);
    for (; t < i && p(e, t, 1) > c;) t += a;
    return t;
  },
  m = (e, t, n, r) => {
    for (let a = n; a < i; a++) {
      let i = p(t, a - n, r);
      if (i < r * 0.002 && a - n > 60) break;
      e[a] += i;
    }
  };
function h(e, { startHour: t = 6, day: n = `weekdays` } = {}) {
  let r = new Float64Array(i);
  for (let a of e) ne(a, n) && m(r, a, (((a.at - t * 60) % i) + i) % i, a.peak);
  return r;
}
var ie = (e) => {
    if (!e.length) return ``;
    let t = `M ${e[0][0]} ${e[0][1]}`;
    for (let n = 0; n < e.length - 1; n++) {
      let [r, i] = e[Math.max(0, n - 1)],
        [a, o] = e[n],
        [s, c] = e[n + 1],
        [l, u] = e[Math.min(e.length - 1, n + 2)];
      t += ` C ${a + (s - r) / 6} ${o + (c - i) / 6}, ${s - (l - a) / 6} ${c - (u - o) / 6}, ${s} ${c}`;
    }
    return t;
  },
  g = (e) => {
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
function ae({ id: e }) {
  return (0, r.jsx)(`span`, {
    className: `ui-rlpc__mark`,
    "aria-hidden": `true`,
    children: g(e).map((e, t) => (0, r.jsx)(`i`, { "data-on": e ? `` : void 0 }, t)),
  });
}
var oe = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 16 16`,
      fill: `none`,
      stroke: `currentColor`,
      strokeWidth: `1.5`,
      strokeLinecap: `round`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, { d: `m4.5 4.5 7 7m0-7-7 7` }),
    }),
  se = () =>
    (0, r.jsxs)(`svg`, {
      viewBox: `0 0 16 16`,
      fill: `currentColor`,
      "aria-hidden": `true`,
      children: [
        (0, r.jsx)(`circle`, { cx: `3.5`, cy: `8`, r: `1.25` }),
        (0, r.jsx)(`circle`, { cx: `8`, cy: `8`, r: `1.25` }),
        (0, r.jsx)(`circle`, { cx: `12.5`, cy: `8`, r: `1.25` }),
      ],
    }),
  ce = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 16 16`,
      fill: `none`,
      stroke: `currentColor`,
      strokeWidth: `1.5`,
      strokeLinecap: `round`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, { d: `M8 3.5v9M3.5 8h9` }),
    }),
  le = () =>
    (0, r.jsxs)(`svg`, {
      viewBox: `0 0 16 16`,
      fill: `none`,
      stroke: `currentColor`,
      strokeWidth: `1.4`,
      strokeLinecap: `round`,
      strokeLinejoin: `round`,
      "aria-hidden": `true`,
      children: [(0, r.jsx)(`path`, { d: `M2.5 11.5c1.6 0 2-6 3.5-6s1.9 6 3.5 6 1.9-6 3.5-6` }), (0, r.jsx)(`path`, { d: `M2.5 13.5h11` })],
    });
function _({
  runs: e,
  defaultRuns: t = [],
  onRunsChange: s,
  limit: c,
  buffer: f = 0.8,
  startHour: h = 6,
  checkpoint: g,
  now: _,
  today: v = `weekdays`,
  actual: y,
  selected: de,
  onSelectedChange: fe,
  title: pe = `Rate limit`,
  className: me,
}) {
  let b = (0, n.useId)().replace(/[^a-zA-Z0-9_-]/g, ``),
    [he, ge] = (0, n.useState)(t),
    x = (0, n.useMemo)(() => (e ?? he).map(ee), [e, he]),
    S = Number.isFinite(c) && c > 0 ? c : 1,
    C = (t) => {
      (e === void 0 && ge(t), s?.(t));
    },
    w = (e) => e.peak,
    T = (0, n.useMemo)(() => x.filter((e) => ne(e, v)), [x, v]),
    _e = (e) =>
      e.color ??
      te[
        Math.max(
          0,
          x.findIndex((t) => t.id === e.id),
        ) % te.length
      ],
    [ve, ye] = (0, n.useState)(),
    be = de ?? ve,
    xe = _ === void 0 ? null : (((_ - h * 60) % i) + i) % i,
    E = T.some((e) => e.id === be) ? be : (T.find((e) => xe === null || (((e.at - h * 60) % i) + i) % i >= xe) ?? T[0])?.id,
    D = (e) => {
      (ye(e), fe?.(e));
    },
    O = h * 60,
    k = (e) => (((e - O) % i) + i) % i,
    A = _ === void 0 ? null : k(_),
    j = (e) => A !== null && k(e.at) < A,
    M = (0, n.useMemo)(() => {
      if (A === null || !y?.length) return;
      let e = 0;
      return y.map((t) => (Number.isFinite(t) && t >= 0 ? (e = t) : e));
    }, [y, A]),
    N = (0, n.useMemo)(() => {
      let e = new Float64Array(i),
        t = new Float64Array(i),
        n = new Float64Array(i);
      for (let r of T) {
        let i = k(r.at);
        (m(e, r, i, w(r)), m(r.id === E ? t : n, r, i, w(r)));
      }
      return { total: e, sel: t, without: n };
    }, [T, E, O]),
    P = (0, n.useMemo)(() => {
      let e = 0,
        t = 0;
      for (let n = 0; n < i; n++) ((t += N.total[n]), N.total[n] > N.total[e] && (e = n));
      let n = [];
      for (let e = 0; e < i; e++) {
        if (N.total[e] <= S) continue;
        let t = n[n.length - 1];
        t && t[1] === e - 1 ? (t[1] = e) : n.push([e, e]);
      }
      return { peakM: e, peak: N.total[e], amount: t, over: n, overWithout: N.without.some((e) => e > S) };
    }, [N, S]),
    F = (0, n.useMemo)(() => {
      if (!M || A === null || A < 30) return null;
      let e = 0,
        t = 0;
      for (let n = Math.max(0, A - 60); n < Math.min(A, M.length); n++) ((e += M[n]), (t += N.total[n]));
      if (t < 1) return null;
      let n = e / t,
        r = A;
      for (let e = A; e < i; e++) N.total[e] > N.total[r] && (r = e);
      return { ratio: n, peak: N.total[r] * n, at: r };
    }, [M, A, N]),
    I = (0, n.useMemo)(() => {
      let e = T.find((e) => e.id === E);
      if (!e || j(e) || !P.over.length || P.overWithout) return null;
      let t = w(e),
        n = (n) => {
          for (let r = n; r < i; r++) {
            let i = p(e, r - n, t);
            if (i < 1 && r - n > 60) return !0;
            if (N.without[r] + i > S) return !1;
          }
          return !0;
        },
        r = k(e.at),
        o = A ?? 0;
      for (let t = a; t < i; t += a) for (let a of [r - t, r + t]) if (a >= o && a < 1380 && n(a)) return { run: e, at: (a + O) % i };
      return null;
    }, [T, E, N, P, S, A]),
    Se = (e, t, n, r, a = i) => {
      let o = w(e),
        s = r,
        c = 1 / 0,
        l = Math.max(n, r - a),
        u = Math.min(i - re(e), r + a);
      for (let n = Math.ceil(l / 15) * 15; n <= u; n += 15) {
        let a = 0;
        for (let r = n; r < i; r++) {
          let i = p(e, r - n, o);
          if (i < o * 0.01 && r - n > 60) break;
          a = Math.max(a, t[r] + i);
        }
        let l = a + Math.abs(n - r) * 1e-6;
        l < c && ((c = l), (s = n));
      }
      return s;
    },
    [Ce, we] = (0, n.useState)(!1),
    Te = (0, n.useRef)(0),
    L = () => {
      (we(!0), window.clearTimeout(Te.current), (Te.current = window.setTimeout(() => we(!1), 900)));
    },
    Ee = () => {
      let e = new Map(x.map((e) => [e.id, e.at])),
        t = new Map(x.map((e) => [e.id, k(e.at)])),
        n = T.filter((e) => !j(e));
      for (let r = 0; r < 3; r++)
        for (let r of n) {
          let n = new Float64Array(i);
          for (let t of T) t.id !== r.id && m(n, t, k(e.get(t.id)), w(t));
          e.set(r.id, (Se(r, n, A ?? 0, t.get(r.id), 180) + O) % i);
        }
      (L(), C(x.map((t) => ({ ...t, at: e.get(t.id) }))));
    },
    De = () => {
      let e = T.map((e) => e.peak).sort((e, t) => e - t),
        t = {
          id: `run-${Date.now().toString(36)}`,
          name: `New run`,
          at: 0,
          peak: e[Math.floor(e.length / 2)] ?? Math.round(S / 3),
          rise: 40,
          halfLife: 70,
          days: v,
        },
        n = Math.ceil((A ?? 0) / 15) * 15,
        r = re(t),
        a = -1;
      for (let e = n; e <= i - r && a < 0; e += 15) {
        let n = !0;
        for (let i = e; i < e + r && n; i++) n = N.total[i] + p(t, i - e, w(t)) <= S * f;
        n && (a = e);
      }
      a < 0 && (a = Se(t, N.total, n, n));
      let o = { ...t, at: (a + O) % i };
      (L(),
        C([...x, o]),
        D(o.id),
        ke(o.id),
        window.setTimeout(() => ke((e) => (e === o.id ? null : e)), 600),
        window.setTimeout(() => z(o.id), 320));
    },
    [Oe, ke] = (0, n.useState)(null),
    [Ae, je] = (0, n.useState)([]),
    Me = (0, n.useRef)(x);
  Me.current = x;
  let Ne = (0, n.useRef)(null),
    Pe = (e) => {
      R === e && z(null);
      let t = Ne.current,
        n = t?.querySelector(`[data-run="${CSS.escape(e)}"]`),
        r = !!n && n.contains(document.activeElement);
      (je((t) => [...t, e]),
        window.setTimeout(() => {
          if ((je((t) => t.filter((t) => t !== e)), L(), C(Me.current.filter((t) => t.id !== e)), r && t)) {
            let n = T.map((e) => e.id),
              r = n[n.indexOf(e) + 1] ?? n[n.indexOf(e) - 1];
            window.requestAnimationFrame(() =>
              (
                t.querySelector(r ? `[data-run="${CSS.escape(r)}"] .ui-rlpc__bar` : `.ui-rlpc__add`) ?? t.querySelector(`.ui-rlpc__add`)
              )?.focus(),
            );
          }
        }, 240));
    },
    [R, z] = (0, n.useState)(null),
    Fe = (0, n.useRef)(null),
    Ie = (e, t) => C(Me.current.map((n) => (n.id === e ? { ...n, ...t } : n))),
    Le = (e) => {
      let t = R,
        n = t ? Fe.current?.closest(`.ui-rlpc`)?.querySelector(`[data-more="${CSS.escape(t)}"]`) : null;
      (z(null), e && n && window.requestAnimationFrame(() => n.focus()));
    };
  (0, n.useEffect)(() => {
    if (!R) return;
    Fe.current?.querySelector(`input`)?.focus();
    let e = (e) => {
      let t = e.target;
      Fe.current?.contains(t) || t?.closest?.(`[data-more]`) || z(null);
    };
    return (document.addEventListener(`pointerdown`, e), () => document.removeEventListener(`pointerdown`, e));
  }, [R]);
  let Re = (0, n.useRef)(null),
    [B, ze] = (0, n.useState)({ w: 0, h: 0 });
  (0, n.useLayoutEffect)(() => {
    let e = Re.current;
    if (!e) return;
    let t = () => ze({ w: e.clientWidth, h: e.clientHeight });
    t();
    let n = new ResizeObserver(t);
    return (n.observe(e), () => n.disconnect());
  }, []);
  let V = Math.max(2, Math.round(B.w / 4) + 1),
    Be = (e) => l(Math.round((e / 1439) * (V - 1)), 0, V - 1),
    Ve = (0, n.useMemo)(() => {
      let e = new Float32Array(V),
        t = new Float32Array(V);
      for (let n = 0; n < V; n++) {
        let r = Math.min(1439, Math.round((n / (V - 1)) * 1439));
        ((e[n] = N.total[r] / S), (t[n] = N.sel[r] / S));
      }
      return { total: e, sel: t };
    }, [N, V, S]),
    H = (0, n.useRef)(null),
    [, He] = (0, n.useState)(0);
  ((!H.current || H.current.total.length !== V) && (H.current = { total: new Float32Array(V), sel: new Float32Array(V) }),
    (0, n.useEffect)(() => {
      let e = H.current,
        t = window.matchMedia(`(prefers-reduced-motion: reduce)`).matches,
        n = 0,
        r = () => {
          let i = !1;
          for (let n = 0; n < V; n++)
            for (let r of [`total`, `sel`]) {
              let a = Ve[r][n] - e[r][n];
              Math.abs(a) > 5e-4 ? ((e[r][n] += t ? a : a * 0.2), (i = !0)) : (e[r][n] = Ve[r][n]);
            }
          (He((e) => e + 1), i && (n = requestAnimationFrame(r)));
        };
      return ((n = requestAnimationFrame(r)), () => cancelAnimationFrame(n));
    }, [Ve, V]));
  let U = (e) => (e / (V - 1)) * B.w,
    W = (e) => B.h * (1 - l(e, 0, o) / o),
    G = H.current,
    Ue = (e, t = V - 1) => Array.from(e.subarray(0, t + 1), (e, t) => [U(t), W(e)]),
    K = A === null ? -1 : Be(A),
    We = M && A !== null && M.length ? M[Math.min(A, M.length) - 1] / S : null,
    Ge = (() => {
      if (We === null || K < 0) return G.total;
      let e = Float32Array.from(G.total),
        t = We - G.total[K];
      for (let n = K; n < V; n++) e[n] = Math.max(0, e[n] + t * Math.exp(-(((n - K) / (V - 1)) * i) / 40));
      return e;
    })(),
    Ke = B.w ? ie(Ue(Ge)) : ``,
    qe = B.w ? ie(Ue(G.sel)) : ``,
    Je = (e) => (e ? `${e} L ${B.w} ${B.h} L 0 ${B.h} Z` : ``),
    q = W(1),
    Ye = W(f),
    J = A === null ? null : (A / i) * B.w,
    Xe = (0, n.useMemo)(() => {
      if (!M || A === null || !B.w) return ``;
      let e = [],
        t = Be(Math.min(A, M.length) - 1);
      for (let n = 0; n <= t; n++) {
        let t = Math.min(M.length - 1, Math.round((n / (V - 1)) * 1439));
        e.push([U(n), W((M[t] ?? 0) / S)]);
      }
      return (e.push([(A / i) * B.w, W((M[Math.min(A, M.length) - 1] ?? 0) / S)]), ie(e));
    }, [M, A, V, B.w, B.h, S]),
    Y = 0;
  for (let e = 1; e < V; e++) G.total[e] > G.total[Y] && (Y = e);
  let Ze = [];
  for (let e = 0; e < V; e++) {
    if (G.total[e] <= 1) continue;
    let t = Ze[Ze.length - 1];
    t && t[1] === e - 1 ? (t[1] = e) : Ze.push([e, e]);
  }
  let Qe = (0, n.useRef)(null),
    $e = (0, n.useRef)(null),
    [et, tt] = (0, n.useState)(null),
    nt = (e) => {
      let t = Qe.current?.getBoundingClientRect();
      return t ? ((e - t.left) / t.width) * i : 0;
    },
    rt = (e, t) => {
      let n = (l(Math.round(t / a) * a, A === null ? 0 : Math.ceil(A / a) * a, 1380) + O) % i,
        r = x.find((t) => t.id === e);
      r && r.at !== n && C(x.map((t) => (t.id === e ? { ...t, at: n } : t)));
    },
    it = (e) => (t) => {
      (D(e.id),
        !j(e) && (($e.current = { id: e.id, offset: nt(t.clientX) - k(e.at) }), tt(e.id), t.currentTarget.setPointerCapture(t.pointerId)));
    },
    at = (e) => {
      let t = $e.current;
      t && rt(t.id, nt(e.clientX) - t.offset);
    },
    ot = () => {
      (($e.current = null), tt(null));
    },
    st = (e) => (t) => {
      if (j(e)) return;
      if (t.key === `Enter`) return (t.preventDefault(), z(e.id));
      if (t.key === `Delete` || t.key === `Backspace`) return (t.preventDefault(), Pe(e.id));
      let n = t.shiftKey ? 60 : 15,
        r = t.key,
        a =
          r === `ArrowRight` || r === `ArrowUp`
            ? k(e.at) + n
            : r === `ArrowLeft` || r === `ArrowDown`
              ? k(e.at) - n
              : r === `PageUp`
                ? k(e.at) + 60
                : r === `PageDown`
                  ? k(e.at) - 60
                  : r === `Home`
                    ? 0
                    : r === `End`
                      ? i
                      : null;
      a !== null && (t.preventDefault(), D(e.id), rt(e.id, a));
    },
    [X, ct] = (0, n.useState)(null),
    lt = (e) => {
      if ($e.current) return ct(null);
      let t = e.currentTarget.getBoundingClientRect(),
        n = ((e.clientX - t.left) / t.width) * i;
      ct(n >= 0 && n < i ? Math.floor(n) : null);
    },
    ut = X === null ? 0 : M && A !== null && X < A ? (M[X] ?? 0) : N.total[X],
    Z = (e) => `${(e / i) * 100}%`,
    Q = P.over.length > 0,
    dt = !Q && P.peak > S * f,
    ft = T.find((e) => e.id === E),
    $ = g ? { ...g, m: k(g.at), load: N.total[k(g.at)] } : null,
    pt = Array.from({ length: 8 }, (e, t) => ({ m: t * 180, label: `${String((h + t * 3) % 24).padStart(2, `0`)}:00` })),
    mt = Q ? `${u(P.over[0][0] + O)}–${u(P.over[P.over.length - 1][1] + O + 1)}` : ``,
    ht = (e) => `${Math.round((e / S) * 100)}%`,
    gt = ({ v: e, w: t }) => (0, r.jsx)(`span`, { className: `ui-rlpc__n`, style: { "--w": t }, children: e }),
    _t = Q
      ? P.overWithout
        ? (0, r.jsxs)(r.Fragment, {
            children: [`Over the limit even without `, ft?.name ?? `this run`, ` – try Spread out, or move another run`],
          })
        : (0, r.jsxs)(r.Fragment, {
            children: [
              ft?.name ?? `This run`,
              ` takes the day over the limit at `,
              u(P.over[0][0] + O),
              `.`,
              I ? (0, r.jsxs)(r.Fragment, { children: [` It fits at `, u(I.at), `.`] }) : null,
            ],
          })
      : F && Math.abs(F.ratio - 1) >= 0.03
        ? (0, r.jsxs)(r.Fragment, {
            children: [
              `Today runs `,
              (0, r.jsx)(gt, { v: `${Math.round(Math.abs(F.ratio - 1) * 100)}%`, w: 3.9 }),
              ` `,
              F.ratio > 1 ? `above` : `below`,
              ` plan – at this pace the peak reaches `,
              (0, r.jsx)(gt, { v: ht(F.peak), w: 4.9 }),
              ` of the limit at `,
              u(F.at + O),
            ],
          })
        : $
          ? $.load >= S / 100
            ? (0, r.jsxs)(r.Fragment, {
                children: [
                  (0, r.jsx)(gt, { v: d($.load), w: 3.9 }),
                  ` / min still running when the `,
                  $.label.toLowerCase(),
                  ` starts at `,
                  u($.at),
                ],
              })
            : (0, r.jsxs)(r.Fragment, { children: [`All quiet by the `, $.label.toLowerCase(), ` at `, u($.at)] })
          : (0, r.jsx)(r.Fragment, { children: `Stays under the limit all day` });
  return (0, r.jsxs)(`div`, {
    ref: Ne,
    className: [`ui-rlpc`, me].filter(Boolean).join(` `),
    "data-over": Q ? `` : void 0,
    "data-gliding": Ce ? `` : void 0,
    style: ft ? { "--ui-rlpc-accent": _e(ft) } : void 0,
    children: [
      (0, r.jsxs)(`header`, {
        className: `ui-rlpc__head`,
        children: [
          (0, r.jsxs)(`div`, {
            className: `ui-rlpc__heading`,
            children: [
              (0, r.jsx)(`h3`, { className: `ui-rlpc__title`, children: pe }),
              (0, r.jsxs)(`p`, {
                className: `ui-rlpc__sub`,
                children: [T.length, ` `, T.length === 1 ? `run` : `runs`, ` · `, d(P.amount), ` tokens · `, d(S), ` / min`],
              }),
            ],
          }),
          (0, r.jsxs)(`div`, {
            className: `ui-rlpc__head-end`,
            children: [
              (0, r.jsx)(`span`, {
                className: `ui-rlpc__badge`,
                "data-state": Q ? `over` : dt ? `close` : `ok`,
                children: Q ? `Over limit · ${mt}` : dt ? `Close to limit · peak ${ht(P.peak)}` : `Under limit · peak ${ht(P.peak)}`,
              }),
              (0, r.jsxs)(`button`, {
                type: `button`,
                className: `ui-rlpc__btn`,
                onClick: Ee,
                disabled: !T.some((e) => !j(e)),
                children: [(0, r.jsx)(le, {}), `Spread out`],
              }),
            ],
          }),
        ],
      }),
      (0, r.jsxs)(`div`, {
        className: `ui-rlpc__body`,
        children: [
          (0, r.jsxs)(`div`, {
            className: `ui-rlpc__row ui-rlpc__row--chart`,
            children: [
              (0, r.jsxs)(`div`, {
                className: `ui-rlpc__scale`,
                "aria-hidden": `true`,
                children: [
                  (0, r.jsx)(`span`, { style: { top: q }, "data-limit": ``, children: d(S) }),
                  (0, r.jsx)(`span`, { style: { top: Ye }, children: d(S * f) }),
                ],
              }),
              (0, r.jsxs)(`div`, {
                ref: Re,
                className: `ui-rlpc__chart`,
                onPointerMove: lt,
                onPointerLeave: () => ct(null),
                children: [
                  (0, r.jsxs)(`svg`, {
                    className: `ui-rlpc__svg`,
                    width: B.w,
                    height: B.h,
                    "aria-hidden": `true`,
                    children: [
                      (0, r.jsxs)(`defs`, {
                        children: [
                          (0, r.jsxs)(`linearGradient`, {
                            id: `${b}-gray`,
                            x1: `0`,
                            y1: `0`,
                            x2: `0`,
                            y2: `1`,
                            children: [
                              (0, r.jsx)(`stop`, { offset: `0`, className: `ui-rlpc__stop-gray` }),
                              (0, r.jsx)(`stop`, { offset: `1`, className: `ui-rlpc__stop-gray`, stopOpacity: `0` }),
                            ],
                          }),
                          (0, r.jsxs)(`linearGradient`, {
                            id: `${b}-blue`,
                            x1: `0`,
                            y1: `0`,
                            x2: `0`,
                            y2: `1`,
                            children: [
                              (0, r.jsx)(`stop`, { offset: `0`, className: `ui-rlpc__stop-blue` }),
                              (0, r.jsx)(`stop`, { offset: `1`, className: `ui-rlpc__stop-blue`, stopOpacity: `0` }),
                            ],
                          }),
                          (0, r.jsxs)(`pattern`, {
                            id: `${b}-hatch`,
                            width: `6`,
                            height: `6`,
                            patternUnits: `userSpaceOnUse`,
                            patternTransform: `rotate(45)`,
                            children: [
                              (0, r.jsx)(`rect`, { className: `ui-rlpc__hatch-bg`, width: `6`, height: `6` }),
                              (0, r.jsx)(`line`, { className: `ui-rlpc__hatch-line`, x1: `0`, y1: `0`, x2: `0`, y2: `6` }),
                            ],
                          }),
                          (0, r.jsx)(`clipPath`, {
                            id: `${b}-over`,
                            children: (0, r.jsx)(`rect`, { x: `0`, y: `0`, width: B.w, height: Math.max(0, q) }),
                          }),
                          (0, r.jsx)(`clipPath`, {
                            id: `${b}-future`,
                            children: (0, r.jsx)(`rect`, { x: J ?? 0, y: `-20`, width: Math.max(0, B.w - (J ?? 0)), height: B.h + 40 }),
                          }),
                        ],
                      }),
                      (0, r.jsx)(`line`, {
                        className: `ui-rlpc__buffer`,
                        x1: `0`,
                        x2: B.w,
                        y1: Math.round(Ye) + 0.5,
                        y2: Math.round(Ye) + 0.5,
                      }),
                      Ze.map(([e, t]) =>
                        (0, r.jsx)(
                          `rect`,
                          {
                            fill: `url(#${b}-hatch)`,
                            x: U(Math.max(0, e - 0.5)),
                            y: `0`,
                            width: Math.max(2, U(Math.min(V - 1, t + 0.5)) - U(Math.max(0, e - 0.5))),
                            height: B.h,
                          },
                          e,
                        ),
                      ),
                      (0, r.jsx)(`path`, { d: Je(Ke), fill: `url(#${b}-gray)`, clipPath: M ? `url(#${b}-future)` : void 0 }),
                      (0, r.jsx)(`path`, { d: Je(qe), fill: `url(#${b}-blue)` }),
                      (0, r.jsx)(`line`, { className: `ui-rlpc__limit`, x1: `0`, x2: B.w, y1: q, y2: q }),
                      (0, r.jsx)(`path`, {
                        className: `ui-rlpc__line`,
                        "data-plan": M ? `` : void 0,
                        d: Ke,
                        clipPath: M ? `url(#${b}-future)` : void 0,
                      }),
                      Xe && (0, r.jsx)(`path`, { className: `ui-rlpc__line`, "data-actual": ``, d: Xe }),
                      (0, r.jsx)(`path`, { className: `ui-rlpc__line`, "data-sel": ``, d: qe }),
                      (0, r.jsx)(`path`, { className: `ui-rlpc__line`, "data-over": ``, d: Ke, clipPath: `url(#${b}-over)` }),
                      $ &&
                        (0, r.jsx)(`line`, {
                          className: `ui-rlpc__checkpoint`,
                          x1: ($.m / i) * B.w,
                          x2: ($.m / i) * B.w,
                          y1: `0`,
                          y2: B.h,
                        }),
                      J !== null && (0, r.jsx)(`line`, { className: `ui-rlpc__now`, x1: J, x2: J, y1: `0`, y2: B.h }),
                      X !== null &&
                        (0, r.jsx)(`line`, { className: `ui-rlpc__guide`, x1: (X / i) * B.w, x2: (X / i) * B.w, y1: `0`, y2: B.h }),
                    ],
                  }),
                  J !== null &&
                    (0, r.jsxs)(`span`, {
                      className: `ui-rlpc__flag`,
                      "data-now": ``,
                      "data-quiet": P.peak > 0 && J !== null && Math.abs((P.peakM / i) * B.w - J) < 110 ? `` : void 0,
                      style: { left: J },
                      "aria-hidden": `true`,
                      children: [`Now `, u(_ ?? 0)],
                    }),
                  $ &&
                    (0, r.jsxs)(`span`, {
                      className: `ui-rlpc__flag`,
                      "data-side": ($.m / i) * B.w + 170 > B.w ? `left` : void 0,
                      "data-quiet": P.peak > 0 && Math.abs(((P.peakM - $.m) / i) * B.w) < 110 ? `` : void 0,
                      style: { left: Z($.m) },
                      "aria-hidden": `true`,
                      children: [$.label, ` `, u($.at)],
                    }),
                  P.peak > 0 &&
                    (0, r.jsxs)(`span`, {
                      className: `ui-rlpc__peak`,
                      "data-over": G.total[Y] > 1 ? `` : void 0,
                      "data-side": Y > (V - 1) * 0.72 ? `left` : void 0,
                      style: { left: U(Y), top: W(G.total[Y]) },
                      "aria-hidden": `true`,
                      children: [(0, r.jsx)(`i`, {}), (0, r.jsxs)(`b`, { children: [`Peak `, d(P.peak), ` · `, u(P.peakM + O)] })],
                    }),
                  X !== null &&
                    (0, r.jsxs)(`span`, {
                      className: `ui-rlpc__tip`,
                      "data-side": X > i * 0.72 ? `left` : void 0,
                      style: { left: Z(X), top: W(ut / S) },
                      "aria-hidden": `true`,
                      children: [u(X + O), ` · `, d(ut), ` / min`, M && A !== null && X < A ? ` measured` : ``],
                    }),
                ],
              }),
            ],
          }),
          (0, r.jsxs)(`div`, {
            className: `ui-rlpc__row ui-rlpc__row--axis`,
            "aria-hidden": `true`,
            children: [
              (0, r.jsx)(`span`, {}),
              (0, r.jsx)(`div`, {
                className: `ui-rlpc__axis`,
                children: pt.map((e) => (0, r.jsx)(`span`, { style: { left: Z(e.m) }, children: e.label }, e.m)),
              }),
            ],
          }),
          (0, r.jsxs)(`div`, {
            className: `ui-rlpc__lanes`,
            role: `group`,
            "aria-label": `Scheduled runs`,
            children: [
              (0, r.jsxs)(`div`, {
                ref: Qe,
                className: `ui-rlpc__lanes-track`,
                "aria-hidden": `true`,
                children: [
                  pt.slice(1).map((e) => (0, r.jsx)(`i`, { className: `ui-rlpc__vline`, style: { left: Z(e.m) } }, e.m)),
                  $ && (0, r.jsx)(`i`, { className: `ui-rlpc__vline`, "data-dashed": ``, style: { left: Z($.m) } }),
                  J !== null && (0, r.jsx)(`i`, { className: `ui-rlpc__vline`, "data-now": ``, style: { left: Z(A ?? 0) } }),
                ],
              }),
              T.map((e) => {
                let t = k(e.at),
                  n = Math.min(re(e), i - t),
                  a = e.id === E,
                  o = j(e),
                  s = o ? (A !== null && A < t + n ? `running` : `done`) : void 0,
                  c = P.over
                    .map(([e, r]) => [Math.max(e, t), Math.min(r + 1, t + n)])
                    .filter(([e, t]) => t > e)
                    .map(([e, r]) => ({ left: (e - t) / n, width: (r - e) / n }));
                return (0, r.jsxs)(
                  `div`,
                  {
                    className: `ui-rlpc__row ui-rlpc__lane`,
                    "data-on": a ? `` : void 0,
                    "data-state": s,
                    "data-fresh": Oe === e.id ? `` : void 0,
                    "data-leaving": Ae.includes(e.id) ? `` : void 0,
                    "data-editing": R === e.id ? `` : void 0,
                    "data-run": e.id,
                    style: { "--k": _e(e) },
                    onPointerDown: () => D(e.id),
                    children: [
                      (0, r.jsxs)(`div`, {
                        className: `ui-rlpc__who`,
                        children: [
                          (0, r.jsx)(ae, { id: e.id }),
                          (0, r.jsx)(`span`, { className: `ui-rlpc__name`, title: e.name, children: e.name }),
                          (0, r.jsx)(`span`, { className: `ui-rlpc__at`, children: s === `running` ? `Running` : u(e.at) }),
                        ],
                      }),
                      (0, r.jsxs)(`div`, {
                        className: `ui-rlpc__slot`,
                        children: [
                          (0, r.jsxs)(`button`, {
                            type: `button`,
                            role: `slider`,
                            className: `ui-rlpc__bar`,
                            "data-on": a ? `` : void 0,
                            "data-state": s,
                            "data-drag": et === e.id ? `` : void 0,
                            "data-tight": (n / i) * B.w < 38 ? `` : void 0,
                            style: { left: `min(${Z(t)}, calc(100% - 18px))`, width: Z(n) },
                            "aria-label": e.name,
                            "aria-valuemin": A ?? 0,
                            "aria-valuemax": 1380,
                            "aria-valuenow": t,
                            "aria-valuetext": `${e.name} starts at ${u(e.at)}, up to ${d(w(e))} tokens a minute${o ? `, already started` : ``}`,
                            "aria-disabled": o || void 0,
                            "aria-describedby": `${b}-verdict`,
                            onPointerDown: it(e),
                            onPointerMove: at,
                            onPointerUp: ot,
                            onPointerCancel: ot,
                            onFocus: () => D(e.id),
                            onKeyDown: st(e),
                            children: [
                              c.map((e) =>
                                (0, r.jsx)(
                                  `span`,
                                  { className: `ui-rlpc__bar-over`, style: { left: `${e.left * 100}%`, width: `${e.width * 100}%` } },
                                  e.left,
                                ),
                              ),
                              (0, r.jsx)(`span`, { className: `ui-rlpc__bar-peak`, children: d(w(e)) }),
                            ],
                          }),
                          !o &&
                            (0, r.jsxs)(`span`, {
                              className: `ui-rlpc__row-tools`,
                              children: [
                                (0, r.jsx)(`button`, {
                                  type: `button`,
                                  className: `ui-rlpc__square`,
                                  "aria-label": `Remove ${e.name}`,
                                  title: `Remove`,
                                  onClick: () => Pe(e.id),
                                  children: (0, r.jsx)(oe, {}),
                                }),
                                (0, r.jsx)(`button`, {
                                  type: `button`,
                                  className: `ui-rlpc__square`,
                                  "data-more": e.id,
                                  "aria-label": `Edit ${e.name}`,
                                  "aria-haspopup": `dialog`,
                                  "aria-expanded": R === e.id,
                                  title: `Edit`,
                                  onClick: () => z((t) => (t === e.id ? null : e.id)),
                                  children: (0, r.jsx)(se, {}),
                                }),
                              ],
                            }),
                          R === e.id &&
                            (0, r.jsxs)(`div`, {
                              ref: Fe,
                              className: `ui-rlpc__editor`,
                              role: `dialog`,
                              "aria-label": `Edit ${e.name}`,
                              onPointerDown: (e) => e.stopPropagation(),
                              onBlur: (e) => {
                                let t = e.relatedTarget;
                                t && !e.currentTarget.contains(t) && !t.closest(`[data-more]`) && z(null);
                              },
                              onKeyDown: (e) => {
                                e.key === `Escape` && (e.stopPropagation(), Le(!0));
                              },
                              children: [
                                (0, r.jsxs)(`label`, {
                                  className: `ui-rlpc__field ui-rlpc__field--wide`,
                                  children: [
                                    (0, r.jsx)(`span`, { children: `Name` }),
                                    (0, r.jsx)(`input`, {
                                      type: `text`,
                                      value: e.name,
                                      onChange: (t) => Ie(e.id, { name: t.target.value }),
                                    }),
                                  ],
                                }),
                                (0, r.jsxs)(`label`, {
                                  className: `ui-rlpc__field`,
                                  children: [
                                    (0, r.jsx)(`span`, { children: `Starts` }),
                                    (0, r.jsx)(`input`, {
                                      type: `time`,
                                      step: 300,
                                      value: u(e.at),
                                      onChange: (t) => {
                                        let [n, r] = t.target.value.split(`:`).map(Number);
                                        Number.isFinite(n) && Number.isFinite(r) && (L(), rt(e.id, k(n * 60 + r)));
                                      },
                                    }),
                                  ],
                                }),
                                (0, r.jsxs)(`label`, {
                                  className: `ui-rlpc__field`,
                                  children: [
                                    (0, r.jsx)(`span`, { children: `Peak` }),
                                    (0, r.jsxs)(`span`, {
                                      className: `ui-rlpc__input-unit`,
                                      children: [
                                        (0, r.jsx)(`input`, {
                                          type: `number`,
                                          min: 1,
                                          step: 1,
                                          value: Math.round(e.peak / 1e3),
                                          onChange: (t) => Ie(e.id, { peak: Math.max(1, Number(t.target.value) || 1) * 1e3 }),
                                        }),
                                        (0, r.jsx)(`i`, { children: `k / min` }),
                                      ],
                                    }),
                                  ],
                                }),
                                (0, r.jsxs)(`label`, {
                                  className: `ui-rlpc__field`,
                                  children: [
                                    (0, r.jsx)(`span`, { children: `Climbs for` }),
                                    (0, r.jsxs)(`span`, {
                                      className: `ui-rlpc__input-unit`,
                                      children: [
                                        (0, r.jsx)(`input`, {
                                          type: `number`,
                                          min: 1,
                                          step: 5,
                                          value: e.rise ?? 30,
                                          onChange: (t) => Ie(e.id, { rise: Math.max(1, Number(t.target.value) || 1) }),
                                        }),
                                        (0, r.jsx)(`i`, { children: `min` }),
                                      ],
                                    }),
                                  ],
                                }),
                                (0, r.jsxs)(`label`, {
                                  className: `ui-rlpc__field`,
                                  children: [
                                    (0, r.jsx)(`span`, { children: `Halves every` }),
                                    (0, r.jsxs)(`span`, {
                                      className: `ui-rlpc__input-unit`,
                                      children: [
                                        (0, r.jsx)(`input`, {
                                          type: `number`,
                                          min: 5,
                                          step: 5,
                                          value: e.halfLife ?? 45,
                                          onChange: (t) => Ie(e.id, { halfLife: Math.max(5, Number(t.target.value) || 5) }),
                                        }),
                                        (0, r.jsx)(`i`, { children: `min` }),
                                      ],
                                    }),
                                  ],
                                }),
                                (0, r.jsx)(`div`, {
                                  className: `ui-rlpc__editor-foot`,
                                  children: (0, r.jsx)(`button`, {
                                    type: `button`,
                                    className: `ui-rlpc__done`,
                                    onClick: () => Le(!0),
                                    children: `Done`,
                                  }),
                                }),
                              ],
                            }),
                        ],
                      }),
                    ],
                  },
                  e.id,
                );
              }),
              !T.length &&
                (0, r.jsxs)(`div`, {
                  className: `ui-rlpc__row ui-rlpc__lane ui-rlpc__empty`,
                  children: [(0, r.jsx)(`span`, {}), (0, r.jsx)(`p`, { children: `No runs planned for today yet` })],
                }),
              (0, r.jsx)(`div`, {
                className: `ui-rlpc__row ui-rlpc__add-row`,
                children: (0, r.jsx)(`div`, {
                  className: `ui-rlpc__who`,
                  children: (0, r.jsxs)(`button`, {
                    type: `button`,
                    className: `ui-rlpc__add`,
                    onClick: De,
                    children: [(0, r.jsx)(ce, {}), `Add run`],
                  }),
                }),
              }),
            ],
          }),
        ],
      }),
      (0, r.jsxs)(`footer`, {
        className: `ui-rlpc__foot`,
        children: [
          (0, r.jsx)(`p`, { id: `${b}-verdict`, className: `ui-rlpc__verdict`, "aria-live": `polite`, children: _t }),
          I &&
            (0, r.jsxs)(`button`, {
              type: `button`,
              className: `ui-rlpc__fix`,
              onClick: () => {
                (L(), rt(I.run.id, k(I.at)));
              },
              children: [`Move to `, u(I.at)],
            }),
        ],
      }),
    ],
  });
}

export { h };
export const RateLimitPlanner = _;
export default RateLimitPlanner;
