// @ts-nocheck
"use client";
// Reconstructed from the public affectUI demo bundle for agent-router.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

const n = React,
  r = JSXRuntime,
  i = {
    active: `Working`,
    idle: `Idle`,
    waiting: `Needs you`,
    paused: `Paused`,
    done: `Done`,
    failed: `Failed`,
  },
  a = {
    new: { label: `New`, icon: `idle` },
    routing: { label: `Routing`, icon: `active` },
    routed: { label: `Routed`, icon: `done` },
    escalated: { label: `Needs you`, icon: `waiting` },
    done: { label: `Done`, icon: `done` },
  },
  o = (e) =>
    (typeof e.name == `string` && e.name.trim()) ||
    (e.human ? `Person` : `Agent`),
  s = (e) =>
    Math.round(Math.min(1, Math.max(0, Number.isFinite(e) ? e : 0)) * 100),
  c = (e) => typeof e == `number` && Number.isFinite(e),
  l = () =>
    typeof window < `u` &&
    window.matchMedia(`(prefers-reduced-motion: reduce)`).matches,
  u = [0, 120, 240, 120, 240, 360, 240, 360, 480],
  d = [1, 1, 1, 1, 1, 1, 1, 1, 1],
  f = (e) => {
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
  },
  p = [
    `rgba(166, 81, 240, 0.85)`,
    `rgba(20, 179, 240, 0.85)`,
    `rgba(95, 200, 138, 0.9)`,
    `rgba(238, 62, 158, 0.8)`,
    `rgba(94, 106, 210, 0.85)`,
    `rgba(20, 160, 150, 0.85)`,
  ],
  m = 520,
  h = ({ status: e }) =>
    e === `active`
      ? (0, r.jsxs)(`svg`, {
          className: `ui-artrc__spin`,
          width: `12`,
          height: `12`,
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
              strokeWidth: `2.5`,
            }),
            (0, r.jsx)(`path`, {
              d: `M12 3.5A8.5 8.5 0 0 1 20.5 12`,
              stroke: `currentColor`,
              strokeLinecap: `round`,
              strokeWidth: `2.5`,
            }),
          ],
        })
      : e === `done`
        ? (0, r.jsx)(`svg`, {
            width: `12`,
            height: `12`,
            viewBox: `0 0 24 24`,
            fill: `none`,
            "aria-hidden": `true`,
            children: (0, r.jsx)(`path`, {
              d: `M5 14L8.5 17.5L19 6.5`,
              stroke: `currentColor`,
              strokeLinecap: `round`,
              strokeLinejoin: `round`,
              strokeWidth: `2.4`,
            }),
          })
        : e === `failed`
          ? (0, r.jsxs)(`svg`, {
              width: `12`,
              height: `12`,
              viewBox: `0 0 24 24`,
              fill: `none`,
              "aria-hidden": `true`,
              children: [
                (0, r.jsx)(`path`, {
                  d: `M13.9248 21H10.0752C5.44476 21 3.12955 21 2.27636 19.4939C1.42317 17.9879 2.60736 15.9914 4.97574 11.9985L6.90057 8.75333C9.17559 4.91778 10.3131 3 12 3C13.6869 3 14.8244 4.91777 17.0994 8.75332L19.0243 11.9985C21.3926 15.9914 22.5768 17.9879 21.7236 19.4939C20.8704 21 18.5552 21 13.9248 21Z`,
                  stroke: `currentColor`,
                  strokeLinecap: `round`,
                  strokeLinejoin: `round`,
                  strokeWidth: `2`,
                }),
                (0, r.jsx)(`path`, {
                  d: `M12 9V13`,
                  stroke: `currentColor`,
                  strokeLinecap: `round`,
                  strokeLinejoin: `round`,
                  strokeWidth: `2.2`,
                }),
                (0, r.jsx)(`path`, {
                  d: `M12 16.8V17`,
                  stroke: `currentColor`,
                  strokeLinecap: `round`,
                  strokeLinejoin: `round`,
                  strokeWidth: `2.6`,
                }),
              ],
            })
          : e === `paused`
            ? (0, r.jsx)(`svg`, {
                width: `12`,
                height: `12`,
                viewBox: `0 0 24 24`,
                fill: `none`,
                "aria-hidden": `true`,
                children: (0, r.jsx)(`path`, {
                  d: `M9 6.5V17.5M15 6.5V17.5`,
                  stroke: `currentColor`,
                  strokeLinecap: `round`,
                  strokeWidth: `2.6`,
                }),
              })
            : e === `waiting`
              ? (0, r.jsxs)(`svg`, {
                  width: `12`,
                  height: `12`,
                  viewBox: `0 0 24 24`,
                  fill: `none`,
                  "aria-hidden": `true`,
                  children: [
                    (0, r.jsx)(`path`, {
                      d: `M22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C17.5228 2 22 6.47715 22 12Z`,
                      stroke: `currentColor`,
                      strokeWidth: `2`,
                    }),
                    (0, r.jsx)(`path`, {
                      d: `M12 7.5V12L14.5 14.5`,
                      stroke: `currentColor`,
                      strokeLinecap: `round`,
                      strokeLinejoin: `round`,
                      strokeWidth: `2`,
                    }),
                  ],
                })
              : (0, r.jsx)(`svg`, {
                  width: `12`,
                  height: `12`,
                  viewBox: `0 0 24 24`,
                  fill: `none`,
                  "aria-hidden": `true`,
                  children: (0, r.jsx)(`circle`, {
                    cx: `12`,
                    cy: `12`,
                    r: `8.5`,
                    stroke: `currentColor`,
                    strokeWidth: `2.2`,
                    strokeDasharray: `3.2 3.48`,
                    strokeLinecap: `round`,
                    transform: `rotate(-12 12 12)`,
                  }),
                }),
  g = () =>
    (0, r.jsx)(`svg`, {
      width: `12`,
      height: `12`,
      viewBox: `0 0 24 24`,
      fill: `none`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `M5 5V10.5C5 12.433 6.567 14 8.5 14H19M19 14L15 10M19 14L15 18`,
        stroke: `currentColor`,
        strokeLinecap: `round`,
        strokeLinejoin: `round`,
        strokeWidth: `1.8`,
      }),
    }),
  ee = () =>
    (0, r.jsx)(`svg`, {
      width: `12`,
      height: `12`,
      viewBox: `0 0 24 24`,
      fill: `none`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `M18 6L6 18M6 6L18 18`,
        stroke: `currentColor`,
        strokeLinecap: `round`,
        strokeLinejoin: `round`,
        strokeWidth: `2`,
      }),
    }),
  _ = {
    email: [
      `M2 6L8.91302 9.91697C11.4616 11.361 12.5384 11.361 15.087 9.91697L22 6`,
      `M2.01577 13.4756C2.08114 16.5412 2.11383 18.0739 3.24496 19.2094C4.37608 20.3448 5.95033 20.3843 9.09883 20.4634C11.0393 20.5122 12.9607 20.5122 14.9012 20.4634C18.0497 20.3843 19.6239 20.3448 20.7551 19.2094C21.8862 18.0739 21.9189 16.5412 21.9842 13.4756C22.0053 12.4899 22.0053 11.5101 21.9842 10.5244C21.9189 7.45886 21.8862 5.92609 20.7551 4.79066C19.6239 3.65523 18.0497 3.61568 14.9012 3.53657C12.9607 3.48781 11.0393 3.48781 9.09882 3.53656C5.95033 3.61566 4.37608 3.65521 3.24495 4.79065C2.11382 5.92608 2.08114 7.45885 2.01576 10.5244C1.99474 11.5101 1.99475 12.4899 2.01577 13.4756Z`,
    ],
    chat: [
      `M8.5 14.5H15.5M8.5 9.5H12`,
      `M14.1706 20.8905C18.3536 20.6125 21.6856 17.2332 21.9598 12.9909C22.0134 12.1607 22.0134 11.3009 21.9598 10.4707C21.6856 6.22838 18.3536 2.84913 14.1706 2.57107C12.7435 2.47621 11.2536 2.47641 9.8294 2.57107C5.64639 2.84913 2.31441 6.22838 2.04024 10.4707C1.98659 11.3009 1.98659 12.1607 2.04024 12.9909C2.1401 14.536 2.82343 15.9666 3.62791 17.1746C4.09501 18.0203 3.78674 19.0758 3.30021 19.9978C2.94941 20.6626 2.77401 20.995 2.91484 21.2351C3.05568 21.4752 3.37026 21.4829 3.99943 21.4982C5.24367 21.5285 6.08268 21.1757 6.74868 20.6846C7.1264 20.4061 7.31527 20.2668 7.44544 20.2508C7.5756 20.2348 7.83177 20.3403 8.34401 20.5513C8.8044 20.7409 9.33896 20.8579 9.8294 20.8905C11.2536 20.9852 12.7435 20.9854 14.1706 20.8905Z`,
    ],
    ticket: [
      `M2.46433 9.34375C2.21579 9.34375 1.98899 9.14229 2.00041 8.87895C2.06733 7.33687 2.25481 6.33298 2.78008 5.53884C3.08228 5.08196 3.45765 4.68459 3.88923 4.36468C5.05575 3.5 6.70139 3.5 9.99266 3.5H14.0074C17.2986 3.5 18.9443 3.5 20.1108 4.36468C20.5424 4.68459 20.9177 5.08196 21.2199 5.53884C21.7452 6.33289 21.9327 7.33665 21.9996 8.87843C22.011 9.14208 21.7839 9.34375 21.5351 9.34375C20.1493 9.34375 19.0259 10.533 19.0259 12C19.0259 13.467 20.1493 14.6562 21.5351 14.6562C21.7839 14.6562 22.011 14.8579 21.9996 15.1216C21.9327 16.6634 21.7452 17.6671 21.2199 18.4612C20.9177 18.918 20.5424 19.3154 20.1108 19.6353C18.9443 20.5 17.2986 20.5 14.0074 20.5H9.99266C6.70139 20.5 5.05575 20.5 3.88923 19.6353C3.45765 19.3154 3.08228 18.918 2.78008 18.4612C2.25481 17.667 2.06733 16.6631 2.00041 15.1211C1.98899 14.8577 2.21579 14.6562 2.46433 14.6562C3.85012 14.6562 4.97352 13.467 4.97352 12C4.97352 10.533 3.85012 9.34375 2.46433 9.34375Z`,
      `M9 3.5L9 20.5`,
    ],
    call: [
      `M9.1585 5.71217L8.75584 4.80619C8.49256 4.21382 8.36092 3.91762 8.16405 3.69095C7.91732 3.40688 7.59571 3.19788 7.23592 3.08779C6.94883 2.99994 6.6247 2.99994 5.97645 2.99994C5.02815 2.99994 4.554 2.99994 4.15597 3.18223C3.68711 3.39696 3.26368 3.86322 3.09497 4.35054C2.95175 4.76423 2.99278 5.18937 3.07482 6.03964C3.94815 15.0901 8.91006 20.052 17.9605 20.9254C18.8108 21.0074 19.236 21.0484 19.6496 20.9052C20.137 20.7365 20.6032 20.3131 20.818 19.8442C21.0002 19.4462 21.0002 18.972 21.0002 18.0237C21.0002 17.3755 21.0002 17.0514 20.9124 16.7643C20.8023 16.4045 20.5933 16.0829 20.3092 15.8361C20.0826 15.6393 19.7864 15.5076 19.194 15.2443L18.288 14.8417C17.6465 14.5566 17.3257 14.414 16.9998 14.383C16.6878 14.3533 16.3733 14.3971 16.0813 14.5108C15.7762 14.6296 15.5066 14.8543 14.9672 15.3038C14.4304 15.7511 14.162 15.9748 13.834 16.0946C13.5432 16.2009 13.1588 16.2402 12.8526 16.1951C12.5071 16.1442 12.2426 16.0028 11.7135 15.7201C10.0675 14.8404 9.15977 13.9327 8.28011 12.2867C7.99738 11.7576 7.85602 11.4931 7.80511 11.1476C7.75998 10.8414 7.79932 10.457 7.90554 10.1662C8.02536 9.83822 8.24905 9.5698 8.69643 9.03294C9.14586 8.49362 9.37058 8.22396 9.48939 7.91885C9.60309 7.62688 9.64686 7.31234 9.61719 7.00042C9.58618 6.67446 9.44362 6.3537 9.1585 5.71217Z`,
    ],
    slack: [
      `M13 9.25V3.75C13 2.7835 13.7835 2 14.75 2C15.7165 2 16.5 2.7835 16.5 3.75V9.25C16.5 10.2165 15.7165 11 14.75 11C13.7835 11 13 10.2165 13 9.25Z`,
      `M7.5 20.25V14.75C7.5 13.7835 8.2835 13 9.25 13C10.2165 13 11 13.7835 11 14.75V20.25C11 21.2165 10.2165 22 9.25 22C8.2835 22 7.5 21.2165 7.5 20.25Z`,
      `M14.75 13L20.25 13C21.2165 13 22 13.7835 22 14.75C22 15.7165 21.2165 16.5 20.25 16.5L14.75 16.5C13.7835 16.5 13 15.7165 13 14.75C13 13.7835 13.7835 13 14.75 13Z`,
      `M3.75 7.5L9.25 7.5C10.2165 7.5 11 8.2835 11 9.25C11 10.2165 10.2165 11 9.25 11L3.75 11C2.7835 11 2 10.2165 2 9.25C2 8.2835 2.7835 7.5 3.75 7.5Z`,
    ],
  },
  te = ({ channel: e }) =>
    (0, r.jsx)(`svg`, {
      width: `13`,
      height: `13`,
      viewBox: `0 0 24 24`,
      fill: `none`,
      "aria-hidden": `true`,
      children: (_[e ?? ``] ?? _.ticket).map((e) =>
        (0, r.jsx)(
          `path`,
          {
            d: e,
            stroke: `currentColor`,
            strokeLinecap: `round`,
            strokeLinejoin: `round`,
            strokeWidth: `1.6`,
          },
          e,
        ),
      ),
    });
