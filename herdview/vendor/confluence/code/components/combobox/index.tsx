// @ts-nocheck
"use client";
// Reconstructed from the public affectUI demo bundle for combobox.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

const n = React,
  r = JSXRuntime,
  i = `\0create`,
  a = `cubic-bezier(0.22, 1, 0.36, 1)`,
  o = () =>
    typeof window < `u` &&
    window.matchMedia?.(`(prefers-reduced-motion: reduce)`).matches,
  s = (e) => {
    let t = e
      .trim()
      .split(/\s+/)
      .map((e) => e.match(/[\p{L}\p{N}]/u)?.[0] ?? ``)
      .filter(Boolean);
    return ((t[0] ?? ``) + (t.length > 1 ? t[t.length - 1] : ``)).toUpperCase();
  },
  c = (e) => (e == null ? `` : String(e)),
  l = (e) => e.normalize(`NFD`).replace(/\p{M}/gu, ``).toLowerCase();
function u({ text: e, query: t }) {
  let n = l(e),
    i = l(t),
    a = i && n.length === e.length ? n.indexOf(i) : -1;
  return a < 0
    ? (0, r.jsx)(r.Fragment, { children: e })
    : (0, r.jsxs)(r.Fragment, {
        children: [
          e.slice(0, a),
          (0, r.jsx)(`mark`, { children: e.slice(a, a + i.length) }),
          e.slice(a + i.length),
        ],
      });
}
var ee = 72;
function d({ option: e }) {
  let [t, i] = (0, n.useState)(!1);
  return e.icon
    ? (0, r.jsx)(`span`, { className: `ui-cbxc__icon`, children: e.icon })
    : typeof e.avatar == `string` && !t
      ? (0, r.jsx)(`img`, {
          className: `ui-cbxc__avatar`,
          src: e.avatar,
          alt: ``,
          onError: () => i(!0),
        })
      : e.avatar
        ? (0, r.jsx)(`span`, {
            className: `ui-cbxc__avatar`,
            "aria-hidden": `true`,
            children: s(e.label),
          })
        : e.color
          ? (0, r.jsx)(`span`, {
              className: `ui-cbxc__dot`,
              style: { background: e.color },
              "aria-hidden": `true`,
            })
          : null;
}
var f = ({ d: e, className: t }) =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      className: [`ui-cbxc__glyph`, t].filter(Boolean).join(` `),
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, { d: e }),
    }),
  p = {
    close: `M7 7l10 10M17 7 7 17`,
    check: `M5.5 12.5l4 4L18.5 8`,
    chevron: `M8 10l4 4 4-4`,
    plus: `M12 6v12M6 12h12`,
  };
