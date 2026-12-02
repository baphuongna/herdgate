// @ts-nocheck
"use client";
// Reconstructed from the public affectUI demo bundle for handoff-relay.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

var n = React,
  r = JSXRuntime,
  i = [0, 1, 2, 3, 4, 5, 6, 7].map((e) => `var(--ui-hrc-c${e})`),
  a = (e) => (Number.isFinite(e) ? Math.max(0, e) : 0),
  o = (e) =>
    e === 0
      ? `$0.00`
      : e < 0.01
        ? `<$0.01`
        : e < 1e3
          ? `$${e.toFixed(2)}`
          : `$${Math.round(e).toLocaleString(`en-US`)}`,
  s = (e) => {
    let t = a(e) / 1e3;
    if (t < 60) return `${t.toFixed(1)}s`;
    let n = Math.floor(t / 60);
    return n < 60
      ? `${n}m ${String(Math.floor(t % 60)).padStart(2, `0`)}s`
      : `${Math.floor(n / 60)}h ${String(n % 60).padStart(2, `0`)}m`;
  },
  c = [0, 120, 240, 120, 240, 360, 240, 360, 480],
  l = (e) => {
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
function u({ id: e, busy: t, small: n }) {
  return (0, r.jsx)(`span`, {
    className: `ui-hrc__mark`,
    "data-busy": t ? `` : void 0,
    "data-small": n ? `` : void 0,
    "aria-hidden": `true`,
    children: l(e).map((e, t) =>
      (0, r.jsx)(
        `i`,
        { "data-on": e ? `` : void 0, style: { animationDelay: `${c[t]}ms` } },
        t,
      ),
    ),
  });
}
var ee = () =>
    (0, r.jsxs)(`svg`, {
      width: `16`,
      height: `16`,
      viewBox: `0 0 24 24`,
      fill: `none`,
      "aria-hidden": `true`,
      children: [
        (0, r.jsx)(`path`, {
          d: `M4 7C4 5.58579 4 4.87868 4.43934 4.43934C4.87868 4 5.58579 4 7 4C8.41421 4 9.12132 4 9.56066 4.43934C10 4.87868 10 5.58579 10 7V17C10 18.4142 10 19.1213 9.56066 19.5607C9.12132 20 8.41421 20 7 20C5.58579 20 4.87868 20 4.43934 19.5607C4 19.1213 4 18.4142 4 17V7Z`,
          fill: `currentColor`,
        }),
        (0, r.jsx)(`path`, {
          d: `M14 7C14 5.58579 14 4.87868 14.4393 4.43934C14.8787 4 15.5858 4 17 4C18.4142 4 19.1213 4 19.5607 4.43934C20 4.87868 20 5.58579 20 7V17C20 18.4142 20 19.1213 19.5607 19.5607C19.1213 20 18.4142 20 17 20C15.5858 20 14.8787 20 14.4393 19.5607C14 19.1213 14 18.4142 14 17V7Z`,
          fill: `currentColor`,
        }),
      ],
    }),
  te = () =>
    (0, r.jsx)(`svg`, {
      width: `16`,
      height: `16`,
      viewBox: `0 0 24 24`,
      fill: `none`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `M18.8906 12.846C18.5371 14.189 16.8667 15.138 13.5257 17.0361C10.296 18.8709 8.6812 19.7884 7.37983 19.4196C6.8418 19.2671 6.35159 18.9776 5.95624 18.5787C5 17.6139 5 15.7426 5 12C5 8.2574 5 6.3861 5.95624 5.42132C6.35159 5.02245 6.8418 4.73288 7.37983 4.58042C8.6812 4.21165 10.296 5.12907 13.5257 6.96393C16.8667 8.86197 18.5371 9.811 18.8906 11.154C19.0365 11.7084 19.0365 12.2916 18.8906 12.846Z`,
        fill: `currentColor`,
      }),
    }),
  d = () =>
    (0, r.jsx)(`svg`, {
      width: `16`,
      height: `16`,
      viewBox: `0 0 24 24`,
      fill: `none`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `M3.99984 2V5.13219C3.99984 5.42605 4.36724 5.55908 4.55534 5.33333C6.38644 3.2875 9.04734 2 12.0091 2C17.532 2 22.0091 6.47715 22.0091 12C22.0091 17.5228 17.532 22 12.0091 22C6.48624 22 2.00909 17.5228 2.00909 12`,
        stroke: `currentColor`,
        strokeWidth: `1.8`,
        strokeLinecap: `round`,
        strokeLinejoin: `round`,
      }),
    }),
  ne = () =>
    (0, r.jsx)(`svg`, {
      width: `14`,
      height: `14`,
      viewBox: `0 0 24 24`,
      fill: `none`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `M18 6L6 18M6 6L18 18`,
        stroke: `currentColor`,
        strokeWidth: `1.8`,
        strokeLinecap: `round`,
        strokeLinejoin: `round`,
      }),
    }),
  re = () =>
    (0, r.jsx)(`svg`, {
      width: `12`,
      height: `12`,
      viewBox: `0 0 24 24`,
      fill: `none`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `M20 12L4 12M20 12L15 17M20 12L15 7`,
        stroke: `currentColor`,
        strokeWidth: `1.8`,
        strokeLinecap: `round`,
        strokeLinejoin: `round`,
      }),
    });
