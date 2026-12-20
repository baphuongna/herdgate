// @ts-nocheck
"use client";
// Reconstructed from the public upstream demo bundle for commit-trail.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

const n = React,
  r = JSXRuntime,
  i = {
    feat: `Feature`,
    fix: `Fix`,
    refactor: `Refactor`,
    perf: `Perf`,
    docs: `Docs`,
    test: `Tests`,
    chore: `Chore`,
    release: `Release`,
    merge: `Merge`,
  },
  a = {
    title: `Commits`,
    empty: `No commits yet`,
    committing: `Committing`,
    untitled: `No message`,
    copy: `Copy hash`,
    copied: `Copied`,
    with: `with`,
    now: `now`,
    switchBranch: `Switch branch`,
    file: `File`,
    branch: `Branch`,
    commits: (e) => `${e} ${e === 1 ? `commit` : `commits`}`,
    files: (e) => `${e} ${e === 1 ? `file` : `files`}`,
    landed: (e, t) => `${e} committed: ${t}`,
  },
  o = (e) =>
    e instanceof Date
      ? e.getTime()
      : typeof e == `number`
        ? Number.isFinite(e)
          ? e
          : NaN
        : typeof e == `string` && /^\d{4}-\d{2}-\d{2}/.test(e)
          ? Date.parse(e)
          : NaN;
function s(e, t, n) {
  let r = o(e);
  if (Number.isNaN(r)) return typeof e == `string` ? e : ``;
  let i = Math.max(0, (t - r) / 1e3);
  if (i < 45) return n;
  let a = Math.round(i / 60);
  if (a < 60) return `${Math.max(1, a)}m`;
  let s = Math.floor(a / 60);
  if (s < 24) return `${s}h`;
  let c = Math.floor(s / 24);
  return c < 7
    ? `${c}d`
    : c < 30
      ? `${Math.floor(c / 7)}w`
      : c < 365
        ? `${Math.floor(c / 30)}mo`
        : `${Math.floor(c / 365)}y`;
}
var c = (e, t) => {
    let n = o(e);
    return Number.isNaN(n)
      ? typeof e == `string`
        ? e
        : ``
      : new Date(n).toLocaleString(t, {
          month: `short`,
          day: `numeric`,
          year: `numeric`,
          hour: `numeric`,
          minute: `2-digit`,
        });
  },
  l = (e) =>
    typeof e == `number` && Number.isFinite(e) && e >= 0 ? Math.round(e) : null,
  u = (e) => e.toLocaleString(`en-US`),
  d = (e, t = 0) =>
    (Array.isArray(e) ? e : [])
      .filter(
        (e) => !!e && typeof e == `object` && typeof e.id == `string` && !!e.id,
      )
      .map((e) => ({
        ...e,
        message: String(e.message ?? ``)
          .replace(/\s+/g, ` `)
          .trim(),
        author:
          e.author && typeof e.author == `object`
            ? { ...e.author, name: String(e.author.name ?? ``).trim() }
            : { name: `` },
        commits: t === 0 ? d(e.commits, 1) : void 0,
      })),
  f = `(hover: none) and (pointer: coarse)`;
