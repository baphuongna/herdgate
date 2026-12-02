// @ts-nocheck
"use client";
// Reconstructed from the public affectUI demo bundle for comments-panel.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

const n = React,
  r = JSXRuntime,
  i = (e) => /^\/edit\b\s*\S/i.test(e.text.trim()),
  a = (e) => !i(e) && e.text.trim().endsWith(`?`);
function o(e, t) {
  let n = Math.max(0, Math.round((t - e) / 1e3));
  if (n < 45) return `just now`;
  let r = Math.round(n / 60);
  if (r < 60) return `${r}min ago`;
  let i = Math.round(r / 60);
  if (i < 24) return `${i}h ago`;
  let a = Math.round(i / 24);
  return a < 30
    ? `${a}d ago`
    : a < 365
      ? `${Math.round(a / 30)}mo ago`
      : `${Math.round(a / 365)}y ago`;
}
var s = new Intl.NumberFormat(`en`);
function c({
  comments: e,
  currentUser: t,
  title: c = `Comments`,
  onRunEdit: m,
  onAdd: h,
  onClose: g,
  className: _,
}) {
  let [v, y] = (0, n.useState)(e),
    [b, x] = (0, n.useState)(`all`),
    [S, C] = (0, n.useState)(!0),
    [w, T] = (0, n.useState)(!1),
    [E, D] = (0, n.useState)({}),
    [O, k] = (0, n.useState)(new Set()),
    [A, j] = (0, n.useState)(``),
    [M, N] = (0, n.useState)(() => Date.now()),
    P = (0, n.useRef)(null),
    F = (0, n.useRef)(null),
    I = f(F);
  ((0, n.useEffect)(() => {
    let e = window.setInterval(() => N(Date.now()), 3e4);
    return () => window.clearInterval(e);
  }, []),
    (0, n.useEffect)(() => {
      if (!w) return;
      let e = (e) => !P.current?.contains(e.target) && T(!1);
      return (
        window.addEventListener(`pointerdown`, e),
        () => window.removeEventListener(`pointerdown`, e)
      );
    }, [w]));
  let L = v.filter((e) => !O.has(e.id)),
    R = L.filter((e) => i(e) && E[e.id] !== `done`).length,
    z = { all: L.length, questions: L.filter(a).length, edits: R },
    B = (0, n.useMemo)(
      () =>
        [
          ...v.filter((e) => b === `all` || (b === `questions` ? a(e) : i(e))),
        ].sort((e, t) => (+t.createdAt - e.createdAt) * (S ? 1 : -1)),
      [v, b, S],
    ),
    V = async (e) => {
      D((t) => ({ ...t, [e.id]: `running` }));
      try {
        (await (m ? m(e) : new Promise((e) => setTimeout(e, 1100))),
          D((t) => ({ ...t, [e.id]: `done` })));
      } catch {
        D((t) => ({ ...t, [e.id]: `idle` }));
      }
    },
    H = () => {
      let e = A.trim();
      if (!e) return;
      let n = {
        id: `c-${Date.now()}`,
        author: t,
        createdAt: Date.now(),
        text: e,
      };
      (y((e) => [n, ...e]),
        j(``),
        x(`all`),
        C(!0),
        N(Date.now()),
        h?.(n),
        requestAnimationFrame(() =>
          F.current?.scrollTo({ top: 0, behavior: `smooth` }),
        ));
    };
  return (0, r.jsxs)(r.Fragment, {
    children: [
      (0, r.jsxs)(`section`, {
        className: [`ui-cpc`, _].filter(Boolean).join(` `),
        "aria-label": c,
        children: [
          (0, r.jsxs)(`header`, {
            className: `ui-cpc__head`,
            children: [
              (0, r.jsx)(`h3`, {
                className: `ui-cpc__title`,
                title: c,
                dir: `auto`,
                children: c,
              }),
              g &&
                (0, r.jsx)(`button`, {
                  type: `button`,
                  className: `ui-cpc__icon-btn`,
                  "aria-label": `Close ${c.toLowerCase()}`,
                  onClick: g,
                  children: (0, r.jsx)(d, { d: u.close }),
                }),
            ],
          }),
          (0, r.jsxs)(`div`, {
            className: `ui-cpc__bar`,
            children: [
              (0, r.jsx)(`div`, {
                className: `ui-cpc__tabs`,
                role: `tablist`,
                "aria-label": `Filter comments`,
                children: [`all`, `questions`, `edits`].map((e) =>
                  (0, r.jsxs)(
                    `button`,
                    {
                      type: `button`,
                      role: `tab`,
                      "aria-selected": b === e,
                      className: `ui-cpc__tab`,
                      onClick: () => x(e),
                      children: [
                        { all: `All`, questions: `Questions`, edits: `Edits` }[
                          e
                        ],
                        e === `edits` &&
                          z.edits > 0 &&
                          (0, r.jsx)(
                            `span`,
                            {
                              className: `ui-cpc__count`,
                              children: s.format(z.edits),
                            },
                            z.edits,
                          ),
                      ],
                    },
                    e,
                  ),
                ),
              }),
              (0, r.jsxs)(`div`, {
                className: `ui-cpc__sort`,
                ref: P,
                children: [
                  (0, r.jsx)(`button`, {
                    type: `button`,
                    className: `ui-cpc__icon-btn`,
                    "aria-label": `Sort comments`,
                    "aria-haspopup": `menu`,
                    "aria-expanded": w,
                    onClick: () => T((e) => !e),
                    children: (0, r.jsx)(d, { d: u.sort }),
                  }),
                  w &&
                    (0, r.jsx)(`div`, {
                      className: `ui-cpc__menu`,
                      role: `menu`,
                      children: [
                        { label: `Newest first`, value: !0 },
                        { label: `Oldest first`, value: !1 },
                      ].map((e) =>
                        (0, r.jsxs)(
                          `button`,
                          {
                            type: `button`,
                            role: `menuitemradio`,
                            "aria-checked": S === e.value,
                            className: `ui-cpc__menu-item`,
                            onClick: () => {
                              (C(e.value), T(!1));
                            },
                            children: [
                              e.label,
                              S === e.value &&
                                (0, r.jsx)(d, {
                                  d: u.check,
                                  className: `ui-cpc__menu-check`,
                                }),
                            ],
                          },
                          e.label,
                        ),
                      ),
                    }),
                ],
              }),
            ],
          }),
          (0, r.jsx)(`div`, {
            className: `ui-cpc__morph`,
            ref: I,
            children: (0, r.jsxs)(`ul`, {
              className: `ui-cpc__list`,
              ref: F,
              "aria-live": `polite`,
              children: [
                B.length === 0 &&
                  (0, r.jsx)(`li`, {
                    className: `ui-cpc__empty`,
                    children:
                      b === `questions`
                        ? `No open questions.`
                        : b === `edits`
                          ? `No edits to run.`
                          : `No comments yet.`,
                  }),
                B.map((e) => {
                  let t = i(e),
                    n = E[e.id] ?? `idle`,
                    a = O.has(e.id);
                  return (0, r.jsxs)(
                    `li`,
                    {
                      className: `ui-cpc__item`,
                      "data-resolved": a || void 0,
                      children: [
                        (0, r.jsxs)(`div`, {
                          className: `ui-cpc__meta`,
                          children: [
                            (0, r.jsx)(l, { author: e.author }),
                            (0, r.jsx)(`span`, {
                              className: `ui-cpc__name`,
                              title: e.author.name,
                              dir: `auto`,
                              children: e.author.name,
                            }),
                            (0, r.jsx)(`time`, {
                              className: `ui-cpc__time`,
                              dateTime: new Date(e.createdAt).toISOString(),
                              children: o(+e.createdAt, M),
                            }),
                            (0, r.jsx)(`button`, {
                              type: `button`,
                              className: `ui-cpc__resolve`,
                              "aria-pressed": a,
                              "aria-label": a
                                ? `Reopen comment`
                                : `Resolve comment`,
                              title: a ? `Reopen` : `Resolve`,
                              onClick: () =>
                                k((t) => {
                                  let n = new Set(t);
                                  return (
                                    n.has(e.id) ? n.delete(e.id) : n.add(e.id),
                                    n
                                  );
                                }),
                              children: (0, r.jsx)(d, { d: u.resolve }),
                            }),
                          ],
                        }),
                        (0, r.jsx)(`p`, {
                          className: `ui-cpc__text`,
                          dir: `auto`,
                          children: t
                            ? (0, r.jsxs)(r.Fragment, {
                                children: [
                                  (0, r.jsx)(`span`, {
                                    className: `ui-cpc__command`,
                                    children: `/Edit`,
                                  }),
                                  ` `,
                                  e.text.trim().replace(/^\/edit\s*/i, ``),
                                ],
                              })
                            : e.text,
                        }),
                        t &&
                          !a &&
                          (0, r.jsx)(`div`, {
                            className: `ui-cpc__actions`,
                            children:
                              n === `done`
                                ? (0, r.jsxs)(r.Fragment, {
                                    children: [
                                      (0, r.jsxs)(`span`, {
                                        className: `ui-cpc__done`,
                                        role: `status`,
                                        children: [
                                          (0, r.jsx)(d, {
                                            d: u.checkSolid,
                                            solid: !0,
                                          }),
                                          `Edit applied`,
                                        ],
                                      }),
                                      (0, r.jsx)(`button`, {
                                        type: `button`,
                                        className: `ui-cpc__link`,
                                        onClick: () =>
                                          D((t) => ({ ...t, [e.id]: `idle` })),
                                        children: `Undo`,
                                      }),
                                    ],
                                  })
                                : (0, r.jsx)(`button`, {
                                    type: `button`,
                                    className: `ui-cpc__btn`,
                                    disabled: n === `running`,
                                    onClick: () => V(e),
                                    children:
                                      n === `running`
                                        ? (0, r.jsxs)(r.Fragment, {
                                            children: [
                                              (0, r.jsx)(`span`, {
                                                className: `ui-cpc__spinner`,
                                                "aria-hidden": `true`,
                                              }),
                                              (0, r.jsx)(`span`, {
                                                className: `ui-cpc__shimmer`,
                                                "data-text": `Running…`,
                                                children: `Running…`,
                                              }),
                                            ],
                                          })
                                        : (0, r.jsxs)(r.Fragment, {
                                            children: [
                                              (0, r.jsx)(d, {
                                                d: u.play,
                                                solid: !0,
                                              }),
                                              `Run edit`,
                                            ],
                                          }),
                                  }),
                          }),
                      ],
                    },
                    e.id,
                  );
                }),
              ],
            }),
          }),
          (0, r.jsxs)(`form`, {
            className: `ui-cpc__composer`,
            onSubmit: (e) => {
              (e.preventDefault(), H());
            },
            children: [
              (0, r.jsx)(l, { author: t }),
              (0, r.jsx)(`input`, {
                className: `ui-cpc__input`,
                value: A,
                onChange: (e) => j(e.target.value),
                placeholder: `Add a comment or /edit…`,
                "aria-label": `Add a comment`,
              }),
              (0, r.jsx)(`button`, {
                type: `submit`,
                className: `ui-cpc__send`,
                "aria-label": `Send comment`,
                disabled: !A.trim(),
                children: (0, r.jsx)(d, { d: u.up }),
              }),
            ],
          }),
        ],
      }),
    ],
  });
}
function l({ author: e }) {
  let [t, i] = (0, n.useState)(!1),
    a = e.name
      .trim()
      .split(/\s+/)
      .map((e) => e.match(/[\p{L}\p{N}]/u)?.[0] ?? ``)
      .filter(Boolean)
      .slice(0, 2)
      .join(``)
      .toUpperCase();
  return e.avatar && !t
    ? (0, r.jsx)(`img`, {
        className: `ui-cpc__avatar`,
        src: e.avatar,
        alt: ``,
        width: 20,
        height: 20,
        loading: `lazy`,
        onError: () => i(!0),
      })
    : (0, r.jsx)(`span`, {
        className: `ui-cpc__avatar ui-cpc__avatar--initials`,
        "aria-hidden": `true`,
        children: a,
      });
}
var u = {
    close: `M4.5 4.5l7 7M11.5 4.5l-7 7`,
    sort: `M2.5 4.5h11M4.5 8h7M6.5 11.5h3`,
    check: `m3.5 8.5 3 3 6-7`,
    resolve: `M8 14A6 6 0 1 0 8 2a6 6 0 0 0 0 12ZM5.5 8.2l1.7 1.7 3.3-3.8`,
    checkSolid: `M1.5 8a6.5 6.5 0 1 1 13 0 6.5 6.5 0 0 1-13 0Zm8.9-1.2a.5.5 0 0 0-.8-.6L7.44 9.23 6.35 8.15a.5.5 0 1 0-.7.7l1.5 1.5a.5.5 0 0 0 .76-.06l2.5-3.5Z`,
    play: `M5 3.6a.8.8 0 0 1 1.2-.7l6.3 3.9a1.4 1.4 0 0 1 0 2.4l-6.3 3.9a.8.8 0 0 1-1.2-.7V3.6Z`,
    up: `M8 12.5v-9M4 7.5l4-4 4 4`,
  },
  d = ({ d: e, solid: t, className: n }) =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 16 16`,
      className: [`ui-cpc__glyph`, n].filter(Boolean).join(` `),
      "data-solid": t || void 0,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, { d: e }),
    });
function f(e) {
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
var p = "",
  m = (e) => Date.now() - e * 6e4,
  h = [
    {
      id: `1`,
      author: { name: `Mara Lindqvist`, avatar: `/avatars/mara.jpg` },
      createdAt: m(2),
      text: `/edit Rename every “customers” to “members” on the pricing page.`,
    },
    {
      id: `2`,
      author: { name: `Jonas Weber`, avatar: `/avatars/jonas.jpg` },
      createdAt: m(5),
      text: `Should we mention the launch discount in the hero too?`,
    },
    {
      id: `3`,
      author: { name: `Lena Hart`, avatar: `/avatars/lena.jpg` },
      createdAt: m(11),
      text: `The new illustrations look great on mobile.`,
    },
    {
      id: `4`,
      author: { name: `Theo Brandt`, avatar: `/avatars/theo.jpg` },
      createdAt: m(18),
      text: `/edit Shorten every FAQ answer to two sentences.`,
    },
    {
      id: `5`,
      author: { name: `Sofia Marin`, avatar: `/avatars/sofia.jpg` },
      createdAt: m(26),
      text: `Can we ship this before Friday?`,
    },
  ];
function g() {
  return (0, r.jsx)(`div`, {
    className: `comments-demo`,
    children: (0, r.jsx)(c, {
      comments: h,
      currentUser: { name: `Noah Keller`, avatar: `/avatars/noah.jpg` },
      onClose: () => {},
    }),
  });
}
export const CommentsPanelDemo = g;
export default CommentsPanelDemo;
