// @ts-nocheck
"use client";
// Reconstructed from the public upstream demo bundle for dropzone.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

var n = React,
  r = JSXRuntime,
  i = 1048576,
  a = (e) => (e.includes(`.`) ? e.split(`.`).pop().toLowerCase() : ``),
  o = 1024 * i,
  s = new Intl.NumberFormat(`en`),
  c = (e) => (Number.isFinite(e) && e > 0 ? e : 0),
  l = (e) => {
    let t = c(e);
    return t < 1024
      ? `${Math.round(t)} B`
      : t < i
        ? `${s.format(Math.round(t / 1024))} KB`
        : t < o
          ? `${(t / i).toFixed(+(t < 10 * i))} MB`
          : `${s.format(Number((t / o).toFixed(1)))} GB`;
  },
  u = (e, t) => {
    let n = c(t),
      r = Math.min(c(e), n);
    return n < 1024
      ? `${Math.round(r)} of ${l(n)}`
      : n < i
        ? `${s.format(Math.round(r / 1024))} of ${l(n)}`
        : n < o
          ? `${(r / i).toFixed(1)} of ${l(n)}`
          : `${(r / o).toFixed(1)} of ${l(n)}`;
  },
  ee = (e) =>
    Number.isFinite(e)
      ? e < 1
        ? `almost done`
        : e < 60
          ? `${Math.ceil(e)}s left`
          : e < 3600
            ? `${Math.ceil(e / 60)} min left`
            : e < 86400
              ? `${Math.ceil(e / 3600)} h left`
              : `${Math.ceil(e / 86400)} d left`
      : `starting`,
  d = (e) => (Number.isFinite(e) ? Math.min(1, Math.max(0, e)) : 0),
  f = (e) =>
    e.length > 24 && !/[\u0590-\u08ff]/.test(e)
      ? [e.slice(0, -14), e.slice(-14)]
      : null,
  p = [
    { exts: [`pdf`], color: `#f04438` },
    { exts: [`xls`, `xlsx`, `csv`, `numbers`], color: `#1e8a4f` },
    { exts: [`doc`, `docx`, `txt`, `md`, `pages`, `rtf`], color: `#0070d6` },
    {
      exts: [`png`, `jpg`, `jpeg`, `gif`, `webp`, `svg`, `heic`, `avif`],
      color: `#a651f0`,
    },
    { exts: [`mp4`, `mov`, `webm`, `mp3`, `wav`], color: `#e8b000` },
    { exts: [`ppt`, `pptx`, `key`], color: `#e6730e` },
  ],
  m = (e) => p.find((t) => t.exts.includes(a(e)))?.color ?? `#8f8f8f`,
  h = (e) => Math.min(9e3, Math.max(2600, (e / (1.2 * i)) * 1e3)),
  g = 0,
  te = () => `f${Date.now().toString(36)}${(g++).toString(36)}`,
  _ = ({ d: e, solid: t, className: n }) =>
    (0, r.jsx)(`svg`, {
      viewBox: t ? `0 0 16 16` : `0 0 24 24`,
      className: [`ui-dzc__glyph`, n].filter(Boolean).join(` `),
      "data-solid": t || void 0,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, { d: e }),
    }),
  v = {
    upload: `M12 15V4M7.5 8.5 12 4l4.5 4.5M5 15v3.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V15`,
    close: `M7 7l10 10M17 7 7 17`,
    retry: `M20 12a8 8 0 1 1-2.34-5.66L20 8.5M20 4v4.5h-4.5`,
    checkCircle: `M1.5 8a6.5 6.5 0 1 1 13 0 6.5 6.5 0 0 1-13 0Zm8.9-1.2a.5.5 0 0 0-.8-.6L7.44 9.23 6.35 8.15a.5.5 0 1 0-.7.7l1.5 1.5a.5.5 0 0 0 .76-.06l2.5-3.5Z`,
    alertCircle: `M1.5 8a6.5 6.5 0 1 1 13 0 6.5 6.5 0 0 1-13 0ZM8 4.6a.6.6 0 0 0-.6.6v3.2a.6.6 0 0 0 1.2 0V5.2a.6.6 0 0 0-.6-.6Zm0 6.9a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Z`,
  };
