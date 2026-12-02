// @ts-nocheck
"use client";
// Reconstructed from the public affectUI demo bundle for deep-research-progress.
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
function o({ id: e, busy: t }) {
  return (0, r.jsx)(`span`, {
    className: `ui-rshc__mark`,
    "data-busy": t ? `` : void 0,
    "aria-hidden": `true`,
    children: a(e).map((e, t) =>
      (0, r.jsx)(
        `i`,
        { "data-on": e ? `` : void 0, style: { animationDelay: `${i[t]}ms` } },
        t,
      ),
    ),
  });
}
var s = () =>
    (0, r.jsx)(`svg`, {
      width: `10`,
      height: `10`,
      viewBox: `0 0 24 24`,
      fill: `none`,
      stroke: `currentColor`,
      strokeWidth: `3`,
      strokeLinecap: `round`,
      strokeLinejoin: `round`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, { d: `M5 13l4 4L19 7` }),
    }),
  c = () =>
    (0, r.jsx)(`svg`, {
      width: `12`,
      height: `12`,
      viewBox: `0 0 24 24`,
      fill: `currentColor`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`rect`, {
        x: `5`,
        y: `5`,
        width: `14`,
        height: `14`,
        rx: `3.5`,
      }),
    }),
  l = () =>
    (0, r.jsxs)(`svg`, {
      width: `13`,
      height: `13`,
      viewBox: `0 0 24 24`,
      fill: `none`,
      stroke: `currentColor`,
      strokeWidth: `1.8`,
      strokeLinecap: `round`,
      strokeLinejoin: `round`,
      "aria-hidden": `true`,
      children: [
        (0, r.jsx)(`path`, { d: `M17.5 17.5L22 22` }),
        (0, r.jsx)(`path`, {
          d: `M20 11C20 6.02944 15.9706 2 11 2C6.02944 2 2 6.02944 2 11C2 15.9706 6.02944 20 11 20C15.9706 20 20 15.9706 20 11Z`,
        }),
        (0, r.jsx)(`path`, { d: `M11 7.5V14.5M7.5 11H14.5` }),
      ],
    }),
  u = () =>
    (0, r.jsxs)(`svg`, {
      width: `14`,
      height: `14`,
      viewBox: `0 0 24 24`,
      fill: `none`,
      stroke: `currentColor`,
      strokeWidth: `1.7`,
      strokeLinecap: `round`,
      strokeLinejoin: `round`,
      "aria-hidden": `true`,
      children: [
        (0, r.jsx)(`path`, {
          d: `M3.5 10C3.5 6.22876 3.5 4.34315 4.7448 3.17157C5.98959 2 7.99306 2 12 2H12.7727C16.0339 2 17.6645 2 18.7969 2.79784C19.1214 3.02643 19.4094 3.29752 19.6523 3.60289C20.5 4.66867 20.5 6.20336 20.5 9.27273V11.8182C20.5 14.7814 20.5 16.2629 20.0311 17.4462C19.2772 19.3486 17.6829 20.8491 15.6616 21.5586C14.4044 22 12.8302 22 9.68182 22C7.88275 22 6.98322 22 6.26478 21.7478C5.10979 21.3424 4.19875 20.4849 3.76796 19.3979C3.5 18.7217 3.5 17.8751 3.5 16.1818V10Z`,
        }),
        (0, r.jsx)(`path`, { d: `M8 7H16M8 11.5H16M8 16H12` }),
      ],
    }),
  d = ({ children: e }) =>
    (0, r.jsx)(`svg`, {
      width: `14`,
      height: `14`,
      viewBox: `0 0 24 24`,
      fill: `none`,
      stroke: `currentColor`,
      strokeWidth: `1.7`,
      strokeLinecap: `round`,
      strokeLinejoin: `round`,
      "aria-hidden": `true`,
      className: `ui-rshc__stat-icon`,
      children: e,
    }),
  f = () =>
    (0, r.jsxs)(d, {
      children: [
        (0, r.jsx)(`circle`, { cx: `12`, cy: `12`, r: `10` }),
        (0, r.jsx)(`path`, {
          d: `M8 12C8 18 12 22 12 22C12 22 16 18 16 12C16 6 12 2 12 2C12 2 8 6 8 12Z`,
        }),
        (0, r.jsx)(`path`, { d: `M21 15H3` }),
        (0, r.jsx)(`path`, { d: `M21 9H3` }),
      ],
    }),
  p = () =>
    (0, r.jsxs)(d, {
      children: [
        (0, r.jsx)(`path`, {
          d: `M14 16C14 14.1144 14 13.1716 14.5858 12.5858C15.1716 12 16.1144 12 18 12C19.8856 12 20.8284 12 21.4142 12.5858C22 13.1716 22 14.1144 22 16C22 17.8856 22 18.8284 21.4142 19.4142C20.8284 20 19.8856 20 18 20C16.1144 20 15.1716 20 14.5858 19.4142C14 18.8284 14 17.8856 14 16Z`,
        }),
        (0, r.jsx)(`path`, {
          d: `M14 16V11.8626C14 8.19569 16.5157 5.08584 20 4`,
        }),
        (0, r.jsx)(`path`, {
          d: `M2 16C2 14.1144 2 13.1716 2.58579 12.5858C3.17157 12 4.11438 12 6 12C7.88562 12 8.82843 12 9.41421 12.5858C10 13.1716 10 14.1144 10 16C10 17.8856 10 18.8284 9.41421 19.4142C8.82843 20 7.88562 20 6 20C4.11438 20 3.17157 20 2.58579 19.4142C2 18.8284 2 17.8856 2 16Z`,
        }),
        (0, r.jsx)(`path`, {
          d: `M2 16V11.8626C2 8.19569 4.51571 5.08584 8 4`,
        }),
      ],
    }),
  m = () =>
    (0, r.jsxs)(d, {
      children: [
        (0, r.jsx)(`path`, { d: `M3 6H21` }),
        (0, r.jsx)(`path`, { d: `M3 10H15` }),
        (0, r.jsx)(`path`, { d: `M3 14H21` }),
        (0, r.jsx)(`path`, { d: `M3 18H11` }),
      ],
    });
function h({ src: e, small: t }) {
  let n =
      Array.from(
        String(e.domain || `?`)
          .replace(/^www\./, ``)
          .trim(),
      )[0]?.toUpperCase() || `?`,
    i = !e.logo && e.color ? e.color : void 0;
  return (0, r.jsx)(`span`, {
    className: `ui-rshc__tile`,
    "data-small": t ? `` : void 0,
    "data-tint": i ? `` : void 0,
    "data-full": e.logo && e.full ? `` : void 0,
    style: i ? { background: i } : void 0,
    "aria-hidden": `true`,
    children:
      e.logo ??
      (0, r.jsx)(`span`, { className: `ui-rshc__letter`, children: n }),
  });
}
var g = () =>
    typeof window < `u` &&
    !!window.matchMedia?.(`(prefers-reduced-motion: reduce)`).matches,
  _ = (e) => (typeof e == `number` && Number.isFinite(e) && e > 0 ? e : 0),
  v = (e) => Math.round(e).toLocaleString(`en-US`),
  ee = (e) =>
    e >= 1e4
      ? new Intl.NumberFormat(`en-US`, {
          notation: `compact`,
          maximumFractionDigits: 1,
        }).format(e)
      : v(e),
  te = (e) => {
    let t = Math.floor(_(e)),
      n = Math.floor(t / 3600),
      r = Math.floor((t % 3600) / 60),
      i = String(t % 60).padStart(2, `0`);
    return n ? `${n}:${String(r).padStart(2, `0`)}:${i}` : `${r}:${i}`;
  };