function te({ animate: e, leaving: t, armed: i, plain: s, children: c }) {
  let l = (0, n.useRef)(null);
  return (
    (0, n.useLayoutEffect)(() => {
      let t = l.current;
      e &&
        t &&
        !o() &&
        (t.animate(
          [
            { gridTemplateColumns: `0fr`, marginRight: `0px` },
            { gridTemplateColumns: `1fr`, marginRight: `4px` },
          ],
          { duration: 260, easing: a },
        ),
        t.firstElementChild?.animate(
          [
            { opacity: 0, transform: `scale(0.6)` },
            { opacity: 1, transform: `scale(1.05)`, offset: 0.6 },
            { opacity: 1, transform: `none` },
          ],
          { duration: 340, easing: a },
        ));
    }, []),
    (0, r.jsx)(`li`, {
      ref: l,
      className: `ui-cbxc__chip`,
      "data-leaving": t || void 0,
      "data-armed": i || void 0,
      "data-plain": s || void 0,
      children: c,
    })
  );
}
var ne = (0, n.memo)(function ({
  option: e,
  id: t,
  on: n,
  active: i,
  query: a,
  events: o,
}) {
  return (0, r.jsxs)(`div`, {
    id: t,
    role: `option`,
    "aria-selected": n,
    "data-active": i || void 0,
    className: `ui-cbxc__option`,
    onMouseDown: (e) => e.preventDefault(),
    onMouseMove: () => o.current.hover(e.value),
    onClick: () => o.current.choose(e),
    children: [
      (0, r.jsx)(d, { option: e }),
      (0, r.jsxs)(`span`, {
        className: `ui-cbxc__text`,
        children: [
          (0, r.jsx)(`span`, {
            className: `ui-cbxc__name`,
            dir: `auto`,
            title: e.label,
            children: (0, r.jsx)(u, { text: e.label, query: a }),
          }),
          e.hint &&
            (0, r.jsx)(`span`, {
              className: `ui-cbxc__hint`,
              dir: `auto`,
              title: e.hint,
              children: (0, r.jsx)(u, { text: e.hint, query: a }),
            }),
        ],
      }),
      (0, r.jsx)(f, { d: p.check, className: `ui-cbxc__check` }),
    ],
  });
});
function re({
  options: e,
  multiple: t = !0,
  value: a,
  defaultValue: o,
  onChange: s,
  placeholder: u = `Search…`,
  creatable: re = !1,
  onCreate: ae,
  createLabel: m = (e) => `Create “${e}”`,
  maxVisibleTags: h,
  label: g,
  defaultOpen: oe = !1,
  emptyText: se = `No results`,
  className: ce,
}) {
  let _ = `ui-cbxc` + (0, n.useId)().replace(/[^a-zA-Z0-9_-]/g, ``),
    [le, ue] = (0, n.useState)(o ?? []),
    v = [...new Set(a ?? le)],
    y = new Set(v),
    de = typeof h == `number` && Number.isFinite(h) ? Math.max(0, h) : void 0,
    [fe, pe] = (0, n.useState)([]),
    [b, x] = (0, n.useState)(oe),
    [S, C] = (0, n.useState)(``),
    [w, T] = (0, n.useState)(null),
    [me, E] = (0, n.useState)(!0),
    [D, O] = (0, n.useState)(null),
    [he, ge] = (0, n.useState)(``),
    k = (0, n.useRef)(null),
    _e = (0, n.useRef)(null),
    A = (0, n.useRef)(null),
    j = (0, n.useRef)(null),
    M = (0, n.useRef)(null),
    ve = (0, n.useRef)(null),
    ye = (0, n.useRef)(null),
    N = (0, n.useRef)(!1),
    P = (0, n.useMemo)(() => {
      let t = new Set(),
        n = [];
      for (let r of e ?? []) {
        if (!r || r.value == null) continue;
        let e = String(r.value);
        t.has(e) ||
          (t.add(e),
          n.push({
            ...r,
            value: e,
            label: c(r.label) || e,
            hint: r.hint == null ? void 0 : c(r.hint),
          }));
      }
      return n;
    }, [e]),
    F = (0, n.useMemo)(() => {
      let e = new Set(P.map((e) => e.value));
      return [...P, ...fe.filter((t) => !e.has(t.value))];
    }, [P, fe]),
    I = (0, n.useMemo)(
      () =>
        new Map(
          F.map((e) => [
            e.value,
            {
              label: l(e.label),
              hay: l(`${e.label} ${e.hint ?? ``} ${c(e.keywords)}`),
            },
          ]),
        ),
      [F],
    ),
    be = (0, n.useMemo)(() => new Map(F.map((e) => [e.value, e])), [F]),
    L = (e) => be.get(e) ?? { value: e, label: e },
    R = S.trim(),
    z = l(R),
    B = (0, n.useMemo)(() => {
      let e = [],
        t = new Map();
      for (let n of F) {
        if (z && !I.get(n.value).hay.includes(z)) continue;
        let r = c(n.group),
          i = t.get(r);
        (i || ((i = { name: r, options: [] }), t.set(r, i), e.push(i)),
          i.options.push(n));
      }
      return e;
    }, [F, I, z]),
    xe = re && !!R && !F.some((e) => I.get(e.value).label === z),
    V = [
      ...B.flatMap((e) => e.options.map((e) => e.value)),
      ...(xe ? [i] : []),
    ],
    H = new Map(V.map((e, t) => [e, t])),
    U = w !== null && H.has(w) ? w : V[0],
    W = (e) => `${_}-o${H.get(e)}`,
    [G, Se] = (0, n.useState)(() => v.map((e) => ({ value: e }))),
    Ce = (0, n.useRef)(G);
  Ce.current = G;
  let K = (0, n.useRef)(new Map()),
    we = (0, n.useRef)(!1),
    Te = v.join(``);
  ((0, n.useEffect)(() => {
    let e = Ce.current,
      t = !1,
      n = e.map((e) => {
        let n = y.has(e.value);
        return n && e.leaving
          ? ((t = !0),
            window.clearTimeout(K.current.get(e.value)),
            K.current.delete(e.value),
            { value: e.value })
          : !n && !e.leaving
            ? ((t = !0),
              K.current.set(
                e.value,
                window.setTimeout(() => {
                  (K.current.delete(e.value),
                    Se((t) =>
                      t.filter((t) => !(t.value === e.value && t.leaving)),
                    ));
                }, 420),
              ),
              { value: e.value, leaving: !0 })
            : e;
      });
    for (let e of v)
      n.some((t) => t.value === e) || (n.push({ value: e }), (t = !0));
    t && Se(n);
  }, [Te]),
    (0, n.useEffect)(() => {
      we.current = !0;
      let e = K.current;
      return () => e.forEach((e) => window.clearTimeout(e));
    }, []));
  let Ee = (0, n.useRef)(null),
    [De, Oe] = (0, n.useState)(1 / 0),
    ke = G.filter((e) => !e.leaving)
      .map((e) => e.value)
      .join(`|`);
  (0, n.useLayoutEffect)(() => {
    let e = A.current,
      t = Ee.current;
    if (!e || !t) return;
    let n = () => {
      let n = [...t.children].map((e) => e.offsetWidth + 4),
        r = n.pop() ?? 0,
        i = getComputedStyle(e),
        a =
          e.clientWidth -
          parseFloat(i.paddingLeft) -
          parseFloat(i.paddingRight) -
          ee,
        o = 0,
        s = 0;
      for (; s < n.length; s++) {
        let e = s + 1 < n.length ? r : 0;
        if (o + n[s] + e > a) break;
        o += n[s];
      }
      Oe(s);
    };
    n();
    let r = new ResizeObserver(n);
    return (r.observe(e), () => r.disconnect());
  }, [ke]);
  let q = Math.min(de ?? 1 / 0, De),
    Ae = 0,
    je = G.filter((e) => (e.leaving ? Ae < q : Ae++ < q)),
    J = Math.max(0, G.filter((e) => !e.leaving).length - q),
    Y = (0, n.useRef)(J),
    Me = (0, n.useRef)(`up`);
  (J !== Y.current && J > 0 && (Me.current = J > Y.current ? `up` : `down`),
    J > 0 && (Y.current = J));
  let Ne = J || Y.current,
    Pe = !!D && J > 0 && !je.some((e) => e.value === D),
    X = (0, n.useRef)(v.length),
    Z = (0, n.useRef)(`up`);
  v.length !== X.current &&
    ((Z.current = v.length > X.current ? `up` : `down`),
    (X.current = v.length));
  let Fe = (e, t) => {
      (a === void 0 && ue(e),
        s?.(
          e,
          e.map((e) => (t?.value === e ? t : L(e))),
        ));
    },
    Ie = (e, n) => ge(t ? `${e}. ${n} selected` : e),
    Q = (e) => {
      let n = y.has(e.value),
        r = t
          ? n
            ? v.filter((t) => t !== e.value)
            : [...v, e.value]
          : [e.value];
      (Fe(r, e),
        Ie(`${e.label} ${n && t ? `removed` : `selected`}`, r.length),
        O(null),
        S && C(``),
        t || x(!1));
    },
    Le = () => {
      let e = ae?.(R) || { value: R, label: R };
      (pe((t) => [...t.filter((t) => t.value !== e.value), e]),
        T(e.value),
        Q(e));
    },
    Re = (e) => {
      let t = v.filter((t) => t !== e);
      (Fe(t), Ie(`${L(e).label} removed`, t.length), O(null));
    },
    ze = (e) => {
      e === i ? Le() : Q(L(e));
    };
  ((0, n.useLayoutEffect)(() => {
    let e = _e.current,
      t = A.current;
    if (!e || !t) return;
    let n = () => (e.style.height = `${t.offsetHeight}px`);
    n();
    let r = new ResizeObserver(n);
    return (r.observe(t), () => r.disconnect());
  }, []),
    (0, n.useLayoutEffect)(() => {
      let e = M.current,
        t = ve.current;
      if (!b || !e || !t) return;
      let n = () => {
        let n = getComputedStyle(e),
          r = parseFloat(n.paddingTop) + parseFloat(n.paddingBottom),
          i = parseFloat(n.maxHeight) || 1 / 0;
        e.style.height = `${Math.min(t.offsetHeight + r, i)}px`;
      };
      n();
      let r = new ResizeObserver(n);
      return (r.observe(t), () => r.disconnect());
    }, [b]),
    (0, n.useLayoutEffect)(() => {
      let e = M.current,
        t = ye.current;
      if (!b || !e || !t) return;
      let n = e.querySelector(`[data-active]`);
      if (!n) {
        t.style.opacity = `0`;
        return;
      }
      let r = !t.dataset.ready;
      if (
        (r && (t.style.transition = `none`),
        (t.style.opacity = me ? `1` : `0`),
        (t.style.height = `${n.offsetHeight}px`),
        (t.style.transform = `translateY(${n.offsetTop}px)`),
        r &&
          ((t.dataset.ready = `1`), t.offsetWidth, (t.style.transition = ``)),
        !N.current)
      )
        return;
      N.current = !1;
      let i = n.previousElementSibling,
        a = i?.classList.contains(`ui-cbxc__group-label`) ? i.offsetHeight : 0,
        o = n.offsetTop - 6 - a,
        s = n.offsetTop + n.offsetHeight + 6;
      o < e.scrollTop
        ? (e.scrollTop = o)
        : s > e.scrollTop + e.clientHeight &&
          (e.scrollTop = s - e.clientHeight);
    }),
    (0, n.useEffect)(() => {
      if (!b) return;
      let e = (e) => {
        k.current && !k.current.contains(e.target) && (x(!1), O(null));
      };
      return (
        document.addEventListener(`pointerdown`, e),
        () => document.removeEventListener(`pointerdown`, e)
      );
    }, [b]));
  let Be = (e) => {
      if (!V.length) return;
      ((N.current = !0), E(!0));
      let t = H.get(U) ?? 0;
      T(V[(t + e + V.length) % V.length]);
    },
    Ve = (e) => {
      if (
        (e.key !== `Backspace` && O(null),
        e.key === `ArrowDown` || e.key === `ArrowUp`)
      ) {
        if ((e.preventDefault(), !b)) {
          x(!0);
          return;
        }
        Be(e.key === `ArrowDown` ? 1 : -1);
      } else if (e.key === `Enter`) {
        if (!b || !U) return;
        (e.preventDefault(), ze(U));
      } else if (e.key === `Escape`)
        b ? (e.preventDefault(), e.stopPropagation(), x(!1)) : S && C(``);
      else if (e.key === `Tab`) x(!1);
      else if (e.key === `Backspace` && !S && v.length) {
        e.preventDefault();
        let t = v[v.length - 1];
        D === t
          ? Re(t)
          : (O(t), ge(`${L(t).label} – press Backspace again to remove`));
      }
    },
    He = (e) => {
      e.target.closest(`button`) ||
        (e.target !== j.current && e.preventDefault(),
        j.current?.focus(),
        O(null),
        x(!0));
    },
    Ue = (e) => {
      k.current?.contains(e.relatedTarget) || (x(!1), O(null));
    },
    $ = (e) => e.preventDefault(),
    We = (0, n.useRef)({ hover: () => {}, choose: () => {} });
  return (
    (We.current = {
      hover: (e) => {
        (E(!0), U !== e && T(e));
      },
      choose: (e) => {
        (T(e.value), Q(e));
      },
    }),
    (0, r.jsxs)(`div`, {
      ref: k,
      className: [`ui-cbxc`, ce].filter(Boolean).join(` `),
      "data-open": b || void 0,
      onBlur: Ue,
      children: [
        g &&
          (0, r.jsx)(`label`, {
            className: `ui-cbxc__label`,
            id: `${_}-label`,
            htmlFor: `${_}-input`,
            children: g,
          }),
        (0, r.jsxs)(`div`, {
          ref: _e,
          className: `ui-cbxc__field`,
          onMouseDown: He,
          children: [
            (0, r.jsxs)(`div`, {
              ref: A,
              className: `ui-cbxc__field-inner`,
              children: [
                (0, r.jsxs)(`ul`, {
                  ref: Ee,
                  className: `ui-cbxc__measure`,
                  "aria-hidden": `true`,
                  children: [
                    G.filter((e) => !e.leaving).map((e) => {
                      let t = L(e.value),
                        n = !t.icon && !t.avatar && !t.color;
                      return (0, r.jsx)(
                        `li`,
                        {
                          className: `ui-cbxc__chip`,
                          "data-plain": n || void 0,
                          children: (0, r.jsxs)(`span`, {
                            className: `ui-cbxc__chip-body`,
                            children: [
                              (0, r.jsx)(d, { option: t }),
                              (0, r.jsx)(`span`, {
                                className: `ui-cbxc__chip-label`,
                                children: t.label,
                              }),
                              (0, r.jsx)(`span`, {
                                className: `ui-cbxc__chip-x`,
                              }),
                            ],
                          }),
                        },
                        e.value,
                      );
                    }),
                    (0, r.jsx)(`li`, {
                      className: `ui-cbxc__chip ui-cbxc__more`,
                      children: (0, r.jsx)(`span`, {
                        className: `ui-cbxc__chip-body`,
                        children: `+99`,
                      }),
                    }),
                  ],
                }),
                G.length > 0 &&
                  (0, r.jsxs)(`ul`, {
                    className: `ui-cbxc__chips`,
                    role: `list`,
                    "aria-label": `Selected`,
                    children: [
                      je.map((e) => {
                        let t = L(e.value),
                          n = !t.icon && !t.avatar && !t.color;
                        return (0, r.jsx)(
                          te,
                          {
                            animate: we.current,
                            leaving: e.leaving,
                            armed: D === e.value,
                            plain: n,
                            children: (0, r.jsxs)(`span`, {
                              className: `ui-cbxc__chip-body`,
                              children: [
                                (0, r.jsx)(d, { option: t }),
                                (0, r.jsx)(`span`, {
                                  className: `ui-cbxc__chip-label`,
                                  dir: `auto`,
                                  title: t.label,
                                  children: t.label,
                                }),
                                (0, r.jsx)(`button`, {
                                  type: `button`,
                                  className: `ui-cbxc__chip-x`,
                                  tabIndex: -1,
                                  "aria-label": `Remove ${t.label}`,
                                  onMouseDown: $,
                                  onClick: () => Re(e.value),
                                  children: (0, r.jsx)(f, { d: p.close }),
                                }),
                              ],
                            }),
                          },
                          e.value,
                        );
                      }),
                      (0, r.jsx)(`li`, {
                        className: `ui-cbxc__chip ui-cbxc__more`,
                        "data-hidden": !J || void 0,
                        "data-armed": Pe || void 0,
                        "aria-hidden": !J || void 0,
                        children: (0, r.jsxs)(`span`, {
                          className: `ui-cbxc__chip-body`,
                          children: [
                            `+`,
                            (0, r.jsx)(`span`, {
                              className: `ui-cbxc__roll`,
                              children: (0, r.jsx)(
                                `span`,
                                {
                                  "data-dir": Me.current,
                                  children: Ne.toLocaleString(`en-US`),
                                },
                                Ne,
                              ),
                            }),
                          ],
                        }),
                      }),
                    ],
                  }),
                (0, r.jsx)(`input`, {
                  ref: j,
                  id: `${_}-input`,
                  className: `ui-cbxc__input`,
                  dir: `auto`,
                  value: S,
                  placeholder: v.length ? void 0 : u,
                  autoComplete: `off`,
                  spellCheck: !1,
                  role: `combobox`,
                  "aria-expanded": b,
                  "aria-controls": `${_}-list`,
                  "aria-autocomplete": `list`,
                  "aria-activedescendant": b && U ? W(U) : void 0,
                  "aria-label": g ? void 0 : u,
                  onChange: (e) => {
                    (C(e.target.value), T(null), O(null), x(!0));
                  },
                  onKeyDown: Ve,
                }),
              ],
            }),
            (0, r.jsx)(`button`, {
              type: `button`,
              className: `ui-cbxc__toggle`,
              tabIndex: -1,
              "aria-label": b ? `Close list` : `Open list`,
              onMouseDown: $,
              onClick: () => {
                (j.current?.focus(), x((e) => !e));
              },
              children: (0, r.jsx)(f, { d: p.chevron }),
            }),
          ],
        }),
        b &&
          (0, r.jsxs)(`div`, {
            className: `ui-cbxc__pop`,
            onMouseDown: $,
            children: [
              (0, r.jsxs)(`div`, {
                ref: M,
                id: `${_}-list`,
                className: `ui-cbxc__list`,
                role: `listbox`,
                "aria-multiselectable": t || void 0,
                "aria-labelledby": g ? `${_}-label` : void 0,
                "aria-label": g ? void 0 : `Options`,
                onMouseLeave: () => E(!1),
                children: [
                  (0, r.jsx)(`span`, {
                    ref: ye,
                    className: `ui-cbxc__pill`,
                    "aria-hidden": `true`,
                  }),
                  (0, r.jsxs)(`div`, {
                    ref: ve,
                    className: `ui-cbxc__list-inner`,
                    children: [
                      B.map((e, t) =>
                        (0, r.jsxs)(
                          `div`,
                          {
                            role: `group`,
                            "aria-labelledby": e.name ? `${_}-g${t}` : void 0,
                            className: `ui-cbxc__group`,
                            children: [
                              e.name &&
                                (0, r.jsx)(`div`, {
                                  className: `ui-cbxc__group-label`,
                                  dir: `auto`,
                                  id: `${_}-g${t}`,
                                  children: e.name,
                                }),
                              e.options.map((e) =>
                                (0, r.jsx)(
                                  ne,
                                  {
                                    option: e,
                                    id: W(e.value),
                                    on: y.has(e.value),
                                    active: U === e.value,
                                    query: R,
                                    events: We,
                                  },
                                  e.value,
                                ),
                              ),
                            ],
                          },
                          e.name || `_`,
                        ),
                      ),
                      !B.length &&
                        (0, r.jsxs)(
                          `div`,
                          {
                            className: `ui-cbxc__empty`,
                            children: [
                              se,
                              R &&
                                (0, r.jsxs)(r.Fragment, {
                                  children: [` for “`, R, `”`],
                                }),
                            ],
                          },
                          R,
                        ),
                      xe &&
                        (0, r.jsxs)(`div`, {
                          id: W(i),
                          role: `option`,
                          "aria-selected": !1,
                          "data-active": U === i || void 0,
                          className: `ui-cbxc__option ui-cbxc__create`,
                          onMouseDown: $,
                          onMouseMove: () => {
                            (E(!0), U !== i && T(i));
                          },
                          onClick: Le,
                          children: [
                            (0, r.jsx)(`span`, {
                              className: `ui-cbxc__plus`,
                              "aria-hidden": `true`,
                              children: (0, r.jsx)(f, { d: p.plus }),
                            }),
                            (0, r.jsx)(`span`, {
                              className: `ui-cbxc__name`,
                              dir: `auto`,
                              title: m(R),
                              children: m(R),
                            }),
                          ],
                        }),
                    ],
                  }),
                ],
              }),
              (0, r.jsxs)(`div`, {
                className: `ui-cbxc__foot`,
                "aria-hidden": `true`,
                children: [
                  (0, r.jsxs)(`span`, {
                    className: `ui-cbxc__count`,
                    children: [
                      (0, r.jsx)(`span`, {
                        className: `ui-cbxc__roll`,
                        children: (0, r.jsx)(
                          `span`,
                          {
                            "data-dir": Z.current,
                            children: v.length.toLocaleString(`en-US`),
                          },
                          v.length,
                        ),
                      }),
                      (t || v.length, `\xA0selected`),
                    ],
                  }),
                  (0, r.jsxs)(`span`, {
                    className: `ui-cbxc__keys`,
                    children: [
                      (0, r.jsx)(`kbd`, { children: `↑` }),
                      (0, r.jsx)(`kbd`, { children: `↓` }),
                      (0, r.jsx)(`span`, { children: `to move` }),
                      (0, r.jsx)(`kbd`, { children: `↵` }),
                      (0, r.jsxs)(`span`, {
                        children: [`to `, t ? `toggle` : `pick`],
                      }),
                    ],
                  }),
                ],
              }),
            ],
          }),
        (0, r.jsx)(`span`, {
          className: `ui-cbxc__live`,
          "aria-live": `polite`,
          children: he,
        }),
      ],
    })
  );
}
var ie = "",
  ae = [
    {
      value: `maya`,
      label: `Maya Chen`,
      hint: `Product Designer`,
      avatar: !0,
      group: `Design`,
    },
    {
      value: `jonas`,
      label: `Jonas Weber`,
      hint: `Design Lead`,
      avatar: !0,
      group: `Design`,
    },
    {
      value: `priya`,
      label: `Priya Raman`,
      hint: `Brand Designer`,
      avatar: !0,
      group: `Design`,
    },
    {
      value: `sara`,
      label: `Sara Okafor`,
      hint: `Staff Engineer`,
      avatar: !0,
      group: `Engineering`,
    },
    {
      value: `leo`,
      label: `Leo Martins`,
      hint: `Frontend`,
      avatar: !0,
      group: `Engineering`,
    },
    {
      value: `nina`,
      label: `Nina Petrova`,
      hint: `Backend`,
      avatar: !0,
      group: `Engineering`,
    },
    {
      value: `tom`,
      label: `Tom Becker`,
      hint: `iOS`,
      avatar: !0,
      group: `Engineering`,
    },
    {
      value: `elif`,
      label: `Elif Yilmaz`,
      hint: `Head of Product`,
      avatar: !0,
      group: `Product`,
    },
    {
      value: `daniel`,
      label: `Daniel Kim`,
      hint: `Product Manager`,
      avatar: !0,
      group: `Product`,
    },
    {
      value: `lucas`,
      label: `Lucas Moreau`,
      hint: `Product Analyst`,
      avatar: !0,
      group: `Product`,
    },
  ];
function m() {
  return (0, r.jsx)(`div`, {
    className: `combobox-demo`,
    children: (0, r.jsx)(re, {
      label: `Reviewers`,
      options: ae,
      placeholder: `Add reviewers…`,
      creatable: !0,
      createLabel: (e) => `Invite “${e}”`,
      defaultOpen: !0,
    }),
  });
}
export const ComboboxDemo = m;
export default ComboboxDemo;
