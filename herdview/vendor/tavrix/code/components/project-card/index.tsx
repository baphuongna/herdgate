// @ts-nocheck
"use client";
// Reconstructed verbatim from the public upstream Clean demo bundle for project-card.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

const n = React,
  r = JSXRuntime,
  i = [
    { id: `todo`, label: `To do`, tone: `violet` },
    { id: `progress`, label: `In progress`, tone: `amber` },
    { id: `review`, label: `In review`, tone: `blue` },
    { id: `done`, label: `Done`, tone: `green` },
  ],
  a = (e) =>
    e
      .trim()
      .split(/\s+/)
      .map((e) => e.match(/[\p{L}\p{N}]/u)?.[0] ?? ``)
      .filter(Boolean)
      .slice(0, 2)
      .join(``)
      .toUpperCase(),
  o = [`red`, `amber`, `green`, `blue`, `violet`, `gray`],
  s = (e) => (o.includes(e) ? e : `gray`),
  c = new Intl.NumberFormat(`en`),
  l = 4,
  u = (e) => [...e].reduce((e, t) => (e * 31 + t.charCodeAt(0)) % 360, 7);
function d(e, t, n, r) {
  let i = (e) => {
    let t = e * Math.PI * 2 - Math.PI / 2;
    return `${(r + n * Math.cos(t)).toFixed(2)} ${(r + n * Math.sin(t)).toFixed(2)}`;
  };
  return `M ${i(e)} A ${n} ${n} 0 ${+(t - e > 0.5)} 1 ${i(t)}`;
}
function f({ tone: e }) {
  let t = { stroke: `currentColor`, strokeWidth: 1.2, strokeLinecap: `round`, strokeLinejoin: `round` };
  return (0, r.jsxs)(`svg`, {
    width: `12`,
    height: `12`,
    viewBox: `0 0 12 12`,
    fill: `none`,
    "aria-hidden": `true`,
    children: [
      (e === `gray` || e === `violet`) && (0, r.jsx)(`circle`, { cx: `6`, cy: `6`, r: `4.25`, ...t, strokeDasharray: `2.2 2.25` }),
      e === `amber` &&
        (0, r.jsxs)(r.Fragment, {
          children: [
            (0, r.jsx)(`circle`, { cx: `6`, cy: `6`, r: `4.25`, ...t }),
            (0, r.jsx)(`path`, { d: `M6 3.4a2.6 2.6 0 0 1 0 5.2V3.4Z`, fill: `currentColor` }),
          ],
        }),
      e === `blue` &&
        (0, r.jsxs)(r.Fragment, {
          children: [
            (0, r.jsx)(`path`, { d: `M1.2 6S3 2.7 6 2.7 10.8 6 10.8 6 9 9.3 6 9.3 1.2 6 1.2 6Z`, ...t }),
            (0, r.jsx)(`circle`, { cx: `6`, cy: `6`, r: `1.4`, fill: `currentColor` }),
          ],
        }),
      e === `green` &&
        (0, r.jsxs)(r.Fragment, {
          children: [
            (0, r.jsx)(`circle`, { cx: `6`, cy: `6`, r: `4.25`, ...t }),
            (0, r.jsx)(`path`, { d: `m4.1 6.1 1.3 1.3 2.5-2.7`, ...t }),
          ],
        }),
      e === `red` &&
        (0, r.jsxs)(r.Fragment, {
          children: [(0, r.jsx)(`circle`, { cx: `6`, cy: `6`, r: `4.25`, ...t }), (0, r.jsx)(`path`, { d: `M6 3.8v2.6M6 8.2v.01`, ...t })],
        }),
    ],
  });
}
var p = () =>
    (0, r.jsx)(`svg`, {
      width: `12`,
      height: `12`,
      viewBox: `0 0 12 12`,
      fill: `none`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `M2.5 6h7M6.5 3l3 3-3 3`,
        stroke: `currentColor`,
        strokeWidth: `1.4`,
        strokeLinecap: `round`,
        strokeLinejoin: `round`,
      }),
    }),
  m = () =>
    (0, r.jsxs)(`svg`, {
      width: `16`,
      height: `16`,
      viewBox: `0 0 16 16`,
      fill: `none`,
      "aria-hidden": `true`,
      children: [
        (0, r.jsx)(`circle`, { className: `ui-pcc__ring`, cx: `8`, cy: `8`, r: `6.3` }),
        (0, r.jsx)(`circle`, { className: `ui-pcc__disc`, cx: `8`, cy: `8`, r: `7` }),
        (0, r.jsx)(`path`, { className: `ui-pcc__tick`, d: `m5.2 8.2 1.9 1.9 3.7-4` }),
      ],
    });
