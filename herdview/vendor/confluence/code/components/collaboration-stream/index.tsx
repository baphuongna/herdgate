// @ts-nocheck
"use client";
// Reconstructed from the public affectUI demo bundle for collaboration-stream.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

const n = React,
  r = JSXRuntime,
  i = `you`,
  a = () =>
    typeof window < `u` &&
    window.matchMedia(`(prefers-reduced-motion: reduce)`).matches,
  o = (e) => (Array.isArray(e) ? e : [e]),
  s = [0, 120, 240, 120, 240, 360, 240, 360, 480],
  c = (e) => {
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
  },
  l = [1, 1, 1, 1, 1, 1, 1, 1, 1],
  u = 3,
  ee = (e, t = 40) => {
    if (e.length <= t) return e;
    let n = Math.min(16, Math.floor(t / 2.5));
    return `${e.slice(0, t - n - 1).trimEnd()}…${e.slice(-n)}`;
  },
  d = [
    `rgba(0, 96, 226, 0.78)`,
    `rgba(166, 81, 240, 0.85)`,
    `rgba(20, 179, 240, 0.8)`,
    `rgba(242, 138, 46, 0.82)`,
    `rgba(95, 200, 138, 0.8)`,
    `rgba(238, 62, 158, 0.78)`,
  ],
  f = () =>
    (0, r.jsxs)(`svg`, {
      width: `12`,
      height: `12`,
      viewBox: `0 0 12 12`,
      fill: `none`,
      "aria-hidden": `true`,
      children: [
        (0, r.jsx)(`path`, {
          d: `M1.4 3.1c0-.72.58-1.3 1.3-1.3h1.72c.38 0 .73.19.94.5l.6.9h3.34c.72 0 1.3.58 1.3 1.3V6H1.4Z`,
          fill: `currentColor`,
        }),
        (0, r.jsx)(`path`, {
          d: `M1 6.95C.86 6.3 1.36 5.7 2.02 5.7h7.96c.66 0 1.16.6 1.02 1.25l-.5 2.4a1.3 1.3 0 0 1-1.27 1.05H2.77A1.3 1.3 0 0 1 1.5 9.35Z`,
          fill: `currentColor`,
          opacity: `0.45`,
        }),
      ],
    }),
  p = () =>
    (0, r.jsxs)(`svg`, {
      width: `12`,
      height: `12`,
      viewBox: `0 0 12 12`,
      fill: `none`,
      "aria-hidden": `true`,
      children: [
        (0, r.jsx)(`path`, {
          d: `M3.3 1h3.9L10 3.8v6.4c0 .72-.58 1.3-1.3 1.3H3.3c-.72 0-1.3-.58-1.3-1.3V2.3C2 1.58 2.58 1 3.3 1Z`,
          fill: `currentColor`,
          opacity: `0.45`,
        }),
        (0, r.jsx)(`path`, {
          d: `M7.2 1v1.8c0 .55.45 1 1 1H10Z`,
          fill: `currentColor`,
        }),
        (0, r.jsx)(`path`, {
          d: `M4 6.6h4M4 8.6h2.6`,
          stroke: `currentColor`,
          strokeWidth: `1.1`,
          strokeLinecap: `round`,
        }),
      ],
    }),
  m = () =>
    (0, r.jsxs)(`svg`, {
      width: `12`,
      height: `12`,
      viewBox: `0 0 12 12`,
      fill: `none`,
      "aria-hidden": `true`,
      children: [
        (0, r.jsx)(`path`, {
          d: `M3.3 1h3.9L10 3.8v6.4c0 .72-.58 1.3-1.3 1.3H3.3c-.72 0-1.3-.58-1.3-1.3V2.3C2 1.58 2.58 1 3.3 1Z`,
          fill: `currentColor`,
          opacity: `0.45`,
        }),
        (0, r.jsx)(`path`, {
          d: `M7.2 1v1.8c0 .55.45 1 1 1H10Z`,
          fill: `currentColor`,
        }),
        (0, r.jsx)(`rect`, {
          x: `3.4`,
          y: `5.6`,
          width: `2.3`,
          height: `1.6`,
          rx: `0.4`,
          fill: `currentColor`,
        }),
        (0, r.jsx)(`rect`, {
          x: `6.3`,
          y: `5.6`,
          width: `2.3`,
          height: `1.6`,
          rx: `0.4`,
          fill: `currentColor`,
        }),
        (0, r.jsx)(`rect`, {
          x: `3.4`,
          y: `7.8`,
          width: `2.3`,
          height: `1.6`,
          rx: `0.4`,
          fill: `currentColor`,
        }),
        (0, r.jsx)(`rect`, {
          x: `6.3`,
          y: `7.8`,
          width: `2.3`,
          height: `1.6`,
          rx: `0.4`,
          fill: `currentColor`,
        }),
      ],
    }),
  te = () =>
    (0, r.jsxs)(`svg`, {
      width: `12`,
      height: `12`,
      viewBox: `0 0 12 12`,
      fill: `none`,
      "aria-hidden": `true`,
      children: [
        (0, r.jsx)(`path`, {
          d: `M5.2 7.6 4.4 8.4a1.9 1.9 0 0 1-2.7-2.7l1.6-1.6a1.9 1.9 0 0 1 2.7 0`,
          stroke: `currentColor`,
          strokeWidth: `1.3`,
          strokeLinecap: `round`,
          opacity: `0.5`,
        }),
        (0, r.jsx)(`path`, {
          d: `M6.8 4.4l.8-.8a1.9 1.9 0 0 1 2.7 2.7L8.7 7.9a1.9 1.9 0 0 1-2.7 0`,
          stroke: `currentColor`,
          strokeWidth: `1.3`,
          strokeLinecap: `round`,
        }),
      ],
    }),
  h = () =>
    (0, r.jsxs)(`svg`, {
      width: `12`,
      height: `12`,
      viewBox: `0 0 12 12`,
      fill: `none`,
      "aria-hidden": `true`,
      children: [
        (0, r.jsx)(`path`, {
          d: `M3.8 3.6 1.6 6l2.2 2.4M8.2 3.6 10.4 6 8.2 8.4`,
          stroke: `currentColor`,
          strokeWidth: `1.3`,
          strokeLinecap: `round`,
          strokeLinejoin: `round`,
        }),
        (0, r.jsx)(`path`, {
          d: `M6.9 2.8 5.1 9.2`,
          stroke: `currentColor`,
          strokeWidth: `1.3`,
          strokeLinecap: `round`,
          opacity: `0.5`,
        }),
      ],
    });
