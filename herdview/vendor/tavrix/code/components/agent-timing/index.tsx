// @ts-nocheck
"use client";
// Reconstructed from the public upstream demo bundle for agent-timing.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

 const n = React,
  r = JSXRuntime,
  i = [
    `rgba(166, 81, 240, 0.85)`,
    `rgba(20, 179, 240, 0.85)`,
    `rgba(95, 200, 138, 0.9)`,
    `rgba(238, 62, 158, 0.8)`,
    `rgba(94, 106, 210, 0.85)`,
    `rgba(20, 160, 150, 0.85)`,
  ],
  a = [0, 120, 240, 120, 240, 360, 240, 360, 480],
  o = (e) => {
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
  },
  s = (e) =>
    typeof e == `number` && Number.isFinite(e) ? Math.max(0, e) : null,
  c = (e) => {
    let t = Math.max(0, Math.round(e)),
      n = Math.floor(t / 3600),
      r = Math.floor((t % 3600) / 60),
      i = String(t % 60).padStart(2, `0`);
    return n ? `${n}:${String(r).padStart(2, `0`)}:${i}` : `${r}:${i}`;
  },
  l = (e) =>
    e < 10
      ? `${Math.max(0, e).toFixed(1).replace(/\.0$/, ``)}s`
      : e < 60
        ? `${Math.round(e)}s`
        : e < 3600
          ? `${Math.floor(e / 60)}m ${String(Math.round(e % 60)).padStart(2, `0`)}s`
          : `${Math.floor(e / 3600)}h ${String(Math.floor((e % 3600) / 60)).padStart(2, `0`)}m`,
  u = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 14400],
  d = (e, t) => u.find((n) => (e / n) * 90 <= t) ?? u[u.length - 1],
  f = { thinking: `Thinking`, tool: `Tool call`, waiting: `Waiting on you` },
  p = 64,
  m = 52,
  h = { thinking: 30, tool: 13, waiting: 30 },
  g = 5,
  _ = 0.9,
  ee = (e) => 1 - (1 - Math.min(1, Math.max(0, e))) ** 3,
  te = ({ id: e, person: t, busy: n }) =>
    (0, r.jsx)(`span`, {
      className: `ui-atgc__mark`,
      "data-busy": n ? `` : void 0,
      "aria-hidden": `true`,
      children: (t ? [1, 1, 1, 1, 1, 1, 1, 1, 1] : o(e)).map((e, t) =>
        (0, r.jsx)(
          `i`,
          {
            "data-on": e ? `` : void 0,
            style: { animationDelay: `${a[t]}ms` },
          },
          t,
        ),
      ),
    }),
  ne = ({
    x0: e,
    x1: t,
    y: n,
    base: r,
    from: i,
    to: a,
    rIn: o,
    rOut: s,
    open: c,
    drop: l,
  }) => {
    let u =
      i === n
        ? `M ${e} ${n}`
        : `M ${e - o} ${i} Q ${e} ${i} ${e} ${i + Math.sign(n - i) * o} L ${e} ${n - Math.sign(n - i) * o} Q ${e} ${n} ${e + o} ${n}`;
    return c
      ? `${u} L ${t} ${n}`
      : a === null
        ? l < 1
          ? `${u} L ${t - s} ${n} Q ${t} ${n} ${t} ${n + s} L ${t} ${Math.max(n + s, n + (r - n) * l)}`
          : ((u += ` L ${t - s} ${n} Q ${t} ${n} ${t} ${n + s} L ${t} ${r - s} Q ${t} ${r} ${t + s} ${r}`),
            u)
        : `${u} L ${t - (a === n ? 0 : s)} ${n}`;
  },
  re = ({
    x0: e,
    x1: t,
    y: n,
    base: r,
    from: i,
    to: a,
    rIn: o,
    rOut: s,
    open: c,
  }) => {
    let l = i === n ? 0 : o,
      u = c || (a !== null && a <= n) ? 0 : s;
    return `M ${e} ${r} L ${e} ${n + l} Q ${e} ${n} ${e + l} ${n} L ${t - u} ${n} Q ${t} ${n} ${t} ${n + u} L ${t} ${r} Z`;
  };
