// @ts-nocheck
"use client";
// Reconstructed from the public affectUI demo bundle for data-table.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

const n = React,
  r = JSXRuntime,
  i = (e) =>
    typeof e == `string`
      ? e
      : typeof e == `number` && Number.isFinite(e)
        ? String(e)
        : ``,
  a = new Intl.NumberFormat(`en-US`, { maximumFractionDigits: 2 }),
  o = new Intl.NumberFormat(`en-US`, { maximumFractionDigits: 0 }),
  s = new Intl.NumberFormat(`en-US`, { maximumFractionDigits: 10 }),
  c = (e) => e.replace(/^-/, `−`),
  l = (e) => c((Math.abs(e) >= 1e3 ? o : a).format(e)),
  u = (e) => String.fromCharCode(65 + (e % 26)),
  d = () =>
    typeof navigator < `u` && /Mac|iPhone|iPad/.test(navigator.platform);
function f(e, t) {
  let n = e.trim();
  if (t.type !== `number`) return n;
  if (n === ``) return ``;
  let r = n.replace(/\u2212/g, `-`),
    i = Number(r.replace(/[^\d.,-]/g, ``).replace(/,/g, ``));
  return Number.isFinite(i) ? i : n;
}
var p = {};
function m({
  title: e,
  icon: t,
  columns: a,
  rows: o,
  tagTones: s = p,
  editable: c = !0,
  onRowsChange: m,
  onSelectionChange: g,
  className: _,
}) {
  let [v, b] = (0, n.useState)(o),
    S = (0, n.useRef)({ past: [], future: [] }),
    [C, w] = (0, n.useState)(new Set()),
    [T, E] = (0, n.useState)(null),
    [D, oe] = (0, n.useState)(null),
    [O, se] = (0, n.useState)(null),
    k = (0, n.useRef)({ active: null, anchor: null }),
    A = (e) => {
      ((k.current.active = e), oe(e));
    },
    j = (e) => {
      ((k.current.anchor = e), se(e));
    },
    [M, N] = (0, n.useState)(null),
    [P, F] = (0, n.useState)(!1),
    [, I] = (0, n.useState)(0),
    L = (0, n.useRef)(null),
    ce = ie(L),
    R = (0, n.useRef)(0),
    z = (0, n.useMemo)(() => {
      if (!T) return v;
      let e = a.find((e) => e.key === T.key),
        t = T.dir === `asc` ? 1 : -1;
      return [...v].sort((n, r) => {
        let a = n[T.key],
          o = r[T.key];
        return i(a) === ``
          ? 1
          : i(o) === ``
            ? -1
            : e?.type === `number`
              ? (Number(a) - Number(o)) * t
              : i(a).localeCompare(i(o), void 0, { numeric: !0 }) * t;
      });
    }, [v, T, a]),
    B = (e) => c && a[e]?.editable !== !1,
    V = (e) => {
      (S.current.past.push(v),
        S.current.past.length > 100 && S.current.past.shift(),
        (S.current.future = []),
        b(e),
        m?.(e));
    },
    H = () => {
      let e = S.current.past.pop();
      e && (S.current.future.push(v), b(e), m?.(e));
    },
    U = () => {
      let e = S.current.future.pop();
      e && (S.current.past.push(v), b(e), m?.(e));
    },
    W = (0, n.useMemo)(() => {
      if (!D) return null;
      let e = O ?? D;
      return {
        r1: Math.min(e.r, D.r),
        r2: Math.max(e.r, D.r),
        c1: Math.min(e.c, D.c),
        c2: Math.max(e.c, D.c),
      };
    }, [D, O]),
    G = (e, t) => {
      let n = new Map();
      (t.forEach((t, r) =>
        t.forEach((t, i) => {
          let o = z[e.r + r],
            s = e.c + i,
            c = a[s];
          o && c && B(s) && n.set(o.id, { ...n.get(o.id), [c.key]: f(t, c) });
        }),
      ),
        n.size &&
          V(v.map((e) => (n.has(e.id) ? { ...e, ...n.get(e.id) } : e))));
    },
    K = (e, t = !1) => {
      let n = Math.max(0, Math.min(z.length - 1, e.r)),
        r = Math.max(0, Math.min(a.length - 1, e.c));
      (t ? k.current.anchor || j(k.current.active ?? { r: n, c: r }) : j(null),
        A({ r: n, c: r }));
    },
    q = (e, t) => {
      B(e.c) && z[e.r] && N({ cell: e, value: t ?? i(z[e.r][a[e.c].key]) });
    },
    J = (e, t, n) => {
      if (M && e) {
        let e = n ?? M.value;
        e !== i(z[M.cell.r]?.[a[M.cell.c].key]) && G(M.cell, [[e]]);
      }
      (N(null),
        t && K(t),
        requestAnimationFrame(() => L.current?.focus({ preventScroll: !0 })));
    };
  ((0, n.useEffect)(() => {
    D &&
      L.current
        ?.querySelector(`[data-cell="${D.r}-${D.c}"]`)
        ?.scrollIntoView({ block: `nearest`, inline: `nearest` });
  }, [D]),
    (0, n.useEffect)(() => {
      if (!P) return;
      let e = () => F(!1);
      return (
        window.addEventListener(`pointerup`, e),
        () => window.removeEventListener(`pointerup`, e)
      );
    }, [P]));
  let le = (e) => {
      if (M) return;
      let t = d() ? e.metaKey : e.ctrlKey;
      if (t && e.key.toLowerCase() === `z`)
        return (e.preventDefault(), e.shiftKey ? U() : H());
      if (t && e.key.toLowerCase() === `y`) return (e.preventDefault(), U());
      if (t && e.key.toLowerCase() === `a`) {
        (e.preventDefault(),
          j({ r: 0, c: 0 }),
          A({ r: z.length - 1, c: a.length - 1 }));
        return;
      }
      let n = k.current.active;
      if (!n) {
        (e.key.startsWith(`Arrow`) || e.key === `Enter`) &&
          (e.preventDefault(), K({ r: 0, c: 0 }));
        return;
      }
      let { r, c: i } = n,
        o = t,
        s = {
          ArrowUp: { r: o ? 0 : r - 1, c: i },
          ArrowDown: { r: o ? z.length - 1 : r + 1, c: i },
          ArrowLeft: { r, c: o ? 0 : i - 1 },
          ArrowRight: { r, c: o ? a.length - 1 : i + 1 },
          Home: { r: t ? 0 : r, c: 0 },
          End: { r: t ? z.length - 1 : r, c: a.length - 1 },
        };
      if (s[e.key]) return (e.preventDefault(), K(s[e.key], e.shiftKey));
      if (e.key === `Tab`)
        return (e.preventDefault(), K({ r, c: i + (e.shiftKey ? -1 : 1) }));
      if (e.key === `Enter` || e.key === `F2`)
        return (e.preventDefault(), q(n));
      if (e.key === `Escape`) return j(null);
      if ((e.key === `Delete` || e.key === `Backspace`) && W) {
        e.preventDefault();
        let t = Array.from({ length: W.r2 - W.r1 + 1 }, () =>
          Array.from({ length: W.c2 - W.c1 + 1 }, () => ``),
        );
        return G({ r: W.r1, c: W.c1 }, t);
      }
      e.key.length === 1 &&
        !t &&
        !e.altKey &&
        a[i].type !== `tag` &&
        (e.preventDefault(), q(n, e.key));
    },
    ue = () =>
      W
        ? z.slice(W.r1, W.r2 + 1).map((e) =>
            a
              .slice(W.c1, W.c2 + 1)
              .map((t) => i(e[t.key]).replace(/[\t\n]/g, ` `))
              .join(`	`),
          ).join(`
`)
        : ``,
    Y = (e) => {
      !M &&
        W &&
        (e.preventDefault(), e.clipboardData.setData(`text/plain`, ue()));
    },
    de = (e) => {
      if (M || !W) return;
      Y(e);
      let t = Array.from({ length: W.r2 - W.r1 + 1 }, () =>
        Array.from({ length: W.c2 - W.c1 + 1 }, () => ``),
      );
      G({ r: W.r1, c: W.c1 }, t);
    },
    fe = (e) => {
      if (M || !D) return;
      e.preventDefault();
      let t = e.clipboardData
        .getData(`text/plain`)
        .replace(/\r/g, ``)
        .replace(/\n$/, ``);
      if (!t) return;
      let n = t
        .split(
          `
`,
        )
        .map((e) => e.split(`	`));
      if (n.length === 1 && n[0].length === 1 && W) {
        let e = Array.from({ length: W.r2 - W.r1 + 1 }, () =>
          Array.from({ length: W.c2 - W.c1 + 1 }, () => n[0][0]),
        );
        return G({ r: W.r1, c: W.c1 }, e);
      }
      G(W ? { r: W.r1, c: W.c1 } : D, n);
    },
    pe = (e) =>
      E((t) =>
        t?.key === e
          ? t.dir === `asc`
            ? { key: e, dir: `desc` }
            : null
          : { key: e, dir: `asc` },
      ),
    X = (e) => {
      (w(e), g?.(v.filter((t) => e.has(t.id)).map((e) => e.id)));
    },
    Z = z.length > 0 && C.size === z.length,
    me = C.size > 0 && !Z,
    he = () => {
      R.current += 1;
      let e = a.find((e) => e.type === `title`)?.key ?? a[0].key,
        t = { id: `new-${R.current}`, [e]: `` };
      (V([...v, t]), E(null));
      let n = {
        r: v.length,
        c: Math.max(
          0,
          a.findIndex((t) => t.key === e),
        ),
      };
      (A(n), j(null), N({ cell: n, value: `` }));
    },
    ge = () => {
      (V(v.filter((e) => !C.has(e.id))), X(new Set()), A(null), j(null));
    },
    _e = (e) =>
      e.options ?? [...new Set(v.map((t) => i(t[e.key])).filter(Boolean))],
    ve = (() => {
      if (!W || !D) return null;
      if ((W.r2 - W.r1 + 1) * (W.c2 - W.c1 + 1) === 1)
        return `${u(D.c)}${D.r + 1}`;
      let e = 0,
        t = 0,
        n = !1;
      for (let r = W.r1; r <= W.r2; r++)
        for (let o = W.c1; o <= W.c2; o++) {
          let s = z[r]?.[a[o].key];
          (i(s) !== `` && e++,
            a[o].type === `number` &&
              typeof s == `number` &&
              ((n = !0), (t += s)));
        }
      return `${e.toLocaleString(`en-US`)} ${e === 1 ? `value` : `values`}${n ? ` · Sum ${l(t)}` : ``}`;
    })(),
    Q = (0, n.useRef)(null);
  Q.current = {
    down: (e, t, n, r) => {
      r ||
        e.button !== 0 ||
        e.target.closest(`a`) ||
        (e.preventDefault(),
        L.current?.focus({ preventScroll: !0 }),
        M && J(!0),
        K({ r: t, c: n }, e.shiftKey),
        F(!0));
    },
    enter: (e, t) => {
      P && (k.current.anchor || j(k.current.active), A({ r: e, c: t }));
    },
    edit: (e, t) => q({ r: e, c: t }),
    toggle: (e) => {
      let t = new Set(C);
      (t.has(e) ? t.delete(e) : t.add(e), X(t));
    },
    change: (e) => M && N({ cell: M.cell, value: e }),
    done: (e, t, n, r, i) =>
      J(n, r ? { r: e + +(r === `down`), c: t + +(r === `right`) } : void 0, i),
    options: _e,
  };
  let $ = d() ? `⌘` : `Ctrl`;
  return (0, r.jsxs)(r.Fragment, {
    children: [
      (0, r.jsxs)(`section`, {
        className: [`ui-dtc`, _].filter(Boolean).join(` `),
        "aria-label": e,
        children: [
          (0, r.jsxs)(`header`, {
            className: `ui-dtc__head`,
            children: [
              t &&
                (0, r.jsx)(`span`, {
                  className: `ui-dtc__title-icon`,
                  children: t,
                }),
              (0, r.jsx)(`h3`, {
                className: `ui-dtc__title`,
                title: e,
                children: e,
              }),
              c &&
                (0, r.jsxs)(`div`, {
                  className: `ui-dtc__tools`,
                  children: [
                    (0, r.jsx)(`button`, {
                      type: `button`,
                      className: `ui-dtc__tool`,
                      "aria-label": `Undo (${$} Z)`,
                      title: `Undo · ${$} Z`,
                      disabled: !S.current.past.length,
                      onClick: () => {
                        (H(), I((e) => e + 1));
                      },
                      children: (0, r.jsx)(te, {}),
                    }),
                    (0, r.jsx)(`button`, {
                      type: `button`,
                      className: `ui-dtc__tool`,
                      "aria-label": `Redo (${$} Shift Z)`,
                      title: `Redo · ${$} ⇧ Z`,
                      disabled: !S.current.future.length,
                      onClick: () => {
                        (U(), I((e) => e + 1));
                      },
                      children: (0, r.jsx)(ne, {}),
                    }),
                  ],
                }),
            ],
          }),
          (0, r.jsx)(`div`, {
            className: `ui-dtc__body`,
            children: (0, r.jsx)(`div`, {
              className: `ui-dtc__morph`,
              ref: ce,
              children: (0, r.jsxs)(`div`, {
                ref: L,
                className: `ui-dtc__scroll`,
                role: `grid`,
                "aria-label": e,
                "aria-rowcount": z.length + 1,
                "aria-multiselectable": `true`,
                tabIndex: 0,
                onKeyDown: le,
                onCopy: Y,
                onCut: de,
                onPaste: fe,
                "data-dragging": P || void 0,
                children: [
                  (0, r.jsxs)(`table`, {
                    className: `ui-dtc__table`,
                    role: `presentation`,
                    children: [
                      (0, r.jsxs)(`colgroup`, {
                        children: [
                          (0, r.jsx)(`col`, { style: { width: 40 } }),
                          a.map((e) =>
                            (0, r.jsx)(
                              `col`,
                              { style: e.width ? { width: e.width } : void 0 },
                              e.key,
                            ),
                          ),
                        ],
                      }),
                      (0, r.jsx)(`thead`, {
                        children: (0, r.jsxs)(`tr`, {
                          role: `row`,
                          children: [
                            (0, r.jsx)(`th`, {
                              className: `ui-dtc__select`,
                              role: `columnheader`,
                              children: (0, r.jsx)(y, {
                                checked: Z,
                                mixed: me,
                                label: `Select all rows`,
                                onChange: () =>
                                  X(
                                    Z ? new Set() : new Set(z.map((e) => e.id)),
                                  ),
                              }),
                            }),
                            a.map((e, t) => {
                              let n = T?.key === e.key ? T.dir : null;
                              return (0, r.jsx)(
                                `th`,
                                {
                                  role: `columnheader`,
                                  "aria-sort":
                                    n === `asc`
                                      ? `ascending`
                                      : n === `desc`
                                        ? `descending`
                                        : `none`,
                                  "data-type": e.type,
                                  "data-col-active":
                                    (W && t >= W.c1 && t <= W.c2) || void 0,
                                  children: (0, r.jsxs)(`button`, {
                                    type: `button`,
                                    className: `ui-dtc__th`,
                                    onClick: () => pe(e.key),
                                    children: [
                                      e.icon &&
                                        (0, r.jsx)(`span`, {
                                          className: `ui-dtc__col-icon`,
                                          children: e.icon,
                                        }),
                                      (0, r.jsx)(`span`, {
                                        className: `ui-dtc__th-label`,
                                        title: e.label,
                                        children: e.label,
                                      }),
                                      (0, r.jsx)(`span`, {
                                        className: `ui-dtc__sort`,
                                        "data-dir": n ?? void 0,
                                        "aria-hidden": `true`,
                                        children: (0, r.jsx)(re, {}),
                                      }),
                                    ],
                                  }),
                                },
                                e.key,
                              );
                            }),
                          ],
                        }),
                      }),
                      (0, r.jsx)(`tbody`, {
                        children: z.map((e, t) => {
                          let n = !!W && t >= W.r1 && t <= W.r2,
                            i = M?.cell.r === t;
                          return (0, r.jsx)(
                            h,
                            {
                              row: e,
                              r: t,
                              columns: a,
                              tones: s,
                              editable: c,
                              checked: C.has(e.id),
                              activeC: D?.r === t ? D.c : -1,
                              c1: n ? W.c1 : -1,
                              c2: n ? W.c2 : -1,
                              editC: i ? M.cell.c : -1,
                              editValue: i ? M.value : ``,
                              api: Q,
                            },
                            e.id,
                          );
                        }),
                      }),
                    ],
                  }),
                  z.length === 0 &&
                    (0, r.jsx)(`p`, {
                      className: `ui-dtc__empty`,
                      children: `No rows yet`,
                    }),
                ],
              }),
            }),
          }),
          (0, r.jsxs)(`footer`, {
            className: `ui-dtc__foot`,
            children: [
              C.size > 0
                ? (0, r.jsxs)(`div`, {
                    className: `ui-dtc__bulk`,
                    role: `status`,
                    children: [
                      (0, r.jsxs)(`span`, {
                        children: [C.size.toLocaleString(`en-US`), ` selected`],
                      }),
                      c &&
                        (0, r.jsxs)(`button`, {
                          type: `button`,
                          className: `ui-dtc__add ui-dtc__add--danger`,
                          onClick: ge,
                          children: [(0, r.jsx)(ee, {}), `Delete`],
                        }),
                      (0, r.jsx)(`button`, {
                        type: `button`,
                        className: `ui-dtc__add`,
                        onClick: () => X(new Set()),
                        children: `Clear`,
                      }),
                    ],
                  })
                : c
                  ? (0, r.jsxs)(`button`, {
                      type: `button`,
                      className: `ui-dtc__add`,
                      onClick: he,
                      children: [(0, r.jsx)(x, {}), `Add row`],
                    })
                  : (0, r.jsx)(`span`, {}),
              (0, r.jsx)(`span`, {
                className: `ui-dtc__summary`,
                "aria-live": `polite`,
                children: ve ?? (c ? `Double-click a cell to edit` : ``),
              }),
            ],
          }),
        ],
      }),
    ],
  });
}
var h = (0, n.memo)(function ({
  row: e,
  r: t,
  columns: n,
  tones: a,
  editable: o,
  checked: s,
  activeC: c,
  c1: l,
  c2: u,
  editC: d,
  editValue: f,
  api: p,
}) {
  let m = n.find((e) => e.type === `title`)?.key ?? n[0].key;
  return (0, r.jsxs)(`tr`, {
    role: `row`,
    "data-selected": s || void 0,
    children: [
      (0, r.jsx)(`td`, {
        className: `ui-dtc__select`,
        role: `gridcell`,
        children: (0, r.jsx)(y, {
          checked: s,
          label: `Select ${i(e[m]) || `row`}`,
          onChange: () => p.current.toggle(e.id),
        }),
      }),
      n.map((n, i) => {
        let s = c === i,
          m = d === i,
          h = i >= l && i <= u;
        return (0, r.jsx)(
          `td`,
          {
            role: `gridcell`,
            "data-cell": `${t}-${i}`,
            "data-type": n.type,
            "data-active": s || void 0,
            "data-in-range": (h && !s) || void 0,
            "data-editing": m || void 0,
            "aria-selected": h,
            "aria-readonly": !(o && n.editable !== !1) || void 0,
            onPointerDown: (e) => p.current.down(e, t, i, m),
            onPointerEnter: () => p.current.enter(t, i),
            onDoubleClick: () => p.current.edit(t, i),
            children: m
              ? (0, r.jsx)(_, {
                  column: n,
                  value: f,
                  options: n.type === `tag` ? p.current.options(n) : void 0,
                  tones: a,
                  onChange: (e) => p.current.change(e),
                  onDone: (e, n, r) => p.current.done(t, i, e, n, r),
                })
              : (0, r.jsx)(g, { column: n, row: e, tone: a }),
          },
          n.key,
        );
      }),
    ],
  });
});
function g({ column: e, row: t, tone: n }) {
  let a = t[e.key];
  if (e.type === `title`)
    return (0, r.jsxs)(`span`, {
      className: `ui-dtc__name`,
      children: [
        t.logo
          ? (0, r.jsx)(`span`, { className: `ui-dtc__logo`, children: t.logo })
          : (0, r.jsx)(`span`, {
              className: `ui-dtc__logo ui-dtc__logo--empty`,
            }),
        (0, r.jsx)(`span`, {
          className: `ui-dtc__name-text`,
          "data-empty": i(a) === `` || void 0,
          dir: `auto`,
          title: i(a) || void 0,
          children: i(a) || `Untitled`,
        }),
      ],
    });
  if (i(a) === ``) return null;
  if (e.type === `tag`)
    return (0, r.jsx)(`span`, {
      className: `ui-dtc__tag`,
      "data-tone": n[i(a)] ?? `blue`,
      dir: `auto`,
      title: i(a),
      children: a,
    });
  if (e.type === `link`) {
    let e = /^https?:\/\//.test(i(a)) ? i(a) : `https://${i(a)}`;
    return (0, r.jsx)(`a`, {
      className: `ui-dtc__link`,
      href: e,
      target: `_blank`,
      rel: `noreferrer`,
      tabIndex: -1,
      title: e,
      children: i(a).replace(/^https?:\/\//, ``),
    });
  }
  if (e.type === `number` && typeof a == `number`) {
    let t;
    try {
      t = e.format ? String(e.format(a)) : l(a);
    } catch {
      t = l(a);
    }
    return (0, r.jsx)(`span`, {
      className: `ui-dtc__text`,
      title: c(s.format(a)),
      children: t,
    });
  }
  return (0, r.jsx)(`span`, {
    className: `ui-dtc__text`,
    dir: `auto`,
    title: i(a) || void 0,
    children: a,
  });
}
function _({
  column: e,
  value: t,
  options: i,
  tones: a = {},
  onChange: o,
  onDone: s,
}) {
  let c = (0, n.useRef)(null);
  return (
    (0, n.useEffect)(() => {
      let e = c.current;
      if (!e) return;
      e.focus();
      let t = e.value.length;
      e.setSelectionRange(t, t);
    }, []),
    i
      ? (0, r.jsx)(v, {
          label: e.label,
          value: t,
          options: i,
          tones: a,
          onChange: o,
          onDone: s,
        })
      : (0, r.jsx)(`input`, {
          ref: c,
          className: `ui-dtc__input`,
          value: t,
          inputMode: e.type === `number` ? `decimal` : void 0,
          "aria-label": e.label,
          onChange: (e) => o(e.target.value),
          onBlur: () => s(!0),
          onKeyDown: (e) => {
            e.key === `Enter`
              ? (e.preventDefault(), s(!0, `down`))
              : e.key === `Tab`
                ? (e.preventDefault(), s(!0, `right`))
                : e.key === `Escape` && (e.preventDefault(), s(!1));
          },
        })
  );
}
function v({
  label: e,
  value: t,
  options: i,
  tones: a,
  onChange: o,
  onDone: s,
}) {
  let c = (0, n.useRef)(null),
    l = (0, n.useRef)(null),
    u = (0, n.useRef)(null),
    [d, f] = (0, n.useState)(null);
  return (
    (0, n.useLayoutEffect)(() => {
      let e = () => {
        let e = c.current?.closest(`td`),
          t = l.current;
        if (!e || !t) return;
        let n = e.getBoundingClientRect(),
          r = t.offsetHeight,
          i =
            window.innerHeight - n.top - 4 >= r + 8
              ? n.top + 4
              : Math.max(8, n.bottom - 4 - r),
          a = u.current?.getBoundingClientRect() ?? { left: 0, top: 0 };
        f({
          left: n.left + 6 - a.left,
          top: i - a.top,
          width: Math.max(n.width - 12, 160),
        });
      };
      return (
        e(),
        window.addEventListener(`scroll`, e, !0),
        window.addEventListener(`resize`, e),
        () => {
          (window.removeEventListener(`scroll`, e, !0),
            window.removeEventListener(`resize`, e));
        }
      );
    }, []),
    (0, n.useEffect)(() => {
      let e = (e) => {
        l.current?.contains(e.target) || s(!1);
      };
      return (
        window.addEventListener(`pointerdown`, e, !0),
        () => window.removeEventListener(`pointerdown`, e, !0)
      );
    }, [s]),
    (0, r.jsxs)(`span`, {
      ref: c,
      className: `ui-dtc__picker-anchor`,
      children: [
        (0, r.jsx)(`span`, {
          ref: u,
          className: `ui-dtc__picker-origin`,
          "aria-hidden": `true`,
        }),
        (0, r.jsx)(`div`, {
          ref: l,
          className: `ui-dtc__picker`,
          role: `listbox`,
          "aria-label": e,
          style: d
            ? { left: d.left, top: d.top, minWidth: d.width }
            : { visibility: `hidden` },
          children: i.map((e) =>
            (0, r.jsxs)(
              `button`,
              {
                type: `button`,
                role: `option`,
                "aria-selected": e === t,
                className: `ui-dtc__option`,
                autoFocus: e === t || (!t && e === i[0]),
                onPointerDown: (e) => e.stopPropagation(),
                onClick: () => {
                  (o(e), s(!0, void 0, e));
                },
                onKeyDown: (e) => {
                  e.key === `Escape` && s(!1);
                  let t = [
                      ...(e.currentTarget.parentElement?.querySelectorAll(
                        `button`,
                      ) ?? []),
                    ],
                    n = t.indexOf(e.currentTarget);
                  (e.key === `ArrowDown` &&
                    t[Math.min(t.length - 1, n + 1)]?.focus(),
                    e.key === `ArrowUp` && t[Math.max(0, n - 1)]?.focus(),
                    e.key.startsWith(`Arrow`) && e.preventDefault());
                },
                children: [
                  (0, r.jsx)(`span`, {
                    className: `ui-dtc__tag`,
                    "data-tone": a[e] ?? `blue`,
                    children: e,
                  }),
                  (0, r.jsx)(`svg`, {
                    viewBox: `0 0 16 16`,
                    className: `ui-dtc__option-check`,
                    "aria-hidden": `true`,
                    children: (0, r.jsx)(`path`, {
                      d: `m4 8.25 2.6 2.6L12 5.25`,
                    }),
                  }),
                ],
              },
              e,
            ),
          ),
        }),
      ],
    })
  );
}
function y({ checked: e, mixed: t, label: n, onChange: i }) {
  return (0, r.jsx)(`button`, {
    type: `button`,
    role: `checkbox`,
    "aria-checked": t ? `mixed` : e,
    "aria-label": n,
    className: `ui-dtc__check`,
    onPointerDown: (e) => e.stopPropagation(),
    onClick: i,
    children: (0, r.jsx)(`svg`, {
      viewBox: `0 0 16 16`,
      "aria-hidden": `true`,
      children: t
        ? (0, r.jsx)(`path`, { d: `M5 8h6` })
        : (0, r.jsx)(`path`, { d: `m4.5 8.25 2.25 2.25L11.5 5.75` }),
    }),
  });
}
var b = (e, t = 16) =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 16 16`,
      width: t,
      height: t,
      fill: `none`,
      stroke: `currentColor`,
      strokeWidth: `1.1`,
      strokeLinecap: `round`,
      strokeLinejoin: `round`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, { d: e }),
    }),
  x = () => b(`M8 3.5v9M3.5 8h9`),
  ee = () => b(`M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5`),
  te = () => b(`M5.5 3.5 2.5 6.5l3 3M2.5 6.5h7a3.5 3.5 0 0 1 0 7H7`),
  ne = () => b(`m10.5 3.5 3 3-3 3M13.5 6.5h-7a3.5 3.5 0 0 0 0 7H9`),
  re = () => b(`M8 3.5v9M5 9.5l3 3 3-3`, 12),
  S = (e) => b(e, 14),
  C = () => S(`M3 4h10M3 7h10M3 10h10M3 13h6`),
  w = () => S(`M3 3h4v4H3zM9 3h4v4H9zM3 9h4v4H3zM9 9h4v4H9z`),
  T = () =>
    S(
      `M6.5 9.5l3-3M7.25 4.75l1-1a2.5 2.5 0 0 1 3.5 3.5l-1 1M8.75 11.25l-1 1a2.5 2.5 0 0 1-3.5-3.5l1-1`,
    ),
  E = () => S(`M3 4.5h10v9H3zM3 7.5h10M6 2.5v3M10 2.5v3`);
function ie(e) {
  let t = (0, n.useRef)(null);
  return (
    (0, n.useLayoutEffect)(() => {
      let n = t.current,
        r = e.current;
      if (!n || !r) return;
      let i = () => {
        n.style.height = `${r.offsetHeight}px`;
      };
      i();
      let a = new ResizeObserver(i);
      a.observe(r);
      let o = requestAnimationFrame(() => n.setAttribute(`data-smooth`, ``));
      return () => {
        (a.disconnect(), cancelAnimationFrame(o));
      };
    }, [e]),
    t
  );
}
var ae = "";
export { C as a, w as i, E as n, T as r, m as t };
export default m;
