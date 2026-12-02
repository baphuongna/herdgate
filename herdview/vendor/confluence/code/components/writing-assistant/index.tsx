// @ts-nocheck
"use client";
// Reconstructed from the public affectUI demo bundle for writing-assistant.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import "./index.css";

var n = React,
  r = JSXRuntime,
  i = (e) => e.match(/\s*\S+\s*/g) ?? [],
  a = (e) => {
    let t = e.toLowerCase();
    return t.includes(`remind`)
      ? `Hi team, just a friendly nudge: the report is due this Friday. If anything is holding you up, let me know today and we'll sort it out together. Thanks!`
      : t.includes(`shorter`) || t.includes(`short`)
        ? `Here's a tighter version: “Thanks for the quick turnaround – the new draft reads much better. Let's ship it Friday.”`
        : t.includes(`tone`)
          ? `I softened the opening and swapped the direct ask for a question, so it sounds friendly but still clear about the deadline.`
          : t.includes(`reply`)
            ? `Hi Sam, thanks for the update! Thursday works for me – I'll bring the revised numbers so we can decide on the spot.`
            : t.includes(`email`) || t.includes(`polish`)
              ? `I fixed two typos, split the long second paragraph and moved your main ask to the first line, so it's the first thing they read.`
              : `Got it. Here's a first draft – tell me if it should sound more formal, shorter or more playful, and I'll adjust it.`;
  };
