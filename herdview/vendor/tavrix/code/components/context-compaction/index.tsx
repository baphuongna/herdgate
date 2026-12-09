// @ts-nocheck
"use client";
// Reconstructed from the public upstream demo bundle for context-compaction.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

const n = React,
  r = JSXRuntime,
  i = {
    system: { name: `System prompt`, color: `var(--ui-cpxc-k-system)` },
    tools: { name: `Tool definitions`, color: `var(--ui-cpxc-k-tools)` },
    user: { name: `You`, color: `var(--ui-cpxc-k-user)` },
    assistant: { name: `Agent`, color: `var(--ui-cpxc-k-agent)` },
    tool: { name: `Tool result`, color: `var(--ui-cpxc-k-tool)` },
    file: { name: `File`, color: `var(--ui-cpxc-k-file)` },
    summary: { name: `Summary`, color: `var(--ui-cpxc-k-summary)` },
  },
  a = (e) => {
    let t = Math.max(0, Math.round(e));
    return t < 1e3
      ? String(t)
      : t < 1e5
        ? `${(t / 1e3).toFixed(1).replace(/\.0$/, ``)}K`
        : t < 1e6
          ? `${Math.round(t / 1e3)}K`
          : `${(t / 1e6).toFixed(1).replace(/\.0$/, ``)}M`;
  },
  o = (e) => (typeof e == `number` && Number.isFinite(e) ? Math.max(0, e) : 0),
  s = [0, 120, 240, 120, 240, 360, 240, 360, 480],
  c = ((e) => {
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
  })(`agent`),
  l = [1, 1, 1, 1, 1, 1, 1, 1, 1],
  u = ({ cells: e, busy: t }) =>
    (0, r.jsx)(`span`, {
      className: `ui-cpxc__mark`,
      "data-busy": t ? `` : void 0,
      "aria-hidden": `true`,
      children: e.map((e, t) =>
        (0, r.jsx)(
          `i`,
          {
            "data-on": e ? `` : void 0,
            style: { animationDelay: `${s[t]}ms` },
          },
          t,
        ),
      ),
    }),
  d = {
    settings: (0, r.jsxs)(r.Fragment, {
      children: [
        (0, r.jsx)(`path`, {
          d: `M15.5 12C15.5 13.933 13.933 15.5 12 15.5C10.067 15.5 8.5 13.933 8.5 12C8.5 10.067 10.067 8.5 12 8.5C13.933 8.5 15.5 10.067 15.5 12Z`,
        }),
        (0, r.jsx)(`path`, {
          d: `M21.011 14.0965C21.5329 13.9558 21.7939 13.8854 21.8969 13.7508C22 13.6163 22 13.3998 22 12.9669V11.0332C22 10.6003 22 10.3838 21.8969 10.2493C21.7938 10.1147 21.5329 10.0443 21.011 9.90358C19.0606 9.37759 17.8399 7.33851 18.3433 5.40087C18.4817 4.86799 18.5509 4.60156 18.4848 4.44529C18.4187 4.28902 18.2291 4.18134 17.8497 3.96596L16.125 2.98673C15.7528 2.77539 15.5667 2.66972 15.3997 2.69222C15.2326 2.71472 15.0442 2.90273 14.6672 3.27873C13.208 4.73448 10.7936 4.73442 9.33434 3.27864C8.95743 2.90263 8.76898 2.71463 8.60193 2.69212C8.43489 2.66962 8.24877 2.77529 7.87653 2.98663L6.15184 3.96587C5.77253 4.18123 5.58287 4.28891 5.51678 4.44515C5.45068 4.6014 5.51987 4.86787 5.65825 5.4008C6.16137 7.3385 4.93972 9.37763 2.98902 9.9036C2.46712 10.0443 2.20617 10.1147 2.10308 10.2492C2 10.3838 2 10.6003 2 11.0332V12.9669C2 13.3998 2 13.6163 2.10308 13.7508C2.20615 13.8854 2.46711 13.9558 2.98902 14.0965C4.9394 14.6225 6.16008 16.6616 5.65672 18.5992C5.51829 19.1321 5.44907 19.3985 5.51516 19.5548C5.58126 19.7111 5.77092 19.8188 6.15025 20.0341L7.87495 21.0134C8.24721 21.2247 8.43334 21.3304 8.6004 21.3079C8.76746 21.2854 8.95588 21.0973 9.33271 20.7213C10.7927 19.2644 13.2088 19.2643 14.6689 20.7212C15.0457 21.0973 15.2341 21.2853 15.4012 21.3078C15.5682 21.3303 15.7544 21.2246 16.1266 21.0133L17.8513 20.034C18.2307 19.8187 18.4204 19.711 18.4864 19.5547C18.5525 19.3984 18.4833 19.132 18.3448 18.5991C17.8412 16.6616 19.0609 14.6226 21.011 14.0965Z`,
        }),
      ],
    }),
    wrench: (0, r.jsxs)(r.Fragment, {
      children: [
        (0, r.jsx)(`path`, {
          d: `M20.3584 13.3567C19.1689 14.546 16.9308 14.4998 13.4992 14.4998C11.2914 14.4998 9.50138 12.7071 9.50024 10.4993C9.50024 7.07001 9.454 4.83065 10.6435 3.64138C11.8329 2.45212 12.3583 2.50027 17.6274 2.50027C18.1366 2.49809 18.3929 3.11389 18.0329 3.47394L15.3199 6.18714C14.6313 6.87582 14.6294 7.99233 15.3181 8.68092C16.0068 9.36952 17.1234 9.36959 17.8122 8.68109L20.5259 5.96855C20.886 5.60859 21.5019 5.86483 21.4997 6.37395C21.4997 11.6422 21.5479 12.1675 20.3584 13.3567Z`,
        }),
        (0, r.jsx)(`path`, {
          d: `M13.5 14.5L7.32842 20.6716C6.22386 21.7761 4.433 21.7761 3.32843 20.6716C2.22386 19.567 2.22386 17.7761 3.32843 16.6716L9.5 10.5`,
        }),
        (0, r.jsx)(`path`, { d: `M5.50896 18.5H5.5` }),
      ],
    }),
    terminal: (0, r.jsxs)(r.Fragment, {
      children: [
        (0, r.jsx)(`path`, {
          d: `M7.5 7.5L8.72654 8.55719C9.24218 9.00163 9.5 9.22386 9.5 9.5C9.5 9.77614 9.24218 9.99836 8.72654 10.4428L7.5 11.5`,
        }),
        (0, r.jsx)(`path`, { d: `M11.5 12.5H15.5` }),
        (0, r.jsx)(`path`, {
          d: `M12 21C15.7497 21 17.6246 21 18.9389 20.0451C19.3634 19.7367 19.7367 19.3634 20.0451 18.9389C21 17.6246 21 15.7497 21 12C21 8.25027 21 6.3754 20.0451 5.06107C19.7367 4.6366 19.3634 4.26331 18.9389 3.95491C17.6246 3 15.7497 3 12 3C8.25027 3 6.3754 3 5.06107 3.95491C4.6366 4.26331 4.26331 4.6366 3.95491 5.06107C3 6.3754 3 8.25027 3 12C3 15.7497 3 17.6246 3.95491 18.9389C4.26331 19.3634 4.6366 19.7367 5.06107 20.0451C6.3754 21 8.25027 21 12 21Z`,
        }),
      ],
    }),
    search: (0, r.jsxs)(r.Fragment, {
      children: [
        (0, r.jsx)(`path`, { d: `M17 17L21 21` }),
        (0, r.jsx)(`path`, {
          d: `M19 11C19 6.58172 15.4183 3 11 3C6.58172 3 3 6.58172 3 11C3 15.4183 6.58172 19 11 19C15.4183 19 19 15.4183 19 11Z`,
        }),
      ],
    }),
    test: (0, r.jsxs)(r.Fragment, {
      children: [
        (0, r.jsx)(`path`, { d: `M8 2H16` }),
        (0, r.jsx)(`path`, {
          d: `M16.2187 13.0044L15.9921 13.6151C15.5219 14.65 14.1115 15.7439 11.7609 14.3182C10.2471 13.4001 8.93663 12.6631 7.9997 13.16L7.21891 13.5412`,
        }),
        (0, r.jsx)(`path`, {
          d: `M14.5323 2V8.56602C14.5323 9.27829 14.5323 9.63442 14.6304 9.97222C14.7285 10.31 14.9197 10.612 15.3021 11.216L17.2861 14.35C19.4275 17.7326 20.4982 19.4238 19.7751 20.7119C19.0519 22 17.0317 22 12.9914 22H11.0086C6.96825 22 4.94807 22 4.22495 20.7119C3.50182 19.4238 4.57251 17.7326 6.71389 14.35L8.69792 11.216C9.08029 10.612 9.27148 10.31 9.36961 9.97222C9.46773 9.63442 9.46773 9.27829 9.46773 8.56602V2`,
        }),
        (0, r.jsx)(`path`, {
          d: `M15.125 19H15M15.25 19C15.25 19.1381 15.1381 19.25 15 19.25C14.8619 19.25 14.75 19.1381 14.75 19C14.75 18.8619 14.8619 18.75 15 18.75C15.1381 18.75 15.25 18.8619 15.25 19Z`,
        }),
        (0, r.jsx)(`path`, {
          d: `M10.125 17H10M10.25 17C10.25 17.1381 10.1381 17.25 10 17.25C9.86193 17.25 9.75 17.1381 9.75 17C9.75 16.8619 9.86193 16.75 10 16.75C10.1381 16.75 10.25 16.8619 10.25 17Z`,
        }),
      ],
    }),
    edit: (0, r.jsxs)(r.Fragment, {
      children: [
        (0, r.jsx)(`path`, {
          d: `M16.4249 4.60509L17.4149 3.6151C18.2351 2.79497 19.5648 2.79497 20.3849 3.6151C21.205 4.43524 21.205 5.76493 20.3849 6.58507L19.3949 7.57506M16.4249 4.60509L9.76558 11.2644C9.25807 11.772 8.89804 12.4078 8.72397 13.1041L8 16L10.8959 15.276C11.5922 15.102 12.228 14.7419 12.7356 14.2344L19.3949 7.57506M16.4249 4.60509L19.3949 7.57506`,
        }),
        (0, r.jsx)(`path`, {
          d: `M18.9999 13.5C18.9999 16.7875 18.9999 18.4312 18.092 19.5376C17.9258 19.7401 17.7401 19.9258 17.5375 20.092C16.4312 21 14.7874 21 11.4999 21H11C7.22876 21 5.34316 21 4.17159 19.8284C3.00003 18.6569 3 16.7712 3 13V12.5C3 9.21252 3 7.56879 3.90794 6.46244C4.07417 6.2599 4.2599 6.07417 4.46244 5.90794C5.56879 5 7.21252 5 10.5 5`,
        }),
      ],
    }),
    layers: (0, r.jsxs)(r.Fragment, {
      children: [
        (0, r.jsx)(`path`, {
          d: `M8.64298 3.14559L6.93816 3.93362C4.31272 5.14719 3 5.75397 3 6.75C3 7.74603 4.31272 8.35281 6.93817 9.56638L8.64298 10.3544C10.2952 11.1181 11.1214 11.5 12 11.5C12.8786 11.5 13.7048 11.1181 15.357 10.3544L17.0618 9.56638C19.6873 8.35281 21 7.74603 21 6.75C21 5.75397 19.6873 5.14719 17.0618 3.93362L15.357 3.14559C13.7048 2.38186 12.8786 2 12 2C11.1214 2 10.2952 2.38186 8.64298 3.14559Z`,
        }),
        (0, r.jsx)(`path`, {
          d: `M20.788 11.0972C20.9293 11.2959 21 11.5031 21 11.7309C21 12.7127 19.6873 13.3109 17.0618 14.5072L15.357 15.284C13.7048 16.0368 12.8786 16.4133 12 16.4133C11.1214 16.4133 10.2952 16.0368 8.64298 15.284L6.93817 14.5072C4.31272 13.3109 3 12.7127 3 11.7309C3 11.5031 3.07067 11.2959 3.212 11.0972`,
        }),
        (0, r.jsx)(`path`, {
          d: `M20.3767 16.2661C20.7922 16.5971 21 16.927 21 17.3176C21 18.2995 19.6873 18.8976 17.0618 20.0939L15.357 20.8707C13.7048 21.6236 12.8786 22 12 22C11.1214 22 10.2952 21.6236 8.64298 20.8707L6.93817 20.0939C4.31272 18.8976 3 18.2995 3 17.3176C3 16.927 3.20778 16.5971 3.62334 16.2661`,
        }),
      ],
    }),
  },
  ee = ({ name: e }) =>
    (0, r.jsx)(`svg`, {
      className: `ui-cpxc__glyph`,
      viewBox: `0 0 24 24`,
      fill: `none`,
      stroke: `currentColor`,
      strokeWidth: `1.5`,
      strokeLinecap: `round`,
      strokeLinejoin: `round`,
      "aria-hidden": `true`,
      children: d[e],
    }),
  te = (e) => {
    let t = e.toLowerCase();
    return /search|grep|find|lookup/.test(t)
      ? `search`
      : /test|spec|check/.test(t)
        ? `test`
        : /edit|write|patch|apply|replace/.test(t)
          ? `edit`
          : `terminal`;
  },
  ne = {
    ts: `var(--ui-cpxc-x-blue)`,
    tsx: `var(--ui-cpxc-x-blue)`,
    js: `var(--ui-cpxc-x-amber)`,
    jsx: `var(--ui-cpxc-x-amber)`,
    mjs: `var(--ui-cpxc-x-amber)`,
    json: `var(--ui-cpxc-x-gray)`,
    md: `var(--ui-cpxc-x-gray)`,
    txt: `var(--ui-cpxc-x-gray)`,
    yml: `var(--ui-cpxc-x-gray)`,
    yaml: `var(--ui-cpxc-x-gray)`,
    css: `var(--ui-cpxc-x-purple)`,
    scss: `var(--ui-cpxc-x-purple)`,
    html: `var(--ui-cpxc-x-orange)`,
    py: `var(--ui-cpxc-x-teal)`,
    go: `var(--ui-cpxc-x-cyan)`,
    rs: `var(--ui-cpxc-x-orange)`,
    sql: `var(--ui-cpxc-x-pink)`,
    pdf: `var(--ui-cpxc-x-red)`,
    csv: `var(--ui-cpxc-x-green)`,
    xlsx: `var(--ui-cpxc-x-green)`,
  },
  f = (e) => {
    let t = /\.([a-z0-9]{1,5})$/i.exec(e.trim());
    return t ? t[1].toLowerCase() : ``;
  },
  re = ({ name: e }) => {
    let t = f(e),
      n = (t || `doc`).slice(0, 4).toUpperCase();
    return (0, r.jsxs)(`svg`, {
      className: `ui-cpxc__doc`,
      viewBox: `0 0 16 20`,
      "aria-hidden": `true`,
      children: [
        (0, r.jsx)(`path`, {
          className: `ui-cpxc__doc-page`,
          d: `M3 1.25h6.6l4.15 4.15V17.5a1.25 1.25 0 0 1-1.25 1.25H3A1.25 1.25 0 0 1 1.75 17.5v-15A1.25 1.25 0 0 1 3 1.25Z`,
        }),
        (0, r.jsx)(`path`, {
          className: `ui-cpxc__doc-fold`,
          d: `M9.6 1.25v3.2a.95.95 0 0 0 .95.95h3.2`,
        }),
        (0, r.jsx)(`text`, {
          className: `ui-cpxc__doc-ext`,
          x: `7.75`,
          y: `15.6`,
          textAnchor: `middle`,
          fontSize: n.length > 3 ? 3.6 : 4.4,
          style: { fill: ne[t] ?? `var(--ui-cpxc-x-gray)` },
          children: n,
        }),
      ],
    });
  },
  ie = ({ app: e }) =>
    (0, r.jsx)(`span`, {
      className: `ui-cpxc__app`,
      style: e.tile ? { background: e.tile } : void 0,
      children: e.icon
        ? (0, r.jsx)(`span`, {
            className: `ui-cpxc__app-icon`,
            "aria-hidden": `true`,
            children: e.icon,
          })
        : e.path
          ? (0, r.jsx)(`svg`, {
              viewBox: `0 0 24 24`,
              "aria-hidden": `true`,
              children: (0, r.jsx)(`path`, {
                d: e.path,
                fill: e.color ?? `currentColor`,
              }),
            })
          : (0, r.jsx)(`span`, {
              className: `ui-cpxc__app-letter`,
              "aria-hidden": `true`,
              style: e.color ? { color: e.color } : void 0,
              children: (e.name.trim()[0] ?? `?`).toUpperCase(),
            }),
    }),
  p = (e) =>
    Array.isArray(e.apps)
      ? e.apps.filter((e) => e && typeof e.name == `string` && e.name.trim())
      : [],
  ae = ({ apps: e, total: t }) => {
    let n = e.slice(0, 3),
      i = Math.max(0, Math.round(o(t) || e.length) - n.length);
    return (0, r.jsxs)(`span`, {
      className: `ui-cpxc__apps`,
      "aria-hidden": `true`,
      children: [
        n.map((e) => (0, r.jsx)(ie, { app: e }, e.name)),
        i > 0 &&
          (0, r.jsxs)(`span`, {
            className: `ui-cpxc__app-more`,
            children: [`+`, i > 999 ? `999` : i],
          }),
      ],
    });
  },
  m = 950,
  oe = (e) => (e <= 0 ? 0 : e >= 1 ? 1 : 1 - (1 - e) ** 3),
  h = 32,
  g = () =>
    typeof window < `u` &&
    !!window.matchMedia?.(`(prefers-reduced-motion: reduce)`).matches;