function v({
  participants: e,
  segments: t,
  handoffs: a,
  now: o,
  duration: u,
  title: v = `Run`,
  className: y,
}) {
  let b = (0, n.useId)(),
    x = b.replace(/[^a-zA-Z0-9]/g, ``),
    S = (Array.isArray(e) ? e : []).filter(
      (e, t, n) =>
        e &&
        typeof e.id == `string` &&
        e.id &&
        n.findIndex((t) => t?.id === e.id) === t,
    ),
    C = new Map(S.map((e, t) => [e.id, t])),
    w = new Map(),
    T = 0;
  for (let e of S)
    w.set(
      e.id,
      e.kind === `person`
        ? `var(--ui-atgc-person)`
        : (e.color ??
            (T++ === 0 ? `var(--ui-atgc-blue)` : i[(T - 2) % i.length])),
    );
  let E = (e) => (S.find((t) => t.id === e)?.name ?? ``).trim() || `Agent`,
    D = s(o),
    O = [];
  for (let e of Array.isArray(t) ? t : []) {
    if (!e || !C.has(e.who) || !(e.state in h)) continue;
    let t = s(e.start);
    if (t === null) continue;
    let n = s(e.end),
      r = n === null ? null : Math.max(t, n);
    (r === null && D !== null && t > D) ||
      O.push({
        id: typeof e.id == `string` && e.id ? e.id : `${e.who}@${t}`,
        who: e.who,
        state: e.state,
        start: t,
        end: r,
        label: typeof e.label == `string` ? e.label.trim() : ``,
      });
  }
  O.sort((e, t) => e.start - t.start);
  let k = [];
  for (let e of Array.isArray(a) ? a : []) {
    let t = s(e?.at);
    e &&
      t !== null &&
      C.has(e.from) &&
      C.has(e.to) &&
      e.from !== e.to &&
      ((D !== null && t > D) ||
        k.push({
          id: typeof e.id == `string` && e.id ? e.id : `${e.from}>${e.to}@${t}`,
          from: e.from,
          to: e.to,
          at: t,
          label: typeof e.label == `string` ? e.label.trim() : ``,
        }));
  }
  k.sort((e, t) => e.at - t.at);
  let A = Math.max(
      D ?? 0,
      ...O.map((e) => e.end ?? D ?? e.start),
      ...k.map((e) => e.at),
      1,
    ),
    j = Math.max(s(u) ?? 0, A * (s(u) ? 1 : 1.08), 1),
    M = (e) => Math.min(j, e.end ?? D ?? e.start),
    N = (0, n.useRef)(null),
    [P, ae] = (0, n.useState)(0);
  (0, n.useLayoutEffect)(() => {
    let e = N.current;
    if (!e) return;
    let t = new ResizeObserver(() => ae(e.clientWidth));
    return (t.observe(e), () => t.disconnect());
  }, []);
  let F = (e) => (Math.min(j, Math.max(0, e)) / j) * P,
    oe = d(j, P || 400),
    I = [];
  for (let e = 0; e <= j + 1e-6 && I.length < 200; e += oe) I.push(e);
  let L = new Map(),
    R = j * 0.002;
  for (let e of S) {
    let t = C.get(e.id),
      n = t * p + m,
      r = O.filter((t) => t.who === e.id),
      i = r.map((e, n) => {
        let i = r[n + 1],
          a = F(e.start);
        return {
          x0: a,
          x1: Math.max(a + 1, F(i ? Math.min(M(e), i.start) : M(e))),
          y: t * p + h[e.state],
          open: e.end === null && D !== null && !i,
        };
      });
    (i.forEach((e, t) => {
      let a = r[t],
        o = t > 0 && M(r[t - 1]) >= a.start - R ? i[t - 1].y : n;
      D !== null && (e.y = o + (e.y - o) * ee((D - a.start) / _));
    }),
      i.forEach((e, t) => {
        let a = r[t],
          o = t > 0 && M(r[t - 1]) >= a.start - R ? i[t - 1] : null,
          s =
            !e.open && t < r.length - 1 && M(a) >= r[t + 1].start - R
              ? i[t + 1]
              : null,
          c = o ? o.y : n,
          l = Math.min(
            g,
            (e.x1 - e.x0) / 2,
            o ? (o.x1 - o.x0) / 2 : g,
            Math.abs(e.y - c) / 2,
          ),
          u = s
            ? Math.min(
                g,
                (s.x1 - s.x0) / 2,
                (e.x1 - e.x0) / 2,
                Math.abs(s.y - e.y) / 2,
              )
            : Math.min(g, (e.x1 - e.x0) / 2, (n - e.y) / 2),
          d = D === null || a.end === null ? 1 : ee((D - a.end) / _);
        L.set(a.id, {
          ...e,
          base: n,
          from: c,
          to: s ? s.y : null,
          rIn: l,
          rOut: u,
          drop: d,
        });
      }));
  }
  let z = new Map(
      O.filter((e) => e.end === null && D !== null).map((e) => [e.who, e]),
    ),
    B = [...z.values()].filter((e) => e.state === `waiting`).length,
    V = [...z.values()].filter((e) => e.state === `tool`).length,
    se = (e) =>
      O.filter((t) => t.who === e && t.state !== `waiting`).reduce(
        (e, t) => e + (M(t) - t.start),
        0,
      ),
    ce = (e) => {
      if (e.kind === `person`)
        return B > 0 ? { text: `Your turn`, tone: `wait` } : { text: `` };
      let t = z.get(e.id);
      if (t)
        return t.state === `waiting`
          ? { text: `Waiting`, tone: `wait` }
          : t.state === `tool`
            ? { text: t.label || `Tool call`, tone: `tool` }
            : { text: t.label || `Thinking` };
      if (D !== null) return { text: `Idle`, tone: `idle` };
      let n = se(e.id);
      return n > 0 ? { text: `${l(n)} busy`, tone: `idle` } : { text: `` };
    },
    H = [
      ...O.map((e) => ({ kind: `seg`, seg: e })),
      ...k.map((e) => ({ kind: `hand`, hand: e })),
    ],
    U = (e) => (e.kind === `seg` ? `s:${e.seg.id}` : `h:${e.hand.id}`),
    W = (e) => (e.kind === `seg` ? e.seg.start : e.hand.at),
    G = (e) =>
      e.kind === `seg`
        ? C.get(e.seg.who)
        : Math.min(C.get(e.hand.from), C.get(e.hand.to)),
    [le, K] = (0, n.useState)(null),
    [ue, q] = (0, n.useState)(null),
    J = le ?? ue,
    Y = J ? H.find((e) => U(e) === J) : void 0,
    X = (0, n.useRef)(new Map()),
    [Z, de] = (0, n.useState)(null),
    fe = H.length ? U([...H].sort((e, t) => W(e) - W(t))[0]) : null,
    pe = Z && H.some((e) => U(e) === Z) ? Z : fe,
    me = (e, t) => {
      let n = (e) => {
          if (!e) return;
          let t = U(e);
          (de(t), X.current.get(t)?.focus());
        },
        r = G(t),
        i = (e) => H.filter((t) => G(t) === e).sort((e, t) => W(e) - W(t)),
        a = i(r),
        o = a.findIndex((e) => U(e) === U(t)),
        s = (e) =>
          i(e).sort((e, n) => Math.abs(W(e) - W(t)) - Math.abs(W(n) - W(t)))[0],
        c = [...new Set(H.map(G))].sort((e, t) => e - t),
        l = c.indexOf(r);
      if (e.key === `ArrowRight`) n(a[o + 1]);
      else if (e.key === `ArrowLeft`) n(a[o - 1]);
      else if (e.key === `ArrowDown`)
        n(c[l + 1] === void 0 ? void 0 : s(c[l + 1]));
      else if (e.key === `ArrowUp`)
        n(c[l - 1] === void 0 ? void 0 : s(c[l - 1]));
      else if (e.key === `Home`) n(a[0]);
      else if (e.key === `End`) n(a[a.length - 1]);
      else if (e.key === `Escape` && ue) q(null);
      else return;
      e.preventDefault();
    },
    Q = (e) => ({
      ref: (t) => {
        t ? X.current.set(U(e), t) : X.current.delete(U(e));
      },
      tabIndex: U(e) === pe ? 0 : -1,
      onMouseEnter: () => K(U(e)),
      onMouseLeave: () => K((t) => (t === U(e) ? null : t)),
      onFocus: (t) => {
        (de(U(e)), t.currentTarget.matches(`:focus-visible`) && q(U(e)));
      },
      onBlur: () => q(null),
      onKeyDown: (t) => me(t, e),
    }),
    he = (0, n.useRef)(null);
  (0, n.useLayoutEffect)(() => {
    let e = he.current,
      t = N.current;
    if (!e || !t || !Y) return;
    let n = e.offsetWidth,
      r = e.offsetHeight,
      i,
      a,
      o;
    if (Y.kind === `seg`) {
      let e = L.get(Y.seg.id);
      ((i = e ? (e.x0 + e.x1) / 2 : 0),
        (a = (e?.y ?? 0) - 4),
        (o = e?.base ?? 0));
    } else {
      let e = Y.hand;
      ((i = F(e.at)),
        (a = Math.min(C.get(e.from), C.get(e.to)) * p + 20),
        (o = Math.max(C.get(e.from), C.get(e.to)) * p + m));
    }
    let s = S.length * p,
      c = o + 8 + r <= s + 30 ? o + 8 : a - r - 8;
    ((e.style.left = `${Math.max(-t.offsetLeft + 4, Math.min(i - n / 2, P - n))}px`),
      (e.style.top = `${c}px`));
  });
  let ge = (e) => {
      if (e.kind === `hand`)
        return `${E(e.hand.from)} handed ${e.hand.label ? `“${e.hand.label}” ` : `work `}to ${E(e.hand.to)} at ${c(e.hand.at)}`;
      let t = e.seg,
        n = t.end === null;
      return `${E(t.who)}, ${f[t.state].toLowerCase()}${t.label ? `, ${t.label}` : ``}, from ${c(t.start)}${n ? `, still running` : ` for ${l(M(t) - t.start)}`}`;
    },
    $ = (e) => (e.state === `waiting` ? `var(--ui-atgc-amber)` : w.get(e.who)),
    _e = [...new Set([...w.values(), `var(--ui-atgc-amber)`])],
    ve = (e) => `${x}f${_e.indexOf(e)}`;
  return (0, r.jsxs)(`section`, {
    className: [`ui-atgc`, y].filter(Boolean).join(` `),
    "aria-labelledby": b,
    style: { "--ui-atgc-rows": S.length },
    children: [
      (0, r.jsxs)(`header`, {
        className: `ui-atgc__bar`,
        children: [
          (0, r.jsx)(`span`, {
            className: `ui-atgc__title`,
            id: b,
            dir: `auto`,
            title: v,
            children: v || `Run`,
          }),
          (0, r.jsxs)(`span`, {
            className: `ui-atgc__sum`,
            children: [
              B > 0 &&
                (0, r.jsx)(`span`, {
                  className: `ui-atgc__sum-wait`,
                  children: B === 1 ? `Waiting on you` : `${B} waiting on you`,
                }),
              V > 0 &&
                (0, r.jsxs)(`span`, {
                  children: [
                    (0, r.jsx)(`b`, { children: V }),
                    ` `,
                    V === 1 ? `tool call` : `tool calls`,
                  ],
                }),
              (0, r.jsx)(`span`, {
                className: `ui-atgc__sum-time`,
                children: c(D === null ? A : D),
              }),
            ],
          }),
        ],
      }),
      (0, r.jsxs)(`div`, {
        className: `ui-atgc__grid`,
        children: [
          (0, r.jsx)(`ul`, {
            className: `ui-atgc__names`,
            "aria-label": `Participants`,
            children: S.map((e) => {
              let t = ce(e);
              return (0, r.jsxs)(
                `li`,
                {
                  className: `ui-atgc__who`,
                  style: { "--ui-atgc-c": w.get(e.id) },
                  title: e.name,
                  children: [
                    (0, r.jsx)(te, {
                      id: e.id,
                      person: e.kind === `person`,
                      busy: z.has(e.id) && e.kind !== `person`,
                    }),
                    (0, r.jsx)(`span`, {
                      className: `ui-atgc__name`,
                      dir: `auto`,
                      children: E(e.id),
                    }),
                    (0, r.jsx)(`span`, {
                      className: `ui-atgc__status`,
                      "data-tone": t.tone,
                      dir: `auto`,
                      children: t.text,
                    }),
                  ],
                },
                e.id,
              );
            }),
          }),
          (0, r.jsxs)(`div`, {
            ref: N,
            className: `ui-atgc__plot`,
            onMouseLeave: () => K(null),
            children: [
              P > 0 &&
                I.map((e) =>
                  e > 0
                    ? (0, r.jsx)(
                        `span`,
                        {
                          className: `ui-atgc__grid-line`,
                          style: { left: F(e) },
                          "aria-hidden": `true`,
                        },
                        e,
                      )
                    : null,
                ),
              S.map((e, t) =>
                (0, r.jsx)(
                  `span`,
                  {
                    className: `ui-atgc__base`,
                    style: { top: t * p + m, width: P },
                    "aria-hidden": `true`,
                  },
                  e.id,
                ),
              ),
              S.length === 0
                ? (0, r.jsx)(`p`, {
                    className: `ui-atgc__empty`,
                    children: `No participants yet`,
                  })
                : O.length === 0 && k.length === 0
                  ? (0, r.jsx)(`p`, {
                      className: `ui-atgc__empty`,
                      children: `Nothing happened yet`,
                    })
                  : null,
              P > 0 &&
                (0, r.jsxs)(`svg`, {
                  className: `ui-atgc__svg`,
                  width: P,
                  height: S.length * p,
                  "aria-hidden": `true`,
                  children: [
                    (0, r.jsx)(`defs`, {
                      children: _e.map((e) =>
                        (0, r.jsxs)(
                          `linearGradient`,
                          {
                            id: ve(e),
                            x1: `0`,
                            y1: `0`,
                            x2: `0`,
                            y2: `1`,
                            children: [
                              (0, r.jsx)(`stop`, {
                                offset: `0`,
                                style: { stopColor: e, stopOpacity: 0.2 },
                              }),
                              (0, r.jsx)(`stop`, {
                                offset: `1`,
                                style: { stopColor: e, stopOpacity: 0.03 },
                              }),
                            ],
                          },
                          e,
                        ),
                      ),
                    }),
                    O.map((e) => {
                      let t = L.get(e.id);
                      if (!t) return null;
                      let n = $(e);
                      return (0, r.jsxs)(
                        `g`,
                        {
                          className: `ui-atgc__seg`,
                          "data-state": e.state,
                          "data-dim": J && J !== `s:${e.id}` ? `` : void 0,
                          style: { "--ui-atgc-c": n },
                          children: [
                            (0, r.jsx)(`path`, {
                              className: `ui-atgc__area`,
                              d: re(t),
                              fill: `url(#${ve(n)})`,
                            }),
                            (0, r.jsx)(`path`, {
                              className: `ui-atgc__line`,
                              d: ne(t),
                            }),
                            t.open &&
                              (0, r.jsxs)(r.Fragment, {
                                children: [
                                  (0, r.jsx)(`circle`, {
                                    className: `ui-atgc__pulse`,
                                    cx: t.x1,
                                    cy: t.y,
                                    r: 3,
                                  }),
                                  (0, r.jsx)(`circle`, {
                                    className: `ui-atgc__dot`,
                                    cx: t.x1,
                                    cy: t.y,
                                    r: 3,
                                  }),
                                ],
                              }),
                          ],
                        },
                        e.id,
                      );
                    }),
                  ],
                }),
              P > 0 &&
                (0, r.jsxs)(`ul`, {
                  className: `ui-atgc__steps`,
                  "aria-label": `${v || `Run`} – steps and hand-offs`,
                  children: [
                    O.map((e) => {
                      let t = L.get(e.id);
                      if (!t) return null;
                      let n = { kind: `seg`, seg: e },
                        i = t.x1 - t.x0,
                        a =
                          e.label ||
                          (e.state === `waiting` ? `Waiting on you` : ``);
                      return (0, r.jsx)(
                        `li`,
                        {
                          ...Q(n),
                          className: `ui-atgc__step`,
                          "data-state": e.state,
                          "aria-label": ge(n),
                          style: {
                            "--ui-atgc-c": $(e),
                            left: t.x0,
                            width: Math.max(4, i),
                            top: t.y - 3,
                            height: t.base - t.y + 3,
                          },
                          children:
                            a && i > 40
                              ? (0, r.jsx)(`span`, {
                                  className: `ui-atgc__step-label`,
                                  dir: `auto`,
                                  "aria-hidden": `true`,
                                  "data-dim": J && J !== U(n) ? `` : void 0,
                                  children: a,
                                })
                              : null,
                        },
                        e.id,
                      );
                    }),
                    k.map((e, t) => {
                      let n = { kind: `hand`, hand: e },
                        i = C.get(e.from),
                        a = C.get(e.to),
                        o = a > i,
                        s = i * p + m,
                        c = a * p + m,
                        l = Math.abs(c - s),
                        u =
                          D === null
                            ? 1
                            : Math.min(1, Math.max(0, (D - e.at) / 0.6)),
                        d = `${x}h${t}`,
                        f = o ? 4 : 4 + l,
                        h = o ? 4 + l : 4,
                        g = `M 5 ${f} L 5 ${h}`;
                      return (0, r.jsx)(
                        `li`,
                        {
                          ...Q(n),
                          className: `ui-atgc__hand`,
                          "data-dim": J && J !== U(n) ? `` : void 0,
                          "aria-label": ge(n),
                          style: {
                            "--ui-atgc-c": w.get(e.from),
                            left: F(e.at) - 5,
                            top: Math.min(s, c) - 4,
                            width: 10,
                            height: l + 8,
                          },
                          children: (0, r.jsxs)(`svg`, {
                            className: `ui-atgc__hand-svg`,
                            width: 10,
                            height: l + 8,
                            "aria-hidden": `true`,
                            children: [
                              (0, r.jsx)(`mask`, {
                                id: d,
                                maskUnits: `userSpaceOnUse`,
                                x: 0,
                                y: 0,
                                width: 10,
                                height: l + 8,
                                children: (0, r.jsx)(`path`, {
                                  d: g,
                                  pathLength: 1,
                                  fill: `none`,
                                  stroke: `#fff`,
                                  strokeWidth: 4,
                                  style: { strokeDasharray: `${u} 1` },
                                }),
                              }),
                              (0, r.jsx)(`path`, {
                                className: `ui-atgc__hand-wire`,
                                d: g,
                                mask: `url(#${d})`,
                              }),
                              u >= 1 &&
                                (0, r.jsx)(`circle`, {
                                  className: `ui-atgc__hand-dot`,
                                  cx: 5,
                                  cy: h,
                                  r: 2.5,
                                }),
                            ],
                          }),
                        },
                        e.id,
                      );
                    }),
                  ],
                }),
              D !== null &&
                P > 0 &&
                (0, r.jsx)(`span`, {
                  className: `ui-atgc__now`,
                  style: { left: F(D) },
                  "aria-hidden": `true`,
                }),
              Y &&
                (0, r.jsx)(
                  `div`,
                  {
                    ref: he,
                    className: `ui-atgc__tip`,
                    role: `tooltip`,
                    style: {
                      "--ui-atgc-c":
                        Y.kind === `seg` ? $(Y.seg) : w.get(Y.hand.from),
                    },
                    children:
                      Y.kind === `seg`
                        ? (0, r.jsxs)(r.Fragment, {
                            children: [
                              (0, r.jsxs)(`span`, {
                                className: `ui-atgc__tip-head`,
                                style: { "--ui-atgc-c": w.get(Y.seg.who) },
                                children: [
                                  (0, r.jsx)(te, {
                                    id: Y.seg.who,
                                    person:
                                      S[C.get(Y.seg.who)]?.kind === `person`,
                                  }),
                                  (0, r.jsx)(`bdi`, { children: E(Y.seg.who) }),
                                  (0, r.jsx)(`span`, {
                                    className: `ui-atgc__tip-state`,
                                    "data-state": Y.seg.state,
                                    children: f[Y.seg.state],
                                  }),
                                ],
                              }),
                              Y.seg.label &&
                                (0, r.jsx)(`span`, {
                                  className: `ui-atgc__tip-label`,
                                  dir: `auto`,
                                  children: Y.seg.label,
                                }),
                              (0, r.jsxs)(`span`, {
                                className: `ui-atgc__tip-meta`,
                                children: [
                                  c(Y.seg.start),
                                  ` – `,
                                  Y.seg.end === null && D !== null
                                    ? `now`
                                    : c(M(Y.seg)),
                                  ` · `,
                                  Y.seg.end === null && D !== null
                                    ? `${l(M(Y.seg) - Y.seg.start)} so far`
                                    : l(M(Y.seg) - Y.seg.start),
                                ],
                              }),
                            ],
                          })
                        : (0, r.jsxs)(r.Fragment, {
                            children: [
                              (0, r.jsxs)(`span`, {
                                className: `ui-atgc__tip-head`,
                                children: [
                                  (0, r.jsx)(`bdi`, {
                                    children: E(Y.hand.from),
                                  }),
                                  (0, r.jsx)(`span`, {
                                    className: `ui-atgc__tip-to`,
                                    "aria-hidden": `true`,
                                    children: `→`,
                                  }),
                                  (0, r.jsx)(`bdi`, { children: E(Y.hand.to) }),
                                ],
                              }),
                              Y.hand.label &&
                                (0, r.jsx)(`span`, {
                                  className: `ui-atgc__tip-label`,
                                  dir: `auto`,
                                  children: Y.hand.label,
                                }),
                              (0, r.jsxs)(`span`, {
                                className: `ui-atgc__tip-meta`,
                                children: [`Handed over at `, c(Y.hand.at)],
                              }),
                            ],
                          }),
                  },
                  J,
                ),
            ],
          }),
          (0, r.jsx)(`div`, {
            className: `ui-atgc__gutter`,
            "aria-hidden": `true`,
          }),
          (0, r.jsxs)(`div`, {
            className: `ui-atgc__axis`,
            "aria-hidden": `true`,
            children: [
              P > 0 &&
                I.map((e) =>
                  (0, r.jsx)(
                    `span`,
                    {
                      className: `ui-atgc__tick`,
                      style: { left: F(e) },
                      "data-edge":
                        e === 0 ? `start` : F(e) > P - 24 ? `end` : void 0,
                      "data-hide":
                        D !== null && Math.abs(F(e) - F(D)) < 34 ? `` : void 0,
                      children: c(e),
                    },
                    e,
                  ),
                ),
              D !== null &&
                P > 0 &&
                (0, r.jsx)(`span`, {
                  className: `ui-atgc__now-pill`,
                  style: { left: F(D) },
                  children: c(D),
                }),
            ],
          }),
        ],
      }),
    ],
  });
}
var ie = "",
  y = [
    { id: `you`, name: `You`, kind: `person` },
    { id: `lead`, name: `Lead` },
    { id: `coder`, name: `Coder` },
    { id: `tester`, name: `Tester` },
    { id: `reviewer`, name: `Reviewer` },
    { id: `docs`, name: `Docs` },
  ],
  b = [
    {
      who: `lead`,
      state: `thinking`,
      start: 0.6,
      end: 4,
      label: `Planning the fix`,
    },
    { who: `lead`, state: `tool`, start: 4, end: 8, label: `search_code` },
    {
      who: `lead`,
      state: `thinking`,
      start: 9,
      end: 10.5,
      label: `Splitting the work`,
    },
    {
      who: `coder`,
      state: `thinking`,
      start: 9,
      end: 11.5,
      label: `Reading the cart code`,
    },
    { who: `coder`, state: `tool`, start: 11.5, end: 15, label: `read_file` },
    {
      who: `coder`,
      state: `thinking`,
      start: 15,
      end: 17,
      label: `Finding the rounding error`,
    },
    { who: `coder`, state: `tool`, start: 17, end: 22.5, label: `edit_file` },
    { who: `tester`, state: `tool`, start: 23.5, end: 29, label: `run_tests` },
    {
      who: `tester`,
      state: `thinking`,
      start: 29,
      end: 30,
      label: `Reading the results`,
    },
    {
      who: `reviewer`,
      state: `thinking`,
      start: 25,
      end: 26.5,
      label: `Reading the diff`,
    },
    {
      who: `reviewer`,
      state: `tool`,
      start: 26.5,
      end: 29.5,
      label: `review_diff`,
    },
    {
      who: `reviewer`,
      state: `thinking`,
      start: 29.5,
      end: 31.2,
      label: `Writing notes`,
    },
    {
      who: `docs`,
      state: `thinking`,
      start: 40.6,
      end: 41.6,
      label: `Reading the change`,
    },
    {
      who: `docs`,
      state: `tool`,
      start: 41.6,
      end: 43.6,
      label: `update_changelog`,
    },
    {
      who: `lead`,
      state: `thinking`,
      start: 30.5,
      end: 33,
      label: `Checking the change`,
    },
    {
      who: `lead`,
      state: `waiting`,
      start: 33.5,
      end: 39.5,
      label: `Approve the fix?`,
    },
    {
      who: `lead`,
      state: `tool`,
      start: 40,
      end: 44,
      label: `open_pull_request`,
    },
  ],
  x = [
    { from: `you`, to: `lead`, at: 0.2, label: `Fix the cart total bug` },
    { from: `lead`, to: `coder`, at: 8.6, label: `Fix rounding in cart.ts` },
    { from: `coder`, to: `tester`, at: 23, label: `Run the cart tests` },
    {
      from: `coder`,
      to: `reviewer`,
      at: 24.6,
      label: `Review the rounding fix`,
    },
    { from: `tester`, to: `lead`, at: 30.2, label: `All 48 tests pass` },
    { from: `reviewer`, to: `lead`, at: 31.5, label: `Looks good, one nit` },
    { from: `lead`, to: `you`, at: 33.2, label: `Approve the fix?` },
    { from: `you`, to: `lead`, at: 39.6, label: `Approved` },
    { from: `lead`, to: `docs`, at: 40.2, label: `Add it to the changelog` },
    { from: `docs`, to: `lead`, at: 43.9, label: `Changelog updated` },
    { from: `lead`, to: `you`, at: 44.4, label: `Pull request #482 is ready` },
  ],
  S = 46,
  C = 3,
  w = () =>
    typeof window < `u` &&
    !!window.matchMedia?.(`(prefers-reduced-motion: reduce)`).matches;