function ne({ a: e }) {
  let t = g(e);
  if (!e.preview)
    return (0, r.jsxs)(`p`, {
      className: `ui-crsc__window-empty`,
      children: [`No preview for `, e.label],
    });
  if (t === `table`) {
    let [t, ...n] = e.preview
      .trim()
      .split(
        `
`,
      )
      .map((e) => e.split(`,`));
    return (0, r.jsxs)(`table`, {
      className: `ui-crsc__sheet`,
      children: [
        (0, r.jsx)(`thead`, {
          children: (0, r.jsx)(`tr`, {
            children: t.map((e, t) => (0, r.jsx)(`th`, { children: e }, t)),
          }),
        }),
        (0, r.jsx)(`tbody`, {
          children: n.map((e, t) =>
            (0, r.jsx)(
              `tr`,
              {
                children: e.map((e, t) => (0, r.jsx)(`td`, { children: e }, t)),
              },
              t,
            ),
          ),
        }),
      ],
    });
  }
  return t === `folder`
    ? (0, r.jsx)(`ul`, {
        className: `ui-crsc__tree`,
        children: e.preview
          .trim()
          .split(
            `
`,
          )
          .map((e, t) => {
            let n = /\/$/.test(e) ? f : p;
            return (0, r.jsxs)(`li`, { children: [(0, r.jsx)(n, {}), e] }, t);
          }),
      })
    : /\.md$/i.test(e.label)
      ? (0, r.jsx)(`div`, {
          className: `ui-crsc__doc`,
          children: e.preview
            .trim()
            .split(
              `
`,
            )
            .filter((e, t, n) => e || !/^#/.test(n[t - 1] ?? ``))
            .map((e, t) => {
              let n = /^#{1,3}\s+(.*)$/.exec(e);
              return n
                ? (0, r.jsx)(
                    `p`,
                    { className: `ui-crsc__doc-h`, children: n[1] },
                    t,
                  )
                : (0, r.jsx)(`p`, { children: e || `\xA0` }, t);
            }),
        })
      : (0, r.jsx)(`pre`, {
          className: `ui-crsc__doc`,
          "data-code":
            /\.(tsx?|jsx?|json|css|py)$/i.test(e.label) || t === `tool`
              ? ``
              : void 0,
          children: e.preview.trim(),
        });
}
var g = (e) =>
    e.kind ??
    (/\/$/.test(e.label)
      ? `folder`
      : /\.(csv|tsv|xlsx?)$/i.test(e.label)
        ? `table`
        : `file`),
  re = { file: p, folder: f, table: m, tool: h, link: te };
function ie({
  agents: e,
  messages: t,
  task: f,
  live: p = !1,
  selected: m,
  onSelectedChange: te,
  focusAgent: h,
  onFocusAgentChange: ie,
  maxHeight: oe = 520,
  logos: _,
  onSend: v,
  placeholder: se = `Message the agents – @ to name one`,
  title: y = `Agent chat`,
  className: ce,
}) {
  let b = new Map([...e.map((e) => [e.id, e]), [i, { id: i, name: `You` }]]),
    x = (e) => (e === `all` ? `everyone` : (b.get(e)?.name ?? e)),
    S = ({ id: t, busy: n }) => {
      let a = b.get(t);
      if (a?.avatar)
        return (0, r.jsx)(`span`, {
          className: `ui-crsc__logo`,
          "data-busy": n ? `` : void 0,
          "aria-hidden": `true`,
          children: a.avatar,
        });
      let o = t === i ? l : c(t),
        u = e.findIndex((e) => e.id === t);
      return (0, r.jsx)(`span`, {
        className: `ui-crsc__mark`,
        "data-busy": n ? `` : void 0,
        "data-you": t === i ? `` : void 0,
        style: { "--ui-crsc-c": u < 0 ? void 0 : d[u % d.length] },
        "aria-hidden": `true`,
        children: o.map((e, t) =>
          (0, r.jsx)(
            `i`,
            {
              "data-on": e ? `` : void 0,
              style: { animationDelay: `${s[t]}ms` },
            },
            t,
          ),
        ),
      });
    },
    le = Object.keys(_ ?? {}).sort((e, t) => t.length - e.length),
    ue = le.length
      ? RegExp(
          `\\b(${le.map((e) => e.replace(/[.*+?^${}()|[\]\\]/g, `\\$&`)).join(`|`)})\\b`,
          `g`,
        )
      : null,
    de = (e) =>
      !ue || !_
        ? e
        : e
            .split(ue)
            .map((e, t) =>
              t % 2
                ? (0, r.jsxs)(
                    `span`,
                    {
                      className: `ui-crsc__co`,
                      children: [
                        (0, r.jsx)(`span`, {
                          className: `ui-crsc__co-logo`,
                          "aria-hidden": `true`,
                          children: _[e],
                        }),
                        e,
                      ],
                    },
                    t,
                  )
                : e,
            ),
    [fe, pe] = (0, n.useState)(null),
    C = m === void 0 ? fe : m,
    w = (e) => {
      (pe(e), te?.(e));
    },
    [me, he] = (0, n.useState)(null),
    T = h === void 0 ? me : h,
    E = (e) => {
      (he(e), ie?.(e));
    },
    D = new Map(t.map((e) => [e.id, e])),
    O = C && D.has(C) ? C : null,
    ge = (e, t) =>
      e.from === t ||
      o(e.to).includes(t) ||
      (o(e.to).includes(`all`) && e.from !== t),
    _e = (e) => (O ? e.id === O : !T || ge(e, T)),
    k = !!O || !!T,
    A = (0, n.useRef)(null),
    [ve, ye] = (0, n.useState)(!0),
    [be, j] = (0, n.useState)(0),
    xe = (0, n.useRef)(t.length);
  (0, n.useLayoutEffect)(() => {
    let e = A.current,
      n = t.length - xe.current;
    ((xe.current = t.length),
      e &&
        (ve
          ? e.scrollTo({
              top: e.scrollHeight,
              behavior: a() || n <= 0 ? `auto` : `smooth`,
            })
          : n > 0 && j((e) => e + n)));
  }, [t.length, t.at(-1)?.typing]);
  let Se = () => {
      let e = A.current;
      if (!e) return;
      let t = e.scrollHeight - e.scrollTop - e.clientHeight < 24;
      (ye(t), t && j(0));
    },
    Ce = () => {
      let e = A.current;
      (e?.scrollTo({ top: e.scrollHeight, behavior: a() ? `auto` : `smooth` }),
        j(0));
    },
    M = (0, n.useRef)(new Map()),
    [N, P] = (0, n.useState)(null),
    F = N && D.has(N) ? N : t.at(-1)?.id,
    we = (e, n) => {
      let r =
        e.key === `ArrowDown`
          ? n + 1
          : e.key === `ArrowUp`
            ? n - 1
            : e.key === `Home`
              ? 0
              : e.key === `End`
                ? t.length - 1
                : -2;
      if (r !== -2) {
        e.preventDefault();
        let n = t[Math.max(0, Math.min(t.length - 1, r))];
        (P(n.id), M.current.get(n.id)?.focus());
        return;
      }
      if (e.key === `Enter` || e.key === ` `) {
        e.preventDefault();
        let r = t[n].id;
        (E(null), w(C === r ? null : r));
      }
      e.key === `Escape` && k && (e.preventDefault(), w(null), E(null));
    },
    [Te, Ee] = (0, n.useState)(null),
    De = (e) => {
      let t = M.current.get(e);
      t &&
        (t.scrollIntoView({
          block: `nearest`,
          behavior: a() ? `auto` : `smooth`,
        }),
        P(e),
        Ee(e),
        window.setTimeout(() => Ee((t) => (t === e ? null : t)), 1400));
    },
    Oe = (0, n.useRef)(new Set()),
    ke = (0, n.useRef)(!1),
    Ae = new Set(
      ke.current ? t.filter((e) => !Oe.current.has(e.id)).map((e) => e.id) : [],
    );
  (0, n.useLayoutEffect)(() => {
    ke.current = !0;
    for (let e of t) Oe.current.add(e.id);
  });
  let I = (0, n.useRef)(null),
    L = (0, n.useRef)(null),
    je = (0, n.useRef)(null),
    [R, Me] = (0, n.useState)(null),
    Ne = (e, t, n) => {
      ((je.current = n), Me({ a: e, m: t }));
    },
    z = () => {
      (Me(null), je.current?.focus({ preventScroll: !0 }));
    };
  ((0, n.useEffect)(() => {
    R &&
      L.current
        ?.querySelector(`.ui-crsc__preview-close`)
        ?.focus({ preventScroll: !0 });
  }, [R]),
    (0, n.useEffect)(() => {
      if (!k) return;
      let e = (e) => {
        let t = e.target;
        L.current?.contains(t) ||
          (O && !M.current.get(O)?.contains(t) && w(null),
          I.current && !I.current.contains(t) && E(null));
      };
      return (
        document.addEventListener(`pointerdown`, e),
        () => document.removeEventListener(`pointerdown`, e)
      );
    }));
  let B = (0, n.useRef)(null),
    [Pe, Fe] = (0, n.useState)(null),
    [Ie, Le] = (0, n.useState)(``),
    V = () => {
      let e = B.current;
      if (!e) return;
      let t = e.scrollLeft > 1,
        n = e.scrollLeft + e.clientWidth < e.scrollWidth - 1;
      Le(t && n ? `both` : t ? `start` : n ? `end` : ``);
    };
  (0, n.useEffect)(() => {
    let e = B.current;
    if (!e) return;
    V();
    let t = new ResizeObserver(V);
    return (t.observe(e), () => t.disconnect());
  });
  let Re = (e) => {
      let t = [...(B.current?.querySelectorAll(`.ui-crsc__tab`) ?? [])],
        n = t.indexOf(document.activeElement),
        r = B.current && getComputedStyle(B.current).direction === `rtl`,
        i =
          e.key === `Home`
            ? 0
            : e.key === `End`
              ? t.length - 1
              : e.key === (r ? `ArrowLeft` : `ArrowRight`)
                ? n + 1
                : e.key === (r ? `ArrowRight` : `ArrowLeft`)
                  ? n - 1
                  : null;
      if (i === null || n < 0) return;
      e.preventDefault();
      let a = t[Math.max(0, Math.min(t.length - 1, i))];
      (a.focus(), a.scrollIntoView({ block: `nearest`, inline: `nearest` }));
    },
    ze = new Set(
      t.filter((e) => e.from === i && e.replyTo).map((e) => e.replyTo),
    ),
    Be = (e) =>
      e.kind === `question` &&
      !e.typing &&
      o(e.to).includes(i) &&
      !ze.has(e.id),
    H = (0, n.useRef)(null),
    [U, W] = (0, n.useState)(``),
    [G, K] = (0, n.useState)(null),
    [q, J] = (0, n.useState)(null),
    [Y, X] = (0, n.useState)(!1),
    [Ve, Z] = (0, n.useState)(0),
    He = (e) => {
      (K(e), w(null), requestAnimationFrame(() => H.current?.focus()));
    },
    Ue = (e) => {
      let t = e.value.slice(0, e.selectionStart ?? e.value.length),
        n = /(?:^|\s)@([^\s@]*)$/.exec(t);
      (J(n ? n[1] : null), Z(0));
    },
    Q = Y
      ? e.slice(0, 6)
      : q === null
        ? []
        : e
            .filter((e) => e.name.toLowerCase().includes(q.toLowerCase()))
            .slice(0, 6),
    We = (Y || q !== null) && Q.length > 0,
    Ge = (e) => {
      let t = H.current;
      if (!t) return;
      let n = t.selectionStart ?? U.length,
        r = U.slice(0, n),
        i = Y
          ? `${r}${r && !/\s$/.test(r) ? ` ` : ``}@${e.name} `
          : r.replace(/@([^\s@]*)$/, `@${e.name} `),
        a = i + U.slice(n);
      (W(a),
        J(null),
        X(!1),
        requestAnimationFrame(() => {
          (t.focus(), t.setSelectionRange(i.length, i.length));
        }));
    },
    Ke = [...e]
      .sort((e, t) => t.name.length - e.name.length)
      .filter((e) => U.toLowerCase().includes(`@${e.name.toLowerCase()}`)),
    $ = [
      ...new Set([
        ...(G ? [G.from] : []),
        ...e.filter((e) => Ke.includes(e)).map((e) => e.id),
      ]),
    ].filter((e) => e !== i),
    qe = () => {
      let e = U.trim();
      e &&
        v &&
        (v({ text: e, to: $.length ? $ : [`all`], replyTo: G?.id }),
        W(``),
        K(null),
        J(null),
        X(!1));
    },
    Je = (e) => {
      if (We) {
        if (e.key === `ArrowDown` || e.key === `ArrowUp`) {
          (e.preventDefault(),
            Z(
              (t) =>
                (t + (e.key === `ArrowDown` ? 1 : Q.length - 1)) % Q.length,
            ));
          return;
        }
        if (e.key === `Enter` || e.key === `Tab`) {
          (e.preventDefault(), Ge(Q[Ve]));
          return;
        }
        if (e.key === `Escape`) {
          (e.preventDefault(), J(null), X(!1));
          return;
        }
      }
      if (e.key === `Escape` && G) {
        (e.preventDefault(), K(null));
        return;
      }
      e.key === `Enter` && !e.shiftKey && (e.preventDefault(), qe());
    },
    Ye = [];
  for (let e of t)
    e.kind !== `spawn` &&
      b.has(e.from) &&
      !Ye.includes(e.from) &&
      Ye.push(e.from);
  return (0, r.jsxs)(`div`, {
    ref: I,
    className: [`ui-crsc`, ce].filter(Boolean).join(` `),
    "data-picking": k ? `` : void 0,
    children: [
      (0, r.jsxs)(`div`, {
        className: `ui-crsc__top`,
        children: [
          (0, r.jsxs)(`div`, {
            ref: B,
            className: `ui-crsc__tabs`,
            role: `toolbar`,
            "aria-label": f
              ? `${y}: ${f} – show messages of`
              : `${y} – show messages of`,
            "data-more": Ie || void 0,
            onScroll: V,
            onKeyDown: Re,
            children: [
              (0, r.jsx)(`button`, {
                type: `button`,
                className: `ui-crsc__tab`,
                "aria-pressed": !T,
                tabIndex: Pe === null ? 0 : -1,
                onFocus: () => Fe(null),
                onClick: () => (E(null), w(null)),
                children: `Everyone`,
              }),
              Ye.map((e) =>
                (0, r.jsxs)(
                  `button`,
                  {
                    type: `button`,
                    className: `ui-crsc__tab`,
                    "aria-pressed": T === e,
                    tabIndex: Pe === e ? 0 : -1,
                    onFocus: () => Fe(e),
                    title: b.get(e)?.model
                      ? `${x(e)} · ${b.get(e)?.model}`
                      : x(e),
                    onClick: () => {
                      (w(null), E(T === e ? null : e));
                    },
                    children: [
                      (0, r.jsx)(S, { id: e }),
                      (0, r.jsx)(`span`, {
                        className: `ui-crsc__tab-name`,
                        dir: `auto`,
                        children: x(e),
                      }),
                    ],
                  },
                  e,
                ),
              ),
            ],
          }),
          p &&
            (0, r.jsxs)(`span`, {
              className: `ui-crsc__live`,
              children: [
                (0, r.jsx)(`span`, {
                  className: `ui-crsc__pulse`,
                  "aria-hidden": `true`,
                }),
                `Live`,
              ],
            }),
        ],
      }),
      (0, r.jsxs)(`div`, {
        className: `ui-crsc__panel`,
        children: [
          (0, r.jsx)(`div`, {
            ref: A,
            className: `ui-crsc__scroll`,
            style: v ? { height: oe } : { maxHeight: oe },
            onScroll: Se,
            children:
              t.length === 0
                ? (0, r.jsx)(`p`, {
                    className: `ui-crsc__empty`,
                    children: p
                      ? `Waiting for the first message…`
                      : `No messages in this run`,
                  })
                : (0, r.jsx)(`div`, {
                    className: `ui-crsc__stream`,
                    role: `log`,
                    "aria-label": y,
                    "aria-live": p ? `polite` : void 0,
                    children: t.map((e, n) => {
                      let s = o(e.to),
                        c = s.includes(`all`)
                          ? `everyone`
                          : s.map(x).join(`, `),
                        l = t[n - 1],
                        d =
                          !!l &&
                          l.kind !== `spawn` &&
                          e.kind !== `spawn` &&
                          l.from === e.from &&
                          o(l.to).join() === s.join() &&
                          !l.typing,
                        f = {
                          ref: (t) => {
                            t ? M.current.set(e.id, t) : M.current.delete(e.id);
                          },
                          tabIndex: F === e.id ? 0 : -1,
                          "data-fresh": Ae.has(e.id) ? `` : void 0,
                          "data-kept": k && _e(e) ? `` : void 0,
                          onFocus: (t) =>
                            t.target === t.currentTarget && P(e.id),
                          onKeyDown: (e) => we(e, n),
                          onClick: () => {
                            (P(e.id), E(null));
                            let t = C !== e.id;
                            (w(t ? e.id : null),
                              t &&
                                e.details &&
                                window.setTimeout(
                                  () =>
                                    M.current
                                      .get(e.id)
                                      ?.querySelector(`.ui-crsc__more`)
                                      ?.scrollIntoView({
                                        block: `nearest`,
                                        behavior: a() ? `auto` : `smooth`,
                                      }),
                                  340,
                                ));
                          },
                        };
                      if (e.kind === `spawn`)
                        return (0, r.jsx)(
                          `div`,
                          {
                            ...f,
                            className: `ui-crsc__system`,
                            "aria-label": `${x(e.from)} started ${c}: ${e.text}`,
                            children: (0, r.jsxs)(`span`, {
                              className: `ui-crsc__system-text`,
                              dir: `auto`,
                              title: e.text,
                              children: [
                                x(e.from),
                                ` started `,
                                (0, r.jsx)(`span`, {
                                  className: `ui-crsc__system-name`,
                                  children: c,
                                }),
                              ],
                            }),
                          },
                          e.id,
                        );
                      let p =
                        e.replyTo && e.replyTo !== l?.id
                          ? D.get(e.replyTo)
                          : void 0;
                      return (0, r.jsxs)(
                        `div`,
                        {
                          ...f,
                          className: `ui-crsc__msg`,
                          "data-you": e.from === i ? `` : void 0,
                          "data-flash": Te === e.id ? `` : void 0,
                          "data-same": d ? `` : void 0,
                          "data-typing": e.typing ? `` : void 0,
                          "data-selected": C === e.id ? `` : void 0,
                          "aria-current": C === e.id ? `true` : void 0,
                          "aria-label": `${x(e.from)} to ${c}${e.at ? `, ${e.at}` : ``}: ${e.typing ? `writing…` : e.text}`,
                          children: [
                            (0, r.jsx)(`span`, {
                              className: `ui-crsc__side`,
                              children:
                                !d &&
                                (0, r.jsx)(S, { id: e.from, busy: e.typing }),
                            }),
                            (0, r.jsxs)(`div`, {
                              className: `ui-crsc__body`,
                              children: [
                                !d &&
                                  (0, r.jsxs)(`div`, {
                                    className: `ui-crsc__head`,
                                    children: [
                                      (0, r.jsx)(`span`, {
                                        className: `ui-crsc__from`,
                                        dir: `auto`,
                                        children: x(e.from),
                                      }),
                                      e.kind === `handoff` &&
                                        (0, r.jsx)(`span`, {
                                          className: `ui-crsc__tag`,
                                          children: `Handoff`,
                                        }),
                                      Be(e) &&
                                        (0, r.jsx)(`span`, {
                                          className: `ui-crsc__needs`,
                                          children: `Needs you`,
                                        }),
                                      Be(e) &&
                                        v &&
                                        (0, r.jsx)(`button`, {
                                          type: `button`,
                                          className: `ui-crsc__reply`,
                                          tabIndex: F === e.id ? 0 : -1,
                                          "aria-label": `Reply to ${x(e.from)}`,
                                          onPointerDown: (e) =>
                                            e.stopPropagation(),
                                          onClick: (t) => {
                                            (t.stopPropagation(), He(e));
                                          },
                                          children: `Reply`,
                                        }),
                                      e.at &&
                                        !e.typing &&
                                        (0, r.jsx)(`span`, {
                                          className: `ui-crsc__at`,
                                          children: e.at,
                                        }),
                                    ],
                                  }),
                                p &&
                                  (0, r.jsxs)(`button`, {
                                    type: `button`,
                                    className: `ui-crsc__quote`,
                                    tabIndex: -1,
                                    "aria-label": `Replying to ${x(p.from)}: ${p.text} – show it`,
                                    onClick: (e) => {
                                      (e.stopPropagation(), De(p.id));
                                    },
                                    children: [
                                      (0, r.jsxs)(`span`, {
                                        className: `ui-crsc__quote-name`,
                                        dir: `auto`,
                                        children: [
                                          s.includes(p.from) &&
                                            (0, r.jsx)(`span`, {
                                              className: `ui-crsc__quote-to`,
                                              children: `to`,
                                            }),
                                          (0, r.jsx)(S, { id: p.from }),
                                          x(p.from),
                                        ],
                                      }),
                                      (0, r.jsx)(`span`, {
                                        className: `ui-crsc__quote-text`,
                                        dir: `auto`,
                                        children: p.text,
                                      }),
                                    ],
                                  }),
                                !p &&
                                  !d &&
                                  (0, r.jsx)(`span`, {
                                    className: `ui-crsc__quote`,
                                    "data-only": ``,
                                    children: (0, r.jsxs)(`span`, {
                                      className: `ui-crsc__quote-name`,
                                      dir: `auto`,
                                      children: [
                                        (0, r.jsx)(`span`, {
                                          className: `ui-crsc__quote-to`,
                                          children: `to`,
                                        }),
                                        s.includes(`all`)
                                          ? `Everyone`
                                          : s
                                              .slice(0, s.length > u ? 2 : u)
                                              .map((e) =>
                                                (0, r.jsxs)(
                                                  `span`,
                                                  {
                                                    className: `ui-crsc__quote-who`,
                                                    children: [
                                                      (0, r.jsx)(S, { id: e }),
                                                      x(e),
                                                    ],
                                                  },
                                                  e,
                                                ),
                                              ),
                                        !s.includes(`all`) &&
                                          s.length > u &&
                                          (0, r.jsxs)(`span`, {
                                            className: `ui-crsc__quote-more`,
                                            title: s.map(x).join(`, `),
                                            children: [`+`, s.length - u + 1],
                                          }),
                                      ],
                                    }),
                                  }),
                                e.typing
                                  ? (0, r.jsx)(`span`, {
                                      className: `ui-crsc__shimmer`,
                                      "data-text": `Writing…`,
                                      children: `Writing…`,
                                    })
                                  : e.text &&
                                    (0, r.jsx)(`p`, {
                                      className: `ui-crsc__text`,
                                      dir: `auto`,
                                      children: de(e.text),
                                    }),
                                !e.typing &&
                                  e.attachments &&
                                  e.attachments.length > 0 &&
                                  (0, r.jsx)(`div`, {
                                    className: `ui-crsc__files`,
                                    dir: `auto`,
                                    children: e.attachments.map((t, n) => {
                                      let i = re[g(t)];
                                      return (0, r.jsxs)(
                                        `button`,
                                        {
                                          type: `button`,
                                          className: `ui-crsc__file`,
                                          title: t.label,
                                          "aria-label": `Open ${t.label}`,
                                          "aria-haspopup": `dialog`,
                                          tabIndex: F === e.id ? 0 : -1,
                                          onKeyDown: (e) => e.stopPropagation(),
                                          onClick: (n) => {
                                            (n.stopPropagation(),
                                              Ne(t, e, n.currentTarget));
                                          },
                                          children: [
                                            (0, r.jsx)(i, {}),
                                            (0, r.jsx)(`span`, {
                                              className: `ui-crsc__file-name`,
                                              dir: `auto`,
                                              children:
                                                g(t) === `link` ||
                                                g(t) === `tool`
                                                  ? t.label
                                                  : ee(t.label),
                                            }),
                                          ],
                                        },
                                        n,
                                      );
                                    }),
                                  }),
                              ],
                            }),
                            e.details &&
                              (0, r.jsx)(`div`, {
                                className: `ui-crsc__more`,
                                "data-open": C === e.id ? `` : void 0,
                                inert: C !== e.id || void 0,
                                children: (0, r.jsxs)(`div`, {
                                  className: `ui-crsc__card`,
                                  onClick: (e) => e.stopPropagation(),
                                  children: [
                                    e.details.facts &&
                                      e.details.facts.length > 0 &&
                                      (0, r.jsx)(`dl`, {
                                        className: `ui-crsc__facts`,
                                        children: e.details.facts.map((e, t) =>
                                          (0, r.jsxs)(
                                            `div`,
                                            {
                                              children: [
                                                (0, r.jsx)(`dt`, {
                                                  children: e.label,
                                                }),
                                                (0, r.jsx)(`dd`, {
                                                  children: e.value,
                                                }),
                                              ],
                                            },
                                            t,
                                          ),
                                        ),
                                      }),
                                    e.details.items &&
                                      e.details.items.length > 0 &&
                                      (0, r.jsx)(`ul`, {
                                        className: `ui-crsc__items`,
                                        children: e.details.items.map((e, t) =>
                                          (0, r.jsxs)(
                                            `li`,
                                            {
                                              className: `ui-crsc__item`,
                                              children: [
                                                (0, r.jsx)(`span`, {
                                                  className: `ui-crsc__tile`,
                                                  "aria-hidden": `true`,
                                                  children:
                                                    e.icon ??
                                                    (0, r.jsx)(`span`, {
                                                      className: `ui-crsc__tile-dot`,
                                                    }),
                                                }),
                                                (0, r.jsx)(`span`, {
                                                  className: `ui-crsc__item-label`,
                                                  dir: `auto`,
                                                  title: e.label,
                                                  children: e.label,
                                                }),
                                                e.detail &&
                                                  (0, r.jsx)(`span`, {
                                                    className: `ui-crsc__item-detail`,
                                                    dir: `auto`,
                                                    title: e.detail,
                                                    children: e.detail,
                                                  }),
                                              ],
                                            },
                                            t,
                                          ),
                                        ),
                                      }),
                                  ],
                                }),
                              }),
                          ],
                        },
                        e.id,
                      );
                    }),
                  }),
          }),
          be > 0 &&
            (0, r.jsxs)(`button`, {
              type: `button`,
              className: `ui-crsc__new`,
              onClick: Ce,
              children: [be, ` new ↓`],
            }),
        ],
      }),
      v &&
        (0, r.jsxs)(`div`, {
          className: `ui-crsc__composer`,
          children: [
            We &&
              (0, r.jsx)(`ul`, {
                className: `ui-crsc__menu`,
                role: `listbox`,
                "aria-label": `Agents`,
                children: Q.map((e, t) =>
                  (0, r.jsxs)(
                    `li`,
                    {
                      role: `option`,
                      "aria-selected": t === Ve,
                      className: `ui-crsc__option`,
                      onPointerDown: (t) => {
                        (t.preventDefault(), Ge(e));
                      },
                      onPointerEnter: () => Z(t),
                      children: [
                        (0, r.jsx)(S, { id: e.id }),
                        (0, r.jsx)(`span`, { dir: `auto`, children: e.name }),
                        e.model &&
                          (0, r.jsx)(`span`, {
                            className: `ui-crsc__option-model`,
                            children: e.model,
                          }),
                      ],
                    },
                    e.id,
                  ),
                ),
              }),
            (0, r.jsxs)(`div`, {
              className: `ui-crsc__write`,
              onClick: () => H.current?.focus(),
              children: [
                G &&
                  (0, r.jsxs)(`div`, {
                    className: `ui-crsc__quote ui-crsc__quote--draft`,
                    children: [
                      (0, r.jsxs)(`span`, {
                        className: `ui-crsc__quote-name`,
                        dir: `auto`,
                        children: [
                          (0, r.jsx)(`span`, {
                            className: `ui-crsc__quote-to`,
                            children: `to`,
                          }),
                          (0, r.jsx)(S, { id: G.from }),
                          x(G.from),
                          (0, r.jsx)(`button`, {
                            type: `button`,
                            className: `ui-crsc__unreply`,
                            "aria-label": `Don't reply to this message`,
                            onClick: () => K(null),
                            children: `×`,
                          }),
                        ],
                      }),
                      (0, r.jsx)(`span`, {
                        className: `ui-crsc__quote-text`,
                        dir: `auto`,
                        children: G.text,
                      }),
                    ],
                  }),
                (0, r.jsx)(`textarea`, {
                  ref: H,
                  className: `ui-crsc__field`,
                  rows: 1,
                  value: U,
                  placeholder: G ? `Answer ${x(G.from)}…` : se,
                  "aria-label": `Message the agents`,
                  "aria-autocomplete": `list`,
                  "aria-expanded": We,
                  onChange: (e) => {
                    (W(e.target.value), X(!1), Ue(e.target));
                  },
                  onBlur: () => X(!1),
                  onSelect: (e) => Ue(e.currentTarget),
                  onKeyDown: Je,
                }),
                (0, r.jsxs)(`div`, {
                  className: `ui-crsc__tools`,
                  children: [
                    (0, r.jsx)(`button`, {
                      type: `button`,
                      className: `ui-crsc__at-btn`,
                      "aria-label": `Name an agent`,
                      "aria-expanded": Y,
                      onPointerDown: (e) => e.preventDefault(),
                      onClick: () => {
                        (H.current?.focus(), J(null), Z(0), X((e) => !e));
                      },
                      children: `@`,
                    }),
                    (0, r.jsx)(`span`, {
                      className: `ui-crsc__for`,
                      children: $.length
                        ? (0, r.jsxs)(r.Fragment, {
                            children: [
                              `to`,
                              ` `,
                              $.slice(0, $.length > u ? 2 : u).map((e) =>
                                (0, r.jsxs)(
                                  `span`,
                                  {
                                    className: `ui-crsc__for-who`,
                                    children: [(0, r.jsx)(S, { id: e }), x(e)],
                                  },
                                  e,
                                ),
                              ),
                              $.length > u &&
                                (0, r.jsxs)(`span`, {
                                  className: `ui-crsc__for-more`,
                                  title: $.map(x).join(`, `),
                                  children: [`+`, $.length - u + 1],
                                }),
                            ],
                          })
                        : `to everyone`,
                    }),
                    (0, r.jsx)(`button`, {
                      type: `button`,
                      className: `ui-crsc__send`,
                      "aria-label": `Send`,
                      disabled: !U.trim(),
                      onClick: qe,
                      children: (0, r.jsxs)(`svg`, {
                        viewBox: `0 0 24 24`,
                        fill: `none`,
                        "aria-hidden": `true`,
                        children: [
                          (0, r.jsx)(`path`, {
                            d: `M12 5.5V19`,
                            stroke: `currentColor`,
                            strokeWidth: `1.8`,
                            strokeLinecap: `round`,
                            strokeLinejoin: `round`,
                          }),
                          (0, r.jsx)(`path`, {
                            d: `M18 11C18 11 13.5811 5.00001 12 5C10.4188 4.99999 6 11 6 11`,
                            stroke: `currentColor`,
                            strokeWidth: `1.8`,
                            strokeLinecap: `round`,
                            strokeLinejoin: `round`,
                          }),
                        ],
                      }),
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
      R &&
        (0, r.jsx)(`div`, {
          className: `ui-crsc__preview`,
          onPointerDown: (e) => {
            e.target === e.currentTarget && z();
          },
          children: (0, r.jsxs)(`div`, {
            ref: L,
            className: `ui-crsc__window`,
            role: `dialog`,
            "aria-modal": `true`,
            "aria-label": R.a.label,
            onKeyDown: (e) => {
              if (e.key === `Escape`)
                (e.preventDefault(), e.stopPropagation(), z());
              else if (e.key === `Tab`) {
                let t = [
                    ...(L.current?.querySelectorAll(`button, [tabindex='0']`) ??
                      []),
                  ],
                  n = t.indexOf(document.activeElement);
                (e.shiftKey ? n <= 0 : n === t.length - 1) &&
                  (e.preventDefault(),
                  t[e.shiftKey ? t.length - 1 : 0]?.focus());
              }
            },
            children: [
              (0, r.jsxs)(`div`, {
                className: `ui-crsc__window-head`,
                children: [
                  (0, r.jsx)(`span`, {
                    className: `ui-crsc__window-icon`,
                    children: (() => {
                      let e = re[g(R.a)];
                      return (0, r.jsx)(e, {});
                    })(),
                  }),
                  (0, r.jsxs)(`span`, {
                    className: `ui-crsc__window-title`,
                    children: [
                      (0, r.jsx)(`span`, {
                        className: `ui-crsc__window-name`,
                        dir: `auto`,
                        children: R.a.label,
                      }),
                      (0, r.jsxs)(`span`, {
                        className: `ui-crsc__window-meta`,
                        children: [
                          (0, r.jsx)(S, { id: R.m.from }),
                          x(R.m.from),
                          R.m.at &&
                            (0, r.jsxs)(r.Fragment, {
                              children: [` · `, R.m.at],
                            }),
                          R.a.meta &&
                            (0, r.jsxs)(r.Fragment, {
                              children: [` · `, R.a.meta],
                            }),
                        ],
                      }),
                    ],
                  }),
                  (0, r.jsx)(`button`, {
                    type: `button`,
                    className: `ui-crsc__preview-close`,
                    "aria-label": `Close preview`,
                    onClick: z,
                    children: (0, r.jsx)(`svg`, {
                      viewBox: `0 0 24 24`,
                      fill: `none`,
                      "aria-hidden": `true`,
                      children: (0, r.jsx)(`path`, {
                        d: `M18 6L6 18M6 6L18 18`,
                        stroke: `currentColor`,
                        strokeWidth: `1.8`,
                        strokeLinecap: `round`,
                      }),
                    }),
                  }),
                ],
              }),
              (0, r.jsx)(`div`, {
                className: `ui-crsc__window-body`,
                tabIndex: 0,
                children: (0, r.jsx)(ne, { a: R.a }),
              }),
            ],
          }),
        }),
    ],
  });
}
var ae = "";
export const CollaborationStream = ie;
export default CollaborationStream;