function p() {
  let [e, t] = (0, n.useState)(!1);
  return (
    (0, n.useEffect)(() => {
      if (typeof window > `u` || !window.matchMedia) return;
      let e = window.matchMedia(f),
        n = () => t(e.matches);
      return (
        n(),
        e.addEventListener?.(`change`, n),
        () => e.removeEventListener?.(`change`, n)
      );
    }, []),
    e
  );
}
function m() {
  let [e, t] = (0, n.useState)(() => Date.now());
  return (
    (0, n.useEffect)(() => {
      let e = setInterval(() => t(Date.now()), 3e4);
      return () => clearInterval(e);
    }, []),
    e
  );
}
var h = (e) => {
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
function g({ who: e }) {
  return (0, r.jsx)(`span`, {
    className: `ui-cmtc__mark`,
    style: e.color ? { "--ui-cmtc-mark": e.color } : void 0,
    "aria-hidden": `true`,
    children: h(e.name || `agent`).map((e, t) =>
      (0, r.jsx)(`i`, { "data-on": e ? `` : void 0 }, t),
    ),
  });
}
function _({ who: e }) {
  return (0, r.jsxs)(`span`, {
    className: `ui-cmtc__name`,
    children: [
      e.agent
        ? (0, r.jsx)(g, { who: e })
        : e.avatar
          ? (0, r.jsx)(`span`, {
              className: `ui-cmtc__icon`,
              "aria-hidden": `true`,
              children: e.avatar,
            })
          : null,
      e.name || `—`,
    ],
  });
}
function v({ pending: e }) {
  return e
    ? (0, r.jsx)(`span`, {
        className: `ui-cmtc__marker`,
        "data-kind": `running`,
        "aria-hidden": `true`,
        children: (0, r.jsxs)(`svg`, {
          viewBox: `0 0 16 16`,
          width: `16`,
          height: `16`,
          children: [
            (0, r.jsx)(`circle`, {
              className: `ui-cmtc__track`,
              cx: `8`,
              cy: `8`,
              r: `6.25`,
            }),
            (0, r.jsx)(`circle`, {
              className: `ui-cmtc__arc`,
              cx: `8`,
              cy: `8`,
              r: `6.25`,
              pathLength: 40,
            }),
          ],
        }),
      })
    : (0, r.jsx)(`span`, {
        className: `ui-cmtc__marker`,
        "data-kind": `done`,
        "aria-hidden": `true`,
        children: (0, r.jsx)(`svg`, {
          viewBox: `0 0 16 16`,
          width: `16`,
          height: `16`,
          children: (0, r.jsx)(`path`, {
            d: `M5 8.3L7 10.2L11 6`,
            pathLength: 1,
          }),
        }),
      });
}
function y({ kind: e, kinds: t }) {
  let n = e.trim().toLowerCase(),
    a = t?.[n],
    o = a?.label ?? i[n] ?? e,
    s =
      a?.color ?? (i[n] ? `var(--ui-cmtc-kind-${n})` : `var(--ui-cmtc-muted)`);
  return (0, r.jsx)(`span`, {
    className: `ui-cmtc__kind`,
    title: o,
    style: { "--ui-cmtc-k": s },
    children: (0, r.jsx)(`bdi`, { children: o }),
  });
}
var b = ({ d: e, size: t = 14 }) =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      width: t,
      height: t,
      fill: `none`,
      stroke: `currentColor`,
      strokeWidth: `1.5`,
      strokeLinecap: `round`,
      strokeLinejoin: `round`,
      "aria-hidden": `true`,
      children: e.map((e) => (0, r.jsx)(`path`, { d: e }, e)),
    }),
  x = [
    `M7.5 14.5C7.5 11.2002 7.5 9.55025 8.52513 8.52513C9.55025 7.5 11.2002 7.5 14.5 7.5C17.7998 7.5 19.4497 7.5 20.4749 8.52513C21.5 9.55025 21.5 11.2002 21.5 14.5C21.5 17.7998 21.5 19.4497 20.4749 20.4749C19.4497 21.5 17.7998 21.5 14.5 21.5C11.2002 21.5 9.55025 21.5 8.52513 20.4749C7.5 19.4497 7.5 17.7998 7.5 14.5Z`,
    `M7.5 16.5C6.10355 16.5 5.40533 16.5 4.84402 16.3036C3.83866 15.9518 3.0482 15.1613 2.69641 14.156C2.5 13.5947 2.5 12.8964 2.5 11.5V9.5C2.5 6.20017 2.5 4.55025 3.52513 3.52513C4.55025 2.5 6.20017 2.5 9.5 2.5H11.5C12.8964 2.5 13.5947 2.5 14.156 2.69641C15.1613 3.0482 15.9518 3.83866 16.3036 4.84402C16.5 5.40533 16.5 6.10355 16.5 7.5`,
  ],
  S = [`M5 14L8.5 17.5L19 6.5`],
  C = [
    `M7 19H13C15.8284 19 17.2426 19 18.1213 18.1213C19 17.2426 19 15.8284 19 13V10M19 10C19.7002 10 21.0085 11.9943 21.5 12.5M19 10C18.2998 10 16.9915 11.9943 16.5 12.5`,
    `M5 7L5 17`,
    `M7 5a2 2 0 1 1-4 0a2 2 0 1 1 4 0`,
    `M21 5a2 2 0 1 1-4 0a2 2 0 1 1 4 0`,
    `M7 19a2 2 0 1 1-4 0a2 2 0 1 1 4 0`,
  ],
  w = [
    `M8 7L16 7`,
    `M8 11L12 11`,
    `M13 21.5V21C13 18.1716 13 16.7574 13.8787 15.8787C14.7574 15 16.1716 15 19 15H19.5M20 13.3431V10C20 6.22876 20 4.34315 18.8284 3.17157C17.6569 2 15.7712 2 12 2C8.22877 2 6.34315 2 5.17157 3.17157C4 4.34314 4 6.22876 4 10L4 14.5442C4 17.7892 4 19.4117 4.88607 20.5107C5.06508 20.7327 5.26731 20.9349 5.48933 21.1139C6.58831 22 8.21082 22 11.4558 22C12.1614 22 12.5141 22 12.8372 21.886C12.9044 21.8623 12.9702 21.835 13.0345 21.8043C13.3436 21.6564 13.593 21.407 14.0919 20.9081L18.8284 16.1716C19.4065 15.5935 19.6955 15.3045 19.8478 14.9369C20 14.5694 20 14.1606 20 13.3431Z`,
  ],
  T = (e) => e.replace(/`([^`]+)`/g, `$1`),
  E = (e) => /\.[a-z0-9]{1,6}$/i.test(e);
function D({ text: e, onHover: t }) {
  let n = e.split(/`([^`]+)`/g);
  return (0, r.jsx)(r.Fragment, {
    children: n.map((e, n) =>
      n % 2
        ? (0, r.jsxs)(
            `span`,
            {
              className: `ui-cmtc__ref`,
              onPointerEnter: (n) =>
                n.pointerType === `mouse` && t?.(e, n.currentTarget),
              onPointerLeave: () => t?.(e, null),
              children: [
                (0, r.jsx)(b, { d: E(e) ? w : C, size: 11 }),
                (0, r.jsx)(`span`, {
                  className: `ui-cmtc__ref-name`,
                  children: e,
                }),
              ],
            },
            n,
          )
        : e,
    ),
  });
}
var O = [`M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9`];
function k({
  commits: e,
  branches: t,
  branch: i,
  defaultBranch: o,
  onBranchChange: c,
  open: l,
  defaultOpen: u = null,
  onOpenChange: f,
  expanded: h,
  defaultExpanded: g = [],
  onExpandedChange: _,
  hasMore: x = !1,
  maxHeight: S,
  locale: C = `en-US`,
  kinds: w,
  refs: E,
  labels: k,
  className: A,
}) {
  let j = { ...a, ...k },
    M = d(e),
    oe = (0, n.useId)(),
    F = m(),
    I = p(),
    L = (0, n.useRef)(null),
    [R, z] = (0, n.useState)(null),
    B = (e) => {
      let t = 0;
      for (let n = e + 1; n < M.length && t < 1; n++) {
        t++;
        let e = M[n];
        if (e.pending || (e.commits?.length && Y.includes(e.id)) || G === e.id)
          break;
      }
      return t;
    },
    V = (0, n.useRef)(void 0),
    H = (e, t) => {
      if ((clearTimeout(V.current), !t)) return z(null);
      V.current = setTimeout(() => z({ name: e, el: t }), 400);
    };
  (0, n.useEffect)(() => () => clearTimeout(V.current), []);
  let [U, W] = (0, n.useState)(u),
    G = l === void 0 ? U : l,
    K = (e) => {
      (l === void 0 && W(e), f?.(e));
    },
    [q, J] = (0, n.useState)(g),
    Y = h ?? q,
    ce = (e) => {
      let t = Y.includes(e) ? Y.filter((t) => t !== e) : [...Y, e];
      (h === void 0 && J(t), _?.(t));
    },
    X = (t ?? []).filter((e) => typeof e == `string` && e),
    [le, ue] = (0, n.useState)(o ?? X[0] ?? ``),
    Z = i ?? le,
    de = (e) => {
      (i === void 0 && ue(e), c?.(e));
    },
    Q = (0, n.useRef)(null),
    $ = (0, n.useRef)(Z),
    fe = $.current === Z ? Q.current : null,
    [pe, me] = (0, n.useState)(``),
    he = (0, n.useRef)(new Map());
  (0, n.useEffect)(() => {
    let e = he.current,
      t = Q.current === null || $.current !== Z;
    (($.current = Z),
      (Q.current = new Set([
        ...(t ? [] : (Q.current ?? [])),
        ...M.map((e) => e.id),
      ])));
    let n = M.find(
      (n, r) =>
        !n.pending && (e.get(n.id) === !0 || (!t && !e.has(n.id) && r === 0)),
    );
    ((he.current = new Map(M.map((e) => [e.id, !!e.pending]))),
      !t && n && me(j.landed(n.author.name, T(n.message) || j.untitled)));
  });
  let ge = M.flatMap((e) => [e, ...(e.commits ?? [])]);
  (0, n.useEffect)(() => {
    G && !ge.some((e) => e.id === G && !e.pending) && K(null);
  });
  let _e = () =>
      [...(L.current?.querySelectorAll(`[data-cmtc-row]`) ?? [])].filter(
        (e) => !e.closest(`[inert]`),
      ),
    ve = (e, t) => {
      let n = _e(),
        r = n.indexOf(e.currentTarget),
        i = -1;
      if (e.key === `ArrowDown`) i = Math.min(n.length - 1, r + 1);
      else if (e.key === `ArrowUp`) i = Math.max(0, r - 1);
      else if (e.key === `Home`) i = 0;
      else if (e.key === `End`) i = n.length - 1;
      else if (e.key === `Escape` && t) {
        (e.preventDefault(), t());
        return;
      }
      i < 0 || (e.preventDefault(), n[i]?.focus());
    },
    ye = ge.filter((e) => !e.pending).length,
    be = S ? { "--ui-cmtc-max": `${S}px` } : void 0;
  return (0, r.jsxs)(r.Fragment, {
    children: [
      (0, r.jsxs)(`div`, {
        ref: L,
        className: [`ui-cmtc`, A].filter(Boolean).join(` `),
        "data-open": G ? `` : void 0,
        children: [
          (0, r.jsxs)(`div`, {
            className: `ui-cmtc__head`,
            children: [
              X.length > 1
                ? (0, r.jsx)(re, {
                    branches: X,
                    branch: Z,
                    onPick: de,
                    label: j.switchBranch,
                  })
                : (0, r.jsx)(`span`, {
                    className: `ui-cmtc__branch`,
                    "data-static": ``,
                    children: (0, r.jsx)(`span`, {
                      className: `ui-cmtc__branch-name`,
                      dir: `auto`,
                      children: Z || j.title,
                    }),
                  }),
              (0, r.jsx)(`span`, {
                className: `ui-cmtc__count`,
                dir: `auto`,
                children: j.commits(ye),
              }),
            ],
          }),
          M.length
            ? null
            : (0, r.jsx)(`p`, {
                className: `ui-cmtc__empty`,
                children: j.empty,
              }),
          (0, r.jsx)(`div`, {
            className: `ui-cmtc__scroll`,
            style: be,
            hidden: !M.length,
            children: (0, r.jsx)(`ol`, {
              className: `ui-cmtc__list`,
              "aria-label": Z ? `${j.title} – ${Z}` : j.title,
              "data-more": x || void 0,
              children: M.map((e, t, n) => {
                let i = e.commits ?? [],
                  a = i.length > 0,
                  o = G === e.id && !e.pending && !a,
                  c = a && Y.includes(e.id),
                  l = !!fe && !fe.has(e.id),
                  u = M[t - 1],
                  d = M[t + 1],
                  f = n.findIndex((e) => e.pending),
                  p = f >= 0 ? B(f) : 0,
                  m = (e) => f >= 0 && e >= f && e < f + p,
                  h = u
                    ? u.pending || e.pending || m(t - 1)
                      ? `off`
                      : `on`
                    : void 0,
                  g =
                    !d && !x
                      ? void 0
                      : e.pending || d?.pending || m(t)
                        ? `off`
                        : `on`,
                  _ = e.author.name || `—`,
                  S = e.coAuthor ? `${_} ${j.with} ${e.coAuthor.name}` : _,
                  E = `${oe}-${t}`,
                  k = (0, r.jsxs)(r.Fragment, {
                    children: [
                      (0, r.jsx)(v, { pending: e.pending }),
                      (0, r.jsx)(`span`, {
                        className: `ui-cmtc__msg`,
                        title: T(e.message) || j.untitled,
                        "data-untitled": e.message ? void 0 : ``,
                        children: (0, r.jsx)(`bdi`, {
                          children: e.message
                            ? (0, r.jsx)(D, { text: e.message, onHover: H })
                            : e.pending
                              ? j.committing
                              : j.untitled,
                        }),
                      }),
                      (0, r.jsx)(`span`, {
                        className: `ui-cmtc__sr`,
                        children: ` – ${S}`,
                      }),
                      e.tag
                        ? (0, r.jsx)(`span`, {
                            className: `ui-cmtc__tag`,
                            title: e.tag,
                            children: (0, r.jsx)(`bdi`, { children: e.tag }),
                          })
                        : null,
                      a
                        ? (0, r.jsxs)(r.Fragment, {
                            children: [
                              (0, r.jsx)(`span`, {
                                className: `ui-cmtc__fold`,
                                children: (0, r.jsx)(b, { d: O, size: 12 }),
                              }),
                              (0, r.jsx)(`span`, {
                                className: `ui-cmtc__sr`,
                                children: `, ${j.commits(i.length)}`,
                              }),
                            ],
                          })
                        : null,
                      e.kind && !e.pending
                        ? (0, r.jsx)(y, { kind: e.kind, kinds: w })
                        : null,
                      (0, r.jsx)(`span`, {
                        className: `ui-cmtc__time`,
                        children: (0, r.jsx)(`bdi`, {
                          children: e.pending
                            ? (0, r.jsx)(`span`, {
                                className: `ui-cmtc__status`,
                                children: j.committing,
                              })
                            : s(e.time, F, j.now),
                        }),
                      }),
                    ],
                  });
                return (0, r.jsxs)(
                  `li`,
                  {
                    className: `ui-cmtc__item`,
                    "data-in": h,
                    "data-out": g,
                    "data-open": o || void 0,
                    "data-expanded": c || void 0,
                    "data-pending": e.pending || void 0,
                    "data-enter": l || void 0,
                    style: { "--ui-cmtc-i": Math.min(t, 12) },
                    children: [
                      e.pending
                        ? (0, r.jsx)(ee, { rows: B(t), row: I ? ae : ie })
                        : null,
                      e.pending
                        ? (0, r.jsx)(`div`, {
                            className: `ui-cmtc__row`,
                            role: `group`,
                            "aria-label": `${_}: ${j.committing} – ${T(e.message)}`,
                            title: S,
                            children: k,
                          })
                        : (0, r.jsx)(`button`, {
                            type: `button`,
                            className: `ui-cmtc__row`,
                            "data-cmtc-row": ``,
                            title: S,
                            "aria-expanded": a ? c : o,
                            "aria-controls": E,
                            onClick: () => (a ? ce(e.id) : K(o ? null : e.id)),
                            onKeyDown: (t) =>
                              ve(
                                t,
                                a
                                  ? c
                                    ? () => ce(e.id)
                                    : void 0
                                  : o
                                    ? () => K(null)
                                    : void 0,
                              ),
                            children: k,
                          }),
                      a
                        ? (0, r.jsxs)(r.Fragment, {
                            children: [
                              (0, r.jsxs)(`span`, {
                                className: `ui-cmtc__wire`,
                                "aria-hidden": `true`,
                                children: [
                                  (0, r.jsx)(`svg`, {
                                    className: `ui-cmtc__bend`,
                                    viewBox: `0 0 28 14`,
                                    width: `28`,
                                    height: `14`,
                                    children: (0, r.jsx)(`path`, {
                                      d: `M${N} 0 C${N} 8 ${P} 6 ${P} 14`,
                                    }),
                                  }),
                                  (0, r.jsx)(`span`, {
                                    className: `ui-cmtc__spine`,
                                  }),
                                  (0, r.jsx)(`svg`, {
                                    className: `ui-cmtc__bend ui-cmtc__bend--in`,
                                    viewBox: `0 0 28 14`,
                                    width: `28`,
                                    height: `14`,
                                    children: (0, r.jsx)(`path`, {
                                      d: `M${P} 0 C${P} 8 ${N} 6 ${N} 14`,
                                    }),
                                  }),
                                ],
                              }),
                              (0, r.jsx)(`div`, {
                                className: `ui-cmtc__subs`,
                                id: E,
                                "data-open": c || void 0,
                                inert: !c || void 0,
                                children: (0, r.jsx)(`ul`, {
                                  className: `ui-cmtc__sublist`,
                                  "aria-label":
                                    T(e.message) || j.commits(i.length),
                                  children: i.map((e, t) => {
                                    let n = G === e.id,
                                      i = e.author.name || `—`,
                                      a = e.coAuthor
                                        ? `${i} ${j.with} ${e.coAuthor.name}`
                                        : i;
                                    return (0, r.jsxs)(
                                      `li`,
                                      {
                                        className: `ui-cmtc__sub`,
                                        "data-open": n || void 0,
                                        children: [
                                          (0, r.jsxs)(`button`, {
                                            type: `button`,
                                            className: `ui-cmtc__subrow`,
                                            "data-cmtc-row": ``,
                                            title: a,
                                            "aria-expanded": n,
                                            "aria-controls": `${E}-${t}`,
                                            onClick: () => K(n ? null : e.id),
                                            onKeyDown: (e) =>
                                              ve(e, n ? () => K(null) : void 0),
                                            children: [
                                              (0, r.jsx)(`span`, {
                                                className: `ui-cmtc__dot`,
                                                "aria-hidden": `true`,
                                              }),
                                              (0, r.jsx)(`span`, {
                                                className: `ui-cmtc__submsg`,
                                                title:
                                                  T(e.message) || j.untitled,
                                                "data-untitled": e.message
                                                  ? void 0
                                                  : ``,
                                                children: (0, r.jsx)(`bdi`, {
                                                  children: e.message
                                                    ? (0, r.jsx)(D, {
                                                        text: e.message,
                                                        onHover: H,
                                                      })
                                                    : j.untitled,
                                                }),
                                              }),
                                              (0, r.jsx)(`span`, {
                                                className: `ui-cmtc__sr`,
                                                children: ` – ${a}`,
                                              }),
                                              e.kind
                                                ? (0, r.jsx)(y, {
                                                    kind: e.kind,
                                                    kinds: w,
                                                  })
                                                : null,
                                              (0, r.jsx)(`span`, {
                                                className: `ui-cmtc__detail`,
                                                children: (0, r.jsx)(`bdi`, {
                                                  children: s(e.time, F, j.now),
                                                }),
                                              }),
                                            ],
                                          }),
                                          (0, r.jsx)(ne, {
                                            id: `${E}-${t}`,
                                            commit: e,
                                            open: n,
                                            labels: j,
                                            locale: C,
                                            nested: !0,
                                          }),
                                        ],
                                      },
                                      e.id,
                                    );
                                  }),
                                }),
                              }),
                            ],
                          })
                        : e.pending
                          ? null
                          : (0, r.jsx)(ne, {
                              id: E,
                              commit: e,
                              open: o,
                              labels: j,
                              locale: C,
                            }),
                    ],
                  },
                  e.id,
                );
              }),
            }),
          }),
          R
            ? (0, r.jsx)(te, {
                name: R.name,
                anchor: R.el,
                detail: E?.[R.name],
                labels: j,
                onGone: () => z(null),
              })
            : null,
          (0, r.jsx)(`span`, {
            className: `ui-cmtc__sr`,
            role: `status`,
            "aria-live": `polite`,
            children: pe,
          }),
        ],
      }),
    ],
  });
}
var A = 14,
  j = 2;
