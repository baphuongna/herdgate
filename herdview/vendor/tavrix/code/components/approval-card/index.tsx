// @ts-nocheck
"use client";
// Reconstructed from the public affectUI demo bundle for approval-card.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

const n = React,
  r = JSXRuntime,
  i = { low: `Low`, medium: `Medium`, high: `High` };
function a({
  title: e,
  description: t,
  risk: a,
  icon: u,
  details: d,
  preview: ee,
  children: te,
  status: f,
  defaultStatus: ne = `pending`,
  onApprove: re,
  onDeny: ie,
  onEdit: p,
  expiresIn: m,
  onExpire: ae,
  allowAlways: oe = !0,
  alwaysLabel: se = `Always allow this action`,
  approveLabel: ce = `Approve`,
  denyLabel: le = `Deny`,
  editLabel: ue = `Edit`,
  shortcuts: h = !0,
  label: g,
  actions: _ = `card`,
  className: de,
}) {
  let v = (0, n.useId)(),
    [fe, pe] = (0, n.useState)(ne),
    y = f ?? fe,
    b = y !== `pending`,
    [x, S] = (0, n.useState)(!1),
    [C, w] = (0, n.useState)(!1),
    [T, E] = (0, n.useState)(`user`),
    [D, O] = (0, n.useState)(() => (b ? Date.now() : null)),
    [me, k] = (0, n.useState)(``),
    [he, A] = (0, n.useState)(!1),
    [ge, j] = (0, n.useState)(!1),
    [_e, ve] = (0, n.useState)(`⌘`),
    [M, ye] = (0, n.useState)(y),
    [N, P] = (0, n.useState)(!1),
    [F, I] = (0, n.useState)(!1);
  M !== y &&
    (ye(y),
    y === `pending`
      ? (P(!1), I(!0), S(!1), w(!1), E(`user`), O(null), k(``))
      : (P(M === `pending`),
        I(!1),
        O(Date.now()),
        k(
          `${y === `approved` ? `Approved` : T === `timeout` ? `Expired` : `Denied`}: ${e}`,
        )));
  let L = (0, n.useRef)(null),
    be = (0, n.useRef)(null),
    R = (0, n.useRef)(null),
    z = (0, n.useRef)(!1);
  (0, n.useEffect)(() => {
    let e = navigator.userAgentData?.platform ?? navigator.platform ?? ``;
    /mac|iphone|ipad|ipod/i.test(e || navigator.userAgent) || ve(`Ctrl`);
  }, []);
  let B = async () => {
      if (b || C) return;
      let e = re?.({ always: x });
      if (e && typeof e.then == `function`) {
        w(!0);
        try {
          await e;
        } catch {
          w(!1);
          return;
        }
        w(!1);
      }
      f === void 0 && pe(`approved`);
    },
    V = (e = `user`) => {
      b ||
        (C && e === `user`) ||
        (E(e),
        e === `timeout` && ae?.(),
        ie?.({ reason: e }),
        f === void 0 && pe(`denied`));
    },
    xe = (e) => {
      b ||
        C ||
        e.defaultPrevented ||
        (e.key === `Enter` && (e.metaKey || e.ctrlKey)
          ? (e.preventDefault(), B())
          : e.key === `Escape` && (e.preventDefault(), V(`user`)));
    },
    H = typeof m == `number` && Number.isFinite(m) && m > 0 ? m * 1e3 : 0,
    U = (0, n.useRef)(H),
    [W, G] = (0, n.useState)(Math.ceil(H / 1e3)),
    K = (0, n.useRef)(() => {});
  ((0, n.useLayoutEffect)(() => {
    K.current = () => V(`timeout`);
  }),
    (0, n.useEffect)(() => {
      y === `pending` && ((U.current = H), G(Math.ceil(H / 1e3)));
    }, [y, H]));
  let q = he || ge || C;
  (0, n.useEffect)(() => {
    if (!H || b || q) return;
    let e = performance.now(),
      t = 0,
      n = (r) => {
        if (
          ((U.current -= r - e),
          (e = r),
          G(Math.max(0, Math.ceil(U.current / 1e3))),
          U.current <= 0)
        ) {
          K.current();
          return;
        }
        t = requestAnimationFrame(n);
      };
    return ((t = requestAnimationFrame(n)), () => cancelAnimationFrame(t));
  }, [H, b, q]);
  let J = (0, n.useRef)(0),
    Y = (0, n.useRef)(!1),
    X = (0, n.useRef)(!1);
  ((0, n.useEffect)(() => {
    let e = L.current;
    if (!e || typeof ResizeObserver > `u`) return;
    let t = new ResizeObserver(() => {
      Y.current || (J.current = e.offsetHeight);
    });
    return (t.observe(e), () => t.disconnect());
  }, []),
    (0, n.useLayoutEffect)(() => {
      let e = L.current;
      if (!e) return;
      if (!X.current) {
        ((X.current = !0), (J.current = e.offsetHeight));
        return;
      }
      let t = document.activeElement;
      (b && t && e.contains(t) && be.current?.focus({ preventScroll: !0 }),
        !b && z.current && R.current?.focus({ preventScroll: !0 }),
        (z.current = !1));
      let n = J.current;
      e.style.height = ``;
      let r = e.offsetHeight;
      if (!n || n === r) return;
      ((Y.current = !0),
        (e.style.height = `${n}px`),
        e.offsetHeight,
        (e.style.height = `${r}px`));
      let i = window.setTimeout(() => {
        ((e.style.height = ``), (Y.current = !1), (J.current = e.offsetHeight));
      }, 560);
      return () => {
        (window.clearTimeout(i), (e.style.height = ``), (Y.current = !1));
      };
    }, [b]));
  let [, Se] = (0, n.useState)(0);
  (0, n.useEffect)(() => {
    if (!b) return;
    let e = window.setInterval(() => Se((e) => e + 1), 3e4);
    return () => window.clearInterval(e);
  }, [b]);
  let Ce = `${v}-title`,
    we = `${v}-row`,
    Te = `${v}-desc`,
    Z = `${v}-timer`,
    Q = ee ?? te,
    Ee = y === `approved` ? `Approved` : T === `timeout` ? `Expired` : `Denied`,
    De = [t ? Te : null, H && !b ? Z : null].filter(Boolean).join(` `),
    Oe =
      oe &&
      (0, r.jsxs)(`label`, {
        className: `ui-apc__always`,
        children: [
          (0, r.jsxs)(`span`, {
            className: `ui-apc__box`,
            children: [
              (0, r.jsx)(`input`, {
                type: `checkbox`,
                checked: x,
                disabled: C,
                onChange: (e) => S(e.target.checked),
              }),
              (0, r.jsx)(`svg`, {
                viewBox: `0 0 16 16`,
                "aria-hidden": `true`,
                children: (0, r.jsx)(`path`, { d: `M4 8.3 6.8 11 12 5.2` }),
              }),
            ],
          }),
          (0, r.jsx)(`span`, {
            className: `ui-apc__always-label`,
            children: se,
          }),
        ],
      }),
    $ = (0, r.jsxs)(`div`, {
      className: `ui-apc__foot`,
      children: [
        _ === `card` && Oe,
        H > 0 &&
          (0, r.jsxs)(`span`, {
            className: `ui-apc__expires`,
            "data-paused": q || void 0,
            "data-low": W <= 10 || void 0,
            "aria-hidden": `true`,
            children: [
              (0, r.jsxs)(`svg`, {
                viewBox: `0 0 16 16`,
                children: [
                  (0, r.jsx)(`circle`, { cx: `8`, cy: `8`, r: `6` }),
                  (0, r.jsx)(`path`, { d: `M8 5v3.2l2 1.3` }),
                ],
              }),
              `Expires in `,
              o(W),
            ],
          }),
        (0, r.jsxs)(`div`, {
          className: `ui-apc__actions`,
          children: [
            p &&
              (0, r.jsx)(`button`, {
                type: `button`,
                className: `ui-apc__btn ui-apc__btn--ghost`,
                "aria-disabled": C || void 0,
                onClick: () => !C && p(),
                children: ue,
              }),
            (0, r.jsxs)(`button`, {
              type: `button`,
              className: `ui-apc__btn ui-apc__btn--quiet ui-apc__deny`,
              "aria-keyshortcuts": `Escape`,
              "aria-disabled": C || void 0,
              onClick: () => V(`user`),
              children: [
                le,
                h &&
                  (0, r.jsx)(`kbd`, {
                    className: `ui-apc__kbd`,
                    "aria-hidden": `true`,
                    children: `Esc`,
                  }),
              ],
            }),
            (0, r.jsxs)(`button`, {
              ref: R,
              type: `button`,
              className: `ui-apc__btn ui-apc__btn--primary ui-apc__approve`,
              "aria-keyshortcuts": `Meta+Enter Control+Enter`,
              "aria-disabled": C || void 0,
              onClick: () => void B(),
              children: [
                ce,
                C
                  ? (0, r.jsx)(`svg`, {
                      className: `ui-apc__spinner`,
                      viewBox: `0 0 16 16`,
                      "aria-hidden": `true`,
                      children: (0, r.jsx)(`circle`, {
                        cx: `8`,
                        cy: `8`,
                        r: `6`,
                      }),
                    })
                  : h &&
                    (0, r.jsx)(`kbd`, {
                      className: `ui-apc__kbd`,
                      "aria-hidden": `true`,
                      children: _e === `⌘` ? `⌘↵` : `Ctrl ↵`,
                    }),
              ],
            }),
          ],
        }),
      ],
    });
  return (0, r.jsxs)(`div`, {
    ref: L,
    className: [`ui-apc`, de].filter(Boolean).join(` `),
    role: `group`,
    "aria-labelledby": b ? we : Ce,
    "aria-describedby": De || void 0,
    "aria-busy": C || void 0,
    "data-status": y,
    "data-busy": C || void 0,
    "data-label": g ? `` : void 0,
    "data-actions": _,
    onKeyDown: xe,
    onPointerEnter: () => A(!0),
    onPointerLeave: () => A(!1),
    onFocus: () => j(!0),
    onBlur: (e) => {
      e.currentTarget.contains(e.relatedTarget) || j(!1);
    },
    children: [
      g &&
        (0, r.jsx)(`div`, {
          className: `ui-apc__label`,
          title: typeof g == `string` ? g : void 0,
          children: g,
        }),
      (!b || N) &&
        (0, r.jsxs)(`div`, {
          className: `ui-apc__pending`,
          "data-leaving": N || void 0,
          "data-entering": F || void 0,
          inert: N,
          "aria-hidden": N || void 0,
          onAnimationEnd: (e) => {
            e.target === e.currentTarget && (N && P(!1), F && I(!1));
          },
          children: [
            (0, r.jsxs)(`div`, {
              className: `ui-apc__card`,
              children: [
                (0, r.jsxs)(`div`, {
                  className: `ui-apc__head`,
                  children: [
                    (0, r.jsx)(`span`, {
                      className: `ui-apc__icon`,
                      "aria-hidden": `true`,
                      children:
                        u ??
                        (0, r.jsxs)(`svg`, {
                          viewBox: `0 0 24 24`,
                          children: [
                            (0, r.jsx)(`path`, {
                              d: `M12 3 5 5.8v5.4c0 4.3 2.9 8.2 7 9.8 4.1-1.6 7-5.5 7-9.8V5.8L12 3Z`,
                            }),
                            (0, r.jsx)(`path`, { d: `m9.2 12.2 2 2 3.8-4` }),
                          ],
                        }),
                    }),
                    (0, r.jsxs)(`div`, {
                      className: `ui-apc__titles`,
                      children: [
                        (0, r.jsx)(`h3`, {
                          className: `ui-apc__title`,
                          dir: `auto`,
                          title: e,
                          id: N ? void 0 : Ce,
                          children: e,
                        }),
                        t &&
                          (0, r.jsx)(`p`, {
                            className: `ui-apc__desc`,
                            dir: `auto`,
                            title: typeof t == `string` ? t : void 0,
                            id: N ? void 0 : Te,
                            children: t,
                          }),
                      ],
                    }),
                    a &&
                      (0, r.jsxs)(`span`, {
                        className: `ui-apc__risk`,
                        "data-risk": a,
                        children: [
                          (0, r.jsx)(`span`, {
                            className: `ui-apc__risk-dot`,
                            "aria-hidden": `true`,
                          }),
                          i[a],
                          (0, r.jsx)(`span`, {
                            className: `ui-apc__risk-word`,
                            children: ` risk`,
                          }),
                        ],
                      }),
                  ],
                }),
                (Q || d?.length) &&
                  (0, r.jsxs)(`div`, {
                    className: `ui-apc__preview`,
                    children: [
                      Q &&
                        (0, r.jsx)(`div`, {
                          className: `ui-apc__custom`,
                          children: Q,
                        }),
                      d?.length
                        ? (0, r.jsx)(`dl`, {
                            className: `ui-apc__details`,
                            children: d.map((e, t) =>
                              (0, r.jsxs)(
                                `div`,
                                {
                                  className: `ui-apc__detail`,
                                  children: [
                                    (0, r.jsx)(`dt`, {
                                      dir: `auto`,
                                      title: e.label,
                                      children: e.label,
                                    }),
                                    (0, r.jsx)(`dd`, {
                                      dir: `auto`,
                                      children: e.value,
                                    }),
                                  ],
                                },
                                e.label + t,
                              ),
                            ),
                          })
                        : null,
                    ],
                  }),
                _ === `tray` && Oe,
                _ === `card` && $,
              ],
            }),
            _ === `tray` && $,
            H > 0 &&
              (0, r.jsx)(`span`, {
                className: `ui-apc__sr`,
                id: N ? void 0 : Z,
                children: `Expires in ${s(W)} unless approved. The timer pauses while the card is hovered or focused.`,
              }),
          ],
        }),
      b &&
        (0, r.jsxs)(`div`, {
          ref: be,
          className: `ui-apc__card ui-apc__resolved`,
          tabIndex: -1,
          "data-status": y,
          onFocus: () => (z.current = !0),
          onBlur: (e) => {
            (e.relatedTarget || e.currentTarget.isConnected) &&
              (z.current = !1);
          },
          children: [
            (0, r.jsx)(`span`, {
              className: `ui-apc__mark`,
              "aria-hidden": `true`,
              children: (0, r.jsx)(`svg`, {
                viewBox: `0 0 16 16`,
                children:
                  y === `approved`
                    ? (0, r.jsx)(`path`, {
                        d: `M4.2 8.4 6.9 11 11.8 5.6`,
                        pathLength: 1,
                      })
                    : (0, r.jsx)(`path`, {
                        d: `M5.2 5.2 10.8 10.8M10.8 5.2 5.2 10.8`,
                        pathLength: 1,
                      }),
              }),
            }),
            (0, r.jsx)(`span`, {
              className: `ui-apc__row-title`,
              dir: `auto`,
              title: e,
              id: we,
              children: e,
            }),
            (0, r.jsxs)(`span`, {
              className: `ui-apc__row-status`,
              children: [
                Ee,
                y === `approved` &&
                  x &&
                  (0, r.jsx)(`span`, {
                    className: `ui-apc__row-extra`,
                    children: ` · Always`,
                  }),
                D !== null &&
                  (0, r.jsxs)(`span`, {
                    className: `ui-apc__row-time`,
                    children: [` · `, c(D)],
                  }),
              ],
            }),
          ],
        }),
      (0, r.jsx)(`span`, {
        className: `ui-apc__sr`,
        role: `status`,
        "aria-live": `polite`,
        children: me,
      }),
    ],
  });
}
function o(e) {
  let t = (e) => String(e).padStart(2, `0`);
  return e < 3600
    ? `${Math.floor(e / 60)}:${t(e % 60)}`
    : `${Math.floor(e / 3600)}:${t(Math.floor(e / 60) % 60)}:${t(e % 60)}`;
}
function s(e) {
  let [t, n] =
    e < 120
      ? [e, `second`]
      : e < 7200
        ? [Math.round(e / 60), `minute`]
        : [Math.round(e / 3600), `hour`];
  return `${t} ${n}${t === 1 ? `` : `s`}`;
}
function c(e) {
  let t = Math.floor((Date.now() - e) / 1e3);
  return t < 60
    ? `just now`
    : t < 3600
      ? `${Math.floor(t / 60)} min ago`
      : t < 86400
        ? `${Math.floor(t / 3600)} h ago`
        : `${Math.floor(t / 86400)} d ago`;
}
var l = "",
  u = [`M`, `J`, `S`, `A`];
