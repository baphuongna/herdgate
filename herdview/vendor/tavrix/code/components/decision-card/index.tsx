// @ts-nocheck
"use client";
// Reconstructed from the public upstream demo bundle for decision-card.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

function n(e) {
  const svg = (d, extra) => (0, React.createElement)(`svg`, {
    viewBox: `0 0 24 24`, 'aria-hidden': true,
    children: (0, React.createElement)(`path`, Object.assign({ d: d, stroke: `currentColor`, strokeWidth: 1.8, strokeLinecap: `round`, strokeLinejoin: `round`, fill: `none` }, extra || {})),
  });
  return (0, React.createElement)(`div`, {
    className: `ui-ccc`, 'data-tray': `off`,
    children: (0, React.createElement)(`section`, {
      className: `ui-ccc__body`, 'data-recording': `false`, 'aria-label': `Message composer`,
      style: { '--ui-ccc-lines': `2` },
      children: [
        (0, React.createElement)(`div`, {
          key: `write`,
          className: `ui-ccc__write`,
          children: [
            (0, React.createElement)(`div`, {
              key: `field`,
              className: `ui-ccc__field`,
              children: (0, React.createElement)(`textarea`, {
                className: `ui-ccc__message`, placeholder: e.placeholder,
                'aria-label': `Message`, spellCheck: false,
              }),
            }),
            (0, React.createElement)(`div`, {
              key: `tools`,
              className: `ui-ccc__tools`,
              children: [
                (0, React.createElement)(`div`, {
                  key: `group`,
                  className: `ui-ccc__group`,
                  children: [
                    (0, React.createElement)(`button`, {
                      key: `add`,
                      type: `button`, className: `ui-ccc__icon-btn`, 'aria-label': `Add`,
                      children: svg(`M12 5v14M5 12h14`),
                    }),
                    (0, React.createElement)(`button`, {
                      key: `approval`,
                      type: `button`, className: `ui-ccc__approval`,
                      children: [
                        (0, React.createElement)(`span`, {
                          key: `icon`,
                          className: `ui-ccc__approval-icon`, 'aria-hidden': true,
                          children: svg(`M8 13V5m4 8V3m4 10V7M5 13a8 8 0 1 0 16 0`),
                        }),
                        (0, React.createElement)(`span`, {
                          key: `text`,
                          className: `ui-ccc__approval-text`, children: `Request approval`,
                        }),
                      ],
                    }),
                  ],
                }),
                (0, React.createElement)(`div`, {
                  key: `end`,
                  className: `ui-ccc__group ui-ccc__group--end`,
                  children: [
                    (0, React.createElement)(`button`, {
                      key: `model`,
                      type: `button`, className: `ui-ccc__model`,
                      children: [
                        (0, React.createElement)(`span`, {
                          key: `name`,
                          className: `ui-ccc__model-name`, children: `Auto`,
                        }),
                        (0, React.createElement)(`span`, {
                          key: `chevron`,
                          className: `ui-ccc__chevron`, 'aria-hidden': true,
                          children: svg(`M18 9 12 15 6 9`),
                        }),
                      ],
                    }),
                    (0, React.createElement)(`button`, {
                      key: `voice`,
                      type: `button`, className: `ui-ccc__icon-btn`, 'aria-label': `Voice input`,
                      children: svg(`M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Zm-7-3a7 7 0 0 0 14 0M12 19v3`),
                    }),
                    (0, React.createElement)(`button`, {
                      key: `send`,
                      type: `button`, className: `ui-ccc__send`, 'aria-label': `Send message`, disabled: true,
                      children: svg(`M12 19V5m-6 6 6-6 6 6`),
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
      ],
    }),
  });
}
const r = React,
  i = JSXRuntime,
  a = {
    needsYou: `Needs you`,
    later: `Later`,
    show: `Show`,
    recommended: `Recommended`,
    approve: `Approve`,
    decline: `Decline`,
    own: `Something else…`,
    send: `Send`,
    answered: `Answered`,
    previous: `Previous decision`,
    next: `Next decision`,
    allDone: `Nothing else waits`,
    waiting: (e) =>
      e === 1
        ? `1 decision waiting`
        : `${e.toLocaleString(`en-US`)} decisions waiting`,
    of: (e, t) => `${e} of ${t}`,
  },
  o = (e, t) =>
    e.kind === `approval`
      ? [
          { id: `approve`, title: t.approve, answer: `approve` },
          { id: `decline`, title: t.decline, answer: `decline` },
        ]
      : (e.options ?? [])
          .slice(0, 5)
          .map((e) => ({ ...e, answer: { option: e.id } })),
  s = (e, t, n) =>
    t === `approve`
      ? n.approve
      : t === `decline`
        ? n.decline
        : t.option
          ? (e.options?.find((e) => e.id === t.option)?.title ?? t.option)
          : (t.text ?? ``),
  c = () =>
    (0, i.jsx)(`svg`, {
      width: `12`,
      height: `12`,
      viewBox: `0 0 24 24`,
      fill: `none`,
      "aria-hidden": `true`,
      children: (0, i.jsx)(`path`, {
        d: `M15 6C15 6 9 10.42 9 12C9 13.58 15 18 15 18`,
        stroke: `currentColor`,
        strokeLinecap: `round`,
        strokeLinejoin: `round`,
        strokeWidth: `2`,
      }),
    }),
  l = () =>
    (0, i.jsx)(`svg`, {
      width: `12`,
      height: `12`,
      viewBox: `0 0 24 24`,
      fill: `none`,
      "aria-hidden": `true`,
      children: (0, i.jsx)(`path`, {
        d: `M9 6C9 6 15 10.42 15 12C15 13.58 9 18 9 18`,
        stroke: `currentColor`,
        strokeLinecap: `round`,
        strokeLinejoin: `round`,
        strokeWidth: `2`,
      }),
    }),
  u = () =>
    (0, i.jsxs)(`svg`, {
      width: `14`,
      height: `14`,
      viewBox: `0 0 24 24`,
      fill: `none`,
      "aria-hidden": `true`,
      children: [
        (0, i.jsx)(`path`, {
          d: `M12 5.5V19`,
          stroke: `currentColor`,
          strokeLinecap: `round`,
          strokeLinejoin: `round`,
          strokeWidth: `2.2`,
        }),
        (0, i.jsx)(`path`, {
          d: `M18 11C18 11 13.58 5 12 5C10.42 5 6 11 6 11`,
          stroke: `currentColor`,
          strokeLinecap: `round`,
          strokeLinejoin: `round`,
          strokeWidth: `2.2`,
        }),
      ],
    }),
  d = ({ blocks: e }) =>
    (0, i.jsxs)(`svg`, {
      className: `ui-dcc__wire`,
      viewBox: `0 0 120 80`,
      preserveAspectRatio: `xMidYMid meet`,
      "aria-hidden": `true`,
      children: [
        (0, i.jsx)(`rect`, {
          className: `ui-dcc__wire-page`,
          x: `0.5`,
          y: `0.5`,
          width: `119`,
          height: `79`,
          rx: `6`,
        }),
        e.map((e, t) =>
          (0, i.jsx)(
            `rect`,
            {
              "data-tone": e.tone ?? `soft`,
              x: e.x,
              y: e.y,
              width: e.w,
              height: e.h,
              rx: e.r ?? 2,
            },
            t,
          ),
        ),
      ],
    });
function f({
  decisions: e,
  onDecide: t,
  onLater: n,
  defaultFolded: o = !1,
  reveal: c,
  labels: l,
  className: u,
}) {
  let d = { ...a, ...l },
    [f, h] = (0, r.useState)(() => new Set());
  (0, r.useEffect)(() => {
    h((t) => {
      if (!t.size) return t;
      let n = new Set(e.map((e) => e.id)),
        r = new Set([...t].filter((e) => n.has(e)));
      return r.size === t.size ? t : r;
    });
  }, [e]);
  let g = e.filter((e) => !f.has(e.id)),
    [_, v] = (0, r.useState)(null),
    [y, b] = (0, r.useState)(o),
    [x, S] = (0, r.useState)({}),
    [C, w] = (0, r.useState)(!1),
    [T, E] = (0, r.useState)(``),
    D = Math.max(
      0,
      g.findIndex((e) => e.id === _),
    ),
    O = g[D] ?? null,
    k = (0, r.useRef)(O);
  O && (k.current = O);
  let A = O ?? k.current,
    j = O ? (y ? `min` : `full`) : `none`,
    M = (0, r.useRef)(null),
    N = (0, r.useRef)(null),
    P = (0, r.useRef)(!1);
  P.current =
    typeof document < `u` && !!M.current?.contains(document.activeElement);
  let F = (e) => E((t) => (t === e ? `${e} ` : e));
  (0, r.useLayoutEffect)(() => {
    let e =
        P.current &&
        j !== `none` &&
        (!document.activeElement || document.activeElement === document.body),
      t = N.current ?? (e ? (j === `min` ? `show` : `row`) : null);
    if (((N.current = null), !t)) return;
    let n = M.current;
    (
      (t === `show` && n?.querySelector(`.ui-dcc__show`)) ||
      ((t === `prev` || t === `next`) &&
        n?.querySelector(`.ui-dcc__page[data-step="${t}"]`)) ||
      n?.querySelector(`[role="option"][tabindex="0"], .ui-dcc__input`)
    )?.focus({ preventScroll: !0 });
  });
  let I = (0, r.useRef)(c);
  (0, r.useEffect)(() => {
    if (c === I.current) return;
    ((I.current = c), b(!1), (N.current = `row`), w(!0));
    let e = window.setTimeout(() => w(!1), 700);
    return () => window.clearTimeout(e);
  }, [c]);
  let L = (e, n) => {
    let r = g.length - 1,
      i = g[D + 1] ?? g[D - 1] ?? null;
    (h((t) => new Set(t).add(e.id)),
      v(i?.id ?? null),
      S(({ [e.id]: t, ...n }) => n),
      F(`${d.answered}: ${s(e, n, d)}. ${r ? d.waiting(r) : d.allDone}`),
      t?.(e.id, n));
  };
  return (0, i.jsxs)(`div`, {
    ref: M,
    className: [`ui-dcc`, u].filter(Boolean).join(` `),
    "data-mode": j,
    children: [
      (0, i.jsx)(`span`, {
        className: `ui-dcc__sr`,
        role: `status`,
        "aria-live": `polite`,
        children: T,
      }),
      (0, i.jsx)(`div`, {
        className: `ui-dcc__wrap`,
        inert: j === `none`,
        children: (0, i.jsx)(`div`, {
          className: `ui-dcc__inner`,
          children:
            j === `min`
              ? (0, i.jsx)(`div`, {
                  className: `ui-dcc__box ui-dcc__box--min`,
                  children: (0, i.jsxs)(`div`, {
                    className: `ui-dcc__head`,
                    children: [
                      (0, i.jsx)(`span`, {
                        className: `ui-dcc__badge`,
                        children: d.needsYou,
                      }),
                      (0, i.jsx)(`span`, {
                        className: `ui-dcc__task ui-dcc__num`,
                        children: d.waiting(g.length),
                      }),
                      (0, i.jsx)(`span`, {
                        className: `ui-dcc__tools`,
                        children: (0, i.jsx)(`button`, {
                          type: `button`,
                          className: `ui-dcc__link ui-dcc__show`,
                          onClick: () => {
                            (b(!1), (N.current = `row`));
                          },
                          children: d.show,
                        }),
                      }),
                    ],
                  }),
                })
              : A
                ? (0, i.jsx)(
                    p,
                    {
                      d: A,
                      L: d,
                      count: g.length,
                      index: D,
                      pulse: C,
                      draft: x[A.id] ?? ``,
                      onDraft: (e) => S((t) => ({ ...t, [A.id]: e })),
                      onAnswer: (e) => L(A, e),
                      onLater: () => {
                        O &&
                          (b(!0),
                          (N.current = `show`),
                          F(`${d.later} – ${d.waiting(g.length)}`),
                          n?.(O.id));
                      },
                      onPage: (e) => {
                        g.length < 2 ||
                          (M.current?.contains(document.activeElement) &&
                            (N.current = e < 0 ? `prev` : `next`),
                          v(g[(D + e + g.length) % g.length].id));
                      },
                    },
                    A.id,
                  )
                : null,
        }),
      }),
    ],
  });
}
function p({
  d: e,
  L: t,
  count: n,
  index: a,
  pulse: s,
  draft: f,
  onDraft: p,
  onAnswer: m,
  onLater: h,
  onPage: g,
}) {
  let _ = `ui-dcc-q-${(0, r.useId)().replace(/:/g, ``)}`,
    v = o(e, t),
    y = e.kind === `pick`,
    [b, x] = (0, r.useState)(() =>
      Math.max(
        0,
        v.findIndex((e) => e.recommended),
      ),
    ),
    S = (0, r.useRef)(null),
    C = (0, r.useRef)(null),
    w = (e) => {
      (x(e), S.current?.querySelector(`[data-row="${e}"]`)?.focus());
    },
    T = () => {
      let e = f.trim();
      if (!e) return C.current?.focus();
      m({ text: e });
    };
  return (0, i.jsxs)(`div`, {
    ref: S,
    className: `ui-dcc__box`,
    role: `group`,
    "aria-labelledby": _,
    "data-pulse": s || void 0,
    onKeyDown: (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.nativeEvent.isComposing)
        return;
      if (e.key === `Escape`) return (e.preventDefault(), h());
      if (e.target.getAttribute(`role`) !== `option`) return;
      let t = Number(e.key);
      if (t >= 1 && t <= v.length)
        return (e.preventDefault(), m(v[t - 1].answer));
      if (t === v.length + 1 || (e.key === `ArrowDown` && b === v.length - 1))
        return (e.preventDefault(), C.current?.focus());
      let n = y ? [`ArrowRight`, `ArrowDown`] : [`ArrowDown`],
        r = y ? [`ArrowLeft`, `ArrowUp`] : [`ArrowUp`];
      n.includes(e.key)
        ? (e.preventDefault(), w(Math.min(v.length - 1, b + 1)))
        : r.includes(e.key)
          ? (e.preventDefault(), w(Math.max(0, b - 1)))
          : e.key === `Home`
            ? (e.preventDefault(), w(0))
            : e.key === `End`
              ? (e.preventDefault(), w(v.length - 1))
              : (e.key === `Enter` || e.key === ` `) &&
                (e.preventDefault(), m(v[b].answer));
    },
    children: [
      (0, i.jsxs)(`div`, {
        className: `ui-dcc__head`,
        children: [
          (0, i.jsx)(`span`, {
            className: `ui-dcc__badge`,
            children: t.needsYou,
          }),
          (0, i.jsx)(`span`, {
            className: `ui-dcc__task`,
            dir: `auto`,
            children: e.task,
          }),
          (0, i.jsxs)(`span`, {
            className: `ui-dcc__tools`,
            children: [
              n > 1 &&
                (0, i.jsxs)(`span`, {
                  className: `ui-dcc__pager`,
                  children: [
                    (0, i.jsx)(`button`, {
                      type: `button`,
                      className: `ui-dcc__page`,
                      "data-step": `prev`,
                      "aria-label": t.previous,
                      onClick: () => g(-1),
                      children: (0, i.jsx)(c, {}),
                    }),
                    (0, i.jsx)(`span`, {
                      className: `ui-dcc__num ui-dcc__count`,
                      style: { minWidth: `${t.of(n, n).length}ch` },
                      children: t.of(a + 1, n),
                    }),
                    (0, i.jsx)(`button`, {
                      type: `button`,
                      className: `ui-dcc__page`,
                      "data-step": `next`,
                      "aria-label": t.next,
                      onClick: () => g(1),
                      children: (0, i.jsx)(l, {}),
                    }),
                  ],
                }),
              (0, i.jsx)(`button`, {
                type: `button`,
                className: `ui-dcc__link`,
                "aria-keyshortcuts": `Escape`,
                onClick: h,
                children: t.later,
              }),
            ],
          }),
        ],
      }),
      (0, i.jsxs)(`div`, {
        className: `ui-dcc__body`,
        children: [
          (0, i.jsx)(`p`, {
            id: _,
            className: `ui-dcc__q`,
            dir: `auto`,
            children: e.question,
          }),
          e.facts &&
            e.facts.length > 0 &&
            (0, i.jsx)(`dl`, {
              className: `ui-dcc__facts`,
              children: e.facts
                .slice(0, 3)
                .map((e, t) =>
                  (0, i.jsxs)(
                    `div`,
                    {
                      children: [
                        (0, i.jsx)(`dt`, { title: e.label, children: e.label }),
                        (0, i.jsx)(`dd`, { dir: `auto`, children: e.value }),
                      ],
                    },
                    t,
                  ),
                ),
            }),
          (0, i.jsx)(`div`, {
            className: y ? `ui-dcc__tiles` : `ui-dcc__rows`,
            role: `listbox`,
            "aria-labelledby": _,
            "aria-orientation": y ? `horizontal` : `vertical`,
            "data-many": y && v.length > 3 ? `` : void 0,
            style: y ? { "--ui-dcc-cols": Math.max(3, v.length) } : void 0,
            children: v.map((e, n) =>
              (0, i.jsxs)(
                `button`,
                {
                  type: `button`,
                  role: `option`,
                  className: y ? `ui-dcc__tile` : `ui-dcc__opt`,
                  "data-row": n,
                  "aria-selected": n === b,
                  "aria-keyshortcuts": String(n + 1),
                  tabIndex: n === b ? 0 : -1,
                  onFocus: () => x(n),
                  onClick: () => m(e.answer),
                  children: [
                    y &&
                      (0, i.jsx)(`span`, {
                        className: `ui-dcc__frame`,
                        "aria-hidden": `true`,
                        children:
                          e.preview ??
                          (e.blocks
                            ? (0, i.jsx)(d, { blocks: e.blocks })
                            : null),
                      }),
                    y &&
                      e.recommended &&
                      (0, i.jsx)(`span`, {
                        className: `ui-dcc__tag ui-dcc__tag--tile`,
                        children: t.recommended,
                      }),
                    (0, i.jsxs)(`span`, {
                      className: `ui-dcc__row`,
                      children: [
                        (0, i.jsx)(`span`, {
                          className: `ui-dcc__key ui-dcc__num`,
                          "aria-hidden": `true`,
                          children: n + 1,
                        }),
                        (0, i.jsxs)(`span`, {
                          className: `ui-dcc__text`,
                          children: [
                            (0, i.jsx)(`span`, {
                              className: `ui-dcc__title`,
                              dir: `auto`,
                              children: e.title,
                            }),
                            !y &&
                              e.summary &&
                              (0, i.jsx)(`span`, {
                                className: `ui-dcc__summary`,
                                dir: `auto`,
                                children: e.summary,
                              }),
                          ],
                        }),
                        e.recommended &&
                          (0, i.jsx)(`span`, {
                            className: `ui-dcc__tag ui-dcc__tag--row`,
                            children: t.recommended,
                          }),
                      ],
                    }),
                  ],
                },
                e.id,
              ),
            ),
          }),
          (0, i.jsxs)(`div`, {
            className: `ui-dcc__own`,
            onClick: (e) => e.target === e.currentTarget && C.current?.focus(),
            children: [
              (0, i.jsx)(`span`, {
                className: `ui-dcc__key ui-dcc__num`,
                "aria-hidden": `true`,
                children: v.length + 1,
              }),
              (0, i.jsx)(`input`, {
                ref: C,
                className: `ui-dcc__input`,
                value: f,
                placeholder: t.own,
                "aria-label": `${t.own.replace(/…$/, ``)}: ${e.question}`,
                "aria-keyshortcuts": String(v.length + 1),
                dir: `auto`,
                onChange: (e) => p(e.target.value),
                onKeyDown: (e) => {
                  e.nativeEvent.isComposing ||
                    (e.key === `Enter`
                      ? (e.preventDefault(), T())
                      : e.key === `ArrowUp` &&
                        !f &&
                        (e.preventDefault(), w(v.length - 1)));
                },
              }),
              (0, i.jsx)(`button`, {
                type: `button`,
                className: `ui-dcc__send`,
                "aria-label": t.send,
                title: t.send,
                "aria-disabled": !f.trim() || void 0,
                "data-shown": f.trim() ? `` : void 0,
                tabIndex: f.trim() ? 0 : -1,
                onClick: T,
                children: (0, i.jsx)(u, {}),
              }),
            ],
          }),
        ],
      }),
    ],
  });
}
var m = "",
  h = [
    {
      id: `queue`,
      kind: `decision`,
      task: `Ingest pipeline`,
      question: `Which queue should the ingest service use?`,
      options: [
        {
          id: `kafka`,
          title: `Kafka`,
          summary: `A durable log – a day of events to replay after a bad deploy`,
          recommended: !0,
        },
        {
          id: `sqs`,
          title: `SQS`,
          summary: `Managed, nothing to run – but no replay`,
        },
        {
          id: `pg`,
          title: `Postgres queue`,
          summary: `The database you already have – won't keep up with the bursts`,
        },
        {
          id: `nats`,
          title: `NATS JetStream`,
          summary: `Light, with replay – a smaller community`,
        },
      ],
    },
    {
      id: `empty-state`,
      kind: `pick`,
      task: `Client dashboard`,
      question: `Which empty state for the dashboard?`,
      options: [
        {
          id: `illustration`,
          title: `Illustration`,
          blocks: [
            { x: 48, y: 16, w: 24, h: 20, r: 5, tone: `mid` },
            { x: 34, y: 44, w: 52, h: 4, tone: `mid` },
            { x: 42, y: 52, w: 36, h: 3, tone: `soft` },
            { x: 50, y: 61, w: 20, h: 7, r: 3, tone: `ink` },
          ],
        },
        {
          id: `checklist`,
          title: `Setup checklist`,
          blocks: [
            { x: 12, y: 12, w: 44, h: 5, tone: `mid` },
            { x: 12, y: 22, w: 96, h: 3, r: 1.5, tone: `soft` },
            { x: 12, y: 22, w: 32, h: 3, r: 1.5, tone: `ink` },
            { x: 12, y: 34, w: 8, h: 8, r: 4, tone: `ink` },
            { x: 26, y: 36, w: 54, h: 4, tone: `mid` },
            { x: 12, y: 48, w: 8, h: 8, r: 4, tone: `soft` },
            { x: 26, y: 50, w: 46, h: 4, tone: `soft` },
            { x: 12, y: 62, w: 8, h: 8, r: 4, tone: `soft` },
            { x: 26, y: 64, w: 38, h: 4, tone: `soft` },
          ],
          recommended: !0,
        },
        {
          id: `sample`,
          title: `Sample data`,
          blocks: [
            { x: 14, y: 46, w: 10, h: 22, tone: `soft` },
            { x: 30, y: 36, w: 10, h: 32, tone: `soft` },
            { x: 46, y: 50, w: 10, h: 18, tone: `soft` },
            { x: 62, y: 28, w: 10, h: 40, tone: `soft` },
            { x: 78, y: 40, w: 10, h: 28, tone: `soft` },
            { x: 94, y: 22, w: 10, h: 46, tone: `soft` },
            { x: 34, y: 12, w: 52, h: 12, r: 6, tone: `ink` },
          ],
        },
      ],
    },
    {
      id: `weekly`,
      kind: `approval`,
      task: `Weekly update`,
      question: `Send the weekly update to Northwind?`,
      facts: [
        { label: `To`, value: `Dana Reyes, Northwind` },
        {
          label: `Subject`,
          value: `Week 45: ingest is live, dashboard in review`,
        },
        {
          label: `Body`,
          value: `Ingest runs on staging and took Tuesday's spike without losing an event…`,
        },
      ],
    },
  ],
  g = {
    queue: { option: `kafka` },
    "empty-state": { option: `checklist` },
    weekly: `approve`,
  },
  _ = (e, t) => {
    let n = h.find((t) => t.id === e);
    return `${t === `approve` ? `Approved` : t === `decline` ? `Declined` : t.option ? (n?.options?.find((e) => e.id === t.option)?.title ?? t.option) : `“${t.text}”`} – on it.`;
  };
function v() {
  let [e, t] = (0, r.useState)(0),
    [a, o] = (0, r.useState)(h),
    [s, c] = (0, r.useState)(
      `Three tasks wait on you – everything else keeps running.`,
    ),
    l = (0, r.useRef)(!1),
    u = (0, r.useRef)(null);
  return (
    (0, r.useEffect)(() => {
      let e = window.setTimeout(
        () => {
          if (!a.length) {
            ((l.current = !1),
              o(h),
              c(`Three tasks wait on you – everything else keeps running.`),
              t((e) => e + 1));
            return;
          }
          if (l.current) return;
          let e = a[0];
          (c(_(e.id, g[e.id])), o((e) => e.slice(1)));
        },
        a.length ? 3400 : 2600,
      );
      return () => window.clearTimeout(e);
    }, [a]),
    (0, i.jsxs)(`div`, {
      className: `dc-demo dc-demo--clean`,
      children: [
        (0, i.jsxs)(`p`, {
          className: `dc-demo__line`,
          "aria-live": `off`,
          children: [
            (0, i.jsx)(`span`, {
              className: `dc-demo__mark`,
              "aria-hidden": `true`,
              children: [1, 0, 1, 0, 1, 0, 1, 0, 1].map((e, t) =>
                (0, i.jsx)(`i`, { style: e ? void 0 : { opacity: 0.25 } }, t),
              ),
            }),
            (0, i.jsx)(`span`, { className: `dc-demo__text`, children: s }),
          ],
        }),
        (0, i.jsx)(
          f,
          {
            decisions: a,
            onDecide: (e, t) => {
              ((l.current = !0),
                c(_(e, t)),
                o((t) => t.filter((t) => t.id !== e)),
                a.length === 1 &&
                  document.activeElement?.closest(`.dc-demo`) &&
                  u.current
                    ?.querySelector(`textarea`)
                    ?.focus({ preventScroll: !0 }));
            },
            onLater: () => {
              l.current = !0;
            },
          },
          e,
        ),
        (0, i.jsx)(`div`, {
          ref: u,
          className: `dc-demo__composer`,
          children: (0, i.jsx)(n, {
            placeholder: `Ask for anything…`,
            tray: !1,
          }),
        }),
      ],
    })
  );
}
export const DecisionCardDemo = v;
export default DecisionCardDemo;
