// @ts-nocheck
"use client";
// Reconstructed verbatim from the public upstream Clean demo bundle for repo-map.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

const n = React,
  r = JSXRuntime,
  i = [
    `rgba(166, 81, 240, 0.85)`,
    `rgba(20, 179, 240, 0.85)`,
    `rgba(95, 200, 138, 0.9)`,
    `rgba(238, 62, 158, 0.8)`,
    `rgba(94, 106, 210, 0.85)`,
    `rgba(20, 160, 150, 0.85)`,
  ],
  a = `var(--ui-rpmc-blue)`,
  o = [0, 120, 240, 120, 240, 360, 240, 360, 480],
  s = (e) => {
    let t = 0;
    for (let n of e) t = (t * 31 + n.charCodeAt(0)) >>> 0;
    for (let e = 0; e < 64; e++) {
      let n = (t >> (e % 26)) & 63,
        r = [0, 1, 2].flatMap((e) => {
          let t = (n >> (e * 2)) & 1;
          return [t, (n >> (e * 2 + 1)) & 1, t];
        });
      if (r.filter(Boolean).length >= 5) return r;
      t = (t * 1103515245 + 12345) >>> 0;
    }
    return [1, 0, 1, 0, 1, 0, 1, 0, 1];
  },
  c = (e) => (typeof e == `number` && Number.isFinite(e) ? Math.max(0, Math.round(e)) : 0),
  l = (e) =>
    e >= 999500
      ? `${(e / 1e6).toFixed(1).replace(/\.0$/, ``)}M`
      : e >= 1e4
        ? `${Math.round(e / 1e3)}k`
        : e >= 1e3
          ? `${(e / 1e3).toFixed(1).replace(/\.0$/, ``)}k`
          : String(e),
  u = (e) => e.split(`/`).filter(Boolean),
  d = (e) => u(e).pop() || e || `untitled`,
  f = (e, t, n) => {
    if (!e.length) return;
    if (e.length === 1) {
      n.set(e[0].id, t);
      return;
    }
    let r = e.reduce((e, t) => e + t.value, 0) || 1,
      i = 0,
      a = 1;
    for (let t = 0; t < e.length - 1 && ((i += e[t].value), (a = t + 1), !(i >= r / 2)); t++);
    let o = e.slice(0, a).reduce((e, t) => e + t.value, 0) / r;
    if (t.w >= t.h) {
      let r = t.w * o;
      (f(e.slice(0, a), { x: t.x, y: t.y, w: r, h: t.h }, n), f(e.slice(a), { x: t.x + r, y: t.y, w: t.w - r, h: t.h }, n));
    } else {
      let r = t.h * o;
      (f(e.slice(0, a), { x: t.x, y: t.y, w: t.w, h: r }, n), f(e.slice(a), { x: t.x, y: t.y + r, w: t.w, h: t.h - r }, n));
    }
  },
  p = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `none`,
      "aria-hidden": `true`,
      children: [
        `M7 19H13C15.8284 19 17.2426 19 18.1213 18.1213C19 17.2426 19 15.8284 19 13V10M19 10C19.7002 10 21.0085 11.9943 21.5 12.5M19 10C18.2998 10 16.9915 11.9943 16.5 12.5`,
        `M5 7L5 17`,
        `M7 5a2 2 0 1 1-4 0a2 2 0 1 1 4 0`,
        `M21 5a2 2 0 1 1-4 0a2 2 0 1 1 4 0`,
        `M7 19a2 2 0 1 1-4 0a2 2 0 1 1 4 0`,
      ].map((e) =>
        (0, r.jsx)(`path`, { d: e, stroke: `currentColor`, strokeWidth: `1.8`, strokeLinecap: `round`, strokeLinejoin: `round` }, e),
      ),
    }),
  m = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `none`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `M8 7H16.75C18.8567 7 19.91 7 20.6667 7.50559C20.9943 7.72447 21.2755 8.00572 21.4944 8.33329C22 9.08996 22 10.1433 22 12.25C22 15.7612 22 17.5167 21.1573 18.7779C20.7926 19.3238 20.3238 19.7926 19.7779 20.1573C18.5167 21 16.7612 21 13.25 21H12C7.28595 21 4.92893 21 3.46447 19.5355C2 18.0711 2 15.714 2 11V7.94427C2 6.12802 2 5.2199 2.38032 4.53848C2.65142 4.05275 3.05275 3.65142 3.53848 3.38032C4.2199 3 5.12802 3 6.94427 3C8.10789 3 8.6897 3 9.19897 3.19054C10.3617 3.62509 10.8417 4.68134 11.3664 5.73074L12 7`,
        stroke: `currentColor`,
        strokeWidth: `1.8`,
        strokeLinecap: `round`,
      }),
    }),
  h = ({ id: e, busy: t }) =>
    (0, r.jsx)(`span`, {
      className: `ui-rpmc__mark`,
      "data-busy": t ? `` : void 0,
      "aria-hidden": `true`,
      children: s(e).map((e, t) => (0, r.jsx)(`i`, { "data-on": e ? `` : void 0, style: { animationDelay: `${o[t]}ms` } }, t)),
    });
