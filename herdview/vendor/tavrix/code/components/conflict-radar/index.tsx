// @ts-nocheck
"use client";
// Reconstructed from the public upstream demo bundle for conflict-radar.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

const n = React,
  r = JSXRuntime,
  i = (e) => {
    let [t, n] = Array.isArray(e) ? e.map(Number) : [],
      r = Number.isFinite(t) ? t : n,
      i = Number.isFinite(n) ? n : t;
    return Number.isFinite(r) && Number.isFinite(i)
      ? [Math.min(r, i), Math.max(r, i)]
      : null;
  },
  a = (e) => {
    let t = new Set(),
      n = 1 / 0,
      r = -1 / 0;
    return (
      e.edits.forEach((i, a) =>
        e.edits.slice(a + 1).forEach((e) => {
          !i.span ||
            !e.span ||
            i.agentId === e.agentId ||
            i.span[0] > e.span[1] ||
            e.span[0] > i.span[1] ||
            (t.add(i.agentId).add(e.agentId),
            (n = Math.min(n, i.span[0], e.span[0])),
            (r = Math.max(r, i.span[1], e.span[1])));
        }),
      ),
      t.size ? { agents: [...t], from: n, to: r } : null
    );
  },
  o = (e) =>
    typeof Intl < `u` && `Segmenter` in Intl
      ? Array.from(new Intl.Segmenter().segment(e), (e) => e.segment)
      : Array.from(e),
  s = /^(jr|sr|ii|iii|iv)\.?$/i,
  c = (e) => {
    let t = e
      .trim()
      .split(/\s+/)
      .filter((e) => /^\p{L}/u.test(e) && !s.test(e));
    return (
      (t.length > 1 ? [t[0], t[t.length - 1]] : t)
        .map((e) => o(e)[0])
        .join(``)
        .toUpperCase() ||
      o(e.trim())[0] ||
      `?`
    );
  },
  l = { edit: `Changed`, conflict: `Conflict`, kept: `Kept`, lost: `Left out` },
  u = (e) => e.toLocaleString(`en-US`),
  d = (e, t, n = `${t}s`) => `${u(e)} ${e === 1 ? t : n}`,
  f = ([e, t]) => (e === t ? `line ${u(e)}` : `lines ${u(e)}–${u(t)}`),
  p = (e) => {
    let t = e.lastIndexOf(`/`) + 1;
    return [e.slice(0, t), e.slice(t)];
  },
  m = () =>
    (0, r.jsxs)(`svg`, {
      width: `16`,
      height: `16`,
      viewBox: `0 0 16 16`,
      fill: `none`,
      "aria-hidden": `true`,
      children: [
        (0, r.jsx)(`circle`, {
          cx: `8`,
          cy: `8`,
          r: `6.4`,
          stroke: `currentColor`,
          strokeWidth: `1.3`,
          opacity: `0.45`,
        }),
        (0, r.jsx)(`circle`, {
          cx: `8`,
          cy: `8`,
          r: `3.3`,
          stroke: `currentColor`,
          strokeWidth: `1.3`,
          opacity: `0.7`,
        }),
        (0, r.jsx)(`path`, {
          d: `M8 8 12.6 3.4`,
          stroke: `currentColor`,
          strokeWidth: `1.3`,
          strokeLinecap: `round`,
        }),
        (0, r.jsx)(`circle`, {
          cx: `11.2`,
          cy: `10.6`,
          r: `1.3`,
          fill: `currentColor`,
        }),
      ],
    }),
  h = () =>
    (0, r.jsx)(`svg`, {
      width: `12`,
      height: `12`,
      viewBox: `0 0 12 12`,
      fill: `none`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `m2.8 6.3 2.1 2.1 4.3-4.6`,
        stroke: `currentColor`,
        strokeWidth: `1.5`,
        strokeLinecap: `round`,
        strokeLinejoin: `round`,
      }),
    }),
  g = ({ place: e }) =>
    (0, r.jsx)(`span`, {
      className: `ui-crc__legend`,
      "data-place": e,
      "aria-hidden": `true`,
      children: [
        [`edit`, `Changed`],
        [`conflict`, `Conflict`],
        [`kept`, `Kept`],
      ].map(([e, t]) =>
        (0, r.jsxs)(
          `span`,
          {
            children: [
              (0, r.jsx)(`span`, {
                className: `ui-crc__bar-s`,
                "data-role": e,
                "data-key": ``,
              }),
              t,
            ],
          },
          e,
        ),
      ),
    }),
  _ = ({ agent: e }) => {
    let [t, i] = (0, n.useState)(!1),
      a = e?.avatar && !t;
    return (0, r.jsx)(`span`, {
      className: `ui-crc__avatar`,
      "data-logo": a ? `` : void 0,
      onErrorCapture: () => i(!0),
      children: a ? e?.avatar : c(e?.name ?? `?`),
    });
  };
