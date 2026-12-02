// @ts-nocheck
"use client";
// Reconstructed from the public affectUI demo bundle for cited-answer.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

const n = React,
  r = JSXRuntime,
  i = [`blue`, `violet`, `green`, `amber`, `gray`],
  a = (e) =>
    i[[...e].reduce((e, t) => (e * 31 + t.charCodeAt(0)) % 997, 7) % i.length],
  o = (e) => {
    if (!e) return ``;
    try {
      return new URL(e).hostname.replace(/^www\./, ``);
    } catch {
      return e;
    }
  },
  s = new Intl.NumberFormat(`en`),
  c = (...e) => {
    for (let t of e) {
      let e = t.match(/[\p{L}\p{N}]/u);
      if (e) return e[0].toUpperCase();
    }
    return ``;
  },
  l = (e) => e.replace(/[.*+?^${}()|[\]\\]/g, `\\$&`),
  u = new Set([
    `about`,
    `after`,
    `again`,
    `their`,
    `there`,
    `these`,
    `those`,
    `which`,
    `while`,
    `would`,
    `could`,
    `should`,
    `every`,
    `other`,
    `being`,
    `still`,
    `where`,
    `until`,
    `since`,
    `under`,
    `first`,
    `people`,
    `thing`,
    `things`,
  ]);
