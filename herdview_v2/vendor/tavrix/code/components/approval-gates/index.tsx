// @ts-nocheck
"use client";
// Reconstructed from the public upstream demo bundle for approval-gates.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

const n = React,
  r = JSXRuntime,
  i = {
    tool: `Tool call`,
    file: `File change`,
    agent: `Sub-agent`,
    message: `Message`,
  },
  a = {
    tool: `Arguments`,
    file: `Changes`,
    agent: `Prompt`,
    message: `Message`,
  },
  o = {
    approved: `Approved`,
    edited: `Approved with changes`,
    rejected: `Rejected`,
  },
  s = 2,
  c = 360,
  l = () =>
    typeof window < `u` &&
    window.matchMedia(`(prefers-reduced-motion: reduce)`).matches,
  u = (e, t, n = `${t}s`) => `${e.toLocaleString(`en-US`)} ${e === 1 ? t : n}`,
  d = (e) =>
    e
      .split(/\s+/)
      .map((e) => Array.from(e.replace(/^[^\p{L}\p{N}]+/u, ``))[0])
      .filter(Boolean)
      .slice(0, 2)
      .join(``)
      .toUpperCase() || `?`,
  ee = () =>
    (0, r.jsxs)(`svg`, {
      width: `16`,
      height: `16`,
      viewBox: `0 0 16 16`,
      fill: `none`,
      "aria-hidden": `true`,
      children: [
        (0, r.jsx)(`rect`, {
          x: `3.4`,
          y: `1.6`,
          width: `9.2`,
          height: `3`,
          rx: `1.2`,
          fill: `currentColor`,
          opacity: `0.3`,
        }),
        (0, r.jsx)(`rect`, {
          x: `2.2`,
          y: `3.6`,
          width: `11.6`,
          height: `3.4`,
          rx: `1.3`,
          fill: `currentColor`,
          opacity: `0.55`,
        }),
        (0, r.jsx)(`rect`, {
          x: `1`,
          y: `6.2`,
          width: `14`,
          height: `8.2`,
          rx: `2`,
          fill: `currentColor`,
        }),
      ],
    }),
  f = () =>
    (0, r.jsxs)(`svg`, {
      width: `11`,
      height: `11`,
      viewBox: `0 0 24 24`,
      fill: `none`,
      "aria-hidden": `true`,
      children: [
        (0, r.jsx)(`path`, {
          d: `M4.27 18.84C4.49 20.52 5.88 21.82 7.56 21.9C8.98 21.97 10.42 22 12 22C13.58 22 15.02 21.97 16.44 21.9C18.12 21.82 19.51 20.52 19.73 18.84C19.88 17.75 20 16.64 20 15.5C20 14.36 19.88 13.25 19.73 12.16C19.51 10.49 18.12 9.18 16.44 9.1C15.02 9.03 13.58 9 12 9C10.42 9 8.98 9.03 7.56 9.1C5.88 9.18 4.49 10.49 4.27 12.16C4.12 13.25 4 14.36 4 15.5C4 16.64 4.12 17.75 4.27 18.84Z`,
          stroke: `currentColor`,
          strokeWidth: `2`,
        }),
        (0, r.jsx)(`path`, {
          d: `M7.5 9V6.5C7.5 4.01 9.51 2 12 2C14.49 2 16.5 4.01 16.5 6.5V9`,
          stroke: `currentColor`,
          strokeLinecap: `round`,
          strokeLinejoin: `round`,
          strokeWidth: `2`,
        }),
      ],
    }),
  p = () =>
    (0, r.jsx)(`svg`, {
      width: `10`,
      height: `10`,
      viewBox: `0 0 24 24`,
      fill: `none`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `M5 14.5C5 14.5 6.5 14.5 8.5 18C8.5 18 14.06 8.83 19 7`,
        stroke: `currentColor`,
        strokeLinecap: `round`,
        strokeLinejoin: `round`,
        strokeWidth: `3`,
      }),
    }),
  m = () =>
    (0, r.jsx)(`svg`, {
      width: `10`,
      height: `10`,
      viewBox: `0 0 24 24`,
      fill: `none`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `M18 6L6 18M6 6L18 18`,
        stroke: `currentColor`,
        strokeLinecap: `round`,
        strokeLinejoin: `round`,
        strokeWidth: `3`,
      }),
    }),
  h = ({ dir: e = `down` }) =>
    (0, r.jsx)(`svg`, {
      width: `12`,
      height: `12`,
      viewBox: `0 0 24 24`,
      fill: `none`,
      "aria-hidden": `true`,
      style:
        e === `down`
          ? void 0
          : { transform: `rotate(${e === `left` ? 90 : -90}deg)` },
      children: (0, r.jsx)(`path`, {
        d: `M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9`,
        stroke: `currentColor`,
        strokeLinecap: `round`,
        strokeLinejoin: `round`,
        strokeWidth: `1.8`,
      }),
    }),
  te = () =>
    (0, r.jsxs)(`svg`, {
      width: `14`,
      height: `14`,
      viewBox: `0 0 24 24`,
      fill: `none`,
      "aria-hidden": `true`,
      children: [
        (0, r.jsx)(`path`, {
          d: `M14.07 3.89C14.82 3.08 15.19 2.67 15.59 2.44C16.54 1.87 17.72 1.85 18.69 2.39C19.09 2.62 19.48 3.01 20.25 3.79C21.01 4.58 21.4 4.97 21.62 5.38C22.14 6.37 22.13 7.57 21.57 8.55C21.34 8.96 20.94 9.34 20.15 10.1L10.75 19.15C9.25 20.6 8.5 21.32 7.57 21.68C6.63 22.05 5.6 22.02 3.55 21.97L3.27 21.96C2.64 21.94 2.33 21.94 2.14 21.73C1.96 21.52 1.99 21.2 2.04 20.57L2.06 20.22C2.2 18.42 2.27 17.53 2.62 16.72C2.97 15.91 3.58 15.26 4.79 13.94L14.07 3.89Z`,
          stroke: `currentColor`,
          strokeWidth: `1.8`,
          strokeLinejoin: `round`,
        }),
        (0, r.jsx)(`path`, {
          d: `M13 4L20 11`,
          stroke: `currentColor`,
          strokeWidth: `1.8`,
          strokeLinejoin: `round`,
        }),
      ],
    });