function g({ files: e, agents: t, title: o = `Repository`, branch: s, depth: g = 2, className: v }) {
  let y = (0, n.useId)(),
    b = [],
    x = new Set();
  for (let t of Array.isArray(e) ? e : []) {
    if (!t || typeof t.path != `string`) continue;
    let e = u(t.path).join(`/`) || t.path.trim();
    e &&
      !x.has(e) &&
      (x.add(e),
      b.push({
        ...t,
        path: e,
        lines: c(t.lines),
        edits: Array.isArray(t.edits) ? t.edits.filter((e) => e && typeof e.agent == `string`) : [],
      }));
  }
  let S = (Array.isArray(t) ? t : []).filter((e, t, n) => e && typeof e.id == `string` && e.id && n.findIndex((t) => t?.id === e.id) === t),
    C = new Map(S.map((e, t) => [e.id, e.color ?? (S.length === 1 ? a : i[t % i.length])])),
    w = (e) => {
      let t = S.find((t) => t.id === e);
      return (t && typeof t.name == `string` && t.name.trim()) || `Agent`;
    },
    T = Math.max(1, Math.round(Number.isFinite(g) ? g : 2)),
    E = (e) => u(e).slice(0, -1).slice(0, T).join(`/`) || `/`,
    D = [];
  for (let e of b) {
    let t = E(e.path),
      n = D.find((e) => e.id === t);
    n ? n.files.push(e) : D.push({ id: t, files: [e] });
  }
  let O = (0, n.useRef)(null),
    [k, A] = (0, n.useState)({ w: 0, h: 0 });
  (0, n.useLayoutEffect)(() => {
    let e = O.current;
    if (!e) return;
    let t = new ResizeObserver(() => A({ w: e.clientWidth, h: e.clientHeight }));
    return (t.observe(e), () => t.disconnect());
  }, []);
  let j = (e) => Math.max(1, e.lines),
    M = new Map(),
    N = new Map(),
    P = new Map();
  if (k.w && k.h) {
    f(
      D.map((e) => ({ id: e.id, value: e.files.reduce((e, t) => e + j(t), 0) })),
      { x: 2, y: 2, w: k.w - 4, h: k.h - 4 },
      M,
    );
    for (let e of D) {
      let t = M.get(e.id);
      if (!t) continue;
      let n = t.w >= 72 && t.h >= 56 && D.length > 1;
      P.set(e.id, n);
      let r = D.length > 1 ? 3 : 0,
        i = n ? 22 : r;
      f(
        e.files.map((e) => ({ id: e.path, value: j(e) })),
        { x: t.x + r, y: t.y + i, w: Math.max(0, t.w - r * 2), h: Math.max(0, t.h - i - r) },
        N,
      );
    }
  }
  let F = (e) => S.filter((t) => t.file === e),
    I = (e) => F(e).filter((e) => (e.action ?? `edit`) === `edit`),
    L = b.filter((e) => e.edits.length > 0 || I(e.path).length > 0),
    R = b.filter((e) => I(e.path).length > 1),
    [z, B] = (0, n.useState)(null);
  z && !S.some((e) => e.id === z) && B(null);
  let V = (e, t) => e.edits.some((e) => e.agent === t) || F(e.path).some((e) => e.id === t),
    [ee, H] = (0, n.useState)(null),
    [U, W] = (0, n.useState)(null);
  U && !x.has(U) && W(null);
  let G = ee ?? U,
    K = G ? b.find((e) => e.path === G) : void 0,
    q = (0, n.useRef)(null);
  (0, n.useLayoutEffect)(() => {
    let e = q.current,
      t = G ? N.get(G) : void 0;
    if (!e || !t) return;
    let n = e.offsetWidth,
      r = e.offsetHeight,
      i = Math.max(4, Math.min(t.x + t.w / 2 - n / 2, k.w - n - 4)),
      a = t.y - r - 8,
      o = t.y + t.h + 8,
      s = a >= -40 ? a : o + r <= k.h + 40 ? o : Math.max(4, t.y + 8);
    ((e.style.left = `${i}px`), (e.style.top = `${s}px`));
  });
  let J = D.flatMap((e) => e.files.map((e) => e.path)),
    [Y, X] = (0, n.useState)(null),
    te = Y && J.includes(Y) ? Y : J[0],
    Z = (0, n.useRef)(new Map()),
    ne = (e, t) => {
      let n = J.indexOf(t),
        r = (e) => {
          let t = J[(e + J.length) % J.length];
          (X(t), Z.current.get(t)?.focus());
        };
      if (e.key === `ArrowRight` || e.key === `ArrowDown`) r(n + 1);
      else if (e.key === `ArrowLeft` || e.key === `ArrowUp`) r(n - 1);
      else if (e.key === `Home`) r(0);
      else if (e.key === `End`) r(J.length - 1);
      else if (e.key === `Escape` && (U || z)) U ? W(null) : B(null);
      else return;
      e.preventDefault();
    },
    [re, ie] = (0, n.useState)(``),
    Q = (0, n.useRef)(new Map());
  (0, n.useEffect)(() => {
    for (let e of S) {
      let t = `${e.file ?? ``}:${e.action ?? `edit`}`;
      if (Q.current.get(e.id) === t) continue;
      let n = !Q.current.has(e.id);
      (Q.current.set(e.id, t), !n && e.file && ie(`${w(e.id)} is ${(e.action ?? `edit`) === `edit` ? `editing` : `reading`} ${e.file}`));
    }
  });
  let $ = new Map();
  for (let e of b) F(e.path).forEach((e, t) => $.set(e.id, t));
  return (0, r.jsxs)(`section`, {
    className: [`ui-rpmc`, v].filter(Boolean).join(` `),
    "data-focus": z ? `` : void 0,
    "aria-labelledby": y,
    children: [
      (0, r.jsxs)(`header`, {
        className: `ui-rpmc__bar`,
        children: [
          (0, r.jsx)(`span`, { className: `ui-rpmc__icon`, "aria-hidden": `true`, children: (0, r.jsx)(m, {}) }),
          (0, r.jsx)(`span`, { className: `ui-rpmc__title`, id: y, dir: `auto`, title: o, children: o || `Repository` }),
          s
            ? (0, r.jsxs)(`span`, {
                className: `ui-rpmc__branch`,
                title: s,
                children: [(0, r.jsx)(p, {}), (0, r.jsx)(`span`, { dir: `auto`, children: s })],
              })
            : null,
          (0, r.jsxs)(`span`, {
            className: `ui-rpmc__sum`,
            children: [
              R.length > 0 &&
                (0, r.jsx)(`span`, { className: `ui-rpmc__sum-warn`, children: R.length === 1 ? `1 conflict` : `${R.length} conflicts` }),
              (0, r.jsxs)(`span`, {
                children: [
                  (0, r.jsx)(`b`, { children: l(L.length) }),
                  ` of `,
                  l(b.length),
                  ` `,
                  b.length === 1 ? `file` : `files`,
                  ` changed`,
                ],
              }),
            ],
          }),
          S.length > 0 &&
            (0, r.jsx)(`span`, {
              className: `ui-rpmc__agents`,
              role: `group`,
              "aria-label": `Agents`,
              children: S.map((e) => {
                let t = b.filter((t) => V(t, e.id)).length;
                return (0, r.jsxs)(
                  `button`,
                  {
                    type: `button`,
                    className: `ui-rpmc__agent`,
                    "aria-pressed": z === e.id,
                    "data-dim": z && z !== e.id ? `` : void 0,
                    title: [w(e.id), e.task].filter(Boolean).join(` – `),
                    style: { "--ui-rpmc-c": C.get(e.id) },
                    onClick: () => B((t) => (t === e.id ? null : e.id)),
                    children: [
                      (0, r.jsx)(h, { id: e.id, busy: !!e.file && (e.action ?? `edit`) === `edit` }),
                      (0, r.jsx)(`span`, { className: `ui-rpmc__agent-name`, dir: `auto`, children: w(e.id) }),
                      (0, r.jsx)(`span`, { className: `ui-rpmc__agent-n`, children: l(t) }),
                    ],
                  },
                  e.id,
                );
              }),
            }),
        ],
      }),
      (0, r.jsxs)(`div`, {
        ref: O,
        className: `ui-rpmc__area`,
        role: `group`,
        "aria-labelledby": y,
        onMouseLeave: () => H(null),
        children: [
          b.length === 0 ? (0, r.jsx)(`p`, { className: `ui-rpmc__empty`, children: `No files yet` }) : null,
          D.map((e) => {
            let t = M.get(e.id);
            return !t || D.length < 2
              ? null
              : (0, r.jsx)(
                  `div`,
                  {
                    className: `ui-rpmc__folder`,
                    "data-dim": z && !e.files.some((e) => V(e, z)) ? `` : void 0,
                    style: { "--x": `${t.x}px`, "--y": `${t.y}px`, "--w": `${t.w}px`, "--h": `${t.h}px` },
                    "aria-hidden": `true`,
                    children:
                      P.get(e.id) && (0, r.jsx)(`span`, { className: `ui-rpmc__folder-name`, dir: `auto`, title: e.id, children: e.id }),
                  },
                  e.id,
                );
          }),
          b.map((e) => {
            let t = N.get(e.path);
            if (!t) return null;
            let n = F(e.path),
              i = I(e.path),
              a = n.filter((e) => e.action === `read`),
              o = i.length > 1,
              s = e.edits[e.edits.length - 1],
              u = i[0]?.id ?? s?.agent,
              f = u ? C.get(u) : void 0,
              p = e.edits.reduce((e, t) => e + c(t.added), 0),
              m = e.edits.reduce((e, t) => e + c(t.removed), 0),
              h = t.w >= 56 && t.h >= (n.length ? 50 : 28),
              g = h && t.h >= (n.length ? 66 : 44),
              _ = o ? `conflict` : i.length ? `editing` : e.edits.length ? `changed` : `idle`,
              v = [...new Set([...e.edits.map((e) => e.agent), ...n.map((e) => e.id)])].map(w);
            return (0, r.jsxs)(
              `div`,
              {
                ref: (t) => {
                  t ? Z.current.set(e.path, t) : Z.current.delete(e.path);
                },
                role: `img`,
                tabIndex: e.path === te ? 0 : -1,
                className: `ui-rpmc__tile`,
                "data-state": _,
                "data-read": a.length && !i.length ? `` : void 0,
                "data-dim": z && !V(e, z) ? `` : void 0,
                "aria-label": `${e.path}, ${e.lines} lines${o ? `, conflict` : ``}${i.length ? `, ${i.map((e) => w(e.id)).join(` and `)} editing` : ``}${a.length ? `, ${a.map((e) => w(e.id)).join(` and `)} reading` : ``}${e.edits.length ? `, changed by ${v.join(`, `)}, +${p} −${m}` : ``}`,
                style: {
                  "--x": `${t.x}px`,
                  "--y": `${t.y}px`,
                  "--w": `${t.w}px`,
                  "--h": `${t.h}px`,
                  "--ui-rpmc-c": f ?? (a[0] ? C.get(a[0].id) : void 0),
                },
                onMouseEnter: () => H(e.path),
                onFocus: (t) => {
                  (X(e.path), t.currentTarget.matches(`:focus-visible`) && W(e.path));
                },
                onBlur: () => W(null),
                onKeyDown: (t) => ne(t, e.path),
                children: [
                  f && _ !== `idle` ? (0, r.jsx)(`span`, { className: `ui-rpmc__fill`, "aria-hidden": `true` }, u) : null,
                  _ === `editing` ? (0, r.jsx)(`span`, { className: `ui-rpmc__sheen`, "aria-hidden": `true` }) : null,
                  (0, r.jsxs)(`span`, {
                    className: `ui-rpmc__label`,
                    "aria-hidden": `true`,
                    children: [
                      (0, r.jsx)(`span`, { className: `ui-rpmc__name`, "data-show": h ? `` : void 0, dir: `auto`, children: d(e.path) }),
                      (0, r.jsx)(`span`, {
                        className: `ui-rpmc__lines`,
                        "data-show": g ? `` : void 0,
                        children: o
                          ? `Conflict`
                          : e.edits.length
                            ? (0, r.jsxs)(r.Fragment, {
                                children: [
                                  (0, r.jsxs)(`span`, { className: `ui-rpmc__add`, children: [`+`, l(p)] }),
                                  ` `,
                                  (0, r.jsxs)(`span`, { className: `ui-rpmc__del`, children: [`−`, l(m)] }),
                                ],
                              })
                            : `${l(e.lines)} lines`,
                      }),
                    ],
                  }),
                ],
              },
              e.path,
            );
          }),
          S.map((e) => {
            let t = e.file ? N.get(e.file) : void 0;
            if (!t) return null;
            let n = $.get(e.id) ?? 0,
              i = t.w >= 30 && t.h >= 28,
              a = F(e.file).length,
              o = Math.max(0, t.w - 12 - 22),
              s = a > 1 ? Math.max(6, Math.min(22, o / (a - 1))) : 0,
              c = i ? t.x + 6 + n * s : t.x + t.w / 2 - 11 + n * s,
              l = Math.max(2, Math.min(c, k.w - 24)),
              u = Math.max(2, Math.min(i ? t.y + t.h - 28 : t.y + t.h / 2 - 11, k.h - 24));
            return (0, r.jsx)(
              `span`,
              {
                className: `ui-rpmc__pin`,
                "data-action": e.action ?? `edit`,
                "data-dim": z && z !== e.id ? `` : void 0,
                style: { "--ui-rpmc-c": C.get(e.id), transform: `translate(${Math.round(l)}px, ${Math.round(u)}px)` },
                title: `${w(e.id)} – ${(e.action ?? `edit`) === `edit` ? `editing` : `reading`} ${e.file}`,
                "aria-hidden": `true`,
                children: (0, r.jsx)(h, { id: e.id, busy: (e.action ?? `edit`) === `edit` }),
              },
              e.id,
            );
          }),
          K &&
            (0, r.jsxs)(
              `div`,
              {
                ref: q,
                className: `ui-rpmc__tip`,
                role: `tooltip`,
                children: [
                  (0, r.jsxs)(`span`, {
                    className: `ui-rpmc__tip-path`,
                    dir: `auto`,
                    children: [
                      u(K.path).length > 1 &&
                        (0, r.jsxs)(`span`, { className: `ui-rpmc__tip-dir`, children: [u(K.path).slice(0, -1).join(`/`), `/`] }),
                      (0, r.jsx)(`b`, { children: d(K.path) }),
                    ],
                  }),
                  (0, r.jsxs)(`span`, { className: `ui-rpmc__tip-meta`, children: [l(K.lines), ` lines`] }),
                  F(K.path).map((e) =>
                    (0, r.jsxs)(
                      `span`,
                      {
                        className: `ui-rpmc__tip-row`,
                        style: { "--ui-rpmc-c": C.get(e.id) },
                        children: [
                          (0, r.jsx)(h, { id: e.id, busy: (e.action ?? `edit`) === `edit` }),
                          (0, r.jsx)(`bdi`, { className: `ui-rpmc__tip-who`, children: w(e.id) }),
                          (0, r.jsx)(`span`, {
                            className: `ui-rpmc__tip-what`,
                            children:
                              I(K.path).length > 1 && (e.action ?? `edit`) === `edit`
                                ? `Conflict`
                                : (e.action ?? `edit`) === `edit`
                                  ? `Editing`
                                  : `Reading`,
                          }),
                        ],
                      },
                      `now-${e.id}`,
                    ),
                  ),
                  [...new Set(K.edits.map((e) => e.agent))].map((e) => {
                    let t = K.edits.filter((t) => t.agent === e);
                    return (0, r.jsxs)(
                      `span`,
                      {
                        className: `ui-rpmc__tip-row`,
                        style: { "--ui-rpmc-c": C.get(e) ?? `var(--ui-rpmc-muted)` },
                        children: [
                          (0, r.jsx)(h, { id: e }),
                          (0, r.jsx)(`bdi`, { className: `ui-rpmc__tip-who`, children: w(e) }),
                          (0, r.jsxs)(`span`, {
                            className: `ui-rpmc__tip-what`,
                            children: [
                              (0, r.jsxs)(`span`, { className: `ui-rpmc__add`, children: [`+`, l(t.reduce((e, t) => e + c(t.added), 0))] }),
                              ` `,
                              (0, r.jsxs)(`span`, {
                                className: `ui-rpmc__del`,
                                children: [`−`, l(t.reduce((e, t) => e + c(t.removed), 0))],
                              }),
                            ],
                          }),
                        ],
                      },
                      `ed-${e}`,
                    );
                  }),
                  I(K.path).length > 1 &&
                    (0, r.jsx)(`span`, { className: `ui-rpmc__tip-warn`, children: `Two agents are editing this file at once` }),
                ],
              },
              K.path,
            ),
        ],
      }),
      (0, r.jsx)(`div`, { className: `ui-rpmc__sr`, "aria-live": `polite`, children: re }),
    ],
  });
}

export const RepoMap = g;
export default RepoMap;