function ne({ agent: e, busy: t }) {
  return e.logo
    ? (0, r.jsx)(r.Fragment, { children: e.logo })
    : (0, r.jsx)(`span`, {
        className: `ui-artrc__mark`,
        "data-busy": t ? `` : void 0,
        "data-person": e.human ? `` : void 0,
        children: (e.human ? d : f(e.id)).map((e, t) =>
          (0, r.jsx)(
            `i`,
            {
              "data-on": e ? `` : void 0,
              style: { animationDelay: `${u[t]}ms` },
            },
            t,
          ),
        ),
      });
}
function re({
  router: e,
  agents: t,
  requests: u,
  title: d = `Router`,
  max: f = 4,
  onReroute: m,
  onSelect: ee,
  layout: _ = `lanes`,
  className: re,
}) {
  let v = (0, n.useRef)(null),
    y = (Array.isArray(u) ? u : []).filter(
      (e) => e && typeof e.id == `string` && e.id,
    ),
    b = (Array.isArray(t) ? t : [])
      .filter((e) => e && typeof e.id == `string` && e.id)
      .map((e) => ({ ...e, name: o(e) })),
    x = new Map([[e.id, `var(--ui-artrc-blue)`]]),
    S = 0;
  b.forEach((e) =>
    x.set(
      e.id,
      e.color ?? (e.human ? `var(--ui-artrc-orange)` : p[S++ % p.length]),
    ),
  );
  let C = (e) => b.find((t) => t.id === e)?.name,
    w = b.filter((e) => !e.human),
    T = b.filter((e) => e.human),
    [E, D] = (0, n.useState)(null),
    ce =
      !E ||
      (_ === `lanes`
        ? E.w >=
          Math.max(
            E.card + (T.length ? 240 : 0),
            Math.max(1, w.length) * 168 + Math.max(0, w.length - 1) * 12,
          )
        : E.w >= E.card * 3 + 80),
    O = ce ? _ : `narrow`,
    k = O === `lanes` ? y : y.slice(0, Math.max(1, f)),
    A =
      k.find((e) => e.status === `routing`) ??
      k.find((e) => e.status === `new`),
    [j, M] = (0, n.useState)(null),
    N = (e) => !!j && e.to !== j,
    P = (e) => !!j && e.id !== j,
    F = (0, n.useRef)(new Map()),
    [I, le] = (0, n.useState)([]),
    [L, ue] = (0, n.useState)({ w: 0, h: 0 }),
    [R, de] = (0, n.useState)(null),
    z = `artrc${(0, n.useId)().replace(/[^\w-]/g, ``)}`,
    fe = (0, n.useRef)(``),
    pe = () => {
      let t = v.current,
        n = F.current.get(e.id);
      if (!t || !n) return;
      let r = t.getBoundingClientRect(),
        i = t.offsetWidth ? r.width / t.offsetWidth : 1,
        a = (e) => {
          let n = 0,
            a = 0,
            o = e;
          for (; o && o !== t; )
            ((n += o.offsetLeft), (a += o.offsetTop), (o = o.offsetParent));
          if (o === t)
            return { x: n, y: a, w: e.offsetWidth, h: e.offsetHeight };
          let s = e.getBoundingClientRect();
          return {
            x: (s.left - r.left) / i,
            y: (s.top - r.top) / i,
            w: s.width / i,
            h: s.height / i,
          };
        },
        o = a(n),
        s = [];
      if (O === `lanes`) {
        let e = t.querySelector(`.ui-artrc__slot`);
        if (e) {
          let t = a((A ? F.current.get(`req:${A.id}`) : void 0) ?? e),
            n = Math.round(o.x + o.w / 2),
            r = `M${n} ${t.y + t.h}V${o.y}`;
          (s.push({
            id: `in:slot`,
            d: r,
            dot: [n, t.y + t.h],
            rest: !0,
            dim: !1,
            ghost: A ? `off` : `on`,
          }),
            A &&
              s.push({
                id: `in:${A.id}`,
                d: r,
                dot: [n, t.y + t.h],
                rest: A.status !== `routing`,
                dim: N(A),
              }));
        }
        let n = v.current?.querySelector(`.ui-artrc__row`),
          r = n ? a(n).y : null;
        for (let e of w) {
          let t = F.current.get(`agent:${e.id}`);
          if (!t) continue;
          let n = a(t),
            i = o.x + o.w / 2,
            c = o.y + o.h,
            l = n.x + n.w / 2,
            u = n.y,
            d = Math.round(c + ((r ?? u) - c) / 2),
            f = l - i,
            p = Math.sign(f),
            m = Math.max(0, Math.min(8, Math.abs(f) / 2, (u - d) / 2)),
            h = Math.max(0, Math.min(8, Math.abs(f) / 2 - m, (d - c) / 2)),
            g =
              Math.abs(f) < 12
                ? `M${i} ${c}V${u}`
                : `M${i} ${c}V${d - h}Q${i} ${d} ${i + p * h} ${d}H${l - p * m}Q${l} ${d} ${l} ${d + m}V${u}`;
          s.push({
            id: `out:${e.id}`,
            d: g,
            dot: [i, c],
            rest: (e.status ?? `idle`) === `idle`,
            dim: P(e),
          });
        }
        let i = Math.round(o.x + o.w),
          c = Math.round(o.y + o.h / 2),
          l = Math.max(i + 80, t.clientWidth);
        for (let e of T)
          s.push({
            id: `out:${e.id}`,
            d: `M${i} ${c}H${l}`,
            dot: [i, c],
            rest: !k.some((t) => t.to === e.id && t.status === `escalated`),
            dim: P(e),
            fade: [i, l],
          });
      }
      for (let e of O === `lanes` ? [] : k) {
        let t = F.current.get(`req:${e.id}`);
        if (!t) continue;
        let n = a(t),
          r = e.status !== `routing` && e.status !== `new`;
        if (O === `columns`) {
          let t = n.x + n.w,
            i = n.y + n.h / 2,
            a = o.x,
            c = o.y + o.h / 2,
            l = Math.round(t + (a - t) / 2),
            u = c - i,
            d = Math.sign(u),
            f = Math.max(0, Math.min(8, Math.abs(u) / 2, (l - t) / 2)),
            p =
              Math.abs(u) < 2
                ? `M${t} ${i}H${a}`
                : `M${t} ${i}H${l - f}Q${l} ${i} ${l} ${i + d * f}V${c - d * f}Q${l} ${c} ${l + f} ${c}H${a}`;
          s.push({ id: `in:${e.id}`, d: p, dot: [t, i], rest: r, dim: N(e) });
        } else {
          let t = n.x,
            i = n.y + 21,
            a = o.x + 21,
            c = o.y,
            l = Math.max(0, Math.min(8, (t - a) / 2, (c - i) / 2)),
            u = `M${t} ${i}H${a + l}Q${a} ${i} ${a} ${i + l}V${c}`;
          s.push({ id: `in:${e.id}`, d: u, dot: [t, i], rest: r, dim: N(e) });
        }
      }
      for (let e of O === `lanes` ? [] : b) {
        let t = F.current.get(`agent:${e.id}`);
        if (!t) continue;
        let n = a(t),
          r = (e.status ?? `idle`) === `idle`;
        if (O === `columns`) {
          let t = o.x + o.w,
            i = o.y + o.h / 2,
            a = n.x,
            c = n.y + n.h / 2,
            l = Math.round(t + (a - t) / 2),
            u = c - i,
            d = Math.sign(u),
            f = Math.max(0, Math.min(8, Math.abs(u) / 2, (a - l) / 2)),
            p =
              Math.abs(u) < 2
                ? `M${t} ${i}H${a}`
                : `M${t} ${i}H${l - f}Q${l} ${i} ${l} ${i + d * f}V${c - d * f}Q${l} ${c} ${l + f} ${c}H${a}`;
          s.push({ id: `out:${e.id}`, d: p, dot: [t, i], rest: r, dim: P(e) });
        } else {
          let t = o.x + 21,
            i = o.y + o.h,
            a = n.x,
            c = n.y + 21,
            l = Math.max(0, Math.min(8, (a - t) / 2, (c - i) / 2)),
            u = `M${t} ${i}V${c - l}Q${t} ${c} ${t + l} ${c}H${a}`;
          s.push({ id: `out:${e.id}`, d: u, dot: [t, i], rest: r, dim: P(e) });
        }
      }
      let c = [...F.current.values()].map(a),
        l = Math.ceil(Math.max(t.clientWidth, ...c.map((e) => e.x + e.w))),
        u = Math.ceil(Math.max(t.clientHeight, ...c.map((e) => e.y + e.h))),
        d =
          O === `lanes` && T.length
            ? [Math.round(o.x + o.w + 44), Math.round(o.y + o.h / 2)]
            : null,
        f = JSON.stringify([s, l, u, d]);
      f !== fe.current && ((fe.current = f), le(s), ue({ w: l, h: u }), de(d));
    },
    B = (0, n.useRef)(pe);
  ((B.current = pe),
    (0, n.useLayoutEffect)(() => B.current()),
    (0, n.useLayoutEffect)(() => {
      let e = v.current;
      if (!e) return;
      let t = new ResizeObserver(() => {
        let t = getComputedStyle(e);
        (D({
          w: e.offsetWidth,
          card: parseFloat(t.getPropertyValue(`--ui-artrc-card-w`)) || 224,
        }),
          B.current());
      });
      return (
        t.observe(e),
        document.fonts?.ready.then(() => B.current()),
        () => t.disconnect()
      );
    }, []));
  let me = (0, n.useRef)(null),
    [he, ge] = (0, n.useState)([]),
    [V, _e] = (0, n.useState)({}),
    [ve, ye] = (0, n.useState)([]),
    [be, xe] = (0, n.useState)(``);
  (0, n.useEffect)(() => {
    let t = new Map(k.map((e) => [e.id, `${e.status}:${e.to ?? ``}`])),
      n = me.current;
    if (((me.current = t), !n)) return;
    let r = [];
    for (let i of k) {
      let a = n.get(i.id),
        o = t.get(i.id);
      if (a === o) continue;
      let [l, u] = (a ?? `new:`).split(`:`);
      if (
        (i.status === `routing` &&
          l !== `routing` &&
          r.push({
            key: `${i.id}:in:${o}`,
            link: `in:${i.id}`,
            to: e.id,
            side: O === `columns` ? `left` : `top`,
          }),
        (i.status === `routed` || i.status === `escalated`) &&
          i.to &&
          (u !== i.to || (l !== `routed` && l !== `escalated`)))
      ) {
        if (!C(i.to)) continue;
        (r.push({
          key: `${i.id}:out:${o}`,
          link: `out:${i.to}`,
          to: `agent:${i.to}`,
          side: O === `lanes` ? `top` : `left`,
          req: i.id,
        }),
          xe(
            `${i.title} → ${C(i.to)}${c(i.confidence) ? ` (${s(i.confidence)}%)` : ``}`,
          ));
      }
    }
    if (r.length) {
      if (l())
        _e((e) =>
          Object.fromEntries([
            ...Object.entries(e),
            ...r.map((t) => [t.to, { n: (e[t.to]?.n ?? 0) + 1, side: t.side }]),
          ]),
        );
      else {
        ge((e) => [...e, ...r]);
        let e = r.flatMap((e) => (e.req ? [e.req] : []));
        e.length && O === `lanes` && ye((t) => [...t, ...e]);
      }
    }
  });
  let Se = (e) => {
      (_e((t) => ({
        ...t,
        [e.to]: { n: (t[e.to]?.n ?? 0) + 1, side: e.side },
      })),
        e.req && ye((t) => t.filter((t) => t !== e.req)));
    },
    Ce = (e) => ge((t) => t.filter((t) => t.key !== e.key)),
    [H, U] = (0, n.useState)(null),
    W = H ? k.find((e) => e.id === H) : void 0,
    G = (0, n.useRef)(null),
    [we, Te] = (0, n.useState)(null),
    Ee = () => {
      let e = H;
      (U(null), e && F.current.get(`req:${e}`)?.focus());
    },
    De = () => {
      let e = H ? F.current.get(`req:${H}`) : void 0,
        t = G.current;
      if (!e || !t) return;
      t.matches(`:popover-open`) || t.showPopover?.();
      let n = e.getBoundingClientRect(),
        r = t.offsetHeight,
        i = window.innerWidth,
        a = window.innerHeight,
        o = (e) => Math.round(Math.min(Math.max(8, e), Math.max(8, a - r - 8))),
        s;
      if (n.right + 8 + 248 <= i - 8)
        s = {
          x: Math.round(n.right + 8),
          y: o(n.top + n.height / 2 - r / 2),
          w: 248,
          side: `right`,
        };
      else if (n.left - 8 - 248 >= 8)
        s = {
          x: Math.round(n.left - 8 - 248),
          y: o(n.top + n.height / 2 - r / 2),
          w: 248,
          side: `left`,
        };
      else {
        let e = Math.max(n.width, 248),
          t = n.bottom + 6 + r > a - 8 && n.top - 6 - r >= 8;
        s = {
          x: Math.round(Math.min(Math.max(8, n.left), i - e - 8)),
          y: Math.round(t ? n.top - 6 - r : n.bottom + 6),
          w: Math.round(e),
          side: t ? `up` : `down`,
        };
      }
      Te((e) =>
        e && e.x === s.x && e.y === s.y && e.w === s.w && e.side === s.side
          ? e
          : s,
      );
    },
    K = (0, n.useRef)(De);
  ((K.current = De),
    (0, n.useLayoutEffect)(() => K.current()),
    (0, n.useEffect)(() => {
      H && !W && U(null);
    }),
    (0, n.useEffect)(() => {
      if (!H) return Te(null);
      let e = () => K.current();
      (window.addEventListener(`scroll`, e, !0),
        window.addEventListener(`resize`, e));
      let t = (e) => {
        let t = e.target;
        G.current?.contains(t) ||
          F.current.get(`req:${H}`)?.contains(t) ||
          U(null);
      };
      return (
        document.addEventListener(`pointerdown`, t),
        () => {
          (window.removeEventListener(`scroll`, e, !0),
            window.removeEventListener(`resize`, e),
            document.removeEventListener(`pointerdown`, t));
        }
      );
    }, [H]));
  let Oe = (e) =>
      k.filter(
        (t) =>
          t.to === e.id &&
          t.status !== `new` &&
          t.status !== `routing` &&
          !ve.includes(t.id),
      ),
    q =
      O === `lanes`
        ? [
            ...(A ? [`req:${A.id}`] : []),
            e.id,
            ...w.flatMap((e) => [
              `agent:${e.id}`,
              ...Oe(e).map((e) => `req:${e.id}`),
            ]),
          ]
        : [
            ...k.map((e) => `req:${e.id}`),
            e.id,
            ...b.map((e) => `agent:${e.id}`),
          ],
    [ke, Ae] = (0, n.useState)(q[0]),
    je = q.includes(ke) ? ke : q[0],
    J = (e) => {
      if (e.startsWith(`req:`)) {
        let t = k.find((t) => `req:${t.id}` === e);
        if (!t) return;
        (ee?.(t), U((e) => (e === t.id ? null : t.id)));
      } else if (e.startsWith(`agent:`)) {
        let t = e.slice(6);
        M((e) => (e === t ? null : t));
      }
    },
    Me = (e, t) => {
      if (e.target !== e.currentTarget) return;
      let n = q.indexOf(t),
        r = (e) => {
          let t = q[(e + q.length) % q.length];
          (Ae(t), F.current.get(t)?.focus());
        };
      if (e.key === `ArrowRight` || e.key === `ArrowDown`) r(n + 1);
      else if (e.key === `ArrowLeft` || e.key === `ArrowUp`) r(n - 1);
      else if (e.key === `Home`) r(0);
      else if (e.key === `End`) r(q.length - 1);
      else if (e.key === `Enter` || e.key === ` `) J(t);
      else if (e.key === `Escape` && (H || j)) H ? Ee() : M(null);
      else return;
      e.preventDefault();
    },
    Y = (e, t) => ({
      ref: (t) => {
        t ? F.current.set(e, t) : F.current.delete(e);
      },
      tabIndex: e === je ? 0 : -1,
      "aria-label": t,
      onFocus: (t) => t.target === t.currentTarget && Ae(e),
      onKeyDown: (t) => Me(t, e),
    }),
    X = k.find((e) => e.status === `routing`),
    Ne = k.find((e) => e.status === `routed` || e.status === `escalated`),
    Pe = X ? X.confidence : Ne?.confidence,
    Fe = e.status ?? (X ? `active` : `idle`),
    Ie = (e) => {
      let t = a[e.status] ?? a.new,
        n = e.to ? b.find((t) => t.id === e.to) : void 0,
        i = `req:${e.id}`;
      return (0, r.jsxs)(
        `div`,
        {
          className: `ui-artrc__node`,
          "data-kind": `request`,
          "data-status": t.icon,
          "data-rest":
            e.status === `routed` || e.status === `done` ? `` : void 0,
          "data-dim": N(e) ? `` : void 0,
          "data-open": H === e.id ? `` : void 0,
          "aria-expanded": H === e.id,
          "aria-haspopup": `dialog`,
          style: { "--ui-artrc-c": n ? x.get(n.id) : `var(--ui-artrc-blue)` },
          ...Y(
            i,
            `${e.title}${e.from ? `, from ${e.from}` : ``}: ${t.label}${n ? `, to ${n.name}` : ``}${c(e.confidence) ? `, ${s(e.confidence)}% sure` : ``}`,
          ),
          onClick: () => J(i),
          children: [
            V[i] ? (0, r.jsx)(ae, { side: V[i].side }, V[i].n) : null,
            (0, r.jsxs)(`div`, {
              className: `ui-artrc__top`,
              children: [
                (0, r.jsx)(`span`, {
                  className: `ui-artrc__avatar`,
                  "aria-hidden": `true`,
                  children: e.icon ?? (0, r.jsx)(te, { channel: e.channel }),
                }),
                (0, r.jsxs)(`span`, {
                  className: `ui-artrc__who`,
                  children: [
                    (0, r.jsx)(`span`, {
                      className: `ui-artrc__name`,
                      dir: `auto`,
                      title: e.title,
                      children: e.title || `Untitled`,
                    }),
                    e.from
                      ? (0, r.jsx)(`span`, {
                          className: `ui-artrc__model`,
                          dir: `auto`,
                          title: e.from,
                          children: e.from,
                        })
                      : null,
                  ],
                }),
                e.status === `routed` || e.status === `done`
                  ? null
                  : (0, r.jsxs)(`span`, {
                      className: `ui-artrc__status`,
                      "data-status": e.status === `new` ? `new` : t.icon,
                      children: [
                        e.status === `new`
                          ? null
                          : (0, r.jsx)(h, { status: t.icon }),
                        t.label,
                      ],
                    }),
              ],
            }),
            (0, r.jsx)(`p`, {
              className: `ui-artrc__act`,
              dir: `auto`,
              "data-live": e.status === `routing` ? `` : void 0,
              title: e.preview,
              children: e.preview ?? ` `,
            }),
            (0, r.jsx)(`div`, {
              className: `ui-artrc__foot`,
              children: n
                ? (0, r.jsxs)(`span`, {
                    className: `ui-artrc__last`,
                    title: `${n.name}${c(e.confidence) ? ` · ${s(e.confidence)}%` : ``}`,
                    children: [
                      (0, r.jsx)(g, {}),
                      (0, r.jsx)(`b`, { dir: `auto`, children: n.name }),
                      c(e.confidence)
                        ? (0, r.jsxs)(`span`, {
                            children: [s(e.confidence), `% sure`],
                          })
                        : null,
                    ],
                  })
                : (0, r.jsx)(`span`, {
                    className: `ui-artrc__last`,
                    children: (0, r.jsx)(`span`, {
                      children:
                        e.status === `routing`
                          ? `Matching an agent…`
                          : `In the queue`,
                    }),
                  }),
            }),
          ],
        },
        e.id,
      );
    },
    Z = (t, n = !1, a = !1) => {
      let l = { ...t, name: o(t) },
        u = n ? Fe : (l.status ?? `idle`),
        d = n ? e.id : `agent:${l.id}`,
        f = n ? Pe : l.load,
        p = n ? (X ?? Ne) : k.find((e) => e.to === l.id),
        m = n
          ? c(f)
            ? `${s(f)}% sure`
            : `—`
          : c(l.queue)
            ? `${Math.max(0, Math.round(l.queue))} in queue`
            : c(f)
              ? `${s(f)}%`
              : ``;
      return (0, r.jsxs)(
        `div`,
        {
          className: `ui-artrc__node`,
          "data-kind": n ? `router` : `agent`,
          "data-status": u,
          "data-rest": u === `idle` ? `` : void 0,
          "data-dim": !n && P(l) ? `` : void 0,
          "data-picked": !n && j === l.id ? `` : void 0,
          "aria-pressed": n ? void 0 : j === l.id,
          style: { "--ui-artrc-c": x.get(l.id) },
          ...Y(
            d,
            `${l.name}${l.model ? `, ${l.model}` : ``}: ${n && u === `active` ? `Routing` : i[u]}${l.activity ? `, ${l.activity}` : ``}`,
          ),
          onClick: () => J(d),
          children: [
            V[d] ? (0, r.jsx)(ae, { side: V[d].side }, V[d].n) : null,
            (0, r.jsxs)(`div`, {
              className: `ui-artrc__top`,
              children: [
                (0, r.jsx)(`span`, {
                  className: `ui-artrc__avatar`,
                  "aria-hidden": `true`,
                  children: (0, r.jsx)(ne, { agent: l, busy: u === `active` }),
                }),
                (0, r.jsxs)(`span`, {
                  className: `ui-artrc__who`,
                  children: [
                    (0, r.jsx)(`span`, {
                      className: `ui-artrc__name`,
                      dir: `auto`,
                      title: l.name,
                      children: l.name,
                    }),
                    l.model
                      ? (0, r.jsxs)(`span`, {
                          className: `ui-artrc__model`,
                          title: l.model,
                          children: [
                            l.modelLogo
                              ? (0, r.jsx)(`span`, {
                                  className: `ui-artrc__model-logo`,
                                  "aria-hidden": `true`,
                                  children: l.modelLogo,
                                })
                              : null,
                            (0, r.jsx)(`span`, {
                              dir: `auto`,
                              children: l.model,
                            }),
                          ],
                        })
                      : null,
                  ],
                }),
                (0, r.jsxs)(`span`, {
                  className: `ui-artrc__status`,
                  "data-status": u,
                  "data-icon": a ? `` : void 0,
                  title: a ? i[u] : void 0,
                  children: [
                    (0, r.jsx)(h, { status: u }),
                    a ? null : n && u === `active` ? `Routing` : i[u],
                  ],
                }),
              ],
            }),
            (0, r.jsx)(`p`, {
              className: `ui-artrc__act`,
              dir: `auto`,
              "data-live": u === `active` ? `` : void 0,
              title: l.activity,
              children: l.activity ?? ` `,
            }),
            (0, r.jsxs)(`div`, {
              className: `ui-artrc__ctx`,
              children: [
                (0, r.jsx)(`span`, {
                  className: `ui-artrc__meter`,
                  "aria-hidden": `true`,
                  children: (0, r.jsx)(`i`, {
                    style: { width: `${c(f) ? s(f) : 0}%` },
                  }),
                }),
                (0, r.jsx)(`span`, { className: `ui-artrc__num`, children: m }),
              ],
            }),
            (0, r.jsx)(`div`, {
              className: `ui-artrc__foot`,
              children: (0, r.jsxs)(`span`, {
                className: `ui-artrc__last`,
                title: p?.title,
                children: [
                  (0, r.jsx)(g, {}),
                  (0, r.jsx)(`span`, {
                    dir: `auto`,
                    children: p
                      ? p.title
                      : n
                        ? `Waiting for requests`
                        : `Nothing yet`,
                  }),
                ],
              }),
            }),
          ],
        },
        d,
      );
    },
    Le = (e) => {
      let t = `req:${e.id}`,
        n = (Array.isArray(e.tags) ? e.tags : [])
          .map((e) => (typeof e == `string` ? { label: e } : e))
          .filter((e) => e && typeof e.label == `string` && e.label.trim())
          .slice(0, 3),
        i = e.to ? b.find((t) => t.id === e.to) : void 0;
      return (0, r.jsxs)(`div`, {
        className: `ui-artrc__mail`,
        "data-status": e.status,
        "data-dim": N(e) ? `` : void 0,
        "data-open": H === e.id ? `` : void 0,
        "aria-expanded": H === e.id,
        "aria-haspopup": `dialog`,
        ...Y(
          t,
          `${e.title || `Untitled`}${e.from ? `, from ${e.from}` : ``}${i ? `, in ${i.name}'s inbox` : ``}${e.status === `escalated` ? `, needs you` : c(e.confidence) ? `, ${s(e.confidence)}% sure` : ``}`,
        ),
        onClick: () => J(t),
        children: [
          (0, r.jsx)(`span`, {
            className: `ui-artrc__mail-title`,
            dir: `auto`,
            title: e.title,
            children: e.title || `Untitled`,
          }),
          (0, r.jsxs)(`span`, {
            className: `ui-artrc__mail-meta`,
            children: [
              (0, r.jsx)(`span`, {
                className: `ui-artrc__mail-icon`,
                "aria-hidden": `true`,
                children: e.icon ?? (0, r.jsx)(te, { channel: e.channel }),
              }),
              (0, r.jsx)(`span`, {
                className: `ui-artrc__mail-from`,
                dir: `auto`,
                title: e.from,
                children: e.from ?? ` `,
              }),
              e.status === `escalated`
                ? (0, r.jsx)(`b`, { "data-warn": ``, children: `Needs you` })
                : c(e.confidence)
                  ? (0, r.jsxs)(`b`, { children: [s(e.confidence), `%`] })
                  : null,
            ],
          }),
          n.length
            ? (0, r.jsx)(`span`, {
                className: `ui-artrc__mail-tags`,
                children: n.map((e, t) =>
                  (0, r.jsx)(
                    `span`,
                    {
                      className: `ui-artrc__mail-tag`,
                      "data-color": e.color ? `` : void 0,
                      style: e.color ? { "--ui-artrc-t": e.color } : void 0,
                      dir: `auto`,
                      title: e.label,
                      children: e.label,
                    },
                    t,
                  ),
                ),
              })
            : null,
        ],
      });
    },
    Re = k.filter((e) => e.status === `routing`).length,
    Q = k.filter((e) => e.status === `escalated`).length,
    ze = (0, n.useRef)(0);
  Q > 0 && (ze.current = Q);
  let Be = k.filter((e) => e.status === `routed` || e.status === `done`).length,
    $ = new Map();
  for (let e of I) {
    let t = e.dot.join(`,`),
      n = $.get(t),
      r = e.ghost === `on` || (!!e.ghost && !!n?.ghost);
    if (e.ghost === `off`) {
      n || $.set(t, { at: e.dot, rest: !0, dim: !0, ghost: !1 });
      continue;
    }
    $.set(t, {
      at: e.dot,
      rest: n ? n.rest && e.rest : e.rest,
      dim: n ? n.dim && e.dim : e.dim,
      ghost: r,
    });
  }
  let Ve = new Map(I.map((e) => [e.id, e]));
  return (0, r.jsxs)(`section`, {
    className: [`ui-artrc`, re].filter(Boolean).join(` `),
    "data-wide": ce ? `` : void 0,
    "data-focus": j ? `` : void 0,
    "aria-label": d || `Router`,
    children: [
      (0, r.jsxs)(`header`, {
        className: `ui-artrc__bar`,
        children: [
          (0, r.jsx)(`span`, {
            className: `ui-artrc__title`,
            dir: `auto`,
            title: d,
            children: d,
          }),
          (0, r.jsxs)(`span`, {
            className: `ui-artrc__sum`,
            children: [
              Re > 0 &&
                (0, r.jsxs)(`span`, {
                  className: `ui-artrc__sum-run`,
                  children: [Re, ` routing`],
                }),
              Q > 0 &&
                (0, r.jsxs)(`span`, {
                  className: `ui-artrc__sum-wait`,
                  children: [Q, ` needs you`],
                }),
              (0, r.jsxs)(`span`, { children: [Be, ` routed`] }),
            ],
          }),
        ],
      }),
      (0, r.jsxs)(`div`, {
        ref: v,
        className: `ui-artrc__map`,
        "data-layout": O,
        role: `group`,
        "aria-label": d || `Router`,
        children: [
          (0, r.jsxs)(`svg`, {
            className: `ui-artrc__links`,
            width: L.w,
            height: L.h,
            "aria-hidden": `true`,
            children: [
              I.map((e) =>
                e.fade
                  ? (0, r.jsxs)(
                      `mask`,
                      {
                        id: `${z}-${e.id.replace(/[^\w-]/g, `_`)}`,
                        maskUnits: `userSpaceOnUse`,
                        x: e.fade[0] - 4,
                        y: e.dot[1] - 8,
                        width: e.fade[1] - e.fade[0] + 8,
                        height: `16`,
                        children: [
                          (0, r.jsxs)(`linearGradient`, {
                            id: `${z}-g-${e.id.replace(/[^\w-]/g, `_`)}`,
                            gradientUnits: `userSpaceOnUse`,
                            x1: e.fade[0],
                            x2: e.fade[1],
                            y1: `0`,
                            y2: `0`,
                            children: [
                              (0, r.jsx)(`stop`, {
                                offset: `0.25`,
                                stopColor: `#fff`,
                              }),
                              (0, r.jsx)(`stop`, {
                                offset: `1`,
                                stopColor: `#fff`,
                                stopOpacity: `0`,
                              }),
                            ],
                          }),
                          (0, r.jsx)(`rect`, {
                            x: e.fade[0] - 4,
                            y: e.dot[1] - 8,
                            width: e.fade[1] - e.fade[0] + 8,
                            height: `16`,
                            fill: `url(#${z}-g-${e.id.replace(/[^\w-]/g, `_`)})`,
                          }),
                        ],
                      },
                      `m:${e.id}`,
                    )
                  : null,
              ),
              I.map((e) =>
                e.ghost
                  ? (0, r.jsx)(
                      `path`,
                      {
                        d: e.d,
                        className: `ui-artrc__ghost`,
                        "data-on": e.ghost === `on` ? `` : void 0,
                      },
                      e.id,
                    )
                  : (0, r.jsx)(
                      `path`,
                      {
                        d: e.d,
                        pathLength: 1,
                        className: `ui-artrc__link`,
                        "data-rest": e.rest ? `` : void 0,
                        "data-dim": e.dim ? `` : void 0,
                        mask: e.fade
                          ? `url(#${z}-${e.id.replace(/[^\w-]/g, `_`)})`
                          : void 0,
                      },
                      e.id,
                    ),
              ),
              he.map((e) => {
                let t = Ve.get(e.link);
                return (0, r.jsx)(
                  `g`,
                  {
                    mask: t?.fade
                      ? `url(#${z}-${t.id.replace(/[^\w-]/g, `_`)})`
                      : void 0,
                    children: (0, r.jsx)(ie, {
                      hops: [{ d: t?.d, back: !1 }],
                      onArrive: () => Se(e),
                      onDone: () => Ce(e),
                    }),
                  },
                  e.key,
                );
              }),
            ],
          }),
          (0, r.jsx)(`svg`, {
            className: `ui-artrc__links ui-artrc__dots`,
            width: L.w,
            height: L.h,
            "aria-hidden": `true`,
            children: [...$.values()].map((e) =>
              (0, r.jsx)(
                `circle`,
                {
                  cx: e.at[0],
                  cy: e.at[1],
                  r: `3`,
                  className: `ui-artrc__dot`,
                  "data-rest": e.rest ? `` : void 0,
                  "data-dim": e.dim ? `` : void 0,
                  "data-ghost": e.ghost ? `` : void 0,
                },
                e.at.join(`,`),
              ),
            ),
          }),
          O === `lanes`
            ? (0, r.jsxs)(r.Fragment, {
                children: [
                  (0, r.jsx)(`div`, {
                    className: `ui-artrc__slot`,
                    children: A
                      ? (0, r.jsx)(
                          `div`,
                          {
                            role: `group`,
                            "aria-label": `Incoming`,
                            children: Ie(A),
                          },
                          A.id,
                        )
                      : (0, r.jsx)(`p`, {
                          className: `ui-artrc__slot-empty`,
                          children: `Waiting for the next request`,
                        }),
                  }),
                  (0, r.jsx)(`div`, {
                    className: `ui-artrc__col`,
                    "data-col": `hub`,
                    children: Z(e, !0),
                  }),
                  T.length && R
                    ? (0, r.jsxs)(`span`, {
                        className: `ui-artrc__human`,
                        "data-dim": T.every(P) ? `` : void 0,
                        style: { left: R[0], top: R[1] },
                        title: T.map((e) => e.name).join(`, `),
                        children: [
                          (0, r.jsx)(`span`, { children: `Human` }),
                          (0, r.jsx)(`span`, {
                            className: `ui-artrc__human-more`,
                            "data-on": Q > 0 ? `` : void 0,
                            "aria-hidden": Q > 0 ? void 0 : !0,
                            children: (0, r.jsx)(`span`, {
                              className: `ui-artrc__human-n`,
                              "aria-label": Q > 0 ? `${Q} waiting` : void 0,
                              children: (0, r.jsx)(`span`, {
                                children: Q > 0 ? Q : ze.current,
                              }),
                            }),
                          }),
                        ],
                      })
                    : null,
                  (0, r.jsx)(`div`, {
                    className: `ui-artrc__row`,
                    role: `list`,
                    "aria-label": `Agents`,
                    style: { "--ui-artrc-n": Math.max(1, w.length) },
                    children: w.map((e) => {
                      let t = Oe(e);
                      return (0, r.jsxs)(
                        `div`,
                        {
                          className: `ui-artrc__lane`,
                          role: `listitem`,
                          children: [
                            Z(e, !1, !0),
                            (0, r.jsxs)(`div`, {
                              className: `ui-artrc__inbox`,
                              "data-dim": P(e) ? `` : void 0,
                              "aria-label": `${e.name}'s task queue`,
                              children: [
                                (0, r.jsxs)(`div`, {
                                  className: `ui-artrc__inbox-head`,
                                  children: [
                                    (0, r.jsx)(`span`, {
                                      children: `Task queue`,
                                    }),
                                    (0, r.jsx)(`span`, {
                                      className: `ui-artrc__inbox-n`,
                                      children: t.length,
                                    }),
                                  ],
                                }),
                                t.length
                                  ? (0, r.jsx)(`ul`, {
                                      className: `ui-artrc__inbox-list`,
                                      children: t.map((e) =>
                                        (0, r.jsx)(
                                          `li`,
                                          { children: Le(e) },
                                          e.id,
                                        ),
                                      ),
                                    })
                                  : (0, r.jsx)(`p`, {
                                      className: `ui-artrc__inbox-empty`,
                                      children: `No tasks yet`,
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
              })
            : (0, r.jsxs)(r.Fragment, {
                children: [
                  (0, r.jsx)(`div`, {
                    className: `ui-artrc__col`,
                    "data-col": `in`,
                    role: `list`,
                    "aria-label": `Requests`,
                    children: k.length
                      ? k.map((e) =>
                          (0, r.jsx)(
                            `div`,
                            { role: `listitem`, children: Ie(e) },
                            e.id,
                          ),
                        )
                      : (0, r.jsx)(`p`, {
                          className: `ui-artrc__empty`,
                          children: `No requests yet`,
                        }),
                  }),
                  (0, r.jsx)(`div`, {
                    className: `ui-artrc__col`,
                    "data-col": `hub`,
                    children: Z(e, !0),
                  }),
                  (0, r.jsx)(`div`, {
                    className: `ui-artrc__col`,
                    "data-col": `out`,
                    role: `list`,
                    "aria-label": `Agents`,
                    children: b.map((e) =>
                      (0, r.jsx)(
                        `div`,
                        { role: `listitem`, children: Z(e) },
                        e.id,
                      ),
                    ),
                  }),
                ],
              }),
          W
            ? (0, r.jsx)(
                oe,
                {
                  ref: G,
                  request: W,
                  team: b,
                  colorOf: x,
                  at: we,
                  onClose: Ee,
                  onReroute: m
                    ? (e) => {
                        (m(W, e), xe(`${W.title} → ${C(e)}`));
                      }
                    : void 0,
                },
                W.id,
              )
            : null,
        ],
      }),
      (0, r.jsx)(`div`, {
        className: `ui-artrc__sr`,
        "aria-live": `polite`,
        children: be,
      }),
    ],
  });
}
var v = 44,
  y = 8;
function ie({ hops: e, onArrive: t, onDone: i }) {
  let a = (0, n.useRef)([]),
    o = (0, n.useRef)(i);
  o.current = i;
  let s = (0, n.useRef)(t);
  return (
    (s.current = t),
    (0, n.useEffect)(() => {
      let t = 0,
        n = [];
      e.forEach((e, r) => {
        let i = a.current[r]?.filter(Boolean);
        if (!i?.length) return;
        let o = i[0].getTotalLength(),
          s = Math.max(380, Math.min(m * 1.4, (o / 160) * m));
        (i.forEach((r, i) => {
          let a = (v * (y - i)) / y;
          r.style.strokeDasharray = `${a} ${o + 88}`;
          let c = (e) => -(e - a / 2),
            l = o + v / 2;
          n.push(
            r.animate(
              [
                { strokeDashoffset: c(e.back ? l : -22), opacity: 1 },
                { strokeDashoffset: c(e.back ? -22 : l), opacity: 1 },
              ],
              {
                duration: s,
                delay: t,
                easing: `cubic-bezier(0.45, 0, 0.3, 1)`,
                fill: `both`,
              },
            ),
          );
        }),
          (t += s - 80));
      });
      let r = n[n.length - 1];
      if (!r) {
        (s.current(), o.current());
        return;
      }
      let i = window.setTimeout(() => s.current(), Math.max(0, t + 80 - 120));
      return (
        (r.onfinish = () => o.current()),
        () => {
          (window.clearTimeout(i), n.forEach((e) => e.cancel()));
        }
      );
    }, []),
    (0, r.jsx)(`g`, {
      className: `ui-artrc__light`,
      children: e.map((e, t) =>
        e.d
          ? Array.from({ length: y }, (n, i) =>
              (0, r.jsx)(
                `path`,
                {
                  ref: (e) => {
                    (a.current[t] ??= [])[i] = e;
                  },
                  d: e.d,
                },
                `${t}-${i}`,
              ),
            )
          : null,
      ),
    })
  );
}
var b = 950,
  x = 208,
  S = {
    k: 1,
    v1: [926.8, 565.8],
    c: [302.1, 297.3],
    l: [291.3, 291.3],
    bottom: 1222.8,
    r: [3155.8, 361.3],
    v4: [2493.8, 565.8],
    v3: [2189.3, 565.8],
    m2: [1898.8, 428.8],
    m1: [1510.8, 428.8],
    v2: [1230.8, 565.8],
  },
  C = {
    k: 0.8427,
    v1: [781.039, 476.815],
    c: [254.588, 250.543],
    l: [245.486, 245.486],
    bottom: 1030.49,
    r: [2659.48, 304.477],
    v4: [2101.59, 476.815],
    v3: [1844.98, 476.815],
    m2: [1600.17, 361.361],
    m1: [1273.19, 361.361],
    v2: [1037.23, 476.815],
  },
  w = (e, t) => {
    let n = {
        l: 110 * Math.sin(t),
        m: -110 * Math.sin(t + 0.5),
        r: 110 * Math.sin(t + 1),
        vL: 80 * Math.sin(t + Math.PI / 2 + 0.25),
        vR: 80 * Math.sin(t - Math.PI / 2 + 0.75),
      },
      r = (t, n) => (t[1] + n * e.k).toFixed(1);
    return `M${e.v1[0]} ${r(e.v1, n.vL)}C${e.v1[0]} ${r(e.v1, n.vL)} ${e.c[0]} ${r(e.c, n.l)} ${e.l[0]} ${r(e.l, n.l)}V${e.bottom}H${e.r[0]}V${r(e.r, n.r)}L${e.v4[0]} ${r(e.v4, n.vR)}H${e.v3[0]}V${r(e.v3, n.vR)}L${e.m2[0]} ${r(e.m2, n.m)}H${e.m1[0]}V${r(e.m1, n.m)}L${e.v2[0]} ${r(e.v2, n.vL)}H${e.v1[0]}V${r(e.v1, n.vL)}Z`;
  },
  T = 0;
function ae({ side: e }) {
  let t = (0, n.useRef)(`ui-artrc-gf${++T}`).current,
    i = (0, n.useRef)(null),
    a = (0, n.useRef)(null);
  return (
    (0, n.useEffect)(() => {
      let e = 0,
        t = performance.now(),
        n = (r) => {
          let o = ((r - t) / 1100) * Math.PI * 2;
          (i.current?.setAttribute(`d`, w(S, o)),
            a.current?.setAttribute(`d`, w(C, o)),
            r - t < b && (e = requestAnimationFrame(n)));
        };
      return ((e = requestAnimationFrame(n)), () => cancelAnimationFrame(e));
    }, []),
    (0, r.jsx)(`span`, {
      className: `ui-artrc__got`,
      "data-side": e,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`span`, {
        className: `ui-artrc__floor`,
        children: (0, r.jsx)(`span`, {
          className: `ui-artrc__floor-turn`,
          children: (0, r.jsxs)(`span`, {
            className: `ui-artrc__floor-rise`,
            children: [
              (0, r.jsx)(`span`, {
                className: `ui-artrc__gf ui-artrc__gf--color`,
                children: (0, r.jsx)(`span`, {
                  className: `ui-artrc__gf-bleed`,
                  children: (0, r.jsxs)(`svg`, {
                    viewBox: `0 0 3447.1 1514.1`,
                    preserveAspectRatio: `none`,
                    children: [
                      (0, r.jsx)(`defs`, {
                        children: (0, r.jsxs)(`linearGradient`, {
                          id: `${t}-fill`,
                          x1: `1723.8`,
                          y1: `423.3`,
                          x2: `1723.8`,
                          y2: `894.3`,
                          gradientUnits: `userSpaceOnUse`,
                          children: [
                            (0, r.jsx)(`stop`, {
                              style: { stopColor: `var(--ui-artrc-floor-1)` },
                            }),
                            (0, r.jsx)(`stop`, {
                              offset: `0.302885`,
                              style: { stopColor: `var(--ui-artrc-floor-2)` },
                            }),
                            (0, r.jsx)(`stop`, {
                              offset: `0.673077`,
                              style: { stopColor: `var(--ui-artrc-floor-3)` },
                            }),
                          ],
                        }),
                      }),
                      (0, r.jsx)(`path`, {
                        ref: i,
                        d: w(S, 0),
                        fill: `url(#${t}-fill)`,
                      }),
                    ],
                  }),
                }),
              }),
              (0, r.jsx)(`span`, {
                className: `ui-artrc__gf ui-artrc__gf--light`,
                children: (0, r.jsx)(`span`, {
                  className: `ui-artrc__gf-bleed`,
                  children: (0, r.jsx)(`svg`, {
                    viewBox: `0 0 2904.96 1275.97`,
                    preserveAspectRatio: `none`,
                    children: (0, r.jsx)(`path`, {
                      ref: a,
                      d: w(C, 0),
                      fill: `#fff`,
                      fillOpacity: `0.8`,
                    }),
                  }),
                }),
              }),
            ],
          }),
        }),
      }),
    })
  );
}
var E = (e) => `calc(${e} * 100cqw / 2200)`;
function oe({
  request: e,
  team: t,
  colorOf: n,
  at: i,
  onClose: a,
  onReroute: o,
  ref: l,
}) {
  let u = [...t].sort(
      (t, n) =>
        (e.scores?.[n.id] ?? (n.id === e.to ? (e.confidence ?? 0) : 0)) -
        (e.scores?.[t.id] ?? (t.id === e.to ? (e.confidence ?? 0) : 0)),
    ),
    d = (t) => e.scores?.[t.id] ?? (t.id === e.to ? e.confidence : void 0);
  return (0, r.jsxs)(`div`, {
    ref: l,
    popover: `manual`,
    role: `dialog`,
    "aria-label": e.title,
    className: `ui-artrc__panel`,
    "data-side": i?.side,
    style: {
      left: i?.x ?? -9999,
      top: i?.y ?? -9999,
      width: i?.w,
      visibility: i ? void 0 : `hidden`,
    },
    onKeyDown: (e) => {
      e.key === `Escape` && (e.stopPropagation(), a());
    },
    children: [
      (0, r.jsxs)(`div`, {
        className: `ui-artrc__panel-head`,
        children: [
          (0, r.jsx)(`span`, {
            className: `ui-artrc__panel-name`,
            dir: `auto`,
            title: e.title,
            children: e.title || `Untitled`,
          }),
          (0, r.jsx)(`button`, {
            type: `button`,
            className: `ui-artrc__panel-close`,
            "aria-label": `Close`,
            onClick: a,
            children: (0, r.jsx)(ee, {}),
          }),
        ],
      }),
      e.preview
        ? (0, r.jsx)(`p`, {
            className: `ui-artrc__panel-task`,
            dir: `auto`,
            children: e.preview,
          })
        : null,
      (0, r.jsx)(`div`, {
        className: `ui-artrc__scores`,
        role: o ? `group` : `list`,
        "aria-label": `Scores`,
        children: u.map((t) => {
          let i = d(t),
            a = (0, r.jsxs)(r.Fragment, {
              children: [
                (0, r.jsx)(`span`, {
                  className: `ui-artrc__score-mark`,
                  "aria-hidden": `true`,
                  children: (0, r.jsx)(ne, { agent: t }),
                }),
                (0, r.jsx)(`span`, {
                  className: `ui-artrc__score-name`,
                  dir: `auto`,
                  children: t.name,
                }),
                (0, r.jsx)(`span`, {
                  className: `ui-artrc__score-bar`,
                  "aria-hidden": `true`,
                  children: (0, r.jsx)(`i`, {
                    style: { width: `${c(i) ? s(i) : 0}%` },
                  }),
                }),
                (0, r.jsx)(`span`, {
                  className: `ui-artrc__score-num`,
                  children: c(i) ? `${s(i)}%` : `—`,
                }),
              ],
            }),
            l = { "--ui-artrc-c": n.get(t.id) };
          return o
            ? (0, r.jsx)(
                `button`,
                {
                  type: `button`,
                  className: `ui-artrc__score`,
                  "data-to": t.id === e.to ? `` : void 0,
                  "aria-pressed": t.id === e.to,
                  "aria-label": `${t.id === e.to ? `Sent to` : `Send to`} ${t.name}${c(i) ? `, ${s(i)}%` : ``}`,
                  style: l,
                  onClick: () => t.id !== e.to && o(t.id),
                  children: a,
                },
                t.id,
              )
            : (0, r.jsx)(
                `div`,
                {
                  role: `listitem`,
                  className: `ui-artrc__score`,
                  "data-to": t.id === e.to ? `` : void 0,
                  style: l,
                  children: a,
                },
                t.id,
              );
        }),
      }),
      e.reason
        ? (0, r.jsx)(`p`, {
            className: `ui-artrc__reason`,
            dir: `auto`,
            children: e.reason,
          })
        : null,
    ],
  });
}
var D = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 1200 1200`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        fill: `#D97757`,
        d: `M 233.959793 800.214905 L 468.644287 668.536987 L 472.590637 657.100647 L 468.644287 650.738403 L 457.208069 650.738403 L 417.986633 648.322144 L 283.892639 644.69812 L 167.597321 639.865845 L 54.926208 633.825623 L 26.577238 627.785339 L 3.3e-05 592.751709 L 2.73832 575.27533 L 26.577238 559.248352 L 60.724873 562.228149 L 136.187973 567.382629 L 249.422867 575.194763 L 331.570496 580.026978 L 453.261841 592.671082 L 472.590637 592.671082 L 475.328857 584.859009 L 468.724915 580.026978 L 463.570557 575.194763 L 346.389313 495.785217 L 219.543671 411.865906 L 153.100723 363.543762 L 117.181267 339.060425 L 99.060455 316.107361 L 91.248367 266.01355 L 123.865784 230.093994 L 167.677887 233.073853 L 178.872513 236.053772 L 223.248367 270.201477 L 318.040283 343.570496 L 441.825592 434.738342 L 459.946411 449.798706 L 467.194672 444.64447 L 468.080597 441.020203 L 459.946411 427.409485 L 392.617493 305.718323 L 320.778564 181.932983 L 288.80542 130.630859 L 280.348999 99.865845 C 277.369171 87.221436 275.194641 76.590698 275.194641 63.624268 L 312.322174 13.20813 L 332.8591 6.604126 L 382.389313 13.20813 L 403.248352 31.328979 L 434.013519 101.71814 L 483.865753 212.537048 L 561.181274 363.221497 L 583.812134 407.919434 L 595.892639 449.315491 L 600.40271 461.959839 L 608.214783 461.959839 L 608.214783 454.711609 L 614.577271 369.825623 L 626.335632 265.61084 L 637.771851 131.516846 L 641.718201 93.745117 L 660.402832 48.483276 L 697.530334 24.000122 L 726.52356 37.852417 L 750.362549 72 L 747.060486 94.067139 L 732.886047 186.201416 L 705.100708 330.52356 L 686.979919 427.167847 L 697.530334 427.167847 L 709.61084 415.087341 L 758.496704 350.174561 L 840.644348 247.490051 L 876.885925 206.738342 L 919.167847 161.71814 L 946.308838 140.29541 L 997.61084 140.29541 L 1035.38269 196.429626 L 1018.469849 254.416199 L 965.637634 321.422852 L 921.825562 378.201538 L 859.006714 462.765259 L 819.785278 530.41626 L 823.409424 535.812073 L 832.75177 534.92627 L 974.657776 504.724915 L 1051.328979 490.872559 L 1142.818848 475.167786 L 1184.214844 494.496582 L 1188.724854 514.147644 L 1172.456421 554.335693 L 1074.604126 578.496765 L 959.838989 601.449829 L 788.939636 641.879272 L 786.845764 643.409485 L 789.261841 646.389343 L 866.255127 653.637634 L 899.194702 655.409424 L 979.812134 655.409424 L 1129.932861 666.604187 L 1169.154419 692.537109 L 1192.671265 724.268677 L 1188.724854 748.429688 L 1128.322144 779.194641 L 1046.818848 759.865845 L 856.590759 714.604126 L 791.355774 698.335754 L 782.335693 698.335754 L 782.335693 703.731567 L 836.69812 756.885986 L 936.322205 846.845581 L 1061.073975 962.81897 L 1067.436279 991.490112 L 1051.409424 1014.120911 L 1034.496704 1011.704712 L 924.885986 929.234924 L 882.604126 892.107544 L 786.845764 811.48999 L 780.483276 811.48999 L 780.483276 819.946289 L 802.550415 852.241699 L 919.087341 1027.409424 L 925.127625 1081.127686 L 916.671204 1098.604126 L 886.469849 1109.154419 L 853.288696 1103.114136 L 785.073914 1007.355835 L 714.684631 899.516785 L 657.906067 802.872498 L 650.979858 806.81897 L 617.476624 1167.704834 L 601.771851 1186.147705 L 565.530212 1200 L 535.328857 1177.046997 L 519.302124 1139.919556 L 535.328857 1066.550537 L 554.657776 970.792053 L 570.362488 894.68457 L 584.536926 800.134277 L 592.993347 768.724976 L 592.429626 766.630859 L 585.503479 767.516968 L 514.22821 865.369263 L 405.825531 1011.865906 L 320.053711 1103.677979 L 299.516815 1111.812256 L 263.919525 1093.369263 L 267.221497 1060.429688 L 287.114136 1031.114136 L 405.825531 880.107361 L 477.422913 786.52356 L 523.651062 732.483276 L 523.328918 724.671265 L 520.590698 724.671265 L 205.288605 929.395935 L 149.154434 936.644409 L 124.993355 914.01355 L 127.973183 876.885986 L 139.409409 864.80542 L 234.201385 799.570435 L 233.879227 799.8927 Z`,
      }),
    }),
  ce = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `currentColor`,
      "aria-hidden": `true`,
      style: { color: `var(--ui-artrc-strong, #000)` },
      children: (0, r.jsx)(`path`, {
        d: `M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z`,
      }),
    }),
  O = () => {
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
  k = {
    id: `router`,
    name: `Router`,
    model: `Claude Haiku`,
    modelLogo: (0, r.jsx)(D, {}),
  },
  A = {
    billing: {
      name: `Billing`,
      model: `Claude Sonnet`,
      modelLogo: (0, r.jsx)(D, {}),
      status: `idle`,
      activity: `Waiting for work`,
      load: 0.2,
      queue: 1,
    },
    tech: {
      name: `Tech support`,
      model: `GPT-5`,
      modelLogo: (0, r.jsx)(ce, {}),
      status: `idle`,
      activity: `Waiting for work`,
      load: 0.35,
      queue: 2,
    },
    sales: {
      name: `Sales`,
      model: `Gemini 2.5 Flash`,
      modelLogo: (0, r.jsx)(O, {}),
      status: `idle`,
      activity: `Waiting for work`,
      load: 0.1,
      queue: 0,
    },
    human: {
      name: `Support lead`,
      model: `Human`,
      human: !0,
      status: `idle`,
      activity: `Nothing needs you`,
      load: 0,
      queue: 0,
    },
  },
  j = [
    {
      id: `r1`,
      title: `Refund for order #4821`,
      from: `maria@northwind.io`,
      channel: `email`,
      preview: `I was charged twice for the same order – can you refund one?`,
      to: `billing`,
      confidence: 0.94,
      scores: { billing: 0.94, tech: 0.12, sales: 0.08, human: 0.05 },
      reason: `Mentions a double charge and an order number – a billing case.`,
      working: `Refunding order #4821`,
      tags: [`Refund`],
    },
    {
      id: `r2`,
      title: `Can't log in after reset`,
      from: `Jonas · Chat`,
      channel: `chat`,
      preview: `The reset link opens, but the new password never works.`,
      to: `tech`,
      confidence: 0.9,
      scores: { tech: 0.9, billing: 0.06, sales: 0.03, human: 0.08 },
      reason: `Login and password reset – the tech agent has the auth tools.`,
      working: `Checking the reset token`,
      tags: [`Auth`, { label: `Urgent`, color: `var(--artr-red)` }],
    },
    {
      id: `r3`,
      title: `Pricing for 300 seats`,
      from: `Acme · Ticket`,
      channel: `ticket`,
      preview: `We'd like an offer for 300 seats with SSO and yearly billing.`,
      to: `sales`,
      confidence: 0.92,
      scores: { sales: 0.92, billing: 0.31, tech: 0.07, human: 0.1 },
      reason: `A large seat count and a request for an offer – sales.`,
      working: `Drafting an offer for Acme`,
      tags: [{ label: `Enterprise`, color: `var(--artr-violet)` }, `SSO`],
    },
    {
      id: `r4`,
      title: `Delete all my data`,
      from: `lena@fastmail.com`,
      channel: `email`,
      preview: `Under GDPR, please delete my account and every record you hold.`,
      to: `human`,
      confidence: 0.48,
      scores: { human: 0.48, tech: 0.41, billing: 0.22, sales: 0.02 },
      reason: `A legal request with a deadline – too unsure to hand to an agent, so a person decides.`,
      working: `Review a GDPR deletion request`,
      tags: [`GDPR`],
    },
  ],
  M = [
    {
      id: `e2`,
      title: `Invoice address change`,
      from: `Kai · Chat`,
      channel: `chat`,
      preview: `Please put our new office on future invoices.`,
      status: `routed`,
      to: `billing`,
      confidence: 0.96,
      scores: { billing: 0.96, sales: 0.1 },
      reason: `Invoices – billing.`,
      tags: [`Invoice`],
    },
    {
      id: `e1`,
      title: `API returns 502`,
      from: `Bolt · Ticket`,
      channel: `ticket`,
      preview: `Our webhook calls fail with 502 since this morning.`,
      status: `routed`,
      to: `tech`,
      confidence: 0.88,
      scores: { tech: 0.88, billing: 0.04 },
      reason: `An API error – tech support.`,
      tags: [{ label: `Outage`, color: `var(--artr-red)` }, `API`],
    },
  ],
  N = [
    [`new`, 900],
    [`routing`, 1700],
    [`routed`, 2600],
  ],
  P = () =>
    typeof window < `u` &&
    !!window.matchMedia?.(`(prefers-reduced-motion: reduce)`).matches;
function F() {
  let [e, t] = (0, n.useState)(() =>
      P() ? { i: j.length - 1, s: 2 } : { i: -1, s: 2 },
    ),
    [i, a] = (0, n.useState)(0),
    [o, s] = (0, n.useState)({}),
    [c, l] = (0, n.useState)(!1);
  (0, n.useEffect)(() => {
    if (c || P()) return;
    let r = e.i === j.length - 1 && e.s === N.length - 1,
      i = e.i < 0 ? 1200 : r ? 4200 : N[e.s][1],
      o = setTimeout(
        () =>
          (0, n.startTransition)(() => {
            r
              ? (t({ i: -1, s: 2 }), s({}), a((e) => e + 1))
              : e.s === N.length - 1
                ? t({ i: e.i + 1, s: 0 })
                : t({ i: e.i, s: e.s + 1 });
          }),
        i,
      );
    return () => clearTimeout(o);
  }, [e, c]);
  let u = [];
  j.slice(0, e.i + 1).forEach((t, n) => {
    let r = n < e.i ? `routed` : N[e.s][0],
      i = o[t.id] ?? t.to,
      a = r === `routed` ? (i === `human` ? `escalated` : `routed`) : r,
      s = !!o[t.id];
    u.unshift({
      ...t,
      status: a,
      to: r === `routed` ? i : void 0,
      confidence: r === `new` || s ? void 0 : t.confidence,
      scores: r === `routed` ? t.scores : void 0,
      reason: s ? `Moved here by hand.` : t.reason,
    });
  });
  let d = e.s === N.length - 1 ? j[e.i + 1] : void 0;
  (d &&
    u.unshift({
      ...d,
      status: `new`,
      to: void 0,
      confidence: void 0,
      scores: void 0,
    }),
    u.push(
      ...M.map((e) =>
        o[e.id]
          ? {
              ...e,
              to: o[e.id],
              confidence: void 0,
              reason: `Moved here by hand.`,
              status: o[e.id] === `human` ? `escalated` : `routed`,
            }
          : e,
      ),
    ));
  let f = u.find((e) => e.status === `routed` || e.status === `escalated`),
    p = u.find((e) => e.status === `routing`),
    m = Object.entries(A).map(([e, t]) => {
      let n = u.filter(
          (t) => t.to === e && t.status !== `new` && t.status !== `routing`,
        ).length,
        r = f && f.to === e ? j.find((e) => e.id === f.id) : void 0;
      return r
        ? {
            id: e,
            ...t,
            status: e === `human` ? `waiting` : `active`,
            activity: r.working,
            load: Math.min(1, (t.load ?? 0) + 0.25),
            queue: (t.queue ?? 0) + n,
          }
        : {
            id: e,
            ...t,
            queue:
              (t.queue ?? 0) +
              Math.max(0, n - +(e === `tech` || e === `billing`)),
          };
    }),
    h = {
      ...k,
      status: p ? `active` : `idle`,
      activity: p ? `Reading “${p.title}”` : `Waiting for requests`,
    };
  return (0, r.jsx)(`div`, {
    className: `artr-demo`,
    onFocus: (e) =>
      l(e.target instanceof HTMLElement && e.target.matches(`:focus-visible`)),
    onBlur: (e) => {
      e.currentTarget.contains(e.relatedTarget) || l(!1);
    },
    children: (0, r.jsx)(
      re,
      {
        title: `Support inbox`,
        router: h,
        agents: m,
        requests: u,
        onReroute: (e, t) => s((n) => ({ ...n, [e.id]: t })),
      },
      i,
    ),
  });
}
export const AgentRouterDemo = F;
export default AgentRouterDemo;
