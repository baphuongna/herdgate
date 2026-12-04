// @ts-nocheck
"use client";
// Reconstructed verbatim from the public affectUI Clean demo bundle for prompt-library.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

const n = React,
  r = JSXRuntime,
  i = [`blue`, `violet`, `amber`, `green`, `red`, `gray`],
  a = /\{([A-Za-z0-9_-]+)\}/g,
  o = (e) => {
    let t = [],
      n = 0;
    for (let r of e.matchAll(a)) {
      r.index > n && t.push({ text: e.slice(n, r.index) });
      let i = r.index + r[0].length,
        a = /^[.,;:!?)\]"'’…]+/.exec(e.slice(i))?.[0] ?? ``;
      (t.push({ name: r[1], tail: a }), (n = i + a.length));
    }
    return (n < e.length && t.push({ text: e.slice(n) }), t);
  },
  s = (e) => [...new Set([...e.matchAll(a)].map((e) => e[1]))],
  c = (e, t) => e.replace(a, (e, n) => (t[n]?.trim() ? t[n] : e)),
  l = new Intl.NumberFormat(`en`),
  u = (e) => Math.max(1, Math.round(e.length / 4)),
  ee = (e) => {
    let t = {};
    for (let n of s(e.body)) t[n] = e.variables?.[n]?.default ?? ``;
    return t;
  },
  d = (e) => 1 - (1 - e) ** 4,
  f = () => typeof window < `u` && window.matchMedia(`(prefers-reduced-motion: reduce)`).matches;
function p(e, t) {
  let [r, i] = (0, n.useState)(e),
    a = (0, n.useRef)(e);
  return (
    (0, n.useEffect)(() => {
      let n = a.current;
      if (f() || n === e) {
        ((a.current = e), i(e));
        return;
      }
      let r = performance.now(),
        o = 0,
        s = (c) => {
          let l = Math.min(1, (c - r) / t);
          ((a.current = n + (e - n) * d(l)), i(a.current), l < 1 && (o = requestAnimationFrame(s)));
        };
      return ((o = requestAnimationFrame(s)), () => cancelAnimationFrame(o));
    }, [e, t]),
    r
  );
}
function m({ id: e, tone: t, children: i }) {
  let a = (0, n.useRef)({ id: e, tone: t, node: i }),
    [o, s] = (0, n.useState)(e),
    [c, l] = (0, n.useState)(null);
  return (
    o !== e && (s(e), l(a.current)),
    (a.current = { id: e, tone: t, node: i }),
    (0, n.useEffect)(() => {
      if (!c) return;
      let e = window.setTimeout(() => l(null), 260);
      return () => window.clearTimeout(e);
    }, [c]),
    (0, r.jsxs)(`span`, {
      className: `ui-plic__swap`,
      children: [
        c &&
          (0, r.jsx)(
            `span`,
            { className: `ui-plic__swap-item`, "data-out": ``, "data-tone": c.tone, "aria-hidden": `true`, children: c.node },
            `out-${c.id}`,
          ),
        (0, r.jsx)(`span`, { className: `ui-plic__swap-item`, "data-tone": t, children: i }, e),
      ],
    })
  );
}
var h = { stroke: `currentColor`, strokeWidth: 1.1, strokeLinecap: `round`, strokeLinejoin: `round` },
  te = () =>
    (0, r.jsxs)(`svg`, {
      width: `16`,
      height: `16`,
      viewBox: `0 0 16 16`,
      fill: `none`,
      "aria-hidden": `true`,
      children: [(0, r.jsx)(`circle`, { cx: `7.25`, cy: `7.25`, r: `4.25`, ...h }), (0, r.jsx)(`path`, { d: `m10.5 10.5 3 3`, ...h })],
    }),
  ne = () =>
    (0, r.jsxs)(`svg`, {
      width: `16`,
      height: `16`,
      viewBox: `0 0 16 16`,
      fill: `none`,
      "aria-hidden": `true`,
      children: [
        (0, r.jsx)(`rect`, { x: `5.5`, y: `5.5`, width: `8`, height: `8`, rx: `1.75`, ...h }),
        (0, r.jsx)(`path`, {
          d: `M10.5 5.5V4.25A1.75 1.75 0 0 0 8.75 2.5h-4.5A1.75 1.75 0 0 0 2.5 4.25v4.5c0 .97.78 1.75 1.75 1.75H5.5`,
          ...h,
        }),
      ],
    }),
  re = () =>
    (0, r.jsx)(`svg`, {
      width: `16`,
      height: `16`,
      viewBox: `0 0 16 16`,
      fill: `none`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, { d: `m3.5 8.25 3 3 6-6.5`, ...h, strokeWidth: 1.4 }),
    }),
  ie = () =>
    (0, r.jsx)(`svg`, {
      width: `16`,
      height: `16`,
      viewBox: `0 0 16 16`,
      fill: `none`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, { d: `M3.5 8h9M9 4.5 12.5 8 9 11.5`, ...h, strokeWidth: 1.25 }),
    });
