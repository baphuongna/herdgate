/* Preview based on Affect UI's Tips Panel Clean example. */
"use client";

import { useEffect, useRef, useState } from "react";
import { Kbd, TipsPanel, type Tip } from "./index";
import "./demo.css";

const tips: Tip[] = [
  { id: "invite", title: "Invite your team", description: "Work on projects together and keep feedback in one place.", action: "Invite", doneLabel: "Invite sent" },
  { id: "search", title: "Quick search", description: <>Press <Kbd>⌘K</Kbd> to jump to any page, project or setting.</>, action: "Try it", doneLabel: "Got it" },
  { id: "digest", title: "Weekly digest", description: "Get a short summary of what changed every Monday morning.", action: "Turn on", doneLabel: "Turned on" },
  { id: "slack", title: "Connect Slack", description: "Post an update to a channel when something needs your attention.", action: "Connect", doneLabel: "Connected" },
  { id: "mobile", title: "Mobile app", description: "Check activity and approve requests while you're on the go.", action: "Get the app", doneLabel: "Link sent" },
  { id: "pro", title: "Ready for Pro?", description: "Unlimited projects, priority support and advanced analytics.", action: "See plans", doneLabel: "Opened", primary: true },
  { id: "dark", title: "Dark mode", description: "Switch the theme or follow your system setting automatically.", action: "Switch", doneLabel: "Switched" },
  { id: "api", title: "API keys", description: "Automate your workflow and pull data into your own tools.", action: "Create key", doneLabel: "Key created" },
  { id: "export", title: "Export data", description: "Download every project as CSV whenever you need a copy.", action: "Export", doneLabel: "Export started" },
];

export default function TipsPanelDemo() {
  const [version, setVersion] = useState(0);
  const [closing, setClosing] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  function close() {
    if (timer.current) return;
    setClosing(true);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    timer.current = setTimeout(() => { setVersion((value) => value + 1); setClosing(false); timer.current = null; }, reduced ? 0 : 320);
  }
  return <div className="tips-demo" data-closing={closing || undefined}><TipsPanel key={version} tips={tips} onClose={close} /></div>;
}