function g({ gate: e, full: t }) {
  return e.diff
    ? (0, r.jsx)(`div`, {
        className: `ui-gatec__diff`,
        "data-full": t ? `` : void 0,
        tabIndex: 0,
        "aria-label": `Changes`,
        children: e.diff.map((e) =>
          (0, r.jsxs)(
            `div`,
            {
              className: `ui-gatec__file`,
              children: [
                (0, r.jsx)(`span`, {
                  className: `ui-gatec__file-name`,
                  dir: `auto`,
                  title: e.file,
                  children: e.file,
                }),
                (0, r.jsx)(`pre`, {
                  children: e.lines.map((e, t) =>
                    (0, r.jsxs)(
                      `span`,
                      {
                        className: `ui-gatec__dl`,
                        "data-type": e.type,
                        children: [
                          (0, r.jsx)(`span`, {
                            "aria-hidden": `true`,
                            children:
                              e.type === `add`
                                ? `+`
                                : e.type === `del`
                                  ? `−`
                                  : ` `,
                          }),
                          e.type !== `ctx` &&
                            (0, r.jsx)(`span`, {
                              className: `ui-gatec__sr`,
                              children:
                                e.type === `add` ? `Added: ` : `Removed: `,
                            }),
                          e.text,
                          `
`,
                        ],
                      },
                      t,
                    ),
                  ),
                }),
              ],
            },
            e.file,
          ),
        ),
      })
    : e.input
      ? (0, r.jsx)(`pre`, {
          className: `ui-gatec__data`,
          "data-full": t ? `` : void 0,
          "data-mono": e.kind === `tool` ? `` : void 0,
          dir: `auto`,
          tabIndex: 0,
          children: e.input,
        })
      : null;
}
function ne({ gate: e }) {
  return (0, r.jsxs)(r.Fragment, {
    children: [
      e.context &&
        e.context.length > 0 &&
        (0, r.jsxs)(`div`, {
          className: `ui-gatec__section`,
          children: [
            (0, r.jsx)(`span`, {
              className: `ui-gatec__label`,
              children: `Before this`,
            }),
            (0, r.jsx)(`ol`, {
              className: `ui-gatec__context`,
              tabIndex: 0,
              "aria-label": `Steps before this`,
              children: e.context.map((e, t) =>
                (0, r.jsx)(`li`, { dir: `auto`, children: e }, t),
              ),
            }),
          ],
        }),
      e.files &&
        e.files.length > 0 &&
        (0, r.jsxs)(`div`, {
          className: `ui-gatec__section`,
          children: [
            (0, r.jsx)(`span`, {
              className: `ui-gatec__label`,
              children: `Touches`,
            }),
            (0, r.jsx)(`ul`, {
              className: `ui-gatec__files`,
              children: e.files.map((e) =>
                (0, r.jsx)(`li`, { dir: `auto`, title: e, children: e }, e),
              ),
            }),
          ],
        }),
    ],
  });
}
function _({
  gates: e,
  task: t,
  live: s = !1,
  onDecide: _,
  title: v = `Approvals`,
  className: y,
}) {
  let [b, x] = (0, n.useState)({}),
    S = e.map((e) => {
      let t = b[e.id];
      return t && e.status === `open`
        ? { ...e, status: t.status, note: t.note ?? e.note, at: `just now` }
        : e;
    }),
    C = S.filter((e) => e.status === `open`),
    w = S.filter((e) => e.status !== `open`)
      .map((e, t) => ({ g: e, rank: b[e.id] ? 1e4 + b[e.id].order : t }))
      .sort((e, t) => t.rank - e.rank)
      .map((e) => e.g),
    [ie, T] = (0, n.useState)(null),
    E = C.find((e) => e.id === ie) ?? C[0],
    D = E ? C.indexOf(E) : -1,
    O = E ? [...C.slice(D), ...C.slice(0, D)] : [],
    [k, A] = (0, n.useState)(!1),
    [j, M] = (0, n.useState)(``),
    [N, P] = (0, n.useState)(!1),
    [ae, oe] = (0, n.useState)(null),
    [se, ce] = (0, n.useState)(``),
    F = (0, n.useRef)(null),
    I = (0, n.useRef)(null),
    L = (0, n.useRef)(E?.id);
  L.current !== E?.id && ((L.current = E?.id), k && A(!1), N && P(!1));
  let [R, z] = (0, n.useState)(null);
  (0, n.useEffect)(() => {
    if (!R) return;
    let e = window.setTimeout(() => z(null), l() ? 0 : c);
    return () => window.clearTimeout(e);
  }, [R]);
  let B = (0, n.useRef)(void 0);
  (0, n.useLayoutEffect)(() => {
    let e = B.current;
    if (((B.current = E), !e || e.id === E?.id || b[e.id])) return;
    let t = S.find((t) => t.id === e.id);
    t && t.status !== `open` && z({ gate: e, decision: t.status });
  });
  let [le, V] = (0, n.useState)(0);
  (0, n.useLayoutEffect)(() => {
    let e = F.current;
    if (!e) return;
    let t = new ResizeObserver(() => V(e.offsetHeight));
    return (t.observe(e), V(e.offsetHeight), () => t.disconnect());
  }, [E?.id]);
  let [H, U] = (0, n.useState)(0);
  (0, n.useLayoutEffect)(() => {
    let e = F.current;
    e && U((t) => Math.max(t, e.offsetHeight));
  }, [E?.id]);
  let W = (e, t, n) => {
      let r =
        t === `edited`
          ? e.kind === `file`
            ? `Asked for: ${n}`
            : `Changed to: ${n}`
          : void 0;
      (x((n) => ({
        ...n,
        [e.id]: { status: t, note: r, order: Object.keys(n).length },
      })),
        z({ gate: e, decision: t }),
        A(!1),
        T(null),
        _?.(e.id, t, n));
      let i = C.length - 1;
      (ce(
        `${o[t]}: ${e.action}. ${i ? `${u(i, `request`)} left` : `Nothing waits any more`}`,
      ),
        requestAnimationFrame(() =>
          (I.current?.querySelector(`[data-approve]`) ?? I.current)?.focus({
            preventScroll: !0,
          }),
        ));
    },
    G = () => {
      (A(!1),
        requestAnimationFrame(() =>
          I.current?.querySelector(`[data-edit]`)?.focus({ preventScroll: !0 }),
        ));
    },
    K = (e) => {
      if (C.length < 2) return;
      let t = !!I.current?.contains(document.activeElement);
      (T(C[(D + e + C.length) % C.length].id),
        t &&
          requestAnimationFrame(() =>
            I.current
              ?.querySelector(`[data-approve]`)
              ?.focus({ preventScroll: !0 }),
          ));
    },
    ue = (e) => {
      if (!e.target.closest(`textarea`)) {
        if (e.key === `ArrowRight`) K(1);
        else if (e.key === `ArrowLeft`) K(-1);
        else return;
        e.preventDefault();
      }
    },
    q = w.find((e) => e.status === `rejected`),
    J = q ? `stopped` : C.length ? `waiting` : s ? `running` : `done`,
    de = {
      stopped: `Stopped`,
      waiting: `Waiting on you`,
      running: `Running`,
      done: `Done`,
    },
    Y = C.flatMap((e) => e.holds ?? []),
    X = q
      ? `Stopped at “${q.action}”`
      : C.length
        ? `Paused – ${Y.length ? `${u(Y.length, `step`)} ${Y.length === 1 ? `waits` : `wait`}` : `the run waits`} on ${u(C.length, `gate`)}`
        : s
          ? `Running – nothing waits`
          : S.length
            ? `Every gate is through`
            : `No approvals in this run`,
    Z = (0, n.useRef)(new Set()),
    Q = (0, n.useRef)(!1),
    $ = new Set(
      Q.current ? C.filter((e) => !Z.current.has(e.id)).map((e) => e.id) : [],
    );
  return (
    (0, n.useLayoutEffect)(() => {
      Q.current = !0;
      for (let e of S) Z.current.add(e.id);
    }),
    (0, r.jsxs)(`div`, {
      className: [`ui-gatec`, y].filter(Boolean).join(` `),
      "data-state": J,
      children: [
        (0, r.jsxs)(`div`, {
          className: `ui-gatec__summary`,
          children: [
            (0, r.jsxs)(`header`, {
              className: `ui-gatec__bar`,
              children: [
                (0, r.jsx)(`span`, {
                  className: `ui-gatec__mark`,
                  children: (0, r.jsx)(ee, {}),
                }),
                (0, r.jsx)(`span`, {
                  className: `ui-gatec__title`,
                  children: v,
                }),
                t &&
                  (0, r.jsx)(`span`, {
                    className: `ui-gatec__task`,
                    dir: `auto`,
                    title: t,
                    children: t,
                  }),
                (0, r.jsxs)(`span`, {
                  className: `ui-gatec__pill`,
                  "data-state": J,
                  children: [
                    (J === `waiting` || J === `running`) &&
                      (0, r.jsx)(`span`, {
                        className: `ui-gatec__pulse`,
                        "aria-hidden": `true`,
                      }),
                    de[J],
                  ],
                }),
              ],
            }),
            (0, r.jsxs)(`dl`, {
              className: `ui-gatec__stats`,
              children: [
                (0, r.jsxs)(`div`, {
                  className: `ui-gatec__stat`,
                  children: [
                    (0, r.jsx)(`dt`, { children: `Waiting on you` }),
                    (0, r.jsx)(`dd`, {
                      children: C.length.toLocaleString(`en-US`),
                    }),
                  ],
                }),
                (0, r.jsxs)(`div`, {
                  className: `ui-gatec__stat`,
                  children: [
                    (0, r.jsx)(`dt`, { children: `Decided` }),
                    (0, r.jsxs)(`dd`, { children: [w.length, `/`, S.length] }),
                  ],
                }),
                (0, r.jsxs)(`div`, {
                  className: `ui-gatec__stat`,
                  "data-wide": ``,
                  children: [
                    (0, r.jsx)(`dt`, { children: `Run` }),
                    (0, r.jsx)(`dd`, {
                      children: (0, r.jsx)(`span`, {
                        className: `ui-gatec__run`,
                        dir: `auto`,
                        title: X,
                        children: X,
                      }),
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
        (0, r.jsxs)(`div`, {
          className: `ui-gatec__body`,
          children: [
            (0, r.jsx)(`div`, {
              ref: I,
              className: `ui-gatec__stack`,
              tabIndex: -1,
              role: `group`,
              "aria-roledescription": `stack`,
              "aria-label": C.length
                ? `${u(C.length, `request`)} waiting – ${E ? `${D + 1} of ${C.length}` : ``}`
                : `Nothing waits`,
              "data-count": Math.min(O.length, 3),
              style: {
                "--ui-gatec-front-h": `${le}px`,
                "--ui-gatec-floor": `${H}px`,
              },
              onKeyDown: ue,
              children: (0, r.jsxs)(`div`, {
                className: `ui-gatec__pile`,
                children: [
                  O.slice(1, 3).map((e, t) =>
                    (0, r.jsx)(
                      `button`,
                      {
                        type: `button`,
                        className: `ui-gatec__back`,
                        "data-fresh": $.has(e.id) ? `` : void 0,
                        style: { "--ui-gatec-k": t + 1 },
                        tabIndex: -1,
                        "aria-hidden": `true`,
                        onClick: () => T(e.id),
                        children: (0, r.jsx)(`span`, {
                          className: `ui-gatec__back-text`,
                          dir: `auto`,
                          children: e.action,
                        }),
                      },
                      e.id,
                    ),
                  ),
                  R &&
                    (0, r.jsxs)(
                      `div`,
                      {
                        className: `ui-gatec__card ui-gatec__card--leaving`,
                        "data-decision": R.decision,
                        "aria-hidden": `true`,
                        children: [
                          (0, r.jsxs)(`div`, {
                            className: `ui-gatec__card-top`,
                            children: [
                              (0, r.jsx)(`span`, {
                                className: `ui-gatec__avatar`,
                                children: R.gate.avatar ?? d(R.gate.agent),
                              }),
                              (0, r.jsx)(`span`, {
                                className: `ui-gatec__card-who`,
                                children: R.gate.agent,
                              }),
                              (0, r.jsx)(`span`, {
                                className: `ui-gatec__badge`,
                                "data-status": R.decision,
                                children: o[R.decision],
                              }),
                            ],
                          }),
                          (0, r.jsx)(`div`, {
                            className: `ui-gatec__card-body`,
                            children: (0, r.jsx)(`p`, {
                              className: `ui-gatec__card-action`,
                              children: R.gate.action,
                            }),
                          }),
                        ],
                      },
                      `${R.gate.id}~out`,
                    ),
                  E
                    ? (0, r.jsxs)(
                        `section`,
                        {
                          ref: F,
                          className: `ui-gatec__card`,
                          "data-fresh": $.has(E.id) ? `` : void 0,
                          "aria-label": `${E.action} – waiting for you`,
                          children: [
                            (0, r.jsxs)(`div`, {
                              className: `ui-gatec__card-top`,
                              children: [
                                (0, r.jsx)(`span`, {
                                  className: `ui-gatec__avatar`,
                                  "data-logo": E.avatar ? `` : void 0,
                                  children: E.avatar ?? d(E.agent),
                                }),
                                (0, r.jsxs)(`span`, {
                                  className: `ui-gatec__card-who`,
                                  dir: `auto`,
                                  children: [
                                    (0, r.jsx)(`span`, {
                                      className: `ui-gatec__card-agent`,
                                      children: E.agent,
                                    }),
                                    ` · `,
                                    i[E.kind],
                                    E.at ? ` · ${E.at}` : ``,
                                  ],
                                }),
                                (0, r.jsxs)(`span`, {
                                  className: `ui-gatec__badge`,
                                  "data-status": `open`,
                                  children: [(0, r.jsx)(f, {}), `Blocking`],
                                }),
                              ],
                            }),
                            (0, r.jsxs)(`div`, {
                              className: `ui-gatec__card-body`,
                              children: [
                                (0, r.jsx)(`h3`, {
                                  className: `ui-gatec__card-action`,
                                  dir: `auto`,
                                  children: E.action,
                                }),
                                (0, r.jsx)(`p`, {
                                  className: `ui-gatec__card-why`,
                                  dir: `auto`,
                                  children: E.reason,
                                }),
                                (E.input || E.diff || k) &&
                                  (0, r.jsxs)(`div`, {
                                    className: `ui-gatec__section`,
                                    children: [
                                      (0, r.jsx)(`span`, {
                                        className: `ui-gatec__label`,
                                        children:
                                          k && E.kind === `file`
                                            ? `What should change?`
                                            : a[E.kind],
                                      }),
                                      k
                                        ? (0, r.jsx)(`textarea`, {
                                            className: `ui-gatec__edit`,
                                            "data-mono":
                                              E.kind === `tool` ? `` : void 0,
                                            value: j,
                                            rows:
                                              E.kind === `file`
                                                ? 3
                                                : Math.min(
                                                    9,
                                                    Math.max(
                                                      3,
                                                      j.split(`
`).length + 1,
                                                    ),
                                                  ),
                                            spellCheck: E.kind !== `tool`,
                                            placeholder:
                                              E.kind === `file`
                                                ? `e.g. Keep the old price for existing customers`
                                                : void 0,
                                            "aria-label":
                                              E.kind === `file`
                                                ? `What should change`
                                                : `Edit ${a[E.kind].toLowerCase()}`,
                                            onChange: (e) => M(e.target.value),
                                            onKeyDown: (e) => {
                                              (e.key === `Escape` &&
                                                (e.stopPropagation(), G()),
                                                e.key === `Enter` &&
                                                  (e.metaKey || e.ctrlKey) &&
                                                  j.trim() &&
                                                  (e.preventDefault(),
                                                  W(E, `edited`, j)));
                                            },
                                            autoFocus: !0,
                                          })
                                        : (0, r.jsx)(g, { gate: E, full: N }),
                                    ],
                                  }),
                                (E.context?.length || E.files?.length) &&
                                  (0, r.jsxs)(`div`, {
                                    className: `ui-gatec__extra`,
                                    children: [
                                      (0, r.jsxs)(`button`, {
                                        type: `button`,
                                        className: `ui-gatec__more`,
                                        "aria-expanded": N,
                                        onClick: () => P((e) => !e),
                                        children: [
                                          N ? `Less context` : `Full context`,
                                          (0, r.jsx)(`span`, {
                                            className: `ui-gatec__more-chev`,
                                            "data-open": N ? `` : void 0,
                                            children: (0, r.jsx)(h, {}),
                                          }),
                                        ],
                                      }),
                                      (0, r.jsx)(`div`, {
                                        className: `ui-gatec__fold`,
                                        "data-open": N ? `` : void 0,
                                        inert: !N || void 0,
                                        children: (0, r.jsx)(`div`, {
                                          className: `ui-gatec__fold-in`,
                                          children: (0, r.jsx)(ne, { gate: E }),
                                        }),
                                      }),
                                    ],
                                  }),
                              ],
                            }),
                            (0, r.jsx)(`div`, {
                              className: `ui-gatec__actions`,
                              children: k
                                ? (0, r.jsxs)(r.Fragment, {
                                    children: [
                                      (0, r.jsx)(`button`, {
                                        type: `button`,
                                        className: `ui-gatec__btn`,
                                        "data-quiet": ``,
                                        onClick: G,
                                        children: `Cancel`,
                                      }),
                                      (0, r.jsx)(`button`, {
                                        type: `button`,
                                        className: `ui-gatec__btn`,
                                        "data-primary": ``,
                                        disabled: !j.trim(),
                                        onClick: () => W(E, `edited`, j),
                                        children: `Approve with changes`,
                                      }),
                                    ],
                                  })
                                : (0, r.jsxs)(r.Fragment, {
                                    children: [
                                      (0, r.jsxs)(`button`, {
                                        type: `button`,
                                        className: `ui-gatec__btn`,
                                        "data-quiet": ``,
                                        "data-edit": ``,
                                        onClick: () => {
                                          (M(
                                            E.kind === `file`
                                              ? ``
                                              : (E.input ?? ``),
                                          ),
                                            A(!0));
                                        },
                                        children: [
                                          (0, r.jsx)(te, {}),
                                          E.kind === `file`
                                            ? `Ask for changes`
                                            : `Edit`,
                                        ],
                                      }),
                                      (0, r.jsx)(`span`, {
                                        className: `ui-gatec__spacer`,
                                      }),
                                      (0, r.jsx)(`button`, {
                                        type: `button`,
                                        className: `ui-gatec__btn`,
                                        onClick: () => W(E, `rejected`),
                                        children: `Reject`,
                                      }),
                                      (0, r.jsx)(`button`, {
                                        type: `button`,
                                        className: `ui-gatec__btn`,
                                        "data-primary": ``,
                                        "data-approve": ``,
                                        onClick: () => W(E, `approved`),
                                        children: `Approve`,
                                      }),
                                    ],
                                  }),
                            }),
                          ],
                        },
                        E.id,
                      )
                    : (0, r.jsxs)(
                        `div`,
                        {
                          className: `ui-gatec__card ui-gatec__card--empty`,
                          children: [
                            (0, r.jsx)(`span`, {
                              className: `ui-gatec__empty-mark`,
                              "data-state": J,
                              "aria-hidden": `true`,
                              children: q
                                ? (0, r.jsx)(m, {})
                                : (0, r.jsx)(p, {}),
                            }),
                            (0, r.jsx)(`p`, {
                              className: `ui-gatec__empty-title`,
                              children: q
                                ? `The run stopped`
                                : s
                                  ? `Nothing waits for you`
                                  : S.length
                                    ? `Every gate is through`
                                    : `No approvals in this run`,
                            }),
                            (0, r.jsx)(`p`, {
                              className: `ui-gatec__empty-sub`,
                              children: q
                                ? `“${q.action}” was rejected – nothing after it runs`
                                : s
                                  ? `New requests show up here as the agents ask`
                                  : `The run needed you for nothing else`,
                            }),
                          ],
                        },
                        `empty`,
                      ),
                ],
              }),
            }),
            (0, r.jsxs)(`div`, {
              className: `ui-gatec__after`,
              children: [
                (0, r.jsxs)(`div`, {
                  className: `ui-gatec__pager`,
                  "data-off": C.length > 1 ? void 0 : ``,
                  inert: C.length > 1 ? void 0 : !0,
                  children: [
                    (0, r.jsx)(`button`, {
                      type: `button`,
                      className: `ui-gatec__page`,
                      "aria-label": `Previous request`,
                      onClick: () => K(-1),
                      children: (0, r.jsx)(h, { dir: `left` }),
                    }),
                    (0, r.jsxs)(`span`, {
                      className: `ui-gatec__page-n`,
                      "aria-hidden": `true`,
                      children: [D + 1, ` of `, C.length],
                    }),
                    (0, r.jsx)(`button`, {
                      type: `button`,
                      className: `ui-gatec__page`,
                      "aria-label": `Next request`,
                      onClick: () => K(1),
                      children: (0, r.jsx)(h, { dir: `right` }),
                    }),
                  ],
                }),
                E?.holds?.length
                  ? (0, r.jsxs)(
                      `p`,
                      {
                        className: `ui-gatec__holds`,
                        title: E.holds.join(`, `),
                        children: [
                          (0, r.jsx)(f, {}),
                          (0, r.jsxs)(`span`, {
                            children: [
                              `Holds `,
                              u(E.holds.length, `step`),
                              `: `,
                              (0, r.jsx)(`span`, {
                                className: `ui-gatec__held`,
                                children: E.holds.join(`, `),
                              }),
                            ],
                          }),
                        ],
                      },
                      E.id,
                    )
                  : null,
              ],
            }),
            w.length > 0 &&
              (0, r.jsxs)(`div`, {
                className: `ui-gatec__done`,
                children: [
                  (0, r.jsx)(`span`, {
                    className: `ui-gatec__label`,
                    children: `Decided`,
                  }),
                  (0, r.jsx)(`ol`, {
                    className: `ui-gatec__rows`,
                    children: w.map((e) => {
                      let t = ae === e.id;
                      return (0, r.jsxs)(
                        `li`,
                        {
                          className: `ui-gatec__row`,
                          "data-status": e.status,
                          "data-fresh": b[e.id] ? `` : void 0,
                          "data-open": t ? `` : void 0,
                          children: [
                            (0, r.jsxs)(`button`, {
                              type: `button`,
                              className: `ui-gatec__row-head`,
                              "aria-expanded": t,
                              onClick: () => oe(t ? null : e.id),
                              children: [
                                (0, r.jsx)(`span`, {
                                  className: `ui-gatec__row-mark`,
                                  "data-status": e.status,
                                  "aria-hidden": `true`,
                                  children:
                                    e.status === `rejected`
                                      ? (0, r.jsx)(m, {})
                                      : (0, r.jsx)(p, {}),
                                }),
                                (0, r.jsx)(`span`, {
                                  className: `ui-gatec__row-action`,
                                  dir: `auto`,
                                  title: e.action,
                                  children: e.action,
                                }),
                                (0, r.jsx)(`span`, {
                                  className: `ui-gatec__row-who`,
                                  dir: `auto`,
                                  children: e.agent,
                                }),
                                (0, r.jsxs)(`span`, {
                                  className: `ui-gatec__row-outcome`,
                                  "data-status": e.status,
                                  children: [
                                    e.status === `rejected`
                                      ? (0, r.jsx)(`span`, {
                                          className: `ui-gatec__row-tag`,
                                          children: `Stopped the run`,
                                        })
                                      : o[e.status],
                                    e.at &&
                                      (0, r.jsxs)(`span`, {
                                        className: `ui-gatec__row-at`,
                                        children: [` · `, e.at],
                                      }),
                                  ],
                                }),
                                (0, r.jsx)(`span`, {
                                  className: `ui-gatec__row-chev`,
                                  "data-open": t ? `` : void 0,
                                  children: (0, r.jsx)(h, {}),
                                }),
                              ],
                            }),
                            (0, r.jsx)(`div`, {
                              className: `ui-gatec__fold`,
                              "data-open": t ? `` : void 0,
                              inert: !t || void 0,
                              children: (0, r.jsxs)(`div`, {
                                className: `ui-gatec__fold-in ui-gatec__row-body`,
                                children: [
                                  (0, r.jsx)(`p`, {
                                    className: `ui-gatec__card-why`,
                                    dir: `auto`,
                                    children: e.reason,
                                  }),
                                  e.note &&
                                    (0, r.jsx)(`p`, {
                                      className: `ui-gatec__note`,
                                      "data-status": e.status,
                                      dir: `auto`,
                                      children: e.note,
                                    }),
                                  (e.input || e.diff) &&
                                    (0, r.jsxs)(`div`, {
                                      className: `ui-gatec__section`,
                                      children: [
                                        (0, r.jsx)(`span`, {
                                          className: `ui-gatec__label`,
                                          children: a[e.kind],
                                        }),
                                        (0, r.jsx)(g, { gate: e, full: !1 }),
                                      ],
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
                ],
              }),
          ],
        }),
        (0, r.jsx)(`span`, {
          className: `ui-gatec__sr`,
          role: `status`,
          "aria-live": `polite`,
          children: se,
        }),
      ],
    })
  );
}
var re = "",
  v = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 1200 1200`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        fill: `#D97757`,
        d: `M 233.959793 800.214905 L 468.644287 668.536987 L 472.590637 657.100647 L 468.644287 650.738403 L 457.208069 650.738403 L 417.986633 648.322144 L 283.892639 644.69812 L 167.597321 639.865845 L 54.926208 633.825623 L 26.577238 627.785339 L 3.3e-05 592.751709 L 2.73832 575.27533 L 26.577238 559.248352 L 60.724873 562.228149 L 136.187973 567.382629 L 249.422867 575.194763 L 331.570496 580.026978 L 453.261841 592.671082 L 472.590637 592.671082 L 475.328857 584.859009 L 468.724915 580.026978 L 463.570557 575.194763 L 346.389313 495.785217 L 219.543671 411.865906 L 153.100723 363.543762 L 117.181267 339.060425 L 99.060455 316.107361 L 91.248367 266.01355 L 123.865784 230.093994 L 167.677887 233.073853 L 178.872513 236.053772 L 223.248367 270.201477 L 318.040283 343.570496 L 441.825592 434.738342 L 459.946411 449.798706 L 467.194672 444.64447 L 468.080597 441.020203 L 459.946411 427.409485 L 392.617493 305.718323 L 320.778564 181.932983 L 288.80542 130.630859 L 280.348999 99.865845 C 277.369171 87.221436 275.194641 76.590698 275.194641 63.624268 L 312.322174 13.20813 L 332.8591 6.604126 L 382.389313 13.20813 L 403.248352 31.328979 L 434.013519 101.71814 L 483.865753 212.537048 L 561.181274 363.221497 L 583.812134 407.919434 L 595.892639 449.315491 L 600.40271 461.959839 L 608.214783 461.959839 L 608.214783 454.711609 L 614.577271 369.825623 L 626.335632 265.61084 L 637.771851 131.516846 L 641.718201 93.745117 L 660.402832 48.483276 L 697.530334 24.000122 L 726.52356 37.852417 L 750.362549 72 L 747.060486 94.067139 L 732.886047 186.201416 L 705.100708 330.52356 L 686.979919 427.167847 L 697.530334 427.167847 L 709.61084 415.087341 L 758.496704 350.174561 L 840.644348 247.490051 L 876.885925 206.738342 L 919.167847 161.71814 L 946.308838 140.29541 L 997.61084 140.29541 L 1035.38269 196.429626 L 1018.469849 254.416199 L 965.637634 321.422852 L 921.825562 378.201538 L 859.006714 462.765259 L 819.785278 530.41626 L 823.409424 535.812073 L 832.75177 534.92627 L 974.657776 504.724915 L 1051.328979 490.872559 L 1142.818848 475.167786 L 1184.214844 494.496582 L 1188.724854 514.147644 L 1172.456421 554.335693 L 1074.604126 578.496765 L 959.838989 601.449829 L 788.939636 641.879272 L 786.845764 643.409485 L 789.261841 646.389343 L 866.255127 653.637634 L 899.194702 655.409424 L 979.812134 655.409424 L 1129.932861 666.604187 L 1169.154419 692.537109 L 1192.671265 724.268677 L 1188.724854 748.429688 L 1128.322144 779.194641 L 1046.818848 759.865845 L 856.590759 714.604126 L 791.355774 698.335754 L 782.335693 698.335754 L 782.335693 703.731567 L 836.69812 756.885986 L 936.322205 846.845581 L 1061.073975 962.81897 L 1067.436279 991.490112 L 1051.409424 1014.120911 L 1034.496704 1011.704712 L 924.885986 929.234924 L 882.604126 892.107544 L 786.845764 811.48999 L 780.483276 811.48999 L 780.483276 819.946289 L 802.550415 852.241699 L 919.087341 1027.409424 L 925.127625 1081.127686 L 916.671204 1098.604126 L 886.469849 1109.154419 L 853.288696 1103.114136 L 785.073914 1007.355835 L 714.684631 899.516785 L 657.906067 802.872498 L 650.979858 806.81897 L 617.476624 1167.704834 L 601.771851 1186.147705 L 565.530212 1200 L 535.328857 1177.046997 L 519.302124 1139.919556 L 535.328857 1066.550537 L 554.657776 970.792053 L 570.362488 894.68457 L 584.536926 800.134277 L 592.993347 768.724976 L 592.429626 766.630859 L 585.503479 767.516968 L 514.22821 865.369263 L 405.825531 1011.865906 L 320.053711 1103.677979 L 299.516815 1111.812256 L 263.919525 1093.369263 L 267.221497 1060.429688 L 287.114136 1031.114136 L 405.825531 880.107361 L 477.422913 786.52356 L 523.651062 732.483276 L 523.328918 724.671265 L 520.590698 724.671265 L 205.288605 929.395935 L 149.154434 936.644409 L 124.993355 914.01355 L 127.973183 876.885986 L 139.409409 864.80542 L 234.201385 799.570435 L 233.879227 799.8927 Z`,
      }),
    }),
  y = () => {
    let e = `gm` + (0, n.useId)().replace(/[^a-zA-Z0-9_-]/g, ``);
    return (0, r.jsxs)(`svg`, {
      viewBox: `0 0 24 24`,
      "aria-hidden": `true`,
      children: [
        (0, r.jsx)(`defs`, {
          children: (0, r.jsxs)(`linearGradient`, {
            id: e,
            x1: `0`,
            y1: `24`,
            x2: `24`,
            y2: `0`,
            gradientUnits: `userSpaceOnUse`,
            children: [
              (0, r.jsx)(`stop`, { stopColor: `#1C7DFF` }),
              (0, r.jsx)(`stop`, { offset: `0.52`, stopColor: `#1C69FF` }),
              (0, r.jsx)(`stop`, { offset: `1`, stopColor: `#B04DFF` }),
            ],
          }),
        }),
        (0, r.jsx)(`path`, {
          fill: `url(#${e})`,
          d: `M11.04 19.32Q12 21.51 12 24q0-2.49.93-4.68.96-2.19 2.58-3.81t3.81-2.55Q21.51 12 24 12q-2.49 0-4.68-.93a12.3 12.3 0 0 1-3.81-2.58 12.3 12.3 0 0 1-2.58-3.81Q12 2.49 12 0q0 2.49-.96 4.68-.93 2.19-2.55 3.81a12.3 12.3 0 0 1-3.81 2.58Q2.49 12 0 12q2.49 0 4.68.96 2.19.93 3.81 2.55t2.55 3.81`,
        }),
      ],
    });
  },
  b = (0, r.jsx)(v, {}),
  x = [
    {
      gate: {
        id: `migrate`,
        agent: `Coder`,
        avatar: b,
        kind: `tool`,
        action: `Run the database migration`,
        reason: `Writes to the production database`,
        status: `approved`,
        at: `6m ago`,
        input: `{
  "migration": "2026_11_05_add_seat_prices",
  "database": "prod-eu-1",
  "dry_run": false
}`,
        files: [`prices`, `plans`, `subscriptions`],
        context: [
          `Wrote 2026_11_05_add_seat_prices.sql`,
          `Dry run passed on staging`,
        ],
      },
    },
    {
      gate: {
        id: `prices`,
        agent: `Coder`,
        avatar: b,
        kind: `file`,
        action: `Change prices in pricing.ts`,
        reason: `Changes what customers pay from Monday`,
        status: `open`,
        at: `1m ago`,
        diff: [
          {
            file: `src/billing/pricing.ts`,
            lines: [
              { type: `ctx`, text: `export const plans = {` },
              { type: `del`, text: `  pro: { seat: 8, currency: "usd" },` },
              { type: `add`, text: `  pro: { seat: 10, currency: "usd" },` },
              { type: `del`, text: `  team: { seat: 12, currency: "usd" },` },
              {
                type: `add`,
                text: `  team: { seat: 15, currency: "usd", minSeats: 3 },`,
              },
              { type: `ctx`, text: `};` },
            ],
          },
        ],
        files: [`src/billing/pricing.ts`],
        context: [
          `Migration approved`,
          `Created the Stripe prices in test mode`,
          `Checkout tests passed`,
        ],
        holds: [`Deploy to production`, `Post to #launch`],
      },
      decide: { at: 3.6, status: `approved` },
    },
    {
      gate: {
        id: `email`,
        agent: `Growth agent`,
        kind: `message`,
        action: `Email 1,284 trial users`,
        reason: `Sends to customers outside the team`,
        status: `open`,
        at: `just now`,
        input: `Subject: New plans, same price for you

Hi {first_name}, we're changing our plans on Monday. As a trial user you keep today's price for a year.`,
        context: [
          `Exported 1,284 trial users from HubSpot`,
          `Drafted the announcement`,
        ],
        holds: [`Schedule the send`],
      },
      decide: {
        at: 7.4,
        status: `edited`,
        note: `Changed to: Subject: Our new plans – your price stays`,
      },
    },
    {
      from: 5.2,
      gate: {
        id: `browser`,
        agent: `Researcher`,
        avatar: (0, r.jsx)(y, {}),
        kind: `agent`,
        action: `Start a browser agent`,
        reason: `Signs up for competitor trials on its own`,
        status: `open`,
        at: `just now`,
        input: `Sign up for free trials at Linear, Notion and Figma with a fresh email and note what each checkout asks for.`,
        context: [`Searched competitor pricing`, `Read 3 pricing pages`],
        holds: [`Compare checkout flows`],
      },
      decide: {
        at: 10.6,
        status: `rejected`,
        note: `Rejected – read public pages only, no sign-ups`,
      },
    },
  ],
  S = 14,
  C = (e) =>
    x
      .filter((t) => e >= (t.from ?? 0))
      .map((t) =>
        t.decide && e >= t.decide.at
          ? {
              ...t.gate,
              status: t.decide.status,
              note: t.decide.note,
              at: `just now`,
            }
          : t.gate,
      );
function w() {
  let [e, t] = (0, n.useState)(0),
    [i, a] = (0, n.useState)(0),
    o = (0, n.useRef)(!1),
    s = (0, n.useId)();
  return (
    (0, n.useEffect)(() => {
      let e = performance.now(),
        n = window.setInterval(() => {
          if (o.current) return;
          let n = (performance.now() - e) / 1e3;
          (n >= S && ((e = performance.now()), (n = 0), a((e) => e + 1)), t(n));
        }, 100);
      return () => window.clearInterval(n);
    }, []),
    (0, r.jsx)(`div`, {
      className: `ag-demo`,
      children: (0, r.jsx)(
        _,
        {
          gates: C(e),
          task: `Launch the new pricing page`,
          live: e < 10.6,
          onDecide: () => {
            o.current = !0;
          },
        },
        `${s}-${i}`,
      ),
    })
  );
}
export const ApprovalGatesDemo = w;
export default ApprovalGatesDemo;
