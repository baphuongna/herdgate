// @ts-nocheck
"use client";
// Reconstructed from the public affectUI demo bundle for diff-timeline.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

const n = React,
  r = JSXRuntime,
  i = (e, t, n) => Math.min(n, Math.max(t, e)),
  a = (e) => {
    let t = Math.max(0, Math.round(e));
    return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, `0`)}`;
  },
  o = (e, t) => `${t}${e.toLocaleString(`en-US`)}`,
  s = (e, t) =>
    e >= 1e3 ? `${t}${+(e / 1e3).toFixed(e >= 1e4 ? 0 : 1)}k` : `${t}${e}`,
  c = (e, t = !1) =>
    e >= 1e4 || (t && e > 0)
      ? `${+(e / 1e3).toFixed(e >= 1e5 ? 0 : 1)}k`
      : e.toLocaleString(`en-US`),
  l = (e) =>
    [15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200].find(
      (t) => e / t <= 6,
    ) ?? 14400,
  u = (e) => {
    let t = e.lastIndexOf(`/`);
    return { dir: t >= 0 ? e.slice(0, t + 1) : ``, name: e.slice(t + 1) };
  },
  ee = (e) => {
    let t = Math.max(30, e) * 1.04,
      n = Math.max(1, 10 ** Math.floor(Math.log10(t / 4)));
    for (let e of [1, 2, 2.5, 5, 10]) {
      let r = e * n,
        i = Math.ceil(t / r);
      if (i <= 4) return { step: r, rows: Math.max(3, i) };
    }
    return { step: 10 * n, rows: 4 };
  },
  te = (e) => (e <= 0 ? 0 : e >= 1 ? 1 : e * e * (3 - 2 * e)),
  d = [0, 120, 240, 120, 240, 360, 240, 360, 480],
  f = (e) => {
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
function ne({ id: e, busy: t }) {
  return (0, r.jsx)(`span`, {
    className: `ui-dtlc__mark`,
    "data-busy": t ? `` : void 0,
    "aria-hidden": `true`,
    children: f(e).map((e, t) =>
      (0, r.jsx)(
        `i`,
        { "data-on": e ? `` : void 0, style: { animationDelay: `${d[t]}ms` } },
        t,
      ),
    ),
  });
}
var p = 236,
  re = (e) =>
    e.added + e.removed === 0 ? `bin` : e.added >= e.removed ? `add` : `del`,
  m = (e) => {
    let t = e.slice(e.lastIndexOf(`/`) + 1),
      n = t.includes(`.`) ? t.slice(t.lastIndexOf(`.`) + 1).toLowerCase() : ``;
    return n
      ? [`csv`, `xls`, `xlsx`, `ods`, `tsv`].includes(n)
        ? `sheet`
        : [`png`, `jpg`, `jpeg`, `gif`, `webp`, `svg`, `avif`, `ico`].includes(
              n,
            )
          ? `image`
          : [
                `json`,
                `yaml`,
                `yml`,
                `js`,
                `ts`,
                `tsx`,
                `jsx`,
                `mjs`,
                `py`,
                `sh`,
                `toml`,
                `sql`,
                `css`,
                `scss`,
                `html`,
              ].includes(n)
            ? `code`
            : `doc`
      : `folder`;
  },
  h = `M3.3 1h3.9L10 3.8v6.4c0 .72-.58 1.3-1.3 1.3H3.3c-.72 0-1.3-.58-1.3-1.3V2.3C2 1.58 2.58 1 3.3 1Z`,
  g = `M7.2 1v1.8c0 .55.45 1 1 1H10Z`;
function ie({ file: e }) {
  let t = m(e);
  return (0, r.jsx)(`svg`, {
    className: `ui-dtlc__glyph`,
    "data-type": t,
    width: `14`,
    height: `14`,
    viewBox: `0 0 12 12`,
    fill: `none`,
    "aria-hidden": `true`,
    children:
      t === `folder`
        ? (0, r.jsxs)(r.Fragment, {
            children: [
              (0, r.jsx)(`path`, {
                d: `M1.4 3.1c0-.72.58-1.3 1.3-1.3h1.72c.38 0 .73.19.94.5l.6.9h3.34c.72 0 1.3.58 1.3 1.3V6H1.4Z`,
                fill: `currentColor`,
              }),
              (0, r.jsx)(`path`, {
                d: `M1 6.95C.86 6.3 1.36 5.7 2.02 5.7h7.96c.66 0 1.16.6 1.02 1.25l-.5 2.4a1.3 1.3 0 0 1-1.27 1.05H2.77A1.3 1.3 0 0 1 1.5 9.35Z`,
                fill: `currentColor`,
                opacity: `0.45`,
              }),
            ],
          })
        : (0, r.jsxs)(r.Fragment, {
            children: [
              (0, r.jsx)(`path`, {
                d: h,
                fill: `currentColor`,
                opacity: `0.45`,
              }),
              (0, r.jsx)(`path`, { d: g, fill: `currentColor` }),
              t === `sheet`
                ? (0, r.jsxs)(r.Fragment, {
                    children: [
                      (0, r.jsx)(`rect`, {
                        x: `3.4`,
                        y: `5.6`,
                        width: `2.3`,
                        height: `1.6`,
                        rx: `0.4`,
                        fill: `currentColor`,
                      }),
                      (0, r.jsx)(`rect`, {
                        x: `6.3`,
                        y: `5.6`,
                        width: `2.3`,
                        height: `1.6`,
                        rx: `0.4`,
                        fill: `currentColor`,
                      }),
                      (0, r.jsx)(`rect`, {
                        x: `3.4`,
                        y: `7.8`,
                        width: `2.3`,
                        height: `1.6`,
                        rx: `0.4`,
                        fill: `currentColor`,
                      }),
                      (0, r.jsx)(`rect`, {
                        x: `6.3`,
                        y: `7.8`,
                        width: `2.3`,
                        height: `1.6`,
                        rx: `0.4`,
                        fill: `currentColor`,
                      }),
                    ],
                  })
                : (0, r.jsx)(`path`, {
                    d: `M4 6.6h4M4 8.6h2.6`,
                    stroke: `currentColor`,
                    strokeWidth: `1.1`,
                    strokeLinecap: `round`,
                  }),
            ],
          }),
  });
}
function _({
  agent: e,
  context: t,
  edits: d,
  elapsed: f,
  live: m = !1,
  duration: h,
  maxRows: g = 7,
  className: _,
}) {
  let v = (0, n.useId)().replace(/[^a-zA-Z0-9_-]/g, ``),
    y = (0, n.useMemo)(() => [...d].sort((e, t) => e.at - t.at), [d]),
    b = y.length ? y[y.length - 1].at : 0,
    x = f ?? b,
    S = (0, n.useMemo)(() => y.filter((e) => e.at <= x), [y, x]),
    C = h ?? Math.max(60, Math.ceil((b * 1.04 + 1) / 60) * 60),
    w = C * 0.03,
    { step: T, rows: E } = ee(
      (0, n.useMemo)(() => {
        let e = 0,
          t = 0;
        for (let n of y) ((e += n.added), (t += n.removed));
        return Math.max(e, t);
      }, [y]),
    ),
    D = T * E,
    O = Array.from({ length: E + 1 }, (e, t) => E - t),
    k = (0, n.useMemo)(() => [...new Set(y.map((e) => e.file))], [y]),
    oe = (0, n.useMemo)(() => {
      let e = new Map();
      for (let t of y)
        e.set(t.file, (e.get(t.file) ?? 0) + t.added + t.removed);
      return Math.max(1, ...e.values());
    }, [y]),
    [A, j] = (0, n.useState)(null),
    se = (0, n.useMemo)(() => {
      let e = new Map();
      for (let t of y) {
        let n = e.get(t.file) ?? [0, 0];
        e.set(t.file, [n[0] + t.added, n[1] + t.removed]);
      }
      let t = (t) =>
        Math.max(
          6,
          ...[...e.values()].map(([e, n]) =>
            e + n === 0 ? 6 : t(e, `+`).length + t(n, `−`).length + 1,
          ),
        );
      return { full: t(o), brief: t(s) };
    }, [y]),
    M = (0, n.useMemo)(() => {
      let e = 0,
        t = 0;
      for (let n of S) ((e += n.added), (t += n.removed));
      return {
        added: e,
        removed: t,
        files: new Set(S.map((e) => e.file)).size,
      };
    }, [S]),
    N = (0, n.useRef)(null),
    [P, ce] = (0, n.useState)({ w: 0, h: 0 });
  (0, n.useLayoutEffect)(() => {
    let e = N.current;
    if (!e) return;
    let t = () => ce({ w: e.clientWidth, h: e.clientHeight });
    t();
    let n = new ResizeObserver(t);
    return (n.observe(e), () => n.disconnect());
  }, []);
  let F = (e) => (i(e, 0, C) / C) * P.w,
    I = (e) => P.h * (1 - i(e, 0, D) / D),
    le = (e) => `${(i(e, 0, C) / C) * 100}%`,
    L = (e) => {
      let t = 0,
        n = 0;
      for (let r of S) {
        if (r.at > e) break;
        let i = te((e - r.at) / w);
        ((t += r.added * i), (n += r.removed * i));
      }
      return { a: t, r: n };
    },
    R = i(x, 0, C),
    z = (0, n.useMemo)(() => {
      if (!P.w) return { add: ``, del: ``, net: `` };
      let e = F(R),
        t = [];
      for (let n = 0; n < e; n += 2) t.push(n);
      t.push(e);
      let n = [],
        r = [],
        i = [];
      return (
        t.forEach((e, t) => {
          let { a, r: o } = L((e / P.w) * C),
            s = t ? `L` : `M`;
          (n.push(`${s}${e.toFixed(1)} ${I(a).toFixed(1)}`),
            r.push(`${s}${e.toFixed(1)} ${I(o).toFixed(1)}`),
            i.push(`${s}${e.toFixed(1)} ${I(a - o).toFixed(1)}`));
        }),
        { add: n.join(``), del: r.join(``), net: i.join(``) }
      );
    }, [S, R, P.w, P.h, C, D]),
    B = (e) => (e ? `${e}L${F(R).toFixed(1)} ${P.h}L0 ${P.h}Z` : ``),
    V = L(R),
    [H, U] = (0, n.useState)(null),
    W = H !== null && H < S.length ? H : null,
    ue = (e, t) => {
      if (!S.length) return null;
      let n = ((e - t.left) / t.width) * C,
        r = 0;
      for (let e = 1; e < S.length; e++)
        Math.abs(S[e].at - n) < Math.abs(S[r].at - n) && (r = e);
      return r;
    },
    G = (e) => {
      let t = N.current?.getBoundingClientRect();
      t && U(ue(e.clientX, t));
    },
    de = (e) => {
      if (!S.length) return;
      let t = S.length,
        n = W ?? t,
        r =
          e.key === `ArrowRight`
            ? Math.min(t - 1, W === null ? t - 1 : n + 1)
            : e.key === `ArrowLeft`
              ? Math.max(0, n - 1)
              : e.key === `Home`
                ? 0
                : e.key === `End`
                  ? t - 1
                  : e.key === `Escape`
                    ? null
                    : void 0;
      r !== void 0 && (e.preventDefault(), U(r));
    },
    K = W === null ? null : S[W],
    q = K ? Math.min(K.at + w, R) : 0,
    J = K ? L(q) : null,
    Y = K ? F(q) : 0,
    fe = Y > P.w / 2,
    pe = K ? i(fe ? Y - 14 - p : Y + 14, -36, Math.max(-36, P.w - p)) : 0,
    X = S[S.length - 1],
    Z = m && X ? u(X.file) : null,
    Q = m && X ? k.indexOf(X.file) : -1,
    me = (0, n.useRef)(null);
  (0, n.useEffect)(() => {
    let e = me.current;
    if (!e || Q < 0 || e.scrollHeight <= e.clientHeight) return;
    let t = e.querySelector(`li`)?.offsetHeight ?? 30,
      n = Q * t;
    if (n < e.scrollTop || n + t > e.scrollTop + e.clientHeight) {
      let r = window.matchMedia(`(prefers-reduced-motion: reduce)`).matches;
      e.scrollTo({
        top: n - e.clientHeight / 2 + t / 2,
        behavior: r ? `auto` : `smooth`,
      });
    }
  }, [Q]);
  let he = l(C),
    ge = Array.from({ length: Math.floor(C / he) + 1 }, (e, t) => t * he),
    $ = M.added - M.removed;
  return (0, r.jsxs)(`section`, {
    className: [`ui-dtlc`, _].filter(Boolean).join(` `),
    "data-live": m ? `` : void 0,
    children: [
      (0, r.jsxs)(`header`, {
        className: `ui-dtlc__head`,
        children: [
          (0, r.jsx)(`span`, {
            className: `ui-dtlc__tile`,
            children: (0, r.jsx)(ne, { id: e.id, busy: m }),
          }),
          (0, r.jsxs)(`div`, {
            className: `ui-dtlc__heading`,
            children: [
              (0, r.jsxs)(`h3`, {
                className: `ui-dtlc__title`,
                title: t ? `${e.name} · ${t}` : e.name,
                children: [
                  (0, r.jsx)(`span`, {
                    className: `ui-dtlc__name`,
                    children: e.name,
                  }),
                  t &&
                    (0, r.jsxs)(`span`, {
                      className: `ui-dtlc__context`,
                      children: [` · `, t],
                    }),
                ],
              }),
              (0, r.jsx)(`p`, {
                className: `ui-dtlc__status`,
                "aria-live": `polite`,
                children: Z
                  ? (0, r.jsxs)(r.Fragment, {
                      children: [
                        (0, r.jsx)(`span`, {
                          className: `ui-dtlc__editing`,
                          children: `Editing`,
                        }),
                        (0, r.jsx)(`span`, {
                          className: `ui-dtlc__dir`,
                          children: Z.dir,
                        }),
                        (0, r.jsx)(`span`, {
                          className: `ui-dtlc__file`,
                          children: Z.name,
                        }),
                      ],
                    })
                  : S.length
                    ? `Done · ${S.length} ${S.length === 1 ? `edit` : `edits`} in ${a(x)}`
                    : m
                      ? `Waiting for the first edit…`
                      : `No edits`,
              }),
            ],
          }),
          (0, r.jsxs)(`p`, {
            className: `ui-dtlc__totals`,
            children: [
              (0, r.jsx)(`span`, {
                className: `ui-dtlc__add`,
                children: o(M.added, `+`),
              }),
              (0, r.jsx)(`span`, {
                className: `ui-dtlc__del`,
                children: o(M.removed, `−`),
              }),
              (0, r.jsxs)(`span`, {
                className: `ui-dtlc__across`,
                children: [
                  `across `,
                  M.files,
                  ` `,
                  M.files === 1 ? `file` : `files`,
                ],
              }),
            ],
          }),
        ],
      }),
      (0, r.jsxs)(`div`, {
        className: `ui-dtlc__body`,
        children: [
          (0, r.jsx)(`div`, {
            className: `ui-dtlc__scale`,
            "aria-hidden": `true`,
            children: O.map((e) =>
              (0, r.jsx)(
                `span`,
                {
                  style: { top: `${((E - e) / E) * 100}%` },
                  children: D >= 1e4 ? c(e * T, !0) : c(e * T),
                },
                e,
              ),
            ),
          }),
          (0, r.jsxs)(`div`, {
            className: `ui-dtlc__main`,
            tabIndex: 0,
            role: `group`,
            "aria-label": `${e.name} – lines added and removed over time; use the arrow keys to step through the edits`,
            "aria-describedby": `${v}-tip`,
            "data-hover": K ? `` : void 0,
            onPointerMove: G,
            onPointerDown: G,
            onPointerLeave: () => U(null),
            onFocus: (e) => {
              e.currentTarget.matches(`:focus-visible`) &&
                S.length &&
                U(S.length - 1);
            },
            onBlur: () => U(null),
            onKeyDown: de,
            children: [
              (0, r.jsxs)(`div`, {
                ref: N,
                className: `ui-dtlc__chart`,
                children: [
                  (0, r.jsxs)(`svg`, {
                    className: `ui-dtlc__svg`,
                    width: P.w,
                    height: P.h,
                    "aria-hidden": `true`,
                    children: [
                      (0, r.jsxs)(`defs`, {
                        children: [
                          (0, r.jsxs)(`linearGradient`, {
                            id: `${v}-add`,
                            x1: `0`,
                            y1: `0`,
                            x2: `0`,
                            y2: `1`,
                            children: [
                              (0, r.jsx)(`stop`, {
                                offset: `0`,
                                className: `ui-dtlc__stop-add`,
                              }),
                              (0, r.jsx)(`stop`, {
                                offset: `1`,
                                className: `ui-dtlc__stop-add`,
                                stopOpacity: `0`,
                              }),
                            ],
                          }),
                          (0, r.jsxs)(`linearGradient`, {
                            id: `${v}-del`,
                            x1: `0`,
                            y1: `0`,
                            x2: `0`,
                            y2: `1`,
                            children: [
                              (0, r.jsx)(`stop`, {
                                offset: `0`,
                                className: `ui-dtlc__stop-del`,
                              }),
                              (0, r.jsx)(`stop`, {
                                offset: `1`,
                                className: `ui-dtlc__stop-del`,
                                stopOpacity: `0`,
                              }),
                            ],
                          }),
                        ],
                      }),
                      O.filter(Boolean).map((e) => {
                        let t = Math.round(I(e * T)) + 0.5;
                        return (0, r.jsx)(
                          `line`,
                          {
                            className: `ui-dtlc__grid`,
                            x1: `0`,
                            x2: P.w,
                            y1: t,
                            y2: t,
                          },
                          e,
                        );
                      }),
                      (0, r.jsx)(`line`, {
                        className: `ui-dtlc__base`,
                        x1: `0`,
                        x2: P.w,
                        y1: P.h - 0.5,
                        y2: P.h - 0.5,
                      }),
                      (0, r.jsx)(`path`, {
                        d: B(z.add),
                        fill: `url(#${v}-add)`,
                      }),
                      (0, r.jsx)(`path`, {
                        d: B(z.del),
                        fill: `url(#${v}-del)`,
                      }),
                      (0, r.jsx)(`path`, {
                        className: `ui-dtlc__line`,
                        "data-kind": `net`,
                        d: z.net,
                      }),
                      (0, r.jsx)(`path`, {
                        className: `ui-dtlc__line`,
                        "data-kind": `del`,
                        d: z.del,
                      }),
                      (0, r.jsx)(`path`, {
                        className: `ui-dtlc__line`,
                        "data-kind": `add`,
                        d: z.add,
                      }),
                      m &&
                        S.length > 0 &&
                        (0, r.jsx)(`line`, {
                          className: `ui-dtlc__now`,
                          x1: F(R),
                          x2: F(R),
                          y1: `0`,
                          y2: P.h,
                        }),
                    ],
                  }),
                  S.length > 0 &&
                    P.w > 0 &&
                    !K &&
                    (0, r.jsxs)(r.Fragment, {
                      children: [
                        (0, r.jsx)(`span`, {
                          className: `ui-dtlc__dot`,
                          "data-kind": `net`,
                          style: { left: F(R), top: I(V.a - V.r) },
                          "aria-hidden": `true`,
                        }),
                        (0, r.jsx)(`span`, {
                          className: `ui-dtlc__dot`,
                          "data-kind": `del`,
                          "data-glow": m ? `` : void 0,
                          style: { left: F(R), top: I(V.r) },
                          "aria-hidden": `true`,
                        }),
                        (0, r.jsx)(`span`, {
                          className: `ui-dtlc__dot`,
                          "data-kind": `add`,
                          "data-glow": m ? `` : void 0,
                          style: { left: F(R), top: I(V.a) },
                          "aria-hidden": `true`,
                        }),
                      ],
                    }),
                  !S.length &&
                    m &&
                    (0, r.jsx)(`span`, {
                      className: `ui-dtlc__dot`,
                      "data-kind": `wait`,
                      "data-glow": ``,
                      style: { left: 0, top: P.h },
                      "aria-hidden": `true`,
                    }),
                  A &&
                    S.filter((e) => e.file === A).map((e, t) =>
                      (0, r.jsx)(
                        `span`,
                        {
                          className: `ui-dtlc__pin`,
                          "data-kind": re(e),
                          style: { left: F(e.at) },
                          "aria-hidden": `true`,
                        },
                        t,
                      ),
                    ),
                  K &&
                    J &&
                    (0, r.jsxs)(r.Fragment, {
                      children: [
                        (0, r.jsx)(`span`, {
                          className: `ui-dtlc__dot`,
                          "data-kind": `del`,
                          style: { left: Y, top: I(J.r) },
                          "aria-hidden": `true`,
                        }),
                        (0, r.jsx)(`span`, {
                          className: `ui-dtlc__dot`,
                          "data-kind": `add`,
                          style: { left: Y, top: I(J.a) },
                          "aria-hidden": `true`,
                        }),
                      ],
                    }),
                ],
              }),
              (0, r.jsx)(`div`, {
                className: `ui-dtlc__axis`,
                "aria-hidden": `true`,
                children: ge.map((e) =>
                  (0, r.jsx)(
                    `span`,
                    {
                      style: { left: le(e) },
                      "data-edge": e === 0 ? `start` : e >= C ? `end` : void 0,
                      children: a(e),
                    },
                    e,
                  ),
                ),
              }),
              K &&
                (0, r.jsx)(`span`, {
                  className: `ui-dtlc__guide`,
                  style: { left: Y },
                  "aria-hidden": `true`,
                }),
              (0, r.jsx)(`div`, {
                id: `${v}-tip`,
                className: `ui-dtlc__tip`,
                "data-open": K ? `` : void 0,
                style: { left: pe },
                role: `status`,
                "aria-live": `polite`,
                children:
                  K &&
                  J &&
                  (0, r.jsxs)(r.Fragment, {
                    children: [
                      (0, r.jsxs)(`p`, {
                        className: `ui-dtlc__tip-head`,
                        children: [
                          (0, r.jsxs)(`span`, {
                            className: `ui-dtlc__tip-path`,
                            children: [
                              (0, r.jsx)(`span`, {
                                className: `ui-dtlc__dir`,
                                children: u(K.file).dir,
                              }),
                              (0, r.jsx)(`span`, {
                                className: `ui-dtlc__file`,
                                children: u(K.file).name,
                              }),
                            ],
                          }),
                          (0, r.jsx)(`span`, {
                            className: `ui-dtlc__tip-time`,
                            children: a(K.at),
                          }),
                        ],
                      }),
                      (0, r.jsxs)(`dl`, {
                        className: `ui-dtlc__tip-rows`,
                        children: [
                          (0, r.jsxs)(`div`, {
                            "data-kind": `add`,
                            children: [
                              (0, r.jsx)(`dt`, { children: `Added` }),
                              (0, r.jsxs)(`dd`, {
                                children: [
                                  (0, r.jsx)(`b`, {
                                    children: Math.round(J.a).toLocaleString(
                                      `en-US`,
                                    ),
                                  }),
                                  (0, r.jsx)(`span`, {
                                    children: o(K.added, `+`),
                                  }),
                                ],
                              }),
                            ],
                          }),
                          (0, r.jsxs)(`div`, {
                            "data-kind": `del`,
                            children: [
                              (0, r.jsx)(`dt`, { children: `Removed` }),
                              (0, r.jsxs)(`dd`, {
                                children: [
                                  (0, r.jsx)(`b`, {
                                    children: Math.round(J.r).toLocaleString(
                                      `en-US`,
                                    ),
                                  }),
                                  (0, r.jsx)(`span`, {
                                    children: o(K.removed, `−`),
                                  }),
                                ],
                              }),
                            ],
                          }),
                        ],
                      }),
                      K.added + K.removed === 0
                        ? (0, r.jsx)(`p`, {
                            className: `ui-dtlc__tip-note`,
                            children: `Binary file changed`,
                          })
                        : K.diff &&
                          K.diff.length > 0 &&
                          (0, r.jsx)(`pre`, {
                            className: `ui-dtlc__diff`,
                            "aria-label": `Changed lines`,
                            children: K.diff
                              .slice(0, 4)
                              .map((e, t) =>
                                (0, r.jsxs)(
                                  `code`,
                                  {
                                    "data-kind": e.kind,
                                    children: [
                                      (0, r.jsx)(`span`, {
                                        "aria-hidden": `true`,
                                        children:
                                          e.kind === `add`
                                            ? `+`
                                            : e.kind === `del`
                                              ? `−`
                                              : ` `,
                                      }),
                                      e.text,
                                    ],
                                  },
                                  t,
                                ),
                              ),
                          }),
                    ],
                  }),
              }),
            ],
          }),
        ],
      }),
      (0, r.jsx)(`div`, {
        className: `ui-dtlc__files`,
        "data-hover": K || A ? `` : void 0,
        style: {
          "--ui-dtlc-rows": Math.max(1, Math.min(k.length, g)),
          "--ui-dtlc-count": `${se.full}ch`,
          "--ui-dtlc-count-brief": `${se.brief}ch`,
        },
        children: (0, r.jsxs)(`div`, {
          ref: me,
          className: `ui-dtlc__scroll`,
          "data-more": k.length > g ? `` : void 0,
          tabIndex: k.length > g ? 0 : void 0,
          role: k.length > g ? `region` : void 0,
          "aria-label": k.length > g ? `Files, ${k.length}` : void 0,
          children: [
            Q >= 0 &&
              (0, r.jsx)(`span`, {
                className: `ui-dtlc__current`,
                style: { transform: `translateY(${Q * 100}%)` },
                "aria-hidden": `true`,
              }),
            k.length === 0 &&
              (0, r.jsx)(`p`, {
                className: `ui-dtlc__none`,
                children: m
                  ? `Files show up here as the agent edits them`
                  : `No files changed`,
              }),
            (0, r.jsx)(`ul`, {
              "aria-label": `Files`,
              children: k.map((e) => {
                let t = S.filter((t) => t.file === e);
                if (!t.length)
                  return (0, r.jsx)(
                    `li`,
                    { className: `ui-dtlc__row`, "aria-hidden": `true` },
                    e,
                  );
                let n = t.reduce((e, t) => e + t.added, 0),
                  i = t.reduce((e, t) => e + t.removed, 0),
                  { dir: a, name: c } = u(e),
                  l = (K && K.file === e) || A === e;
                return (0, r.jsxs)(
                  `li`,
                  {
                    className: `ui-dtlc__row`,
                    "data-in": ``,
                    "data-on": l ? `` : void 0,
                    "data-now": m && X?.file === e ? `` : void 0,
                    onPointerEnter: () => j(e),
                    onPointerLeave: () => j(null),
                    children: [
                      (0, r.jsx)(ie, { file: e }),
                      (0, r.jsxs)(`span`, {
                        className: `ui-dtlc__path`,
                        title: e,
                        children: [
                          (0, r.jsx)(`span`, {
                            className: `ui-dtlc__dir`,
                            children: a,
                          }),
                          (0, r.jsx)(`span`, {
                            className: `ui-dtlc__file`,
                            children: c,
                          }),
                        ],
                      }),
                      (0, r.jsx)(`span`, {
                        className: `ui-dtlc__track`,
                        "aria-hidden": `true`,
                        children: (0, r.jsx)(`span`, {
                          className: `ui-dtlc__bar`,
                          style: {
                            width: `${(Math.max(n + i, 1) / oe) * 100}%`,
                          },
                          children: t.map((e, t) =>
                            e.added + e.removed === 0
                              ? (0, r.jsx)(
                                  `i`,
                                  {
                                    className: `ui-dtlc__piece`,
                                    "data-kind": `bin`,
                                    "data-on": K === e ? `` : void 0,
                                    style: { flexGrow: 0 },
                                  },
                                  t,
                                )
                              : (0, r.jsxs)(
                                  `span`,
                                  {
                                    className: `ui-dtlc__edit`,
                                    "data-on": K === e ? `` : void 0,
                                    style: { flexGrow: e.added + e.removed },
                                    children: [
                                      e.added > 0 &&
                                        (0, r.jsx)(`i`, {
                                          className: `ui-dtlc__piece`,
                                          "data-kind": `add`,
                                          style: { flexGrow: e.added },
                                        }),
                                      e.removed > 0 &&
                                        (0, r.jsx)(`i`, {
                                          className: `ui-dtlc__piece`,
                                          "data-kind": `del`,
                                          style: { flexGrow: e.removed },
                                        }),
                                    ],
                                  },
                                  t,
                                ),
                          ),
                        }),
                      }),
                      (0, r.jsx)(`span`, {
                        className: `ui-dtlc__count`,
                        children:
                          n + i === 0
                            ? (0, r.jsx)(`span`, {
                                className: `ui-dtlc__bin`,
                                children: `binary`,
                              })
                            : (0, r.jsxs)(r.Fragment, {
                                children: [
                                  (0, r.jsxs)(`span`, {
                                    "data-kind": `add`,
                                    "data-zero": n ? void 0 : ``,
                                    children: [
                                      (0, r.jsx)(`span`, {
                                        className: `ui-dtlc__full`,
                                        children: o(n, `+`),
                                      }),
                                      (0, r.jsx)(`span`, {
                                        className: `ui-dtlc__brief`,
                                        children: s(n, `+`),
                                      }),
                                    ],
                                  }),
                                  (0, r.jsxs)(`span`, {
                                    "data-kind": `del`,
                                    "data-zero": i ? void 0 : ``,
                                    children: [
                                      (0, r.jsx)(`span`, {
                                        className: `ui-dtlc__full`,
                                        children: o(i, `−`),
                                      }),
                                      (0, r.jsx)(`span`, {
                                        className: `ui-dtlc__brief`,
                                        children: s(i, `−`),
                                      }),
                                    ],
                                  }),
                                ],
                              }),
                      }),
                    ],
                  },
                  e,
                );
              }),
            }),
          ],
        }),
      }),
      (0, r.jsxs)(`footer`, {
        className: `ui-dtlc__foot`,
        children: [
          (0, r.jsx)(`span`, {
            className: `ui-dtlc__key`,
            "data-kind": `add`,
            children: `Added`,
          }),
          (0, r.jsx)(`span`, {
            className: `ui-dtlc__key`,
            "data-kind": `del`,
            children: `Removed`,
          }),
          (0, r.jsxs)(`span`, {
            className: `ui-dtlc__key`,
            "data-kind": `net`,
            children: [
              `Net `,
              (0, r.jsx)(`b`, { children: $ >= 0 ? o($, `+`) : o(-$, `−`) }),
            ],
          }),
        ],
      }),
    ],
  });
}
var ae = "",
  v = [
    {
      at: 6,
      file: `app/page.tsx`,
      added: 22,
      removed: 0,
      diff: [
        {
          kind: `add`,
          text: `import { LandingPage } from "@/components/landing-page";`,
        },
        { kind: `add`, text: `export default function Page() {` },
      ],
    },
    {
      at: 14,
      file: `components/landing-page.tsx`,
      added: 38,
      removed: 0,
      diff: [
        { kind: `add`, text: `export function LandingPage() {` },
        { kind: `add`, text: `  return <main className="landing">` },
      ],
    },
    {
      at: 30,
      file: `components/hero.tsx`,
      added: 44,
      removed: 0,
      diff: [
        { kind: `add`, text: `export function Hero({ title }: HeroProps) {` },
        { kind: `add`, text: `  return <section className="hero">` },
      ],
    },
    {
      at: 46,
      file: `components/pricing.tsx`,
      added: 6,
      removed: 28,
      diff: [
        { kind: `del`, text: `const PLANS = [{ name: "Starter", price: 9 },` },
        { kind: `del`, text: `  { name: "Team", price: 29 }];` },
        { kind: `add`, text: `import { PLANS } from "@/lib/plans";` },
      ],
    },
    {
      at: 58,
      file: `lib/brand.ts`,
      added: 16,
      removed: 4,
      diff: [
        { kind: `del`, text: `export const accent = "#3b82f6";` },
        { kind: `add`, text: `export const accent = "var(--brand-accent)";` },
      ],
    },
    {
      at: 70,
      file: `components/landing-page.tsx`,
      added: 12,
      removed: 8,
      diff: [
        { kind: `del`, text: `  <Hero />` },
        { kind: `add`, text: `  <Hero title="Ship faster" />` },
        { kind: `add`, text: `  <Pricing />` },
      ],
    },
    { at: 84, file: `public/hero.png`, added: 0, removed: 0 },
    {
      at: 98,
      file: `app/page.tsx`,
      added: 14,
      removed: 10,
      diff: [
        { kind: `del`, text: `export const revalidate = 0;` },
        { kind: `add`, text: `export const revalidate = 3600;` },
      ],
    },
    {
      at: 118,
      file: `components/hero.tsx`,
      added: 26,
      removed: 6,
      diff: [
        { kind: `ctx`, text: `  <section className="hero">` },
        { kind: `add`, text: `    <h1>{title}</h1>` },
        { kind: `add`, text: `    <p className="hero__lead">{lead}</p>` },
      ],
    },
    {
      at: 132,
      file: `components/pricing.tsx`,
      added: 20,
      removed: 12,
      diff: [
        { kind: `del`, text: `{PLANS.map((p) => <li>{p.name}</li>)}` },
        {
          kind: `add`,
          text: `{PLANS.map((p) => <PlanCard key={p.id} plan={p} />)}`,
        },
      ],
    },
    {
      at: 152,
      file: `components/landing-page.tsx`,
      added: 24,
      removed: 6,
      diff: [
        { kind: `add`, text: `  <Testimonials />` },
        { kind: `add`, text: `  <Faq items={faq} />` },
      ],
    },
    {
      at: 162,
      file: `components/hero.test.tsx`,
      added: 58,
      removed: 0,
      diff: [
        { kind: `add`, text: `it("renders the title", () => {` },
        { kind: `add`, text: `  render(<Hero title="Ship faster" />);` },
      ],
    },
    {
      at: 188,
      file: `components/hero.tsx`,
      added: 6,
      removed: 9,
      diff: [
        { kind: `del`, text: `<Image src="/hero.png" priority alt="" />` },
        { kind: `add`, text: `<Image` },
        {
          kind: `add`,
          text: `  src="/hero.png" priority alt="Product preview"`,
        },
      ],
    },
    {
      at: 200,
      file: `lib/brand.ts`,
      added: 4,
      removed: 11,
      diff: [
        { kind: `del`, text: `export const legacyColors = {` },
        { kind: `add`, text: `export const colors = tokens.color;` },
      ],
    },
    {
      at: 212,
      file: `components/hero.test.tsx`,
      added: 28,
      removed: 0,
      diff: [
        { kind: `add`, text: `it("loads the hero image eagerly", () => {` },
        {
          kind: `add`,
          text: `  expect(img).toHaveAttribute("fetchpriority", "high");`,
        },
      ],
    },
  ],
  y = 226,
  b = 18;
