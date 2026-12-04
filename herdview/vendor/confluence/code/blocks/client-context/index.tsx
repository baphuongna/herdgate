// @ts-nocheck -- faithful port of Affect UI's minified JSX-runtime source.
/* Adapted from Affect UI (blocks/client-context-clean.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import React from "react";
import { jsx, jsxs, Fragment } from "react/jsx-runtime";

/* The third argument of jsx/jsxs is a key, so use the real runtime here. */
const e = () => React;
const t = () => ({ jsx, jsxs, Fragment });

/* empty css             */ var n = e(),
  r = t(),
  i = {
    lena: { name: `Lena Hart`, avatar: `/avatars/lena.jpg` },
    jonas: { name: `Jonas Weber`, avatar: `/avatars/jonas.jpg` },
    mara: { name: `Mara Novak`, avatar: `/avatars/mara.jpg` },
    theo: { name: `Theo Brandt`, avatar: `/avatars/theo.jpg` },
  },
  a = [
    {
      id: `northwind`,
      name: `Northwind Logistics`,
      meta: `Northwind Logistics GmbH · EUR · Fiscal year ends Dec 31`,
      mark: { letter: `N`, bg: `#0190fe`, fg: `#ffffff` },
      kpis: [
        {
          label: `MRR`,
          value: `€48.2k`,
          previous: `€44.9k`,
          delta: 7.4,
          points: [31, 33, 32, 35, 36, 35, 38, 40, 41, 44],
          color: `#4fb0fe`,
        },
        {
          label: `Cash`,
          value: `€612k`,
          previous: `€648k`,
          delta: -5.6,
          points: [44, 43, 43, 41, 40, 41, 38, 37, 36, 35],
          color: `#14b3f0`,
        },
        {
          label: `Gross margin`,
          value: `64.1%`,
          previous: `62.8%`,
          delta: 1.3,
          points: [30, 31, 30, 32, 31, 33, 32, 33, 34, 34],
          color: `#a651f0`,
        },
        {
          label: `Net burn`,
          value: `€36.0k`,
          previous: `€41.5k`,
          delta: -13.3,
          points: [42, 41, 43, 40, 39, 38, 39, 36, 35, 33],
          color: `#ee3e9e`,
        },
      ],
      reports: [
        {
          name: `Monthly P&L`,
          when: `1d ago`,
          summary: `Revenue up 7% on the new Hamburg routes; freight costs flat, so margin improved by 1.3 points.`,
        },
        {
          name: `Cash runway`,
          when: `6d ago`,
          summary: `17 months at the current burn. The Q1 fleet lease pushes it to 15 if signed in January.`,
        },
        {
          name: `Board pack Q3`,
          when: `2w ago`,
          summary: `Highlights, KPIs and the three decisions for the board: pricing, fleet lease and the Nordics pilot.`,
        },
      ],
      context: [
        {
          id: `n1`,
          kind: `note`,
          author: i.lena,
          when: `today`,
          text: `CFO wants every figure in the @Monthly P&L in EUR, also for the Danish entity – no converted totals.`,
        },
        {
          id: `n2`,
          kind: `report`,
          author: i.jonas,
          when: `1d ago`,
          report: `Monthly P&L`,
        },
        {
          id: `n3`,
          kind: `files`,
          author: i.jonas,
          when: `2d ago`,
          files: [
            { name: `budget-2027.pdf`, type: `pdf` },
            { name: `fleet-costs-Q3.xlsx`, type: `xlsx` },
          ],
        },
        {
          id: `n4`,
          kind: `note`,
          author: i.lena,
          when: `4d ago`,
          text: `Renewal talks start in November. They'll ask for a lower rate if the Nordics pilot slips – keep the @Cash runway current.`,
        },
        {
          id: `n5`,
          kind: `integration`,
          when: `1w ago`,
          app: `Stripe`,
          connected: !0,
        },
      ],
    },
    {
      id: `lumen`,
      name: `Lumen Labs`,
      meta: `Lumen Labs, Inc. · GBP · Fiscal year ends Mar 31`,
      mark: { letter: `L`, bg: `#f28a2e`, fg: `#ffffff` },
      kpis: [
        {
          label: `ARR`,
          value: `£1.84m`,
          previous: `£1.62m`,
          delta: 13.6,
          points: [20, 22, 23, 25, 27, 28, 30, 33, 35, 38],
          color: `#4fb0fe`,
        },
        {
          label: `Cash`,
          value: `£980k`,
          previous: `£1.06m`,
          delta: -7.5,
          points: [46, 45, 43, 42, 41, 40, 38, 37, 36, 35],
          color: `#14b3f0`,
        },
        {
          label: `Gross margin`,
          value: `78.0%`,
          previous: `77.2%`,
          delta: 0.8,
          points: [36, 36, 37, 36, 37, 37, 38, 37, 38, 38],
          color: `#a651f0`,
        },
        {
          label: `Runway`,
          value: `17 mo`,
          previous: `18 mo`,
          delta: -5.6,
          points: [40, 39, 39, 38, 37, 37, 36, 35, 35, 34],
          color: `#ee3e9e`,
        },
      ],
      reports: [
        {
          name: `Runway forecast`,
          when: `today`,
          summary: `Hiring four engineers in Q1 shortens the runway from 19 to 17 months.`,
        },
      ],
      context: [
        {
          id: `l1`,
          kind: `report`,
          author: i.mara,
          when: `today`,
          report: `Runway forecast`,
        },
        {
          id: `l2`,
          kind: `note`,
          author: i.mara,
          when: `2d ago`,
          text: `Hiring plan adds four engineers in Q1 – reflect it in the @Runway forecast before the board meeting.`,
        },
        {
          id: `l3`,
          kind: `files`,
          author: i.theo,
          when: `4d ago`,
          files: [{ name: `hiring-plan.doc`, type: `doc` }],
        },
      ],
    },
    {
      id: `halcyon`,
      name: `Halcyon Health`,
      meta: `Halcyon Health Ltd · USD · Fiscal year ends Jun 30`,
      mark: { letter: `H`, bg: `#0b8576`, fg: `#ffffff` },
      kpis: [
        {
          label: `Revenue`,
          value: `$212k`,
          previous: `$198k`,
          delta: 7.1,
          points: [30, 29, 31, 33, 32, 34, 35, 34, 36, 37],
          color: `#4fb0fe`,
        },
        {
          label: `Cash`,
          value: `$1.21m`,
          previous: `$1.19m`,
          delta: 1.7,
          points: [38, 38, 39, 38, 39, 40, 39, 40, 41, 41],
          color: `#14b3f0`,
        },
        {
          label: `Gross margin`,
          value: `58.3%`,
          previous: `59.0%`,
          delta: -0.7,
          points: [36, 35, 36, 35, 35, 34, 35, 34, 34, 33],
          color: `#a651f0`,
        },
        {
          label: `Net profit`,
          value: `$18.4k`,
          previous: `$12.0k`,
          delta: 53.3,
          points: [20, 21, 19, 22, 24, 23, 26, 27, 29, 31],
          color: `#ee3e9e`,
        },
      ],
      reports: [
        {
          name: `Clinic margins`,
          when: `3d ago`,
          summary: `Two of nine clinics run below 40% margin; both opened this year.`,
        },
      ],
      context: [
        {
          id: `h1`,
          kind: `note`,
          author: i.theo,
          when: `yesterday`,
          text: `New clinics need 12 months before they count in the @Clinic margins comparison.`,
        },
        {
          id: `h2`,
          kind: `integration`,
          when: `2w ago`,
          app: `Stripe`,
          connected: !0,
        },
      ],
    },
  ],
  o = {
    id: ``,
    name: ``,
    meta: ``,
    mark: { letter: ``, bg: `transparent`, fg: `inherit` },
    kpis: [],
    reports: [],
    context: [],
  },
  s = {
    all: `All`,
    note: `Notes`,
    files: `Files`,
    report: `Reports`,
    integration: `Integrations`,
  },
  c = [
    { id: `context`, label: `Context` },
    { id: `reports`, label: `Reports` },
    { id: `financials`, label: `Financials` },
    { id: `settings`, label: `Settings` },
  ],
  l = [
    { name: `board-deck-Q3.pdf`, type: `pdf` },
    { name: `pipeline-export.csv`, type: `csv` },
    { name: `headcount.xlsx`, type: `xlsx` },
  ],
  u = [`#a651f0`, `#c21f78`, `#0a85b8`, `#8f6c00`],
  d = (e) => (Array.from(e.trim())[0] ?? ``).toUpperCase(),
  ee = (e) => new Intl.NumberFormat().format(e),
  te = new Intl.NumberFormat(`en`, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
function ne({
  clients: e = a,
  me: t = { name: `Sofia Lind`, avatar: `/avatars/sofia.jpg` },
  onAddContext: i = undefined as any,
  onCreateClient: ne = undefined as any,
  className: f = undefined as string | undefined,
}) {
  let p = `ui-cxc` + (0, n.useId)().replace(/[^a-zA-Z0-9_-]/g, ``),
    [m, g] = (0, n.useState)(e),
    [ye, xe] = (0, n.useState)(e[0]?.id),
    [Se, _] = (0, n.useState)(() =>
      Object.fromEntries(e.map((e) => [e.id, e.context])),
    ),
    [v, y] = (0, n.useState)({}),
    [b, x] = (0, n.useState)(`context`),
    [S, C] = (0, n.useState)(null),
    [De, w] = (0, n.useState)(null),
    [Oe, T] = (0, n.useState)(null),
    [E, D] = (0, n.useState)(``),
    [O, k] = (0, n.useState)(`all`),
    [A, j] = (0, n.useState)(``),
    [ke, M] = (0, n.useState)(0),
    [N, P] = (0, n.useState)([]),
    [F, I] = (0, n.useState)(null),
    [Ae, L] = (0, n.useState)(!1),
    [R, je] = (0, n.useState)(``),
    [Me, Ne] = (0, n.useState)({}),
    [Pe, Fe] = (0, n.useState)({}),
    [Ie, Le] = (0, n.useState)(null),
    [z, B] = (0, n.useState)(null),
    V = (0, n.useRef)(null),
    H = (0, n.useRef)(null),
    U = (0, n.useRef)(null),
    W = (0, n.useRef)(null),
    [Re, ze] = (0, n.useState)(0),
    G = m.find((e) => e.id === ye) ?? m[0] ?? o,
    K = Se[G.id] ?? [],
    Be = G.reports.map((e) => e.name),
    Ve = K.filter((e) => (O === `all` || e.kind === O) && ie(e, E)),
    q = Me[G.id] ?? `3m ago`,
    He = (e, t) => Pe[G.id]?.[e] ?? t,
    J =
      K.find((e) => e.kind === `integration` && e.app === `Stripe`)
        ?.connected ?? !1,
    Y = z === null ? null : A.slice(z + 1, ke),
    X =
      Y !== null && !/\n/.test(Y)
        ? Be.filter((e) => e.toLowerCase().includes(Y.toLowerCase())).slice(
            0,
            4,
          )
        : [],
    Z = Math.min(Re, Math.max(0, X.length - 1));
  (0, n.useEffect)(() => {
    if (!F) return;
    let e = () => {
        (I(null), L(!1));
      },
      t = (t) => {
        t.target.closest?.(`[data-cxc-menu]`) || e();
      },
      n = (t) => {
        t.key === `Escape` && (e(), (F === `client` ? H : U).current?.focus());
      },
      r = W.current;
    return (
      (
        r?.querySelector(`[aria-selected="true"]`) ??
        r?.querySelector(`[data-item]`)
      )?.focus(),
      document.addEventListener(`pointerdown`, t),
      document.addEventListener(`keydown`, n),
      () => {
        (document.removeEventListener(`pointerdown`, t),
          document.removeEventListener(`keydown`, n));
      }
    );
  }, [F]);
  let Ue = (e) => {
      if (e.target.tagName === `INPUT`) return;
      let t = Array.from(e.currentTarget.querySelectorAll(`[data-item]`)),
        n = t.indexOf(document.activeElement),
        r = t.length - 1,
        i =
          e.key === `ArrowDown`
            ? n < r
              ? n + 1
              : 0
            : e.key === `ArrowUp`
              ? n > 0
                ? n - 1
                : r
              : e.key === `Home`
                ? 0
                : e.key === `End`
                  ? r
                  : -1;
      i >= 0
        ? (e.preventDefault(), t[i]?.focus())
        : e.key === `Tab` && (I(null), L(!1));
    },
    We = (e) => (t) => {
      (t.key === `ArrowDown` || t.key === `ArrowUp`) &&
        (t.preventDefault(), I(e), L(!1));
    },
    Q = (e) => {
      (_((t) => ({ ...t, [G.id]: [e, ...(t[G.id] ?? [])] })), Le(e.id));
    },
    Ge = (e) => {
      (F === `client` && H.current?.focus(),
        xe(e),
        I(null),
        L(!1),
        D(``),
        k(`all`),
        C(null),
        w(null));
    },
    Ke = () => {
      let e = R.trim();
      if (!e) return;
      let t = `client-${Date.now()}`,
        n = {
          id: t,
          name: e,
          meta: `New client · connect their books under Settings`,
          mark: { letter: d(e), bg: u[m.length % u.length], fg: `#ffffff` },
          kpis: G.kpis.map((e) => ({
            ...e,
            value: `–`,
            previous: `–`,
            delta: 0,
            points: e.points.map(() => 1),
          })),
          reports: [],
          context: [],
        };
      (g((e) => [...e, n]),
        _((e) => ({ ...e, [t]: [] })),
        ne?.(e),
        je(``),
        Ge(t),
        x(`context`));
    },
    qe = () => {
      if (q === `syncing`) return;
      let e = G.id;
      (Ne((t) => ({ ...t, [e]: `syncing` })),
        setTimeout(() => Ne((t) => ({ ...t, [e]: `just now` })), 900));
    },
    Je = () => {
      let e = A.trim();
      if (!e && !N.length) return;
      let n = `new-${Date.now()}`;
      (Q(
        N.length
          ? {
              id: n,
              kind: `files`,
              author: t,
              when: `just now`,
              files: N,
              text: e || void 0,
            }
          : { id: n, kind: `note`, author: t, when: `just now`, text: e },
      ),
        i?.(G.id, e, N),
        j(``),
        P([]),
        k(`all`),
        D(``),
        B(null));
    },
    Ye = (e, t) => {
      (_((t) => ({ ...t, [G.id]: (t[G.id] ?? []).filter((t) => t.id !== e) })),
        t && requestAnimationFrame(() => V.current?.focus()));
    },
    Xe = () => {
      let e = l.find((e) => !N.some((t) => t.name === e.name));
      e && P((t) => [...t, e]);
    },
    Ze = (e, t) => {
      (j(e), M(t), ze(0));
      let n = e.slice(0, t),
        r = n.lastIndexOf(`@`);
      B(
        r >= 0 &&
          (r === 0 || /\s/.test(n[r - 1])) &&
          !/\n|\s\s/.test(n.slice(r))
          ? r
          : null,
      );
    },
    Qe = (e) => {
      if (z === null) return;
      let t = `${A.slice(0, z)}@${e} ${A.slice(ke)}`,
        n = z + e.length + 2;
      (j(t),
        M(n),
        B(null),
        requestAnimationFrame(() => {
          (V.current?.focus(), V.current?.setSelectionRange(n, n));
        }));
    },
    $e = (e) => {
      (x(`reports`), w(e));
    },
    et = (e) => {
      (x(`context`),
        j((t) => `${t}${t && !t.endsWith(` `) ? ` ` : ``}@${e} `),
        requestAnimationFrame(() => V.current?.focus()));
    },
    tt = (e) => {
      Oe ||
        (T(e),
        setTimeout(() => {
          (T(null),
            y((t) => ({ ...t, [`${G.id}:${e}`]: `just now` })),
            Q({
              id: `rep-${Date.now()}`,
              kind: `report`,
              author: t,
              when: `just now`,
              report: e,
            }));
        }, 1100));
    },
    nt = () =>
      Q({
        id: `int-${Date.now()}`,
        kind: `integration`,
        when: `just now`,
        app: `Stripe`,
        connected: !J,
      }),
    rt = (e) => {
      (C(e), x(`financials`));
    },
    $ = c.findIndex((e) => e.id === b);
  return m.length
    ? (0, r.jsxs)(`section`, {
        className: [`ui-cxc`, f].filter(Boolean).join(` `),
        children: [
          (0, r.jsxs)(`header`, {
            className: `ui-cxc__head`,
            children: [
              (0, r.jsxs)(
                `div`,
                {
                  className: `ui-cxc__who`,
                  children: [
                    (0, r.jsx)(ae, { client: G, size: 36 }),
                    (0, r.jsxs)(`div`, {
                      className: `ui-cxc__who-text`,
                      children: [
                        (0, r.jsx)(`h2`, {
                          className: `ui-cxc__name`,
                          title: G.name,
                          children: G.name,
                        }),
                        G.meta &&
                          (0, r.jsx)(`p`, {
                            className: `ui-cxc__meta`,
                            title: G.meta,
                            children: G.meta,
                          }),
                      ],
                    }),
                  ],
                },
                G.id,
              ),
              (0, r.jsxs)(`div`, {
                className: `ui-cxc__actions`,
                children: [
                  (0, r.jsxs)(`button`, {
                    type: `button`,
                    className: `ui-cxc__chip-btn ui-cxc__sync`,
                    onClick: qe,
                    "aria-label": `Sync now`,
                    children: [
                      (0, r.jsx)(`span`, {
                        className: `ui-cxc__sync-dot`,
                        "data-state": q,
                        "aria-hidden": `true`,
                      }),
                      (0, r.jsx)(`span`, {
                        children: q === `syncing` ? `Syncing…` : `Synced ${q}`,
                      }),
                      (0, r.jsx)(`span`, {
                        className: `ui-cxc__spin`,
                        "data-spinning": q === `syncing` || void 0,
                        children: (0, r.jsx)(he, {}),
                      }),
                    ],
                  }),
                  (0, r.jsxs)(`div`, {
                    className: `ui-cxc__pop`,
                    "data-cxc-menu": ``,
                    children: [
                      (0, r.jsxs)(`button`, {
                        ref: H,
                        type: `button`,
                        className: `ui-cxc__chip-btn`,
                        "aria-haspopup": `listbox`,
                        "aria-expanded": F === `client`,
                        onKeyDown: We(`client`),
                        onClick: () => {
                          (I(F === `client` ? null : `client`), L(!1));
                        },
                        children: [`Switch client`, (0, r.jsx)(de, {})],
                      }),
                      F === `client` &&
                        (0, r.jsxs)(`div`, {
                          className: `ui-cxc__menu ui-cxc__menu--end`,
                          ref: W,
                          onKeyDown: Ue,
                          children: [
                            (0, r.jsx)(`ul`, {
                              role: `listbox`,
                              "aria-label": `Client`,
                              children: m.map((e) =>
                                (0, r.jsx)(
                                  `li`,
                                  {
                                    children: (0, r.jsxs)(`button`, {
                                      type: `button`,
                                      role: `option`,
                                      "aria-selected": e.id === G.id,
                                      tabIndex: -1,
                                      "data-item": ``,
                                      className: `ui-cxc__menu-item`,
                                      title: e.name,
                                      onClick: () => Ge(e.id),
                                      children: [
                                        (0, r.jsx)(ae, { client: e, size: 20 }),
                                        (0, r.jsx)(`span`, {
                                          className: `ui-cxc__menu-label`,
                                          children: e.name,
                                        }),
                                        (0, r.jsx)(`span`, {
                                          className: `ui-cxc__menu-check`,
                                          children:
                                            e.id === G.id && (0, r.jsx)(pe, {}),
                                        }),
                                      ],
                                    }),
                                  },
                                  e.id,
                                ),
                              ),
                            }),
                            (0, r.jsx)(`div`, {
                              className: `ui-cxc__menu-sep`,
                            }),
                            Ae
                              ? (0, r.jsxs)(`form`, {
                                  className: `ui-cxc__create`,
                                  onSubmit: (e) => {
                                    (e.preventDefault(), Ke());
                                  },
                                  children: [
                                    (0, r.jsx)(`input`, {
                                      autoFocus: !0,
                                      value: R,
                                      onChange: (e) => je(e.target.value),
                                      placeholder: `Client name`,
                                      "aria-label": `New client name`,
                                      maxLength: 40,
                                    }),
                                    (0, r.jsx)(`button`, {
                                      type: `submit`,
                                      className: `ui-cxc__primary`,
                                      disabled: !R.trim(),
                                      children: `Add`,
                                    }),
                                  ],
                                })
                              : (0, r.jsxs)(`button`, {
                                  type: `button`,
                                  className: `ui-cxc__menu-item`,
                                  tabIndex: -1,
                                  "data-item": ``,
                                  onClick: () => L(!0),
                                  children: [
                                    (0, r.jsx)(`span`, {
                                      className: `ui-cxc__menu-plus`,
                                      children: (0, r.jsx)(ue, {}),
                                    }),
                                    (0, r.jsx)(`span`, {
                                      className: `ui-cxc__menu-label`,
                                      children: `New client`,
                                    }),
                                  ],
                                }),
                          ],
                        }),
                    ],
                  }),
                ],
              }),
            ],
          }),
          G.kpis.length > 0 &&
            (0, r.jsx)(
              `div`,
              {
                className: `ui-cxc__kpis`,
                "data-picked":
                  (b === `financials` && G.kpis.some((e) => e.label === S)) ||
                  void 0,
                children: G.kpis.map((e, t) =>
                  (0, r.jsxs)(
                    `button`,
                    {
                      type: `button`,
                      className: `ui-cxc__kpi`,
                      "aria-pressed": b === `financials` && S === e.label,
                      onClick: () => rt(e.label),
                      children: [
                        (0, r.jsx)(`span`, {
                          className: `ui-cxc__kpi-label`,
                          title: e.label,
                          children: e.label,
                        }),
                        (0, r.jsxs)(`span`, {
                          className: `ui-cxc__kpi-row`,
                          children: [
                            (0, r.jsx)(oe, { value: e.value }),
                            (0, r.jsx)(se, {
                              points: e.points,
                              color: e.color,
                              delay: t * 90,
                            }),
                          ],
                        }),
                      ],
                    },
                    `${t}-${e.label}`,
                  ),
                ),
              },
              `k-${G.id}`,
            ),
          (0, r.jsxs)(`div`, {
            className: `ui-cxc__card`,
            children: [
              (0, r.jsxs)(`div`, {
                className: `ui-cxc__toolbar`,
                children: [
                  (0, r.jsxs)(`div`, {
                    className: `ui-cxc__seg`,
                    role: `tablist`,
                    "aria-label": `Client sections`,
                    style: { "--i": $ },
                    onKeyDown: (e) => {
                      let t =
                        e.key === `ArrowRight`
                          ? ($ + 1) % c.length
                          : e.key === `ArrowLeft`
                            ? ($ - 1 + c.length) % c.length
                            : e.key === `Home`
                              ? 0
                              : e.key === `End`
                                ? c.length - 1
                                : -1;
                      t < 0 ||
                        (e.preventDefault(),
                        x(c[t].id),
                        e.currentTarget
                          .querySelectorAll(`[role="tab"]`)
                          [t]?.focus());
                    },
                    children: [
                      (0, r.jsx)(`span`, {
                        className: `ui-cxc__seg-thumb`,
                        "aria-hidden": `true`,
                      }),
                      c.map((e) =>
                        (0, r.jsx)(
                          `button`,
                          {
                            type: `button`,
                            role: `tab`,
                            id: `${p}-tab-${e.id}`,
                            "aria-controls": `${p}-panel`,
                            "aria-selected": b === e.id,
                            tabIndex: b === e.id ? 0 : -1,
                            onClick: () => x(e.id),
                            children: e.label,
                          },
                          e.id,
                        ),
                      ),
                    ],
                  }),
                  b === `context` &&
                    (0, r.jsxs)(`div`, {
                      className: `ui-cxc__tools`,
                      children: [
                        (0, r.jsxs)(`label`, {
                          className: `ui-cxc__search`,
                          children: [
                            (0, r.jsx)(ge, {}),
                            (0, r.jsx)(`input`, {
                              value: E,
                              onChange: (e) => D(e.target.value),
                              placeholder: `Search`,
                              "aria-label": `Search context`,
                            }),
                            E &&
                              (0, r.jsx)(`button`, {
                                type: `button`,
                                className: `ui-cxc__clear`,
                                "aria-label": `Clear search`,
                                onClick: () => D(``),
                                children: (0, r.jsx)(me, {}),
                              }),
                          ],
                        }),
                        (0, r.jsxs)(`div`, {
                          className: `ui-cxc__pop`,
                          "data-cxc-menu": ``,
                          children: [
                            (0, r.jsxs)(`button`, {
                              ref: U,
                              type: `button`,
                              className: `ui-cxc__chip-btn`,
                              "aria-haspopup": `listbox`,
                              "aria-expanded": F === `filter`,
                              onKeyDown: We(`filter`),
                              "data-active": O !== `all` || void 0,
                              onClick: () =>
                                I(F === `filter` ? null : `filter`),
                              children: [
                                (0, r.jsx)(_e, {}),
                                (0, r.jsx)(`span`, {
                                  className: `ui-cxc__btn-label`,
                                  children: s[O],
                                }),
                                (0, r.jsx)(fe, {}),
                              ],
                            }),
                            F === `filter` &&
                              (0, r.jsx)(`div`, {
                                className: `ui-cxc__menu ui-cxc__menu--end`,
                                ref: W,
                                onKeyDown: Ue,
                                children: (0, r.jsx)(`ul`, {
                                  role: `listbox`,
                                  "aria-label": `Show`,
                                  children: Object.keys(s).map((e) =>
                                    (0, r.jsx)(
                                      `li`,
                                      {
                                        children: (0, r.jsxs)(`button`, {
                                          type: `button`,
                                          role: `option`,
                                          "aria-selected": O === e,
                                          tabIndex: -1,
                                          "data-item": ``,
                                          className: `ui-cxc__menu-item`,
                                          onClick: () => {
                                            (k(e), I(null), U.current?.focus());
                                          },
                                          children: [
                                            (0, r.jsx)(Te, { kind: e }),
                                            (0, r.jsx)(`span`, {
                                              className: `ui-cxc__menu-label`,
                                              children: s[e],
                                            }),
                                            (0, r.jsx)(`span`, {
                                              className: `ui-cxc__menu-count`,
                                              children: ee(
                                                e === `all`
                                                  ? K.length
                                                  : K.filter(
                                                      (t) => t.kind === e,
                                                    ).length,
                                              ),
                                            }),
                                            (0, r.jsx)(`span`, {
                                              className: `ui-cxc__menu-check`,
                                              children:
                                                O === e && (0, r.jsx)(pe, {}),
                                            }),
                                          ],
                                        }),
                                      },
                                      e,
                                    ),
                                  ),
                                }),
                              }),
                          ],
                        }),
                      ],
                    }),
                ],
              }),
              (0, r.jsxs)(
                `div`,
                {
                  className: `ui-cxc__panel`,
                  id: `${p}-panel`,
                  role: `tabpanel`,
                  "aria-labelledby": `${p}-tab-${b}`,
                  children: [
                    b === `context` &&
                      (0, r.jsxs)(r.Fragment, {
                        children: [
                          (0, r.jsxs)(`div`, {
                            className: `ui-cxc__compose`,
                            children: [
                              (0, r.jsx)(h, { person: t, size: 28 }),
                              (0, r.jsxs)(`div`, {
                                className: `ui-cxc__composer`,
                                children: [
                                  (0, r.jsx)(`textarea`, {
                                    ref: V,
                                    value: A,
                                    onChange: (e) =>
                                      Ze(
                                        e.target.value,
                                        e.target.selectionStart,
                                      ),
                                    onSelect: (e) =>
                                      M(e.currentTarget.selectionStart),
                                    onKeyDown: (e) => {
                                      if (
                                        X.length &&
                                        (e.key === `ArrowDown` ||
                                          e.key === `ArrowUp`)
                                      ) {
                                        e.preventDefault();
                                        let t = e.key === `ArrowDown` ? 1 : -1;
                                        ze((Z + t + X.length) % X.length);
                                        return;
                                      }
                                      if (
                                        X.length &&
                                        (e.key === `Enter` || e.key === `Tab`)
                                      ) {
                                        (e.preventDefault(), Qe(X[Z]));
                                        return;
                                      }
                                      (e.key === `Escape` && B(null),
                                        e.key === `Enter` &&
                                          (e.metaKey || e.ctrlKey) &&
                                          (e.preventDefault(), Je()));
                                    },
                                    rows: 2,
                                    placeholder: G.reports.length
                                      ? `Add a goal, request or decision – type @ to mention a report`
                                      : `Add a goal, request or decision for this client`,
                                    "aria-label": `New context`,
                                    "aria-controls": X.length
                                      ? `${p}-mentions`
                                      : void 0,
                                    "aria-activedescendant": X.length
                                      ? `${p}-mention-${Z}`
                                      : void 0,
                                  }),
                                  X.length > 0 &&
                                    (0, r.jsx)(`ul`, {
                                      className: `ui-cxc__suggest`,
                                      role: `listbox`,
                                      "aria-label": `Mention a report`,
                                      id: `${p}-mentions`,
                                      children: X.map((e, t) =>
                                        (0, r.jsx)(
                                          `li`,
                                          {
                                            children: (0, r.jsxs)(`button`, {
                                              type: `button`,
                                              role: `option`,
                                              id: `${p}-mention-${t}`,
                                              "aria-selected": t === Z,
                                              tabIndex: -1,
                                              className: `ui-cxc__menu-item`,
                                              onMouseDown: (e) =>
                                                e.preventDefault(),
                                              onClick: () => Qe(e),
                                              children: [
                                                (0, r.jsx)(Ce, {}),
                                                (0, r.jsx)(`span`, {
                                                  className: `ui-cxc__menu-label`,
                                                  children: e,
                                                }),
                                              ],
                                            }),
                                          },
                                          e,
                                        ),
                                      ),
                                    }),
                                  N.length > 0 &&
                                    (0, r.jsx)(`div`, {
                                      className: `ui-cxc__attached`,
                                      children: N.map((e) =>
                                        (0, r.jsxs)(
                                          `span`,
                                          {
                                            className: `ui-cxc__file-chip`,
                                            children: [
                                              (0, r.jsx)(ce, { type: e.type }),
                                              (0, r.jsx)(`span`, {
                                                className: `ui-cxc__file-name`,
                                                title: e.name,
                                                children: e.name,
                                              }),
                                              (0, r.jsx)(`button`, {
                                                type: `button`,
                                                "aria-label": `Remove ${e.name}`,
                                                onClick: () =>
                                                  P((t) =>
                                                    t.filter(
                                                      (t) => t.name !== e.name,
                                                    ),
                                                  ),
                                                children: (0, r.jsx)(me, {}),
                                              }),
                                            ],
                                          },
                                          e.name,
                                        ),
                                      ),
                                    }),
                                  (0, r.jsxs)(`div`, {
                                    className: `ui-cxc__composer-bar`,
                                    children: [
                                      (0, r.jsx)(`button`, {
                                        type: `button`,
                                        className: `ui-cxc__icon-btn`,
                                        "aria-label": `Attach a file`,
                                        onClick: Xe,
                                        disabled: N.length >= l.length,
                                        children: (0, r.jsx)(ve, {}),
                                      }),
                                      (0, r.jsxs)(`span`, {
                                        className: `ui-cxc__hint`,
                                        "aria-hidden": `true`,
                                        children: [
                                          (0, r.jsx)(`kbd`, { children: `⌘` }),
                                          (0, r.jsx)(`kbd`, {
                                            children: `Enter`,
                                          }),
                                        ],
                                      }),
                                      (0, r.jsx)(`button`, {
                                        type: `button`,
                                        className: `ui-cxc__primary`,
                                        onClick: Je,
                                        disabled: !A.trim() && !N.length,
                                        children: `Add context`,
                                      }),
                                    ],
                                  }),
                                ],
                              }),
                            ],
                          }),
                          Ve.length > 0
                            ? (0, r.jsx)(`ol`, {
                                className: `ui-cxc__timeline`,
                                children: Ve.map((e) =>
                                  (0, r.jsx)(
                                    re,
                                    {
                                      entry: e,
                                      fresh: e.id === Ie,
                                      query: E,
                                      reports: Be,
                                      mine:
                                        `author` in e &&
                                        e.author.name === t.name,
                                      onReport: $e,
                                      onRemove: (t) => Ye(e.id, t),
                                    },
                                    e.id,
                                  ),
                                ),
                              })
                            : (0, r.jsx)(`div`, {
                                className: `ui-cxc__empty`,
                                children:
                                  K.length === 0
                                    ? (0, r.jsx)(`p`, {
                                        children: `No context yet – add the first goal or file above.`,
                                      })
                                    : (0, r.jsxs)(`p`, {
                                        children: [
                                          `Nothing matches`,
                                          E ? ` “${E}”` : ``,
                                          O === `all`
                                            ? ``
                                            : ` in ${s[O].toLowerCase()}`,
                                          `.`,
                                          ` `,
                                          (0, r.jsx)(`button`, {
                                            type: `button`,
                                            onClick: () => {
                                              (D(``), k(`all`));
                                            },
                                            children: `Show everything`,
                                          }),
                                        ],
                                      }),
                              }),
                        ],
                      }),
                    b === `reports` &&
                      (G.reports.length
                        ? (0, r.jsx)(`ul`, {
                            className: `ui-cxc__list`,
                            children: G.reports.map((e) => {
                              let t = De === e.name,
                                n = Oe === e.name;
                              return (0, r.jsxs)(
                                `li`,
                                {
                                  className: `ui-cxc__report`,
                                  "data-open": t || void 0,
                                  children: [
                                    (0, r.jsxs)(`button`, {
                                      type: `button`,
                                      className: `ui-cxc__report-head`,
                                      "aria-expanded": t,
                                      onClick: () => w(t ? null : e.name),
                                      children: [
                                        (0, r.jsx)(`span`, {
                                          className: `ui-cxc__row-icon`,
                                          children: (0, r.jsx)(be, {}),
                                        }),
                                        (0, r.jsxs)(`span`, {
                                          className: `ui-cxc__row-main`,
                                          children: [
                                            (0, r.jsx)(`strong`, {
                                              title: e.name,
                                              children: e.name,
                                            }),
                                            (n ||
                                              v[`${G.id}:${e.name}`] ||
                                              e.when) &&
                                              (0, r.jsx)(`span`, {
                                                children: n
                                                  ? `Regenerating…`
                                                  : `Generated ${v[`${G.id}:${e.name}`] ?? e.when}`,
                                              }),
                                          ],
                                        }),
                                        (0, r.jsx)(`span`, {
                                          className: `ui-cxc__chevron`,
                                          children: (0, r.jsx)(fe, {}),
                                        }),
                                      ],
                                    }),
                                    (0, r.jsx)(`div`, {
                                      className: `ui-cxc__report-body`,
                                      inert: !t || void 0,
                                      children: (0, r.jsxs)(`div`, {
                                        children: [
                                          e.summary &&
                                            (0, r.jsx)(`p`, {
                                              children: e.summary,
                                            }),
                                          (0, r.jsxs)(`div`, {
                                            className: `ui-cxc__report-actions`,
                                            children: [
                                              (0, r.jsxs)(`button`, {
                                                type: `button`,
                                                className: `ui-cxc__chip-btn`,
                                                onClick: () => et(e.name),
                                                children: [
                                                  (0, r.jsx)(we, {}),
                                                  `Mention in context`,
                                                ],
                                              }),
                                              (0, r.jsxs)(`button`, {
                                                type: `button`,
                                                className: `ui-cxc__chip-btn`,
                                                onClick: () => tt(e.name),
                                                disabled: n,
                                                children: [
                                                  (0, r.jsx)(`span`, {
                                                    className: `ui-cxc__spin`,
                                                    "data-spinning":
                                                      n || void 0,
                                                    children: (0, r.jsx)(
                                                      he,
                                                      {},
                                                    ),
                                                  }),
                                                  n
                                                    ? `Regenerating…`
                                                    : `Regenerate`,
                                                ],
                                              }),
                                            ],
                                          }),
                                        ],
                                      }),
                                    }),
                                  ],
                                },
                                e.name,
                              );
                            }),
                          })
                        : (0, r.jsx)(`div`, {
                            className: `ui-cxc__empty ui-cxc__empty--flush`,
                            children: (0, r.jsx)(`p`, {
                              children: `No reports yet. Connect the books under Settings to generate the first one.`,
                            }),
                          })),
                    b === `financials` &&
                      !G.kpis.length &&
                      (0, r.jsx)(`div`, {
                        className: `ui-cxc__empty ui-cxc__empty--flush`,
                        children: (0, r.jsx)(`p`, {
                          children: `No figures yet. Connect the books under Settings to see them here.`,
                        }),
                      }),
                    b === `financials` &&
                      G.kpis.length > 0 &&
                      (0, r.jsx)(`ul`, {
                        className: `ui-cxc__list`,
                        children: G.kpis.map((e, t) =>
                          (0, r.jsx)(
                            `li`,
                            {
                              className: `ui-cxc__fin`,
                              "data-active": S === e.label || void 0,
                              children: (0, r.jsxs)(`button`, {
                                type: `button`,
                                onClick: () =>
                                  C(S === e.label ? null : e.label),
                                "aria-pressed": S === e.label,
                                children: [
                                  (0, r.jsxs)(`span`, {
                                    className: `ui-cxc__row-main`,
                                    children: [
                                      (0, r.jsx)(`strong`, {
                                        title: e.label,
                                        children: e.label,
                                      }),
                                      e.previous &&
                                        (0, r.jsxs)(`span`, {
                                          children: [
                                            `Previous month `,
                                            e.previous,
                                          ],
                                        }),
                                    ],
                                  }),
                                  (0, r.jsx)(se, {
                                    points: e.points,
                                    color: e.color,
                                    delay: 0,
                                    wide: !0,
                                  }),
                                  (0, r.jsxs)(`span`, {
                                    className: `ui-cxc__fin-value`,
                                    children: [
                                      (0, r.jsx)(`strong`, {
                                        children: e.value,
                                      }),
                                      e.value !== `–` &&
                                        Number.isFinite(e.delta) &&
                                        (0, r.jsxs)(`span`, {
                                          "data-trend":
                                            e.delta >= 0 ? `up` : `down`,
                                          children: [
                                            e.delta >= 0 ? `+` : `−`,
                                            te.format(Math.abs(e.delta)),
                                            `%`,
                                          ],
                                        }),
                                    ],
                                  }),
                                ],
                              }),
                            },
                            `${t}-${e.label}`,
                          ),
                        ),
                      }),
                    b === `settings` &&
                      (0, r.jsxs)(`ul`, {
                        className: `ui-cxc__list`,
                        children: [
                          (0, r.jsxs)(`li`, {
                            className: `ui-cxc__row`,
                            children: [
                              (0, r.jsx)(`span`, {
                                className: `ui-cxc__app`,
                                children: (0, r.jsx)(le, {}),
                              }),
                              (0, r.jsxs)(`span`, {
                                className: `ui-cxc__row-main`,
                                children: [
                                  (0, r.jsx)(`strong`, { children: `Stripe` }),
                                  (0, r.jsx)(`span`, {
                                    children: J
                                      ? `Revenue and payouts sync every hour`
                                      : `Not connected`,
                                  }),
                                ],
                              }),
                              (0, r.jsx)(`button`, {
                                type: `button`,
                                className: `ui-cxc__chip-btn`,
                                onClick: nt,
                                children: J ? `Disconnect` : `Connect`,
                              }),
                            ],
                          }),
                          [
                            [
                              `ai`,
                              `Use context in AI answers`,
                              `Notes and files are read before every answer`,
                              !0,
                            ],
                            [
                              `digest`,
                              `Daily digest`,
                              `A short email when new context or files arrive`,
                              !1,
                            ],
                            [
                              `share`,
                              `Share reports with the client`,
                              `Generated reports show up in their portal`,
                              !1,
                            ],
                          ].map(([e, t, n, i]) => {
                            let a = He(e, i);
                            return (0, r.jsxs)(
                              `li`,
                              {
                                className: `ui-cxc__row`,
                                children: [
                                  (0, r.jsxs)(`span`, {
                                    className: `ui-cxc__row-main`,
                                    children: [
                                      (0, r.jsx)(`strong`, { children: t }),
                                      (0, r.jsx)(`span`, { children: n }),
                                    ],
                                  }),
                                  (0, r.jsx)(`button`, {
                                    type: `button`,
                                    role: `switch`,
                                    "aria-checked": a,
                                    "aria-label": t,
                                    className: `ui-cxc__toggle`,
                                    onClick: () =>
                                      Fe((t) => ({
                                        ...t,
                                        [G.id]: { ...t[G.id], [e]: !a },
                                      })),
                                    children: (0, r.jsx)(`span`, {}),
                                  }),
                                ],
                              },
                              e,
                            );
                          }),
                        ],
                      }),
                  ],
                },
                `${b}-${G.id}`,
              ),
            ],
          }),
        ],
      })
    : (0, r.jsxs)(`section`, {
        className: [`ui-cxc`, f].filter(Boolean).join(` `),
        children: [
          (0, r.jsx)(`div`, {
            className: `ui-cxc__card ui-cxc__card--none`,
            children: (0, r.jsx)(`p`, {
              className: `ui-cxc__none`,
              children: `No clients yet.`,
            }),
          }),
        ],
      });
}
function re({
  entry: e,
  fresh: t,
  query: n,
  reports: i,
  mine: a,
  onReport: o,
  onRemove: s,
}) {
  let c = (e) => m(e, n);
  return (0, r.jsxs)(`li`, {
    className: `ui-cxc__item`,
    "data-fresh": t || void 0,
    children: [
      (0, r.jsx)(`span`, {
        className: `ui-cxc__node`,
        "data-kind": e.kind,
        children:
          e.kind === `integration`
            ? (0, r.jsx)(le, {})
            : (0, r.jsx)(Te, { kind: e.kind }),
      }),
      (0, r.jsxs)(`div`, {
        className: `ui-cxc__body`,
        children: [
          (0, r.jsxs)(`div`, {
            className: `ui-cxc__line`,
            children: [
              e.kind === `integration`
                ? (0, r.jsxs)(`span`, {
                    children: [
                      e.connected ? `Connected ` : `Disconnected `,
                      (0, r.jsx)(`strong`, { children: c(e.app) }),
                    ],
                  })
                : (0, r.jsxs)(r.Fragment, {
                    children: [
                      (0, r.jsx)(h, { person: e.author, size: 20 }),
                      (0, r.jsxs)(`span`, {
                        children: [
                          (0, r.jsx)(`strong`, { children: c(e.author.name) }),
                          e.kind === `note` && ` added context`,
                          e.kind === `report` &&
                            (0, r.jsxs)(r.Fragment, {
                              children: [
                                ` generated `,
                                ((e) =>
                                  i.includes(e)
                                    ? (0, r.jsx)(`button`, {
                                        type: `button`,
                                        className: `ui-cxc__ref`,
                                        onClick: () => o(e),
                                        children: c(e),
                                      })
                                    : (0, r.jsx)(`span`, {
                                        className: `ui-cxc__ref`,
                                        children: c(e),
                                      }))(e.report),
                              ],
                            }),
                          e.kind === `files` &&
                            (0, r.jsxs)(r.Fragment, {
                              children: [
                                ` added `,
                                e.files.map((t, n) =>
                                  (0, r.jsxs)(
                                    `span`,
                                    {
                                      className: `ui-cxc__file`,
                                      children: [
                                        n > 0 &&
                                          (n === e.files.length - 1
                                            ? ` and `
                                            : `, `),
                                        (0, r.jsx)(ce, { type: t.type }),
                                        (0, r.jsx)(`span`, {
                                          className: `ui-cxc__ref`,
                                          children: c(t.name),
                                        }),
                                      ],
                                    },
                                    `${n}-${t.name}`,
                                  ),
                                ),
                              ],
                            }),
                        ],
                      }),
                    ],
                  }),
              e.when &&
                (0, r.jsx)(`span`, {
                  className: `ui-cxc__when`,
                  children: e.when,
                }),
              a &&
                (0, r.jsx)(`button`, {
                  type: `button`,
                  className: `ui-cxc__remove`,
                  "aria-label": `Remove entry`,
                  onClick: (e) => s(e.detail === 0),
                  children: (0, r.jsx)(v, {}),
                }),
            ],
          }),
          (e.kind === `note` || (e.kind === `files` && e.text)) &&
            (0, r.jsx)(`div`, {
              className: `ui-cxc__note`,
              children: f(e.text ?? ``, i, n, o),
            }),
        ],
      }),
    ],
  });
}
function f(e, t, n, i) {
  if (!t.length) return m(e, n);
  let a = [...t].sort((e, t) => t.length - e.length).map(p);
  return e.split(RegExp(`(@(?:${a.join(`|`)}))`, `g`)).map((e, a) => {
    let o = e.startsWith(`@`) ? e.slice(1) : ``;
    return t.includes(o)
      ? (0, r.jsxs)(
          `button`,
          {
            type: `button`,
            className: `ui-cxc__mention`,
            title: o,
            onClick: () => i(o),
            children: [(0, r.jsx)(Ce, {}), (0, r.jsx)(`span`, { children: o })],
          },
          a,
        )
      : (0, r.jsx)(`span`, { children: m(e, n) }, a);
  });
}
var p = (e) => e.replace(/[.*+?^${}()|[\]\\]/g, `\\$&`);
function m(e, t) {
  let n = t.trim();
  return n
    ? e
        .split(RegExp(`(${p(n)})`, `ig`))
        .map((e, t) =>
          e.toLowerCase() === n.toLowerCase()
            ? (0, r.jsx)(`mark`, { children: e }, t)
            : e,
        )
    : e;
}
var ie = (e, t) => {
  let n = t.trim().toLowerCase();
  return (
    !n ||
    [
      `author` in e ? e.author.name : ``,
      e.kind === `note` ? e.text : ``,
      e.kind === `files`
        ? `${e.text ?? ``} ${e.files.map((e) => e.name).join(` `)}`
        : ``,
      e.kind === `report` ? e.report : ``,
      e.kind === `integration` ? e.app : ``,
    ]
      .join(` `)
      .toLowerCase()
      .includes(n)
  );
};
function ae({ client: e, size: t }) {
  return (0, r.jsx)(`span`, {
    className: `ui-cxc__mark`,
    style: {
      width: t,
      height: t,
      background: e.mark.bg,
      color: e.mark.fg,
      fontSize: t * 0.5,
    },
    "aria-hidden": `true`,
    children: e.mark.letter || d(e.name),
  });
}
function h({ person: e, size: t }) {
  let [i, a] = (0, n.useState)(null);
  return e.avatar && i !== e.avatar
    ? (0, r.jsx)(`img`, {
        className: `ui-cxc__avatar`,
        src: e.avatar,
        alt: ``,
        width: t,
        height: t,
        style: { width: t, height: t },
        onError: () => a(e.avatar ?? null),
      })
    : (0, r.jsx)(`span`, {
        className: `ui-cxc__avatar ui-cxc__avatar--initial`,
        style: { width: t, height: t, fontSize: t * 0.45 },
        "aria-hidden": `true`,
        children: d(e.name),
      });
}
function oe({ value: e }) {
  let t = (0, n.useRef)(null);
  return (
    (0, n.useLayoutEffect)(() => {
      let e = t.current;
      if (!e) return;
      let n = () => {
        e.style.fontSize = ``;
        let t = parseFloat(getComputedStyle(e).fontSize);
        for (; e.scrollWidth > e.clientWidth + 1 && t > 13; )
          (--t, (e.style.fontSize = `${t}px`));
      };
      (n(), document.fonts?.ready.then(n));
      let r = new ResizeObserver(n);
      return (r.observe(e.parentElement ?? e), () => r.disconnect());
    }, [e]),
    (0, r.jsx)(`span`, { ref: t, className: `ui-cxc__kpi-value`, children: e })
  );
}
function se({ points: e, delay: t, wide: n = !1 }) {
  let i = n ? 96 : 64;
  if (((e = e.filter(Number.isFinite)), e.length < 2))
    return (0, r.jsx)(`svg`, {
      className: `ui-cxc__spark`,
      "data-wide": n || void 0,
      viewBox: `0 0 ${i} 24`,
      "aria-hidden": `true`,
    });
  let a = Math.min(...e),
    o = Math.max(...e),
    s = e.map((t, n) => [
      (n / (e.length - 1)) * (i - 4) + 2,
      21 - ((t - a) / (o - a || 1)) * 18,
    ]),
    c = s
      .map(([e, t], n) => `${n ? `L` : `M`}${e.toFixed(1)} ${t.toFixed(1)}`)
      .join(` `),
    [l, u] = s[s.length - 1];
  return (0, r.jsxs)(`svg`, {
    className: `ui-cxc__spark`,
    "data-wide": n || void 0,
    viewBox: `0 0 ${i} 24`,
    "aria-hidden": `true`,
    children: [
      (0, r.jsx)(`path`, {
        d: c,
        pathLength: 1,
        style: { animationDelay: `${t}ms` },
      }),
      (0, r.jsx)(`circle`, {
        cx: l,
        cy: u,
        r: `2.25`,
        style: { animationDelay: `${t + 520}ms` },
      }),
    ],
  });
}
function ce({ type: e }) {
  let t = { pdf: `#f04438`, xlsx: `#1e8a4f`, csv: `#14b3f0`, doc: `#4fb0fe` }[
    e
  ];
  return (0, r.jsxs)(`svg`, {
    className: `ui-cxc__file-icon`,
    viewBox: `0 0 16 18`,
    "aria-label": e.toUpperCase(),
    children: [
      (0, r.jsx)(`path`, {
        d: `M3 1.5h6.5l4 4v10a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1Z`,
        fill: `var(--ui-cxc-card)`,
        stroke: `var(--ui-cxc-line-strong)`,
      }),
      (0, r.jsx)(`path`, {
        d: `M9.5 1.5v3a1 1 0 0 0 1 1h3`,
        fill: `none`,
        stroke: `var(--ui-cxc-line-strong)`,
      }),
      (0, r.jsx)(`rect`, {
        x: `0.5`,
        y: `9.5`,
        width: `10`,
        height: `5`,
        rx: `1.5`,
        fill: t,
      }),
    ],
  });
}
var le = () =>
    (0, r.jsxs)(`svg`, {
      viewBox: `0 0 24 24`,
      className: `ui-cxc__stripe`,
      "aria-label": `Stripe`,
      children: [
        (0, r.jsx)(`rect`, {
          width: `24`,
          height: `24`,
          rx: `6`,
          fill: `#635BFF`,
        }),
        (0, r.jsx)(`path`, {
          fill: `#fff`,
          transform: `translate(5 5) scale(0.5833)`,
          d: `M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.594-7.305h.003z`,
        }),
      ],
    }),
  g = ({ children: e }) =>
    (0, r.jsx)(`svg`, {
      className: `ui-cxc__icon`,
      viewBox: `0 0 24 24`,
      "aria-hidden": `true`,
      children: e,
    }),
  ue = () =>
    (0, r.jsx)(g, { children: (0, r.jsx)(`path`, { d: `M12 4v16M4 12h16` }) }),
  de = () =>
    (0, r.jsx)(g, {
      children: (0, r.jsx)(`path`, { d: `m8 9 4-4 4 4M8 15l4 4 4-4` }),
    }),
  fe = () =>
    (0, r.jsx)(g, { children: (0, r.jsx)(`path`, { d: `m6 9 6 6 6-6` }) }),
  pe = () =>
    (0, r.jsx)(g, {
      children: (0, r.jsx)(`path`, { d: `m5 12.5 4.5 4.5L19 7.5` }),
    }),
  me = () =>
    (0, r.jsx)(g, {
      children: (0, r.jsx)(`path`, { d: `M18 6 6 18M6 6l12 12` }),
    }),
  he = () =>
    (0, r.jsx)(g, {
      children: (0, r.jsx)(`path`, { d: `M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5` }),
    }),
  ge = () =>
    (0, r.jsxs)(g, {
      children: [
        (0, r.jsx)(`circle`, { cx: `11`, cy: `11`, r: `7` }),
        (0, r.jsx)(`path`, { d: `m16.5 16.5 4 4` }),
      ],
    }),
  _e = () =>
    (0, r.jsx)(g, {
      children: (0, r.jsx)(`path`, { d: `M4 7h16M7 12h10M10 17h4` }),
    }),
  ve = () =>
    (0, r.jsx)(g, {
      children: (0, r.jsx)(`path`, {
        d: `m20 11.5-8.2 8.2a5 5 0 0 1-7.1-7.1l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4L15 7`,
      }),
    }),
  ye = () =>
    (0, r.jsx)(g, {
      children: (0, r.jsx)(`path`, {
        d: `M8 13h8M8 9h5M4.5 5.5A2 2 0 0 1 6.5 3.5h11a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H10l-5.5 4v-15Z`,
      }),
    }),
  be = () =>
    (0, r.jsx)(g, {
      children: (0, r.jsx)(`path`, {
        d: `M7 17v-5M12 17V7M17 17v-3M3.5 12c0-4 0-6 1.25-7.25S8 3.5 12 3.5s6 0 7.25 1.25S20.5 8 20.5 12s0 6-1.25 7.25S16 20.5 12 20.5s-6 0-7.25-1.25S3.5 16 3.5 12Z`,
      }),
    }),
  xe = () =>
    (0, r.jsx)(g, {
      children: (0, r.jsx)(`path`, {
        d: `M3.5 7.5a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-10Z`,
      }),
    }),
  Se = () =>
    (0, r.jsx)(g, {
      children: (0, r.jsx)(`path`, {
        d: `M9 3.5v4M15 3.5v4M6.5 7.5h11v3a5.5 5.5 0 0 1-11 0v-3ZM12 16v4.5`,
      }),
    }),
  _ = () =>
    (0, r.jsx)(g, {
      children: (0, r.jsx)(`path`, {
        d: `M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01`,
      }),
    }),
  Ce = () =>
    (0, r.jsx)(g, {
      children: (0, r.jsx)(`path`, {
        d: `M7 3.5h7l4 4V20a.5.5 0 0 1-.5.5h-10.5a.5.5 0 0 1-.5-.5V4a.5.5 0 0 1 .5-.5ZM14 3.5V8h4`,
      }),
    }),
  we = () =>
    (0, r.jsxs)(g, {
      children: [
        (0, r.jsx)(`circle`, { cx: `12`, cy: `12`, r: `3.5` }),
        (0, r.jsx)(`path`, {
          d: `M15.5 12v1.5a2.5 2.5 0 0 0 5 0V12a8.5 8.5 0 1 0-3.4 6.8`,
        }),
      ],
    }),
  v = () =>
    (0, r.jsx)(g, {
      children: (0, r.jsx)(`path`, {
        d: `M4.5 6.5h15M9.5 6.5V4.5h5v2M6.5 6.5l.8 12a1.5 1.5 0 0 0 1.5 1.5h6.4a1.5 1.5 0 0 0 1.5-1.5l.8-12M10 11v5M14 11v5`,
      }),
    });
function Te({ kind: e }) {
  return e === `note`
    ? (0, r.jsx)(ye, {})
    : e === `report`
      ? (0, r.jsx)(be, {})
      : e === `files`
        ? (0, r.jsx)(xe, {})
        : e === `integration`
          ? (0, r.jsx)(Se, {})
          : (0, r.jsx)(_, {});
}
export { ne as ClientContext };
export { a as defaultClients, i as defaultPeople };
export default ne;