function ie({ anchor: e, label: t, focusIn: i, onClose: a, children: o }) {
  let s = (0, n.useRef)(null);
  return (
    (0, n.useEffect)(() => {
      i && s.current?.querySelector(`.ui-hrc__card-close`)?.focus();
    }, [i]),
    (0, n.useLayoutEffect)(() => {
      let t = s.current;
      if (!t) return;
      try {
        t.showPopover?.();
      } catch {}
      let n = () => {
        let n = (e.querySelector(`.ui-hrc__tile`) ?? e).getBoundingClientRect(),
          r = t.offsetWidth,
          i = t.offsetHeight,
          a = Math.min(
            Math.max(n.left + n.width / 2 - r / 2, 8),
            Math.max(8, window.innerWidth - 8 - r),
          ),
          o = e.getBoundingClientRect().bottom + 6,
          s = `below`;
        (o + i > window.innerHeight - 8 &&
          n.top - 8 - i > 8 &&
          ((o = n.top - 8 - i), (s = `above`)),
          (t.style.left = `${Math.round(a)}px`),
          (t.style.top = `${Math.round(o)}px`),
          (t.dataset.side = s));
      };
      n();
      let r = new ResizeObserver(n);
      return (
        r.observe(t),
        window.addEventListener(`scroll`, n, !0),
        window.addEventListener(`resize`, n),
        () => {
          (r.disconnect(),
            window.removeEventListener(`scroll`, n, !0),
            window.removeEventListener(`resize`, n));
          try {
            t.hidePopover?.();
          } catch {}
        }
      );
    }, [e]),
    (0, n.useEffect)(() => {
      let e = (e) => {
          let t = e.target;
          s.current?.contains(t) || t.closest?.(`.ui-hrc__agent`) || a();
        },
        t = (e) => {
          e.key === `Escape` && a(!0);
        },
        n = (e) => {
          let t = e.target;
          s.current?.contains(t) || t.closest?.(`.ui-hrc__agent`) || a();
        };
      return (
        document.addEventListener(`pointerdown`, e),
        document.addEventListener(`keydown`, t),
        document.addEventListener(`focusin`, n),
        () => {
          (document.removeEventListener(`pointerdown`, e),
            document.removeEventListener(`keydown`, t),
            document.removeEventListener(`focusin`, n));
        }
      );
    }, [a]),
    (0, r.jsx)(`div`, {
      ref: s,
      popover: `manual`,
      role: `dialog`,
      "aria-label": t,
      className: `ui-hrc__card`,
      children: o,
    })
  );
}
function f({
  agents: e,
  events: t,
  task: c,
  title: l = `Handoff Relay`,
  time: f,
  autoPlay: m = !0,
  speed: h = 1,
  onHandoff: g,
  onFinish: _,
  formatCost: v = o,
  className: ae,
}) {
  let y = f !== void 0,
    b = (0, n.useMemo)(
      () =>
        [...t].map((e) => ({ ...e, at: a(e.at) })).sort((e, t) => e.at - t.at),
      [t],
    ),
    x = (0, n.useMemo)(() => new Map(e.map((e, t) => [e.id, t])), [e]),
    S = (t) => e[t]?.color ?? i[t % i.length],
    C = b.length ? b[b.length - 1].at : 0,
    [w, T] = (0, n.useState)(0),
    [E, D] = (0, n.useState)(m && !y),
    O = (0, n.useRef)(0);
  ((O.current = w),
    (0, n.useEffect)(() => {
      if (!E || y) return;
      let e = 0,
        t = performance.now(),
        n = O.current,
        r = (i) => {
          if (
            ((n += (i - t) * (Number.isFinite(h) && h > 0 ? h : 1)),
            (t = i),
            n >= C)
          ) {
            (T(C), D(!1));
            return;
          }
          (Math.floor(n / 100) !== Math.floor(O.current / 100) && T(n),
            (e = requestAnimationFrame(r)));
        };
      return ((e = requestAnimationFrame(r)), () => cancelAnimationFrame(e));
    }, [E, y, h, C]));
  let k = y ? a(f) : w,
    A = b.filter((e) => e.at <= k),
    j = A.find((e) => e.end),
    M = e.length ? 0 : -1,
    N = 0,
    P,
    F = new Map(),
    I = new Set(e.length ? [0] : []),
    L = 0;
  for (let e of A) {
    if (e.end) break;
    e.to !== void 0 &&
      x.has(e.to) &&
      x.get(e.to) !== M &&
      (F.set(M, (F.get(M) ?? 0) + e.at - L),
      (M = x.get(e.to)),
      (L = e.at),
      I.add(M),
      N++,
      (P = e));
  }
  M >= 0 && F.set(M, (F.get(M) ?? 0) + Math.max(0, (j?.at ?? k) - L));
  let oe = Math.max(-1, ...I),
    R = !!j,
    z = b.some((e) => e.cost !== void 0),
    se = A.reduce(
      (e, t) => e + (Number.isFinite(t.cost) ? Math.max(0, t.cost) : 0),
      0,
    ),
    ce = j?.end === `failed`,
    B = R
      ? `done`
      : y
        ? k > 0
          ? `running`
          : `idle`
        : E
          ? `running`
          : k > 0
            ? `paused`
            : `idle`,
    le = [...A].reverse().find((t) => t.agent === e[M]?.id && !t.to && !t.end),
    ue = (e) =>
      e === M
        ? ce
          ? `failed`
          : R
            ? `done`
            : B === `idle`
              ? `waiting`
              : `active`
        : I.has(e) && B !== `idle`
          ? `done`
          : `waiting`,
    V = (t, n = `Agent`) =>
      t === void 0 || t < 0 || !e[t] ? n : e[t].name?.trim() || `Agent`,
    de = (0, n.useRef)({ handoffs: N, finished: R });
  (0, n.useEffect)(() => {
    let t = de.current;
    if (((de.current = { handoffs: N, finished: R }), B === `running` || R)) {
      if (N === t.handoffs + 1 && P) {
        let t = e[x.get(P.agent) ?? -1],
          n = e[M];
        t && n && g?.(t, n);
      }
      R && !t.finished && _?.();
    }
  });
  let H = (0, n.useRef)(null),
    U = (0, n.useRef)(!0),
    W = A.length,
    fe = (0, n.useRef)(W),
    G = (0, n.useRef)(0);
  ((0, n.useLayoutEffect)(() => {
    let e = H.current;
    if (!e) return;
    let t = W > fe.current;
    if (((fe.current = W), !U.current && t)) return;
    cancelAnimationFrame(G.current);
    let n = e.scrollHeight - e.clientHeight,
      r = e.scrollTop,
      i =
        typeof matchMedia == `function` &&
        matchMedia(`(prefers-reduced-motion: reduce)`).matches;
    if (!t || i || n <= r) {
      e.scrollTop = n;
      return;
    }
    let a = performance.now(),
      o = (t) => {
        let i = Math.min(1, (t - a) / 320);
        ((e.scrollTop = r + (n - r) * (1 - (1 - i) ** 3)),
          i < 1 && (G.current = requestAnimationFrame(o)));
      };
    G.current = requestAnimationFrame(o);
    let s = setTimeout(() => {
      U.current && (e.scrollTop = e.scrollHeight - e.clientHeight);
    }, 380);
    return () => clearTimeout(s);
  }, [W]),
    (0, n.useEffect)(() => () => cancelAnimationFrame(G.current), []));
  let pe = (0, n.useRef)(0),
    K = () => {
      ((pe.current = performance.now()), cancelAnimationFrame(G.current));
    },
    me = () => {
      let e = H.current;
      e &&
        (e.scrollHeight - e.scrollTop - e.clientHeight < 12
          ? (U.current = !0)
          : performance.now() - pe.current < 400 && (U.current = !1));
    },
    he = (e) => {
      ((U.current = !0), T(Math.min(a(e), C)));
    },
    ge = () => {
      (he(0), D(!0));
    },
    _e = () => (R ? ge() : D((e) => !e)),
    ve = (t) => (t === 0 ? 0 : b.find((n) => n.to === e[t]?.id)?.at),
    [q, ye] = (0, n.useState)(null),
    be = (0, n.useRef)((e) => {});
  be.current = (e) => {
    let t = q?.i;
    (ye(null), e && t !== void 0 && Y.current[t]?.focus());
  };
  let [J] = (0, n.useState)(() => (e) => be.current(e)),
    Y = (0, n.useRef)([]),
    X = (0, n.useRef)(null),
    [xe, Se] = (0, n.useState)({ l: !1, r: !1 }),
    Z = () => {
      let e = X.current,
        t = e?.firstElementChild;
      if (!e || !t) return;
      let n = e.getBoundingClientRect(),
        r = t.getBoundingClientRect(),
        i = r.left < n.left - 1,
        a = r.right > n.right + 1;
      Se((e) => (e.l === i && e.r === a ? e : { l: i, r: a }));
    };
  ((0, n.useEffect)(() => {
    Z();
    let e = X.current;
    if (!e) return;
    let t = new ResizeObserver(Z);
    return (t.observe(e), () => t.disconnect());
  }, [e.length]),
    (0, n.useEffect)(() => {
      let e = X.current,
        t = Y.current[M];
      if (!e || !t || e.scrollWidth <= e.clientWidth) return;
      let n = e.getBoundingClientRect(),
        r = t.getBoundingClientRect();
      if (r.left >= n.left + 8 && r.right <= n.right - 8) return;
      let i =
        typeof matchMedia == `function` &&
        matchMedia(`(prefers-reduced-motion: reduce)`).matches;
      e.scrollBy({
        left: r.left + r.width / 2 - (n.left + n.width / 2),
        behavior: i ? `auto` : `smooth`,
      });
    }, [M]));
  let [Ce, we] = (0, n.useState)(0),
    Te = (t, n) => {
      let r = e.length,
        i = { ArrowRight: n + 1, ArrowLeft: n - 1, Home: 0, End: r - 1 }[t.key];
      if (i === void 0) return;
      t.preventDefault();
      let a = Math.max(0, Math.min(r - 1, i));
      (we(a), Y.current[a]?.focus());
    },
    Ee = R
      ? `${j.text} after ${s(j.at)}${N ? `, ${N} ${N === 1 ? `handoff` : `handoffs`}` : ``}.`
      : M >= 0 && B !== `idle`
        ? `${V(M)} has the task.`
        : ``,
    Q = e.length,
    De = (e) => e < oe && B !== `idle`,
    $ = P ? (x.get(P.agent) ?? -1) : -1,
    Oe =
      P && B === `running` && k - P.at < 1200 && Math.abs($ - M) === 1
        ? Math.min($, M)
        : -1,
    ke =
      B === `running`
        ? `Pause`
        : B === `done`
          ? `Replay`
          : k > 0
            ? `Resume`
            : `Start`;
  return (0, r.jsxs)(`div`, {
    className: [`ui-hrc`, ae].filter(Boolean).join(` `),
    "data-state": B,
    style: { "--ui-hrc-n": Math.max(1, Q) },
    children: [
      (0, r.jsxs)(`header`, {
        className: `ui-hrc__head`,
        children: [
          (0, r.jsxs)(`span`, {
            className: `ui-hrc__titles`,
            children: [
              (0, r.jsx)(`span`, {
                className: `ui-hrc__title`,
                title: l,
                children: l,
              }),
              c &&
                (0, r.jsx)(`span`, {
                  className: `ui-hrc__task`,
                  title: c,
                  children: (0, r.jsx)(`span`, {
                    className: `ui-hrc__task-text`,
                    dir: `auto`,
                    children: c,
                  }),
                }),
            ],
          }),
          (0, r.jsxs)(`span`, {
            className: `ui-hrc__sum`,
            children: [
              (0, r.jsx)(`span`, { children: s(R ? j.at : k) }),
              z && (0, r.jsx)(`span`, { children: v(se) }),
            ],
          }),
        ],
      }),
      Q === 0
        ? (0, r.jsx)(`p`, {
            className: `ui-hrc__empty`,
            children: `No agents in this run yet`,
          })
        : (0, r.jsx)(`div`, {
            ref: X,
            className: `ui-hrc__lane`,
            "data-l": xe.l ? `` : void 0,
            "data-r": xe.r ? `` : void 0,
            onScroll: Z,
            children: (0, r.jsxs)(`div`, {
              className: `ui-hrc__agents`,
              role: `group`,
              "aria-label": `Agents – Enter opens an agent's card`,
              children: [
                e
                  .slice(1)
                  .map((e, t) =>
                    (0, r.jsxs)(
                      `span`,
                      {
                        className: `ui-hrc__seg`,
                        "data-lit": De(t) ? `` : void 0,
                        style: { "--i": t },
                        "aria-hidden": `true`,
                        children: [
                          (0, r.jsx)(`span`, { className: `ui-hrc__fill` }),
                          De(t) &&
                            (0, r.jsx)(`span`, { className: `ui-hrc__spark` }),
                          t === Oe &&
                            (0, r.jsx)(
                              `span`,
                              { className: `ui-hrc__spark`, "data-burst": `` },
                              N,
                            ),
                        ],
                      },
                      t,
                    ),
                  ),
                e.map((e, t) => {
                  let n = ue(t);
                  return (0, r.jsxs)(
                    `button`,
                    {
                      ref: (e) => {
                        Y.current[t] = e;
                      },
                      type: `button`,
                      className: `ui-hrc__agent`,
                      "data-state": n,
                      tabIndex: t === Ce ? 0 : -1,
                      "aria-haspopup": `dialog`,
                      "aria-expanded": q?.i === t,
                      "data-open": q?.i === t ? `` : void 0,
                      style: { "--c": S(t) },
                      onFocus: () => we(t),
                      onKeyDown: (e) => Te(e, t),
                      onClick: (e) =>
                        ye((n) =>
                          n?.i === t ? null : { i: t, kb: e.detail === 0 },
                        ),
                      "aria-label": `${V(t)}${e.role ? `, ${e.role}` : ``}${e.model ? `, ${e.model}` : ``} – ${n === `active` ? `working` : n === `waiting` ? `waiting` : n}`,
                      children: [
                        (0, r.jsx)(`span`, {
                          className: `ui-hrc__tile`,
                          children: (0, r.jsx)(u, {
                            id: e.id,
                            busy: n === `active` && B === `running`,
                          }),
                        }),
                        (0, r.jsx)(`span`, {
                          className: `ui-hrc__name`,
                          dir: `auto`,
                          title: e.name,
                          children: V(t),
                        }),
                        (0, r.jsx)(`span`, {
                          className: `ui-hrc__role`,
                          dir: `auto`,
                          children:
                            n === `failed` ? `Failed` : (e.role ?? `\xA0`),
                        }),
                      ],
                    },
                    e.id,
                  );
                }),
              ],
            }),
          }),
      q &&
        e[q.i] &&
        Y.current[q.i] &&
        (() => {
          let t = q.i,
            i = e[t],
            a = ue(t),
            o = ve(t),
            c = o !== void 0 && o <= k && a !== `waiting`,
            l = A.filter((e) => e.agent === i.id),
            ee = l.filter((e) => !e.to && !e.end).length,
            te = l.reduce(
              (e, t) => e + (Number.isFinite(t.cost) ? Math.max(0, t.cost) : 0),
              0,
            ),
            d =
              t > 0 ? A.find((e) => e.to === i.id && e.agent !== i.id) : void 0,
            f = A.find(
              (e) =>
                e.agent === i.id &&
                e.to !== void 0 &&
                e.to !== i.id &&
                x.has(e.to),
            ),
            p = [],
            m = new Set();
          for (let e of l) {
            if (!e.logo) continue;
            let t = (0, n.isValidElement)(e.logo) ? e.logo.type : e.logo;
            m.has(t) ||
              (m.add(t),
              p.push(
                (0, r.jsx)(
                  `span`,
                  {
                    className: `ui-hrc__icon`,
                    "data-fill": e.logoFill ? `` : void 0,
                    children: e.logo,
                  },
                  p.length,
                ),
              ));
          }
          return (0, r.jsxs)(ie, {
            anchor: Y.current[t],
            label: V(t),
            focusIn: q.kb,
            onClose: J,
            children: [
              (0, r.jsxs)(`div`, {
                className: `ui-hrc__card-top`,
                children: [
                  (0, r.jsx)(`span`, {
                    className: `ui-hrc__chip`,
                    "data-status": a,
                    children: {
                      active: `Working`,
                      done: `Done`,
                      failed: `Failed`,
                      waiting: `Waiting`,
                    }[a],
                  }),
                  (0, r.jsxs)(`span`, {
                    className: `ui-hrc__card-muted`,
                    children: [`Agent `, t + 1, ` of `, Q],
                  }),
                  (0, r.jsx)(`button`, {
                    type: `button`,
                    className: `ui-hrc__card-close`,
                    "aria-label": `Close`,
                    onClick: () => J(!0),
                    children: (0, r.jsx)(ne, {}),
                  }),
                ],
              }),
              (0, r.jsxs)(`div`, {
                className: `ui-hrc__card-who`,
                style: { "--c": S(t) },
                children: [
                  (0, r.jsx)(`span`, {
                    className: `ui-hrc__card-mark`,
                    children: (0, r.jsx)(u, {
                      id: i.id,
                      busy: a === `active` && B === `running`,
                    }),
                  }),
                  (0, r.jsxs)(`span`, {
                    className: `ui-hrc__card-name`,
                    children: [
                      (0, r.jsx)(`span`, {
                        className: `ui-hrc__card-title`,
                        dir: `auto`,
                        children: V(t),
                      }),
                      (i.role || i.model) &&
                        (0, r.jsx)(`span`, {
                          className: `ui-hrc__card-muted`,
                          dir: `auto`,
                          children: [i.role, i.model]
                            .filter(Boolean)
                            .join(` · `),
                        }),
                    ],
                  }),
                  p.length > 0 &&
                    (0, r.jsx)(`span`, {
                      className: `ui-hrc__card-tools`,
                      children: p,
                    }),
                ],
              }),
              (d || f) &&
                (0, r.jsxs)(`ul`, {
                  className: `ui-hrc__card-list`,
                  "aria-label": `Handoffs`,
                  children: [
                    d &&
                      (0, r.jsxs)(`li`, {
                        children: [
                          (0, r.jsx)(`span`, {
                            className: `ui-hrc__card-muted`,
                            children: `From`,
                          }),
                          (0, r.jsx)(`span`, {
                            className: `ui-hrc__ink`,
                            children: V(x.get(d.agent), d.agent),
                          }),
                          (0, r.jsx)(`span`, {
                            className: `ui-hrc__card-note`,
                            dir: `auto`,
                            children: d.text,
                          }),
                        ],
                      }),
                    f &&
                      (0, r.jsxs)(`li`, {
                        children: [
                          (0, r.jsx)(`span`, {
                            className: `ui-hrc__card-muted`,
                            children: `To`,
                          }),
                          (0, r.jsx)(`span`, {
                            className: `ui-hrc__ink`,
                            children: V(x.get(f.to), f.to),
                          }),
                          (0, r.jsx)(`span`, {
                            className: `ui-hrc__card-note`,
                            dir: `auto`,
                            children: f.text,
                          }),
                        ],
                      }),
                  ],
                }),
              (0, r.jsxs)(`dl`, {
                className: `ui-hrc__card-stats`,
                children: [
                  (0, r.jsxs)(`div`, {
                    children: [
                      (0, r.jsx)(`dt`, { children: `Held it` }),
                      (0, r.jsx)(`dd`, {
                        children: c ? s(F.get(t) ?? 0) : `–`,
                      }),
                    ],
                  }),
                  (0, r.jsxs)(`div`, {
                    children: [
                      (0, r.jsx)(`dt`, { children: `Steps` }),
                      (0, r.jsx)(`dd`, { children: c ? ee : `–` }),
                    ],
                  }),
                  (0, r.jsxs)(`div`, {
                    children: [
                      (0, r.jsx)(`dt`, { children: `Cost` }),
                      (0, r.jsx)(`dd`, { children: c && z ? v(te) : `–` }),
                    ],
                  }),
                ],
              }),
              !y &&
                o !== void 0 &&
                (0, r.jsxs)(`button`, {
                  type: `button`,
                  className: `ui-hrc__card-jump`,
                  onClick: () => {
                    (he(o), J(!0));
                  },
                  children: [(0, r.jsx)(re, {}), `Jump to `, s(o)],
                }),
            ],
          });
        })(),
      (0, r.jsxs)(`ol`, {
        ref: H,
        className: `ui-hrc__log`,
        tabIndex: 0,
        "aria-label": `Handoff log`,
        onScroll: me,
        onWheel: K,
        onTouchMove: K,
        onKeyDown: K,
        onPointerDown: K,
        children: [
          A.length === 0 &&
            (0, r.jsx)(`li`, {
              className: `ui-hrc__quiet`,
              children: b.length
                ? `Waiting for the first step`
                : `Nothing logged yet`,
            }),
          A.map((t, n) => {
            let i = x.get(t.agent),
              a = t.to === void 0 ? void 0 : x.get(t.to),
              o = t.end ? t.end : a === void 0 ? `step` : `handoff`;
            return (0, r.jsxs)(
              `li`,
              {
                className: `ui-hrc__row`,
                "data-kind": o,
                children: [
                  (0, r.jsx)(`span`, {
                    className: `ui-hrc__icon`,
                    "data-fill":
                      t.logo && t.logoFill && o === `step` ? `` : void 0,
                    style: { "--c": S(a ?? i ?? 0) },
                    children:
                      t.logo && o === `step`
                        ? t.logo
                        : (0, r.jsx)(u, {
                            id: e[a ?? i ?? -1]?.id ?? t.agent,
                            small: !0,
                          }),
                  }),
                  (0, r.jsx)(`span`, {
                    className: `ui-hrc__line`,
                    dir: `auto`,
                    children:
                      o === `handoff`
                        ? (0, r.jsxs)(r.Fragment, {
                            children: [
                              (0, r.jsx)(`span`, {
                                className: `ui-hrc__ink`,
                                children: V(i, t.agent),
                              }),
                              (0, r.jsx)(`span`, {
                                className: `ui-hrc__arrow`,
                                "aria-label": `to`,
                                children: `→`,
                              }),
                              (0, r.jsx)(`span`, {
                                className: `ui-hrc__ink`,
                                children: V(a),
                              }),
                              ` `,
                              (0, r.jsx)(`span`, {
                                className: `ui-hrc__note`,
                                children: t.text,
                              }),
                            ],
                          })
                        : t.end
                          ? (0, r.jsxs)(r.Fragment, {
                              children: [
                                (0, r.jsx)(`span`, {
                                  className: `ui-hrc__badge`,
                                  "data-kind": t.end,
                                  title: t.text,
                                  children: t.text,
                                }),
                                ` `,
                                t.note &&
                                  (0, r.jsx)(`span`, {
                                    className: `ui-hrc__note`,
                                    children: t.note,
                                  }),
                              ],
                            })
                          : (0, r.jsxs)(r.Fragment, {
                              children: [
                                t.text,
                                ` `,
                                t.note &&
                                  (0, r.jsx)(`span`, {
                                    className: `ui-hrc__note`,
                                    children: t.note,
                                  }),
                              ],
                            }),
                  }),
                  (0, r.jsx)(`span`, {
                    className: `ui-hrc__at`,
                    children: s(t.at),
                  }),
                ],
              },
              n,
            );
          }),
        ],
      }),
      (0, r.jsxs)(`footer`, {
        className: `ui-hrc__foot`,
        children: [
          (0, r.jsx)(
            `span`,
            {
              className: `ui-hrc__status`,
              children:
                B === `done`
                  ? (0, r.jsxs)(r.Fragment, {
                      children: [
                        (0, r.jsx)(`span`, {
                          className: `ui-hrc__badge`,
                          "data-kind": j.end,
                          title: j.text,
                          children: j.text,
                        }),
                        ` `,
                        `in `,
                        (0, r.jsx)(`span`, {
                          className: `ui-hrc__num`,
                          children: s(j.at),
                        }),
                        N > 0 &&
                          (0, r.jsxs)(r.Fragment, {
                            children: [
                              (0, r.jsx)(`span`, {
                                className: `ui-hrc__sep`,
                                children: ` · `,
                              }),
                              N,
                              ` `,
                              N === 1 ? `handoff` : `handoffs`,
                            ],
                          }),
                      ],
                    })
                  : B === `paused`
                    ? (0, r.jsxs)(r.Fragment, {
                        children: [
                          `Paused at `,
                          (0, r.jsx)(`span`, {
                            className: `ui-hrc__num`,
                            children: s(k),
                          }),
                        ],
                      })
                    : B === `idle` || M < 0
                      ? (0, r.jsx)(r.Fragment, { children: `Ready to start` })
                      : (0, r.jsxs)(r.Fragment, {
                          children: [
                            (0, r.jsx)(`span`, {
                              className: `ui-hrc__now`,
                              style: { "--c": S(M) },
                              children: (0, r.jsx)(u, {
                                id: e[M].id,
                                busy: B === `running`,
                                small: !0,
                              }),
                            }),
                            (0, r.jsx)(`span`, {
                              className: `ui-hrc__ink`,
                              children: V(M),
                            }),
                            (0, r.jsx)(`span`, {
                              className: `ui-hrc__sep`,
                              children: ` · `,
                            }),
                            (0, r.jsx)(`span`, {
                              dir: `auto`,
                              children: e[M].doing ?? le?.text ?? `working`,
                            }),
                          ],
                        }),
            },
            `${B}-${M}`,
          ),
          !y &&
            b.length > 0 &&
            (0, r.jsxs)(`span`, {
              className: `ui-hrc__controls`,
              children: [
                B !== `done` &&
                  (0, r.jsx)(`button`, {
                    type: `button`,
                    className: `ui-hrc__icon-btn`,
                    onClick: ge,
                    disabled: B === `idle`,
                    "aria-label": `Restart`,
                    title: `Restart`,
                    children: (0, r.jsx)(d, {}),
                  }),
                (0, r.jsxs)(`button`, {
                  type: `button`,
                  className: `ui-hrc__btn`,
                  onClick: _e,
                  children: [
                    B === `running`
                      ? (0, r.jsx)(ee, {})
                      : B === `done`
                        ? (0, r.jsx)(d, {})
                        : (0, r.jsx)(te, {}),
                    ke,
                  ],
                }),
              ],
            }),
        ],
      }),
      (0, r.jsx)(`div`, {
        className: `ui-hrc__sr`,
        "aria-live": `polite`,
        "aria-atomic": `true`,
        children: Ee,
      }),
    ],
  });
}
var p = "",
  m = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `currentColor`,
      "aria-hidden": `true`,
      style: { color: `var(--ui-hrc-strong, #000)` },
      children: (0, r.jsx)(`path`, {
        d: `M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z`,
      }),
    }),
  h = () =>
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
  g = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `#5E6AD2`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `M2.886 4.18A11.982 11.982 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556c-.524.33-1.075.62-1.65.866L.951 7.277c.247-.575.537-1.126.866-1.65ZM.322 9.163l14.515 14.515c-.71.172-1.443.282-2.195.322L0 11.358a12 12 0 0 1 .322-2.195Zm-.17 4.862 9.823 9.824a12.02 12.02 0 0 1-9.824-9.824Z`,
      }),
    }),
  _ = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `#1FA463`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `M12.01 1.485c-2.082 0-3.754.02-3.743.047.01.02 1.708 3.001 3.774 6.62l3.76 6.574h3.76c2.081 0 3.753-.02 3.742-.047-.005-.02-1.708-3.001-3.775-6.62l-3.76-6.574zm-4.76 1.73a789.828 789.861 0 0 0-3.63 6.319L0 15.868l1.89 3.298 1.885 3.297 3.62-6.335 3.618-6.33-1.88-3.287C8.1 4.704 7.255 3.22 7.25 3.214zm2.259 12.653-.203.348c-.114.198-.96 1.672-1.88 3.287a423.93 423.948 0 0 1-1.698 2.97c-.01.026 3.24.042 7.222.042h7.244l1.796-3.157c.992-1.734 1.85-3.23 1.906-3.323l.104-.167h-7.249z`,
      }),
    }),
  v = () =>
    (0, r.jsxs)(`svg`, {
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
  ae = [
    {
      id: `triage`,
      name: `Triage`,
      role: `Router`,
      model: `Haiku 5.5`,
      doing: `classifying the request`,
    },
    {
      id: `researcher`,
      name: `Researcher`,
      role: `Analyst`,
      model: `Opus 5.5`,
      doing: `pulling 6 sources`,
    },
    {
      id: `writer`,
      name: `Writer`,
      role: `Author`,
      model: `GPT-5`,
      doing: `drafting the summary`,
    },
    {
      id: `reviewer`,
      name: `Reviewer`,
      role: `Approver`,
      model: `Gemini Pro`,
      doing: `checking the draft`,
    },
  ],
  y = [
    {
      at: 0,
      agent: `triage`,
      text: `Run started`,
      note: `from Intercom`,
      logo: (0, r.jsx)(v, {}),
      logoFill: !0,
      cost: 0.0021,
    },
    { at: 500, agent: `triage`, text: `parsing request intent`, cost: 0.0021 },
    { at: 900, agent: `triage`, text: `scope: churn analysis`, cost: 0.0021 },
    {
      at: 1400,
      agent: `triage`,
      text: `picking research route`,
      logo: (0, r.jsx)(g, {}),
      cost: 0.0021,
    },
    {
      at: 1800,
      agent: `triage`,
      to: `researcher`,
      text: `classified as research`,
      cost: 0.0021,
    },
    {
      at: 3e3,
      agent: `researcher`,
      text: `querying Q2 ticket archive`,
      logo: (0, r.jsx)(v, {}),
      logoFill: !0,
      cost: 0.0384,
    },
    {
      at: 3500,
      agent: `researcher`,
      text: `214 tickets matched`,
      logo: (0, r.jsx)(v, {}),
      logoFill: !0,
      cost: 0.0384,
    },
    {
      at: 4100,
      agent: `researcher`,
      text: `clustering churn themes`,
      cost: 0.0384,
    },
    {
      at: 4600,
      agent: `researcher`,
      text: `6 sources shortlisted`,
      logo: (0, r.jsx)(_, {}),
      cost: 0.0384,
    },
    {
      at: 5100,
      agent: `researcher`,
      to: `writer`,
      text: `6 sources attached`,
      cost: 0.0384,
    },
    {
      at: 5900,
      agent: `writer`,
      text: `outlining summary`,
      logo: (0, r.jsx)(m, {}),
      cost: 0.0217,
    },
    {
      at: 6600,
      agent: `writer`,
      text: `drafting 3 key drivers`,
      logo: (0, r.jsx)(m, {}),
      cost: 0.0217,
    },
    {
      at: 7100,
      agent: `writer`,
      text: `citing sources`,
      logo: (0, r.jsx)(_, {}),
      cost: 0.0217,
    },
    {
      at: 7600,
      agent: `writer`,
      text: `attaching draft v1`,
      logo: (0, r.jsx)(m, {}),
      cost: 0.0217,
    },
    {
      at: 8e3,
      agent: `writer`,
      to: `reviewer`,
      text: `draft v1 attached`,
      cost: 0.0217,
    },
    { at: 9100, agent: `reviewer`, text: `checking citations`, cost: 0.0146 },
    {
      at: 9600,
      agent: `reviewer`,
      text: `policy scan clean`,
      logo: (0, r.jsx)(g, {}),
      cost: 0.0146,
    },
    {
      at: 1e4,
      agent: `reviewer`,
      text: `posting to #cx-insights`,
      logo: (0, r.jsx)(h, {}),
      cost: 0.0146,
    },
    {
      at: 10500,
      agent: `reviewer`,
      text: `Approved`,
      note: `Reviewer signed off`,
      end: `approved`,
      cost: 0.0146,
    },
  ];
function b() {
  let [e, t] = (0, n.useState)(0),
    [i, a] = (0, n.useState)(!1);
  return (
    (0, n.useEffect)(() => {
      if (!i) return;
      let e = setTimeout(() => {
        (a(!1), t((e) => e + 1));
      }, 4200);
      return () => clearTimeout(e);
    }, [i]),
    (0, r.jsx)(`div`, {
      className: `hr-demo`,
      children: (0, r.jsx)(
        f,
        {
          agents: ae,
          events: y,
          task: `Summarize churn drivers from Q2 tickets`,
          onFinish: () => a(!0),
        },
        e,
      ),
    })
  );
}
export const HandoffRelayDemo = b;
export default HandoffRelayDemo;