function T() {
  let [e, t] = (0, n.useState)(() => (w() ? 36 : 0)),
    [i, a] = (0, n.useState)(!1),
    o = (0, n.useRef)({ t0: 0, from: 0 });
  (0, n.useEffect)(() => {
    if (i || w()) return;
    let n = 0;
    o.current = { t0: performance.now(), from: e };
    let r = (e) => {
      let i = o.current.from + ((e - o.current.t0) / 1e3) * C;
      (i >= 55.6 ? ((o.current = { t0: e, from: 0 }), t(0)) : t(Math.min(S, i)),
        (n = requestAnimationFrame(r)));
    };
    return ((n = requestAnimationFrame(r)), () => cancelAnimationFrame(n));
  }, [i]);
  let s = b
      .filter((t) => t.start <= e)
      .map((t) => (t.end !== void 0 && t.end > e ? { ...t, end: void 0 } : t)),
    c = x.filter((t) => t.at <= e);
  return (0, r.jsx)(`div`, {
    className: `atg-demo`,
    onFocus: (e) =>
      a(e.target instanceof HTMLElement && e.target.matches(`:focus-visible`)),
    onBlur: (e) => {
      e.currentTarget.contains(e.relatedTarget) || a(!1);
    },
    children: (0, r.jsx)(v, {
      title: `Fix the cart total`,
      participants: y,
      segments: s,
      handoffs: c,
      now: e >= S ? void 0 : e,
      duration: S,
    }),
  });
}
export const AgentTimingDemo = T;
export default AgentTimingDemo;
