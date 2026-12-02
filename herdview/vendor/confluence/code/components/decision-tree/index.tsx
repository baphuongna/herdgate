// @ts-nocheck
"use client";
// Reconstructed from the public affectUI demo bundle for decision-tree.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

const n = React,
  r = JSXRuntime,
  i = { high: `High risk`, medium: `Medium risk`, low: `Low risk` },
  a = (e) => (e.match(/[\p{L}\p{N}]/u)?.[0] ?? ``).toUpperCase() || `AI`,
  o = new Intl.NumberFormat(`en-US`),
  s = 1500,
  c = 2600,
  l = 280,
  u = (e) => (e === void 0 ? [] : typeof e == `string` ? [e] : e),
  d = () =>
    typeof window < `u` &&
    window.matchMedia(`(prefers-reduced-motion: reduce)`).matches,
  f = (e) =>
    e.options.flatMap((e) =>
      e.next
        ? e.next.options.flatMap((e) => e.effects ?? [])
        : (e.effects ?? []),
    ),
  p = () =>
    (0, r.jsx)(`svg`, {
      width: `16`,
      height: `16`,
      viewBox: `0 0 24 24`,
      fill: `none`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        d: `M5 14L8.5 17.5L19 6.5`,
        stroke: `currentColor`,
        strokeLinecap: `round`,
        strokeLinejoin: `round`,
        strokeWidth: `1.8`,
      }),
    }),
  m = () =>
    (0, r.jsxs)(`svg`, {
      width: `14`,
      height: `14`,
      viewBox: `0 0 24 24`,
      fill: `none`,
      "aria-hidden": `true`,
      children: [
        (0, r.jsx)(`path`, {
          d: `M13.9248 21H10.0752C5.44476 21 3.12955 21 2.27636 19.4939C1.42317 17.9879 2.60736 15.9914 4.97574 11.9985L6.90057 8.75333C9.17559 4.91778 10.3131 3 12 3C13.6869 3 14.8244 4.91777 17.0994 8.75332L19.0243 11.9985C21.3926 15.9914 22.5768 17.9879 21.7236 19.4939C20.8704 21 18.5552 21 13.9248 21Z`,
          stroke: `currentColor`,
          strokeLinecap: `round`,
          strokeLinejoin: `round`,
          strokeWidth: `1.8`,
        }),
        (0, r.jsx)(`path`, {
          d: `M12 9V13`,
          stroke: `currentColor`,
          strokeLinecap: `round`,
          strokeLinejoin: `round`,
          strokeWidth: `2`,
        }),
        (0, r.jsx)(`path`, {
          d: `M12 16.8V17`,
          stroke: `currentColor`,
          strokeLinecap: `round`,
          strokeLinejoin: `round`,
          strokeWidth: `2.4`,
        }),
      ],
    }),
  ee = () =>
    (0, r.jsxs)(`svg`, {
      width: `16`,
      height: `16`,
      viewBox: `0 0 16 16`,
      fill: `none`,
      "aria-hidden": `true`,
      children: [
        (0, r.jsx)(`circle`, {
          cx: `3.5`,
          cy: `8`,
          r: `2`,
          stroke: `currentColor`,
          strokeWidth: `1.4`,
        }),
        (0, r.jsx)(`circle`, {
          cx: `12.5`,
          cy: `3.5`,
          r: `2`,
          stroke: `currentColor`,
          strokeWidth: `1.4`,
        }),
        (0, r.jsx)(`circle`, {
          cx: `12.5`,
          cy: `12.5`,
          r: `2`,
          stroke: `currentColor`,
          strokeWidth: `1.4`,
        }),
        (0, r.jsx)(`path`, {
          d: `M5.5 8H7.5C8.3 8 8.5 7.6 8.5 6.8V5C8.5 4 9 3.5 10 3.5H10.5M8.5 8.2V11C8.5 12 9 12.5 10 12.5H10.5`,
          stroke: `currentColor`,
          strokeLinecap: `round`,
          strokeWidth: `1.4`,
        }),
      ],
    }),
  te = ({ size: e = 16 }) =>
    (0, r.jsxs)(`svg`, {
      width: e,
      height: e,
      viewBox: `0 0 24 24`,
      fill: `none`,
      "aria-hidden": `true`,
      children: [
        (0, r.jsx)(`path`, {
          d: `M18.9905 19H19M18.9905 19C18.3678 19.6175 17.2393 19.4637 16.4479 19.4637C15.4765 19.4637 15.0087 19.6537 14.3154 20.347C13.7251 20.9374 12.9337 22 12 22C11.0663 22 10.2749 20.9374 9.68457 20.347C8.99128 19.6537 8.52349 19.4637 7.55206 19.4637C6.76068 19.4637 5.63218 19.6175 5.00949 19C4.38181 18.3776 4.53628 17.2444 4.53628 16.4479C4.53628 15.4414 4.31616 14.9786 3.59938 14.2618C2.53314 13.1956 2.00002 12.6624 2 12C2.00001 11.3375 2.53312 10.8044 3.59935 9.73817C4.2392 9.09832 4.53628 8.46428 4.53628 7.55206C4.53628 6.76065 4.38249 5.63214 5 5.00944C5.62243 4.38178 6.7556 4.53626 7.55208 4.53626C8.46427 4.53626 9.09832 4.2392 9.73815 3.59937C10.8044 2.53312 11.3375 2 12 2C12.6625 2 13.1956 2.53312 14.2618 3.59937C14.9015 4.23907 15.5355 4.53626 16.4479 4.53626C17.2393 4.53626 18.3679 4.38247 18.9906 5C19.6182 5.62243 19.4637 6.75559 19.4637 7.55206C19.4637 8.55858 19.6839 9.02137 20.4006 9.73817C21.4669 10.8044 22 11.3375 22 12C22 12.6624 21.4669 13.1956 20.4006 14.2618C19.6838 14.9786 19.4637 15.4414 19.4637 16.4479C19.4637 17.2444 19.6182 18.3776 18.9905 19Z`,
          stroke: `currentColor`,
          strokeWidth: `1.6`,
        }),
        (0, r.jsx)(`path`, {
          d: `M9 12.8929C9 12.8929 10.2 13.5447 10.8 14.5C10.8 14.5 12.6 10.75 15 9.5`,
          stroke: `currentColor`,
          strokeLinecap: `round`,
          strokeLinejoin: `round`,
          strokeWidth: `1.6`,
        }),
      ],
    });