function _({
  entries: e,
  limit: t,
  threshold: s = 0.8,
  compacting: d = [],
  title: ne = `Context`,
  model: f,
  onCompact: _,
  rows: ce = 7,
  className: v,
}) {
  let y = (0, n.useId)(),
    b = Math.max(1, o(t)),
    x = Math.min(1, Math.max(0, o(s) || 0.8)),
    S = (Array.isArray(e) ? e : []).filter(
      (e, t, n) =>
        e &&
        typeof e.id == `string` &&
        e.id &&
        e.kind in i &&
        n.findIndex((t) => t?.id === e.id) === t,
    ),
    C = new Set(Array.isArray(d) ? d : []),
    w = (0, n.useRef)(new Map()),
    T = (0, n.useRef)(new Set()),
    E = (0, n.useRef)(new Map()),
    D = (0, n.useRef)(new Map()),
    O = (0, n.useRef)(!0);
  for (let e of S) {
    if (e.kind !== `summary` || T.current.has(e.id)) continue;
    T.current.add(e.id);
    let t = (e.replaces ?? []).map((e) => w.current.get(e)).filter((e) => !!e),
      n = t.reduce((e, t) => e + t.tokens, 0);
    (t.length && D.current.set(e.id, { before: n, count: t.length, ghosts: t }),
      t.length &&
        !O.current &&
        !g() &&
        E.current.set(e.id, { t0: performance.now(), from: n, ghosts: t }));
  }
  let [, k] = (0, n.useState)(0),
    [A, le] = (0, n.useState)(``);
  (0, n.useEffect)(() => {
    ((O.current = !1),
      (w.current = new Map(
        S.map((e) => [
          e.id,
          { id: e.id, kind: e.kind, label: e.label, tokens: o(e.tokens) },
        ]),
      )));
  });
  let j = E.current.size > 0;
  (0, n.useEffect)(() => {
    if (!j) return;
    let e = 0,
      t = () => {
        let n = performance.now();
        for (let [e, t] of E.current)
          if (n - t.t0 >= m) {
            E.current.delete(e);
            let t = D.current.get(e),
              n = S.find((t) => t.id === e);
            t &&
              n &&
              le(
                `Compacted ${t.count} ${t.count === 1 ? `entry` : `entries`}, ${a(t.before)} to ${a(o(n.tokens))} tokens`,
              );
          }
        (k((e) => e + 1), E.current.size && (e = requestAnimationFrame(t)));
      };
    return ((e = requestAnimationFrame(t)), () => cancelAnimationFrame(e));
  });
  let M = performance.now(),
    N = (e) => {
      let t = E.current.get(e);
      return t ? oe((M - t.t0) / m) : 1;
    },
    P = (e) => {
      let t = E.current.get(e.id);
      return t ? t.from + (o(e.tokens) - t.from) * N(e.id) : o(e.tokens);
    },
    F = S.reduce((e, t) => e + P(t), 0),
    ue = F / b,
    de = ue >= x,
    I = S.some((e) => C.has(e.id)),
    fe = S.filter((e) => C.has(e.id)).length,
    [pe, L] = (0, n.useState)(null),
    [R, z] = (0, n.useState)(null),
    [B, V] = (0, n.useState)(null),
    H = pe ?? B,
    [U, W] = (0, n.useState)(null),
    me = (0, n.useRef)(null);
  (0, n.useEffect)(() => {
    if (!U) return;
    let e = (e) => {
      G.current.get(U)?.contains(e.target) || W(null);
    };
    return (
      document.addEventListener(`pointerdown`, e),
      () => document.removeEventListener(`pointerdown`, e)
    );
  }, [U]);
  let he = R && S.some((e) => e.id === R) ? R : (S[S.length - 1]?.id ?? null),
    G = (0, n.useRef)(new Map()),
    ge = (e, t) => {
      let n = (e) => {
        let t = S[Math.max(0, Math.min(S.length - 1, e))];
        t && (z(t.id), G.current.get(t.id)?.focus());
      };
      if (e.key === `ArrowDown`) n(t + 1);
      else if (e.key === `ArrowUp`) n(t - 1);
      else if (e.key === `Home`) n(0);
      else if (e.key === `End`) n(S.length - 1);
      else if (e.key === `Escape` && (B || U)) (V(null), W(null));
      else if ((e.key === `Enter` || e.key === ` `) && X(S[t]))
        W((e) => (e === S[t].id ? null : S[t].id));
      else return;
      e.preventDefault();
    },
    K = (0, n.useRef)(null),
    q = (0, n.useRef)(!0),
    _e = S[S.length - 1]?.id;
  ((0, n.useLayoutEffect)(() => {
    let e = K.current;
    e &&
      q.current &&
      !Z &&
      e.scrollTo({
        top: e.scrollHeight,
        behavior: O.current || g() ? `auto` : `smooth`,
      });
  }, [_e]),
    (0, n.useEffect)(() => {
      let e = K.current;
      I &&
        e &&
        !Z &&
        ((q.current = !0),
        e.scrollTo({ top: 0, behavior: g() ? `auto` : `smooth` }));
    }, [I]));
  let J = (e) => i[e.kind],
    Y = (e, t = ``) =>
      e === `user`
        ? (0, r.jsx)(`span`, {
            className: `ui-cpxc__icon`,
            "data-person": ``,
            children: (0, r.jsx)(u, { cells: l }),
          })
        : e === `assistant`
          ? (0, r.jsx)(`span`, {
              className: `ui-cpxc__icon`,
              children: (0, r.jsx)(u, { cells: c }),
            })
          : e === `file`
            ? (0, r.jsx)(`span`, {
                className: `ui-cpxc__icon`,
                children: (0, r.jsx)(re, { name: t }),
              })
            : (0, r.jsx)(`span`, {
                className: `ui-cpxc__icon`,
                children: (0, r.jsx)(ee, {
                  name:
                    e === `system`
                      ? `settings`
                      : e === `tools`
                        ? `wrench`
                        : e === `summary`
                          ? `layers`
                          : te(t),
                }),
              }),
    X = (e) =>
      !!e &&
      (p(e).length > 0 || (e.kind === `summary` && !E.current.has(e.id))),
    Z = U ?? (H && X(S.find((e) => e.id === H)) ? H : null),
    Q = Z ? S.find((e) => e.id === Z) : void 0,
    $ = Q ? Z : null,
    ve = (0, n.useRef)(null);
  return (
    (0, n.useLayoutEffect)(() => {
      let e = ve.current,
        t = $ ? G.current.get($) : null,
        n = me.current;
      if (!e || !t || !n) return;
      let r = t.getBoundingClientRect(),
        i = n.getBoundingClientRect();
      e.style.top = `${r.bottom - i.top + 2}px`;
    }),
    (0, r.jsxs)(`section`, {
      ref: me,
      className: [`ui-cpxc`, v].filter(Boolean).join(` `),
      "aria-labelledby": y,
      style: { "--ui-cpxc-rows": Math.max(1, Math.round(o(ce)) || 7) },
      children: [
        (0, r.jsxs)(`header`, {
          className: `ui-cpxc__bar`,
          children: [
            (0, r.jsx)(`span`, {
              className: `ui-cpxc__title`,
              id: y,
              dir: `auto`,
              children: ne || `Context`,
            }),
            f &&
              (0, r.jsx)(`span`, {
                className: `ui-cpxc__model`,
                dir: `auto`,
                children: f,
              }),
            (0, r.jsxs)(`span`, {
              className: `ui-cpxc__state`,
              children: [
                I
                  ? (0, r.jsxs)(
                      `span`,
                      {
                        className: `ui-cpxc__badge`,
                        "data-tone": `busy`,
                        children: [
                          (0, r.jsx)(u, { cells: c, busy: !0 }),
                          `Compacting `,
                          fe,
                        ],
                      },
                      `busy`,
                    )
                  : de
                    ? (0, r.jsx)(
                        `span`,
                        {
                          className: `ui-cpxc__badge`,
                          "data-tone": `warn`,
                          children: `Near the limit`,
                        },
                        `warn`,
                      )
                    : null,
                (0, r.jsxs)(`span`, {
                  className: `ui-cpxc__pct`,
                  "data-over": de ? `` : void 0,
                  children: [Math.min(999, Math.round(ue * 100)), `%`],
                }),
              ],
            }),
          ],
        }),
        (0, r.jsxs)(`div`, {
          className: `ui-cpxc__meter`,
          role: `meter`,
          "aria-label": `Context used`,
          "aria-valuemin": 0,
          "aria-valuemax": b,
          "aria-valuenow": Math.round(Math.min(F, b)),
          "aria-valuetext": `${a(F)} of ${a(b)} tokens`,
          children: [
            (0, r.jsx)(`div`, {
              className: `ui-cpxc__track`,
              onMouseLeave: () => L(null),
              children: S.map((e) =>
                (0, r.jsx)(
                  `span`,
                  {
                    className: `ui-cpxc__slice`,
                    "data-going": C.has(e.id) ? `` : void 0,
                    "data-fold": E.current.has(e.id) ? `` : void 0,
                    "data-dim": H && H !== e.id ? `` : void 0,
                    "data-on": H === e.id ? `` : void 0,
                    onMouseEnter: () => L(e.id),
                    style: {
                      "--ui-cpxc-c": J(e).color,
                      width: `${Math.min(100, (P(e) / b) * 100)}%`,
                    },
                  },
                  e.id,
                ),
              ),
            }),
            (0, r.jsx)(`span`, {
              className: `ui-cpxc__mark-line`,
              style: { left: `${x * 100}%` },
              "aria-hidden": `true`,
            }),
          ],
        }),
        (0, r.jsxs)(`div`, {
          className: `ui-cpxc__meta`,
          children: [
            (0, r.jsxs)(`span`, {
              children: [(0, r.jsx)(`b`, { children: a(F) }), ` of `, a(b)],
            }),
            (0, r.jsx)(`span`, {
              className: `ui-cpxc__meta-end`,
              children:
                F >= b ? `Full` : `${a(b - F)} left · compacts at ${a(b * x)}`,
            }),
          ],
        }),
        (0, r.jsxs)(`ul`, {
          ref: K,
          className: `ui-cpxc__list`,
          "aria-label": `Entries in the context`,
          onScroll: (e) => {
            let t = e.currentTarget;
            I ||
              j ||
              (q.current = t.scrollHeight - t.scrollTop - t.clientHeight < h);
          },
          onMouseLeave: () => L(null),
          children: [
            S.length === 0 &&
              (0, r.jsx)(`li`, {
                className: `ui-cpxc__empty`,
                children: `Nothing in the context yet`,
              }),
            S.map((e, t) => {
              let n = E.current.get(e.id),
                s = N(e.id),
                c =
                  e.kind === `summary`
                    ? {
                        before: o(e.before) || D.current.get(e.id)?.before || 0,
                        count:
                          o(e.count) ||
                          D.current.get(e.id)?.count ||
                          e.replaces?.length ||
                          0,
                      }
                    : null,
                l = (e.label ?? ``).trim() || J(e).name;
              return (0, r.jsxs)(
                `li`,
                {
                  ref: (t) => {
                    t ? G.current.set(e.id, t) : G.current.delete(e.id);
                  },
                  className: `ui-cpxc__row`,
                  "data-kind": e.kind,
                  "data-going": C.has(e.id) ? `` : void 0,
                  "data-on": H === e.id ? `` : void 0,
                  "data-fold": n ? `` : void 0,
                  tabIndex: e.id === he ? 0 : -1,
                  "aria-label": `${J(e).name}, ${l}, ${a(o(e.tokens))} tokens${c && c.before ? `, was ${a(c.before)}` : ``}${C.has(e.id) ? `, being compacted` : ``}`,
                  style: { "--ui-cpxc-c": J(e).color },
                  onMouseEnter: () => L(e.id),
                  onFocus: (t) => {
                    (z(e.id),
                      t.currentTarget.matches(`:focus-visible`) && V(e.id));
                  },
                  onBlur: () => V(null),
                  onKeyDown: (e) => ge(e, t),
                  onClick: () => X(e) && W((t) => (t === e.id ? null : e.id)),
                  "data-card": X(e) ? `` : void 0,
                  "aria-expanded": X(e) ? Z === e.id : void 0,
                  children: [
                    (0, r.jsxs)(`span`, {
                      className: `ui-cpxc__line`,
                      children: [
                        Y(e.kind, l),
                        (0, r.jsx)(`span`, {
                          className: `ui-cpxc__label`,
                          dir: `auto`,
                          title: X(e) ? void 0 : l,
                          children: l,
                        }),
                        p(e).length > 0 &&
                          (0, r.jsx)(ae, { apps: p(e), total: e.total }),
                        c &&
                          c.before > 0 &&
                          (0, r.jsxs)(`span`, {
                            className: `ui-cpxc__was`,
                            children: [
                              c.count,
                              ` `,
                              c.count === 1 ? `entry` : `entries`,
                              ` · `,
                              (0, r.jsx)(`s`, { children: a(c.before) }),
                            ],
                          }),
                        (0, r.jsx)(`span`, {
                          className: `ui-cpxc__tokens`,
                          children: a(
                            e.kind === `summary` ? P(e) : o(e.tokens),
                          ),
                        }),
                      ],
                    }),
                    n &&
                      (0, r.jsx)(`span`, {
                        className: `ui-cpxc__ghosts`,
                        style: { height: n.ghosts.length * h * (1 - s) },
                        "aria-hidden": `true`,
                        children: n.ghosts.map((e, t) =>
                          (0, r.jsxs)(
                            `span`,
                            {
                              className: `ui-cpxc__ghost`,
                              style: {
                                "--ui-cpxc-c": i[e.kind].color,
                                opacity: Math.max(0, 1 - s * 1.3),
                                transform: `translateY(${-(t + 1) * h * s}px)`,
                              },
                              children: [
                                Y(e.kind, e.label),
                                (0, r.jsx)(`span`, {
                                  className: `ui-cpxc__label`,
                                  dir: `auto`,
                                  children: e.label || i[e.kind].name,
                                }),
                                (0, r.jsx)(`span`, {
                                  className: `ui-cpxc__tokens`,
                                  children: a(e.tokens),
                                }),
                              ],
                            },
                            e.id,
                          ),
                        ),
                      }),
                  ],
                },
                e.id,
              );
            }),
          ],
        }),
        _ &&
          (0, r.jsxs)(`footer`, {
            className: `ui-cpxc__foot`,
            children: [
              (0, r.jsx)(`span`, {
                className: `ui-cpxc__legend`,
                "aria-hidden": `true`,
                children: [`user`, `assistant`, `tool`, `file`, `summary`].map(
                  (e) =>
                    (0, r.jsxs)(
                      `span`,
                      {
                        className: `ui-cpxc__key`,
                        style: { "--ui-cpxc-c": i[e].color },
                        children: [
                          (0, r.jsx)(`span`, { className: `ui-cpxc__swatch` }),
                          e === `assistant`
                            ? `Agent`
                            : e === `tool`
                              ? `Tools`
                              : e === `file`
                                ? `Files`
                                : i[e].name,
                        ],
                      },
                      e,
                    ),
                ),
              }),
              (0, r.jsx)(`button`, {
                type: `button`,
                className: `ui-cpxc__btn`,
                onClick: _,
                disabled: I,
                children: `Compact now`,
              }),
            ],
          }),
        $ &&
          Q &&
          (0, r.jsx)(
            `div`,
            {
              ref: ve,
              className: `ui-cpxc__card`,
              role: `tooltip`,
              style: { "--ui-cpxc-c": J(Q).color },
              children:
                Q.kind === `summary`
                  ? (() => {
                      let e = D.current.get(Q.id),
                        t = o(Q.before) || e?.before || 0,
                        n = o(Q.count) || e?.count || Q.replaces?.length || 0,
                        s = e?.ghosts ?? [];
                      return (0, r.jsxs)(r.Fragment, {
                        children: [
                          (0, r.jsxs)(`span`, {
                            className: `ui-cpxc__card-head`,
                            children: [
                              (0, r.jsx)(`span`, {
                                className: `ui-cpxc__card-title`,
                                dir: `auto`,
                                children: n
                                  ? `${n} ${n === 1 ? `entry` : `entries`} in one summary`
                                  : `Summary`,
                              }),
                              t > 0 &&
                                (0, r.jsxs)(`span`, {
                                  className: `ui-cpxc__card-meta`,
                                  children: [a(t), ` → `, a(o(Q.tokens))],
                                }),
                            ],
                          }),
                          s.length > 0 &&
                            (0, r.jsx)(`ul`, {
                              className: `ui-cpxc__card-list`,
                              children: s
                                .slice(0, 8)
                                .map((e) =>
                                  (0, r.jsxs)(
                                    `li`,
                                    {
                                      style: { "--ui-cpxc-c": i[e.kind].color },
                                      children: [
                                        Y(e.kind, e.label),
                                        (0, r.jsx)(`span`, {
                                          className: `ui-cpxc__card-name`,
                                          dir: `auto`,
                                          children: e.label || i[e.kind].name,
                                        }),
                                        (0, r.jsx)(`span`, {
                                          className: `ui-cpxc__card-num`,
                                          children: a(e.tokens),
                                        }),
                                      ],
                                    },
                                    e.id,
                                  ),
                                ),
                            }),
                          s.length > 8 &&
                            (0, r.jsxs)(`span`, {
                              className: `ui-cpxc__card-more`,
                              children: [`and `, s.length - 8, ` more`],
                            }),
                        ],
                      });
                    })()
                  : (() => {
                      let e = p(Q),
                        t = Math.max(e.length, Math.round(o(Q.total)) || 0);
                      return (0, r.jsxs)(r.Fragment, {
                        children: [
                          (0, r.jsxs)(`span`, {
                            className: `ui-cpxc__card-head`,
                            children: [
                              (0, r.jsx)(`span`, {
                                className: `ui-cpxc__card-title`,
                                dir: `auto`,
                                children: (Q.label ?? ``).trim() || J(Q).name,
                              }),
                              (0, r.jsxs)(`span`, {
                                className: `ui-cpxc__card-meta`,
                                children: [a(o(Q.tokens)), ` tokens`],
                              }),
                            ],
                          }),
                          (0, r.jsx)(`ul`, {
                            className: `ui-cpxc__card-apps`,
                            children: e
                              .slice(0, 24)
                              .map((e) =>
                                (0, r.jsxs)(
                                  `li`,
                                  {
                                    children: [
                                      (0, r.jsx)(ie, { app: e }),
                                      (0, r.jsx)(`span`, {
                                        className: `ui-cpxc__card-name`,
                                        dir: `auto`,
                                        children: e.name,
                                      }),
                                    ],
                                  },
                                  e.name,
                                ),
                              ),
                          }),
                          t > Math.min(e.length, 24) &&
                            (0, r.jsxs)(`span`, {
                              className: `ui-cpxc__card-more`,
                              children: [
                                `and `,
                                t - Math.min(e.length, 24),
                                ` more`,
                              ],
                            }),
                        ],
                      });
                    })(),
            },
            $,
          ),
        (0, r.jsx)(`span`, {
          className: `ui-cpxc__sr`,
          role: `status`,
          "aria-live": `polite`,
          children: A,
        }),
      ],
    })
  );
}
var se = "",
  ce = {
    terminal: (0, r.jsxs)(r.Fragment, {
      children: [
        (0, r.jsx)(`path`, {
          d: `M7.5 7.5L8.72654 8.55719C9.24218 9.00163 9.5 9.22386 9.5 9.5C9.5 9.77614 9.24218 9.99836 8.72654 10.4428L7.5 11.5`,
        }),
        (0, r.jsx)(`path`, { d: `M11.5 12.5H15.5` }),
        (0, r.jsx)(`path`, {
          d: `M12 21C15.7497 21 17.6246 21 18.9389 20.0451C19.3634 19.7367 19.7367 19.3634 20.0451 18.9389C21 17.6246 21 15.7497 21 12C21 8.25027 21 6.3754 20.0451 5.06107C19.7367 4.6366 19.3634 4.26331 18.9389 3.95491C17.6246 3 15.7497 3 12 3C8.25027 3 6.3754 3 5.06107 3.95491C4.6366 4.26331 4.26331 4.6366 3.95491 5.06107C3 6.3754 3 8.25027 3 12C3 15.7497 3 17.6246 3.95491 18.9389C4.26331 19.3634 4.6366 19.7367 5.06107 20.0451C6.3754 21 8.25027 21 12 21Z`,
        }),
      ],
    }),
    folder: (0, r.jsx)(r.Fragment, {
      children: (0, r.jsx)(`path`, {
        d: `M8 7H16.75C18.8567 7 19.91 7 20.6667 7.50559C20.9943 7.72447 21.2755 8.00572 21.4944 8.33329C22 9.08996 22 10.1433 22 12.25C22 15.7612 22 17.5167 21.1573 18.7779C20.7926 19.3238 20.3238 19.7926 19.7779 20.1573C18.5167 21 16.7612 21 13.25 21H12C7.28595 21 4.92893 21 3.46447 19.5355C2 18.0711 2 15.714 2 11V7.94427C2 6.1278 2 5.21956 2.38032 4.53806C2.65142 4.05227 3.05227 3.65142 3.53806 3.38032C4.21956 3 5.1278 3 6.94427 3C8.10802 3 8.6899 3 9.19926 3.19101C10.3622 3.62712 10.8418 4.68358 11.3666 5.73313L12 7`,
      }),
    }),
    code: (0, r.jsxs)(r.Fragment, {
      children: [
        (0, r.jsx)(`path`, {
          d: `M17 8L18.8398 9.85008C19.6133 10.6279 20 11.0168 20 11.5C20 11.9832 19.6133 12.3721 18.8398 13.1499L17 15`,
        }),
        (0, r.jsx)(`path`, {
          d: `M7 8L5.16019 9.85008C4.38673 10.6279 4 11.0168 4 11.5C4 11.9832 4.38673 12.3721 5.16019 13.1499L7 15`,
        }),
        (0, r.jsx)(`path`, { d: `M14.5 4L9.5 20` }),
      ],
    }),
    test: (0, r.jsxs)(r.Fragment, {
      children: [
        (0, r.jsx)(`path`, { d: `M8 2H16` }),
        (0, r.jsx)(`path`, {
          d: `M16.2187 13.0044L15.9921 13.6151C15.5219 14.65 14.1115 15.7439 11.7609 14.3182C10.2471 13.4001 8.93663 12.6631 7.9997 13.16L7.21891 13.5412`,
        }),
        (0, r.jsx)(`path`, {
          d: `M14.5323 2V8.56602C14.5323 9.27829 14.5323 9.63442 14.6304 9.97222C14.7285 10.31 14.9197 10.612 15.3021 11.216L17.2861 14.35C19.4275 17.7326 20.4982 19.4238 19.7751 20.7119C19.0519 22 17.0317 22 12.9914 22H11.0086C6.96825 22 4.94807 22 4.22495 20.7119C3.50182 19.4238 4.57251 17.7326 6.71389 14.35L8.69792 11.216C9.08029 10.612 9.27148 10.31 9.36961 9.97222C9.46773 9.63442 9.46773 9.27829 9.46773 8.56602V2`,
        }),
        (0, r.jsx)(`path`, {
          d: `M15.125 19H15M15.25 19C15.25 19.1381 15.1381 19.25 15 19.25C14.8619 19.25 14.75 19.1381 14.75 19C14.75 18.8619 14.8619 18.75 15 18.75C15.1381 18.75 15.25 18.8619 15.25 19Z`,
        }),
        (0, r.jsx)(`path`, {
          d: `M10.125 17H10M10.25 17C10.25 17.1381 10.1381 17.25 10 17.25C9.86193 17.25 9.75 17.1381 9.75 17C9.75 16.8619 9.86193 16.75 10 16.75C10.1381 16.75 10.25 16.8619 10.25 17Z`,
        }),
      ],
    }),
    globe: (0, r.jsxs)(r.Fragment, {
      children: [
        (0, r.jsx)(`circle`, { cx: `12`, cy: `12`, r: `10` }),
        (0, r.jsx)(`path`, {
          d: `M8 12C8 18 12 22 12 22C12 22 16 18 16 12C16 6 12 2 12 2C12 2 8 6 8 12Z`,
        }),
        (0, r.jsx)(`path`, { d: `M21 15H3` }),
        (0, r.jsx)(`path`, { d: `M21 9H3` }),
      ],
    }),
    db: (0, r.jsxs)(r.Fragment, {
      children: [
        (0, r.jsx)(`path`, {
          d: `M3 12C3 7.75736 3 5.63604 4.31802 4.31802C5.63604 3 7.75736 3 12 3C16.2426 3 18.364 3 19.682 4.31802C21 5.63604 21 7.75736 21 12C21 16.2426 21 18.364 19.682 19.682C18.364 21 16.2426 21 12 21C7.75736 21 5.63604 21 4.31802 19.682C3 18.364 3 16.2426 3 12Z`,
        }),
        (0, r.jsx)(`path`, { d: `M3 12H21` }),
        (0, r.jsx)(`path`, { d: `M11 7.5L17 7.5` }),
        (0, r.jsx)(`path`, {
          d: `M7.125 7.5H7M7.25 7.5C7.25 7.63807 7.13807 7.75 7 7.75C6.86193 7.75 6.75 7.63807 6.75 7.5C6.75 7.36193 6.86193 7.25 7 7.25C7.13807 7.25 7.25 7.36193 7.25 7.5Z`,
        }),
        (0, r.jsx)(`path`, { d: `M11 16.5L17 16.5` }),
        (0, r.jsx)(`path`, {
          d: `M7.125 16.5H7M7.25 16.5C7.25 16.6381 7.13807 16.75 7 16.75C6.86193 16.75 6.75 16.6381 6.75 16.5C6.75 16.3619 6.86193 16.25 7 16.25C7.13807 16.25 7.25 16.3619 7.25 16.5Z`,
        }),
      ],
    }),
    book: (0, r.jsxs)(r.Fragment, {
      children: [
        (0, r.jsx)(`path`, {
          d: `M7.99978 3.5H6.60021C4.43183 3.5 3.34764 3.5 2.67399 4.17362C2.00034 4.84724 2.00029 5.93144 2.00021 8.09982L2 13.3998C1.99992 15.5684 1.99987 16.6526 2.67353 17.3263C3.34719 18 4.43146 18 6.6 18H8.95042C10.4329 18 11.7092 19.0464 11.9999 20.5V5.5C11.0556 4.24097 9.99989 3.5 7.99978 3.5Z`,
        }),
        (0, r.jsx)(`path`, {
          d: `M16.0001 3.5H17.3997C19.5681 3.5 20.6523 3.5 21.3259 4.17362C21.9996 4.84724 21.9996 5.93144 21.9997 8.09982L21.9999 13.3998C22 15.5684 22 16.6526 21.3264 17.3263C20.6527 18 19.5684 18 17.3999 18H15.0495C13.567 18 12.2907 19.0464 12 20.5V5.5C12.9443 4.24097 14 3.5 16.0001 3.5Z`,
        }),
      ],
    }),
  },
  v = (e) =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `none`,
      stroke: `currentColor`,
      strokeWidth: `1.6`,
      strokeLinecap: `round`,
      strokeLinejoin: `round`,
      children: ce[e],
    }),
  y = (0, r.jsxs)(`svg`, {
    viewBox: `0 0 24 24`,
    "aria-hidden": `true`,
    children: [
      (0, r.jsx)(`path`, {
        fill: `#E01E5A`,
        d: `M5.04 15.17a2.53 2.53 0 0 1-2.52 2.52A2.53 2.53 0 0 1 0 15.17a2.53 2.53 0 0 1 2.52-2.53h2.52zm1.27 0a2.53 2.53 0 0 1 2.53-2.53 2.53 2.53 0 0 1 2.52 2.53v6.31A2.53 2.53 0 0 1 8.84 24a2.53 2.53 0 0 1-2.53-2.52z`,
      }),
      (0, r.jsx)(`path`, {
        fill: `#36C5F0`,
        d: `M8.84 5.04a2.53 2.53 0 0 1-2.53-2.52A2.53 2.53 0 0 1 8.84 0a2.53 2.53 0 0 1 2.52 2.52v2.52zm0 1.27a2.53 2.53 0 0 1 2.52 2.53 2.53 2.53 0 0 1-2.52 2.52H2.52A2.53 2.53 0 0 1 0 8.84a2.53 2.53 0 0 1 2.52-2.53z`,
      }),
      (0, r.jsx)(`path`, {
        fill: `#2EB67D`,
        d: `M18.96 8.84a2.53 2.53 0 0 1 2.52-2.53A2.53 2.53 0 0 1 24 8.84a2.53 2.53 0 0 1-2.52 2.52h-2.52zm-1.27 0a2.53 2.53 0 0 1-2.53 2.52 2.53 2.53 0 0 1-2.52-2.52V2.52A2.53 2.53 0 0 1 15.16 0a2.53 2.53 0 0 1 2.53 2.52z`,
      }),
      (0, r.jsx)(`path`, {
        fill: `#ECB22E`,
        d: `M15.16 18.96a2.53 2.53 0 0 1 2.53 2.52A2.53 2.53 0 0 1 15.16 24a2.53 2.53 0 0 1-2.52-2.52v-2.52zm0-1.27a2.53 2.53 0 0 1-2.52-2.53 2.53 2.53 0 0 1 2.52-2.52h6.32A2.53 2.53 0 0 1 24 15.16a2.53 2.53 0 0 1-2.52 2.53z`,
      }),
    ],
  }),
  b = (0, r.jsxs)(`svg`, {
    viewBox: `0 0 38 57`,
    "aria-hidden": `true`,
    children: [
      (0, r.jsx)(`path`, {
        d: `M19 28.5a9.5 9.5 0 1 1 19 0 9.5 9.5 0 0 1-19 0Z`,
        fill: `#1ABCFE`,
      }),
      (0, r.jsx)(`path`, {
        d: `M0 47.5A9.5 9.5 0 0 1 9.5 38H19v9.5a9.5 9.5 0 1 1-19 0Z`,
        fill: `#0ACF83`,
      }),
      (0, r.jsx)(`path`, {
        d: `M19 0v19h9.5a9.5 9.5 0 1 0 0-19H19Z`,
        fill: `#FF7262`,
      }),
      (0, r.jsx)(`path`, {
        d: `M0 9.5A9.5 9.5 0 0 0 9.5 19H19V0H9.5A9.5 9.5 0 0 0 0 9.5Z`,
        fill: `#F24E1E`,
      }),
      (0, r.jsx)(`path`, {
        d: `M0 28.5A9.5 9.5 0 0 0 9.5 38H19V19H9.5A9.5 9.5 0 0 0 0 28.5Z`,
        fill: `#A259FF`,
      }),
    ],
  }),
  x = [
    { id: `sys`, kind: `system`, label: `System prompt`, tokens: 3200 },
    {
      id: `tools`,
      kind: `tools`,
      label: `14 tools`,
      tokens: 9800,
      apps: [
        {
          name: `GitHub`,
          path: `M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12`,
        },
        {
          name: `Linear`,
          path: `M2.886 4.18A11.982 11.982 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556c-.524.33-1.075.62-1.65.866L.951 7.277c.247-.575.537-1.126.866-1.65ZM.322 9.163l14.515 14.515c-.71.172-1.443.282-2.195.322L0 11.358a12 12 0 0 1 .322-2.195Zm-.17 4.862 9.823 9.824a12.02 12.02 0 0 1-9.824-9.824Z`,
          color: `#5E6AD2`,
        },
        {
          name: `Vercel`,
          path: `m12 1.608 12 20.784H0Z`,
          color: `#000000`,
          tile: `#ffffff`,
        },
        { name: `Terminal`, icon: v(`terminal`) },
        { name: `File system`, icon: v(`folder`) },
        { name: `Code search`, icon: v(`code`) },
        { name: `Test runner`, icon: v(`test`) },
        { name: `Browser`, icon: v(`globe`) },
        { name: `Postgres`, icon: v(`db`) },
        {
          name: `Stripe`,
          path: `M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.594-7.305h.003z`,
          color: `#635BFF`,
        },
        { name: `Slack`, icon: y },
        {
          name: `Notion`,
          path: `M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z`,
        },
        { name: `Figma`, icon: b },
        { name: `Docs search`, icon: v(`book`) },
      ],
      total: 14,
    },
  ],
  S = [
    {
      id: `u1`,
      kind: `user`,
      label: `The cart total is off by a cent – can you fix it?`,
      tokens: 400,
    },
    {
      id: `a1`,
      kind: `assistant`,
      label: `Looking at how the cart adds up`,
      tokens: 600,
    },
    { id: `t1`, kind: `tool`, label: `search_code · cart total`, tokens: 6200 },
    { id: `f1`, kind: `file`, label: `src/cart/cart.ts`, tokens: 18400 },
    { id: `t2`, kind: `tool`, label: `read_file · pricing.ts`, tokens: 14100 },
    {
      id: `a2`,
      kind: `assistant`,
      label: `Rounding happens per line, not on the total`,
      tokens: 1200,
    },
    { id: `f2`, kind: `file`, label: `src/cart/cart.test.ts`, tokens: 22600 },
    {
      id: `t3`,
      kind: `tool`,
      label: `run_tests · 48 tests, 2 failed`,
      tokens: 26300,
    },
    {
      id: `a3`,
      kind: `assistant`,
      label: `Both failures are on the discount path`,
      tokens: 900,
    },
    { id: `f3`, kind: `file`, label: `src/cart/discounts.ts`, tokens: 19800 },
    { id: `t4`, kind: `tool`, label: `edit_file · cart.ts`, tokens: 8700 },
    {
      id: `t5`,
      kind: `tool`,
      label: `run_tests · 48 tests passed`,
      tokens: 27400,
    },
    {
      id: `a4`,
      kind: `assistant`,
      label: `All 48 pass – rounding moved to the total`,
      tokens: 1100,
    },
  ],
  C = [
    {
      id: `u2`,
      kind: `user`,
      label: `Nice. Round the tax line the same way?`,
      tokens: 300,
    },
    {
      id: `a5`,
      kind: `assistant`,
      label: `On it – the tax sits in its own file`,
      tokens: 700,
    },
    { id: `f4`, kind: `file`, label: `src/cart/tax.ts`, tokens: 12200 },
  ],
  w = 2e5,
  T = 0.8,
  E = 620,
  D = 1700,
  O = 3600,
  k = () =>
    typeof window < `u` &&
    !!window.matchMedia?.(`(prefers-reduced-motion: reduce)`).matches,
  A = (e) => e.reduce((e, t) => e + t.tokens, 0),
  le = 0,
  j = (e, t) => {
    let n = e.filter((e) => t.includes(e.id)),
      r = e.findIndex((e) => t.includes(e.id)),
      i = {
        id: `sum${++le}`,
        kind: `summary`,
        label: `Summary – bug found and fixed, all tests pass`,
        tokens: Math.round(Math.max(1200, A(n) * 0.03)),
        replaces: t,
      };
    return [
      ...e.slice(0, r).filter((e) => !t.includes(e.id)),
      i,
      ...e.slice(r).filter((e) => !t.includes(e.id)),
    ];
  },
  M = (e) =>
    e
      .filter((e) => e.kind !== `system` && e.kind !== `tools`)
      .slice(0, -2)
      .map((e) => e.id);