function y(e) {
  let [t, r] = (0, n.useState)(e),
    i = (0, n.useRef)(e);
  return (
    (0, n.useEffect)(() => {
      if (g()) {
        ((i.current = e), r(e));
        return;
      }
      let t = performance.now(),
        n = i.current,
        a = 0,
        o = (s) => {
          let c = Math.min(1, (s - t) / 520),
            l = n + (e - n) * (1 - (1 - c) ** 3);
          ((i.current = l), r(l), c < 1 && (a = requestAnimationFrame(o)));
        };
      return ((a = requestAnimationFrame(o)), () => cancelAnimationFrame(a));
    }, [e]),
    t
  );
}
function ne({ text: e, mark: t }) {
  let n = t ? e.toLowerCase().indexOf(t.toLowerCase()) : -1;
  return !t || n < 0
    ? (0, r.jsx)(r.Fragment, { children: e })
    : (0, r.jsxs)(r.Fragment, {
        children: [
          e.slice(0, n),
          (0, r.jsx)(`mark`, { children: e.slice(n, n + t.length) }),
          e.slice(n + t.length),
        ],
      });
}
var re = 3;
function b({
  question: e,
  sources: t,
  sections: i,
  agent: a = { id: `research`, name: `Research agent` },
  elapsed: d,
  status: b = `running`,
  onStop: x,
  onDeeper: S,
  onOpen: C,
  rows: w = 4,
  className: oe,
}) {
  let T = (e) => {
      let t = new Set();
      return (Array.isArray(e) ? e : []).filter(
        (e) => e && typeof e.id == `string` && !t.has(e.id) && !!t.add(e.id),
      );
    },
    E = T(t),
    D = T(i),
    O = new Map(E.map((e) => [e.id, e])),
    k = b === `running`,
    A = k ? E.find((e) => e.status === `reading`) : void 0,
    j = k ? D.find((e) => e.status === `writing`) : void 0,
    M = A
      ? ((A.sections ?? [])
          .map((e) => D.find((t) => t.id === e))
          .find((e) => e && e.status !== `done`) ?? j)
      : void 0,
    N = E.filter((e) => e.status === `read`).length,
    se = D.reduce(
      (e, t) => e + (t.cites ?? []).filter((e) => O.has(e)).length,
      0,
    ),
    P = D.reduce((e, t) => e + _(t.words), 0),
    F = D.filter((e) => e.status === `done`).length,
    ce = y(N),
    I = y(se),
    le = y(P),
    L = (0, n.useRef)(null),
    [R, z] = (0, n.useState)(null),
    [B, V] = (0, n.useState)(null),
    [H, U] = (0, n.useState)(null),
    [W, G] = (0, n.useState)(null),
    K = H ?? W ?? B,
    q = K ? O.get(K) : void 0,
    ue = `ui-rshc-pop` + (0, n.useId)().replace(/[^a-zA-Z0-9_-]/g, ``),
    J = R && O.has(R) ? R : (A?.id ?? E[0]?.id);
  (0, n.useEffect)(() => {
    if (!A || K) return;
    let e = L.current,
      t = e?.querySelector(`[data-id="${CSS.escape(A.id)}"]`);
    if (!e || !t) return;
    let n = t.offsetTop - e.offsetTop;
    (n < e.scrollTop || n + t.offsetHeight > e.scrollTop + e.clientHeight) &&
      e.scrollTo({
        top: Math.max(0, n - e.clientHeight / 2 + t.offsetHeight / 2),
        behavior: g() ? `auto` : `smooth`,
      });
  }, [A?.id]);
  let [de, fe] = (0, n.useState)(!1),
    Y = () => {
      let e = L.current;
      fe(!!e && e.scrollHeight - e.scrollTop - e.clientHeight > 4);
    };
  ((0, n.useLayoutEffect)(Y, [E.length, w]),
    (0, n.useEffect)(() => {
      if (!H) return;
      let e = (e) => {
        e.target?.closest?.(`.ui-rshc__src, .ui-rshc__pop`) || U(null);
      };
      return (
        document.addEventListener(`pointerdown`, e),
        () => document.removeEventListener(`pointerdown`, e)
      );
    }, [H]));
  let pe = (e) => {
      let t = E.map((e) => e.id),
        n = t.indexOf(J ?? ``),
        r;
      if (e.key === `ArrowDown`) r = t[Math.min(t.length - 1, n + 1)];
      else if (e.key === `ArrowUp`) r = t[Math.max(0, n - 1)];
      else if (e.key === `Home`) r = t[0];
      else if (e.key === `End`) r = t[t.length - 1];
      else if (e.key === `Enter` || e.key === ` `) {
        (e.preventDefault(), J && U((e) => (e === J ? null : J)));
        return;
      } else if (e.key === `Escape`) {
        (H || W) && (e.stopPropagation(), U(null), G(null));
        return;
      } else return;
      (e.preventDefault(),
        r &&
          (z(r),
          U(null),
          G(r),
          L.current?.querySelector(`[data-id="${CSS.escape(r)}"]`)?.focus()));
    },
    me = (0, n.useRef)(null),
    [X, Z] = (0, n.useState)(null),
    [Q, he] = (0, n.useState)({ w: 0, h: 0 });
  (0, n.useLayoutEffect)(() => {
    let e = me.current;
    if (!e) return;
    let t = () => {
      (he({ w: e.offsetWidth, h: e.offsetHeight }), Y());
      let t =
        getComputedStyle(e).getPropertyValue(`--ui-rshc-stacked`).trim() ===
        `1`;
      if (!A || !M || t) return Z(null);
      let n = e.getBoundingClientRect(),
        r = e.offsetWidth ? n.width / e.offsetWidth : 1,
        i = L.current,
        a = i?.querySelector(`[data-id="${CSS.escape(A.id)}"]`),
        o = e.querySelector(`[data-sec="${CSS.escape(M.id)}"]`);
      if (!a || !o || !i) return Z(null);
      let s = a.getBoundingClientRect(),
        c = i.getBoundingClientRect(),
        l = o.getBoundingClientRect(),
        u =
          (Math.min(
            Math.max((s.top + s.bottom) / 2, c.top + 10),
            c.bottom - 10,
          ) -
            n.top) /
          r,
        d = (c.right - n.left) / r + 8,
        f = (l.left - n.left) / r,
        p = (l.top + 22 - n.top) / r,
        m = Math.round((d + f) / 2),
        h = p - u,
        g = Math.min(8, Math.abs(h) / 2, (f - d) / 4),
        _ =
          Math.abs(h) < 1
            ? `M${d} ${u}H${f}`
            : `M${d} ${u}H${m - g}Q${m} ${u} ${m} ${u + Math.sign(h) * g}V${p - Math.sign(h) * g}Q${m} ${p} ${m + g} ${p}H${f}`;
      Z({ d: _, from: [d, u], to: [f, p] });
    };
    t();
    let n = new ResizeObserver(t);
    n.observe(e);
    let r = L.current;
    r?.addEventListener(`scroll`, t, { passive: !0 });
    let i = 0,
      a = performance.now() + 600,
      o = () => {
        (t(), performance.now() < a && (i = requestAnimationFrame(o)));
      };
    return (
      (i = requestAnimationFrame(o)),
      () => {
        (n.disconnect(),
          r?.removeEventListener(`scroll`, t),
          cancelAnimationFrame(i));
      }
    );
  }, [A?.id, M?.id, E.length, D.length]);
  let $ = (0, n.useRef)(null),
    [ge, _e] = (0, n.useState)(0);
  (0, n.useLayoutEffect)(() => {
    if (!q) return;
    let e = $.current,
      t = L.current?.querySelector(`[data-id="${CSS.escape(q.id)}"]`);
    if (!e || !t) return;
    let n = e.getBoundingClientRect(),
      r = t.getBoundingClientRect(),
      i = e.offsetWidth ? n.width / e.offsetWidth : 1;
    _e((r.bottom - n.top) / i + 6);
  }, [q?.id]);
  let ve =
      b === `done`
        ? `Report ready – ${D.length} sections, ${v(P)} words, ${N} sources`
        : b === `stopped`
          ? `Research stopped`
          : A
            ? `Reading ${A.title}`
            : j
              ? `Writing ${j.title}`
              : `Searching`,
    ye = D.length ? F / D.length : 0;
  return (0, r.jsxs)(`section`, {
    className: [`ui-rshc`, oe].filter(Boolean).join(` `),
    "aria-label": e ? `Deep research: ${e}` : `Deep research`,
    "data-status": b,
    children: [
      (0, r.jsxs)(`header`, {
        className: `ui-rshc__head`,
        children: [
          (0, r.jsxs)(`span`, {
            className: `ui-rshc__agent`,
            children: [
              (0, r.jsx)(o, { id: a.id, busy: k }),
              (0, r.jsx)(`span`, {
                className: `ui-rshc__agent-name`,
                dir: `auto`,
                children: a.name || `Research agent`,
              }),
              a.model
                ? (0, r.jsxs)(`span`, {
                    className: `ui-rshc__model`,
                    children: [
                      a.logo
                        ? (0, r.jsx)(`span`, {
                            className: `ui-rshc__model-logo`,
                            children: a.logo,
                          })
                        : null,
                      (0, r.jsx)(`span`, { dir: `auto`, children: a.model }),
                    ],
                  })
                : null,
            ],
          }),
          (0, r.jsx)(`span`, {
            className: `ui-rshc__state`,
            "data-status": b,
            children:
              b === `done` ? `Ready` : b === `stopped` ? `Stopped` : te(d ?? 0),
          }),
          k && x
            ? (0, r.jsxs)(`button`, {
                type: `button`,
                className: `ui-rshc__btn`,
                onClick: x,
                children: [(0, r.jsx)(c, {}), `Stop`],
              })
            : null,
        ],
      }),
      (0, r.jsxs)(`div`, {
        ref: me,
        className: `ui-rshc__body`,
        children: [
          (0, r.jsx)(`svg`, {
            className: `ui-rshc__wires`,
            width: Q.w,
            height: Q.h,
            viewBox: `0 0 ${Q.w || 1} ${Q.h || 1}`,
            "aria-hidden": `true`,
            children: X
              ? (0, r.jsxs)(r.Fragment, {
                  children: [
                    (0, r.jsx)(`path`, { d: X.d, className: `ui-rshc__wire` }),
                    (0, r.jsx)(ie, { d: X.d }, `${A?.id}-${M?.id}`),
                    [X.from, X.to].map((e, t) =>
                      (0, r.jsx)(
                        `circle`,
                        {
                          cx: e[0],
                          cy: e[1],
                          r: 3.25,
                          className: `ui-rshc__port`,
                        },
                        t,
                      ),
                    ),
                  ],
                })
              : null,
          }),
          (0, r.jsxs)(`div`, {
            ref: $,
            className: `ui-rshc__col ui-rshc__col--src`,
            children: [
              (0, r.jsxs)(`div`, {
                className: `ui-rshc__col-head`,
                children: [
                  (0, r.jsx)(`span`, { children: `Sources` }),
                  A
                    ? (0, r.jsx)(`span`, {
                        className: `ui-rshc__now`,
                        children: `Reading`,
                      })
                    : null,
                ],
              }),
              E.length
                ? (0, r.jsx)(`ul`, {
                    ref: L,
                    className: `ui-rshc__srcs`,
                    role: `listbox`,
                    "aria-label": `Sources`,
                    onKeyDown: pe,
                    onScroll: Y,
                    "data-more": de ? `` : void 0,
                    style: {
                      minHeight:
                        Math.min(E.length, Math.max(1, Math.round(_(w) || 4))) *
                          36 +
                        4,
                    },
                    children: E.map((e) =>
                      (0, r.jsxs)(
                        `li`,
                        {
                          "data-id": e.id,
                          role: `option`,
                          "aria-selected": K === e.id,
                          "aria-controls": K === e.id ? ue : void 0,
                          "aria-label": `${e.title || e.domain}, ${e.domain}, ${e.status === `read` ? `read` : e.status === `reading` ? `reading now` : e.status === `skipped` ? `skipped` : `queued`}`,
                          tabIndex: e.id === J ? 0 : -1,
                          className: `ui-rshc__src`,
                          "data-status": e.status,
                          "data-open": K === e.id ? `` : void 0,
                          onPointerEnter: (t) =>
                            t.pointerType === `mouse` && V(e.id),
                          onPointerLeave: () =>
                            V((t) => (t === e.id ? null : t)),
                          onFocus: (t) => {
                            (z(e.id),
                              t.currentTarget.matches(`:focus-visible`) &&
                                G(e.id));
                          },
                          onBlur: () => G(null),
                          onClick: () => U((t) => (t === e.id ? null : e.id)),
                          children: [
                            (0, r.jsx)(h, { src: e }),
                            (0, r.jsxs)(`span`, {
                              className: `ui-rshc__src-text`,
                              children: [
                                (0, r.jsx)(`span`, {
                                  className: `ui-rshc__src-title`,
                                  dir: `auto`,
                                  "data-shine":
                                    e.status === `reading` && k ? `` : void 0,
                                  children:
                                    e.title || e.domain || `Untitled source`,
                                }),
                                (0, r.jsx)(`span`, {
                                  className: `ui-rshc__src-domain`,
                                  dir: `auto`,
                                  children: e.domain,
                                }),
                              ],
                            }),
                            (0, r.jsx)(`span`, {
                              className: `ui-rshc__src-state`,
                              "aria-hidden": `true`,
                              children:
                                e.status === `read`
                                  ? (0, r.jsx)(s, {})
                                  : e.status === `reading` && k
                                    ? (0, r.jsx)(`span`, {
                                        className: `ui-rshc__spin`,
                                      })
                                    : e.status === `skipped`
                                      ? `Skipped`
                                      : null,
                            }),
                          ],
                        },
                        e.id,
                      ),
                    ),
                  })
                : (0, r.jsx)(`p`, {
                    className: `ui-rshc__empty`,
                    children: k ? `Searching the web…` : `No sources`,
                  }),
              q
                ? (0, r.jsxs)(`div`, {
                    id: ue,
                    className: `ui-rshc__pop`,
                    role: `tooltip`,
                    style: { top: ge },
                    children: [
                      (0, r.jsxs)(`div`, {
                        className: `ui-rshc__pop-head`,
                        children: [
                          (0, r.jsx)(h, { src: q }),
                          (0, r.jsxs)(`span`, {
                            className: `ui-rshc__pop-who`,
                            children: [
                              (0, r.jsx)(`b`, {
                                dir: `auto`,
                                children:
                                  q.title || q.domain || `Untitled source`,
                              }),
                              (0, r.jsx)(`span`, {
                                dir: `auto`,
                                children: q.domain,
                              }),
                            ],
                          }),
                        ],
                      }),
                      q.quote
                        ? (0, r.jsx)(`blockquote`, {
                            className: `ui-rshc__quote`,
                            dir: `auto`,
                            children: (0, r.jsx)(ne, {
                              text: q.quote,
                              mark: q.mark,
                            }),
                          })
                        : null,
                      (0, r.jsx)(`div`, {
                        className: `ui-rshc__pop-foot`,
                        children: (() => {
                          let e = D.filter((e) =>
                            (e.cites ?? []).includes(q.id),
                          );
                          return e.length
                            ? (0, r.jsxs)(r.Fragment, {
                                children: [
                                  (0, r.jsx)(`span`, { children: `Cited in` }),
                                  e.map((e) =>
                                    (0, r.jsx)(
                                      `span`,
                                      {
                                        className: `ui-rshc__chip`,
                                        dir: `auto`,
                                        children: e.title,
                                      },
                                      e.id,
                                    ),
                                  ),
                                ],
                              })
                            : (0, r.jsx)(`span`, {
                                children:
                                  q.status === `skipped`
                                    ? `Skipped – not relevant`
                                    : q.status === `reading`
                                      ? `Reading now`
                                      : `Not cited yet`,
                              });
                        })(),
                      }),
                    ],
                  })
                : null,
            ],
          }),
          (0, r.jsxs)(`div`, {
            className: `ui-rshc__col ui-rshc__col--rep`,
            children: [
              (0, r.jsx)(`div`, {
                className: `ui-rshc__col-head`,
                children: (0, r.jsxs)(`span`, {
                  className: `ui-rshc__doc`,
                  children: [(0, r.jsx)(u, {}), `Report`],
                }),
              }),
              D.length
                ? null
                : (0, r.jsx)(`p`, {
                    className: `ui-rshc__empty`,
                    children: k
                      ? `The outline comes once it has searched`
                      : `No sections`,
                  }),
              (0, r.jsx)(`ol`, {
                className: `ui-rshc__secs`,
                children: D.map((e, t) => {
                  let n = (e.cites ?? []).map((e) => O.get(e)).filter(Boolean),
                    i = e.status === `writing` && k;
                  return (0, r.jsxs)(
                    `li`,
                    {
                      "data-sec": e.id,
                      className: `ui-rshc__sec`,
                      "data-status": e.status,
                      "data-now": i ? `` : void 0,
                      "data-hit": M?.id === e.id ? `` : void 0,
                      children: [
                        (0, r.jsx)(`span`, {
                          className: `ui-rshc__sec-icon`,
                          "aria-hidden": `true`,
                          children:
                            e.status === `done`
                              ? (0, r.jsx)(s, {})
                              : i
                                ? (0, r.jsx)(`span`, {
                                    className: `ui-rshc__spin`,
                                  })
                                : (0, r.jsx)(`span`, {
                                    className: `ui-rshc__dash`,
                                  }),
                        }),
                        (0, r.jsxs)(`span`, {
                          className: `ui-rshc__sec-text`,
                          children: [
                            (0, r.jsxs)(`span`, {
                              className: `ui-rshc__sec-title`,
                              children: [
                                (0, r.jsx)(`span`, {
                                  className: `ui-rshc__sec-n`,
                                  children: t + 1,
                                }),
                                (0, r.jsx)(`span`, {
                                  dir: `auto`,
                                  "data-shine": i ? `` : void 0,
                                  children: e.title,
                                }),
                                e.deeper
                                  ? (0, r.jsx)(`span`, {
                                      className: `ui-rshc__tag`,
                                      children: `Deeper`,
                                    })
                                  : null,
                                (0, r.jsx)(`span`, {
                                  className: `ui-rshc__words`,
                                  children: _(e.words)
                                    ? `${ee(_(e.words))} words`
                                    : ``,
                                }),
                                S && k && e.status !== `done` && !e.deeper
                                  ? (0, r.jsx)(`button`, {
                                      type: `button`,
                                      className: `ui-rshc__deeper`,
                                      "aria-label": `Dig deeper into ${e.title}`,
                                      title: `Dig deeper`,
                                      onClick: () => S(e.id),
                                      children: (0, r.jsx)(l, {}),
                                    })
                                  : null,
                              ],
                            }),
                            (0, r.jsxs)(`span`, {
                              className: `ui-rshc__sec-line`,
                              children: [
                                (0, r.jsx)(`span`, {
                                  className: `ui-rshc__sec-sum`,
                                  dir: `auto`,
                                  children:
                                    e.summary ||
                                    (e.status === `queued`
                                      ? `Waiting for sources`
                                      : i
                                        ? `Writing…`
                                        : ``),
                                }),
                                n.length
                                  ? (0, r.jsxs)(`span`, {
                                      className: `ui-rshc__cites`,
                                      "aria-label": `${n.length} citations`,
                                      children: [
                                        n
                                          .slice(-3)
                                          .map((e) =>
                                            (0, r.jsx)(
                                              `span`,
                                              {
                                                className: `ui-rshc__cite`,
                                                children: (0, r.jsx)(h, {
                                                  src: e,
                                                  small: !0,
                                                }),
                                              },
                                              e.id,
                                            ),
                                          ),
                                        n.length > re
                                          ? (0, r.jsxs)(`span`, {
                                              className: `ui-rshc__more`,
                                              children: [`+`, n.length - re],
                                            })
                                          : null,
                                      ],
                                    })
                                  : null,
                              ],
                            }),
                          ],
                        }),
                      ],
                    },
                    e.id,
                  );
                }),
              }),
            ],
          }),
        ],
      }),
      (0, r.jsxs)(`footer`, {
        className: `ui-rshc__foot`,
        children: [
          (0, r.jsxs)(`div`, {
            className: `ui-rshc__stats`,
            children: [
              (0, r.jsxs)(`div`, {
                className: `ui-rshc__stat`,
                children: [
                  (0, r.jsx)(f, {}),
                  (0, r.jsx)(`span`, { children: `Sources` }),
                  (0, r.jsxs)(`b`, {
                    children: [
                      v(ce),
                      (0, r.jsxs)(`i`, {
                        children: [
                          ` / `,
                          v(E.filter((e) => e.status !== `skipped`).length),
                        ],
                      }),
                    ],
                  }),
                ],
              }),
              (0, r.jsxs)(`div`, {
                className: `ui-rshc__stat`,
                children: [
                  (0, r.jsx)(p, {}),
                  (0, r.jsx)(`span`, { children: `Citations` }),
                  (0, r.jsx)(`b`, { children: v(I) }),
                ],
              }),
              (0, r.jsxs)(`div`, {
                className: `ui-rshc__stat`,
                children: [
                  (0, r.jsx)(m, {}),
                  (0, r.jsx)(`span`, { children: `Words` }),
                  (0, r.jsx)(`b`, { children: ee(le) }),
                ],
              }),
            ],
          }),
          b === `done` && C
            ? (0, r.jsx)(`button`, {
                type: `button`,
                className: `ui-rshc__btn ui-rshc__btn--primary`,
                onClick: C,
                children: `Open report`,
              })
            : (0, r.jsxs)(`div`, {
                className: `ui-rshc__stat ui-rshc__stat--ring`,
                "aria-label": `${F} of ${D.length} sections written`,
                children: [
                  (0, r.jsxs)(`svg`, {
                    width: `16`,
                    height: `16`,
                    viewBox: `0 0 16 16`,
                    "aria-hidden": `true`,
                    className: `ui-rshc__ring`,
                    children: [
                      (0, r.jsx)(`circle`, { cx: `8`, cy: `8`, r: `6` }),
                      (0, r.jsx)(`circle`, {
                        cx: `8`,
                        cy: `8`,
                        r: `6`,
                        pathLength: `100`,
                        style: { strokeDasharray: `${ye * 100} 100` },
                        "data-fill": ``,
                      }),
                    ],
                  }),
                  (0, r.jsxs)(`b`, { children: [F, `/`, D.length] }),
                  (0, r.jsx)(`span`, { children: `sections` }),
                ],
              }),
        ],
      }),
      (0, r.jsx)(`span`, {
        className: `ui-rshc__sr`,
        "aria-live": `polite`,
        children: ve,
      }),
    ],
  });
}
var x = 8;
function ie({ d: e }) {
  let t = (0, n.useRef)(null),
    i = (0, n.useRef)(0);
  return (
    (0, n.useEffect)(() => {
      let e = t.current;
      if (!e || g()) return;
      let n = [...e.querySelectorAll(`path`)],
        r = n[0]?.getTotalLength() ?? 0;
      if (!r || (Math.abs(r - i.current) < 2 && e.dataset.on)) return;
      ((i.current = r), (e.dataset.on = `1`));
      let a = Math.min(80, r * 0.6),
        o = n.map((e, t) => {
          let n = (a * (t + 1)) / x;
          return (
            (e.style.strokeDasharray = `${n} ${r + a * 2}`),
            e.animate(
              [{ strokeDashoffset: n }, { strokeDashoffset: -(r + a) + n }],
              {
                duration: Math.max(900, r * 4.5),
                easing: `cubic-bezier(0.45, 0, 0.25, 1)`,
                iterations: 1 / 0,
              },
            )
          );
        });
      return () => {
        ((e.dataset.on = ``), o.forEach((e) => e.cancel()));
      };
    }, [e]),
    (0, r.jsx)(`g`, {
      ref: t,
      className: `ui-rshc__light`,
      children: Array.from({ length: x }, (t, n) =>
        (0, r.jsx)(
          `path`,
          { d: e, style: { strokeDasharray: `0 1000000` } },
          n,
        ),
      ),
    })
  );
}
var ae = "",
  S = (0, r.jsx)(`svg`, {
    viewBox: `0 0 24 24`,
    fill: `#181717`,
    "aria-hidden": `true`,
    children: (0, r.jsx)(`path`, {
      d: `M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12`,
    }),
  }),
  C = (0, r.jsxs)(`svg`, {
    viewBox: `0 0 38 57`,
    "aria-hidden": `true`,
    children: [
      (0, r.jsx)(`path`, {
        d: `M19 28.5a9.5 9.5 0 1 1 19 0 9.5 9.5 0 0 1-19 0Z`,
        fill: `#1ABCFE`,
      }),
      (0, r.jsx)(`path`, {
        d: `M0 47.5A9.5 9.5 0 0 1 9.5 38H19v9.5a9.5 9.5 0 1 1-19 0Z`,
        fill: `#0ACF83`,
      }),
      (0, r.jsx)(`path`, {
        d: `M19 0v19h9.5a9.5 9.5 0 1 0 0-19H19Z`,
        fill: `#FF7262`,
      }),
      (0, r.jsx)(`path`, {
        d: `M0 9.5A9.5 9.5 0 0 0 9.5 19H19V0H9.5A9.5 9.5 0 0 0 0 9.5Z`,
        fill: `#F24E1E`,
      }),
      (0, r.jsx)(`path`, {
        d: `M0 28.5A9.5 9.5 0 0 0 9.5 38H19V19H9.5A9.5 9.5 0 0 0 0 28.5Z`,
        fill: `#A259FF`,
      }),
    ],
  }),
  w = (0, r.jsx)(`svg`, {
    viewBox: `0 0 24 24`,
    fill: `#000`,
    "aria-hidden": `true`,
    children: (0, r.jsx)(`path`, { d: `M24 22.525H0l12-21.05 12 21.05z` }),
  }),
  oe = (0, r.jsx)(`svg`, {
    viewBox: `0 0 24 24`,
    fill: `#00A1E0`,
    "aria-hidden": `true`,
    children: (0, r.jsx)(`path`, {
      d: `M10.006 5.415a4.195 4.195 0 013.045-1.306c1.56 0 2.954.9 3.69 2.205.63-.3 1.35-.45 2.1-.45 2.85 0 5.159 2.34 5.159 5.22s-2.31 5.22-5.176 5.22c-.345 0-.69-.044-1.02-.104a3.75 3.75 0 01-3.3 1.95c-.6 0-1.155-.15-1.65-.375A4.314 4.314 0 018.88 20.4a4.302 4.302 0 01-4.05-2.82c-.27.062-.54.076-.825.076-2.204 0-4.005-1.8-4.005-4.05 0-1.5.811-2.805 2.01-3.51-.255-.57-.39-1.2-.39-1.846 0-2.58 2.1-4.65 4.65-4.65 1.53 0 2.85.705 3.72 1.8`,
    }),
  }),
  T = (0, r.jsx)(`svg`, {
    viewBox: `0 0 24 24`,
    fill: `#FF7A59`,
    "aria-hidden": `true`,
    children: (0, r.jsx)(`path`, {
      d: `M18.164 7.93V5.084a2.198 2.198 0 001.267-1.978v-.067A2.2 2.2 0 0017.238.845h-.067a2.2 2.2 0 00-2.193 2.193v.067a2.196 2.196 0 001.252 1.973l.013.006v2.852a6.22 6.22 0 00-2.969 1.31l.012-.01-7.828-6.095A2.497 2.497 0 104.3 4.656l-.012.006 7.697 5.991a6.176 6.176 0 00-1.038 3.446c0 1.343.425 2.588 1.147 3.607l-.013-.02-2.342 2.343a1.968 1.968 0 00-.58-.095h-.002a2.033 2.033 0 102.033 2.033 1.978 1.978 0 00-.1-.595l.005.014 2.317-2.317a6.247 6.247 0 104.782-11.134l-.036-.005zm-.964 9.378a3.206 3.206 0 113.215-3.207v.002a3.206 3.206 0 01-3.207 3.207z`,
    }),
  }),
  E = (0, r.jsx)(`svg`, {
    viewBox: `0 0 24 24`,
    fill: `#000`,
    "aria-hidden": `true`,
    children: (0, r.jsx)(`path`, {
      d: `M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z`,
    }),
  }),
  D = (0, r.jsx)(`svg`, {
    viewBox: `0 0 24 24`,
    fill: `#5E6AD2`,
    "aria-hidden": `true`,
    children: (0, r.jsx)(`path`, {
      d: `M2.886 4.18A11.982 11.982 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556c-.524.33-1.075.62-1.65.866L.951 7.277c.247-.575.537-1.126.866-1.65ZM.322 9.163l14.515 14.515c-.71.172-1.443.282-2.195.322L0 11.358a12 12 0 0 1 .322-2.195Zm-.17 4.862 9.823 9.824a12.02 12.02 0 0 1-9.824-9.824Z`,
    }),
  }),
  O = (0, r.jsx)(`svg`, {
    viewBox: `0 0 24 24`,
    fill: `#000`,
    "aria-hidden": `true`,
    children: (0, r.jsx)(`path`, {
      d: `M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z`,
    }),
  }),
  k = (0, r.jsx)(`svg`, {
    viewBox: `0 0 1200 1200`,
    "aria-hidden": `true`,
    children: (0, r.jsx)(`path`, {
      fill: `#D97757`,
      d: `M 233.959793 800.214905 L 468.644287 668.536987 L 472.590637 657.100647 L 468.644287 650.738403 L 457.208069 650.738403 L 417.986633 648.322144 L 283.892639 644.69812 L 167.597321 639.865845 L 54.926208 633.825623 L 26.577238 627.785339 L 3.3e-05 592.751709 L 2.73832 575.27533 L 26.577238 559.248352 L 60.724873 562.228149 L 136.187973 567.382629 L 249.422867 575.194763 L 331.570496 580.026978 L 453.261841 592.671082 L 472.590637 592.671082 L 475.328857 584.859009 L 468.724915 580.026978 L 463.570557 575.194763 L 346.389313 495.785217 L 219.543671 411.865906 L 153.100723 363.543762 L 117.181267 339.060425 L 99.060455 316.107361 L 91.248367 266.01355 L 123.865784 230.093994 L 167.677887 233.073853 L 178.872513 236.053772 L 223.248367 270.201477 L 318.040283 343.570496 L 441.825592 434.738342 L 459.946411 449.798706 L 467.194672 444.64447 L 468.080597 441.020203 L 459.946411 427.409485 L 392.617493 305.718323 L 320.778564 181.932983 L 288.80542 130.630859 L 280.348999 99.865845 C 277.369171 87.221436 275.194641 76.590698 275.194641 63.624268 L 312.322174 13.20813 L 332.8591 6.604126 L 382.389313 13.20813 L 403.248352 31.328979 L 434.013519 101.71814 L 483.865753 212.537048 L 561.181274 363.221497 L 583.812134 407.919434 L 595.892639 449.315491 L 600.40271 461.959839 L 608.214783 461.959839 L 608.214783 454.711609 L 614.577271 369.825623 L 626.335632 265.61084 L 637.771851 131.516846 L 641.718201 93.745117 L 660.402832 48.483276 L 697.530334 24.000122 L 726.52356 37.852417 L 750.362549 72 L 747.060486 94.067139 L 732.886047 186.201416 L 705.100708 330.52356 L 686.979919 427.167847 L 697.530334 427.167847 L 709.61084 415.087341 L 758.496704 350.174561 L 840.644348 247.490051 L 876.885925 206.738342 L 919.167847 161.71814 L 946.308838 140.29541 L 997.61084 140.29541 L 1035.38269 196.429626 L 1018.469849 254.416199 L 965.637634 321.422852 L 921.825562 378.201538 L 859.006714 462.765259 L 819.785278 530.41626 L 823.409424 535.812073 L 832.75177 534.92627 L 974.657776 504.724915 L 1051.328979 490.872559 L 1142.818848 475.167786 L 1184.214844 494.496582 L 1188.724854 514.147644 L 1172.456421 554.335693 L 1074.604126 578.496765 L 959.838989 601.449829 L 788.939636 641.879272 L 786.845764 643.409485 L 789.261841 646.389343 L 866.255127 653.637634 L 899.194702 655.409424 L 979.812134 655.409424 L 1129.932861 666.604187 L 1169.154419 692.537109 L 1192.671265 724.268677 L 1188.724854 748.429688 L 1128.322144 779.194641 L 1046.818848 759.865845 L 856.590759 714.604126 L 791.355774 698.335754 L 782.335693 698.335754 L 782.335693 703.731567 L 836.69812 756.885986 L 936.322205 846.845581 L 1061.073975 962.81897 L 1067.436279 991.490112 L 1051.409424 1014.120911 L 1034.496704 1011.704712 L 924.885986 929.234924 L 882.604126 892.107544 L 786.845764 811.48999 L 780.483276 811.48999 L 780.483276 819.946289 L 802.550415 852.241699 L 919.087341 1027.409424 L 925.127625 1081.127686 L 916.671204 1098.604126 L 886.469849 1109.154419 L 853.288696 1103.114136 L 785.073914 1007.355835 L 714.684631 899.516785 L 657.906067 802.872498 L 650.979858 806.81897 L 617.476624 1167.704834 L 601.771851 1186.147705 L 565.530212 1200 L 535.328857 1177.046997 L 519.302124 1139.919556 L 535.328857 1066.550537 L 554.657776 970.792053 L 570.362488 894.68457 L 584.536926 800.134277 L 592.993347 768.724976 L 592.429626 766.630859 L 585.503479 767.516968 L 514.22821 865.369263 L 405.825531 1011.865906 L 320.053711 1103.677979 L 299.516815 1111.812256 L 263.919525 1093.369263 L 267.221497 1060.429688 L 287.114136 1031.114136 L 405.825531 880.107361 L 477.422913 786.52356 L 523.651062 732.483276 L 523.328918 724.671265 L 520.590698 724.671265 L 205.288605 929.395935 L 149.154434 936.644409 L 124.993355 914.01355 L 127.973183 876.885986 L 139.409409 864.80542 L 234.201385 799.570435 L 233.879227 799.8927 Z`,
    }),
  }),
  A = (0, r.jsxs)(`svg`, {
    viewBox: `-1.45 -1.45 26.9 26.9`,
    "aria-hidden": `true`,
    children: [
      (0, r.jsx)(`rect`, {
        x: `-2`,
        y: `-2`,
        width: `28`,
        height: `28`,
        fill: `#635BFF`,
      }),
      (0, r.jsx)(`path`, {
        fill: `#fff`,
        transform: `translate(5 5) scale(0.5833)`,
        d: `M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.594-7.305h.003z`,
      }),
    ],
  }),
  j = (0, r.jsxs)(`svg`, {
    viewBox: `-9.35 -9.35 42.7 42.7`,
    "aria-hidden": `true`,
    children: [
      (0, r.jsx)(`rect`, {
        x: `-10`,
        y: `-10`,
        width: `44`,
        height: `44`,
        fill: `#EC1C24`,
      }),
      (0, r.jsx)(`path`, {
        fill: `#fff`,
        d: `M23.63 15.3c-.71-.745-2.166-1.17-4.224-1.17-1.1 0-2.377.106-3.761.354a19.443 19.443 0 0 1-2.307-2.661c-.532-.71-.994-1.49-1.42-2.236.817-2.484 1.207-4.507 1.207-5.962 0-1.632-.603-3.336-2.342-3.336-.532 0-1.065.32-1.349.781-.78 1.384-.425 4.4.923 7.381a60.277 60.277 0 0 1-1.703 4.507c-.568 1.349-1.207 2.733-1.917 4.01C2.834 18.53.314 20.34.03 21.758c-.106.533.071 1.03.462 1.42.142.107.639.533 1.49.533 2.59 0 5.323-4.188 6.707-6.707 1.065-.355 2.13-.71 3.194-.994a34.963 34.963 0 0 1 3.407-.745c2.732 2.448 5.145 2.839 6.352 2.839 1.49 0 2.023-.604 2.2-1.1.32-.64.106-1.349-.213-1.704zm-1.42 1.03c-.107.532-.64.887-1.384.887-.213 0-.39-.036-.604-.071-1.348-.32-2.626-.994-3.903-2.059a17.717 17.717 0 0 1 2.98-.248c.746 0 1.385.035 1.81.142.497.106 1.278.426 1.1 1.348zm-7.524-1.668a38.01 38.01 0 0 0-2.945.674 39.68 39.68 0 0 0-2.52.745 40.05 40.05 0 0 0 1.207-2.555c.426-.994.78-2.023 1.136-2.981.354.603.745 1.207 1.135 1.739a50.127 50.127 0 0 0 1.987 2.378zM10.038 1.46a.768.768 0 0 1 .674-.425c.745 0 .887.851.887 1.526 0 1.135-.355 2.874-.958 4.861-1.03-2.768-1.1-5.074-.603-5.962zM6.134 17.997c-1.81 2.981-3.549 4.826-4.613 4.826a.872.872 0 0 1-.532-.177c-.213-.213-.32-.461-.249-.745.213-1.065 2.271-2.555 5.394-3.904Z`,
      }),
    ],
  }),
  M = (0, r.jsxs)(`svg`, {
    viewBox: `-6.35 -6.35 36.7 36.7`,
    "aria-hidden": `true`,
    children: [
      (0, r.jsx)(`rect`, {
        x: `-7`,
        y: `-7`,
        width: `38`,
        height: `38`,
        fill: `#1F8DED`,
      }),
      (0, r.jsx)(`rect`, {
        x: `2.2`,
        y: `2.2`,
        width: `19.6`,
        height: `19.6`,
        fill: `#fff`,
      }),
      (0, r.jsx)(`path`, {
        fill: `#1F8DED`,
        d: `M21 0H3C1.343 0 0 1.343 0 3v18c0 1.658 1.343 3 3 3h18c1.658 0 3-1.342 3-3V3c0-1.657-1.342-3-3-3zm-5.801 4.399c0-.44.36-.8.802-.8.44 0 .8.36.8.8v10.688c0 .442-.36.801-.8.801-.443 0-.802-.359-.802-.801V4.399zM11.2 3.994c0-.44.357-.799.8-.799s.8.359.8.799v11.602c0 .44-.357.8-.8.8s-.8-.36-.8-.8V3.994zm-4 .405c0-.44.359-.8.799-.8.443 0 .802.36.802.8v10.688c0 .442-.36.801-.802.801-.44 0-.799-.359-.799-.801V4.399zM3.199 6c0-.442.36-.8.802-.8.44 0 .799.358.799.8v7.195c0 .441-.359.8-.799.8-.443 0-.802-.36-.802-.8V6zM20.52 18.202c-.123.105-3.086 2.593-8.52 2.593-5.433 0-8.397-2.486-8.521-2.593-.335-.288-.375-.792-.086-1.128.285-.334.79-.375 1.125-.09.047.041 2.693 2.211 7.481 2.211 4.848 0 7.456-2.186 7.479-2.207.334-.289.839-.25 1.128.086.289.336.25.84-.086 1.128zm.281-5.007c0 .441-.36.8-.801.8-.441 0-.801-.36-.801-.8V6c0-.442.361-.8.801-.8.441 0 .801.357.801.8v7.195z`,
      }),
    ],
  }),
  N = (0, r.jsxs)(`svg`, {
    viewBox: `-3.2 -3.2 30.4 30.4`,
    "aria-hidden": `true`,
    children: [
      (0, r.jsx)(`rect`, {
        x: `-4`,
        y: `-4`,
        width: `32`,
        height: `32`,
        fill: `#000`,
      }),
      (0, r.jsx)(`rect`, {
        x: `4`,
        y: `5.2`,
        width: `15.4`,
        height: `13.6`,
        fill: `#fff`,
      }),
      (0, r.jsx)(`path`, {
        fill: `#000`,
        d: `M4.21 0A4.201 4.201 0 0 0 0 4.21v15.58A4.201 4.201 0 0 0 4.21 24h15.58A4.201 4.201 0 0 0 24 19.79v-1.093c-.137.013-.278.02-.422.02-2.577 0-4.027-2.146-4.09-4.832a7.592 7.592 0 0 1 .022-.708c.093-1.186.475-2.241 1.105-3.022a3.885 3.885 0 0 1 1.395-1.1c.468-.237 1.127-.367 1.664-.367h.023c.101 0 .202.004.303.01V4.211A4.201 4.201 0 0 0 19.79 0Zm.198 5.583h4.165l3.588 8.435 3.59-8.435h3.864v.146l-.019.004c-.705.16-1.063.397-1.063 1.254h-.003l.003 10.274c.06.676.424.885 1.063 1.03l.02.004v.145h-4.923v-.145l.019-.005c.639-.144.994-.353 1.054-1.03V7.267l-4.745 11.15h-.261L6.15 7.569v9.445c0 .857.358 1.094 1.063 1.253l.02.004v.147H4.405v-.147l.019-.004c.705-.16 1.065-.397 1.065-1.253V6.987c0-.857-.358-1.094-1.064-1.254l-.018-.004zm19.25 3.668c-1.086.023-1.733 1.323-1.813 3.124H24V9.298a1.378 1.378 0 0 0-.342-.047Zm-1.862 3.632c-.1 1.756.86 3.239 2.204 3.634v-3.634z`,
      }),
    ],
  }),
  se = (0, r.jsxs)(`svg`, {
    viewBox: `-0.3 -0.3 24.6 24.6`,
    "aria-hidden": `true`,
    children: [
      (0, r.jsx)(`rect`, {
        x: `-1`,
        y: `-1`,
        width: `26`,
        height: `26`,
        fill: `#F0652F`,
      }),
      (0, r.jsx)(`rect`, {
        x: `6`,
        y: `5`,
        width: `12`,
        height: `14.5`,
        fill: `#fff`,
      }),
      (0, r.jsx)(`path`, {
        fill: `#F0652F`,
        fillRule: `evenodd`,
        d: `M0 24V0h24v24H0zM6.951 5.896l4.112 7.708v5.064h1.583v-4.972l4.148-7.799h-1.749l-2.457 4.875c-.372.745-.688 1.434-.688 1.434s-.297-.708-.651-1.434L8.831 5.896h-1.88z`,
      }),
    ],
  });
