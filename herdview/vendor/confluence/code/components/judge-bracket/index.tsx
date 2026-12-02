// @ts-nocheck
"use client";
// Reconstructed from the public affectUI demo bundle for judge-bracket.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

var n = React,
  r = JSXRuntime,
  i = 40,
  a = 16,
  o = 28,
  s = 176,
  c = 6,
  l = (e, t) =>
    e === t - 1
      ? `Final`
      : e === t - 2
        ? `Semifinal`
        : e === t - 3
          ? `Quarterfinal`
          : `Round ${e + 1}`,
  u = (e) => e.toFixed(1);
function d(e, t) {
  let n = new Map(e.map((e) => [e.id, e])),
    r = Math.max(1, Math.round(Math.log2(Math.max(2, e.length)))),
    o = [],
    s = Array.from({ length: 2 ** r }, (t, n) => e[n]),
    c = s.map((e, t) => Math.floor(t / 2) * 100 + (t % 2) * 44 + i / 2),
    l = s;
  for (let e = 0; e < r; e++) {
    let r = [],
      i = [],
      a = [];
    for (let o = 0; o < l.length / 2; o++) {
      let s = `${e}:${o}`,
        u = l[2 * o],
        d = l[2 * o + 1],
        f = u && d ? t[s] : void 0,
        p =
          e === 0 && !u != !d
            ? (u ?? d)
            : f && (f.winner === u?.id || f.winner === d?.id)
              ? n.get(f.winner)
              : void 0,
        m = c[2 * o],
        h = c[2 * o + 1];
      (r.push({
        key: s,
        round: e,
        index: o,
        a: u,
        b: d,
        verdict: f,
        winner: p,
        ya: m,
        yb: h,
      }),
        i.push(p),
        a.push((m + h) / 2));
    }
    (o.push(r), (l = i), (c = a));
  }
  let u = o[r - 1][0],
    d = 2 ** (r - 1) * 84 + (2 ** (r - 1) - 1) * a;
  return { rounds: o, champion: u.winner, height: d };
}
var f = (e, t, n, r) => {
    let i = (e + n) / 2;
    if (Math.abs(t - r) < 1) return `M${e} ${t}H${n}`;
    let a = Math.sign(r - t),
      o = Math.min(c, Math.abs(r - t) / 2, (n - e) / 2);
    return `M${e} ${t}H${i - o}Q${i} ${t} ${i} ${t + a * o}V${r - a * o}Q${i} ${r} ${i + o} ${r}H${n}`;
  },
  p = () =>
    (0, r.jsxs)(`svg`, {
      width: `16`,
      height: `16`,
      viewBox: `0 0 16 16`,
      fill: `none`,
      "aria-hidden": `true`,
      children: [
        (0, r.jsx)(`path`, {
          d: `M2 3.5h3.5v9H2M5.5 8h3.5`,
          stroke: `currentColor`,
          strokeWidth: `1.5`,
          strokeLinecap: `round`,
          strokeLinejoin: `round`,
          opacity: `0.45`,
        }),
        (0, r.jsx)(`rect`, {
          x: `9.5`,
          y: `5.6`,
          width: `5`,
          height: `4.8`,
          rx: `1.4`,
          fill: `currentColor`,
        }),
      ],
    }),
  m = () =>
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
  h = () =>
    (0, r.jsxs)(`svg`, {
      className: `ui-jbc__spin`,
      width: `10`,
      height: `10`,
      viewBox: `0 0 24 24`,
      fill: `none`,
      "aria-hidden": `true`,
      children: [
        (0, r.jsx)(`circle`, {
          cx: `12`,
          cy: `12`,
          r: `8.5`,
          stroke: `currentColor`,
          strokeOpacity: `0.25`,
          strokeWidth: `3`,
        }),
        (0, r.jsx)(`path`, {
          d: `M12 3.5A8.5 8.5 0 0 1 20.5 12`,
          stroke: `currentColor`,
          strokeLinecap: `round`,
          strokeWidth: `3`,
        }),
      ],
    }),
  g = () =>
    (0, r.jsxs)(`svg`, {
      width: `12`,
      height: `12`,
      viewBox: `0 0 24 24`,
      fill: `none`,
      "aria-hidden": `true`,
      children: [
        (0, r.jsx)(`path`, {
          d: `M7 4h10v5a5 5 0 0 1-10 0V4Z`,
          fill: `currentColor`,
        }),
        (0, r.jsx)(`path`, {
          d: `M7 6H4.5v1.5A3.5 3.5 0 0 0 8 11M17 6h2.5v1.5A3.5 3.5 0 0 1 16 11M12 14v4M8.5 20h7`,
          stroke: `currentColor`,
          strokeWidth: `2`,
          strokeLinecap: `round`,
        }),
      ],
    });
