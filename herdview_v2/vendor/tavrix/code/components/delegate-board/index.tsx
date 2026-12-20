// @ts-nocheck
"use client";
// Reconstructed from the public upstream demo bundle for delegate-board.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

const n = React,
  r = JSXRuntime,
  i = 6e4,
  a = (e) => (typeof e == `number` && Number.isFinite(e) ? e : void 0),
  o = (e) => Math.max(0, a(e.estimate) ?? 0),
  s = (e) =>
    e > 0 && e < 0.01
      ? `<$0.01`
      : `$${e < 10 ? e.toFixed(2) : e < 100 ? e.toLocaleString(`en-US`, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : Math.round(e).toLocaleString(`en-US`)}`,
  c = new Intl.NumberFormat(`en-US`),
  l = (e) => {
    let t = Math.round(e),
      n = Math.floor(t / 60);
    return n < 24
      ? `${n}h ${String(t % 60).padStart(2, `0`)}m`
      : `${Math.floor(n / 24)}d ${n % 24}h`;
  },
  u = (e) => (e < 60 ? `${Math.round(e)} min` : l(e)),
  d = (e) => (e < 60 ? `${Math.round(e)}m` : l(e)),
  f = () =>
    typeof window < `u` &&
    window.matchMedia(`(prefers-reduced-motion: reduce)`).matches,
  p = `cubic-bezier(0.32, 0.72, 0.24, 1)`,
  m = (e) => {
    let t = new Date(e);
    return `${String(t.getHours()).padStart(2, `0`)}:${String(t.getMinutes()).padStart(2, `0`)}`;
  },
  h = (e, t) => {
    let n = new Date(e),
      r = (e) => new Date(e.getFullYear(), e.getMonth(), e.getDate()).getTime(),
      i = Math.round((r(n) - r(new Date(t))) / 864e5);
    return i <= 0
      ? m(e)
      : i < 7
        ? `${n.toLocaleDateString(`en-US`, { weekday: `short` })} ${m(e)}`
        : n.toLocaleDateString(`en-US`, { month: `short`, day: `numeric` });
  },
  ee = (e) =>
    e
      .trim()
      .split(/\s+/)
      .map((e) => e.match(/[\p{L}\p{N}]/u)?.[0] ?? ``)
      .join(``)
      .slice(0, 2)
      .toUpperCase(),
  te = (e) =>
    e.tools?.length
      ? (0, r.jsx)(`span`, {
          className: `ui-dbc__tools`,
          "aria-hidden": `true`,
          children: e.tools
            .slice(0, 3)
            .map((e, t) =>
              (0, r.jsx)(`span`, { className: `ui-dbc__tool`, children: e }, t),
            ),
        })
      : null,
  ne = (0, n.memo)(function ({
    t: e,
    dragging: t,
    picked: n,
    describedBy: i,
    track: a,
    on: s,
  }) {
    return (0, r.jsx)(`li`, {
      ref: a,
      className: `ui-dbc__task-slot`,
      children: (0, r.jsxs)(`button`, {
        type: `button`,
        className: `ui-dbc__task`,
        "data-task-id": e.id,
        "data-dragging": t ? `` : void 0,
        "data-picked": n ? `` : void 0,
        "aria-describedby": i,
        onPointerDown: (t) => s.down(t, e.id, `pile`),
        onPointerMove: s.move,
        onPointerUp: s.up,
        onPointerCancel: s.cancel,
        onKeyDown: (t) => s.key(t, e.id),
        children: [
          (0, r.jsx)(`span`, {
            className: `ui-dbc__grip`,
            children: (0, r.jsx)(g, {}),
          }),
          (0, r.jsxs)(`span`, {
            className: `ui-dbc__task-main`,
            children: [
              (0, r.jsx)(`span`, {
                className: `ui-dbc__task-title`,
                dir: `auto`,
                title: e.title,
                children: e.title,
              }),
              (0, r.jsxs)(`span`, {
                className: `ui-dbc__task-meta`,
                children: [te(e), `~`, u(o(e))],
              }),
            ],
          }),
        ],
      }),
    });
  }),
  re = () =>
    (0, r.jsxs)(`svg`, {
      width: `14`,
      height: `14`,
      viewBox: `0 0 14 14`,
      "aria-hidden": `true`,
      children: [
        (0, r.jsx)(`path`, {
          d: `M7 1.2c.4 2.9 1.9 4.4 4.8 4.8-2.9.4-4.4 1.9-4.8 4.8C6.6 7.9 5.1 6.4 2.2 6 5.1 5.6 6.6 4.1 7 1.2Z`,
          fill: `currentColor`,
        }),
        (0, r.jsx)(`circle`, {
          cx: `11.6`,
          cy: `11.4`,
          r: `1.1`,
          fill: `currentColor`,
          opacity: `0.55`,
        }),
      ],
    }),
  g = () =>
    (0, r.jsx)(`svg`, {
      width: `12`,
      height: `12`,
      viewBox: `0 0 12 12`,
      "aria-hidden": `true`,
      children: [3, 6, 9].map((e) =>
        [4.3, 7.7].map((t) =>
          (0, r.jsx)(
            `circle`,
            { cx: t, cy: e, r: `0.95`, fill: `currentColor` },
            `${t}-${e}`,
          ),
        ),
      ),
    }),
  ie = () =>
    (0, r.jsxs)(`svg`, {
      width: `12`,
      height: `12`,
      viewBox: `0 0 12 12`,
      "aria-hidden": `true`,
      className: `ui-dbc__spin`,
      children: [
        (0, r.jsx)(`circle`, {
          cx: `6`,
          cy: `6`,
          r: `4.6`,
          fill: `none`,
          stroke: `currentColor`,
          strokeOpacity: `0.25`,
          strokeWidth: `1.6`,
        }),
        (0, r.jsx)(`path`, {
          d: `M6 1.4a4.6 4.6 0 0 1 4.6 4.6`,
          fill: `none`,
          stroke: `currentColor`,
          strokeWidth: `1.6`,
          strokeLinecap: `round`,
        }),
      ],
    }),
  _ = (e) =>
    e && e.offsetWidth ? e.getBoundingClientRect().width / e.offsetWidth : 1;
