// @ts-nocheck
"use client";
// Reconstructed from the public affectUI demo bundle for integration-settings.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

var n = React,
  r = JSXRuntime,
  i = [
    `(GMT −08:00) Los Angeles`,
    `(GMT −05:00) New York`,
    `(GMT −03:00) São Paulo`,
    `(GMT +00:00) London`,
    `(GMT +01:00) Berlin`,
    `(GMT +01:00) Amsterdam`,
    `(GMT +01:00) Warsaw`,
    `(GMT +02:00) Athens`,
    `(GMT +04:00) Dubai`,
    `(GMT +05:30) Mumbai`,
    `(GMT +08:00) Singapore`,
    `(GMT +09:00) Tokyo`,
    `(GMT +10:00) Sydney`,
  ],
  a = /^(?!-)[\p{L}\p{N}-]+(\.[\p{L}\p{N}-]+)*\.\p{L}{2,}$/iu,
  o = (e) => e.match(/[\p{L}\p{N}]/u)?.[0]?.toUpperCase() ?? ``,
  s = (e) =>
    e
      .trim()
      .replace(/^https?:\/\//i, ``)
      .replace(/\/+$/, ``);
function c({
  name: e,
  logo: t,
  count: c,
  meta: d,
  defaultValues: m,
  siteHint: h = `Your store's primary domain, without https://`,
  timeZones: g = i,
  onGenerateKey: _,
  onSave: v,
  onToggle: y,
  className: b,
}) {
  let x = { enabled: !0, siteUrl: ``, timeZone: g[0], apiKey: null, ...m },
    [S, C] = (0, n.useState)(x),
    [w, T] = (0, n.useState)(x),
    [E, D] = (0, n.useState)(`idle`),
    [O, k] = (0, n.useState)(!1),
    [A, j] = (0, n.useState)(!1),
    [M, N] = (0, n.useState)(!1),
    [P, F] = (0, n.useState)(!1),
    I = (0, n.useId)(),
    L = (0, n.useId)(),
    R = s(w.siteUrl),
    z = R === `` || a.test(R),
    B =
      w.siteUrl !== S.siteUrl ||
      w.timeZone !== S.timeZone ||
      w.apiKey !== S.apiKey,
    V = (e) => T((t) => ({ ...t, ...e })),
    H = async () => {
      if (E !== `busy`) {
        D(`busy`);
        try {
          let e = await (_
            ? _()
            : new Promise((e) =>
                setTimeout(
                  () =>
                    e(
                      `sk_live_${Array.from(crypto.getRandomValues(new Uint8Array(16)), (e) => e.toString(16).padStart(2, `0`)).join(``)}`,
                    ),
                  700,
                ),
              ));
          (V({ apiKey: e }), k(!0));
        } finally {
          D(`idle`);
        }
      }
    },
    U = async () => {
      if (w.apiKey)
        try {
          (await navigator.clipboard.writeText(w.apiKey),
            j(!0),
            setTimeout(() => j(!1), 1400));
        } catch {}
    },
    W = async () => {
      if (!z || M) return;
      N(!0);
      let e = { ...w, siteUrl: R };
      try {
        (await v?.(e), T(e), C(e));
      } finally {
        N(!1);
      }
    },
    G = w.apiKey
      ? w.apiKey.length < 16
        ? `•`.repeat(14)
        : `${w.apiKey.slice(0, 8)}${`•`.repeat(14)}${w.apiKey.slice(-4)}`
      : ``;
  return (0, r.jsxs)(r.Fragment, {
    children: [
      (0, r.jsxs)(`section`, {
        className: [`ui-isc`, b].filter(Boolean).join(` `),
        "aria-label": `${e} settings`,
        "data-off": !w.enabled || void 0,
        children: [
          (0, r.jsxs)(`header`, {
            className: `ui-isc__head`,
            children: [
              (0, r.jsx)(`span`, {
                className: `ui-isc__logo`,
                onErrorCapture: () => F(!0),
                children:
                  t == null || t === !1 || P
                    ? (0, r.jsx)(`span`, {
                        className: `ui-isc__initial`,
                        children: o(e),
                      })
                    : t,
              }),
              (0, r.jsxs)(`span`, {
                className: `ui-isc__who`,
                children: [
                  (0, r.jsxs)(`span`, {
                    className: `ui-isc__name`,
                    children: [
                      (0, r.jsx)(`span`, {
                        className: `ui-isc__name-text`,
                        dir: `auto`,
                        title: e,
                        children: e,
                      }),
                      c !== void 0 &&
                        Number.isFinite(c) &&
                        (0, r.jsx)(`span`, {
                          className: `ui-isc__count`,
                          children: c.toLocaleString(`en-US`),
                        }),
                    ],
                  }),
                  (0, r.jsx)(`span`, {
                    className: `ui-isc__meta`,
                    dir: `auto`,
                    title: w.enabled ? d : void 0,
                    children: w.enabled ? d : `Paused – no data is synced`,
                  }),
                ],
              }),
              (0, r.jsx)(`button`, {
                type: `button`,
                role: `switch`,
                "aria-checked": w.enabled,
                "aria-label": `${e} sync`,
                className: `ui-isc__switch`,
                onClick: () => {
                  let e = !w.enabled;
                  (V({ enabled: e }), C((t) => ({ ...t, enabled: e })), y?.(e));
                },
                children: (0, r.jsx)(`span`, {}),
              }),
            ],
          }),
          (0, r.jsx)(`div`, {
            className: `ui-isc__fold`,
            "data-open": w.enabled || void 0,
            inert: !w.enabled,
            children: (0, r.jsxs)(`div`, {
              className: `ui-isc__fold-inner`,
              children: [
                (0, r.jsxs)(`div`, {
                  className: `ui-isc__section`,
                  children: [
                    (0, r.jsx)(`span`, {
                      className: `ui-isc__label`,
                      children: `API key`,
                    }),
                    w.apiKey
                      ? (0, r.jsxs)(`div`, {
                          className: `ui-isc__key`,
                          "data-new": O || void 0,
                          children: [
                            (0, r.jsx)(`code`, { children: O ? w.apiKey : G }),
                            (0, r.jsx)(`button`, {
                              type: `button`,
                              className: `ui-isc__mini`,
                              "aria-label": O ? `Hide key` : `Show key`,
                              onClick: () => k((e) => !e),
                              children: (0, r.jsx)(f, {
                                d: O
                                  ? `M2 8s2.2-4.5 6-4.5S14 8 14 8s-2.2 4.5-6 4.5S2 8 2 8ZM2.5 2.5l11 11`
                                  : `M2 8s2.2-4.5 6-4.5S14 8 14 8s-2.2 4.5-6 4.5S2 8 2 8ZM8 9.8a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6Z`,
                              }),
                            }),
                            (0, r.jsx)(`button`, {
                              type: `button`,
                              className: `ui-isc__mini`,
                              "aria-label": `Copy key`,
                              onClick: U,
                              children: (0, r.jsx)(f, {
                                d: A
                                  ? `m3.5 8.5 3 3 6-7`
                                  : `M5.5 5.5V3.5a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-2M3.5 5.5h6a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-6a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1Z`,
                              }),
                            }),
                            (0, r.jsx)(`button`, {
                              type: `button`,
                              className: `ui-isc__regen`,
                              onClick: H,
                              disabled: E === `busy`,
                              children:
                                E === `busy`
                                  ? (0, r.jsx)(`span`, {
                                      className: `ui-isc__spinner`,
                                      "aria-hidden": `true`,
                                    })
                                  : `Regenerate`,
                            }),
                          ],
                        })
                      : (0, r.jsxs)(`button`, {
                          type: `button`,
                          className: `ui-isc__generate`,
                          onClick: H,
                          disabled: E === `busy`,
                          children: [
                            E === `busy`
                              ? (0, r.jsx)(`span`, {
                                  className: `ui-isc__shimmer`,
                                  "data-text": `Generating…`,
                                  children: `Generating…`,
                                })
                              : (0, r.jsx)(`span`, {
                                  children: `Generate a new API key`,
                                }),
                            (0, r.jsx)(u, {}),
                          ],
                        }),
                    w.apiKey &&
                      O &&
                      (0, r.jsx)(`p`, {
                        className: `ui-isc__note`,
                        role: `status`,
                        children: A
                          ? `Copied to the clipboard.`
                          : `Copy it now – it is shown in full only once.`,
                      }),
                  ],
                }),
                (0, r.jsxs)(`div`, {
                  className: `ui-isc__section`,
                  children: [
                    (0, r.jsx)(`label`, {
                      className: `ui-isc__label`,
                      htmlFor: I,
                      children: `Site address`,
                    }),
                    (0, r.jsxs)(`div`, {
                      className: `ui-isc__field`,
                      "data-invalid": !z || void 0,
                      children: [
                        (0, r.jsx)(`span`, {
                          className: `ui-isc__prefix`,
                          children: `https://`,
                        }),
                        (0, r.jsx)(`input`, {
                          id: I,
                          value: w.siteUrl,
                          onChange: (e) =>
                            V({
                              siteUrl: e.target.value.replace(
                                /^https?:\/\//i,
                                ``,
                              ),
                            }),
                          placeholder: `yourstore.com`,
                          inputMode: `url`,
                          autoComplete: `off`,
                          spellCheck: !1,
                          "aria-invalid": !z,
                          "aria-describedby": L,
                        }),
                        R &&
                          z &&
                          (0, r.jsx)(`span`, {
                            className: `ui-isc__ok`,
                            "aria-hidden": `true`,
                            children: (0, r.jsx)(f, { d: `m3.5 8.5 3 3 6-7` }),
                          }),
                      ],
                    }),
                    (0, r.jsx)(`p`, {
                      className: `ui-isc__hint`,
                      dir: `auto`,
                      id: L,
                      "data-error": !z || void 0,
                      children: z
                        ? h
                        : `That doesn't look like a domain – try something like yourstore.com`,
                    }),
                  ],
                }),
                (0, r.jsxs)(`div`, {
                  className: `ui-isc__section`,
                  children: [
                    (0, r.jsx)(`span`, {
                      className: `ui-isc__label`,
                      id: `${I}-tz`,
                      children: `Time zone`,
                    }),
                    (0, r.jsx)(l, {
                      zones: g,
                      value: w.timeZone,
                      onChange: (e) => V({ timeZone: e }),
                      labelledBy: `${I}-tz`,
                    }),
                  ],
                }),
                (0, r.jsx)(`div`, {
                  className: `ui-isc__save`,
                  "data-open": B || void 0,
                  inert: !B,
                  children: (0, r.jsxs)(`div`, {
                    className: `ui-isc__save-inner`,
                    children: [
                      (0, r.jsx)(`span`, {
                        className: `ui-isc__save-text`,
                        children: `Unsaved changes`,
                      }),
                      (0, r.jsxs)(`div`, {
                        className: `ui-isc__save-actions`,
                        children: [
                          (0, r.jsx)(`button`, {
                            type: `button`,
                            className: `ui-isc__btn`,
                            onClick: () => T(S),
                            children: `Discard`,
                          }),
                          (0, r.jsx)(`button`, {
                            type: `button`,
                            className: `ui-isc__btn ui-isc__btn--primary`,
                            onClick: W,
                            disabled: !z || M,
                            children: M ? `Saving…` : `Save`,
                          }),
                        ],
                      }),
                    ],
                  }),
                }),
              ],
            }),
          }),
        ],
      }),
    ],
  });
}
function l({ zones: e, value: t, onChange: i, labelledBy: a }) {
  let [o, s] = (0, n.useState)(!1),
    [c, l] = (0, n.useState)(``),
    u = (0, n.useRef)(null);
  (0, n.useEffect)(() => {
    if (!o) return;
    let e = (e) => !u.current?.contains(e.target) && s(!1),
      t = (e) => e.key === `Escape` && s(!1);
    return (
      window.addEventListener(`pointerdown`, e),
      window.addEventListener(`keydown`, t),
      () => {
        (window.removeEventListener(`pointerdown`, e),
          window.removeEventListener(`keydown`, t));
      }
    );
  }, [o]);
  let p = (0, n.useMemo)(
    () => e.filter((e) => e.toLowerCase().includes(c.trim().toLowerCase())),
    [e, c],
  );
  return (0, r.jsxs)(`div`, {
    className: `ui-isc__zone`,
    ref: u,
    children: [
      (0, r.jsxs)(`button`, {
        type: `button`,
        className: `ui-isc__field ui-isc__zone-btn`,
        "aria-haspopup": `listbox`,
        "aria-expanded": o,
        "aria-labelledby": a,
        onClick: () => {
          (s((e) => !e), l(``));
        },
        children: [
          (0, r.jsx)(`span`, {
            className: `ui-isc__zone-value`,
            dir: `auto`,
            title: t,
            children: t,
          }),
          (0, r.jsx)(d, {}),
        ],
      }),
      o &&
        (0, r.jsxs)(`div`, {
          className: `ui-isc__menu`,
          children: [
            (0, r.jsxs)(`div`, {
              className: `ui-isc__menu-search`,
              children: [
                (0, r.jsx)(f, {
                  d: `M7 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10ZM13.5 13.5 10.6 10.6`,
                }),
                (0, r.jsx)(`input`, {
                  autoFocus: !0,
                  value: c,
                  onChange: (e) => l(e.target.value),
                  placeholder: `Search city or offset`,
                  "aria-label": `Search time zones`,
                }),
              ],
            }),
            (0, r.jsxs)(`div`, {
              className: `ui-isc__menu-list`,
              role: `listbox`,
              "aria-labelledby": a,
              children: [
                p.length === 0 &&
                  (0, r.jsx)(`p`, {
                    className: `ui-isc__menu-empty`,
                    children: `No time zone matches.`,
                  }),
                p.map((e, n) =>
                  (0, r.jsxs)(
                    `button`,
                    {
                      dir: `auto`,
                      type: `button`,
                      role: `option`,
                      "aria-selected": e === t,
                      className: `ui-isc__option`,
                      onClick: () => {
                        (i(e), s(!1));
                      },
                      children: [
                        e,
                        e === t && (0, r.jsx)(f, { d: `m3.5 8.5 3 3 6-7` }),
                      ],
                    },
                    `${n}-${e}`,
                  ),
                ),
              ],
            }),
          ],
        }),
    ],
  });
}
var u = () =>
    (0, r.jsx)(`svg`, {
      className: `ui-isc__glyph-solid`,
      viewBox: `0 0 16 16`,
      width: `16`,
      height: `16`,
      fill: `currentColor`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `M10.5 1.5a4 4 0 0 0-3.86 5.05L1.8 11.4a1 1 0 0 0-.3.7v1.9a.5.5 0 0 0 .5.5h1.9a.5.5 0 0 0 .5-.5V13h1v-1h1v-1l.95-.95A4 4 0 1 0 10.5 1.5Zm1 4a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z`,
      }),
    }),
  d = () =>
    (0, r.jsx)(f, {
      d: `M8 14.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM8 4.5V8l2.5 1.5`,
    }),
  f = ({ d: e, size: t = 16 }) =>
    (0, r.jsx)(`svg`, {
      className: `ui-isc__glyph`,
      viewBox: `0 0 16 16`,
      width: t,
      height: t,
      fill: `none`,
      stroke: `currentColor`,
      strokeWidth: `1.2`,
      strokeLinecap: `round`,
      strokeLinejoin: `round`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, { d: e }),
    }),
  p = "",
  m = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `#7AB55C`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `M15.337 23.979l7.216-1.561s-2.604-17.613-2.625-17.73c-.018-.116-.114-.192-.211-.192s-1.929-.136-1.929-.136-1.275-1.274-1.439-1.411c-.045-.037-.075-.057-.121-.074l-.914 21.104h.023zM11.71 11.305s-.81-.424-1.774-.424c-1.447 0-1.504.906-1.504 1.141 0 1.232 3.24 1.715 3.24 4.629 0 2.295-1.44 3.76-3.406 3.76-2.354 0-3.54-1.465-3.54-1.465l.646-2.086s1.245 1.066 2.28 1.066c.675 0 .975-.545.975-.932 0-1.619-2.654-1.694-2.654-4.359-.034-2.237 1.571-4.416 4.827-4.416 1.257 0 1.875.361 1.875.361l-.945 2.715-.02.01zM11.17.83c.136 0 .271.038.405.135-.984.465-2.064 1.639-2.508 3.992-.656.213-1.293.405-1.889.578C7.697 3.75 8.951.84 11.17.84V.83zm1.235 2.949v.135c-.754.232-1.583.484-2.394.736.466-1.777 1.333-2.645 2.085-2.971.193.501.309 1.176.309 2.1zm.539-2.234c.694.074 1.141.867 1.429 1.755-.349.114-.735.231-1.158.366v-.252c0-.752-.096-1.371-.271-1.871v.002zm2.992 1.289c-.02 0-.06.021-.078.021s-.289.075-.714.21c-.423-1.233-1.176-2.37-2.508-2.37h-.115C12.135.209 11.669 0 11.265 0 8.159 0 6.675 3.877 6.21 5.846c-1.194.365-2.063.636-2.16.674-.675.213-.694.232-.772.87-.075.462-1.83 14.063-1.83 14.063L15.009 24l.927-21.166z`,
      }),
    });
function h() {
  return (0, r.jsx)(`div`, {
    className: `integration-demo`,
    children: (0, r.jsx)(c, {
      name: `Shopify store`,
      logo: (0, r.jsx)(m, {}),
      count: 128,
      meta: `Connected on March 4, 2026 at 09:12`,
      siteHint: `Your store's primary domain from Settings › Domains`,
      defaultValues: {
        siteUrl: `lumen-studio.com`,
        timeZone: `(GMT +01:00) Berlin`,
      },
    }),
  });
}
export const IntegrationSettingsDemo = h;
export default IntegrationSettingsDemo;
