// @ts-nocheck
"use client";
// Reconstructed from the public upstream demo bundle for decision-table.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

const n = React,
  r = JSXRuntime,
  i = { U: `Unique`, F: `First`, P: `Priority`, A: `Any`, C: `Collect` },
  a = (e) => e.trim().replace(/^"(.*)"$/, `$1`),
  o = (e) =>
    typeof e == `number`
      ? e
      : typeof e == `string` && e.trim() !== ``
        ? Number(e)
        : NaN;
function s(e, t) {
  let n = (e ?? `-`).trim();
  if (n === `` || n === `-`) return !0;
  if (t == null || t === ``) return null;
  let r = /^not\s*\((.*)\)$/i.exec(n);
  if (r) {
    let e = s(r[1], t);
    return e === null ? null : !e;
  }
  let i = c(n);
  if (i.length > 1) {
    let e = i.map((e) => s(e, t));
    return e.some((e) => e === !0)
      ? !0
      : e.every((e) => e === null)
        ? null
        : !1;
  }
  let l =
    /^([[\]()])\s*(-?[\d.]+(?:e[+-]?\d+)?)\s*\.\.\s*(-?[\d.]+(?:e[+-]?\d+)?)\s*([[\]()])$/i.exec(
      n,
    );
  if (l) {
    let e = o(t),
      n = Number(l[2]),
      r = Number(l[3]);
    if (!Number.isFinite(e) || !Number.isFinite(n) || !Number.isFinite(r))
      return null;
    let i = l[1] === `[` ? e >= n : e > n,
      a = l[4] === `]` ? e <= r : e < r;
    return i && a;
  }
  let u = /^(<=|>=|<|>|=|!=)\s*(.+)$/.exec(n);
  if (u) {
    let e = u[2].trim();
    if (/^-?[\d.]+(?:e[+-]?\d+)?$/i.test(e)) {
      let n = o(t),
        r = Number(e);
      if (!Number.isFinite(n)) return null;
      switch (u[1]) {
        case `<`:
          return n < r;
        case `<=`:
          return n <= r;
        case `>`:
          return n > r;
        case `>=`:
          return n >= r;
        case `=`:
          return n === r;
        default:
          return n !== r;
      }
    }
    let n = a(e).toLowerCase(),
      r = String(t).toLowerCase();
    return u[1] === `=` ? r === n : u[1] === `!=` ? r !== n : null;
  }
  if (/^-?[\d.]+(?:e[+-]?\d+)?$/i.test(n)) {
    let e = o(t);
    return Number.isFinite(e) ? e === Number(n) : null;
  }
  return /^(true|false)$/i.test(n)
    ? String(t).toLowerCase() === n.toLowerCase()
    : String(t).toLowerCase() === a(n).toLowerCase();
}
function c(e) {
  let t = [],
    n = 0,
    r = !1,
    i = ``;
  for (let a of e)
    (a === `"` && (r = !r),
      !r && (a === `[` || a === `(`) && n++,
      !r && (a === `]` || a === `)`) && n--,
      a === `,` && !r && n <= 0 ? (t.push(i), (i = ``)) : (i += a));
  return (t.push(i), t.map((e) => e.trim()).filter(Boolean));
}
function l({ text: e }) {
  let t = (e ?? `-`).trim();
  if (t === `` || t === `-`)
    return (0, r.jsx)(`span`, { className: `ui-dmnc__any`, children: `–` });
  let n = c(t);
  return n.length > 1 && n.every((e) => /^".*"$/.test(e))
    ? (0, r.jsx)(`span`, {
        className: `ui-dmnc__chips`,
        children: n.map((e, t) =>
          (0, r.jsx)(
            `span`,
            { className: `ui-dmnc__str`, dir: `auto`, children: a(e) },
            t,
          ),
        ),
      })
    : /^".*"$/.test(t)
      ? (0, r.jsx)(`span`, {
          className: `ui-dmnc__str`,
          dir: `auto`,
          children: a(t),
        })
      : (0, r.jsx)(`span`, {
          className: `ui-dmnc__expr`,
          dir: `ltr`,
          children: t
            .replace(/<=/g, `≤`)
            .replace(/>=/g, `≥`)
            .replace(/!=/g, `≠`),
        });
}
var u = [0, 120, 240, 120, 240, 360, 240, 360, 480],
  d = (e) => {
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
  };
function ee({ id: e, busy: t }) {
  return (0, r.jsx)(`span`, {
    className: `ui-dmnc__mark`,
    "data-busy": t ? `` : void 0,
    "aria-hidden": `true`,
    children: d(e).map((e, t) =>
      (0, r.jsx)(
        `i`,
        { "data-on": e ? `` : void 0, style: { animationDelay: `${u[t]}ms` } },
        t,
      ),
    ),
  });
}
var f = () =>
    (0, r.jsx)(`svg`, {
      width: `10`,
      height: `10`,
      viewBox: `0 0 24 24`,
      fill: `none`,
      stroke: `currentColor`,
      strokeWidth: `3`,
      strokeLinecap: `round`,
      strokeLinejoin: `round`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, { d: `M5 13l4 4L19 7` }),
    }),
  p = () =>
    (0, r.jsx)(`svg`, {
      width: `9`,
      height: `9`,
      viewBox: `0 0 24 24`,
      fill: `none`,
      stroke: `currentColor`,
      strokeWidth: `3`,
      strokeLinecap: `round`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, { d: `M18 6L6 18M6 6l12 12` }),
    });