function P() {
  let e = `rsh-gm` + (0, n.useId)().replace(/[^a-zA-Z0-9_-]/g, ``);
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
}
var F = `How are SaaS companies pricing AI agents in 2026?`,
  ce = [
    { id: `s1`, title: `Pricing models in use`, status: `queued` },
    { id: `s2`, title: `What the big platforms charge`, status: `queued` },
    { id: `s3`, title: `Paying per outcome`, status: `queued` },
    { id: `s4`, title: `Model costs and margins`, status: `queued` },
    { id: `s5`, title: `What to recommend`, status: `queued` },
  ],
  I = [
    {
      add: [
        {
          id: `stripe`,
          title: `Billing for AI products`,
          domain: `stripe.com`,
          logo: A,
          full: !0,
          sections: [`s1`, `s4`],
          quote: `Most AI companies we work with now combine a platform fee with usage – credits that roll over keep customers from rationing the product.`,
          mark: `a platform fee with usage`,
        },
        {
          id: `github`,
          title: `Premium requests in Copilot`,
          domain: `github.blog`,
          logo: S,
          sections: [`s1`, `s2`],
          quote: `Every plan includes a monthly allowance of premium requests; agent mode and the strongest models draw from it.`,
          mark: `monthly allowance of premium requests`,
        },
        {
          id: `figma`,
          title: `AI credits on every plan`,
          domain: `figma.com`,
          logo: C,
          sections: [`s1`],
          quote: `Seats come with AI credits each month, and teams can buy more when they run out.`,
          mark: `AI credits each month`,
        },
        {
          id: `vercel`,
          title: `v0 moves to credits`,
          domain: `vercel.com`,
          logo: w,
          sections: [`s1`],
          quote: `Instead of message limits, v0 now charges by the tokens each generation uses, from a monthly credit balance.`,
          mark: `charges by the tokens`,
        },
        {
          id: `salesforce`,
          title: `Agentforce pricing`,
          domain: `salesforce.com`,
          logo: oe,
          sections: [`s2`, `s3`],
          quote: `Customers pay per conversation the agent handles, or buy flex credits that cover every action it takes.`,
          mark: `per conversation`,
        },
        {
          id: `hubspot`,
          title: `Breeze agents and credits`,
          domain: `hubspot.com`,
          logo: T,
          sections: [`s2`],
          quote: `Breeze agents are included in paid hubs and draw from shared HubSpot credits.`,
          mark: `shared HubSpot credits`,
        },
      ],
    },
    { read: `stripe`, words: 180 },
    { read: `github`, words: 150 },
    { read: `figma`, words: 120 },
    { read: `vercel`, words: 130 },
    { done: `s1`, summary: `Seats give way to included credits plus usage` },
    {
      add: [
        {
          id: `notion`,
          title: `Notion AI in Business`,
          domain: `notion.com`,
          logo: E,
          sections: [`s2`],
          quote: `AI agents are now part of the Business plan – no separate add-on.`,
          mark: `part of the Business plan`,
        },
        {
          id: `linear`,
          title: `Agents in Linear`,
          domain: `linear.app`,
          logo: D,
          sections: [`s2`],
          quote: `Agents are workspace members and don't take a paid seat.`,
          mark: `don't take a paid seat`,
        },
        {
          id: `medium`,
          title: `10 pricing hacks for AI`,
          domain: `medium.com`,
          logo: N,
          full: !0,
          sections: [`s1`],
        },
        {
          id: `intercom`,
          title: `Fin's price per resolution`,
          domain: `intercom.com`,
          logo: M,
          full: !0,
          sections: [`s3`],
          quote: `You pay only when Fin resolves a conversation – if the customer asks for a person, it's free.`,
          mark: `only when Fin resolves`,
        },
        {
          id: `report`,
          title: `Agentic pricing report 2026`,
          domain: `gartner.com · PDF`,
          logo: j,
          full: !0,
          sections: [`s3`, `s5`],
          quote: `By 2027, a third of agentic products will price at least part of their offer on outcomes rather than access.`,
          mark: `on outcomes rather than access`,
        },
        {
          id: `openai`,
          title: `API pricing`,
          domain: `openai.com`,
          logo: O,
          sections: [`s4`],
          quote: `Cached input is billed at a tenth of the regular input price.`,
          mark: `a tenth`,
        },
        {
          id: `claude`,
          title: `Claude pricing`,
          domain: `claude.com`,
          logo: k,
          sections: [`s4`],
          quote: `Batch requests cost half, and prompt caching cuts repeated context sharply.`,
          mark: `Batch requests cost half`,
        },
        {
          id: `gemini`,
          title: `Gemini API pricing`,
          domain: `ai.google.dev`,
          logo: (0, r.jsx)(P, {}),
          sections: [`s4`],
          quote: `Flash models are priced for high-volume agents that make many small calls.`,
          mark: `high-volume agents`,
        },
        {
          id: `yc`,
          title: `Pricing AI agents like labor`,
          domain: `ycombinator.com`,
          logo: se,
          full: !0,
          sections: [`s5`],
          quote: `The winners price close to the work done, but keep a predictable base so buyers can budget.`,
          mark: `a predictable base`,
        },
      ],
    },
    { read: `salesforce`, words: 170 },
    { read: `hubspot`, words: 140 },
    { read: `notion`, words: 110 },
    { read: `linear`, words: 100 },
    {
      done: `s2`,
      summary: `Agents bundled into business plans, credits on top`,
    },
    { skip: `medium` },
    { read: `intercom`, words: 160 },
    { read: `report`, words: 190 },
    { done: `s3`, summary: `Per resolved task, still rare but growing` },
    { read: `openai`, words: 120 },
    { read: `claude`, words: 130 },
    { read: `gemini`, words: 110 },
    { done: `s4`, summary: `Caching and batching keep model costs in check` },
    { read: `yc`, words: 240 },
    { done: `s5`, summary: `A base fee, credits included, outcomes on top` },
    { end: !0 },
  ],
  le = 4,
  L = 1700,
  R = 650,
  z = 5200;