function ee({ rows: e, row: t }) {
  if (e < 1) return null;
  let n = e * t - 8,
    i = `M${N} ${n} V0`;
  return (0, r.jsx)(`svg`, {
    className: `ui-cmtc__spark`,
    viewBox: `0 0 28 ${n}`,
    width: `28`,
    height: n,
    "aria-hidden": `true`,
    style: { "--len": n, "--tail": 28 },
    children: Array.from({ length: A }, (e, t) =>
      (0, r.jsx)(
        `path`,
        {
          d: i,
          className: `ui-cmtc__slice`,
          style: {
            "--k": (A - t) * j,
            opacity: (t + 1) / A,
            strokeDasharray: `${j} 9999`,
          },
        },
        t,
      ),
    ),
  });
}
function te({ name: e, anchor: t, detail: i, labels: a, onGone: o }) {
  let s = (0, n.useRef)(null),
    [c, l] = (0, n.useState)(null);
  (0, n.useLayoutEffect)(() => {
    let e = s.current;
    if (!e) return;
    try {
      e.showPopover?.();
    } catch {}
    let n = t.getBoundingClientRect(),
      r = e.offsetHeight,
      i = e.offsetWidth,
      a = n.top - r - 8 < 4,
      c = Math.min(
        Math.max(n.left + n.width / 2 - i / 2, 8),
        window.innerWidth - i - 8,
      );
    l({ left: c, top: a ? n.bottom + 6 : n.top - r - 6, below: a });
    let u = () => o();
    return (
      window.addEventListener(`scroll`, u, !0),
      () => {
        window.removeEventListener(`scroll`, u, !0);
        try {
          e.hidePopover?.();
        } catch {}
      }
    );
  }, [t]);
  let u = E(e);
  return (0, r.jsxs)(`div`, {
    ref: s,
    popover: `manual`,
    className: `ui-cmtc__card-tip`,
    "data-below": c?.below || void 0,
    style: {
      left: c?.left ?? -9999,
      top: c?.top ?? -9999,
      visibility: c ? void 0 : `hidden`,
    },
    "aria-hidden": `true`,
    children: [
      (0, r.jsx)(`span`, {
        className: `ui-cmtc__tip-icon`,
        children: (0, r.jsx)(b, { d: u ? w : C, size: 12 }),
      }),
      (0, r.jsx)(`span`, { className: `ui-cmtc__tip-name`, children: e }),
      (0, r.jsx)(`span`, {
        className: `ui-cmtc__tip-detail`,
        dir: `auto`,
        children: i || (u ? a.file : a.branch),
      }),
    ],
  });
}
function ne({ id: e, commit: t, open: i, labels: a, locale: o, nested: s }) {
  let [d, f] = (0, n.useState)(!1);
  (0, n.useEffect)(() => {
    if (!d) return;
    let e = setTimeout(() => f(!1), 1600);
    return () => clearTimeout(e);
  }, [d]);
  let p = () => {
      navigator.clipboard?.writeText(t.id).then(
        () => f(!0),
        () => void 0,
      );
    },
    m = l(t.files),
    h = l(t.added),
    g = l(t.removed),
    v = c(t.time, o),
    y = typeof t.body == `string` ? t.body.trim() : ``;
  return (0, r.jsx)(`div`, {
    className: `ui-cmtc__details`,
    id: e,
    "data-open": i || void 0,
    "data-nested": s || void 0,
    inert: !i || void 0,
    children: (0, r.jsx)(`div`, {
      className: `ui-cmtc__details-in`,
      children: (0, r.jsxs)(`div`, {
        className: `ui-cmtc__info`,
        children: [
          (0, r.jsxs)(`p`, {
            className: `ui-cmtc__line`,
            children: [
              (0, r.jsxs)(`span`, {
                className: `ui-cmtc__by`,
                dir: `auto`,
                children: [
                  (0, r.jsx)(_, { who: t.author }),
                  t.coAuthor
                    ? (0, r.jsx)(`span`, {
                        className: `ui-cmtc__with`,
                        children: ` ${a.with} `,
                      })
                    : null,
                  t.coAuthor ? (0, r.jsx)(_, { who: t.coAuthor }) : null,
                ],
              }),
              v
                ? (0, r.jsxs)(r.Fragment, {
                    children: [
                      (0, r.jsx)(`span`, {
                        className: `ui-cmtc__sep`,
                        "aria-hidden": `true`,
                        children: `·`,
                      }),
                      (0, r.jsx)(`span`, {
                        className: `ui-cmtc__date`,
                        dir: `auto`,
                        children: v,
                      }),
                    ],
                  })
                : null,
            ],
          }),
          (0, r.jsxs)(`p`, {
            className: `ui-cmtc__line`,
            children: [
              (0, r.jsx)(`code`, {
                className: `ui-cmtc__hash`,
                title: t.id,
                children: t.id.slice(0, 7),
              }),
              (0, r.jsx)(`button`, {
                type: `button`,
                className: `ui-cmtc__copy`,
                "aria-label": d ? a.copied : a.copy,
                title: d ? a.copied : a.copy,
                onClick: p,
                "data-done": d || void 0,
                children: (0, r.jsx)(b, { d: d ? S : x, size: 13 }),
              }),
              m === null
                ? null
                : (0, r.jsxs)(r.Fragment, {
                    children: [
                      (0, r.jsx)(`span`, {
                        className: `ui-cmtc__sep`,
                        "aria-hidden": `true`,
                        children: `·`,
                      }),
                      (0, r.jsx)(`span`, { children: a.files(m) }),
                    ],
                  }),
              h !== null || g !== null
                ? (0, r.jsxs)(`span`, {
                    className: `ui-cmtc__diff`,
                    dir: `ltr`,
                    children: [
                      h === null
                        ? null
                        : (0, r.jsxs)(`span`, {
                            className: `ui-cmtc__add`,
                            children: [`+`, u(h)],
                          }),
                      g === null
                        ? null
                        : (0, r.jsxs)(`span`, {
                            className: `ui-cmtc__del`,
                            children: [`−`, u(g)],
                          }),
                    ],
                  })
                : null,
            ],
          }),
          y
            ? (0, r.jsx)(`p`, {
                className: `ui-cmtc__body`,
                dir: `auto`,
                children: y,
              })
            : null,
        ],
      }),
    }),
  });
}
function re({ branches: e, branch: t, onPick: i, label: a }) {
  let [o, s] = (0, n.useState)(!1),
    c = (0, n.useRef)(null),
    l = (0, n.useRef)(null),
    u = (0, n.useId)(),
    d = () => [...(l.current?.querySelectorAll(`[role=menuitemradio]`) ?? [])];
  ((0, n.useLayoutEffect)(() => {
    if (!o) return;
    let e = d();
    (e.find((e) => e.getAttribute(`aria-checked`) === `true`) ?? e[0])?.focus({
      preventScroll: !0,
    });
  }, [o]),
    (0, n.useEffect)(() => {
      if (!o) return;
      let e = (e) => {
        !l.current?.contains(e.target) &&
          !c.current?.contains(e.target) &&
          s(!1);
      };
      return (
        document.addEventListener(`pointerdown`, e),
        () => document.removeEventListener(`pointerdown`, e)
      );
    }, [o]));
  let f = (e = !0) => {
    (s(!1), e && c.current?.focus());
  };
  return (0, r.jsxs)(`span`, {
    className: `ui-cmtc__switch`,
    children: [
      (0, r.jsxs)(`button`, {
        ref: c,
        type: `button`,
        className: `ui-cmtc__branch`,
        "aria-haspopup": `menu`,
        "aria-expanded": o,
        "aria-controls": u,
        "aria-label": `${a}: ${t}`,
        onClick: () => s((e) => !e),
        onKeyDown: (e) => {
          e.key === `ArrowDown` && !o && (e.preventDefault(), s(!0));
        },
        children: [
          (0, r.jsx)(`span`, {
            className: `ui-cmtc__branch-name`,
            dir: `auto`,
            children: t,
          }),
          (0, r.jsx)(`span`, {
            className: `ui-cmtc__chev`,
            children: (0, r.jsx)(b, { d: O, size: 12 }),
          }),
        ],
      }),
      o
        ? (0, r.jsx)(`div`, {
            ref: l,
            id: u,
            className: `ui-cmtc__menu`,
            role: `menu`,
            "aria-label": a,
            onKeyDown: (e) => {
              let t = d(),
                n = t.indexOf(document.activeElement),
                r = (n) => {
                  (e.preventDefault(), t[(n + t.length) % t.length]?.focus());
                };
              e.key === `ArrowDown`
                ? r(n + 1)
                : e.key === `ArrowUp`
                  ? r(n - 1)
                  : e.key === `Home`
                    ? r(0)
                    : e.key === `End`
                      ? r(t.length - 1)
                      : e.key === `Escape`
                        ? (e.preventDefault(), e.stopPropagation(), f())
                        : e.key === `Tab` && f(!1);
            },
            children: e.map((e) =>
              (0, r.jsxs)(
                `button`,
                {
                  type: `button`,
                  role: `menuitemradio`,
                  "aria-checked": e === t,
                  className: `ui-cmtc__option`,
                  tabIndex: -1,
                  onClick: () => {
                    (i(e), f());
                  },
                  children: [
                    (0, r.jsx)(`span`, {
                      className: `ui-cmtc__option-name`,
                      dir: `auto`,
                      title: e,
                      children: e,
                    }),
                    e === t
                      ? (0, r.jsx)(`span`, {
                          className: `ui-cmtc__option-tick`,
                          children: (0, r.jsx)(b, { d: S, size: 14 }),
                        })
                      : null,
                  ],
                },
                e,
              ),
            ),
          })
        : null,
    ],
  });
}
var ie = 32,
  M = 24,
  ae = 40,
  oe = 28,
  N = 9,
  P = 21,
  se = "",
  F = { name: `Claude`, agent: !0 },
  I = { name: `Mara Lind` },
  L = { name: `Tomás Reyes` },
  R = { name: `Ines Okoro` },
  z = { name: `Kai Brandt` },
  B = { name: `Yuki Sato` },
  V = 6e4,
  H = (e, t) =>
    e.map(([e, n, r, i, a]) => ({
      id: e,
      message: n,
      author: r,
      time: t - i,
      ...a,
      commits: a?.commits?.map((e) => ({ ...e, time: t - e.time })),
    })),
  U = [
    [
      `a41c7e2b`,
      "Bump version in `package.json`",
      I,
      26 * V,
      {
        kind: `release`,
        files: 2,
        added: 14,
        removed: 3,
        body: `Bumps the version and closes the 3.1 milestone.`,
      },
    ],
    [
      `9be20f11`,
      "Merge `invoice-pdf` into `main`",
      L,
      38 * V,
      {
        commits: [
          {
            id: `d7a90c4e`,
            message: `Render line items as a PDF table`,
            author: F,
            time: 41 * V,
            files: 4,
            added: 286,
            removed: 22,
            body: `Columns size to the longest amount; long descriptions wrap inside their cell.`,
          },
          {
            id: `53f1b8a0`,
            message: `Embed fonts in invoice exports`,
            author: L,
            coAuthor: F,
            time: 43 * V,
            files: 3,
            added: 98,
            removed: 31,
          },
          {
            id: `2c81e4d9`,
            message: "Add the PDF route in `routes.ts`",
            author: L,
            time: 46 * V,
            files: 2,
            added: 41,
            removed: 0,
          },
        ],
      },
    ],
    [
      `e02c6d97`,
      "Fix rounding in `proration.ts`",
      z,
      44 * V,
      {
        kind: `fix`,
        files: 2,
        added: 18,
        removed: 9,
        body: `Prorations now round half to even, so a mid-month upgrade never charges a cent too much.`,
      },
    ],
    [
      `7c4be5f3`,
      "Merge `tax-rates` into `main`",
      B,
      48 * V,
      {
        commits: [
          {
            id: `1f9d3a6c`,
            message: `Cache tax rates per region`,
            author: F,
            time: 51 * V,
            files: 3,
            added: 121,
            removed: 17,
          },
          {
            id: `c3a5e912`,
            message: `Look up VAT by billing address`,
            author: B,
            time: 56 * V,
            files: 4,
            added: 164,
            removed: 8,
          },
        ],
      },
    ],
  ],
  W = [
    [
      `0e8f2ad5`,
      "Retry failed webhooks in `queue.ts`",
      F,
      0,
      {
        kind: `fix`,
        files: 3,
        added: 72,
        removed: 11,
        body: `Up to five tries, 2s to 32s apart with a little jitter, then the event goes to the dead-letter queue.`,
      },
    ],
    [
      `4ab73c19`,
      `Add idempotency keys to refunds`,
      R,
      0,
      { kind: `feat`, coAuthor: F, files: 4, added: 58, removed: 6 },
    ],
  ],
  G = {
    "invoice-pdf": [
      [
        `d7a90c4e`,
        `Render line items as a PDF table`,
        F,
        41 * V,
        { files: 4, added: 286, removed: 22 },
      ],
      [
        `53f1b8a0`,
        `Embed fonts in invoice exports`,
        L,
        43 * V,
        { coAuthor: F, files: 3, added: 98, removed: 31 },
      ],
      [
        `2c81e4d9`,
        "Add the PDF route in `routes.ts`",
        L,
        46 * V,
        { files: 2, added: 41, removed: 0 },
      ],
    ],
    "tax-rates": [
      [
        `1f9d3a6c`,
        `Cache tax rates per region`,
        F,
        51 * V,
        { files: 3, added: 121, removed: 17 },
      ],
      [
        `c3a5e912`,
        `Look up VAT by billing address`,
        B,
        56 * V,
        { files: 4, added: 164, removed: 8 },
      ],
    ],
  },
  K = {
    "queue.ts": `src/webhooks/queue.ts`,
    "package.json": `3.0.4 → 3.1.0`,
    "invoice-pdf": `3 commits, merged by Tomás Reyes`,
    "tax-rates": `2 commits, merged by Yuki Sato`,
    main: `the default branch`,
    "proration.ts": `src/billing/proration.ts`,
    "routes.ts": `src/api/routes.ts`,
  },
  q = [
    [0, !1, 1600],
    [1, !0, 2800],
    [1, !1, 4200],
    [2, !0, 2800],
    [2, !1, 7e3],
  ],
  J = () =>
    typeof window < `u` &&
    !!window.matchMedia?.(`(prefers-reduced-motion: reduce)`).matches;