function x() {
  let [e, t] = (0, n.useState)(y),
    i = (0, n.useRef)(!0);
  (0, n.useEffect)(() => {
    if (window.matchMedia(`(prefers-reduced-motion: reduce)`).matches) return;
    let e = 0,
      n = performance.now() + 600;
    t(0);
    let r = (a) => {
      if (!i.current) return;
      let o = Math.max(0, ((a - n) / 1e3) * b);
      (o >= 307 && (n = a + 600),
        t(Math.min(y, o)),
        (e = requestAnimationFrame(r)));
    };
    return ((e = requestAnimationFrame(r)), () => cancelAnimationFrame(e));
  }, []);
  let a = (e) => {
    i.current &&
      e.nativeEvent.isTrusted &&
      e.target.closest?.(`.ui-dtlc__main`) &&
      ((i.current = !1), t(y));
  };
  return (0, r.jsx)(`div`, {
    className: `dtl-demo`,
    onPointerMoveCapture: a,
    onPointerDownCapture: a,
    onKeyDownCapture: a,
    children: (0, r.jsx)(_, {
      agent: { id: `frontend`, name: `Frontend agent` },
      context: `PR #214`,
      edits: v,
      elapsed: e,
      live: e < y,
      duration: 240,
    }),
  });
}
export const DiffTimelineDemo = x;
export default DiffTimelineDemo;
