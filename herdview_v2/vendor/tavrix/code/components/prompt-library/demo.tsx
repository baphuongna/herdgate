// @ts-nocheck
"use client";
// Reconstructed verbatim from the public upstream Clean demo bundle for prompt-library.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import { PromptLibrary as _ } from "./index";
import "./demo.css";

const n = React,
  r = JSXRuntime,
  v = [
    {
      id: `meeting`,
      title: `Summarize a meeting`,
      category: `Notes`,
      body: `Summarize the meeting below for {audience} in under {length}. Lead with the decisions, then list open questions about {topic}.`,
      variables: {
        audience: { description: `Who reads the summary` },
        length: { description: `How long it may be`, default: `150 words` },
        topic: { description: `What the open questions are about` },
      },
    },
    {
      id: `release`,
      title: `Write release notes`,
      category: `Product`,
      body: `Write release notes for {product} {version} for {audience}. Keep the tone {tone} and group the changes into New, Improved and Fixed.`,
      variables: {
        product: { description: `Name of the product` },
        version: { description: `Version number, e.g. 2.4` },
        audience: { description: `Who reads the notes` },
        tone: { description: `How it should sound`, default: `friendly` },
      },
    },
    {
      id: `error`,
      title: `Explain an error`,
      category: `Debug`,
      body: `Explain this {language} error in plain words: {error}. Say what most likely caused it and suggest a fix that works with {framework}.`,
      variables: {
        language: { description: `Programming language` },
        error: { description: `The error message` },
        framework: { description: `Framework or runtime in use` },
      },
    },
    {
      id: `email`,
      title: `Draft a cold email`,
      category: `Sales`,
      body: `Draft a short cold email to {name}, {role} at {company}. Open with {hook} and ask for a 15-minute call. No more than {length}.`,
      variables: {
        name: { description: `First name of the person` },
        role: { description: `Their job title` },
        company: { description: `Where they work` },
        hook: { description: `Something specific about them` },
        length: { description: `How long it may be`, default: `120 words` },
      },
    },
  ],
  y = [
    {
      id: `release`,
      type: [
        [`product`, `Relay`],
        [`version`, `2.4`],
        [`audience`, `existing customers`],
      ],
    },
    {
      id: `error`,
      type: [
        [`language`, `TypeScript`],
        [`error`, `Cannot read properties of undefined`],
        [`framework`, `Next.js`],
      ],
    },
    {
      id: `meeting`,
      type: [
        [`audience`, `the design team`],
        [`topic`, `the onboarding flow`],
      ],
    },
  ];
function b(e, t) {
  (Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, `value`)?.set?.call(e, t),
    e.dispatchEvent(new Event(`input`, { bubbles: !0 })));
}
function se() {
  let e = (0, n.useRef)(null),
    [t, i] = (0, n.useState)(0),
    [a, o] = (0, n.useState)(`meeting`),
    s = (0, n.useRef)(!1);
  (0, n.useEffect)(() => {
    let n = y[t % y.length],
      r = [[t === 0 ? 700 : 900, () => o(n.id)]];
    (n.type.forEach(([n, i], a) => {
      for (let o = 1; o <= i.length; o++) {
        let s = o === 1 ? (a === 0 && t === 0 ? 2500 : 520) : 55 + ((o * 37) % 40);
        r.push([
          s,
          () => {
            let t = e.current?.querySelector(`.ui-plic__panel:not([data-out]) .ui-plic__input[data-var="${n}"]`);
            t && b(t, i.slice(0, o));
          },
        ]);
      }
    }),
      r.push([3600, () => i((e) => e + 1)]));
    let a = 0,
      c = 0,
      l = () => {
        s.current ||
          a >= r.length ||
          (c = window.setTimeout(() => {
            s.current || (r[a][1](), a++, l());
          }, r[a][0]));
      };
    return (l(), () => window.clearTimeout(c));
  }, [t]);
  let c = () => (s.current = !0);
  return (0, r.jsx)(`div`, {
    ref: e,
    className: `pli-demo`,
    onPointerEnter: c,
    onPointerDownCapture: c,
    onKeyDownCapture: c,
    onFocusCapture: c,
    children: (0, r.jsx)(_, { templates: v, value: a, onSelect: o, onUse: () => {} }, t),
  });
}

export const PromptLibraryDemo = se;
export default PromptLibraryDemo;