function Y() {
  let [e] = (0, n.useState)(() => Date.now()),
    [t, i] = (0, n.useState)(() => (J() ? q.length - 1 : 0)),
    [a, o] = (0, n.useState)(0),
    [s, c] = (0, n.useState)(`main`),
    [l, u] = (0, n.useState)(null),
    [d, f] = (0, n.useState)(!1);
  (0, n.useEffect)(() => {
    if (s !== `main` || l || d || J()) return;
    let e = setTimeout(
      () =>
        (0, n.startTransition)(() => {
          t === q.length - 1 ? (i(0), o((e) => e + 1)) : i(t + 1);
        }),
      q[t][2],
    );
    return () => clearTimeout(e);
  }, [t, s, l, d]);
  let [p, m] = q[t],
    h = Date.now(),
    g = W.slice(0, p)
      .reverse()
      .map(([e, t, n, , r], i) => ({
        id: e,
        message: t,
        author: n,
        time: h - (11 + i * 3) * V,
        pending: i === 0 && m,
        ...r,
      })),
    _ = s === `main` ? [...g, ...H(U, e)] : H(G[s] ?? [], e);
  return (0, r.jsx)(`div`, {
    className: `cmt-demo`,
    onFocus: () => f(!0),
    onBlur: (e) => {
      e.currentTarget.contains(e.relatedTarget) || f(!1);
    },
    children: (0, r.jsx)(
      k,
      {
        commits: _,
        branches: [`main`, `invoice-pdf`, `tax-rates`],
        branch: s,
        onBranchChange: (e) => {
          (c(e), u(null), i(e === `main` && !J() ? 0 : q.length - 1));
        },
        open: l,
        onOpenChange: u,
        defaultExpanded: [`9be20f11`],
        refs: K,
        hasMore: !0,
      },
      a,
    ),
  });
}
export const CommitTrailDemo = Y;
export default CommitTrailDemo;