function N() {
  let [e, t] = (0, n.useState)(() =>
      k() ? j([...x, ...S], M([...x, ...S])).concat(C) : x,
    ),
    [i, a] = (0, n.useState)([]),
    [o, s] = (0, n.useState)(!1),
    c = (0, n.useRef)(0),
    l = () => {
      let n = M(e);
      n.length < 2 ||
        i.length ||
        (a(n),
        window.setTimeout(() => {
          (t((e) => j(e, n)), a([]));
        }, D));
    };
  return (
    (0, n.useEffect)(() => {
      if (o || k() || i.length) return;
      let n = c.current,
        r = window.setTimeout(
          () => {
            if (A(e) >= w * T) return l();
            let r = n < S.length ? S[n] : C[n - S.length];
            if (!r) {
              ((c.current = 0), t(x));
              return;
            }
            ((c.current = n + 1), t((e) => [...e, r]));
          },
          c.current >= S.length + C.length ? O : c.current === 0 ? 900 : E,
        );
      return () => window.clearTimeout(r);
    }, [e, o, i]),
    (0, r.jsx)(`div`, {
      className: `cpx-demo`,
      onFocus: (e) =>
        s(
          e.target instanceof HTMLElement && e.target.matches(`:focus-visible`),
        ),
      onBlur: (e) => {
        e.currentTarget.contains(e.relatedTarget) || s(!1);
      },
      children: (0, r.jsx)(_, {
        title: `Fix the cart total`,
        model: `Claude Sonnet`,
        entries: e,
        limit: w,
        threshold: T,
        compacting: i,
        onCompact: l,
      }),
    })
  );
}
export const ContextCompactionDemo = N;
export default ContextCompactionDemo;
