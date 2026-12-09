// @ts-nocheck
"use client";
// Reconstructed from the public upstream demo bundle for context-map.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

const n = React,
  r = JSXRuntime,
  i = (e) => {
    let t = e.parentElement;
    for (
      ;
      t && t !== document.body && getComputedStyle(t).overflow === `visible`;

    )
      t = t.parentElement;
    return t && t !== document.body
      ? t.getBoundingClientRect()
      : {
          left: 0,
          top: 0,
          right: window.innerWidth,
          bottom: window.innerHeight,
        };
  },
  a = { kept: `· kept`, summarized: `· summarized`, dropped: `· dropped` },
  o = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 12 12`,
      fill: `none`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `m2.5 6.3 2.3 2.2 4.7-5`,
        stroke: `currentColor`,
        strokeWidth: `1.3`,
        strokeLinecap: `round`,
        strokeLinejoin: `round`,
      }),
    }),
  s = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 12 12`,
      fill: `none`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `m3.2 3.2 5.6 5.6M8.8 3.2 3.2 8.8`,
        stroke: `currentColor`,
        strokeWidth: `1.3`,
        strokeLinecap: `round`,
      }),
    }),
  c = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 12 12`,
      fill: `none`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `M6 1.5v3.2M4.4 3.3 6 4.9l1.6-1.6M6 10.5V7.3M4.4 8.7 6 7.1l1.6 1.6M2 6h8`,
        stroke: `currentColor`,
        strokeWidth: `1.2`,
        strokeLinecap: `round`,
        strokeLinejoin: `round`,
      }),
    }),
  l = { kept: o, summarized: c, dropped: s },
  u = {
    system: `System prompt`,
    tools: `Tools`,
    memory: `Memory`,
    file: `File`,
    chat: `Chat`,
    result: `Tool result`,
    summary: `Summary`,
  },
  d = `__free`,
  f = (e) => {
    let t = Number.isFinite(e) ? Math.max(0, e) : 0;
    return t >= 999500
      ? `${(t / 1e6).toFixed(t >= 995e4 ? 0 : 1).replace(/\.0$/, ``)}M`
      : t >= 1e5
        ? `${Math.round(t / 1e3)}k`
        : t >= 1e3
          ? `${(t / 1e3).toFixed(1).replace(/\.0$/, ``)}k`
          : String(Math.round(t));
  },
  p = (e) => typeof e == `number` && Number.isFinite(e) && e > 0,
  m = (e) => {
    let t = new Map();
    return (Array.isArray(e) ? e : []).filter(Boolean).map((e) => {
      let n = String(e.id),
        r = (t.get(n) ?? 0) + 1;
      t.set(n, r);
      let i = e.kind in u ? e.kind : `file`;
      return {
        ...e,
        id: r > 1 ? `${n}#${r}` : n,
        kind: i,
        label: String(e.label ?? ``).trim() || u[i],
        tokens: Number.isFinite(e.tokens) ? Math.max(0, e.tokens) : 0,
      };
    });
  },
  h = (e) => (e.currentTarget.style.display = `none`),
  g = 12,
  _ = (e, t, n) => {
    if (!e.length) return;
    if (e.length === 1) {
      n.set(e[0].id, t);
      return;
    }
    let r = e.reduce((e, t) => e + t.value, 0) || 1,
      i = 0,
      a = 1;
    for (
      let t = 0;
      t < e.length - 1 && ((i += e[t].value), (a = t + 1), !(i >= r / 2));
      t++
    );
    let o = e.slice(0, a).reduce((e, t) => e + t.value, 0) / r;
    if (t.w >= t.h) {
      let r = t.w * o;
      (_(e.slice(0, a), { x: t.x, y: t.y, w: r, h: t.h }, n),
        _(e.slice(a), { x: t.x + r, y: t.y, w: t.w - r, h: t.h }, n));
    } else {
      let r = t.h * o;
      (_(e.slice(0, a), { x: t.x, y: t.y, w: t.w, h: r }, n),
        _(e.slice(a), { x: t.x, y: t.y + r, w: t.w, h: t.h - r }, n));
    }
  },
  ee = () =>
    (0, r.jsx)(`svg`, {
      className: `ui-cmpc__spin`,
      viewBox: `0 0 16 16`,
      fill: `none`,
      "aria-hidden": `true`,
      children: Array.from({ length: 8 }, (e, t) =>
        (0, r.jsx)(
          `line`,
          {
            x1: `8`,
            y1: `1.75`,
            x2: `8`,
            y2: `4.75`,
            stroke: `currentColor`,
            strokeWidth: `1.6`,
            strokeLinecap: `round`,
            opacity: 1 - t * 0.11,
            transform: `rotate(${-t * 45} 8 8)`,
          },
          t,
        ),
      ),
    }),
  te = () =>
    (0, r.jsxs)(`svg`, {
      width: `16`,
      height: `16`,
      viewBox: `0 0 16 16`,
      fill: `none`,
      "aria-hidden": `true`,
      children: [
        (0, r.jsx)(`rect`, {
          x: `1.8`,
          y: `1.8`,
          width: `7`,
          height: `12.4`,
          rx: `1.6`,
          fill: `currentColor`,
        }),
        (0, r.jsx)(`rect`, {
          x: `10`,
          y: `1.8`,
          width: `4.2`,
          height: `6`,
          rx: `1.4`,
          fill: `currentColor`,
          opacity: `0.6`,
        }),
        (0, r.jsx)(`rect`, {
          x: `10`,
          y: `9`,
          width: `4.2`,
          height: `5.2`,
          rx: `1.4`,
          fill: `currentColor`,
          opacity: `0.3`,
        }),
      ],
    });
