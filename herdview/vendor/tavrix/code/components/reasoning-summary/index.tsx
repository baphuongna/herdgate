// @ts-nocheck
"use client";
// Reconstructed verbatim from the public upstream Clean demo bundle for reasoning-summary.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

const n = React,
  r = JSXRuntime,
  i = ({ d: e }) =>
    (0, r.jsx)(`svg`, {
      width: `14`,
      height: `14`,
      viewBox: `0 0 24 24`,
      fill: `none`,
      stroke: `currentColor`,
      strokeWidth: `1.8`,
      strokeLinecap: `round`,
      strokeLinejoin: `round`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, { d: e }),
    }),
  a = {
    search: {
      label: `Search`,
      color: `var(--aui-red, #f04438)`,
      icon: (0, r.jsx)(i, { d: `M17 17l4 4M19 11a8 8 0 1 0-16 0 8 8 0 0 0 16 0Z` }),
    },
    analyze: {
      label: `Analyze`,
      color: `var(--aui-amber, #e8b000)`,
      icon: (0, r.jsx)(i, { d: `M3 3v15a3 3 0 0 0 3 3h15M8 16v-4M12.5 16V8M17 16v-6` }),
    },
    code: {
      label: `Code`,
      color: `var(--aui-green, #5fc88a)`,
      icon: (0, r.jsx)(i, { d: `M7.5 7.5 3 12l4.5 4.5M16.5 7.5 21 12l-4.5 4.5M14 4l-4 16` }),
    },
    test: {
      label: `Test`,
      color: `var(--aui-blue, #0190fe)`,
      icon: (0, r.jsx)(i, { d: `M9 3h6M10 3v6.5L4.6 18.4A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.4-2.6L14 9.5V3M7 15h10` }),
    },
    plan: {
      label: `Plan`,
      color: `var(--aui-purple, #a651f0)`,
      icon: (0, r.jsx)(i, { d: `M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01` }),
    },
    read: {
      label: `Read`,
      color: `var(--aui-teal, #13b3a0)`,
      icon: (0, r.jsx)(i, { d: `M12 6.5C10.5 5 8 4.5 3 4.5v14c5 0 7.5.5 9 2 1.5-1.5 4-2 9-2v-14c-5 0-7.5.5-9 2Zm0 0v14` }),
    },
    write: {
      label: `Write`,
      color: `var(--aui-cyan, #14b3f0)`,
      icon: (0, r.jsx)(i, { d: `M15.2 5.3 18.7 8.8M4 20l1-4.5L16.1 4.4a2.5 2.5 0 0 1 3.5 3.5L8.5 19 4 20ZM13 20h7` }),
    },
    check: {
      label: `Check`,
      color: `var(--aui-pink, #ee3e9e)`,
      icon: (0, r.jsx)(i, { d: `M8 12.5 10.5 15 16 9M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z` }),
    },
  },
  o = (e) => {
    let t = Math.max(0, Number.isFinite(e) ? e : 0) / 1e3;
    if (t < 60) return `${t < 10 ? t.toFixed(1) : Math.round(t)}s`;
    let n = Math.floor(t / 60);
    return n < 60 ? `${n}m ${String(Math.round(t % 60)).padStart(2, `0`)}s` : `${Math.floor(n / 60)}h ${String(n % 60).padStart(2, `0`)}m`;
  },
  s = () => typeof window < `u` && window.matchMedia(`(prefers-reduced-motion: reduce)`).matches,
  c = { low: 1, medium: 2, high: 3, max: 4 },
  l = () =>
    (0, r.jsx)(`svg`, {
      width: `16`,
      height: `16`,
      viewBox: `0 0 24 24`,
      fill: `none`,
      stroke: `currentColor`,
      strokeWidth: `1.8`,
      strokeLinecap: `round`,
      strokeLinejoin: `round`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, { d: `M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01` }),
    }),
  u = [0, 120, 240, 120, 240, 360, 240, 360, 480],
  d = (e) => {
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
function ee({ id: e, color: t, busy: n }) {
  return (0, r.jsx)(`span`, {
    className: `ui-rsc__mark`,
    "data-busy": n ? `` : void 0,
    style: t ? { "--ui-rsc-mark": t } : void 0,
    "aria-hidden": `true`,
    children: d(e).map((e, t) => (0, r.jsx)(`i`, { "data-on": e ? `` : void 0, style: { animationDelay: `${u[t]}ms` } }, t)),
  });
}
function f({
  steps: e,
  models: t = [],
  sources: i = [],
  sourceCount: u,
  running: d = !1,
  estimate: f,
  kinds: m,
  defaultOpen: _ = !1,
  agent: v,
  className: y,
}) {
  let b = (e) => m?.[e] ?? a[e] ?? { label: e.charAt(0).toUpperCase() + e.slice(1), color: `#8a8a8a` },
    x = (0, n.useRef)(new Map()),
    [S, C] = (0, n.useState)(() => Date.now()),
    w = e.some((e) => e.running && e.ms === void 0);
  (0, n.useEffect)(() => {
    if (!w) return;
    let e = 0,
      t = () => {
        (C(Date.now()), (e = requestAnimationFrame(t)));
      };
    return ((e = requestAnimationFrame(t)), () => cancelAnimationFrame(e));
  }, [w]);
  for (let t of e) t.running && !x.current.has(t.id) && x.current.set(t.id, Date.now());
  let T = (e) => Math.max(0, Number.isFinite(e.ms) ? e.ms : e.running ? S - (x.current.get(e.id) ?? S) : 0),
    E = e.reduce((e, t) => e + T(t), 0),
    D = d || e.some((e) => e.running),
    O = Math.max(E, Number.isFinite(f) ? f : 0, D ? E / 0.82 : 0, 1),
    k = (0, n.useMemo)(() => {
      let t = new Map();
      for (let n of e) t.set(n.kind, (t.get(n.kind) ?? 0) + T(n));
      return [...t];
    }, [e, S]),
    A = (t) => e.filter((e) => e.model === t).reduce((e, t) => e + T(t), 0),
    j = e.find((e) => e.running)?.model,
    [re, M] = (0, n.useState)(null),
    [N, P] = (0, n.useState)(null),
    F = re ?? (N ? { by: `model`, id: N } : null),
    I = (e) => !F || (F.by === `kind` ? e.kind === F.id : F.by === `model` ? e.model === F.id : e.id === F.id),
    L = F ? e.filter(I) : e,
    R = (e) => L.some((t) => t.kind === e),
    z = (e) => L.some((t) => t.model === e),
    B = (e, t) => M((n) => (n && n.by === e && n.id === t ? null : n)),
    ie = (t) => {
      let n = new Map();
      for (let r of e) r.model === t && n.set(r.kind, (n.get(r.kind) ?? 0) + T(r));
      return [...n].sort((e, t) => t[1] - e[1])[0]?.[0];
    },
    [V, H] = (0, n.useState)(_ ? `steps` : null),
    U = (0, n.useId)(),
    [W, G] = (0, n.useState)(0),
    [K, q] = (0, n.useState)(0),
    J = (e, t, n) => {
      let r = [...e.currentTarget.querySelectorAll(`:scope > li > button`)],
        i = r.indexOf(e.target);
      if (i < 0) return;
      let a = getComputedStyle(e.currentTarget).direction === `rtl`,
        o = { ArrowRight: a ? -1 : 1, ArrowLeft: a ? 1 : -1, ArrowDown: t, ArrowUp: -t },
        s;
      if (e.key === `Home`) s = 0;
      else if (e.key === `End`) s = r.length - 1;
      else if (e.key in o && (t > 1 || e.key === `ArrowDown` || e.key === `ArrowUp`)) s = i + o[e.key];
      else return;
      (e.preventDefault(), (s = Math.max(0, Math.min(r.length - 1, s))), r[s].focus(), n(s));
    },
    Y = (0, n.useId)(),
    X = (0, n.useId)(),
    Z = (0, n.useRef)(null);
  Z.current === null && (Z.current = new Set(e.map((e) => e.id)));
  let ae = (e) => !Z.current.has(e) && !s();
  (0, n.useEffect)(() => {
    let t = window.setTimeout(() => e.forEach((e) => Z.current.add(e.id)), 700);
    return () => window.clearTimeout(t);
  }, [e]);
  let [oe, se] = (0, n.useState)(``),
    Q = (0, n.useRef)(D);
  (0, n.useEffect)(() => {
    (Q.current && !D && se(`Reasoned for ${o(E)}, ${e.length} steps`), (Q.current = D));
  }, [D]);
  let $ = Number.isFinite(u) ? Math.max(0, Math.round(u)) : i.length;
  return (0, r.jsxs)(`section`, {
    className: [`ui-rsc`, y].filter(Boolean).join(` `),
    "aria-label": `Reasoning summary`,
    onKeyDown: (e) => {
      e.key === `Escape` && (N || V) && (e.stopPropagation(), P(null), H(null));
    },
    children: [
      (0, r.jsxs)(`div`, {
        className: `ui-rsc__block`,
        children: [
          (0, r.jsxs)(`div`, {
            className: `ui-rsc__head`,
            children: [
              (0, r.jsxs)(`p`, {
                className: `ui-rsc__title`,
                children: [
                  (0, r.jsx)(ee, { id: v?.id ?? `agent`, color: v?.color, busy: D }),
                  (0, r.jsx)(`span`, {
                    className: `ui-rsc__label`,
                    children: D ? (0, r.jsx)(`span`, { className: `ui-rsc__live`, children: `Reasoning` }) : `Reasoned for`,
                  }),
                ],
              }),
              (0, r.jsx)(`p`, { className: `ui-rsc__total`, children: (0, r.jsx)(`b`, { children: o(E) }) }),
            ],
          }),
          (0, r.jsxs)(`div`, {
            className: `ui-rsc__bar`,
            role: `img`,
            "aria-label": k.map(([e, t]) => `${b(e).label} ${o(t)}`).join(`, `) || `No steps yet`,
            children: [
              e.map((e) => {
                let t = T(e);
                return (0, r.jsx)(
                  `span`,
                  {
                    className: `ui-rsc__seg`,
                    "data-running": e.running ? `` : void 0,
                    "data-fresh": ae(e.id) ? `` : void 0,
                    "data-dim": F && !I(e) ? `` : void 0,
                    style: { "--ui-rsc-k": b(e.kind).color, flexGrow: t },
                    title: `${e.label} · ${o(t)}`,
                    onPointerEnter: () => M({ by: `step`, id: e.id }),
                    onPointerLeave: () => B(`step`, e.id),
                  },
                  e.id,
                );
              }),
              O - E > 1 || !e.length
                ? (0, r.jsx)(`span`, { className: `ui-rsc__rest`, "aria-hidden": `true`, style: { flexGrow: Math.max(1, O - E) } })
                : null,
            ],
          }),
          (0, r.jsx)(p, {
            children: k.length
              ? (0, r.jsx)(`ul`, {
                  className: `ui-rsc__kinds`,
                  "aria-label": `Time per kind`,
                  onPointerLeave: () => M((e) => (e?.by === `kind` ? null : e)),
                  onKeyDown: (e) => J(e, 2, G),
                  children: k.map(([e, t], n) =>
                    (0, r.jsx)(
                      `li`,
                      {
                        children: (0, r.jsxs)(`button`, {
                          type: `button`,
                          className: `ui-rsc__kind`,
                          tabIndex: n === Math.min(W, k.length - 1) ? 0 : -1,
                          "aria-pressed": F?.by === `kind` && F.id === e,
                          "data-hover": F?.by === `kind` && F.id === e ? `` : void 0,
                          "data-dim": F && !R(e) ? `` : void 0,
                          style: { "--ui-rsc-k": b(e).color },
                          onPointerEnter: () => M({ by: `kind`, id: e }),
                          onFocus: () => M({ by: `kind`, id: e }),
                          onBlur: () => B(`kind`, e),
                          children: [
                            (0, r.jsx)(h, { icon: b(e).icon }),
                            (0, r.jsx)(`span`, { className: `ui-rsc__kind-name`, children: b(e).label }),
                            (0, r.jsx)(`span`, { className: `ui-rsc__kind-time`, children: o(t) }),
                          ],
                        }),
                      },
                      e,
                    ),
                  ),
                })
              : null,
          }),
        ],
      }),
      t.length
        ? (0, r.jsx)(`ul`, {
            className: `ui-rsc__block ui-rsc__models`,
            "aria-label": `Models`,
            onKeyDown: (e) => J(e, 1, q),
            children: t.map((n, i) => {
              let a = D && j === n.id,
                s = n.effort ? c[n.effort] : 0,
                l = ie(n.id);
              return (0, r.jsxs)(
                `li`,
                {
                  className: `ui-rsc__model`,
                  "data-on": a ? `` : void 0,
                  "data-lit": N === n.id || (F && z(n.id)) ? `` : void 0,
                  "data-dim": N !== n.id && F && !z(n.id) ? `` : void 0,
                  style: l ? { "--ui-rsc-k": b(l).color } : void 0,
                  onPointerEnter: () => M({ by: `model`, id: n.id }),
                  onPointerLeave: () => B(`model`, n.id),
                  children: [
                    (0, r.jsxs)(`button`, {
                      type: `button`,
                      className: `ui-rsc__model-btn`,
                      tabIndex: i === Math.min(K, t.length - 1) ? 0 : -1,
                      "aria-expanded": N === n.id,
                      "aria-controls": `${X}-${n.id}`,
                      "aria-label": `${n.name}, ${n.role}, ${o(A(n.id))}${n.effort ? `, ${n.effort} effort` : ``}`,
                      onClick: () => P((e) => (e === n.id ? null : n.id)),
                      onFocus: () => M({ by: `model`, id: n.id }),
                      onBlur: () => B(`model`, n.id),
                      children: [
                        (0, r.jsx)(`span`, {
                          className: `ui-rsc__logo`,
                          "aria-hidden": `true`,
                          children: n.logo ?? (0, r.jsx)(`b`, { children: Array.from(n.name.trim())[0]?.toUpperCase() }),
                        }),
                        (0, r.jsx)(`span`, { className: `ui-rsc__model-name`, dir: `auto`, title: n.name, children: n.name }),
                        s ? (0, r.jsx)(te, { level: s }) : null,
                        (0, r.jsx)(`span`, {
                          className: `ui-rsc__role`,
                          dir: `auto`,
                          title: n.role,
                          children: (0, r.jsx)(`span`, { className: a ? `ui-rsc__live` : void 0, children: n.role }),
                        }),
                        (0, r.jsx)(`b`, { className: `ui-rsc__mtime`, children: o(A(n.id)) }),
                      ],
                    }),
                    (0, r.jsx)(`div`, {
                      className: `ui-rsc__more`,
                      "data-open": N === n.id ? `` : void 0,
                      id: `${X}-${n.id}`,
                      children: (0, r.jsx)(`div`, {
                        className: `ui-rsc__more-in`,
                        children:
                          N === n.id ? (0, r.jsx)(ne, { m: n, steps: e.filter((e) => e.model === n.id), msOf: T, kindOf: b }) : null,
                      }),
                    }),
                  ],
                },
                n.id,
              );
            }),
          })
        : null,
      (0, r.jsxs)(`div`, {
        className: `ui-rsc__block ui-rsc__foot`,
        children: [
          $
            ? (0, r.jsxs)(`button`, {
                type: `button`,
                className: `ui-rsc__sources`,
                "aria-expanded": V === `sources`,
                "aria-controls": Y,
                disabled: !i.length,
                onClick: () => H((e) => (e === `sources` ? null : `sources`)),
                children: [
                  (0, r.jsx)(`span`, {
                    className: `ui-rsc__stack`,
                    "aria-hidden": `true`,
                    children: i
                      .slice(0, 4)
                      .map((e) =>
                        (0, r.jsx)(
                          `span`,
                          {
                            className: `ui-rsc__src`,
                            title: e.name,
                            children: e.logo ?? (0, r.jsx)(`b`, { children: Array.from(e.name)[0]?.toUpperCase() }),
                          },
                          e.id,
                        ),
                      ),
                  }),
                  (0, r.jsxs)(`span`, { children: [`Searched `, $.toLocaleString(`en-US`), ` `, $ === 1 ? `source` : `sources`] }),
                ],
              })
            : (0, r.jsx)(`span`, { className: `ui-rsc__sources ui-rsc__muted`, children: `No sources` }),
          e.length
            ? (0, r.jsx)(`button`, {
                type: `button`,
                className: `ui-rsc__toggle`,
                "aria-label": `Steps`,
                title: `Steps`,
                "aria-expanded": V === `steps`,
                "aria-controls": U,
                onClick: () => H((e) => (e === `steps` ? null : `steps`)),
                children: (0, r.jsx)(l, {}),
              })
            : null,
        ],
      }),
      (0, r.jsx)(`div`, {
        className: `ui-rsc__more`,
        "data-open": V === `steps` ? `` : void 0,
        id: U,
        hidden: !e.length,
        children: (0, r.jsx)(`div`, {
          className: `ui-rsc__more-in`,
          children: (0, r.jsx)(`ol`, {
            className: `ui-rsc__steps`,
            "aria-label": `Steps`,
            children: e.map((e) => {
              let n = e.model ? t.find((t) => t.id === e.model) : void 0;
              return (0, r.jsxs)(
                `li`,
                {
                  className: `ui-rsc__step`,
                  "data-running": e.running ? `` : void 0,
                  style: { "--ui-rsc-k": b(e.kind).color },
                  children: [
                    (0, r.jsx)(h, { icon: b(e.kind).icon }),
                    (0, r.jsx)(`span`, {
                      className: `ui-rsc__step-label`,
                      dir: `auto`,
                      title: e.label,
                      children: (0, r.jsx)(`span`, {
                        className: e.running ? `ui-rsc__live` : void 0,
                        children: e.label || b(e.kind).label,
                      }),
                    }),
                    n?.logo ? (0, r.jsx)(`span`, { className: `ui-rsc__step-model`, title: n.name, children: n.logo }) : null,
                    (0, r.jsx)(`span`, { className: `ui-rsc__step-time`, children: o(T(e)) }),
                  ],
                },
                e.id,
              );
            }),
          }),
        }),
      }),
      (0, r.jsx)(`div`, {
        className: `ui-rsc__more`,
        "data-open": V === `sources` ? `` : void 0,
        id: Y,
        hidden: !i.length,
        children: (0, r.jsx)(`div`, {
          className: `ui-rsc__more-in`,
          children: (0, r.jsxs)(`ul`, {
            className: `ui-rsc__steps`,
            "aria-label": `Sources`,
            children: [
              i.map((e) =>
                (0, r.jsxs)(
                  `li`,
                  {
                    className: `ui-rsc__step`,
                    children: [
                      (0, r.jsx)(`span`, {
                        className: `ui-rsc__src`,
                        "aria-hidden": `true`,
                        children: e.logo ?? (0, r.jsx)(`b`, { children: Array.from(e.name)[0]?.toUpperCase() }),
                      }),
                      (0, r.jsx)(`span`, {
                        className: `ui-rsc__step-label`,
                        dir: `auto`,
                        title: e.name,
                        children: e.href
                          ? (0, r.jsx)(`a`, { href: e.href, target: `_blank`, rel: `noreferrer`, children: e.name })
                          : e.name,
                      }),
                      e.detail
                        ? (0, r.jsx)(`span`, { className: `ui-rsc__src-detail`, dir: `auto`, title: e.detail, children: e.detail })
                        : null,
                    ],
                  },
                  e.id,
                ),
              ),
              $ > i.length
                ? (0, r.jsxs)(`li`, {
                    className: `ui-rsc__step ui-rsc__src-more`,
                    children: [`+`, ($ - i.length).toLocaleString(`en-US`), ` more`],
                  })
                : null,
            ],
          }),
        }),
      }),
      (0, r.jsx)(`span`, { className: `ui-rsc__sr`, "aria-live": `polite`, children: oe }),
    ],
  });
}
function p({ children: e }) {
  let t = (0, n.useRef)(null),
    [i, a] = (0, n.useState)(void 0);
  return (
    (0, n.useLayoutEffect)(() => {
      let e = t.current;
      if (!e) return;
      let n = () => a(e.offsetHeight);
      n();
      let r = new ResizeObserver(n);
      return (r.observe(e), () => r.disconnect());
    }, []),
    (0, r.jsx)(`div`, { className: `ui-rsc__grow`, style: { height: i }, children: (0, r.jsx)(`div`, { ref: t, children: e }) })
  );
}
function te({ level: e }) {
  return (0, r.jsx)(`span`, {
    className: `ui-rsc__effort`,
    "aria-hidden": `true`,
    children: [1, 2, 3, 4].map((t) => (0, r.jsx)(`i`, { "data-on": t <= e ? `` : void 0, style: { height: 3 + t * 1.5 } }, t)),
  });
}
var m = (e) =>
  e === void 0 || !Number.isFinite(e)
    ? null
    : e >= 1e6
      ? `${(e / 1e6).toFixed(1)}M`
      : e >= 1e3
        ? `${(e / 1e3).toFixed(1)}k`
        : String(Math.round(e));
function ne({ m: e, steps: t, msOf: n, kindOf: i }) {
  let a = (e.tokens?.input ?? 0) + (e.tokens?.output ?? 0),
    o = [
      e.provider,
      `${t.length} ${t.length === 1 ? `step` : `steps`}`,
      Number.isFinite(a) && a > 0 ? `${m(a)} ${a === 1 ? `token` : `tokens`}` : null,
      e.cost !== void 0 && Number.isFinite(e.cost) ? `$${e.cost < 0.01 ? e.cost.toFixed(3) : e.cost.toFixed(2)}` : null,
    ].filter(Boolean);
  return (0, r.jsxs)(`div`, {
    className: `ui-rsc__md`,
    children: [
      t.length
        ? (0, r.jsx)(`div`, {
            className: `ui-rsc__md-bar`,
            "aria-hidden": `true`,
            children: t.map((e) => (0, r.jsx)(`i`, { style: { "--ui-rsc-k": i(e.kind).color, flexGrow: Math.max(1, n(e)) } }, e.id)),
          })
        : null,
      (0, r.jsx)(`p`, { className: `ui-rsc__md-facts`, children: o.map((e, t) => (0, r.jsx)(`span`, { children: e }, t)) }),
      e.note ? (0, r.jsx)(`p`, { className: `ui-rsc__md-note`, dir: `auto`, children: e.note }) : null,
    ],
  });
}
function h({ icon: e }) {
  return (0, r.jsx)(`span`, { className: `ui-rsc__icon`, "aria-hidden": `true`, children: e ?? (0, r.jsx)(`i`, {}) });
}

export const ReasoningSummary = f;
export default ReasoningSummary;