function d() {
  let [e, t] = (0, n.useState)(`pending`),
    [i, o] = (0, n.useState)(!1),
    [s, c] = (0, n.useState)(!1),
    l = (0, n.useRef)(null);
  (0, n.useEffect)(() => {
    if (i) return;
    let n = [];
    if (e === `pending`) {
      if (s) return;
      let e = () => l.current?.querySelector(`.ui-apc__approve`);
      (n.push(
        window.setTimeout(() => e()?.setAttribute(`data-pressed`, ``), 2800),
      ),
        n.push(
          window.setTimeout(() => {
            (e()?.removeAttribute(`data-pressed`), e()?.click());
          }, 3e3),
        ));
    } else n.push(window.setTimeout(() => t(`pending`), 3200));
    return () => {
      (n.forEach(clearTimeout),
        l.current
          ?.querySelector(`.ui-apc__approve`)
          ?.removeAttribute(`data-pressed`));
    };
  }, [e, i, s]);
  let d = () => o(!0);
  return (0, r.jsx)(`div`, {
    className: `ap-demo`,
    children: (0, r.jsxs)(`div`, {
      ref: l,
      className: `ap-demo__chat`,
      onPointerDown: d,
      onKeyDown: d,
      onPointerEnter: () => c(!0),
      onPointerLeave: () => c(!1),
      children: [
        (0, r.jsxs)(`div`, {
          className: `ap-demo__agent`,
          children: [
            (0, r.jsx)(`span`, {
              className: `ap-demo__bot`,
              "aria-hidden": `true`,
              children: (0, r.jsx)(`svg`, {
                viewBox: `0 0 24 24`,
                children: (0, r.jsx)(`path`, {
                  d: `M12 3.5 13.9 9l5.6 1.9-5.6 1.9L12 18.5l-1.9-5.7-5.6-1.9L10.1 9 12 3.5Z`,
                }),
              }),
            }),
            (0, r.jsx)(`p`, {
              className: `ap-demo__msg`,
              children: `I drafted the October newsletter. Ready to send?`,
            }),
          ],
        }),
        (0, r.jsx)(a, {
          title: `Send campaign email`,
          description: `October product update · Newsletter`,
          risk: `medium`,
          icon: (0, r.jsxs)(`svg`, {
            viewBox: `0 0 24 24`,
            children: [
              (0, r.jsx)(`path`, { d: `M4 6.5h16v11H4z` }),
              (0, r.jsx)(`path`, { d: `m4.5 7 7.5 6 7.5-6` }),
            ],
          }),
          status: e,
          onApprove: () =>
            new Promise((e) => window.setTimeout(e, 700)).then(() =>
              t(`approved`),
            ),
          onDeny: () => t(`denied`),
          details: [
            { label: `Subject`, value: `What's new in October` },
            { label: `Send`, value: `Today, 9:00 AM` },
          ],
          children: (0, r.jsxs)(`div`, {
            className: `ap-demo__people`,
            children: [
              (0, r.jsx)(`span`, {
                className: `ap-demo__avatars`,
                "aria-hidden": `true`,
                children: u.map((e, t) =>
                  (0, r.jsx)(
                    `span`,
                    { className: `ap-demo__avatar`, "data-i": t, children: e },
                    e,
                  ),
                ),
              }),
              (0, r.jsxs)(`span`, {
                className: `ap-demo__to`,
                children: [
                  (0, r.jsx)(`span`, {
                    className: `ap-demo__names`,
                    children: `Mia, Jonas, Sara, Alex`,
                  }),
                  (0, r.jsx)(`span`, {
                    className: `ap-demo__more`,
                    children: `+38 more`,
                  }),
                ],
              }),
            ],
          }),
        }),
        i &&
          e !== `pending` &&
          (0, r.jsx)(`button`, {
            type: `button`,
            className: `ap-demo__replay`,
            onClick: () => t(`pending`),
            children: `Replay`,
          }),
      ],
    }),
  });
}
export const ApprovalCardDemo = d;
export default ApprovalCardDemo;
