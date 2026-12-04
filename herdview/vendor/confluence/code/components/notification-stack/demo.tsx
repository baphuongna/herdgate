/* Adapted from Affect UI (components/notification-stack demo), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { NotificationStack, type Notice } from "./index";
import "./demo.css";

/* The three notices from the upstream preview – orbit, grid and rays art. */
const notices: Notice[] = [
  {
    id: "dark-mode",
    badge: "New",
    title: "Dark mode is here",
    text: "Every screen now follows your system theme – or pick one yourself in settings.",
    action: { label: "Try it" },
    pattern: "orbit",
  },
  {
    id: "maintenance",
    badge: "Notice",
    title: "Scheduled maintenance",
    text: "We'll be offline on Sunday from 02:00 to 03:00 UTC. Your data stays safe.",
    action: { label: "View status", href: "#", external: true },
    pattern: "grid",
  },
  {
    id: "invite",
    badge: "Invite",
    title: "Mara invited you to Design Ops",
    text: "Join the workspace to see shared projects, files and comments.",
    action: { label: "Accept invite" },
    pattern: "rays",
  },
];

export function NotificationStackDemo() {
  return (
    <div className="notice-demo">
      <NotificationStack notices={notices} />
    </div>
  );
}

export default NotificationStackDemo;
