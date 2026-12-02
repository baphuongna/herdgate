// @ts-nocheck
"use client";
// Reconstructed from the public affectUI demo bundle for cost-waterfall.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

const n = React,
  r = JSXRuntime,
  i = { agent: `Sub-agent`, llm: `LLM call`, tool: `Tool call` },
  a = { running: `Running`, done: `Done`, failed: `Failed` },
  o = {
    agent: [`Task`, `Result`],
    llm: [`Prompt`, `Response`],
    tool: [`Input`, `Output`],
  },
  s = {
    agent: `Still working…`,
    llm: `Waiting for the response…`,
    tool: `Running…`,
  },
  c = (e) => {
    e &&
      (e.scrollHeight > e.clientHeight + 1
        ? (e.tabIndex = 0)
        : e.removeAttribute(`tabindex`));
  },
  l = 720,
  u = 560,
  d = 36,
  f = (e) =>
    e < 0
      ? `−${f(-e)}`
      : e === 0
        ? `$0`
        : e < 0.001
          ? `<$0.001`
          : e < 0.01
            ? `$${e.toFixed(3)}`
            : e < 10
              ? `$${e.toFixed(2)}`
              : `$${Math.round(e).toLocaleString(`en-US`)}`,
  p = (e) =>
    e < 1e3
      ? String(Math.round(e))
      : e < 1e5
        ? `${(e / 1e3).toFixed(1)}k`
        : e < 999500
          ? `${Math.round(e / 1e3)}k`
          : `${(e / 1e6).toFixed(1)}M`,
  ee = (e) => {
    if (e < 1e3) return `${Math.max(0, Math.round(e))}ms`;
    if (e < 1e4) return `${(e / 1e3).toFixed(1)}s`;
    let t = Math.round(e / 1e3);
    if (t < 60) return `${t}s`;
    let n = Math.floor(t / 60);
    if (n < 60) return `${n}m ${String(t % 60).padStart(2, `0`)}s`;
    let r = Math.floor(n / 60);
    return r < 24
      ? `${r}h ${String(n % 60).padStart(2, `0`)}m`
      : `${Math.floor(r / 24)}d ${r % 24}h`;
  },
  m = (e) => (e !== void 0 && Number.isFinite(e) ? e : void 0),
  h = (e) => [e, ...(e.children ?? []).flatMap(h)],
  g = (e) =>
    (m(e.cost) ?? 0) + (e.children ?? []).reduce((e, t) => e + g(t), 0),
  _ = (e) =>
    (e.children ?? []).reduce(
      (e, t) => {
        let [n, r] = _(t);
        return [e[0] + n, e[1] + r];
      },
      [Math.max(0, m(e.tokensIn) ?? 0), Math.max(0, m(e.tokensOut) ?? 0)],
    ),
  te = (e) => m(e.cost) !== void 0 || (e.children ?? []).some(te),
  v = () =>
    typeof window < `u` &&
    window.matchMedia(`(prefers-reduced-motion: reduce)`).matches,
  ne = (e) => (e < 0.5 ? 4 * e * e * e : 1 - (-2 * e + 2) ** 3 / 2),
  y = (e) => {
    let t = 10 ** Math.floor(Math.log10(e));
    return (
      ([1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find(
        (n) => n * t >= e - 1e-12,
      ) ?? 10) * t
    );
  },
  re = (e, t) => {
    let n = e / t,
      r = 10 ** Math.floor(Math.log10(n));
    return ([1, 2, 5, 10].find((e) => e * r >= n - 1e-12) ?? 10) * r;
  },
  ie = () =>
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
  ae = () =>
    (0, r.jsx)(`svg`, {
      width: `12`,
      height: `12`,
      viewBox: `0 0 24 24`,
      fill: `none`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9`,
        stroke: `currentColor`,
        strokeLinecap: `round`,
        strokeLinejoin: `round`,
        strokeWidth: `1.8`,
      }),
    }),
  oe = () =>
    (0, r.jsxs)(`svg`, {
      width: `12`,
      height: `12`,
      viewBox: `0 0 24 24`,
      fill: `none`,
      "aria-hidden": `true`,
      children: [
        (0, r.jsx)(`path`, {
          d: `M13.9248 21H10.0752C5.44476 21 3.12955 21 2.27636 19.4939C1.42317 17.9879 2.60736 15.9914 4.97574 11.9985L6.90057 8.75333C9.17559 4.91778 10.3131 3 12 3C13.6869 3 14.8244 4.91777 17.0994 8.75332L19.0243 11.9985C21.3926 15.9914 22.5768 17.9879 21.7236 19.4939C20.8704 21 18.5552 21 13.9248 21Z`,
          stroke: `currentColor`,
          strokeLinecap: `round`,
          strokeLinejoin: `round`,
          strokeWidth: `2`,
        }),
        (0, r.jsx)(`path`, {
          d: `M12 9V13`,
          stroke: `currentColor`,
          strokeLinecap: `round`,
          strokeLinejoin: `round`,
          strokeWidth: `2.2`,
        }),
        (0, r.jsx)(`path`, {
          d: `M12 16.8V17`,
          stroke: `currentColor`,
          strokeLinecap: `round`,
          strokeLinejoin: `round`,
          strokeWidth: `2.6`,
        }),
      ],
    }),
  se = () =>
    (0, r.jsxs)(`svg`, {
      className: `ui-cwfc__spin`,
      width: `12`,
      height: `12`,
      viewBox: `0 0 24 24`,
      fill: `none`,
      "aria-hidden": `true`,
      children: [
        (0, r.jsx)(`circle`, {
          cx: `12`,
          cy: `12`,
          r: `8.5`,
          stroke: `currentColor`,
          strokeOpacity: `0.25`,
          strokeWidth: `2.5`,
        }),
        (0, r.jsx)(`path`, {
          d: `M12 3.5A8.5 8.5 0 0 1 20.5 12`,
          stroke: `currentColor`,
          strokeLinecap: `round`,
          strokeWidth: `2.5`,
        }),
      ],
    });
function ce({
  steps: e,
  task: t,
  status: u,
  mode: ce,
  defaultMode: b = `cost`,
  onModeChange: x,
  collapsed: ue,
  defaultCollapsed: S = [],
  onCollapsedChange: C,
  openId: w,
  defaultOpenId: T = null,
  onOpenChange: E,
  formatCost: D = f,
  maxHeight: O,
  title: k = `Run cost`,
  className: de,
}) {
  let fe = (0, n.useRef)(null),
    pe = (0, n.useRef)(null),
    A = (0, n.useRef)(new Map()),
    [me, he] = (0, n.useState)(b),
    j = ce ?? me,
    ge = (e) => {
      e !== j && (he(e), x?.(e));
    },
    [_e, ve] = (0, n.useState)(S),
    M = ue ?? _e,
    N = (e) => {
      let t = M.includes(e) ? M.filter((t) => t !== e) : [...M, e];
      (ve(t), C?.(t));
    },
    P = e.flatMap(h),
    [ye, be] = (0, n.useState)(T),
    F = w === void 0 ? ye : w,
    I = F ? P.find((e) => e.id === F) : void 0,
    L = (e) => {
      (be(e), E?.(e, e ? P.find((t) => t.id === e) : void 0));
    },
    xe = (e) =>
      j === `cost`
        ? (m(e.cost) ?? 0)
        : Math.max(0, m(e.tokensIn) ?? 0) + Math.max(0, m(e.tokensOut) ?? 0),
    R = [],
    z = 0,
    B = 0,
    Se = (e, t, n, r) => {
      let i = {
        step: e,
        depth: t,
        parentId: n,
        hidden: r,
        start: z,
        size: 0,
        split: 0,
        credit: !1,
      };
      (R.push(i), (z += xe(e)), (B = Math.max(B, z)));
      let a = r || M.includes(e.id);
      for (let n of e.children ?? []) Se(n, t + 1, e.id, a);
      ((i.credit = z < i.start),
        (i.size = Math.abs(z - i.start)),
        (i.start = Math.max(0, Math.min(i.start, z))));
      let [o, s] = _(e);
      i.split = j === `tokens` && o + s > 0 ? s / (o + s) : 0;
    };
  for (let t of e) Se(t, 0, void 0, !1);
  let V = R.filter((e) => !e.hidden),
    [Ce, we] = (0, n.useState)(0),
    H = y(Math.max(j === `cost` ? 0.1 : 1e4, B * 1.08)),
    Te = re(H, Math.min(6, Math.max(2, Math.round((Ce || 400) / 90)))),
    Ee = [];
  for (let e = 0; e < H - Te * 0.01; e += Te) Ee.push(Number(e.toPrecision(6)));
  let De = (e) =>
    e === 0 ? (j === `cost` ? D(0) : `0`) : j === `cost` ? D(e) : p(e);
  (0, n.useLayoutEffect)(() => {
    let e = pe.current;
    if (!e) return;
    let t = new ResizeObserver(() => we(e.offsetWidth));
    return (t.observe(e), () => t.disconnect());
  }, []);
  let [Oe, ke] = (0, n.useState)(!1),
    Ae = (0, n.useRef)(H),
    U = (0, n.useRef)(0),
    je = (0, n.useRef)(j),
    Me = (0, n.useRef)(!0);
  ((0, n.useLayoutEffect)(() => {
    let e = fe.current;
    if (!e) return;
    let t = (t) => {
      ((Ae.current = t), e.style.setProperty(`--ui-cwfc-range`, String(t)));
    };
    cancelAnimationFrame(U.current);
    let n = je.current !== j;
    if (((je.current = j), Me.current || n || v())) {
      ((Me.current = !1), t(H));
      return;
    }
    let r = Ae.current;
    if (r === H) return;
    let i = performance.now(),
      a = () => {
        let e = Math.min(1, (performance.now() - i) / l);
        (t(r + (H - r) * ne(e)),
          e < 1 && (U.current = requestAnimationFrame(a)));
      };
    U.current = requestAnimationFrame(a);
  }, [H, j]),
    (0, n.useEffect)(() => () => cancelAnimationFrame(U.current), []));
  let Ne = (0, n.useRef)(!0);
  (0, n.useLayoutEffect)(() => {
    if (Ne.current || v()) {
      Ne.current = !1;
      return;
    }
    ke(!0);
    let e = window.setTimeout(() => ke(!1), 600);
    return () => window.clearTimeout(e);
  }, [j]);
  let W = (0, n.useRef)(new Map()),
    Pe = (0, n.useRef)(!1),
    Fe = 0;
  for (let e of R)
    W.current.has(e.step.id) ||
      W.current.set(e.step.id, Math.min(400, (Pe.current ? 0 : 60) + Fe++ * d));
  (0, n.useLayoutEffect)(() => {
    Pe.current = !0;
    let e = new Set(R.map((e) => e.step.id));
    for (let t of [...W.current.keys()]) e.has(t) || W.current.delete(t);
  });
  let [Ie, Le] = (0, n.useState)(null),
    Re = (0, n.useRef)(void 0);
  (0, n.useLayoutEffect)(() => {
    let e = Re.current;
    if (((Re.current = I?.id), e && e !== I?.id && !v())) {
      Le(e);
      let t = window.setTimeout(() => Le(null), 240);
      return () => window.clearTimeout(t);
    }
  }, [I?.id]);
  let [ze, G] = (0, n.useState)(void 0),
    K = (0, n.useRef)(null);
  (0, n.useEffect)(() => {
    let e = K.current;
    e &&
      ((K.current = null),
      A.current.get(e)?.focus({ preventScroll: !0 }),
      A.current
        .get(e)
        ?.scrollIntoView({
          block: `nearest`,
          behavior: v() ? `auto` : `smooth`,
        }));
  });
  let q = (e) => R.find((t) => t.step.id === e),
    J = ze;
  for (let e = q(J); e && e.hidden; e = q(e.parentId)) J = e.parentId;
  V.some((e) => e.step.id === J) || (J = V[0]?.step.id);
  let Y = (e) => {
      e && (G(e.step.id), A.current.get(e.step.id)?.focus());
    },
    Be = (e, t) => {
      if (e.target !== e.currentTarget) return;
      let n = V.indexOf(t),
        r = (t.step.children ?? []).length > 0,
        i = M.includes(t.step.id),
        a = {
          ArrowDown: () => Y(V[n + 1]),
          ArrowUp: () => Y(V[n - 1]),
          Home: () => Y(V[0]),
          End: () => Y(V[V.length - 1]),
          ArrowRight: () => (r && i ? N(t.step.id) : r ? Y(V[n + 1]) : void 0),
          ArrowLeft: () => (r && !i ? N(t.step.id) : Y(q(t.parentId))),
          Enter: () => L(F === t.step.id ? null : t.step.id),
          " ": () => L(F === t.step.id ? null : t.step.id),
          Escape: () => F && L(null),
        };
      a[e.key] && (e.preventDefault(), a[e.key]());
    },
    X = P.some((e) => e.status === `running`),
    Z =
      u ??
      (X
        ? `running`
        : P.some((e) => e.status === `failed`) && e.at(-1)?.status === `failed`
          ? `failed`
          : `done`),
    [Ve, He] = e.reduce(
      (e, t) => {
        let [n, r] = _(t);
        return [e[0] + n, e[1] + r];
      },
      [0, 0],
    ),
    Q = P.filter((e) => e.kind !== `agent` && (m(e.cost) ?? 0) > 0),
    $ = Q.length
      ? Q.reduce((e, t) => ((m(t.cost) ?? 0) > (m(e.cost) ?? 0) ? t : e))
      : void 0,
    Ue = Q.length > 1,
    We = e.reduce((e, t) => e + g(t), 0),
    Ge = (e, t, n) => {
      let [i, a] = o[e.kind],
        l = e.kind === `tool`;
      return (0, r.jsx)(`div`, {
        className: `ui-cwfc__detail`,
        "data-closing": t ? `` : void 0,
        role: `region`,
        "aria-label": `${e.name} details`,
        onKeyDown: (t) => {
          t.key === `Escape` &&
            (t.stopPropagation(), L(null), A.current.get(e.id)?.focus());
        },
        children: (0, r.jsxs)(`div`, {
          className: `ui-cwfc__detail-in`,
          style: { "--ui-cwfc-level": n },
          children: [
            n > 0 &&
              (0, r.jsx)(`span`, {
                className: `ui-cwfc__guides`,
                "aria-hidden": `true`,
              }),
            e.error &&
              (0, r.jsxs)(`p`, {
                className: `ui-cwfc__error`,
                children: [
                  (0, r.jsx)(oe, {}),
                  (0, r.jsx)(`span`, { dir: `auto`, children: e.error }),
                ],
              }),
            (0, r.jsxs)(`div`, {
              className: `ui-cwfc__io`,
              children: [
                (0, r.jsxs)(`div`, {
                  children: [
                    (0, r.jsx)(`span`, { children: i }),
                    (0, r.jsx)(`p`, {
                      dir: `auto`,
                      "data-mono": l ? `` : void 0,
                      ref: c,
                      children: e.input ?? `–`,
                    }),
                  ],
                }),
                (0, r.jsxs)(`div`, {
                  children: [
                    (0, r.jsx)(`span`, { children: a }),
                    (0, r.jsx)(`p`, {
                      dir: `auto`,
                      "data-mono": l ? `` : void 0,
                      "data-live": e.status === `running` ? `` : void 0,
                      ref: c,
                      children:
                        e.output ?? (e.status === `running` ? s[e.kind] : `–`),
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
      });
    };
  return (0, r.jsxs)(`div`, {
    ref: fe,
    className: [`ui-cwfc`, de].filter(Boolean).join(` `),
    "data-mode": j,
    "data-switching": Oe ? `` : void 0,
    children: [
      (0, r.jsxs)(`header`, {
        className: `ui-cwfc__head`,
        children: [
          (0, r.jsx)(`span`, {
            className: `ui-cwfc__spark`,
            children: (0, r.jsx)(ie, {}),
          }),
          (0, r.jsx)(`span`, { className: `ui-cwfc__heading`, children: k }),
          t &&
            (0, r.jsx)(`span`, {
              className: `ui-cwfc__task`,
              dir: `auto`,
              title: t,
              children: t,
            }),
          (0, r.jsx)(`span`, {
            className: `ui-cwfc__switch`,
            role: `group`,
            "aria-label": `Measure by`,
            children: [`cost`, `tokens`].map((e) =>
              (0, r.jsx)(
                `button`,
                {
                  type: `button`,
                  "aria-pressed": j === e,
                  onClick: () => ge(e),
                  children: e === `cost` ? `Cost` : `Tokens`,
                },
                e,
              ),
            ),
          }),
          (0, r.jsxs)(`span`, {
            className: `ui-cwfc__pill`,
            "data-status": Z,
            "aria-live": `polite`,
            children: [
              Z === `running` &&
                (0, r.jsx)(`span`, {
                  className: `ui-cwfc__pulse`,
                  "aria-hidden": `true`,
                }),
              Z === `running` ? `Live` : a[Z],
            ],
          }),
        ],
      }),
      (0, r.jsxs)(`dl`, {
        className: `ui-cwfc__stats`,
        children: [
          (0, r.jsxs)(`div`, {
            className: `ui-cwfc__stat`,
            children: [
              (0, r.jsx)(`dt`, { children: `Total cost` }),
              (0, r.jsx)(`dd`, {
                children: (0, r.jsx)(`span`, {
                  className: `ui-cwfc__amount`,
                  "data-live": X ? `` : void 0,
                  children: D(We),
                }),
              }),
            ],
          }),
          (0, r.jsxs)(`div`, {
            className: `ui-cwfc__stat`,
            children: [
              (0, r.jsx)(`dt`, { children: `Total tokens` }),
              (0, r.jsxs)(`dd`, {
                children: [
                  (0, r.jsx)(`span`, {
                    className: `ui-cwfc__amount`,
                    "data-live": X ? `` : void 0,
                    children: p(Ve + He),
                  }),
                  (0, r.jsxs)(`span`, {
                    className: `ui-cwfc__sub`,
                    children: [p(Ve), ` in · `, p(He), ` out`],
                  }),
                ],
              }),
            ],
          }),
          (0, r.jsxs)(`div`, {
            className: `ui-cwfc__stat`,
            children: [
              (0, r.jsx)(`dt`, { children: `Most expensive` }),
              (0, r.jsx)(`dd`, {
                children: $
                  ? (0, r.jsxs)(`button`, {
                      type: `button`,
                      className: `ui-cwfc__top`,
                      onClick: () => {
                        let e = [];
                        for (let t = q($.id); t?.parentId; t = q(t.parentId))
                          e.push(t.parentId);
                        let t = e.filter((e) => M.includes(e));
                        if (t.length) {
                          let e = M.filter((e) => !t.includes(e));
                          (ve(e), C?.(e));
                        }
                        (G($.id), L($.id), (K.current = $.id));
                      },
                      children: [
                        (0, r.jsx)(`span`, {
                          className: `ui-cwfc__top-name`,
                          dir: `auto`,
                          title: $.name,
                          children: $.name,
                        }),
                        (0, r.jsx)(`span`, {
                          className: `ui-cwfc__sub`,
                          children: D(m($.cost) ?? 0),
                        }),
                      ],
                    })
                  : (0, r.jsx)(`span`, {
                      className: `ui-cwfc__sub`,
                      children: `–`,
                    }),
              }),
            ],
          }),
        ],
      }),
      (0, r.jsxs)(`div`, {
        className: `ui-cwfc__body`,
        children: [
          (0, r.jsx)(`div`, {
            ref: pe,
            className: `ui-cwfc__layer`,
            "aria-hidden": `true`,
            children: Ee.map((e) =>
              (0, r.jsx)(
                `span`,
                {
                  className: `ui-cwfc__tick`,
                  "data-zero": e === 0 ? `` : void 0,
                  style: { "--v": e },
                  children: (0, r.jsx)(`span`, { children: De(e) }),
                },
                `${j}:${e}`,
              ),
            ),
          }),
          (0, r.jsxs)(`div`, {
            className: `ui-cwfc__cols`,
            "aria-hidden": `true`,
            children: [
              (0, r.jsx)(`span`, { children: `Step` }),
              (0, r.jsx)(`span`, {}),
              (0, r.jsx)(`span`, { "data-col": `in`, children: `In` }),
              (0, r.jsx)(`span`, { "data-col": `out`, children: `Out` }),
              (0, r.jsx)(`span`, { "data-col": `cost`, children: `Cost` }),
              (0, r.jsx)(`span`, { "data-col": `tok`, children: `Tokens` }),
              (0, r.jsx)(`span`, { "data-col": `time`, children: `Time` }),
            ],
          }),
          !R.length &&
            (0, r.jsx)(`p`, {
              className: `ui-cwfc__empty`,
              children:
                Z === `running`
                  ? `Waiting for the first step…`
                  : `No steps in this run`,
            }),
          (0, r.jsx)(`div`, {
            className: `ui-cwfc__rows`,
            role: `tree`,
            "aria-label": k,
            hidden: !R.length,
            "data-scroll": O ? `` : void 0,
            style: O ? { maxHeight: O } : void 0,
            children: R.map((e) => {
              let t = e.step,
                n = (t.children ?? []).length > 0,
                o = n && M.includes(t.id),
                s = F === t.id,
                [c, l] = _(t),
                u = te(t) ? g(t) : void 0,
                d = t.status === `running`,
                f = h(t).some((e) => e.status === `running`),
                v = o ? h(t).length - 1 : 0,
                ne = [
                  t.name,
                  i[t.kind],
                  a[t.status],
                  u === void 0 ? `` : D(u),
                  c + l > 0 ? `${p(c + l)} tokens` : ``,
                  m(t.duration) === void 0 ? `` : ee(m(t.duration)),
                  Ue && $?.id === t.id ? `most expensive` : ``,
                ]
                  .filter(Boolean)
                  .join(`, `),
                y = m(t.duration),
                re = { "--s": e.start, "--d": e.size, "--split": e.split };
              return (0, r.jsx)(
                `div`,
                {
                  className: `ui-cwfc__item`,
                  "data-hidden": e.hidden ? `` : void 0,
                  style: { "--ui-cwfc-delay": `${W.current.get(t.id) ?? 0}ms` },
                  children: (0, r.jsxs)(`div`, {
                    className: `ui-cwfc__clip`,
                    children: [
                      (0, r.jsxs)(`div`, {
                        ref: (e) => {
                          e ? A.current.set(t.id, e) : A.current.delete(t.id);
                        },
                        className: `ui-cwfc__row`,
                        role: `treeitem`,
                        "aria-level": e.depth + 1,
                        "aria-expanded": n ? !o : void 0,
                        "aria-selected": s,
                        "aria-hidden": e.hidden || void 0,
                        "aria-label": ne,
                        tabIndex: !e.hidden && J === t.id ? 0 : -1,
                        "data-kind": t.kind,
                        "data-status": t.status,
                        "data-parent": n ? `` : void 0,
                        "data-folded": o ? `` : void 0,
                        "data-open": s ? `` : void 0,
                        style: re,
                        onClick: () => {
                          (G(t.id), L(s ? null : t.id));
                        },
                        onFocus: (e) => e.target === e.currentTarget && G(t.id),
                        onKeyDown: (t) => Be(t, e),
                        children: [
                          (0, r.jsxs)(`div`, {
                            className: `ui-cwfc__name`,
                            children: [
                              e.depth > 0 &&
                                (0, r.jsx)(`span`, {
                                  className: `ui-cwfc__guides`,
                                  style: {
                                    width: `calc(min(${e.depth}, var(--ui-cwfc-depth)) * var(--ui-cwfc-indent))`,
                                  },
                                  "aria-hidden": `true`,
                                }),
                              (0, r.jsx)(`span`, {
                                className: `ui-cwfc__chev`,
                                "data-leaf": n ? void 0 : ``,
                                "aria-hidden": `true`,
                                onClick: (e) => {
                                  n && (e.stopPropagation(), G(t.id), N(t.id));
                                },
                                children: n && (0, r.jsx)(ae, {}),
                              }),
                              (0, r.jsx)(`span`, {
                                className: `ui-cwfc__icon`,
                                children:
                                  t.icon ??
                                  (0, r.jsx)(`span`, {
                                    className: `ui-cwfc__swatch`,
                                  }),
                              }),
                              (0, r.jsxs)(`span`, {
                                className: `ui-cwfc__label`,
                                title: `${t.name}${(t.model ?? t.detail) ? ` · ${t.model ?? t.detail}` : ``}`,
                                children: [
                                  (0, r.jsx)(`span`, {
                                    className: `ui-cwfc__title`,
                                    dir: `auto`,
                                    children: t.name,
                                  }),
                                  (t.model ?? t.detail) &&
                                    (0, r.jsx)(`span`, {
                                      className: `ui-cwfc__model`,
                                      dir: `auto`,
                                      children: t.model ?? t.detail,
                                    }),
                                ],
                              }),
                              v > 0 &&
                                (0, r.jsxs)(`span`, {
                                  className: `ui-cwfc__more`,
                                  children: [`+`, v],
                                }),
                              Ue &&
                                $?.id === t.id &&
                                (0, r.jsx)(`span`, {
                                  className: `ui-cwfc__flag`,
                                  children: `Top`,
                                }),
                              d &&
                                !n &&
                                (0, r.jsx)(`span`, {
                                  className: `ui-cwfc__state`,
                                  "data-status": `running`,
                                  children: (0, r.jsx)(se, {}),
                                }),
                              t.status === `failed` &&
                                (0, r.jsx)(`span`, {
                                  className: `ui-cwfc__state`,
                                  "data-status": `failed`,
                                  children: (0, r.jsx)(oe, {}),
                                }),
                            ],
                          }),
                          (0, r.jsx)(`div`, {
                            className: `ui-cwfc__track`,
                            children: (0, r.jsx)(`span`, {
                              className: `ui-cwfc__bar`,
                              "data-kind": t.kind,
                              "data-status": f ? `running` : t.status,
                              "data-credit": e.credit ? `` : void 0,
                              children: (0, r.jsx)(`span`, {
                                className: `ui-cwfc__out`,
                              }),
                            }),
                          }),
                          (0, r.jsx)(`span`, {
                            className: `ui-cwfc__num`,
                            "data-col": `in`,
                            children: (0, r.jsx)(`span`, {
                              className: `ui-cwfc__amount`,
                              "data-live": f && c > 0 ? `` : void 0,
                              children: c > 0 ? p(c) : `–`,
                            }),
                          }),
                          (0, r.jsx)(`span`, {
                            className: `ui-cwfc__num`,
                            "data-col": `out`,
                            children: (0, r.jsx)(`span`, {
                              className: `ui-cwfc__amount`,
                              "data-live": f && l > 0 ? `` : void 0,
                              children: l > 0 ? p(l) : `–`,
                            }),
                          }),
                          (0, r.jsx)(`span`, {
                            className: `ui-cwfc__num`,
                            "data-col": `cost`,
                            children: (0, r.jsx)(`span`, {
                              className: `ui-cwfc__amount`,
                              "data-live": f && u !== void 0 ? `` : void 0,
                              children: u === void 0 ? `–` : D(u),
                            }),
                          }),
                          (0, r.jsx)(`span`, {
                            className: `ui-cwfc__num`,
                            "data-col": `tok`,
                            children: (0, r.jsx)(`span`, {
                              className: `ui-cwfc__amount`,
                              "data-live": f && c + l > 0 ? `` : void 0,
                              children: c + l > 0 ? p(c + l) : `–`,
                            }),
                          }),
                          (0, r.jsx)(`span`, {
                            className: `ui-cwfc__num`,
                            "data-col": `time`,
                            children: (0, r.jsx)(`span`, {
                              className: `ui-cwfc__amount`,
                              "data-live": f && y !== void 0 ? `` : void 0,
                              children: y === void 0 ? `–` : ee(y),
                            }),
                          }),
                        ],
                      }),
                      !e.hidden && (s || Ie === t.id) && Ge(t, !s, e.depth),
                    ],
                  }),
                },
                t.id,
              );
            }),
          }),
        ],
      }),
    ],
  });
}
var le = "",
  b = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 1200 1200`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        fill: `#D97757`,
        d: `M 233.959793 800.214905 L 468.644287 668.536987 L 472.590637 657.100647 L 468.644287 650.738403 L 457.208069 650.738403 L 417.986633 648.322144 L 283.892639 644.69812 L 167.597321 639.865845 L 54.926208 633.825623 L 26.577238 627.785339 L 3.3e-05 592.751709 L 2.73832 575.27533 L 26.577238 559.248352 L 60.724873 562.228149 L 136.187973 567.382629 L 249.422867 575.194763 L 331.570496 580.026978 L 453.261841 592.671082 L 472.590637 592.671082 L 475.328857 584.859009 L 468.724915 580.026978 L 463.570557 575.194763 L 346.389313 495.785217 L 219.543671 411.865906 L 153.100723 363.543762 L 117.181267 339.060425 L 99.060455 316.107361 L 91.248367 266.01355 L 123.865784 230.093994 L 167.677887 233.073853 L 178.872513 236.053772 L 223.248367 270.201477 L 318.040283 343.570496 L 441.825592 434.738342 L 459.946411 449.798706 L 467.194672 444.64447 L 468.080597 441.020203 L 459.946411 427.409485 L 392.617493 305.718323 L 320.778564 181.932983 L 288.80542 130.630859 L 280.348999 99.865845 C 277.369171 87.221436 275.194641 76.590698 275.194641 63.624268 L 312.322174 13.20813 L 332.8591 6.604126 L 382.389313 13.20813 L 403.248352 31.328979 L 434.013519 101.71814 L 483.865753 212.537048 L 561.181274 363.221497 L 583.812134 407.919434 L 595.892639 449.315491 L 600.40271 461.959839 L 608.214783 461.959839 L 608.214783 454.711609 L 614.577271 369.825623 L 626.335632 265.61084 L 637.771851 131.516846 L 641.718201 93.745117 L 660.402832 48.483276 L 697.530334 24.000122 L 726.52356 37.852417 L 750.362549 72 L 747.060486 94.067139 L 732.886047 186.201416 L 705.100708 330.52356 L 686.979919 427.167847 L 697.530334 427.167847 L 709.61084 415.087341 L 758.496704 350.174561 L 840.644348 247.490051 L 876.885925 206.738342 L 919.167847 161.71814 L 946.308838 140.29541 L 997.61084 140.29541 L 1035.38269 196.429626 L 1018.469849 254.416199 L 965.637634 321.422852 L 921.825562 378.201538 L 859.006714 462.765259 L 819.785278 530.41626 L 823.409424 535.812073 L 832.75177 534.92627 L 974.657776 504.724915 L 1051.328979 490.872559 L 1142.818848 475.167786 L 1184.214844 494.496582 L 1188.724854 514.147644 L 1172.456421 554.335693 L 1074.604126 578.496765 L 959.838989 601.449829 L 788.939636 641.879272 L 786.845764 643.409485 L 789.261841 646.389343 L 866.255127 653.637634 L 899.194702 655.409424 L 979.812134 655.409424 L 1129.932861 666.604187 L 1169.154419 692.537109 L 1192.671265 724.268677 L 1188.724854 748.429688 L 1128.322144 779.194641 L 1046.818848 759.865845 L 856.590759 714.604126 L 791.355774 698.335754 L 782.335693 698.335754 L 782.335693 703.731567 L 836.69812 756.885986 L 936.322205 846.845581 L 1061.073975 962.81897 L 1067.436279 991.490112 L 1051.409424 1014.120911 L 1034.496704 1011.704712 L 924.885986 929.234924 L 882.604126 892.107544 L 786.845764 811.48999 L 780.483276 811.48999 L 780.483276 819.946289 L 802.550415 852.241699 L 919.087341 1027.409424 L 925.127625 1081.127686 L 916.671204 1098.604126 L 886.469849 1109.154419 L 853.288696 1103.114136 L 785.073914 1007.355835 L 714.684631 899.516785 L 657.906067 802.872498 L 650.979858 806.81897 L 617.476624 1167.704834 L 601.771851 1186.147705 L 565.530212 1200 L 535.328857 1177.046997 L 519.302124 1139.919556 L 535.328857 1066.550537 L 554.657776 970.792053 L 570.362488 894.68457 L 584.536926 800.134277 L 592.993347 768.724976 L 592.429626 766.630859 L 585.503479 767.516968 L 514.22821 865.369263 L 405.825531 1011.865906 L 320.053711 1103.677979 L 299.516815 1111.812256 L 263.919525 1093.369263 L 267.221497 1060.429688 L 287.114136 1031.114136 L 405.825531 880.107361 L 477.422913 786.52356 L 523.651062 732.483276 L 523.328918 724.671265 L 520.590698 724.671265 L 205.288605 929.395935 L 149.154434 936.644409 L 124.993355 914.01355 L 127.973183 876.885986 L 139.409409 864.80542 L 234.201385 799.570435 L 233.879227 799.8927 Z`,
      }),
    }),
  x = () => {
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
  ue = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `currentColor`,
      "aria-hidden": `true`,
      style: { color: `var(--ui-cwfc-strong, var(--ui-cwf-ink, #000))` },
      children: (0, r.jsx)(`path`, {
        d: `M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z`,
      }),
    }),
  S = () =>
    (0, r.jsxs)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `none`,
      "aria-hidden": `true`,
      style: { color: `#13b3a0` },
      children: [
        (0, r.jsx)(`circle`, {
          cx: `11`,
          cy: `11`,
          r: `6.5`,
          stroke: `currentColor`,
          strokeWidth: `2.2`,
        }),
        (0, r.jsx)(`path`, {
          d: `M16 16L20 20`,
          stroke: `currentColor`,
          strokeLinecap: `round`,
          strokeWidth: `2.2`,
        }),
      ],
    }),
  C = () =>
    (0, r.jsxs)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `none`,
      "aria-hidden": `true`,
      style: { color: `#4fb0fe` },
      children: [
        (0, r.jsx)(`circle`, {
          cx: `12`,
          cy: `12`,
          r: `8.5`,
          stroke: `currentColor`,
          strokeWidth: `2`,
        }),
        (0, r.jsx)(`path`, {
          d: `M3.5 12H20.5M12 3.5C14.2 6 15.3 8.9 15.3 12C15.3 15.1 14.2 18 12 20.5C9.8 18 8.7 15.1 8.7 12C8.7 8.9 9.8 6 12 3.5Z`,
          stroke: `currentColor`,
          strokeLinejoin: `round`,
          strokeWidth: `2`,
        }),
      ],
    }),
  w = {
    "Opus 5.5": [5, 25],
    "Sonnet 5.5": [3, 15],
    "Haiku 5.5": [1, 5],
    "GPT-6 Sol": [2.5, 15],
    "Gemini 3.8 Flash": [0.3, 2.5],
  },
  T = [
    {
      id: `plan`,
      name: `Plan the report`,
      kind: `llm`,
      model: `Opus 5.5`,
      icon: (0, r.jsx)(b, {}),
      at: 0.2,
      end: 1.4,
      tin: 4120,
      tout: 960,
      input: `Write a report on what LLM APIs cost in 2026 – compare the five big providers, with batch and cache discounts.`,
      output: `1. Research prices and discounts
2. Write the report
3. Review facts and links
4. Save to Notion`,
    },
    {
      id: `research`,
      name: `Researcher`,
      kind: `agent`,
      model: `Gemini 3.8 Flash`,
      icon: (0, r.jsx)(x, {}),
      at: 1.5,
      end: 4.9,
      input: `Find current API prices and discounts for the five big providers`,
      output: `Prices for 14 models, batch and cache discounts – sources attached`,
    },
    {
      id: `s1`,
      parent: `research`,
      name: `web_search`,
      kind: `tool`,
      detail: `API prices 2026`,
      icon: (0, r.jsx)(S, {}),
      at: 1.5,
      end: 2,
      price: 0.01,
      input: `{ "query": "LLM API pricing per million tokens 2026" }`,
      output: `10 results – 5 official pricing pages`,
    },
    {
      id: `s2`,
      parent: `research`,
      name: `web_search`,
      kind: `tool`,
      detail: `cache discounts`,
      icon: (0, r.jsx)(S, {}),
      at: 2.05,
      end: 2.5,
      price: 0.01,
      input: `{ "query": "prompt caching batch API discount" }`,
      output: `8 results – 4 provider docs`,
    },
    {
      id: `read`,
      parent: `research`,
      name: `fetch_pages`,
      kind: `tool`,
      detail: `9 pages`,
      icon: (0, r.jsx)(C, {}),
      at: 2.55,
      end: 3.4,
      input: `{ "urls": 9, "max_chars": 20000 }`,
      output: `9 pages read – 61,400 characters`,
    },
    {
      id: `sum`,
      parent: `research`,
      name: `Summarize sources`,
      kind: `llm`,
      model: `Gemini 3.8 Flash`,
      icon: (0, r.jsx)(x, {}),
      at: 3.45,
      end: 4.9,
      tin: 38400,
      tout: 1250,
      input: `Nine pricing pages and docs. Pull out price per million input and output tokens, batch and cache discounts.`,
      output: `14 models in a table – batch saves 50% everywhere, cache reads cost 10% of input`,
    },
    {
      id: `write`,
      name: `Write the report`,
      kind: `llm`,
      model: `Opus 5.5`,
      icon: (0, r.jsx)(b, {}),
      at: 5,
      end: 8,
      tin: 21800,
      tout: 5600,
      input: `Write a 1,500-word report from this research table. Lead with what a typical agent run costs, then compare providers.`,
      output: `“A typical agent run of 120k tokens costs between $0.04 and $0.90 – the model you pick matters ten times more than the provider…”`,
    },
    {
      id: `review`,
      name: `Reviewer`,
      kind: `agent`,
      model: `Haiku 5.5`,
      icon: (0, r.jsx)(b, {}),
      at: 8.1,
      end: 9.4,
      input: `Check every number and link in the report`,
      output: `2 dead links – numbers match the sources`,
    },
    {
      id: `facts`,
      parent: `review`,
      name: `Check facts`,
      kind: `llm`,
      model: `Haiku 5.5`,
      icon: (0, r.jsx)(b, {}),
      at: 8.1,
      end: 8.9,
      tin: 26e3,
      tout: 700,
      input: `Compare every price in the report against the research table.`,
      output: `All 28 numbers match the sources.`,
    },
    {
      id: `links`,
      parent: `review`,
      name: `check_links`,
      kind: `tool`,
      detail: `31 links`,
      icon: (0, r.jsx)(C, {}),
      at: 8.95,
      end: 9.4,
      fails: !0,
      input: `{ "links": 31, "timeout_ms": 5000 }`,
      error: `2 of 31 links return 404 – the Gemini and Mistral pricing pages moved`,
    },
    {
      id: `fix`,
      name: `Apply review`,
      kind: `llm`,
      model: `Sonnet 5.5`,
      icon: (0, r.jsx)(b, {}),
      at: 9.5,
      end: 10.6,
      tin: 24500,
      tout: 1900,
      input: `Replace the two dead links with the new pricing pages and keep everything else.`,
      output: `2 links replaced – report ready`,
    },
    {
      id: `save`,
      name: `Save report`,
      kind: `tool`,
      detail: `Notion`,
      icon: (0, r.jsx)(ue, {}),
      at: 10.65,
      end: 11,
      input: `{ "page": "Research / LLM pricing 2026" }`,
      output: `Page created – 1,540 words`,
    },
  ],
  E = 11.1,
  D = 17.5,
  O = 2.5,
  k = (e, t) => {
    let n = T.filter((n) => n.parent === e.id && t >= n.at),
      r = t >= e.end,
      i = r ? 1 : Math.max(0, (t - e.at) / (e.end - e.at)),
      a = e.tout === void 0 ? void 0 : Math.round(e.tout * i),
      [o, s] = e.model ? w[e.model] : [0, 0],
      c =
        e.kind === `llm`
          ? ((e.tin ?? 0) * o + (a ?? 0) * s) / 1e6
          : e.price !== void 0 && r
            ? e.price
            : void 0;
    return {
      id: e.id,
      name: e.name,
      kind: e.kind,
      status: r ? (e.fails ? `failed` : `done`) : `running`,
      model: e.model,
      detail: e.detail,
      icon: e.icon,
      tokensIn: e.tin,
      tokensOut: a,
      cost: c,
      duration: Math.round((Math.min(t, e.end) - e.at) * O * 1e3),
      input: e.input,
      output: r ? e.output : void 0,
      error: r ? e.error : void 0,
      children: n.length ? n.map((e) => k(e, t)) : void 0,
    };
  };
