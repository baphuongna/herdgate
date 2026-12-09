// @ts-nocheck
"use client";
// Reconstructed verbatim from the public upstream Clean demo bundle for project-card.
import * as React from "react";
import * as JSXRuntime from "react/jsx-runtime";
import { ProjectCard as g } from "./index";
import "./demo.css";

const n = React,
  r = JSXRuntime,
  _ = [
    { id: `welcome`, label: `Welcome screen`, done: !0, assignee: `Mara` },
    { id: `workspace`, label: `Workspace setup`, done: !0, assignee: `Jonas` },
    { id: `invite`, label: `Invite teammates`, done: !0, assignee: `Mara` },
    { id: `checklist`, label: `First-run checklist`, assignee: `Priya` },
    { id: `emails`, label: `Lifecycle emails`, assignee: `Jonas` },
  ],
  v = [{ name: `Mara` }, { name: `Jonas` }, { name: `Priya` }];
function y() {
  let [e, t] = (0, n.useState)(!1),
    i = (0, n.useRef)(!1);
  (0, n.useEffect)(() => {
    let e = () => {
        i.current || t((e) => !e);
      },
      n = 0,
      r = window.setTimeout(() => {
        (e(), (n = window.setInterval(e, 3400)));
      }, 700);
    return () => {
      (window.clearTimeout(r), window.clearInterval(n));
    };
  }, []);
  let a = () => (i.current = !0);
  return (0, r.jsx)(`div`, {
    className: `pc-demo`,
    onPointerEnter: a,
    onPointerDownCapture: a,
    onKeyDownCapture: a,
    onFocusCapture: a,
    children: (0, r.jsx)(g, {
      title: `Onboarding flow`,
      tasks: _,
      status: `progress`,
      due: `Oct 24`,
      members: v,
      action: { label: `Open`, onClick: () => {} },
      open: e,
      onOpenChange: t,
    }),
  });
}

export const ProjectCardDemo = y;
export default ProjectCardDemo;