function m({ r: e, small: t }) {
  let [i, a] = (0, n.useState)(!1),
    o = Array.from(String(e.name || `?`).trim())[0]?.toUpperCase() || `?`;
  return (0, r.jsx)(`span`, {
    className: `ui-dmnc__face`,
    "data-small": t ? `` : void 0,
    "aria-hidden": `true`,
    children:
      e.photo && !i
        ? (0, r.jsx)(`img`, { src: e.photo, alt: ``, onError: () => a(!0) })
        : (0, r.jsx)(`span`, { children: o }),
  });
}
function h({ cell: e }) {
  return e == null || e === ``
    ? (0, r.jsx)(`span`, { className: `ui-dmnc__any`, children: `–` })
    : typeof e == `string`
      ? (0, r.jsx)(`span`, {
          className: `ui-dmnc__out-text`,
          dir: `auto`,
          children: e,
        })
      : (0, r.jsxs)(`span`, {
          className: `ui-dmnc__out`,
          "data-tone": e.tone,
          children: [
            e.logo
              ? (0, r.jsx)(`span`, {
                  className: `ui-dmnc__logo`,
                  children: e.logo,
                })
              : null,
            (0, r.jsx)(`span`, { dir: `auto`, children: e.text }),
          ],
        });
}
var te = () =>
    typeof window < `u` &&
    !!window.matchMedia?.(`(prefers-reduced-motion: reduce)`).matches,
  g = (e, t) => {
    if (t == null || t === `` || (typeof t == `number` && !Number.isFinite(t)))
      return `–`;
    try {
      return e?.format ? e.format(t) : String(t);
    } catch {
      return String(t);
    }
  };