function h({ member: e }) {
  let [t, i] = (0, n.useState)(!1);
  return (0, r.jsx)(`span`, {
    className: `ui-pcc__avatar`,
    style: { "--ui-pcc-hue": u(e.name) },
    children: e.avatar && !t ? (0, r.jsx)(`img`, { src: e.avatar, alt: ``, onError: () => i(!0) }) : a(e.name),
  });
}
function g({
  title: e,
  tasks: t,
  onTasksChange: a,
  statuses: o = i,
  status: u,
  onStatusChange: g,
  due: _,
  members: v = [],
  action: y,
  hint: te,
  trigger: ne = `hover`,
  open: b,
  defaultOpen: x = !1,
  onOpenChange: S,
  className: C,
}) {
  let w = (0, n.useId)(),
    [re, ie] = (0, n.useState)(x),
    T = b ?? re,
    [ae, oe] = (0, n.useState)({}),
    [se, E] = (0, n.useState)(),
    D = {},
    O = t.map((e) => {
      let t = (D[e.id] = (D[e.id] ?? -1) + 1),
        n = t ? `${e.id}#${t}` : e.id;
      return { ...e, key: n, done: a ? !!e.done : (ae[n] ?? !!e.done) };
    }),
    k = O.filter((e) => e.done).length,
    A = o.find((e) => e.id === (g ? u : (se ?? u))) ?? o[0],
    [j, M] = (0, n.useState)(null),
    [N, P] = (0, n.useState)(null),
    [F, I] = (0, n.useState)(null),
    [L, R] = (0, n.useState)(!1),
    z = N ?? F,
    B = (e) => !z || e.assignee === z,
    V = (0, n.useRef)(null),
    H = (0, n.useRef)(0),
    U = (e) => {
      (window.clearTimeout(H.current), e !== T && (e || (R(!1), M(null), P(null)), ie(e), S?.(e)));
    },
    W = (e, t) => {
      (window.clearTimeout(H.current), (H.current = window.setTimeout(() => U(e), t)));
    };
  (0, n.useEffect)(() => () => window.clearTimeout(H.current), []);
  let G = ne === `hover`,
    ce = (e) => {
      G && e.pointerType === `mouse` && W(!0, 90);
    },
    le = (e) => {
      G && e.pointerType === `mouse` && W(!1, 220);
    };
  (0, n.useEffect)(() => {
    if (!T) return;
    let e = (e) => {
      V.current?.contains(e.target) || U(!1);
    };
    return (document.addEventListener(`pointerdown`, e), () => document.removeEventListener(`pointerdown`, e));
  });
  let ue = (e) => {
      if (e.key === `Escape` && T) {
        if ((e.stopPropagation(), L)) return R(!1);
        (U(!1), V.current?.querySelector(`.ui-pcc__toggle`)?.focus({ preventScroll: !0 }));
      }
    },
    K = (e) => {
      let t = O.map((t) => (t.key === e ? { ...t, done: !t.done } : t));
      (oe(Object.fromEntries(t.map((e) => [e.key, !!e.done]))),
        a?.(t.map(({ id: e, label: t, done: n, assignee: r }) => ({ id: e, label: t, done: n, assignee: r }))));
    },
    de = (e) => {
      (E(e), g?.(e), R(!1));
    },
    q = O.find((e) => e.key === j),
    J = O.length - k,
    Y = te ?? (J === 0 ? `All done` : `${c.format(J)} left`),
    X = `rest`;
  if (q)
    ((Y = q.assignee
      ? (0, r.jsxs)(r.Fragment, { children: [q.done ? `Done by` : `Assigned to`, ` `, (0, r.jsx)(`b`, { children: q.assignee })] })
      : q.done
        ? `Done`
        : `Nobody on it yet`),
      (X = `task-${q.key}`));
  else if (z) {
    let e = O.filter((e) => e.assignee === z);
    ((Y = (0, r.jsxs)(r.Fragment, {
      children: [
        (0, r.jsx)(`b`, { children: z }),
        ` · `,
        c.format(e.filter((e) => e.done).length),
        ` of `,
        c.format(e.length),
        ` `,
        `done`,
      ],
    })),
      (X = `person-${z}`));
  }
  let Z = 12.5,
    Q = O.length > 1 ? Math.min(0.055, (1 / O.length) * 0.35) : 0,
    $ = 1 / Math.max(O.length, 1);
  return (0, r.jsxs)(`div`, {
    ref: V,
    className: [`ui-pcc`, C].filter(Boolean).join(` `),
    "data-open": T ? `` : void 0,
    onPointerEnter: ce,
    onPointerLeave: le,
    onKeyDown: ue,
    children: [
      (0, r.jsxs)(`div`, {
        className: `ui-pcc__card`,
        children: [
          (0, r.jsxs)(`div`, {
            className: `ui-pcc__head`,
            children: [
              (0, r.jsx)(`button`, {
                type: `button`,
                className: `ui-pcc__toggle`,
                "aria-expanded": T,
                "aria-controls": `${w}-body`,
                "aria-label": `${e}: ${c.format(k)} of ${c.format(O.length)} done, ${A?.label ?? ``}${_ ? `, due ${_}` : ``}`,
                onClick: () => U(!T),
              }),
              (0, r.jsxs)(`span`, {
                className: `ui-pcc__progress`,
                "data-live": T ? `` : void 0,
                children: [
                  (0, r.jsx)(`svg`, {
                    width: 32,
                    height: 32,
                    viewBox: `0 0 32 32`,
                    fill: `none`,
                    "aria-hidden": `true`,
                    onPointerLeave: () => M(null),
                    children:
                      O.length === 1
                        ? (0, r.jsx)(`circle`, {
                            className: `ui-pcc__seg`,
                            cx: 16,
                            cy: 16,
                            r: Z,
                            "data-done": O[0].done ? `` : void 0,
                            "data-hot": j === O[0].key ? `` : void 0,
                            onPointerEnter: () => M(O[0].key),
                            onClick: () => K(O[0].key),
                          })
                        : O.map((e, t) =>
                            (0, r.jsx)(
                              `path`,
                              {
                                className: `ui-pcc__seg`,
                                d: d(t * $ + Q / 2, (t + 1) * $ - Q / 2, Z, 16),
                                "data-done": e.done ? `` : void 0,
                                "data-hot": j === e.key ? `` : void 0,
                                "data-dim": B(e) ? void 0 : ``,
                                onPointerEnter: () => M(e.key),
                                onClick: () => K(e.key),
                              },
                              e.key,
                            ),
                          ),
                  }),
                  (0, r.jsx)(`span`, { className: `ui-pcc__num`, children: k }, k),
                ],
              }),
              (0, r.jsxs)(`span`, {
                className: `ui-pcc__titles`,
                children: [
                  (0, r.jsx)(`span`, { className: `ui-pcc__name`, dir: `auto`, title: e, children: e }),
                  (0, r.jsxs)(`span`, {
                    className: `ui-pcc__sub`,
                    children: [
                      A &&
                        (0, r.jsxs)(`button`, {
                          type: `button`,
                          className: `ui-pcc__status`,
                          "data-tone": s(A.tone),
                          title: A.label,
                          "aria-expanded": L,
                          "aria-controls": `${w}-status`,
                          tabIndex: T ? 0 : -1,
                          onClick: () => R((e) => !e),
                          children: [
                            A.icon ?? (0, r.jsx)(f, { tone: s(A.tone) }),
                            (0, r.jsx)(`span`, { className: `ui-pcc__status-text`, dir: `auto`, children: A.label }),
                          ],
                        }),
                      _ &&
                        (0, r.jsxs)(`span`, {
                          className: `ui-pcc__due`,
                          dir: `auto`,
                          title: _,
                          children: [(0, r.jsx)(`span`, { className: `ui-pcc__due-word`, children: `Due ` }), _],
                        }),
                    ],
                  }),
                ],
              }),
              v.length > 0 &&
                (0, r.jsxs)(`span`, {
                  className: `ui-pcc__people`,
                  onPointerLeave: () => P(null),
                  children: [
                    v
                      .slice(0, l)
                      .map((e, t) =>
                        (0, r.jsx)(
                          `button`,
                          {
                            title: e.name,
                            type: `button`,
                            className: `ui-pcc__member`,
                            "aria-label": `Only ${e.name}'s subtasks`,
                            "aria-pressed": F === e.name,
                            "data-on": z === e.name ? `` : void 0,
                            "data-off": z && z !== e.name ? `` : void 0,
                            tabIndex: T ? 0 : -1,
                            onPointerEnter: (t) => t.pointerType === `mouse` && P(e.name),
                            onFocus: () => P(e.name),
                            onBlur: () => P(null),
                            onClick: () => I((t) => (t === e.name ? null : e.name)),
                            children: (0, r.jsx)(h, { member: e }),
                          },
                          `${e.name}#${t}`,
                        ),
                      ),
                    v.length > l &&
                      (0, r.jsxs)(`span`, {
                        className: `ui-pcc__avatar ui-pcc__more`,
                        title: v
                          .slice(l)
                          .map((e) => e.name)
                          .join(`, `),
                        children: [`+`, c.format(v.length - l)],
                      }),
                  ],
                }),
            ],
          }),
          (0, r.jsx)(`div`, {
            id: `${w}-body`,
            className: `ui-pcc__fold`,
            inert: !T,
            children: (0, r.jsxs)(`div`, {
              className: `ui-pcc__body`,
              children: [
                (0, r.jsx)(`div`, {
                  id: `${w}-status`,
                  className: `ui-pcc__fold ui-pcc__fold--status`,
                  "data-open": L ? `` : void 0,
                  inert: !L,
                  children: (0, r.jsx)(`div`, {
                    className: `ui-pcc__clip`,
                    children: (0, r.jsx)(`div`, {
                      className: `ui-pcc__options`,
                      role: `radiogroup`,
                      "aria-label": `Status`,
                      children: o.map((e, t) =>
                        (0, r.jsxs)(
                          `button`,
                          {
                            title: e.label,
                            type: `button`,
                            role: `radio`,
                            "aria-checked": e.id === A?.id,
                            className: `ui-pcc__option`,
                            "data-tone": s(e.tone),
                            onClick: () => de(e.id),
                            children: [
                              e.icon ?? (0, r.jsx)(`span`, { className: `ui-pcc__dot`, "aria-hidden": `true` }),
                              (0, r.jsx)(`span`, { className: `ui-pcc__option-text`, dir: `auto`, children: e.label }),
                            ],
                          },
                          `${e.id}#${t}`,
                        ),
                      ),
                    }),
                  }),
                }),
                O.length > 0 &&
                  (0, r.jsx)(`ul`, {
                    className: `ui-pcc__tasks`,
                    onPointerLeave: () => M(null),
                    children: O.map((e) => {
                      let t = v.find((t) => t.name === e.assignee);
                      return (0, r.jsx)(
                        `li`,
                        {
                          children: (0, r.jsxs)(`button`, {
                            type: `button`,
                            className: `ui-pcc__task`,
                            role: `checkbox`,
                            "aria-checked": e.done,
                            "data-hot": j === e.key ? `` : void 0,
                            "data-dim": B(e) ? void 0 : ``,
                            onPointerEnter: (t) => t.pointerType === `mouse` && M(e.key),
                            onFocus: () => M(e.key),
                            onBlur: () => M(null),
                            onClick: () => K(e.key),
                            children: [
                              (0, r.jsx)(m, {}),
                              (0, r.jsx)(`span`, { className: `ui-pcc__label`, dir: `auto`, title: e.label, children: e.label }),
                              t && (0, r.jsx)(h, { member: t }),
                            ],
                          }),
                        },
                        e.key,
                      );
                    }),
                  }),
              ],
            }),
          }),
          (0, r.jsx)(`div`, {
            className: `ui-pcc__fold`,
            inert: !T,
            children: (0, r.jsx)(`div`, {
              className: `ui-pcc__clip`,
              children: (0, r.jsxs)(`div`, {
                className: `ui-pcc__foot`,
                children: [
                  (0, r.jsx)(`span`, {
                    className: `ui-pcc__caption`,
                    "aria-live": `polite`,
                    children: (0, r.jsx)(`span`, { dir: `auto`, children: Y }, X),
                  }),
                  y &&
                    (0, r.jsxs)(`button`, {
                      type: `button`,
                      className: `ui-pcc__action`,
                      title: y.label,
                      onClick: y.onClick,
                      children: [(0, r.jsx)(`span`, { className: `ui-pcc__action-text`, children: y.label }), (0, r.jsx)(p, {})],
                    }),
                ],
              }),
            }),
          }),
        ],
      }),
    ],
  });
}

export const ProjectCard = g;
export default ProjectCard;