function v({
  agents: e,
  files: t,
  title: o = `Parallel work`,
  resolved: s,
  onResolve: c,
  onMerge: v,
  className: b,
}) {
  let x = [];
  for (let t of e ?? [])
    t &&
      !x.some((e) => e.id === t.id) &&
      x.push({ ...t, name: String(t.name ?? ``).trim() || String(t.id) });
  let S = [];
  for (let e of t ?? []) {
    if (!e) continue;
    let t = (e.edits ?? [])
        .filter((e) => e && x.some((t) => t.id === e.agentId))
        .map((e) => ({ ...e, span: i(e.lines) })),
      n = S.find((t) => t.path === e.path);
    n ? n.edits.push(...t) : S.push({ path: String(e.path ?? ``), edits: t });
  }
  let [C, w] = (0, n.useState)({}),
    T = s ?? C,
    [E, D] = (0, n.useState)(null),
    O = (0, n.useRef)(0);
  (0, n.useEffect)(() => () => window.clearTimeout(O.current), []);
  let k = S.map((e) => {
      let t = a(e),
        n = t && t.agents.includes(T[e.path]) ? T[e.path] : void 0;
      return {
        file: e,
        conflict: t,
        pick: n,
        state: t ? (n ? `settled` : `conflict`) : `clean`,
      };
    }),
    A = k.filter((e) => e.state === `conflict`),
    j = k.filter((e) => e.conflict),
    M =
      k.find((e) => e.conflict && e.file.path === E) ?? A[0] ?? j[j.length - 1],
    N = (e) => x.find((t) => t.id === e),
    P = x.filter((e) => e.status !== `done`).length,
    F = x.filter((e) =>
      S.some((t) => t.edits.some((t) => t.agentId === e.id)),
    ).length,
    I = A.length === 0 && P === 0 && F > 0,
    L = (e, t) => {
      (s === void 0 && w((n) => ({ ...n, [e]: t })),
        c?.(e, t),
        D(e),
        window.clearTimeout(O.current),
        (O.current = window.setTimeout(() => D(null), 700)));
    };
  return (0, r.jsxs)(`div`, {
    className: [`ui-crc`, b].filter(Boolean).join(` `),
    children: [
      (0, r.jsxs)(`div`, {
        className: `ui-crc__card`,
        style: { "--ui-crc-n": x.length },
        children: [
          (0, r.jsxs)(`header`, {
            className: `ui-crc__bar`,
            children: [
              (0, r.jsx)(`span`, {
                className: `ui-crc__radar`,
                children: (0, r.jsx)(m, {}),
              }),
              (0, r.jsx)(`span`, {
                className: `ui-crc__title`,
                title: o,
                children: o,
              }),
              (0, r.jsx)(`button`, {
                type: `button`,
                className: `ui-crc__merge`,
                "data-ready": I || void 0,
                disabled: !I,
                onClick: v,
                children: (0, r.jsx)(
                  `span`,
                  {
                    children: A.length
                      ? `${d(A.length, `conflict`)} to settle`
                      : P
                        ? `Waiting for ${d(P, `agent`)}`
                        : F
                          ? `Merge ${d(F, `branch`, `branches`)}`
                          : `Nothing to merge`,
                  },
                  I ? `ready` : A.length ? `open${A.length}` : `wait`,
                ),
              }),
            ],
          }),
          (0, r.jsxs)(`div`, {
            className: `ui-crc__grid`,
            role: `table`,
            "aria-label": `Files by agent`,
            children: [
              (0, r.jsxs)(`div`, {
                className: `ui-crc__row`,
                "data-head": ``,
                role: `row`,
                children: [
                  (0, r.jsxs)(`span`, {
                    className: `ui-crc__file`,
                    role: `columnheader`,
                    children: [
                      (0, r.jsx)(`span`, {
                        className: `ui-crc__sr`,
                        children: `File`,
                      }),
                      (0, r.jsx)(g, { place: `head` }),
                    ],
                  }),
                  (0, r.jsx)(`span`, {
                    className: `ui-crc__cells`,
                    children: x.map((e, t) => {
                      let n = e.status !== `done`,
                        i = k.filter((t) =>
                          t.file.edits.some((t) => t.agentId === e.id),
                        ),
                        a = [
                          [`files`, i.length],
                          [
                            `conflicts`,
                            i.filter(
                              (t) =>
                                t.state === `conflict` &&
                                t.conflict.agents.includes(e.id),
                            ).length,
                          ],
                          [`kept`, i.filter((t) => t.pick === e.id).length],
                        ],
                        o = {
                          files: [`File`, `Files`],
                          conflicts: [`Conflict`, `Conflicts`],
                          kept: [`Kept`, `Kept`],
                        };
                      return (0, r.jsxs)(
                        `span`,
                        {
                          className: `ui-crc__head`,
                          role: `columnheader`,
                          "data-status": n ? `running` : `done`,
                          "data-last": t === x.length - 1 || void 0,
                          children: [
                            (0, r.jsx)(_, { agent: e }),
                            (0, r.jsx)(`span`, {
                              className: `ui-crc__hname`,
                              title: e.name,
                              children: e.name,
                            }),
                            (0, r.jsx)(`span`, {
                              className: `ui-crc__sr`,
                              children: n ? `, working` : `, done`,
                            }),
                            (0, r.jsxs)(`span`, {
                              className: `ui-crc__kpi`,
                              "aria-hidden": `true`,
                              children: [
                                (0, r.jsxs)(`span`, {
                                  className: `ui-crc__kpitop`,
                                  children: [
                                    (0, r.jsx)(_, { agent: e }),
                                    (0, r.jsx)(`b`, { children: e.name }),
                                    (0, r.jsx)(`span`, {
                                      className: `ui-crc__kpistate`,
                                      children: n ? `Working` : `Done`,
                                    }),
                                  ],
                                }),
                                e.model &&
                                  (0, r.jsx)(`span`, {
                                    className: `ui-crc__kpimodel`,
                                    children: e.model,
                                  }),
                                (0, r.jsx)(`span`, {
                                  className: `ui-crc__kpis`,
                                  children: a.map(([e, t]) =>
                                    (0, r.jsxs)(
                                      `span`,
                                      {
                                        "data-kpi": e,
                                        "data-zero": t === 0 || void 0,
                                        children: [
                                          (0, r.jsx)(`b`, { children: u(t) }),
                                          o[e][t === 1 ? 0 : 1],
                                        ],
                                      },
                                      e,
                                    ),
                                  ),
                                }),
                              ],
                            }),
                          ],
                        },
                        e.id,
                      );
                    }),
                  }),
                ],
              }),
              k.map(({ file: e, conflict: t, pick: n, state: i }, a) => {
                let [o, s] = p(e.path),
                  c = t
                    ? t.agents
                        .map((e) => x.findIndex((t) => t.id === e))
                        .filter((e) => e >= 0)
                    : [],
                  u = (0, r.jsxs)(r.Fragment, {
                    children: [
                      (0, r.jsxs)(`span`, {
                        className: `ui-crc__file`,
                        role: `cell`,
                        children: [
                          (0, r.jsx)(`span`, {
                            className: `ui-crc__dot`,
                            "data-state": i,
                            "aria-hidden": `true`,
                          }),
                          (0, r.jsx)(`span`, {
                            className: `ui-crc__sr`,
                            children:
                              i === `conflict`
                                ? `Conflict: `
                                : i === `settled`
                                  ? `Settled: `
                                  : ``,
                          }),
                          (0, r.jsxs)(`span`, {
                            className: `ui-crc__path`,
                            title: e.path,
                            children: [
                              (0, r.jsx)(`span`, {
                                className: `ui-crc__dir`,
                                children: o,
                              }),
                              (0, r.jsx)(`span`, {
                                className: `ui-crc__fname`,
                                children: s,
                              }),
                            ],
                          }),
                        ],
                      }),
                      (0, r.jsxs)(`span`, {
                        className: `ui-crc__cells`,
                        children: [
                          c.length > 1 &&
                            (0, r.jsx)(
                              `span`,
                              {
                                className: `ui-crc__link`,
                                style: {
                                  "--a": Math.min(...c),
                                  "--b": Math.max(...c),
                                },
                                "aria-hidden": `true`,
                              },
                              t.agents.join(),
                            ),
                          x.map((i, a) => {
                            let o = e.edits.find((e) => e.agentId === i.id),
                              s = t?.agents.includes(i.id),
                              c = o
                                ? n && s
                                  ? n === i.id
                                    ? `kept`
                                    : `lost`
                                  : s
                                    ? `conflict`
                                    : `edit`
                                : `none`,
                              u = o?.active && !n,
                              d =
                                s && !n
                                  ? t.agents
                                      .filter((e) => e !== i.id)
                                      .map((e) => N(e)?.name ?? e)
                                  : [];
                            return (0, r.jsxs)(
                              `span`,
                              {
                                className: `ui-crc__cell`,
                                role: `cell`,
                                "data-last": a === x.length - 1 || void 0,
                                children: [
                                  (0, r.jsx)(`span`, {
                                    className: `ui-crc__bar-s`,
                                    "data-role": c,
                                    "data-active": u || void 0,
                                  }),
                                  o &&
                                    (0, r.jsxs)(`span`, {
                                      className: `ui-crc__tip`,
                                      "data-role": c,
                                      children: [
                                        (0, r.jsxs)(`span`, {
                                          className: `ui-crc__tiptop`,
                                          children: [
                                            (0, r.jsx)(`b`, {
                                              children: i.name,
                                            }),
                                            (0, r.jsx)(`span`, {
                                              className: `ui-crc__tipstate`,
                                              children: u ? `Writing…` : l[c],
                                            }),
                                          ],
                                        }),
                                        (o.span || d.length > 0) &&
                                          (0, r.jsx)(`span`, {
                                            className: `ui-crc__tipmeta`,
                                            children: [
                                              o.span &&
                                                f(o.span).replace(/^l/, `L`),
                                              d.length > 0 &&
                                                `overlaps ${d.join(`, `)}`,
                                            ]
                                              .filter(Boolean)
                                              .join(` · `),
                                          }),
                                      ],
                                    }),
                                ],
                              },
                              i.id,
                            );
                          }),
                        ],
                      }),
                    ],
                  });
                return t
                  ? (0, r.jsx)(
                      `button`,
                      {
                        type: `button`,
                        role: `row`,
                        className: `ui-crc__row`,
                        "data-state": i,
                        "data-alt": a % 2 == 1 || void 0,
                        "aria-pressed": M?.file.path === e.path,
                        onClick: () => D(e.path),
                        children: u,
                      },
                      e.path,
                    )
                  : (0, r.jsx)(
                      `div`,
                      {
                        role: `row`,
                        className: `ui-crc__row`,
                        "data-state": i,
                        "data-alt": a % 2 == 1 || void 0,
                        children: u,
                      },
                      e.path,
                    );
              }),
              (0, r.jsx)(g, { place: `foot` }),
            ],
          }),
          (0, r.jsx)(`section`, {
            className: `ui-crc__pick`,
            "aria-live": `polite`,
            children: M?.conflict
              ? (0, r.jsxs)(r.Fragment, {
                  children: [
                    (0, r.jsxs)(
                      `div`,
                      {
                        className: `ui-crc__phead`,
                        children: [
                          (0, r.jsx)(`span`, {
                            className: `ui-crc__ptitle`,
                            children:
                              M.state === `settled` ? `Settled` : `Pick a way`,
                          }),
                          (0, r.jsxs)(`span`, {
                            className: `ui-crc__where`,
                            title: `${M.file.path} · ${f([M.conflict.from, M.conflict.to])}`,
                            children: [
                              p(M.file.path)[1],
                              ` · `,
                              f([M.conflict.from, M.conflict.to]),
                            ],
                          }),
                        ],
                      },
                      M.file.path,
                    ),
                    (0, r.jsx)(
                      `div`,
                      {
                        className: `ui-crc__ways`,
                        role: `radiogroup`,
                        "aria-label": `Ways to settle ${M.file.path}`,
                        children: M.conflict.agents.map((e) => {
                          let t = N(e),
                            n = M.file.edits.find((t) => t.agentId === e),
                            i = M.pick === e;
                          return (0, r.jsxs)(
                            `button`,
                            {
                              type: `button`,
                              role: `radio`,
                              "aria-checked": i,
                              className: `ui-crc__way`,
                              "data-lost": (M.pick && !i) || void 0,
                              onClick: () => L(M.file.path, e),
                              children: [
                                (0, r.jsxs)(`span`, {
                                  className: `ui-crc__wtop`,
                                  children: [
                                    (0, r.jsx)(_, { agent: t }),
                                    (0, r.jsx)(`span`, {
                                      className: `ui-crc__wname`,
                                      title: t?.name ?? e,
                                      children: t?.name ?? e,
                                    }),
                                    i &&
                                      (0, r.jsxs)(`span`, {
                                        className: `ui-crc__kept`,
                                        children: [(0, r.jsx)(h, {}), ` Kept`],
                                      }),
                                  ],
                                }),
                                (0, r.jsx)(`span`, {
                                  className: `ui-crc__summary`,
                                  title: n?.summary,
                                  children:
                                    n?.summary ||
                                    (n?.span
                                      ? `Changes ${f(n.span)}`
                                      : `Changes this file`),
                                }),
                              ],
                            },
                            e,
                          );
                        }),
                      },
                      `${M.file.path}-ways`,
                    ),
                  ],
                })
              : (0, r.jsx)(`div`, {
                  className: `ui-crc__calm`,
                  children: P
                    ? `Watching ${d(P, `agent`)} for overlaps`
                    : F > 1
                      ? `No overlaps – the branches merge cleanly`
                      : F
                        ? `No overlaps – the branch merges cleanly`
                        : `No changes yet`,
                }),
          }),
        ],
      }),
    ],
  });
}
var y = "",
  b = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 1200 1200`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        fill: `#D97757`,
        d: `M 233.959793 800.214905 L 468.644287 668.536987 L 472.590637 657.100647 L 468.644287 650.738403 L 457.208069 650.738403 L 417.986633 648.322144 L 283.892639 644.69812 L 167.597321 639.865845 L 54.926208 633.825623 L 26.577238 627.785339 L 3.3e-05 592.751709 L 2.73832 575.27533 L 26.577238 559.248352 L 60.724873 562.228149 L 136.187973 567.382629 L 249.422867 575.194763 L 331.570496 580.026978 L 453.261841 592.671082 L 472.590637 592.671082 L 475.328857 584.859009 L 468.724915 580.026978 L 463.570557 575.194763 L 346.389313 495.785217 L 219.543671 411.865906 L 153.100723 363.543762 L 117.181267 339.060425 L 99.060455 316.107361 L 91.248367 266.01355 L 123.865784 230.093994 L 167.677887 233.073853 L 178.872513 236.053772 L 223.248367 270.201477 L 318.040283 343.570496 L 441.825592 434.738342 L 459.946411 449.798706 L 467.194672 444.64447 L 468.080597 441.020203 L 459.946411 427.409485 L 392.617493 305.718323 L 320.778564 181.932983 L 288.80542 130.630859 L 280.348999 99.865845 C 277.369171 87.221436 275.194641 76.590698 275.194641 63.624268 L 312.322174 13.20813 L 332.8591 6.604126 L 382.389313 13.20813 L 403.248352 31.328979 L 434.013519 101.71814 L 483.865753 212.537048 L 561.181274 363.221497 L 583.812134 407.919434 L 595.892639 449.315491 L 600.40271 461.959839 L 608.214783 461.959839 L 608.214783 454.711609 L 614.577271 369.825623 L 626.335632 265.61084 L 637.771851 131.516846 L 641.718201 93.745117 L 660.402832 48.483276 L 697.530334 24.000122 L 726.52356 37.852417 L 750.362549 72 L 747.060486 94.067139 L 732.886047 186.201416 L 705.100708 330.52356 L 686.979919 427.167847 L 697.530334 427.167847 L 709.61084 415.087341 L 758.496704 350.174561 L 840.644348 247.490051 L 876.885925 206.738342 L 919.167847 161.71814 L 946.308838 140.29541 L 997.61084 140.29541 L 1035.38269 196.429626 L 1018.469849 254.416199 L 965.637634 321.422852 L 921.825562 378.201538 L 859.006714 462.765259 L 819.785278 530.41626 L 823.409424 535.812073 L 832.75177 534.92627 L 974.657776 504.724915 L 1051.328979 490.872559 L 1142.818848 475.167786 L 1184.214844 494.496582 L 1188.724854 514.147644 L 1172.456421 554.335693 L 1074.604126 578.496765 L 959.838989 601.449829 L 788.939636 641.879272 L 786.845764 643.409485 L 789.261841 646.389343 L 866.255127 653.637634 L 899.194702 655.409424 L 979.812134 655.409424 L 1129.932861 666.604187 L 1169.154419 692.537109 L 1192.671265 724.268677 L 1188.724854 748.429688 L 1128.322144 779.194641 L 1046.818848 759.865845 L 856.590759 714.604126 L 791.355774 698.335754 L 782.335693 698.335754 L 782.335693 703.731567 L 836.69812 756.885986 L 936.322205 846.845581 L 1061.073975 962.81897 L 1067.436279 991.490112 L 1051.409424 1014.120911 L 1034.496704 1011.704712 L 924.885986 929.234924 L 882.604126 892.107544 L 786.845764 811.48999 L 780.483276 811.48999 L 780.483276 819.946289 L 802.550415 852.241699 L 919.087341 1027.409424 L 925.127625 1081.127686 L 916.671204 1098.604126 L 886.469849 1109.154419 L 853.288696 1103.114136 L 785.073914 1007.355835 L 714.684631 899.516785 L 657.906067 802.872498 L 650.979858 806.81897 L 617.476624 1167.704834 L 601.771851 1186.147705 L 565.530212 1200 L 535.328857 1177.046997 L 519.302124 1139.919556 L 535.328857 1066.550537 L 554.657776 970.792053 L 570.362488 894.68457 L 584.536926 800.134277 L 592.993347 768.724976 L 592.429626 766.630859 L 585.503479 767.516968 L 514.22821 865.369263 L 405.825531 1011.865906 L 320.053711 1103.677979 L 299.516815 1111.812256 L 263.919525 1093.369263 L 267.221497 1060.429688 L 287.114136 1031.114136 L 405.825531 880.107361 L 477.422913 786.52356 L 523.651062 732.483276 L 523.328918 724.671265 L 520.590698 724.671265 L 205.288605 929.395935 L 149.154434 936.644409 L 124.993355 914.01355 L 127.973183 876.885986 L 139.409409 864.80542 L 234.201385 799.570435 L 233.879227 799.8927 Z`,
      }),
    }),
  x = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `currentColor`,
      "aria-hidden": `true`,
      style: { color: `var(--ui-crc-strong, #000)` },
      children: (0, r.jsx)(`path`, {
        d: `M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z`,
      }),
    }),
  S = () =>
    (0, r.jsxs)(`svg`, {
      viewBox: `0 0 33.4 32`,
      fill: `currentColor`,
      "aria-hidden": `true`,
      style: { color: `var(--ui-crc-strong, #000)` },
      children: [
        (0, r.jsx)(`path`, {
          d: `M12.8734 20.5407L23.9549 12.3506C24.4982 11.9491 25.2747 12.1057 25.5336 12.7294C26.896 16.0185 26.2873 19.9712 23.5766 22.6851C20.866 25.3989 17.0944 25.9941 13.6471 24.6386L9.88123 26.3843C15.2826 30.0806 21.8416 29.1665 25.9403 25.0601C29.1914 21.8051 30.1983 17.3683 29.2568 13.3673L29.2653 13.3758C27.9 7.49809 29.601 5.14871 33.0853 0.344576C33.1677 0.230667 33.2502 0.116757 33.3327 0L28.7476 4.59055V4.57631L12.8706 20.5436`,
        }),
        (0, r.jsx)(`path`, {
          d: `M10.5867 22.5312C6.70979 18.8234 7.37821 13.0852 10.6862 9.77618C13.1323 7.3271 17.14 6.32755 20.6385 7.79698L24.3959 6.05986C23.719 5.57005 22.8514 5.04322 21.8559 4.67301C17.3562 2.81914 11.969 3.7418 8.31115 7.40114C4.79271 10.9238 3.68626 16.3402 5.58628 20.9621C7.0056 24.4164 4.67893 26.8597 2.3352 29.3259C1.50465 30.2001 0.67126 31.0744 0 31.9999L10.5838 22.534`,
        }),
      ],
    }),
  C = 26,
  w = [
    {
      path: `src/lib/stripe.ts`,
      agentId: `stripe`,
      lines: [1, 120],
      from: 0.6,
      to: 5,
    },
    {
      path: `src/checkout/receipt.tsx`,
      agentId: `fix`,
      lines: [12, 30],
      from: 1,
      to: 3.5,
    },
    {
      path: `src/lib/retry.ts`,
      agentId: `retry`,
      lines: [1, 48],
      from: 1.5,
      to: 6,
    },
    {
      path: `package.json`,
      agentId: `stripe`,
      lines: [18, 18],
      from: 2,
      to: 2.8,
    },
    {
      path: `src/checkout/payment.ts`,
      agentId: `fix`,
      lines: [40, 68],
      from: 3,
      to: 7,
      summary: `Waits for the charge to settle before the receipt renders`,
    },
    {
      path: `src/checkout/payment.ts`,
      agentId: `stripe`,
      lines: [52, 80],
      from: 5.5,
      to: 11,
      summary: `Moves to PaymentIntents.confirm with an idempotency key`,
    },
    {
      path: `tests/checkout.spec.ts`,
      agentId: `fix`,
      lines: [20, 44],
      from: 6.5,
      to: 10,
      summary: `Waits for the payment before it looks for the receipt`,
    },
    {
      path: `src/checkout/payment.ts`,
      agentId: `retry`,
      lines: [44, 58],
      from: 7.5,
      to: 12,
      summary: `Wraps the charge in three retries with backoff`,
    },
    {
      path: `tests/checkout.spec.ts`,
      agentId: `retry`,
      lines: [30, 52],
      from: 9,
      to: 13,
      summary: `Adds a case where the first two charges fail`,
    },
    {
      path: `src/checkout/receipt.tsx`,
      agentId: `retry`,
      lines: [90, 104],
      from: 12,
      to: 13.5,
    },
  ],
  T = [
    `src/checkout/payment.ts`,
    `src/checkout/receipt.tsx`,
    `tests/checkout.spec.ts`,
    `src/lib/stripe.ts`,
    `src/lib/retry.ts`,
    `package.json`,
  ],
  E = { fix: 10.5, stripe: 11.5, retry: 14 },
  D = [
    [16.5, `src/checkout/payment.ts`, `stripe`],
    [19.5, `tests/checkout.spec.ts`, `retry`],
  ],
  O = [
    {
      id: `fix`,
      name: `Checkout`,
      model: `Opus 5.5 · fix/flaky-checkout`,
      Logo: b,
    },
    {
      id: `stripe`,
      name: `Stripe v2`,
      model: `GPT-5 · chore/stripe-v2`,
      Logo: x,
    },
    {
      id: `retry`,
      name: `Retries`,
      model: `Grok 4 · feat/payment-retry`,
      Logo: S,
    },
  ];