function g({ template: e, tone: t, values: i, flash: a, idBase: c, onChange: l, onHint: u, onEnter: ee, out: d }) {
  let f = o(e.body),
    p = s(e.body),
    m = p.filter((e) => i[e]?.trim()).length,
    h = (e) => (a && a.name === e ? (a.n % 2 ? `a` : `b`) : void 0);
  return (0, r.jsxs)(`div`, {
    className: `ui-plic__panel`,
    "data-out": d ? `` : void 0,
    "aria-hidden": d || void 0,
    inert: d,
    children: [
      (0, r.jsxs)(`div`, {
        className: `ui-plic__panel-head`,
        children: [
          (0, r.jsx)(`span`, { className: `ui-plic__panel-title`, dir: `auto`, title: e.title, children: e.title }),
          e.category &&
            (0, r.jsx)(`span`, { className: `ui-plic__tag`, "data-tone": t, dir: `auto`, title: e.category, children: e.category }),
          p.length > 0 &&
            (0, r.jsxs)(`span`, {
              className: `ui-plic__count`,
              children: [
                p.length <= 12 &&
                  (0, r.jsx)(`span`, {
                    className: `ui-plic__bars`,
                    "aria-hidden": `true`,
                    children: p.map((e) => (0, r.jsx)(`span`, { className: `ui-plic__bar`, "data-on": i[e]?.trim() ? `` : void 0 }, e)),
                  }),
                m,
                ` of `,
                p.length,
                ` filled`,
              ],
            }),
        ],
      }),
      (0, r.jsx)(`p`, {
        className: `ui-plic__body`,
        dir: `auto`,
        children: f.map((t, a) =>
          `text` in t
            ? (0, r.jsx)(n.Fragment, { children: t.text }, a)
            : (0, r.jsxs)(
                `span`,
                {
                  className: `ui-plic__glue`,
                  children: [
                    (0, r.jsxs)(`span`, {
                      className: `ui-plic__token`,
                      "data-filled": i[t.name]?.trim() ? `` : void 0,
                      "data-flash": h(t.name),
                      onPointerEnter: (e) => e.pointerType === `mouse` && u?.(t.name),
                      onPointerLeave: (e) => e.pointerType === `mouse` && u?.(null),
                      children: [
                        (0, r.jsx)(`span`, { className: `ui-plic__sizer`, "aria-hidden": `true`, children: i[t.name] || t.name }),
                        (0, r.jsx)(`input`, {
                          className: `ui-plic__input`,
                          "data-var": t.name,
                          size: 1,
                          value: i[t.name] ?? ``,
                          placeholder: t.name,
                          "aria-label": e.variables?.[t.name]?.description ? `${t.name} – ${e.variables[t.name].description}` : t.name,
                          spellCheck: !1,
                          autoComplete: `off`,
                          onChange: (e) => l?.(t.name, e.target.value),
                          onFocus: () => u?.(t.name),
                          onBlur: () => u?.(null),
                          onKeyDown: (e) => {
                            e.key === `Enter` && (e.preventDefault(), ee?.(t.name));
                          },
                        }),
                      ],
                    }),
                    t.tail,
                  ],
                },
                a,
              ),
        ),
      }),
      (0, r.jsx)(`div`, { className: `ui-plic__label`, id: `${c}-preview`, children: `Preview` }),
      (0, r.jsx)(`div`, {
        className: `ui-plic__preview`,
        dir: `auto`,
        "aria-labelledby": `${c}-preview`,
        role: `region`,
        children: f.map((e, t) =>
          `text` in e
            ? (0, r.jsx)(n.Fragment, { children: e.text }, t)
            : (0, r.jsxs)(
                `span`,
                {
                  className: `ui-plic__glue`,
                  children: [
                    i[e.name]?.trim()
                      ? (0, r.jsx)(`span`, { className: `ui-plic__fill`, "data-flash": h(e.name), children: i[e.name] })
                      : (0, r.jsx)(`span`, { className: `ui-plic__hole`, children: `{${e.name}}` }),
                    e.tail,
                  ],
                },
                t,
              ),
        ),
      }),
    ],
  });
}
var ae = (0, n.memo)(function ({ id: e, title: t, category: n, tone: i, on: a, focusable: o, pick: s, register: c }) {
  return (0, r.jsxs)(`div`, {
    ref: (t) => c(e, t),
    className: `ui-plic__option`,
    role: `option`,
    "aria-selected": a,
    tabIndex: o ? 0 : -1,
    onClick: () => s(e),
    onKeyDown: (t) => {
      (t.key === `Enter` || t.key === ` `) && (t.preventDefault(), s(e));
    },
    children: [
      (0, r.jsx)(`span`, { className: `ui-plic__option-title`, dir: `auto`, title: t, children: t }),
      n && (0, r.jsx)(`span`, { className: `ui-plic__tag`, "data-tone": i, dir: `auto`, title: n, children: n }),
    ],
  });
});
function _({
  templates: e,
  value: t,
  defaultValue: a,
  onSelect: o,
  onUse: d,
  onCopy: h,
  title: _ = `Prompts`,
  useLabel: v = `Use prompt`,
  className: y,
}) {
  let b = (0, n.useId)(),
    [se, ce] = (0, n.useState)(a ?? e[0]?.id),
    le = t ?? se,
    x = e.find((e) => e.id === le) ?? e[0],
    [S, ue] = (0, n.useState)(``),
    [de, fe] = (0, n.useState)({}),
    C = (e) => ({ ...ee(e), ...de[e.id] }),
    [pe, w] = (0, n.useState)(null),
    [T, E] = (0, n.useState)(null),
    [me, D] = (0, n.useState)(!1),
    [O, k] = (0, n.useState)(null),
    [A, j] = (0, n.useState)(``),
    M = (() => {
      let t = new Map();
      for (let n of e) n.category && !t.has(n.category) && t.set(n.category, i[t.size % i.length]);
      return (e) => e.tone ?? t.get(e.category ?? ``) ?? `gray`;
    })(),
    N = S.trim().toLowerCase(),
    P = N ? e.filter((e) => [e.title, e.category ?? ``, e.body].some((e) => e.toLowerCase().includes(N))) : e,
    F = (e) => {
      e !== le && (t === void 0 && ce(e), o?.(e));
    },
    [I, L] = (0, n.useState)(null),
    [R, he] = (0, n.useState)(x?.id);
  (x && R !== x.id && (R && !f() && L({ id: R, key: Date.now() }), he(x.id), E(null), w(null)),
    (0, n.useEffect)(() => {
      if (!I) return;
      let e = window.setTimeout(() => L(null), 260);
      return () => window.clearTimeout(e);
    }, [I]));
  let z = I ? e.find((e) => e.id === I.id) : void 0,
    B = (0, n.useRef)(null),
    V = (0, n.useRef)(new Map()),
    H = (0, n.useRef)(F);
  H.current = F;
  let ge = (0, n.useCallback)((e) => H.current(e), []),
    _e = (0, n.useCallback)((e, t) => {
      t ? V.current.set(e, t) : V.current.delete(e);
    }, []),
    [U, ve] = (0, n.useState)({ y: 0, h: 0, on: !1, moved: !1 }),
    ye = P.map((e) => e.id).join(`|`),
    be = P.some((e) => e.id === x?.id);
  (0, n.useLayoutEffect)(() => {
    let e = () => {
      let e = x ? V.current.get(x.id) : void 0;
      ve((t) => (e ? { y: e.offsetTop, h: e.offsetHeight, on: !0, moved: t.on } : { ...t, on: !1, moved: !1 }));
    };
    e();
    let t = B.current;
    if (!t || typeof ResizeObserver > `u`) return;
    let n = new ResizeObserver(e);
    return (n.observe(t), () => n.disconnect());
  }, [x?.id, ye]);
  let xe = (e) => {
      if (!P.length) return;
      let t = P.findIndex((e) => e.id === x?.id),
        n = -1;
      if (e.key === `ArrowDown`) n = t < 0 ? 0 : Math.min(P.length - 1, t + 1);
      else if (e.key === `ArrowUp`) n = t < 0 ? P.length - 1 : Math.max(0, t - 1);
      else if (e.key === `Home`) n = 0;
      else if (e.key === `End`) n = P.length - 1;
      else return;
      (e.preventDefault(), F(P[n].id), V.current.get(P[n].id)?.focus());
    },
    W = x ? C(x) : {},
    G = x ? s(x.body) : [],
    K = G.filter((e) => !W[e]?.trim()),
    q = !!x && K.length === 0,
    J = x ? c(x.body, W) : ``,
    Se = p(u(J), 420),
    Ce = (e, t) => {
      if (!x) return;
      let n = x.id;
      (fe((r) => ({ ...r, [n]: { ...C(x), ...r[n], [e]: t } })), w((t) => ({ name: e, n: (t?.n ?? 0) + 1 })));
    },
    [we, Te] = (0, n.useState)(0),
    Y = (0, n.useRef)(q),
    Ee = (0, n.useRef)(x?.id);
  (0, n.useEffect)(() => {
    (q && !Y.current && Ee.current === x?.id && (Te((e) => e + 1), j(`All variables filled`)), (Y.current = q), (Ee.current = x?.id));
  }, [q, x?.id]);
  let De = (0, n.useRef)(null),
    Oe = (e) => {
      let t = [...(De.current?.querySelectorAll(`.ui-plic__panel:not([data-out]) .ui-plic__input`) ?? [])],
        n = t.findIndex((t) => t.dataset.var === e),
        r = [...t.slice(n + 1), ...t.slice(0, n)].find((e) => !e.value.trim());
      r ? r.focus() : q && Ae();
    },
    ke = async () => {
      try {
        await navigator.clipboard?.writeText(J);
      } catch {}
      (h?.(J), k({ id: Date.now(), kind: `copied` }), j(`Prompt copied`));
    },
    Ae = () => {
      q && x && (d?.(J, x, W), k({ id: Date.now(), kind: `used` }), j(`${x.title} used`));
    };
  ((0, n.useEffect)(() => {
    if (!O) return;
    let e = window.setTimeout(() => k(null), 1800);
    return () => window.clearTimeout(e);
  }, [O]),
    (0, n.useEffect)(() => {
      if (!A) return;
      let e = window.setTimeout(() => j(``), 2e3);
      return () => window.clearTimeout(e);
    }, [A]));
  let je = Math.round(Se),
    X = x ? (0, r.jsxs)(r.Fragment, { children: [`~`, l.format(je), ` `, je === 1 ? `token` : `tokens`] }) : null,
    Z = `tokens`,
    Q,
    $ = T && G.includes(T) ? T : null;
  if (O) ((X = O.kind === `copied` ? `Copied to clipboard` : `Prompt sent`), (Z = `${O.kind}-${O.id}`), (Q = `ok`));
  else if ($) {
    let e = x?.variables?.[$]?.description;
    ((X = (0, r.jsxs)(r.Fragment, {
      children: [(0, r.jsx)(`b`, { children: $ }), ` · `, e ?? (W[$]?.trim() ? `filled` : `fill this in`)],
    })),
      (Z = `hint-${$}`));
  } else me && !q && ((X = `Fill ${K.length} more to use`), (Z = `missing`));
  return (0, r.jsxs)(`div`, {
    ref: De,
    className: [`ui-plic`, y].filter(Boolean).join(` `),
    role: `group`,
    "aria-labelledby": `${b}-title`,
    children: [
      (0, r.jsxs)(`div`, {
        className: `ui-plic__card`,
        children: [
          (0, r.jsxs)(`div`, {
            className: `ui-plic__cols`,
            children: [
              (0, r.jsxs)(`div`, {
                className: `ui-plic__side`,
                children: [
                  (0, r.jsxs)(`div`, {
                    className: `ui-plic__side-head`,
                    children: [
                      (0, r.jsx)(`span`, { id: `${b}-title`, className: `ui-plic__title`, title: _, children: _ }),
                      (0, r.jsx)(`span`, { className: `ui-plic__total`, children: l.format(e.length) }),
                    ],
                  }),
                  (0, r.jsxs)(`label`, {
                    className: `ui-plic__search`,
                    children: [
                      (0, r.jsx)(te, {}),
                      (0, r.jsx)(`input`, {
                        type: `search`,
                        value: S,
                        placeholder: `Search templates`,
                        "aria-label": `Search templates`,
                        "aria-controls": `${b}-list`,
                        onChange: (e) => ue(e.target.value),
                        onKeyDown: (e) => {
                          if (e.key === `ArrowDown` && P.length) {
                            e.preventDefault();
                            let t = P.find((e) => e.id === x?.id) ?? P[0];
                            (F(t.id), V.current.get(t.id)?.focus());
                          } else e.key === `Escape` && S && (e.preventDefault(), ue(``));
                        },
                      }),
                    ],
                  }),
                  (0, r.jsxs)(`div`, {
                    ref: B,
                    id: `${b}-list`,
                    className: `ui-plic__list`,
                    "data-scroll": P.length > 12 ? `` : void 0,
                    role: `listbox`,
                    "aria-label": `Templates`,
                    onKeyDown: xe,
                    children: [
                      (0, r.jsx)(`span`, {
                        className: `ui-plic__glide`,
                        "aria-hidden": `true`,
                        "data-on": U.on ? `` : void 0,
                        "data-moved": U.moved ? `` : void 0,
                        style: { transform: `translateY(${U.y}px)`, height: U.h },
                      }),
                      P.map((e) => {
                        let t = e.id === x?.id,
                          n = t || (!be && e === P[0]);
                        return (0, r.jsx)(
                          ae,
                          { id: e.id, title: e.title, category: e.category, tone: M(e), on: t, focusable: n, pick: ge, register: _e },
                          e.id,
                        );
                      }),
                      P.length === 0 &&
                        (0, r.jsx)(`div`, { className: `ui-plic__empty`, children: e.length ? `No templates match` : `No templates yet` }),
                    ],
                  }),
                ],
              }),
              (0, r.jsxs)(`div`, {
                className: `ui-plic__main`,
                children: [
                  z && (0, r.jsx)(g, { template: z, tone: M(z), values: C(z), flash: null, idBase: `${b}-out`, out: !0 }, `out-${I.key}`),
                  x &&
                    (0, r.jsx)(g, { template: x, tone: M(x), values: W, flash: pe, idBase: b, onChange: Ce, onHint: E, onEnter: Oe }, x.id),
                ],
              }),
            ],
          }),
          (0, r.jsxs)(`div`, {
            className: `ui-plic__foot`,
            children: [
              (0, r.jsx)(`span`, { className: `ui-plic__caption`, children: (0, r.jsx)(m, { id: Z, tone: Q, children: X }) }),
              (0, r.jsxs)(`button`, {
                type: `button`,
                className: `ui-plic__copy`,
                onClick: ke,
                "aria-label": `Copy prompt`,
                disabled: !x,
                children: [
                  (0, r.jsx)(
                    `span`,
                    {
                      className: `ui-plic__copy-icon`,
                      "data-done": O?.kind === `copied` ? `` : void 0,
                      children: O?.kind === `copied` ? (0, r.jsx)(re, {}) : (0, r.jsx)(ne, {}),
                    },
                    O?.kind === `copied` ? `done` : `copy`,
                  ),
                  (0, r.jsx)(`span`, { className: `ui-plic__copy-text`, children: `Copy` }),
                ],
              }),
              (0, r.jsxs)(`button`, {
                type: `button`,
                className: `ui-plic__use`,
                "aria-disabled": !q,
                "data-pulse": we ? (we % 2 ? `a` : `b`) : void 0,
                onClick: Ae,
                onPointerEnter: () => D(!0),
                onPointerLeave: () => D(!1),
                onFocus: () => D(!0),
                onBlur: () => D(!1),
                title: v,
                children: [(0, r.jsx)(`span`, { className: `ui-plic__use-label`, children: v }), (0, r.jsx)(ie, {})],
              }),
            ],
          }),
        ],
      }),
      (0, r.jsx)(`span`, { className: `ui-plic__sr`, role: `status`, "aria-live": `polite`, children: A }),
    ],
  });
}

export const PromptLibrary = _;
export default PromptLibrary;