function h({
  decisions: e,
  onChoose: t,
  allowOther: h = !0,
  title: re = `Decisions`,
  ref: ie,
  className: g,
}) {
  let _ = `${(0, n.useId)()}-tip`,
    v = (0, n.useRef)(null),
    y = (0, n.useRef)(null),
    b = (0, n.useRef)(null),
    x = (0, n.useRef)(null),
    S = (0, n.useRef)(null),
    C = (0, n.useRef)(null),
    w = (0, n.useRef)(null),
    T = (0, n.useRef)(new Map()),
    E = (0, n.useRef)(new Map()),
    D = (0, n.useRef)([]),
    O = (e, t) => {
      D.current.push(window.setTimeout(e, t));
    };
  (0, n.useEffect)(
    () => () => D.current.forEach((e) => window.clearTimeout(e)),
    [],
  );
  let k = (e) => (t) => {
      t ? T.current.set(e, t) : T.current.delete(e);
    },
    [A, ae] = (0, n.useState)({}),
    [j, M] = (0, n.useState)(null),
    [N, P] = (0, n.useState)(null),
    [F, I] = (0, n.useState)(null),
    [L, R] = (0, n.useState)(!1),
    [oe, se] = (0, n.useState)(``),
    [ce, z] = (0, n.useState)(null),
    [le, B] = (0, n.useState)(null),
    [V, ue] = (0, n.useState)(null),
    [de, H] = (0, n.useState)(``),
    [U, fe] = (0, n.useState)(!1),
    pe = new Map(),
    me = new Map();
  for (let t of e) {
    let e = me.get(t.id) ?? 0;
    (me.set(t.id, e + 1), pe.set(t, e ? `${t.id}#${e}` : t.id));
  }
  let W = (e) => pe.get(e) ?? e.id,
    G = e.filter((e) => !A[W(e)]),
    he = (0, n.useRef)(0),
    ge = G.findIndex((e) => W(e) === j),
    K = ge >= 0 ? ge : Math.min(he.current, G.length - 1),
    q = K >= 0 ? G[K] : void 0,
    _e = e.length,
    ve = Object.keys(A).length;
  ((0, n.useLayoutEffect)(() => {
    ((he.current = Math.max(0, K)), q && W(q) !== j && M(W(q)));
  }),
    (0, n.useLayoutEffect)(() => {
      (P(null), I(null), R(!1), se(``), z(null), B(null));
    }, [q && W(q)]),
    (0, n.useLayoutEffect)(() => {
      let e = v.current;
      if (!e) return;
      fe(e.clientWidth < 640);
      let t = new ResizeObserver(() => fe(e.clientWidth < 640));
      return (t.observe(e), () => t.disconnect());
    }, []));
  let J = (e) => {
      (ue(e), O(() => ue((t) => (t === e ? null : t)), 220));
    },
    ye = (e, t) => {
      let n = d() ? 0 : l;
      (O(() => I((t) => (t && t.id === W(e) ? { ...t, leaving: !0 } : t)), t),
        O(() => {
          (ae((t) => ({ ...t, [W(e)]: !0 })),
            v.current?.contains(document.activeElement) &&
              requestAnimationFrame(() =>
                v.current?.focus({ preventScroll: !0 }),
              ));
        }, t + n));
    },
    Y =
      q && F?.id === W(q) && F.other === void 0 && F.j === void 0
        ? q.options[F.i]?.next
        : void 0,
    X = (e) => {
      if (!q) return;
      let n = q;
      if (Y && F) {
        let r = Y.options[e];
        if (!r) return;
        (J(`sopt:${F.i}:${e}`),
          P(null),
          z(null),
          I({ ...F, j: e }),
          H(
            `${r.label} – picked. ${n.agent.trim() || `The agent`} goes ahead.`,
          ),
          t?.(n, {
            index: F.i,
            option: n.options[F.i],
            then: { index: e, option: r },
          }),
          ye(n, s));
        return;
      }
      if (F) return;
      if (h && e === n.options.length) {
        (J(`other`),
          R(!0),
          P(e),
          requestAnimationFrame(() => S.current?.focus({ preventScroll: !0 })));
        return;
      }
      let r = n.options[e];
      if (r) {
        if ((J(`opt:${e}`), P(null), z(null), I({ id: W(n), i: e }), r.next)) {
          H(`${r.label} – picked. Next: ${r.next.question}`);
          return;
        }
        (H(`${r.label} – picked. ${n.agent.trim() || `The agent`} goes ahead.`),
          t?.(n, { index: e, option: r }),
          ye(n, s));
      }
    },
    be = () => {
      let e = oe.trim();
      if (!q || !e || F) return;
      let n = q;
      (J(`send`),
        I({ id: W(n), i: n.options.length, other: e }),
        H(`Sent to the ${(n.agent.trim() || `Agent`).toLowerCase()}: ${e}`),
        Promise.resolve(t?.(n, { other: e })).then((e) => {
          (O(() => {
            let t = e || `Got it – I'll take it from here.`;
            (I((e) => (e && e.id === W(n) ? { ...e, answer: t } : e)),
              H(`${n.agent.trim() || `Agent`}: ${t}`));
          }, 700),
            ye(n, c));
        }));
    },
    Z = (e) => {
      G.length < 2 || !q || F || M(W(G[(K + e + G.length) % G.length]));
    },
    xe = q
      ? f(q)
          .flatMap((e) => u(e))
          .filter((e) => typeof e != `string`)
      : [],
    Se = () =>
      xe.length &&
      z((e) => (e === null ? 0 : e + 1 >= xe.length ? null : e + 1));
  (0, n.useImperativeHandle)(ie, () => ({
    hover: (e) => (!F || Y) && P(e),
    choose: X,
    setOther: (e) => {
      (L || R(!0), se(e));
    },
    send: be,
    next: () => Z(1),
    previous: () => Z(-1),
    peek: (e) => z(e),
  }));
  let Ce = (e) => {
      if (
        e.defaultPrevented ||
        e.nativeEvent.isComposing ||
        !q ||
        e.target.closest(`textarea, input`) ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey
      )
        return;
      let t = (t) => {
          (e.preventDefault(), t());
        },
        n = Number(e.key),
        r = Y ? Y.options.length : q.options.length + +!!h;
      if (n >= 1 && n <= r) return t(() => X(n - 1));
      let i = {
        arrowright: () => Z(1),
        j: () => Z(1),
        arrowleft: () => Z(-1),
        k: () => Z(-1),
        f: () => void Se(),
        escape: () => (ce === null ? R(!1) : z(null)),
      }[e.key.toLowerCase()];
      i && t(i);
    },
    [we, Te] = (0, n.useState)([]),
    [Ee, De] = (0, n.useState)({ w: 0, h: 0 });
  ((0, n.useLayoutEffect)(() => {
    let e = b.current;
    if (!e || !q) return;
    let t = () => {
      let t = (e) => {
          let t = 0,
            n = 0;
          for (let r = e; r; r = r.offsetParent)
            ((t += r.offsetLeft), (n += r.offsetTop));
          return { l: t, t: n };
        },
        n = t(e),
        r = (e) => {
          let r = T.current.get(e);
          if (!r || !r.offsetParent) return null;
          let i = t(r),
            a = i.l - n.l,
            o = i.t - n.t;
          return {
            l: a,
            t: o,
            r: a + r.offsetWidth,
            b: o + r.offsetHeight,
            h: r.offsetHeight,
          };
        },
        i = (e, t, n, r) => {
          let i = r - t;
          if (Math.abs(i) < 2) return `M${e} ${t}H${n}`;
          let a = Math.round(e + (n - e) / 2),
            o = Math.min(8, Math.abs(i) / 2, (n - e) / 2),
            s = Math.sign(i);
          return `M${e} ${t}H${a - o}Q${a} ${t} ${a} ${t + s * o}V${r - s * o}Q${a} ${r} ${a + o} ${r}H${n}`;
        },
        a = (e, t, n, r) => {
          if (n - e < 2) return `M${e} ${t}V${r}`;
          let i = Math.min(8, (r - t) / 2, (n - e) / 2);
          return `M${e} ${t}V${r - i}Q${e} ${r} ${e + i} ${r}H${n}`;
        },
        o = r(`root`);
      if (!o) return;
      let s = [],
        c = q.options.length + +!!h;
      for (let e = 0; e < c; e++) {
        let t = r(`opt:${e}`);
        if (!t) continue;
        let n = e === q.options.length ? t.t + 18 : t.t + t.h / 2;
        s.push({
          id: `b${e}`,
          b: e,
          kind: `branch`,
          d: U
            ? a(o.l + 18, o.b, t.l, t.t + Math.min(18, t.h / 2))
            : i(o.r, o.t + o.h / 2, t.l, n),
        });
        let c = r(`leaf:${e}`) ?? r(`subq:${e}`);
        c &&
          s.push({
            id: `l${e}`,
            b: e,
            kind: `leaf`,
            d: U
              ? a(t.l + 16, t.b, c.l, c.t + Math.min(14, c.h / 2))
              : i(t.r, t.t + t.h / 2, c.l, c.t + c.h / 2),
          });
        let l = r(`subq:${e}`),
          u = q.options[e]?.next?.options ?? [];
        l &&
          u.forEach((t, n) => {
            let i = r(`sopt:${e}:${n}`);
            i &&
              s.push({
                id: `s${e}-${n}`,
                b: e,
                s: n,
                kind: `sub`,
                d: a(l.l + 14, l.b, i.l, i.t + Math.min(16, i.h / 2)),
              });
          });
      }
      let l = T.current.get(`out`);
      if (l && F) {
        let t =
          (F.j === void 0 ? null : r(`sopt:${F.i}:${F.j}`)) ??
          r(`leaf:${F.i}`) ??
          r(`opt:${F.i}`);
        if (t && F.other !== void 0 && !U) {
          ((l.style.left = `${t.r + 24}px`),
            (l.style.maxWidth = `${Math.max(120, Math.min(280, e.clientWidth - (t.r + 24)))}px`),
            (l.style.top = `${t.t}px`));
          let n = r(`out`);
          s.push({
            id: `o`,
            b: F.i,
            kind: `out`,
            d: i(t.r, t.t + 18, n.l, n.t + 18),
          });
        } else if (t) {
          ((l.style.left = `${t.l + 24}px`),
            (l.style.maxWidth = `${Math.max(120, Math.min(280, e.clientWidth - (t.l + 24)))}px`),
            (l.style.top = `${t.b + 14}px`));
          let n = r(`out`);
          s.push({
            id: `o`,
            b: F.i,
            kind: `out`,
            d: a(t.l + 12, t.b, n.l, n.t + Math.min(16, n.h / 2)),
          });
        }
      }
      let u = JSON.stringify(s);
      (Te((e) => (JSON.stringify(e) === u ? e : s)),
        De((t) =>
          t.w === e.scrollWidth && t.h === e.scrollHeight
            ? t
            : { w: e.scrollWidth, h: e.scrollHeight },
        ));
    };
    t();
    let n = new ResizeObserver(t);
    n.observe(e);
    for (let e of T.current.values()) n.observe(e);
    return () => n.disconnect();
  }),
    (0, n.useLayoutEffect)(() => {
      let e = C.current,
        t = w.current,
        n = S.current;
      if (!e || !t || !n) return;
      let r = Math.min(Math.max(t.offsetHeight, 52), 72);
      (e.style.height || (e.style.height = `32px`),
        requestAnimationFrame(() => {
          e.style.height = `${r}px`;
        }));
      let i = t.offsetHeight > 72;
      ((n.style.overflowY = i ? `auto` : `hidden`),
        i && (n.scrollTop = n.scrollHeight));
    }));
  let Q = le ?? ce,
    Oe = !F || !!Y,
    $ = Q !== null && Oe ? xe[Q] : void 0;
  (0, n.useLayoutEffect)(() => {
    let e = x.current,
      t = y.current,
      n = Q === null ? void 0 : E.current.get(Q);
    if (!e || !t || !n) return;
    let r = t.getBoundingClientRect(),
      i = t.offsetWidth ? r.width / t.offsetWidth : 1,
      a = n.getClientRects(),
      o = a[0] ?? n.getBoundingClientRect(),
      s = a[a.length - 1] ?? o,
      c = e.offsetWidth,
      l = e.offsetHeight,
      u = (o.top - r.top) / i,
      d = (s.bottom - r.top) / i,
      f = (o.left + o.width / 2 - r.left) / i,
      p = d + 8 + l > t.offsetHeight - 4 && u - l - 8 >= 4,
      m = Math.max(10, Math.min(f - c / 2, t.offsetWidth - c - 10));
    ((e.style.top = `${p ? u - l - 8 : d + 8}px`),
      (e.style.left = `${m}px`),
      e.style.setProperty(`--x`, `${f - m}px`),
      (e.dataset.side = p ? `above` : `below`));
  });
  let ke = (e, t) =>
      u(e).map((e, n) => {
        if (typeof e == `string`) return (0, r.jsx)(`span`, { children: e }, n);
        let i = t.n++,
          a = Q === i && Oe;
        return (0, r.jsx)(
          `mark`,
          {
            ref: (e) => {
              e ? E.current.set(i, e) : E.current.delete(i);
            },
            className: `ui-dctc__flag`,
            "data-on": a ? `` : void 0,
            tabIndex: 0,
            "aria-label": `${e.text} – the agent is unsure`,
            "aria-describedby": a ? _ : void 0,
            onMouseEnter: () => B(i),
            onMouseLeave: () => B((e) => (e === i ? null : e)),
            onFocus: () => z(i),
            onBlur: () => z((e) => (e === i ? null : e)),
            children: e.text,
          },
          n,
        );
      }),
    Ae = (e) => {
      let t = { n: 0 },
        n = F?.id === W(e) ? F : null,
        o = e.options.length,
        s = (e) => (n ? n.i !== e : N !== null && N !== e),
        c = (e) => (n ? n.i === e : N === e),
        l = (e) => !!n && n.i === e && n.other === void 0,
        u = (e, t) =>
          l(e) && (n.j === void 0 ? N !== null && N !== t : n.j !== t),
        d = (e, t) => l(e) && (n.j === void 0 ? N === t : n.j === t),
        f =
          !!n && n.other === void 0 && n.j === void 0 && !!e.options[n.i]?.next,
        m = !!n && !f,
        ee = (e) =>
          !!e?.length &&
          (0, r.jsx)(`span`, {
            className: `ui-dctc__apps`,
            "aria-hidden": `true`,
            children: e.map((e, t) =>
              (0, r.jsx)(`span`, { className: `ui-dctc__app`, children: e }, t),
            ),
          }),
        te = (e) =>
          (0, r.jsxs)(`span`, {
            className: `ui-dctc__label`,
            children: [
              e.icon &&
                (0, r.jsx)(`span`, {
                  className: `ui-dctc__icon`,
                  "aria-hidden": `true`,
                  children: e.icon,
                }),
              (0, r.jsx)(`span`, {
                className: `ui-dctc__label-text`,
                dir: `auto`,
                children: e.label,
              }),
            ],
          }),
        ne = (e, t, i) =>
          (0, r.jsxs)(
            `div`,
            {
              className: `ui-dctc__row`,
              "data-dim": s(e) ? `` : void 0,
              style: { "--i": e },
              onMouseEnter: () => !n && P(e),
              onMouseLeave: () => !n && !L && P(null),
              children: [t, i],
            },
            e,
          );
      return (0, r.jsxs)(
        `div`,
        {
          ref: b,
          className: `ui-dctc__tree`,
          "data-picked": n ? `` : void 0,
          "data-final": m ? `` : void 0,
          "data-leaving": n?.leaving ? `` : void 0,
          children: [
            (0, r.jsx)(`svg`, {
              className: `ui-dctc__links`,
              width: Ee.w,
              height: Ee.h,
              "aria-hidden": `true`,
              children: we.map((t) => {
                let n = e.options[t.b],
                  i = t.s === void 0 ? void 0 : n?.next?.options[t.s],
                  a = t.s === void 0 ? n?.pick : n?.pick && i?.pick;
                return (0, r.jsx)(
                  `path`,
                  {
                    pathLength: 1,
                    d: t.d,
                    className: `ui-dctc__link`,
                    "data-kind": t.kind,
                    "data-pick": a ? `` : void 0,
                    "data-hot": (t.s === void 0 ? c(t.b) : d(t.b, t.s))
                      ? ``
                      : void 0,
                    "data-dim": s(t.b) ? `` : void 0,
                    "data-soft": t.s !== void 0 && u(t.b, t.s) ? `` : void 0,
                    "data-live": t.s !== void 0 && l(t.b) ? `` : void 0,
                    style: { "--i": t.b, "--j": t.s ?? 0 },
                  },
                  t.id,
                );
              }),
            }),
            (0, r.jsxs)(`div`, {
              ref: k(`root`),
              className: `ui-dctc__root`,
              children: [
                (e.risk === `high` || e.risk === `medium`) &&
                  (0, r.jsx)(`span`, {
                    className: `ui-dctc__risk`,
                    "data-risk": e.risk,
                    children: i[e.risk],
                  }),
                (0, r.jsxs)(`div`, {
                  className: `ui-dctc__who`,
                  children: [
                    (0, r.jsx)(`span`, {
                      className: `ui-dctc__avatar`,
                      "aria-hidden": `true`,
                      children: e.icon ?? a(e.agent),
                    }),
                    (0, r.jsxs)(`span`, {
                      className: `ui-dctc__meta`,
                      children: [
                        (0, r.jsx)(`span`, {
                          className: `ui-dctc__agent`,
                          dir: `auto`,
                          title: e.agent,
                          children: e.agent,
                        }),
                        e.model &&
                          (0, r.jsx)(`span`, {
                            className: `ui-dctc__model`,
                            title: e.model,
                            children: e.model,
                          }),
                      ],
                    }),
                  ],
                }),
                (0, r.jsx)(`h3`, {
                  className: `ui-dctc__q`,
                  dir: `auto`,
                  children: e.question,
                }),
                e.context &&
                  (0, r.jsx)(`p`, {
                    className: `ui-dctc__context`,
                    dir: `auto`,
                    children: e.context,
                  }),
              ],
            }),
            (0, r.jsxs)(`div`, {
              className: `ui-dctc__branches`,
              role: `group`,
              "aria-label": `How should the agent go on?`,
              children: [
                e.options.map((e, i) =>
                  ne(
                    i,
                    (0, r.jsxs)(`button`, {
                      ref: k(`opt:${i}`),
                      type: `button`,
                      className: `ui-dctc__opt`,
                      "data-pick": e.pick ? `` : void 0,
                      "data-hot": c(i) ? `` : void 0,
                      "data-pressed": V === `opt:${i}` ? `` : void 0,
                      disabled: !!n,
                      "aria-keyshortcuts": i < 9 ? String(i + 1) : void 0,
                      "aria-label": `${e.label}${e.pick ? ` – the agent's pick` : ``}`,
                      onClick: () => X(i),
                      children: [
                        (0, r.jsx)(`kbd`, {
                          className: `ui-dctc__kbd`,
                          "data-off": i > 8 ? `` : void 0,
                          children: i + 1,
                        }),
                        te(e),
                        e.pick &&
                          (0, r.jsx)(`span`, {
                            className: `ui-dctc__pick`,
                            children: `Agent's pick`,
                          }),
                      ],
                    }),
                    e.next
                      ? (0, r.jsxs)(`div`, {
                          className: `ui-dctc__sub`,
                          "data-live": l(i) ? `` : void 0,
                          "data-asking": l(i) && f ? `` : void 0,
                          children: [
                            (0, r.jsxs)(`div`, {
                              ref: k(`subq:${i}`),
                              className: `ui-dctc__subq`,
                              dir: `auto`,
                              children: [
                                e.next.question,
                                (0, r.jsxs)(`span`, {
                                  className: `ui-dctc__more`,
                                  children: [e.next.options.length, ` options`],
                                }),
                              ],
                            }),
                            (0, r.jsx)(`div`, {
                              className: `ui-dctc__subopts`,
                              role: `group`,
                              "aria-label": e.next.question,
                              children: e.next.options.map((n, a) =>
                                (0, r.jsxs)(
                                  `button`,
                                  {
                                    ref: k(`sopt:${i}:${a}`),
                                    type: `button`,
                                    className: `ui-dctc__sopt`,
                                    "data-pick": e.pick && n.pick ? `` : void 0,
                                    "data-hot": d(i, a) ? `` : void 0,
                                    "data-soft": u(i, a) ? `` : void 0,
                                    "data-pressed":
                                      V === `sopt:${i}:${a}` ? `` : void 0,
                                    style: { "--j": a },
                                    disabled: !(l(i) && f),
                                    tabIndex: l(i) && f ? void 0 : -1,
                                    "aria-keyshortcuts":
                                      l(i) && f ? String(a + 1) : void 0,
                                    "aria-label": `${n.label}${e.pick && n.pick ? ` – the agent's pick` : ``}`,
                                    onMouseEnter: () => l(i) && f && P(a),
                                    onMouseLeave: () => l(i) && f && P(null),
                                    onClick: () => X(a),
                                    children: [
                                      (0, r.jsxs)(`span`, {
                                        className: `ui-dctc__sopt-top`,
                                        children: [
                                          l(i) &&
                                            f &&
                                            (0, r.jsx)(`kbd`, {
                                              className: `ui-dctc__kbd`,
                                              children: a + 1,
                                            }),
                                          te(n),
                                          e.pick &&
                                            n.pick &&
                                            (0, r.jsx)(`span`, {
                                              className: `ui-dctc__pick`,
                                              children: `Agent's pick`,
                                            }),
                                        ],
                                      }),
                                      (!!n.effects?.length ||
                                        !!n.apps?.length) &&
                                        (0, r.jsxs)(`span`, {
                                          className: `ui-dctc__sopt-effects`,
                                          children: [
                                            (0, r.jsx)(`span`, {
                                              className: `ui-dctc__lines`,
                                              children: (n.effects ?? []).map(
                                                (e, n) =>
                                                  (0, r.jsx)(
                                                    `span`,
                                                    {
                                                      className: `ui-dctc__effect`,
                                                      dir: `auto`,
                                                      children: ke(e, t),
                                                    },
                                                    n,
                                                  ),
                                              ),
                                            }),
                                            ee(n.apps),
                                          ],
                                        }),
                                    ],
                                  },
                                  a,
                                ),
                              ),
                            }),
                          ],
                        })
                      : (!!e.effects?.length || !!e.apps?.length) &&
                          (0, r.jsxs)(`div`, {
                            ref: k(`leaf:${i}`),
                            className: `ui-dctc__leaf`,
                            children: [
                              (0, r.jsx)(`span`, {
                                className: `ui-dctc__lines`,
                                children: (e.effects ?? []).map((e, n) =>
                                  (0, r.jsx)(
                                    `span`,
                                    {
                                      className: `ui-dctc__effect`,
                                      dir: `auto`,
                                      children: ke(e, t),
                                    },
                                    n,
                                  ),
                                ),
                              }),
                              ee(e.apps),
                            ],
                          }),
                  ),
                ),
                h &&
                  ne(
                    o,
                    (0, r.jsx)(`div`, {
                      ref: k(`opt:${o}`),
                      className: `ui-dctc__opt`,
                      "data-other": ``,
                      "data-open": L || n?.other ? `` : void 0,
                      "data-hot": c(o) ? `` : void 0,
                      children: n?.other
                        ? (0, r.jsx)(`span`, {
                            className: `ui-dctc__said`,
                            dir: `auto`,
                            children: n.other,
                          })
                        : L
                          ? (0, r.jsxs)(`div`, {
                              ref: C,
                              className: `ui-dctc__grow`,
                              children: [
                                (0, r.jsxs)(`span`, {
                                  ref: w,
                                  className: `ui-dctc__mirror`,
                                  "aria-hidden": `true`,
                                  children: [
                                    oe || `Tell the agent what to do instead…`,
                                    `​`,
                                  ],
                                }),
                                (0, r.jsx)(`textarea`, {
                                  ref: S,
                                  className: `ui-dctc__input`,
                                  value: oe,
                                  rows: 2,
                                  placeholder: `Tell the agent what to do instead…`,
                                  "aria-label": `Your own instruction for the ${(e.agent.trim() || `Agent`).toLowerCase()} – Enter sends, Shift+Enter for a new line`,
                                  onChange: (e) => se(e.target.value),
                                  onKeyDown: (e) => {
                                    if (e.key === `Escape`) {
                                      (e.stopPropagation(),
                                        R(!1),
                                        P(null),
                                        v.current?.focus({
                                          preventScroll: !0,
                                        }));
                                      return;
                                    }
                                    e.key !== `Enter` ||
                                      e.shiftKey ||
                                      e.nativeEvent.isComposing ||
                                      (e.preventDefault(), be());
                                  },
                                }),
                              ],
                            })
                          : (0, r.jsxs)(`button`, {
                              type: `button`,
                              className: `ui-dctc__other`,
                              "data-pressed": V === `other` ? `` : void 0,
                              disabled: !!n,
                              "aria-keyshortcuts":
                                o < 9 ? String(o + 1) : void 0,
                              onClick: () => X(o),
                              children: [
                                (0, r.jsx)(`kbd`, {
                                  className: `ui-dctc__kbd`,
                                  "data-off": o > 8 ? `` : void 0,
                                  children: o + 1,
                                }),
                                (0, r.jsx)(`span`, {
                                  className: `ui-dctc__label`,
                                  children: `Other…`,
                                }),
                              ],
                            }),
                    }),
                  ),
              ],
            }),
            m &&
              n &&
              (0, r.jsx)(`div`, {
                ref: k(`out`),
                className: `ui-dctc__out`,
                "data-kind": n.other === void 0 ? `approved` : `replied`,
                children:
                  n.other === void 0
                    ? (0, r.jsxs)(`span`, {
                        className: `ui-dctc__out-head`,
                        children: [
                          (0, r.jsx)(p, {}),
                          `Approved `,
                          (0, r.jsx)(`span`, {
                            className: `ui-dctc__running`,
                            children: `· running`,
                          }),
                        ],
                      })
                    : (0, r.jsxs)(r.Fragment, {
                        children: [
                          (0, r.jsxs)(`span`, {
                            className: `ui-dctc__out-head`,
                            children: [
                              (0, r.jsx)(p, {}),
                              `Sent to the `,
                              (e.agent.trim() || `Agent`).toLowerCase(),
                            ],
                          }),
                          n.answer
                            ? (0, r.jsx)(`span`, {
                                className: `ui-dctc__answer`,
                                children: n.answer,
                              })
                            : (0, r.jsxs)(`span`, {
                                className: `ui-dctc__typing`,
                                "aria-label": `${e.agent} is typing`,
                                children: [
                                  (0, r.jsx)(`span`, {}),
                                  (0, r.jsx)(`span`, {}),
                                  (0, r.jsx)(`span`, {}),
                                ],
                              }),
                        ],
                      }),
              }),
          ],
        },
        W(e),
      );
    },
    je = Math.max(0, Math.min(K - 3, G.length - 8));
  return (0, r.jsxs)(`div`, {
    ref: v,
    className: [`ui-dctc`, g].filter(Boolean).join(` `),
    tabIndex: -1,
    onKeyDown: Ce,
    onMouseDown: (e) => {
      e.target.closest(`button, a, input, textarea, mark`) ||
        requestAnimationFrame(() => v.current?.focus({ preventScroll: !0 }));
    },
    children: [
      (0, r.jsxs)(`header`, {
        className: `ui-dctc__head`,
        children: [
          (0, r.jsx)(`span`, {
            className: `ui-dctc__mark`,
            children: (0, r.jsx)(ee, {}),
          }),
          (0, r.jsx)(`span`, {
            className: `ui-dctc__heading`,
            title: re,
            children: re,
          }),
          (0, r.jsx)(`span`, {
            className: `ui-dctc__count`,
            children: G.length
              ? `${o.format(G.length)} waiting for you`
              : `${o.format(ve)} of ${o.format(_e)} decided`,
          }),
          q &&
            G.length > 1 &&
            (0, r.jsxs)(`span`, {
              className: `ui-dctc__pager`,
              "aria-label": `Decision ${o.format(K + 1)} of ${o.format(G.length)}`,
              children: [
                (0, r.jsx)(`span`, {
                  className: `ui-dctc__dots`,
                  "aria-hidden": `true`,
                  children: G.slice(je, je + 8).map((e, t) =>
                    (0, r.jsx)(
                      `span`,
                      { "data-on": je + t === K ? `` : void 0 },
                      W(e),
                    ),
                  ),
                }),
                (0, r.jsxs)(`span`, {
                  className: `ui-dctc__of`,
                  children: [o.format(K + 1), ` of `, o.format(G.length)],
                }),
              ],
            }),
        ],
      }),
      (0, r.jsxs)(`div`, {
        ref: y,
        className: `ui-dctc__body`,
        "data-narrow": U ? `` : void 0,
        children: [
          q
            ? Ae(q)
            : (0, r.jsxs)(`div`, {
                className: `ui-dctc__empty`,
                children: [
                  (0, r.jsx)(`span`, {
                    className: `ui-dctc__empty-mark`,
                    children: (0, r.jsx)(te, { size: 22 }),
                  }),
                  (0, r.jsx)(`b`, { children: `All decided` }),
                  (0, r.jsx)(`span`, {
                    children: `New decisions from your agents show up here.`,
                  }),
                ],
              }),
          $ &&
            (0, r.jsxs)(
              `div`,
              {
                ref: x,
                id: _,
                role: `tooltip`,
                className: `ui-dctc__tip`,
                children: [
                  (0, r.jsxs)(`span`, {
                    className: `ui-dctc__tip-head`,
                    children: [(0, r.jsx)(m, {}), `Agent's note`],
                  }),
                  (0, r.jsx)(`p`, { children: $.note }),
                  $.source &&
                    (0, r.jsx)(`span`, {
                      className: `ui-dctc__tip-source`,
                      children: $.source,
                    }),
                ],
              },
              Q,
            ),
          q &&
            Y &&
            (0, r.jsxs)(
              `p`,
              {
                className: `ui-dctc__hint`,
                "aria-hidden": `true`,
                children: [
                  `Then `,
                  (0, r.jsx)(`kbd`, {
                    className: `ui-dctc__kbd`,
                    children: `1`,
                  }),
                  `–`,
                  (0, r.jsx)(`kbd`, {
                    className: `ui-dctc__kbd`,
                    children: Math.min(9, Y.options.length),
                  }),
                ],
              },
              `then`,
            ),
          q &&
            !F &&
            (0, r.jsxs)(`p`, {
              className: `ui-dctc__hint`,
              "aria-hidden": `true`,
              children: [
                `Pick a branch `,
                (0, r.jsx)(`kbd`, { className: `ui-dctc__kbd`, children: `1` }),
                `–`,
                (0, r.jsx)(`kbd`, {
                  className: `ui-dctc__kbd`,
                  children: Math.min(9, q.options.length + +!!h),
                }),
                G.length > 1 &&
                  (0, r.jsxs)(r.Fragment, {
                    children: [
                      (0, r.jsx)(`span`, { children: `·` }),
                      ` next `,
                      (0, r.jsx)(`kbd`, {
                        className: `ui-dctc__kbd`,
                        children: `→`,
                      }),
                    ],
                  }),
              ],
            }),
        ],
      }),
      (0, r.jsx)(`div`, {
        className: `ui-dctc__sr`,
        "aria-live": `polite`,
        "aria-atomic": `true`,
        children: de,
      }),
    ],
  });
}
var ne = "",
  re = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 1200 1200`,
      "aria-hidden": `true`,
      children: (0, r.jsx)(`path`, {
        fill: `#D97757`,
        d: `M 233.959793 800.214905 L 468.644287 668.536987 L 472.590637 657.100647 L 468.644287 650.738403 L 457.208069 650.738403 L 417.986633 648.322144 L 283.892639 644.69812 L 167.597321 639.865845 L 54.926208 633.825623 L 26.577238 627.785339 L 3.3e-05 592.751709 L 2.73832 575.27533 L 26.577238 559.248352 L 60.724873 562.228149 L 136.187973 567.382629 L 249.422867 575.194763 L 331.570496 580.026978 L 453.261841 592.671082 L 472.590637 592.671082 L 475.328857 584.859009 L 468.724915 580.026978 L 463.570557 575.194763 L 346.389313 495.785217 L 219.543671 411.865906 L 153.100723 363.543762 L 117.181267 339.060425 L 99.060455 316.107361 L 91.248367 266.01355 L 123.865784 230.093994 L 167.677887 233.073853 L 178.872513 236.053772 L 223.248367 270.201477 L 318.040283 343.570496 L 441.825592 434.738342 L 459.946411 449.798706 L 467.194672 444.64447 L 468.080597 441.020203 L 459.946411 427.409485 L 392.617493 305.718323 L 320.778564 181.932983 L 288.80542 130.630859 L 280.348999 99.865845 C 277.369171 87.221436 275.194641 76.590698 275.194641 63.624268 L 312.322174 13.20813 L 332.8591 6.604126 L 382.389313 13.20813 L 403.248352 31.328979 L 434.013519 101.71814 L 483.865753 212.537048 L 561.181274 363.221497 L 583.812134 407.919434 L 595.892639 449.315491 L 600.40271 461.959839 L 608.214783 461.959839 L 608.214783 454.711609 L 614.577271 369.825623 L 626.335632 265.61084 L 637.771851 131.516846 L 641.718201 93.745117 L 660.402832 48.483276 L 697.530334 24.000122 L 726.52356 37.852417 L 750.362549 72 L 747.060486 94.067139 L 732.886047 186.201416 L 705.100708 330.52356 L 686.979919 427.167847 L 697.530334 427.167847 L 709.61084 415.087341 L 758.496704 350.174561 L 840.644348 247.490051 L 876.885925 206.738342 L 919.167847 161.71814 L 946.308838 140.29541 L 997.61084 140.29541 L 1035.38269 196.429626 L 1018.469849 254.416199 L 965.637634 321.422852 L 921.825562 378.201538 L 859.006714 462.765259 L 819.785278 530.41626 L 823.409424 535.812073 L 832.75177 534.92627 L 974.657776 504.724915 L 1051.328979 490.872559 L 1142.818848 475.167786 L 1184.214844 494.496582 L 1188.724854 514.147644 L 1172.456421 554.335693 L 1074.604126 578.496765 L 959.838989 601.449829 L 788.939636 641.879272 L 786.845764 643.409485 L 789.261841 646.389343 L 866.255127 653.637634 L 899.194702 655.409424 L 979.812134 655.409424 L 1129.932861 666.604187 L 1169.154419 692.537109 L 1192.671265 724.268677 L 1188.724854 748.429688 L 1128.322144 779.194641 L 1046.818848 759.865845 L 856.590759 714.604126 L 791.355774 698.335754 L 782.335693 698.335754 L 782.335693 703.731567 L 836.69812 756.885986 L 936.322205 846.845581 L 1061.073975 962.81897 L 1067.436279 991.490112 L 1051.409424 1014.120911 L 1034.496704 1011.704712 L 924.885986 929.234924 L 882.604126 892.107544 L 786.845764 811.48999 L 780.483276 811.48999 L 780.483276 819.946289 L 802.550415 852.241699 L 919.087341 1027.409424 L 925.127625 1081.127686 L 916.671204 1098.604126 L 886.469849 1109.154419 L 853.288696 1103.114136 L 785.073914 1007.355835 L 714.684631 899.516785 L 657.906067 802.872498 L 650.979858 806.81897 L 617.476624 1167.704834 L 601.771851 1186.147705 L 565.530212 1200 L 535.328857 1177.046997 L 519.302124 1139.919556 L 535.328857 1066.550537 L 554.657776 970.792053 L 570.362488 894.68457 L 584.536926 800.134277 L 592.993347 768.724976 L 592.429626 766.630859 L 585.503479 767.516968 L 514.22821 865.369263 L 405.825531 1011.865906 L 320.053711 1103.677979 L 299.516815 1111.812256 L 263.919525 1093.369263 L 267.221497 1060.429688 L 287.114136 1031.114136 L 405.825531 880.107361 L 477.422913 786.52356 L 523.651062 732.483276 L 523.328918 724.671265 L 520.590698 724.671265 L 205.288605 929.395935 L 149.154434 936.644409 L 124.993355 914.01355 L 127.973183 876.885986 L 139.409409 864.80542 L 234.201385 799.570435 L 233.879227 799.8927 Z`,
      }),
    }),
  ie = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `currentColor`,
      "aria-hidden": `true`,
      style: { color: `var(--ui-dctc-strong, var(--ui-dct-ink, #000))` },
      children: (0, r.jsx)(`path`, {
        d: `M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z`,
      }),
    }),
  g = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `currentColor`,
      "aria-hidden": `true`,
      style: { color: `var(--ui-dctc-strong, var(--ui-dct-ink, #000))` },
      children: (0, r.jsx)(`path`, { d: `M24 22.525H0l12-21.05 12 21.05z` }),
    }),
  _ = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `currentColor`,
      "aria-hidden": `true`,
      style: { color: `var(--ui-dctc-strong, var(--ui-dct-ink, #181717))` },
      children: (0, r.jsx)(`path`, {
        d: `M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12`,
      }),
    }),
  v = () =>
    (0, r.jsxs)(`svg`, {
      viewBox: `0 0 49.883 49.877`,
      fill: `none`,
      "aria-hidden": `true`,
      children: [
        (0, r.jsxs)(`g`, {
          transform: `translate(0 0)`,
          children: [
            (0, r.jsx)(`path`, {
              d: `M18.3549 10.4784C15.4713 10.4784 13.1157 8.12279 13.1157 5.2392C13.1157 2.35561 15.4713 0 18.3549 0C21.2385 0 23.5941 2.35561 23.5941 5.2392V10.4784H18.3549Z`,
              fill: `#36C5F0`,
            }),
            (0, r.jsx)(`path`, {
              d: `M18.3575 13.12C21.2411 13.12 23.5967 15.4756 23.5967 18.3592C23.5967 21.2428 21.2411 23.5984 18.3575 23.5984H5.2392C2.35561 23.5984 0 21.2428 0 18.3592C0 15.4756 2.35561 13.12 5.2392 13.12H18.3575Z`,
              fill: `#36C5F0`,
            }),
          ],
        }),
        (0, r.jsxs)(`g`, {
          transform: `translate(26.28 0)`,
          children: [
            (0, r.jsx)(`path`, {
              d: `M13.1244 18.3592C13.1244 15.4756 15.48 13.12 18.3636 13.12C21.2472 13.12 23.6028 15.4756 23.6028 18.3592C23.6028 21.2428 21.2472 23.5984 18.3636 23.5984H13.1244V18.3592Z`,
              fill: `#2EB67D`,
            }),
            (0, r.jsx)(`path`, {
              d: `M10.4785 18.3575C10.4785 21.2411 8.12286 23.5967 5.23927 23.5967C2.35568 23.5967 7.4362e-05 21.2411 7.4362e-05 18.3575V5.2392C7.4362e-05 2.35561 2.35568 0 5.23927 0C8.12286 0 10.4785 2.35561 10.4785 5.2392V18.3575Z`,
              fill: `#2EB67D`,
            }),
          ],
        }),
        (0, r.jsxs)(`g`, {
          transform: `translate(0 26.28)`,
          children: [
            (0, r.jsx)(`path`, {
              d: `M10.4784 5.2392C10.4784 8.12279 8.12279 10.4784 5.2392 10.4784C2.35561 10.4784 0 8.12279 0 5.2392C0 2.35561 2.35561 0 5.2392 0H10.4784V5.2392Z`,
              fill: `#E01E5A`,
            }),
            (0, r.jsx)(`path`, {
              d: `M13.1157 5.2392C13.1157 2.35561 15.4713 0 18.3549 0C21.2385 0 23.5941 2.35561 23.5941 5.2392V18.3575C23.5941 21.2411 21.2385 23.5967 18.3549 23.5967C15.4713 23.5967 13.1157 21.2411 13.1157 18.3575V5.2392Z`,
              fill: `#E01E5A`,
            }),
          ],
        }),
        (0, r.jsxs)(`g`, {
          transform: `translate(26.28 26.28)`,
          children: [
            (0, r.jsx)(`path`, {
              d: `M5.23927 13.1157C8.12286 13.1157 10.4785 15.4713 10.4785 18.3549C10.4785 21.2385 8.12286 23.5941 5.23927 23.5941C2.35568 23.5941 7.4362e-05 21.2385 7.4362e-05 18.3549V13.1157H5.23927Z`,
              fill: `#ECB22E`,
            }),
            (0, r.jsx)(`path`, {
              d: `M5.23927 10.4784C2.35568 10.4784 7.4362e-05 8.12279 7.4362e-05 5.2392C7.4362e-05 2.35561 2.35568 0 5.23927 0H18.3576C21.2412 0 23.5968 2.35561 23.5968 5.2392C23.5968 8.12279 21.2412 10.4784 18.3576 10.4784H5.23927Z`,
              fill: `#ECB22E`,
            }),
          ],
        }),
      ],
    }),
  y = () =>
    (0, r.jsxs)(`svg`, {
      viewBox: `0 0 24 24`,
      "aria-hidden": `true`,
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
  b = () => {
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
  x = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `currentColor`,
      "aria-hidden": `true`,
      style: { color: `var(--ui-dctc-strong, var(--ui-dct-ink, #000))` },
      children: (0, r.jsx)(`path`, {
        d: `M13.91 2.505c-.873-1.448-2.972-1.448-3.844 0L6.904 7.92a15.478 15.478 0 0 1 8.53 12.811h-2.221A13.301 13.301 0 0 0 5.784 9.814l-2.926 5.06a7.65 7.65 0 0 1 4.435 5.848H2.194a.365.365 0 0 1-.298-.534l1.413-2.402a5.16 5.16 0 0 0-1.614-.913L.296 19.275a2.182 2.182 0 0 0 .812 2.999 2.24 2.24 0 0 0 1.086.288h6.983a9.322 9.322 0 0 0-3.845-8.318l1.11-1.922a11.47 11.47 0 0 1 4.95 10.24h5.915a17.242 17.242 0 0 0-7.885-15.28l2.244-3.845a.37.37 0 0 1 .504-.13c.255.14 9.75 16.708 9.928 16.9a.365.365 0 0 1-.327.543h-2.287c.029.612.029 1.223 0 1.831h2.297a2.206 2.206 0 0 0 1.922-3.31z`,
      }),
    }),
  S = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `currentColor`,
      "aria-hidden": `true`,
      style: { color: `#0052CC` },
      children: (0, r.jsx)(`path`, {
        d: `M12.008 9.597a5.623 5.623 0 1 1 0 11.245 5.623 5.623 0 0 1 0-11.245zM.154 8.717l3.02 3.574a.639.639 0 0 0 .913.068c4.885-4.379 10.97-4.379 15.84 0a.642.642 0 0 0 .916-.068l3.006-3.574a.646.646 0 0 0-.075-.906c-7.1-6.204-16.462-6.204-23.555 0a.65.65 0 0 0-.065.906z`,
      }),
    }),
  C = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `currentColor`,
      "aria-hidden": `true`,
      style: { color: `var(--ui-dctc-strong, var(--ui-dct-ink, #000))` },
      children: (0, r.jsx)(`path`, {
        d: `M9.854 14.5 5 9.647.854 5.5A.5.5 0 0 0 0 5.854V8.44a.5.5 0 0 0 .146.353L5 13.647l.147.146L9.854 18.5l.146.147v-.049c.065.03.134.049.207.049h2.586a.5.5 0 0 0 .353-.854L9.854 14.5zm0-5-4-4a.487.487 0 0 0-.409-.144.515.515 0 0 0-.356.21.493.493 0 0 0-.089.288V8.44a.5.5 0 0 0 .147.353l9 9a.5.5 0 0 0 .853-.354v-2.585a.5.5 0 0 0-.146-.354l-5-5zm1-4a.5.5 0 0 0-.854.354V8.44a.5.5 0 0 0 .147.353l4 4a.5.5 0 0 0 .853-.354V9.854a.5.5 0 0 0-.146-.354l-4-4zm12.647 11.515a3.863 3.863 0 0 1-2.232-1.1l-4.708-4.707a.5.5 0 0 0-.854.354v6.585a.5.5 0 0 0 .5.5H23.5a.5.5 0 0 0 .5-.5v-.6c0-.276-.225-.497-.499-.532zm-5.394.032a.8.8 0 1 1 0-1.6.8.8 0 0 1 0 1.6zM.854 15.5a.5.5 0 0 0-.854.354v2.293a.5.5 0 0 0 .5.5h2.293c.222 0 .39-.135.462-.309a.493.493 0 0 0-.109-.545L.854 15.501zM5 14.647.854 10.5a.5.5 0 0 0-.854.353v2.586a.5.5 0 0 0 .146.353L4.854 18.5l.146.147h2.793a.5.5 0 0 0 .353-.854L5 14.647z`,
      }),
    }),
  w = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `currentColor`,
      "aria-hidden": `true`,
      style: { color: `#00A1E0` },
      children: (0, r.jsx)(`path`, {
        d: `M10.006 5.415a4.195 4.195 0 013.045-1.306c1.56 0 2.954.9 3.69 2.205.63-.3 1.35-.45 2.1-.45 2.85 0 5.159 2.34 5.159 5.22s-2.31 5.22-5.176 5.22c-.345 0-.69-.044-1.02-.104a3.75 3.75 0 01-3.3 1.95c-.6 0-1.155-.15-1.65-.375A4.314 4.314 0 018.88 20.4a4.302 4.302 0 01-4.05-2.82c-.27.062-.54.076-.825.076-2.204 0-4.005-1.8-4.005-4.05 0-1.5.811-2.805 2.01-3.51-.255-.57-.39-1.2-.39-1.846 0-2.58 2.1-4.65 4.65-4.65 1.53 0 2.85.705 3.72 1.8`,
      }),
    }),
  T = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `currentColor`,
      "aria-hidden": `true`,
      style: { color: `var(--ui-dctc-strong, var(--ui-dct-ink, #000))` },
      children: (0, r.jsx)(`path`, {
        d: `M6.763 10.036c0 .296.032.535.088.71.064.176.144.368.256.576.04.063.056.127.056.183 0 .08-.048.16-.152.24l-.503.335a.383.383 0 0 1-.208.072c-.08 0-.16-.04-.239-.112a2.47 2.47 0 0 1-.287-.375 6.18 6.18 0 0 1-.248-.471c-.622.734-1.405 1.101-2.347 1.101-.67 0-1.205-.191-1.596-.574-.391-.384-.59-.894-.59-1.533 0-.678.239-1.23.726-1.644.487-.415 1.133-.623 1.955-.623.272 0 .551.024.846.064.296.04.6.104.918.176v-.583c0-.607-.127-1.03-.375-1.277-.255-.248-.686-.367-1.3-.367-.28 0-.568.031-.863.103-.295.072-.583.16-.862.272a2.287 2.287 0 0 1-.28.104.488.488 0 0 1-.127.023c-.112 0-.168-.08-.168-.247v-.391c0-.128.016-.224.056-.28a.597.597 0 0 1 .224-.167c.279-.144.614-.264 1.005-.36a4.84 4.84 0 0 1 1.246-.151c.95 0 1.644.216 2.091.647.439.43.662 1.085.662 1.963v2.586zm-3.24 1.214c.263 0 .534-.048.822-.144.287-.096.543-.271.758-.51.128-.152.224-.32.272-.512.047-.191.08-.423.08-.694v-.335a6.66 6.66 0 0 0-.735-.136 6.02 6.02 0 0 0-.75-.048c-.535 0-.926.104-1.19.32-.263.215-.39.518-.39.917 0 .375.095.655.295.846.191.2.47.296.838.296zm6.41.862c-.144 0-.24-.024-.304-.08-.064-.048-.12-.16-.168-.311L7.586 5.55a1.398 1.398 0 0 1-.072-.32c0-.128.064-.2.191-.2h.783c.151 0 .255.025.31.08.065.048.113.16.16.312l1.342 5.284 1.245-5.284c.04-.16.088-.264.151-.312a.549.549 0 0 1 .32-.08h.638c.152 0 .256.025.32.08.063.048.12.16.151.312l1.261 5.348 1.381-5.348c.048-.16.104-.264.16-.312a.52.52 0 0 1 .311-.08h.743c.127 0 .2.065.2.2 0 .04-.009.08-.017.128a1.137 1.137 0 0 1-.056.2l-1.923 6.17c-.048.16-.104.263-.168.311a.51.51 0 0 1-.303.08h-.687c-.151 0-.255-.024-.32-.08-.063-.056-.119-.16-.15-.32l-1.238-5.148-1.23 5.14c-.04.16-.087.264-.15.32-.065.056-.177.08-.32.08zm10.256.215c-.415 0-.83-.048-1.229-.143-.399-.096-.71-.2-.918-.32-.128-.071-.215-.151-.247-.223a.563.563 0 0 1-.048-.224v-.407c0-.167.064-.247.183-.247.048 0 .096.008.144.024.048.016.12.048.2.08.271.12.566.215.878.279.319.064.63.096.95.096.502 0 .894-.088 1.165-.264a.86.86 0 0 0 .415-.758.777.777 0 0 0-.215-.559c-.144-.151-.416-.287-.807-.415l-1.157-.36c-.583-.183-1.014-.454-1.277-.813a1.902 1.902 0 0 1-.4-1.158c0-.335.073-.63.216-.886.144-.255.335-.479.575-.654.24-.184.51-.32.83-.415.32-.096.655-.136 1.006-.136.175 0 .359.008.535.032.183.024.35.056.518.088.16.04.312.08.455.127.144.048.256.096.336.144a.69.69 0 0 1 .24.2.43.43 0 0 1 .071.263v.375c0 .168-.064.256-.184.256a.83.83 0 0 1-.303-.096 3.652 3.652 0 0 0-1.532-.311c-.455 0-.815.071-1.062.223-.248.152-.375.383-.375.71 0 .224.08.416.24.567.159.152.454.304.877.44l1.134.358c.574.184.99.44 1.237.767.247.327.367.702.367 1.117 0 .343-.072.655-.207.926-.144.272-.336.511-.583.703-.248.2-.543.343-.886.447-.36.111-.734.167-1.142.167zM21.698 16.207c-2.626 1.94-6.442 2.969-9.722 2.969-4.598 0-8.74-1.7-11.87-4.526-.247-.223-.024-.527.272-.351 3.384 1.963 7.559 3.153 11.877 3.153 2.914 0 6.114-.607 9.06-1.852.439-.2.814.287.383.607zM22.792 14.961c-.336-.43-2.22-.207-3.074-.103-.255.032-.295-.192-.063-.36 1.5-1.053 3.967-.75 4.254-.399.287.36-.08 2.826-1.485 4.007-.215.184-.423.088-.327-.151.32-.79 1.03-2.57.695-2.994z`,
      }),
    }),
  E = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `currentColor`,
      "aria-hidden": `true`,
      style: { color: `#632CA6` },
      children: (0, r.jsx)(`path`, {
        d: `M19.57 17.04l-1.997-1.316-1.665 2.782-1.937-.567-1.706 2.604.087.82 9.274-1.71-.538-5.794zm-8.649-2.498l1.488-.204c.241.108.409.15.697.223.45.117.97.23 1.741-.16.18-.088.553-.43.704-.625l6.096-1.106.622 7.527-10.444 1.882zm11.325-2.712l-.602.115L20.488 0 .789 2.285l2.427 19.693 2.306-.334c-.184-.263-.471-.581-.96-.989-.68-.564-.44-1.522-.039-2.127.53-1.022 3.26-2.322 3.106-3.956-.056-.594-.15-1.368-.702-1.898-.02.22.017.432.017.432s-.227-.289-.34-.683c-.112-.15-.2-.199-.319-.4-.085.233-.073.503-.073.503s-.186-.437-.216-.807c-.11.166-.137.48-.137.48s-.241-.69-.186-1.062c-.11-.323-.436-.965-.343-2.424.6.421 1.924.321 2.44-.439.171-.251.288-.939-.086-2.293-.24-.868-.835-2.16-1.066-2.651l-.028.02c.122.395.374 1.223.47 1.625.293 1.218.372 1.642.234 2.204-.116.488-.397.808-1.107 1.165-.71.358-1.653-.514-1.713-.562-.69-.55-1.224-1.447-1.284-1.883-.062-.477.275-.763.445-1.153-.243.07-.514.192-.514.192s.323-.334.722-.624c.165-.109.262-.178.436-.323a9.762 9.762 0 0 0-.456.003s.42-.227.855-.392c-.318-.014-.623-.003-.623-.003s.937-.419 1.678-.727c.509-.208 1.006-.147 1.286.257.367.53.752.817 1.569.996.501-.223.653-.337 1.284-.509.554-.61.99-.688.99-.688s-.216.198-.274.51c.314-.249.66-.455.66-.455s-.134.164-.259.426l.03.043c.366-.22.797-.394.797-.394s-.123.156-.268.358c.277-.002.838.012 1.056.037 1.285.028 1.552-1.374 2.045-1.55.618-.22.894-.353 1.947.68.903.888 1.609 2.477 1.259 2.833-.294.295-.874-.115-1.516-.916a3.466 3.466 0 0 1-.716-1.562 1.533 1.533 0 0 0-.497-.85s.23.51.23.96c0 .246.03 1.165.424 1.68-.039.076-.057.374-.1.43-.458-.554-1.443-.95-1.604-1.067.544.445 1.793 1.468 2.273 2.449.453.927.186 1.777.416 1.997.065.063.976 1.197 1.15 1.767.306.994.019 2.038-.381 2.685l-1.117.174c-.163-.045-.273-.068-.42-.153.08-.143.241-.5.243-.572l-.063-.111c-.348.492-.93.97-1.414 1.245-.633.359-1.363.304-1.838.156-1.348-.415-2.623-1.327-2.93-1.566 0 0-.01.191.048.234.34.383 1.119 1.077 1.872 1.56l-1.605.177.759 5.908c-.337.048-.39.071-.757.124-.325-1.147-.946-1.895-1.624-2.332-.599-.384-1.424-.47-2.214-.314l-.05.059a2.851 2.851 0 0 1 1.863.444c.654.413 1.181 1.481 1.375 2.124.248.822.42 1.7-.248 2.632-.476.662-1.864 1.028-2.986.237.3.481.705.876 1.25.95.809.11 1.577-.03 2.106-.574.452-.464.69-1.434.628-2.456l.714-.104.258 1.834 11.827-1.424zM15.05 6.848c-.034.075-.085.125-.007.37l.004.014.013.032.032.073c.14.287.295.558.552.696.067-.011.136-.019.207-.023.242-.01.395.028.492.08.009-.048.01-.119.005-.222-.018-.364.072-.982-.626-1.308-.264-.122-.634-.084-.757.068a.302.302 0 0 1 .058.013c.186.066.06.13.027.207m1.958 3.392c-.092-.05-.52-.03-.821.005-.574.068-1.193.267-1.328.372-.247.191-.135.523.047.66.511.382.96.638 1.432.575.29-.038.546-.497.728-.914.124-.288.124-.598-.058-.698m-5.077-2.942c.162-.154-.805-.355-1.556.156-.554.378-.571 1.187-.041 1.646.053.046.096.078.137.104a4.77 4.77 0 0 1 1.396-.412c.113-.125.243-.345.21-.745-.044-.542-.455-.456-.146-.749`,
      }),
    }),
  D = () =>
    (0, r.jsx)(`svg`, {
      viewBox: `0 0 24 24`,
      fill: `currentColor`,
      "aria-hidden": `true`,
      style: { color: `#06AC38` },
      children: (0, r.jsx)(`path`, {
        d: `M16.965 1.18C15.085.164 13.769 0 10.683 0H3.73v14.55h6.926c2.743 0 4.8-.164 6.61-1.37 1.975-1.303 3.004-3.484 3.004-6.007 0-2.716-1.262-4.896-3.305-5.994zm-5.5 10.326h-4.21V3.113l3.977-.027c3.62-.028 5.43 1.234 5.43 4.128 0 3.113-2.248 4.292-5.197 4.292zM3.73 17.61h3.525V24H3.73Z`,
      }),
    }),
  O = [
    {
      id: `deploy`,
      question: `Checkout errors jumped to 18% after deploy #482 – what should I do?`,
      context: `2,140 errors in 12 minutes · about $3.2k in orders an hour at risk.`,
      agent: `Incident agent`,
      model: `Opus 5.5`,
      icon: (0, r.jsx)(re, {}),
      risk: `high`,
      options: [
        {
          label: `Roll back to #481`,
          icon: (0, r.jsx)(g, {}),
          pick: !0,
          next: {
            question: `Tell customers about it?`,
            options: [
              {
                label: `Post on the status page`,
                icon: (0, r.jsx)(S, {}),
                pick: !0,
                effects: [`Public · updates every 15 min`],
                apps: [(0, r.jsx)(S, {}, `s`), (0, r.jsx)(v, {}, `k`)],
              },
              {
                label: `Only tell the team`,
                icon: (0, r.jsx)(v, {}),
                effects: [`#incidents only · nothing public`],
                apps: [(0, r.jsx)(v, {}, `k`)],
              },
            ],
          },
        },
        {
          label: `Ship a hotfix`,
          icon: (0, r.jsx)(_, {}),
          next: {
            question: `Wait for the test run?`,
            options: [
              {
                label: `Ship right away`,
                effects: [
                  [
                    {
                      text: `Skips 1,284 tests`,
                      note: `The last hotfix that skipped the tests broke refunds for two hours.`,
                      source: `GitHub · PR #455`,
                    },
                  ],
                ],
                apps: [(0, r.jsx)(_, {}, `g`), (0, r.jsx)(g, {}, `v`)],
              },
              {
                label: `After the tests`,
                effects: [`14 min · errors keep coming`],
                apps: [(0, r.jsx)(_, {}, `g`)],
              },
            ],
          },
        },
        {
          label: `Turn the flag off`,
          icon: (0, r.jsx)(C, {}),
          effects: [`New checkout off for 30%`, `The old one takes over`],
          apps: [(0, r.jsx)(C, {}, `p`), (0, r.jsx)(x, {}, `s`)],
        },
      ],
    },
    {
      id: `renewal`,
      question: `Acme wants 25% off their $84k renewal or they'll switch – how should I respond?`,
      context: `Renewal in 9 days · 212 seats · they asked twice on yesterday's call.`,
      agent: `Sales agent`,
      model: `GPT-6 Sol`,
      icon: (0, r.jsx)(ie, {}),
      risk: `medium`,
      options: [
        {
          label: `Offer 15% instead`,
          icon: (0, r.jsx)(w, {}),
          pick: !0,
          next: {
            question: `Tie it to a longer contract?`,
            options: [
              {
                label: `Only with 2 years`,
                pick: !0,
                effects: [`$71.4k a year until 2028`],
                apps: [(0, r.jsx)(w, {}, `s`), (0, r.jsx)(y, {}, `t`)],
              },
              {
                label: `For one year`,
                effects: [`$71.4k · renews at full price`],
                apps: [(0, r.jsx)(w, {}, `s`)],
              },
            ],
          },
        },
        {
          label: `Ask the VP`,
          icon: (0, r.jsx)(v, {}),
          next: {
            question: `What should I send along?`,
            options: [
              {
                label: `The call notes`,
                effects: [`Summary of yesterday's call`],
                apps: [(0, r.jsx)(v, {}, `k`), (0, r.jsx)(w, {}, `s`)],
              },
              {
                label: `Usage and margin`,
                effects: [
                  [
                    {
                      text: `Margin drops to 41%`,
                      note: `Finance set a 45% floor for any discount above 20%.`,
                      source: `Finance · discount policy`,
                    },
                  ],
                ],
                apps: [(0, r.jsx)(v, {}, `k`), (0, r.jsx)(y, {}, `t`)],
              },
            ],
          },
        },
        {
          label: `Accept 25%`,
          icon: (0, r.jsx)(y, {}),
          effects: [
            [
              {
                text: `$63k a year · needs sign-off`,
                note: `Anything above 20% off needs the CRO's approval before the quote goes out.`,
                source: `Salesforce · approval rules`,
              },
            ],
          ],
          apps: [(0, r.jsx)(w, {}, `s`), (0, r.jsx)(y, {}, `t`)],
        },
      ],
    },
    {
      id: `aws`,
      question: `AWS spend jumped 340% overnight – a stuck export job costs $410 an hour. What should I do?`,
      context: `The job export-nightly has retried 9,800 times since 2:14 AM.`,
      agent: `Infra agent`,
      model: `Gemini 3.8 Pro`,
      icon: (0, r.jsx)(b, {}),
      risk: `high`,
      options: [
        {
          label: `Stop the job`,
          icon: (0, r.jsx)(T, {}),
          pick: !0,
          next: {
            question: `What about the half-done export?`,
            options: [
              {
                label: `Restart from checkpoint`,
                pick: !0,
                effects: [`Re-runs 3 of 8 hours · ~$40`],
                apps: [(0, r.jsx)(T, {}, `a`), (0, r.jsx)(E, {}, `d`)],
              },
              {
                label: `Write it off`,
                effects: [
                  [
                    {
                      text: `Yesterday's report stays empty`,
                      note: `Finance pulls this report for Friday's board pack.`,
                      source: `Reporting calendar`,
                    },
                  ],
                ],
                apps: [(0, r.jsx)(T, {}, `a`)],
              },
            ],
          },
        },
        {
          label: `Set a spend limit`,
          icon: (0, r.jsx)(T, {}),
          next: {
            question: `How tight?`,
            options: [
              {
                label: `$50 an hour`,
                effects: [
                  [
                    {
                      text: `Throttles 4 other services`,
                      note: `The API and the search index share this account's limit.`,
                      source: `AWS · Budgets`,
                    },
                  ],
                ],
                apps: [(0, r.jsx)(T, {}, `a`)],
              },
              {
                label: `$200 an hour`,
                effects: [`Only the export slows down`],
                apps: [(0, r.jsx)(T, {}, `a`), (0, r.jsx)(E, {}, `d`)],
              },
            ],
          },
        },
        {
          label: `Page the on-call`,
          icon: (0, r.jsx)(D, {}),
          effects: [
            `Wakes Maya, on call this week`,
            `Costs run until she's in`,
          ],
          apps: [(0, r.jsx)(D, {}, `p`), (0, r.jsx)(v, {}, `k`)],
        },
      ],
    },
  ],
  k = `Stop it, keep a snapshot, restart tonight`,
  A = {
    aws: `On it – job stopped, snapshot saved. I'll restart it at 11 PM when traffic is low.`,
  },
  ae = [
    [3, (e) => e.hover(0)],
    [4, (e) => e.choose(0)],
    [5.4, (e) => e.hover(0)],
    [6.2, (e) => e.choose(0)],
    [9.8, (e) => e.peek(1)],
    [11.8, (e) => e.peek(null)],
    [12.4, (e) => e.hover(2)],
    [13, (e) => e.hover(0)],
    [13.8, (e) => e.choose(0)],
    [15.2, (e) => e.hover(0)],
    [16, (e) => e.choose(0)],
    [19.4, (e) => e.choose(3)],
    ...[...k].map((e, t) => [
      20.2 + t * 0.045,
      (e) => e.setOther(k.slice(0, t + 1)),
    ]),
    [22.4, (e) => e.send()],
  ],
  j = 30,
  M = 9e3;
function N() {
  let e = (0, n.useRef)(null),
    [t, i] = (0, n.useState)(0),
    [a, o] = (0, n.useState)(!1),
    s = (0, n.useRef)(0);
  ((0, n.useEffect)(() => {
    if (a) return;
    let t = ae.map(([t, n]) =>
      window.setTimeout(() => e.current && n(e.current), t * 1e3),
    );
    return (
      t.push(window.setTimeout(() => i((e) => e + 1), j * 1e3)),
      () => t.forEach((e) => window.clearTimeout(e))
    );
  }, [t, a]),
    (0, n.useEffect)(() => () => window.clearTimeout(s.current), []));
  let c = () => {
    (o(!0),
      window.clearTimeout(s.current),
      (s.current = window.setTimeout(() => {
        (i((e) => e + 1), o(!1));
      }, M)));
  };
  return (0, r.jsx)(`div`, {
    className: `dct-demo`,
    onPointerDownCapture: c,
    onKeyDownCapture: c,
    children: (0, r.jsx)(
      h,
      {
        ref: e,
        decisions: O,
        onChoose: (e, t) => (`other` in t ? A[e.id] : void 0),
      },
      t,
    ),
  });
}
export const DecisionTreeDemo = N;
export default DecisionTreeDemo;