function de() {
  let [e, t] = (0, n.useState)(0),
    [i, a] = (0, n.useState)(`cost`),
    [o, s] = (0, n.useState)([]),
    [c, l] = (0, n.useState)(null),
    u = (0, n.useRef)(!1);
  (0, n.useEffect)(() => {
    let e = performance.now(),
      n = 0,
      r = 0,
      i = ``,
      o = (c) => {
        if (((n = requestAnimationFrame(o)), c - r < 32)) return;
        r = c;
        let d = ((c - e) / 1e3) % D;
        if ((t(d), u.current)) return;
        let f = d - E,
          p = `${d >= 5.4 ? `research` : ``}|${f > 0.6 && f < 2.8 ? `write` : ``}|${f > 3.2 && f < 5.6 ? `tokens` : `cost`}`;
        p !== i &&
          ((i = p),
          s(d >= 5.4 ? [`research`] : []),
          l(f > 0.6 && f < 2.8 ? `write` : null),
          a(f > 3.2 && f < 5.6 ? `tokens` : `cost`));
      };
    return ((n = requestAnimationFrame(o)), () => cancelAnimationFrame(n));
  }, []);
  let d = Math.min(e, E),
    f = T.filter((e) => !e.parent && d >= e.at).map((e) => k(e, d));
  return (0, r.jsx)(`div`, {
    className: `cwf-demo`,
    children: (0, r.jsx)(ce, {
      steps: f,
      task: `Report on LLM API prices in 2026`,
      status: d < E ? `running` : void 0,
      mode: i,
      onModeChange: (e) => {
        ((u.current = !0), a(e));
      },
      collapsed: o,
      onCollapsedChange: (e) => {
        ((u.current = !0), s(e));
      },
      openId: c,
      onOpenChange: (e) => {
        ((u.current = !0), l(e));
      },
    }),
  });
}
export const CostWaterfallDemo = de;
export default CostWaterfallDemo;