function ae({
  agents: e,
  tasks: t,
  onAssign: l,
  now: m,
  mode: ae,
  defaultMode: v = `manual`,
  onModeChange: se,
  suggestion: y,
  formatCost: b = s,
  title: x = `Delegate`,
  className: S,
}) {
  let C = (0, n.useId)(),
    w = (0, n.useRef)(null),
    [T, E] = (0, n.useState)({}),
    [D, O] = (0, n.useState)(null),
    [ce, k] = (0, n.useState)(null),
    [A, j] = (0, n.useState)(null),
    [le, ue] = (0, n.useState)(0),
    [de, fe] = (0, n.useState)(``),
    [M, pe] = (0, n.useState)({}),
    [me, he] = (0, n.useState)(() => Date.now());
  (0, n.useEffect)(() => {
    if (m !== void 0) return;
    let e = window.setInterval(() => he(Date.now()), 3e4);
    return () => window.clearInterval(e);
  }, [m]);
  let N = m ?? me,
    [ge, _e] = (0, n.useState)(v),
    P = ae ?? ge,
    ve = (e) => {
      (_e(e), se?.(e));
    },
    F = (0, n.useRef)([]),
    I = t.map((e) => (e.id in T ? { ...e, agentId: T[e.id] } : e)),
    L = new Map(F.current.map((e, t) => [e, t])),
    R = [...I].sort((e, t) => (L.get(e.id) ?? -1) - (L.get(t.id) ?? -1)),
    z = R.filter((e) => !e.agentId),
    B = (e) => R.filter((t) => t.agentId === e),
    ye = (t) => e.find((e) => e.id === t),
    V = (e, t) => {
      let n = B(e.id).filter((e) => e.id !== t?.id);
      if (!n.length && !t) return null;
      let r = n.length ? (a(e.current) ?? o(n[0])) : 0,
        s = n.slice(1).reduce((e, t) => e + o(t), 0);
      return N + (r + s + (t ? o(t) : 0)) * i;
    },
    be = (e) => {
      let t = B(e.id);
      return t.length
        ? (a(e.current) ?? o(t[0])) + t.slice(1).reduce((e, t) => e + o(t), 0)
        : 0;
    },
    xe = (e, t) => {
      let n = a(e.rate);
      return n == null ? null : n * t;
    },
    H = e.reduce((e, t) => {
      let n = xe(t, be(t));
      return n == null ? e : (e ?? 0) + n;
    }, null),
    U = (e, t) => {
      let n = I.find((t) => t.id === e);
      if (!n || (n.agentId ?? null) === t) return;
      F.current = [...F.current.filter((t) => t !== e), e];
      let r = t ? ye(t)?.name : null;
      (fe(r ? `${n.title} → ${r}` : `${n.title} is unassigned again`),
        l ? l(e, t) : E((n) => ({ ...n, [e]: t })));
    },
    Se = () => [...e].sort((e, t) => (V(e) ?? N) - (V(t) ?? N))[0],
    W = z[0]?.id;
  (0, n.useEffect)(() => {
    if (P !== `auto` || !W || D) return;
    let e = window.setTimeout(
      () => {
        let e = Se();
        e && U(W, e.id);
      },
      f() ? 0 : 900,
    );
    return () => window.clearTimeout(e);
  }, [P, W, D]);
  let G = (0, n.useRef)(new Map()),
    Ce = (0, n.useRef)(new Map()),
    we = (e) => {
      let t = Ce.current.get(e);
      return (
        t ||
          ((t = (t) => {
            t ? G.current.set(e, t) : G.current.delete(e);
          }),
          Ce.current.set(e, t)),
        t
      );
    },
    Te = (0, n.useRef)(new Map()),
    K = (0, n.useRef)(null),
    q = JSON.stringify(R.map((e) => [e.id, e.agentId ?? null])),
    J = (0, n.useRef)(q);
  (w.current &&
    q !== J.current &&
    (Te.current = new Map(
      [...G.current].map(([e, t]) => [e, t.getBoundingClientRect()]),
    )),
    (0, n.useLayoutEffect)(() => {
      if (J.current === q) return;
      J.current = q;
      let e = K.current;
      if (((K.current = null), f())) return;
      let t = _(w.current);
      for (let [n, r] of G.current) {
        let i = e?.id === n ? e.rect : Te.current.get(n);
        if (!i) continue;
        let a = r.getBoundingClientRect(),
          o = (i.left - a.left) / t,
          s = (i.top - a.top) / t;
        if (Math.abs(o) < 1 && Math.abs(s) < 1) continue;
        let c =
          Math.abs(i.width - a.width) > 8 || Math.abs(i.height - a.height) > 4;
        r.animate(
          [
            {
              transform: `translate(${o}px, ${s}px)`,
              opacity: c ? 0.4 : 1,
              zIndex: 3,
            },
            { transform: `none`, opacity: 1, zIndex: 3 },
          ],
          { duration: 480, easing: p },
        );
      }
    }, [q]));
  let Y = (0, n.useRef)(null),
    Ee = (e, t) => {
      let n = document.elementFromPoint(e, t),
        r = n?.closest(`[data-agent]`);
      if (r && w.current?.contains(r)) return r.dataset.agent ?? null;
      let i = n?.closest(`[data-pile]`);
      return i && w.current?.contains(i) ? `pile` : null;
    },
    X = (e, t, n) => {
      e.button === 0 &&
        ((Y.current = {
          id: t,
          x: e.clientX,
          y: e.clientY,
          el: e.currentTarget,
          from: n,
        }),
        e.currentTarget.setPointerCapture(e.pointerId));
    },
    De = (e) => {
      let t = Y.current;
      if (t) {
        if (D) O({ ...D, x: e.clientX, y: e.clientY });
        else {
          if (Math.hypot(e.clientX - t.x, e.clientY - t.y) < 4) return;
          let n = t.el.getBoundingClientRect();
          (O({
            id: t.id,
            x: e.clientX,
            y: e.clientY,
            dx: t.x - n.left,
            dy: t.y - n.top,
            w: Math.max(n.width, 200),
            from: t.from,
          }),
            j(null));
        }
        k(Ee(e.clientX, e.clientY));
      }
    },
    Oe = (e) => {
      let t = Y.current;
      if (((Y.current = null), !t || !D)) return;
      let n = Ee(e.clientX, e.clientY),
        r = w.current?.querySelector(`.ui-dbc__ghost`);
      (r && n && (K.current = { id: D.id, rect: r.getBoundingClientRect() }),
        O(null),
        k(null),
        n === `pile` ? U(D.id, null) : n && U(D.id, n));
    },
    ke = (t, n) => {
      if (!e.length) return;
      let r = Number(t.key);
      if (r >= 1 && r <= e.length) {
        (t.preventDefault(), U(n, e[r - 1].id), j(null));
        return;
      }
      A === n
        ? t.key === `ArrowDown` || t.key === `ArrowUp`
          ? (t.preventDefault(),
            ue(
              (n) =>
                (n + (t.key === `ArrowDown` ? 1 : -1) + e.length) % e.length,
            ))
          : t.key === `Enter` || t.key === ` `
            ? (t.preventDefault(), U(n, e[le].id), j(null))
            : t.key === `Escape` && (t.preventDefault(), j(null))
        : (t.key === `Enter` || t.key === ` `) &&
          (t.preventDefault(),
          j(n),
          ue(0),
          fe(
            `Picked up ${I.find((e) => e.id === n)?.title}. Choose an agent with the arrow keys, Enter to hand it over.`,
          ));
    },
    Ae = D ? ce : A ? e[le]?.id : (y?.agentId ?? null),
    Z = I.find((e) => e.id === (D?.id ?? A ?? y?.taskId)),
    Q = (0, n.useRef)(null);
  Q.current = {
    down: X,
    move: De,
    up: Oe,
    cancel: () => {
      ((Y.current = null), O(null), k(null));
    },
    key: ke,
  };
  let je = (0, n.useMemo)(
      () => ({
        down: (e, t, n) => Q.current.down(e, t, n),
        move: (e) => Q.current.move(e),
        up: (e) => Q.current.up(e),
        cancel: () => Q.current.cancel(),
        key: (e, t) => Q.current.key(e, t),
      }),
      [],
    ),
    $ = te;
  return (0, r.jsxs)(`div`, {
    ref: w,
    className: [`ui-dbc`, S].filter(Boolean).join(` `),
    "data-dragging": D ? `` : void 0,
    children: [
      (0, r.jsxs)(`div`, {
        className: `ui-dbc__card`,
        children: [
          (0, r.jsxs)(`header`, {
            className: `ui-dbc__bar`,
            children: [
              (0, r.jsx)(`span`, {
                className: `ui-dbc__spark`,
                children: (0, r.jsx)(re, {}),
              }),
              (0, r.jsx)(`span`, {
                className: `ui-dbc__title`,
                dir: `auto`,
                title: x,
                children: x,
              }),
              (0, r.jsx)(`span`, {
                className: `ui-dbc__hint`,
                children:
                  P === `auto`
                    ? `New tasks go to whoever is free first`
                    : `Drag a task onto an agent`,
              }),
              (0, r.jsxs)(`button`, {
                type: `button`,
                role: `switch`,
                "aria-checked": P === `auto`,
                className: `ui-dbc__auto`,
                onClick: () => ve(P === `auto` ? `manual` : `auto`),
                children: [
                  (0, r.jsx)(`span`, {
                    className: `ui-dbc__auto-label`,
                    children: `Auto`,
                  }),
                  (0, r.jsx)(`span`, {
                    className: `ui-dbc__switch`,
                    "aria-hidden": `true`,
                    children: (0, r.jsx)(`span`, {}),
                  }),
                ],
              }),
            ],
          }),
          (0, r.jsxs)(`div`, {
            className: `ui-dbc__body`,
            children: [
              (0, r.jsxs)(`section`, {
                className: `ui-dbc__pile`,
                "data-pile": ``,
                "data-over": ce === `pile` && D?.from === `queue` ? `` : void 0,
                "aria-labelledby": `${C}-pile`,
                children: [
                  (0, r.jsxs)(`h4`, {
                    className: `ui-dbc__head`,
                    id: `${C}-pile`,
                    children: [
                      `Unassigned `,
                      (0, r.jsx)(`span`, {
                        className: `ui-dbc__count`,
                        children: c.format(z.length),
                      }),
                    ],
                  }),
                  (0, r.jsxs)(`ul`, {
                    className: `ui-dbc__tasks`,
                    "data-long": z.length > 12 ? `` : void 0,
                    children: [
                      z.map((e) =>
                        (0, r.jsx)(
                          ne,
                          {
                            t: e,
                            dragging: D?.id === e.id,
                            picked: A === e.id || y?.taskId === e.id,
                            describedBy: `${C}-how`,
                            track: we(e.id),
                            on: je,
                          },
                          e.id,
                        ),
                      ),
                      z.length === 0 &&
                        (0, r.jsx)(`li`, {
                          className: `ui-dbc__empty`,
                          children: `Everything is handed out`,
                        }),
                    ],
                  }),
                ],
              }),
              (0, r.jsxs)(`section`, {
                className: `ui-dbc__agents`,
                "aria-labelledby": `${C}-agents`,
                children: [
                  (0, r.jsxs)(`h4`, {
                    className: `ui-dbc__head`,
                    id: `${C}-agents`,
                    children: [
                      `Agents`,
                      H != null &&
                        H > 0 &&
                        (0, r.jsxs)(
                          `span`,
                          {
                            className: `ui-dbc__spend`,
                            children: [b(H), ` in queues`],
                          },
                          Math.round(H * 100),
                        ),
                    ],
                  }),
                  (0, r.jsx)(`ul`, {
                    className: `ui-dbc__roster`,
                    children: e.map((e, t) => {
                      let n = B(e.id),
                        i = V(e),
                        s = Ae === e.id,
                        l = s && Z && Z.agentId !== e.id ? V(e, Z) : null,
                        f = l && Z ? xe(e, o(Z)) : null;
                      return (0, r.jsxs)(
                        `li`,
                        {
                          className: `ui-dbc__agent`,
                          "data-agent": e.id,
                          "data-target": s ? `` : void 0,
                          children: [
                            (0, r.jsx)(`span`, {
                              className: `ui-dbc__avatar`,
                              "data-logo": e.avatar && !M[e.id] ? `` : void 0,
                              onErrorCapture: () =>
                                pe((t) => (t[e.id] ? t : { ...t, [e.id]: !0 })),
                              children:
                                e.avatar && !M[e.id] ? e.avatar : ee(e.name),
                            }),
                            (0, r.jsxs)(`span`, {
                              className: `ui-dbc__who`,
                              children: [
                                (0, r.jsxs)(`span`, {
                                  className: `ui-dbc__name-line`,
                                  children: [
                                    (0, r.jsx)(`span`, {
                                      className: `ui-dbc__name`,
                                      dir: `auto`,
                                      title: e.name,
                                      children: e.name,
                                    }),
                                    (0, r.jsx)(`span`, {
                                      className: `ui-dbc__key`,
                                      "aria-hidden": `true`,
                                      children: t + 1,
                                    }),
                                  ],
                                }),
                                (0, r.jsxs)(`span`, {
                                  className: `ui-dbc__model`,
                                  children: [
                                    (0, r.jsx)(`span`, {
                                      className: `ui-dbc__model-text`,
                                      dir: `auto`,
                                      title: e.model,
                                      children: e.model,
                                    }),
                                    a(e.rate) != null &&
                                      (0, r.jsxs)(`span`, {
                                        className: `ui-dbc__rate`,
                                        children: [b(a(e.rate)), `/min`],
                                      }),
                                  ],
                                }),
                              ],
                            }),
                            (0, r.jsxs)(`span`, {
                              className: `ui-dbc__load`,
                              children: [
                                f != null &&
                                  (0, r.jsxs)(
                                    `span`,
                                    {
                                      className: `ui-dbc__price`,
                                      children: [`+`, b(f)],
                                    },
                                    `price`,
                                  ),
                                l
                                  ? (0, r.jsxs)(
                                      `span`,
                                      {
                                        className: `ui-dbc__tag`,
                                        "data-kind": `preview`,
                                        children: [
                                          `+`,
                                          d(Z ? o(Z) : 0),
                                          ` until `,
                                          h(l, N),
                                        ],
                                      },
                                      `preview`,
                                    )
                                  : i
                                    ? (0, r.jsxs)(
                                        `span`,
                                        {
                                          className: `ui-dbc__tag`,
                                          "data-kind": `busy`,
                                          children: [`Busy until `, h(i, N)],
                                        },
                                        i,
                                      )
                                    : (0, r.jsx)(
                                        `span`,
                                        {
                                          className: `ui-dbc__tag`,
                                          "data-kind": `free`,
                                          children: `Free`,
                                        },
                                        `free`,
                                      ),
                              ],
                            }),
                            (0, r.jsxs)(`ul`, {
                              className: `ui-dbc__queue`,
                              "aria-label": `${e.name}'s queue`,
                              children: [
                                n
                                  .slice(0, 3)
                                  .map((e, t) =>
                                    (0, r.jsx)(
                                      `li`,
                                      {
                                        ref: we(e.id),
                                        className: `ui-dbc__chip-slot`,
                                        children: (0, r.jsxs)(`button`, {
                                          type: `button`,
                                          className: `ui-dbc__chip`,
                                          "data-chip-id": e.id,
                                          "data-running": t === 0 ? `` : void 0,
                                          "data-dragging":
                                            D?.id === e.id ? `` : void 0,
                                          title: `${e.title} · ~${u(o(e))}`,
                                          onPointerDown: (t) =>
                                            X(t, e.id, `queue`),
                                          onPointerMove: De,
                                          onPointerUp: Oe,
                                          onKeyDown: (t) => ke(t, e.id),
                                          children: [
                                            t === 0 ? (0, r.jsx)(ie, {}) : $(e),
                                            (0, r.jsx)(`span`, {
                                              className: `ui-dbc__chip-title`,
                                              dir: `auto`,
                                              children: e.title,
                                            }),
                                          ],
                                        }),
                                      },
                                      e.id,
                                    ),
                                  ),
                                n.length > 3 &&
                                  (0, r.jsxs)(`li`, {
                                    className: `ui-dbc__more`,
                                    children: [
                                      (0, r.jsxs)(`button`, {
                                        type: `button`,
                                        className: `ui-dbc__chip ui-dbc__chip--more`,
                                        "aria-describedby": `${C}-${e.id}-more`,
                                        children: [`+`, c.format(n.length - 3)],
                                      }),
                                      (0, r.jsx)(`span`, {
                                        className: `ui-dbc__tip`,
                                        id: `${C}-${e.id}-more`,
                                        role: `tooltip`,
                                        children: (0, r.jsxs)(`ul`, {
                                          className: `ui-dbc__tip-list`,
                                          children: [
                                            n
                                              .slice(3, 11)
                                              .map((e) =>
                                                (0, r.jsxs)(
                                                  `li`,
                                                  {
                                                    children: [
                                                      $(e),
                                                      (0, r.jsx)(`span`, {
                                                        className: `ui-dbc__tip-title`,
                                                        dir: `auto`,
                                                        children: e.title,
                                                      }),
                                                      (0, r.jsxs)(`span`, {
                                                        className: `ui-dbc__tip-min`,
                                                        children: [
                                                          `~`,
                                                          u(o(e)),
                                                        ],
                                                      }),
                                                    ],
                                                  },
                                                  e.id,
                                                ),
                                              ),
                                            n.length > 11 &&
                                              (0, r.jsxs)(`li`, {
                                                className: `ui-dbc__tip-min`,
                                                children: [
                                                  `+`,
                                                  c.format(n.length - 11),
                                                  ` more`,
                                                ],
                                              }),
                                          ],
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
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
      D &&
        Z &&
        (() => {
          let e = w.current,
            t = _(e),
            n = e?.getBoundingClientRect(),
            i = ((D.x - D.dx - (n?.left ?? 0)) / t).toFixed(1),
            a = ((D.y - D.dy - (n?.top ?? 0)) / t).toFixed(1);
          return (0, r.jsxs)(`div`, {
            className: `ui-dbc__ghost`,
            style: { left: `${i}px`, top: `${a}px`, width: D.w / t },
            "aria-hidden": `true`,
            children: [
              (0, r.jsx)(`span`, {
                className: `ui-dbc__grip`,
                children: (0, r.jsx)(g, {}),
              }),
              (0, r.jsxs)(`span`, {
                className: `ui-dbc__task-main`,
                children: [
                  (0, r.jsx)(`span`, {
                    className: `ui-dbc__task-title`,
                    dir: `auto`,
                    children: Z.title,
                  }),
                  (0, r.jsxs)(`span`, {
                    className: `ui-dbc__task-meta`,
                    children: [$(Z), `~`, u(o(Z))],
                  }),
                ],
              }),
            ],
          });
        })(),
      (0, r.jsx)(`span`, {
        className: `ui-dbc__sr`,
        id: `${C}-how`,
        children: `Drag onto an agent, or press Enter, choose with the arrow keys and press Enter again. Number keys hand it over at once.`,
      }),
      (0, r.jsx)(`span`, {
        className: `ui-dbc__sr`,
        "aria-live": `polite`,
        children: de,
      }),
    ],
  });
}
var oe = "",
  v = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 1200 1200`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        fill: `#D97757`,
        d: `M 233.959793 800.214905 L 468.644287 668.536987 L 472.590637 657.100647 L 468.644287 650.738403 L 457.208069 650.738403 L 417.986633 648.322144 L 283.892639 644.69812 L 167.597321 639.865845 L 54.926208 633.825623 L 26.577238 627.785339 L 3.3e-05 592.751709 L 2.73832 575.27533 L 26.577238 559.248352 L 60.724873 562.228149 L 136.187973 567.382629 L 249.422867 575.194763 L 331.570496 580.026978 L 453.261841 592.671082 L 472.590637 592.671082 L 475.328857 584.859009 L 468.724915 580.026978 L 463.570557 575.194763 L 346.389313 495.785217 L 219.543671 411.865906 L 153.100723 363.543762 L 117.181267 339.060425 L 99.060455 316.107361 L 91.248367 266.01355 L 123.865784 230.093994 L 167.677887 233.073853 L 178.872513 236.053772 L 223.248367 270.201477 L 318.040283 343.570496 L 441.825592 434.738342 L 459.946411 449.798706 L 467.194672 444.64447 L 468.080597 441.020203 L 459.946411 427.409485 L 392.617493 305.718323 L 320.778564 181.932983 L 288.80542 130.630859 L 280.348999 99.865845 C 277.369171 87.221436 275.194641 76.590698 275.194641 63.624268 L 312.322174 13.20813 L 332.8591 6.604126 L 382.389313 13.20813 L 403.248352 31.328979 L 434.013519 101.71814 L 483.865753 212.537048 L 561.181274 363.221497 L 583.812134 407.919434 L 595.892639 449.315491 L 600.40271 461.959839 L 608.214783 461.959839 L 608.214783 454.711609 L 614.577271 369.825623 L 626.335632 265.61084 L 637.771851 131.516846 L 641.718201 93.745117 L 660.402832 48.483276 L 697.530334 24.000122 L 726.52356 37.852417 L 750.362549 72 L 747.060486 94.067139 L 732.886047 186.201416 L 705.100708 330.52356 L 686.979919 427.167847 L 697.530334 427.167847 L 709.61084 415.087341 L 758.496704 350.174561 L 840.644348 247.490051 L 876.885925 206.738342 L 919.167847 161.71814 L 946.308838 140.29541 L 997.61084 140.29541 L 1035.38269 196.429626 L 1018.469849 254.416199 L 965.637634 321.422852 L 921.825562 378.201538 L 859.006714 462.765259 L 819.785278 530.41626 L 823.409424 535.812073 L 832.75177 534.92627 L 974.657776 504.724915 L 1051.328979 490.872559 L 1142.818848 475.167786 L 1184.214844 494.496582 L 1188.724854 514.147644 L 1172.456421 554.335693 L 1074.604126 578.496765 L 959.838989 601.449829 L 788.939636 641.879272 L 786.845764 643.409485 L 789.261841 646.389343 L 866.255127 653.637634 L 899.194702 655.409424 L 979.812134 655.409424 L 1129.932861 666.604187 L 1169.154419 692.537109 L 1192.671265 724.268677 L 1188.724854 748.429688 L 1128.322144 779.194641 L 1046.818848 759.865845 L 856.590759 714.604126 L 791.355774 698.335754 L 782.335693 698.335754 L 782.335693 703.731567 L 836.69812 756.885986 L 936.322205 846.845581 L 1061.073975 962.81897 L 1067.436279 991.490112 L 1051.409424 1014.120911 L 1034.496704 1011.704712 L 924.885986 929.234924 L 882.604126 892.107544 L 786.845764 811.48999 L 780.483276 811.48999 L 780.483276 819.946289 L 802.550415 852.241699 L 919.087341 1027.409424 L 925.127625 1081.127686 L 916.671204 1098.604126 L 886.469849 1109.154419 L 853.288696 1103.114136 L 785.073914 1007.355835 L 714.684631 899.516785 L 657.906067 802.872498 L 650.979858 806.81897 L 617.476624 1167.704834 L 601.771851 1186.147705 L 565.530212 1200 L 535.328857 1177.046997 L 519.302124 1139.919556 L 535.328857 1066.550537 L 554.657776 970.792053 L 570.362488 894.68457 L 584.536926 800.134277 L 592.993347 768.724976 L 592.429626 766.630859 L 585.503479 767.516968 L 514.22821 865.369263 L 405.825531 1011.865906 L 320.053711 1103.677979 L 299.516815 1111.812256 L 263.919525 1093.369263 L 267.221497 1060.429688 L 287.114136 1031.114136 L 405.825531 880.107361 L 477.422913 786.52356 L 523.651062 732.483276 L 523.328918 724.671265 L 520.590698 724.671265 L 205.288605 929.395935 L 149.154434 936.644409 L 124.993355 914.01355 L 127.973183 876.885986 L 139.409409 864.80542 L 234.201385 799.570435 L 233.879227 799.8927 Z`,
      }),
    }),
  se = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `currentColor`,
      "aria-hidden": `true`,
      style: { color: `var(--ui-dbc-strong, var(--ui-db-ink, #000))` },
      children: (0, r.jsx)(`path`, {
        d: `M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z`,
      }),
    }),
  y = () => {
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
      style: { color: `var(--ui-dbc-strong, var(--ui-db-ink, #000))` },
      children: (0, r.jsx)(`path`, {
        d: `M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z`,
      }),
    }),
  x = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `currentColor`,
      "aria-hidden": `true`,
      style: { color: `var(--ui-dbc-strong, var(--ui-db-ink, #181717))` },
      children: (0, r.jsx)(`path`, {
        d: `M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12`,
      }),
    }),
  S = () =>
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
  C = () =>
    (0, r.jsxs)(`svg`, {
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
  w = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `#FF7A59`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `M18.164 7.93V5.084a2.198 2.198 0 001.267-1.978v-.067A2.2 2.2 0 0017.238.845h-.067a2.2 2.2 0 00-2.193 2.193v.067a2.196 2.196 0 001.252 1.973l.013.006v2.852a6.22 6.22 0 00-2.969 1.31l.012-.01-7.828-6.095A2.497 2.497 0 104.3 4.656l-.012.006 7.697 5.991a6.176 6.176 0 00-1.038 3.446c0 1.343.425 2.588 1.147 3.607l-.013-.02-2.342 2.343a1.968 1.968 0 00-.58-.095h-.002a2.033 2.033 0 102.033 2.033 1.978 1.978 0 00-.1-.595l.005.014 2.317-2.317a6.247 6.247 0 104.782-11.134l-.036-.005zm-.964 9.378a3.206 3.206 0 113.215-3.207v.002a3.206 3.206 0 01-3.207 3.207z`,
      }),
    }),
  T = () =>
    (0, r.jsxs)(`svg`, {
      viewBox: `0 0 24 24`,
      "aria-hidden": `true`,
      children: [
        (0, r.jsx)(`rect`, {
          width: `24`,
          height: `24`,
          rx: `6`,
          fill: `#635BFF`,
        }),
        (0, r.jsx)(`path`, {
          fill: `#fff`,
          transform: `translate(5 5) scale(0.5833)`,
          d: `M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.594-7.305h.003z`,
        }),
      ],
    }),
  E = [
    {
      id: `research`,
      name: `Researcher`,
      model: `Opus 5.5`,
      avatar: (0, r.jsx)(v, {}),
      current: 6,
      rate: 0.08,
    },
    {
      id: `writer`,
      name: `Writer`,
      model: `Sonnet 5.5`,
      avatar: (0, r.jsx)(v, {}),
      rate: 0.03,
    },
    {
      id: `coder`,
      name: `Coder`,
      model: `GPT-6 Sol`,
      avatar: (0, r.jsx)(se, {}),
      current: 14,
      rate: 0.06,
    },
    {
      id: `ops`,
      name: `Ops`,
      model: `Gemini 3.8 Flash`,
      avatar: (0, r.jsx)(y, {}),
      rate: 0.01,
    },
  ],
  D = [
    {
      id: `scan`,
      title: `Competitor scan`,
      estimate: 10,
      tools: [(0, r.jsx)(b, {}, `n`)],
      agentId: `research`,
    },
    {
      id: `auth`,
      title: `Refactor auth`,
      estimate: 20,
      tools: [(0, r.jsx)(x, {}, `g`)],
      agentId: `coder`,
    },
    {
      id: `sdk`,
      title: `Upgrade Stripe SDK`,
      estimate: 8,
      tools: [(0, r.jsx)(T, {}, `s`), (0, r.jsx)(x, {}, `g`)],
      agentId: `coder`,
    },
    {
      id: `notes`,
      title: `Write release notes`,
      estimate: 12,
      tools: [(0, r.jsx)(b, {}, `n`), (0, r.jsx)(x, {}, `g`)],
    },
    {
      id: `flaky`,
      title: `Fix flaky checkout test`,
      estimate: 20,
      tools: [(0, r.jsx)(x, {}, `g`)],
    },
    {
      id: `churn`,
      title: `Summarize churn calls`,
      estimate: 15,
      tools: [(0, r.jsx)(S, {}, `s`), (0, r.jsx)(b, {}, `n`)],
    },
    {
      id: `pricing`,
      title: `Update pricing page`,
      estimate: 10,
      tools: [(0, r.jsx)(C, {}, `f`)],
    },
    {
      id: `crm`,
      title: `Clean up CRM duplicates`,
      estimate: 18,
      tools: [(0, r.jsx)(w, {}, `h`)],
    },
  ];
function O() {
  let [e, t] = (0, n.useState)(D),
    [i, a] = (0, n.useState)(null),
    [o, s] = (0, n.useState)(`manual`),
    c = (0, n.useRef)(null),
    l = (0, n.useRef)(!0),
    u = (0, n.useRef)([]),
    d = (e, t) => u.current.push(window.setTimeout(e, t)),
    f = (e, n) =>
      t((t) => [
        ...t.filter((t) => t.id !== e),
        { ...t.find((t) => t.id === e), agentId: n },
      ]),
    p = (e, t, n) => {
      (d(() => a({ taskId: e, agentId: t }), n),
        d(() => {
          (a(null), f(e, t));
        }, n + 1100));
    },
    m = () => {
      (u.current.forEach((e) => window.clearTimeout(e)),
        (u.current = []),
        t(D),
        a(null),
        s(`manual`),
        l.current &&
          (p(`notes`, `writer`, 1200),
          p(`flaky`, `coder`, 3200),
          p(`sdk`, `ops`, 5200),
          d(() => s(`auto`), 7200),
          d(m, 13500)));
    };
  (0, n.useEffect)(
    () => (m(), () => u.current.forEach((e) => window.clearTimeout(e))),
    [],
  );
  let h = (e) => {
    e &&
      l.current &&
      ((l.current = !1),
      u.current.forEach((e) => window.clearTimeout(e)),
      a(null));
  };
  return (0, r.jsx)(`div`, {
    ref: c,
    className: `db-demo`,
    onPointerDownCapture: (e) => h(e.nativeEvent.isTrusted),
    onKeyDownCapture: (e) => h(e.nativeEvent.isTrusted),
    children: (0, r.jsx)(ae, {
      agents: E,
      tasks: e,
      suggestion: i,
      mode: o,
      onModeChange: s,
      onAssign: f,
      title: `Delegate`,
    }),
  });
}
export const DelegateBoardDemo = O;
export default DelegateBoardDemo;