function _({
  contenders: e,
  verdicts: t = {},
  judging: a,
  judge: c,
  task: _,
  onPick: y,
  title: b = `Judge`,
  className: x,
}) {
  let S = (0, n.useRef)(null),
    [C, w] = (0, n.useState)(0);
  (0, n.useLayoutEffect)(() => {
    let e = S.current;
    if (!e) return;
    w(e.clientWidth);
    let t = new ResizeObserver(() => w(e.clientWidth));
    return (t.observe(e), () => t.disconnect());
  }, []);
  let { rounds: T, champion: E, height: D } = d(e, t),
    O = T.length,
    k = O,
    A = C ? Math.floor((C - (k - 1) * o) / k) : 0,
    j = C > 0 && A < s,
    M = (e) => e * (A + o),
    N = T.flat(),
    P = N.filter((e) => e.winner).length,
    F = N.find((e) => e.key === a && e.a && e.b && !e.winner),
    I = T.findIndex((e) => e.some((e) => !e.winner)),
    [L, R] = (0, n.useState)(null),
    z =
      N.find((e) => e.key === L) ??
      F ??
      (E ? T[O - 1][0] : (N.filter((e) => e.winner).pop() ?? N[0])),
    B = (e) => S.current?.querySelector(`[data-key="${e}"]`)?.focus(),
    V = (e, t) => {
      let n;
      if (e.key === `ArrowDown`) n = T[t.round][t.index + 1]?.key;
      else if (e.key === `ArrowUp`) n = T[t.round][t.index - 1]?.key;
      else if (e.key === `ArrowRight`)
        n = T[t.round + 1]?.[Math.floor(t.index / 2)]?.key;
      else if (e.key === `ArrowLeft`) n = T[t.round - 1]?.[t.index * 2]?.key;
      else if (e.key === `Escape` && L) {
        (e.preventDefault(), R(null));
        return;
      }
      n && (e.preventDefault(), B(n));
    },
    H = (e) => R(L === e.key ? null : e.key),
    U = (0, n.useRef)(null),
    [W, G] = (0, n.useState)(void 0);
  (0, n.useLayoutEffect)(() => {
    let e = U.current;
    if (!e) return;
    G(e.offsetHeight);
    let t = new ResizeObserver(() => G(e.offsetHeight));
    return (t.observe(e), () => t.disconnect());
  }, [z?.key]);
  let K = (e) => {
      let t = `${l(e.round, O)}${T[e.round].length > 1 ? ` ${e.index + 1}` : ``}`;
      return e.round === 0 && !e.a != !e.b
        ? `${t}: ${(e.a ?? e.b).name} moves on without an opponent`
        : `${t}: ${e.a?.name ?? `to be decided`} against ${e.b?.name ?? `to be decided`}${e.winner ? `, ${e.winner.name} won` : e === F ? `, being judged` : ``}`;
    },
    q = (e, t) => {
      let n = e[t],
        i = !!n && e.winner?.id === n.id,
        a = !!n && !!e.winner && !i,
        o = e.verdict?.scores?.[t === `a` ? 0 : 1],
        s = i && e.round === O - 1;
      return (0, r.jsx)(`span`, {
        className: `ui-jbc__slot`,
        "data-side": t,
        "data-won": i ? `` : void 0,
        "data-lost": a ? `` : void 0,
        "data-champ": s ? `` : void 0,
        "data-empty": n ? void 0 : ``,
        style: s ? { "--ui-jbc-rounds": O } : void 0,
        children: n
          ? (0, r.jsxs)(
              `span`,
              {
                className: `ui-jbc__slot-in`,
                "data-arrive": e.round > 0 ? `` : void 0,
                children: [
                  n.icon &&
                    (0, r.jsx)(`span`, {
                      className: `ui-jbc__tile`,
                      children: n.icon,
                    }),
                  (0, r.jsx)(`span`, {
                    className: `ui-jbc__name`,
                    dir: `auto`,
                    title: n.name,
                    children: n.name,
                  }),
                  s &&
                    (0, r.jsx)(`span`, {
                      className: `ui-jbc__cup`,
                      "aria-label": `Winner`,
                      children: (0, r.jsx)(g, {}),
                    }),
                  o !== void 0 && !j
                    ? (0, r.jsx)(`span`, {
                        className: `ui-jbc__score`,
                        children: u(o),
                      })
                    : i && !s && !j
                      ? (0, r.jsx)(`span`, {
                          className: `ui-jbc__won`,
                          children: (0, r.jsx)(m, {}),
                        })
                      : null,
                ],
              },
              n.id,
            )
          : e.round === 0 && e.winner
            ? (0, r.jsx)(`span`, {
                className: `ui-jbc__bye`,
                children: `No opponent`,
              })
            : null,
      });
    };
  return (0, r.jsxs)(`div`, {
    className: [`ui-jbc`, x].filter(Boolean).join(` `),
    "data-narrow": j ? `` : void 0,
    "data-picking": L ? `` : void 0,
    children: [
      (0, r.jsxs)(`header`, {
        className: `ui-jbc__head`,
        children: [
          (0, r.jsx)(`span`, {
            className: `ui-jbc__mark`,
            children: (0, r.jsx)(p, {}),
          }),
          (0, r.jsx)(`span`, { className: `ui-jbc__title`, children: b }),
          _ &&
            (0, r.jsx)(`span`, {
              className: `ui-jbc__task`,
              dir: `auto`,
              title: _,
              children: _,
            }),
          (0, r.jsxs)(`span`, {
            className: `ui-jbc__live`,
            "data-on": F ? `` : void 0,
            "aria-hidden": !F || void 0,
            children: [(0, r.jsx)(h, {}), `Judging`],
          }),
          (0, r.jsx)(`span`, {
            className: `ui-jbc__sum`,
            "aria-live": `polite`,
            children: E
              ? `${E.name} wins`
              : I >= 0
                ? `${l(I, O)} · ${P}/${N.length}`
                : `${P}/${N.length}`,
          }),
        ],
      }),
      (0, r.jsxs)(`div`, {
        ref: S,
        className: `ui-jbc__bracket`,
        role: `group`,
        "aria-label": `${e.length} attempts${c ? `, judged by ${c}` : ``}`,
        style: j ? void 0 : { height: D },
        children: [
          !j &&
            C > 0 &&
            (0, r.jsxs)(r.Fragment, {
              children: [
                (0, r.jsx)(`div`, {
                  className: `ui-jbc__rounds`,
                  "aria-hidden": `true`,
                  children: T.map((e, t) => l(t, O)).map((e, t) =>
                    (0, r.jsx)(
                      `span`,
                      {
                        style: { left: M(t), width: A },
                        "data-on": t === I ? `` : void 0,
                        children: e,
                      },
                      e + t,
                    ),
                  ),
                }),
                (0, r.jsxs)(`svg`, {
                  className: `ui-jbc__lines`,
                  width: C,
                  height: D,
                  "aria-hidden": `true`,
                  children: [
                    N.filter((e) => e.round < O - 1).map((e) => {
                      let t = M(e.round) + A,
                        n = M(e.round + 1),
                        i = (e.ya + e.yb) / 2;
                      return [`a`, `b`].map((a) => {
                        let o = e[a],
                          s = e.winner
                            ? e.winner.id === o?.id
                              ? `won`
                              : `lost`
                            : `open`;
                        return (0, r.jsx)(
                          `path`,
                          {
                            className: `ui-jbc__line`,
                            "data-state": s,
                            d: f(t, a === `a` ? e.ya : e.yb, n, i),
                          },
                          `${e.key}${a}`,
                        );
                      });
                    }),
                    E &&
                      N.filter(
                        (e) => e.winner?.id === E.id && e.round < O - 1,
                      ).map((e) => {
                        let t = e.a?.id === E.id ? `a` : `b`;
                        return (0, r.jsx)(
                          `path`,
                          {
                            className: `ui-jbc__line ui-jbc__line--path`,
                            d: f(
                              M(e.round) + A,
                              t === `a` ? e.ya : e.yb,
                              M(e.round + 1),
                              (e.ya + e.yb) / 2,
                            ),
                            pathLength: 1,
                            style: { "--ui-jbc-step": e.round },
                          },
                          `${e.key}:path`,
                        );
                      }),
                  ],
                }),
                N.map((e) =>
                  (0, r.jsxs)(
                    `button`,
                    {
                      type: `button`,
                      className: `ui-jbc__match`,
                      "data-key": e.key,
                      "data-live": e === F ? `` : void 0,
                      "data-dim": L && L !== e.key ? `` : void 0,
                      "aria-pressed": z === e,
                      "aria-label": K(e),
                      disabled: !e.a && !e.b,
                      style: {
                        left: M(e.round),
                        top: e.ya - i / 2,
                        width: A,
                        height: e.yb - e.ya + i,
                        "--ui-jbc-gap": `${e.yb - e.ya - i}px`,
                      },
                      onClick: () => H(e),
                      onKeyDown: (t) => V(t, e),
                      children: [q(e, `a`), q(e, `b`)],
                    },
                    e.key,
                  ),
                ),
              ],
            }),
          j &&
            T.map((e, t) =>
              (0, r.jsxs)(
                `div`,
                {
                  className: `ui-jbc__list`,
                  "data-on": t === I ? `` : void 0,
                  children: [
                    (0, r.jsx)(`span`, {
                      className: `ui-jbc__list-name`,
                      children: l(t, O),
                    }),
                    e.map((e) =>
                      (0, r.jsxs)(
                        `button`,
                        {
                          type: `button`,
                          className: `ui-jbc__match ui-jbc__match--row`,
                          "data-key": e.key,
                          "data-live": e === F ? `` : void 0,
                          "data-dim": L && L !== e.key ? `` : void 0,
                          "aria-pressed": z === e,
                          "aria-label": K(e),
                          disabled: !e.a && !e.b,
                          onClick: () => H(e),
                          onKeyDown: (t) => {
                            let n = N.indexOf(e),
                              r =
                                t.key === `ArrowDown`
                                  ? N[n + 1]
                                  : t.key === `ArrowUp`
                                    ? N[n - 1]
                                    : void 0;
                            t.key === `Escape` && L
                              ? (t.preventDefault(), R(null))
                              : r && (t.preventDefault(), B(r.key));
                          },
                          children: [q(e, `a`), q(e, `b`)],
                        },
                        e.key,
                      ),
                    ),
                  ],
                },
                t,
              ),
            ),
        ],
      }),
      z &&
        (0, r.jsx)(`section`, {
          className: `ui-jbc__panel`,
          "aria-label": `Match`,
          "aria-live": `polite`,
          style: { height: W },
          children: (0, r.jsxs)(
            `div`,
            {
              className: `ui-jbc__panel-in`,
              ref: U,
              children: [
                (0, r.jsxs)(`div`, {
                  className: `ui-jbc__panel-head`,
                  children: [
                    (0, r.jsxs)(`span`, {
                      className: `ui-jbc__panel-name`,
                      children: [
                        l(z.round, O),
                        T[z.round].length > 1 ? ` ${z.index + 1}` : ``,
                      ],
                    }),
                    (0, r.jsx)(`span`, {
                      className: `ui-jbc__panel-meta`,
                      children:
                        z === F
                          ? `${c ?? `The judge`} is comparing…`
                          : z.winner
                            ? c
                              ? `Judged by ${c}`
                              : `Judged`
                            : `Not judged yet`,
                    }),
                  ],
                }),
                (0, r.jsx)(`div`, {
                  className: `ui-jbc__versus`,
                  children: [`a`, `b`].map((t) => {
                    let n = z[t],
                      i = !!n && z.winner?.id === n.id,
                      a = z.verdict?.scores?.[t === `a` ? 0 : 1];
                    return (0, r.jsxs)(
                      `div`,
                      {
                        className: `ui-jbc__answer`,
                        "data-won": i ? `` : void 0,
                        "data-lost": n && z.winner && !i ? `` : void 0,
                        children: [
                          (0, r.jsxs)(`div`, {
                            className: `ui-jbc__answer-head`,
                            children: [
                              n?.icon &&
                                (0, r.jsx)(`span`, {
                                  className: `ui-jbc__tile`,
                                  children: n.icon,
                                }),
                              (0, r.jsx)(`span`, {
                                className: `ui-jbc__answer-name`,
                                dir: `auto`,
                                children: n?.name ?? `To be decided`,
                              }),
                              i &&
                                (0, r.jsx)(`span`, {
                                  className: `ui-jbc__badge`,
                                  children: `Winner`,
                                }),
                              a !== void 0 &&
                                (0, r.jsx)(`span`, {
                                  className: `ui-jbc__score`,
                                  children: u(a),
                                }),
                            ],
                          }),
                          n?.meta &&
                            (0, r.jsx)(`span`, {
                              className: `ui-jbc__answer-meta`,
                              children: n.meta,
                            }),
                          (0, r.jsx)(`p`, {
                            className: `ui-jbc__output`,
                            dir: `auto`,
                            tabIndex: n?.output ? 0 : void 0,
                            "aria-label": n?.output
                              ? `Answer of ${n.name}`
                              : void 0,
                            children:
                              n?.output ??
                              (n
                                ? `No output given.`
                                : e.length
                                  ? `Waits for the round before.`
                                  : `No attempts yet.`),
                          }),
                        ],
                      },
                      t,
                    );
                  }),
                }),
                z.verdict?.reason &&
                  (0, r.jsx)(`p`, {
                    className: `ui-jbc__reason`,
                    dir: `auto`,
                    children: z.verdict.reason,
                  }),
                y &&
                  E &&
                  z === T[O - 1][0] &&
                  (0, r.jsx)(`div`, {
                    className: `ui-jbc__actions`,
                    children: (0, r.jsxs)(`button`, {
                      type: `button`,
                      className: `ui-jbc__btn`,
                      onClick: () => y(E),
                      children: [`Use `, E.name],
                    }),
                  }),
              ],
            },
            z.key,
          ),
        }),
    ],
  });
}
var v = "",
  y = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 1200 1200`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        fill: `#D97757`,
        d: `M 233.959793 800.214905 L 468.644287 668.536987 L 472.590637 657.100647 L 468.644287 650.738403 L 457.208069 650.738403 L 417.986633 648.322144 L 283.892639 644.69812 L 167.597321 639.865845 L 54.926208 633.825623 L 26.577238 627.785339 L 3.3e-05 592.751709 L 2.73832 575.27533 L 26.577238 559.248352 L 60.724873 562.228149 L 136.187973 567.382629 L 249.422867 575.194763 L 331.570496 580.026978 L 453.261841 592.671082 L 472.590637 592.671082 L 475.328857 584.859009 L 468.724915 580.026978 L 463.570557 575.194763 L 346.389313 495.785217 L 219.543671 411.865906 L 153.100723 363.543762 L 117.181267 339.060425 L 99.060455 316.107361 L 91.248367 266.01355 L 123.865784 230.093994 L 167.677887 233.073853 L 178.872513 236.053772 L 223.248367 270.201477 L 318.040283 343.570496 L 441.825592 434.738342 L 459.946411 449.798706 L 467.194672 444.64447 L 468.080597 441.020203 L 459.946411 427.409485 L 392.617493 305.718323 L 320.778564 181.932983 L 288.80542 130.630859 L 280.348999 99.865845 C 277.369171 87.221436 275.194641 76.590698 275.194641 63.624268 L 312.322174 13.20813 L 332.8591 6.604126 L 382.389313 13.20813 L 403.248352 31.328979 L 434.013519 101.71814 L 483.865753 212.537048 L 561.181274 363.221497 L 583.812134 407.919434 L 595.892639 449.315491 L 600.40271 461.959839 L 608.214783 461.959839 L 608.214783 454.711609 L 614.577271 369.825623 L 626.335632 265.61084 L 637.771851 131.516846 L 641.718201 93.745117 L 660.402832 48.483276 L 697.530334 24.000122 L 726.52356 37.852417 L 750.362549 72 L 747.060486 94.067139 L 732.886047 186.201416 L 705.100708 330.52356 L 686.979919 427.167847 L 697.530334 427.167847 L 709.61084 415.087341 L 758.496704 350.174561 L 840.644348 247.490051 L 876.885925 206.738342 L 919.167847 161.71814 L 946.308838 140.29541 L 997.61084 140.29541 L 1035.38269 196.429626 L 1018.469849 254.416199 L 965.637634 321.422852 L 921.825562 378.201538 L 859.006714 462.765259 L 819.785278 530.41626 L 823.409424 535.812073 L 832.75177 534.92627 L 974.657776 504.724915 L 1051.328979 490.872559 L 1142.818848 475.167786 L 1184.214844 494.496582 L 1188.724854 514.147644 L 1172.456421 554.335693 L 1074.604126 578.496765 L 959.838989 601.449829 L 788.939636 641.879272 L 786.845764 643.409485 L 789.261841 646.389343 L 866.255127 653.637634 L 899.194702 655.409424 L 979.812134 655.409424 L 1129.932861 666.604187 L 1169.154419 692.537109 L 1192.671265 724.268677 L 1188.724854 748.429688 L 1128.322144 779.194641 L 1046.818848 759.865845 L 856.590759 714.604126 L 791.355774 698.335754 L 782.335693 698.335754 L 782.335693 703.731567 L 836.69812 756.885986 L 936.322205 846.845581 L 1061.073975 962.81897 L 1067.436279 991.490112 L 1051.409424 1014.120911 L 1034.496704 1011.704712 L 924.885986 929.234924 L 882.604126 892.107544 L 786.845764 811.48999 L 780.483276 811.48999 L 780.483276 819.946289 L 802.550415 852.241699 L 919.087341 1027.409424 L 925.127625 1081.127686 L 916.671204 1098.604126 L 886.469849 1109.154419 L 853.288696 1103.114136 L 785.073914 1007.355835 L 714.684631 899.516785 L 657.906067 802.872498 L 650.979858 806.81897 L 617.476624 1167.704834 L 601.771851 1186.147705 L 565.530212 1200 L 535.328857 1177.046997 L 519.302124 1139.919556 L 535.328857 1066.550537 L 554.657776 970.792053 L 570.362488 894.68457 L 584.536926 800.134277 L 592.993347 768.724976 L 592.429626 766.630859 L 585.503479 767.516968 L 514.22821 865.369263 L 405.825531 1011.865906 L 320.053711 1103.677979 L 299.516815 1111.812256 L 263.919525 1093.369263 L 267.221497 1060.429688 L 287.114136 1031.114136 L 405.825531 880.107361 L 477.422913 786.52356 L 523.651062 732.483276 L 523.328918 724.671265 L 520.590698 724.671265 L 205.288605 929.395935 L 149.154434 936.644409 L 124.993355 914.01355 L 127.973183 876.885986 L 139.409409 864.80542 L 234.201385 799.570435 L 233.879227 799.8927 Z`,
      }),
    }),
  b = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `currentColor`,
      "aria-hidden": `true`,
      style: { color: `var(--ui-jbc-strong, #000)` },
      children: (0, r.jsx)(`path`, {
        d: `M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z`,
      }),
    }),
  x = () => {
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
  S = () =>
    (0, r.jsxs)(`svg`, {
      viewBox: `0 0 33.4 32`,
      fill: `currentColor`,
      "aria-hidden": `true`,
      style: { color: `var(--ui-jbc-strong, #000)` },
      children: [
        (0, r.jsx)(`path`, {
          d: `M12.8734 20.5407L23.9549 12.3506C24.4982 11.9491 25.2747 12.1057 25.5336 12.7294C26.896 16.0185 26.2873 19.9712 23.5766 22.6851C20.866 25.3989 17.0944 25.9941 13.6471 24.6386L9.88123 26.3843C15.2826 30.0806 21.8416 29.1665 25.9403 25.0601C29.1914 21.8051 30.1983 17.3683 29.2568 13.3673L29.2653 13.3758C27.9 7.49809 29.601 5.14871 33.0853 0.344576C33.1677 0.230667 33.2502 0.116757 33.3327 0L28.7476 4.59055V4.57631L12.8706 20.5436`,
        }),
        (0, r.jsx)(`path`, {
          d: `M10.5867 22.5312C6.70979 18.8234 7.37821 13.0852 10.6862 9.77618C13.1323 7.3271 17.14 6.32755 20.6385 7.79698L24.3959 6.05986C23.719 5.57005 22.8514 5.04322 21.8559 4.67301C17.3562 2.81914 11.969 3.7418 8.31115 7.40114C4.79271 10.9238 3.68626 16.3402 5.58628 20.9621C7.0056 24.4164 4.67893 26.8597 2.3352 29.3259C1.50465 30.2001 0.67126 31.0744 0 31.9999L10.5838 22.534`,
        }),
      ],
    }),
  C = (0, r.jsx)(y, {}),
  w = (0, r.jsx)(b, {}),
  T = (0, r.jsx)(x, {}),
  E = (0, r.jsx)(S, {}),
  D = [
    {
      id: `c1`,
      name: `Idempotency key`,
      icon: C,
      meta: `Sonnet · +18 −4 · 3 files · 42/42 tests`,
      output: `Sends one idempotency key per checkout, so Stripe returns the first charge on a retry instead of making a second.
stripe.paymentIntents.create(params, { idempotencyKey: checkout.id })`,
    },
    {
      id: `o1`,
      name: `Retry guard`,
      icon: w,
      meta: `GPT-5 · +9 −1 · 1 file · 41/42 tests`,
      output: `Skips the retry when the first request is still pending.
if (pending.has(checkout.id)) return pending.get(checkout.id)
Fails: webhook arrives before the client retry`,
    },
    {
      id: `g1`,
      name: `Row lock`,
      icon: T,
      meta: `Gemini · +31 −6 · 4 files · 42/42 tests`,
      output: `Takes a row lock on the order before charging, so two requests can't charge the same order.
SELECT … FROM orders WHERE id = $1 FOR UPDATE`,
    },
    {
      id: `x1`,
      name: `No retries`,
      icon: E,
      meta: `Grok · +2 −14 · 2 files · 39/42 tests`,
      output: `Turns off automatic retries for payment requests.
maxNetworkRetries: 0
Fails: 3 tests for flaky networks`,
    },
    {
      id: `c2`,
      name: `Webhook dedupe`,
      icon: C,
      meta: `Sonnet · +24 −3 · 2 files · 42/42 tests`,
      output: `Stores every Stripe event id it has handled and ignores repeats, so a replayed webhook can't fulfil an order twice.
if (await seen(event.id)) return 200`,
    },
    {
      id: `o2`,
      name: `State machine`,
      icon: w,
      meta: `GPT-5 · +112 −40 · 7 files · 42/42 tests`,
      output: `Rewrites checkout as a state machine – pending, charged, fulfilled – and only charges from pending.
Thorough, but touches seven files and the order model.`,
    },
    {
      id: `g2`,
      name: `Button debounce`,
      icon: T,
      meta: `Gemini · +6 −0 · 1 file · 40/42 tests`,
      output: `Disables the Pay button for 3 seconds after a click.
Fails: server-side retries still charge twice`,
    },
    {
      id: `x2`,
      name: `Refund later`,
      icon: E,
      meta: `Grok · +38 −0 · 2 files · 42/42 tests`,
      output: `A nightly job finds double charges and refunds the second one.
Customers still see two charges until the next morning.`,
    },
  ],
  O = [
    [
      `0:0`,
      {
        winner: `c1`,
        scores: [9.1, 6.2],
        reason: `The idempotency key fixes the cause at the source; the retry guard misses the case where the webhook arrives before the client retries.`,
      },
    ],
    [
      `0:1`,
      {
        winner: `g1`,
        scores: [8.3, 4.1],
        reason: `The lock keeps retries working; turning them off breaks three tests for flaky networks.`,
      },
    ],
    [
      `0:2`,
      {
        winner: `c2`,
        scores: [8.7, 7.2],
        reason: `Same safety in 2 files instead of 7 – the state machine is the bigger change for the same result.`,
      },
    ],
    [
      `0:3`,
      {
        winner: `x2`,
        scores: [3.8, 5.1],
        reason: `Neither stops the double charge; refunding at least gets the money back, the debounce does nothing for server retries.`,
      },
    ],
    [
      `1:0`,
      {
        winner: `c1`,
        scores: [9.2, 8],
        reason: `Both stop the second charge – the key needs no lock and no extra query on every checkout.`,
      },
    ],
    [
      `1:1`,
      {
        winner: `c2`,
        scores: [8.8, 4.6],
        reason: `Deduping the webhook prevents the second fulfilment; refunds after the fact still show customers two charges.`,
      },
    ],
    [
      `2:0`,
      {
        winner: `c1`,
        scores: [9.4, 8.6],
        reason: `The idempotency key stops the double charge before it happens; webhook dedupe only stops the second fulfilment. Ship the key – and keep the dedupe as a follow-up.`,
      },
    ],
  ],
  k = 900,
  A = 2,
  j = 2,
  M = A + O.length * j + 14;
function N() {
  let [e, t] = (0, n.useState)(0),
    i = (0, n.useId)(),
    [a, o] = (0, n.useState)(0);
  ((0, n.useEffect)(() => {
    let e = setInterval(() => t((e) => (e >= M ? 0 : e + 1)), k);
    return () => clearInterval(e);
  }, []),
    (0, n.useEffect)(() => {
      e === 0 && o((e) => e + 1);
    }, [e]));
  let s = Math.max(0, Math.min(O.length, Math.floor((e - A) / j))),
    c = Object.fromEntries(O.slice(0, e >= A ? s : 0)),
    l = e >= A && s < O.length ? O[s][0] : void 0;
  return (0, r.jsx)(`div`, {
    className: `jb-demo`,
    children: (0, r.jsx)(
      _,
      {
        contenders: D,
        verdicts: c,
        judging: l,
        judge: `Claude Opus`,
        task: `Fix: customers charged twice when a payment is retried`,
        onPick: () => t(0),
      },
      `${i}-${a}`,
    ),
  });
}
export const JudgeBracketDemo = N;
export default JudgeBracketDemo;