function d(e, t, n) {
  let i = null;
  if (t?.length) {
    let e = t.filter((e) => e.trim()).map(l);
    e.length && (i = RegExp(`(${e.join(`|`)})`, `gi`));
  } else {
    let e = [
      ...new Set(
        (n.toLowerCase().match(/[a-z0-9%]+/g) ?? []).filter(
          (e) => (e.length >= 5 || /\d/.test(e)) && !u.has(e),
        ),
      ),
    ];
    e.length && (i = RegExp(`\\b(${e.map(l).join(`|`)})\\b`, `gi`));
  }
  return i
    ? e
        .split(i)
        .map((e, t) => (t % 2 ? (0, r.jsx)(`mark`, { children: e }, t) : e))
    : e;
}
function f({ id: e, tone: t, children: i }) {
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
      className: `ui-cac__swap`,
      children: [
        c &&
          (0, r.jsx)(
            `span`,
            {
              className: `ui-cac__swap-item`,
              "data-out": ``,
              "data-tone": c.tone,
              "aria-hidden": `true`,
              children: c.node,
            },
            `out-${c.id}`,
          ),
        (0, r.jsx)(
          `span`,
          { className: `ui-cac__swap-item`, "data-tone": t, children: i },
          e,
        ),
      ],
    })
  );
}
var p = ({ d: e }) =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 16 16`,
      className: `ui-cac__icon`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, { d: e }),
    }),
  m = {
    close: `M4.75 4.75l6.5 6.5m0-6.5-6.5 6.5`,
    out: `M6.5 4.5h5v5M11.25 4.75 4.5 11.5`,
    copy: `M6.75 5.5h5c.69 0 1.25.56 1.25 1.25v5c0 .69-.56 1.25-1.25 1.25h-5c-.69 0-1.25-.56-1.25-1.25v-5c0-.69.56-1.25 1.25-1.25ZM10.5 3.5A1.25 1.25 0 0 0 9.25 3h-5C3.56 3 3 3.56 3 4.25v5c0 .54.34 1 .82 1.17`,
    done: `M3.75 8.4 6.6 11.2 12.25 5`,
    arrow: `M3.5 8h9M8.75 4.25 12.5 8l-3.75 3.75`,
  };
function h({ source: e }) {
  let [t, i] = (0, n.useState)(!1);
  return (0, r.jsx)(`span`, {
    className: `ui-cac__glyph`,
    "data-tone": a(e.site),
    "aria-hidden": `true`,
    onErrorCapture: () => i(!0),
    children: e.icon && !t ? e.icon : c(e.site, e.title),
  });
}
var ee = (0, n.memo)(function ({
    seg: e,
    index: t,
    marks: n,
    state: i,
    lit: a,
    openHere: o,
    previewId: c,
    api: l,
  }) {
    let [, u, d, f] = e.text.match(/^(\s*)([\s\S]*?)(\s*)$/) ?? [
        ``,
        ``,
        e.text,
        ``,
      ],
      p = n.length ? Math.max(0, d.search(/\S+$/)) : d.length,
      m = d.length - p > 24 ? d.length : p,
      h = (e) =>
        (0, r.jsx)(
          `button`,
          {
            type: `button`,
            className: `ui-cac__marker`,
            "data-source": e.id,
            "data-lit": a === e.id ? `` : void 0,
            "aria-expanded": o === e.id,
            "aria-controls": c,
            "aria-label": `Source ${e.n}: ${e.label}`,
            onPointerEnter: (n) =>
              n.pointerType === `mouse` &&
              l.current.setHot({ source: e.id, segment: t }),
            onPointerLeave: (e) =>
              e.pointerType === `mouse` && l.current.setHot(null),
            onFocus: () => l.current.setHot({ source: e.id, segment: t }),
            onBlur: () => l.current.setHot(null),
            onClick: () => l.current.toggle(e.id),
            children: s.format(e.n),
          },
          e.id,
        );
    return (0, r.jsxs)(`span`, {
      children: [
        u,
        (0, r.jsxs)(`span`, {
          className: `ui-cac__seg`,
          "data-hl": i === `hl` ? `` : void 0,
          "data-dim": i === `dim` ? `` : void 0,
          children: [
            d.slice(0, m),
            (0, r.jsxs)(`span`, {
              className: `ui-cac__keep`,
              children: [d.slice(m), n.slice(0, 1).map(h)],
            }),
            n.slice(1).map(h),
          ],
        }),
        f,
      ],
    });
  }),
  g = 4;
function _({
  segments: e,
  sources: t,
  pagesRead: i,
  defaultOpen: a,
  onOpenSource: c,
  onPreviewChange: l,
  action: u,
  className: _,
}) {
  let v = (0, n.useId)(),
    [y, b] = (0, n.useState)(null),
    [x, S] = (0, n.useState)(a && t.some((e) => e.id === a) ? a : null),
    C = (0, n.useRef)(x);
  x && (C.current = x);
  let [w, T] = (0, n.useState)(null),
    E = (0, n.useRef)(null),
    D = (0, n.useRef)(null),
    [O, k] = (0, n.useState)(t.length),
    [A, ne] = (0, n.useState)(!1),
    j = (0, n.useMemo)(() => new Map(t.map((e, t) => [e.id, t])), [t]),
    M = (e) => (j.get(e) ?? -1) + 1,
    N = (e) => (e != null && j.has(e) ? t[j.get(e)] : null),
    P = (e) => j.has(e),
    F = (0, n.useMemo)(
      () =>
        e.map((e) =>
          [...new Set(e.cite ?? [])]
            .filter((e) => j.has(e))
            .map((e) => {
              let n = t[j.get(e)];
              return {
                id: e,
                n: j.get(e) + 1,
                label: `${n.site} – ${n.title}`,
              };
            }),
        ),
      [e, t, j],
    );
  (0, n.useLayoutEffect)(() => {
    let e = E.current,
      t = D.current;
    if (!e || !t) return;
    let n = () => {
      let n = [...t.querySelectorAll(`[data-chip]`)].map((e) => e.offsetWidth),
        r = t.querySelector(`[data-more]`)?.offsetWidth ?? 36,
        i = e.clientWidth;
      if (
        n.reduce((e, t) => e + t, 0) + g * Math.max(0, n.length - 1) <=
        i + 0.5
      )
        return k(n.length);
      let a = 0,
        o = 0;
      for (; o < n.length; o++) {
        let e = a + (o ? g : 0) + n[o];
        if (e + g + r > i) break;
        a = e;
      }
      k(Math.max(1, o));
    };
    n();
    let r = new ResizeObserver(n);
    return (
      r.observe(e),
      document.fonts?.ready.then(n).catch(() => {}),
      () => r.disconnect()
    );
  }, [t]);
  let I = A ? t.length : Math.min(O, t.length),
    L = t.length - I,
    R = [];
  e.forEach((e, t) => {
    ((e.paragraph || R.length === 0) && R.push([]),
      R[R.length - 1].push({ seg: e, index: t }));
  });
  let z = e.filter((e) => e.text.trim()).length,
    B = e.filter((e) => e.text.trim() && e.cite?.some(P)).length,
    V = (t) => e.filter((e) => e.cite?.includes(t)),
    H = (e) => {
      let t = x === e ? null : e;
      (S(t), l?.(t));
    },
    U = (0, n.useRef)({ setHot: b, toggle: H });
  U.current = { setHot: b, toggle: H };
  let W = () => {
      if (!x) return;
      let e = x;
      (S(null),
        l?.(null),
        E.current
          ?.querySelector(`[data-source="${CSS.escape(e)}"]`)
          ?.focus({ preventScroll: !0 }));
    },
    re = (e) => {
      let t = `“${e.quote ?? e.title}” – ${e.title}, ${e.site}${e.url ? ` (${e.url})` : ``}`;
      (navigator.clipboard?.writeText(t).catch(() => {}),
        T({ id: Date.now(), source: e.id }));
    };
  (0, n.useEffect)(() => {
    if (!w) return;
    let e = window.setTimeout(() => T(null), 1800);
    return () => window.clearTimeout(e);
  }, [w]);
  let ie = (e) => {
      e.key === `Escape` && x && (e.stopPropagation(), W());
    },
    G = (e) => {
      let t = [
          ...(E.current?.querySelectorAll(`.ui-cac__chip, .ui-cac__more`) ??
            []),
        ],
        n = t.indexOf(e.currentTarget),
        r = t.length - 1,
        i =
          e.key === `ArrowRight`
            ? Math.min(r, n + 1)
            : e.key === `ArrowLeft`
              ? Math.max(0, n - 1)
              : e.key === `Home`
                ? 0
                : e.key === `End`
                  ? r
                  : null;
      i === null || n < 0 || (e.preventDefault(), t[i]?.focus());
    },
    K = y?.source ?? null,
    ae = (e, t) => {
      if (y)
        return y.segment === void 0
          ? e.cite?.includes(y.source)
            ? `hl`
            : `dim`
          : y.segment === t
            ? `hl`
            : void 0;
      if (x && e.cite?.includes(x)) return `hl`;
    },
    q = N(K),
    J = N(x),
    Y = (0, r.jsxs)(r.Fragment, {
      children: [
        (0, r.jsx)(`b`, { children: s.format(B) }),
        ` of `,
        s.format(z),
        ` `,
        z === 1 ? `sentence` : `sentences`,
        ` backed by a source`,
      ],
    }),
    X = `rest`,
    Z;
  if (w) ((Y = `Quote copied`), (X = `copied-${w.id}`), (Z = `ok`));
  else if (q && y?.segment !== void 0)
    ((Y = (0, r.jsxs)(r.Fragment, {
      children: [
        (0, r.jsx)(`b`, { children: q.site }),
        ` `,
        (0, r.jsx)(`span`, { className: `ui-cac__dot`, children: `·` }),
        ` `,
        q.title,
      ],
    })),
      (X = `mark-${y.segment}-${q.id}`));
  else if (q) {
    let e = V(q.id).length;
    ((Y = e
      ? (0, r.jsxs)(r.Fragment, {
          children: [
            (0, r.jsx)(`b`, { children: q.site }),
            ` `,
            (0, r.jsx)(`span`, { className: `ui-cac__dot`, children: `·` }),
            ` cited in `,
            s.format(e),
            ` `,
            e === 1 ? `sentence` : `sentences`,
          ],
        })
      : (0, r.jsxs)(r.Fragment, {
          children: [
            (0, r.jsx)(`b`, { children: q.site }),
            ` `,
            (0, r.jsx)(`span`, { className: `ui-cac__dot`, children: `·` }),
            ` read, not cited`,
          ],
        })),
      (X = `src-${q.id}`));
  } else
    J &&
      ((Y = (0, r.jsxs)(r.Fragment, {
        children: [`Quote from `, (0, r.jsx)(`b`, { children: J.site })],
      })),
      (X = `open-${J.id}`));
  let Q = N(x ?? C.current),
    $ = `${v}-preview`,
    oe = [
      `${s.format(t.length)} ${t.length === 1 ? `source` : `sources`}`,
      Number.isFinite(i)
        ? `${s.format(i)} ${i === 1 ? `page` : `pages`} read`
        : null,
    ].filter(Boolean);
  return (0, r.jsxs)(`div`, {
    className: [`ui-cac`, _].filter(Boolean).join(` `),
    role: `group`,
    "aria-label": `Answer with sources`,
    "data-hot": y ? (y.segment === void 0 ? `source` : `mark`) : void 0,
    onKeyDown: ie,
    children: [
      (0, r.jsxs)(`div`, {
        className: `ui-cac__body`,
        children: [
          (0, r.jsxs)(`div`, {
            className: `ui-cac__head`,
            children: [
              (0, r.jsx)(`span`, {
                className: `ui-cac__stack`,
                "aria-hidden": `true`,
                children: t
                  .slice(0, 3)
                  .map((e) => (0, r.jsx)(h, { source: e }, e.id)),
              }),
              (0, r.jsx)(`span`, {
                className: `ui-cac__meta`,
                children: oe.map((e, t) =>
                  (0, r.jsxs)(
                    `span`,
                    {
                      children: [
                        t > 0 &&
                          (0, r.jsx)(`span`, {
                            className: `ui-cac__dot`,
                            children: ` · `,
                          }),
                        e,
                      ],
                    },
                    e,
                  ),
                ),
              }),
            ],
          }),
          (0, r.jsx)(`div`, {
            className: `ui-cac__text`,
            onPointerLeave: () => b(null),
            children: R.map((e, t) =>
              (0, r.jsx)(
                `p`,
                {
                  className: `ui-cac__p`,
                  dir: `auto`,
                  children: e.map(({ seg: e, index: t }) => {
                    let n = F[t],
                      i =
                        y &&
                        (y.segment === t ||
                          (y.segment === void 0 &&
                            n.some((e) => e.id === y.source)))
                          ? y.source
                          : void 0;
                    return (0, r.jsx)(
                      ee,
                      {
                        seg: e,
                        index: t,
                        marks: n,
                        state: ae(e, t),
                        lit: i,
                        openHere: x && n.some((e) => e.id === x) ? x : null,
                        previewId: $,
                        api: U,
                      },
                      t,
                    );
                  }),
                },
                t,
              ),
            ),
          }),
          (0, r.jsxs)(`div`, {
            className: `ui-cac__chips`,
            "data-all": A ? `` : void 0,
            ref: E,
            role: `list`,
            "aria-label": `Sources`,
            onPointerLeave: () => b(null),
            children: [
              t.slice(0, I).map((e, t) => {
                let n = K === e.id;
                return (0, r.jsx)(
                  `span`,
                  {
                    role: `listitem`,
                    className: `ui-cac__chip-item`,
                    children: (0, r.jsxs)(`button`, {
                      type: `button`,
                      className: `ui-cac__chip`,
                      "data-source": e.id,
                      "data-lit": n ? `` : void 0,
                      "data-dim": K && !n ? `` : void 0,
                      "aria-expanded": x === e.id,
                      "aria-controls": $,
                      "aria-label": `Source ${t + 1}: ${e.site} – ${e.title}`,
                      onPointerEnter: (t) =>
                        t.pointerType === `mouse` && b({ source: e.id }),
                      onFocus: () => b({ source: e.id }),
                      onBlur: () => b(null),
                      onKeyDown: G,
                      onClick: () => H(e.id),
                      children: [
                        (0, r.jsx)(h, { source: e }),
                        (0, r.jsx)(`span`, {
                          className: `ui-cac__chip-name`,
                          dir: `auto`,
                          title: e.site,
                          children: e.site,
                        }),
                        (0, r.jsx)(`span`, {
                          className: `ui-cac__chip-num`,
                          children: s.format(t + 1),
                        }),
                      ],
                    }),
                  },
                  e.id,
                );
              }),
              L > 0 &&
                (0, r.jsx)(`span`, {
                  role: `listitem`,
                  className: `ui-cac__chip-item`,
                  children: (0, r.jsxs)(`button`, {
                    type: `button`,
                    className: `ui-cac__more`,
                    "aria-label": `Show ${L} more ${L === 1 ? `source` : `sources`}`,
                    onKeyDown: G,
                    onClick: () => ne(!0),
                    children: [`+`, L],
                  }),
                }),
            ],
          }),
          (0, r.jsxs)(`div`, {
            className: `ui-cac__ruler`,
            ref: D,
            "aria-hidden": `true`,
            children: [
              t.map((e, t) =>
                (0, r.jsxs)(
                  `span`,
                  {
                    className: `ui-cac__chip`,
                    "data-chip": ``,
                    children: [
                      (0, r.jsx)(h, { source: e }),
                      (0, r.jsx)(`span`, {
                        className: `ui-cac__chip-name`,
                        children: e.site,
                      }),
                      (0, r.jsx)(`span`, {
                        className: `ui-cac__chip-num`,
                        children: t + 1,
                      }),
                    ],
                  },
                  e.id,
                ),
              ),
              (0, r.jsxs)(`span`, {
                className: `ui-cac__more`,
                "data-more": ``,
                children: [`+`, t.length],
              }),
            ],
          }),
          (0, r.jsx)(`div`, {
            id: $,
            className: `ui-cac__fold`,
            "data-open": x ? `` : void 0,
            inert: !x,
            role: `region`,
            "aria-label": Q ? `Source ${M(Q.id)}: ${Q.site}` : `Source`,
            children: (0, r.jsx)(`div`, {
              className: `ui-cac__clip`,
              children:
                Q &&
                (0, r.jsxs)(
                  `div`,
                  {
                    className: `ui-cac__preview`,
                    children: [
                      (0, r.jsxs)(`div`, {
                        className: `ui-cac__pv-head`,
                        children: [
                          (0, r.jsx)(h, { source: Q }),
                          (0, r.jsxs)(`span`, {
                            className: `ui-cac__pv-meta`,
                            children: [
                              (0, r.jsx)(`span`, {
                                className: `ui-cac__pv-domain`,
                                title: Q.url || Q.site,
                                children: o(Q.url) || Q.site,
                              }),
                              Q.date &&
                                (0, r.jsxs)(`span`, {
                                  className: `ui-cac__pv-date`,
                                  children: [
                                    (0, r.jsx)(`span`, {
                                      className: `ui-cac__dot`,
                                      children: ` · `,
                                    }),
                                    Q.date,
                                  ],
                                }),
                            ],
                          }),
                          (0, r.jsx)(`span`, {
                            className: `ui-cac__pv-num`,
                            children: s.format(M(Q.id)),
                          }),
                          (0, r.jsx)(`button`, {
                            type: `button`,
                            className: `ui-cac__close`,
                            "aria-label": `Close source`,
                            onClick: W,
                            children: (0, r.jsx)(p, { d: m.close }),
                          }),
                        ],
                      }),
                      (0, r.jsx)(`div`, {
                        className: `ui-cac__pv-title`,
                        dir: `auto`,
                        title: Q.title,
                        children: Q.title,
                      }),
                      Q.quote &&
                        (0, r.jsx)(`blockquote`, {
                          className: `ui-cac__quote`,
                          dir: `auto`,
                          children: d(
                            Q.quote,
                            Q.highlight,
                            V(Q.id)
                              .map((e) => e.text)
                              .join(` `),
                          ),
                        }),
                      (0, r.jsxs)(`div`, {
                        className: `ui-cac__pv-actions`,
                        children: [
                          Q.url
                            ? (0, r.jsxs)(`a`, {
                                className: `ui-cac__btn ui-cac__btn--main`,
                                href: Q.url,
                                target: `_blank`,
                                rel: `noreferrer noopener`,
                                onClick: (e) => {
                                  c && (e.preventDefault(), c(Q));
                                },
                                children: [
                                  (0, r.jsx)(p, { d: m.out }),
                                  `Open source`,
                                ],
                              })
                            : c &&
                              (0, r.jsxs)(`button`, {
                                type: `button`,
                                className: `ui-cac__btn ui-cac__btn--main`,
                                onClick: () => c(Q),
                                children: [
                                  (0, r.jsx)(p, { d: m.out }),
                                  `Open source`,
                                ],
                              }),
                          Q.quote &&
                            (0, r.jsxs)(`button`, {
                              type: `button`,
                              className: `ui-cac__btn`,
                              "data-done": w?.source === Q.id ? `` : void 0,
                              "aria-label": `Copy quote`,
                              onClick: () => re(Q),
                              children: [
                                (0, r.jsx)(
                                  `span`,
                                  {
                                    className: `ui-cac__btn-icon`,
                                    children: (0, r.jsx)(p, {
                                      d: w?.source === Q.id ? m.done : m.copy,
                                    }),
                                  },
                                  w?.source === Q.id ? `done` : `idle`,
                                ),
                                (0, r.jsx)(`span`, {
                                  className: `ui-cac__btn-text`,
                                  children:
                                    w?.source === Q.id
                                      ? `Copied`
                                      : `Copy quote`,
                                }),
                              ],
                            }),
                        ],
                      }),
                    ],
                  },
                  Q.id,
                ),
            }),
          }),
        ],
      }),
      (0, r.jsxs)(`div`, {
        className: `ui-cac__foot`,
        children: [
          (0, r.jsx)(`span`, {
            className: `ui-cac__caption`,
            "aria-live": `polite`,
            children: (0, r.jsx)(f, { id: X, tone: Z, children: Y }),
          }),
          u &&
            (0, r.jsxs)(`button`, {
              type: `button`,
              className: `ui-cac__action`,
              title: u.label,
              onClick: u.onClick,
              children: [
                (0, r.jsx)(`span`, {
                  className: `ui-cac__action-label`,
                  children: u.label,
                }),
                (0, r.jsx)(p, { d: m.arrow }),
              ],
            }),
        ],
      }),
    ],
  });
}
var te = "",
  v = [
    {
      id: `caching`,
      site: `Tokenwise`,
      title: `Prompt caching, explained: what gets stored and for how long`,
      url: `https://tokenwise.dev/blog/prompt-caching`,
      date: `Sep 18, 2026`,
      quote: `A cached prefix is read instead of recomputed. On prompts over 10,000 tokens this cut time to first token by up to 80% in our tests, and cached input is billed at a fraction of the normal rate.`,
      highlight: [
        `read instead of recomputed`,
        `cut time to first token by up to 80%`,
      ],
    },
    {
      id: `prompts`,
      site: `Latency Notes`,
      title: `Designing cache-friendly prompts`,
      url: `https://latencynotes.io/cache-friendly-prompts`,
      date: `Aug 2, 2026`,
      quote: `Keep the stable part – system prompt, tool definitions, long documents – at the very start, and put anything that changes per request after it. A single changed character early on invalidates everything behind it.`,
      highlight: [
        `at the very start`,
        `anything that changes per request after it`,
        `invalidates everything behind it`,
      ],
    },
    {
      id: `semantic`,
      site: `Inference Weekly`,
      title: `Semantic caching for LLM apps in production`,
      url: `https://inferenceweekly.com/semantic-caching`,
      date: `Jul 24, 2026`,
      quote: `For FAQ-style traffic, the semantic cache answered 31% of requests without calling the model at all, at a median of 40 ms. We only serve a stored answer above a similarity of 0.92.`,
      highlight: [`31% of requests`, `median of 40 ms`],
    },
  ],
  y = [
    {
      text: `The biggest win is prompt caching: the provider reuses the processed start of your prompt, so a long system prompt isn't recomputed on every call.`,
      cite: [`caching`],
    },
    {
      text: ` On prompts over 10K tokens that can cut time to first token by up to 80%.`,
      cite: [`caching`],
    },
    {
      text: ` It only works while that start stays identical, so put the system prompt, tools and long documents first and anything that changes per request last.`,
      cite: [`prompts`, `caching`],
    },
    {
      text: `For repeated questions, add a semantic cache in front of the model: close matches get a stored answer in about 40 ms,`,
      cite: [`semantic`],
      paragraph: !0,
    },
    {
      text: ` which covered nearly a third of FAQ-style traffic in one production setup.`,
      cite: [`semantic`],
    },
    {
      text: ` Stream the rest, so people see the first words while the answer is still being written.`,
    },
  ];