function _({
  name: e,
  inputs: t,
  outputs: a,
  rules: o,
  hitPolicy: c = `F`,
  request: u,
  agent: d = { id: `decide`, name: `Agent` },
  version: _,
  history: v,
  onPick: y,
  onDecide: b,
  pace: x = 420,
  rows: S = 8,
  className: C,
}) {
  let w = (e) => {
      let t = new Set();
      return (Array.isArray(e) ? e : []).filter(
        (e) => e && typeof e.id == `string` && !t.has(e.id) && !!t.add(e.id),
      );
    },
    T = w(t),
    E = w(a),
    D = w(o),
    O = i[c] ? c : `F`,
    k = D.some((e) => e.note),
    A = D.map((e) => T.map((t) => s(e.when?.[t.id], u?.values?.[t.id]))),
    j = A.map((e) => e.every((e) => e === !0)),
    M = j.indexOf(!0),
    N = u
      ? O === `F`
        ? M >= 0
          ? [M]
          : []
        : j.flatMap((e, t) => (e ? [t] : []))
      : [],
    P = O === `F` && M >= 0 ? M : D.length - 1,
    [F, I] = (0, n.useState)(-1),
    [L, R] = (0, n.useState)(-1),
    [z, B] = (0, n.useState)(!1),
    re = (0, n.useRef)(null),
    ie = u ? u.id : ``,
    V = Number.isFinite(x) ? Math.min(4e3, Math.max(120, x)) : 420;
  ((0, n.useEffect)(() => {
    if ((B(!1), !u || !D.length)) {
      (I(-1), R(-1), u && B(!0));
      return;
    }
    if (te()) {
      (I(P), R(T.length), B(!0));
      return;
    }
    let e = Math.max(1, T.length),
      t = Math.min(110, (V * 0.7) / e),
      n = [],
      r = 260;
    for (let i = 0; i <= P; i++) {
      for (let a = 0; a <= e; a++) {
        if (
          (n.push(
            window.setTimeout(() => {
              (I(i), R(a));
            }, r),
          ),
          a < T.length && A[i]?.[a] !== !0)
        ) {
          ((r += t), n.push(window.setTimeout(() => R(e), r)));
          break;
        }
        r += t;
      }
      r += V - t * e * 0.5;
    }
    return (
      n.push(window.setTimeout(() => B(!0), r)),
      () => n.forEach((e) => window.clearTimeout(e))
    );
  }, [ie, D.length, T.length, O, V]),
    (0, n.useEffect)(() => {
      z &&
        u &&
        re.current !== u.id &&
        ((re.current = u.id), b?.(N.map((e) => D[e].id)));
    }, [z]));
  let H = !!u && !z,
    ae = (e) =>
      u
        ? z
          ? N.includes(e)
            ? `hit`
            : e <= P
              ? `miss`
              : `skip`
          : e < F
            ? j[e] && O !== `F`
              ? `hit`
              : `miss`
            : e === F
              ? `now`
              : `wait`
        : `idle`,
    U = A.map((e) => {
      let t = e.findIndex((e) => e !== !0);
      return t < 0 ? T.length : t + 1;
    }),
    oe = (e) =>
      !u || (z && e > P)
        ? 0
        : z || e < F
          ? U[e]
          : e === F
            ? Math.min(L, U[e])
            : 0,
    W = H && L >= 0 && L < T.length ? T[L]?.id : void 0,
    [G, K] = (0, n.useState)(0),
    [q, J] = (0, n.useState)(null),
    Y = q,
    X = (0, n.useRef)(null),
    se = `ui-dmnc-pop` + (0, n.useId)().replace(/[^a-zA-Z0-9_-]/g, ``),
    ce = (e) => {
      let t = G;
      if (e.key === `ArrowDown`) t = Math.min(D.length - 1, G + 1);
      else if (e.key === `ArrowUp`) t = Math.max(0, G - 1);
      else if (e.key === `Home`) t = 0;
      else if (e.key === `End`) t = D.length - 1;
      else if (e.key === `Enter` || e.key === ` `) {
        (e.preventDefault(), J((e) => (e === G ? null : G)));
        return;
      } else if (e.key === `Escape`) {
        q !== null && (e.stopPropagation(), J(null));
        return;
      } else return;
      (e.preventDefault(),
        K(t),
        q !== null && J(t),
        X.current?.querySelector(`[data-row="${t}"]`)?.focus());
    };
  (0, n.useEffect)(() => {
    if (q === null) return;
    let e = (e) => {
      e.target?.closest?.(`.ui-dmnc__row, .ui-dmnc__pop`) || J(null);
    };
    return (
      document.addEventListener(`pointerdown`, e),
      () => document.removeEventListener(`pointerdown`, e)
    );
  }, [q]);
  let le = (0, n.useRef)(null),
    ue = z ? (N[0] ?? -1) : F;
  (0, n.useEffect)(() => {
    let e = le.current,
      t = e?.querySelector(`[data-row="${ue}"]`);
    if (!e || !t || Y !== null) return;
    let n = t.offsetTop - 46;
    (n < e.scrollTop ||
      t.offsetTop + t.offsetHeight > e.scrollTop + e.clientHeight) &&
      e.scrollTo({
        top: Math.max(0, n - (e.clientHeight - 46) / 2 + t.offsetHeight / 2),
        behavior: te() ? `auto` : `smooth`,
      });
  }, [ue]);
  let de = (0, n.useRef)(null),
    [fe, pe] = (0, n.useState)({ top: 0, left: 0 });
  (0, n.useLayoutEffect)(() => {
    if (Y === null) return;
    let e = de.current,
      t = X.current?.querySelector(`[data-row="${Y}"]`);
    if (!e || !t) return;
    let n = e.getBoundingClientRect(),
      r = e.offsetWidth ? n.width / e.offsetWidth : 1,
      i = t.getBoundingClientRect();
    pe({
      top: (i.bottom - n.top) / r + 6,
      left: Math.max(8, (i.left - n.left) / r + 40),
    });
  }, [Y]);
  let Z = (e) =>
      typeof e == `number` && Number.isFinite(e) && e > 0 ? Math.min(e, 6) : 1,
    me = [
      `34px`,
      ...(T.length
        ? T.map(
            (e) => `minmax(${Math.round(106 * Z(e.width))}px, ${Z(e.width)}fr)`,
          )
        : [`minmax(106px, 1fr)`]),
      ...(E.length
        ? E.map(
            (e) => `minmax(${Math.round(92 * Z(e.width))}px, ${Z(e.width)}fr)`,
          )
        : [`minmax(92px, 1fr)`]),
    ],
    he = {
      "--ui-dmnc-cols": me.concat(k ? [`minmax(120px, 1.1fr)`] : []).join(` `),
      "--ui-dmnc-cols-narrow": me.join(` `),
    },
    Q = z && u ? N.map((e) => D[e]) : [],
    $ = Q[0],
    ge = u
      ? H
        ? `Checking rule ${F + 1} of ${D.length}`
        : O === `U` && Q.length > 1
          ? `Not unique – rules ${Q.map((e) => D.indexOf(e) + 1).join(`, `)} all match`
          : Q.length
            ? `Rule ${Q.map((e) => D.indexOf(e) + 1).join(`, `)} matched`
            : `No rule matched`
      : `Waiting for a request`;
  return (0, r.jsxs)(`section`, {
    ref: de,
    className: [`ui-dmnc`, C].filter(Boolean).join(` `),
    "aria-label": `Decision table: ${e}`,
    "data-state": H ? `checking` : z ? `done` : `idle`,
    children: [
      (0, r.jsxs)(`header`, {
        className: `ui-dmnc__head`,
        children: [
          (0, r.jsx)(ee, { id: d.id, busy: H }),
          (0, r.jsx)(`span`, {
            className: `ui-dmnc__name`,
            dir: `auto`,
            children: e,
          }),
          _
            ? (0, r.jsx)(`span`, { className: `ui-dmnc__ver`, children: _ })
            : null,
          (0, r.jsxs)(`span`, {
            className: `ui-dmnc__meta`,
            children: [D.length, ` `, D.length === 1 ? `rule` : `rules`],
          }),
          (0, r.jsxs)(`span`, {
            className: `ui-dmnc__policy`,
            title: `Hit policy: ${i[O]}`,
            children: [(0, r.jsx)(`b`, { children: O }), i[O]],
          }),
        ],
      }),
      (0, r.jsx)(`div`, {
        className: `ui-dmnc__req`,
        "data-empty": u ? void 0 : ``,
        children: u
          ? (0, r.jsxs)(r.Fragment, {
              children: [
                (0, r.jsxs)(
                  `div`,
                  {
                    className: `ui-dmnc__who`,
                    children: [
                      (0, r.jsx)(m, { r: u }),
                      (0, r.jsxs)(`span`, {
                        className: `ui-dmnc__who-text`,
                        children: [
                          (0, r.jsx)(`b`, {
                            dir: `auto`,
                            children: u.name || `Someone`,
                          }),
                          (0, r.jsxs)(`span`, {
                            children: [
                              u.source
                                ? (0, r.jsxs)(`span`, {
                                    className: `ui-dmnc__src`,
                                    children: [
                                      u.source.logo
                                        ? (0, r.jsx)(`span`, {
                                            className: `ui-dmnc__src-logo`,
                                            children: u.source.logo,
                                          })
                                        : null,
                                      (0, r.jsx)(`span`, {
                                        dir: `auto`,
                                        children: u.source.name,
                                      }),
                                    ],
                                  })
                                : null,
                              u.detail
                                ? (0, r.jsx)(`span`, {
                                    dir: `auto`,
                                    children: u.detail,
                                  })
                                : null,
                            ],
                          }),
                        ],
                      }),
                    ],
                  },
                  u.id,
                ),
                (0, r.jsx)(
                  `div`,
                  {
                    className: `ui-dmnc__vals`,
                    children: T.map((e) =>
                      (0, r.jsxs)(
                        `span`,
                        {
                          className: `ui-dmnc__val`,
                          "data-live": W === e.id ? `` : void 0,
                          children: [
                            (0, r.jsx)(`span`, {
                              dir: `auto`,
                              children: e.label,
                            }),
                            (0, r.jsx)(`b`, {
                              dir: `auto`,
                              children: g(e, u.values?.[e.id]),
                            }),
                          ],
                        },
                        e.id,
                      ),
                    ),
                  },
                  `v${u.id}`,
                ),
              ],
            })
          : (0, r.jsx)(`span`, {
              className: `ui-dmnc__waiting`,
              children: `Waiting for a request…`,
            }),
      }),
      (0, r.jsx)(`div`, {
        ref: le,
        className: `ui-dmnc__frame`,
        style: {
          maxHeight:
            46 + Math.max(2, Math.round(Number.isFinite(S) ? S : 8)) * 44 + 2,
        },
        children: (0, r.jsxs)(`div`, {
          ref: X,
          className: `ui-dmnc__table`,
          role: `table`,
          "aria-label": e,
          style: he,
          onKeyDown: ce,
          children: [
            (0, r.jsxs)(`div`, {
              className: `ui-dmnc__row ui-dmnc__row--head`,
              role: `row`,
              children: [
                (0, r.jsx)(`span`, {
                  className: `ui-dmnc__corner`,
                  role: `columnheader`,
                  "aria-label": `Hit policy ${i[O]}`,
                  children: O,
                }),
                T.map((e, t) =>
                  (0, r.jsxs)(
                    `span`,
                    {
                      className: `ui-dmnc__th`,
                      role: `columnheader`,
                      "data-kind": `in`,
                      "data-first": t === 0 ? `` : void 0,
                      "data-live": W === e.id ? `` : void 0,
                      children: [
                        (0, r.jsx)(`b`, { dir: `auto`, children: e.label }),
                        e.type
                          ? (0, r.jsx)(`span`, { children: e.type })
                          : null,
                      ],
                    },
                    e.id,
                  ),
                ),
                E.map((e, t) =>
                  (0, r.jsx)(
                    `span`,
                    {
                      className: `ui-dmnc__th`,
                      role: `columnheader`,
                      "data-kind": `out`,
                      "data-first": t === 0 ? `` : void 0,
                      children: (0, r.jsx)(`b`, {
                        dir: `auto`,
                        children: e.label,
                      }),
                    },
                    e.id,
                  ),
                ),
                k
                  ? (0, r.jsx)(`span`, {
                      className: `ui-dmnc__th`,
                      role: `columnheader`,
                      "data-kind": `note`,
                      children: (0, r.jsx)(`b`, { children: `Note` }),
                    })
                  : null,
              ],
            }),
            D.map((e, t) => {
              let n = ae(t),
                i = oe(t);
              return (0, r.jsxs)(
                `div`,
                {
                  "data-row": t,
                  className: `ui-dmnc__row`,
                  role: `row`,
                  "data-state": n,
                  "data-open": Y === t ? `` : void 0,
                  tabIndex: t === G ? 0 : -1,
                  "aria-label": `Rule ${t + 1}${n === `hit` ? `, matched` : n === `miss` ? `, did not match` : ``}`,
                  "aria-describedby": Y === t ? se : void 0,
                  onFocus: () => K(t),
                  onClick: () => J((e) => (e === t ? null : t)),
                  children: [
                    (0, r.jsx)(`span`, {
                      className: `ui-dmnc__n`,
                      role: `cell`,
                      children: t + 1,
                    }),
                    T.map((a, o) => {
                      let s = o < i ? A[t]?.[o] : void 0;
                      return (0, r.jsxs)(
                        `span`,
                        {
                          className: `ui-dmnc__td`,
                          role: `cell`,
                          "data-kind": `in`,
                          "data-first": o === 0 ? `` : void 0,
                          "data-res":
                            s === !0
                              ? `yes`
                              : s === !1
                                ? `no`
                                : s === null
                                  ? `unknown`
                                  : void 0,
                          "data-live": n === `now` && o === L ? `` : void 0,
                          children: [
                            (0, r.jsx)(l, { text: e.when?.[a.id] }),
                            s === void 0
                              ? null
                              : (0, r.jsx)(`span`, {
                                  className: `ui-dmnc__res`,
                                  "aria-label":
                                    s === !0
                                      ? `true`
                                      : s === !1
                                        ? `false`
                                        : `unknown`,
                                  children:
                                    s === !0
                                      ? (0, r.jsx)(f, {})
                                      : s === !1
                                        ? (0, r.jsx)(p, {})
                                        : `?`,
                                }),
                          ],
                        },
                        a.id,
                      );
                    }),
                    E.map((t, n) =>
                      (0, r.jsx)(
                        `span`,
                        {
                          className: `ui-dmnc__td`,
                          role: `cell`,
                          "data-kind": `out`,
                          "data-first": n === 0 ? `` : void 0,
                          children: (0, r.jsx)(h, { cell: e.then?.[t.id] }),
                        },
                        t.id,
                      ),
                    ),
                    k
                      ? (0, r.jsx)(`span`, {
                          className: `ui-dmnc__td`,
                          role: `cell`,
                          "data-kind": `note`,
                          children: (0, r.jsx)(`span`, {
                            className: `ui-dmnc__note`,
                            dir: `auto`,
                            children: e.note ?? ``,
                          }),
                        })
                      : null,
                  ],
                },
                e.id,
              );
            }),
          ],
        }),
      }),
      Y !== null && D[Y]
        ? (0, r.jsxs)(`div`, {
            id: se,
            className: `ui-dmnc__pop`,
            role: `tooltip`,
            style: { top: fe.top, left: fe.left },
            children: [
              (0, r.jsxs)(`div`, {
                className: `ui-dmnc__pop-head`,
                children: [
                  (0, r.jsxs)(`b`, { children: [`Rule `, Y + 1] }),
                  u
                    ? (0, r.jsx)(`span`, {
                        className: `ui-dmnc__pop-tag`,
                        "data-state": j[Y] ? `hit` : `miss`,
                        children: j[Y] ? `Matches` : `Doesn't match`,
                      })
                    : null,
                ],
              }),
              (0, r.jsx)(`ul`, {
                className: `ui-dmnc__why`,
                children: T.map((e) => {
                  let t = D[Y].when?.[e.id],
                    n = u ? s(t, u.values?.[e.id]) : void 0;
                  return (0, r.jsxs)(
                    `li`,
                    {
                      "data-res":
                        n === !0
                          ? `yes`
                          : n === !1
                            ? `no`
                            : n === null
                              ? `unknown`
                              : void 0,
                      "data-any": !t || t.trim() === `-` ? `` : void 0,
                      children: [
                        (0, r.jsx)(`span`, {
                          className: `ui-dmnc__why-label`,
                          dir: `auto`,
                          children: e.label,
                        }),
                        (0, r.jsxs)(`span`, {
                          className: `ui-dmnc__why-test`,
                          children: [
                            u
                              ? (0, r.jsx)(`b`, {
                                  dir: `auto`,
                                  children: g(e, u.values?.[e.id]),
                                })
                              : null,
                            !t || t.trim() === `-`
                              ? (0, r.jsx)(`span`, {
                                  className: `ui-dmnc__any`,
                                  children: `any`,
                                })
                              : (0, r.jsx)(l, { text: t }),
                          ],
                        }),
                        (0, r.jsx)(`span`, {
                          className: `ui-dmnc__why-res`,
                          "aria-hidden": `true`,
                          children:
                            n === !0
                              ? (0, r.jsx)(f, {})
                              : n === !1
                                ? (0, r.jsx)(p, {})
                                : n === null
                                  ? `?`
                                  : null,
                        }),
                      ],
                    },
                    e.id,
                  );
                }),
              }),
              D[Y].note
                ? (0, r.jsx)(`p`, {
                    className: `ui-dmnc__pop-note`,
                    dir: `auto`,
                    children: D[Y].note,
                  })
                : null,
            ],
          })
        : null,
      (0, r.jsxs)(`footer`, {
        className: `ui-dmnc__foot`,
        children: [
          (0, r.jsxs)(`div`, {
            className: `ui-dmnc__result`,
            "aria-live": `polite`,
            children: [
              u
                ? H
                  ? (0, r.jsxs)(`span`, {
                      className: `ui-dmnc__quiet`,
                      children: [
                        `Checking rule `,
                        Math.max(1, F + 1),
                        ` of `,
                        D.length,
                        `…`,
                      ],
                    })
                  : O === `U` && Q.length > 1
                    ? (0, r.jsxs)(
                        `span`,
                        {
                          className: `ui-dmnc__decided`,
                          children: [
                            (0, r.jsx)(`span`, {
                              className: `ui-dmnc__out`,
                              "data-tone": `bad`,
                              children: `Not unique`,
                            }),
                            (0, r.jsxs)(`span`, {
                              className: `ui-dmnc__quiet`,
                              children: [
                                `Rules `,
                                Q.map((e) => D.indexOf(e) + 1).join(`, `),
                                ` all match`,
                              ],
                            }),
                          ],
                        },
                        u.id,
                      )
                    : $
                      ? (0, r.jsxs)(
                          `span`,
                          {
                            className: `ui-dmnc__decided`,
                            children: [
                              (0, r.jsx)(`span`, {
                                className: `ui-dmnc__quiet`,
                                children:
                                  Q.length > 1
                                    ? `Rules ${Q.map((e) => D.indexOf(e) + 1).join(`, `)}`
                                    : `Rule ${D.indexOf($) + 1}`,
                              }),
                              (0, r.jsx)(`span`, {
                                className: `ui-dmnc__arrow`,
                                "aria-hidden": `true`,
                                children: `→`,
                              }),
                              E.map((e) =>
                                (0, r.jsx)(h, { cell: $.then?.[e.id] }, e.id),
                              ),
                            ],
                          },
                          u.id,
                        )
                      : (0, r.jsx)(
                          `span`,
                          {
                            className: `ui-dmnc__decided`,
                            children: (0, r.jsx)(`span`, {
                              className: `ui-dmnc__out`,
                              "data-tone": `warn`,
                              children: `No rule matched`,
                            }),
                          },
                          u.id,
                        )
                : (0, r.jsx)(`span`, {
                    className: `ui-dmnc__quiet`,
                    children: `No request yet`,
                  }),
              (0, r.jsx)(`span`, { className: `ui-dmnc__sr`, children: ge }),
            ],
          }),
          v && v.length
            ? (0, r.jsxs)(`div`, {
                className: `ui-dmnc__hist`,
                children: [
                  (0, r.jsx)(`span`, {
                    className: `ui-dmnc__quiet`,
                    children: `Recent`,
                  }),
                  v
                    .slice(0, 4)
                    .map((e) =>
                      (0, r.jsx)(
                        `button`,
                        {
                          type: `button`,
                          className: `ui-dmnc__hist-btn`,
                          "data-on": u?.id === e.id ? `` : void 0,
                          "aria-label": `Check ${e.name || `request`} again`,
                          title: e.name,
                          disabled: !y,
                          onClick: () => y?.(e.id),
                          children: (0, r.jsx)(m, { r: e, small: !0 }),
                        },
                        e.id,
                      ),
                    ),
                ],
              })
            : null,
        ],
      }),
    ],
  });
}
var ne = "",
  v = (0, r.jsx)(`svg`, {
    viewBox: `0 0 24 24`,
    fill: `#635BFF`,
    "aria-hidden": `true`,
    children: (0, r.jsx)(`path`, {
      d: `M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.594-7.305h.003z`,
    }),
  }),
  y = (0, r.jsxs)(`svg`, {
    viewBox: `0 0 24 24`,
    "aria-hidden": `true`,
    children: [
      (0, r.jsx)(`path`, {
        fill: `#E01E5A`,
        d: `M5.04 15.17a2.53 2.53 0 0 1-2.52 2.52A2.53 2.53 0 0 1 0 15.17a2.53 2.53 0 0 1 2.52-2.53h2.52zm1.27 0a2.53 2.53 0 0 1 2.53-2.53 2.53 2.53 0 0 1 2.52 2.53v6.31A2.53 2.53 0 0 1 8.84 24a2.53 2.53 0 0 1-2.53-2.52z`,
      }),
      (0, r.jsx)(`path`, {
        fill: `#36C5F0`,
        d: `M8.84 5.04a2.53 2.53 0 0 1-2.53-2.52A2.53 2.53 0 0 1 8.84 0a2.53 2.53 0 0 1 2.52 2.52v2.52zm0 1.27a2.53 2.53 0 0 1 2.52 2.53 2.53 2.53 0 0 1-2.52 2.52H2.52A2.53 2.53 0 0 1 0 8.84a2.53 2.53 0 0 1 2.52-2.53z`,
      }),
      (0, r.jsx)(`path`, {
        fill: `#2EB67D`,
        d: `M18.96 8.84a2.53 2.53 0 0 1 2.52-2.53A2.53 2.53 0 0 1 24 8.84a2.53 2.53 0 0 1-2.52 2.52h-2.52zm-1.27 0a2.53 2.53 0 0 1-2.53 2.52 2.53 2.53 0 0 1-2.52-2.52V2.52A2.53 2.53 0 0 1 15.16 0a2.53 2.53 0 0 1 2.53 2.52z`,
      }),
      (0, r.jsx)(`path`, {
        fill: `#ECB22E`,
        d: `M15.16 18.96a2.53 2.53 0 0 1 2.53 2.52A2.53 2.53 0 0 1 15.16 24a2.53 2.53 0 0 1-2.52-2.52v-2.52zm0-1.27a2.53 2.53 0 0 1-2.52-2.53 2.53 2.53 0 0 1 2.52-2.52h6.32A2.53 2.53 0 0 1 24 15.16a2.53 2.53 0 0 1-2.52 2.53z`,
      }),
    ],
  }),
  b = (0, r.jsx)(`svg`, {
    viewBox: `0 0 24 24`,
    fill: `#5E6AD2`,
    "aria-hidden": `true`,
    children: (0, r.jsx)(`path`, {
      d: `M2.886 4.18A11.982 11.982 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556c-.524.33-1.075.62-1.65.866L.951 7.277c.247-.575.537-1.126.866-1.65ZM.322 9.163l14.515 14.515c-.71.172-1.443.282-2.195.322L0 11.358a12 12 0 0 1 .322-2.195Zm-.17 4.862 9.823 9.824a12.02 12.02 0 0 1-9.824-9.824Z`,
    }),
  }),
  x = (0, r.jsxs)(`svg`, {
    "aria-hidden": `true`,
    viewBox: `52 42 88 66`,
    children: [
      (0, r.jsx)(`path`, {
        fill: `#4285F4`,
        d: `M58 108h14V74L52 59v43c0 3.32 2.69 6 6 6`,
      }),
      (0, r.jsx)(`path`, {
        fill: `#34A853`,
        d: `M120 108h14c3.32 0 6-2.69 6-6V59l-20 15`,
      }),
      (0, r.jsx)(`path`, {
        fill: `#FBBC04`,
        d: `M120 48v26l20-15v-8c0-7.42-8.47-11.65-14.4-7.2`,
      }),
      (0, r.jsx)(`path`, {
        fill: `#EA4335`,
        d: `M72 74V48l24 18 24-18v26L96 92`,
      }),
      (0, r.jsx)(`path`, {
        fill: `#C5221F`,
        d: `M52 51v8l20 15V48l-5.6-4.2c-5.94-4.45-14.4-.22-14.4 7.2`,
      }),
    ],
  }),
  S = (0, r.jsx)(`svg`, {
    viewBox: `0 0 24 24`,
    fill: `#1F8DED`,
    "aria-hidden": `true`,
    children: (0, r.jsx)(`path`, {
      d: `M21 0H3C1.343 0 0 1.343 0 3v18c0 1.658 1.343 3 3 3h18c1.658 0 3-1.342 3-3V3c0-1.657-1.342-3-3-3zm-5.801 4.399c0-.44.36-.8.802-.8.44 0 .8.36.8.8v10.688c0 .442-.36.801-.8.801-.443 0-.802-.359-.802-.801V4.399zM11.2 3.994c0-.44.357-.799.8-.799s.8.359.8.799v11.602c0 .44-.357.8-.8.8s-.8-.36-.8-.8V3.994zm-4 .405c0-.44.359-.8.799-.8.443 0 .802.36.802.8v10.688c0 .442-.36.801-.802.801-.44 0-.799-.359-.799-.801V4.399zM3.199 6c0-.442.36-.8.802-.8.44 0 .799.358.799.8v7.195c0 .441-.359.8-.799.8-.443 0-.802-.36-.802-.8V6zM20.52 18.202c-.123.105-3.086 2.593-8.52 2.593-5.433 0-8.397-2.486-8.521-2.593-.335-.288-.375-.792-.086-1.128.285-.334.79-.375 1.125-.09.047.041 2.693 2.211 7.481 2.211 4.848 0 7.456-2.186 7.479-2.207.334-.289.839-.25 1.128.086.289.336.25.84-.086 1.128zm.281-5.007c0 .441-.36.8-.801.8-.441 0-.801-.36-.801-.8V6c0-.442.361-.8.801-.8.441 0 .801.357.801.8v7.195z`,
    }),
  }),
  C = [
    {
      id: `amount`,
      label: `Amount`,
      type: `number`,
      width: 1,
      format: (e) => `$${Number(e).toLocaleString(`en-US`)}`,
    },
    { id: `tier`, label: `Tier`, type: `string`, width: 1.4 },
    { id: `reason`, label: `Reason`, type: `string`, width: 1.35 },
    {
      id: `days`,
      label: `Days`,
      type: `number`,
      width: 0.75,
      format: (e) => `${e} ${Number(e) === 1 ? `day` : `days`}`,
    },
  ],
  w = [
    { id: `decision`, label: `Decision` },
    { id: `route`, label: `Next step`, width: 1.2 },
  ],
  T = { text: `Approve`, tone: `ok` },
  E = { text: `Review`, tone: `warn` },
  D = { text: `Reject`, tone: `bad` },
  O = { text: `Refund`, logo: v },
  k = [
    {
      id: `r1`,
      when: { amount: `> 500` },
      then: { decision: E, route: { text: `#refunds`, logo: y } },
      note: `Large refunds need a manager`,
    },
    {
      id: `r2`,
      when: { amount: `<= 50`, days: `<= 30` },
      then: { decision: T, route: O },
      note: `Small and recent`,
    },
    {
      id: `r3`,
      when: { amount: `[50..500]`, tier: `"Gold", "Platinum"`, days: `<= 60` },
      then: { decision: T, route: O },
      note: `Loyal customers`,
    },
    {
      id: `r4`,
      when: { reason: `"Damaged", "Lost"`, days: `<= 30` },
      then: { decision: T, route: O },
      note: `Ask for a photo if damaged`,
    },
    {
      id: `r5`,
      when: { reason: `"Changed mind"`, days: `> 14` },
      then: { decision: D, route: { text: `Reply`, logo: x } },
      note: `Outside the 14-day window`,
    },
    {
      id: `r6`,
      when: { days: `> 60` },
      then: { decision: D, route: { text: `Reply`, logo: x } },
      note: `Too late for a refund`,
    },
    {
      id: `r7`,
      when: {},
      then: { decision: E, route: { text: `Ticket`, logo: b } },
      note: `Anything else`,
    },
  ],
  A = [
    {
      id: `q1`,
      name: `Lena Hoffmann`,
      photo: `/avatars/lena.jpg`,
      source: { name: `Intercom`, logo: S },
      detail: `Order #4821`,
      values: { amount: 240, tier: `Gold`, reason: `Damaged`, days: 12 },
    },
    {
      id: `q2`,
      name: `Noah Bennett`,
      photo: `/avatars/noah.jpg`,
      source: { name: `Gmail`, logo: x },
      detail: `Order #4790`,
      values: { amount: 820, tier: `Silver`, reason: `Lost`, days: 5 },
    },
    {
      id: `q3`,
      name: `Sofia Marín`,
      photo: `/avatars/sofia.jpg`,
      source: { name: `Intercom`, logo: S },
      detail: `Order #4655`,
      values: { amount: 120, tier: `Basic`, reason: `Changed mind`, days: 20 },
    },
    {
      id: `q4`,
      name: `Theo Laurent`,
      photo: `/avatars/theo.jpg`,
      source: { name: `Slack`, logo: y },
      detail: `Order #4702`,
      values: { amount: 300, tier: `Silver`, reason: `Wrong size`, days: 9 },
    },
  ],
  j = 3200;
function M() {
  let [e, t] = (0, n.useState)(0),
    [i, a] = (0, n.useState)(!1),
    [o, s] = (0, n.useState)(!1),
    c = A[e];
  return (
    (0, n.useEffect)(() => {
      if (!i || o) return;
      let e = window.setTimeout(() => {
        (a(!1), t((e) => (e + 1) % A.length));
      }, j);
      return () => window.clearTimeout(e);
    }, [i, o]),
    (0, r.jsx)(`div`, {
      className: `dmn-demo`,
      onFocus: (e) =>
        s(
          e.target instanceof HTMLElement && e.target.matches(`:focus-visible`),
        ),
      onBlur: (e) => {
        e.currentTarget.contains(e.relatedTarget) || s(!1);
      },
      children: (0, r.jsx)(_, {
        name: `Refund approval`,
        version: `v3`,
        agent: { id: `refunds`, name: `Refund agent` },
        hitPolicy: `F`,
        inputs: C,
        outputs: w,
        rules: k,
        request: c,
        history: A,
        onPick: (e) => {
          (a(!1), t(A.findIndex((t) => t.id === e)));
        },
        onDecide: () => a(!0),
      }),
    })
  );
}
export const DecisionTableDemo = M;
export default DecisionTableDemo;