function B(e, t) {
  if (`add` in t)
    return {
      ...e,
      sources: [
        ...e.sources,
        ...t.add.map((e) => ({ ...e, status: `queued` })),
      ],
    };
  if (`skip` in t)
    return {
      ...e,
      sources: e.sources.map((e) =>
        e.id === t.skip ? { ...e, status: `skipped` } : e,
      ),
    };
  if (`done` in t)
    return {
      ...e,
      sections: e.sections.map((e) =>
        e.id === t.done ? { ...e, status: `done`, summary: t.summary } : e,
      ),
    };
  if (`end` in t) return { ...e, status: `done` };
  let n = e.sources.find((e) => e.id === t.read)?.sections ?? [],
    r = n.find((t) => e.sections.find((e) => e.id === t)?.status !== `done`);
  return {
    ...e,
    reading: void 0,
    sources: e.sources.map((e) =>
      e.id === t.read ? { ...e, status: `read` } : e,
    ),
    sections: e.sections.map((e) =>
      n.includes(e.id)
        ? {
            ...e,
            cites: [...(e.cites ?? []), t.read],
            words: e.id === r ? (e.words ?? 0) + t.words : e.words,
            status: e.status === `queued` && e.id === r ? `writing` : e.status,
          }
        : e,
    ),
  };
}
function V(e, t) {
  let n = (e.sources.find((e) => e.id === t)?.sections ?? []).find(
    (t) => e.sections.find((e) => e.id === t)?.status !== `done`,
  );
  return {
    ...e,
    reading: t,
    sources: e.sources.map((e) =>
      e.id === t ? { ...e, status: `reading` } : e,
    ),
    sections: e.sections.map((e) =>
      e.id === n && e.status === `queued`
        ? { ...e, status: `writing`, summary: void 0 }
        : e,
    ),
  };
}
function H() {
  let e = { sources: [], sections: ce, step: 0, status: `running` };
  for (let t = 0; t <= le; t++) e = B(e, I[t]);
  return { ...e, step: 5 };
}
function U() {
  let [e, t] = (0, n.useState)(H),
    [i, a] = (0, n.useState)(74),
    [o, s] = (0, n.useState)(!1),
    c = (0, n.useRef)(new Set());
  ((0, n.useEffect)(() => {
    if (e.status !== `running` || o) return;
    let t = window.setInterval(() => a((e) => e + 1), 1e3);
    return () => window.clearInterval(t);
  }, [e.status, o]),
    (0, n.useEffect)(() => {
      if (o) return;
      if (e.status !== `running`) {
        let n = window.setTimeout(
          () => {
            (c.current.clear(), a(74), t(H()));
          },
          e.status === `done` ? z : 2600,
        );
        return () => window.clearTimeout(n);
      }
      let n = I[e.step];
      if (!n) return;
      if (`read` in n && e.reading !== n.read) {
        let e = window.setTimeout(() => t((e) => V(e, n.read)), 380);
        return () => window.clearTimeout(e);
      }
      let r = window.setTimeout(
        () => t((e) => ({ ...B(e, n), step: e.step + 1 })),
        `read` in n ? L : R,
      );
      return () => window.clearTimeout(r);
    }, [e, o]));
  let l = e.sections.map((e) =>
    c.current.has(e.id) ? { ...e, deeper: !0 } : e,
  );
  return (0, r.jsx)(`div`, {
    className: `rsh-demo`,
    onFocus: (e) =>
      s(e.target instanceof HTMLElement && e.target.matches(`:focus-visible`)),
    onBlur: (e) => {
      e.currentTarget.contains(e.relatedTarget) || s(!1);
    },
    children: (0, r.jsx)(b, {
      question: F,
      agent: {
        id: `research`,
        name: `Research agent`,
        model: `Claude Opus 5.5`,
        logo: k,
      },
      sources: e.sources,
      sections: l,
      elapsed: i,
      status: e.status,
      onStop: () =>
        t((e) => ({
          ...e,
          status: `stopped`,
          reading: void 0,
          sources: e.sources.map((e) =>
            e.status === `reading` ? { ...e, status: `queued` } : e,
          ),
        })),
      onDeeper: (e) => {
        (c.current.add(e), t((e) => ({ ...e })));
      },
      onOpen: () => {
        (c.current.clear(), a(74), t(H()));
      },
    }),
  });
}
export const DeepResearchProgressDemo = U;
export default DeepResearchProgressDemo;