function k() {
  let [e, t] = (0, n.useState)(() => Date.now()),
    [i, a] = (0, n.useState)(e),
    [o, s] = (0, n.useState)(null);
  (0, n.useEffect)(() => {
    let n = window.setInterval(() => {
      let n = Date.now();
      ((n - e) / 1e3 > C && (t(n), s(null)), a(n));
    }, 200);
    return () => window.clearInterval(n);
  }, [e]);
  let c = Math.max(0, (i - e) / 1e3),
    l = O.map(({ Logo: e, ...t }) => ({
      ...t,
      avatar: (0, r.jsx)(e, {}),
      status: c >= E[t.id] ? `done` : `running`,
    })),
    u = T.map((e) => ({
      path: e,
      edits: w
        .filter((t) => t.path === e && c >= t.from)
        .map(({ path: e, from: t, to: n, ...r }) => ({ ...r, active: c < n })),
    })),
    d = Object.fromEntries(D.filter(([e]) => c >= e).map(([, e, t]) => [e, t]));
  return (0, r.jsx)(`div`, {
    className: `crc-demo`,
    children: (0, r.jsx)(v, {
      title: `Parallel work`,
      agents: l,
      files: u,
      resolved: o ?? d,
      onResolve: (e, t) => s((n) => ({ ...(n ?? d), [e]: t })),
    }),
  });
}
export const ConflictRadarDemo = k;
export default ConflictRadarDemo;