function o({
  name: e = `Quill`,
  tagline: t = `Your writing companion.`,
  greeting: o = `What should we write?`,
  suggestions: c = [
    `Polish my email`,
    `Make it shorter`,
    `Fix the tone`,
    `Draft a reply`,
  ],
  placeholder: l = `Ask anything…`,
  respond: u = a,
  speech: d = `auto`,
  dictation: f = `Write a friendly reminder that the report is due on Friday`,
  className: p,
}) {
  let [m, h] = (0, n.useState)([]),
    [g, _] = (0, n.useState)(``),
    [v, y] = (0, n.useState)(``),
    [b, x] = (0, n.useState)(!1),
    [S, C] = (0, n.useState)(!1),
    [w, T] = (0, n.useState)(null),
    E = (0, n.useRef)(1),
    D = (0, n.useRef)(null),
    O = (0, n.useRef)(null),
    k = (0, n.useRef)(null),
    A = (0, n.useRef)(``),
    j = (0, n.useRef)([]),
    M = `ui-wac` + (0, n.useId)().replace(/[^a-zA-Z0-9_-]/g, ``),
    N = (e, t) => j.current.push(window.setTimeout(e, t));
  ((0, n.useEffect)(
    () => () => {
      (j.current.forEach((e) => window.clearTimeout(e)), k.current?.abort());
    },
    [],
  ),
    (0, n.useLayoutEffect)(() => {
      let e = O.current;
      e &&
        ((e.style.height = `auto`),
        (e.style.height = `${Math.min(e.scrollHeight, 88)}px`),
        (b || document.activeElement !== e) && (e.scrollTop = e.scrollHeight));
    }, [g, v, b]),
    (0, n.useEffect)(() => {
      let e = D.current;
      e && e.scrollTo({ top: e.scrollHeight, behavior: `smooth` });
    }, [m, w]));
  let P = m.length > 0;
  (0, n.useEffect)(() => {
    let e = D.current;
    if (!e) return;
    let t = e.clientHeight,
      n = new ResizeObserver(() => {
        (e.clientHeight < t && (e.scrollTop = e.scrollHeight),
          (t = e.clientHeight));
      });
    return (n.observe(e), () => n.disconnect());
  }, [P]);
  let F = async (e) => {
      let t = e.trim();
      if (!t || S) return;
      (_(``), y(``));
      let n = { id: E.current++, role: `user`, text: t };
      (h((e) => [...e, n]), C(!0));
      let r;
      try {
        let [e] = await Promise.all([
          Promise.resolve(u(t)),
          new Promise((e) => N(() => e(null), 700)),
        ]);
        r = typeof e == `string` ? e : String(e ?? ``);
      } catch {
        r = `Couldn't write a reply – try again.`;
      }
      if (!r.trim()) return C(!1);
      let a = E.current++;
      h((e) => [...e, { id: a, role: `assistant`, text: r }]);
      let o = i(r).length;
      if (
        window.matchMedia(`(prefers-reduced-motion: reduce)`).matches ||
        o < 2
      ) {
        (T(null), C(!1));
        return;
      }
      let s = 0,
        c = window.setInterval(() => {
          if ((s++, s <= o)) return T({ id: a, words: s });
          (window.clearInterval(c), T(null), C(!1));
        }, 38);
      j.current.push(c);
    },
    I = (e) => {
      (e.preventDefault(), F(g));
    },
    L = (e) => {
      (x(!1), y(``), e.trim() && (_(e.trim()), N(() => F(e), 450)));
    },
    R = () => {
      (x(!0), _(``));
      let e = f.split(/\s+/);
      (e.forEach((t, n) =>
        N(() => y(e.slice(0, n + 1).join(` `)), 260 + n * 170),
      ),
        N(() => L(f), 260 + e.length * 170 + 500));
    },
    z = () => {
      if (S) return;
      let e =
        d === `auto`
          ? (window.SpeechRecognition ?? window.webkitSpeechRecognition)
          : void 0;
      if (!e) return R();
      let t = new e();
      ((t.lang = navigator.language || `en-US`),
        (t.interimResults = !0),
        (t.continuous = !1),
        (A.current = ``),
        (t.onresult = (e) => {
          let t = ``;
          for (let n = e.resultIndex; n < e.results.length; n++) {
            let r = e.results[n];
            r.isFinal ? (A.current += r[0].transcript) : (t += r[0].transcript);
          }
          y(`${A.current}${t}`);
        }),
        (t.onerror = (e) => {
          ((k.current = null),
            e.error === `not-allowed` ||
            e.error === `service-not-allowed` ||
            e.error === `network`
              ? R()
              : x(!1));
        }),
        (t.onend = () => {
          k.current === t && ((k.current = null), L(A.current));
        }),
        (k.current = t),
        _(``),
        y(``),
        x(!0));
      try {
        t.start();
      } catch {
        ((k.current = null), R());
      }
    },
    B = () => {
      k.current && k.current.stop();
    },
    V = () => {
      (j.current.forEach((e) => window.clearTimeout(e)),
        (j.current = []),
        k.current?.abort(),
        (k.current = null),
        h([]),
        _(``),
        y(``),
        x(!1),
        C(!1),
        T(null));
    },
    H = (e) => (w?.id === e.id ? i(e.text).slice(0, w.words).join(``) : e.text);
  return (0, r.jsxs)(`div`, {
    className: [`ui-wac`, p].filter(Boolean).join(` `),
    "data-chat": P ? `` : void 0,
    children: [
      (0, r.jsxs)(`header`, {
        className: `ui-wac__head`,
        children: [
          (0, r.jsxs)(`div`, {
            className: `ui-wac__id`,
            children: [
              (0, r.jsxs)(`h3`, {
                className: `ui-wac__name`,
                children: [
                  (0, r.jsxs)(`svg`, {
                    className: `ui-wac__mark`,
                    viewBox: `0 0 16 16`,
                    "aria-hidden": `true`,
                    children: [
                      (0, r.jsx)(`defs`, {
                        children: (0, r.jsxs)(`linearGradient`, {
                          id: M,
                          x1: `2`,
                          y1: `2`,
                          x2: `14`,
                          y2: `14`,
                          gradientUnits: `userSpaceOnUse`,
                          children: [
                            (0, r.jsx)(`stop`, {
                              stopColor: `var(--ui-wac-pink)`,
                            }),
                            (0, r.jsx)(`stop`, {
                              offset: `0.5`,
                              stopColor: `var(--ui-wac-violet)`,
                            }),
                            (0, r.jsx)(`stop`, {
                              offset: `1`,
                              stopColor: `var(--ui-wac-blue)`,
                            }),
                          ],
                        }),
                      }),
                      (0, r.jsx)(`path`, {
                        fill: `url(#${M})`,
                        d: `M8 1.5c.3 2.9 1.6 4.2 4.5 4.5-2.9.3-4.2 1.6-4.5 4.5-.3-2.9-1.6-4.2-4.5-4.5 2.9-.3 4.2-1.6 4.5-4.5Z`,
                      }),
                      (0, r.jsx)(`path`, {
                        fill: `url(#${M})`,
                        d: `M12.25 10c.13 1.3.7 1.87 2 2-1.3.13-1.87.7-2 2-.13-1.3-.7-1.87-2-2 1.3-.13 1.87-.7 2-2Z`,
                      }),
                    ],
                  }),
                  (0, r.jsx)(`span`, {
                    className: `ui-wac__name-text`,
                    title: e,
                    children: e,
                  }),
                ],
              }),
              (0, r.jsx)(`p`, {
                className: `ui-wac__tagline`,
                title: t,
                children: t,
              }),
            ],
          }),
          (0, r.jsx)(`button`, {
            type: `button`,
            className: `ui-wac__new`,
            "aria-label": `New chat`,
            onClick: V,
            tabIndex: P ? 0 : -1,
            children: (0, r.jsx)(`svg`, {
              viewBox: `0 0 24 24`,
              "aria-hidden": `true`,
              children: (0, r.jsx)(`path`, { d: `M12 5v14M5 12h14` }),
            }),
          }),
        ],
      }),
      (0, r.jsxs)(`div`, {
        className: `ui-wac__body`,
        children: [
          (0, r.jsxs)(`div`, {
            className: `ui-wac__glow`,
            "aria-hidden": `true`,
            children: [
              (0, r.jsx)(`span`, {
                className: `ui-wac__blob ui-wac__blob--pink`,
              }),
              (0, r.jsx)(`span`, {
                className: `ui-wac__blob ui-wac__blob--violet`,
              }),
              (0, r.jsx)(`span`, {
                className: `ui-wac__blob ui-wac__blob--blue`,
              }),
            ],
          }),
          (0, r.jsx)(`div`, {
            className: `ui-wac__content`,
            children: P
              ? (0, r.jsxs)(`div`, {
                  className: `ui-wac__messages`,
                  ref: D,
                  "aria-live": `polite`,
                  children: [
                    m.map((e) =>
                      (0, r.jsx)(
                        `p`,
                        {
                          className: `ui-wac__msg ui-wac__msg--${e.role}`,
                          dir: `auto`,
                          children: H(e),
                        },
                        e.id,
                      ),
                    ),
                    S &&
                      !w &&
                      m[m.length - 1]?.role === `user` &&
                      (0, r.jsx)(`p`, {
                        className: `ui-wac__msg ui-wac__msg--assistant ui-wac__typing`,
                        "aria-label": `Writing`,
                        children: (0, r.jsx)(`span`, {
                          className: `ui-wac__shimmer`,
                          "data-text": `Writing…`,
                          "aria-hidden": `true`,
                          children: `Writing…`,
                        }),
                      }),
                  ],
                })
              : (0, r.jsxs)(`div`, {
                  className: `ui-wac__welcome`,
                  children: [
                    (0, r.jsx)(`p`, {
                      className: `ui-wac__greeting`,
                      dir: `auto`,
                      children: o,
                    }),
                    c.length > 0 &&
                      (0, r.jsx)(`div`, {
                        className: `ui-wac__chips`,
                        children: c.map((e, t) =>
                          (0, r.jsx)(
                            `button`,
                            {
                              type: `button`,
                              className: `ui-wac__chip`,
                              title: e,
                              dir: `auto`,
                              onClick: () => F(e),
                              children: e,
                            },
                            `${t}-${e}`,
                          ),
                        ),
                      }),
                  ],
                }),
          }),
          (0, r.jsxs)(`form`, {
            className: `ui-wac__row`,
            onSubmit: I,
            children: [
              (0, r.jsx)(`div`, {
                className: `ui-wac__field`,
                "data-listening": b ? `` : void 0,
                children: (0, r.jsx)(`textarea`, {
                  ref: O,
                  rows: 1,
                  value: b ? v : g,
                  readOnly: b,
                  onChange: (e) => _(e.target.value),
                  onKeyDown: (e) => {
                    e.key === `Enter` &&
                      !e.shiftKey &&
                      !e.nativeEvent.isComposing &&
                      (e.preventDefault(), F(g));
                  },
                  placeholder: b ? `Listening…` : l,
                  "aria-label": `Message`,
                  dir: `auto`,
                }),
              }),
              (0, r.jsxs)(`button`, {
                type: `button`,
                className: `ui-wac__mic`,
                "data-listening": b ? `` : void 0,
                "aria-pressed": b,
                "aria-label": b ? `Stop dictation` : `Dictate`,
                onClick: b ? B : z,
                disabled: S && !b,
                children: [
                  (0, r.jsx)(`span`, {
                    className: `ui-wac__pulse`,
                    "aria-hidden": `true`,
                  }),
                  b
                    ? (0, r.jsxs)(`span`, {
                        className: `ui-wac__wave`,
                        "aria-hidden": `true`,
                        children: [
                          (0, r.jsx)(`i`, {}),
                          (0, r.jsx)(`i`, {}),
                          (0, r.jsx)(`i`, {}),
                        ],
                      })
                    : (0, r.jsx)(`svg`, {
                        viewBox: `0 0 24 24`,
                        "aria-hidden": `true`,
                        children: (0, r.jsx)(`path`, {
                          d: `M12 3.5a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0v-5a3 3 0 0 1 3-3ZM6 11.5a6 6 0 0 0 12 0M12 17.5v3`,
                        }),
                      }),
                ],
              }),
              g &&
                !b &&
                (0, r.jsx)(`button`, {
                  type: `submit`,
                  className: `ui-wac__send`,
                  "aria-label": `Send`,
                  disabled: S,
                  children: (0, r.jsx)(`svg`, {
                    viewBox: `0 0 24 24`,
                    "aria-hidden": `true`,
                    children: (0, r.jsx)(`path`, {
                      d: `M12 19V5.5M6 11c0 0 4.4-6 6-6s6 6 6 6`,
                    }),
                  }),
                }),
            ],
          }),
        ],
      }),
    ],
  });
}
var s = "";
function c() {
  return (0, r.jsx)(`div`, {
    className: `writing-assistant-demo`,
    children: (0, r.jsx)(o, {}),
  });
}
export const WritingAssistantDemo = c;
export default WritingAssistantDemo;
