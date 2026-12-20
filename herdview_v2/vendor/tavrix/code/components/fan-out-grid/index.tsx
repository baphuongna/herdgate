// @ts-nocheck
"use client";
// Reconstructed from the public upstream demo bundle for fan-out-grid.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

const n = React,
  r = JSXRuntime,
  i = [`done`, `running`, `retrying`, `failed`, `queued`],
  a = [`done`, `running`, `retrying`, `failed`],
  o = {
    queued: `Queued`,
    running: `Running`,
    retrying: `Retrying`,
    done: `Done`,
    failed: `Failed`,
  },
  s = 1e3,
  c = (e) => (e !== void 0 && Number.isFinite(e) ? e : void 0),
  l = (e) =>
    e === 0
      ? `$0`
      : e < 0.001
        ? `<$0.001`
        : e < 0.01
          ? `$${e.toFixed(3)}`
          : e < 100
            ? `$${e.toFixed(2)}`
            : `$${Math.round(e).toLocaleString(`en-US`)}`,
  u = (e) => {
    let t = Number.isFinite(e) ? Math.max(0, e) : 0;
    if (t < s) return `${Math.round(t)}ms`;
    if (t < 10 * s) return `${(t / s).toFixed(1)}s`;
    let n = Math.round(t / s);
    if (n < 60) return `${n}s`;
    let r = Math.floor(n / 60);
    if (r < 60) return `${r}m ${String(n % 60).padStart(2, `0`)}s`;
    let i = Math.floor(r / 60);
    return i < 24
      ? `${i}h ${String(r % 60).padStart(2, `0`)}m`
      : `${Math.floor(i / 24)}d ${i % 24}h`;
  },
  d = (e) => e.toLocaleString(`en-US`),
  f = (0, n.memo)(function ({
    i: e,
    status: t,
    dim: n,
    on: i,
    pinned: a,
    setRef: o,
    onEnter: s,
    onPick: c,
  }) {
    return (0, r.jsx)(`span`, {
      ref: (t) => o(e, t),
      className: `ui-fogc__cell`,
      "data-status": t,
      "data-dim": n ? `` : void 0,
      "data-on": i ? `` : void 0,
      "data-pinned": a ? `` : void 0,
      style: { "--i": e, "--d": Math.min(e, 240) },
      onMouseEnter: () => s(e),
      onClick: () => c(e),
    });
  }),
  p = () =>
    (0, r.jsxs)(`svg`, {
      width: `16`,
      height: `16`,
      viewBox: `0 0 16 16`,
      fill: `none`,
      "aria-hidden": `true`,
      children: [
        (0, r.jsx)(`circle`, {
          cx: `3`,
          cy: `8`,
          r: `1.9`,
          fill: `currentColor`,
        }),
        (0, r.jsx)(`rect`, {
          x: `10.2`,
          y: `1.6`,
          width: `3.6`,
          height: `3.6`,
          rx: `1`,
          fill: `currentColor`,
          opacity: `0.9`,
        }),
        (0, r.jsx)(`rect`, {
          x: `10.2`,
          y: `6.2`,
          width: `3.6`,
          height: `3.6`,
          rx: `1`,
          fill: `currentColor`,
          opacity: `0.6`,
        }),
        (0, r.jsx)(`rect`, {
          x: `10.2`,
          y: `10.8`,
          width: `3.6`,
          height: `3.6`,
          rx: `1`,
          fill: `currentColor`,
          opacity: `0.3`,
        }),
        (0, r.jsx)(`path`, {
          d: `M4.9 8H7c.6 0 .9-.3 1-.9l.4-2.4c.1-.6.4-.9 1-.9h.6M4.9 8h5.1M4.9 8H7c.6 0 .9.3 1 .9l.4 2.4c.1.6.4.9 1 .9h.6`,
          stroke: `currentColor`,
          strokeWidth: `1.1`,
          strokeLinecap: `round`,
        }),
      ],
    }),
  m = () =>
    (0, r.jsx)(`svg`, {
      width: `14`,
      height: `14`,
      viewBox: `0 0 24 24`,
      fill: `none`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `M20.0092 2V5.13219C20.0092 5.42605 19.6418 5.55908 19.4537 5.33333C17.6226 3.2875 14.9617 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22C17.5228 22 22 17.5228 22 12`,
        stroke: `currentColor`,
        strokeLinecap: `round`,
        strokeLinejoin: `round`,
        strokeWidth: `1.8`,
      }),
    });