function ne({
  blocks: e,
  limit: t,
  model: o,
  modelIcon: s,
  agents: ne,
  agent: ae,
  onAgentChange: oe,
  compaction: y,
  view: se,
  onViewChange: ce,
  status: b,
  onSelect: x,
  title: S = `Context`,
  className: le,
}) {
  let C = (0, n.useId)(),
    w = ne?.filter((e, t, n) => e && n.findIndex((t) => t?.id === e.id) === t),
    T = w?.find((e) => e.id === ae) ?? w?.[0],
    ue = m(e),
    E = m(y?.before),
    [D, O] = (0, n.useState)(!1),
    k = (0, n.useRef)(null),
    A = (0, n.useRef)(null);
  ((0, n.useLayoutEffect)(() => {
    let e = A.current;
    if (!D || !e) return;
    e.style.left = `0px`;
    let t =
      e.parentElement.getBoundingClientRect().left +
      e.offsetWidth -
      (i(e).right - 8);
    t > 0 && (e.style.left = `${-t}px`);
  }, [D]),
    (0, n.useEffect)(() => {
      if (!D) return;
      let e = (e) => !k.current?.contains(e.target) && O(!1),
        t = (e) => e.key === `Escape` && O(!1);
      return (
        document.addEventListener(`pointerdown`, e),
        document.addEventListener(`keydown`, t),
        () => {
          (document.removeEventListener(`pointerdown`, e),
            document.removeEventListener(`keydown`, t));
        }
      );
    }, [D]));
  let j = (0, n.useRef)(null),
    [M, de] = (0, n.useState)({ w: 0, h: 0 }),
    [N, fe] = (0, n.useState)(null),
    [P, F] = (0, n.useState)(null);
  (0, n.useEffect)(() => {
    if (!P) return;
    let e = (e) => e.key === `Escape` && F(null);
    return (
      document.addEventListener(`keydown`, e),
      () => document.removeEventListener(`keydown`, e)
    );
  }, [P]);
  let [pe, I] = (0, n.useState)(`after`),
    L = y ? (se ?? pe) : `after`,
    me = (e) => {
      (I(e), ce?.(e));
    };
  (0, n.useEffect)(() => I(`after`), [y]);
  let R = (e) =>
      y?.summarized?.includes(e)
        ? `summarized`
        : y?.dropped?.includes(e)
          ? `dropped`
          : `kept`,
    z = L === `before` && y ? E : ue,
    B = (0, n.useRef)(null);
  (0, n.useLayoutEffect)(() => {
    let e = j.current;
    if (!e) return;
    let t = new ResizeObserver(() =>
      de({ w: e.clientWidth, h: e.clientHeight }),
    );
    return (t.observe(e), () => t.disconnect());
  }, []);
  let V = z.reduce((e, t) => e + t.tokens, 0),
    H = T?.limit ?? t,
    U = p(H) ? H : Math.max(1, V),
    he = Math.max(0, U - V),
    W = V / U,
    ge = W >= 0.95 ? `full` : W >= 0.8 ? `high` : void 0,
    G = (0, n.useRef)(new Map());
  for (let e of z) G.current.set(e.id, e);
  let K = (0, n.useRef)([]),
    q = z.filter((e) => e.tokens > 0).map((e) => e.id);
  {
    let e = [...K.current];
    (q.forEach((t, n) => {
      if (e.includes(t)) return;
      let r = q
        .slice(0, n)
        .reverse()
        .find((t) => e.includes(t));
      e.splice(r ? e.indexOf(r) + 1 : 0, 0, t);
    }),
      (K.current = e));
  }
  let J = new Map([
      ...K.current.map((e) => [
        e,
        Math.max(0, z.find((t) => t.id === e)?.tokens ?? 0),
      ]),
      [d, he],
    ]),
    Y = (0, n.useRef)(new Map()),
    [, _e] = (0, n.useState)(0),
    X = (0, n.useRef)(0);
  (0, n.useEffect)(() => {
    let e = 0,
      t = (n) => {
        let r = X.current ? Math.min(64, Math.max(0, n - X.current)) : 16;
        X.current = n;
        let i = 1 - Math.exp(-r / 110),
          a = !1,
          o = !1;
        for (let [e, t] of J) {
          let n = Y.current.get(e) ?? 0,
            r = Math.abs(t - n) < 1 ? t : n + (t - n) * i;
          (r !== t && (a = !0), r !== n && (o = !0), Y.current.set(e, r));
        }
        for (let e of [...Y.current.keys()])
          J.has(e)
            ? e !== d &&
              (J.get(e) ?? 0) === 0 &&
              (Y.current.get(e) ?? 0) === 0 &&
              K.current.includes(e) &&
              ((K.current = K.current.filter((t) => t !== e)), (o = !0))
            : (Y.current.delete(e), (o = !0));
        (o && _e((e) => e + 1),
          a ? (e = requestAnimationFrame(t)) : (X.current = 0));
      };
    return ((e = requestAnimationFrame(t)), () => cancelAnimationFrame(e));
  });
  let ve = [...K.current, d]
      .map((e) => ({ id: e, value: Y.current.get(e) ?? 0 }))
      .filter((e) => e.value > 0.5),
    Z = new Map();
  (M.w && M.h && _(ve, { x: 3, y: 3, w: M.w - 6, h: M.h - 6 }, Z),
    P && !K.current.includes(P) && F(null));
  let Q = N && N !== d ? N : P,
    $ = Q ? (G.current.get(Q) ?? null) : null;
  return (
    (0, n.useLayoutEffect)(() => {
      let e = B.current,
        t = j.current,
        n = Q ? Z.get(Q) : void 0;
      if (!e || !t || !n) return;
      let r = e.offsetWidth,
        a = e.offsetHeight,
        o = t.getBoundingClientRect(),
        s = i(t),
        c = {
          l: s.left - o.left + 8,
          t: s.top - o.top + 8,
          r: s.right - o.left - 8,
          b: s.bottom - o.top - 8,
        },
        l = Math.max(c.l, Math.min(n.x + n.w / 2 - r / 2, c.r - r)),
        u = n.y - a - 8,
        d = n.y + n.h + 8,
        f =
          u >= c.t
            ? u
            : d + a <= c.b
              ? d
              : Math.max(c.t, Math.min(n.y + 8, c.b - a));
      ((e.style.left = `${l}px`), (e.style.top = `${f}px`));
    }),
    (0, r.jsxs)(`div`, {
      className: [`ui-cmpc`, le].filter(Boolean).join(` `),
      children: [
        (0, r.jsxs)(`header`, {
          className: `ui-cmpc__bar`,
          children: [
            (0, r.jsx)(`span`, {
              className: `ui-cmpc__mark`,
              children: (0, r.jsx)(te, {}),
            }),
            (0, r.jsx)(`span`, {
              className: `ui-cmpc__title`,
              id: C,
              title: S,
              children: S,
            }),
            T
              ? (0, r.jsxs)(`span`, {
                  className: `ui-cmpc__pick`,
                  ref: k,
                  children: [
                    (0, r.jsxs)(`button`, {
                      type: `button`,
                      className: `ui-cmpc__who ui-cmpc__agent`,
                      "aria-haspopup": `menu`,
                      "aria-expanded": D,
                      title: T.name,
                      onClick: () => O((e) => !e),
                      children: [
                        T.icon &&
                          (0, r.jsx)(`span`, {
                            className: `ui-cmpc__logo`,
                            "aria-hidden": `true`,
                            onErrorCapture: h,
                            children: T.icon,
                          }),
                        (0, r.jsx)(`span`, {
                          className: `ui-cmpc__model`,
                          children: T.name,
                        }),
                        p(T.limit) &&
                          (0, r.jsx)(`span`, {
                            className: `ui-cmpc__limit`,
                            children: f(U),
                          }),
                        (0, r.jsx)(`svg`, {
                          className: `ui-cmpc__chev`,
                          viewBox: `0 0 12 12`,
                          fill: `none`,
                          "aria-hidden": `true`,
                          children: (0, r.jsx)(`path`, {
                            d: `m3.5 4.75 2.5 2.5 2.5-2.5`,
                            stroke: `currentColor`,
                            strokeWidth: `1.4`,
                            strokeLinecap: `round`,
                            strokeLinejoin: `round`,
                          }),
                        }),
                      ],
                    }),
                    D &&
                      (0, r.jsx)(`span`, {
                        ref: A,
                        className: `ui-cmpc__menu`,
                        role: `menu`,
                        children: w.map((e) =>
                          (0, r.jsxs)(
                            `button`,
                            {
                              type: `button`,
                              role: `menuitemradio`,
                              "aria-checked": e.id === T.id,
                              className: `ui-cmpc__option`,
                              onClick: () => {
                                (O(!1), e.id !== T.id && oe?.(e.id));
                              },
                              children: [
                                (0, r.jsx)(`span`, {
                                  className: `ui-cmpc__logo`,
                                  "aria-hidden": `true`,
                                  onErrorCapture: h,
                                  children: e.icon,
                                }),
                                (0, r.jsxs)(`span`, {
                                  className: `ui-cmpc__option-text`,
                                  title: [e.name, e.model]
                                    .filter(Boolean)
                                    .join(` · `),
                                  children: [
                                    (0, r.jsx)(`span`, {
                                      className: `ui-cmpc__option-name`,
                                      children: e.name,
                                    }),
                                    e.model &&
                                      (0, r.jsx)(`span`, {
                                        className: `ui-cmpc__option-model`,
                                        children: e.model,
                                      }),
                                  ],
                                }),
                                p(e.limit) &&
                                  (0, r.jsx)(`span`, {
                                    className: `ui-cmpc__limit`,
                                    children: f(e.limit),
                                  }),
                              ],
                            },
                            e.id,
                          ),
                        ),
                      }),
                  ],
                })
              : (o || s) &&
                (0, r.jsxs)(`span`, {
                  className: `ui-cmpc__who`,
                  title: o,
                  children: [
                    s &&
                      (0, r.jsx)(`span`, {
                        className: `ui-cmpc__logo`,
                        "aria-hidden": `true`,
                        onErrorCapture: h,
                        children: s,
                      }),
                    o &&
                      (0, r.jsx)(`span`, {
                        className: `ui-cmpc__model`,
                        children: o,
                      }),
                    p(H) &&
                      (0, r.jsx)(`span`, {
                        className: `ui-cmpc__limit`,
                        children: f(U),
                      }),
                  ],
                }),
            b &&
              (0, r.jsxs)(
                `span`,
                {
                  className: `ui-cmpc__status`,
                  title: b,
                  children: [
                    (0, r.jsx)(ee, {}),
                    (0, r.jsx)(`span`, {
                      className: `ui-cmpc__status-text`,
                      children: b,
                    }),
                  ],
                },
                b,
              ),
            (0, r.jsxs)(`span`, {
              className: `ui-cmpc__sum`,
              children: [
                y &&
                  (0, r.jsx)(`span`, {
                    className: `ui-cmpc__compare`,
                    role: `group`,
                    "aria-label": `Compaction`,
                    children: [`before`, `after`].map((e) =>
                      (0, r.jsx)(
                        `button`,
                        {
                          type: `button`,
                          "aria-pressed": L === e,
                          onClick: () => me(e),
                          children: e === `before` ? `Before` : `After`,
                        },
                        e,
                      ),
                    ),
                  }),
                (0, r.jsxs)(`span`, {
                  children: [
                    (0, r.jsx)(`b`, {
                      className: `ui-cmpc__used`,
                      children: f(V),
                    }),
                    ` / `,
                    f(U),
                  ],
                }),
                (0, r.jsxs)(`span`, {
                  className: `ui-cmpc__pct`,
                  "data-level": ge,
                  children: [Math.round(W * 100), `%`],
                }),
              ],
            }),
          ],
        }),
        (0, r.jsxs)(`div`, {
          ref: j,
          className: `ui-cmpc__area`,
          role: `list`,
          "aria-labelledby": C,
          onMouseLeave: () => fe(null),
          children: [
            ve.map((e) => {
              let t = Z.get(e.id);
              if (!t) return null;
              let n = G.current.get(e.id),
                i = e.id === d,
                o = t.w >= 54 && t.h >= 28,
                s = o && t.h >= 44,
                l = s && t.w >= 120;
              return (0, r.jsxs)(
                `div`,
                {
                  role: `listitem`,
                  className: `ui-cmpc__tile`,
                  "data-kind": i ? `free` : n?.kind,
                  "data-fate":
                    i || !y
                      ? void 0
                      : L === `before`
                        ? E.some((t) => t.id === e.id)
                          ? R(e.id)
                          : void 0
                        : e.id === y.summary
                          ? `summary`
                          : void 0,
                  "data-dim": N && N !== e.id ? `` : void 0,
                  style: {
                    "--x": `${t.x}px`,
                    "--y": `${t.y}px`,
                    "--w": `${t.w}px`,
                    "--h": `${t.h}px`,
                  },
                  "aria-label": i
                    ? `Free – ${f(e.value)} tokens`
                    : `${n?.label}, ${u[n.kind]} – ${f(e.value)} tokens`,
                  onMouseEnter: () => fe(e.id),
                  "data-pinned": P === e.id ? `` : void 0,
                  onClick: () => {
                    if (i) return x?.(null);
                    (F((t) => (t === e.id ? null : e.id)), x?.(n ?? null));
                  },
                  children: [
                    L === `before` &&
                      E.some((t) => t.id === e.id) &&
                      R(e.id) === `summarized` &&
                      t.w >= 40 &&
                      t.h >= 28 &&
                      (0, r.jsx)(`span`, {
                        className: `ui-cmpc__badge`,
                        title: `Summarized – click for more`,
                        "aria-hidden": `true`,
                        children: (0, r.jsx)(c, {}),
                      }),
                    (0, r.jsxs)(`span`, {
                      className: `ui-cmpc__label`,
                      "aria-hidden": `true`,
                      children: [
                        (0, r.jsxs)(`span`, {
                          className: `ui-cmpc__name`,
                          "data-show": o ? `` : void 0,
                          children: [
                            n?.icon &&
                              !i &&
                              (0, r.jsx)(`span`, {
                                className: `ui-cmpc__icon`,
                                onErrorCapture: h,
                                children: n.icon,
                              }),
                            i ? `Free` : n?.label,
                          ],
                        }),
                        (0, r.jsxs)(`span`, {
                          className: `ui-cmpc__tokens`,
                          "data-show": s ? `` : void 0,
                          children: [
                            f(J.get(e.id) || e.value),
                            !i &&
                              n &&
                              (0, r.jsxs)(`span`, {
                                className: `ui-cmpc__kind`,
                                "data-show": l ? `` : void 0,
                                children: [
                                  ` `,
                                  L === `before` && E.some((t) => t.id === e.id)
                                    ? (0, r.jsx)(v, {
                                        k: R(e.id),
                                        children: (0, r.jsx)(`span`, {
                                          "data-fate": R(e.id),
                                          children: a[R(e.id)],
                                        }),
                                      })
                                    : (0, r.jsxs)(v, {
                                        k: `kind`,
                                        children: [`· `, u[n.kind]],
                                      }),
                                ],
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
            $ &&
              (0, r.jsxs)(
                `div`,
                {
                  ref: B,
                  className: `ui-cmpc__tip`,
                  role: `tooltip`,
                  children: [
                    (0, r.jsxs)(`span`, {
                      className: `ui-cmpc__tip-head`,
                      children: [
                        $.icon
                          ? (0, r.jsx)(`span`, {
                              className: `ui-cmpc__logo`,
                              "aria-hidden": `true`,
                              onErrorCapture: h,
                              children: $.icon,
                            })
                          : (0, r.jsx)(`span`, {
                              className: `ui-cmpc__swatch`,
                              "data-kind": $.kind,
                              "aria-hidden": `true`,
                            }),
                        (0, r.jsx)(`span`, {
                          className: `ui-cmpc__tip-name`,
                          children: $.label,
                        }),
                      ],
                    }),
                    (0, r.jsxs)(`span`, {
                      className: `ui-cmpc__tip-meta`,
                      children: [
                        u[$.kind],
                        ` · `,
                        f($.tokens),
                        ` tokens · `,
                        (Math.round(($.tokens / U) * 1e3) / 10).toLocaleString(
                          `en-US`,
                        ),
                        `%`,
                      ],
                    }),
                    $.detail &&
                      (0, r.jsx)(`span`, {
                        className: `ui-cmpc__tip-detail`,
                        children: $.detail,
                      }),
                    y &&
                      L === `before` &&
                      E.some((e) => e.id === $.id) &&
                      (0, r.jsxs)(`span`, {
                        className: `ui-cmpc__tip-fate`,
                        "data-fate": R($.id),
                        children: [
                          (() => {
                            let e = l[R($.id)];
                            return (0, r.jsx)(e, {});
                          })(),
                          R($.id) === `summarized`
                            ? `Folded into the summary`
                            : R($.id) === `dropped`
                              ? `Dropped when it compacted`
                              : `Kept as it was`,
                        ],
                      }),
                    y &&
                      L === `after` &&
                      $.id === y.summary &&
                      (0, r.jsxs)(`span`, {
                        className: `ui-cmpc__tip-fate`,
                        "data-fate": `summary`,
                        children: [
                          (0, r.jsx)(c, {}),
                          (() => {
                            let e = E.filter((e) =>
                              y.summarized?.includes(e.id),
                            );
                            return `From ${e.length.toLocaleString(`en-US`)} ${e.length === 1 ? `block` : `blocks`}, ${f(e.reduce((e, t) => e + t.tokens, 0))} before`;
                          })(),
                        ],
                      }),
                    Array.isArray($.items) &&
                      $.items.length > 0 &&
                      (0, r.jsxs)(`ul`, {
                        className: `ui-cmpc__tip-items`,
                        children: [
                          $.items
                            .slice(0, $.items.length > g ? 11 : g)
                            .map((e, t) =>
                              (0, r.jsxs)(
                                `li`,
                                {
                                  children: [
                                    e?.icon &&
                                      (0, r.jsx)(`span`, {
                                        className: `ui-cmpc__logo`,
                                        "aria-hidden": `true`,
                                        onErrorCapture: h,
                                        children: e.icon,
                                      }),
                                    (0, r.jsx)(`span`, {
                                      className: `ui-cmpc__tip-item`,
                                      children: e?.label,
                                    }),
                                  ],
                                },
                                t,
                              ),
                            ),
                          $.items.length > g &&
                            (0, r.jsxs)(`li`, {
                              className: `ui-cmpc__tip-more`,
                              children: [
                                `+`,
                                ($.items.length - g + 1).toLocaleString(
                                  `en-US`,
                                ),
                                ` more`,
                              ],
                            }),
                        ],
                      }),
                  ],
                },
                $.id,
              ),
          ],
        }),
        y !== void 0 &&
          (0, r.jsx)(re, { compaction: y && { ...y, before: E }, after: ue }),
      ],
    })
  );
}
function v({ k: e, children: t }) {
  let i = (0, n.useRef)({ k: e, node: t }),
    [a, o] = (0, n.useState)(null);
  if (i.current.k !== e) {
    let n = i.current;
    ((i.current = { k: e, node: t }), o(n));
  } else i.current.node = t;
  return (
    (0, n.useEffect)(() => {
      if (!a) return;
      let e = window.setTimeout(() => o(null), 360);
      return () => clearTimeout(e);
    }, [a]),
    (0, r.jsxs)(`span`, {
      className: `ui-cmpc__roll`,
      children: [
        a &&
          (0, r.jsx)(
            `span`,
            {
              className: `ui-cmpc__roll-out`,
              "aria-hidden": `true`,
              children: a.node,
            },
            `out-${a.k}`,
          ),
        (0, r.jsx)(
          `span`,
          {
            className: `ui-cmpc__roll-in`,
            "data-rolling": a ? `` : void 0,
            children: t,
          },
          e,
        ),
      ],
    })
  );
}
function re({ compaction: e, after: t }) {
  if (!e)
    return (0, r.jsx)(`div`, {
      className: `ui-cmpc__fates-row`,
      children: (0, r.jsx)(v, {
        k: `none`,
        children: (0, r.jsx)(`p`, {
          className: `ui-cmpc__fates ui-cmpc__fates--none`,
          children: `Not compacted yet – once it is, compare before and after here.`,
        }),
      }),
    });
  let n = (e) => e.reduce((e, t) => e + Math.max(0, t.tokens), 0),
    i = (t) =>
      e.before.filter(
        (n) =>
          (e.summarized?.includes(n.id)
            ? `summarized`
            : e.dropped?.includes(n.id)
              ? `dropped`
              : `kept`) === t,
      ),
    a = i(`kept`),
    o = i(`summarized`),
    s = i(`dropped`),
    c = t.find((t) => t.id === e.summary);
  return (0, r.jsx)(`div`, {
    className: `ui-cmpc__fates-row`,
    children: (0, r.jsx)(v, {
      k: `done`,
      children: (0, r.jsxs)(`p`, {
        className: `ui-cmpc__fates`,
        children: [
          (0, r.jsxs)(`b`, { children: [f(n(e.before)), ` → `, f(n(t))] }),
          (0, r.jsxs)(`span`, {
            className: `ui-cmpc__fate`,
            "data-fate": `kept`,
            children: [a.length, ` kept · `, f(n(a))],
          }),
          o.length > 0 &&
            (0, r.jsxs)(`span`, {
              className: `ui-cmpc__fate`,
              "data-fate": `summarized`,
              children: [
                o.length,
                ` summarized · `,
                f(n(o)),
                c &&
                  (0, r.jsxs)(r.Fragment, {
                    children: [` into `, f(c.tokens)],
                  }),
              ],
            }),
          s.length > 0 &&
            (0, r.jsxs)(`span`, {
              className: `ui-cmpc__fate`,
              "data-fate": `dropped`,
              children: [s.length, ` dropped · `, f(n(s))],
            }),
        ],
      }),
    }),
  });
}
var ie = "";
export const ContextMap = ne;
export default ContextMap;