function b() {
  let e = (0, n.useRef)(null),
    t = (0, n.useRef)(!1),
    i = (0, n.useRef)(!1);
  (0, n.useEffect)(() => {
    let n = (t) => e.current?.querySelector(t),
      r = (t, n) => {
        t &&
          ((i.current = !0),
          t.dispatchEvent(
            new PointerEvent(n, {
              bubbles: !0,
              pointerType: `mouse`,
              relatedTarget: n === `pointerout` ? e.current : null,
            }),
          ),
          (i.current = !1));
      },
      a = (e) => n(`.ui-cac__marker[data-source="${e}"]`),
      o = [
        [700, () => r(a(`caching`), `pointerover`)],
        [2600, () => r(a(`caching`), `pointerout`)],
        [500, () => a(`prompts`)?.click()],
        [3800, () => n(`.ui-cac__close`)?.click()],
        [1800, () => {}],
      ],
      s = 0,
      c = 0,
      l = () => {
        t.current ||
          (c = window.setTimeout(() => {
            t.current || (o[s][1](), (s = (s + 1) % o.length), l());
          }, o[s][0]));
      };
    return (l(), () => window.clearTimeout(c));
  }, []);
  let a = () => {
    i.current || (t.current = !0);
  };
  return (0, r.jsx)(`div`, {
    ref: e,
    className: `ca-demo`,
    onPointerEnter: a,
    onPointerDownCapture: a,
    onKeyDownCapture: a,
    onFocusCapture: a,
    children: (0, r.jsx)(_, {
      segments: y,
      sources: v,
      pagesRead: 12,
      onOpenSource: () => {},
      action: { label: `Follow up`, onClick: () => {} },
    }),
  });
}
export const CitedAnswerDemo = b;
export default CitedAnswerDemo;