function h({
  tasks: e,
  job: t,
  workers: s,
  now: h = 0,
  onRetry: _,
  onSelect: v,
  formatCost: y = l,
  title: b = `Fan-out`,
  icon: x,
  className: S,
}) {
  let C = (0, n.useRef)(null),
    w = (0, n.useRef)(null),
    T = (0, n.useRef)(null),
    E = (0, n.useRef)([]),
    D = `${(0, n.useId)()}-tip`,
    [O, k] = (0, n.useState)(null),
    [A, j] = (0, n.useState)(null),
    [M, N] = (0, n.useState)(null),
    [P, F] = (0, n.useState)(null),
    I = Object.fromEntries(i.map((e) => [e, 0]));
  for (let t of e) I[t.status]++;
  let L = e.length,
    R = I.done + I.failed,
    z = e.reduce((e, t) => e + (c(t.cost) ?? 0), 0),
    B = L > 0 && R === L,
    V = e
      .filter(
        (e) =>
          e.status === `done` && c(e.start) !== void 0 && c(e.end) !== void 0,
      )
      .map((e) => e.end - e.start),
    H = V.length ? V.reduce((e, t) => e + t, 0) / V.length : 0,
    U = I.running + I.retrying,
    W = L - R,
    G = Math.max(1, c(s) ?? U),
    K = V.length >= 3 && W > 0 ? (H * W) / G : null,
    q = B ? e.reduce((e, t) => Math.max(e, c(t.end) ?? 0), 0) : (c(h) ?? 0),
    J = A ? e.findIndex((e) => e.id === A) : -1,
    Y = J >= 0 ? J : (O ?? M),
    X = Y !== null && Y >= 0 ? e[Y] : void 0,
    Z = (t) => {
      let n = t === null ? void 0 : e[t],
        r = n && n.id !== A ? n.id : null;
      (j(r), v?.(r ? n : null));
    },
    Q = (0, n.useRef)(Z);
  Q.current = Z;
  let $ = (0, n.useCallback)((e) => Q.current(e), []),
    ee = (0, n.useCallback)((e, t) => {
      E.current[e] = t;
    }, []);
  (0, n.useLayoutEffect)(() => {
    let e = T.current,
      t = C.current,
      n = Y === null ? null : E.current[Y];
    if (!e || !t || !n) return;
    let r = t.getBoundingClientRect(),
      i = t.offsetWidth ? r.width / t.offsetWidth : 1,
      a = n.getBoundingClientRect(),
      o = (a.left + a.width / 2 - r.left) / i,
      s = (a.top - r.top) / i,
      c = (a.bottom - r.top) / i,
      l = e.offsetWidth,
      u = e.offsetHeight,
      d = s - u - 10 < 4,
      f = Math.max(8, Math.min(o - l / 2, t.offsetWidth - l - 8));
    ((e.style.left = `${f}px`),
      (e.style.top = `${d ? c + 10 : s - u - 10}px`),
      e.style.setProperty(`--x`, `${o - f}px`),
      (e.dataset.side = d ? `below` : `above`));
  });
  let te = () => {
      let e = E.current[0],
        t = w.current;
      if (!e || !t) return 1;
      let n = e.offsetTop,
        r = 0;
      for (let e of E.current) {
        if (!e || e.offsetTop !== n) break;
        r++;
      }
      return Math.max(1, r);
    },
    ne = (e) => {
      if (!L) return;
      let t = te(),
        n = M ?? 0,
        r = {
          ArrowRight: 1,
          ArrowLeft: -1,
          ArrowDown: t,
          ArrowUp: -t,
          Home: -n,
          End: L - 1 - n,
        };
      if (e.key in r) {
        (e.preventDefault(),
          j(null),
          N(Math.max(0, Math.min(L - 1, M === null ? 0 : n + r[e.key]))));
        return;
      }
      e.key === `Enter` || e.key === ` `
        ? (e.preventDefault(), Z(n))
        : e.key === `Escape` && (j(null), N(null), v?.(null));
    },
    re = L ? Math.floor((R / L) * 10) : 0,
    ie = B
      ? `Finished: ${d(I.done)} done, ${d(I.failed)} failed, ${y(z)}.`
      : `${d(I.done)} of ${d(L)} done${I.failed ? `, ${d(I.failed)} failed` : ``}.`;
  return (0, r.jsxs)(`div`, {
    className: [`ui-fogc`, S].filter(Boolean).join(` `),
    children: [
      (0, r.jsxs)(`header`, {
        className: `ui-fogc__bar`,
        children: [
          (0, r.jsx)(`span`, {
            className: `ui-fogc__mark`,
            children: x ?? (0, r.jsx)(p, {}),
          }),
          (0, r.jsx)(`span`, {
            className: `ui-fogc__title`,
            title: b,
            children: b,
          }),
          t &&
            (0, r.jsx)(`span`, {
              className: `ui-fogc__job`,
              dir: `auto`,
              title: t,
              children: t,
            }),
          (0, r.jsxs)(`span`, {
            className: `ui-fogc__sum`,
            children: [
              (0, r.jsxs)(`span`, {
                children: [
                  (0, r.jsx)(`b`, { children: d(I.done) }),
                  ` / `,
                  d(L),
                ],
              }),
              (0, r.jsx)(`span`, {
                children: (0, r.jsx)(`b`, { children: y(z) }),
              }),
              (0, r.jsx)(`span`, {
                className: `ui-fogc__time`,
                "data-done": B ? `` : void 0,
                children: B
                  ? `Finished in ${u(q)}`
                  : K === null
                    ? `${u(q)} so far`
                    : `~${u(K)} left`,
              }),
            ],
          }),
        ],
      }),
      (0, r.jsxs)(`div`, {
        ref: C,
        className: `ui-fogc__panel`,
        children: [
          (0, r.jsx)(`div`, {
            ref: w,
            className: `ui-fogc__grid`,
            role: `group`,
            "aria-label": `${d(L)} tasks – arrow keys move, Enter keeps the details`,
            "aria-describedby": X ? D : void 0,
            tabIndex: 0,
            onKeyDown: ne,
            onMouseLeave: () => k(null),
            onBlur: () => N(null),
            children: e.map((e, t) =>
              (0, r.jsx)(
                f,
                {
                  i: t,
                  status: e.status,
                  dim: !!P && P !== e.status,
                  on: Y === t,
                  pinned: A === e.id,
                  setRef: ee,
                  onEnter: k,
                  onPick: $,
                },
                e.id,
              ),
            ),
          }),
          (0, r.jsxs)(`div`, {
            className: `ui-fogc__foot`,
            children: [
              (0, r.jsx)(`div`, {
                className: `ui-fogc__legend`,
                role: `group`,
                "aria-label": `Show only`,
                children: a.map((e) =>
                  (0, r.jsxs)(
                    `button`,
                    {
                      type: `button`,
                      className: `ui-fogc__key`,
                      "data-status": e,
                      "aria-pressed": P === e,
                      "data-off": P && P !== e ? `` : void 0,
                      "data-zero": I[e] === 0 && e !== `done` ? `` : void 0,
                      onClick: () => F((t) => (t === e ? null : e)),
                      children: [
                        (0, r.jsx)(`span`, {
                          className: `ui-fogc__swatch`,
                          "aria-hidden": `true`,
                        }),
                        (0, r.jsx)(`span`, {
                          className: `ui-fogc__n`,
                          children: d(I[e]),
                        }),
                        ` `,
                        o[e].toLowerCase(),
                      ],
                    },
                    e,
                  ),
                ),
              }),
              _ &&
                I.failed > 0 &&
                (0, r.jsxs)(`button`, {
                  type: `button`,
                  className: `ui-fogc__retry`,
                  onClick: () =>
                    _(e.filter((e) => e.status === `failed`).map((e) => e.id)),
                  children: [(0, r.jsx)(m, {}), `Retry failed`],
                }),
            ],
          }),
          X &&
            (0, r.jsxs)(
              `div`,
              {
                ref: T,
                id: D,
                role: `tooltip`,
                className: `ui-fogc__tip`,
                "data-status": X.status,
                children: [
                  (0, r.jsxs)(`span`, {
                    className: `ui-fogc__tip-head`,
                    children: [
                      (0, r.jsx)(`span`, {
                        className: `ui-fogc__tip-label`,
                        dir: `auto`,
                        children: X.label,
                      }),
                      (0, r.jsx)(`span`, {
                        className: `ui-fogc__pill`,
                        "data-status": X.status,
                        children: o[X.status],
                      }),
                    ],
                  }),
                  (0, r.jsx)(`span`, {
                    className: `ui-fogc__tip-meta`,
                    children:
                      [
                        X.worker,
                        c(X.start) === void 0
                          ? void 0
                          : u(
                              (c(X.end) ?? Math.max(c(h) ?? 0, X.start)) -
                                X.start,
                            ),
                        c(X.cost) ? y(X.cost) : void 0,
                        (c(X.attempts) ?? 1) > 1
                          ? `${d(X.attempts)} attempts`
                          : void 0,
                      ]
                        .filter(Boolean)
                        .join(` · `) || `Waiting for a worker`,
                  }),
                  X.error &&
                    (X.status === `failed` || X.status === `retrying`) &&
                    (0, r.jsx)(`span`, {
                      className: `ui-fogc__tip-error`,
                      dir: `auto`,
                      children: X.error,
                    }),
                  X.result &&
                    X.status === `done` &&
                    (0, r.jsx)(`span`, {
                      className: `ui-fogc__tip-result`,
                      dir: `auto`,
                      children: X.result,
                    }),
                ],
              },
              X.id,
            ),
        ],
      }),
      (0, r.jsx)(`div`, {
        className: `ui-fogc__sr`,
        "aria-live": `polite`,
        "aria-atomic": `true`,
        "data-step": re,
        children: ie,
      }),
    ],
  });
}
var g = "",
  _ = [
    `north`,
    `blue`,
    `bright`,
    `silver`,
    `cedar`,
    `lumen`,
    `vertex`,
    `harbor`,
    `pixel`,
    `orbit`,
    `maple`,
    `atlas`,
    `nimbus`,
    `quartz`,
    `river`,
    `summit`,
  ],
  v = [
    `wind`,
    `stack`,
    `labs`,
    `works`,
    `flow`,
    `forge`,
    `grid`,
    `scale`,
    `loop`,
    `field`,
    `line`,
    `base`,
    `path`,
    `sync`,
    `ware`,
  ],
  y = [`.io`, `.com`, `.ai`, `.co`],
  b = 240,
  x = 16,
  S = (e) => {
    let t = Math.sin(e * 9301 + 49297) * 233280;
    return t - Math.floor(t);
  },
  C = [
    `Series B · 214 people · CTO found`,
    `Seed · 18 people · founder email found`,
    `Public · 3,400 people · VP Eng found`,
    `Series A · 62 people · Head of Data found`,
    `Bootstrapped · 9 people · CEO found`,
    `Series C · 540 people · CIO found`,
  ],
  w = [
    `Rate limited by the enrichment API (429)`,
    `The website blocked the crawler`,
    `No company found for this domain`,
    `Timed out after 30s`,
  ],
  T = (() => {
    let e = Array(x).fill(0),
      t = [];
    for (let n = 0; n < b; n++) {
      let r = e.indexOf(Math.min(...e)),
        i = e[r] + 60,
        a = 650 + S(n) * 1300,
        o = S(n + 500) < 0.07,
        s = n === 61 || n === 143 || n === 208,
        c = o || s ? i + a * 0.55 : i + a,
        l = o || s ? c + 450 + a : c;
      ((e[r] = l),
        t.push({
          label: `${_[n % 16]}${v[Math.floor(n / 16) % 15]}${y[n % 4]}`,
          worker: `Researcher ${r + 1}`,
          start: i,
          first: c,
          end: l,
          retry: o || s,
          fails: s,
          cost: 0.006 + S(n + 900) * 0.014,
          result: C[n % C.length],
          error: w[(n * 7) % w.length],
        }));
    }
    return t;
  })(),
  E = Math.max(...T.map((e) => e.end)),
  D = 1800,
  O = 1400,
  k = 4500,
  A = (e, t) =>
    T.map((n, r) => {
      let i = {
        id: String(r),
        label: n.label,
        worker: n.worker,
        start: n.start,
        cost: n.cost,
      };
      return e < n.start
        ? {
            ...i,
            status: `queued`,
            worker: void 0,
            start: void 0,
            cost: void 0,
          }
        : e < n.first
          ? {
              ...i,
              status: `running`,
              cost: n.cost * ((e - n.start) / (n.first - n.start)),
            }
          : n.retry && e < n.end
            ? { ...i, status: `retrying`, attempts: 2, error: n.error }
            : n.fails
              ? t === null || e < t
                ? {
                    ...i,
                    status: `failed`,
                    end: n.end,
                    attempts: 2,
                    error: n.error,
                  }
                : e < t + O
                  ? { ...i, status: `running`, start: t, attempts: 3 }
                  : {
                      ...i,
                      status: `done`,
                      start: t,
                      end: t + O,
                      attempts: 3,
                      cost: n.cost * 1.5,
                      result: n.result,
                    }
              : {
                  ...i,
                  status: `done`,
                  end: n.end,
                  attempts: n.retry ? 2 : 1,
                  result: n.result,
                };
    });
function j() {
  let [e, t] = (0, n.useState)(0),
    [i, a] = (0, n.useState)(null),
    o = (0, n.useRef)(performance.now()),
    s = (0, n.useRef)(null);
  return (
    (s.current = i),
    (0, n.useEffect)(() => {
      let e = window.setInterval(() => {
        let e = performance.now() - o.current;
        if (
          (s.current === null && e > E + D && a(e),
          s.current !== null && e > s.current + O + k)
        ) {
          ((o.current = performance.now()), a(null), t(0));
          return;
        }
        t(e);
      }, 100);
      return () => window.clearInterval(e);
    }, []),
    (0, r.jsx)(`div`, {
      className: `fog-demo`,
      children: (0, r.jsx)(h, {
        tasks: A(e, i),
        job: `Enrich 240 leads`,
        workers: x,
        now: e,
        onRetry: () => a(performance.now() - o.current),
      }),
    })
  );
}
export const FanOutGridDemo = j;
export default FanOutGridDemo;