function ne({ name: e }) {
  return (0, r.jsxs)(`svg`, {
    viewBox: `0 0 16 16`,
    className: `ui-dzc__file`,
    "aria-hidden": `true`,
    children: [
      (0, r.jsx)(`path`, {
        className: `ui-dzc__file-sheet`,
        d: `M4 1.75h5l3.25 3.25v8A1.25 1.25 0 0 1 11 14.25H4A1.25 1.25 0 0 1 2.75 13V3A1.25 1.25 0 0 1 4 1.75Z`,
      }),
      (0, r.jsx)(`path`, {
        className: `ui-dzc__file-fold`,
        d: `M9 1.75V4a1 1 0 0 0 1 1h2.25`,
      }),
      (0, r.jsx)(`rect`, {
        x: `1`,
        y: `8.5`,
        width: `9`,
        height: `4.5`,
        rx: `1.25`,
        fill: m(e),
      }),
    ],
  });
}
function y({ name: e, end: t }) {
  let n = (a(e) || `file`).slice(0, 4).toUpperCase(),
    i = Math.max(18, n.length * 5.2 + 8),
    o = t ? 30 - i : 0;
  return (0, r.jsxs)(`svg`, {
    viewBox: `0 0 30 36`,
    className: `ui-dzc__badge`,
    "aria-hidden": `true`,
    children: [
      (0, r.jsx)(`path`, {
        d: `M5 1h14l10 10v20a4 4 0 0 1-4 4H5a4 4 0 0 1-4-4V5a4 4 0 0 1 4-4z`,
        className: `ui-dzc__badge-sheet`,
      }),
      (0, r.jsx)(`path`, {
        d: `M19 1v6a4 4 0 0 0 4 4h6`,
        className: `ui-dzc__badge-fold`,
      }),
      (0, r.jsx)(`rect`, {
        x: o,
        y: `19`,
        width: i,
        height: `11`,
        rx: `3`,
        fill: m(e),
        fillOpacity: `0.12`,
      }),
      (0, r.jsx)(`text`, {
        x: o + 4,
        y: `27.2`,
        className: `ui-dzc__badge-text`,
        fill: m(e),
        children: n,
      }),
    ],
  });
}
function re() {
  return (0, r.jsxs)(`span`, {
    className: `ui-dzc__stack`,
    "aria-hidden": `true`,
    children: [
      (0, r.jsx)(`span`, {
        className: `ui-dzc__sheet ui-dzc__sheet-l`,
        children: (0, r.jsx)(y, { name: `file.pdf` }),
      }),
      (0, r.jsx)(`span`, {
        className: `ui-dzc__sheet ui-dzc__sheet-r`,
        children: (0, r.jsx)(y, { name: `file.png`, end: !0 }),
      }),
      (0, r.jsx)(`span`, {
        className: `ui-dzc__sheet ui-dzc__sheet-m`,
        children: (0, r.jsx)(_, { d: v.upload }),
      }),
    ],
  });
}
var b = [
  { name: `Q3-Board-Report.pdf`, size: 4.2 * i },
  { name: `Hero-Shot.png`, size: 2.6 * i },
  { name: `Budget-2027.xlsx`, size: 1.3 * i, failAt: 0.62 },
  { name: `Product-Demo.mp4`, size: 48 * i },
];
function x({
  accept: e,
  maxSize: t = 25 * i,
  onUpload: o,
  onChange: p,
  hint: m,
  autoplay: g = !1,
  className: y,
}) {
  let [x, S] = (0, n.useState)([]),
    [C, w] = (0, n.useState)(0),
    [T, E] = (0, n.useState)(``),
    [, ae] = (0, n.useState)(0),
    D = (0, n.useRef)(null),
    O = (0, n.useRef)(null),
    k = (0, n.useRef)(null),
    A = (0, n.useRef)(0),
    j = (0, n.useRef)(x);
  j.current = x;
  let M = (0, n.useId)(),
    N = e?.map((e) => e.replace(/^\./, ``).toLowerCase()),
    P = N?.length
      ? N.length <= 3
        ? N.map((e) => e.toUpperCase()).join(`, `)
        : `${N.slice(0, 3)
            .map((e) => e.toUpperCase())
            .join(`, `)} and more`
      : `Any file`,
    F = Number.isFinite(t) && t > 0 ? t : 1 / 0,
    I = m ?? (F < 1 / 0 ? `${P} · up to ${l(F)} each` : P);
  ((0, n.useEffect)(() => {
    p?.(
      x
        .filter((e) => !e.removing)
        .map(
          ({
            id: e,
            name: t,
            size: n,
            status: r,
            progress: i,
            error: a,
            file: o,
          }) => ({
            id: e,
            name: t,
            size: n,
            status: r,
            progress: i,
            error: a,
            file: o,
          }),
        ),
    );
  }, [x]),
    (0, n.useLayoutEffect)(() => {
      let e = O.current,
        t = k.current;
      if (!e || !t) return;
      let n = () => (e.style.height = `${t.offsetHeight}px`);
      n();
      let r = new ResizeObserver(n);
      return (r.observe(t), () => r.disconnect());
    }, []));
  let L = (e, t) => S((n) => n.map((n) => (n.id === e ? { ...n, ...t } : n))),
    R = (e) => {
      let t = te(),
        n;
      N?.length && !N.includes(a(e.name))
        ? (n = a(e.name)
            ? `.${a(e.name)} files aren't supported`
            : `This file type isn't supported`)
        : e.size > F && (n = `Too large – max ${l(F)}`);
      let r = {
        id: t,
        name: e.name,
        size: c(e.size),
        file: e.file,
        status: n ? `error` : `uploading`,
        progress: 0,
        error: n,
        failAt: e.failAt,
        startedAt: performance.now(),
        duration: h(c(e.size)),
      };
      (S((e) => [...e, r]), n ? E(`${e.name}: ${n}`) : o && e.file && z(r));
    },
    z = (e) => {
      o(e.file, (t) =>
        S((n) =>
          n.map((n) =>
            n.id === e.id && n.status === `uploading`
              ? { ...n, progress: Math.max(n.progress, d(t)) }
              : n,
          ),
        ),
      )
        .then(() => {
          (L(e.id, { status: `done`, progress: 1 }), E(`${e.name} uploaded`));
        })
        .catch((t) => {
          let n = t instanceof Error && t.message ? t.message : `Upload failed`;
          (L(e.id, { status: `error`, error: n, retryable: !0 }),
            E(`${e.name}: ${n}`));
        });
    },
    B = (e) =>
      Array.from(e).forEach((e) => R({ name: e.name, size: e.size, file: e })),
    V = x.some((e) => e.status === `uploading` && (!o || !e.file));
  ((0, n.useEffect)(() => {
    if (!V) return;
    let e = window.setInterval(() => {
      let e = performance.now();
      S((t) =>
        t.map((t) => {
          if (t.status !== `uploading` || (o && t.file)) return t;
          let n = Math.min(1, (e - t.startedAt) / t.duration),
            r = Math.max(
              t.progress,
              n < 1 ? n * (0.92 + Math.random() * 0.08) : 1,
            );
          return t.failAt !== void 0 && r >= t.failAt
            ? (E(`${t.name}: upload failed`),
              {
                ...t,
                progress: t.failAt,
                status: `error`,
                error: `Connection lost`,
                retryable: !0,
              })
            : r >= 1
              ? (E(`${t.name} uploaded`), { ...t, progress: 1, status: `done` })
              : { ...t, progress: r };
        }),
      );
    }, 90);
    return () => clearInterval(e);
  }, [V, o]),
    (0, n.useEffect)(() => {
      if (!x.some((e) => e.status === `uploading`)) return;
      let e = window.setInterval(() => ae((e) => e + 1), 500);
      return () => clearInterval(e);
    }, [x]),
    (0, n.useEffect)(() => {
      if (!g) return;
      let e = [
        window.setTimeout(() => w(b.length), 700),
        window.setTimeout(() => {
          (w(0), b.forEach((e, t) => window.setTimeout(() => R(e), t * 140)));
        }, 1900),
      ];
      return () => e.forEach(clearTimeout);
    }, [g]));
  let H = (e) => {
      (L(e.id, {
        status: `uploading`,
        progress: 0,
        error: void 0,
        retryable: !1,
        failAt: void 0,
        startedAt: performance.now(),
      }),
        o && e.file && z({ ...e, progress: 0 }));
    },
    U = (e) => {
      (L(e, { removing: !0 }),
        window.setTimeout(() => S((t) => t.filter((t) => t.id !== e)), 480));
    },
    W = () =>
      j.current.filter((e) => e.status !== `uploading`).forEach((e) => U(e.id)),
    G = (e) => Array.from(e.dataTransfer.types).includes(`Files`),
    K = (e) => {
      G(e) &&
        (e.preventDefault(),
        (A.current += 1),
        w(Math.max(1, e.dataTransfer.items.length)));
    },
    q = (e) => {
      G(e) && (e.preventDefault(), (e.dataTransfer.dropEffect = `copy`));
    },
    J = () => {
      ((A.current = Math.max(0, A.current - 1)), A.current || w(0));
    },
    oe = (e) => {
      G(e) &&
        (e.preventDefault(), (A.current = 0), w(0), B(e.dataTransfer.files));
    },
    Y = x.filter((e) => !e.removing),
    X = Y.filter((e) => e.status === `uploading`),
    Z = Y.filter((e) => e.status === `done`),
    Q = Y.filter((e) => e.status === `error`),
    se = performance.now(),
    $ = null;
  if (Y.length) {
    if (X.length) {
      let e = X.reduce((e, t) => e + t.size, 0),
        t = X.reduce((e, t) => e + t.size * t.progress, 0),
        n = `Uploading ${s.format(X.length)} of ${s.format(Y.length)}`;
      $ = (0, r.jsxs)(`span`, {
        className: `ui-dzc__summary`,
        children: [
          (0, r.jsx)(`span`, {
            className: `ui-dzc__shimmer`,
            "data-text": n,
            children: n,
          }),
          (0, r.jsx)(`span`, { className: `ui-dzc__dot`, children: `·` }),
          u(t, e),
        ],
      });
    } else
      $ = (0, r.jsxs)(`span`, {
        className: `ui-dzc__summary ui-dzc__summary-done`,
        children: [
          Q.length
            ? (0, r.jsx)(_, {
                d: v.alertCircle,
                solid: !0,
                className: `ui-dzc__warn`,
              })
            : (0, r.jsx)(_, {
                d: v.checkCircle,
                solid: !0,
                className: `ui-dzc__ok`,
              }),
          Q.length
            ? `${s.format(Z.length)} of ${s.format(Y.length)} uploaded`
            : `${s.format(Z.length)} ${Z.length === 1 ? `file` : `files`} uploaded`,
        ],
      });
  }
  return (0, r.jsxs)(`div`, {
    className: [`ui-dzc`, y].filter(Boolean).join(` `),
    children: [
      (0, r.jsxs)(`div`, {
        className: `ui-dzc__card`,
        children: [
          (0, r.jsx)(`div`, {
            ref: O,
            className: `ui-dzc__body`,
            children: (0, r.jsxs)(`div`, {
              ref: k,
              className: `ui-dzc__inner`,
              children: [
                (0, r.jsx)(`input`, {
                  ref: D,
                  id: M,
                  type: `file`,
                  multiple: !0,
                  accept: e?.join(`,`),
                  className: `ui-dzc__input`,
                  tabIndex: -1,
                  onChange: (e) => {
                    (e.target.files && B(e.target.files),
                      (e.target.value = ``));
                  },
                }),
                (0, r.jsxs)(`button`, {
                  type: `button`,
                  className: `ui-dzc__area`,
                  "data-dragging": C > 0 || void 0,
                  "aria-describedby": `${M}-hint`,
                  onClick: () => D.current?.click(),
                  onDragEnter: K,
                  onDragOver: q,
                  onDragLeave: J,
                  onDrop: oe,
                  children: [
                    (0, r.jsx)(re, {}),
                    (0, r.jsx)(
                      `span`,
                      {
                        className: `ui-dzc__title`,
                        children: C
                          ? `Release to upload ${C === 1 ? `1 file` : `${s.format(C)} files`}`
                          : (0, r.jsxs)(r.Fragment, {
                              children: [
                                (0, r.jsxs)(`span`, {
                                  className: `ui-dzc__for-mouse`,
                                  children: [
                                    `Drop files here or `,
                                    (0, r.jsx)(`span`, {
                                      className: `ui-dzc__browse`,
                                      children: `browse`,
                                    }),
                                  ],
                                }),
                                (0, r.jsxs)(`span`, {
                                  className: `ui-dzc__for-touch`,
                                  children: [
                                    `Tap to `,
                                    (0, r.jsx)(`span`, {
                                      className: `ui-dzc__browse`,
                                      children: `choose files`,
                                    }),
                                  ],
                                }),
                              ],
                            }),
                      },
                      C ? `drop` : `idle`,
                    ),
                    (0, r.jsx)(`span`, {
                      className: `ui-dzc__hint`,
                      id: `${M}-hint`,
                      children: I,
                    }),
                  ],
                }),
                (0, r.jsx)(`ul`, {
                  className: `ui-dzc__list`,
                  "aria-label": `Uploads`,
                  children: x.map((e) => {
                    let t =
                      e.status === `uploading`
                        ? ((1 - e.progress) * (se - e.startedAt)) /
                          Math.max(0.05, e.progress) /
                          1e3
                        : 0;
                    return (0, r.jsx)(
                      `li`,
                      {
                        className: `ui-dzc__row`,
                        "data-status": e.status,
                        "data-removing": e.removing || void 0,
                        children: (0, r.jsxs)(`div`, {
                          className: `ui-dzc__row-inner`,
                          children: [
                            (0, r.jsx)(ne, { name: e.name }),
                            (0, r.jsxs)(`div`, {
                              className: `ui-dzc__info`,
                              children: [
                                (0, r.jsxs)(`div`, {
                                  className: `ui-dzc__line`,
                                  children: [
                                    (0, r.jsx)(`span`, {
                                      className: `ui-dzc__name`,
                                      title: e.name,
                                      dir: `auto`,
                                      children: f(e.name)
                                        ? (0, r.jsxs)(r.Fragment, {
                                            children: [
                                              (0, r.jsx)(`span`, {
                                                className: `ui-dzc__name-head`,
                                                children: f(e.name)[0],
                                              }),
                                              (0, r.jsx)(`span`, {
                                                className: `ui-dzc__name-tail`,
                                                children: f(e.name)[1],
                                              }),
                                            ],
                                          })
                                        : e.name,
                                    }),
                                    e.status === `done` &&
                                      (0, r.jsx)(`span`, {
                                        className: `ui-dzc__done`,
                                        "aria-label": `Uploaded`,
                                        children: (0, r.jsx)(_, {
                                          d: v.checkCircle,
                                          solid: !0,
                                        }),
                                      }),
                                  ],
                                }),
                                (0, r.jsxs)(
                                  `div`,
                                  {
                                    className: `ui-dzc__meta`,
                                    children: [
                                      e.status === `uploading` &&
                                        (0, r.jsxs)(r.Fragment, {
                                          children: [
                                            u(e.size * e.progress, e.size),
                                            (0, r.jsx)(`span`, {
                                              className: `ui-dzc__dot`,
                                              children: `·`,
                                            }),
                                            e.progress < 0.04
                                              ? `starting`
                                              : ee(t),
                                          ],
                                        }),
                                      e.status === `done` && l(e.size),
                                      e.status === `error` &&
                                        (0, r.jsx)(`span`, {
                                          className: `ui-dzc__error`,
                                          dir: `auto`,
                                          children: e.error,
                                        }),
                                    ],
                                  },
                                  e.status,
                                ),
                                (e.status !== `error` || e.retryable) &&
                                  (0, r.jsx)(`div`, {
                                    className: `ui-dzc__bar`,
                                    "data-hidden":
                                      e.status === `done` || void 0,
                                    role: `progressbar`,
                                    "aria-label": `${e.name} upload`,
                                    "aria-valuemin": 0,
                                    "aria-valuemax": 100,
                                    "aria-valuenow": Math.round(
                                      e.progress * 100,
                                    ),
                                    children: (0, r.jsx)(`span`, {
                                      style: {
                                        transform: `scaleX(${e.progress})`,
                                      },
                                    }),
                                  }),
                              ],
                            }),
                            (0, r.jsxs)(`div`, {
                              className: `ui-dzc__actions`,
                              children: [
                                e.status === `error` &&
                                  e.retryable &&
                                  (0, r.jsx)(`button`, {
                                    type: `button`,
                                    className: `ui-dzc__icon-btn ui-dzc__retry`,
                                    "aria-label": `Retry ${e.name}`,
                                    onClick: () => H(e),
                                    children: (0, r.jsx)(_, { d: v.retry }),
                                  }),
                                (0, r.jsx)(`button`, {
                                  type: `button`,
                                  className: `ui-dzc__icon-btn`,
                                  "aria-label": `Remove ${e.name}`,
                                  onClick: () => U(e.id),
                                  children: (0, r.jsx)(_, { d: v.close }),
                                }),
                              ],
                            }),
                          ],
                        }),
                      },
                      e.id,
                    );
                  }),
                }),
              ],
            }),
          }),
          (0, r.jsxs)(`div`, {
            className: `ui-dzc__foot`,
            children: [
              $ ??
                (0, r.jsx)(`span`, {
                  className: `ui-dzc__foot-idle`,
                  children: `No files yet`,
                }),
              (Z.length > 0 || Q.length > 0) &&
                !X.length &&
                (0, r.jsx)(`button`, {
                  type: `button`,
                  className: `ui-dzc__clear`,
                  onClick: W,
                  children: `Clear`,
                }),
            ],
          }),
        ],
      }),
      (0, r.jsx)(`span`, {
        className: `ui-dzc__live`,
        "aria-live": `polite`,
        children: T,
      }),
    ],
  });
}
var ie = "";
function S() {
  return (0, r.jsx)(`div`, {
    className: `dropzone-demo`,
    children: (0, r.jsx)(x, {
      accept: [`.pdf`, `.png`, `.jpg`, `.xlsx`, `.docx`, `.mp4`],
      autoplay: !0,
    }),
  });
}
export const DropzoneDemo = S;
export default DropzoneDemo;
