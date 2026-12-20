// @ts-nocheck
"use client";
// Reconstructed verbatim from the public upstream Clean demo bundle for repo-map.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import { RepoMap as g } from "./index";
import "./demo.css";

const n = React,
  r = JSXRuntime,
  v = [
    { path: `src/app/layout.tsx`, lines: 140 },
    { path: `src/app/page.tsx`, lines: 220 },
    { path: `src/app/login/page.tsx`, lines: 180 },
    { path: `src/app/settings/page.tsx`, lines: 260 },
    { path: `src/app/api/auth/route.ts`, lines: 120 },
    { path: `src/components/LoginForm.tsx`, lines: 210 },
    { path: `src/components/Header.tsx`, lines: 150 },
    { path: `src/components/Sidebar.tsx`, lines: 190 },
    { path: `src/components/Button.tsx`, lines: 90 },
    { path: `src/components/Dialog.tsx`, lines: 170 },
    { path: `src/components/Toast.tsx`, lines: 80 },
    { path: `src/lib/auth.ts`, lines: 320 },
    { path: `src/lib/session.ts`, lines: 240 },
    { path: `src/lib/api.ts`, lines: 280 },
    { path: `src/lib/db.ts`, lines: 160 },
    { path: `src/lib/utils.ts`, lines: 110 },
    { path: `tests/auth.test.ts`, lines: 230 },
    { path: `tests/session.test.ts`, lines: 150 },
    { path: `tests/login.spec.ts`, lines: 170 },
    { path: `docs/auth.md`, lines: 130 },
    { path: `docs/setup.md`, lines: 90 },
    { path: `package.json`, lines: 70 },
    { path: `README.md`, lines: 110 },
  ],
  y = [
    { id: `auth`, name: `Auth agent`, task: `Adding token refresh` },
    { id: `ui`, name: `UI agent`, task: `Session expiry in the UI` },
    { id: `tests`, name: `Test agent`, task: `Covering the refresh flow` },
  ],
  b = {
    auth: [
      [`src/lib/auth.ts`, `read`, 0, 0],
      [`src/lib/auth.ts`, `edit`, 64, 12],
      [`src/lib/api.ts`, `edit`, 28, 6],
      [`src/lib/session.ts`, `edit`, 41, 9],
      [`src/app/api/auth/route.ts`, `edit`, 22, 4],
      [`src/lib/db.ts`, `read`, 0, 0],
      [`docs/auth.md`, `edit`, 18, 2],
      [`src/lib/utils.ts`, `edit`, 9, 1],
    ],
    ui: [
      [`src/components/LoginForm.tsx`, `edit`, 36, 14],
      [`src/app/login/page.tsx`, `edit`, 19, 7],
      [`src/components/Toast.tsx`, `edit`, 12, 0],
      [`src/lib/session.ts`, `edit`, 8, 3],
      [`src/components/Header.tsx`, `edit`, 15, 5],
      [`src/components/Dialog.tsx`, `edit`, 24, 2],
      [`src/app/settings/page.tsx`, `edit`, 31, 11],
      [`src/components/Sidebar.tsx`, `read`, 0, 0],
    ],
    tests: [
      [`tests/auth.test.ts`, `read`, 0, 0],
      [`src/lib/auth.ts`, `read`, 0, 0],
      [`tests/auth.test.ts`, `edit`, 58, 3],
      [`tests/session.test.ts`, `edit`, 44, 0],
      [`tests/login.spec.ts`, `edit`, 37, 8],
      [`src/components/LoginForm.tsx`, `read`, 0, 0],
      [`package.json`, `edit`, 2, 1],
      [`README.md`, `edit`, 6, 0],
    ],
  },
  x = 1500,
  S = () => typeof window < `u` && !!window.matchMedia?.(`(prefers-reduced-motion: reduce)`).matches;
function C() {
  let [e, t] = (0, n.useState)(() => (S() ? 7 : 1)),
    [i, a] = (0, n.useState)(!1);
  (0, n.useEffect)(() => {
    if (i || S()) return;
    let r = e >= 7,
      a = setTimeout(() => (0, n.startTransition)(() => t(r ? 0 : e + 1)), r ? x * 2.4 : x);
    return () => clearTimeout(a);
  }, [e, i]);
  let o = v.map((t) => ({
      ...t,
      edits: y.flatMap((n) =>
        b[n.id]
          .slice(0, e)
          .filter(([e, n]) => e === t.path && n === `edit`)
          .map(([, , e, t]) => ({ agent: n.id, added: e, removed: t })),
      ),
    })),
    s = y.map((t) => {
      let [n, r] = b[t.id][e];
      return { ...t, file: n, action: r };
    });
  return (0, r.jsx)(`div`, {
    className: `rpm-demo`,
    onFocus: (e) => a(e.target instanceof HTMLElement && e.target.matches(`:focus-visible`)),
    onBlur: (e) => {
      e.currentTarget.contains(e.relatedTarget) || a(!1);
    },
    children: (0, r.jsx)(g, { title: `acme/web`, branch: `feat/token-refresh`, files: o, agents: s }),
  });
}

export const RepoMapDemo = C;
export default RepoMapDemo;
